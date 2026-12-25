"use strict";

const assert = require("node:assert/strict");
const data = require("../../miniprogram/utils/data");

assert.ok(Array.isArray(data.wardrobeCategories) && data.wardrobeCategories.length >= 4);
assert.ok(Array.isArray(data.wardrobeItems) && data.wardrobeItems.length >= 1);
assert.ok(data.homeScenes && data.homeScenes.commute && data.homeScenes.date);
assert.ok(data.defaultState && typeof data.defaultState === "object");
assert.ok(Array.isArray(data.defaultState.wardrobeItems));
assert.ok(data.travelPlan && typeof data.travelPlan === "object");

// Verify no real private CloudBase env ID leaks in defaultCloudImages
const serialized = JSON.stringify(data.defaultCloudImages || {});
assert.equal(/cloud1-[a-z0-9]{6,}/i.test(serialized), false, "Must not contain real CloudBase envId");

console.log("test-data-seed passed");
