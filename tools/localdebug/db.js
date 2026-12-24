"use strict";

// 本地调试用的文件型云数据库。
// 目标：精确复刻微信云数据库（wx-server-sdk）里被本仓库云函数真正用到的查询语义，
// 让 wardrobeMatting_Worker 的「条件认领」状态机能在本地完整跑通。
//
// 已覆盖的查询算子（见 cloudfunctions/*/index.js 实际用法）：
//   _.in / _.nin / _.exists / _.lte / _.gte / _.lt / _.gt / _.eq / _.neq / _.or / _.and
//
// 关键语义（与线上一致，勿改）：
//   - 字段「缺失」的文档，不会被 `_.in([...])` / 字面量 / 比较算子匹配；
//     只有 `_.exists(false)` 能匹配到字段缺失的文档。
//   - where({a, b}) 是「与」关系；`_.or([...])` / `_.and([...])` 可作整体或嵌套。
//   - update() 返回 { stats: { updated } }（云函数 getUpdatedCount 依赖此结构）。

const fs = require("fs");
const path = require("path");

class Command {
  constructor(type, value) {
    this.__cmd = type;
    this.value = value;
  }
}

function toList(v) {
  return Array.isArray(v) ? v : [v];
}

function makeCommand() {
  return {
    in: (v) => new Command("in", toList(v)),
    nin: (v) => new Command("nin", toList(v)),
    exists: (b = true) => new Command("exists", !!b),
    lte: (v) => new Command("lte", v),
    gte: (v) => new Command("gte", v),
    lt: (v) => new Command("lt", v),
    gt: (v) => new Command("gt", v),
    eq: (v) => new Command("eq", v),
    neq: (v) => new Command("neq", v),
    or: (...args) => new Command("or", args.length === 1 && Array.isArray(args[0]) ? args[0] : args),
    and: (...args) => new Command("and", args.length === 1 && Array.isArray(args[0]) ? args[0] : args)
  };
}

function isCommand(v) {
  return v instanceof Command;
}

function fieldPresent(doc, field) {
  return Object.prototype.hasOwnProperty.call(doc, field) && doc[field] !== undefined;
}

function testValue(docVal, present, cmd) {
  switch (cmd.__cmd) {
    case "in":
      return present && cmd.value.indexOf(docVal) >= 0;
    case "nin":
      return present && cmd.value.indexOf(docVal) < 0;
    case "exists":
      return cmd.value ? present : !present;
    case "lte":
      return present && docVal <= cmd.value;
    case "gte":
      return present && docVal >= cmd.value;
    case "lt":
      return present && docVal < cmd.value;
    case "gt":
      return present && docVal > cmd.value;
    case "eq":
      return present && docVal === cmd.value;
    case "neq":
      return present && docVal !== cmd.value;
    default:
      return false;
  }
}

function matchWhere(doc, where) {
  if (where === null || where === undefined) {
    return true;
  }
  if (isCommand(where)) {
    if (where.__cmd === "or") {
      return where.value.some((w) => matchWhere(doc, w));
    }
    if (where.__cmd === "and") {
      return where.value.every((w) => matchWhere(doc, w));
    }
    return false;
  }
  return Object.keys(where).every((field) => {
    const cond = where[field];
    const present = fieldPresent(doc, field);
    const docVal = doc[field];
    if (isCommand(cond)) {
      return testValue(docVal, present, cond);
    }
    return present && docVal === cond;
  });
}

function compareForSort(field, dir) {
  const sign = dir === "desc" ? -1 : 1;
  return (a, b) => {
    const av = a[field];
    const bv = b[field];
    const aMissing = av === undefined || av === null;
    const bMissing = bv === undefined || bv === null;
    if (aMissing && bMissing) return 0;
    if (aMissing) return 1; // 缺失值恒排末尾（不随 dir 翻转，行为稳定即可）
    if (bMissing) return -1;
    if (av < bv) return -1 * sign;
    if (av > bv) return 1 * sign;
    return 0;
  };
}

class DocRef {
  constructor(collection, id) {
    this.collection = collection;
    this.id = String(id);
  }

  async get() {
    const doc = this.collection._store()[this.id];
    return { data: doc ? Object.assign({}, doc) : undefined };
  }

  async update({ data }) {
    const store = this.collection._store();
    const doc = store[this.id];
    if (!doc) {
      return { stats: { updated: 0 } };
    }
    Object.assign(doc, sanitize(data));
    this.collection._flush();
    return { stats: { updated: 1 } };
  }

