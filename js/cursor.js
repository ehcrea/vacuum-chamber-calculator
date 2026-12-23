/*
 * Readout for the pump-down and gas composition charts: point at a chart to read the
 * values, click to move the animation there. Also draws the cursor that follows the
 * animation (player.js). The charts carry their axis geometry in data-ax.
 */
(function (root) {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const IDS = ['chart', 'comp-chart'];
  let get = null, at = null;

  const axesOf = (svg) => {
    const [W, H, ml, mt, pw, ph, xLo, xHi, yLo, yHi] = svg.dataset.ax.split(',').map(Number);
    return { W, H, ml, mt, pw, ph, xLo, xHi, yLo, yHi };
  };
  function mark(svg, cls, x, y) {
    const a = axesOf(svg);
    let g = svg.querySelector('g.' + cls);
    if (!g) {
      g = document.createElementNS(NS, 'g'); g.setAttribute('class', cls);
      g.innerHTML = '<line/><circle r="5"/>'; svg.appendChild(g);
    }
    const l = g.firstChild, c = g.lastChild;
    l.setAttribute('x1', x); l.setAttribute('x2', x); l.setAttribute('y1', a.mt); l.setAttribute('y2', a.mt + a.ph);
    c.setAttribute('cx', x); c.setAttribute('cy', y);
  }
  function place(svg, tt, p, cls) {
    const a = axesOf(svg);
    const x = a.ml + (Math.log10(Math.max(tt, 1)) - a.xLo) / (a.xHi - a.xLo) * a.pw;
    const y = a.mt + (a.yHi - Math.log10(root.Units.toDisplay('pressure', p))) / (a.yHi - a.yLo) * a.ph;
    mark(svg, cls, x.toFixed(1), Math.max(a.mt, Math.min(a.mt + a.ph, y)).toFixed(1));
  }

  const ChartCursor = {
    /** Mark the moment tt [s] with pressure p [Pa] in both charts. */
    set(tt, p) {
      at = [tt, p];
      for (const id of IDS) { const svg = document.querySelector(`#${id} svg[data-ax]`); if (svg) place(svg, tt, p, 'cursor'); }
    },
    /** source() gives { r, f }: the results and the formatting functions. */
    init(source) {
      get = source;
      for (const id of IDS) {
        const box = document.getElementById(id);
        const tip = document.createElement('div');
        tip.className = 'chart-tip'; tip.hidden = true; tip.setAttribute('aria-hidden', 'true');
        box.after(tip);
        const time = (e) => {
          const svg = box.querySelector('svg[data-ax]');
          if (!svg || !get().r) return null;
          const a = axesOf(svg), b = svg.getBoundingClientRect(), k = Math.min(b.width / a.W, b.height / a.H);
          const x = (e.clientX - b.left - (b.width - a.W * k) / 2) / k;
          if (x < a.ml - 4 || x > a.ml + a.pw + 4) return null;
          const q = Math.max(0, Math.min(1, (x - a.ml) / a.pw));
          return { svg, b, tt: Math.pow(10, a.xLo + q * (a.xHi - a.xLo)) };
        };
        const hide = () => { tip.hidden = true; const g = box.querySelector('g.hover'); if (g) g.remove(); };
        box.addEventListener('pointermove', (e) => {
          const h = time(e);
          if (!h) { hide(); return; }
          const { r, f } = get(), x = root.Player.sampleAt(r, h.tt), t = root.I18N.t;
          place(h.svg, h.tt, x.p, 'hover');
          let html = `<b>${f.fTime(h.tt)}</b><span>${t('Pressure')}</span><i>${f.fP(x.p)}</i>`;
          if (id === 'comp-chart') for (const k of ['H2O', 'H2', 'air', 'other']) html += `<span class="g-${k}">${t(root.Charts.GAS_NAMES[k])}</span><i>${f.fP(x.frac[k] * x.gasShare * x.p)}</i>`;
          else html += `<span>${t('Phase')}</span><i>${t(x.phase === 'hv' ? 'High vacuum' : 'Roughing')}</i>`;
          tip.innerHTML = html; tip.hidden = false;
          const card = box.parentNode.getBoundingClientRect(), left = e.clientX - card.left, w = tip.offsetWidth;
          tip.style.left = Math.max(6, Math.min(card.width - w - 6, left > card.width / 2 ? left - w - 16 : left + 16)) + 'px';
          tip.style.top = (h.b.top - card.top + 26) + 'px';
        });
        box.addEventListener('pointerleave', hide);
        box.addEventListener('click', (e) => { const h = time(e); if (h) root.Player.seek(h.tt); });
      }
    },
  };
  root.ChartCursor = ChartCursor;
})(window);
