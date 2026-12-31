"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { analyzeStyleDna } = require("../../miniprogram/utils/style-dna");

test("analyzeStyleDna identifies primary and secondary archetypes with wear-record weighting", () => {
  const items = [
    { id: "1", title: "黑色极简西装外套", styleTags: ["极简", "通勤"] },
    { id: "2", title: "白色通勤衬衫", styleTags: ["极简"] },
    { id: "3", title: "驼色羊绒针织开衫", styleTags: ["针织", "老钱"] },
    { id: "4", title: "米白亚麻直筒裤", material: "亚麻" }
  ];
  const records = [
    { itemIds: ["1", "2"] },
    { itemIds: ["1", "3"] }
  ];
  const dna = analyzeStyleDna(items, records);
  assert.equal(dna.ready, true);
  assert.equal(dna.primaryArchetype, "极简通勤");
  assert.equal(dna.secondaryArchetype, "松弛知识分子");
  assert.match(dna.dnaLabel, /极简通勤 × 松弛知识分子/);
});

test("analyzeStyleDna handles empty and unlabelled wardrobes gracefully", () => {
  const empty = analyzeStyleDna([], []);
  assert.equal(empty.ready, false);

  const generic = analyzeStyleDna([{ id: "a", title: "普通单品" }], []);
  assert.equal(generic.ready, true);
  assert.equal(generic.primaryArchetype, "日常百搭");
});
