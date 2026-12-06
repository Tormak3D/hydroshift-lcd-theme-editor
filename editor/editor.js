/* HydroShift LCD theme editor */
(function () {
  'use strict';

  var S = window.HSSchema;
  var SIZE = 480;
  var $ = function (id) { return document.getElementById(id); };

  var state = {
    dir: null, theme: null, files: [], ga2vMedia: [], fonts: [],
    sel: null, dirty: false, undo: [], redo: [], inst: null
  };

  // ---------------------------------------------------------------- utils
  function el(tag, attrs, children) {
    var e = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      if (k === 'class') e.className = attrs[k];
      else if (k === 'text') e.textContent = attrs[k];
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] !== undefined && attrs[k] !== null) e.setAttribute(k, attrs[k]);
    }
    (children || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function toast(msg, ms) {
    var t = el('div', { class: 'toast', text: msg });
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, ms || 2500);
  }
  function api(method, url, body, raw) {
    var opt = { method: method, headers: {} };
    if (body !== undefined) {
      if (raw) opt.body = body;
      else { opt.body = JSON.stringify(body); opt.headers['Content-Type'] = 'application/json'; }
    }
    return fetch(url, opt).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) throw new Error(j.error || ('HTTP ' + r.status));
        return j;
      });
    });
  }
  function slug(s) {
    return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'theme';
  }
  function resolve(src) {
    if (!src) return '';
    if (/^(https?:|data:)/.test(src)) return src;
    if (src.indexOf('@ga2v/') === 0) return '/ga2v/' + src.slice(6);
    return '/themes/' + state.dir + '/' + src;
  }
  function selected() {
    if (!state.theme || !state.sel) return null;
    var els = state.theme.elements;
    for (var i = 0; i < els.length; i++) if (els[i].id === state.sel) return els[i];
    return null;
  }
  function indexOfSel() {
    return state.theme ? state.theme.elements.findIndex(function (e) { return e.id === state.sel; }) : -1;
  }
  function uniqueId(type) {
    var n = 1, ids = {};
    state.theme.elements.forEach(function (e) { ids[e.id] = 1; });
    while (ids[type + n]) n++;
    return type + n;
  }
  function elementName(e) {
    if (e.name) return e.name;
    var t = S.TYPES[e.type];
    var extra = e.type === 'text' ? e.text : e.label || (e.sensor ? (S.SENSORS.find(function (s) { return s[0] === e.sensor; }) || [])[1] : '') || e.format || '';
    return (extra ? extra + ' · ' : '') + (t ? t.label : e.type);
  }

  // ---------------------------------------------------------------- history / dirty
  function snapshot() { return JSON.stringify({ theme: state.theme, sel: state.sel }); }
  var lastSnap = null;
  function commit() {
    var snap = snapshot();
    if (snap === lastSnap) return;
    if (lastSnap !== null) state.undo.push(lastSnap);
    if (state.undo.length > 200) state.undo.shift();
    state.redo = [];
    lastSnap = snap;
    setDirty(true);
  }
  function restore(snap) {
    var o = JSON.parse(snap);
    state.theme = o.theme; state.sel = o.sel;
    lastSnap = snap;
    rebuild();
    setDirty(true);
  }
  function undo() { if (state.undo.length) { state.redo.push(lastSnap); restore(state.undo.pop()); } }
  function redo() { if (state.redo.length) { state.undo.push(lastSnap); restore(state.redo.pop()); } }
  function setDirty(d) {
    state.dirty = d;
    var st = $('status');
    st.className = d ? 'dirty' : '';
    st.textContent = d ? '● modifications non enregistrées' : (state.dir ? 'enregistré' : '');
    $('btnUndo').disabled = !state.undo.length;
    $('btnRedo').disabled = !state.redo.length;
  }

  // ---------------------------------------------------------------- engine
  function rebuild() {
    // structural change: re-render everything
    if (!state.inst) state.inst = HSEngine.create($('screen'), state.theme, { resolve: resolve });
    else state.inst.setTheme(state.theme);
    state.inst.update(sensorPayload());
    renderLayers(); renderProps(); renderOverlay();
  }
  function refresh() {
    // property change on existing objects
    if (state.inst) { state.inst.background.apply(state.theme.background); state.inst.refresh(); }
    renderOverlay(); renderLayers();
  }

  // ---------------------------------------------------------------- sensors simulation
  var SIM = {};
  S.SENSORS.forEach(function (s) {
    var r = S.SENSOR_RANGE[s[0]];
    var unit = /Temp/.test(s[0]) ? '°C' : s[0] === 'CPUPower' ? 'W' : s[0] === 'PumpRPM' ? 'RPM' : '%';
    SIM[s[0]] = { label: s[1], min: r[0], max: r[1], unit: unit, value: Math.round(r[0] + (r[1] - r[0]) * 0.45) };
  });
  function sensorPayload() {
    var o = {};
    for (var k in SIM) o[k] = { Value: SIM[k].value, Unit: SIM[k].unit, Label: k, Type: k };
    return o;
  }
  function buildSim() {
    var box = $('sensors');
    Object.keys(SIM).forEach(function (k) {
      var s = SIM[k];
      var out = el('span', { text: s.value + ' ' + s.unit });
      var r = el('input', { type: 'range', min: s.min, max: s.max, value: s.value });
      r.addEventListener('input', function () { s.value = +r.value; out.textContent = s.value + ' ' + s.unit; pushSensors(); });
      s.input = r; s.out = out;
      box.appendChild(el('div', { class: 'sens' }, [el('label', null, [s.label, out]), r]));
    });
    var t = 0;
    setInterval(function () {
      if (!$('simAnim').checked) return;
      t += 0.06; var i = 0;
      Object.keys(SIM).forEach(function (k) {
        var s = SIM[k];
        s.value = Math.round(s.min + (s.max - s.min) * (0.5 + 0.45 * Math.sin(t + i++ * 1.3)));
        s.input.value = s.value; s.out.textContent = s.value + ' ' + s.unit;
      });
      pushSensors();
    }, 1000);
  }
  function pushSensors() { if (state.inst) state.inst.update(sensorPayload()); }

  // ---------------------------------------------------------------- stage: selection, drag, resize
  function zoom() { return parseFloat($('zoomSel').value) || 1; }
  function applyZoom() {
    var z = zoom();
    $('stage').style.transform = 'scale(' + z + ')';
    $('stage').style.margin = (SIZE * (z - 1) / 2) + 'px';
  }
  function toCanvas(ev) {
    var r = $('stage').getBoundingClientRect();
    var z = r.width / SIZE;
    return { x: (ev.clientX - r.left) / z, y: (ev.clientY - r.top) / z };
  }
  function hitTest(p) {
    var els = state.theme.elements;
    for (var i = els.length - 1; i >= 0; i--) {
      var e = els[i];
      if (e.hidden) continue;
      if (p.x >= e.x && p.x <= e.x + e.w && p.y >= e.y && p.y <= e.y + e.h) return e;
    }
    return null;
  }

  var HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
  var drag = null, hoverId = null;

  function renderOverlay(guides, coords) {
    var ov = $('overlay');
    ov.innerHTML = '';
    if (!state.theme) return;
    var hov = hoverId && hoverId !== state.sel && state.theme.elements.find(function (e) { return e.id === hoverId; });
    if (hov) ov.appendChild(el('div', { class: 'selbox hover', style: box(hov) }));
    var s = selected();
    if (s) {
      var b = el('div', { class: 'selbox', style: box(s) });
      ov.appendChild(b);
      HANDLES.forEach(function (hd) {
        var x = hd.indexOf('w') >= 0 ? 0 : hd.indexOf('e') >= 0 ? 100 : 50;
        var y = hd.indexOf('n') >= 0 ? 0 : hd.indexOf('s') >= 0 ? 100 : 50;
        var hEl = el('div', { class: 'handle', style: 'left:' + x + '%;top:' + y + '%;cursor:' + hd + '-resize' });
        hEl.dataset.handle = hd;
        b.appendChild(hEl);
      });
      if (coords) ov.appendChild(el('div', { class: 'coords', text: coords,
        style: 'left:' + s.x + 'px;top:' + Math.max(0, s.y - 20) + 'px' }));
    }
    (guides || []).forEach(function (g) {
      ov.appendChild(el('div', { class: 'guide ' + g.t, style: g.t === 'v' ? 'left:' + g.p + 'px' : 'top:' + g.p + 'px' }));
    });
  }
  function box(e) { return 'left:' + e.x + 'px;top:' + e.y + 'px;width:' + e.w + 'px;height:' + e.h + 'px;' + (e.rotate ? 'transform:rotate(' + e.rotate + 'deg)' : ''); }

  // Snap a moving rectangle to the screen centre/edges and to other elements
  function snapRect(r, movingId, mode) {
    var guides = [];
    if (!$('optSnap').checked) return { r: r, guides: guides };
    var T = 5;
    var xs = [0, SIZE / 2, SIZE], ys = [0, SIZE / 2, SIZE];
    state.theme.elements.forEach(function (e) {
      if (e.id === movingId || e.hidden) return;
      xs.push(e.x, e.x + e.w / 2, e.x + e.w); ys.push(e.y, e.y + e.h / 2, e.y + e.h);
    });
    function best(cands, vals) {
      var res = null;
      cands.forEach(function (c) { vals.forEach(function (v) {
        var d = v - c.v; if (Math.abs(d) <= T && (!res || Math.abs(d) < Math.abs(res.d))) res = { d: d, v: v, k: c.k };
      }); });
      return res;
    }
    if (mode === 'move') {
      var bx = best([{ v: r.x, k: 0 }, { v: r.x + r.w / 2, k: 1 }, { v: r.x + r.w, k: 2 }], xs);
      var by = best([{ v: r.y, k: 0 }, { v: r.y + r.h / 2, k: 1 }, { v: r.y + r.h, k: 2 }], ys);
      if (bx) { r.x += bx.d; guides.push({ t: 'v', p: bx.v }); }
      if (by) { r.y += by.d; guides.push({ t: 'h', p: by.v }); }
    }
    return { r: r, guides: guides };
  }

  function onStageDown(ev) {
    if (!state.theme || ev.button !== 0) return;
    var p = toCanvas(ev);
    var handle = ev.target.dataset && ev.target.dataset.handle;
    var target = handle ? selected() : hitTest(p);
    if (!target) { select(null); return; }
    if (target.id !== state.sel) select(target.id);
    drag = { mode: handle ? 'resize' : 'move', handle: handle, start: p, orig: { x: target.x, y: target.y, w: target.w, h: target.h }, moved: false };
    ev.preventDefault();
  }
  function onMove(ev) {
    if (!state.theme) return;
    var p = toCanvas(ev);
    if (!drag) {
      var h = hitTest(p);
      var id = h ? h.id : null;
      if (id !== hoverId) { hoverId = id; renderOverlay(); }
      return;
    }
    var e = selected(); if (!e) return;
    var dx = p.x - drag.start.x, dy = p.y - drag.start.y;
    if (!drag.moved && Math.abs(dx) < 2 && Math.abs(dy) < 2) return;
    drag.moved = true;
    var o = drag.orig, r = { x: o.x, y: o.y, w: o.w, h: o.h }, guides = [];
    if (drag.mode === 'move') {
      r.x = o.x + dx; r.y = o.y + dy;
      var sn = snapRect(r, e.id, 'move'); r = sn.r; guides = sn.guides;
    } else {
      var hd = drag.handle, keep = ev.shiftKey && o.h > 0 ? o.w / o.h : 0;
      if (hd.indexOf('e') >= 0) r.w = o.w + dx;
      if (hd.indexOf('s') >= 0) r.h = o.h + dy;
      if (hd.indexOf('w') >= 0) { r.w = o.w - dx; r.x = o.x + dx; }
      if (hd.indexOf('n') >= 0) { r.h = o.h - dy; r.y = o.y + dy; }
      if (keep) { if (hd === 'n' || hd === 's') r.w = r.h * keep; else r.h = r.w / keep; }
      if (r.w < 4) { if (hd.indexOf('w') >= 0) r.x -= 4 - r.w; r.w = 4; }
      if (r.h < 4) { if (hd.indexOf('n') >= 0) r.y -= 4 - r.h; r.h = 4; }
    }
    e.x = Math.round(r.x); e.y = Math.round(r.y); e.w = Math.round(r.w); e.h = Math.round(r.h);
    if (state.inst) state.inst.refresh();
    renderOverlay(guides, drag.mode === 'move' ? e.x + ', ' + e.y : e.w + ' × ' + e.h);
  }
  function onUp() {
    if (!drag) return;
    var moved = drag.moved;
    drag = null;
    if (moved) { commit(); renderProps(); }
    renderOverlay();
  }

  function select(id) {
    state.sel = id;
    renderLayers(); renderProps(); renderOverlay();
  }

  // ---------------------------------------------------------------- element operations
  function addPreset(preset) {
    var e = clone(preset.el);
    e.id = uniqueId(e.type);
    e.x = Math.round((SIZE - e.w) / 2); e.y = Math.round((SIZE - e.h) / 2);
    state.theme.elements.push(e);
    state.sel = e.id;
    rebuild(); commit();
  }
  function deleteSel() {
    var i = indexOfSel(); if (i < 0) return;
    state.theme.elements.splice(i, 1);
    state.sel = null; rebuild(); commit();
  }
  function duplicateSel() {
    var e = selected(); if (!e) return;
    var c = clone(e); c.id = uniqueId(e.type); c.x += 12; c.y += 12;
    state.theme.elements.splice(indexOfSel() + 1, 0, c);
    state.sel = c.id; rebuild(); commit();
  }
  function moveSel(dir) {
    var i = indexOfSel(), els = state.theme.elements, j = i + dir;
    if (i < 0 || j < 0 || j >= els.length) return;
    var t = els[i]; els[i] = els[j]; els[j] = t;
    rebuild(); commit();
  }
  function nudge(dx, dy) {
    var e = selected(); if (!e) return;
    e.x += dx; e.y += dy; refresh(); commit(); renderProps();
  }

  // ---------------------------------------------------------------- layers
  function renderLayers() {
    var box = $('layers');
    box.innerHTML = '';
    if (!state.theme) return;
    var els = state.theme.elements;
    if (!els.length) { box.appendChild(el('div', { class: 'empty', text: 'Aucun élément. Ajoute-en un depuis la palette.' })); }
    for (var i = els.length - 1; i >= 0; i--) (function (e) {
      var t = S.TYPES[e.type] || {};
      var eye = el('button', { class: 'eye', title: e.hidden ? 'Afficher' : 'Masquer', text: e.hidden ? '◌' : '●',
        onclick: function (ev) { ev.stopPropagation(); e.hidden = !e.hidden; if (!e.hidden) delete e.hidden; refresh(); commit(); } });
      var nm = el('span', { class: 'nm', text: elementName(e), title: 'Double-clic pour renommer' });
      var row = el('div', { class: 'layer' + (e.id === state.sel ? ' sel' : '') + (e.hidden ? ' hidden' : ''),
        onclick: function () { select(e.id); },
        ondblclick: function (ev) { ev.stopPropagation(); startRename(e, nm); },
        onmouseenter: function () { hoverId = e.id; renderOverlay(); },
        onmouseleave: function () { hoverId = null; renderOverlay(); } },
        [el('span', { class: 'ic', text: t.icon || '?' }), nm, eye]);
      row.dataset.id = e.id;
      box.appendChild(row);
    })(els[i]);
    var has = !!selected();
    ['btnUp', 'btnDown', 'btnCopy', 'btnDel'].forEach(function (b) { $(b).disabled = !has; });
  }

  // Inline rename in the layers list (double-click or F2). Empty name = automatic name.
  function startRename(e, nmEl) {
    if (!nmEl) {
      var row = $('layers').querySelector('.layer[data-id="' + e.id + '"]');
      nmEl = row && row.querySelector('.nm');
      if (!nmEl) return;
    }
    var input = el('input', { type: 'text', class: 'rename', value: e.name || elementName(e) });
    nmEl.replaceWith(input);
    input.focus(); input.select();
    var finished = false;
    function finish(save) {
      if (finished) return;
      finished = true;
      if (save) {
        var v = input.value.trim();
        if (v && v !== elementName(Object.assign({}, e, { name: undefined }))) e.name = v; else delete e.name;
        commit();
      }
      renderLayers(); renderProps();
    }
    input.addEventListener('keydown', function (ev) {
      ev.stopPropagation();
      if (ev.key === 'Enter') finish(true);
      if (ev.key === 'Escape') finish(false);
    });
    input.addEventListener('blur', function () { finish(true); });
    input.addEventListener('click', function (ev) { ev.stopPropagation(); });
  }

  // ---------------------------------------------------------------- properties panel
  function targetObj(f, e) {
    if (f.target === 'theme') return state.theme;
    if (f.target === 'bg') return state.theme.background || (state.theme.background = { type: 'color', color: '#000000' });
    if (f.target === 'filter') { var bg = targetObj({ target: 'bg' }); return bg.filter || (bg.filter = {}); }
    return e;
  }

  function hexOf(c) {
    if (!c || typeof c !== 'string') return '#000000';
    if (/^#[0-9a-f]{6}/i.test(c)) return c.slice(0, 7);
    if (/^#[0-9a-f]{3}$/i.test(c)) return '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3];
    var m = c.match(/rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)/i);
    if (m) return '#' + [m[1], m[2], m[3]].map(function (v) { return (+v).toString(16).padStart(2, '0'); }).join('');
    return '#000000';
  }
  function withAlpha(hex, prev) {
    var m = prev && prev.match(/rgba\([^)]*,\s*([\d.]+)\s*\)/i);
    if (!m) return hex;
    var n = parseInt(hex.slice(1), 16);
    return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + m[1] + ')';
  }

  function colorInput(value, onInput, onChange) {
    var pick = el('input', { type: 'color', value: hexOf(value) });
    var txt = el('input', { type: 'text', value: value || '', placeholder: '#rrggbb ou rgba()' });
    pick.addEventListener('input', function () { txt.value = withAlpha(pick.value, txt.value); onInput(txt.value); });
    pick.addEventListener('change', onChange);
    txt.addEventListener('input', function () { pick.value = hexOf(txt.value); onInput(txt.value); });
    txt.addEventListener('change', onChange);
    return { pick: pick, txt: txt };
  }

  function fieldEl(f, e) {
    var obj = targetObj(f, e);
    var cur = obj[f.key] === null ? undefined : obj[f.key];
    var val = cur === undefined ? f.def : cur;
    var wrap = el('div', { class: 'field' + (f.half ? ' half' : '') + (f.kind === 'check' ? ' check' : '') });
    function set(v, structural) {
      if (v === undefined || v === '' || (typeof v === 'number' && isNaN(v))) delete obj[f.key]; else obj[f.key] = v;
      if (structural) { rebuild(); } else refresh();
    }
    function done() { commit(); if (f.target === 'theme') renderThemeList(); }
    var labelEl = el('label', { text: f.label });

    switch (f.kind) {
      case 'number': {
        var n = el('input', { type: 'number', value: cur === undefined ? '' : cur, placeholder: f.def !== undefined ? String(f.def) : (f.optional ? 'auto' : ''), min: f.min, max: f.max, step: f.step || 1 });
        n.addEventListener('input', function () { set(n.value === '' ? undefined : +n.value); renderOverlay(); });
        n.addEventListener('change', done);
        wrap.append(labelEl, n); break;
      }
      case 'range': {
        var out = el('span', { class: 'val', text: String(val) });
        var r = el('input', { type: 'range', min: f.min, max: f.max, step: f.step, value: val });
        r.addEventListener('input', function () { out.textContent = r.value; set(+r.value === f.def ? undefined : +r.value); });
        r.addEventListener('change', done);
        wrap.append(labelEl, el('div', { class: 'row' }, [r, out])); break;
      }
      case 'text': {
        var t = el('input', { type: 'text', value: cur || '', placeholder: f.placeholder });
        t.addEventListener('input', function () { set(t.value.trim() ? t.value : undefined); });
        t.addEventListener('change', function () { done(); if (f.key === 'name' && !f.target) renderProps(); });
        wrap.append(labelEl, t); break;
      }
      case 'textarea': {
        var ta = el('textarea', null); ta.value = cur || '';
        ta.addEventListener('input', function () { set(ta.value); });
        ta.addEventListener('change', done);
        wrap.append(labelEl, ta); break;
      }
      case 'check': {
        var c = el('input', { type: 'checkbox' }); c.checked = val !== false && val !== undefined ? !!val : false;
        if (val === undefined && f.def !== undefined) c.checked = !!f.def;
        c.addEventListener('change', function () { set(c.checked === !!f.def ? undefined : c.checked); done(); });
        wrap.append(el('label', null, [c, f.label])); break;
      }
      case 'color': {
        // f.auto: the value true means "same color as the element" (e.g. LED glow)
        var isAuto = cur === true;
        var ci = colorInput(isAuto || cur === undefined ? (f.optional ? '' : f.def) : String(cur), function (v) { set(v || undefined); }, done);
        if (isAuto) ci.txt.placeholder = 'auto (même couleur)';
        var row = el('div', { class: 'row' }, [ci.pick, ci.txt]);
        if (f.auto) row.appendChild(el('button', { class: 'clear' + (isAuto ? ' on' : ''), title: 'Même couleur que l\'élément', text: 'Auto',
          onclick: function () { set(true); done(); renderProps(); } }));
        if (f.optional) row.appendChild(el('button', { class: 'clear', title: 'Aucun', text: '✕',
          onclick: function () { ci.txt.value = ''; set(undefined); done(); if (isAuto) renderProps(); } }));
        wrap.append(labelEl, row); break;
      }
      case 'colors': {
        var list = (cur && cur.length ? cur.slice() : [obj.color || '#ff4fd8']);
        var lw = el('div', { class: 'colors-list' });
        var apply = function (structural) { obj[f.key] = list.slice(); delete obj.color; refresh(); if (structural) { done(); renderProps(); } };
        list.forEach(function (col, i) {
          var cc = colorInput(col, function (v) { list[i] = v; apply(); }, done);
          var r2 = el('div', { class: 'row' }, [cc.pick, cc.txt]);
          if (list.length > 1) r2.appendChild(el('button', { class: 'clear', text: '✕', onclick: function () { list.splice(i, 1); apply(true); } }));
          lw.appendChild(r2);
        });
        lw.appendChild(el('button', { text: '+ couleur', onclick: function () { list.push(list[list.length - 1]); apply(true); } }));
        wrap.append(labelEl, lw); break;
      }
      case 'zones': {
        // [{from, color}] sorted by from: the color applies from that value upward
        var zl = (cur || []).map(function (z) { return { from: z.from, color: z.color }; });
        var zw = el('div', { class: 'zones-list' });
        var zApply = function (structural) {
          zl.sort(function (a, b) { return a.from - b.from; });
          if (zl.length) obj[f.key] = zl.map(function (z) { return { from: z.from, color: z.color }; }); else delete obj[f.key];
          refresh();
          if (structural) { done(); renderProps(); }
        };
        zl.forEach(function (z, i) {
          var num = el('input', { type: 'number', value: z.from, title: 'À partir de', step: 'any' });
          num.addEventListener('input', function () { if (num.value !== '') { z.from = +num.value; obj[f.key] = zl.map(function (q) { return { from: q.from, color: q.color }; }); refresh(); } });
          num.addEventListener('change', function () { zApply(true); });
          var zc = colorInput(z.color, function (v) { z.color = v; zApply(); }, done);
          zw.appendChild(el('div', { class: 'row zone' }, [el('span', { class: 'zone-from', text: '≥' }), num, zc.pick, zc.txt,
            el('button', { class: 'clear', text: '✕', title: 'Supprimer la zone', onclick: function () { zl.splice(i, 1); zApply(true); } })]));
        });
        zw.appendChild(el('button', { text: '+ zone', onclick: function () {
          var lo = typeof e.min === 'number' ? e.min : 0, hi = typeof e.max === 'number' ? e.max : 100;
          var last = zl.length ? zl[zl.length - 1].from : lo + (hi - lo) * 0.6;
          var from = zl.length ? Math.min(hi, last + (hi - last) / 2) : last;
          zl.push({ from: Math.round(from), color: zl.length ? '#ff3b3b' : '#ffb02e' }); zApply(true);
        } }));
        wrap.append(labelEl, zw); break;
      }
      case 'select':
      case 'sensor':
      case 'font': {
        var opts = f.kind === 'sensor' ? S.SENSORS : f.kind === 'font'
          ? [['', 'Par défaut (sans-serif)']].concat(state.fonts.map(function (x) { return [x, x]; }))
          : f.options;
        var sel = el('select');
        var found = false;
        opts.forEach(function (o) {
          var op = el('option', { value: o[0], text: o[1] });
          if (String(o[0]) === String(val === undefined ? '' : val)) { op.selected = true; found = true; }
          sel.appendChild(op);
        });
        if (!found && val !== undefined && val !== '') { var op2 = el('option', { value: val, text: String(val) }); op2.selected = true; sel.appendChild(op2); }
        sel.addEventListener('change', function () {
          var v = sel.value;
          if (f.numeric) v = +v;
          if (f.kind === 'sensor' && S.SENSOR_RANGE[v] && 'min' in (e || {})) { e.min = S.SENSOR_RANGE[v][0]; e.max = S.SENSOR_RANGE[v][1]; }
          if (f.target === 'bg' && f.key === 'type' && v === 'color') delete obj.src;
          set(v === '' ? undefined : v);
          done();
          if (f.kind === 'sensor' || f.target === 'bg') renderProps();
        });
        wrap.append(labelEl, sel); break;
      }
      case 'file': {
        var fs = el('select');
        fs.appendChild(el('option', { value: '', text: '(aucun)' }));
        var g1 = el('optgroup', { label: 'Fichiers du thème' });
        state.files.forEach(function (n) { g1.appendChild(el('option', { value: n, text: n })); });
        fs.appendChild(g1);
        var g2 = el('optgroup', { label: 'Médias L-Connect' });
        state.ga2vMedia.filter(function (m) { return !f.accept || f.accept.indexOf('video') >= 0 || !/\.(mp4|webm)$/i.test(m); })
          .forEach(function (m) { g2.appendChild(el('option', { value: m, text: m.replace('@ga2v/', '') })); });
        fs.appendChild(g2);
        fs.value = cur || '';
        if (fs.value !== (cur || '')) { fs.appendChild(el('option', { value: cur, text: cur })); fs.value = cur; }
        var onPick = function (v) {
          if (f.target === 'bg' && v) obj.type = /\.(mp4|webm)$/i.test(v) ? 'video' : /\.gif$/i.test(v) ? 'gif' : 'image';
          set(v || undefined); done(); renderProps();
        };
        fs.addEventListener('change', function () { onPick(fs.value); });
        var up = el('button', { text: 'Importer…', title: 'Ajouter un fichier au thème', onclick: function () { uploadFile(f.accept, onPick); } });
        wrap.append(labelEl, el('div', { class: 'row' }, [fs, up])); break;
      }
    }
    return wrap;
  }

  function renderGroups(groups, e) {
    var box = $('props');
    groups.forEach(function (g) {
      var fields = el('div', { class: 'fields' });
      g.fields.forEach(function (f) {
        if (f.showIf && !f.showIf(targetObj({ target: 'bg' }))) return;
        fields.appendChild(fieldEl(f, e));
      });
      box.appendChild(el('div', { class: 'group' }, [el('h3', { text: g.title }), fields]));
    });
  }

  function renderProps() {
    var box = $('props'), title = $('propsTitle');
    box.innerHTML = ''; title.innerHTML = '';
    if (!state.theme) return;
    var e = selected();
    if (!e) {
      title.append('Thème', el('small', { text: state.dir }));
      renderGroups(S.BACKGROUND, null);
      box.appendChild(el('div', { class: 'hint', text: 'Clique sur un élément de l\'écran pour le modifier. Glisser = déplacer, poignées = redimensionner (Maj = garder les proportions), flèches = 1 px (Maj = 10 px).' }));
      return;
    }
    var t = S.TYPES[e.type];
    title.append(elementName(e), el('small', { text: t ? t.label : e.type }));
    renderGroups([{ title: 'Calque', fields: [{ key: 'name', label: 'Nom du calque', kind: 'text', placeholder: elementName(Object.assign({}, e, { name: undefined })) }] }]
      .concat(t ? t.groups : []), e);
  }

  // ---------------------------------------------------------------- files
  function uploadFile(accept, cb) {
    var input = $('fileInput');
    input.accept = accept || '';
    input.value = '';
    input.onchange = function () {
      var file = input.files[0]; if (!file) return;
      var name = file.name.replace(/[^\w .()-]/g, '_');
      $('status').textContent = 'Import de ' + name + '…';
      api('PUT', '/api/themes/' + state.dir + '/files/' + encodeURIComponent(name), file, true)
        .then(function () { if (state.files.indexOf(name) < 0) state.files.push(name); state.files.sort(); cb(name); toast(name + ' importé'); setDirty(state.dirty); })
        .catch(function (err) { toast('Import impossible : ' + err.message, 4000); });
    };
    input.click();
  }

  // ---------------------------------------------------------------- themes
  function renderThemeList(list) {
    var sel = $('themeSel');
    if (list) {
      sel.innerHTML = '';
      list.forEach(function (t) { sel.appendChild(el('option', { value: t.dir, text: (t.name || t.dir) + (t.slot ? '  [' + t.slot + ']' : '') })); });
    } else if (state.theme) {
      var o = sel.querySelector('option[value="' + state.dir + '"]');
      if (o) o.textContent = (state.theme.name || state.dir) + (state.theme.slot ? '  [' + state.theme.slot + ']' : '');
    }
    sel.value = state.dir || '';
  }
  function refreshThemeList(selectDir) {
    return api('GET', '/api/themes').then(function (list) {
      state.dir = selectDir || state.dir;
      renderThemeList(list);
      return list;
    });
  }
  function loadTheme(dir) {
    return api('GET', '/api/themes/' + dir).then(function (res) {
      state.dir = dir; state.theme = res.theme; state.files = res.files; state.sel = null;
      state.theme.elements = state.theme.elements || [];
      state.theme.elements.forEach(function (e, i) { if (!e.id) e.id = e.type + '_' + i; });
      state.undo = []; state.redo = []; lastSnap = snapshot();
      if (state.inst) { state.inst.destroy(); state.inst = null; }
      rebuild(); setDirty(false); renderThemeList();
      localStorage.setItem('hs-last-theme', dir);
    });
  }
  function save() {
    if (!state.theme) return Promise.resolve();
    return api('PUT', '/api/themes/' + state.dir + '/theme.json', state.theme)
      .then(function () { setDirty(false); toast('Thème enregistré'); renderThemeList(); })
      .catch(function (err) { $('status').className = 'err'; $('status').textContent = 'Erreur : ' + err.message; throw err; });
  }
  function confirmLeave() { return !state.dirty || confirm('Des modifications ne sont pas enregistrées. Continuer quand même ?'); }
  function createTheme(from) {
    var name = prompt(from ? 'Nom de la copie :' : 'Nom du nouveau thème :', from ? (state.theme.name || state.dir) + ' (copie)' : 'Mon thème');
    if (!name) return;
    var dir = slug(name);
    api('POST', '/api/themes', { dir: dir, name: name, from: from || undefined })
      .then(function (r) { return refreshThemeList(r.dir).then(function () { return loadTheme(r.dir); }); })
      .then(function () { toast('Thème « ' + name + ' » créé. Choisis son emplacement dans les propriétés du thème.', 4000); })
      .catch(function (err) { toast('Création impossible : ' + err.message, 4000); });
  }
  function install() {
    if (!confirm('Enregistrer puis installer tous les thèmes dans L-Connect ?\n\nUne fenêtre va demander les droits administrateur, puis le service L-Connect redémarrera.')) return;
    save().then(function () { return api('POST', '/api/install'); })
      .then(function () { toast('Installation lancée : valide la demande de droits administrateur.', 5000); })
      .catch(function (err) { toast('Installation impossible : ' + err.message, 5000); });
  }

  // ---------------------------------------------------------------- keyboard
  function onKey(ev) {
    var typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) && document.activeElement.type !== 'range' && document.activeElement.type !== 'checkbox';
    var ctrl = ev.ctrlKey || ev.metaKey;
    if (ctrl && ev.key.toLowerCase() === 's') { ev.preventDefault(); save(); return; }
    if (typing) return;
    if (ctrl && ev.key.toLowerCase() === 'z') { ev.preventDefault(); ev.shiftKey ? redo() : undo(); return; }
    if (ctrl && ev.key.toLowerCase() === 'y') { ev.preventDefault(); redo(); return; }
    if (ctrl && ev.key.toLowerCase() === 'd') { ev.preventDefault(); duplicateSel(); return; }
    if (ev.key === 'Delete' || ev.key === 'Backspace') { if (selected()) { ev.preventDefault(); deleteSel(); } return; }
    if (ev.key === 'Escape') { select(null); return; }
    if (ev.key === 'F2' && selected()) { ev.preventDefault(); startRename(selected()); return; }
    var step = ev.shiftKey ? 10 : 1;
    var arrows = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (arrows[ev.key] && selected()) { ev.preventDefault(); nudge(arrows[ev.key][0], arrows[ev.key][1]); }
  }

  // ---------------------------------------------------------------- init
  function loadFonts() {
    return fetch('/api/fonts.css').then(function (r) { return r.text(); }).then(function (css) {
      var names = {};
      css.replace(/font-family:\s*([^;]+);/g, function (_, n) { names[n.trim().replace(/["']/g, '')] = 1; });
      state.fonts = Object.keys(names).sort();
    }).catch(function () {});
  }

  function init() {
    S.PRESETS.forEach(function (p) {
      $('palette').appendChild(el('button', { title: 'Ajouter : ' + p.label, onclick: function () { if (state.theme) addPreset(p); } },
        [el('b', { text: p.icon }), p.label]));
    });
    buildSim();
    applyZoom();
    $('zoomSel').addEventListener('change', applyZoom);
    $('optGrid').addEventListener('change', function () { $('grid').classList.toggle('on', $('optGrid').checked); });
    $('overlay').addEventListener('mousedown', onStageDown);
    $('overlay').addEventListener('mouseleave', function () { if (!drag && hoverId) { hoverId = null; renderOverlay(); } });
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    window.addEventListener('keydown', onKey);
    window.addEventListener('beforeunload', function (ev) { if (state.dirty) { ev.preventDefault(); ev.returnValue = ''; } });
    $('btnUndo').onclick = undo; $('btnRedo').onclick = redo;
    $('btnSave').onclick = function () { save(); };
    $('btnInstall').onclick = install;
    $('btnNew').onclick = function () { if (confirmLeave()) createTheme(null); };
    $('btnDup').onclick = function () { if (state.theme && confirmLeave()) createTheme(state.dir); };
    $('btnUp').onclick = function () { moveSel(1); };
    $('btnDown').onclick = function () { moveSel(-1); };
    $('btnCopy').onclick = duplicateSel;
    $('btnDel').onclick = deleteSel;
    $('themeSel').addEventListener('change', function () {
      var d = $('themeSel').value;
      if (!confirmLeave()) { $('themeSel').value = state.dir; return; }
      loadTheme(d);
    });

    Promise.all([loadFonts(), api('GET', '/api/ga2v-media').then(function (m) { state.ga2vMedia = m; }).catch(function () {})])
      .then(function () { return refreshThemeList(); })
      .then(function (list) {
        if (!list.length) { setDirty(false); toast('Aucun thème : clique sur « Nouveau ».', 4000); return; }
        var last = localStorage.getItem('hs-last-theme');
        var dir = list.some(function (t) { return t.dir === last; }) ? last : list[0].dir;
        return loadTheme(dir);
      })
      .catch(function (err) { $('status').className = 'err'; $('status').textContent = 'Serveur injoignable : lance python tools/devserver.py (' + err.message + ')'; });
  }

  init();
})();
