"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { runDoctor } = require("../../tools/doctor");

test("doctor passes all structural, theme, and governance checks on repository", () => {
  const report = runDoctor();
  assert.equal(report.ok, true);
  assert.ok(report.checks.length >= 4);
  report.checks.forEach((c) => {
    assert.equal(c.ok, true, `Doctor check failed: ${c.name} (${c.detail})`);
  });
});
