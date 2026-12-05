'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { config, kinematics, printAudit, assemblyAudit, modelMesh, stl } = require('../src');

const root = path.resolve(__dirname, '..');

function parseBinarySTL(file) {
  const bytes = fs.readFileSync(file);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = view.getUint32(80, true);
  assert.equal(bytes.length, 84 + count * 50, path.basename(file) + ' STL byte length');
  const vertices = [];
  for (let tri = 0; tri < count; tri += 1) {
    let offset = 84 + tri * 50 + 12;
    for (let vertex = 0; vertex < 3; vertex += 1) {
      vertices.push([
        view.getFloat32(offset, true),
        view.getFloat32(offset + 4, true),
        view.getFloat32(offset + 8, true)
      ]);
      offset += 12;
    }
  }
  return vertices;
}

test('exported crank STL stays above the tabletop plane through a full rotation', () => {
  const cfg = config.normalizeConfig();
  const vertices = parseBinarySTL(path.join(root, 'dist', 'crankHandle-n8-e4-p0p785398.stl'));
  let minimumZ = Infinity;
  let minimumAngleDeg = 0;
  for (let step = 0; step < 720; step += 1) {
    const angle = step * 0.5 * Math.PI / 180;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    for (const printVertex of vertices) {
      const y = printVertex[0];
      const z = printVertex[1];
      const rotatedZ = y * s + z * c + cfg.shaftAxisZ;
      if (rotatedZ < minimumZ) {
        minimumZ = rotatedZ;
        minimumAngleDeg = step * 0.5;
      }
    }
  }
  assert.ok(minimumZ > 0, `crank dips below the tabletop at ${minimumAngleDeg} deg`);
  assert.ok(minimumZ >= cfg.tabletopClearance, `tabletop clearance ${minimumZ} mm is below ${cfg.tabletopClearance} mm`);
  assert.ok(Math.abs(minimumZ - cfg.crankTabletopClearance) < 0.08, `STL sweep clearance ${minimumZ} does not match derived clearance ${cfg.crankTabletopClearance}`);
});

test('the pre-fix long crank envelope is rejected by configuration validation', () => {
  assert.throws(
    () => config.normalizeConfig({ crankArmLength: 36, crankGripHeightZ: 10 }),
    /tabletop clearance/i
  );
  const cfg = config.normalizeConfig();
  assert.ok(cfg.crankSweepRadius < cfg.shaftAxisZ);
  assert.ok(cfg.crankTabletopClearance >= 4);
  const row = config.clearanceReport(cfg).checks.find(check => check.name === 'crank tabletop sweep clearance');
  assert.ok(row && row.pass);
});

test('sampled pressure-angle ties resolve to one stable stage and angle', () => {
  const cfg = config.normalizeConfig();
  const first = kinematics.sampledMaxPressureAngle(cfg, 720);
  const second = kinematics.sampledMaxPressureAngle(cfg, 720);
  assert.equal(first.stage, second.stage);
  assert.equal(first.theta, second.theta);
  assert.equal(first.angle, second.angle);
  assert.equal(first.stage, 0);
  assert.ok(first.theta > Math.PI && first.theta < Math.PI * 3 / 2, 'canonical tie representative is the first maximum for the lowest stage index');
  assert.ok(first.degrees < 30);
});

