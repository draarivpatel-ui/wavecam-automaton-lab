'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { config, mesh, modelMesh, stl, svg } = require('../src');

function cfg() {
  return config.normalizeConfig({ meshSegments: 48 });
}

function sha256(bytes) {
  return crypto.createHash('sha256').update(Buffer.from(bytes)).digest('hex');
}

function assertValidPart(name, part) {
  const report = mesh.validateMesh(part);
  assert.equal(report.pass, true, name + ': ' + report.errors.join('; '));
  assert.equal(report.stats.connectedComponents, 1);
  assert.equal(report.stats.boundaryEdges, 0);
  assert.equal(report.stats.nonmanifoldEdges, 0);
  assert.equal(report.stats.nonmanifoldVertices, 0);
  assert.ok(report.stats.volume > 0);
}

test('camshaft follower housing and crank meshes are watertight connected positive-volume manifolds', () => {
  const c = cfg();
  const parts = modelMesh.buildAll(c);
  assert.deepEqual(Object.keys(parts), ['camshaft', 'followerRod', 'housingFrame', 'crankHandle']);
  for (const [name, part] of Object.entries(parts)) assertValidPart(name, part);
});

test('binary STL encoding has exact byte length triangle count finite coordinates and deterministic bytes', () => {
  const c = cfg();
  const a1 = modelMesh.buildCamshaftMesh(c);
  const a2 = modelMesh.buildCamshaftMesh(c);
  const bytes1 = stl.encodeBinarySTL(a1, 'deterministic-wavecam-camshaft');
  const bytes2 = stl.encodeBinarySTL(a2, 'deterministic-wavecam-camshaft');
  assert.equal(bytes1.byteLength, stl.stlByteLength(a1));
  assert.equal(bytes1.byteLength, 84 + a1.triangleCount * 50);
  const view = new DataView(bytes1);
  assert.equal(view.getUint32(80, true), a1.triangleCount);
  for (let tri = 0; tri < a1.triangleCount; tri += 1) {
    const base = 84 + tri * 50;
    for (let scalar = 0; scalar < 12; scalar += 1) {
      assert.ok(Number.isFinite(view.getFloat32(base + scalar * 4, true)), 'non-finite scalar in triangle ' + tri);
    }
    assert.equal(view.getUint16(base + 48, true), 0);
    const p = [];
    for (let vertex = 0; vertex < 3; vertex += 1) {
      const at = base + 12 + vertex * 12;
      p.push([view.getFloat32(at, true), view.getFloat32(at + 4, true), view.getFloat32(at + 8, true)]);
    }
    const ux = p[1][0] - p[0][0], uy = p[1][1] - p[0][1], uz = p[1][2] - p[0][2];
    const vx = p[2][0] - p[0][0], vy = p[2][1] - p[0][1], vz = p[2][2] - p[0][2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    assert.ok(nx * nx + ny * ny + nz * nz > 1e-12, 'degenerate encoded triangle ' + tri);
  }
  assert.equal(sha256(bytes1), sha256(bytes2));
});

test('every binary STL part is deterministic and has a matching encoded triangle count', () => {
  const c = cfg();
  const parts = modelMesh.buildAll(c);
  for (const [name, part] of Object.entries(parts)) {
    const first = stl.encodeBinarySTL(part, 'wavecam-' + name);
    const second = stl.encodeBinarySTL(modelMesh.buildAll(c)[name], 'wavecam-' + name);
    assert.equal(sha256(first), sha256(second), name + ' deterministic bytes');
    assert.equal(new DataView(first).getUint32(80, true), part.triangleCount);
    assert.equal(first.byteLength, 84 + part.triangleCount * 50);
  }
});

test('SVG templates are deterministic millimetre documents with exact guide channel count', () => {
  const c = cfg();
  const followerA = svg.followerTemplateSvg(c);
  const followerB = svg.followerTemplateSvg(c);
  const guideA = svg.guidePlateTemplateSvg(c);
  const guideB = svg.guidePlateTemplateSvg(c);
  const crankA = svg.crankTemplateSvg(c);
  const crankB = svg.crankTemplateSvg(c);
  assert.equal(followerA, followerB);
  assert.equal(guideA, guideB);
  assert.equal(crankA, crankB);
  assert.equal(sha256(followerA), sha256(followerB));
  assert.equal(sha256(guideA), sha256(guideB));
  assert.equal(sha256(crankA), sha256(crankB));
  for (const doc of [followerA, guideA, crankA]) {
    assert.match(doc, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
    assert.match(doc, /width="[0-9.]+mm"/);
    assert.match(doc, /height="[0-9.]+mm"/);
    assert.doesNotMatch(doc, /(?:href|src|xlink:href)=/);
    assert.doesNotMatch(doc, /cdn\.|cdnjs|unpkg|jsdelivr/i);
    assert.match(doc, /Software-generated CAD reference only/);
  }
  assert.equal((guideA.match(/<rect /g) || []).length, c.stageCount + 1);
  assert.equal((guideA.match(/<circle /g) || []).length, c.stageCount);
  assert.match(followerA, /flat contact face/);
  assert.match(guideA, /8 channels/);
});

test('SVG output changes when wave-count parameters change', () => {
  const a = svg.guidePlateTemplateSvg(config.normalizeConfig({ stageCount: 8, meshSegments: 48 }));
  const b = svg.guidePlateTemplateSvg(config.normalizeConfig({ stageCount: 7, meshSegments: 48 }));
  assert.notEqual(a, b);
  assert.match(b, /7 channels/);
});
