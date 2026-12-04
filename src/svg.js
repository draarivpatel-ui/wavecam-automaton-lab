(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WaveCamSVG = factory();
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  function fmt(n) { return Number(n).toFixed(4); }
  function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
  function rect(x, y, w, h, extra) {
    return '    <rect x="' + fmt(x) + '" y="' + fmt(y) + '" width="' + fmt(w) + '" height="' + fmt(h) + '"' + (extra ? ' ' + extra : '') + '/>';
  }
  function text(x, y, value, size) {
    return '    <text x="' + fmt(x) + '" y="' + fmt(y) + '" font-size="' + fmt(size || 3) + '" font-family="monospace" fill="#111111" stroke="none">' + esc(value) + '</text>';
  }
  function documentShell(width, height, title, body) {
    return '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<svg xmlns="http://www.w3.org/2000/svg" width="' + fmt(width) + 'mm" height="' + fmt(height) + 'mm" viewBox="0 0 ' + fmt(width) + ' ' + fmt(height) + '">\n' +
      '  <title>' + esc(title) + '</title>\n' +
      '  <desc>Deterministic local template. Units are millimetres. Software-generated CAD reference only.</desc>\n' +
      '  <g fill="none" stroke="#111111" stroke-width="0.2" vector-effect="non-scaling-stroke">\n' +
      body + '\n' +
      '  </g>\n' +
      '</svg>\n';
  }

  function followerTemplateSvg(cfg) {
    const margin = 8;
    const width = cfg.followerFootWidthY + margin * 2;
    const height = cfg.followerHeight + margin * 2;
    const x0 = margin;
    const centerX = margin + cfg.followerFootWidthY / 2;
    function py(z) { return margin + cfg.followerHeight - z; }
    function px(offset) { return centerX + offset; }
    const yf = cfg.followerFootWidthY / 2;
    const ys = cfg.followerStemWidthY / 2;
    const yt = cfg.followerTopWidthY / 2;
    const fh = cfg.followerFootHeight;
    const shoulder = cfg.followerHeight - cfg.followerTopHeight;
    const profile = [
      [-yf, 0], [yf, 0], [yf, fh], [ys, fh], [ys, shoulder], [yt, shoulder], [yt, cfg.followerHeight],
      [-yt, cfg.followerHeight], [-yt, shoulder], [-ys, shoulder], [-ys, fh], [-yf, fh]
    ];
    const d = profile.map((p, i) => (i === 0 ? 'M ' : 'L ') + fmt(px(p[0])) + ' ' + fmt(py(p[1]))).join(' ') + ' Z';
    const body = [];
    body.push('    <path d="' + d + '"/>');
    body.push(rect(centerX - cfg.followerSlotWidthY / 2, py(cfg.followerSlotTopZ), cfg.followerSlotWidthY, cfg.followerSlotTopZ - cfg.followerSlotBottomZ, 'stroke-dasharray="1 1"'));
    body.push('    <line x1="' + fmt(px(-yf)) + '" y1="' + fmt(py(0)) + '" x2="' + fmt(px(yf)) + '" y2="' + fmt(py(0)) + '" stroke="#b00020" stroke-width="0.35"/>');
    body.push(text(x0, margin + cfg.followerHeight + 4.5, 'follower rod elevation; red edge is the flat contact face', 2.8));
    return documentShell(width, height + 8, 'WaveCam follower rod template', body.join('\n'));
  }

  function guidePlateTemplateSvg(cfg) {
    const margin = 8;
    const plateW = cfg.innerX;
    const plateD = cfg.guidePlateDepth;
    const width = plateW + margin * 2;
    const height = plateD + margin * 2 + 8;
    const x0 = margin;
    const y0 = margin;
    const cx = x0 + plateW / 2;
    const cy = y0 + plateD / 2;
    const body = [];
    body.push(rect(x0, y0, plateW, plateD));
    for (const center of cfg.stageCenters) {
      body.push(rect(cx + center - cfg.channelWidthX / 2, cy - cfg.channelWidthY / 2, cfg.channelWidthX, cfg.channelWidthY));
      body.push('    <circle cx="' + fmt(cx + center) + '" cy="' + fmt(cy) + '" r="0.45"/>');
    }
    body.push(text(x0, y0 + plateD + 5, 'housing guide plate: ' + cfg.stageCount + ' channels at ' + fmt(cfg.stagePitch) + ' mm pitch', 2.8));
    return documentShell(width, height, 'WaveCam housing guide plate template', body.join('\n'));
  }

  function crankTemplateSvg(cfg) {
    const margin = 8;
    const width = cfg.crankGripLength + cfg.crankArmThicknessX + margin * 2;
    const height = cfg.crankArmLength + cfg.crankGripHeightZ + margin * 2;
    const x0 = margin;
    const y0 = margin;
    const body = [];
    body.push(rect(x0, y0, cfg.crankHubLength, cfg.crankHubHalfWidth * 2));
    body.push(rect(x0 + cfg.crankHubLength / 2 - cfg.crankSocketWidth / 2, y0 + cfg.crankHubHalfWidth - cfg.crankSocketWidth / 2, cfg.crankSocketWidth, cfg.crankSocketWidth, 'stroke-dasharray="1 1"'));
    body.push(rect(x0 + 2, y0, cfg.crankArmThicknessX, cfg.crankArmLength + 2, 'transform="translate(0 ' + fmt(cfg.crankHubHalfWidth - 3) + ')"'));
    body.push(text(x0, y0 + height - 5, 'crank hub reference; use generated STL for the complete orthogonal crank', 2.8));
    return documentShell(width, height, 'WaveCam crank socket template', body.join('\n'));
  }

  return { fmt, followerTemplateSvg, guidePlateTemplateSvg, crankTemplateSvg };
});
