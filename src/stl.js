(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./mesh'));
  else root.BinarySTL = factory(root.MeshTools);
})(typeof self !== 'undefined' ? self : globalThis, function (meshTools) {
  'use strict';

  function writeAsciiHeader(view, text) {
    for (let i = 0; i < 80; i += 1) view.setUint8(i, 32);
    const clean = String(text || 'wavecam automaton').replace(/[^\x20-\x7e]/g, ' ').slice(0, 79);
    for (let i = 0; i < clean.length; i += 1) view.setUint8(i, clean.charCodeAt(i));
  }
  function vertex(mesh, index) {
    const o = index * 3;
    return [mesh.positions[o], mesh.positions[o + 1], mesh.positions[o + 2]];
  }
  function normalFor(a, b, c) {
    const n = meshTools.cross(meshTools.sub(b, a), meshTools.sub(c, a));
    const len = Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]);
    return len > 0 ? [n[0] / len, n[1] / len, n[2] / len] : [0, 0, 0];
  }
  function encodeBinarySTL(mesh, solidName) {
    const triangles = Math.floor(mesh.faces.length / 3);
    const buffer = new ArrayBuffer(84 + triangles * 50);
    const view = new DataView(buffer);
    writeAsciiHeader(view, solidName || mesh.kind);
    view.setUint32(80, triangles, true);
    let offset = 84;
    for (let f = 0; f < triangles; f += 1) {
      const a = vertex(mesh, mesh.faces[f * 3]);
      const b = vertex(mesh, mesh.faces[f * 3 + 1]);
      const c = vertex(mesh, mesh.faces[f * 3 + 2]);
      for (const v of [normalFor(a, b, c), a, b, c]) {
        view.setFloat32(offset, v[0], true); offset += 4;
        view.setFloat32(offset, v[1], true); offset += 4;
        view.setFloat32(offset, v[2], true); offset += 4;
      }
      view.setUint16(offset, 0, true);
      offset += 2;
    }
    return buffer;
  }
  function stlByteLength(mesh) {
    return 84 + Math.floor(mesh.faces.length / 3) * 50;
  }
  return { encodeBinarySTL, stlByteLength };
});
