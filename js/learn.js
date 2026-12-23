/*
 * "How vacuum works": six short lessons, each with a small interactive picture and
 * one question. The texts are in index.html; numbers come from physics.js.
 */
(function (root) {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const t = (x, p) => root.I18N.t(x, p);
  const P = root.Physics, U = root.Units;
  const KEY = 'vacuum.lessons';
  const W = 460, H = 210;
  const reduced = () => root.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fP = (v) => U.format('pressure', v);
  const fL = (v) => U.format('length', v, { digits: U.system === 'IMP' ? 2 : v >= 0.1 ? 0 : 1 });
  const fS = (v) => U.format('speed', v, { digits: v >= 0.01 ? 0 : 1 });
  const air = P.gasProps('air', 293.15);
  let current = 'scale', solved = new Set(), paused = false, visible = false, raf = 0, last = 0;
  const val = { scale: 5, flow: 3, line: 40, outgas: 10, seals: 'single', leak: 0 };

  const svg = (body, label) => `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}">${body}</svg>`;
  const text = (x, y, s, cls = 'mark-text', a = 'start') => `<text class="${cls}" x="${x}" y="${y}" text-anchor="${a}">${s}</text>`;
  const put = (id, html) => { $(`[data-lesson="${id}"] .viz`).innerHTML = html; };
  const read = (id, html) => { $(`[data-lesson="${id}"] .lesson-read`).textContent = html; };

  // Where a pressure is found: typical orders of magnitude.
  const PLACES = [[5e4, 'Air around you'], [5e3, 'Outside an airliner at cruising altitude'], [50, 'Surface of Mars'], [1, 'Freeze drying'],
    [1e-2, 'Vacuum flask'], [1e-5, 'Electron microscopes and thin-film coaters'], [1e-7, 'Low Earth orbit'], [1e-9, 'Surface science and particle accelerators'], [0, 'Surface of the Moon at night']];

  // Sliders work on logarithmic positions: tell screen readers the reading instead.
  const spoken = (id) => { const l = $(`[data-lesson="${id}"]`), i = $('input[type="range"]', l); if (i) i.setAttribute('aria-valuetext', $('.lesson-read', l).textContent); };

  const draw = {
    scale() {
      const p = val.scale >= 5 ? 101325 : Math.pow(10, val.scale), n = P.gasState(air, p, 1);
      const X = (e) => 20 + (5 - e) / 15 * (W - 40);
      const edges = [5, 2, -1, -4, -7, -10], cls = ['a', 'b', 'c', 'd', 'e'];
      const name = root.Data.RANGES;
      const at = name.findIndex((x) => p >= x.lo);
      let b = '';
      for (let i = 0; i < 5; i++) b += `<rect class="rng ${cls[i]}${i === at ? ' on' : ''}" x="${X(edges[i])}" y="118" width="${X(edges[i + 1]) - X(edges[i]) - 2}" height="22" rx="3"/>`;
      for (const e of [5, 2, -1, -4, -7, -10]) b += text(X(e), 158, fP(Math.pow(10, e)), 'tick', e === 5 ? 'start' : e === -10 ? 'end' : 'middle');
      b += `<path class="pin" d="M${X(val.scale)} 116l-7 -11h14z"/>`;
      b += text(W / 2, 38, t(PLACES.find((x) => p >= x[0])[1]), 'viz-big', 'middle') + text(W / 2, 62, p > 1e5 ? fP(p) : `${fP(p)} · ${t(name[at].name)}`, 'mark-text', 'middle');
      put('scale', svg(b, t('Pressure')));
      read('scale', t('{n} molecules per cm³ · mean free path {l}', { n: U.sci(n.n / 1e6), l: U.freePath(n.lam) }));
    },
    flow() {
      const st = P.gasState(air, Math.pow(10, val.flow), 0.1);
      const name = { molecular: 'Molecular flow', transition: 'Transition flow', viscous: 'Viscous flow' }[st.regime];
      read('flow', t('{p} in a Ø{d} tube: mean free path {l}, Kn = {k}. {r}.', { p: fP(st.p), d: fL(0.1), l: U.freePath(st.lam), k: U.sci(st.Kn), r: t(name) }));
    },
    line() {
      const d = val.line / 1000, S = 0.3;
      const C = P.elementC({ type: 'tube', d, L: 0.5, bends: 0, alpha: 0.25, entrance: true }, air, 1e-6).C;
      const Se = P.seff(S, C), h = Math.max(8, 120 * d / 0.2);
      let b = `<rect class="ch" x="14" y="26" width="100" height="120" rx="10"/><rect class="elem" x="114" y="${86 - h / 2}" width="190" height="${h}"/>`;
      b += `<circle class="pump hv" cx="340" cy="86" r="36"/>` + text(64, 90, t('Chamber'), 'lbl', 'middle') + text(340, 90, fS(S), 'lbl', 'middle') + text(209, 18, `Ø${fL(d)} × ${fL(0.5)}`, 'mark-text', 'middle');
      b += `<rect class="bar-bg" x="14" y="172" width="432" height="14" rx="7"/><rect class="bar" x="14" y="172" width="${(432 * Se / S).toFixed(1)}" height="14" rx="7"/>`;
      put('line', svg(b, t('Pumping lines')));
      read('line', t('The tube conducts {c}. Of the {s} pump, {e} ({x}) reaches the chamber.', { c: fS(C), s: fS(S), e: fS(Se), x: root.I18N.pct(U.fmtNumber(100 * Se / S, 0)) }));
    },
    outgas() {
      const q = (tt, baked) => P.outgRate('ss', { surface: 'normal', baked, bakeH: 0 }, tt * 3600);
      const X = (h) => 52 + Math.log10(h) / 4 * 390, Y = (v) => 14 + (-4.5 - Math.log10(v)) / 6 * 160;
      let b = '';
      for (let e = -5; e >= -10; e--) b += `<line class="grid" x1="52" x2="442" y1="${Y(Math.pow(10, e))}" y2="${Y(Math.pow(10, e))}"/>`;
      for (const [h, l] of [[1, '1 h'], [10, '10 h'], [100, '100 h'], [1000, '1000 h'], [10000, '10⁴ h']]) b += `<line class="grid" x1="${X(h)}" x2="${X(h)}" y1="14" y2="174"/>` + text(X(h), 190, l, 'tick', 'middle');
      b += `<line class="curve hv" x1="${X(1)}" y1="${Y(q(1))}" x2="${X(1e4)}" y2="${Y(q(1e4))}"/><line class="curve sp-H2" x1="${X(1)}" y1="${Y(q(1, true))}" x2="${X(1e4)}" y2="${Y(q(1, true))}"/>`;
      b += text(X(14), Y(q(10)) - 8, t('Unbaked')) + text(X(1.3), Y(q(1, true)) - 8, t('After bakeout'));
      b += `<circle class="dot-eval" cx="${X(val.outgas)}" cy="${Y(q(val.outgas))}" r="6"/>` + `<text class="axis-title" transform="translate(14 94) rotate(-90)" text-anchor="middle">${t('Outgassing')}</text>`;
      put('outgas', svg(b, t('Outgassing')));
      read('outgas', t('After {t} of pumping, unbaked steel still releases {n} times as much gas as baked steel.', { t: P.fmtTime(val.outgas * 3600, t, (x) => U.fmtNumber(x, 0)), n: U.fmtNumber(q(val.outgas) / q(1, true), 0) }));
    },
    seals() {
      const seal = { mat: 'viton', D: 0.4, n: 1, dbl: val.seals === 'double', pint: 100 };
      const Q = val.seals === 'metal' ? 0 : P.sealPermeation(seal, 293.15, 101325);
      read('seals', val.seals === 'metal' ? t('Metal gasket: practically no air passes.')
        : t('Air through a Ø{d} Viton seal: {q}, day after day.', { d: fL(0.4), q: U.format('throughput', Q) }));
    },
    leak() {
      const x = val.leak / 100, X = (a) => 50 + a * 390, Y = (v) => 172 - v * 150;
      const pts = [];
      for (let i = 0; i <= 60; i++) { const a = i / 60; pts.push(`${X(a).toFixed(1)},${Y(0.95 * (x * a + (1 - x) * 0.75 * (1 - Math.exp(-a * 5)))).toFixed(1)}`); }
      let b = `<path class="axis-l" d="M50 14V172H446"/><polyline class="curve ${val.leak >= 50 ? 'rough' : 'hv'}" points="${pts.join(' ')}"/>`;
      b += text(248, 196, t('Time after closing the valve'), 'axis-title', 'middle') + `<text class="axis-title" transform="translate(32 94) rotate(-90)" text-anchor="middle">${t('Pressure')}</text>`;
      put('leak', svg(b, t('Rate-of-rise test')));
      read('leak', t(val.leak >= 80 ? 'A straight line: gas keeps coming in at the same rate. Look for a leak.' : val.leak <= 20 ? 'The rise levels off: hardly any more gas comes off the walls. No leak, just outgassing.' : 'A bit of both: a fast start that turns into a steady climb.'));
    },
  };

  // ---------- particle pictures: gas in a tube, air through a seal ----------
  let gas = [], air2 = [];
  function resetGas() { gas = Array.from({ length: 60 }, () => { const a = Math.random() * 7; return { x: Math.random() * W, y: 34 + Math.random() * 142, vx: Math.cos(a), vy: Math.sin(a), hit: 0 }; }); }
  function stepFlow(dt) {
    const Kn = P.gasState(air, Math.pow(10, val.flow), 0.1).Kn;
    const molecular = Kn > 1, rate = molecular ? 0 : Kn < 0.01 ? 6 : 1.6;
    const drift = molecular ? 0 : Kn < 0.01 ? 75 : 30;
    for (const q of gas) {
      q.hit = Math.max(0, q.hit - dt * 4);
      if (Math.random() < dt * rate) { const a = Math.random() * 7; q.vx = Math.cos(a); q.vy = Math.sin(a); q.hit = 1; }
      q.x += (q.vx * 95 + drift) * dt; q.y += q.vy * 95 * dt;
      if (q.y < 34 || q.y > 176) { q.y = Math.max(34, Math.min(176, q.y)); const a = (q.y < 100 ? 0 : Math.PI) + 0.15 + Math.random() * 2.8; q.vx = Math.cos(a); q.vy = Math.sin(a); }
      if (q.x > W) q.x = 0; else if (q.x < 0) q.x = W;
    }
  }
  function stepSeal(dt) {
    const rate = val.seals === 'single' ? 1 : 0.02;
    while (air2.filter((q) => !q.in).length < 46) air2.push({ x: 10 + Math.random() * 120, y: 20 + Math.random() * 170, a: Math.random() * 7, in: false });
    for (const q of air2) {
      if (Math.random() < dt * 4) q.a = Math.random() * 7;
      const v = q.in === 'rubber' ? 16 : 70;
      if (q.in === 'rubber') q.x += v * dt;
      else { q.x += Math.cos(q.a) * v * dt; q.y += Math.sin(q.a) * v * dt; }
      if (!q.in) {
        q.x = Math.max(6, q.x); q.y = Math.max(8, Math.min(202, q.y));
        if (q.x > 158) { if (Math.abs(q.y - 105) < 32 && val.seals !== 'metal' && Math.random() < dt * 14 * rate) q.in = 'rubber'; else { q.x = 158; q.a = Math.PI + (Math.random() - 0.5) * 2; } }
      } else if (q.in === 'rubber') { if (q.x > 226) { q.in = 'vac'; q.a = (Math.random() - 0.5) * 2; } } else { q.y = Math.max(8, Math.min(202, q.y)); if (q.x < 232) { q.x = 232; q.a = (Math.random() - 0.5) * 2; } }
    }
    air2 = air2.filter((q) => q.x < W + 5 && !(q.in === 'vac' && Math.random() < dt * 0.15));
    if (val.seals !== 'single') air2 = air2.filter((q) => q.in !== 'vac' || Math.random() > dt);
  }
  function paint(id) {
    const cv = $(`[data-lesson="${id}"] canvas`);
    if (!cv || !cv.clientWidth) return;
    const dpr = Math.min(2, root.devicePixelRatio || 1), w = Math.round(cv.clientWidth * dpr);
    if (cv.width !== w) { cv.width = w; cv.height = Math.round(w * H / W); }
    const c = cv.getContext('2d'), css = getComputedStyle(document.documentElement), v = (n) => css.getPropertyValue(n).trim();
    c.setTransform(w / W, 0, 0, w / W, 0, 0); c.clearRect(0, 0, W, H);
    const dot = (x, y, col, r = 3) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
    if (id === 'flow') {
      c.fillStyle = v('--metal'); c.strokeStyle = v('--metal-edge');
      for (const y of [16, 180]) { c.fillRect(0, y, W, 14); c.strokeRect(-2, y, W + 4, 14); }
      const mol = P.gasState(air, Math.pow(10, val.flow), 0.1).Kn > 1;
      for (const q of (mol ? gas.slice(0, 22) : gas)) {
        if (mol) { c.strokeStyle = v('--s1'); c.globalAlpha = 0.4; c.beginPath(); c.moveTo(q.x, q.y); c.lineTo(q.x - q.vx * 18, q.y - q.vy * 18); c.stroke(); c.globalAlpha = 1; }
        dot(q.x, q.y, q.hit > 0.3 && !mol ? v('--s2') : v('--s1'));
      }
    } else {
      c.fillStyle = v('--metal'); c.strokeStyle = v('--metal-edge');
      for (const y of [0, 140]) { c.fillRect(162, y, 66, 70); c.strokeRect(162, y, 66, 70); }
      if (val.seals === 'metal') { c.fillStyle = '#c17f45'; c.fillRect(162, 70, 66, 70); } else {
        c.fillStyle = v('--rubber'); c.globalAlpha = 0.75;
        const rs = val.seals === 'double' ? [[178, 16], [212, 16]] : [[195, 33]];
        for (const [x, rx] of rs) { c.beginPath(); c.ellipse(x, 105, rx, 35, 0, 0, 7); c.fill(); }
        c.globalAlpha = 1;
      }
      for (const q of air2) dot(q.x, q.y, v('--s2'), 2.8);
      c.fillStyle = v('--text-2'); c.font = '600 12px system-ui, sans-serif';
      c.fillText(t('Air'), 14, 18); c.textAlign = 'right'; c.fillText(t('Vacuum'), W - 12, 18); c.textAlign = 'start';
    }
  }

  const moving = () => current === 'flow' || current === 'seals';
  function frame(ts) {
    raf = 0;
    if (!visible || paused || !moving() || document.hidden) return;
    const dt = Math.min(0.05, (ts - last) / 1000 || 0); last = ts;
    if (current === 'flow') stepFlow(dt); else stepSeal(dt);
    paint(current);
    raf = requestAnimationFrame(frame);
  }
  function run() { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }

  function show(id, focus) {
    current = id;
    for (const b of $$('#lesson-tabs [role="tab"]')) {
      const on = b.dataset.tab === id;
      b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1;
      if (on && focus) b.focus();
    }
    for (const l of $$('[data-lesson]')) l.hidden = l.dataset.lesson !== id;
    $('#lesson-pause').hidden = !moving();
    refresh(id);
  }
  function refresh(id) {
    draw[id](); spoken(id);
    if (id === 'flow' || id === 'seals') { if (id === 'seals' && !air2.length) for (let i = 0; i < 300; i++) stepSeal(0.03); paint(id); run(); }
  }
  function progress() {
    for (const b of $$('#lesson-tabs [role="tab"]')) b.classList.toggle('done', solved.has(b.dataset.tab));
    $('#lesson-progress').textContent = t('{n} of {m} questions solved', { n: solved.size, m: $$('[data-lesson]').length });
    $('#lesson-bar').style.width = (100 * solved.size / $$('[data-lesson]').length) + '%';
  }
  const pauseLabel = () => { $('#lesson-pause').textContent = t(paused ? 'Play' : 'Pause'); };

  const Learn = {
    /** Units, language or theme changed. */
    update() { draw[current](); if (moving()) paint(current); progress(); pauseLabel(); for (const e of $$('.quiz-out')) if (e.dataset.msg) e.textContent = t(e.dataset.msg); },
    init() {
      try { solved = new Set(JSON.parse(localStorage.getItem(KEY) || '[]').filter((x) => draw[x])); } catch (e) { /* storage unavailable */ }
      paused = reduced();
      resetGas();
      const tabs = $('#lesson-tabs');
      tabs.addEventListener('click', (e) => { const b = e.target.closest('[role="tab"]'); if (b) show(b.dataset.tab); });
      tabs.addEventListener('keydown', (e) => {
        const all = $$('[role="tab"]', tabs), i = all.findIndex((b) => b.dataset.tab === current);
        const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        if (d) { e.preventDefault(); show(all[(i + d + all.length) % all.length].dataset.tab, true); }
      });
      $('#learn').addEventListener('input', (e) => { const k = e.target.dataset.val; if (!k) return; val[k] = k === 'outgas' ? Math.pow(10, +e.target.value) : k === 'scale' ? -e.target.value : +e.target.value; refresh(k); spoken(k); });
      $('#learn').addEventListener('click', (e) => {
        const sg = e.target.closest('[data-seal]');
        if (sg) { val.seals = sg.dataset.seal; for (const b of $$('[data-seal]')) b.setAttribute('aria-checked', String(b === sg)); air2 = []; refresh('seals'); return; }
        const an = e.target.closest('.quiz button');
        if (an) {
          const q = an.closest('.quiz'), id = an.closest('[data-lesson]').dataset.lesson, ok = an.hasAttribute('data-right');
          for (const b of $$('button', q)) b.classList.remove('right', 'wrong');
          an.classList.add(ok ? 'right' : 'wrong');
          const out = $('.quiz-out', q);
          out.dataset.msg = ok ? 'Correct.' : 'Not quite, try again.';
          out.textContent = t(out.dataset.msg);
          if (ok) { solved.add(id); try { localStorage.setItem(KEY, JSON.stringify([...solved])); } catch (err) { /* storage unavailable */ } progress(); }
          return;
        }
        if (e.target.closest('#lesson-ror')) $('#ror-open').click();
      });
      $('#lesson-pause').addEventListener('click', () => { paused = !paused; pauseLabel(); if (!paused) run(); });
      if ('IntersectionObserver' in root) new IntersectionObserver((en) => { visible = en[en.length - 1].isIntersecting; if (visible) run(); }).observe($('#learn'));
      document.addEventListener('visibilitychange', () => { if (!document.hidden) run(); });
      show('scale'); progress(); pauseLabel();
    },
  };
  root.Learn = Learn;
})(window);
