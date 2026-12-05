'use strict';

const pa = require('./printAudit');

const PLANE_TOLERANCE = 1e-6;
const CROSSING_TOLERANCE = 1e-6;

function rotateXPoint(p, theta) {
  const c = Math.cos(theta), s = Math.sin(theta);
  return [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c];
}
function translatePoint(p, t) { return [p[0] + t[0], p[1] + t[1], p[2] + t[2]]; }
function transformMesh(mesh, fn) {
  return { vertices: mesh.vertices.map(fn), faces: mesh.faces };
}
function printToAssemblyLocal(name, flatMesh, cfg) {
  const spec = require('./modelMesh').printTransforms(cfg)[name];
  const vertices = [];
  for (let i = 0; i < flatMesh.positions.length; i += 3) {
    const px = flatMesh.positions[i], py = flatMesh.positions[i + 1], pz = flatMesh.positions[i + 2];
    if (spec.type === 'identity') vertices.push([px, py, pz]);
    else vertices.push([pz + spec.xMin, px, py]);
  }
  const faces = [];
  for (let i = 0; i < flatMesh.faces.length; i += 3) faces.push([flatMesh.faces[i], flatMesh.faces[i + 1], flatMesh.faces[i + 2]]);
  return { vertices, faces };
}

function posedParts(cfg, printMeshes, theta) {
  const local = {};
  for (const name of Object.keys(printMeshes)) local[name] = printToAssemblyLocal(name, printMeshes[name], cfg);
  const out = {};
  out.housingFrame = local.housingFrame;
  out.guidePlate = transformMesh(local.guidePlate, p => translatePoint(p, [0, 0, cfg.guidePlateZ]));
  out.camshaft = transformMesh(local.camshaft, p => translatePoint(rotateXPoint(p, theta), [0, 0, cfg.shaftAxisZ]));
  out.crankHandle = transformMesh(local.crankHandle, p => translatePoint(rotateXPoint(p, theta), [cfg.shaftLength / 2 - cfg.squareDriveLength , 0, cfg.shaftAxisZ]));
  for (let k = 0; k < cfg.stageCount; k += 1) {
    const lift = cfg.camEccentricity * Math.sin(theta - k * cfg.phaseShift);
    out['follower' + k] = transformMesh(local.followerRod, p => translatePoint(p, [cfg.stageCenters[k], 0, cfg.shaftAxisZ + cfg.camRadius + lift]));
  }
  return out;
}

function trianglesCross(a, b) {
  const normalB = pa.cross(pa.sub(b[1], b[0]), pa.sub(b[2], b[0]));
  const lengthB = Math.hypot(normalB[0], normalB[1], normalB[2]);
  if (!lengthB) return false;
  const unitB = normalB.map(v => v / lengthB);
  const offsetB = -pa.dot(unitB, b[0]);
  const distanceA = a.map(p => pa.dot(unitB, p) + offsetB);
  if (!(Math.max(...distanceA) > PLANE_TOLERANCE && Math.min(...distanceA) < -PLANE_TOLERANCE)) return false;
  const normalA = pa.cross(pa.sub(a[1], a[0]), pa.sub(a[2], a[0]));
  const lengthA = Math.hypot(normalA[0], normalA[1], normalA[2]);
  if (!lengthA) return false;
  const unitA = normalA.map(v => v / lengthA);
  const offsetA = -pa.dot(unitA, a[0]);
  const distanceB = b.map(p => pa.dot(unitA, p) + offsetA);
  if (!(Math.max(...distanceB) > PLANE_TOLERANCE && Math.min(...distanceB) < -PLANE_TOLERANCE)) return false;
  const line = pa.cross(unitA, unitB);
  const lineLength = Math.hypot(line[0], line[1], line[2]);
  if (lineLength < 1e-9) return false;
  const direction = line.map(v => v / lineLength);
  const interval = (triangle, distance) => {
    const parameters = [];
    for (let i = 0; i < 3; i += 1) {
      const j = (i + 1) % 3;
      if (distance[i] * distance[j] >= 0) continue;
      const t = distance[i] / (distance[i] - distance[j]);
      const p = [
        triangle[i][0] + (triangle[j][0] - triangle[i][0]) * t,
        triangle[i][1] + (triangle[j][1] - triangle[i][1]) * t,
        triangle[i][2] + (triangle[j][2] - triangle[i][2]) * t
      ];
      parameters.push(pa.dot(p, direction));
    }
    return parameters.length >= 2 ? [Math.min(...parameters), Math.max(...parameters)] : null;
  };
  const spanA = interval(a, distanceA);
  const spanB = interval(b, distanceB);
  if (!spanA || !spanB) return false;
  return Math.min(spanA[1], spanB[1]) - Math.max(spanA[0], spanB[0]) > CROSSING_TOLERANCE;
}

