/*
 * Picture of the vacuum system: chamber with gauge, high-vacuum line and pump,
 * roughing line and pump, valves, with the conductances and effective speeds.
 * player.js animates it. Returns SVG markup.
 */
(function (root) {
  'use strict';

  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function chamberShape(c) {
    const { x, y, w, h } = c;
    if (c.shape === 'sphere') return `<circle class="ch" cx="${c.cx}" cy="${c.cy}" r="${c.r}"/>`;
    if (c.shape === 'box') return `<rect class="ch" x="${x}" y="${y}" width="${w}" height="${h}" rx="3"/><path class="ch-edge" d="M${x} ${y}l9 -7h${w - 9}l-9 7"/>`;
    return `<rect class="ch" x="${x}" y="${y}" width="${w}" height="${h}" rx="14"/><path class="ch-edge" d="M${x + 9} ${y + 6}v${h - 12}M${x + w - 9} ${y + 6}v${h - 12}"/>`;
  }

  function lineSvg(line, x0, x1, y, labelFn, cls) {
    let out = `<line class="pipe ${cls}" x1="${x0}" x2="${x1}" y1="${y}" y2="${y}"/>`;
    const n = line.length;
    if (!n) return out;
    const span = (x1 - x0) / n;
    line.forEach((el0, i) => {
      const cx = x0 + span * (i + 0.5);
      // flanged parts: valves as valves, the rest as tubes of the flange bore
      const fp = el0.type === 'flange' && root.Physics ? root.Physics.flangePart(el0) : null;
      const el = fp ? (el0.part === 'gate' || el0.part === 'angle' ? { type: 'fixed' } : fp.tube) : el0;
      if (el.type === 'fixed') out += `<path class="valve" d="M${cx - 9} ${y - 7}L${cx + 9} ${y + 7}V${y - 7}L${cx - 9} ${y + 7}Z"/>`;
      else if (el.type === 'orifice') out += `<path class="orifice" d="M${cx} ${y - 14}V${y - 4}M${cx} ${y + 4}V${y + 14}"/>`;
      else {
        const hgt = el.type === 'tube' ? Math.max(9, Math.min(26, 7 + 130 * el.d)) : 14;
        out += `<rect class="elem" x="${cx - span * 0.42}" y="${y - hgt / 2}" width="${span * 0.84}" height="${hgt}" rx="2"/>`;
        if (el.type === 'tube' && el.bends) out += `<text class="small" x="${cx}" y="${y + hgt / 2 + 13}" text-anchor="middle">${el.bends} × 90°</text>`;
      }
      out += `<text class="small" x="${cx}" y="${y - 19}" text-anchor="middle">${esc(labelFn(i))}</text>`;
    });
    return out;
  }

  // Pumps with a rotor get turning blades, capture pumps a cold / gettering surface.
  function pump(x, y, cls, capture) {
    let mark = '';
    if (capture) mark = '<path class="pump-mark" d="M-9 -8H9M-9 0H9M-9 8H9"/>';
    else for (let a = 0; a < 360; a += 60) mark += `<path class="pump-mark" transform="rotate(${a})" d="M0 -5Q7 -9 4 -16"/>`;
    return `<circle class="pump ${cls}" cx="${x}" cy="${y}" r="21"/><g transform="translate(${x} ${y})"><g class="rotor" data-rotor="${capture ? '' : cls}">${mark}<circle class="hub" r="3"/></g></g>`;
  }

  const isoValve = (x, y, id) => `<g class="iso" data-valve="${id}"><path d="M${x - 11} ${y - 9}L${x + 11} ${y + 9}V${y - 9}L${x - 11} ${y + 9}Z"/><path class="stem" d="M${x} ${y}V${y - 13}M${x - 6} ${y - 13}H${x + 6}"/></g>`;

  // Gauge: 10⁵ Pa (right) to 10⁻⁹ Pa (left) over 240°.
  const gaugeAngle = (p) => -120 + 240 * Math.max(0, Math.min(1, (Math.log10(Math.max(p, 1e-12)) + 9) / 14));

  /** Positions of everything in the picture, also used by the particle animation. */
  function layout(s, r, compact) {
    const W = compact ? 440 : 760, H = 322;
    const c = compact ? { x: 12, y: 82, w: 128, h: 126 } : { x: 28, y: 76, w: 226, h: 140 };
    c.shape = s.shape; c.cx = c.x + c.w / 2; c.cy = c.y + c.h / 2; c.r = Math.min(c.w, c.h) / 2;
    const xp = W - (compact ? 52 : 86), yh = c.cy - 14, yr = 266;
    const right = c.shape === 'sphere' ? c.cx + Math.sqrt(c.r * c.r - 14 * 14) : c.x + c.w;
    return {
      W, H, chamber: c, xp, yh, yr, compact,
      hv: r.pumps.hv ? { x0: right, vx: right + (compact ? 20 : 34), y: yh, x1: xp - 21 } : null,
      rough: { x0: c.cx, y0: c.y + c.h, vx: c.cx + (compact ? 32 : 60), y: yr, x1: xp - 21 },
      backing: !!(r.pumps.hv && !r.hvType.capture),
    };
  }

  function schematic(s, r, f) {
    const { t, fS } = f;
    const L = layout(s, r, f.compact), c = L.chamber;
    let svg = `<svg viewBox="0 0 ${L.W} ${L.H}" class="schem${f.compact ? ' compact' : ''}" role="img" aria-label="${esc(t('Vacuum system'))}">`;
    const C = (line, p) => (root.Physics).lineC(line, r.g, p).parts;
    // lines first, so that the chamber and pumps cover their ends
    const partsR = C(s.roughLine, 1000);
    svg += `<path class="pipe rough" d="M${L.rough.x0} ${L.rough.y0 - 2}V${L.yr}H${L.rough.vx}" fill="none"/>`;
    svg += lineSvg(s.roughLine, L.rough.vx + 12, L.rough.x1, L.yr, (i) => fS(partsR[i].C), 'rough') + isoValve(L.rough.vx, L.yr, 'rough');
    if (L.backing) svg += `<line class="pipe backing" x1="${L.xp}" x2="${L.xp}" y1="${L.yh + 21}" y2="${L.yr - 21}"/>` + isoValveV(L.xp, (L.yh + L.yr) / 2);
    if (L.hv) {
      const parts = C(s.hvLine, Math.max(s.target, 1e-12));
      svg += `<line class="pipe hv" x1="${L.hv.x0 - 2}" x2="${L.hv.vx}" y1="${L.yh}" y2="${L.yh}"/>`;
      svg += lineSvg(s.hvLine, L.hv.vx + 12, L.hv.x1, L.yh, (i) => fS(parts[i].C), 'hv') + isoValve(L.hv.vx, L.yh, 'hv');
      svg += pump(L.xp, L.yh, 'hv', r.hvType.capture);
      svg += `<text class="lbl" x="${L.W - 4}" y="${L.yh - 43}" text-anchor="end">${esc(short(t(r.hvType.name), f.compact ? 26 : 34))}</text><text class="small" x="${L.W - 4}" y="${L.yh - 29}" text-anchor="end">${esc(fS(s.hvS))}</text>`;
      svg += `<text class="small strong" x="${(L.hv.vx + L.hv.x1) / 2}" y="${L.yh + 34}" text-anchor="middle">S<tspan dy="3" font-size="8">eff</tspan><tspan dy="-3"> = ${esc(fS(r.SeffMain))}</tspan></text>`;
    }
    svg += pump(L.xp, L.yr, 'rough', false);
    svg += `<text class="lbl" x="${L.W - 4}" y="${L.yr + 37}" text-anchor="end">${esc(short(t(r.roughType.name), f.compact ? 26 : 34))}</text><text class="small" x="${L.W - 4}" y="${L.yr + 51}" text-anchor="end">${esc(U().format('roughS', s.roughS, { digits: 0 }) + (s.boosterOn ? ' + Roots' : ''))}</text>`;
    svg += chamberShape(c);
    // gauge on top of the chamber
    const gy = 34;
    svg += `<line class="ch-edge" x1="${c.cx}" x2="${c.cx}" y1="${gy + 24}" y2="${c.y}"/><circle class="gauge" cx="${c.cx}" cy="${gy}" r="24"/>`;
    for (let e = -9; e <= 5; e += 2) svg += `<line class="gauge-tick" transform="rotate(${gaugeAngle(Math.pow(10, e))} ${c.cx} ${gy})" x1="${c.cx}" x2="${c.cx}" y1="${gy - 21}" y2="${gy - 16}"/>`;
    svg += `<g transform="translate(${c.cx} ${gy})"><line class="needle" data-needle transform="rotate(${gaugeAngle(r.pEval)})" y1="5" y2="-15"/><circle class="hub" r="3"/></g>`;
    svg += `<text class="lbl" data-gauge-text x="${c.cx + 32}" y="${gy + 4}">${esc(f.fP(r.pEval))}</text>`;
    return svg + '</svg>';
  }
  const isoValveV = (x, y) => `<g class="iso" data-valve="backing"><path d="M${x - 9} ${y - 11}L${x + 9} ${y + 11}H${x - 9}L${x + 9} ${y - 11}Z"/></g>`;
  const U = () => root.Units;
  const short = (x, n = 34) => (x.length > n ? x.slice(0, n - 2).replace(/[ ,(]+$/, '') + '…' : x);

  const Drawing = { schematic, layout, gaugeAngle };
  if (typeof module !== 'undefined' && module.exports) module.exports = Drawing;
  else root.Drawing = Drawing;
})(typeof window !== 'undefined' ? window : globalThis);
