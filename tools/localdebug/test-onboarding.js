"use strict";

const assert = require("node:assert/strict");
const onboarding = require("../../miniprogram/utils/onboarding");

const started = onboarding.startOnboarding({});
assert.equal(started.active, true);
assert.equal(started.step, 0);
assert.equal(onboarding.shouldShowStep({ onboarding: started }, "home"), true);
assert.equal(onboarding.shouldShowStep({ onboarding: started }, "profile"), false);

const step1 = onboarding.advanceStep({ onboarding: started });
assert.equal(step1.finished, false);
assert.equal(step1.onboarding.step, 1);
assert.equal(step1.config.page, "profile");
assert.equal(onboarding.shouldShowStep({ onboarding: step1.onboarding }, "profile"), true);

const step2 = onboarding.advanceStep({ onboarding: step1.onboarding });
assert.equal(step2.onboarding.step, 2);
assert.equal(step2.config.page, "wardrobe");

const step3 = onboarding.advanceStep({ onboarding: step2.onboarding });
assert.equal(step3.onboarding.step, 3);
assert.equal(step3.config.page, "home");

const done = onboarding.advanceStep({ onboarding: step3.onboarding });
assert.equal(done.finished, true);
assert.equal(done.onboarding.active, false);
assert.ok(done.onboarding.completedAt.length > 0);
assert.equal(onboarding.isOnboardingActive({ onboarding: done.onboarding }), false);

const skipped = onboarding.skipOnboarding({ onboarding: started });
assert.equal(skipped.active, false);
assert.ok(skipped.completedAt.length > 0);

console.log("test-onboarding passed");
