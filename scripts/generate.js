#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const lab = require('../src');

function usage() {
  console.log('Usage: node scripts/generate.js [--out=dist] [--stageCount=8] [--camEccentricity=4] [--phaseShift=0.7853981633974483]');
  console.log('Additional numeric options: stagePitch camRadius camThickness shaftRadius fdmClearance structuralWall omega meshSegments');
}

function parseArgs(argv) {
  const out = { out: 'dist' };
  for (const arg of argv) {
    if (arg === '--help' || arg === '-h') return { help: true };
    if (!arg.startsWith('--')) throw new Error('Unexpected argument: ' + arg);
    const eq = arg.indexOf('=');
    if (eq < 0) throw new Error('Expected --key=value: ' + arg);
    const key = arg.slice(2, eq);
    const value = arg.slice(eq + 1);
    if (key === 'out') out.out = value;
    else {
      const n = Number(value);
      if (!Number.isFinite(n)) throw new Error('Expected numeric value for ' + key);
      out[key] = n;
    }
  }
  return out;
}

function bufferFromArrayBuffer(arrayBuffer) {
  return Buffer.from(new Uint8Array(arrayBuffer));
}

function partValidation(name, mesh) {
  const report = lab.mesh.validateMesh(mesh);
  return { name, pass: report.pass, errors: report.errors, warnings: report.warnings, stats: report.stats, bounds: lab.modelMesh.bounds(mesh) };
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    usage();
    return;
  }
  const cfg = lab.config.normalizeConfig(args);
  const outDir = path.resolve(process.cwd(), args.out || 'dist');

  const parts = lab.modelMesh.buildAll(cfg);
  const validations = Object.keys(parts).map(name => partValidation(name, parts[name]));
  const encoded = {};
  const printability = {};
  const printErrors = [];
  for (const name of Object.keys(parts)) {
    const bytes = bufferFromArrayBuffer(lab.stl.encodeBinarySTL(parts[name], 'wavecam-' + name));
    encoded[name] = bytes;
    const report = lab.printAudit.auditBinarySTL(bytes);
    printability[name] = lab.printAudit.manifestAudit(report);
    for (const row of lab.printAudit.printabilityViolations(report, name)) printErrors.push(row);
  }
  const assembly = lab.assemblyAudit.auditAssembly(cfg, parts, 24);
  for (const conflict of assembly.conflicts) {
    printErrors.push('assembly collision theta=' + conflict.theta.toFixed(6) + ' pair=' + conflict.pair + ' kind=' + conflict.kind);
  }
  if (printErrors.length) throw new Error('printability validation failed: ' + printErrors.join(' | '));

  fs.mkdirSync(outDir, { recursive: true });
  const tag = 'n' + cfg.stageCount + '-e' + String(cfg.camEccentricity).replace('.', 'p') + '-p' + String(Math.round(cfg.phaseShift * 1e6) / 1e6).replace('.', 'p');
  const artifacts = {};
  for (const name of Object.keys(parts)) {
    const file = name + '-' + tag + '.stl';
    fs.writeFileSync(path.join(outDir, file), encoded[name]);
    artifacts[name + 'Stl'] = file;
  }
  const svgs = {
    followerSvg: 'follower-rod-' + tag + '.svg',
    guidePlateSvg: 'guide-plate-' + tag + '.svg',
    crankSvg: 'crank-template-' + tag + '.svg'
  };
  fs.writeFileSync(path.join(outDir, svgs.followerSvg), lab.svg.followerTemplateSvg(cfg));
  fs.writeFileSync(path.join(outDir, svgs.guidePlateSvg), lab.svg.guidePlateTemplateSvg(cfg));
  fs.writeFileSync(path.join(outDir, svgs.crankSvg), lab.svg.crankTemplateSvg(cfg));
  Object.assign(artifacts, svgs);

  const clearance = lab.config.clearanceReport(cfg);
  const manifest = {
    generator: 'wavecam automaton lab deterministic local generator',
    honesty: 'CAD/software artifact only; no physical fabrication, assembly, or contest submission is claimed',
    printOrientation: 'Every STL is exported in its print orientation: planar bed contact at z=0 and zero downward faces steeper than 45 degrees above z=0.25 mm.',
    configuration: cfg,
    kinematics: lab.kinematics.kinematicReport(cfg),
    clearance,
    artifacts,
    printTransforms: lab.modelMesh.printTransforms(cfg),
    validation: {
      parts: validations,
      printability,
      assembly: {
        posesChecked: assembly.posesChecked,
        trianglePairsTested: assembly.trianglePairsTested,
        conflicts: assembly.conflicts
      },
      pass: clearance.pass && validations.every(v => v.pass) && assembly.conflicts.length === 0
    }
  };
  const manifestFile = 'manifest-' + tag + '.json';
  fs.writeFileSync(path.join(outDir, manifestFile), lab.canonicalJson.stringifyCanonical(manifest, 2) + '\n');
  artifacts.manifest = manifestFile;

  console.log('Wrote artifacts to ' + outDir);
  for (const v of validations) {
    const p = printability[v.name];
    console.log(v.name + ' triangles=' + parts[v.name].triangleCount + ' volume=' + v.stats.volume.toFixed(4) + ' mm^3 valid=' + v.pass + ' zmin=' + p.zmin + ' over45=' + p.over45AreaMm2 + ' mm^2');
  }
  console.log('assembly poses=' + assembly.posesChecked + ' conflicts=' + assembly.conflicts.length + '; pressure angle max=' + cfg.pressureReport.conservativeDegrees.toFixed(6) + ' deg; clearance checks pass=' + clearance.pass);
  if (!manifest.validation.pass) process.exitCode = 2;
}

try {
  main();
} catch (err) {
  console.error(err && err.message ? err.message : err);
  process.exitCode = 1;
}