class TriangleGrid {
  constructor(mesh, geometry, cellSize) {
    this.mesh = mesh;
    this.geometry = geometry;
    this.cellSize = cellSize || 5;
    this.cells = new Map();
    this.stamp = new Int32Array(mesh.faces.length);
    this.stampId = 0;
    for (let f = 0; f < mesh.faces.length; f += 1) {
      const min = geometry.mins[f], max = geometry.maxs[f], cell = this.cellSize;
      for (let i = Math.floor(min[0] / cell); i <= Math.floor(max[0] / cell); i += 1) {
        for (let j = Math.floor(min[1] / cell); j <= Math.floor(max[1] / cell); j += 1) {
          for (let k = Math.floor(min[2] / cell); k <= Math.floor(max[2] / cell); k += 1) {
            const key = i + ',' + j + ',' + k;
            const bucket = this.cells.get(key);
            if (bucket) bucket.push(f);
            else this.cells.set(key, [f]);
          }
        }
      }
    }
  }
  forEachInBox(min, max, callback) {
    const cell = this.cellSize;
    const id = ++this.stampId;
    for (let i = Math.floor(min[0] / cell); i <= Math.floor(max[0] / cell); i += 1) {
      for (let j = Math.floor(min[1] / cell); j <= Math.floor(max[1] / cell); j += 1) {
        for (let k = Math.floor(min[2] / cell); k <= Math.floor(max[2] / cell); k += 1) {
          const bucket = this.cells.get(i + ',' + j + ',' + k);
          if (!bucket) continue;
          for (const f of bucket) {
            if (this.stamp[f] === id) continue;
            this.stamp[f] = id;
            callback(f);
          }
        }
      }
    }
  }
}

function prepareSolid(mesh) {
  const geometry = pa.faceGeometry(mesh);
  const out = { mesh, geometry };
  out.grid = new TriangleGrid(mesh, geometry);
  out.min = [Infinity, Infinity, Infinity];
  out.max = [-Infinity, -Infinity, -Infinity];
  for (const p of mesh.vertices) for (let i = 0; i < 3; i += 1) {
    out.min[i] = Math.min(out.min[i], p[i]);
    out.max[i] = Math.max(out.max[i], p[i]);
  }
  return out;
}

function boxesOverlap(a, b) {
  for (let i = 0; i < 3; i += 1) {
    if (a.min[i] > b.max[i] + 1e-9 || b.min[i] > a.max[i] + 1e-9) return false;
  }
  return true;
}

function windingNumber(point, solid) {
  let sum = 0;
  const [px, py, pz] = point;
  for (const [i, j, k] of solid.mesh.faces) {
    const a = solid.mesh.vertices[i], b = solid.mesh.vertices[j], c = solid.mesh.vertices[k];
    const ax = a[0] - px, ay = a[1] - py, az = a[2] - pz;
    const bx = b[0] - px, by = b[1] - py, bz = b[2] - pz;
    const cx = c[0] - px, cy = c[1] - py, cz = c[2] - pz;
    const la = Math.hypot(ax, ay, az), lb = Math.hypot(bx, by, bz), lc = Math.hypot(cx, cy, cz);
    if (la < 1e-12 || lb < 1e-12 || lc < 1e-12) continue;
    const numerator = ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
    const denominator = la * lb * lc + (ax * bx + ay * by + az * bz) * lc + (bx * cx + by * cy + bz * cz) * la + (cx * ax + cy * ay + cz * az) * lb;
    sum += 2 * Math.atan2(numerator, denominator);
  }
  return Math.round(sum / (4 * Math.PI));
}

