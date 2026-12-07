/* HydroShift LCD theme editor */
(function () {
  'use strict';

  var S = window.HSSchema;
  var SIZE = 480;
  var $ = function (id) { return document.getElementById(id); };

  var state = {
    dir: null, theme: null, files: [], ga2vMedia: [], fonts: [], shared: [],
    themeList: [], sel: null, selRule: null, forced: {}, dirty: false, undo: [], redo: [], inst: null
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
    var tt = el('div', { class: 'toast', text: msg });
    document.body.appendChild(tt);
    setTimeout(function () { tt.remove(); }, ms || 2500);
  }
  function api(method, url, body, raw) {
    var opt = { method: method, headers: {} };
    if (body !== undefined) {
      if (raw) opt.body = body;
      else { opt.body = JSON.stringify(body); opt.headers['Content-Type'] = 'application/json'; }
    }
    return fetch(url, opt).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) throw new Error(j.error ? t(j.error, j.args) : 'HTTP ' + r.status);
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
    if (src.indexOf('@shared/') === 0) return '/media/' + src.slice(8);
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
    var tt = S.TYPES[e.type];
    var extra = e.type === 'text' ? e.text : e.label || (e.sensor ? (S.SENSORS.find(function (s) { return s[0] === e.sensor; }) || [])[1] : '') || e.format || '';
    return (extra ? extra + ' · ' : '') + (tt ? tt.label : e.type);
  }

  // ---------------------------------------------------------------- history / dirty
  function snapshot() { return JSON.stringify({ theme: state.theme, sel: state.sel, selRule: state.selRule }); }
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
    state.theme = o.theme; state.sel = o.sel; state.selRule = o.selRule || null;
    var ids = {};
    (state.theme.rules || []).forEach(function (r) { ids[r.id] = 1; });
    Object.keys(state.forced).forEach(function (k) { if (!ids[k]) delete state.forced[k]; });
    if (state.inst) state.inst.forced = Object.assign({}, state.forced);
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
    st.textContent = d ? t('● modifications non enregistrées') : (state.dir ? t('enregistré') : '');
    $('btnUndo').disabled = !state.undo.length;
    $('btnRedo').disabled = !state.redo.length;
  }

  // ---------------------------------------------------------------- engine
  function rebuild() {
    // structural change: re-render everything
    if (!state.inst) state.inst = HSEngine.create($('screen'), state.theme, { resolve: resolve });
    else state.inst.setTheme(state.theme);
    state.inst.update(sensorPayload());
    renderLayers(); renderRules(); renderProps(); renderOverlay();
  }
  function refresh() {
    // property change on existing objects
    if (state.inst) state.inst.refresh();
    renderOverlay(); renderLayers(); renderRules();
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
    var tt = 0;
    setInterval(function () {
      if (!$('simAnim').checked) return;
      tt += 0.06; var i = 0;
      Object.keys(SIM).forEach(function (k) {
        var s = SIM[k];
        s.value = Math.round(s.min + (s.max - s.min) * (0.5 + 0.45 * Math.sin(tt + i++ * 1.3)));
        s.input.value = s.value; s.out.textContent = s.value + ' ' + s.unit;
      });
      pushSensors();
    }, 1000);
  }
  function pushSensors() { if (state.inst) { state.inst.update(sensorPayload()); updateRuleDots(); } }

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
    state.sel = id; state.selRule = null;
    renderLayers(); renderRules(); renderProps(); renderOverlay();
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
    var tt = els[i]; els[i] = els[j]; els[j] = tt;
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
    if (!els.length) { box.appendChild(el('div', { class: 'empty', text: t('Aucun élément. Ajoute-en un depuis la palette.') })); }
    for (var i = els.length - 1; i >= 0; i--) (function (e) {
      var tt = S.TYPES[e.type] || {};
      var eye = el('button', { class: 'eye', title: e.hidden ? t('Afficher') : t('Masquer'), text: e.hidden ? '◌' : '●',
        onclick: function (ev) { ev.stopPropagation(); e.hidden = !e.hidden; if (!e.hidden) delete e.hidden; refresh(); commit(); } });
      var nm = el('span', { class: 'nm', text: elementName(e), title: t('Double-clic pour renommer') });
      var row = el('div', { class: 'layer' + (e.id === state.sel ? ' sel' : '') + (e.hidden ? ' hidden' : ''),
        onclick: function () { select(e.id); },
        ondblclick: function (ev) { ev.stopPropagation(); startRename(e, nm); },
        onmouseenter: function () { hoverId = e.id; renderOverlay(); },
        onmouseleave: function () { hoverId = null; renderOverlay(); } },
        [el('span', { class: 'ic', text: tt.icon || '?' }), nm, eye]);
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
    var txt = el('input', { type: 'text', value: value || '', placeholder: t('#rrggbb ou rgba()') });
    var changed = function () { rememberColor(txt.value); onChange(); };
    pick.addEventListener('input', function () { txt.value = withAlpha(pick.value, txt.value); onInput(txt.value); });
    pick.addEventListener('change', changed);
    txt.addEventListener('input', function () { pick.value = hexOf(txt.value); onInput(txt.value); });
    txt.addEventListener('change', changed);
    var pal = el('button', { class: 'pal-btn', title: t('Couleurs favorites et récentes'), text: '◐',
      onclick: function (ev) {
        ev.stopPropagation();
        openPalette(pal, function () { return txt.value; }, function (c) {
          txt.value = c; pick.value = hexOf(c); onInput(c); changed();
        });
      } });
    // "pick" is what callers place in their rows: the native picker + the palette button
    var wrap = el('span', { class: 'color-pick' }, [pick, pal]);
    return { pick: wrap, txt: txt };
  }

  // ---------------------------------------------------------------- colour palette
  // Recent colours: all themes (localStorage). Favourites: per theme (theme.palette, saved in theme.json).
  var RECENT_KEY = 'hs-recent-colors', RECENT_MAX = 16;
  function isColor(c) { return typeof c === 'string' && /^(#[0-9a-f]{3,8}|rgba?\([^)]*\))$/i.test(c.trim()); }
  function normColor(c) { return String(c).trim().toLowerCase().replace(/\s+/g, ''); }
  function recentColors() { try { return JSON.parse(localStorage.getItem(RECENT_KEY)) || []; } catch (e) { return []; } }
  function rememberColor(c) {
    if (!isColor(c)) return;
    var n = normColor(c);
    var list = recentColors().filter(function (x) { return normColor(x) !== n; });
    list.unshift(c.trim());
    localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, RECENT_MAX)));
  }
  function themeColors() {
    // every colour value used in the theme (elements, background, rules, bindings)
    var seen = {}, out = [];
    (function walk(o, key) {
      if (typeof o === 'string') {
        if (key !== 'palette' && isColor(o) && !seen[normColor(o)]) { seen[normColor(o)] = 1; out.push(o.trim()); }
      } else if (Array.isArray(o)) o.forEach(function (x) { walk(x, key); });
      else if (o && typeof o === 'object') for (var k in o) walk(o[k], k);
    })(state.theme, '');
    return out.slice(0, 40);
  }
  var palPop = null;
  function closePalette() { if (palPop) { palPop.remove(); palPop = null; } }
  function swatch(c, onPick, extra) {
    var b = el('button', { class: 'swatch', title: c + (extra ? '\n' + extra : '') });
    b.appendChild(el('span', { style: 'background:' + c }));
    b.addEventListener('click', function (ev) { ev.stopPropagation(); onPick(c); });
    return b;
  }
  function openPalette(anchor, getCurrent, apply) {
    var reopen = palPop && palPop._anchor === anchor;
    closePalette();
    if (reopen) return;
    var pop = el('div', { class: 'palette-pop' });
    pop._anchor = anchor;
    pop.addEventListener('click', function (ev) { ev.stopPropagation(); });
    var pickAndClose = function (c) { apply(c); closePalette(); };
    function render() {
      pop.innerHTML = '';
      var favs = (state.theme && state.theme.palette) || [];
      // favourites of this theme
      pop.appendChild(el('div', { class: 'pal-title', text: t('★ Favoris du thème') }));
      var fr = el('div', { class: 'pal-row' });
      favs.forEach(function (c, i) {
        var sw = swatch(c, pickAndClose, t('Clic droit : retirer des favoris'));
        sw.addEventListener('contextmenu', function (ev) {
          ev.preventDefault();
          favs.splice(i, 1);
          if (!favs.length) delete state.theme.palette;
          commit(); render();
        });
        fr.appendChild(sw);
      });
      var cur = getCurrent();
      var add = el('button', { class: 'swatch add', text: '+', title: isColor(cur) ? t('Ajouter {color} aux favoris', { color: cur }) : t('Choisis d\'abord une couleur') });
      add.disabled = !isColor(cur) || favs.some(function (x) { return normColor(x) === normColor(cur); });
      add.addEventListener('click', function (ev) {
        ev.stopPropagation();
        (state.theme.palette = state.theme.palette || []).push(cur.trim());
        commit(); render();
      });
      fr.appendChild(add);
      pop.appendChild(fr);
      if (!favs.length) pop.appendChild(el('div', { class: 'pal-hint', text: t('« + » ajoute la couleur actuelle. Clic droit sur une pastille pour la retirer. Les favoris sont enregistrés avec le thème.') }));
      // recent
      var rec = recentColors();
      if (rec.length) {
        pop.appendChild(el('div', { class: 'pal-title', text: t('🕘 Récentes') }));
        var rr = el('div', { class: 'pal-row' });
        rec.forEach(function (c) { rr.appendChild(swatch(c, pickAndClose)); });
        pop.appendChild(rr);
      }
      // used in this theme
      var used = themeColors();
      if (used.length) {
        pop.appendChild(el('div', { class: 'pal-title', text: t('🎨 Utilisées dans ce thème') }));
        var ur = el('div', { class: 'pal-row' });
        used.forEach(function (c) { ur.appendChild(swatch(c, pickAndClose)); });
        pop.appendChild(ur);
      }
    }
    render();
    document.body.appendChild(pop);
    var r = anchor.getBoundingClientRect(), pw = pop.offsetWidth, ph = pop.offsetHeight;
    var left = Math.min(window.innerWidth - pw - 8, Math.max(8, r.right - pw));
    var top = r.bottom + 6 + ph > window.innerHeight ? Math.max(8, r.top - ph - 6) : r.bottom + 6;
    pop.style.left = left + 'px'; pop.style.top = top + 'px';
    palPop = pop;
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
        r.addEventListener('input', function () { out.textContent = r.value; set(+r.value === f.def && !f.explicit ? undefined : +r.value); });
        r.addEventListener('change', done);
        wrap.append(labelEl, el('div', { class: 'row' }, [r, out])); break;
      }
      case 'text': {
        var tt = el('input', { type: 'text', value: cur || '', placeholder: f.placeholder });
        tt.addEventListener('input', function () { set(tt.value.trim() ? tt.value : undefined); });
        tt.addEventListener('change', function () { done(); if (f.key === 'name' && !f.target) renderProps(); });
        wrap.append(labelEl, tt); break;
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
        c.addEventListener('change', function () { set(c.checked === !!f.def && !f.explicit ? undefined : c.checked); done(); });
        wrap.append(el('label', null, [c, f.label])); break;
      }
      case 'color': {
        // f.auto: the value true means "same color as the element" (e.g. LED glow)
        var isAuto = cur === true;
        var ci = colorInput(isAuto || cur === undefined ? (f.optional ? '' : f.def) : String(cur), function (v) { set(v || undefined); }, done);
        if (isAuto) ci.txt.placeholder = t('auto (même couleur)');
        var row = el('div', { class: 'row' }, [ci.pick, ci.txt]);
        if (f.auto) row.appendChild(el('button', { class: 'clear' + (isAuto ? ' on' : ''), title: t('Même couleur que l\'élément'), text: t('Auto'),
          onclick: function () { set(true); done(); renderProps(); } }));
        if (f.optional) row.appendChild(el('button', { class: 'clear', title: t('Aucun'), text: '✕',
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
        lw.appendChild(el('button', { text: t('+ couleur'), onclick: function () { list.push(list[list.length - 1]); apply(true); } }));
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
          var num = el('input', { type: 'number', value: z.from, title: t('À partir de'), step: 'any' });
          num.addEventListener('input', function () { if (num.value !== '') { z.from = +num.value; obj[f.key] = zl.map(function (q) { return { from: q.from, color: q.color }; }); refresh(); } });
          num.addEventListener('change', function () { zApply(true); });
          var zc = colorInput(z.color, function (v) { z.color = v; zApply(); }, done);
          zw.appendChild(el('div', { class: 'row zone' }, [el('span', { class: 'zone-from', text: '≥' }), num, zc.pick, zc.txt,
            el('button', { class: 'clear', text: '✕', title: t('Supprimer la zone'), onclick: function () { zl.splice(i, 1); zApply(true); } })]));
        });
        zw.appendChild(el('button', { text: t('+ zone'), onclick: function () {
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
        // groups: [label or null, [[value, text], ...]]
        var groups = f.kind === 'sensor' ? [[null, S.SENSORS]] : f.kind === 'font' ? [
          [null, [['', t('Par défaut (sans-serif)')]]],
          [t('Polices du thème'), themeFonts().map(function (x) { return [x, x]; })],
          [t('Bibliothèque commune (ajoutée au thème si choisie)'), libraryFontsOutsideTheme().map(function (m) {
            return [LIB_FONT + SHARED + m.name, m.name.replace(FONT_RE, '')]; })],
          [t('Polices L-Connect'), state.fonts.filter(function (x) { return themeFonts().indexOf(x) < 0; }).map(function (x) { return [x, x]; })]
        ] : [[null, f.options]];
        var sel = el('select');
        var found = false;
        groups.forEach(function (g) {
          if (!g[1].length) return;
          var parent = g[0] ? sel.appendChild(el('optgroup', { label: g[0] })) : sel;
          g[1].forEach(function (o) {
            var op = el('option', { value: o[0], text: o[1] });
            if (String(o[0]) === String(val === undefined ? '' : val)) { op.selected = true; found = true; }
            parent.appendChild(op);
          });
        });
        if (!found && val !== undefined && val !== '') { var op2 = el('option', { value: val, text: String(val) }); op2.selected = true; sel.appendChild(op2); }
        sel.addEventListener('change', function () {
          var v = sel.value;
          if (f.kind === 'font' && v.indexOf(LIB_FONT) === 0) {
            // a library font: add it to the theme fonts, then use its family name
            var family = addThemeFont(v.slice(LIB_FONT.length));
            set(family, true); done(); renderProps();
            toast(t('« {font} » ajoutée aux polices du thème', { font: family }), 3000);
            return;
          }
          if (f.numeric) v = +v;
          if (f.kind === 'sensor' && S.SENSOR_RANGE[v] && 'min' in (e || {})) { e.min = S.SENSOR_RANGE[v][0]; e.max = S.SENSOR_RANGE[v][1]; }
          if (f.target === 'bg' && f.key === 'type' && v === 'color') delete obj.src;
          set(v === '' ? undefined : v);
          done();
          if (f.kind === 'sensor' || f.target === 'bg' || f.key === 'slot') renderProps();
        });
        wrap.append(labelEl, sel); break;
      }
      case 'file': {
        var fs = el('select');
        fs.appendChild(el('option', { value: '', text: t('(aucun)') }));
        var okType = function (n) { return !FONT_RE.test(n) && (!f.accept || f.accept.indexOf('video') >= 0 || !/\.(mp4|webm)$/i.test(n)); };
        var g0 = el('optgroup', { label: t('Bibliothèque commune (tous les thèmes)') });
        state.shared.filter(function (m) { return okType(m.name); })
          .forEach(function (m) { g0.appendChild(el('option', { value: SHARED + m.name, text: m.name })); });
        if (g0.children.length) fs.appendChild(g0);
        var g1 = el('optgroup', { label: t('Fichiers de ce thème') });
        state.files.filter(okType).forEach(function (n) { g1.appendChild(el('option', { value: n, text: n })); });
        if (g1.children.length) fs.appendChild(g1);
        var g2 = el('optgroup', { label: t('Médias L-Connect') });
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
        var up = el('button', { text: t('Importer…'), title: t('Ajouter un fichier à la bibliothèque commune (utilisable par tous les thèmes)'), onclick: function () { uploadFile(f.accept, onPick); } });
        wrap.append(labelEl, el('div', { class: 'row' }, [fs, up]));
        if (cur && needsConversion(cur)) {
          wrap.appendChild(el('div', { class: 'hint warn' }, [
            t('⚠ Vidéo MP4 : l’écran ne sait pas la lire (il reste noir).') + ' ',
            el('button', { text: t('Convertir en WebM'), onclick: function () {
              convertExisting(cur).then(onPick).catch(function (e) { toast(t('Conversion impossible : {msg}', { msg: e.message }), 5000); });
            } })]));
        }
        break;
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
    closePalette();
    var box = $('props'), title = $('propsTitle');
    box.innerHTML = ''; title.innerHTML = '';
    if (!state.theme) return;
    var rule = selectedRule();
    if (rule) { renderRuleEditor(rule, box, title); return; }
    var e = selected();
    if (!e) {
      title.append(t('Thème'), el('small', { text: state.dir }));
      renderGroups(slotAwareGroups(), null);
      var clash = slotUsers(state.theme.slot);
      if (clash.length) {
        var themeGroup = box.querySelector('.group .fields');
        if (themeGroup) themeGroup.appendChild(el('div', { class: 'hint warn', text: t('⚠ L’emplacement {slot} est aussi choisi par « {themes} ». À l’installation, seul le premier dossier par ordre alphabétique le garde : choisis un autre emplacement pour l’un des deux.',
          { slot: state.theme.slot, themes: clash.join(' », « ') }) }));
      }
      box.appendChild(fontsGroup());
      if (state.files.length) box.appendChild(themeFilesGroup());
      box.appendChild(bindingsGroup(targetObj({ target: 'bg' }), bindableProps('@background'),
        t('Liaisons du fond'), t('Ex. : la teinte de la vidéo suit la température du CPU.')));
      box.appendChild(el('div', { class: 'hint', text: t('Clique sur un élément de l\'écran pour le modifier. Glisser = déplacer, poignées = redimensionner (Maj = garder les proportions), flèches = 1 px (Maj = 10 px).') }));
      return;
    }
    var tt = S.TYPES[e.type];
    title.append(elementName(e), el('small', { text: tt ? tt.label : e.type }));
    renderGroups([{ title: t('Calque'), fields: [{ key: 'name', label: t('Nom du calque'), kind: 'text', placeholder: elementName(Object.assign({}, e, { name: undefined })) }] }]
      .concat(tt ? tt.groups : []), e);
    box.appendChild(bindingsGroup(e, bindableProps(e.id), t('Liaisons capteur'),
      t('Une propriété suit un capteur en continu. Ex. : l\'opacité passe de 0,2 à 1 quand la charge GPU monte.')));
    var used = (state.theme.rules || []).filter(function (r) { return (r.actions || []).some(function (a) { return a.target === e.id; }); });
    if (used.length) {
      var lst = el('div', { class: 'fields' });
      used.forEach(function (r) { lst.appendChild(el('button', { class: 'linkbtn', text: '⚡ ' + (r.name || t('Règle')), onclick: function () { selectRule(r.id); } })); });
      box.appendChild(el('div', { class: 'group' }, [el('h3', { text: t('Règles qui modifient ce calque') }), lst]));
    }
  }

  // ---------------------------------------------------------------- dynamic rules
  // theme.rules: when the conditions hold (with hysteresis), the actions override element / background properties.
  var OPS = [['>=', '≥'], ['>', '>'], ['<=', '≤'], ['<', '<']];
  var COMMON_PROPS = [
    { key: 'hidden', label: t('Masqué'), kind: 'check' },
    { key: 'blink', label: t('Clignote'), kind: 'check' },
    { key: 'blinkSpeed', label: t('Période du clignotement (s)'), kind: 'number', step: 0.1, def: 0.8 }];
  var BG_TARGET = '@background';

  function selectedRule() {
    if (!state.theme || !state.selRule) return null;
    return (state.theme.rules || []).find(function (r) { return r.id === state.selRule; }) || null;
  }
  function findEl(id) { return state.theme.elements.find(function (e) { return e.id === id; }) || null; }
  function sensorLabel(k) { return (S.SENSORS.find(function (s) { return s[0] === k; }) || [k, k])[1]; }

  // Properties a rule can change on a target, from the editor schema
  function propCatalog(target) {
    var out = [], seen = {};
    function add(f, key, group) {
      if (seen[key] || f.kind === 'zones' || f.kind === 'colors') return;
      seen[key] = 1;
      var c = Object.assign({}, f, { key: key, group: group });
      delete c.target; delete c.showIf; delete c.half;
      out.push(c);
    }
    if (target === BG_TARGET) {
      S.BACKGROUND.forEach(function (g) { g.fields.forEach(function (f) {
        if (f.target === 'bg') add(f, f.key, g.title);
        else if (f.target === 'filter') add(f, 'filter.' + f.key, g.title);
      }); });
      return out;
    }
    var e = findEl(target), tt = e && S.TYPES[e.type];
    if (!tt) return out;
    tt.groups.forEach(function (g) { g.fields.forEach(function (f) { add(f, f.key, g.title); }); });
    COMMON_PROPS.forEach(function (f) { if (e.type !== 'indicator' || f.key === 'hidden') add(f, f.key, t('Effets')); });
    return out;
  }
  function bindableProps(target) {
    return propCatalog(target).filter(function (f) { return (f.kind === 'number' || f.kind === 'range' || f.kind === 'color') && f.key !== 'blinkSpeed'; });
  }
  function baseValue(target, key, f) {
    var o = target === BG_TARGET ? (state.theme.background || {}) : findEl(target) || {};
    var parts = key.split('.');
    for (var i = 0; i < parts.length && o !== undefined && o !== null; i++) o = o[parts[i]];
    if (o === undefined || o === null) o = f ? f.def : undefined;
    if (o === undefined && f && f.kind === 'check') o = false;
    return o === undefined ? undefined : clone(o);
  }
  function targetOptions() {
    return [[BG_TARGET, t('🖼 Fond')]].concat(state.theme.elements.slice().reverse().map(function (e) {
      return [e.id, ((S.TYPES[e.type] || {}).icon || '') + ' ' + elementName(e)];
    }));
  }
  function mkSelect(options, value, onchange, cls) {
    var sel = el('select', { class: cls });
    var found = false;
    options.forEach(function (o) {
      var op = el('option', { value: o[0], text: o[1] });
      if (String(o[0]) === String(value)) { op.selected = true; found = true; }
      sel.appendChild(op);
    });
    if (!found && value !== undefined) { var x = el('option', { value: value, text: value + ' (introuvable)' }); x.selected = true; sel.appendChild(x); }
    sel.addEventListener('change', function () { onchange(sel.value); });
    return sel;
  }
  function mkNumber(value, oninput, ph) {
    var n = el('input', { type: 'number', value: value === undefined ? '' : value, step: 'any', placeholder: ph || '' });
    n.addEventListener('input', function () { oninput(n.value === '' ? undefined : +n.value); refresh(); });
    n.addEventListener('change', commit);
    return n;
  }
  function uniqueRuleId() {
    var ids = {}, n = 1;
    (state.theme.rules || []).forEach(function (r) { ids[r.id] = 1; });
    while (ids['rule' + n]) n++;
    return 'rule' + n;
  }
  function addRule() {
    var rules = state.theme.rules || (state.theme.rules = []);
    var id = uniqueRuleId();
    var first = state.theme.elements[state.theme.elements.length - 1];
    var r = { id: id, name: t('Alerte {n}', { n: rules.length + 1 }), match: 'all', hysteresis: 2,
      when: [{ sensor: 'CPUTemperature', op: '>=', value: 85 }], actions: [] };
    if (first) r.actions.push(newAction(first.id));
    rules.push(r);
    selectRule(id); refresh(); commit();
  }
  function newAction(target) {
    var cat = propCatalog(target);
    var pref = ['color', 'needleColor', 'pointerColor', 'onColor', 'faceBorder', 'borderColor', 'filter.hue'];
    var f = cat.find(function (c) { return pref.indexOf(c.key) >= 0; }) || cat[0];
    var a = { target: target, prop: f ? f.key : 'opacity' };
    a.value = f && f.kind === 'color' ? '#ff3b3b' : f && f.key === 'filter.hue' ? 300 : baseValue(target, a.prop, f);
    return a;
  }
  function deleteRule(id) {
    var rules = state.theme.rules || [];
    var i = rules.findIndex(function (r) { return r.id === id; });
    if (i < 0 || !confirm(t('Supprimer la règle « {name} » ?', { name: rules[i].name || id }))) return;
    rules.splice(i, 1);
    if (!rules.length) delete state.theme.rules;
    delete state.forced[id];
    if (state.inst) state.inst.setForcedRules(state.forced);
    state.selRule = null; refresh(); renderProps(); commit();
  }
  function selectRule(id) {
    state.selRule = id; state.sel = null;
    renderLayers(); renderRules(); renderProps(); renderOverlay();
  }
  function toggleForce(id) {
    if (state.forced[id]) delete state.forced[id]; else state.forced[id] = true;
    if (state.inst) state.inst.setForcedRules(state.forced);
    renderRules(); renderOverlay();
    if (state.selRule === id) renderProps();
  }
  function renderRules() {
    var box = $('rules');
    if (!box) return;
    box.innerHTML = '';
    if (!state.theme) return;
    var rules = state.theme.rules || [];
    if (!rules.length) { box.appendChild(el('div', { class: 'empty', text: t('Aucune règle. Une règle change l\'apparence quand un capteur passe un seuil.') })); return; }
    rules.forEach(function (r) {
      var forced = !!state.forced[r.id];
      var row = el('div', { class: 'layer rule' + (state.selRule === r.id ? ' sel' : '') + (r.enabled === false ? ' hidden' : ''),
        onclick: function () { selectRule(r.id); } }, [
        el('span', { class: 'dot', title: t('Voyant : allumé quand les capteurs déclenchent la règle') }),
        el('span', { class: 'nm', text: r.name || r.id }),
        el('button', { class: 'test' + (forced ? ' on' : ''), text: t('Tester'), title: t('Forcer la règle dans l\'aperçu (n\'est pas enregistré)'),
          onclick: function (ev) { ev.stopPropagation(); toggleForce(r.id); } })]);
      row.dataset.rule = r.id;
      box.appendChild(row);
    });
    updateRuleDots();
  }
  function updateRuleDots() {
    var box = $('rules');
    if (!box || !state.inst) return;
    var st = state.inst.ruleStates();
    box.querySelectorAll('.rule').forEach(function (row) { row.querySelector('.dot').classList.toggle('on', !!st[row.dataset.rule]); });
  }

  function renderRuleEditor(r, box, title) {
    title.append('⚡ ' + (r.name || r.id), el('small', { text: t('règle dynamique') }));
    var g = function (title, kids, hint) {
      var f = el('div', { class: 'fields' }, kids);
      if (hint) f.appendChild(el('div', { class: 'hint', text: hint }));
      box.appendChild(el('div', { class: 'group' }, [el('h3', { text: title }), f]));
    };
    var nameF = fieldEl({ key: 'name', label: t('Nom'), kind: 'text' }, r);
    nameF.querySelector('input').addEventListener('change', function () { renderProps(); });
    g(t('Règle'), [nameF, fieldEl({ key: 'enabled', label: t('Activée'), kind: 'check', def: true }, r),
      el('div', { class: 'row' }, [
        el('button', { class: 'test' + (state.forced[r.id] ? ' on' : ''), text: state.forced[r.id] ? t('Test en cours (cliquer pour arrêter)') : t('Tester dans l\'aperçu'),
          onclick: function () { toggleForce(r.id); } }),
        el('button', { text: t('Supprimer'), onclick: function () { deleteRule(r.id); } })])]);

    // conditions
    var when = r.when || (r.when = []);
    var ck = [];
    if (when.length > 1) {
      ck.push(el('div', { class: 'field' }, [el('label', { text: t('Déclencher quand') }),
        mkSelect([['all', t('toutes les conditions sont vraies')], ['any', t('au moins une condition est vraie')]], r.match || 'all',
          function (v) { r.match = v; refresh(); commit(); })]));
    }
    when.forEach(function (c, i) {
      var unit = (SIM[c.sensor] || {}).unit || '';
      ck.push(el('div', { class: 'action' }, [
        el('div', { class: 'row' }, [
          mkSelect(S.SENSORS, c.sensor, function (v) { c.sensor = v; refresh(); commit(); renderProps(); }),
          el('button', { class: 'clear', text: '✕', title: t('Retirer la condition'), onclick: function () { when.splice(i, 1); refresh(); commit(); renderProps(); } })]),
        el('div', { class: 'row cond' }, [
          mkSelect(OPS, c.op || '>=', function (v) { c.op = v; refresh(); commit(); }, 'op'),
          mkNumber(c.value, function (v) { c.value = v; }),
          el('span', { class: 'arrow', text: unit })])]));
    });
    ck.push(el('button', { text: t('+ condition'), onclick: function () {
      var last = when[when.length - 1];
      when.push(last ? clone(last) : { sensor: 'CPUTemperature', op: '>=', value: 85 });
      refresh(); commit(); renderProps();
    } }));
    var hy = el('div', { class: 'field half' }, [el('label', { text: t('Hystérésis') }), mkNumber(r.hysteresis, function (v) { r.hysteresis = v; }, '0')]);
    ck.push(hy);
    g(t('Condition'), ck, t('Hystérésis : une fois active, la règle reste active jusqu\'à ce que la valeur repasse le seuil de cette marge (ex. allumée à 85, éteinte sous 83). Évite le clignotement autour du seuil.'));

    // actions
    var acts = r.actions || (r.actions = []);
    var ak = [];
    acts.forEach(function (a, i) {
      var cat = propCatalog(a.target);
      var f = cat.find(function (c) { return c.key === a.prop; });
      var groups = {};
      cat.forEach(function (c) { (groups[c.group] = groups[c.group] || []).push(c); });
      var propSel = el('select');
      Object.keys(groups).forEach(function (gn) {
        var og = el('optgroup', { label: gn });
        groups[gn].forEach(function (c) { og.appendChild(el('option', { value: c.key, text: c.label })); });
        propSel.appendChild(og);
      });
      if (!f && a.prop) propSel.appendChild(el('option', { value: a.prop, text: a.prop }));
      propSel.value = a.prop;
      propSel.addEventListener('change', function () {
        a.prop = propSel.value;
        var nf = cat.find(function (c) { return c.key === a.prop; });
        a.value = baseValue(a.target, a.prop, nf);
        refresh(); commit(); renderProps();
      });
      var head = el('div', { class: 'row' }, [
        mkSelect(targetOptions(), a.target, function (v) { acts[i] = newAction(v); refresh(); commit(); renderProps(); }),
        el('button', { class: 'clear', text: '✕', title: t('Retirer l\'action'), onclick: function () { acts.splice(i, 1); refresh(); commit(); renderProps(); } })]);
      var card = el('div', { class: 'action' }, [head, el('div', { class: 'row' }, [el('span', { class: 'arrow', text: '→' }), propSel])]);
      if (f) {
        var vf = Object.assign({}, f, { key: 'value', label: f.kind === 'check' ? t('Oui') : t('devient'), explicit: true });
        if (vf.kind === 'number') vf.optional = false;
        card.appendChild(fieldEl(vf, a));
      }
      ak.push(card);
    });
    ak.push(el('button', { text: t('+ action'), onclick: function () {
      var last = acts[acts.length - 1];
      var tgt = last ? last.target : (state.theme.elements.length ? state.theme.elements[state.theme.elements.length - 1].id : BG_TARGET);
      acts.push(newAction(tgt)); refresh(); commit(); renderProps();
    } }));
    g(t('Quand la règle est active'), ak, t('Les propriétés choisies remplacent les valeurs normales tant que la règle est active. Si plusieurs règles changent la même propriété, la dernière de la liste l\'emporte.'));
  }

  // Continuous bindings: [{ prop, sensor, in: [min, max], out: [from, to] }]
  function bindingsGroup(owner, catalog, titleText, hintText) {
    var list = owner.bindings || [];
    var fields = el('div', { class: 'fields' });
    var save = function (structural) {
      if (list.length) owner.bindings = list; else delete owner.bindings;
      refresh();
      if (structural) { commit(); renderProps(); }
    };
    list.forEach(function (b, i) {
      var f = catalog.find(function (c) { return c.key === b.prop; });
      var isColor = f && f.kind === 'color';
      var card = el('div', { class: 'action' });
      card.appendChild(el('div', { class: 'row' }, [
        mkSelect(catalog.map(function (c) { return [c.key, c.label]; }), b.prop, function (v) {
          var nf = catalog.find(function (c) { return c.key === v; });
          b.prop = v; b.out = defaultOut(owner, nf); save(true);
        }),
        el('button', { class: 'clear', text: '✕', title: t('Retirer la liaison'), onclick: function () { list.splice(i, 1); save(true); } })]));
      card.appendChild(el('div', { class: 'row' }, [el('span', { class: 'arrow', text: t('suit') }),
        mkSelect(S.SENSORS, b.sensor, function (v) { b.sensor = v; b['in'] = (S.SENSOR_RANGE[v] || [0, 100]).slice(); save(true); })]));
      var inn = b['in'] || (b['in'] = [0, 100]);
      card.appendChild(el('div', { class: 'row' }, [el('span', { class: 'arrow', text: t('de') }),
        mkNumber(inn[0], function (v) { inn[0] = v === undefined ? 0 : v; }), el('span', { class: 'arrow', text: t('à') }),
        mkNumber(inn[1], function (v) { inn[1] = v === undefined ? 100 : v; })]));
      var out = b.out || (b.out = defaultOut(owner, f));
      var outEl = function (k) {
        if (isColor) {
          var ci = colorInput(out[k], function (v) { out[k] = v; refresh(); }, commit);
          return el('div', { class: 'row grow' }, [ci.pick, ci.txt]);
        }
        return mkNumber(out[k], function (v) { out[k] = v === undefined ? 0 : v; });
      };
      card.appendChild(el('div', { class: 'row' }, [el('span', { class: 'arrow', text: '→' }), outEl(0), el('span', { class: 'arrow', text: t('à') }), outEl(1)]));
      fields.appendChild(card);
    });
    fields.appendChild(el('button', { text: t('+ liaison'), disabled: catalog.length ? undefined : 'disabled', onclick: function () {
      var f = catalog.find(function (c) { return c.key === 'opacity'; }) || catalog.find(function (c) { return c.key === 'filter.hue'; }) || catalog[0];
      var sensor = owner.sensor || 'CPUTemperature';
      list.push({ prop: f.key, sensor: sensor, 'in': (S.SENSOR_RANGE[sensor] || [0, 100]).slice(), out: defaultOut(owner, f) });
      save(true);
    } }));
    if (hintText) fields.appendChild(el('div', { class: 'hint', text: hintText }));
    return el('div', { class: 'group' }, [el('h3', { text: titleText }), fields]);
  }
  function defaultOut(owner, f) {
    if (!f) return [0, 1];
    if (f.kind === 'color') return ['#36c5ff', '#ff3b3b'];
    if (f.key === 'opacity') return [0.2, 1];
    if (f.key === 'filter.hue') return [0, 300];
    if (f.min !== undefined && f.max !== undefined) return [f.min, f.max];
    var parts = f.key.split('.'), o = owner;
    for (var i = 0; i < parts.length && o; i++) o = o[parts[i]];
    var base = typeof o === 'number' ? o : (typeof f.def === 'number' ? f.def : 0);
    return [base, base + (f.key === 'rotate' ? 360 : 50)];
  }

  // Slots: show which other theme already uses each Style Express slot
  function slotUsers(slot) {
    if (!slot) return [];
    return state.themeList.filter(function (tt) { return tt.dir !== state.dir && tt.slot === slot; })
      .map(function (tt) { return tt.name || tt.dir; });
  }
  function slotAwareGroups() {
    return S.BACKGROUND.map(function (g) {
      if (!g.fields.some(function (f) { return f.key === 'slot'; })) return g;
      return Object.assign({}, g, { fields: g.fields.map(function (f) {
        if (f.key !== 'slot') return f;
        return Object.assign({}, f, { options: f.options.map(function (o) {
          var u = slotUsers(o[0]);
          return [o[0], o[1] + (u.length ? t('  — utilisé par {themes}', { themes: u.join(', ') }) : '')];
        }) });
      }) });
    });
  }

  // ---------------------------------------------------------------- theme fonts
  // theme.fonts: [{ family, src }]: font files of the theme folder, usable in every "Police" field
  var FONT_RE = /\.(ttf|otf|woff2?)$/i;
  function themeFonts() {
    return ((state.theme && state.theme.fonts) || []).map(function (f) { return f.family; }).filter(Boolean);
  }
  function fontFamilyFrom(file) {
    var base = file.replace(FONT_RE, '').replace(/[-_]+(regular|normal|book)$/i, '').replace(/[-_]+/g, ' ').trim() || t('Police');
    var used = themeFonts().concat(state.fonts), name = base, n = 2;
    while (used.indexOf(name) >= 0) name = base + ' ' + n++;
    return name;
  }
  // adds a font file to theme.fonts (once) and returns its family name
  function addThemeFont(src) {
    var fonts = state.theme.fonts || (state.theme.fonts = []);
    var cur = fonts.find(function (x) { return x.src === src; });
    if (cur) return cur.family;
    var family = fontFamilyFrom(src.replace(SHARED, ''));
    fonts.push({ family: family, src: src });
    return family;
  }
  // shared-library fonts not yet in the theme
  function libraryFontsOutsideTheme() {
    var fonts = (state.theme && state.theme.fonts) || [];
    return state.shared.filter(function (m) { return FONT_RE.test(m.name) && !fonts.some(function (x) { return x.src === SHARED + m.name; }); });
  }
  var LIB_FONT = '\u0001lib:';  // value prefix of a library font in a "Police" list (added to the theme when picked)
  // rename the family everywhere it is used (elements and rule actions)
  function renameFontUses(from, to) {
    state.theme.elements.forEach(function (e) { if (e.font === from) { if (to) e.font = to; else delete e.font; } });
    (state.theme.rules || []).forEach(function (r) {
      (r.actions || []).forEach(function (a) { if (a.prop === 'font' && a.value === from) a.value = to; });
    });
  }
  function fontsGroup() {
    var fonts = state.theme.fonts || [];
    var fields = el('div', { class: 'fields' });
    var save = function () { if (fonts.length) state.theme.fonts = fonts; else delete state.theme.fonts; rebuild(); commit(); };
    fonts.forEach(function (f, i) {
      var name = el('input', { type: 'text', value: f.family || '', title: t('Nom de la police (celui des champs « Police »)') });
      name.addEventListener('change', function () {
        var v = name.value.trim().replace(/["\\]/g, '');
        if (!v || v === f.family) { name.value = f.family; return; }
        if (themeFonts().indexOf(v) >= 0) { toast(t('Une police du thème porte déjà ce nom'), 3000); name.value = f.family; return; }
        renameFontUses(f.family, v); f.family = v; save();
      });
      var sample = el('div', { class: 'font-sample', text: 'Abc 0123 °C' });
      sample.style.fontFamily = '"' + (f.family || '') + '", sans-serif';
      var uses = state.theme.elements.filter(function (e) { return e.font === f.family; }).length;
      fields.appendChild(el('div', { class: 'action' }, [
        el('div', { class: 'row' }, [name, el('button', { text: '✕', title: t('Retirer la police du thème (le fichier reste dans le dossier)'), onclick: function () {
          if (uses && !confirm(tn(uses, '« {font} » est utilisée par {n} élément, qui reprendra la police par défaut. Retirer ?', '« {font} » est utilisée par {n} éléments, qui reprendront la police par défaut. Retirer ?', { font: f.family }))) return;
          renameFontUses(f.family, undefined); fonts.splice(i, 1); save();
        } })]),
        sample,
        el('div', { class: 'hint', text: (f.src.indexOf(SHARED) === 0 ? t('{file} (bibliothèque commune)', { file: f.src.slice(SHARED.length) }) : f.src) +
          (uses ? tn(uses, ' · utilisée par {n} élément', ' · utilisée par {n} éléments') : t(' · pas encore utilisée')) })]));
    });
    var addFont = function (src) {
      if (fonts.some(function (x) { return x.src === src; })) { rebuild(); toast(t('Cette police est déjà dans le thème')); return; }
      addThemeFont(src); fonts = state.theme.fonts; save();
    };
    var libFonts = libraryFontsOutsideTheme();
    if (libFonts.length) {
      var pickLib = el('select');
      pickLib.appendChild(el('option', { value: '', text: t('+ Ajouter une police de la bibliothèque…') }));
      libFonts.forEach(function (m) { pickLib.appendChild(el('option', { value: SHARED + m.name, text: m.name })); });
      pickLib.addEventListener('change', function () { if (pickLib.value) addFont(pickLib.value); });
      fields.appendChild(pickLib);
    }
    fields.appendChild(el('button', { text: t('+ Importer une police…'), title: t('.ttf, .otf, .woff ou .woff2'), onclick: function () {
      uploadFile('.ttf,.otf,.woff,.woff2', function (src) {
        if (!src || !FONT_RE.test(src)) { toast(t('Ce n’est pas un fichier de police (.ttf, .otf, .woff, .woff2)'), 4000); return; }
        addFont(src);
      });
    } }));
    if (!fonts.length) fields.appendChild(el('div', { class: 'hint', text: t('Ajoute tes propres polices (.ttf, .otf, .woff…) : elles vont dans la bibliothèque commune, réutilisables par tous tes thèmes, et apparaissent dans les champs « Police » des éléments.') }));
    return el('div', { class: 'group' }, [el('h3', { text: t('Polices du thème') }), fields]);
  }

  // ---------------------------------------------------------------- files of the theme folder -> shared library
  function fileUses(name) {
    var n = 0, needle = JSON.stringify(name);
    var text = JSON.stringify(state.theme);
    for (var i = text.indexOf(needle); i >= 0; i = text.indexOf(needle, i + 1)) n++;
    return n;
  }
  function shareFiles(names) {
    if (!names.length) return;
    var msg = names.length === 1 ? t('« {file} »', { file: names[0] }) : t('{n} fichiers', { n: names.length });
    if (!confirm(t('Déplacer {what} dans la bibliothèque commune ?', { what: msg }) + '\n\n' + t('Tous tes thèmes pourront les utiliser. Ce thème est mis à jour et enregistré, les originaux vont dans le dossier .trash de la bibliothèque. L’historique Annuler de ce thème est remis à zéro.'))) return;
    $('status').textContent = t('Déplacement vers la bibliothèque commune…');
    api('POST', '/api/themes/' + state.dir + '/share', { files: names, theme: state.theme }).then(function (res) {
      state.theme = res.theme; state.files = res.files;
      state.undo = []; state.redo = []; lastSnap = snapshot();
      return loadShared().then(function () {
        rebuild(); setDirty(false); refreshScreenStatus();
        var renamed = res.moved.filter(function (m) { return m.to !== m.from; }).map(function (m) { return m.from + ' → ' + m.to; });
        toast(tn(res.moved.length, '{n} fichier dans la bibliothèque commune', '{n} fichiers dans la bibliothèque commune') + (renamed.length ? t(' (renommés : {list})', { list: renamed.join(', ') }) : ''), 4500);
      });
    }).catch(function (e) { toast(t('Déplacement impossible : {msg}', { msg: e.message }), 4000); setDirty(state.dirty); });
  }
  function themeFilesGroup() {
    var fields = el('div', { class: 'fields' });
    state.files.forEach(function (n) {
      var uses = fileUses(n);
      fields.appendChild(el('div', { class: 'row file-row' }, [
        el('span', { class: 'file-name', text: n, title: n + (uses ? tn(uses, ' · utilisé {n} fois', ' · utilisé {n} fois') : t(' · pas utilisé')) }),
        el('button', { text: t('→ Commun'), title: t('Déplacer dans la bibliothèque commune (utilisable par tous les thèmes)'), onclick: function () { shareFiles([n]); } })]));
    });
    if (state.files.length > 1) fields.appendChild(el('button', { text: t('Tout déplacer dans la bibliothèque commune'), onclick: function () { shareFiles(state.files.slice()); } }));
    fields.appendChild(el('div', { class: 'hint', text: t('Fichiers rangés dans le dossier de ce thème seulement. Déplace-les dans la bibliothèque commune pour les réutiliser dans tes autres thèmes.') }));
    return el('div', { class: 'group' }, [el('h3', { text: t('Fichiers de ce thème') }), fields]);
  }

  // ---------------------------------------------------------------- files
  // Imported files go to the shared media folder ("@shared/<name>"), usable by every theme.
  // Files already in a theme folder (older themes, imported .zip) keep working.
  var SHARED = '@shared/';
  function loadShared() {
    return api('GET', '/api/media').then(function (list) { state.shared = list; }).catch(function () {});
  }
  // ---------------------------------------------------------------- video conversion
  // L-Connect's browser (CefSharp without proprietary codecs) cannot decode H.264: MP4 / MOV videos stay black
  // on the screen. The editor's browser can play them, so it re-encodes them to WebM (VP9) in real time.
  function needsConversion(name, type) {
    return /\.(mp4|m4v|mov|mkv|avi)$/i.test(name || '') || (/^video\//.test(type || '') && !/webm/.test(type || ''));
  }
  // MediaRecorder writes WebM without a duration: the video then never loops (it stops on its last frame).
  // Adds Segment > Info > Duration (milliseconds, TimecodeScale 1 ms) to the file.
  function fixWebmDuration(buffer, ms) {
    var b = new Uint8Array(buffer);
    function idAt(p) { var f = b[p], n = f & 0x80 ? 1 : f & 0x40 ? 2 : f & 0x20 ? 3 : 4, v = 0; for (var i = 0; i < n; i++) v = v * 256 + b[p + i]; return { n: n, v: v }; }
    function sizeAt(p) {
      var f = b[p], n = 1, m = 0x80;
      while (n <= 8 && !(f & m)) { m >>= 1; n++; }
      var v = f & (m - 1);
      for (var i = 1; i < n; i++) v = v * 256 + b[p + i];
      return { n: n, v: v, unknown: v === Math.pow(2, 7 * n) - 1 };
    }
    function size8(v) { var o = new Uint8Array(8); o[0] = 1; for (var i = 7; i >= 1; i--) { o[i] = v % 256; v = Math.floor(v / 256); } return o; }
    var p = 0, id = idAt(p), sz = sizeAt(p + id.n);
    if (id.v !== 0x1A45DFA3) return buffer;                      // not EBML
    p += id.n + sz.n + sz.v;
    id = idAt(p); var seg = sizeAt(p + id.n);
    if (id.v !== 0x18538067) return buffer;                      // no Segment
    var segSizePos = p + id.n, q = segSizePos + seg.n, end = seg.unknown ? b.length : Math.min(b.length, q + seg.v);
    while (q < end) {
      var cid = idAt(q), cs = sizeAt(q + cid.n), data = q + cid.n + cs.n;
      if (cid.v === 0x1549A966) {                               // Info
        for (var r = data; r < data + cs.v;) {
          var iid = idAt(r), is = sizeAt(r + iid.n);
          if (iid.v === 0x4489) return buffer;                  // already has a duration
          r += iid.n + is.n + is.v;
        }
        var dur = new Uint8Array(11); dur[0] = 0x44; dur[1] = 0x89; dur[2] = 0x88;
        new DataView(dur.buffer).setFloat64(3, ms, false);
        var head = new Uint8Array(4 + 8); head.set(b.subarray(q, q + cid.n)); head.set(size8(cs.v + 11), cid.n);
        head = head.subarray(0, cid.n + 8);
        var out = [b.subarray(0, q), head, b.subarray(data, data + cs.v), dur, b.subarray(data + cs.v)];
        if (!seg.unknown) {                                      // known Segment size: grow it
          var delta = head.length + 11 - (cid.n + cs.n), ns = seg.v + delta, enc = new Uint8Array(seg.n);
          enc[0] = (0x80 >> (seg.n - 1)) | Math.floor(ns / Math.pow(256, seg.n - 1));
          for (var k = seg.n - 1, tt = ns; k >= 1; k--) { enc[k] = tt % 256; tt = Math.floor(tt / 256); }
          out[0] = new Uint8Array(b.subarray(0, q)); out[0].set(enc, segSizePos);
        }
        return new Blob(out, { type: 'video/webm' });
      }
      if (cs.unknown) break;
      q = data + cs.v;
    }
    return buffer;
  }
  function convertToWebm(source, label) {
    return new Promise(function (resolve, reject) {
      if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) { reject(new Error(t('navigateur sans MediaRecorder'))); return; }
      var mime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find(function (m) { return MediaRecorder.isTypeSupported(m); });
      if (!mime) { reject(new Error(t('le navigateur ne sait pas encoder en WebM'))); return; }
      var url = typeof source === 'string' ? source : URL.createObjectURL(source);
      var v = document.createElement('video');
      v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
      var cancelled = false, rec = null;
      var bar = el('div', { class: 'convert-bar' }), txt = el('div', { text: t('Conversion de {file} en WebM pour l’écran…', { file: label }) });
      var dlg = el('div', { class: 'modal convert-dlg' }, [el('div', { class: 'modal-box' }, [
        el('h3', { text: t('Conversion vidéo') }),
        el('p', { class: 'hint', text: t('L-Connect ne sait pas lire les vidéos MP4 (H.264) : l’éditeur la convertit en WebM. Ça prend la durée de la vidéo, garde cet onglet au premier plan.') }),
        txt, el('div', { class: 'convert-track' }, [bar]),
        el('div', { class: 'row', style: 'justify-content:flex-end;margin-top:10px' }, [el('button', { text: t('Annuler'), onclick: function () {
          cancelled = true; try { if (rec && rec.state !== 'inactive') rec.stop(); } catch (e) { /* ignore */ }
          finish(); reject(new Error(t('conversion annulée')));
        } })])])]);
      document.body.appendChild(dlg);
      function finish() { v.pause(); dlg.remove(); if (typeof source !== 'string') URL.revokeObjectURL(url); }
      v.onerror = function () { finish(); reject(new Error(t('vidéo illisible par ce navigateur'))); };
      v.onloadedmetadata = function () {
        var k = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight));
        var cv = document.createElement('canvas');
        cv.width = Math.max(2, Math.round(v.videoWidth * k / 2) * 2); cv.height = Math.max(2, Math.round(v.videoHeight * k / 2) * 2);
        var ctx = cv.getContext('2d');
        var chunks = [];
        rec = new MediaRecorder(cv.captureStream(30), { mimeType: mime, videoBitsPerSecond: 3000000 });
        rec.ondataavailable = function (ev) { if (ev.data && ev.data.size) chunks.push(ev.data); };
        rec.onstop = function () {
          if (cancelled) return;
          var ms = v.duration * 1000;
          finish();
          new Blob(chunks, { type: 'video/webm' }).arrayBuffer().then(function (buf) {
            var fixed = isFinite(ms) && ms > 0 ? fixWebmDuration(buf, ms) : buf;
            resolve(fixed instanceof Blob ? fixed : new Blob([fixed], { type: 'video/webm' }));
          }, reject);
        };
        var draw = function () {
          if (cancelled || v.ended) return;
          ctx.drawImage(v, 0, 0, cv.width, cv.height);
          var pct = v.duration ? Math.min(100, Math.round(v.currentTime / v.duration * 100)) : 0;
          bar.style.width = pct + '%'; txt.textContent = t('Conversion de {file} en WebM… {pct} %', { file: label, pct: pct });
          if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(draw); else requestAnimationFrame(draw);
        };
        v.onended = function () { ctx.drawImage(v, 0, 0, cv.width, cv.height); setTimeout(function () { if (rec.state !== 'inactive') rec.stop(); }, 150); };
        v.play().then(function () { ctx.drawImage(v, 0, 0, cv.width, cv.height); rec.start(1000); draw(); })
          .catch(function (e) { finish(); reject(e); });
      };
    });
  }
  // Converts a video already used by the theme (theme file or shared file) and returns its new "@shared/..." path
  function convertExisting(src) {
    var base = src.replace(/^@shared\//, '').replace(/\.[^.]+$/, '');
    return fetch(resolve(src)).then(function (r) { if (!r.ok) throw new Error(t('fichier introuvable')); return r.blob(); })
      .then(function (blob) { return convertToWebm(blob, base); })
      .then(function (webm) { return api('PUT', '/api/media/' + encodeURIComponent(base + '.webm'), webm, true); })
      .then(function (res) { return loadShared().then(function () { toast(t('Vidéo convertie : {file}', { file: res.name }), 3500); return res.src; }); });
  }

  // Uploads one file to the shared library (videos converted to WebM first). Resolves with the server answer.
  function uploadOne(file) {
    var name = file.name.replace(/[^\w .()-]/g, '_');
    var body = Promise.resolve(file);
    if (needsConversion(name, file.type)) {
      name = name.replace(/\.[^.]+$/, '') + '.webm';
      body = convertToWebm(file, file.name);
    }
    return body.then(function (data) {
      $('status').textContent = t('Import de {file}…', { file: name });
      return api('PUT', '/api/media/' + encodeURIComponent(name), data, true);
    }).then(function (res) {
      setDirty(state.dirty);
      res.asked = name;
      return res;
    });
  }
  function uploadToast(res) {
    toast(res.reused ? t('{file} était déjà dans la bibliothèque commune : réutilisé', { file: res.name })
      : t('{file} ajouté à la bibliothèque commune', { file: res.name }) + (res.name !== res.asked ? t(' (un autre fichier portait déjà ce nom)') : ''), 3500);
  }
  function uploadFile(accept, cb) {
    var input = $('fileInput');
    input.accept = accept || '';
    input.multiple = false;
    input.value = '';
    input.onchange = function () {
      var file = input.files[0]; if (!file) return;
      uploadOne(file)
        .then(function (res) { return loadShared().then(function () { cb(res.src); uploadToast(res); }); })
        .catch(function (err) { toast(t('Import impossible : {msg}', { msg: err.message }), 4000); setDirty(state.dirty); });
    };
    input.click();
  }

  // ---------------------------------------------------------------- shared library manager
  var FONT_PREVIEWS = {};
  function mediaKind(n) { return FONT_RE.test(n) ? 'font' : /\.(mp4|webm)$/i.test(n) ? 'video' : 'image'; }
  function fmtSize(b) {
    return b >= 1048576 ? t('{n} Mo', { n: (b / 1048576).toLocaleString(I18N.lang, { maximumFractionDigits: 1, minimumFractionDigits: 1 }) })
      : t('{n} Ko', { n: Math.max(1, Math.round(b / 1024)) });
  }
  function themeLabel(dir) { var tt = state.themeList.find(function (x) { return x.dir === dir; }); return tt ? (tt.name || dir) : dir; }
  function openMedia() {
    $('mediaDlg').hidden = false;
    refreshThemeList().catch(function () {}).then(loadShared).then(renderMedia);
  }
  function closeMedia() {
    $('mediaDlg').hidden = true;
    renderProps();   // file lists of the properties panel
  }
  function renderMedia() {
    var list = $('mediaList');
    list.innerHTML = '';
    var q = $('mediaSearch').value.trim().toLowerCase(), f = $('mediaFilter').value;
    var items = state.shared.filter(function (m) {
      if (q && m.name.toLowerCase().indexOf(q) < 0) return false;
      if (f === 'unused') return !m.users.length;
      return f === 'all' || mediaKind(m.name) === f;
    });
    var total = state.shared.reduce(function (a, m) { return a + m.size; }, 0);
    $('mediaInfo').textContent = tn(state.shared.length, '{n} fichier, {size}', '{n} fichiers, {size}', { size: fmtSize(total) }) +
      (items.length !== state.shared.length ? tn(items.length, ' · {n} affiché', ' · {n} affichés') : '');
    if (!items.length) {
      list.appendChild(el('div', { class: 'empty', text: state.shared.length ? t('Aucun fichier ne correspond.') : t('La bibliothèque est vide : ajoute des images, vidéos ou polices.') }));
      return;
    }
    items.forEach(function (m) { list.appendChild(mediaRow(m)); });
  }
  function mediaThumb(m) {
    var url = '/media/' + encodeURIComponent(m.name) + '?v=' + (m.mtime || 0), kind = mediaKind(m.name);
    var box = el('div', { class: 'media-thumb' });
    if (kind === 'image') box.appendChild(el('img', { src: url, loading: 'lazy', alt: '' }));
    else if (kind === 'video') {
      var v = el('video', { src: url + '#t=0.5', preload: 'metadata', muted: '', playsinline: '' });
      v.muted = true; v.loop = true;
      box.addEventListener('mouseenter', function () { v.play().catch(function () {}); });
      box.addEventListener('mouseleave', function () { v.pause(); });
      box.append(v, el('span', { class: 'media-badge', text: '▶' }));
    } else {
      var fam = FONT_PREVIEWS[url];
      if (!fam && window.FontFace) {
        fam = FONT_PREVIEWS[url] = 'hs-lib-' + Object.keys(FONT_PREVIEWS).length;
        var face = new FontFace(fam, 'url("' + url + '")');
        document.fonts.add(face); face.load().catch(function () {});
      }
      var sample = el('div', { class: 'media-font', text: 'Ab1' });
      sample.style.fontFamily = '"' + fam + '", sans-serif';
      box.appendChild(sample);
    }
    return box;
  }
  function mediaRow(m) {
    var ext = (m.name.match(/\.[^.]+$/) || [''])[0], base = m.name.slice(0, m.name.length - ext.length);
    var nameEl = el('div', { class: 'media-name', text: m.name, title: m.name });
    var meta = el('div', { class: 'hint', text: { image: t('Image'), video: t('Vidéo'), font: t('Police') }[mediaKind(m.name)] + ' · ' + fmtSize(m.size) + ' · ' +
      (m.users.length ? t('utilisé par {themes}', { themes: m.users.map(themeLabel).join(', ') }) : t('pas utilisé')) });
    if (!m.users.length) meta.classList.add('unused');
    var info = el('div', { class: 'media-info' }, [nameEl, meta]);
    var startRename = function () {
      var input = el('input', { type: 'text', value: base });
      var done = false;
      var finish = function (ok) {
        if (done) return; done = true;
        var v = input.value.trim().replace(/[^\w .()-]/g, '_');
        if (!ok || !v || v === base) { renderMedia(); return; }
        renameMedia(m, v + ext);
      };
      input.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter') finish(true);
        if (ev.key === 'Escape') { ev.stopPropagation(); finish(false); }
      });
      input.addEventListener('blur', function () { finish(true); });
      info.replaceChild(el('div', { class: 'row media-rename' }, [input, el('span', { class: 'hint', text: ext })]), nameEl);
      input.focus(); input.select();
    };
    nameEl.addEventListener('dblclick', startRename);
    return el('div', { class: 'media-row' }, [mediaThumb(m), info, el('div', { class: 'media-actions' }, [
      el('button', { text: t('Renommer'), onclick: startRename }),
      el('button', { class: 'danger', text: t('Supprimer'), onclick: function () { deleteMedia(m); } })])]);
  }
  // A rename also rewrites the theme open in the editor and its undo history
  function replaceSharedInMemory(oldName, newName) {
    var a = JSON.stringify(SHARED + oldName), b = JSON.stringify(SHARED + newName);
    var swap = function (txt) { return txt && txt.split(a).join(b); };
    state.undo = state.undo.map(swap); state.redo = state.redo.map(swap); lastSnap = swap(lastSnap);
    if (state.theme) {
      var txt = JSON.stringify(state.theme);
      if (txt.indexOf(a) >= 0) { state.theme = JSON.parse(swap(txt)); rebuild(); }
    }
  }
  function renameMedia(m, to) {
    api('POST', '/api/media/' + encodeURIComponent(m.name) + '/rename', { to: to }).then(function (res) {
      replaceSharedInMemory(m.name, res.name);
      toast(t('Renommé en {file}', { file: res.name }) + (res.themes.length ? t(' (thèmes mis à jour : {themes})', { themes: res.themes.map(themeLabel).join(', ') }) : ''), 4000);
      if (res.themes.length) refreshScreenStatus();
      return loadShared();
    }).catch(function (e) { toast(t('Renommage impossible : {msg}', { msg: e.message }), 4000); }).then(renderMedia);
  }
  function deleteMedia(m) {
    var msg = m.users.length
      ? t('« {file} » est utilisé par : {themes}.', { file: m.name, themes: m.users.map(themeLabel).join(', ') }) + '\n' + t('Ces thèmes n’afficheront plus ce fichier. Supprimer quand même ?')
      : t('Supprimer « {file} » ?', { file: m.name });
    if (!confirm(msg + '\n\n' + t('Il est déplacé dans le dossier media\\.trash (récupérable à la main).'))) return;
    api('DELETE', '/api/media/' + encodeURIComponent(m.name) + (m.users.length ? '?force=1' : '')).then(function () {
      toast(t('{file} supprimé (déplacé dans .trash)', { file: m.name }), 3000);
      if (m.users.length) { rebuild(); refreshScreenStatus(); }
      return loadShared();
    }).catch(function (e) { toast(t('Suppression impossible : {msg}', { msg: e.message }), 4000); }).then(renderMedia);
  }
  function addMediaFiles() {
    var input = $('fileInput');
    input.accept = 'image/*,video/*,.ttf,.otf,.woff,.woff2';
    input.multiple = true;
    input.value = '';
    input.onchange = function () {
      var files = Array.prototype.slice.call(input.files);
      input.multiple = false;
      var added = 0;
      files.reduce(function (p, file) {
        return p.then(function () {
          return uploadOne(file).then(function (res) { added++; if (files.length === 1) uploadToast(res); })
            .catch(function (e) { toast(file.name + ' : ' + e.message, 4000); });
        });
      }, Promise.resolve()).then(function () {
        if (files.length > 1) toast(tn(added, '{n} fichier ajouté à la bibliothèque commune', '{n} fichiers ajoutés à la bibliothèque commune'), 3500);
        setDirty(state.dirty);
        return loadShared();
      }).then(renderMedia);
    };
    input.click();
  }

  // ---------------------------------------------------------------- themes
  function renderThemeList(list) {
    var sel = $('themeSel');
    if (list) {
      sel.innerHTML = '';
      list.forEach(function (tt) { sel.appendChild(el('option', { value: tt.dir, text: (tt.name || tt.dir) + (tt.slot ? '  [' + tt.slot + ']' : '') })); });
    } else if (state.theme) {
      var o = sel.querySelector('option[value="' + state.dir + '"]');
      if (o) o.textContent = (state.theme.name || state.dir) + (state.theme.slot ? '  [' + state.theme.slot + ']' : '');
    }
    sel.value = state.dir || '';
  }
  function refreshThemeList(selectDir) {
    return api('GET', '/api/themes').then(function (list) {
      state.themeList = list;
      state.dir = selectDir || state.dir;
      renderThemeList(list);
      return list;
    });
  }
  function loadTheme(dir) {
    return api('GET', '/api/themes/' + dir).then(function (res) {
      state.dir = dir; state.theme = res.theme; state.files = res.files; state.sel = null; state.selRule = null; state.forced = {};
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
      .then(function () { setDirty(false); toast(t('Thème enregistré')); return refreshThemeList(); })
      .then(function () { if (!selected() && !selectedRule()) renderProps(); refreshScreenStatus(); })
      .catch(function (err) { $('status').className = 'err'; $('status').textContent = t('Erreur : {msg}', { msg: err.message }); throw err; });
  }
  function confirmLeave() { return !state.dirty || confirm(t('Des modifications ne sont pas enregistrées. Continuer quand même ?')); }
  function createTheme(from) {
    var name = prompt(from ? t('Nom de la copie :') : t('Nom du nouveau thème :'), from ? t('{name} (copie)', { name: state.theme.name || state.dir }) : t('Mon thème'));
    if (!name) return;
    var dir = slug(name);
    api('POST', '/api/themes', { dir: dir, name: name, from: from || undefined })
      .then(function (r) { return refreshThemeList(r.dir).then(function () { return loadTheme(r.dir); }); })
      .then(function () { toast(t('Thème « {name} » créé. Choisis son emplacement dans les propriétés du thème.', { name: name }), 4000); })
      .catch(function (err) { toast(t('Création impossible : {msg}', { msg: err.message }), 4000); });
  }
  // ---------------------------------------------------------------- screen: publish / install / status
  var STATUS_TEXT = {
    ok: ['ok', t('● Écran à jour'), t('Les thèmes enregistrés sont sur l\'écran.')],
    outdated: ['outdated', t('● Modifications non publiées'), t('Clique sur « Publier sur l\'écran » (pas de droits admin, pas de redémarrage).')],
    'needs-install': ['install', t('● Installation admin requise'), t('Une installation avec les droits admin est nécessaire une fois (ancienne version installée ou dossier non modifiable). Ensuite, publier sera instantané.')],
    'install-outdated': ['install', t('● Installation à mettre à jour'), t('L\'installation dans L-Connect date d\'une version précédente de l\'outil. La publication marche encore ; clique ici pour la mettre à jour (droits admin, une fois).')],
    'not-installed': ['install', t('● Pas installé'), t('Rien n\'est installé dans L-Connect (ou une mise à jour de L-Connect a tout effacé) : la publication lancera l\'installation admin.')]
  };
  var lastScreen = null;
  function refreshScreenStatus() {
    return api('GET', '/api/screen').then(function (st) {
      lastScreen = st;
      var tt = STATUS_TEXT[st.state] || ['', st.state, ''];
      var chip = $('screenStatus');
      chip.className = 'chip ' + tt[0];
      chip.textContent = tt[1];
      chip.title = tt[2] + (st.publishedAt ? '\n' + t('Dernière publication : {date}', { date: st.publishedAt }) : '') +
        (st.installed ? '\n' + t('Installation : {version}{date} (version actuelle de l\'outil : {required})', {
          version: st.installVersion ? t('version {v}', { v: st.installVersion }) : t('non versionnée'),
          date: st.installedAt ? t(' du {date}', { date: st.installedAt }) : '', required: st.requiredInstall }) : '') + '\nL-Connect : ' + st.ga2v;
      var needsAdmin = /install/.test(st.state);
      chip.style.cursor = needsAdmin ? 'pointer' : '';
      chip.onclick = needsAdmin ? function () { adminInstall(st.state, st); } : null;
      showInstallBar(st);
      return st;
    }).catch(function () { $('screenStatus').textContent = t('● état inconnu'); });
  }
  // Banner offering to update the install when install.ps1 changed since it last ran
  var installBarDismissed = false;
  function showInstallBar(st) {
    var bar = $('installBar');
    if (st.state !== 'install-outdated' || installBarDismissed) { bar.hidden = true; return; }
    if (!bar.hidden) return;
    bar.innerHTML = '';
    bar.append(el('span', { text: t('⚠ L’installation dans L-Connect date d’une version précédente de l’outil ({installed}, version actuelle {required}). Tes publications marchent encore, mais mets-la à jour pour éviter les mauvaises surprises.',
        { installed: st.installVersion ? t('version {v}', { v: st.installVersion }) : t('non versionnée'), required: st.requiredInstall }) }),
      el('button', { text: t('Mettre à jour l’installation'), onclick: function () { adminInstall('install-outdated', st); } }),
      el('button', { text: t('Plus tard'), onclick: function () { installBarDismissed = true; bar.hidden = true; } }));
    bar.hidden = false;
  }
  function adminInstall(reason, st) {
    var why = reason === 'not-installed' ? t('Rien n\'est encore installé dans L-Connect (ou une mise à jour l\'a effacé).')
      : reason === 'install-outdated' ? t('L\'installation dans L-Connect date d\'une version précédente de l\'outil ({installed}, version actuelle {required}).', {
          installed: st && st.installVersion ? t('version {v}', { v: st.installVersion }) : t('non versionnée'), required: st ? st.requiredInstall : '?' })
      : t('La version installée sur l\'écran est ancienne ou son dossier n\'est pas modifiable.');
    if (!confirm(why + '\n\n' + t('Lancer l\'installation ? Une fenêtre va demander les droits administrateur, puis le service L-Connect redémarrera.') + '\n' +
      t('C\'est la seule fois : les publications suivantes seront instantanées, sans droits admin.'))) return Promise.resolve();
    return api('POST', '/api/install').then(function () {
      toast(t('Installation lancée : valide la demande de droits administrateur.'), 6000);
      var tries = 0;
      var poll = function () {
        refreshScreenStatus().then(function (st) {
          if (st && st.state === 'ok') { toast(t('Installation terminée : les thèmes sont sur l\'écran.'), 5000); return; }
          if (++tries < 60) setTimeout(poll, 3000);
        });
      };
      setTimeout(poll, 4000);
    });
  }
  function publishToScreen() {
    return save().then(function () { return fetch('/api/publish', { method: 'POST' }); }).then(function (r) {
      return r.json().then(function (j) {
        if (r.status === 409) return adminInstall(j.needsInstall, lastScreen);
        if (!r.ok) throw new Error(j.error ? t(j.error, j.args) : 'HTTP ' + r.status);
        (j.warnings || []).forEach(function (w) { toast('⚠ ' + (typeof w === 'string' ? t(w) : t(w.msg, w.args)), 6000); });
        var cur = state.theme && state.theme.slot;
        toast(tn(j.themes, 'Publié sur l\'écran ({n} thème)', 'Publié sur l\'écran ({n} thèmes)') +
          (cur ? t(' : sélectionne « {slot} » dans L-Connect pour voir celui-ci.', { slot: cur }) : t('. Ce thème n\'a pas d\'emplacement : choisis-en un (bouton Emplacements).')), 5000);
        return refreshScreenStatus();
      });
    }).catch(function (err) { toast(t('Publication impossible : {msg}', { msg: err.message }), 5000); });
  }

  // ---------------------------------------------------------------- slots dialog
  var slotDraft = null;
  function openSlots() {
    var go = state.dirty ? save() : Promise.resolve();
    go.then(function () { return refreshThemeList(); }).then(function (list) {
      slotDraft = {};
      S.SLOTS.filter(Boolean).forEach(function (sl) {
        var tt = list.find(function (x) { return x.slot === sl; });
        slotDraft[sl] = tt ? tt.dir : '';
      });
      renderSlotRows(list);
      $('slotsDlg').hidden = false;
    });
  }
  function renderSlotRows(list) {
    var box = $('slotRows');
    box.innerHTML = '';
    Object.keys(slotDraft).forEach(function (sl) {
      var sel = el('select');
      sel.appendChild(el('option', { value: '', text: t('— Style Express d\'origine —') }));
      list.forEach(function (tt) { if (!tt.error) sel.appendChild(el('option', { value: tt.dir, text: tt.name || tt.dir })); });
      sel.value = slotDraft[sl];
      sel.addEventListener('change', function () {
        // a theme sits in one slot only: free its previous one
        Object.keys(slotDraft).forEach(function (k) { if (k !== sl && sel.value && slotDraft[k] === sel.value) slotDraft[k] = ''; });
        slotDraft[sl] = sel.value;
        renderSlotRows(list);
      });
      box.appendChild(el('div', { class: 'slot-row' + (slotDraft[sl] ? ' used' : '') }, [el('b', { text: sl }), sel]));
    });
  }
  function applySlots(thenPublish) {
    var assign = {};
    Object.keys(slotDraft).forEach(function (k) { assign[k] = slotDraft[k] || null; });
    return api('POST', '/api/slots', { assign: assign }).then(function () {
      $('slotsDlg').hidden = true;
      // keep the theme open in sync with what was written
      var mine = Object.keys(slotDraft).find(function (k) { return slotDraft[k] === state.dir; }) || null;
      if (state.theme) {
        if (mine) state.theme.slot = mine; else state.theme.slot = null;
        if (!state.dirty) lastSnap = snapshot();
      }
      return refreshThemeList().then(function () {
        if (!selected() && !selectedRule()) renderProps();
        toast(t('Emplacements enregistrés'));
        return thenPublish ? publishToScreen() : refreshScreenStatus();
      });
    }).catch(function (err) { toast(t('Impossible : {msg}', { msg: err.message }), 4000); });
  }

  // ---------------------------------------------------------------- theme files: delete / export / import
  function deleteTheme() {
    if (!state.theme) return;
    if (!confirm(t('Supprimer le thème « {name} » ?', { name: state.theme.name || state.dir }) + '\n\n' + t('Il est déplacé dans le dossier .trash de la bibliothèque (récupérable à la main). Pense à republier pour le retirer de l\'écran.'))) return;
    var dir = state.dir;
    api('DELETE', '/api/themes/' + dir).then(function () {
      setDirty(false);
      state.dir = null;
      return refreshThemeList();
    }).then(function (list) {
      toast(t('Thème supprimé (déplacé dans le dossier .trash)'), 4000);
      if (list.length) return loadTheme(list[0].dir);
      state.theme = null; if (state.inst) { state.inst.destroy(); state.inst = null; }
      renderLayers(); renderRules(); renderProps();
    }).then(refreshScreenStatus).catch(function (err) { toast(t('Suppression impossible : {msg}', { msg: err.message }), 4000); });
  }
  function exportTheme() {
    if (!state.theme) return;
    (state.dirty ? save() : Promise.resolve()).then(function () {
      var a = el('a', { href: '/api/themes/' + encodeURIComponent(state.dir) + '/export', download: state.dir + '.zip' });
      document.body.appendChild(a); a.click(); a.remove();
    });
  }
  function importTheme() {
    if (!confirmLeave()) return;
    var input = $('fileInput');
    input.accept = '.zip,application/zip';
    input.value = '';
    input.onchange = function () {
      var file = input.files[0]; if (!file) return;
      api('POST', '/api/import?name=' + encodeURIComponent(file.name), file, true)
        .then(function (r) { return refreshThemeList(r.dir).then(function () { return loadTheme(r.dir); }).then(function () { return r; }); })
        .then(function (r) { toast(t('Thème « {name} » importé. Choisis son emplacement (bouton Emplacements).', { name: r.name }), 5000); refreshScreenStatus(); })
        .catch(function (err) { toast(t('Import impossible : {msg}', { msg: err.message }), 5000); });
    };
    input.click();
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
    if (ev.key === 'Delete' || ev.key === 'Backspace') { if (selected()) { ev.preventDefault(); deleteSel(); } else if (selectedRule()) { ev.preventDefault(); deleteRule(state.selRule); } return; }
    if (ev.key === 'Escape' && palPop) { closePalette(); return; }
    if (ev.key === 'Escape') { if (!$('slotsDlg').hidden) { $('slotsDlg').hidden = true; return; } select(null); return; }
    if (ev.key === 'F2' && selected()) { ev.preventDefault(); startRename(selected()); return; }
    var step = ev.shiftKey ? 10 : 1;
    var arrows = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (arrows[ev.key] && selected()) { ev.preventDefault(); nudge(arrows[ev.key][0], arrows[ev.key][1]); }
  }

  // ---------------------------------------------------------------- server version
  // The page is served fresh after an update, but the Python server keeps running its old code until restarted.
  var SERVER_API = 8;
  function checkServer(info) {
    if ((info && info.api || 0) >= SERVER_API) return;
    var bar = $('updateBar');
    bar.innerHTML = '';
    bar.appendChild(el('span', { text: t('⚠ L’éditeur a été mis à jour mais son serveur tourne encore avec l’ancienne version : certaines fonctions ne marcheront pas. ') }));
    if (info && info.canRestart) {
      bar.appendChild(el('button', { text: t('Redémarrer le serveur'), onclick: restartServer }));
    } else {
      bar.appendChild(el('b', { text: t('Ferme la fenêtre PowerShell de l’éditeur et relance scripts\\editor.ps1, puis recharge cette page.') }));
    }
    bar.hidden = false;
  }
  function restartServer() {
    if (state.dirty && !confirm(t('Des modifications ne sont pas enregistrées. Redémarrer quand même ? (elles restent dans cette page)'))) return;
    $('updateBar').textContent = t('Redémarrage du serveur…');
    api('POST', '/api/restart').catch(function () {}).then(function () {
      var tries = 0;
      (function wait() {
        setTimeout(function () {
          fetch('/api/info').then(function (r) { if (!r.ok) throw 0; location.reload(); })
            .catch(function () { if (++tries < 40) wait(); else $('updateBar').textContent = t('Le serveur ne répond pas : relance scripts\\editor.ps1.'); });
        }, 500);
      })();
    });
  }

  // ---------------------------------------------------------------- init
  function loadFonts() {
    return fetch('/api/fonts.css').then(function (r) { return r.text(); }).then(function (css) {
      var names = {};
      css.replace(/font-family:\s*([^;]+);/g, function (_, n) { names[n.trim().replace(/["']/g, '')] = 1; });
      state.fonts = Object.keys(names).sort();
    }).catch(function () {});
  }

  function initLanguage() {
    I18N.translateDom(document.body);
    document.title = t(document.title);
    var sel = $('langSel');
    I18N.langs.forEach(function (l) { sel.appendChild(el('option', { value: l[0], text: l[1] })); });
    sel.value = I18N.lang;
    sel.onchange = function () {
      if (state.dirty && !confirm(t('Des modifications ne sont pas enregistrées. Changer de langue quand même ? (la page va se recharger)'))) {
        sel.value = I18N.lang; return;
      }
      I18N.setLang(sel.value);
    };
  }

  function init() {
    initLanguage();
    S.PRESETS.forEach(function (p) {
      $('palette').appendChild(el('button', { title: t('Ajouter : {name}', { name: p.label }), onclick: function () { if (state.theme) addPreset(p); } },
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
    $('btnInstall').onclick = publishToScreen;
    $('btnSlots').onclick = function () { if (state.theme || state.themeList.length) openSlots(); };
    $('slotsCancel').onclick = function () { $('slotsDlg').hidden = true; };
    $('slotsApply').onclick = function () { applySlots(false); };
    $('slotsApplyPublish').onclick = function () { applySlots(true); };
    var menuList = $('themeMenu').querySelector('.menu-list');
    $('btnThemeMenu').onclick = function (ev) { ev.stopPropagation(); menuList.hidden = !menuList.hidden; };
    menuList.addEventListener('click', function () { menuList.hidden = true; });
    document.addEventListener('click', function () { menuList.hidden = true; });
    document.addEventListener('click', closePalette);
    $('right').addEventListener('scroll', closePalette);
    $('btnImport').onclick = importTheme;
    $('btnExport').onclick = exportTheme;
    $('btnDelTheme').onclick = deleteTheme;
    $('btnOpenLib').onclick = function () { api('POST', '/api/open-folder').catch(function (e) { toast(t('Erreur : {msg}', { msg: e.message }), 4000); }); };
    $('btnOpenMedia').onclick = openMedia;
    $('mediaFolder').onclick = function () { api('POST', '/api/open-folder?media=1').catch(function (e) { toast(t('Erreur : {msg}', { msg: e.message }), 4000); }); };
    $('mediaClose').onclick = closeMedia;
    $('mediaAdd').onclick = addMediaFiles;
    $('mediaFilter').addEventListener('change', renderMedia);
    $('mediaSearch').addEventListener('input', renderMedia);
    $('mediaDlg').addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && ev.target.tagName !== 'INPUT') closeMedia(); });
    $('mediaDlg').addEventListener('mousedown', function (ev) { if (ev.target === $('mediaDlg')) closeMedia(); });
    api('GET', '/api/info').then(function (info) {
      checkServer(info);
      var n = $('libPath');
      n.textContent = info.themesDir + (info.themesWritable ? '' : t(' (lecture seule : relance l’installation admin)'));
      n.classList.toggle('warn', !info.themesWritable);
    }).catch(function () {});
    refreshScreenStatus();
    setInterval(refreshScreenStatus, 15000);
    $('btnNew').onclick = function () { if (confirmLeave()) createTheme(null); };
    $('btnDup').onclick = function () { if (state.theme && confirmLeave()) createTheme(state.dir); };
    $('btnUp').onclick = function () { moveSel(1); };
    $('btnDown').onclick = function () { moveSel(-1); };
    $('btnCopy').onclick = duplicateSel;
    $('btnDel').onclick = deleteSel;
    $('btnAddRule').onclick = function () { if (state.theme) addRule(); };
    $('themeSel').addEventListener('change', function () {
      var d = $('themeSel').value;
      if (!confirmLeave()) { $('themeSel').value = state.dir; return; }
      loadTheme(d);
    });

    Promise.all([loadFonts(), loadShared(), api('GET', '/api/ga2v-media').then(function (m) { state.ga2vMedia = m; }).catch(function () {})])
      .then(function () { return refreshThemeList(); })
      .then(function (list) {
        if (!list.length) { setDirty(false); toast(t('Aucun thème : clique sur « Nouveau ».'), 4000); return; }
        var last = localStorage.getItem('hs-last-theme');
        var dir = list.some(function (tt) { return tt.dir === last; }) ? last : list[0].dir;
        return loadTheme(dir);
      })
      .catch(function (err) { $('status').className = 'err'; $('status').textContent = t('Serveur injoignable : lance python tools/devserver.py ({msg})', { msg: err.message }); });
  }

  init();
})();
