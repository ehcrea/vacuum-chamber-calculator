/*
 * Pump-down chart: chamber pressure against time on log–log axes, with the
 * roughing and high-vacuum phases, the target pressure, the crossover point and
 * the pumping (evaluation) time. Returns SVG markup.
 */
(function (root) {
  'use strict';

  const SUP = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
  const pow10 = (e) => (e === 0 ? '1' : e === 1 ? '10' : '10' + String(e).split('').map((c) => SUP[c]).join(''));
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const TIME_TICKS = [[1, '1 s'], [10, '10 s'], [60, '1 min'], [600, '10 min'], [3600, '1 h'], [36000, '10 h'], [86400, '1 d'], [864000, '10 d'], [8640000, '100 d']];

  /** End of the time axis: a bit beyond the pumping time and the time to target. */
  function timeMax(r, s) {
    const T = r.pd.t;
    return Math.min(Math.max(s.tEval * 1.6, (r.pd.tTarget || 0) * 1.6, 600), T[T.length - 1]);
  }
  // Axis geometry for the hover readout and the time cursor (app.js, player.js).
  const axes = (W, Hh, ml, mt, pw, ph, xLo, xHi, yLo, yHi) => ` data-ax="${[W, Hh, ml, mt, pw, ph, xLo, xHi, yLo, yHi].join(',')}"`;

  function pumpDown(r, s, o) {
    const U = root.Units, t = o.t;
    const W = o.w || 720, Hh = 300, ml = W < 520 ? 54 : 64, mr = 18, mt = 14, mb = 40;
    const pw = W - ml - mr, ph = Hh - mt - mb;
    const pd = r.pd;
    const disp = (p) => U.toDisplay('pressure', p);

    // time range: up to a bit beyond the pumping time and the time to target
    const tMax = timeMax(r, s);
    const tMin = 1;
    const pts = [];
    for (let i = 0; i < pd.t.length; i++) if (pd.t[i] >= tMin * 0.999 && pd.t[i] <= tMax) pts.push([pd.t[i], pd.p[i], pd.phase[i]]);
    if (pd.t[0] < tMin) pts.unshift([tMin, interpP(pd, tMin), pd.phase[0]]);
    if (!pts.length) return '';

    const ps = pts.map((x) => disp(x[1])).concat([disp(s.target), disp(s.p0)]);
    let yLo = Math.floor(Math.log10(Math.min(...ps)) - 0.3), yHi = Math.ceil(Math.log10(Math.max(...ps)) + 0.05);
    if (yHi - yLo < 3) yLo = yHi - 3;
    const xLo = Math.log10(tMin), xHi = Math.log10(tMax);
    const X = (tt) => ml + (Math.log10(Math.max(tt, tMin)) - xLo) / (xHi - xLo) * pw;
    const Y = (p) => mt + (yHi - Math.log10(disp(p))) / (yHi - yLo) * ph;

    let svg = `<svg viewBox="0 0 ${W} ${Hh}" class="chart-svg" role="img" aria-label="${esc(t('Pump-down curve'))}"${axes(W, Hh, ml, mt, pw, ph, xLo, xHi, yLo, yHi)}>`;
    // grid
    const step = yHi - yLo > 9 ? 2 : 1;
    for (let e = yLo; e <= yHi; e++) {
      const y = mt + (yHi - e) / (yHi - yLo) * ph;
      svg += `<line class="grid" x1="${ml}" x2="${ml + pw}" y1="${y}" y2="${y}"/>`;
      if ((e - yLo) % step === 0) svg += `<text class="tick" x="${ml - 6}" y="${y + 4}" text-anchor="end">${pow10(e)}</text>`;
    }
    for (const [tt, lab] of TIME_TICKS) {
      if (tt < tMin || tt > tMax * 1.0001) continue;
      const x = X(tt);
      svg += `<line class="grid" x1="${x}" x2="${x}" y1="${mt}" y2="${mt + ph}"/><text class="tick" x="${x}" y="${mt + ph + 15}" text-anchor="middle">${esc(lab.replace(' d', ' ' + t('d')))}</text>`;
    }
    svg += `<rect class="frame" x="${ml}" y="${mt}" width="${pw}" height="${ph}"/>`;
    svg += `<text class="axis-title" x="${ml + pw / 2}" y="${Hh - 4}" text-anchor="middle">${esc(t('Pumping time'))}</text>`;
    svg += `<text class="axis-title" transform="translate(14 ${mt + ph / 2}) rotate(-90)" text-anchor="middle">${esc(t('Pressure'))} [${esc(U.label('pressure'))}]</text>`;

    // target and pumping time
    const yT = Y(s.target);
    if (yT >= mt && yT <= mt + ph) svg += `<line class="target" x1="${ml}" x2="${ml + pw}" y1="${yT}" y2="${yT}"/><text class="mark-text" x="${ml + 6}" y="${yT - 5}">${esc(t('Target'))} ${esc(o.fmtP(s.target))}</text>`;
    const xE = X(s.tEval);
    if (s.tEval >= tMin && s.tEval <= tMax) svg += `<line class="eval" x1="${xE}" x2="${xE}" y1="${mt}" y2="${mt + ph}"/>`;

    // curve, split per phase
    let seg = [], cur = pts[0][2];
    const flush = (cls) => { if (seg.length > 1) svg += `<polyline class="curve ${cls}" points="${seg.map((q) => q.join(',')).join(' ')}"/>`; };
    for (const [tt, p, ph2] of pts) {
      const q = [X(tt).toFixed(1), Math.min(mt + ph, Math.max(mt, Y(p))).toFixed(1)];
      if (ph2 !== cur) { seg.push(q); flush(cur); seg = [q]; cur = ph2; } else seg.push(q);
    }
    flush(cur);

    // markers
    if (pd.tCross && pd.tCross >= tMin && pd.tCross <= tMax) svg += `<circle class="dot-cross" cx="${X(pd.tCross)}" cy="${Y(s.hvCross)}" r="4"/>`;
    if (s.tEval >= tMin && s.tEval <= tMax) {
      const yE = Y(r.pEval);
      svg += `<circle class="dot-eval" cx="${xE}" cy="${yE}" r="4.5"/><text class="mark-text strong" x="${xE + (xE > ml + pw * 0.75 ? -8 : 8)}" y="${yE + 20 < mt + ph ? yE + 17 : Math.max(mt + 12, yE - 8)}" text-anchor="${xE > ml + pw * 0.75 ? 'end' : 'start'}">${esc(o.fmtP(r.pEval))}</text>`;
    }
    return svg + '</svg>';
  }

  function interpP(pd, tt) {
    for (let i = 1; i < pd.t.length; i++) {
      if (pd.t[i] >= tt) {
        const a = pd.t[i - 1], b = pd.t[i];
        const w = b > a ? (tt - a) / (b - a) : 0;
        return Math.exp(Math.log(pd.p[i - 1]) * (1 - w) + Math.log(pd.p[i]) * w);
      }
    }
    return pd.p[pd.p.length - 1];
  }

  function legend(r, t) {
    let h = `<span class="lk"><i class="k-rough"></i>${esc(t('Roughing'))}</span>`;
    if (r.pumps.hv) h += `<span class="lk"><i class="k-hv"></i>${esc(t('High vacuum'))}</span><span class="lk"><i class="k-cross"></i>${esc(t('Crossover'))}</span>`;
    h += `<span class="lk"><i class="k-target"></i>${esc(t('Target'))}</span><span class="lk"><i class="k-eval"></i>${esc(t('Pumping time'))}</span>`;
    return h;
  }

  /** Rate-of-rise test: readings and the early/late fitted lines on linear axes. */
  function rateOfRise(a, o) {
    const U = root.Units, t = o.t;
    const W = 560, Hh = 240, ml = 64, mr = 14, mt = 12, mb = 38;
    const pw = W - ml - mr, ph = Hh - mt - mb;
    const disp = (p) => U.toDisplay('pressure', p);
    const tx = (s) => s / o.tScale;
    const t0 = tx(a.pts[0][0]), t1 = tx(a.pts[a.pts.length - 1][0]);
    const nice = (x) => { const e = Math.pow(10, Math.floor(Math.log10(x))); const m = x / e; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * e; };
    const xs = nice((t1 - t0) / 5 || 1), xLo = Math.floor(t0 / xs) * xs, xHi = Math.ceil(t1 / xs) * xs || xs;
    const ys0 = a.pts.map((q) => disp(q[1]));
    const lo = Math.min(...ys0), hi = Math.max(...ys0);
    const ys = nice((hi - lo) / 4 || hi || 1), yLo = Math.max(0, Math.floor(lo / ys) * ys), yHi = Math.max(Math.ceil(hi / ys) * ys, yLo + ys);
    const X = (v) => ml + (v - xLo) / (xHi - xLo) * pw;
    const Y = (v) => mt + (yHi - v) / (yHi - yLo) * ph;
    const num = (v, step) => U.fmtNumber(v, Math.max(0, -Math.floor(Math.log10(step) + 1e-9)));
    let svg = `<svg viewBox="0 0 ${W} ${Hh}" class="chart-svg" role="img" aria-label="${esc(t('Rate-of-rise test'))}">`;
    for (let v = yLo; v <= yHi + ys / 2; v += ys) svg += `<line class="grid" x1="${ml}" x2="${ml + pw}" y1="${Y(v)}" y2="${Y(v)}"/><text class="tick" x="${ml - 6}" y="${Y(v) + 4}" text-anchor="end">${esc(num(v, ys))}</text>`;
    for (let v = xLo; v <= xHi + xs / 2; v += xs) svg += `<line class="grid" x1="${X(v)}" x2="${X(v)}" y1="${mt}" y2="${mt + ph}"/><text class="tick" x="${X(v)}" y="${mt + ph + 15}" text-anchor="middle">${esc(num(v, xs))}</text>`;
    svg += `<rect class="frame" x="${ml}" y="${mt}" width="${pw}" height="${ph}"/>`;
    svg += `<text class="axis-title" x="${ml + pw / 2}" y="${Hh - 4}" text-anchor="middle">${esc(t('Time after closing the valve'))} [${esc(o.tUnit)}]</text>`;
    svg += `<text class="axis-title" transform="translate(14 ${mt + ph / 2}) rotate(-90)" text-anchor="middle">${esc(t('Pressure'))} [${esc(U.label('pressure'))}]</text>`;
    const line = (f, cls) => {
      const p0 = disp(f.intercept + f.slope * f.t0), p1 = disp(f.intercept + f.slope * f.t1);
      return `<line class="${cls}" x1="${X(tx(f.t0))}" y1="${Y(p0)}" x2="${X(tx(f.t1))}" y2="${Y(p1)}"/>`;
    };
    svg += `<clipPath id="ror-clip"><rect x="${ml}" y="${mt}" width="${pw}" height="${ph}"/></clipPath><g clip-path="url(#ror-clip)">`;
    if (a.n >= 3) svg += line(a.early, 'fit-early') + line(a.late, 'fit-late');
    else svg += line(a.all, 'fit-late');
    svg += `<polyline class="ror-line" points="${a.pts.map((q) => X(tx(q[0])).toFixed(1) + ',' + Y(disp(q[1])).toFixed(1)).join(' ')}"/>`;
    svg += a.pts.map((q) => `<circle class="dot-reading" cx="${X(tx(q[0])).toFixed(1)}" cy="${Y(disp(q[1])).toFixed(1)}" r="3.5"/>`).join('');
    return svg + '</g></svg>';
  }

  /**
   * Pumping speed against pressure (log–log): the pump speed at its inlet on the speed
   * curve, S(p)·(1 − p_u/p), and the effective speed at the chamber through the line, Q/p.
   */
  function speedCurves(r, s, o) {
    const U = root.Units, t = o.t, P = o.P;
    const W = o.w || 720, Hh = 280, ml = W < 520 ? 54 : 64, mr = 18, mt = 14, mb = 40;
    const pw = W - ml - mr, ph = Hh - mt - mb;
    const pumps = r.pumps, g = r.g;
    const series = [];
    const sample = (phase, pump, lo, hi) => {
      const pts = [];
      for (let e = Math.log10(hi); e >= Math.log10(lo) - 1e-9; e -= 0.05) {
        const p = Math.pow(10, e);
        const f = P.pumpFlow(s, g, pumps, phase, p);
        const pmp = phase === 'hv' ? pumps.hv : pumps.booster && p < pumps.booster.on ? pumps.booster : pumps.rough;
        const Sp = P.speedAt(pmp, p) * Math.max(0, 1 - pmp.pu / p);
        pts.push([p, Sp, Math.max(f.Q, 0) / p]);
      }
      return pts;
    };
    const pHi = Math.max(s.p0, 1e3);
    const roughLo = Math.max(pumps.rough.pu * 1.15, pumps.booster ? pumps.booster.pu * 1.15 : 0);
    series.push({ cls: 'rough', pts: sample('rough', pumps.rough, Math.min(roughLo, pHi / 10), pHi) });
    if (pumps.hv) {
      const top = Math.max(s.hvCross * 10, Math.min(100, (r.hvType.range ? r.hvType.range[0] : 1) * 10));
      series.push({ cls: 'hv', pts: sample('hv', pumps.hv, pumps.hv.pu * 1.15, Math.min(top, pHi)) });
    }
    const all = series.flatMap((x) => x.pts);
    const ps = all.map((q) => q[0]);
    const Ss = all.flatMap((q) => [q[1], q[2]]).filter((v) => v > 0).map((v) => U.toDisplay('speed', v));
    if (!Ss.length) return '';
    const xLo = Math.floor(Math.log10(Math.min(...ps.map((p) => U.toDisplay('pressure', p))))), xHi = Math.ceil(Math.log10(Math.max(...ps.map((p) => U.toDisplay('pressure', p)))));
    let yHi = Math.ceil(Math.log10(Math.max(...Ss)) + 0.05);
    let yLo = Math.max(Math.floor(Math.log10(Math.min(...Ss))), yHi - 5);
    if (yHi - yLo < 2) yLo = yHi - 2;
    const X = (p) => ml + (Math.log10(U.toDisplay('pressure', p)) - xLo) / (xHi - xLo) * pw;
    const Y = (S) => mt + (yHi - Math.log10(Math.max(U.toDisplay('speed', S), Math.pow(10, yLo - 1)))) / (yHi - yLo) * ph;
    let svg = `<svg viewBox="0 0 ${W} ${Hh}" class="chart-svg" role="img" aria-label="${esc(t('Pumping speed against pressure'))}">`;
    for (let e = yLo; e <= yHi; e++) {
      const y = mt + (yHi - e) / (yHi - yLo) * ph;
      svg += `<line class="grid" x1="${ml}" x2="${ml + pw}" y1="${y}" y2="${y}"/><text class="tick" x="${ml - 6}" y="${y + 4}" text-anchor="end">${pow10(e)}</text>`;
    }
    const xs = xHi - xLo > 10 ? 2 : 1;
    for (let e = xLo; e <= xHi; e++) {
      const x = ml + (e - xLo) / (xHi - xLo) * pw;
      svg += `<line class="grid" x1="${x}" x2="${x}" y1="${mt}" y2="${mt + ph}"/>`;
      if ((e - xLo) % xs === 0) svg += `<text class="tick" x="${x}" y="${mt + ph + 15}" text-anchor="middle">${pow10(e)}</text>`;
    }
    svg += `<rect class="frame" x="${ml}" y="${mt}" width="${pw}" height="${ph}"/>`;
    svg += `<text class="axis-title" x="${ml + pw / 2}" y="${Hh - 4}" text-anchor="middle">${esc(t('Pressure'))} [${esc(U.label('pressure'))}]</text>`;
    svg += `<text class="axis-title" transform="translate(14 ${mt + ph / 2}) rotate(-90)" text-anchor="middle">${esc(t('Pumping speed'))} [${esc(U.label('speed'))}]</text>`;
    const vline = (p, cls, label) => {
      const x = X(p);
      if (x < ml || x > ml + pw) return '';
      return `<line class="${cls}" x1="${x}" x2="${x}" y1="${mt}" y2="${mt + ph}"/><text class="mark-text" x="${x + 4}" y="${mt + 12}">${esc(label)}</text>`;
    };
    svg += vline(s.target, 'target-v', t('Target'));
    if (pumps.hv) svg += vline(s.hvCross, 'eval', t('Crossover'));
    svg += `<clipPath id="spd-clip"><rect x="${ml}" y="${mt}" width="${pw}" height="${ph}"/></clipPath><g clip-path="url(#spd-clip)">`;
    for (const se of series) {
      const line = (k) => se.pts.filter((q) => q[k] > 0).map((q) => X(q[0]).toFixed(1) + ',' + Y(q[k]).toFixed(1)).join(' ');
      svg += `<polyline class="curve ${se.cls}" points="${line(1)}"/><polyline class="curve ${se.cls} seff" points="${line(2)}"/>`;
    }
    return svg + '</g></svg>';
  }

  function speedLegend(r, t) {
    let h = `<span class="lk"><i class="k-rough"></i>${esc(t('Roughing'))}</span>`;
    if (r.pumps.hv) h += `<span class="lk"><i class="k-hv"></i>${esc(t('High vacuum'))}</span>`;
    h += `<span class="lk"><i class="k-seff"></i>${esc(t('At the chamber'))}</span>`;
    return h;
  }

  const GAS_NAMES = { H2O: 'Water vapour', H2: 'Hydrogen', air: 'Air (N₂, O₂)', other: 'CO, CO₂, hydrocarbons' };

  /** Partial pressures of the gases during the pump-down (log–log), with the total pressure. */
  function composition(r, s, o) {
    const U = root.Units, t = o.t, c = r.comp;
    if (!c) return '';
    const W = o.w || 720, Hh = 300, ml = W < 520 ? 54 : 64, mr = 18, mt = 14, mb = 40;
    const pw = W - ml - mr, ph = Hh - mt - mb;
    const disp = (p) => U.toDisplay('pressure', p);
    const tMax = timeMax(r, s);
    const tMin = 1;
    const idx = [];
    for (let i = 0; i < c.t.length; i++) if (c.t[i] >= tMin && c.t[i] <= tMax) idx.push(i);
    if (idx.length < 2) return '';
    const pTot = idx.map((i) => disp(c.p[i]));
    const yHi = Math.ceil(Math.log10(Math.max(...pTot)) + 0.05);
    let yLo = Math.floor(Math.log10(Math.min(...pTot)) - 2);
    if (yHi - yLo < 4) yLo = yHi - 4;
    const xLo = Math.log10(tMin), xHi = Math.log10(tMax);
    const X = (tt) => ml + (Math.log10(Math.max(tt, tMin)) - xLo) / (xHi - xLo) * pw;
    const Y = (p) => mt + (yHi - Math.log10(Math.max(disp(p), Math.pow(10, yLo - 1)))) / (yHi - yLo) * ph;
    let svg = `<svg viewBox="0 0 ${W} ${Hh}" class="chart-svg" role="img" aria-label="${esc(t('Gas composition during the pump-down'))}"${axes(W, Hh, ml, mt, pw, ph, xLo, xHi, yLo, yHi)}>`;
    const step = yHi - yLo > 9 ? 2 : 1;
    for (let e = yLo; e <= yHi; e++) {
      const y = mt + (yHi - e) / (yHi - yLo) * ph;
      svg += `<line class="grid" x1="${ml}" x2="${ml + pw}" y1="${y}" y2="${y}"/>`;
      if ((e - yLo) % step === 0) svg += `<text class="tick" x="${ml - 6}" y="${y + 4}" text-anchor="end">${pow10(e)}</text>`;
    }
    for (const [tt, lab] of TIME_TICKS) {
      if (tt < tMin || tt > tMax * 1.0001) continue;
      const x = X(tt);
      svg += `<line class="grid" x1="${x}" x2="${x}" y1="${mt}" y2="${mt + ph}"/><text class="tick" x="${x}" y="${mt + ph + 15}" text-anchor="middle">${esc(lab.replace(' d', ' ' + t('d')))}</text>`;
    }
    svg += `<rect class="frame" x="${ml}" y="${mt}" width="${pw}" height="${ph}"/>`;
    svg += `<text class="axis-title" x="${ml + pw / 2}" y="${Hh - 4}" text-anchor="middle">${esc(t('Pumping time'))}</text>`;
    svg += `<text class="axis-title" transform="translate(14 ${mt + ph / 2}) rotate(-90)" text-anchor="middle">${esc(t('Partial pressure'))} [${esc(U.label('pressure'))}]</text>`;
    if (s.tEval >= tMin && s.tEval <= tMax) svg += `<line class="eval" x1="${X(s.tEval)}" x2="${X(s.tEval)}" y1="${mt}" y2="${mt + ph}"/>`;
    svg += `<clipPath id="comp-clip"><rect x="${ml}" y="${mt}" width="${pw}" height="${ph}"/></clipPath><g clip-path="url(#comp-clip)">`;
    const line = (arr, cls) => `<polyline class="${cls}" points="${idx.map((i) => X(c.t[i]).toFixed(1) + ',' + Y(arr[i]).toFixed(1)).join(' ')}"/>`;
    svg += line(c.p, 'curve total');
    for (const k of ['air', 'H2O', 'H2', 'other']) if (Math.max(...idx.map((i) => c.sp[k][i])) > 0) svg += line(c.sp[k], 'curve sp-' + k);
    return svg + '</g></svg>';
  }

  function compositionLegend(t) {
    let h = `<span class="lk"><i class="k-total"></i>${esc(t('Total'))}</span>`;
    for (const k of ['H2O', 'H2', 'air', 'other']) h += `<span class="lk"><i class="k-${k}"></i>${esc(t(GAS_NAMES[k]))}</span>`;
    return h;
  }

  /** Venting to atmosphere: chamber pressure against time on linear axes. */
  function venting(v, o) {
    const U = root.Units, t = o.t;
    const W = o.w || 560, Hh = 220, ml = W < 480 ? 78 : 64, mr = 14, mt = 12, mb = 38;
    const pw = W - ml - mr, ph = Hh - mt - mb;
    const disp = (p) => U.toDisplay('pressure', p);
    const nice = (x) => { const e = Math.pow(10, Math.floor(Math.log10(x))); const m = x / e; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * e; };
    const sc = v.tVent > 600 ? 60 : 1, tu = sc === 60 ? 'min' : 's';
    const xs = nice(v.tVent / sc / 5), xHi = Math.ceil(v.tVent / sc / xs) * xs;
    const pTop = disp(101325), ys = nice(pTop / 4), yHi = Math.ceil(pTop / ys) * ys;
    const X = (tt) => ml + tt / sc / xHi * pw;
    const Y = (p) => mt + (1 - disp(p) / yHi) * ph;
    const num = (val, step) => U.fmtNumber(val, Math.max(0, -Math.floor(Math.log10(step) + 1e-9)));
    let svg = `<svg viewBox="0 0 ${W} ${Hh}" class="chart-svg" role="img" aria-label="${esc(t('Venting to atmosphere'))}">`;
    for (let y = 0; y <= yHi + ys / 2; y += ys) svg += `<line class="grid" x1="${ml}" x2="${ml + pw}" y1="${mt + (1 - y / yHi) * ph}" y2="${mt + (1 - y / yHi) * ph}"/><text class="tick" x="${ml - 6}" y="${mt + (1 - y / yHi) * ph + 4}" text-anchor="end">${esc(num(y, ys))}</text>`;
    for (let x = 0; x <= xHi + xs / 2; x += xs) svg += `<line class="grid" x1="${ml + x / xHi * pw}" x2="${ml + x / xHi * pw}" y1="${mt}" y2="${mt + ph}"/><text class="tick" x="${ml + x / xHi * pw}" y="${mt + ph + 15}" text-anchor="middle">${esc(num(x, xs))}</text>`;
    svg += `<rect class="frame" x="${ml}" y="${mt}" width="${pw}" height="${ph}"/>`;
    svg += `<text class="axis-title" x="${ml + pw / 2}" y="${Hh - 4}" text-anchor="middle">${esc(t('Venting time'))} [${tu}]</text>`;
    svg += `<text class="axis-title" transform="translate(14 ${mt + ph / 2}) rotate(-90)" text-anchor="middle">${esc(t('Pressure'))} [${esc(U.label('pressure'))}]</text>`;
    svg += `<line class="eval" x1="${X(v.tChoked)}" x2="${X(v.tChoked)}" y1="${mt}" y2="${mt + ph}"/><text class="mark-text" x="${X(v.tChoked) + 4}" y="${mt + ph - 6}">${esc(t('End of choked flow'))}</text>`;
    svg += `<polyline class="curve vent" points="${v.curve.map(([tt, p]) => X(tt).toFixed(1) + ',' + Y(p).toFixed(1)).join(' ')}"/>`;
    return svg + '</svg>';
  }

  const Charts = { pumpDown, timeMax, legend, rateOfRise, speedCurves, speedLegend, composition, compositionLegend, venting, GAS_NAMES };
  if (typeof module !== 'undefined' && module.exports) module.exports = Charts;
  else root.Charts = Charts;
})(typeof window !== 'undefined' ? window : globalThis);
