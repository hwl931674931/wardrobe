"use strict";

// utils/item-display.js 的回归测试。
// 背景：kind 是英文枚举（Top/Bottom/Dress/Outer/Shoes/Item/Transfer），属内部标识。
// 历史缺陷是多个页面直接渲染 `item.subCategory || item.kind`（甚至 `item.kind || item.subCategory`），
// subCategory 为空时就把英文露给用户；travel/inspiration/home 还把它写进了 AI payload。
//
// 该模块是零依赖纯函数，可直接 require，不需要 vm 沙箱。

const assert = require("node:assert/strict");
const { test } = require("node:test");

const {
  KIND_ENUM_VALUES,
  isKindEnumValue,
  getCategoryLabel,
  resolveDisplaySubCategory
} = require("../../miniprogram/utils/item-display");

test("kind 枚举集合覆盖全部已知取值", () => {
  // 全库实测分布：Top 47 / Bottom 24 / Outer 9 / Shoes 5 / Transfer 4 / Dress 3，
  // 外加 normalizeWardrobeItem 的兜底值 "Item"。
  ["Top", "Bottom", "Dress", "Outer", "Shoes", "Item", "Transfer"].forEach((value) => {
    assert.equal(isKindEnumValue(value), true, `${value} 应被识别为 kind 枚举`);
  });
});

test("正常中文 subCategory 原样返回", () => {
  // 实测全库 subCategory 全是中文（含 T恤 / Polo衫 这类中英混排），一条纯 ASCII 都没有。
  ["A字半身长裙", "T恤", "Polo衫", "无袖高领打底衫", "微喇牛仔裤"].forEach((sub) => {
    assert.equal(resolveDisplaySubCategory({ subCategory: sub, category: "tops" }), sub);
  });
});

test("subCategory 为空 → 回落中文品类名，绝不返回英文", () => {
  assert.equal(resolveDisplaySubCategory({ subCategory: "", kind: "Top", category: "tops" }), "上装");
  assert.equal(resolveDisplaySubCategory({ subCategory: "", kind: "Bottom", category: "bottoms" }), "下装");
  assert.equal(resolveDisplaySubCategory({ subCategory: "", kind: "Dress", category: "dresses" }), "连衣裙");
  assert.equal(resolveDisplaySubCategory({ subCategory: "", kind: "Outer", category: "outers" }), "外套");
  assert.equal(resolveDisplaySubCategory({ subCategory: "", kind: "Shoes", category: "shoes" }), "鞋包");
});

test("transfer-sync 条目（kind=Transfer / subCategory 空）不露英文", () => {
  // 库里真实存在 4 条 transfer-sync-* 记录，kind 是 "Transfer"，subCategory 为空。
  const item = { kind: "Transfer", subCategory: "", category: "outers" };
  const result = resolveDisplaySubCategory(item);
  assert.equal(result, "外套");
  assert.equal(isKindEnumValue(result), false, "结果不能是任何 kind 枚举值");
});

test("subCategory 本身被污染成 kind 枚举时也要拦下", () => {
  // normalizeWardrobeItem 的 nextSubCategory = subCategory || (kind && kind !== categoryKind ? kind : "")
  // 会把 "Transfer" 写进 subCategory，所以展示层必须再拦一次。
  assert.equal(resolveDisplaySubCategory({ subCategory: "Transfer", category: "outers" }), "外套");
  assert.equal(resolveDisplaySubCategory({ subCategory: "Top", category: "tops" }), "上装");
  assert.equal(resolveDisplaySubCategory({ subCategory: "Item", category: "shoes" }), "鞋包");
});

test("category 非法 / 缺失 → 回落「单品」", () => {
  assert.equal(resolveDisplaySubCategory({ subCategory: "", category: "" }), "单品");
  assert.equal(resolveDisplaySubCategory({ subCategory: "", category: "unknown" }), "单品");
  assert.equal(getCategoryLabel(""), "单品");
});

test("fallbackCategory 在 item.category 缺失时生效", () => {
  assert.equal(resolveDisplaySubCategory({ subCategory: "" }, "bottoms"), "下装");
});

test("容错：null / undefined / 非对象 / 数字都不抛", () => {
  assert.equal(resolveDisplaySubCategory(null), "单品");
  assert.equal(resolveDisplaySubCategory(undefined), "单品");
  assert.equal(resolveDisplaySubCategory("Top"), "单品");
  assert.equal(resolveDisplaySubCategory(42), "单品");
});

test("纯函数：不修改传入的 item", () => {
  const item = { subCategory: "", kind: "Top", category: "tops" };
  const snapshot = JSON.stringify(item);
  resolveDisplaySubCategory(item);
  assert.equal(JSON.stringify(item), snapshot);
});

test("任何输入下返回值都不含 kind 枚举（穷举）", () => {
  const categories = ["tops", "bottoms", "dresses", "outers", "shoes", "", "bogus"];
  const subs = ["", "T恤", "A字半身长裙", ...KIND_ENUM_VALUES];
  for (const category of categories) {
    for (const subCategory of subs) {
      for (const kind of ["", ...KIND_ENUM_VALUES]) {
        const result = resolveDisplaySubCategory({ subCategory, kind, category });
        assert.equal(
          isKindEnumValue(result),
          false,
          `category=${category} sub=${subCategory} kind=${kind} → 泄漏了 ${result}`
        );
        assert.ok(result.length > 0, "返回值不能为空");
      }
    }
  }
});
