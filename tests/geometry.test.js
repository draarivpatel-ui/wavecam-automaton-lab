'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { config, modelMesh } = require('../src');

function cfg(input) {
  return config.normalizeConfig(Object.assign({ meshSegments: 48 }, input || {}));
}

test('default configuration satisfies FDM clearance, structural wall, pressure, and bed constraints', () => {
  const c = cfg();
  assert.equal(c.stageCount, 8);
  assert.equal(c.phaseShift, Math.PI / 4);
  assert.ok(c.fdmClearance >= 0.35);
  assert.ok(c.structuralWall >= 2.4);
  assert.ok(c.housingWall >= 2.4);
  assert.ok(c.baseThickness >= 2.4);
  assert.ok(c.guidePlateThickness >= 2.4);
  assert.ok(c.camEmbedment >= 2.4);
  assert.ok(c.guideWebX >= 2.4);
  assert.ok(c.guideSideWallY >= 2.4);
  assert.ok(c.followerSlotSideWall >= 2.4);
  assert.ok(c.crankSocketWall >= 2.4);
  assert.ok(c.footToGuideClearance >= c.fdmClearance);
  assert.ok(c.housingX <= 180 && c.housingY <= 180);
  assert.ok(c.shaftLength <= 180);
  assert.equal(config.clearanceReport(c).pass, true);
});

test('stage centers are symmetric and use the configured pitch', () => {
  const c = cfg();
  assert.equal(c.stageCenters.length, 8);
  assert.equal(c.stageCenters[0], -52.5);
  assert.equal(c.stageCenters[7], 52.5);
  for (let k = 1; k < 8; k += 1) assert.equal(c.stageCenters[k] - c.stageCenters[k - 1], 15);
});

test('all generated part bounding boxes fit within the 180 by 180 mm bed envelope', () => {
  const c = cfg();
  const parts = modelMesh.buildAll(c);
  for (const [name, mesh] of Object.entries(parts)) {
    const b = modelMesh.bounds(mesh);
    assert.ok(Number.isFinite(b.sizeX) && b.sizeX > 0, name + ' x size');
    assert.ok(Number.isFinite(b.sizeY) && b.sizeY > 0, name + ' y size');
    assert.ok(Number.isFinite(b.sizeZ) && b.sizeZ > 0, name + ' z size');
    assert.ok(b.sizeX <= 180 + 1e-9, name + ' x bed fit: ' + b.sizeX);
    assert.ok(b.sizeY <= 180 + 1e-9, name + ' y bed fit: ' + b.sizeY);
  }
  assert.ok(modelMesh.bounds(parts.housingFrame).sizeX <= c.housingX + 1e-9);
  assert.ok(modelMesh.bounds(parts.camshaft).sizeX <= c.shaftLength + 1e-9);
});

test('manufacturing limit violations are rejected before mesh generation', () => {
  assert.throws(() => cfg({ fdmClearance: 0.34 }), /0\.35/);
  assert.throws(() => cfg({ housingWall: 2.39 }), /housing wall|structural/);
  assert.throws(() => cfg({ stageCount: 10 }), /stageCount/);
  assert.throws(() => cfg({ stagePitch: 18 }), /bed envelope|camshaft|housing/);
  assert.throws(() => cfg({ followerSlotWidthY: 4 }), /follower slot side walls/);
});

test('parametric follower count and phase shift remain valid across the supported envelope', () => {
  for (const n of [4, 5, 6, 7, 8, 9]) {
    const c = cfg({ stageCount: n });
    assert.equal(c.stageCount, n);
    assert.ok(Math.abs(c.phaseShift - Math.PI * 2 / n) < 1e-12);
    assert.equal(config.clearanceReport(c).pass, true);
    const parts = modelMesh.buildAll(c);
    assert.ok(parts.camshaft.triangleCount > 0);
    assert.ok(parts.housingFrame.triangleCount > 0);
  }
});

test('rectilinear test helper produces positive-volume closed solids for representative parts', () => {
  const c = cfg();
  for (const mesh of [modelMesh.buildFollowerRodMesh(c), modelMesh.buildCrankHandleMesh(c), modelMesh.buildHousingFrameMesh(c)]) {
    assert.ok(mesh.volume > 0);
    assert.ok(mesh.triangleCount % 2 === 0);
    assert.equal(mesh.faces.length / 3, mesh.triangleCount);
  }
});
