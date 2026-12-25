// Reusable in-memory wx-server-sdk harness for testing cloudfunctions/transfer offline.
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function createTransferHarness(options = {}) {
  const collections = new Map();
  let currentOpenId = options.openId || "user-open-1";

  function getStore(name) {
    if (!collections.has(name)) {
      collections.set(name, new Map());
    }
    return collections.get(name);
  }

  function applyUpdate(doc, patch) {
    const next = Object.assign({}, doc);
    Object.keys(patch || {}).forEach((key) => {
      const val = patch[key];
      if (val && typeof val === "object" && val.__op === "inc") {
        next[key] = Number(next[key] || 0) + Number(val.delta || 0);
      } else {
        next[key] = val;
      }
    });
    return next;
  }

  function matchesCondition(doc, cond) {
    return Object.keys(cond || {}).every((key) => {
      const expected = cond[key];
      const actual = doc[key];
      if (expected && typeof expected === "object" && expected.__op === "in") {
        return Array.isArray(expected.values) && expected.values.includes(actual);
      }
      return actual === expected;
    });
  }

  function createQuery(store, condition, orders = [], limitNum = 100) {
    return {
      orderBy(field, direction) {
        return createQuery(store, condition, orders.concat([{ field, direction }]), limitNum);
      },
      limit(n) {
        return createQuery(store, condition, orders, Number(n) || 100);
      },
      async get() {
        let rows = Array.from(store.values()).filter((doc) => matchesCondition(doc, condition));
        if (orders.length) {
          rows.sort((a, b) => {
            for (const { field, direction } of orders) {
              const av = a[field] === undefined ? "" : a[field];
              const bv = b[field] === undefined ? "" : b[field];
              if (av === bv) continue;
              const cmp = av > bv ? 1 : -1;
              return direction === "desc" ? -cmp : cmp;
            }
            return 0;
          });
        }
        return { data: rows.slice(0, limitNum).map((d) => JSON.parse(JSON.stringify(d))) };
      }
    };
  }

  const db = {
    command: {
      in(values) {
        return { __op: "in", values: Array.isArray(values) ? values : [] };
      },
      inc(delta) {
        return { __op: "inc", delta };
      }
    },
    collection(name) {
      const store = getStore(name);
      return {
        doc(id) {
          return {
            async get() {
              if (!store.has(id)) {
                throw new Error(`document with _id ${id} does not exist`);
              }
              return { data: JSON.parse(JSON.stringify(store.get(id))) };
            },
            async set({ data }) {
              store.set(id, JSON.parse(JSON.stringify(Object.assign({ _id: id }, data))));
              return { stats: { created: 1 } };
            },
            async update({ data }) {
              if (!store.has(id)) {
                throw new Error(`document with _id ${id} does not exist`);
              }
              const merged = applyUpdate(store.get(id), data);
              store.set(id, JSON.parse(JSON.stringify(merged)));
              return { stats: { updated: 1 } };
            },
            async remove() {
              store.delete(id);
              return { stats: { removed: 1 } };
            }
          };
        },
        where(condition) {
          return createQuery(store, condition);
        }
      };
    }
  };

  const mockCloud = {
    DYNAMIC_CURRENT_ENV: "stub-env",
    init() {},
    database() {
      return db;
    },
    getWXContext() {
      return { OPENID: currentOpenId, APPID: "wx0000000000000000", UNIONID: "" };
    },
    async downloadFile({ fileID }) {
      if (typeof options.downloadFile === "function") {
        return options.downloadFile({ fileID });
      }
      return { fileContent: Buffer.from("fake-jpeg-bytes") };
    },
    openapi: {
      security: {
        async msgSecCheck(args) {
          if (typeof options.msgSecCheck === "function") {
            return options.msgSecCheck(args);
          }
          return { errCode: 0, result: { suggest: "pass" } };
        },
        async imgSecCheck(args) {
          if (typeof options.imgSecCheck === "function") {
            return options.imgSecCheck(args);
          }
          return { errCode: 0 };
        }
      }
    }
  };

  const filePath = path.resolve(__dirname, "../../cloudfunctions/transfer/index.js");
  const exportsObj = {};
  const moduleObj = { exports: exportsObj };
  vm.runInNewContext(
    fs.readFileSync(filePath, "utf8"),
    {
      exports: exportsObj,
      module: moduleObj,
      Buffer,
      console: { log() {}, warn() {}, error() {} },
      require(name) {
        if (name === "wx-server-sdk") return mockCloud;
        return require(name);
      }
    },
    { filename: filePath }
  );

  return {
    main: moduleObj.exports.main,
    collections,
    setOpenId(id) {
      currentOpenId = id;
    },
    seedDoc(collectionName, id, doc) {
      getStore(collectionName).set(id, JSON.parse(JSON.stringify(Object.assign({ _id: id }, doc))));
    },
    getDocSync(collectionName, id) {
      return getStore(collectionName).get(id) || null;
    }
  };
}

module.exports = { createTransferHarness };
