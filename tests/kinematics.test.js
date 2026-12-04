'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { config, kinematics } = require('../src');

function cfg(input) {
  return config.normalizeConfig(Object.assign({ meshSegments: 48 }, input || {}));
}

test('traveling-wave position equation matches y_k(theta)=e sin(theta-k Delta_phi) exactly', () => {
  const c = cfg();
  const theta = 1.317;
  for (let k = 0; k < c.stageCount; k += 1) {
    const expected = c.camEccentricity * Math.sin(theta - k * c.phaseShift);
    assert.equal(kinematics.followerPosition(c.camEccentricity, theta, k, c.phaseShift), expected);
    const sample = kinematics.waveEnvelope(c, theta)[k];
    assert.equal(sample.y, expected);
    assert.equal(sample.phase, theta - k * c.phaseShift);
  }
});

test('successive stages reproduce the same wave shifted in phase', () => {
  const c = cfg();
  const theta = 0.42;
  for (let k = 0; k < c.stageCount - 1; k += 1) {
    const next = kinematics.followerPosition(c.camEccentricity, theta, k + 1, c.phaseShift);
    const shifted = kinematics.followerPosition(c.camEccentricity, theta - c.phaseShift, k, c.phaseShift);
    assert.ok(Math.abs(next - shifted) < 1e-14);
  }
});

test('velocity acceleration and jerk are exact constant-speed derivatives', () => {
  const c = cfg({ omega: 1.7 });
  const theta = 2.04;
  const k = 5;
  const ph = theta - k * c.phaseShift;
  assert.equal(kinematics.followerVelocity(c.camEccentricity, c.omega, theta, k, c.phaseShift), c.camEccentricity * c.omega * Math.cos(ph));
  assert.equal(kinematics.followerAcceleration(c.camEccentricity, c.omega, theta, k, c.phaseShift), -c.camEccentricity * c.omega * c.omega * Math.sin(ph));
  assert.equal(kinematics.followerJerk(c.camEccentricity, c.omega, theta, k, c.phaseShift), -c.camEccentricity * c.omega * c.omega * c.omega * Math.cos(ph));
  const report = kinematics.kinematicReport(c);
  assert.equal(report.maximumSpeedMMPerSecond, c.camEccentricity * c.omega);
  assert.equal(report.maximumAccelerationMMPerSecond2, c.camEccentricity * c.omega * c.omega);
  assert.equal(report.maximumJerkMMPerSecond3, c.camEccentricity * c.omega * c.omega * c.omega);
});

test('spatial wave number and phase velocity satisfy v_p = omega / q', () => {
  const c = cfg({ omega: 1.25, phaseShift: Math.PI / 3 });
  const q = kinematics.waveNumber(c.phaseShift, c.stagePitch);
  assert.equal(q, c.phaseShift / c.stagePitch);
  assert.equal(kinematics.phaseVelocity(c.omega, c.phaseShift, c.stagePitch), c.omega / q);
  assert.equal(kinematics.phaseVelocity(c.omega, c.phaseShift, c.stagePitch), c.omega * c.stagePitch / c.phaseShift);
  assert.equal(kinematics.phaseVelocityStagesPerSecond(c.omega, c.phaseShift), c.omega / c.phaseShift);
  assert.match(kinematics.kinematicReport(c).phaseVelocityEquation, /v_p = omega \/ k_wave/);
});

test('pressure-angle sampled maximum never exceeds the conservative exact bound and both are below 30 degrees', () => {
  const c = cfg();
  const sampled = kinematics.sampledMaxPressureAngle(c, 720);
  const conservative = kinematics.conservativeMaxPressureAngle(c);
  assert.ok(sampled.angle <= conservative + 1e-12);
  assert.ok(conservative < kinematics.PRESSURE_LIMIT_RAD);
  assert.ok(c.pressureReport.pass);
  assert.ok(c.pressureReport.conservativeDegrees < 30);
  assert.match(c.pressureReport.note, /flat face/);
});

test('pressure-angle series is periodic and bounded', () => {
  const c = cfg();
  const s = kinematics.pressureAngleSeries(c, 0, 360);
  assert.equal(s.length, 361);
  assert.ok(Math.abs(s[0].radians - s[360].radians) < 1e-12);
  for (const row of s) assert.ok(row.radians >= 0 && row.radians < kinematics.PRESSURE_LIMIT_RAD);
});

test('invalid pressure-angle and wave parameters are rejected deterministically', () => {
  assert.throws(() => cfg({ camEccentricity: 9 }), /pressure-angle|embedment|cam circle/);
  assert.throws(() => cfg({ phaseShift: 0 }), /phaseShift/);
  assert.throws(() => kinematics.phaseVelocity(1, 0, 15), /positive/);
});
