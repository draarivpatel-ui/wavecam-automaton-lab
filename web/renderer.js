(function (root) {
  'use strict';

  function line(ctx, x0, y0, x1, y1, color, width) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width || 1;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }

  function drawArrowText(ctx, text, x, y, color, size) {
    ctx.fillStyle = color || '#dcecff';
    ctx.font = (size || 12) + 'px system-ui, sans-serif';
    ctx.fillText(text, x, y);
  }

  function drawWaveEnvelopePlot(ctx, box, cfg, theta) {
    ctx.fillStyle = 'rgba(9,18,30,0.82)';
    ctx.fillRect(box.x, box.y, box.w, box.h);
    ctx.strokeStyle = '#456279';
    ctx.strokeRect(box.x, box.y, box.w, box.h);
    const mid = box.y + box.h / 2;
    line(ctx, box.x + 8, mid, box.x + box.w - 8, mid, '#52687c', 1);
    const env = root.WaveCamKinematics.waveEnvelope(cfg, theta);
    const xFor = stage => box.x + 14 + (box.w - 28) * (env.length === 1 ? 0.5 : stage / (env.length - 1));
    const yFor = y => mid - y / cfg.camEccentricity * (box.h * 0.38);
    ctx.strokeStyle = '#8bd5ff';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let i = 0; i < env.length; i += 1) {
      const px = xFor(env[i].stage);
      const py = yFor(env[i].y);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    for (const p of env) {
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.arc(xFor(p.stage), yFor(p.y), 3, 0, Math.PI * 2);
      ctx.fill();
    }
    line(ctx, box.x + 8, yFor(cfg.camEccentricity), box.x + box.w - 8, yFor(cfg.camEccentricity), 'rgba(139,213,255,0.28)', 1);
    line(ctx, box.x + 8, yFor(-cfg.camEccentricity), box.x + box.w - 8, yFor(-cfg.camEccentricity), 'rgba(139,213,255,0.28)', 1);
    drawArrowText(ctx, 'wave envelope y_k = e sin(theta - k Delta_phi)', box.x + 10, box.y + 15, '#dcecff', 11);
    drawArrowText(ctx, '+e', box.x + 3, yFor(cfg.camEccentricity) + 3, '#8bd5ff', 9);
    drawArrowText(ctx, '-e', box.x + 3, yFor(-cfg.camEccentricity) + 3, '#8bd5ff', 9);
  }

  function drawPressurePlot(ctx, box, cfg) {
    ctx.fillStyle = 'rgba(9,18,30,0.82)';
    ctx.fillRect(box.x, box.y, box.w, box.h);
    ctx.strokeStyle = '#456279';
    ctx.strokeRect(box.x, box.y, box.w, box.h);
    const series = root.WaveCamKinematics.pressureAngleSeries(cfg, 0, 240);
    const maxY = 32;
    const xFor = i => box.x + 10 + (box.w - 20) * i / (series.length - 1);
    const yFor = deg => box.y + box.h - 12 - (deg / maxY) * (box.h - 28);
    line(ctx, box.x + 10, yFor(30), box.x + box.w - 10, yFor(30), '#ff6b6b', 1.2);
    ctx.strokeStyle = '#9ef0c6';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < series.length; i += 1) {
      const px = xFor(i);
      const py = yFor(series[i].degrees);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
    drawArrowText(ctx, 'conservative equivalent pressure angle, stage 0', box.x + 10, box.y + 15, '#dcecff', 11);
    drawArrowText(ctx, '30 deg zero-binding limit', box.x + box.w - 132, yFor(30) - 4, '#ff9b9b', 10);
    drawArrowText(ctx, 'max bound ' + cfg.pressureReport.conservativeDegrees.toFixed(2) + ' deg', box.x + 12, box.y + box.h - 6, '#9ef0c6', 10);
  }

  function drawScene(ctx, canvas, cfg, timeSeconds, ratio) {
    const w = canvas.width;
    const h = canvas.height;
    const r = ratio || 1;
    ctx.clearRect(0, 0, w, h);
    const theta = cfg.omega * timeSeconds;
    const topH = Math.floor(h * 0.58);
    const margin = 24 * r;
    const xCenter = w / 2;
    const xScale = Math.min((w - margin * 2) / (cfg.innerX + 24), 4.8);
    const zScale = xScale * 0.58;
    const shaftY = topH * 0.78;

    const grad = ctx.createLinearGradient(0, 0, 0, topH);
    grad.addColorStop(0, '#0b1524');
    grad.addColorStop(1, '#101d2e');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, topH);

    line(ctx, margin, shaftY, w - margin, shaftY, '#b8c7d8', 2 * r);
    drawArrowText(ctx, 'traveling-wave camshaft kinematic schematic (not an orthographic manufacturing drawing)', margin, 18 * r, '#dcecff', 12 * r);
    drawArrowText(ctx, 'theta = ' + theta.toFixed(3) + ' rad   t = ' + timeSeconds.toFixed(2) + ' s', margin, 36 * r, '#8bd5ff', 11 * r);

    const env = root.WaveCamKinematics.waveEnvelope(cfg, theta);
    const tops = [];
    for (const p of env) {
      const x = xCenter + p.x * xScale;
      const camY = shaftY - p.y * zScale;
      ctx.save();
      ctx.strokeStyle = '#f28f45';
      ctx.lineWidth = 2 * r;
      ctx.fillStyle = 'rgba(242,143,69,0.12)';
      ctx.beginPath();
      ctx.arc(x, camY, cfg.camRadius * zScale, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      const ph = theta - p.stage * cfg.phaseShift;
      line(ctx, x, camY, x + cfg.camEccentricity * Math.cos(ph) * zScale, camY - cfg.camEccentricity * Math.sin(ph) * zScale, '#ffd166', 1.5 * r);
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.arc(x, camY, Math.max(2, 2 * r), 0, Math.PI * 2);
      ctx.fill();

      const bottomWorld = cfg.camRadius + p.y;
      const rodBottom = shaftY - bottomWorld * zScale;
      const rodHeight = cfg.followerHeight * zScale;
      const rodW = Math.max(4 * r, cfg.followerThicknessX * xScale);
      ctx.fillStyle = 'rgba(98,190,255,0.72)';
      ctx.strokeStyle = '#c4e7ff';
      ctx.lineWidth = 1 * r;
      ctx.fillRect(x - rodW / 2, rodBottom - rodHeight, rodW, rodHeight);
      ctx.strokeRect(x - rodW / 2, rodBottom - rodHeight, rodW, rodHeight);
      ctx.fillStyle = '#9ef0c6';
      ctx.fillRect(x - rodW * 1.5, rodBottom - cfg.followerFootHeight * zScale, rodW * 3, cfg.followerFootHeight * zScale);
      tops.push([x, rodBottom - rodHeight]);
      drawArrowText(ctx, String(p.stage), x - 3 * r, shaftY + 15 * r, '#8ba1b7', 9 * r);
      ctx.restore();
    }
    ctx.strokeStyle = '#e8f6ff';
    ctx.lineWidth = 1.4 * r;
    ctx.beginPath();
    for (let i = 0; i < tops.length; i += 1) {
      if (i === 0) ctx.moveTo(tops[i][0], tops[i][1]);
      else ctx.lineTo(tops[i][0], tops[i][1]);
    }
    ctx.stroke();

    const plotY = topH + 12 * r;
    const plotH = h - plotY - 14 * r;
    const gap = 12 * r;
    const plotW = (w - margin * 2 - gap) / 2;
    drawWaveEnvelopePlot(ctx, { x: margin, y: plotY, w: plotW, h: plotH }, cfg, theta);
    drawPressurePlot(ctx, { x: margin + plotW + gap, y: plotY, w: plotW, h: plotH }, cfg);
  }

  root.WaveCamRenderer = { drawScene };
})(typeof self !== 'undefined' ? self : globalThis);
