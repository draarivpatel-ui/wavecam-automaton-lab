(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WaveCamPrintAudit = factory();
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  const MAX_OVERHANG_DEG = 45;
  const OVERHANG_Z_FLOOR = 0.25;

  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }

  function parseBinarySTL(buffer) {
    const view = buffer instanceof DataView ? buffer : new DataView(buffer.buffer || buffer, buffer.byteOffset || 0, (buffer.byteLength !== undefined ? buffer.byteLength : buffer.byteLength));
    const count = view.getUint32(80, true);
    if (view.byteLength !== 84 + count * 50) throw new Error('binary STL byte length does not match its triangle count');
    const triangles = [];
    for (let t = 0; t < count; t += 1) {
      let o = 84 + t * 50;
      const normal = [view.getFloat32(o, true), view.getFloat32(o + 4, true), view.getFloat32(o + 8, true)];
      o += 12;
      const vertices = [];
      for (let v = 0; v < 3; v += 1) {
        vertices.push([view.getFloat32(o, true), view.getFloat32(o + 4, true), view.getFloat32(o + 8, true)]);
        o += 12;
      }
      triangles.push({ normal, vertices });
    }
    return { triangles, count };
  }

  function weldParsedSTL(parsed) {
    const vertices = [];
    const faces = [];
    const index = new Map();
    for (const tri of parsed.triangles) {
      const face = [];
      for (const p of tri.vertices) {
        const key = p[0] + ',' + p[1] + ',' + p[2];
        let id = index.get(key);
        if (id === undefined) {
          id = vertices.length;
          vertices.push([p[0], p[1], p[2]]);
          index.set(key, id);
        }
        face.push(id);
      }
      faces.push(face);
    }
    return { vertices, faces };
  }

  function flatMeshToWelded(mesh) {
    const vertices = [];
    for (let i = 0; i < mesh.positions.length; i += 3) vertices.push([mesh.positions[i], mesh.positions[i + 1], mesh.positions[i + 2]]);
    const faces = [];
    for (let i = 0; i < mesh.faces.length; i += 3) faces.push([mesh.faces[i], mesh.faces[i + 1], mesh.faces[i + 2]]);
    return { vertices, faces };
  }

  function faceGeometry(mesh) {
    const normals = [];
    const areas = new Float64Array(mesh.faces.length);
    const centroids = [];
    const mins = [];
    const maxs = [];
    for (let f = 0; f < mesh.faces.length; f += 1) {
      const [ia, ib, ic] = mesh.faces[f];
      const a = mesh.vertices[ia], b = mesh.vertices[ib], c = mesh.vertices[ic];
      const n = cross(sub(b, a), sub(c, a));
      const len = Math.hypot(n[0], n[1], n[2]);
      areas[f] = len / 2;
      normals.push(len ? [n[0] / len, n[1] / len, n[2] / len] : [0, 0, 0]);
      centroids.push([(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3]);
      mins.push([Math.min(a[0], b[0], c[0]), Math.min(a[1], b[1], c[1]), Math.min(a[2], b[2], c[2])]);
      maxs.push([Math.max(a[0], b[0], c[0]), Math.max(a[1], b[1], c[1]), Math.max(a[2], b[2], c[2])]);
    }
    return { normals, areas, centroids, mins, maxs };
  }

  function signedVolume(mesh) {
    let volume = 0;
    for (const f of mesh.faces) {
      const a = mesh.vertices[f[0]], b = mesh.vertices[f[1]], c = mesh.vertices[f[2]];
      volume += dot(a, cross(b, c)) / 6;
    }
    return volume;
  }

  function topologyAudit(mesh) {
    const edgeCounts = new Map();
    const directed = new Map();
    const duplicate = new Set();
    let duplicates = 0;
    let degenerate = 0;
    const geometry = faceGeometry(mesh);
    for (let f = 0; f < mesh.faces.length; f += 1) {
      const face = mesh.faces[f];
      if (geometry.areas[f] < 1e-12 || face[0] === face[1] || face[1] === face[2] || face[2] === face[0]) degenerate += 1;
      const dkey = face.slice().sort((a, b) => a - b).join(':');
      if (duplicate.has(dkey)) duplicates += 1;
      duplicate.add(dkey);
      for (let k = 0; k < 3; k += 1) {
        const a = face[k], b = face[(k + 1) % 3];
        const key = a < b ? a + ':' + b : b + ':' + a;
        edgeCounts.set(key, (edgeCounts.get(key) || 0) + 1);
        directed.set(a + '>' + b, (directed.get(a + '>' + b) || 0) + 1);
      }
    }
    let boundary = 0, nonManifold = 0, orientationMismatch = 0;
    for (const [key, count] of edgeCounts) {
      if (count === 1) boundary += 1;
      else if (count !== 2) nonManifold += 1;
      else {
        const [a, b] = key.split(':').map(Number);
        if ((directed.get(a + '>' + b) || 0) !== 1 || (directed.get(b + '>' + a) || 0) !== 1) orientationMismatch += 1;
      }
    }
    const parent = mesh.faces.map((_, i) => i);
    function find(x) { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; }
    function union(a, b) { const ra = find(a), rb = find(b); if (ra !== rb) parent[rb] = ra; }
    const first = new Map();
    for (let f = 0; f < mesh.faces.length; f += 1) {
      const face = mesh.faces[f];
      for (let k = 0; k < 3; k += 1) {
        const a = face[k], b = face[(k + 1) % 3];
        const key = a < b ? a + ':' + b : b + ':' + a;
        if (first.has(key)) union(f, first.get(key));
        else first.set(key, f);
      }
    }
    const shells = new Set();
    for (let f = 0; f < mesh.faces.length; f += 1) shells.add(find(f));
    return {
      vertices: mesh.vertices.length,
      triangles: mesh.faces.length,
      edges: edgeCounts.size,
      shells: shells.size,
      boundaryEdges: boundary,
      nonManifoldEdges: nonManifold,
      orientationMismatchEdges: orientationMismatch,
      degenerateTriangles: degenerate,
      duplicateTriangles: duplicates,
      signedVolumeMm3: signedVolume(mesh)
    };
  }

  function bedAudit(mesh, geometry) {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const p of mesh.vertices) {
      minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]);
      minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]);
      minZ = Math.min(minZ, p[2]); maxZ = Math.max(maxZ, p[2]);
    }
    let bedContactAreaMm2 = 0;
    let bedTriangles = 0;
    for (let f = 0; f < mesh.faces.length; f += 1) {
      if (mesh.faces[f].every(v => Math.abs(mesh.vertices[v][2] - minZ) <= 1e-6)) {
        bedContactAreaMm2 += geometry.areas[f];
        bedTriangles += 1;
      }
    }
    return { bounds: { minX, maxX, minY, maxY, minZ, maxZ }, zmin: minZ, zmax: maxZ, bedContactAreaMm2, bedTriangles };
  }

  function overhangAudit(geometry, maxAngleDeg) {
    const limit = maxAngleDeg || MAX_OVERHANG_DEG;
    let downAreaAboveBedMm2 = 0;
    let over45AreaMm2 = 0;
    let over45Triangles = 0;
    let maxDownwardAngleDeg = 0;
    for (let f = 0; f < geometry.normals.length; f += 1) {
      const n = geometry.normals[f];
      if (!(n[2] < -1e-9) || !(geometry.centroids[f][2] > OVERHANG_Z_FLOOR)) continue;
      const angle = Math.atan2(Math.abs(n[2]), Math.hypot(n[0], n[1])) * 180 / Math.PI;
      downAreaAboveBedMm2 += geometry.areas[f];
      maxDownwardAngleDeg = Math.max(maxDownwardAngleDeg, angle);
      if (angle > limit) {
        over45AreaMm2 += geometry.areas[f];
        over45Triangles += 1;
      }
    }
    return { downAreaAboveBedMm2, over45AreaMm2, over45Triangles, maxDownwardAngleDeg };
  }

  function auditWeldedMesh(mesh) {
    const finite = mesh.vertices.every(p => p.every(Number.isFinite));
    const geometry = faceGeometry(mesh);
    return Object.assign({ finite }, topologyAudit(mesh), bedAudit(mesh, geometry), { overhang: overhangAudit(geometry) });
  }

  function auditBinarySTL(buffer) {
    return auditWeldedMesh(weldParsedSTL(parseBinarySTL(buffer)));
  }

  function printabilityViolations(report, label) {
    const out = [];
    if (!report.finite) out.push('non-finite vertices');
    if (report.shells !== 1) out.push(report.shells + ' shells instead of 1');
    if (report.boundaryEdges) out.push(report.boundaryEdges + ' boundary edges');
    if (report.nonManifoldEdges) out.push(report.nonManifoldEdges + ' non-manifold edges');
    if (report.orientationMismatchEdges) out.push(report.orientationMismatchEdges + ' misoriented edges');
    if (report.degenerateTriangles) out.push(report.degenerateTriangles + ' degenerate triangles');
    if (report.duplicateTriangles) out.push(report.duplicateTriangles + ' duplicate triangles');
    if (!(report.signedVolumeMm3 > 0)) out.push('positive volume is missing');
    if (Math.abs(report.zmin) > 1e-6) out.push('zmin ' + report.zmin + ' is not 0');
    if (!(report.bedContactAreaMm2 > 0)) out.push('no planar bed contact');
    if (report.overhang.over45AreaMm2 > 0) out.push(report.overhang.over45AreaMm2.toFixed(6) + ' mm^2 over 45 degrees');
    return out.map(row => label + ': ' + row);
  }

  function round(value, digits) {
    const scale = Math.pow(10, digits === undefined ? 6 : digits);
    return Math.round(value * scale) / scale;
  }

  function manifestAudit(report) {
    return {
      shells: report.shells,
      boundaryEdges: report.boundaryEdges,
      nonManifoldEdges: report.nonManifoldEdges,
      orientationMismatchEdges: report.orientationMismatchEdges,
      degenerateTriangles: report.degenerateTriangles,
      duplicateTriangles: report.duplicateTriangles,
      zmin: round(report.zmin),
      bedContactAreaMm2: round(report.bedContactAreaMm2),
      over45AreaMm2: round(report.overhang.over45AreaMm2),
      over45Triangles: report.overhang.over45Triangles,
      maxDownwardAngleDeg: round(report.overhang.maxDownwardAngleDeg)
    };
  }

  return {
    MAX_OVERHANG_DEG,
    OVERHANG_Z_FLOOR,
    parseBinarySTL,
    weldParsedSTL,
    flatMeshToWelded,
    faceGeometry,
    signedVolume,
    topologyAudit,
    bedAudit,
    overhangAudit,
    auditWeldedMesh,
    auditBinarySTL,
    printabilityViolations,
    manifestAudit,
    sub,
    cross,
    dot
  };
});
