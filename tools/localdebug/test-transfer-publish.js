"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { createTransferHarness } = require("./transfer-harness");

test("publishTransferPost publishes multi-item outfit and enforces owner check", async () => {
  const h = createTransferHarness({ openId: "owner-A" });
  const res = await h.main({
    action: "publishTransferPost",
    outfitItemIds: ["item-1", "item-2"],
    title: "春季通勤穿搭",
    caption: "白衬衫配西装裤",
    category: "tops",
    sceneLabel: "通勤",
    userProfile: { nickname: "Mia" }
  });

  assert.equal(res.status, "published");
  assert.ok(res.postId.startsWith("transfer-post-"));
  assert.equal(res.post.title, "春季通勤穿搭");
  assert.equal(res.post.author, "Mia");
  assert.equal(res.post.isOwner, true);
  assert.deepEqual(Array.from(res.post.outfitItemIds), ["item-1", "item-2"]);

  // Another user trying to overwrite the same postId must be rejected
  h.setOpenId("attacker-B");
  await assert.rejects(
    () =>
      h.main({
        action: "publishTransferPost",
        postId: res.postId,
        outfitItemIds: ["item-1"],
        title: "篡改标题"
      }),
    /TRANSFER_POST_FORBIDDEN/
  );
});

test("publishTransferPost rejects text flagged by msgSecCheck", async () => {
  const h = createTransferHarness({
    openId: "owner-A",
    msgSecCheck: async () => ({ errCode: 0, result: { suggest: "risky" } })
  });
  await assert.rejects(
    () =>
      h.main({
        action: "publishTransferPost",
        outfitItemIds: ["item-1"],
        title: "违规内容测试"
      }),
    /TRANSFER_CONTENT_ILLEGAL/
  );
});

test("publishTransferPost rejects cloud:// image flagged by imgSecCheck 87014", async () => {
  const h = createTransferHarness({
    openId: "owner-A",
    imgSecCheck: async () => ({ errCode: 87014 })
  });
  await assert.rejects(
    () =>
      h.main({
        action: "publishTransferPost",
        outfitItemIds: ["item-1"],
        title: "正常标题",
        image: "cloud://placeholder-env/wardrobe/test.jpg"
      }),
    /TRANSFER_IMAGE_ILLEGAL/
  );
});

test("publishTransferPost back-links single wardrobe item owned by publisher", async () => {
  const h = createTransferHarness({ openId: "owner-A" });
  h.seedDoc("wardrobe_items", "item-single-1", {
    _openid: "owner-A",
    title: "米色风衣",
    category: "outers"
  });

  const res = await h.main({
    action: "publishTransferPost",
    wardrobeItemId: "item-single-1",
    title: "风衣穿搭"
  });
  const updatedItem = h.getDocSync("wardrobe_items", "item-single-1");
  assert.equal(updatedItem.transferPostId, res.postId);
});
