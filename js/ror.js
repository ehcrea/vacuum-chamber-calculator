/*
 * Rate-of-rise (pressure-rise, leak-up) test. The valve to the pump is closed
 * and the chamber pressure is read at intervals. All gas entering the closed
 * volume raises the pressure: Q = V·dp/dt.
 *
 * - A real leak gives a constant inflow, so the pressure rises in a straight
 *   line (as long as the chamber stays far below atmospheric pressure).
 * - Outgassing and virtual leaks slow down as the pressure builds up (water
 *   vapour re-adsorbs, trapped volumes equalise), so the rise levels off.
 *
 * The readings are split into an early and a late half and a straight line is
 * fitted to each. The late slope bounds the leak rate (it still contains some
 * outgassing), the difference to the early slope is the outgassing at the
 * start of the test. All values in SI: s, Pa, m³, Pa·m³/s.
 */
(function (root) {
  'use strict';

  const ATM = 101325;
  const LEAK_RATIO = 0.75; // late/early slope at or above this: straight rise, leak
  const OUTG_RATIO = 0.35; // at or below this: the rise levels off, outgassing

  /** Least-squares straight line through [[t, p], …]. */
  function fit(pts) {
    const n = pts.length;
    let st = 0, sp = 0;
    for (const [t, p] of pts) { st += t; sp += p; }
    const mt = st / n, mp = sp / n;
    let stt = 0, stp = 0, spp = 0;
    for (const [t, p] of pts) { stt += (t - mt) ** 2; stp += (t - mt) * (p - mp); spp += (p - mp) ** 2; }
    const slope = stt > 0 ? stp / stt : 0;
    const r2 = stt > 0 && spp > 0 ? (stp * stp) / (stt * spp) : 1;
    return { slope, intercept: mp - slope * mt, r2, t0: pts[0][0], t1: pts[n - 1][0] };
  }

  /**
   * Parse "time pressure" lines. Fields may be separated by spaces, tabs or
   * semicolons, or by a comma when the line has no other separator; a comma
   * inside a number is read as a decimal point. Lines that do not start with
   * two numbers (headers, comments) are skipped.
   */
  function parse(text) {
    const out = [];
    for (const raw of String(text || '').split(/\r?\n/)) {
      const line = raw.trim();
      if (!line) continue;
      let f = line.split(/[\s;]+/);
      if (f.length === 1) f = line.split(',');
      const num = (s) => (/^[-+]?(\d+([.,]\d*)?|[.,]\d+)([eE][-+]?\d+)?$/.test(s) ? parseFloat(s.replace(',', '.')) : NaN);
      const a = num(f[0]), b = num(f[1] || '');
      if (isFinite(a) && isFinite(b)) out.push([a, b]);
    }
    return out;
  }

  /**
   * pts: [[t s, p Pa], …], V: volume [m³].
   * Returns { error } or the slopes, gas loads and the verdict
   * ('leak' | 'outgassing' | 'mixed' | 'none' | 'few').
   */
  function analyze(V, input) {
    const pts = input.filter(([t, p]) => isFinite(t) && isFinite(p) && t >= 0 && p > 0).sort((a, b) => a[0] - b[0]);
    if (!(V > 0)) return { error: 'volume' };
    if (pts.length < 2) return { error: 'points' };
    if (pts[pts.length - 1][0] <= pts[0][0]) return { error: 'time' };
    const n = pts.length;
    const all = fit(pts);
    let early = all, late = all;
    if (n >= 3) {
      const mid = Math.floor((n - 1) / 2); // the middle reading belongs to both halves
      early = fit(pts.slice(0, mid + 1));
      late = fit(pts.slice(n - 1 - mid));
    }
    const ratio = early.slope > 0 ? late.slope / early.slope : NaN;
    let verdict;
    if (!(all.slope > 0) || !(early.slope > 0)) verdict = 'none';
    else if (n < 3) verdict = 'few';
    else if (ratio >= LEAK_RATIO) verdict = 'leak';
    else if (ratio <= OUTG_RATIO) verdict = 'outgassing';
    else verdict = 'mixed';
    const pMin = Math.min(...pts.map((x) => x[1])), pMax = Math.max(...pts.map((x) => x[1]));
    const dur = pts[n - 1][0] - pts[0][0];
    return {
      pts, n, V, all, early, late, ratio, verdict,
      Qtotal: V * Math.max(all.slope, 0),
      Qstart: V * Math.max(early.slope, 0),
      Qleak: V * Math.max(late.slope, 0),
      Qoutg: V * Math.max(early.slope - Math.max(late.slope, 0), 0),
      rise: pts[n - 1][1] - pts[0][1],
      dur, pMin, pMax,
      nearAtm: pMax > 0.1 * ATM,
    };
  }

  /** Example readings: 50 L, a 5·10⁻⁵ Pa·m³/s leak plus outgassing that settles in about 10 min. */
  function example() {
    const V = 0.05, Ql = 5e-5, Qo = 2e-4, tau = 600, p0 = 2e-3;
    const rows = [0, 1, 2, 3, 5, 7, 10, 15, 20, 25, 30].map((m) => {
      const t = m * 60;
      const p = p0 + Ql * t / V + Qo * tau / V * (1 - Math.exp(-t / tau));
      return [m, +p.toPrecision(3)];
    });
    return { V, unit: 'min', rows };
  }

  const RoR = { fit, parse, analyze, example, LEAK_RATIO, OUTG_RATIO };
  if (typeof module !== 'undefined' && module.exports) module.exports = RoR;
  else root.RoR = RoR;
})(typeof window !== 'undefined' ? window : globalThis);
