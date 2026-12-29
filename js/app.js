/*
 * Vacuum Chamber Calculator: user interface. State is kept in SI units
 * (m, m², Pa, m³/s, Pa·m³/s, s; temperatures in °C).
 */
(function () {
  'use strict';

  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));
  const t = (text, params) => I18N.t(text, params);
  const U = Units;
  const P = Physics;
  const H = 3600;
  const APP = 'vacuum';

  let state = Presets.clone(Presets.DEFAULTS);
  let res = null;

  // ---------- Formatting ----------
  const fP = (v) => U.format('pressure', v);
  const fQ = (v) => U.format('throughput', v);
  const fS = (v) => U.format('speed', v, { digits: v * 1000 >= 100 ? 0 : v * 1000 >= 10 ? 1 : 2 });
  const fL = (v) => U.format('length', v, { digits: U.system === 'IMP' ? 2 : v * 1000 >= 100 ? 0 : 1 });
  const fNum = (v, d) => U.fmtNumber(v, d);
  const fTime = (v) => (v === null || v === undefined ? t('not reached') : P.fmtTime(v, t, (x) => U.fmtNumber(x, x >= 100 ? 0 : x >= 10 ? 1 : 2)));
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  /** Format a typed parameter of a design check ({ q, v }) in the current units and language. */
  function fmtParam(x) {
    if (x && typeof x === 'object') {
      if (x.q === 'pct') return I18N.pct(fNum(x.v, 0));
      if (x.q === 'num') return fNum(x.v, 1);
      if (x.q === 'time') return fTime(x.v);
      if (x.q === 'speed') return fS(x.v);
      if (x.q === 'temp') return U.format('temp', x.v, { digits: 0 });
      if (x.q === 'stress') return U.format('stress', x.v, { digits: 0 });
      if (x.q === 'roughS') return U.format('roughS', x.v, { digits: 2 });
      return U.format(x.q, x.v);
    }
    return typeof x === 'number' ? fNum(x) : x;
  }
  const issueText = (i) => {
    const p = {};
    for (const k in i.params) p[k] = fmtParam(i.params[k]);
    return t(i.text, p);
  };

  // ---------- Inputs ----------
  function readInput(el) {
    const q = el.dataset.q;
    if (el.type === 'checkbox') return el.checked;
    if (!q) return el.value;
    const v = parseFloat(el.value);
    if (!isFinite(v)) return null;
    return U.fromDisplay(q, v);
  }
  function fmtInput(q, v) { return U.inputValue(q, v); }

  function writeInputs() {
    for (const el of $$('#form [data-key]')) {
      const k = el.dataset.key, v = state[k];
      if (el.type === 'checkbox') el.checked = !!v;
      else if (el.dataset.q) el.value = fmtInput(el.dataset.q, v);
      else el.value = v;
      el.classList.remove('bad');
    }
    for (const el of $$('[data-unit]')) el.textContent = U.label(el.dataset.unit) ? `[${U.label(el.dataset.unit)}]` : '';
    $('#te-label').firstChild.nodeValue = t(state.shape === 'box' ? 'Lid thickness' : 'End-plate thickness');
    setSeg('#shape-picker', 'shape', state.shape);
    setSeg('#units', 'units', U.system);
    $('#punit').value = U.punit;
    writePts();
    renderRows();
    visibility();
  }

  // Speed-curve points from a data sheet: shown in the display units, stored in SI.
  const PTS = { rough: 'roughS', hv: 'speed' };
  function writePts() {
    for (const [k, q] of Object.entries(PTS)) {
      $('#' + k + '-pts').value = (state[k + 'Pts'] || []).map(([p, S]) => `${fmtInput('pressure', p)}\t${fmtInput(q, S)}`).join('\n');
    }
  }
  function readPts(k, text) {
    state[k + 'Pts'] = RoR.parse(text).filter(([p, S]) => p > 0 && S > 0).map(([p, S]) => [U.fromDisplay('pressure', p), U.fromDisplay(PTS[k], S)]);
  }
  // Switching to "from the data sheet": start from the typical curve of the pump type.
  function seedPts(k) {
    if ((state[k + 'Pts'] || []).length >= 2) return;
    const typ = (k === 'hv' ? Data.hv(state.hvType) : Data.rough(state.roughType)).curve || [[1e5, 1], [1, 1]];
    const S = k === 'hv' ? state.hvS : state.roughS;
    state[k + 'Pts'] = typ.map(([p, f]) => [p, f * S]);
  }

  function setSeg(sel, attr, value) {
    for (const b of $$(sel + ' button[role="radio"]')) b.setAttribute('aria-checked', String(b.dataset[attr] === value));
  }

  function visibility() {
    const hv = Data.hv(state.hvType);
    const tags = new Set([state.shape]);
    if (state.baked) tags.add('baked');
    if (state.boosterOn) tags.add('booster');
    if (hv.id !== 'none') tags.add('hv');
    if (hv.id !== 'none' && !hv.capture) tags.add('backed');
    if (state.roughCurve === 'sheet') tags.add('roughSheet');
    if (hv.id !== 'none' && state.hvCurve === 'sheet') tags.add('hvSheet');
    if (hv.id !== 'none' && state.hvGas === 'own') tags.add('hvOwn');
    for (const el of $$('[data-show]')) el.hidden = !el.dataset.show.split(' ').some((x) => tags.has(x));
  }

  // When a pump type changes, take over its typical values.
  function applyPumpDefaults(kind) {
    if (kind === 'rough') {
      const p = Data.rough(state.roughType);
      if (p.id === 'custom') return;
      state.roughPu = p.pu; state.roughS = p.def / H;
    } else {
      const p = Data.hv(state.hvType);
      if (p.id === 'none' || p.id === 'custom') return;
      state.hvPu = p.pu; state.hvS = p.def / 1000; state.hvCross = p.cross;
      if (p.backing) state.hvBacking = p.backing;
    }
  }

  function bindForm() {
    const form = $('#form');
    form.addEventListener('input', (e) => {
      const el = e.target;
      if (el.dataset.key) {
        const v = readInput(el);
        if (v === null) { el.classList.add('bad'); schedule(); return; }
        el.classList.remove('bad');
        state[el.dataset.key] = v;
        if (el.dataset.key === 'roughType') { applyPumpDefaults('rough'); writeInputs(); }
        if (el.dataset.key === 'hvType') { applyPumpDefaults('hv'); writeInputs(); }
        if ((el.dataset.key === 'roughCurve' || el.dataset.key === 'hvCurve') && v === 'sheet') { seedPts(el.dataset.key.replace('Curve', '')); writePts(); }
        if (el.dataset.key === 'roughCurve' || el.dataset.key === 'hvCurve') visibility();
        if (el.dataset.key === 'hvGas') {
          // own values start from the typical ones of the pump type
          if (v === 'own') { const k = Data.hv(state.hvType).gas || {}; for (const i of ['H2O', 'H2', 'other']) state['hvK' + i] = Math.round(100 * (k[i] || 1)); }
          writeInputs();
        }
        if (el.type === 'checkbox') visibility();
        schedule();
      } else if (el.dataset.row) rowInput(el);
      else if (el.id === 'rough-pts' || el.id === 'hv-pts') { readPts(el.id.split('-')[0], el.value); schedule(); }
    });
    form.addEventListener('change', (e) => { if (e.target.tagName === 'SELECT' && e.target.dataset.row) rowInput(e.target, true); });
    $('#shape-picker').addEventListener('click', (e) => {
      const b = e.target.closest('button[role="radio"]');
      if (!b) return;
      state.shape = b.dataset.shape;
      writeInputs();
      schedule();
    });
    form.addEventListener('click', (e) => {
      const del = e.target.closest('[data-del]');
      if (del) {
        const [list, i] = del.dataset.del.split(':');
        state[list].splice(+i, 1);
        renderRows(); schedule();
        return;
      }
      const add = e.target.closest('[data-add-line]');
      if (add) {
        state[add.dataset.addLine].push({ type: 'tube', d: 0.04, L: 0.5, bends: 0, alpha: 0.25, entrance: true });
        renderRows(); schedule();
      }
    });
    $('#add-comp').addEventListener('click', () => { state.comps.push({ mat: 'ss', area: 0.1 }); renderRows(); schedule(); });
    $('#add-seal').addEventListener('click', () => { state.seals.push({ mat: 'viton', D: 0.1, d: 0.00353, n: 1, dbl: false, pint: 100 }); renderRows(); schedule(); });
    form.addEventListener('submit', (e) => e.preventDefault());
  }

  // ---------- Row editors (parts, seals, line elements) ----------
  const ELEMENT_FIELDS = {
    tube: [['d', 'Diameter', 'length'], ['L', 'Length', 'length'], ['bends', 'Bends', 'num'], ['alpha', 'Bend type', 'alpha'], ['entrance', 'Entrance from chamber', 'check']],
    orifice: [['d', 'Diameter', 'length'], ['dt', 'Upstream tube Ø (0 = wall)', 'length']],
    rect: [['a', 'Width a', 'length'], ['b', 'Height b', 'length'], ['L', 'Length', 'length'], ['entrance', 'Entrance from chamber', 'check']],
    annulus: [['du', 'Outer diameter', 'length'], ['di', 'Inner diameter', 'length'], ['L', 'Length', 'length'], ['entrance', 'Entrance from chamber', 'check']],
    fixed: [['C', 'Conductance (air, 20 °C)', 'speed']],
    flange: [['size', 'Flange', 'flange'], ['part', 'Fitting', 'part'], ['L', 'Length', 'length'], ['entrance', 'Entrance from chamber', 'check']],
  };
  const ELEMENT_TYPES = [['tube', 'Tube'], ['flange', 'Flanged part (KF, ISO, CF)'], ['orifice', 'Orifice / aperture'], ['rect', 'Rectangular duct'], ['annulus', 'Annular gap'], ['fixed', 'Valve / baffle (given C)']];
  const ELEMENT_DEFAULTS = { tube: { d: 0.04, L: 0.5, bends: 0, alpha: 0.25, entrance: true }, orifice: { d: 0.04, dt: 0 }, rect: { a: 0.1, b: 0.02, L: 0.2, entrance: true }, annulus: { du: 0.1, di: 0.08, L: 0.2, entrance: true }, fixed: { C: 0.5 }, flange: { size: 'KF40', part: 'nipple', L: 0.2, entrance: true } };

  function field(list, i, key, label, q, value, extra = '') {
    if (q === 'check') return `<label class="check"><input type="checkbox" data-row="${list}:${i}:${key}" ${value !== false ? 'checked' : ''}> ${esc(t(label))}</label>`;
    if (q === 'alpha') {
      const opts = [[0.25, 'Smooth'], [0.5, 'Normal'], [1, 'Sharp (mitred)']].map(([v, n]) => `<option value="${v}" ${+value === v ? 'selected' : ''}>${esc(t(n))}</option>`).join('');
      return `<label>${esc(t(label))}<select data-row="${list}:${i}:${key}" data-rq="float">${opts}</select></label>`;
    }
    if (q === 'flange') {
      const groups = Data.FLANGE_STDS.map((st) => `<optgroup label="${esc(t(st.name))} · ${esc(t(st.seal))}">` + Data.FLANGES.filter((f) => f.std === st.id)
        .map((f) => `<option value="${f.id}" ${f.id === value ? 'selected' : ''}>${esc(f.name)}</option>`).join('') + '</optgroup>').join('');
      return `<label>${esc(t(label))}<select data-row="${list}:${i}:${key}">${groups}</select></label>`;
    }
    if (q === 'part') {
      const opts = Data.FLANGE_PARTS.map((x) => `<option value="${x.id}" ${x.id === value ? 'selected' : ''}>${esc(t(x.name))}</option>`).join('');
      return `<label>${esc(t(label))}<select data-row="${list}:${i}:${key}">${opts}</select></label>`;
    }
    const u = U.label(q);
    return `<label>${esc(t(label))} ${u ? `<span class="u">[${esc(u)}]</span>` : ''}<input type="number" step="any" min="0" data-row="${list}:${i}:${key}" data-rq="${q}" value="${fmtInput(q, value)}" ${extra}></label>`;
  }
  const delBtn = (list, i) => `<button type="button" class="btn btn-icon row-del" data-del="${list}:${i}" title="${esc(t('Remove'))}" aria-label="${esc(t('Remove'))}">✕</button>`;

  function renderRows() {
    // internal parts
    $('#comps').innerHTML = state.comps.map((c, i) => {
      const opts = Data.OUTGASSING.map((m) => `<option value="${m.id}" ${m.id === c.mat ? 'selected' : ''}>${esc(t(m.name))}</option>`).join('');
      let html = `<div class="row"><label>${esc(t('Material'))}<select data-row="comps:${i}:mat">${opts}</select></label>${field('comps', i, 'area', 'Surface area', 'area', c.area)}`;
      if (c.mat === 'custom') {
        html += field('comps', i, 'q1h', 'Outgassing after 1 h', 'outg', c.q1h !== undefined ? c.q1h : 1e-5);
        html += field('comps', i, 'alpha', 'Decay exponent α', 'num', c.alpha !== undefined ? c.alpha : 1);
        html += field('comps', i, 'baked', 'After bakeout', 'outg', c.baked !== undefined ? c.baked : 1e-9);
      }
      return html + delBtn('comps', i) + '</div>';
    }).join('') || `<p class="hint">${esc(t('No internal parts.'))}</p>`;
    // seals
    $('#seals').innerHTML = state.seals.map((s, i) => {
      const opts = Data.SEALS.map((m) => `<option value="${m.id}" ${m.id === s.mat ? 'selected' : ''}>${esc(t(m.name))}</option>`).join('');
      let html = `<div class="row"><label>${esc(t('Material'))}<select data-row="seals:${i}:mat">${opts}</select></label>`;
      html += field('seals', i, 'D', 'Seal diameter', 'length', s.D) + field('seals', i, 'd', 'Cord Ø', 'length', s.d) + field('seals', i, 'n', 'Count', 'num', s.n);
      html += field('seals', i, 'dbl', 'Double, pumped interspace', 'check', !!s.dbl);
      if (s.dbl) html += field('seals', i, 'pint', 'Interspace pressure', 'pressure', s.pint);
      return html + delBtn('seals', i) + '</div>';
    }).join('') || `<p class="hint">${esc(t('No elastomer seals (metal seals only).'))}</p>`;
    // lines
    for (const list of ['roughLine', 'hvLine']) {
      $('#' + list).innerHTML = state[list].map((el, i) => {
        const opts = ELEMENT_TYPES.map(([v, n]) => `<option value="${v}" ${v === el.type ? 'selected' : ''}>${esc(t(n))}</option>`).join('');
        let html = `<div class="row"><label>${esc(t('Element'))}<select data-row="${list}:${i}:type">${opts}</select></label>`;
        for (const [k, lab, q] of ELEMENT_FIELDS[el.type]) {
          if (el.type === 'flange' && k === 'L' && el.part !== 'nipple') continue; // other parts have catalogue lengths
          html += field(list, i, k, lab, q, el[k] !== undefined ? el[k] : ELEMENT_DEFAULTS[el.type][k]);
        }
        return html + delBtn(list, i) + '</div>';
      }).join('') || `<p class="hint">${esc(t('Pump directly on the chamber (no line).'))}</p>`;
    }
  }

  function rowInput(el, rerender) {
    const [list, i, key] = el.dataset.row.split(':');
    const item = state[list][+i];
    const q = el.dataset.rq;
    let v;
    if (el.type === 'checkbox') v = el.checked;
    else if (!q) v = el.value;
    else if (q === 'float') v = parseFloat(el.value);
    else {
      v = parseFloat(el.value);
      if (!isFinite(v)) { el.classList.add('bad'); schedule(); return; }
      el.classList.remove('bad');
      v = U.fromDisplay(q, v);
    }
    if (key === 'type') {
      state[list][+i] = Object.assign({ type: v }, ELEMENT_DEFAULTS[v]);
      renderRows();
    } else {
      item[key] = v;
      if (key === 'mat' || key === 'dbl' || key === 'part') renderRows();
    }
    schedule();
  }

  // ---------- Render ----------
  let timer = null;
  function schedule() { clearTimeout(timer); timer = setTimeout(() => render(), 120); }

  function valid() {
    const s = state;
    const pos = (v) => isFinite(v) && v > 0;
    if (s.shape === 'box' && !(pos(s.L) && pos(s.W) && pos(s.H))) return false;
    if (s.shape === 'cyl' && !(pos(s.D) && pos(s.L))) return false;
    if (s.shape === 'sphere' && !pos(s.D)) return false;
    if (!(pos(s.target) && pos(s.p0) && pos(s.tEval) && pos(s.roughS) && pos(s.tw))) return false;
    if (s.hvType !== 'none' && !(pos(s.hvS) && pos(s.hvCross))) return false;
    if (s.hvType !== 'none' && s.hvGas === 'own' && !(pos(s.hvKH2O) && pos(s.hvKH2) && pos(s.hvKother))) return false;
    for (const l of [s.roughLine, s.hvLine]) for (const e of l) {
      if (e.type === 'tube' && !(pos(e.d) && e.L >= 0)) return false;
      if (e.type === 'orifice' && !pos(e.d)) return false;
      if (e.type === 'rect' && !(pos(e.a) && pos(e.b))) return false;
      if (e.type === 'annulus' && !(pos(e.du) && e.du > e.di)) return false;
      if (e.type === 'fixed' && !pos(e.C)) return false;
    }
    return true;
  }

  // Chart width in SVG units: narrow on phones, so that the axis texts stay readable.
  const chartW = (sel, max) => { const w = $(sel).clientWidth; return w && w < max ? Math.max(340, w) : max; };

  /** Mark the fields that stop the calculation. A closed group on a phone opens, so that the field can be seen. */
  const MUST = ['D', 'L', 'W', 'H', 'tw', 'target', 'p0', 'tEval', 'roughS', 'hvS', 'hvCross', 'hvKH2O', 'hvKH2', 'hvKother'], ROW_MUST = ['d', 'a', 'b', 'du', 'C'];
  function markFields(ok) {
    let first = null;
    for (const el of $$('#form input[type="number"]')) {
      const key = el.dataset.key, row = (el.dataset.row || '').split(':'), v = parseFloat(el.value);
      const must = key ? MUST.includes(key) : /Line$/.test(row[0]) && ROW_MUST.includes(row[2]);
      const bad = !el.closest('[hidden]') && (!isFinite(v) || (!ok && must && v <= 0));
      el.classList.toggle('bad', bad);
      if (bad) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid');
      if (bad && !first) first = el;
    }
    if (first) openGroup(first.closest('fieldset'), true);
    return !first;
  }

  function render(opts = {}) {
    const ok = valid(), filled = markFields(ok);
    $('.results').classList.toggle('stale', !(ok && filled));
    for (const id of ['#pdf', '#csv', '#share', '#print']) $(id).disabled = !(ok && filled);
    if (!(ok && filled)) {
      res = null;
      Player.update(state, null);
      $('#hero').classList.add('invalid');
      $('#hero-value').textContent = '—';
      $('#hero-sub').textContent = t('Check the inputs: dimensions, speeds and pressures must be positive.');
      const chip = $('#status-chip'); chip.className = 'status-chip error'; chip.textContent = t('Problem');
      renderBar();
      return;
    }
    $('#hero').classList.remove('invalid');
    res = P.analyze(state);
    const w = opts.print ? 720 : chartW('#chart', 720), compact = !opts.print && $('#schematic').clientWidth < 560;
    renderHero();
    renderIssues();
    $('#chart').innerHTML = Charts.pumpDown(res, state, { fmtP: fP, t, w });
    $('#chart-legend').innerHTML = Charts.legend(res, t);
    renderComposition(w);
    renderVent();
    $('#speed-chart').innerHTML = Charts.speedCurves(res, state, { t, P, w });
    $('#speed-legend').innerHTML = Charts.speedLegend(res, t);
    $('#speed-note').textContent = t('Pump: speed at its inlet from the speed curve, falling to zero at the ultimate pressure. Chamber: effective speed through the pumping line, S_eff = Q/p. Speed curves: {curves}.', {
      curves: [...new Set([t(curveLabel(state.roughCurve)), res.pumps.hv ? t(curveLabel(state.hvCurve)) : t('no high-vacuum pump')])].join('; '),
    });
    $('#schematic').innerHTML = Drawing.schematic(state, res, { t, fL, fS, fP, compact });
    if (!opts.print) Player.update(state, res, { fP, fTime }, Drawing.layout(state, res, compact));
    renderLoads();
    renderMetrics();
    renderLines();
    renderPumps();
    renderStruct();
    if ($('#steps-card').open) $('#steps').innerHTML = Steps.html(state, res, { t, fP, fQ, fS, fL, fNum, fTime, U });
    renderHints();
    renderLibs();
    renderBar();
    if (!opts.print) { renderGroups(); remember(); Learn.update(); }
    if ($('#ror').open) { $('#ror-V').value = fmtInput('volume', ror.V); renderRor(); }
  }

  function level() {
    if (res.issues.some((i) => i.level === 'error')) return 'error';
    if (!res.ok || res.issues.some((i) => i.level === 'warn')) return 'warn';
    return 'ok';
  }

  function renderHero() {
    const lv = level();
    $('#hero-label').textContent = t('Pressure after {t} of pumping', { t: fTime(state.tEval) });
    const v = $('#hero-value');
    v.textContent = fP(res.pEval);
    v.className = 'hero-value ' + (res.ok ? 'ok' : 'error');
    const rng = res.rangeEval ? t(res.rangeEval.name) : '';
    $('#hero-sub').textContent = res.pd.tTarget !== null
      ? t('Target {p} reached after {t} · {range}', { p: fP(state.target), t: fTime(res.pd.tTarget), range: rng })
      : t('Target {p} not reached · {range}', { p: fP(state.target), range: rng });
    const side = [
      [t('Effective pumping speed'), fS(res.SeffMain)],
      [t('Gas load'), fQ(res.loadsEval.total)],
      [res.pumps.hv ? t('Time to crossover') : t('Time constant V/S'), res.pumps.hv ? fTime(res.pd.tCross) : fTime(res.tau)],
    ];
    $('#hero-side').innerHTML = side.map(([k, val]) => `<div><dt>${esc(k)}</dt><dd>${esc(val)}</dd></div>`).join('');
    renderScale();
    const chip = $('#status-chip');
    chip.className = 'status-chip ' + lv;
    chip.textContent = t(lv === 'ok' ? 'OK' : lv === 'warn' ? 'Check' : 'Problem');
  }

  /** Pressure scale from atmosphere to extreme-high vacuum, with the result and the target. */
  function renderScale() {
    const X = (p) => Math.max(0, Math.min(100, (5 - Math.log10(Math.max(p, 1e-12))) / 17 * 100));
    const R = Data.RANGES;
    let left = 0;
    $('#scale-ranges').innerHTML = R.map((x, i) => {
      const right = i === R.length - 1 ? 100 : X(x.lo), w = right - left;
      left = right;
      return `<span class="${x === res.rangeEval ? 'on' : ''}" style="width:${w.toFixed(2)}%" title="${esc(t(x.name))}">${esc(t(x.name))}</span>`;
    }).join('');
    $('#scale-now').style.left = X(res.pEval) + '%';
    $('#scale-target').style.left = X(state.target) + '%';
    $('#scale-target').title = `${t('Target')} ${fP(state.target)}`;
  }

  // ---------- Examples and section links ----------
  const SHAPES = {
    cyl: '<rect x="7" y="9" width="26" height="18" rx="4"/><path d="M33 18h6"/>',
    box: '<path d="M8 13h22v15H8zM8 13l5-5h22l-5 5M35 8v15l-5 5"/>',
    sphere: '<circle cx="20" cy="18" r="11"/><path d="M31 18h8M9 18q11 6 22 0"/>',
  };
  const FEATURED = ['lab', 'uhv', 'loadlock', 'sem', 'sputter', 'space', 'furnace', 'freeze', 'resin'];
  function renderStarters() {
    $('#starters').innerHTML = FEATURED.map((id) => Presets.PRESETS.find((p) => p.id === id)).map((p) => {
      const m = t(p.name).match(/^(.*?)\s*(?:\((.*)\))?$/);
      return `<button type="button" data-preset="${p.id}"><svg viewBox="0 0 44 36" aria-hidden="true">${SHAPES[p.state.shape || 'cyl']}</svg><span><b>${esc(m[1])}</b>${m[2] ? `<small>${esc(m[2])}</small>` : ''}</span></button>`;
    }).join('');
  }
  function bindSections() {
    $('#starters').addEventListener('click', (e) => {
      const b = e.target.closest('[data-preset]');
      if (!b) return;
      applyPreset(b.dataset.preset);
      for (const x of $$('#starters button')) x.classList.toggle('on', x === b);
    });
    const bar = $('.topbar');
    const size = () => {
      const fixed = getComputedStyle(bar).position === 'sticky' ? bar.offsetHeight : 0;
      document.documentElement.style.setProperty('--top', fixed + 'px');
    };
    size();
    let lastW = window.innerWidth;
    window.addEventListener('resize', () => { size(); if (window.innerWidth !== lastW) { lastW = window.innerWidth; schedule(); } });
    // The section links scroll without touching the hash, which holds the shared design.
    const links = $$('.sections [data-go]');
    document.addEventListener('click', (e) => {
      const a = e.target.closest('[data-go]');
      if (!a) return;
      const el = document.getElementById(a.dataset.go);
      const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
      el.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
      el.setAttribute('tabindex', '-1'); el.focus({ preventScroll: true });
    });
    const mark = () => {
      const line = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--top')) + 120;
      let on = links[0];
      for (const l of links) if (document.getElementById(l.dataset.go).getBoundingClientRect().top <= line) on = l;
      for (const l of links) if (l === on) l.setAttribute('aria-current', 'true'); else l.removeAttribute('aria-current');
    };
    let tick = 0;
    window.addEventListener('scroll', () => { if (!tick) tick = requestAnimationFrame(() => { tick = 0; mark(); }); }, { passive: true });
    mark();
  }

  // ---------- Gas composition and venting ----------
  const GAS_KEYS = ['H2O', 'H2', 'air', 'other'];
  function renderComposition(w) {
    $('#comp-chart').innerHTML = Charts.composition(res, state, { t, w });
    $('#comp-legend').innerHTML = Charts.compositionLegend(t);
    const c = res.compEval;
    if (!c) { $('#comp-bar').innerHTML = ''; $('#comp-text').textContent = ''; return; }
    const keys = GAS_KEYS.concat(c.frac.pump >= 0.005 ? ['pump'] : []);
    const name = (k) => t(k === 'pump' ? 'Pump ultimate pressure' : Charts.GAS_NAMES[k]);
    $('#comp-bar').innerHTML = keys.map((k) => `<span class="b-${k}" style="width:${(100 * c.frac[k]).toFixed(2)}%" title="${esc(name(k))}"></span>`).join('');
    const pct = (v) => I18N.pct(fNum(100 * v, 0));
    const list = keys.filter((k) => c.frac[k] >= 0.005).sort((a, b) => c.frac[b] - c.frac[a]).map((k) => `${name(k)} ${pct(c.frac[k])}`).join(' · ');
    $('#comp-text').textContent = t('After {t} of pumping ({p}): {list}', { t: fTime(state.tEval), p: fP(c.p), list });
    const gt = res.gasTable;
    $('#gas-speeds').hidden = !gt;
    if (!gt) return;
    const head = `<thead><tr><th>${esc(t('Gas'))}</th><th>${esc(t('Partial pressure'))}</th><th>${esc(t('Effective speed'))}</th><th>${esc(t('Pump speed'))}</th><th>${esc(t('Line conductance'))}</th><th>${esc(t('Gas load'))}</th></tr></thead>`;
    const rows = GAS_KEYS.map((k) => {
      const x = gt.at[k];
      return `<tr><td><span class="dot g-${k}"></span>${esc(name(k))}</td><td class="strong">${esc(fP(c.parts[k]))}</td><td>${esc(fS(x.Seff))}</td><td>${esc(fS(x.S))}</td><td>${isFinite(x.C) ? esc(fS(x.C)) : '—'}</td><td>${esc(fQ(gt.Q[k]))}</td></tr>`;
    });
    $('#gas-speeds').innerHTML = `<table class="data">${head}<tbody>${rows.join('')}</tbody></table><p class="card-note">${esc(t(gt.k
      ? 'Speeds at the target pressure. Pumps differ per gas, and light gases flow through the line faster: hydrogen 3.8 times as fast as air.'
      : 'One pumping speed for all gases. Choose “Typical for this pump type” under Speed per gas to calculate each gas separately.'))}</p>`;
  }

  function renderVent() {
    const v = res.vent;
    if (!v) {
      $('#vent-metrics').innerHTML = `<div class="metric"><div class="k">${esc(t('Venting time'))}</div><div class="v">—</div><div class="s">${esc(t('Enter a vent valve diameter.'))}</div></div>`;
      $('#vent-chart').innerHTML = '';
      return;
    }
    const items = [
      metric('Time to atmosphere', fTime(v.tVent), t('through Ø{d}, {gas}', { d: fL(v.d), gas: t(Data.gas(state.ventGas).name) })),
      metric('Time to 95 % of atmosphere', fTime(v.t95)),
      metric('Choked flow until', fP(v.pc), t('after {t}', { t: fTime(v.tChoked) })),
      metric('Initial vent flow', fQ(v.Q0), U.format('speed', v.Q0 / P.ATM, { digits: 1 }) + ' ' + t('at 1 atm')),
    ];
    $('#vent-metrics').innerHTML = items.map((m) => `<div class="metric ${m.lv || ''}"><div class="k">${esc(t(m.k))}</div><div class="v">${esc(m.v)}</div>${m.sub ? `<div class="s">${esc(m.sub)}</div>` : ''}</div>`).join('');
    $('#vent-chart').innerHTML = Charts.venting(v, { t, w: chartW('#vent-chart', 560) });
  }

  /** Pump-down curve with the partial pressures as CSV (SI units, dot decimals). */
  function exportCsv() {
    if (!res || !res.pd) { toast(t('Resolve the input errors before exporting.')); return; }
    const pd = res.pd, c = res.comp;
    const n = (v) => (isFinite(v) ? Number(v.toPrecision(6)).toString() : '');
    const head = ['time_s', 'time_h', 'pressure_Pa', 'phase', 'p_H2O_Pa', 'p_H2_Pa', 'p_air_Pa', 'p_other_Pa'];
    const unit = U.label('pressure');
    if (unit !== 'Pa') head.splice(3, 0, 'pressure_' + unit.replace(/[^A-Za-z0-9]/g, ''));
    const rows = [head.join(',')];
    for (let i = 0; i < pd.t.length; i++) {
      const r = [n(pd.t[i]), n(pd.t[i] / 3600), n(pd.p[i])];
      if (unit !== 'Pa') r.push(n(U.toDisplay('pressure', pd.p[i])));
      r.push(pd.phase[i] === 'hv' ? 'high-vacuum' : 'roughing');
      for (const k of GAS_KEYS) r.push(c ? n(c.sp[k][i]) : '');
      rows.push(r.join(','));
    }
    const blob = new Blob([rows.join('\r\n') + '\r\n'], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'pump-down-curve.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function curveLabel(mode) { return mode === 'flat' ? 'constant speed' : mode === 'sheet' ? 'from the data sheet' : 'typical for the pump type'; }

  function renderIssues() {
    const box = $('#issues');
    if (!res.issues.length) { box.hidden = true; return; }
    box.hidden = false;
    const tag = { error: 'Problem', warn: 'Check', info: 'Note' };
    box.innerHTML = res.issues.map((i) => `<div class="issue ${i.level}"><span class="tag">${esc(t(tag[i.level]))}</span><span>${esc(issueText(i))}</span></div>`).join('')
      + (res.issues.some((i) => /§|\d-\d/.test(i.text)) ? `<p class="card-note">${esc(t('§ and equation numbers refer to the textbook by Suurmeijer, Mulder and Verhoeven, Vacuum Science and Technology.'))}</p>` : '');
  }

  function renderLoads() {
    const L = res.loadsEval;
    const parts = [
      ['Wall outgassing', L.wall, 's1'], ['Internal parts', L.comp, 's2'], ['Seal permeation', L.perm, 's3'],
      ['Seal outgassing', L.sealOut, 's5'], ['Leaks', L.leak, 's4'],
    ];
    const total = L.total || 1e-300;
    let html = '<div class="stack">' + parts.filter((p) => p[1] > 0).map((p) => `<i class="${p[2]}" style="width:${(100 * p[1] / total).toFixed(2)}%"></i>`).join('') + '</div>';
    html += '<table class="data"><tbody>' + parts.map(([n, v, c]) => `<tr><td><span class="dot ${c}"></span>${esc(t(n))}</td><td>${esc(fQ(v))}</td><td>${esc((v > 0 && v / total < 0.005 ? '< ' : '') + I18N.pct(fNum(v > 0 ? Math.max(1, 100 * v / total) : 0, 0)))}</td></tr>`).join('');
    html += `<tr class="total"><td>${esc(t('Total (base load)'))}</td><td>${esc(fQ(L.total))}</td><td></td></tr>`;
    if (L.process > 0) html += `<tr><td>${esc(t('Process gas (in operation)'))}</td><td>${esc(fQ(L.process))}</td><td></td></tr>`;
    html += '</tbody></table>';
    html += `<p class="card-note">${esc(t('At {t} of pumping; outgassing falls with time, permeation and leaks stay constant.', { t: fTime(state.tEval) }))}</p>`;
    $('#loads').innerHTML = html;
  }

  function metric(k, v, sub, lv) { return { k, v, sub, lv }; }
  function renderMetrics() {
    const r = res, s = state;
    const st = r.stTarget;
    const small = (q, v, d) => { const min = Math.pow(10, -d); return v > 0 && U.toDisplay(q, v) < min ? `< ${fNum(min, d)} ${U.label(q)}` : U.format(q, v, { digits: d }); };
    const down = [
      metric('Pressure after the pumping time', fP(r.pEval), null, r.ok ? null : 'error'),
      metric(r.gasTable && r.gasTable.k ? 'Base pressure, sum of all gases' : 'Base pressure Q/Seff + pu', fP(r.pBaseEval), t('steady state at the gas load of the pumping time')),
      metric('Time to target pressure', fTime(r.pd.tTarget), null, r.pd.tTarget === null ? 'error' : r.pd.tTarget > s.tEval ? 'warn' : null),
    ];
    if (r.pumps.hv) down.push(metric('Time to crossover', fTime(r.pd.tCross), fP(s.hvCross), r.pd.tCross === null ? 'error' : null));
    down.push(metric('Roughing time constant V/S', fTime(r.tau)));
    if (r.pProc !== null) down.push(metric('Working pressure with process gas', fP(r.pProc)));
    const speed = [
      metric('Effective pumping speed', fS(r.SeffMain), t('{pct} of the pump speed', { pct: I18N.pct(fNum(100 * r.SeffMain / r.pumpMain.S, 0)) })),
      metric('Required effective speed', isFinite(r.SeffReq) ? fS(r.SeffReq) : '∞', t(r.gasTable && r.gasTable.k ? 'for this gas mix' : 'Q / (p_target − p_u)')),
      metric('Required pump speed', isFinite(r.SpReq) ? fS(r.SpReq) : t('not possible'), t('behind this line'), isFinite(r.SpReq) && r.SpReq <= r.pumpMain.S ? null : 'warn'),
      metric('Line conductance (molecular)', U.format('speed', r.mainLine.C, { digits: 0 })),
    ];
    if (r.backing) speed.push(metric('Min. backing pump speed', small('roughS', r.backing.Sreq, 2), t('to keep the outlet below {p}', { p: fP(s.hvBacking) }), r.backing.Sreq > r.backing.Shave ? 'error' : null));
    const gas = [
      metric('Volume', U.format('volume', r.geo.V)),
      metric('Inner surface area', U.format('area', r.geo.A, { digits: 2 })),
      metric('Vacuum range of the target', t(r.range.name)),
      metric('Mean free path at the target', U.freePath(st.lam), t('λ = {k}/p', { k: fNum(r.g.lam1 * 1000, 2) + ' mm·Pa' })),
      metric('Knudsen number in the line', U.sci(st.Kn), t(st.regime === 'molecular' ? 'Molecular flow' : st.regime === 'transition' ? 'Transition flow' : 'Viscous flow')),
      metric('Particle density at the target', U.sci(st.n) + ' m⁻³'),
      metric('Monolayer formation time', fTime(st.tMono), t('sticking probability 1')),
      metric('Mean molecular speed', fNum(r.g.vbar, 0) + ' m/s'),
    ];
    const cells = (items) => items.map((m) => `<div class="metric ${m.lv || ''}"><div class="k">${esc(t(m.k))}</div><div class="v">${esc(m.v)}</div>${m.sub ? `<div class="s">${esc(m.sub)}</div>` : ''}</div>`).join('');
    $('#metrics').innerHTML = [[t('Pump-down'), down], [t('Pumping speed'), speed], [t('Chamber and gas'), gas]]
      .map(([h, items]) => `<h3>${esc(h)}</h3><div class="metrics">${cells(items)}</div>`).join('');
  }

  function elementName(el) {
    const L = (v) => fL(v);
    switch (el.type) {
      case 'tube': return t('Tube Ø{d} × {l}', { d: L(el.d), l: L(el.L) }) + (el.bends ? ' · ' + t('{n} bends', { n: el.bends }) : '');
      case 'orifice': return t('Orifice Ø{d}', { d: L(el.d) }) + (el.dt > el.d ? ' ' + t('in tube Ø{d}', { d: L(el.dt) }) : '');
      case 'rect': return t('Duct {a} × {b} × {l}', { a: L(el.a), b: L(el.b), l: L(el.L) });
      case 'annulus': return t('Annulus Ø{a}/Ø{b} × {l}', { a: L(el.du), b: L(el.di), l: L(el.L) });
      case 'fixed': return t('Valve / baffle');
      case 'flange': {
        const f = P.flangePart(el);
        const part = Data.FLANGE_PARTS.find((x) => x.id === el.part) || Data.FLANGE_PARTS[0];
        return f.fl.name + ', ' + t(part.name) + ' · Ø' + L(f.tube.d) + (el.part === 'nipple' ? ' × ' + L(f.tube.L) : '');
      }
      default: return el.type;
    }
  }

  function renderLines() {
    const g = res.g, s = state;
    const rows = [];
    const block = (title, line, pbar, S, pname) => {
      const lc = P.lineC(line, g, pbar);
      rows.push(`<tr class="section"><td colspan="5">${esc(t(title))}</td></tr>`);
      if (!line.length) rows.push(`<tr><td>${esc(t('No line, pump on the chamber'))}</td><td>∞</td><td>∞</td><td></td><td></td></tr>`);
      lc.parts.forEach((q, i) => rows.push(`<tr${i === lc.limit && line.length > 1 ? ' class="hl"' : ''}><td>${esc(elementName(q.el))}</td><td>${esc(U.format('speed', q.Cmol, { digits: 1, noUnit: true }))}</td><td>${esc(U.format('speed', q.C, { digits: 1, noUnit: true }))}</td><td>${esc(q.eq)}</td><td>${i === lc.limit && line.length > 1 ? esc(t('limiting')) : ''}</td></tr>`));
      rows.push(`<tr class="total"><td>${esc(t('Line (series, 3.73)'))}</td><td>${esc(U.format('speed', lc.Cmol, { digits: 1, noUnit: true }))}</td><td>${esc(U.format('speed', lc.C, { digits: 1, noUnit: true }))}</td><td>3.73</td><td></td></tr>`);
      rows.push(`<tr><td>${esc(t('Pump {S} → effective speed (3.126)', { S: fS(S) }))}</td><td>${esc(U.format('speed', P.seff(S, lc.Cmol), { digits: 1, noUnit: true }))}</td><td>${esc(U.format('speed', P.seff(S, lc.C), { digits: 1, noUnit: true }))}</td><td>3.126</td><td>${esc(pname)}</td></tr>`);
    };
    const pr = 1000;
    if (res.pumps.hv) block('High-vacuum line', s.hvLine, s.target, s.hvS, '');
    block('Roughing line', s.roughLine, pr, s.roughS, '');
    const head = `<thead><tr><th>${esc(t('Element'))}</th><th>${esc(t('C molecular'))} [${esc(U.label('speed'))}]</th><th>${esc(t('C at working pressure'))} [${esc(U.label('speed'))}]</th><th>${esc(t('Eq.'))}</th><th></th></tr></thead>`;
    $('#line-table').innerHTML = `<table class="data">${head}<tbody>${rows.join('')}</tbody></table><p class="card-note">${esc(t('Working pressure: the target pressure for the high-vacuum line, {p} mean pressure for the roughing line. Gas: {gas}, {T}.', { p: fP(pr), gas: t(res.g.name), T: U.format('temp', s.T, { digits: 0 }) }))}</p>`;
    $('#line-badge').textContent = t(res.stTarget.regime === 'molecular' ? 'Molecular flow' : res.stTarget.regime === 'transition' ? 'Transition flow' : 'Viscous flow');
  }

  function renderPumps() {
    const s = state;
    const yes = (ok) => (ok ? '<span class="status ok">✓</span>' : '');
    const range = (p) => `${fP(p.range[0])} … ${fP(Math.max(p.range[1], p.pu))}`;
    const rows = [`<tr class="section"><td colspan="5">${esc(t('High-vacuum pumps'))}</td></tr>`];
    for (const p of Data.HV_PUMPS) {
      if (p.id === 'none' || p.id === 'custom') continue;
      rows.push(`<tr class="click${p.id === s.hvType ? ' hl' : ''}" data-hv="${p.id}"><td>${esc(t(p.name))}</td><td>${esc(fP(p.pu))}</td><td>${esc(range(p))}</td><td>${esc(fNum(p.speed[0]))} … ${esc(fNum(p.speed[1]))} L/s</td><td>${yes(res.suitable.includes(p.id))}</td></tr>`);
    }
    rows.push(`<tr class="section"><td colspan="5">${esc(t('Roughing pumps'))}</td></tr>`);
    for (const p of Data.ROUGH_PUMPS) {
      if (p.id === 'custom') continue;
      rows.push(`<tr class="click${p.id === s.roughType ? ' hl' : ''}" data-rough="${p.id}"><td>${esc(t(p.name))}</td><td>${esc(fP(p.pu))}</td><td>${esc(range(p))}</td><td>${esc(fNum(p.speed[0]))} … ${esc(fNum(p.speed[1]))} m³/h</td><td>${yes(res.suitableRough.includes(p.id))}</td></tr>`);
    }
    const head = `<thead><tr><th>${esc(t('Pump'))}</th><th>${esc(t('Ultimate pressure'))}</th><th>${esc(t('Working range'))}</th><th>${esc(t('Typical speed'))}</th><th>${esc(t('Target'))}</th></tr></thead>`;
    $('#pump-table').innerHTML = `<table class="data">${head}<tbody>${rows.join('')}</tbody></table><p class="card-note">${esc(t('Click a row to use that pump type.'))}</p>`;
  }

  function renderStruct() {
    const st = res.struct;
    const rows = st.items.map((it) => {
      const bad = it.util > 1;
      const sf = it.pcr ? fNum(it.pcr / P.ATM, 1) : '—';
      return `<tr><td>${esc(t(it.name))}</td><td>${esc(fL(it.t))}</td><td>${esc(U.format('stress', it.sigma, { digits: 1 }))}</td><td>${it.y !== undefined ? esc(U.format('length', it.y, { digits: U.system === 'IMP' ? 3 : 2 })) : '—'}</td><td>${esc(sf)}</td><td>${esc(isFinite(it.tReq) ? fL(it.tReq) : '—')}</td><td><span class="status ${bad ? 'over' : 'ok'}">${esc(I18N.pct(fNum(100 * it.util, 0)))}</span></td></tr>`;
    });
    const head = `<thead><tr><th>${esc(t('Part'))}</th><th>${esc(t('Thickness'))}</th><th>${esc(t('Stress'))}</th><th>${esc(t('Deflection'))}</th><th>${esc(t('Buckling p/atm'))}</th><th>${esc(t('Min. thickness'))}</th><th>${esc(t('Utilisation'))}</th></tr></thead>`;
    $('#struct-table').innerHTML = `<table class="data">${head}<tbody>${rows.join('')}</tbody></table><p class="card-note">${esc(t('{mat}: E = {E}, yield {Rp}; allowed stress {a}. Not from the book: Roark plate formulas and Windenburg–Trilling shell buckling; ports and flanges need reinforcement checks.', { mat: t(st.m.name), E: U.format('modulus', st.m.E, { digits: 0 }), Rp: U.format('stress', st.m.Rp, { digits: 0 }), a: U.format('stress', st.allow, { digits: 0 }) }))}</p>`;
    const b = $('#struct-badge');
    b.textContent = st.util > 1 ? t('Too weak') : t('OK');
    b.className = 'badge' + (st.util > 1 ? ' bad' : '');
  }

  function renderHints() {
    $('#geo-hint').textContent = t('Volume {V}, inner surface {A}.', { V: U.format('volume', res.geo.V), A: U.format('area', res.geo.A, { digits: 2 }) });
    const r = res.range;
    const tips = { rough: 'Rough vacuum: a roughing pump alone is enough.', fine: 'Fine vacuum: a two-stage roughing pump or a Roots pump combination.', high: 'High vacuum: a turbomolecular, diffusion or cryopump with a roughing pump; elastomer seals are fine.', uhv: 'Ultra-high vacuum: bakeable all-metal system, metal seals, ion/NEG/turbo pumps (§4.11.7).', xhv: 'Extreme-high vacuum: special materials and cryogenic surfaces, beyond the scope of this tool.' };
    $('#range-hint').textContent = t(tips[r.id]);
  }

  function renderLibs() {
    if (!$('#outg-table').closest('details').open && !$('#gas-table').closest('details').open) return;
    const ou = Data.OUTGASSING.filter((m) => m.kind !== 'custom').map((m) => {
      const q1 = m.kind === 'metal' ? Data.surface('normal').q1h : m.q1h;
      return `<tr><td>${esc(t(m.name))}</td><td>${esc(U.format('outg', q1))}</td><td>${fNum(m.alpha, 2)}</td><td>${esc(U.format('outg', m.baked))}</td><td>${m.bake !== null ? esc(U.format('temp', m.bake, { digits: 0 })) : '—'}</td><td class="wrap">${esc(t(m.note))}</td></tr>`;
    });
    $('#outg-table').innerHTML = `<table class="data"><thead><tr><th>${esc(t('Material'))}</th><th>${esc(t('After 1 h'))}</th><th>α</th><th>${esc(t('After bakeout'))}</th><th>${esc(t('Max. bakeout'))}</th><th class="left">${esc(t('Source'))}</th></tr></thead><tbody>${ou.join('')}</tbody></table><p class="card-note">${esc(t('Metals: normally cleaned surface; q(t) = q₁ₕ·(1 h/t)^α.'))}</p>`;
    const se = Data.SEALS.map((m) => `<tr><td>${esc(t(m.name))}</td><td>${esc(U.sci(m.P25))}</td><td>${esc(U.format('throughput', P.sealPermeation({ mat: m.id, D: 1 / Math.PI, n: 1 }, 298.15, P.ATM)))}</td><td>${esc(U.format('temp', m.tMax, { digits: 0 }))}</td><td class="wrap">${esc(t(m.note))}</td></tr>`);
    $('#seal-table').innerHTML = `<table class="data"><thead><tr><th>${esc(t('Seal material'))}</th><th>${esc(t('Permeability [m²/s]'))}</th><th>${esc(t('Permeation per metre'))}</th><th>${esc(t('Max. temperature'))}</th><th class="left">${esc(t('Source'))}</th></tr></thead><tbody>${se.join('')}</tbody></table><p class="card-note">${esc(t('Air at 25 °C, 1 atm across the seal.'))}</p>`;
    const T = state.T + 273.15;
    const ga = Data.GASES.map((gg) => {
      const g = P.gasProps(gg.id, T);
      return `<tr class="click${gg.id === state.gas ? ' hl' : ''}" data-gas="${gg.id}"><td>${esc(t(gg.name))} (${esc(gg.formula)})</td><td>${fNum(gg.M * 1000, 2)}</td><td>${fNum(g.lam1 * 1000, 2)}</td><td>${fNum(g.vbar, 0)}</td><td>${fNum(g.orifice * 1e-4 * 1000, 2)}</td><td>${fNum(g.eta * 1e6, 1)}</td></tr>`;
    });
    $('#gas-table').innerHTML = `<table class="data"><thead><tr><th>${esc(t('Gas'))}</th><th>M [g/mol]</th><th>λ·p [mm·Pa]</th><th>v̄ [m/s]</th><th>${esc(t('Orifice C [L/(s·cm²)]'))}</th><th>η [µPa·s]</th></tr></thead><tbody>${ga.join('')}</tbody></table><p class="card-note">${esc(t('At {T}. Click a row to use that gas.', { T: U.format('temp', state.T, { digits: 0 }) }))}</p>`;
  }

  // ---------- Selects ----------
  function fillSelects() {
    const fill = (sel, list, val) => {
      sel.textContent = '';
      for (const x of list) sel.appendChild(new Option(t(x.name) + (x.formula && x.formula !== 'air' ? ` (${x.formula})` : ''), x.id));
      sel.value = val;
    };
    fill($('#wallMat'), Data.STRUCT, state.wallMat);
    fill($('#gas'), Data.GASES, state.gas);
    fill($('#ventGas'), Data.GASES.filter((g) => ['air', 'N2', 'Ar', 'He', 'CO2'].includes(g.id)), state.ventGas);
    fill($('#roughType'), Data.ROUGH_PUMPS, state.roughType);
    fill($('#hvType'), Data.HV_PUMPS, state.hvType);
  }

  function fillPresets() {
    renderStarters();
    const sel = $('#preset');
    sel.textContent = '';
    sel.appendChild(new Option(t('Load example…'), ''));
    for (const g of Presets.GROUPS) {
      const og = document.createElement('optgroup');
      og.label = t(g.name);
      for (const p of Presets.PRESETS.filter((x) => x.group === g.id)) {
        const o = new Option(t(p.name), p.id);
        if (p.note) o.title = t(p.note);
        og.appendChild(o);
      }
      sel.appendChild(og);
    }
  }

  function applyPreset(id) {
    const p = Presets.preset(id);
    if (!p) return;
    state = Presets.clone(p.state);
    fillSelects();
    writeInputs();
    render();
    toast(t('Loaded example: {name}', { name: t(p.name) }) + (p.note ? ' — ' + t(p.note) : ''));
  }

  // ---------- Toolbar, dialogs ----------
  function bindToolbar() {
    fillPresets();
    $('#preset').addEventListener('change', (e) => { applyPreset(e.target.value); e.target.value = ''; });

    document.addEventListener('click', (e) => {
      const tip = e.target.closest('.tip');
      if (tip) { e.preventDefault(); toast(tip.getAttribute('title')); return; }
      const hv = e.target.closest('[data-hv]');
      if (hv) { state.hvType = hv.dataset.hv; applyPumpDefaults('hv'); fillSelects(); writeInputs(); render(); return; }
      const ro = e.target.closest('[data-rough]');
      if (ro) { state.roughType = ro.dataset.rough; applyPumpDefaults('rough'); fillSelects(); writeInputs(); render(); return; }
      const ga = e.target.closest('[data-gas]');
      if (ga) { state.gas = ga.dataset.gas; fillSelects(); render(); }
    });

    for (const tip of $$('.tip')) tip.setAttribute('role', 'button');
    document.addEventListener('keydown', (e) => {
      const tip = (e.key === 'Enter' || e.key === ' ') && e.target.closest && e.target.closest('.tip');
      if (tip) { e.preventDefault(); toast(tip.getAttribute('title')); }
    });

    const help = $('#help');
    $('#help-open').addEventListener('click', () => { if (!help.open) help.showModal(); });
    help.addEventListener('click', (e) => { if (e.target === help) help.close(); });
    window.addEventListener('hashchange', () => { if (location.hash === '#help' && !help.open) help.showModal(); });
    if (location.hash === '#help') help.showModal();

    const langSel = $('#lang');
    for (const [k, v] of Object.entries(I18N.LANGS)) langSel.appendChild(new Option(v.name, k));
    langSel.value = I18N.lang;
    langSel.addEventListener('change', () => {
      const l = langSel.value;
      // Each language has its own page (/, /de/, /nl/, …); keep the design in the hash.
      const page = document.documentElement.dataset.page;
      if (page) {
        try { localStorage.setItem('vacuum.lang', l); } catch (e) { /* storage unavailable */ }
        location.href = (page === 'en' ? '' : '../') + (l === 'en' ? '' : l + '/') + location.hash;
        return;
      }
      I18N.setLang(l); fillSelects(); fillPresets(); writeInputs(); render(); renderConverter();
    });

    $('#units').addEventListener('click', (e) => {
      const b = e.target.closest('button[role="radio"]');
      if (!b) return;
      U.setSystem(b.dataset.units);
      try { localStorage.setItem(APP + '.units', U.system); } catch (err) { /* storage unavailable */ }
      writeInputs(); render();
    });
    $('#punit').addEventListener('change', (e) => {
      U.setPressureUnit(e.target.value);
      try { localStorage.setItem(APP + '.punit', U.punit); } catch (err) { /* storage unavailable */ }
      writeInputs(); render();
    });

    $('#share').addEventListener('click', async () => {
      const url = shareUrl();
      history.replaceState(null, '', url);
      try { await navigator.clipboard.writeText(url); toast(t('Link copied to clipboard')); }
      catch (err) { toast(t('Link updated in the address bar')); }
    });
    $('#print').addEventListener('click', () => { $('#steps-card').open = true; render(); setTimeout(() => window.print(), 50); });
    $('#csv').addEventListener('click', exportCsv);
    $('#pdf').addEventListener('click', async () => {
      const b = $('#pdf');
      b.disabled = true;
      const old = b.textContent;
      b.textContent = t('Creating PDF…');
      try { await Report.exportPdf(); }
      catch (err) { console.error(err); toast(t('PDF export failed: {msg}', { msg: err.message })); }
      finally { b.disabled = false; b.textContent = old; }
    });

    const about = $('#about');
    const openAbout = (e) => { if (e) e.preventDefault(); if (!about.open) about.showModal(); };
    $('#about-open').addEventListener('click', openAbout);
    $('#about-link').addEventListener('click', openAbout);
    about.addEventListener('click', (e) => { if (e.target === about) about.close(); });
    about.addEventListener('close', () => { if (location.hash === '#about') history.replaceState(null, '', location.pathname + location.search); });
    window.addEventListener('hashchange', () => { if (location.hash === '#about') openAbout(); });
    if (location.hash === '#about') openAbout();

    const conv = $('#converter');
    $('#converter-open').addEventListener('click', () => { renderConverter(); if (!conv.open) conv.showModal(); });
    conv.addEventListener('click', (e) => { if (e.target === conv) conv.close(); });
    $('#conv-family').addEventListener('click', (e) => {
      const b = e.target.closest('button[role="radio"]');
      if (!b) return;
      convFamily = b.dataset.family;
      renderConverter();
    });

    $('#theme').addEventListener('click', () => {
      const root = document.documentElement;
      const current = root.getAttribute('data-theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
      const next = current === 'dark' ? 'light' : 'dark';
      root.setAttribute('data-theme', next);
      try { localStorage.setItem('ehcrea.theme', next); } catch (e) { /* storage unavailable */ }
      render();
    });

    for (const d of $$('details.lib')) d.addEventListener('toggle', () => { if (d.open && res) render(); });
  }

  // ---------- Unit converter ----------
  let convFamily = 'pressure';
  const convValues = { pressure: ['mbar', 1], throughput: ['mbar·L/s', 1], speed: ['L/s', 100], outg: ['Pa·m³/(s·m²)', 1e-5], length: ['mm', 1], temp: ['°C', 20], volume: ['L', 1] };
  const convStr = (v) => (Math.abs(v) > 0 && (Math.abs(v) < 1e-3 || Math.abs(v) >= 1e7) ? v.toExponential(4).replace(/\.?0+e/, 'e').replace('e+', 'e') : String(Number(v.toPrecision(7))));

  function renderConverter() {
    setSeg('#conv-family', 'family', convFamily);
    const box = $('#conv-fields');
    box.textContent = '';
    const fam = U.FAMILIES[convFamily];
    const [srcUnit, srcVal] = convValues[convFamily];
    for (const [unit] of fam.units) {
      const lab = document.createElement('label');
      lab.textContent = unit;
      const inp = document.createElement('input');
      inp.type = 'number'; inp.step = 'any'; inp.dataset.cunit = unit;
      inp.value = convStr(U.convert(convFamily, srcVal, srcUnit, unit));
      inp.addEventListener('input', () => {
        const x = parseFloat(inp.value);
        if (!isFinite(x)) return;
        convValues[convFamily] = [unit, x];
        for (const other of box.querySelectorAll('input')) if (other !== inp) other.value = convStr(U.convert(convFamily, x, unit, other.dataset.cunit));
      });
      lab.appendChild(inp);
      box.appendChild(lab);
    }
    const notes = { throughput: 'sccm and slm at 0 °C, 1 atm (standard conditions). 1 Pa·m³/s = 1 W.', outg: '1 Pa·m³/(s·m²) = 1 W/m².' };
    $('#conv-note').textContent = notes[convFamily] ? t(notes[convFamily]) : '';
  }

  // ---------- Rate-of-rise test ----------
  const ROR_TIME = { s: 1, min: 60, h: 3600 };
  let ror = { V: null, tu: 'min', pu: 'mbar', text: '' };
  try { Object.assign(ror, JSON.parse(localStorage.getItem(APP + '.ror')) || {}); } catch (e) { /* storage unavailable */ }
  const saveRor = () => { try { localStorage.setItem(APP + '.ror', JSON.stringify(ror)); } catch (e) { /* storage unavailable */ } };

  function writeRorInputs() {
    if (!(ror.V > 0) && res) ror.V = res.geo.V;
    $('#ror-V').value = fmtInput('volume', ror.V);
    $('#ror-tu').value = ror.tu;
    $('#ror-pu').value = ror.pu;
    $('#ror-data').value = ror.text;
  }

  function renderRor() {
    const out = $('#ror-out');
    const pts = RoR.parse(ror.text).map(([tt, p]) => [tt * ROR_TIME[ror.tu], U.convert('pressure', p, ror.pu, 'Pa')]);
    if (!ror.text.trim()) { out.innerHTML = `<p class="hint">${esc(t('Paste or type the readings above, or load the example.'))}</p>`; return; }
    const a = RoR.analyze(ror.V, pts);
    if (a.error) {
      const msg = { volume: 'Enter the closed volume.', points: 'Enter at least two readings.', time: 'The readings need increasing times.' }[a.error];
      out.innerHTML = `<p class="hint">${esc(t(msg))}</p>`;
      return;
    }
    const fQ2 = (q) => U.format('throughput', q);
    const rate = (slope) => {
      const v = U.convert('pressure', slope * 3600, 'Pa', ror.pu);
      return (Math.abs(v) >= 1e4 || Math.abs(v) < 1e-2 ? U.sci(v) : fNum(v)) + ' ' + ror.pu.replace(' (micron)', '') + '/h';
    };
    const verdicts = {
      leak: ['A leak dominates', 'The pressure rises in a straight line, so the gas comes from outside at a constant rate. Leak rate about {Q}. Find the leak with a helium leak detector.'],
      outgassing: ['Outgassing dominates', 'The rise levels off: the gas comes from the surfaces (mostly water vapour) or from a trapped volume (virtual leak). Pump longer or bake out. A real leak is at most {Q}.'],
      mixed: ['Outgassing and a leak', 'Outgassing at the start, then a steady rise. The leak is at most {Q}; the late rise still contains some outgassing. Repeat the test after a longer pumping time to separate the two.'],
      none: ['No pressure rise', 'The pressure does not rise during the test: no measurable leak or outgassing at this gauge resolution. Test longer or use a more sensitive gauge.'],
      few: ['Total gas load only', 'Two readings give the total gas load {Q}. Enter at least three readings to tell a leak from outgassing.'],
    };
    const [head, body] = verdicts[a.verdict];
    let html = `<div class="ror-verdict ${a.verdict}"><b>${esc(t(head))}</b>${esc(t(body, { Q: fQ2(a.verdict === 'few' ? a.Qtotal : a.Qleak) }))}</div>`;
    html += `<div class="card-head"><span class="legend-key"><span class="lk"><i class="k-reading"></i>${esc(t('Readings'))}</span>`;
    if (a.n >= 3) html += `<span class="lk"><i class="k-early"></i>${esc(t('Early slope'))}</span><span class="lk"><i class="k-late"></i>${esc(t('Late slope'))}</span>`;
    else html += `<span class="lk"><i class="k-late"></i>${esc(t('Slope'))}</span>`;
    html += '</span></div>';
    html += `<div class="drawing chart">${Charts.rateOfRise(a, { t, tScale: ROR_TIME[ror.tu], tUnit: ror.tu })}</div>`;
    const rows = [
      [t('Pressure rise'), `${U.format('pressure', a.pMin)} → ${U.format('pressure', a.pMax)} ${t('in {t}', { t: fTime(a.dur) })}`],
      [t('Total gas load (V·Δp/Δt)'), fQ2(a.Qtotal)],
      [t('Rise rate'), rate(a.all.slope)],
    ];
    if (a.n >= 3) {
      rows.push([t('Gas load at the start (early slope)'), fQ2(a.Qstart)]);
      rows.push([t('Leak rate, upper bound (late slope)'), fQ2(a.Qleak)]);
      rows.push([t('Outgassing at the start of the test'), fQ2(a.Qoutg)]);
      rows.push([t('Late / early slope'), isFinite(a.ratio) ? fNum(a.ratio, 2) : '—']);
    }
    if (res) {
      rows.push([t('Design leak rate'), fQ2(state.leak || 0)]);
      rows.push([t('Design gas load after {t}', { t: fTime(state.tEval) }), fQ2(res.loadsEval.total)]);
      rows.push([t('Base pressure with this gas load'), fP(a.Qtotal / res.SeffMain + res.pumpMain.pu)]);
    }
    html += `<table class="data"><tbody>${rows.map(([k, v]) => `<tr><td class="left">${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</tbody></table>`;
    const notes = [t('Q = V·dp/dt. A leak stays constant while the chamber is far below atmospheric pressure; outgassing slows down as the pressure builds up.')];
    if (res) notes.push(t('Base pressure: total gas load divided by the effective speed of the current design ({S}), plus the ultimate pressure of the pump.', { S: fS(res.SeffMain) }));
    if (a.nearAtm) notes.push(t('The pressure exceeds 10 % of an atmosphere: the leak rate falls as the chamber fills, so the straight-line test underestimates it.'));
    notes.push(t('Pirani and other thermal gauges read differently for water vapour and air; use a capacitance gauge for accurate values.'));
    html += notes.map((n) => `<p class="card-note">${esc(n)}</p>`).join('');
    out.innerHTML = html;
  }

  function bindRor() {
    const dlg = $('#ror');
    const open = () => { writeRorInputs(); renderRor(); if (!dlg.open) dlg.showModal(); };
    $('#ror-open').addEventListener('click', open);
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    $('#ror-V').addEventListener('input', (e) => { const v = parseFloat(e.target.value); ror.V = isFinite(v) ? U.fromDisplay('volume', v) : null; saveRor(); renderRor(); });
    $('#ror-useV').addEventListener('click', () => { if (res) { ror.V = res.geo.V; $('#ror-V').value = fmtInput('volume', ror.V); saveRor(); renderRor(); } });
    $('#ror-tu').addEventListener('change', (e) => { ror.tu = e.target.value; saveRor(); renderRor(); });
    $('#ror-pu').addEventListener('change', (e) => { ror.pu = e.target.value; saveRor(); renderRor(); });
    $('#ror-data').addEventListener('input', (e) => { ror.text = e.target.value; saveRor(); renderRor(); });
    $('#ror-example').addEventListener('click', () => {
      const ex = RoR.example();
      ror = { V: ex.V, tu: ex.unit, pu: 'Pa', text: ex.rows.map(([tt, p]) => `${tt}\t${p}`).join('\n') };
      writeRorInputs(); saveRor(); renderRor();
    });
    $('#ror-clear').addEventListener('click', () => { ror.text = ''; $('#ror-data').value = ''; saveRor(); renderRor(); $('#ror-data').focus(); });
  }

  // ---------- State sharing ----------
  function encodeState() {
    const json = JSON.stringify(state);
    return btoa(unescape(encodeURIComponent(json))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function decodeState(str) {
    try {
      const b = str.replace(/-/g, '+').replace(/_/g, '/');
      const obj = JSON.parse(decodeURIComponent(escape(atob(b))));
      if (obj && typeof obj === 'object' && obj.shape && Array.isArray(obj.hvLine)) return obj;
    } catch (e) { /* ignore malformed links */ }
    return null;
  }
  const shareUrl = () => location.href.split('#')[0] + '#d=' + encodeState();

  // ---------- The visitor's own work: kept in this browser, with undo ----------
  const KEEP = APP + '.design', past = [];
  let lastEnc = null, lastAt = 0;
  function recall() { try { const v = localStorage.getItem(KEEP); return v && decodeState(v); } catch (e) { return null; } }
  function remember() {
    const enc = encodeState();
    if (lastEnc === null) lastEnc = enc;
    if (enc !== lastEnc) {
      // Typing one number is one step: changes within a second belong together.
      if (Date.now() - lastAt > 1000 || !past.length) { past.push(lastEnc); if (past.length > 50) past.shift(); }
      lastAt = Date.now(); lastEnc = enc;
      // After an edit the address no longer describes the design; a reload would bring back the old one.
      if (/^#d=/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);
      try { localStorage.setItem(KEEP, enc); } catch (e) { /* storage unavailable */ }
    }
    $('#undo').disabled = !past.length;
  }
  function restore(enc) {
    state = Object.assign(Presets.clone(Presets.DEFAULTS), decodeState(enc));
    lastEnc = enc;
    try { localStorage.setItem(KEEP, enc); } catch (e) { /* storage unavailable */ }
    fillSelects(); writeInputs(); render();
  }

  // On narrow screens the input groups fold, and a bar at the bottom shows the result while typing.
  const narrow = matchMedia('(max-width: 1000px)');
  function openGroup(fs, on) {
    fs.classList.toggle('closed', !on);
    const h = fs.querySelector('.fs-title');
    if (narrow.matches) h.setAttribute('aria-expanded', String(on));
  }
  function renderGroups() {
    const s = state, hv = Data.hv(s.hvType);
    const sum = [
      U.format('volume', res.geo.V), `${fP(s.target)} · ${fTime(s.tEval)}`, fQ(res.loadsEval.total),
      `${t(Data.rough(s.roughType).name)} · ${U.format('roughS', s.roughS, { digits: 0 })}`,
      hv.id === 'none' ? t(hv.name) : `${t(hv.name)} · ${fS(s.hvS)}`, t(res.struct && res.struct.util > 1 ? 'Too weak' : 'OK'),
    ];
    $$('#form .fs-title small').forEach((el, i) => { el.textContent = sum[i]; });
  }
  function renderBar() {
    $('#bar-value').textContent = res ? fP(res.pEval) : '—';
    $('#bar-sub').textContent = res ? t('Pressure after {t} of pumping', { t: fTime(state.tEval) }) : t('Check the marked field.');
    const chip = $('#status-chip'), b = $('#bar-chip');
    b.className = chip.className; b.textContent = chip.textContent;
  }
  function bindWork() {
    $('#undo').addEventListener('click', () => { if (past.length) restore(past.pop()); });
    $('#reset').addEventListener('click', () => {
      lastAt = 0; // a step of its own, so that Undo brings the design back
      state = Presets.clone(Presets.DEFAULTS);
      fillSelects(); writeInputs(); render();
      toast(t('Started over with the standard chamber. Undo brings your design back.'));
    });
    const groups = $$('#form fieldset');
    const fold = () => groups.forEach((fs, i) => {
      const h = fs.querySelector('.fs-title');
      if (narrow.matches) { h.setAttribute('role', 'button'); h.setAttribute('tabindex', '0'); openGroup(fs, i < 2); }
      else { fs.classList.remove('closed'); for (const a of ['role', 'tabindex', 'aria-expanded']) h.removeAttribute(a); }
    });
    for (const fs of groups) {
      const h = fs.querySelector('.fs-title'), sm = document.createElement('small');
      h.appendChild(sm);
      const flip = () => { if (narrow.matches) openGroup(fs, fs.classList.contains('closed')); };
      h.addEventListener('click', flip);
      h.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); } });
    }
    fold();
    narrow.addEventListener('change', fold);
    if ('IntersectionObserver' in window) new IntersectionObserver((es) => {
      document.body.classList.toggle('editing', es[es.length - 1].isIntersecting);
    }, { rootMargin: '0px 0px -120px 0px' }).observe($('#form'));
  }

  let toastTimer;
  function toast(msg) {
    const box = $('#toast');
    box.textContent = msg;
    box.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { box.hidden = true; }, Math.max(2200, msg.length * 45));
  }

  // ---------- Init ----------
  function init() {
    I18N.init();
    try {
      const u = localStorage.getItem(APP + '.units'); if (u) U.setSystem(u);
      const p = localStorage.getItem(APP + '.punit'); if (p) U.setPressureUnit(p);
    } catch (e) { /* storage unavailable */ }
    const m = location.hash.match(/#d=([\w-]+)/);
    const loaded = m && decodeState(m[1]);
    const kept = !loaded && recall();
    if (loaded || kept) state = Object.assign(Presets.clone(Presets.DEFAULTS), loaded || kept);
    fillSelects();
    writeInputs();
    bindForm();
    bindToolbar();
    bindRor();
    bindSections();
    bindWork();
    ChartCursor.init(() => ({ r: res, f: { fP, fTime } }));
    Player.init();
    Learn.init();
    $('#steps-card').addEventListener('toggle', () => { if (res) render(); });
    render();
  }

  window.App = {
    state: () => state, result: () => res, shareUrl, rerender: render,
    fmt: { fP, fQ, fS, fL, fTime, fNum }, issueText, elementName,
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

// Offline support: register the service worker (sw.js, next to the web manifest) so the
// calculator keeps working without a connection and can be installed as an app.
(function () {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  var local = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  if (location.protocol !== 'https:' && !local) return;
  var link = document.querySelector('link[rel="manifest"]');
  var sw = new URL('sw.js', link ? link.href : location.href).href;
  function register() { navigator.serviceWorker.register(sw).catch(function () {}); }
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register);
})();

// "Install app": a toolbar button (where the browser can install directly, e.g. Chrome/Edge)
// and an "Install as an app" section on the About page with an install button or, where the
// browser has no install prompt (Safari, Firefox), short instructions. Texts in EN/DE/NL/TR/ES.
(function () {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  var TEXT = {
    en: { title: 'Install as an app', body: 'This calculator also works offline. Install it as an app to open it in its own window from the Dock, Start menu or home screen, with or without an internet connection. Updates arrive automatically when you are online.', button: 'Install app', installed: 'You are using the installed app.', done: 'Installed. You can now open it from your apps.', mac: 'In Safari on a Mac: choose File › Add to Dock.', ios: 'On iPhone or iPad: tap Share, then Add to Home Screen.', other: 'In Chrome or Edge: click the install icon in the address bar, or open the browser menu and choose Install. In Safari on a Mac: File › Add to Dock. On iPhone or iPad: Share › Add to Home Screen.' },
    de: { title: 'Als App installieren', body: 'Dieser Rechner funktioniert auch offline. Installieren Sie ihn als App, um ihn in einem eigenen Fenster aus dem Dock, dem Startmenü oder vom Startbildschirm zu öffnen, mit oder ohne Internetverbindung. Updates kommen automatisch, sobald Sie online sind.', button: 'App installieren', installed: 'Sie verwenden die installierte App.', done: 'Installiert. Sie können sie jetzt aus Ihren Apps öffnen.', mac: 'In Safari auf dem Mac: Ablage › Zum Dock hinzufügen.', ios: 'Auf iPhone oder iPad: Teilen tippen, dann Zum Home-Bildschirm.', other: 'In Chrome oder Edge: auf das Installationssymbol in der Adressleiste klicken oder im Browsermenü Installieren wählen. In Safari auf dem Mac: Ablage › Zum Dock hinzufügen. Auf iPhone oder iPad: Teilen › Zum Home-Bildschirm.' },
    nl: { title: 'Installeren als app', body: 'Deze calculator werkt ook offline. Installeer hem als app om hem in een eigen venster te openen vanuit het Dock, het Startmenu of het beginscherm, met of zonder internetverbinding. Updates komen automatisch binnen zodra je online bent.', button: 'App installeren', installed: 'Je gebruikt de geïnstalleerde app.', done: 'Geïnstalleerd. Je kunt hem nu openen vanuit je apps.', mac: 'In Safari op een Mac: kies Archief › Voeg toe aan Dock.', ios: 'Op iPhone of iPad: tik op Deel en daarna op Zet op beginscherm.', other: 'In Chrome of Edge: klik op het installatiepictogram in de adresbalk of kies Installeren in het browsermenu. In Safari op een Mac: Archief › Voeg toe aan Dock. Op iPhone of iPad: Deel › Zet op beginscherm.' },
    tr: { title: 'Uygulama olarak yükle', body: 'Bu hesaplayıcı çevrimdışı da çalışır. Dock, Başlat menüsü veya ana ekrandan kendi penceresinde, internet bağlantısı olsun ya da olmasın açmak için uygulama olarak yükleyin. Çevrimiçi olduğunuzda güncellemeler otomatik olarak gelir.', button: 'Uygulamayı yükle', installed: 'Yüklü uygulamayı kullanıyorsunuz.', done: 'Yüklendi. Artık uygulamalarınızdan açabilirsiniz.', mac: 'Mac’te Safari’de: Dosya › Dock’a Ekle.', ios: 'iPhone veya iPad’de: Paylaş’a, ardından Ana Ekrana Ekle’ye dokunun.', other: 'Chrome veya Edge’de: adres çubuğundaki yükleme simgesine tıklayın ya da tarayıcı menüsünden Yükle’yi seçin. Mac’te Safari’de: Dosya › Dock’a Ekle. iPhone veya iPad’de: Paylaş › Ana Ekrana Ekle.' },
    es: { title: 'Instalar como aplicación', body: 'Esta calculadora también funciona sin conexión. Instálala como aplicación para abrirla en su propia ventana desde el Dock, el menú Inicio o la pantalla de inicio, con o sin conexión a internet. Las actualizaciones llegan solas cuando estás en línea.', button: 'Instalar aplicación', installed: 'Estás usando la aplicación instalada.', done: 'Instalada. Ya puedes abrirla desde tus aplicaciones.', mac: 'En Safari en un Mac: Archivo › Añadir al Dock.', ios: 'En iPhone o iPad: toca Compartir y luego Añadir a pantalla de inicio.', other: 'En Chrome o Edge: haz clic en el icono de instalación de la barra de direcciones o elige Instalar en el menú del navegador. En Safari en un Mac: Archivo › Añadir al Dock. En iPhone o iPad: Compartir › Añadir a pantalla de inicio.' }
  };
  // Toolbar order in every ehcrea calculator: … Install app, Help, About, theme.
  var ABOUT_BUTTONS = '#btnAbout, #about-open, #aboutOpen, [data-dialog="about"]';
  var HELP_BUTTONS = '#btnHelp, #help-open, #helpOpen, [data-dialog="help"]';
  var ICON = '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M8 2v8M4.5 6.8 8 10.3l3.5-3.5M3 13.5h10" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var prompt = null, justInstalled = false;

  function lang() { var l = (document.documentElement.lang || 'en').slice(0, 2).toLowerCase(); return TEXT[l] ? l : 'en'; }
  function tx(k) { return TEXT[lang()][k]; }
  function installed() {
    return justInstalled || window.navigator.standalone === true ||
      (window.matchMedia && (matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: window-controls-overlay)').matches));
  }
  function platform() {
    var ua = navigator.userAgent;
    if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
    if (/Macintosh/.test(ua) && /Safari\//.test(ua) && !/Chrome|Chromium|CriOS|Edg|Firefox|OPR/.test(ua)) return 'mac';
    return 'other';
  }
  function install() {
    if (!prompt) return;
    var p = prompt; prompt = null;
    p.prompt();
    (p.userChoice || Promise.resolve({})).then(function (c) { if (c && c.outcome !== 'accepted') prompt = p; render(); });
    render();
  }

  function addStyle() {
    if (document.getElementById('pwa-install-style')) return;
    var s = document.createElement('style');
    s.id = 'pwa-install-style';
    s.textContent =
      '.pwa-install{margin:1rem 0;padding:.85rem 1rem;border:1px solid var(--border, var(--line, #c9ced6));border-radius:var(--radius, 10px)}' +
      '.pwa-install h3{margin:0 0 .4rem;font-size:1rem}.pwa-install p{margin:.35rem 0}' +
      '.pwa-install .pwa-install-cta{display:inline-flex;align-items:center;gap:.45rem;margin-top:.35rem;padding:.5rem .95rem;border:0;border-radius:999px;font:inherit;font-weight:600;cursor:pointer;background:var(--accent);color:var(--accent-ink, var(--bg, #fff))}' +
      '.pwa-install .pwa-install-cta:hover{filter:brightness(1.08)}.pwa-install .pwa-install-cta:focus-visible{outline:2px solid var(--accent);outline-offset:2px}' +
      '.pwa-install-btn{display:inline-flex;align-items:center;gap:.35rem}.pwa-install-btn svg{flex:none}' +
      '@media (max-width:760px){.pwa-install-btn .pwa-label{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}}';
    document.head.appendChild(s);
  }

  function renderToolbar() {
    var btn = document.querySelector('.pwa-install-btn');
    if (!prompt || installed()) { if (btn) btn.remove(); return; }
    var about = document.querySelector(HELP_BUTTONS) || document.querySelector(ABOUT_BUTTONS);
    if (!about) return;
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.className = (about.className + ' pwa-install-btn').trim();
      btn.addEventListener('click', install);
      about.parentNode.insertBefore(btn, about);
    }
    if (btn.dataset.lang !== lang()) {
      btn.dataset.lang = lang();
      btn.innerHTML = ICON + '<span class="pwa-label">' + tx('button') + '</span>';
      btn.title = tx('button');
      btn.setAttribute('aria-label', tx('button'));
    }
  }

  function renderAbout() {
    var anchor = document.querySelector('.about-support');
    if (!anchor) return;
    var state = lang() + '|' + (installed() ? 'installed' : prompt ? 'prompt' : platform());
    var box = anchor.parentNode.querySelector(':scope > .pwa-install');
    if (box && box.dataset.state === state) return;
    if (!box) { box = document.createElement('section'); box.className = 'pwa-install'; anchor.parentNode.insertBefore(box, anchor); }
    box.dataset.state = state;
    var html = '<h3>' + tx('title') + '</h3><p>' + tx('body') + '</p>';
    if (installed()) html += '<p><strong>' + tx(justInstalled ? 'done' : 'installed') + '</strong></p>';
    else if (prompt) html += '<button type="button" class="pwa-install-cta">' + ICON + '<span>' + tx('button') + '</span></button>';
    else html += '<p>' + tx(platform()) + '</p>';
    box.innerHTML = html;
    var cta = box.querySelector('.pwa-install-cta');
    if (cta) cta.addEventListener('click', install);
  }

  var busy = false;
  function render() {
    if (busy) return;
    busy = true;
    try { addStyle(); renderToolbar(); renderAbout(); } finally { busy = false; }
  }

  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); prompt = e; render(); });
  window.addEventListener('appinstalled', function () { prompt = null; justInstalled = true; render(); });
  function start() {
    render();
    // The About content and the page language are re-rendered by the app: keep up with it.
    new MutationObserver(function () { if (!busy) render(); })
      .observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['lang'] });
    new MutationObserver(render).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();

// Google Analytics 4 (one property and stream for all ehcrea calculators on tools.ehcrea.com)
// plus a short "Privacy" section on the About page with an off switch. Texts in EN/DE/NL/TR/ES.
// - Loads only on tools.ehcrea.com, and never when the browser sends Do Not Track / Global
//   Privacy Control or the visitor turned analytics off (localStorage "ehcrea.analytics" = "off").
// - Only origin + path is reported: ?query and #hash can hold saved inputs and share links.
// - Offline the gtag request simply fails; the service worker does not handle it.
(function () {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  var ID = 'G-0SRRQJ1BBN', KEY = 'ehcrea.analytics';
  var TEXT = {
    en: { title: 'Privacy', body: 'This site uses Google Analytics to count visits and see which calculators are used. Only the page address is sent, without your inputs or results, which stay on your device. Advertising features are off, and Google Analytics does not store IP addresses. Analytics is skipped when your browser sends Do Not Track or Global Privacy Control.', off: 'Turn off analytics on this device', on: 'Turn analytics back on', isOff: 'Analytics is off on this device.', browser: 'Your browser asks not to be tracked, so analytics is off.' },
    de: { title: 'Datenschutz', body: 'Diese Seite verwendet Google Analytics, um Besuche zu zählen und zu sehen, welche Rechner genutzt werden. Gesendet wird nur die Seitenadresse, ohne Ihre Eingaben oder Ergebnisse; diese bleiben auf Ihrem Gerät. Werbefunktionen sind ausgeschaltet, und Google Analytics speichert keine IP-Adressen. Sendet Ihr Browser „Do Not Track“ oder „Global Privacy Control“, wird Analytics nicht geladen.', off: 'Analytics auf diesem Gerät ausschalten', on: 'Analytics wieder einschalten', isOff: 'Analytics ist auf diesem Gerät ausgeschaltet.', browser: 'Ihr Browser bittet darum, nicht verfolgt zu werden, daher ist Analytics ausgeschaltet.' },
    nl: { title: 'Privacy', body: 'Deze site gebruikt Google Analytics om bezoeken te tellen en te zien welke calculators worden gebruikt. Alleen het paginaadres wordt verstuurd, zonder je invoer of resultaten; die blijven op je apparaat. Advertentiefuncties staan uit en Google Analytics slaat geen IP-adressen op. Als je browser Do Not Track of Global Privacy Control meestuurt, wordt Analytics niet geladen.', off: 'Analytics uitzetten op dit apparaat', on: 'Analytics weer aanzetten', isOff: 'Analytics staat uit op dit apparaat.', browser: 'Je browser vraagt om niet gevolgd te worden, dus Analytics staat uit.' },
    tr: { title: 'Gizlilik', body: 'Bu site, ziyaretleri saymak ve hangi hesaplayıcıların kullanıldığını görmek için Google Analytics kullanır. Yalnızca sayfa adresi gönderilir; girdileriniz ve sonuçlarınız gönderilmez, cihazınızda kalır. Reklam özellikleri kapalıdır ve Google Analytics IP adreslerini saklamaz. Tarayıcınız Do Not Track veya Global Privacy Control gönderirse Analytics yüklenmez.', off: 'Bu cihazda analitiği kapat', on: 'Analitiği yeniden aç', isOff: 'Bu cihazda analitik kapalı.', browser: 'Tarayıcınız izlenmemeyi istediği için analitik kapalı.' },
    es: { title: 'Privacidad', body: 'Este sitio usa Google Analytics para contar visitas y ver qué calculadoras se usan. Solo se envía la dirección de la página, sin tus datos ni resultados, que se quedan en tu dispositivo. Las funciones publicitarias están desactivadas y Google Analytics no almacena direcciones IP. Si tu navegador envía Do Not Track o Global Privacy Control, Analytics no se carga.', off: 'Desactivar la analítica en este dispositivo', on: 'Volver a activar la analítica', isOff: 'La analítica está desactivada en este dispositivo.', browser: 'Tu navegador pide no ser rastreado, así que la analítica está desactivada.' }
  };
  function lang() { var l = (document.documentElement.lang || 'en').slice(0, 2).toLowerCase(); return TEXT[l] ? l : 'en'; }
  function tx(k) { return TEXT[lang()][k]; }
  function stored() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function store(v) { try { if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY); } catch (e) { /* private mode */ } }
  function browserOptOut() { return navigator.globalPrivacyControl === true || navigator.doNotTrack === '1' || window.doNotTrack === '1'; }
  function url() { return location.origin + location.pathname; }

  var loaded = false, lastPath = null;
  function pageView() {
    if (!loaded || window['ga-disable-' + ID] || location.pathname === lastPath) return;
    lastPath = location.pathname;
    window.gtag('set', { page_location: url() });
    window.gtag('event', 'page_view', { page_location: url(), page_title: document.title });
  }
  function load() {
    if (loaded || location.hostname !== 'tools.ehcrea.com' || stored() === 'off' || browserOptOut()) return;
    loaded = true;
    window['ga-disable-' + ID] = false;
    window.dataLayer = window.dataLayer || [];
    window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', ID, { send_page_view: false, page_location: url(), allow_google_signals: false, allow_ad_personalization_signals: false });
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + ID;
    document.head.appendChild(s);
    // The apps move between calculator pages with history.pushState/replaceState.
    ['pushState', 'replaceState'].forEach(function (m) {
      var orig = history[m];
      if (typeof orig !== 'function') return;
      history[m] = function () { var r = orig.apply(this, arguments); setTimeout(pageView, 0); return r; };
    });
    window.addEventListener('popstate', pageView);
    pageView();
  }
  function setOff(off) {
    store(off ? 'off' : null);
    window['ga-disable-' + ID] = off;
    if (!off) { if (loaded) { lastPath = null; pageView(); } else load(); }
    render();
  }

  function addStyle() {
    if (document.getElementById('privacy-note-style')) return;
    var s = document.createElement('style');
    s.id = 'privacy-note-style';
    s.textContent =
      '.privacy-note{margin:1rem 0;padding:.85rem 1rem;border:1px solid var(--border, var(--line, #c9ced6));border-radius:var(--radius, 10px)}' +
      '.privacy-note h3{margin:0 0 .4rem;font-size:1rem}.privacy-note p{margin:.35rem 0}' +
      '.privacy-note .privacy-toggle{margin-top:.25rem;padding:.4rem .85rem;border:1px solid var(--border-strong, var(--border, var(--line, #8a929e)));border-radius:999px;font:inherit;cursor:pointer;background:transparent;color:inherit}' +
      '.privacy-note .privacy-toggle:focus-visible{outline:2px solid var(--accent);outline-offset:2px}';
    document.head.appendChild(s);
  }
  function render() {
    var anchor = document.querySelector('.about-support');
    if (!anchor) return;
    var off = stored() === 'off', browser = browserOptOut();
    var state = lang() + '|' + (browser ? 'browser' : off ? 'off' : 'on');
    var box = anchor.parentNode.querySelector(':scope > .privacy-note');
    if (box && box.dataset.state === state) return;
    addStyle();
    if (!box) { box = document.createElement('section'); box.className = 'privacy-note'; anchor.parentNode.insertBefore(box, anchor.nextSibling); }
    box.dataset.state = state;
    var html = '<h3>' + tx('title') + '</h3><p>' + tx('body') + '</p>';
    if (browser) html += '<p>' + tx('browser') + '</p>';
    else html += (off ? '<p>' + tx('isOff') + '</p>' : '') + '<button type="button" class="privacy-toggle">' + tx(off ? 'on' : 'off') + '</button>';
    box.innerHTML = html;
    var btn = box.querySelector('.privacy-toggle');
    if (btn) btn.addEventListener('click', function () { setOff(!off); var b = box.querySelector('.privacy-toggle'); if (b) b.focus(); });
  }
  function start() {
    load();
    render();
    new MutationObserver(render).observe(document.body, { childList: true, subtree: true });
    new MutationObserver(render).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
