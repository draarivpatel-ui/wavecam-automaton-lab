'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
function read(rel) { return fs.readFileSync(path.join(root, rel), 'utf8'); }

test('package is private zero-dependency and exposes deterministic local scripts', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.private, true);
  assert.equal(pkg.dependencies, undefined);
  assert.equal(pkg.devDependencies, undefined);
  assert.equal(pkg.scripts.test, 'node --test');
  assert.equal(pkg.scripts.generate, 'node scripts/generate.js');
});

test('offline web studio uses only local scripts and stylesheets', () => {
  const html = read('web/index.html');
  const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(scripts, [
    '../src/kinematics.js',
    '../src/config.js',
    '../src/mesh.js',
    '../src/printAudit.js',
    '../src/modelMesh.js',
    '../src/stl.js',
    '../src/svg.js',
    'renderer.js',
    'app.js'
  ]);
  for (const src of scripts) assert.ok(!/^(?:https?:)?\/\//.test(src), src + ' must be local');
  assert.doesNotMatch(html, /cdn\.|cdnjs|unpkg|jsdelivr|fonts\.googleapis/i);
  assert.match(read('web/styles.css'), /color-scheme: dark/);
  assert.doesNotMatch(read('web/styles.css'), /url\(/);
  assert.match(html, /Content-Security-Policy/);
  assert.match(html, /connect-src 'none'/);
  assert.match(html, /worker-src 'none'/);
});

test('browser JavaScript parses as plain script and implements required studio controls', () => {
  for (const file of ['web/renderer.js', 'web/app.js']) {
    const source = read(file);
    assert.doesNotThrow(() => new Function(source), file + ' parse');
  }
  const app = read('web/app.js');
  for (const required of ['camEccentricity', 'stageCount', 'phaseShiftDeg', 'exportStl', 'exportSvg']) {
    assert.match(app, new RegExp(required));
  }
  assert.match(app, /prefers-reduced-motion: reduce/);
  assert.match(app, /playing = !prefersReducedMotion/);
  const renderer = read('web/renderer.js');
  assert.match(renderer, /drawPressurePlot/);
  assert.match(renderer, /drawWaveEnvelopePlot/);
});

test('OpenSCAD source is parametric and includes every kit part', () => {
  const scad = read('scad/wavecam_automaton_lab.scad');
  assert.match(scad, /stage_count = 8/);
  assert.match(scad, /phase_shift_deg = 360 \/ stage_count/);
  assert.match(scad, /module camshaft/);
  assert.match(scad, /module follower/);
  assert.match(scad, /module housing/);
  assert.match(scad, /module crank/);
  assert.match(scad, /module assembly/);
  assert.doesNotMatch(scad, /include\s*<|use\s*</);
});

test('README and Instructables guide enforce CAD-render-only honesty and contain no local paths or obvious PII', () => {
  for (const file of ['README.md', 'INSTRUCTABLES_GUIDE.md']) {
    const doc = read(file);
    assert.match(doc, /CAD\/software artifacts only|CAD-render-only/);
    assert.match(doc, /no claim|does not claim|deliberately makes \*\*no claim\*\*/i);
    assert.doesNotMatch(doc, /[A-Za-z]:\\\\/);
    assert.doesNotMatch(doc, /\/home\/[A-Za-z0-9._-]+/);
    assert.doesNotMatch(doc, /\/Users\/[A-Za-z0-9._-]+/);
    assert.doesNotMatch(doc, /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
    assert.doesNotMatch(doc, /I printed|we printed|printed successfully|assembled successfully|tested on my printer|submission complete|entered the contest/i);
  }
  const guide = read('INSTRUCTABLES_GUIDE.md');
  assert.match(guide, /Art and Sculpture/);
  assert.match(guide, /Made with Math/);
  assert.match(guide, /December 21/);
  assert.match(guide, /January 25/);
  assert.match(guide, /Nothing in this repository registers, uploads, enters, or submits anything/);
  assert.match(guide, /software render/);
  assert.match(guide, /Pre-publication checklist/);
});

test('documentation names exact verification commands and honesty boundary', () => {
  const readme = read('README.md');
  assert.match(readme, /node --test/);
  assert.match(readme, /node scripts\/generate\.js --out=dist/);
  assert.match(readme, /not a claim that a physical print or assembly succeeded/);
  const guide = read('INSTRUCTABLES_GUIDE.md');
  assert.match(guide, /Passing these computational checks|passing test run is reproducible computational evidence/i);
});

test('GitHub Pages entrypoint uses local assets, exact social metadata, and a valid RGB PNG card', () => {
  const html = read('index.html');
  for (const src of [
    'src/kinematics.js',
    'src/config.js',
    'src/mesh.js',
    'src/printAudit.js',
    'src/modelMesh.js',
    'src/stl.js',
    'src/svg.js',
    'web/renderer.js',
    'web/app.js'
  ]) {
    assert.match(html, new RegExp('src="' + src.replaceAll('.', '\\.') + '"'));
    assert.ok(fs.existsSync(path.join(root, src)), src);
  }
  assert.match(html, /<link rel="stylesheet" href="web\/styles\.css">/);
  assert.doesNotMatch(html, /<base\b/);
  for (const tag of [
    '<meta property="og:title" content="WaveCamAutomatonLab - Traveling-Wave Camshaft Kit">',
    '<meta property="og:description" content="Interactive offline parametric studio for an 8-stage traveling-wave camshaft automaton with exact kinematics, printable CAD geometry, and STL/SVG exports.">',
    '<meta property="og:url" content="https://aariv.xyz/wavecam-automaton-lab/">',
    '<meta property="og:image" content="https://aariv.xyz/wavecam-automaton-lab/docs/og-preview.png">',
    '<meta name="twitter:card" content="summary_large_image">',
    '<meta name="twitter:image" content="https://aariv.xyz/wavecam-automaton-lab/docs/og-preview.png">'
  ]) {
    assert.ok(html.includes(tag), tag);
  }
  const png = fs.readFileSync(path.join(root, 'docs', 'og-preview.png'));
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), 630);
  assert.equal(png[24], 8);
  assert.equal(png[25], 2);
});
