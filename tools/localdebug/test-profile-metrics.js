"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const {
  parseMetricNumber,
  calculateBmi,
  classifySilhouetteHint,
  calculateCapacityGauge
} = require("../../miniprogram/utils/profile-metrics");

test("parseMetricNumber and calculateBmi handle unit suffixes and bounds", () => {
  assert.equal(parseMetricNumber("165cm", "cm"), 165);
  assert.equal(parseMetricNumber("52 kg", "kg"), 52);
  assert.equal(calculateBmi("165cm", "52kg"), 19.1);
  assert.equal(calculateBmi("10cm", "50kg"), null);
  assert.match(classifySilhouetteHint(165, 52), /匀称标准/);
  assert.match(classifySilhouetteHint(170, 50), /偏瘦修长/);
});

test("calculateCapacityGauge classifies normal, warning, and critical thresholds", () => {
  const normal = calculateCapacityGauge(25, 999);
  assert.equal(normal.level, "normal");
  assert.equal(normal.remaining, 974);
  assert.equal(normal.label, "25/999");

  assert.equal(calculateCapacityGauge(85, 100).level, "warning");
  assert.equal(calculateCapacityGauge(98, 100).level, "critical");
});