function interiorProbes(solid, count) {
  const probes = [];
  const total = solid.mesh.faces.length;
  for (let i = 0; i < count && i < total; i += 1) {
    const f = Math.floor(i * total / count);
    const n = solid.geometry.normals[f];
    if (!(Math.hypot(n[0], n[1], n[2]) > 0)) continue;
    const c = solid.geometry.centroids[f];
    const p = [c[0] - n[0] * 0.1, c[1] - n[1] * 0.1, c[2] - n[2] * 0.1];
    if (windingNumber(p, solid) !== 0) probes.push(p);
  }
  return probes;
}

function solidsIntersect(a, b) {
  if (!boxesOverlap(a, b)) return { intersecting: false, kind: null, tested: 0 };
  let tested = 0;
  for (let f = 0; f < a.mesh.faces.length; f += 1) {
    const min = a.geometry.mins[f], max = a.geometry.maxs[f];
    let found = null;
    b.grid.forEachInBox([min[0] - 1e-9, min[1] - 1e-9, min[2] - 1e-9], [max[0] + 1e-9, max[1] + 1e-9, max[2] + 1e-9], g => {
      if (found) return;
      const omin = b.geometry.mins[g], omax = b.geometry.maxs[g];
      if (min[0] > omax[0] + 1e-9 || omin[0] > max[0] + 1e-9) return;
      if (min[1] > omax[1] + 1e-9 || omin[1] > max[1] + 1e-9) return;
      if (min[2] > omax[2] + 1e-9 || omin[2] > max[2] + 1e-9) return;
      tested += 1;
      const ta = a.mesh.faces[f].map(v => a.mesh.vertices[v]);
      const tb = b.mesh.faces[g].map(v => b.mesh.vertices[v]);
      if (trianglesCross(ta, tb)) found = [f, g];
    });
    if (found) return { intersecting: true, kind: 'boundary crossing', pair: found, tested };
  }
  for (const p of interiorProbes(a, 64)) if (p[0] >= b.min[0] && p[0] <= b.max[0] && p[1] >= b.min[1] && p[1] <= b.max[1] && p[2] >= b.min[2] && p[2] <= b.max[2] && windingNumber(p, b) !== 0) return { intersecting: true, kind: 'a inside b', tested };
  for (const p of interiorProbes(b, 64)) if (p[0] >= a.min[0] && p[0] <= a.max[0] && p[1] >= a.min[1] && p[1] <= a.max[1] && p[2] >= a.min[2] && p[2] <= a.max[2] && windingNumber(p, a) !== 0) return { intersecting: true, kind: 'b inside a', tested };
  return { intersecting: false, kind: null, tested };
}

function collisionPairs(cfg) {
  const pairs = [
    ['camshaft/housingFrame', 'camshaft', 'housingFrame'],
    ['camshaft/guidePlate', 'camshaft', 'guidePlate'],
    ['crank/camshaft', 'crankHandle', 'camshaft'],
    ['crank/housingFrame', 'crankHandle', 'housingFrame'],
    ['guidePlate/housingFrame', 'guidePlate', 'housingFrame']
  ];
  for (let k = 0; k < cfg.stageCount; k += 1) {
    pairs.push(['follower' + k + '/camshaft', 'follower' + k, 'camshaft']);
    pairs.push(['follower' + k + '/guidePlate', 'follower' + k, 'guidePlate']);
    pairs.push(['follower' + k + '/housingFrame', 'follower' + k, 'housingFrame']);
    if (k) pairs.push(['follower' + (k - 1) + '/follower' + k, 'follower' + (k - 1), 'follower' + k]);
  }
  return pairs;
}

function auditAssembly(cfg, printMeshes, steps) {
  const count = Math.max(4, Math.round(steps || 24));
  const conflicts = [];
  let trianglePairsTested = 0;
  for (let step = 0; step < count; step += 1) {
    const theta = Math.PI * 2 * step / count;
    const raw = posedParts(cfg, printMeshes, theta);
    const solids = {};
    for (const name of Object.keys(raw)) solids[name] = prepareSolid(raw[name]);
    for (const [label, a, b] of collisionPairs(cfg)) {
      const result = solidsIntersect(solids[a], solids[b]);
      trianglePairsTested += result.tested;
      if (result.intersecting) conflicts.push({ theta, pair: label, kind: result.kind });
    }
  }
  return { posesChecked: count, trianglePairsTested, conflicts };
}

module.exports = { printToAssemblyLocal, posedParts, prepareSolid, solidsIntersect, auditAssembly, collisionPairs, trianglesCross, windingNumber, interiorProbes };