test('OpenSCAD assembly rotates camshaft and crank by the same pose used for follower lift', () => {
  const scad = fs.readFileSync(path.join(root, 'scad', 'wavecam_automaton_lab.scad'), 'utf8');
  assert.match(scad, /translate\(\[0, 0, shaft_axis_z\]\) rotate\(\[omega_deg, 0, 0\]\) camshaft\(\)/);
  assert.ok(scad.includes('translate([shaft_length / 2 - square_drive_length, 0, shaft_axis_z]) rotate([omega_deg, 0, 0]) crank()'));

  const omega = 20 * Math.PI / 180;
  const eccentricity = 4;
  const phaseShift = Math.PI / 4;
  for (let k = 0; k < 8; k += 1) {
    const initialCamZ = eccentricity * Math.sin(-k * phaseShift);
    const initialCamY = eccentricity * Math.cos(-k * phaseShift);
    const rotatedCamZ = initialCamY * Math.sin(omega) + initialCamZ * Math.cos(omega);
    const followerLift = eccentricity * Math.sin(omega - k * phaseShift);
    assert.ok(Math.abs(rotatedCamZ - followerLift) < 1e-12, `stage ${k} OpenSCAD follower/cam mismatch`);
  }
  assert.ok(Math.abs(eccentricity * Math.sin(omega) - 0) > 1.3, 'non-rotated control would show the original millimetre-scale pose error');
});

test('committed dist artifacts regenerate byte-for-byte including the canonical JSON manifest', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wavecam-generate-'));
  try {
    execFileSync(process.execPath, [path.join(root, 'scripts', 'generate.js'), '--out=' + tmp], {
      cwd: root,
      stdio: ['ignore', 'pipe', 'pipe']
    });
    const committedFiles = fs.readdirSync(path.join(root, 'dist')).sort();
    const regeneratedFiles = fs.readdirSync(tmp).sort();
    assert.deepEqual(regeneratedFiles, committedFiles);
    for (const file of committedFiles) {
      const committed = fs.readFileSync(path.join(root, 'dist', file));
      const regenerated = fs.readFileSync(path.join(tmp, file));
      assert.equal(regenerated.equals(committed), true, file + ' does not regenerate byte-for-byte');
    }
    const manifest = JSON.parse(fs.readFileSync(path.join(root, 'dist', 'manifest-n8-e4-p0p785398.json'), 'utf8'));
    assert.equal(manifest.configuration.crankTabletopClearance >= 4, true);
    assert.equal(manifest.kinematics.pressure.sampledStage, 0);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('committed binary STLs are print-ready single watertight shells with zero over-45 area', () => {
  const files = fs.readdirSync(path.join(root, 'dist')).filter(file => file.endsWith('.stl')).sort();
  assert.deepEqual(files, [
    'camshaft-n8-e4-p0p785398.stl',
    'crankHandle-n8-e4-p0p785398.stl',
    'followerRod-n8-e4-p0p785398.stl',
    'guidePlate-n8-e4-p0p785398.stl',
    'housingFrame-n8-e4-p0p785398.stl'
  ]);
  for (const file of files) {
    const report = printAudit.auditBinarySTL(fs.readFileSync(path.join(root, 'dist', file)));
    assert.deepEqual(printAudit.printabilityViolations(report, file), []);
    assert.equal(report.shells, 1, file + ' shell count');
    assert.equal(report.boundaryEdges, 0, file + ' boundary edges');
    assert.equal(report.nonManifoldEdges, 0, file + ' non-manifold edges');
    assert.equal(report.degenerateTriangles, 0, file + ' degenerate triangles');
    assert.equal(report.zmin, 0, file + ' z minimum');
    assert.ok(report.bedContactAreaMm2 > 0, file + ' planar bed contact');
    assert.equal(report.overhang.over45AreaMm2, 0, file + ' over-45 area');
  }
});

test('documented assembly rotation sweep has zero positive-volume inter-part collisions', () => {
  const cfg = config.normalizeConfig();
  const parts = modelMesh.buildAll(cfg);
  const result = assemblyAudit.auditAssembly(cfg, parts, 24);
  assert.equal(result.posesChecked, 24);
  assert.ok(result.trianglePairsTested > 50000, 'collision audit inspected substantial triangle candidates');
  assert.deepEqual(result.conflicts, []);
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'dist', 'manifest-n8-e4-p0p785398.json'), 'utf8'));
  assert.equal(manifest.validation.assembly.posesChecked, 24);
  assert.deepEqual(manifest.validation.assembly.conflicts, []);
});