  async set({ data }) {
    const store = this.collection._store();
    const next = sanitize(data);
    next._id = this.id;
    store[this.id] = next;
    this.collection._flush();
    return { stats: { updated: 1 }, _id: this.id };
  }

  async remove() {
    const store = this.collection._store();
    const had = Object.prototype.hasOwnProperty.call(store, this.id);
    delete store[this.id];
    this.collection._flush();
    return { stats: { removed: had ? 1 : 0 } };
  }
}

class Query {
  constructor(collection, where) {
    this.collection = collection;
    this._where = where;
    this._orders = [];
    this._limit = null;
    this._skip = 0;
  }

  where(w) {
    // 链式多次 where 视为「与」
    this._where = this._where === undefined ? w : { __and__: [this._where, w] };
    return this;
  }

  orderBy(field, dir = "asc") {
    this._orders.push({ field, dir });
    return this;
  }

  limit(n) {
    this._limit = Number(n);
    return this;
  }

  skip(n) {
    this._skip = Number(n);
    return this;
  }

  _match() {
    const store = this.collection._store();
    let docs = Object.keys(store).map((k) => Object.assign({}, store[k]));
    const where = normalizeWhere(this._where);
    docs = docs.filter((d) => matchWhere(d, where));
    this._orders.forEach(({ field, dir }) => {
      docs.sort(compareForSort(field, dir));
    });
    if (this._skip) {
      docs = docs.slice(this._skip);
    }
    if (this._limit !== null && this._limit !== undefined) {
      docs = docs.slice(0, this._limit);
    }
    return docs;
  }

  async get() {
    return { data: this._match() };
  }

  async count() {
    return { total: this._match().length };
  }

  async update({ data }) {
    const store = this.collection._store();
    const where = normalizeWhere(this._where);
    let updated = 0;
    Object.keys(store).forEach((id) => {
      const doc = store[id];
      if (matchWhere(doc, where)) {
        Object.assign(doc, sanitize(data));
        updated += 1;
      }
    });
    if (updated) {
      this.collection._flush();
    }
    return { stats: { updated } };
  }

  async remove() {
    const store = this.collection._store();
    const where = normalizeWhere(this._where);
    let removed = 0;
    Object.keys(store).forEach((id) => {
      if (matchWhere(store[id], where)) {
        delete store[id];
        removed += 1;
      }
    });
    if (removed) {
      this.collection._flush();
    }
    return { stats: { removed } };
  }
}

// Query.where() 链式拼出来的 { __and__: [...] } 归一成 Command("and")
function normalizeWhere(where) {
  if (where && where.__and__) {
    return new Command("and", where.__and__.map(normalizeWhere));
  }
  return where;
}

function sanitize(data) {
  // 丢弃 undefined，避免污染文档
  const out = {};
  Object.keys(data || {}).forEach((k) => {
    if (data[k] !== undefined) {
      out[k] = data[k];
    }
  });
  return out;
}

class Collection {
  constructor(db, name) {
    this.db = db;
    this.name = name;
  }

  _store() {
    const root = this.db._data();
    if (!root[this.name]) {
      root[this.name] = {};
    }
    return root[this.name];
  }

  _flush() {
    this.db._flush();
  }

  doc(id) {
    return new DocRef(this, id);
  }

  where(w) {
    return new Query(this, w);
  }

  orderBy(field, dir = "asc") {
    return new Query(this, undefined).orderBy(field, dir);
  }

  async add({ data }) {
    const store = this._store();
    const id = `auto_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const doc = sanitize(data);
    doc._id = id;
    store[id] = doc;
    this._flush();
    return { _id: id };
  }

  async get() {
    return new Query(this, undefined).get();
  }

  async count() {
    return new Query(this, undefined).count();
  }
}

class Database {
  constructor(filePath) {
    this.filePath = filePath;
    this.command = makeCommand();
    this._cache = null;
  }

  _data() {
    if (!this._cache) {
      if (fs.existsSync(this.filePath)) {
        try {
          this._cache = JSON.parse(fs.readFileSync(this.filePath, "utf8"));
        } catch (e) {
          this._cache = {};
        }
      } else {
        this._cache = {};
      }
    }
    return this._cache;
  }

  _flush() {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    fs.writeFileSync(this.filePath, JSON.stringify(this._cache || {}, null, 2), "utf8");
  }

  collection(name) {
    return new Collection(this, name);
  }

  // 调试辅助：直接读全量
  snapshot() {
    return JSON.parse(JSON.stringify(this._data()));
  }
}

module.exports = {
  Database,
  makeCommand,
  matchWhere,
  Command
};
