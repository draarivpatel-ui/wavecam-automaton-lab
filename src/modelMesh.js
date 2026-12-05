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

  function shaftStation(x, cfg, shape, radius) {
    return {
      x,
      cy: 0,
      cz: 0,
      radius: radius === undefined ? (shape === 'square' ? cfg.squareDriveSize / 2 : cfg.shaftRadius) : radius,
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

  function neckStation(x, cfg, stageIndex) {
    const a0 = -stageIndex * cfg.phaseShift;
    const a1 = -(stageIndex + 1) * cfg.phaseShift;
    return {
      x,
      cy: cfg.camEccentricity * (Math.cos(a0) + Math.cos(a1)) / 2,
      cz: cfg.camEccentricity * (Math.sin(a0) + Math.sin(a1)) / 2,
      radius: cfg.camNeckRadius,
      shape: 'circle'
    };
  }

  function buildCamshaftMesh(cfg) {
    const builder = new meshTools.MeshBuilder();
    const stations = [];
    const xMin = -cfg.shaftLength / 2;
    const xMax = cfg.shaftLength / 2;
    const squareStart = xMax - cfg.squareDriveLength;
    const flangeEnd = xMin + cfg.camEndFlangeThickness;
    const firstCamStart = cfg.stageCenters[0] - cfg.camThickness / 2;
    const expansionStart = firstCamStart - cfg.endClearanceX;

    stations.push(shaftStation(xMin, cfg, 'circle', cfg.camEndFlangeRadius));
    stations.push(shaftStation(flangeEnd, cfg, 'circle', cfg.camEndFlangeRadius));
    stations.push(shaftStation(flangeEnd, cfg));
    stations.push(shaftStation(expansionStart, cfg));

    for (let k = 0; k < cfg.stageCount; k += 1) {
      const center = cfg.stageCenters[k];
      const start = center - cfg.camThickness / 2;
      const end = center + cfg.camThickness / 2;
      stations.push(camStation(start, cfg, k));
      stations.push(camStation(end, cfg, k));
      if (k + 1 < cfg.stageCount) {
        const nextStart = cfg.stageCenters[k + 1] - cfg.camThickness / 2;
        stations.push(neckStation((end + nextStart) / 2, cfg, k));
      } else {
        stations.push(shaftStation(end, cfg));
      }
    }

    const lastCamEnd = cfg.stageCenters[cfg.stageCount - 1] + cfg.camThickness / 2;
    if (!(squareStart > lastCamEnd)) throw new Error('square drive overlaps the final cam; increase shaft end extension or reduce stage span');
    if (!(expansionStart > flangeEnd)) throw new Error('cam expansion overlaps the end flange; increase end clearance or shaft end extension');
    stations.push(shaftStation(squareStart, cfg));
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
    return builder.finish('support-free-continuous-neck-eccentric-camshaft');
  }

  function buildFollowerRodMesh(cfg) {
    const xStem = cfg.followerThicknessX / 2;
    const yStem = cfg.followerStemWidthY / 2;
    const yFoot = cfg.followerFootWidthY / 2;
    const yTop = cfg.followerTopWidthY / 2;
    const footH = cfg.followerFootHeight;
    const topH = cfg.followerTopHeight;
    const h = cfg.followerHeight;
    const positiveBoxes = [
      box(-xStem, xStem, -yFoot, yFoot, 0, footH),
      box(-xStem, xStem, -yStem, yStem, footH - 1, h - topH + 1),
      box(-xStem, xStem, -yTop, yTop, h - topH, h)
    ];
    const subtractBoxes = [
      box(-xStem - 0.5, xStem + 0.5, -cfg.followerSlotWidthY / 2, cfg.followerSlotWidthY / 2, cfg.followerSlotBottomZ, cfg.followerSlotTopZ)
    ];
    return rectilinearMesh(positiveBoxes, subtractBoxes, 'flat-plate-slotted-follower-rod');
  }

  function buildHousingFrameMesh(cfg) {
    const xOuter = cfg.housingX / 2;
    const xInner = cfg.innerX / 2;
    const yOuter = cfg.housingY / 2;
    const wall = cfg.housingWall;
    const base = cfg.baseThickness;
    const top = cfg.endWallHeight;
    const positiveBoxes = [
      box(-xOuter, xOuter, -yOuter, yOuter, 0, base),
      box(-xOuter, -xInner, -yOuter, yOuter, 0, top),
      box(xInner, xOuter, -yOuter, yOuter, 0, top),
      box(-xInner - 1, xInner + 1, yOuter - wall, yOuter, base, 14),
      box(-xInner - 1, xInner + 1, -yOuter, -yOuter + wall, base, 14)
    ];
    const postX = cfg.guidePostWidthX / 2;
    const postY = cfg.guidePostWidthY / 2;
    const peg = cfg.guidePegSize / 2;
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        const cx = sx * cfg.guidePostX;
        const cy = sy * cfg.guidePostY;
        positiveBoxes.push(box(cx - postX, cx + postX, cy - postY, cy + postY, base, cfg.guidePlateZ));
        positiveBoxes.push(box(cx - peg, cx + peg, cy - peg, cy + peg, cfg.guidePlateZ, cfg.guidePlateZ + cfg.guidePegHeight));
      }
    }

    const notchHalf = cfg.bearingNotchWidth / 2;
    const notchBottom = cfg.shaftAxisZ - cfg.shaftRadius;
    const subtractBoxes = [
      box(-xOuter - 0.1, -xInner + 0.1, -notchHalf, notchHalf, notchBottom, top + 0.1),
      box(xInner - 0.1, xOuter + 0.1, -notchHalf, notchHalf, notchBottom, top + 0.1)
    ];
    return rectilinearMesh(positiveBoxes, subtractBoxes, 'support-free-open-frame-housing-with-guide-posts');
  }

  function buildGuidePlateMesh(cfg) {
    const hx = cfg.guidePlateWidthX / 2;
    const hy = cfg.guidePlateDepth / 2;
    const positiveBoxes = [box(-hx, hx, -hy, hy, 0, cfg.guidePlateThickness)];
    const subtractBoxes = [];
    const hole = cfg.guidePegHoleWidth / 2;
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        const cx = sx * cfg.guidePostX;
        const cy = sy * cfg.guidePostY;
        subtractBoxes.push(box(cx - hole, cx + hole, cy - hole, cy + hole, -0.1, cfg.guidePlateThickness + 0.1));
      }
    }
    for (const center of cfg.stageCenters) {
      subtractBoxes.push(box(
        center - cfg.channelWidthX / 2,
        center + cfg.channelWidthX / 2,
        -cfg.channelWidthY / 2,
        cfg.channelWidthY / 2,
        -0.1,
        cfg.guidePlateThickness + 0.1
      ));
    }
    return rectilinearMesh(positiveBoxes, subtractBoxes, 'flat-printed-drop-in-guide-plate');
  }

  function buildCrankHandleMesh(cfg) {
    const hubHalf = cfg.crankHubHalfWidth;
    const socketHalf = cfg.crankSocketWidth / 2;
    const length = cfg.crankAxialLength;
    const armY = cfg.crankArmWidthY / 2;
    const armZ1 = cfg.crankArmLength + 2;
    const gripY = cfg.crankGripWidthY / 2;
    const gripZ0 = armZ1 - 6;
    const gripZ1 = gripZ0 + cfg.crankGripHeightZ;
    const positiveBoxes = [
      box(0, length, -hubHalf, hubHalf, -hubHalf, hubHalf),
      box(0, length, -armY, armY, hubHalf - 3, armZ1),
      box(0, length, -gripY, gripY, gripZ0, gripZ1)
    ];
    const subtractBoxes = [
      box(-0.1, length + 0.1, -socketHalf, socketHalf, -socketHalf, socketHalf)
    ];
    return rectilinearMesh(positiveBoxes, subtractBoxes, 'flat-plate-square-socket-crank-handle');
  }

  function cloneWithPositions(mesh, positions, kind) {
    return {
      kind: kind || mesh.kind,
      positions,
      faces: mesh.faces.slice(),
      vertexCount: positions.length / 3,
      triangleCount: mesh.triangleCount,
      volume: mesh.volume
    };
  }

  function axialXPrintMesh(mesh, xMin, kind) {
    const positions = [];
    for (let i = 0; i < mesh.positions.length; i += 3) {
      positions.push(mesh.positions[i + 1], mesh.positions[i + 2], mesh.positions[i] - xMin);
    }
    return cloneWithPositions(mesh, positions, kind || mesh.kind + '-print-oriented');
  }

  function printTransforms(cfg) {
    return {
      camshaft: { type: 'assembly-x-axis-is-print-z', xMin: -cfg.shaftLength / 2, note: ' flange end is the print bed; the square drive end is the top cap' },
      followerRod: { type: 'assembly-x-axis-is-print-z', xMin: -cfg.followerThicknessX / 2, note: 'one flat side of the plate is the print bed' },
      housingFrame: { type: 'identity', note: 'printed upright on the base plate' },
      guidePlate: { type: 'identity', assemblyDz: cfg.guidePlateZ, note: 'printed flat and lifted onto the housing guide posts' },
      crankHandle: { type: 'assembly-x-axis-is-print-z', xMin: 0, note: 'the crank plate side is the print bed and the socket is a vertical through-hole' }
    };
  }

  function inversePrintPoint(name, point, cfg) {
    const spec = printTransforms(cfg)[name];
    if (!spec || spec.type === 'identity') return point.slice();
    return [point[2] + spec.xMin, point[0], point[1]];
  }

  function inversePrintMesh(name, mesh, cfg) {
    const positions = [];
    for (let i = 0; i < mesh.positions.length; i += 3) {
      const p = inversePrintPoint(name, [mesh.positions[i], mesh.positions[i + 1], mesh.positions[i + 2]], cfg);
      positions.push(p[0], p[1], p[2]);
    }
    return cloneWithPositions(mesh, positions, mesh.kind + '-assembly-local');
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

  function buildAllAssemblyLocal(cfg) {
    return {
      camshaft: buildCamshaftMesh(cfg),
      followerRod: buildFollowerRodMesh(cfg),
      housingFrame: buildHousingFrameMesh(cfg),
      guidePlate: buildGuidePlateMesh(cfg),
      crankHandle: buildCrankHandleMesh(cfg)
    };
  }

  function buildAll(cfg) {
    const local = buildAllAssemblyLocal(cfg);
    return {
      camshaft: axialXPrintMesh(local.camshaft, -cfg.shaftLength / 2, 'print-ready-vertical-camshaft'),
      followerRod: axialXPrintMesh(local.followerRod, -cfg.followerThicknessX / 2, 'print-ready-flat-plate-follower-rod'),
      housingFrame: local.housingFrame,
      guidePlate: local.guidePlate,
      crankHandle: axialXPrintMesh(local.crankHandle, 0, 'print-ready-flat-plate-crank-handle')
    };
  }

  return {
    box,
    rectilinearMesh,
    buildCamshaftMesh,
    buildFollowerRodMesh,
    buildHousingFrameMesh,
    buildGuidePlateMesh,
    buildCrankHandleMesh,
    buildAllAssemblyLocal,
    buildAll,
    axialXPrintMesh,
    inversePrintMesh,
    inversePrintPoint,
    printTransforms,
    bounds
  };
});