test('binary STL round trip preserves the printability evidence encoded in committed artifacts', () => {
  const cfg = config.normalizeConfig();
  for (const [name, mesh] of Object.entries(modelMesh.buildAll(cfg))) {
    const report = printAudit.auditBinarySTL(Buffer.from(new Uint8Array(stl.encodeBinarySTL(mesh, 'wavecam-' + name))));
    assert.deepEqual(printAudit.printabilityViolations(report, name), []);
  }
});

test('collision detector catches planted partial and contained positive-volume overlaps', () => {
  const a = printAudit.flatMeshToWelded(modelMesh.rectilinearMesh([modelMesh.box(0, 2, 0, 2, 0, 2)], [], 'box-a'));
  const b = printAudit.flatMeshToWelded(modelMesh.rectilinearMesh([modelMesh.box(1, 3, 1, 3, 1, 3)], [], 'box-b'));
  const inside = printAudit.flatMeshToWelded(modelMesh.rectilinearMesh([modelMesh.box(0.5, 1.5, 0.5, 1.5, 0.5, 1.5)], [], 'inside-box'));
  const sa = assemblyAudit.prepareSolid(a);
  const sb = assemblyAudit.prepareSolid(b);
  const si = assemblyAudit.prepareSolid(inside);
  assert.equal(assemblyAudit.solidsIntersect(sa, sb).intersecting, true, 'one cubic millimetre partial box overlap');
  assert.equal(assemblyAudit.solidsIntersect(sa, si).intersecting, true, 'fully contained box overlap');
  const thin = printAudit.flatMeshToWelded(modelMesh.rectilinearMesh([modelMesh.box(1.6, 3, 1, 3, 1, 3)], [], 'thin-overlap-box'));
  assert.equal(assemblyAudit.solidsIntersect(sa, assemblyAudit.prepareSolid(thin)).intersecting, true, '0.4 mm grid-aligned overlap');
  const away = printAudit.flatMeshToWelded(modelMesh.rectilinearMesh([modelMesh.box(3, 4, 3, 4, 3, 4)], [], 'away-box'));
  assert.equal(assemblyAudit.solidsIntersect(sa, assemblyAudit.prepareSolid(away)).intersecting, false, 'separated boxes');
});

test('collision sweep catches every single missing guide-plate peg hole', () => {
  const cfg = config.normalizeConfig();
  const baseParts = modelMesh.buildAll(cfg);
  for (const missingX of [-1, 1]) for (const missingY of [-1, 1]) {
    const hx = cfg.guidePlateWidthX / 2, hy = cfg.guidePlateDepth / 2, hole = cfg.guidePegHoleWidth / 2;
    const positive = [modelMesh.box(-hx, hx, -hy, hy, 0, cfg.guidePlateThickness)];
    const subtract = [];
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      if (sx === missingX && sy === missingY) continue;
      subtract.push(modelMesh.box(sx * cfg.guidePostX - hole, sx * cfg.guidePostX + hole, sy * cfg.guidePostY - hole, sy * cfg.guidePostY + hole, -0.1, cfg.guidePlateThickness + 0.1));
    }
    for (const center of cfg.stageCenters) subtract.push(modelMesh.box(center - cfg.channelWidthX / 2, center + cfg.channelWidthX / 2, -cfg.channelWidthY / 2, cfg.channelWidthY / 2, -0.1, cfg.guidePlateThickness + 0.1));
    const parts = Object.assign({}, baseParts, { guidePlate: modelMesh.rectilinearMesh(positive, subtract, 'missing-one-peg-hole') });
    const posed = assemblyAudit.posedParts(cfg, parts, 0);
    const hit = assemblyAudit.solidsIntersect(assemblyAudit.prepareSolid(posed.housingFrame), assemblyAudit.prepareSolid(posed.guidePlate));
    assert.equal(hit.intersecting, true, 'missing hole at ' + missingX + ',' + missingY);
  }
});

