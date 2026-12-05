(function () {
  'use strict';

  const canvas = document.getElementById('studio');
  const ctx = canvas.getContext('2d');
  const statusEl = document.getElementById('status');
  const factsEl = document.getElementById('mathFacts');
  const playButton = document.getElementById('play');
  const prefersReducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let timeSeconds = 0;
  let playing = !prefersReducedMotion;
  let lastTime = performance.now();

  function numeric(id) { return Number(document.getElementById(id).value); }
  function text(id) { return document.getElementById(id).value; }

  function qualitySegments() {
    const q = text('quality');
    if (q === 'draft') return 40;
    if (q === 'high') return 96;
    return 64;
  }

  function readConfig() {
    return WaveCamConfig.normalizeConfig({
      stageCount: numeric('stageCount'),
      phaseShift: numeric('phaseShiftDeg') * Math.PI / 180,
      camEccentricity: numeric('camEccentricity'),
      camRadius: numeric('camRadius'),
      stagePitch: numeric('stagePitch'),
      omega: numeric('omega'),
      fdmClearance: numeric('fdmClearance'),
      meshSegments: qualitySegments()
    });
  }

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    const width = Math.max(480, Math.floor(rect.width * ratio));
    const height = Math.max(520, Math.floor(rect.height * ratio));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    return ratio;
  }

  function updateFacts(cfg) {
    const report = WaveCamKinematics.kinematicReport(cfg);
    const rows = [
      ['phase equation', 'y_k(theta) = e sin(theta - k Delta_phi)'],
      ['phase shift', report.phaseShiftDegrees.toFixed(6) + ' deg'],
      ['wave number', report.waveNumberRadPerMM.toFixed(7) + ' rad/mm'],
      ['phase velocity', report.phaseVelocityMMPerSecond.toFixed(7) + ' mm/s (' + report.phaseVelocityStagesPerSecond.toFixed(7) + ' stages/s)'],
      ['maximum follower speed', report.maximumSpeedMMPerSecond.toFixed(7) + ' mm/s'],
      ['maximum acceleration', report.maximumAccelerationMMPerSecond2.toFixed(7) + ' mm/s²'],
      ['maximum jerk', report.maximumJerkMMPerSecond3.toFixed(7) + ' mm/s³'],
      ['pressure-angle bound', report.pressure.conservativeDegrees.toFixed(6) + ' deg < 30 deg'],
      ['housing footprint', cfg.housingX.toFixed(3) + ' × ' + cfg.housingY.toFixed(3) + ' mm'],
      ['camshaft length', cfg.shaftLength.toFixed(3) + ' mm'],
      ['minimum guide web', cfg.guideWebX.toFixed(3) + ' mm'],
      ['foot-to-guide clearance', cfg.footToGuideClearance.toFixed(3) + ' mm']
    ];
    factsEl.innerHTML = rows.map(row => '<dt>' + row[0] + '</dt><dd>' + row[1] + '</dd>').join('');
  }

  function draw() {
    let cfg;
    try {
      cfg = readConfig();
    } catch (err) {
      statusEl.textContent = err.message;
      return;
    }
    updateFacts(cfg);
    const ratio = resizeCanvas();
    WaveCamRenderer.drawScene(ctx, canvas, cfg, timeSeconds, ratio);
    statusEl.textContent = 'Rendering and validating parameters locally; no network is used.';
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    if (playing) timeSeconds += dt * numeric('speed');
    draw();
    requestAnimationFrame(frame);
  }

  function downloadBlob(name, blob) {
    const a = document.createElement('a');
    const url = URL.createObjectURL(blob);
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportSvg() {
    try {
      const cfg = readConfig();
      downloadBlob('wavecam-follower-template.svg', new Blob([WaveCamSVG.followerTemplateSvg(cfg)], { type: 'image/svg+xml' }));
      downloadBlob('wavecam-guide-plate-template.svg', new Blob([WaveCamSVG.guidePlateTemplateSvg(cfg)], { type: 'image/svg+xml' }));
      downloadBlob('wavecam-crank-template.svg', new Blob([WaveCamSVG.crankTemplateSvg(cfg)], { type: 'image/svg+xml' }));
      statusEl.textContent = 'Deterministic SVG templates generated locally.';
    } catch (err) {
      statusEl.textContent = err.message;
    }
  }

  function exportStl() {
    try {
      statusEl.textContent = 'Building and validating STL meshes locally…';
      const cfg = readConfig();
      const parts = WaveCamMeshes.buildAll(cfg);
      const errors = [];
      for (const name of Object.keys(parts)) {
        const report = MeshTools.validateMesh(parts[name]);
        if (!report.pass) errors.push(name + ': ' + report.errors.join('; '));
        const printable = WaveCamPrintAudit.auditWeldedMesh(WaveCamPrintAudit.flatMeshToWelded(parts[name]));
        errors.push(...WaveCamPrintAudit.printabilityViolations(printable, name));
      }
      if (errors.length) throw new Error(errors.join(' | '));
      for (const name of Object.keys(parts)) {
        downloadBlob('wavecam-' + name + '.stl', new Blob([BinarySTL.encodeBinarySTL(parts[name], 'wavecam-' + name)], { type: 'model/stl' }));
      }
      statusEl.textContent = 'STL exports passed manifold, bed-contact, overhang, connectedness, and positive-volume checks.';
    } catch (err) {
      statusEl.textContent = err.message;
    }
  }

  playButton.addEventListener('click', () => {
    playing = !playing;
    playButton.textContent = playing ? 'Pause' : 'Play';
  });
  document.getElementById('reset').addEventListener('click', () => { timeSeconds = 0; });
  document.getElementById('syncPhase').addEventListener('click', () => {
    document.getElementById('phaseShiftDeg').value = (360 / numeric('stageCount')).toFixed(6);
    draw();
  });
  document.getElementById('exportSvg').addEventListener('click', exportSvg);
  document.getElementById('exportStl').addEventListener('click', exportStl);
  for (const el of document.querySelectorAll('input,select')) el.addEventListener('change', draw);
  window.addEventListener('resize', draw);
  if (prefersReducedMotion) playButton.textContent = 'Play';
  requestAnimationFrame(frame);
})();
