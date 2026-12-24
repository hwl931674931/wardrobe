// 云函数台账分析：扫描「前端真实调用」「云函数互调」「模板残留」，输出可合并/可删除建议。
// 用法：node tools/localdebug/analyze-functions.js
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "../..");
const CF_ROOT = path.join(ROOT, "cloudfunctions");
const MP_ROOT = path.join(ROOT, "miniprogram");

const functions = fs.readdirSync(CF_ROOT).filter((n) => fs.statSync(path.join(CF_ROOT, n)).isDirectory());

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (e.name.endsWith(".js")) out.push(p);
  }
  return out;
}

// ⚠️ 前端大量使用「常量变量」而非字面量：
//   const WARDROBE_MATTING_WORKER_FUNCTION = "wardrobeMatting_Worker";
//   wx.cloud.callFunction({ name: WARDROBE_MATTING_WORKER_FUNCTION, ... })
// 只匹配 name:"字面量" 会严重漏判（首版就漏了 17 个）。因此必须先建立
// const 名 → 字面量 的映射，再支持 name: 常量名 的写法。
function collectConstMap(src) {
  const map = new Map();
  const re = /(?:const|let|var)\s+([A-Z_][A-Z0-9_]*)\s*=\s*["']([A-Za-z_][A-Za-z0-9_]*)["']/g;
  let m;
  while ((m = re.exec(src))) map.set(m[1], m[2]);
  return map;
}

function findCallTargets(src) {
  const res = new Set();
  const constMap = collectConstMap(src);
  // 1) name: "字面量"
  let re = /name:\s*["']([A-Za-z_][A-Za-z0-9_]*)["']/g;
  let m;
  while ((m = re.exec(src))) res.add(m[1]);
  // 2) name: 常量名
  re = /name:\s*([A-Z_][A-Z0-9_]*)/g;
  while ((m = re.exec(src))) {
    if (constMap.has(m[1])) res.add(constMap.get(m[1]));
  }
  return res;
}

const frontend = {};   // fn -> Set(文件)
const internal = {};   // caller -> Set(callee)
functions.forEach((n) => {
  frontend[n] = new Set();
  internal[n] = new Set();
});

walk(MP_ROOT).forEach((f) => {
  const src = fs.readFileSync(f, "utf8");
  findCallTargets(src).forEach((n) => {
    if (frontend[n]) frontend[n].add(path.relative(ROOT, f));
  });
});

functions.forEach((n) => {
  const idx = path.join(CF_ROOT, n, "index.js");
  if (!fs.existsSync(idx)) return;
  const src = fs.readFileSync(idx, "utf8");
  findCallTargets(src).forEach((t) => {
    if (internal[t] && t !== n) internal[n].add(t);
  });
});

const entryMissing = functions.filter((n) => !fs.existsSync(path.join(CF_ROOT, n, "index.js")));

// 被谁用到（前端 或 其他云函数）
const referencedBy = {};
functions.forEach((n) => {
  const by = new Set();
  frontend[n].forEach((f) => by.add(f));
  functions.forEach((c) => {
    if (internal[c].has(n)) by.add("云函数:" + c);
  });
  referencedBy[n] = by;
});

console.log("=== 云函数台账 ===");
console.log("总计 " + functions.length + " 个\n");
functions.forEach((n) => {
  const idx = path.join(CF_ROOT, n, "index.js");
  const lines = fs.existsSync(idx) ? fs.readFileSync(idx, "utf8").split("\n").length : 0;
  const cfgPath = path.join(CF_ROOT, n, "config.json");
  let timeout = "无config";
  if (fs.existsSync(cfgPath)) {
    try {
      const c = JSON.parse(fs.readFileSync(cfgPath, "utf8"));
      timeout = (c.timeout || "默认3") + "s";
      if (c.triggers) timeout += " +定时";
    } catch (e) {
      timeout = "JSON错误";
    }
  }
  const ref = Array.from(referencedBy[n]);
  const status = ref.length === 0 ? "★无人调用" : ref.length <= 2 ? "  " + ref.join(", ") : "  " + ref.length + " 处";
  console.log(
    n.padEnd(32) +
      String(lines).padStart(5) + " 行  timeout=" + timeout.padEnd(10) +
      status
  );
});

console.log("\n=== 缺少 index.js（空壳目录）===");
console.log(entryMissing.length ? "  " + entryMissing.join(", ") : "  无");

console.log("\n=== 完全无人调用（前端 0 次 且 无云函数互调）===");
const dead = functions.filter((n) => referencedBy[n].size === 0);
console.log(dead.length ? "  " + dead.join(", ") : "  无");

console.log("\n=== 只被「模板/示例页面」引用 ===");
functions.forEach((n) => {
  const files = Array.from(frontend[n]);
  const onlyExample = files.length > 0 && files.every((f) => f.includes("pages/example"));
  if (onlyExample) console.log("  " + n + "  ← " + files.length + " 处，均在 pages/example");
});

console.log("\n=== 云函数互调关系 ===");
functions.forEach((n) => {
  if (internal[n].size) console.log("  " + n.padEnd(28) + " → " + Array.from(internal[n]).join(", "));
});
