"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { buildOnePieceThreeWays } = require("../../miniprogram/utils/outfit-remix");

test("buildOnePieceThreeWays generates 3 distinct styled looks around an anchor item", () => {
  const anchor = { id: "t1", category: "top", title: "白色纯棉衬衫", wearCount: 0 };
  const wardrobe = [
    anchor,
    { id: "b1", category: "bottom", title: "黑色直筒西装裤", styleTags: ["通勤"] },
    { id: "b2", category: "bottom", title: "复古水洗阔腿牛仔裤", styleTags: ["休闲"] },
    { id: "b3", category: "bottom", title: "米白法式针织半身裙", styleTags: ["约会"] },
    { id: "o1", category: "outer", title: "藏蓝极简西装外套", styleTags: ["通勤"] },
    { id: "o2", category: "outer", title: "驼色羊绒开衫", styleTags: ["约会"] },
    { id: "s1", category: "shoes", title: "黑色乐福鞋" },
    { id: "s2", category: "shoes", title: "白色板鞋" },
    { id: "s3", category: "shoes", title: "棕色短靴" }
  ];

  const res = buildOnePieceThreeWays(anchor, wardrobe);
  assert.equal(res.anchorId, "t1");
  assert.equal(res.lookCount, 3);
  assert.deepEqual(res.looks.map((l) => l.vibeKey), ["commute", "casual", "date"]);
  assert.match(res.summaryText, /一衣多穿.*3 套/);
});

test("buildOnePieceThreeWays auto-selects lowest-wear anchor and skips washing/sold", () => {
  const wardrobe = [
    { id: "t1", category: "top", title: "高频白T", wearCount: 15 },
    { id: "t2", category: "top", title: "冷门条纹针织", wearCount: 0 },
    { id: "b1", category: "bottom", title: "卡其直筒裤", wearCount: 5 },
    { id: "b2", category: "bottom", title: "已售黑裤", sold: true }
  ];
  const res = buildOnePieceThreeWays(null, wardrobe);
  assert.equal(res.anchorId, "t2");
  assert.equal(res.lookCount, 1);
  assert.ok(!res.looks[0].itemIds.includes("b2"));
});
