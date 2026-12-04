(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MeshTools = factory();
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  function vecAt(positions, index) {
    const o = index * 3;
    return [positions[o], positions[o + 1], positions[o + 2]];
  }
  function cross(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  }
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }

  function signedVolume(mesh) {
    let volume = 0;
    for (let f = 0; f < mesh.faces.length; f += 3) {
      const a = vecAt(mesh.positions, mesh.faces[f]);
      const b = vecAt(mesh.positions, mesh.faces[f + 1]);
      const c = vecAt(mesh.positions, mesh.faces[f + 2]);
      volume += dot(a, cross(b, c)) / 6;
    }
    return volume;
  }

  function triangleAreaSquared(mesh, faceOffset) {
    const a = vecAt(mesh.positions, mesh.faces[faceOffset]);
    const b = vecAt(mesh.positions, mesh.faces[faceOffset + 1]);
    const c = vecAt(mesh.positions, mesh.faces[faceOffset + 2]);
    const n = cross(sub(b, a), sub(c, a));
    return dot(n, n) / 4;
  }

  class MeshBuilder {
    constructor() {
      this.positions = [];
      this.faces = [];
      this.vertexMap = new Map();
    }
    addVertex(x, y, z) {
      const key = x.toFixed(9) + ',' + y.toFixed(9) + ',' + z.toFixed(9);
      const existing = this.vertexMap.get(key);
      if (existing !== undefined) return existing;
      const index = this.positions.length / 3;
      this.positions.push(x, y, z);
      this.vertexMap.set(key, index);
      return index;
    }
    addTriangle(a, b, c) {
      if (a === b || b === c || c === a) return;
      this.faces.push(a, b, c);
    }
    addQuad(a, b, c, d) {
      this.addTriangle(a, b, c);
      this.addTriangle(a, c, d);
    }
    finish(kind) {
      const mesh = {
        kind: kind || 'mesh',
        positions: this.positions.slice(),
        faces: this.faces.slice(),
        vertexCount: this.positions.length / 3,
        triangleCount: this.faces.length / 3
      };
      const volume = signedVolume(mesh);
      if (volume < 0) {
        for (let i = 0; i < mesh.faces.length; i += 3) {
          const tmp = mesh.faces[i + 1];
          mesh.faces[i + 1] = mesh.faces[i + 2];
          mesh.faces[i + 2] = tmp;
        }
      }
      mesh.volume = Math.abs(volume);
      return mesh;
    }
  }

  function edgeKey(a, b) { return a < b ? a + ':' + b : b + ':' + a; }

  function validateMesh(mesh, options) {
    const opts = options || {};
    const minArea = opts.minArea || 1e-12;
    const errors = [];
    const warnings = [];
    const edgeCounts = new Map();
    const oriented = new Map();
    let degenerateTriangles = 0;
    for (let i = 0; i < mesh.positions.length; i += 1) {
      if (!Number.isFinite(mesh.positions[i])) errors.push('non-finite vertex coordinate at flat index ' + i);
    }
    const faceCount = Math.floor(mesh.faces.length / 3);
    for (let f = 0; f < faceCount; f += 1) {
      const o = f * 3;
      const ids = [mesh.faces[o], mesh.faces[o + 1], mesh.faces[o + 2]];
      if (ids[0] === ids[1] || ids[1] === ids[2] || ids[2] === ids[0] || triangleAreaSquared(mesh, o) < minArea * minArea) degenerateTriangles += 1;
      for (let k = 0; k < 3; k += 1) {
        const a = ids[k];
        const b = ids[(k + 1) % 3];
        const key = edgeKey(a, b);
        edgeCounts.set(key, (edgeCounts.get(key) || 0) + 1);
        const dkey = a + '>' + b;
        oriented.set(dkey, (oriented.get(dkey) || 0) + 1);
      }
    }
    if (degenerateTriangles) errors.push(degenerateTriangles + ' degenerate triangles');
    let boundaryEdges = 0;
    let nonmanifoldEdges = 0;
    let orientationMismatches = 0;
    for (const entry of edgeCounts.entries()) {
      if (entry[1] === 1) boundaryEdges += 1;
      else if (entry[1] !== 2) nonmanifoldEdges += 1;
      else {
        const parts = entry[0].split(':').map(Number);
        const ab = oriented.get(parts[0] + '>' + parts[1]) || 0;
        const ba = oriented.get(parts[1] + '>' + parts[0]) || 0;
        if (ab !== 1 || ba !== 1) orientationMismatches += 1;
      }
    }
    if (boundaryEdges) errors.push(boundaryEdges + ' boundary edges');
    if (nonmanifoldEdges) errors.push(nonmanifoldEdges + ' non-manifold edge multiplicities');
    if (orientationMismatches) warnings.push(orientationMismatches + ' welded edges have non-opposite orientations');

    const incident = new Map();
    for (let f = 0; f < faceCount; f += 1) {
      const o = f * 3;
      const ids = [mesh.faces[o], mesh.faces[o + 1], mesh.faces[o + 2]];
      for (let k = 0; k < 3; k += 1) {
        const v = ids[k];
        if (!incident.has(v)) incident.set(v, []);
        incident.get(v).push([ids[(k + 1) % 3], ids[(k + 2) % 3]]);
      }
    }
    let nonmanifoldVertices = 0;
    for (const entry of incident.entries()) {
      const linkEdges = entry[1];
      const adjacency = new Map();
      for (const e of linkEdges) {
        for (const pair of [[e[0], e[1]], [e[1], e[0]]]) {
          if (!adjacency.has(pair[0])) adjacency.set(pair[0], []);
          adjacency.get(pair[0]).push(pair[1]);
        }
      }
      let valid = adjacency.size > 0;
      for (const neighbors of adjacency.values()) {
        if (neighbors.length !== 2) valid = false;
      }
      if (valid) {
        const start = adjacency.keys().next().value;
        let current = start;
        let previous = -1;
        let steps = 0;
        do {
          const neighbors = adjacency.get(current);
          const next = neighbors[0] === previous ? neighbors[1] : neighbors[0];
          previous = current;
          current = next;
          steps += 1;
          if (steps > linkEdges.length + 1) break;
        } while (current !== start);
        if (steps !== linkEdges.length) valid = false;
      }
      if (!valid) nonmanifoldVertices += 1;
    }
    if (nonmanifoldVertices) errors.push(nonmanifoldVertices + ' vertices have non-manifold links');

    const volume = signedVolume(mesh);
    if (!(volume > 0)) errors.push('signed mesh volume is not positive: ' + volume);

    const parent = new Array(faceCount);
    for (let i = 0; i < faceCount; i += 1) parent[i] = i;
    function find(x) {
      while (parent[x] !== x) {
        parent[x] = parent[parent[x]];
        x = parent[x];
      }
      return x;
    }
    function union(a, b) {
      const ra = find(a);
      const rb = find(b);
      if (ra !== rb) parent[rb] = ra;
    }
    const firstFaceByEdge = new Map();
    for (let f = 0; f < faceCount; f += 1) {
      const o = f * 3;
      const ids = [mesh.faces[o], mesh.faces[o + 1], mesh.faces[o + 2]];
      for (let k = 0; k < 3; k += 1) {
        const key = edgeKey(ids[k], ids[(k + 1) % 3]);
        if (firstFaceByEdge.has(key)) union(f, firstFaceByEdge.get(key));
        else firstFaceByEdge.set(key, f);
      }
    }
    const components = new Set();
    for (let f = 0; f < faceCount; f += 1) components.add(find(f));
    if (components.size !== 1) errors.push('mesh has ' + components.size + ' disconnected triangle components');
    return {
      pass: errors.length === 0,
      errors,
      warnings,
      stats: {
        vertices: mesh.vertexCount,
        triangles: mesh.triangleCount,
        edges: edgeCounts.size,
        boundaryEdges,
        nonmanifoldEdges,
        nonmanifoldVertices,
        orientationMismatches,
        connectedComponents: components.size,
        volume
      }
    };
  }

  return { MeshBuilder, signedVolume, validateMesh, cross, sub, dot };
});
