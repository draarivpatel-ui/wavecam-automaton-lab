(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./mesh'));
  else root.WaveCamMeshes = factory(root.MeshTools);
})(typeof self !== 'undefined' ? self : globalThis, function (meshTools) {
  'use strict';

  function box(x0, x1, y0, y1, z0, z1) {
    return { x0, x1, y0, y1, z0, z1 };
  }

  function uniqSorted(values) {
    const sorted = values.slice().sort((a, b) => a - b);
    const out = [];
    for (const v of sorted) {
      if (!out.length || Math.abs(v - out[out.length - 1]) > 1e-9) out.push(v);
    }
    return out;
  }

  function insideBox(b, x, y, z) {
    return x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1 && z >= b.z0 && z <= b.z1;
  }

  function rectilinearMesh(positiveBoxes, subtractBoxes, kind) {
    const xs = [];
    const ys = [];
    const zs = [];
    for (const b of positiveBoxes.concat(subtractBoxes || [])) {
      xs.push(b.x0, b.x1);
      ys.push(b.y0, b.y1);
      zs.push(b.z0, b.z1);
    }
    const x = uniqSorted(xs);
    const y = uniqSorted(ys);
    const z = uniqSorted(zs);
    const nx = x.length - 1;
    const ny = y.length - 1;
    const nz = z.length - 1;
    const occ = new Uint8Array(nx * ny * nz);
    function idx(i, j, k) { return (k * ny + j) * nx + i; }
    for (let k = 0; k < nz; k += 1) {
      const zc = (z[k] + z[k + 1]) / 2;
      for (let j = 0; j < ny; j += 1) {
        const yc = (y[j] + y[j + 1]) / 2;
        for (let i = 0; i < nx; i += 1) {
          const xc = (x[i] + x[i + 1]) / 2;
          let solid = false;
          for (const b of positiveBoxes) if (insideBox(b, xc, yc, zc)) { solid = true; break; }
          if (solid) for (const b of subtractBoxes || []) if (insideBox(b, xc, yc, zc)) { solid = false; break; }
          if (solid) occ[idx(i, j, k)] = 1;
        }
      }
    }
    function isOcc(i, j, k) {
      return i >= 0 && i < nx && j >= 0 && j < ny && k >= 0 && k < nz && occ[idx(i, j, k)] === 1;
    }

    const builder = new meshTools.MeshBuilder();
    function vid(xv, yv, zv) { return builder.addVertex(xv, yv, zv); }
    function faceXPlus(xv, y0, y1, z0, z1) {
      builder.addQuad(vid(xv, y0, z0), vid(xv, y1, z0), vid(xv, y1, z1), vid(xv, y0, z1));
    }
    function faceXMinus(xv, y0, y1, z0, z1) {
      builder.addQuad(vid(xv, y0, z0), vid(xv, y0, z1), vid(xv, y1, z1), vid(xv, y1, z0));
    }
    function faceYPlus(x0, x1, yv, z0, z1) {
      builder.addQuad(vid(x0, yv, z0), vid(x0, yv, z1), vid(x1, yv, z1), vid(x1, yv, z0));
    }
    function faceYMinus(x0, x1, yv, z0, z1) {
      builder.addQuad(vid(x0, yv, z0), vid(x1, yv, z0), vid(x1, yv, z1), vid(x0, yv, z1));
    }
    function faceZPlus(x0, x1, y0, y1, zv) {
      builder.addQuad(vid(x0, y0, zv), vid(x1, y0, zv), vid(x1, y1, zv), vid(x0, y1, zv));
    }
    function faceZMinus(x0, x1, y0, y1, zv) {
      builder.addQuad(vid(x0, y0, zv), vid(x0, y1, zv), vid(x1, y1, zv), vid(x1, y0, zv));
    }

    for (let k = 0; k < nz; k += 1) {
      for (let j = 0; j < ny; j += 1) {
        for (let i = 0; i < nx; i += 1) {
          if (!isOcc(i, j, k)) continue;
          const x0 = x[i], x1 = x[i + 1];
          const y0 = y[j], y1 = y[j + 1];
          const z0 = z[k], z1 = z[k + 1];
          if (!isOcc(i + 1, j, k)) faceXPlus(x1, y0, y1, z0, z1);
          if (!isOcc(i - 1, j, k)) faceXMinus(x0, y0, y1, z0, z1);
          if (!isOcc(i, j + 1, k)) faceYPlus(x0, x1, y1, z0, z1);
          if (!isOcc(i, j - 1, k)) faceYMinus(x0, x1, y0, z0, z1);
          if (!isOcc(i, j, k + 1)) faceZPlus(x0, x1, y0, y1, z1);
          if (!isOcc(i, j, k - 1)) faceZMinus(x0, x1, y0, y1, z0);
        }
      }
    }
    return builder.finish(kind || 'rectilinear-occupancy');
  }

  function ringRadius(shape, radius, angle) {
    if (shape === 'square') {
      const c = Math.abs(Math.cos(angle));
      const s = Math.abs(Math.sin(angle));
      return radius / Math.max(c, s);
    }
    return radius;
  }

  function addRing(builder, station, segments) {
    const ids = [];
    for (let j = 0; j < segments; j += 1) {
      const a = Math.PI * 2 * j / segments;
      const r = ringRadius(station.shape, station.radius, a);
      ids.push(builder.addVertex(
        station.x,
        station.cy + r * Math.cos(a),
        station.cz + r * Math.sin(a)
      ));
    }
    return ids;
  }

  function shaftStation(x, cfg, shape) {
    return {
      x,
      cy: 0,
      cz: 0,
      radius: shape === 'square' ? cfg.squareDriveSize / 2 : cfg.shaftRadius,
      shape: shape || 'circle'
    };
  }

  function camStation(x, cfg, stageIndex) {
    const a = -stageIndex * cfg.phaseShift;
    return {
      x,
      cy: cfg.camEccentricity * Math.cos(a),
      cz: cfg.camEccentricity * Math.sin(a),
      radius: cfg.camRadius,
      shape: 'circle'
    };
  }

  function buildCamshaftMesh(cfg) {
    const builder = new meshTools.MeshBuilder();
    const stations = [];
    const xMin = -cfg.shaftLength / 2;
    const xMax = cfg.shaftLength / 2;
    const squareStart = xMax - cfg.squareDriveLength;
    let lastX = xMin;
    stations.push(shaftStation(xMin, cfg));
    for (let k = 0; k < cfg.stageCount; k += 1) {
      const center = cfg.stageCenters[k];
      const start = center - cfg.camThickness / 2;
      const end = center + cfg.camThickness / 2;
      if (start > lastX + 1e-9) stations.push(shaftStation(start, cfg));
      stations.push(camStation(start, cfg, k));
      stations.push(camStation(end, cfg, k));
      stations.push(shaftStation(end, cfg));
      lastX = end;
    }
    if (squareStart > lastX + 1e-9) stations.push(shaftStation(squareStart, cfg));
    stations.push(shaftStation(squareStart, cfg, 'square'));
    stations.push(shaftStation(xMax, cfg, 'square'));

    const rings = stations.map(st => addRing(builder, st, cfg.meshSegments));
    for (let s = 0; s < rings.length - 1; s += 1) {
      for (let j = 0; j < cfg.meshSegments; j += 1) {
        const j1 = (j + 1) % cfg.meshSegments;
        builder.addQuad(rings[s][j], rings[s][j1], rings[s + 1][j1], rings[s + 1][j]);
      }
    }
    function cap(stationIndex, outwardPositiveX) {
      const st = stations[stationIndex];
      const center = builder.addVertex(st.x, st.cy, st.cz);
      const ring = rings[stationIndex];
      for (let j = 0; j < cfg.meshSegments; j += 1) {
        const j1 = (j + 1) % cfg.meshSegments;
        if (outwardPositiveX) builder.addTriangle(center, ring[j], ring[j1]);
        else builder.addTriangle(center, ring[j1], ring[j]);
      }
    }
    cap(0, false);
    cap(stations.length - 1, true);
    return builder.finish('phase-shifted-eccentric-camshaft');
  }

  function buildFollowerRodMesh(cfg) {
    const xStem = cfg.followerThicknessX / 2;
    const xFoot = cfg.followerFootWidthX / 2;
    const yStem = cfg.followerStemWidthY / 2;
    const yFoot = cfg.followerFootWidthY / 2;
    const yTop = cfg.followerTopWidthY / 2;
    const footH = cfg.followerFootHeight;
    const topH = cfg.followerTopHeight;
    const h = cfg.followerHeight;
    const positiveBoxes = [
      box(-xFoot, xFoot, -yFoot, yFoot, 0, footH),
      box(-xStem, xStem, -yStem, yStem, footH - 1, h - topH + 1),
      box(-xStem, xStem, -yTop, yTop, h - topH, h)
    ];
    const subtractBoxes = [
      box(-xStem - 0.5, xStem + 0.5, -cfg.followerSlotWidthY / 2, cfg.followerSlotWidthY / 2, cfg.followerSlotBottomZ, cfg.followerSlotTopZ)
    ];
    return rectilinearMesh(positiveBoxes, subtractBoxes, 'slotted-flat-face-follower-rod');
  }

  function buildHousingFrameMesh(cfg) {
    const xOuter = cfg.housingX / 2;
    const xInner = cfg.innerX / 2;
    const yOuter = cfg.housingY / 2;
    const wall = cfg.housingWall;
    const base = cfg.baseThickness;
    const top = cfg.endWallHeight;
    const gz = cfg.guidePlateZ;
    const gt = cfg.guidePlateThickness;
    const gd = cfg.guidePlateDepth / 2;
    const overlap = 1;
    const positiveBoxes = [
      box(-xOuter, xOuter, -yOuter, yOuter, 0, base),
      box(-xOuter, -xInner, -yOuter, yOuter, 0, top),
      box(xInner, xOuter, -yOuter, yOuter, 0, top),
      box(-xInner - overlap, xInner + overlap, yInnerPositive(yOuter, wall, 1), yOuter, base, 14),
      box(-xInner - overlap, xInner + overlap, -yOuter, yInnerPositive(yOuter, wall, -1), base, 14),
      box(-xInner - overlap, xInner + overlap, -gd, gd, gz, gz + gt),
      box(-xInner - overlap, xInner + overlap, gd - 3, gd, gz - 4, gz + gt),
      box(-xInner - overlap, xInner + overlap, -gd, -gd + 3, gz - 4, gz + gt)
    ];
    function yInnerPositive(outer, width, sign) {
      return sign > 0 ? outer - width : -(outer - width);
    }

    const notchHalf = cfg.bearingNotchWidth / 2;
    const notchBottom = cfg.shaftAxisZ - cfg.shaftRadius;
    const subtractBoxes = [
      box(-xOuter - 0.1, -xInner + 0.1, -notchHalf, notchHalf, notchBottom, top + 0.1),
      box(xInner - 0.1, xOuter + 0.1, -notchHalf, notchHalf, notchBottom, top + 0.1)
    ];
    for (const center of cfg.stageCenters) {
      subtractBoxes.push(box(
        center - cfg.channelWidthX / 2,
        center + cfg.channelWidthX / 2,
        -cfg.channelWidthY / 2,
        cfg.channelWidthY / 2,
        gz - 0.1,
        gz + gt + 0.1
      ));
    }
    return rectilinearMesh(positiveBoxes, subtractBoxes, 'open-frame-housing-with-guide-channels');
  }

  function buildCrankHandleMesh(cfg) {
    const hubHalf = cfg.crankHubHalfWidth;
    const socketHalf = cfg.crankSocketWidth / 2;
    const armX0 = 2;
    const armX1 = armX0 + cfg.crankArmThicknessX;
    const armY = cfg.crankArmWidthY / 2;
    const armZ1 = cfg.crankArmLength + 2;
    const gripY = cfg.crankGripWidthY / 2;
    const gripZ0 = armZ1 - 6;
    const gripZ1 = gripZ0 + cfg.crankGripHeightZ;
    const positiveBoxes = [
      box(0, cfg.crankHubLength, -hubHalf, hubHalf, -hubHalf, hubHalf),
      box(armX0, armX1, -armY, armY, hubHalf - 3, armZ1),
      box(armX1 - 2, armX1 - 2 + cfg.crankGripLength, -gripY, gripY, gripZ0, gripZ1)
    ];
    const subtractBoxes = [
      box(-0.1, cfg.crankHubLength + 0.1, -socketHalf, socketHalf, -socketHalf, socketHalf)
    ];
    return rectilinearMesh(positiveBoxes, subtractBoxes, 'square-socket-crank-handle');
  }

  function bounds(mesh) {
    const out = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, minZ: Infinity, maxZ: -Infinity };
    for (let i = 0; i < mesh.positions.length; i += 3) {
      out.minX = Math.min(out.minX, mesh.positions[i]);
      out.maxX = Math.max(out.maxX, mesh.positions[i]);
      out.minY = Math.min(out.minY, mesh.positions[i + 1]);
      out.maxY = Math.max(out.maxY, mesh.positions[i + 1]);
      out.minZ = Math.min(out.minZ, mesh.positions[i + 2]);
      out.maxZ = Math.max(out.maxZ, mesh.positions[i + 2]);
    }
    out.sizeX = out.maxX - out.minX;
    out.sizeY = out.maxY - out.minY;
    out.sizeZ = out.maxZ - out.minZ;
    return out;
  }

  function buildAll(cfg) {
    return {
      camshaft: buildCamshaftMesh(cfg),
      followerRod: buildFollowerRodMesh(cfg),
      housingFrame: buildHousingFrameMesh(cfg),
      crankHandle: buildCrankHandleMesh(cfg)
    };
  }

  return {
    box,
    rectilinearMesh,
    buildCamshaftMesh,
    buildFollowerRodMesh,
    buildHousingFrameMesh,
    buildCrankHandleMesh,
    buildAll,
    bounds
  };
});
