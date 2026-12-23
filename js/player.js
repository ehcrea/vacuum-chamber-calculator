/*
 * "Watch the pump-down": plays the simulated pump-down in the picture of the vacuum
 * system. Gas particles leave through the open valve, the gauge follows the pressure
 * and a sentence explains what sets the pressure at that moment. The same moment is
 * marked in the pump-down and composition charts.
 *
 * The number of particles follows the logarithm of the pressure (a picture, not to
 * scale); pressure, free path, density and gas mix are the calculated values.
 */
(function (root) {
  'use strict';

  const DURATION = 20; // s for one run
  const COLORS = { H2O: '--s1', H2: '--s3', air: '--s2', other: '--s4' };
  const KEYS = ['air', 'H2O', 'H2', 'other'];

  // ---------- pure helpers (tested) ----------
  /** Pressure, phase and gas fractions at pumping time tt [s], log-interpolated. */
  function sampleAt(r, tt) {
    const T = r.pd.t, n = T.length;
    let lo = 0, hi = n - 1;
    if (tt <= T[0]) hi = 0;
    else if (tt >= T[n - 1]) lo = hi;
    else while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T[m] <= tt) lo = m; else hi = m; }
    const w = hi > lo && T[hi] > T[lo] ? (tt - T[lo]) / (T[hi] - T[lo]) : 0;
    const mix = (a, b) => (a > 0 && b > 0 ? Math.exp(Math.log(a) * (1 - w) + Math.log(b) * w) : a * (1 - w) + b * w);
    const p = mix(r.pd.p[lo], r.pd.p[hi]);
    const phase = r.pd.phase[lo];
    const frac = {};
    let sum = 0, main = null;
    for (const k of KEYS) {
      const v = r.comp ? mix(r.comp.sp[k][lo], r.comp.sp[k][hi]) : k === 'air' ? p : 0;
      frac[k] = v; sum += v;
      if (main === null || v > frac[main]) main = k;
    }
    const gas = sum;
    for (const k of KEYS) frac[k] = sum > 0 ? frac[k] / sum : 0;
    return { t: tt, p, phase, frac, main, gasShare: p > 0 ? Math.min(1, gas / p) : 0 };
  }

  /** Which explanation fits this moment. */
  function story(x, Kn, tCross) {
    if (x.phase !== 'hv') return Kn < 0.01 ? 'viscous' : 'thin';
    if (tCross && x.t < tCross * 1.35) return 'cross';
    if (x.gasShare < 0.5) return 'limit';
    return x.main;
  }

  /** Particles drawn for a pressure: 240 at atmosphere, a handful in ultra-high vacuum. */
  const count = (p) => Math.round(4 + 236 * Math.pow(Math.max(0, Math.min(1, (Math.log10(Math.max(p, 1e-12)) + 9) / 14)), 1.7));

  const Player = { sampleAt, story, count };
  if (typeof module !== 'undefined' && module.exports) { module.exports = Player; return; }
  root.Player = Player;

  // ---------- browser part ----------
  const $ = (s) => document.querySelector(s);
  const t = (x, p) => root.I18N.t(x, p);
  const reduced = () => root.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let s, r, f, geo, now = null, playing = false, started = false, raf = 0, last = 0;
  let u = 1;                     // position on the logarithmic time axis, 0…1
  let parts = [], canvas, ctx, col = {}, spin = 0, lastRead = 0;
  const tEnd = () => root.Charts.timeMax(r, s);
  const timeOf = (x) => Math.pow(tEnd(), x);   // starts at 1 s
  const posOf = (tt) => Math.log(Math.max(1, tt)) / Math.log(tEnd());

  const inside = (x, y, m = 4) => {
    const c = geo.chamber;
    if (c.shape === 'sphere') return Math.hypot(x - c.cx, y - c.cy) < c.r - m;
    return x > c.x + m && x < c.x + c.w - m && y > c.y + m && y < c.y + c.h - m;
  };
  const port = () => (now.phase === 'hv' && geo.hv ? { x: geo.hv.x0, y: geo.hv.y } : { x: geo.rough.x0, y: geo.rough.y0 });
  function species() {
    let q = Math.random();
    for (const k of KEYS) { q -= now.frac[k]; if (q <= 0) return k; }
    return now.main;
  }
  function particle(fromWall) {
    const c = geo.chamber, a = Math.random() * 2 * Math.PI;
    let x, y;
    if (!fromWall) { do { x = c.x + Math.random() * c.w; y = c.y + Math.random() * c.h; } while (!inside(x, y)); }
    else {
      // leave a random point of the wall, moving inwards
      let R = Math.hypot(c.w, c.h);
      do { R *= 0.985; x = c.cx + Math.cos(a) * R; y = c.cy + Math.sin(a) * R; } while (!inside(x, y));
    }
    const b = fromWall ? a + Math.PI + (Math.random() - 0.5) * 2 : Math.random() * 2 * Math.PI;
    return { x, y, vx: Math.cos(b), vy: Math.sin(b), k: species(), line: null, d: 0 };
  }

  // Pipe path from the port to the pump (and on to the backing pump).
  function pathOf(phase) {
    if (phase === 'hv') {
      const pts = [[geo.hv.x0, geo.hv.y], [geo.xp, geo.hv.y]];
      if (geo.backing) pts.push([geo.xp, geo.yr]);
      return pts;
    }
    return [[geo.rough.x0, geo.rough.y0], [geo.rough.x0, geo.yr], [geo.xp, geo.yr]];
  }
  function along(path, d) {
    for (let i = 1; i < path.length; i++) {
      const [ax, ay] = path[i - 1], [bx, by] = path[i], L = Math.hypot(bx - ax, by - ay);
      if (d <= L) return [ax + (bx - ax) * d / L, ay + (by - ay) * d / L];
      d -= L;
    }
    return null;
  }

  function step(dt) {
    const target = count(now.p), pt = port(), molecular = now.Kn > 1;
    let alive = 0;
    for (const q of parts) if (!q.line) alive++;
    const excess = alive - target;
    const pull = Math.max(0, Math.min(1, excess / 25));
    const speed = 105;
    for (const q of parts) {
      if (q.line) { q.d += dt * 230; continue; }
      if (Math.random() < dt * 1.5) q.k = species();
      // collisions between molecules: many in viscous flow, none in molecular flow
      if (!molecular && Math.random() < dt * (now.Kn < 0.01 ? 7 : 2)) { const b = Math.random() * 2 * Math.PI; q.vx = Math.cos(b); q.vy = Math.sin(b); }
      const dx = pt.x - q.x, dy = pt.y - q.y, dist = Math.hypot(dx, dy) || 1;
      if (pull > 0) { const g = dt * (molecular ? 1.5 : 5) * pull; q.vx += dx / dist * g; q.vy += dy / dist * g; const v = Math.hypot(q.vx, q.vy); q.vx /= v; q.vy /= v; }
      const nx = q.x + q.vx * speed * dt, ny = q.y + q.vy * speed * dt;
      if (dist < 15) { q.line = pathOf(now.phase); q.d = 0; q.off = (Math.random() - 0.5) * 5; continue; }
      if (inside(nx, ny)) { q.x = nx; q.y = ny; } else {
        // the wall sends a molecule back in a random direction
        const b = Math.atan2(geo.chamber.cy - q.y, geo.chamber.cx - q.x) + (Math.random() - 0.5) * 2.4;
        q.vx = Math.cos(b); q.vy = Math.sin(b);
      }
    }
    parts = parts.filter((q) => !q.line || along(q.line, q.d));
    // far too many (time moves fast): take some away directly
    let drop = Math.ceil(Math.max(0, excess - 12) * dt * 4);
    if (drop) parts = parts.filter((q) => q.line || drop-- <= 0);
    for (let i = alive; i < target; i++) if (Math.random() < dt * 6) parts.push(particle(now.phase === 'hv'));
  }

  function draw() {
    const w = canvas.clientWidth, h = canvas.clientHeight, dpr = Math.min(2, root.devicePixelRatio || 1);
    if (!w) return;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    const k = canvas.width / geo.W;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    ctx.clearRect(0, 0, geo.W, geo.H);
    const tail = now.Kn > 1 ? 11 : 0;
    ctx.lineWidth = 1.1;
    for (const q of parts) {
      let x = q.x, y = q.y;
      if (q.line) { const a = along(q.line, q.d); if (!a) continue; x = a[0] + q.off * 0.5; y = a[1] + q.off * 0.5; }
      ctx.fillStyle = ctx.strokeStyle = col[q.k];
      if (tail && !q.line) { ctx.globalAlpha = 0.45; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - q.vx * tail, y - q.vy * tail); ctx.stroke(); ctx.globalAlpha = 1; }
      ctx.beginPath(); ctx.arc(x, y, geo.compact ? 2.6 : 2.3, 0, 7); ctx.fill();
    }
  }

  const STORY = {
    viscous: 'Viscous flow: the molecules hit each other far more often than the walls and stream to the roughing pump like a liquid.',
    thin: 'The gas is getting thin: molecules now hit the tube wall about as often as each other, and the roughing pump loses its grip.',
    cross: 'Crossover: the roughing valve closes, the high-vacuum valve opens and the {pump} takes over.',
    H2O: 'The air is gone. Water vapour coming off the walls sets the pressure now, a little less with every hour of pumping. A bakeout speeds this up.',
    H2: 'Hydrogen dissolved in the metal walls sets the pressure now. This is typical of a clean, baked ultra-high-vacuum chamber.',
    air: 'Air that enters through seals and leaks sets the pressure now. Pumping longer hardly helps: improve the seals or the pumping speed.',
    other: 'Carbon monoxide, carbon dioxide and hydrocarbons, mostly from polymers and dirt, set the pressure now. Cleaner parts help.',
    limit: 'The pump has reached its ultimate pressure. A lower pressure needs another type of pump.',
  };

  /** Show the moment u: numbers, gauge, valves, cursors. */
  function show(text = true) {
    const tt = timeOf(u);
    now = sampleAt(r, tt);
    const st = root.Physics.gasState(r.g, now.p, r.lineD);
    now.Kn = st.Kn;
    const n = $('#schematic [data-needle]');
    if (n) n.setAttribute('transform', `rotate(${root.Drawing.gaugeAngle(now.p).toFixed(1)})`);
    for (const v of document.querySelectorAll('#schematic [data-valve]')) {
      v.classList.toggle('open', v.dataset.valve === 'rough' ? now.phase !== 'hv' : now.phase === 'hv');
    }
    $('#play-time').value = Math.round(u * 1000);
    root.ChartCursor.set(tt, now.p);
    if (!text) return;
    const g = $('#schematic [data-gauge-text]');
    if (g) g.textContent = f.fP(now.p);
    const time = f.fTime(tt);
    $('#play-time').setAttribute('aria-valuetext', `${time}, ${f.fP(now.p)}`);
    const name = { molecular: 'Molecular flow', transition: 'Transition flow', viscous: 'Viscous flow' }[st.regime];
    const cells = [
      [t('Pumping time'), time], [t('Pressure'), f.fP(now.p)], [t('Mean free path'), root.Units.freePath(st.lam)],
      [t('Molecules per cm³'), root.Units.sci(st.n / 1e6)], [t('Flow in the pumping line'), t(name)],
    ];
    $('#play-read').innerHTML = cells.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
    const key = story(now, st.Kn, r.pd.tCross);
    const line = t(STORY[key], { pump: r.pumps.hv ? t(r.hvType.name) : '' });
    const box = $('#play-story');
    if (box.textContent !== line) { box.textContent = line; box.classList.remove('in'); void box.offsetWidth; box.classList.add('in'); }
  }

  function settle() { // particles for a still picture
    parts = [];
    for (let i = count(now.p); i > 0; i--) parts.push(particle(false));
    draw();
  }

  function frame(ts) {
    if (!playing) return;
    const real = Math.max(0, (ts - last) / 1000 || 0), dt = Math.min(0.05, real);
    last = ts;
    u = Math.min(1, u + Math.min(0.5, real) / DURATION);
    const text = ts - lastRead > 110 || u >= 1;
    if (text) lastRead = ts;
    show(text);
    step(dt); draw();
    spin = (spin + dt * 260) % 360;
    for (const el of document.querySelectorAll('#schematic [data-rotor]')) {
      const on = el.dataset.rotor === 'rough' ? now.phase !== 'hv' || geo.backing : el.dataset.rotor === 'hv';
      if (on) el.setAttribute('transform', `rotate(${(el.dataset.rotor === 'hv' ? spin * 2 : spin).toFixed(0)})`);
    }
    if (u >= 1) { stop(); return; }
    raf = requestAnimationFrame(frame);
  }
  function label() {
    const b = $('#play');
    b.classList.toggle('on', playing);
    b.querySelector('span').textContent = t(playing ? 'Pause' : 'Play');
  }
  function play() {
    if (!r) return;
    const first = !started;
    started = true;
    if (u >= 1 || first) { u = 0; show(); settle(); }
    playing = true; last = performance.now(); label();
    cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
  }
  function stop() { playing = false; cancelAnimationFrame(raf); label(); }

  /** Jump to pumping time tt [s] (a click in a chart). */
  Player.seek = (tt) => { if (!r) return; started = true; stop(); u = Math.max(0, Math.min(1, posOf(tt))); show(); settle(); };

  /** New results: keep the position, or stand at the pumping time of the design. */
  Player.update = (state, res, fmt, layout) => {
    s = state; r = res; f = fmt; geo = layout;
    if (!r) { stop(); return; }
    const css = getComputedStyle(document.documentElement);
    for (const k of KEYS) col[k] = css.getPropertyValue(COLORS[k]).trim();
    if (!started) u = Math.min(1, posOf(s.tEval));
    show();
    if (!playing || !parts.length) settle();
    label();
  };

  Player.init = () => {
    canvas = $('#particles'); ctx = canvas.getContext('2d');
    $('#play').addEventListener('click', () => (playing ? stop() : play()));
    $('#play-time').addEventListener('input', (e) => { started = true; stop(); u = e.target.value / 1000; show(); settle(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden && playing) stop(); });
    // Play once by itself when the picture comes into view, unless the visitor prefers no motion.
    if ('IntersectionObserver' in root) {
      const io = new IntersectionObserver((en) => {
        if (!en.some((e) => e.isIntersecting)) { if (playing) stop(); return; }
        if (!started && r && !reduced()) { u = 0; show(); settle(); play(); }
      }, { threshold: 0.6 });
      io.observe($('#scene'));
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
