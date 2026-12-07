/*
 * HSEngine - renders a theme.json on a 480x480 HydroShift LCD (1st gen) screen.
 *
 * Standalone: used by the screen (through hs-loader.js inside L-Connect's ga2v page),
 * by tools/preview.html and later by the editor.
 *
 *   const inst = HSEngine.create(containerEl, themeObject, { resolve: src => url });
 *   inst.update(sensors);   // sensors = payload of L-Connect's setSensorValue
 *   inst.setVisible(bool);
 *   inst.destroy();
 *
 * Format reference: docs/THEME-FORMAT.md (French: docs/THEME-FORMAT.fr.md)
 */
(function (global) {
  'use strict';

  var SVGNS = 'http://www.w3.org/2000/svg';
  var SIZE = 480;

  // ---------- helpers ----------
  function h(tag, css, parent) {
    var e = document.createElement(tag);
    if (css) Object.assign(e.style, css);
    if (parent) parent.appendChild(e);
    return e;
  }
  function s(tag, attrs, parent) {
    var e = document.createElementNS(SVGNS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function pick(v, d) { return v === undefined || v === null ? d : v; }
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  function sensorNumber(sensors, key) {
    if (!sensors || !key || !sensors[key]) return null;
    var n = parseFloat(sensors[key].Value);
    return isNaN(n) ? null : n;
  }
  function sensorUnit(sensors, key, fallback) {
    return (sensors && key && sensors[key] && sensors[key].Unit) || fallback || '';
  }
  function fmt(n, decimals) {
    if (n === null) return '--';
    return Number(n).toFixed(pick(decimals, 0));
  }
  function ratio(n, min, max) {
    if (n === null) return 0;
    return clamp01((n - min) / ((max - min) || 1));
  }

  // Colour zones: [{ "from": 70, "color": "#ffb02e" }, { "from": 85, "color": "#ff3b6b" }]
  // -> colour of the last zone whose "from" <= value, else the base colour.
  function zoneColor(base, zones, v) {
    if (v === null || v === undefined || !zones || !zones.length) return base;
    var c = base;
    zones.slice().sort(function (a, b) { return a.from - b.from; }).forEach(function (z) { if (v >= z.from) c = z.color; });
    return c;
  }
  function polar(cx, cy, r, deg) {
    var a = deg * Math.PI / 180;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  }
  // Clockwise SVG arc between two angles (degrees, 0 = right, clockwise positive)
  function arcPath(cx, cy, r, a0, a1) {
    if (a1 < a0) { var t = a0; a0 = a1; a1 = t; }
    var span = Math.min(a1 - a0, 359.99);
    var p0 = polar(cx, cy, r, a0), p1 = polar(cx, cy, r, a0 + span);
    return 'M' + p0[0].toFixed(2) + ' ' + p0[1].toFixed(2) + ' A' + r + ' ' + r + ' 0 ' + (span > 180 ? 1 : 0) + ' 1 ' +
      p1[0].toFixed(2) + ' ' + p1[1].toFixed(2);
  }
  // Dial geometry shared by ring / dial: start angle and direction
  function dialAngles(p, defSweep) {
    var sweep = Math.max(1, Math.min(360, pick(p.sweep, defSweep)));
    var ccw = p.direction === 'ccw';
    var start = p.startAngle !== undefined && p.startAngle !== null ? p.startAngle
      : sweep >= 360 ? -90 : ccw ? 90 - (360 - sweep) / 2 : 90 + (360 - sweep) / 2;
    return { sweep: sweep, ccw: ccw, start: start,
      at: function (pct) { return ccw ? start - pct * sweep : start + pct * sweep; } };
  }
  var EASING = {
    spring: 'cubic-bezier(.34,1.56,.64,1)',   // overshoots a little, like a real needle
    smooth: 'ease',
    none: null
  };
  function transition(prop, mode, dur) {
    var e = EASING.hasOwnProperty(mode) ? EASING[mode] : EASING.smooth;
    return e ? prop + ' ' + pick(dur, 0.8) + 's ' + e : 'none';
  }
  // Peak hold ("memory needle"): highest value of the last p.peakHold seconds (one sensor update = one tick)
  function peakOf(n, p, v, ctx) {
    if (!p.peakHold || v === null) { n._peak = undefined; return null; }
    var t = (ctx && ctx.tick) || 0;
    if (n._peak === undefined || v >= n._peak || t - n._peakT >= p.peakHold) { n._peak = v; n._peakT = t; }
    return n._peak;
  }
  var blinkStyle = false;
  function ensureBlinkStyle() {
    if (blinkStyle) return;
    blinkStyle = true;
    var st = document.createElement('style');
    st.textContent = '@keyframes hs-blink{0%,49%{opacity:1}50%,100%{opacity:.12}}';
    document.head.appendChild(st);
  }

  // ---------- fonts ----------
  // theme.fonts: [{ family, src }] - font files of the theme folder (.ttf, .otf, .woff, .woff2).
  // Family names are global to the page: two themes should not give the same name to different files.
  var FONTS = {};
  function registerFonts(theme, ctx) {
    var list = (theme && theme.fonts) || [];
    if (!list.length || typeof FontFace === 'undefined' || !document.fonts) return;
    list.forEach(function (f) {
      if (!f || !f.family || !f.src) return;
      var url = ctx.resolve(f.src), cur = FONTS[f.family];
      if (cur && cur.url === url) return;
      if (cur) { try { document.fonts.delete(cur.face); } catch (e) { /* already gone */ } }
      var face = new FontFace(f.family, 'url("' + String(url).replace(/"/g, '%22') + '")');
      FONTS[f.family] = { url: url, face: face };
      document.fonts.add(face);
      face.load().catch(function (e) { console.warn('[HSEngine] font not loaded:', f.family, url, e && e.message); });
    });
  }
  function fontStack(font, fallback) {
    fallback = fallback || 'sans-serif';
    return font ? '"' + String(font).replace(/["\\]/g, '') + '", ' + fallback : fallback;
  }

  // ---------- text effects ----------
  var fxStyle = false;
  function ensureFxStyle() {
    if (fxStyle) return;
    fxStyle = true;
    var st = document.createElement('style');
    st.textContent =
      '@keyframes hs-pulse{0%,100%{filter:brightness(1)}50%{filter:brightness(1.7)}}' +
      '@keyframes hs-flicker{0%,18%,22%,25%,53%,57%,100%{filter:brightness(1)}20%,24%,55%{filter:brightness(.25)}}' +
      '@keyframes hs-glitch{0%,80%,100%{translate:0 0;clip-path:none;text-shadow:var(--hs-ts)}' +
      '82%{translate:-3px 1px;clip-path:inset(12% 0 48% 0);text-shadow:var(--hs-ts),3px 0 var(--hs-g1),-3px 0 var(--hs-g2)}' +
      '85%{translate:3px -1px;clip-path:inset(55% 0 8% 0);text-shadow:var(--hs-ts),-3px 0 var(--hs-g1),3px 0 var(--hs-g2)}' +
      '88%{translate:-1px 0;clip-path:none;text-shadow:var(--hs-ts),2px 0 var(--hs-g1),-2px 0 var(--hs-g2)}' +
      '91%{translate:2px 1px;clip-path:inset(30% 0 30% 0);text-shadow:var(--hs-ts),-2px 0 var(--hs-g1),2px 0 var(--hs-g2)}' +
      '94%{translate:0 0;clip-path:none;text-shadow:var(--hs-ts)}}' +
      '@keyframes hs-wave{0%,100%{translate:0 0}25%{translate:0 -3px}75%{translate:0 3px}}';
    document.head.appendChild(st);
  }
  var TEXT_FX = { pulse: ['hs-pulse', 1.6, 'ease-in-out'], flicker: ['hs-flicker', 3, 'linear'],
    glitch: ['hs-glitch', 2.5, 'steps(1, end)'], wave: ['hs-wave', 2, 'ease-in-out'] };
  // CSS animation of the text effect ('' when none), added to the element's animations by refresh()
  function textFxAnimation(p) {
    var fx = TEXT_FX[p.textFx];
    if (!fx) return '';
    ensureFxStyle();
    return fx[0] + ' ' + Math.max(0.1, +pick(p.textFxSpeed, fx[1])) + 's ' + fx[2] + ' infinite';
  }

  // Text style shared by text-like elements
  function applyText(node, p) {
    var st = node.style;
    st.fontFamily = fontStack(p.font);
    st.fontSize = pick(p.size, 24) + 'px';
    st.fontWeight = pick(p.weight, 'normal');
    st.fontStyle = p.italic ? 'italic' : 'normal';
    st.textTransform = p.uppercase ? 'uppercase' : 'none';
    st.letterSpacing = pick(p.letterSpacing, 0) + 'px';
    st.textAlign = pick(p.align, 'center');
    var shadows = [];
    if (p.shadow) shadows.push(pick(p.shadowX, 2) + 'px ' + pick(p.shadowY, 2) + 'px ' + pick(p.shadowBlur, 4) + 'px ' + p.shadow);
    if (p.glow) shadows.push('0 0 ' + pick(p.glowSize, 8) + 'px ' + p.glow);
    st.webkitTextStroke = p.outline ? pick(p.outlineWidth, 1) + 'px ' + p.outline : '';
    st.paintOrder = p.outline ? 'stroke fill' : '';
    if (p.gradient) {
      // gradient fill: the text is transparent and shows the background; shadows become drop-shadow filters
      st.backgroundImage = 'linear-gradient(' + pick(p.gradientAngle, 180) + 'deg, ' + pick(p.color, '#ffffff') + ', ' + p.gradient + ')';
      st.webkitBackgroundClip = 'text'; st.backgroundClip = 'text';
      st.color = 'transparent';
      st.textShadow = 'none';
      st.filter = shadows.map(function (x) { return 'drop-shadow(' + x + ')'; }).join(' ');
    } else {
      st.backgroundImage = ''; st.webkitBackgroundClip = ''; st.backgroundClip = '';
      st.color = pick(p.color, '#ffffff');
      st.textShadow = shadows.length ? shadows.join(', ') : 'none';
      st.filter = '';
    }
    st.setProperty('--hs-ts', shadows.length && !p.gradient ? shadows.join(', ') : '0 0 0 transparent');
    st.setProperty('--hs-g1', pick(p.glitchColor1, '#ff00c1'));
    st.setProperty('--hs-g2', pick(p.glitchColor2, '#00fff9'));
  }

  function formatClock(fmtStr, d) {
    var days = ['DIM', 'LUN', 'MAR', 'MER', 'JEU', 'VEN', 'SAM'];
    var h24 = d.getHours();
    var h12 = h24 % 12 || 12;
    return String(fmtStr || 'HH:mm').replace(/YYYY|MM|DD|HH|hh|mm|ss|A|ddd/g, function (t) {
      switch (t) {
        case 'YYYY': return String(d.getFullYear());
        case 'MM': return pad2(d.getMonth() + 1);
        case 'DD': return pad2(d.getDate());
        case 'HH': return pad2(h24);
        case 'hh': return pad2(h12);
        case 'mm': return pad2(d.getMinutes());
        case 'ss': return pad2(d.getSeconds());
        case 'A': return h24 < 12 ? 'AM' : 'PM';
        case 'ddd': return days[d.getDay()];
      }
      return t;
    });
  }

  // ---------- element types ----------
  // Each type: build(el, ctx) -> node ; update(node, el, sensors, ctx)
  var TYPES = {};

  TYPES.text = {
    build: function (p) {
      var n = h('div', { display: 'flex', alignItems: 'center', whiteSpace: 'pre' });
      return n;
    },
    update: function (n, p) {
      applyText(n, p);
      n.style.justifyContent = { left: 'flex-start', right: 'flex-end' }[p.align] || 'center';
      n.textContent = pick(p.text, '');
    },
    textFx: true
  };

  TYPES.clock = {
    build: TYPES.text.build,
    update: function (n, p) {
      TYPES.text.update(n, Object.assign({}, p, { text: formatClock(p.format, new Date()) }));
    },
    ticks: true,
    textFx: true
  };

  TYPES.value = {
    build: function () {
      var n = h('div', { display: 'flex', flexDirection: 'column', justifyContent: 'center', lineHeight: '1' });
      n._label = h('div', null, n);
      var row = h('div', { whiteSpace: 'nowrap' }, n);
      n._val = h('span', null, row);
      n._unit = h('span', null, row);
      return n;
    },
    update: function (n, p, sensors, ctx) {
      applyText(n, p);
      var v = sensorNumber(sensors, p.sensor);
      n._val.textContent = fmt(v, p.decimals);
      n._unit.textContent = p.showUnit === false ? '' : sensorUnit(sensors, p.sensor, p.unit);
      n._unit.style.fontSize = pick(p.unitSize, Math.round(pick(p.size, 24) * 0.45)) + 'px';
      n._unit.style.marginLeft = '2px';
      n._label.textContent = pick(p.label, '');
      n._label.style.display = p.label ? '' : 'none';
      n._label.style.fontSize = pick(p.labelSize, Math.round(pick(p.size, 24) * 0.35)) + 'px';
      n._label.style.color = pick(p.labelColor, pick(p.color, '#fff'));
      n._label.style.marginBottom = '2px';
    },
    textFx: true
  };

  TYPES.ring = {
    build: function (p) {
      var n = h('div');
      var svg = s('svg', { width: '100%', height: '100%' }, n);
      n._svg = svg;
      n._g = s('g', null, svg);
      n._track = s('circle', { fill: 'none' }, n._g);
      n._fill = s('circle', { fill: 'none' }, n._g);
      n._segs = s('g', null, n._g);
      n._center = h('div', { position: 'absolute', inset: '0', display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center', lineHeight: '1', pointerEvents: 'none' }, n);
      n._label = h('div', null, n._center);
      var row = h('div', { whiteSpace: 'nowrap' }, n._center);
      n._val = h('span', null, row);
      n._unit = h('span', null, row);
      return n;
    },
    update: function (n, p, sensors, ctx) {
      var w = p.w, hgt = p.h, cx = w / 2, cy = hgt / 2;
      var th = pick(p.thickness, 14);
      var r = Math.max(1, Math.min(w, hgt) / 2 - th / 2 - 2);
      var g = dialAngles(p, 270);
      var C = 2 * Math.PI * r;
      var arc = C * g.sweep / 360;
      var min = pick(p.min, 0), max = pick(p.max, 100);
      var v = sensorNumber(sensors, p.sensor);
      var pct = ratio(v, min, max);
      var color = pick(p.color, '#ff4fd8'), track = pick(p.trackColor, 'rgba(255,255,255,0.15)');
      n._svg.setAttribute('viewBox', '0 0 ' + w + ' ' + hgt);
      // counter-clockwise = mirror image of the clockwise ring
      n._g.setAttribute('transform', g.ccw ? 'translate(' + w + ' 0) scale(-1 1)' : '');
      var start = g.ccw ? 180 - g.start : g.start;
      var segments = Math.max(0, Math.round(pick(p.segments, 0)));
      n._track.style.display = n._fill.style.display = segments ? 'none' : '';
      n._segs.style.display = segments ? '' : 'none';
      if (segments) {
        // segmented arc (LED tachometer look): each segment has the colour of its own position
        var gap = pick(p.segmentGap, 3), span = (g.sweep - gap * (g.sweep >= 360 ? segments : segments - 1)) / segments;
        if (n._segs.childNodes.length !== segments) {
          n._segs.innerHTML = '';
          for (var i = 0; i < segments; i++) s('path', { fill: 'none' }, n._segs);
        }
        var lit = Math.round(pct * segments);
        for (var j = 0; j < segments; j++) {
          var a0 = start + j * (span + gap);
          var seg = n._segs.childNodes[j];
          seg.setAttribute('d', arcPath(cx, cy, r, a0, a0 + span));
          seg.setAttribute('stroke-width', th);
          seg.setAttribute('stroke-linecap', pick(p.cap, 'butt') === 'round' ? 'round' : 'butt');
          seg.setAttribute('stroke', j < lit ? zoneColor(color, p.zones, min + (j + 1) / segments * (max - min)) : track);
          seg.style.transition = 'stroke .3s ease';
          seg.style.filter = j < lit && p.glow ? 'drop-shadow(0 0 4px ' + p.glow + ')' : 'none';
        }
      } else {
        [n._track, n._fill].forEach(function (c) {
          c.setAttribute('cx', cx); c.setAttribute('cy', cy); c.setAttribute('r', r);
          c.setAttribute('stroke-width', th);
          c.setAttribute('stroke-linecap', pick(p.cap, 'round'));
          c.setAttribute('transform', 'rotate(' + start + ' ' + cx + ' ' + cy + ')');
        });
        n._track.setAttribute('stroke', track);
        n._track.setAttribute('stroke-dasharray', arc + ' ' + C);
        n._fill.setAttribute('stroke', zoneColor(color, p.zones, v));
        n._fill.setAttribute('stroke-dasharray', (arc * pct) + ' ' + C);
        n._fill.style.transition = transition('stroke-dasharray', p.animation) + ', stroke .8s ease';
        n._fill.style.filter = p.glow ? 'drop-shadow(0 0 6px ' + p.glow + ')' : 'none';
        n._fill.style.opacity = pct > 0 ? '1' : '0';
      }

      // centre text
      var showValue = p.showValue !== false;
      n._center.style.display = showValue || p.label ? 'flex' : 'none';
      applyText(n._center, Object.assign({}, p, { size: pick(p.valueSize, Math.round(r * 0.75)),
        color: pick(p.valueColor, '#fff'), glow: p.textGlow }));
      n._val.textContent = showValue ? fmt(v, p.decimals) : '';
      n._unit.textContent = showValue && p.showUnit !== false ? sensorUnit(sensors, p.sensor, p.unit) : '';
      n._unit.style.fontSize = pick(p.unitSize, Math.round(r * 0.25)) + 'px';
      n._unit.style.marginLeft = '2px';
      n._label.textContent = pick(p.label, '');
      n._label.style.display = p.label ? '' : 'none';
      n._label.style.fontSize = pick(p.labelSize, Math.round(r * 0.22)) + 'px';
      n._label.style.color = pick(p.labelColor, '#7df9ff');
      n._label.style.marginBottom = '4px';
    }
  };

  TYPES.bar = {
    build: function () {
      var n = h('div', { overflow: 'hidden' });
      n._fill = h('div', { position: 'absolute', transition: 'width .8s ease, height .8s ease, background .8s ease' }, n);
      n._peakMark = h('div', { position: 'absolute', transition: 'left .4s ease, bottom .4s ease, right .4s ease, top .4s ease' }, n);
      return n;
    },
    update: function (n, p, sensors, ctx) {
      var vertical = p.orientation === 'vertical', rev = !!p.reverse;
      var v = sensorNumber(sensors, p.sensor);
      var pct = ratio(v, pick(p.min, 0), pick(p.max, 100));
      var radius = pick(p.radius, Math.min(p.w, p.h) / 2);
      n.style.background = pick(p.trackColor, 'rgba(255,255,255,0.18)');
      n.style.borderRadius = radius + 'px';
      var colors = p.colors && p.colors.length ? p.colors : [pick(p.color, '#ff4fd8')];
      var dirDeg = vertical ? (rev ? '180deg' : '0deg') : (rev ? '270deg' : '90deg');
      var bg = p.zones && p.zones.length ? zoneColor(colors[0], p.zones, v)
        : colors.length > 1 ? 'linear-gradient(' + dirDeg + ',' + colors.join(',') + ')' : colors[0];
      n._fill.style.background = bg;
      n._fill.style.borderRadius = radius + 'px';
      n._fill.style.transition = transition('width', p.animation) + ', ' + transition('height', p.animation) + ', background .8s ease';
      if (vertical) {
        Object.assign(n._fill.style, { left: '0', right: '0', top: rev ? '0' : '', bottom: rev ? '' : '0', width: '100%', height: (pct * 100) + '%' });
      } else {
        Object.assign(n._fill.style, { top: '0', bottom: '0', left: rev ? '' : '0', right: rev ? '0' : '', height: '100%', width: (pct * 100) + '%' });
      }
      n._fill.style.boxShadow = p.glow ? '0 0 8px ' + p.glow : 'none';
      var peak = peakOf(n, p, v, ctx), pm = n._peakMark;
      pm.style.display = peak === null ? 'none' : '';
      if (peak !== null) {
        var pp = ratio(peak, pick(p.min, 0), pick(p.max, 100)) * 100, mw = pick(p.peakWidth, 3);
        pm.style.background = pick(p.peakColor, '#ffe100');
        pm.style.boxShadow = '0 0 6px ' + pick(p.peakColor, '#ffe100');
        if (vertical) Object.assign(pm.style, { left: '0', right: '0', width: '', height: mw + 'px',
          top: rev ? 'calc(' + pp + '% - ' + mw + 'px)' : '', bottom: rev ? '' : 'calc(' + pp + '% - ' + mw + 'px)' });
        else Object.assign(pm.style, { top: '0', bottom: '0', height: '', width: mw + 'px',
          left: rev ? '' : 'calc(' + pp + '% - ' + mw + 'px)', right: rev ? 'calc(' + pp + '% - ' + mw + 'px)' : '' });
      }
    }
  };

  // ---- Needle dial (speedometer / tachometer) ----
  TYPES.dial = {
    build: function () {
      var n = h('div');
      var svg = s('svg', { width: '100%', height: '100%' }, n);
      n._svg = svg;
      n._static = s('g', null, svg);          // face, arcs, ticks, numbers (rebuilt only when props change)
      n._texts = s('g', null, svg);
      n._label = s('text', { 'text-anchor': 'middle' }, n._texts);
      n._value = s('text', { 'text-anchor': 'middle' }, n._texts);
      n._val = s('tspan', null, n._value);
      n._unit = s('tspan', null, n._value);
      n._peakNeedle = s('g', null, svg);
      n._needle = s('g', null, svg);
      n._hub = s('circle', null, svg);
      return n;
    },
    update: function (n, p, sensors, ctx) {
      var w = p.w, hgt = p.h, cx = w / 2, cy = hgt / 2;
      var min = pick(p.min, 0), max = pick(p.max, 100);
      var g = dialAngles(p, 240);
      var r = Math.max(4, Math.min(w, hgt) / 2 - 4);
      var font = fontStack(p.font);
      n._svg.setAttribute('viewBox', '0 0 ' + w + ' ' + hgt);

      // static part
      var key = JSON.stringify([w, hgt, min, max, p.sweep, p.startAngle, p.direction, p.faceColor, p.faceBorder, p.arcColor, p.arcWidth,
        p.zones, p.majorTicks, p.minorTicks, p.tickColor, p.tickLength, p.zonesOnTicks, p.showNumbers, p.numberSize, p.numberColor,
        p.numberDivisor, p.font]);
      if (key !== n._key) {
        n._key = key;
        var st = n._static; st.innerHTML = '';
        if (p.faceColor) s('circle', { cx: cx, cy: cy, r: r, fill: p.faceColor, stroke: p.faceBorder || 'none', 'stroke-width': 2 }, st);
        var aw = pick(p.arcWidth, 4), ar = r - aw / 2 - 1;
        if (p.arcColor) s('path', { d: arcPath(cx, cy, ar, g.at(0), g.at(1)), stroke: p.arcColor, 'stroke-width': aw, fill: 'none' }, st);
        var zones = (p.zones || []).slice().sort(function (a, b) { return a.from - b.from; });
        zones.forEach(function (z, i) {
          var from = Math.max(min, z.from), to = i + 1 < zones.length ? zones[i + 1].from : max;
          if (to <= from) return;
          s('path', { d: arcPath(cx, cy, ar, g.at(ratio(from, min, max)), g.at(ratio(to, min, max))),
            stroke: z.color, 'stroke-width': aw, fill: 'none' }, st);
        });
        var major = Math.max(1, Math.round(pick(p.majorTicks, 8))), minor = Math.max(1, Math.round(pick(p.minorTicks, 4)));
        var tl = pick(p.tickLength, Math.max(6, r * 0.1)), tickColor = pick(p.tickColor, '#ffffff');
        var tr = r - aw - 3;
        var total = major * minor;
        for (var i = 0; i <= total; i++) {
          var pct = i / total, isMajor = i % minor === 0, a = g.at(pct);
          var val = min + pct * (max - min);
          var p0 = polar(cx, cy, tr, a), p1 = polar(cx, cy, tr - (isMajor ? tl : tl * 0.55), a);
          s('line', { x1: p0[0], y1: p0[1], x2: p1[0], y2: p1[1], 'stroke-width': isMajor ? 3 : 1.5, 'stroke-linecap': 'round',
            stroke: p.zonesOnTicks === false ? tickColor : zoneColor(tickColor, zones, val) }, st);
        }
        if (p.showNumbers !== false) {
          var ns = pick(p.numberSize, Math.max(9, r * 0.13)), nr = tr - tl - ns * 0.85, div = pick(p.numberDivisor, 1) || 1;
          for (var k = 0; k <= major; k++) {
            var nv = min + k / major * (max - min), pp = polar(cx, cy, nr, g.at(k / major));
            var t = s('text', { x: pp[0], y: pp[1], 'text-anchor': 'middle', 'dominant-baseline': 'central',
              'font-size': ns, fill: pick(p.numberColor, '#ffffff'), 'font-family': font }, st);
            t.textContent = String(Math.round(nv / div * 10) / 10);
          }
        }
      }

      // texts
      var v = sensorNumber(sensors, p.sensor);
      var showValue = p.showValue !== false;
      var vs = pick(p.valueSize, r * 0.3);
      n._value.setAttribute('x', cx); n._value.setAttribute('y', cy + r * pick(p.valuePosition, 0.55));
      n._value.setAttribute('font-size', vs); n._value.setAttribute('font-family', font);
      n._value.setAttribute('fill', zoneColor(pick(p.valueColor, '#ffffff'), p.valueZones === false ? null : p.zones, v));
      n._value.style.display = showValue ? '' : 'none';
      n._value.style.filter = p.textGlow ? 'drop-shadow(0 0 4px ' + p.textGlow + ')' : 'none';
      n._val.textContent = fmt(v, p.decimals);
      n._unit.textContent = p.showUnit === false ? '' : ' ' + sensorUnit(sensors, p.sensor, p.unit);
      n._unit.setAttribute('font-size', pick(p.unitSize, vs * 0.4));
      n._label.textContent = pick(p.label, '');
      n._label.setAttribute('x', cx); n._label.setAttribute('y', cy + r * pick(p.labelPosition, -0.32));
      n._label.setAttribute('font-size', pick(p.labelSize, r * 0.13)); n._label.setAttribute('font-family', font);
      n._label.setAttribute('fill', pick(p.labelColor, '#7df9ff'));

      // needle (drawn pointing right, then rotated)
      var L = r * pick(p.needleLength, 0.82), nw = pick(p.needleWidth, Math.max(2, r * 0.035));
      var style = pick(p.needleStyle, 'classic'), nc = pick(p.needleColor, '#ff3b3b');
      var nkey = [style, L, nw, nc, cx, cy].join('|');
      if (nkey !== n._nkey) {
        n._nkey = nkey;
        n._needle.innerHTML = '';
        var tail = L * 0.18;
        if (style === 'line' || style === 'thin') {
          s('line', { x1: cx - tail, y1: cy, x2: cx + L, y2: cy, stroke: nc, 'stroke-width': style === 'thin' ? Math.max(1.5, nw * 0.5) : nw, 'stroke-linecap': 'round' }, n._needle);
        } else if (style === 'triangle') {
          s('polygon', { points: [cx, cy - nw * 1.6, cx + L, cy, cx, cy + nw * 1.6].join(' '), fill: nc }, n._needle);
        } else { // classic: tapered with a tail
          s('polygon', { points: [cx - tail, cy - nw * 1.2, cx + L * 0.88, cy - nw * 0.45, cx + L, cy, cx + L * 0.88, cy + nw * 0.45, cx - tail, cy + nw * 1.2].join(' '), fill: nc }, n._needle);
        }
      }
      var angle = g.at(ratio(v, min, max));
      n._needle.style.transformOrigin = cx + 'px ' + cy + 'px';
      n._needle.style.transition = transition('transform', pick(p.animation, 'spring'), 0.9);
      n._needle.style.transform = 'rotate(' + angle + 'deg)';
      n._needle.style.filter = p.needleGlow ? 'drop-shadow(0 0 5px ' + p.needleGlow + ')' : 'none';
      // memory needle: thin ghost needle parked at the recent maximum
      var peak = peakOf(n, p, v, ctx), pn = n._peakNeedle;
      pn.style.display = peak === null ? 'none' : '';
      if (peak !== null) {
        var pc = pick(p.peakColor, '#ffe100'), pk = [L, cx, cy, pc].join('|');
        if (pk !== n._pkey) { n._pkey = pk; pn.innerHTML = '';
          s('line', { x1: cx, y1: cy, x2: cx + L * 0.97, y2: cy, stroke: pc, 'stroke-width': Math.max(1.5, nw * 0.45), 'stroke-linecap': 'round', opacity: 0.85 }, pn); }
        pn.style.transformOrigin = cx + 'px ' + cy + 'px';
        pn.style.transition = 'transform .5s ease';
        pn.style.transform = 'rotate(' + g.at(ratio(peak, min, max)) + 'deg)';
      }
      var hs = pick(p.hubSize, r * 0.09);
      n._hub.setAttribute('cx', cx); n._hub.setAttribute('cy', cy); n._hub.setAttribute('r', hs);
      n._hub.setAttribute('fill', pick(p.hubColor, '#222'));
      n._hub.setAttribute('stroke', nc); n._hub.setAttribute('stroke-width', Math.max(1, hs * 0.3));
      n._hub.style.display = hs > 0 ? '' : 'none';
    }
  };

  // ---- LED / segmented bar (shift lights, VU meter) ----
  TYPES.segments = {
    build: function () { return h('div', { display: 'flex' }); },
    update: function (n, p, sensors, ctx) {
      var count = Math.max(1, Math.min(100, Math.round(pick(p.count, 20))));
      var vertical = p.orientation === 'vertical', rev = !!p.reverse;
      var min = pick(p.min, 0), max = pick(p.max, 100);
      var v = sensorNumber(sensors, p.sensor);
      var lit = Math.round(ratio(v, min, max) * count);
      var peak = peakOf(n, p, v, ctx), peakIdx = peak === null ? -1 : Math.round(ratio(peak, min, max) * count) - 1;
      n.style.flexDirection = vertical ? (rev ? 'column' : 'column-reverse') : (rev ? 'row-reverse' : 'row');
      n.style.gap = pick(p.gap, 3) + 'px';
      if (n.childNodes.length !== count) {
        n.innerHTML = '';
        for (var i = 0; i < count; i++) h('div', { flex: '1', transition: 'background .25s ease, box-shadow .25s ease' }, n);
      }
      var shape = pick(p.shape, 'rect'), color = pick(p.color, '#36ff7a');
      for (var j = 0; j < count; j++) {
        var seg = n.childNodes[j], on = j < lit || j === peakIdx;
        var c = zoneColor(color, p.zones, min + (j + 1) / count * (max - min));
        seg.style.background = on ? c : pick(p.offColor, 'rgba(255,255,255,0.08)');
        seg.style.boxShadow = on && p.glow !== false && p.glow ? '0 0 6px ' + (p.glow === true ? c : p.glow) : 'none';
        seg.style.borderRadius = shape === 'round' ? '999px' : pick(p.radius, 2) + 'px';
        seg.style.transform = shape === 'skew' ? (vertical ? 'skewY(-20deg)' : 'skewX(-20deg)') : '';
      }
    }
  };

  // ---- 7-segment digital display ----
  var SEG_DIGITS = { '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc', '5': 'afgcd', '6': 'afgedc',
    '7': 'abc', '8': 'abcdefg', '9': 'abcdfg', '-': 'g', ' ': '' };
  TYPES.digital = {
    build: function () { var n = h('div'); n._svg = s('svg', { width: '100%', height: '100%' }, n); return n; },
    update: function (n, p, sensors, ctx) {
      var digits = Math.max(1, Math.min(8, Math.round(pick(p.digits, 3)))), dec = Math.max(0, Math.round(pick(p.decimals, 0)));
      var v = sensorNumber(sensors, p.sensor);
      var str = v === null ? '-'.repeat(digits) : Number(v).toFixed(dec);
      var chars = [];                              // [{ c: '5', dp: bool }]
      for (var i = 0; i < str.length; i++) {
        if (str[i] === '.') { if (chars.length) chars[chars.length - 1].dp = true; continue; }
        chars.push({ c: str[i], dp: false });
      }
      while (chars.length < digits) chars.unshift({ c: ' ', dp: false });
      if (chars.length > digits) chars = chars.slice(chars.length - digits);
      var H = 100, W = 56, T = pick(p.thickness, 12), gap = 2, step = W + 18;
      var unit = p.showUnit === false ? '' : sensorUnit(sensors, p.sensor, p.unit);
      var unitW = unit ? H * 0.45 * unit.length * 0.6 + 8 : 0;
      var totalW = digits * step - 18 + unitW + 20;
      var svg = n._svg;
      svg.setAttribute('viewBox', '0 0 ' + totalW + ' ' + H);
      svg.setAttribute('preserveAspectRatio', 'x' + ({ left: 'Min', right: 'Max' }[p.align] || 'Mid') + 'YMid meet');
      svg.innerHTML = '';
      var color = zoneColor(pick(p.color, '#ff3b3b'), p.zones, v), off = pick(p.offColor, 'rgba(255,255,255,0.07)');
      var root = s('g', { transform: 'translate(10 0) skewX(' + (-pick(p.skew, 8)) + ') translate(' + H * Math.tan(pick(p.skew, 8) * Math.PI / 180) / 2 + ' 0)' }, svg);
      if (p.glow) root.style.filter = 'drop-shadow(0 0 4px ' + (p.glow === true ? color : p.glow) + ')';
      function hs(x0, x1, y) { return [x0, y, x0 + T / 2, y - T / 2, x1 - T / 2, y - T / 2, x1, y, x1 - T / 2, y + T / 2, x0 + T / 2, y + T / 2].join(' '); }
      function vs(x, y0, y1) { return [x, y0, x + T / 2, y0 + T / 2, x + T / 2, y1 - T / 2, x, y1, x - T / 2, y1 - T / 2, x - T / 2, y0 + T / 2].join(' '); }
      var m = T / 2 + gap;
      var SEGS = {
        a: hs(m, W - m, T / 2), g: hs(m, W - m, H / 2), d: hs(m, W - m, H - T / 2),
        f: vs(T / 2, m, H / 2 - gap), b: vs(W - T / 2, m, H / 2 - gap),
        e: vs(T / 2, H / 2 + gap, H - m), c: vs(W - T / 2, H / 2 + gap, H - m)
      };
      chars.forEach(function (ch, idx) {
        var on = SEG_DIGITS[ch.c] !== undefined ? SEG_DIGITS[ch.c] : '';
        var cell = s('g', { transform: 'translate(' + idx * step + ' 0)' }, root);
        Object.keys(SEGS).forEach(function (k) {
          s('polygon', { points: SEGS[k], fill: on.indexOf(k) >= 0 ? color : off }, cell);
        });
        s('circle', { cx: W + 9, cy: H - T / 2, r: T * 0.55, fill: ch.dp ? color : (dec ? off : 'none') }, cell);
      });
      if (unit) {
        var ut = s('text', { x: digits * step - 4, y: H, 'font-size': H * 0.45, fill: pick(p.unitColor, color),
          'font-family': fontStack(p.font) }, svg);
        ut.textContent = unit;
      }
    }
  };

  // ---- History graph (line / area / bars) ----
  TYPES.graph = {
    build: function () { var n = h('div'); n._svg = s('svg', { width: '100%', height: '100%', preserveAspectRatio: 'none' }, n); n._samples = []; return n; },
    update: function (n, p, sensors, ctx) {
      var points = Math.max(5, Math.min(600, Math.round(pick(p.points, 60))));
      var v = sensorNumber(sensors, p.sensor);
      if (ctx.tick !== n._tick) { n._tick = ctx.tick; if (v !== null) n._samples.push(v); }
      while (n._samples.length > points) n._samples.shift();
      var w = p.w, hgt = p.h, min = pick(p.min, 0), max = pick(p.max, 100), lw = pick(p.lineWidth, 2);
      var svg = n._svg; svg.setAttribute('viewBox', '0 0 ' + w + ' ' + hgt); svg.innerHTML = '';
      if (p.gridColor) for (var gi = 1; gi < 4; gi++) s('line', { x1: 0, x2: w, y1: hgt * gi / 4, y2: hgt * gi / 4, stroke: p.gridColor, 'stroke-width': 1 }, svg);
      var sm = n._samples, color = zoneColor(pick(p.color, '#7df9ff'), p.zones, v);
      if (!sm.length) return;
      var dx = w / (points - 1), off = points - sm.length;
      var y = function (val) { return lw / 2 + (1 - ratio(val, min, max)) * (hgt - lw); };
      var style = pick(p.style, 'area');
      if (style === 'bars') {
        var bw = Math.max(1, dx - pick(p.barGap, 1));
        sm.forEach(function (val, i) {
          var yy = y(val);
          s('rect', { x: (off + i) * dx - bw / 2, y: yy, width: bw, height: hgt - yy, fill: zoneColor(pick(p.color, '#7df9ff'), p.zones, val) }, svg);
        });
        return;
      }
      var pts = sm.map(function (val, i) { return ((off + i) * dx).toFixed(1) + ',' + y(val).toFixed(1); });
      if (style === 'area') {
        var gid = 'g' + Math.random().toString(36).slice(2, 8);
        var defs = s('defs', null, svg), lg = s('linearGradient', { id: gid, x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
        s('stop', { offset: '0', 'stop-color': color, 'stop-opacity': pick(p.fillOpacity, 0.45) }, lg);
        s('stop', { offset: '1', 'stop-color': color, 'stop-opacity': 0 }, lg);
        s('polygon', { points: (off * dx).toFixed(1) + ',' + hgt + ' ' + pts.join(' ') + ' ' + ((points - 1) * dx).toFixed(1) + ',' + hgt, fill: 'url(#' + gid + ')' }, svg);
      }
      var line = s('polyline', { points: pts.join(' '), fill: 'none', stroke: color, 'stroke-width': lw, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, svg);
      if (p.glow) line.style.filter = 'drop-shadow(0 0 4px ' + color + ')';
    }
  };

  // ---- Linear gauge: graduated ruler with a sliding pointer (fuel / temperature gauge) ----
  TYPES.linear = {
    build: function () {
      var n = h('div');
      n._svg = s('svg', { width: '100%', height: '100%' }, n);
      n._static = s('g', null, n._svg);
      n._fill = s('rect', null, n._svg);
      n._peakMark = s('g', null, n._svg);
      n._pointer = s('g', null, n._svg);
      return n;
    },
    update: function (n, p, sensors, ctx) {
      var vertical = p.orientation === 'vertical', rev = !!p.reverse;
      var W = p.w, H = p.h, len = vertical ? H : W, cross = vertical ? W : H;
      var min = pick(p.min, 0), max = pick(p.max, 100);
      var ns = pick(p.numberSize, Math.max(9, Math.min(cross * (vertical ? 0.17 : 0.22), 15)));
      var showNumbers = p.showNumbers !== false;
      var pad = Math.max(6, showNumbers ? ns * 1.3 : 6);
      var a0 = pad, a1 = len - pad;
      var pos = function (pct) { return rev ? a1 - pct * (a1 - a0) : a0 + pct * (a1 - a0); };
      // along/across -> x/y ; vertical scales go bottom -> top
      var xy = function (a, c) { return vertical ? [c, len - a] : [a, c]; };
      var rect = function (aFrom, aTo, c0, c1, attrs, parent) {
        var lo = Math.min(aFrom, aTo), hi = Math.max(aFrom, aTo), q0 = xy(lo, c0), q1 = xy(hi, c1);
        attrs.x = Math.min(q0[0], q1[0]); attrs.y = Math.min(q0[1], q1[1]);
        attrs.width = Math.abs(q1[0] - q0[0]); attrs.height = Math.abs(q1[1] - q0[1]);
        return s('rect', attrs, parent);
      };
      var pz = p.pointerStyle === 'fill' ? (vertical ? cross * 0.12 : cross * 0.15) : cross * 0.28, bw = pick(p.bandWidth, Math.max(4, cross * 0.16)), b0 = pz, b1 = pz + bw;
      var tl = pick(p.tickLength, Math.max(5, cross * 0.14)), tickColor = pick(p.tickColor, '#ffffff');
      var font = fontStack(p.font);
      var zones = (p.zones || []).slice().sort(function (a, b) { return a.from - b.from; });
      n._svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
      var key = JSON.stringify([W, H, min, max, vertical, rev, p.zones, p.bandWidth, p.trackColor, p.majorTicks, p.minorTicks, p.tickLength,
        p.tickColor, showNumbers, p.numberSize, p.numberColor, p.numberDivisor, p.font, p.pointerStyle]);
      if (key !== n._key) {
        n._key = key;
        var st = n._static; st.innerHTML = '';
        rect(a0, a1, b0, b1, { fill: pick(p.trackColor, 'rgba(255,255,255,0.15)'), rx: bw / 2 }, st);
        if (p.pointerStyle !== 'fill') zones.forEach(function (z, i) {
          var from = Math.max(min, z.from), to = i + 1 < zones.length ? zones[i + 1].from : max;
          if (to > from) rect(pos(ratio(from, min, max)), pos(ratio(to, min, max)), b0, b1, { fill: z.color }, st);
        });
        var major = Math.max(1, Math.round(pick(p.majorTicks, 5))), minor = Math.max(1, Math.round(pick(p.minorTicks, 4)));
        var total = major * minor;
        for (var i = 0; i <= total; i++) {
          var pct = i / total, isMajor = i % minor === 0, a = pos(pct);
          var q0 = xy(a, b1 + 3), q1 = xy(a, b1 + 3 + (isMajor ? tl : tl * 0.55));
          s('line', { x1: q0[0], y1: q0[1], x2: q1[0], y2: q1[1], stroke: zoneColor(tickColor, zones, min + pct * (max - min)),
            'stroke-width': isMajor ? 2.5 : 1.2, 'stroke-linecap': 'round' }, st);
        }
        if (showNumbers) {
          var div = pick(p.numberDivisor, 1) || 1;
          for (var k = 0; k <= major; k++) {
            var qq = xy(pos(k / major), b1 + 3 + tl + (vertical ? 4 : ns * 0.75));
            var t = s('text', { x: qq[0], y: qq[1], 'text-anchor': vertical ? 'start' : 'middle', 'dominant-baseline': 'central',
              'font-size': ns, fill: pick(p.numberColor, '#ffffff'), 'font-family': font }, st);
            t.textContent = String(Math.round((min + k / major * (max - min)) / div * 10) / 10);
          }
        }
      }
      var v = sensorNumber(sensors, p.sensor), pctV = ratio(v, min, max);
      var color = zoneColor(pick(p.pointerColor, '#ff3b3b'), zones, v);
      var anim = pick(p.animation, 'spring');
      // fill style: band filled up to the value (thermometer)
      var isFill = p.pointerStyle === 'fill';
      n._fill.style.display = isFill ? '' : 'none';
      if (isFill) {
        var o0 = xy(rev ? a1 : a0, 0);
        var fr = n._fill, q = xy(a0, b0), qe = xy(a1, b1);
        fr.setAttribute('x', Math.min(q[0], qe[0])); fr.setAttribute('y', Math.min(q[1], qe[1]));
        fr.setAttribute('width', Math.abs(qe[0] - q[0])); fr.setAttribute('height', Math.abs(qe[1] - q[1]));
        fr.setAttribute('rx', bw / 2); fr.setAttribute('fill', color);
        fr.style.transformBox = 'view-box';
        fr.style.transformOrigin = o0[0] + 'px ' + o0[1] + 'px';
        fr.style.transition = transition('transform', anim, 0.9) + ', fill .6s ease';
        fr.style.transform = vertical ? 'scaleY(' + pctV + ')' : 'scaleX(' + pctV + ')';
        fr.style.filter = p.pointerGlow ? 'drop-shadow(0 0 5px ' + p.pointerGlow + ')' : 'none';
      }
      // pointer (drawn at value 0, then translated)
      var ps = pick(p.pointerStyle, 'triangle');
      var pkey = [ps, W, H, vertical, rev, pz, b0, b1, color].join('|');
      var start = pos(0);
      var drawPointer = function (g, col, thin) {
        g.innerHTML = '';
        if (ps === 'fill' && !thin) return;
        if (ps === 'line' || thin) {
          var l0 = xy(start, b0 - 4), l1 = xy(start, b1 + 2);
          s('line', { x1: l0[0], y1: l0[1], x2: l1[0], y2: l1[1], stroke: col, 'stroke-width': thin ? 2 : 3, 'stroke-linecap': 'round' }, g);
        } else {
          var tw = Math.max(5, pz * 0.45), t0 = xy(start - tw, b0 - pz * 0.85), t1 = xy(start + tw, b0 - pz * 0.85), t2 = xy(start, b0 - 1);
          s('polygon', { points: [t0, t1, t2].map(function (c) { return c.join(','); }).join(' '), fill: col }, g);
        }
      };
      if (pkey !== n._pkey) { n._pkey = pkey; drawPointer(n._pointer, color); }
      var shift = pos(pctV) - start;
      var tr = vertical ? 'translate(0px,' + (-shift) + 'px)' : 'translate(' + shift + 'px,0px)';
      n._pointer.style.transition = transition('transform', anim, 0.9);
      n._pointer.style.transform = tr;
      n._pointer.style.filter = p.pointerGlow ? 'drop-shadow(0 0 5px ' + p.pointerGlow + ')' : 'none';
      // peak marker
      var peak = peakOf(n, p, v, ctx);
      n._peakMark.style.display = peak === null ? 'none' : '';
      if (peak !== null) {
        var mk = [ps, W, H, vertical, rev, p.peakColor].join('|');
        if (mk !== n._mkey) { n._mkey = mk; drawPointer(n._peakMark, pick(p.peakColor, '#ffe100'), true); }
        var sh = pos(ratio(peak, min, max)) - start;
        n._peakMark.style.transition = 'transform .4s ease';
        n._peakMark.style.transform = vertical ? 'translate(0px,' + (-sh) + 'px)' : 'translate(' + sh + 'px,0px)';
      }
    }
  };

  // ---- Rolling odometer: each digit is a drum that scrolls ----
  TYPES.odometer = {
    build: function () { return h('div', { display: 'flex', alignItems: 'stretch' }); },
    update: function (n, p, sensors, ctx) {
      var digits = Math.max(1, Math.min(8, Math.round(pick(p.digits, 4))));
      var decimals = Math.max(0, Math.min(3, Math.round(pick(p.decimals, 0))));
      var count = digits + decimals;
      var unit = p.showUnit === false ? '' : sensorUnit(sensors, p.sensor, p.unit);
      var gap = pick(p.gap, 3), H = p.h;
      var unitW = unit ? Math.round(H * 0.5 * Math.max(1, unit.length) * 0.6 + 6) : 0;
      var cellW = Math.max(6, (p.w - unitW - gap * (count - 1)) / count);
      var font = fontStack(p.font, 'monospace, sans-serif');
      var key = [count, decimals, H, cellW, gap, unitW, p.digitBg, p.decimalBg, p.color, p.decimalColor, p.borderColor, p.radius, font, p.unitColor].join('|');
      n.style.gap = gap + 'px';
      if (key !== n._key) {
        n._key = key;
        n.innerHTML = '';
        n._drums = [];
        for (var i = 0; i < count; i++) {
          var isDec = i >= digits;
          var cell = h('div', { position: 'relative', overflow: 'hidden', width: cellW + 'px', height: H + 'px', flex: 'none',
            background: isDec ? pick(p.decimalBg, '#c8102e') : pick(p.digitBg, '#111'),
            borderRadius: pick(p.radius, 4) + 'px', border: '1px solid ' + pick(p.borderColor, 'rgba(255,255,255,0.15)'),
            boxShadow: 'inset 0 ' + H * 0.25 + 'px ' + H * 0.2 + 'px -' + H * 0.15 + 'px rgba(0,0,0,0.75), inset 0 -' + H * 0.25 + 'px ' + H * 0.2 + 'px -' + H * 0.15 + 'px rgba(0,0,0,0.75)' }, n);
          var drum = h('div', { position: 'absolute', left: '0', right: '0', top: '0' }, cell);
          for (var d = 0; d <= 10; d++) {
            var dg = h('div', { height: H + 'px', lineHeight: H + 'px', textAlign: 'center', fontFamily: font, fontWeight: 'bold',
              fontSize: Math.round(Math.min(H * 0.7, cellW * 1.25)) + 'px',
              color: isDec ? pick(p.decimalColor, '#ffffff') : pick(p.color, '#f2f2f2') }, drum);
            dg.textContent = String(d % 10);
          }
          n._drums.push(drum);
        }
        n._unit = h('div', { width: unitW + 'px', flex: 'none', display: unit ? 'flex' : 'none', alignItems: 'flex-end', paddingBottom: H * 0.1 + 'px',
          fontFamily: font, fontSize: Math.round(H * 0.42) + 'px', color: pick(p.unitColor, pick(p.color, '#f2f2f2')) }, n);
      }
      n._unit.textContent = unit;
      var v = sensorNumber(sensors, p.sensor);
      var scaled = Math.max(0, Math.round((v === null ? 0 : v) * Math.pow(10, decimals)));
      var str = String(scaled);
      if (str.length > count) str = new Array(count + 1).join('9');
      while (str.length < count) str = '0' + str;
      var tr = transition('transform', pick(p.animation, 'smooth'), 0.6);
      for (var j = 0; j < count; j++) {
        var dr = n._drums[j];
        dr.style.transition = tr;
        dr.style.transform = 'translateY(' + (-(+str[j]) * H) + 'px)';
      }
    }
  };

  // ---- Warning light (tell-tale): icon that lights up past a threshold ----
  var ICONS = {
    warning: 'M12 3 L22 20 H2 Z M12 9 V14 M12 17 V17.4',
    temp: 'M10 13.5 V5 a2 2 0 0 1 4 0 V13.5 a4 4 0 1 1 -4 0 Z M12 9 V16.5 M16.5 6 H19 M16.5 9 H19',
    fan: 'M12 10.2 a1.8 1.8 0 1 0 0.01 0 Z M12 10.2 C10 6 11 2.5 14.5 3.5 C16.5 4.2 15 8 13.6 11 M13.6 12.9 C17.5 12.5 21 14 19.5 17 C18.5 19 15 17 12.9 14.2 M10.4 12.9 C8.5 16.5 5.5 19 3.6 16.3 C2.5 14.4 6 12 10.2 11.6',
    bolt: 'M13 2 L4.5 13.5 H11.5 L10.5 22 L19.5 10 H12.5 Z',
    drop: 'M12 3 C12 3 5.5 10.5 5.5 14.5 a6.5 6.5 0 0 0 13 0 C18.5 10.5 12 3 12 3 Z',
    engine: 'M3 10 H5 V8 H8.5 V6 H14 V8 H16.5 L18.5 10 H21 V16 H18.5 L16.5 18 H8 L6 16 H5 V14 H3 Z',
    cpu: 'M7 7 H17 V17 H7 Z M10 10 H14 V14 H10 Z M9.5 3 V7 M14.5 3 V7 M9.5 17 V21 M14.5 17 V21 M3 9.5 H7 M3 14.5 H7 M17 9.5 H21 M17 14.5 H21',
    pump: 'M12 4 a8 8 0 1 0 0.01 0 Z M12 12 L12 4 M12 12 L18.9 16 M12 12 L5.1 16',
    circle: 'M12 3.5 a8.5 8.5 0 1 0 0.01 0 Z'
  };
  TYPES.indicator = {
    build: function () {
      var n = h('div', { display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' });
      n._svg = s('svg', { viewBox: '0 0 24 24' }, n);
      n._path = s('path', { fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, n._svg);
      n._label = h('div', { lineHeight: '1', whiteSpace: 'nowrap' }, n);
      return n;
    },
    update: function (n, p, sensors, ctx) {
      var v = sensorNumber(sensors, p.sensor), th = pick(p.threshold, 80), hy = Math.abs(pick(p.hysteresis, 2));
      var below = p.mode === 'below';
      // hysteresis: switches on at the threshold, off only once back past threshold -/+ hysteresis
      if (v === null) n._on = false;
      else if (below) n._on = n._on ? v <= th + hy : v <= th;
      else n._on = n._on ? v >= th - hy : v >= th;
      var on = !!n._on || p.test === true;
      var col = on ? pick(p.onColor, '#ff3b3b') : pick(p.offColor, 'rgba(255,255,255,0.14)');
      var label = pick(p.label, '');
      var lsz = label ? pick(p.labelSize, Math.round(Math.min(p.w, p.h) * 0.2)) : 0;
      var isz = Math.max(4, Math.min(p.w, p.h - (label ? lsz + 4 : 0)));
      n._svg.setAttribute('width', isz); n._svg.setAttribute('height', isz);
      n._path.setAttribute('d', ICONS[p.icon] || ICONS.warning);
      var filled = p.filled === true;
      n._path.setAttribute('fill', filled ? col : 'none');
      n._path.setAttribute('stroke', col);
      n._path.setAttribute('stroke-width', pick(p.strokeWidth, 1.8));
      n._svg.style.transition = 'filter .3s ease';
      n._svg.style.filter = on && p.glow !== false ? 'drop-shadow(0 0 ' + pick(p.glowSize, 6) + 'px ' + col + ')' : 'none';
      n._label.textContent = label;
      n._label.style.display = label ? '' : 'none';
      n._label.style.fontSize = lsz + 'px';
      n._label.style.marginTop = '4px';
      n._label.style.color = col;
      n._label.style.fontFamily = fontStack(p.font);
      if (on && p.blink) { ensureBlinkStyle(); n.style.animation = 'hs-blink ' + pick(p.blinkSpeed, 0.8) + 's linear infinite'; }
      else n.style.animation = 'none';
    }
  };

  TYPES.panel = {
    build: function () { return h('div'); },
    update: function (n, p) {
      n.style.background = pick(p.fill, 'rgba(0,0,0,0.45)');
      n.style.border = pick(p.borderWidth, 0) + 'px solid ' + pick(p.borderColor, 'transparent');
      n.style.borderRadius = pick(p.radius, 16) + 'px';
      n.style.boxSizing = 'border-box';
      n.style.backdropFilter = p.blur ? 'blur(' + p.blur + 'px)' : '';
    }
  };

  TYPES.image = {
    build: function () { var n = h('div'); n._img = h('img', { width: '100%', height: '100%' }, n); return n; },
    update: function (n, p, sensors, ctx) {
      var url = p.src ? ctx.resolve(p.src) : '';
      if (n._img.getAttribute('src') !== url) n._img.setAttribute('src', url);
      n._img.style.objectFit = pick(p.fit, 'contain');
    }
  };

  // ---------- background ----------
  function Background(layer, ctx) {
    this.layer = layer; this.ctx = ctx; this.node = null; this.key = '';
  }
  Background.prototype.apply = function (bg) {
    bg = bg || { type: 'color', color: '#000' };
    var type = bg.type === 'gif' ? 'image' : bg.type;
    // the file decides when its extension is known (a rule may swap only "src")
    if (bg.src && /\.(mp4|webm)(\?|$)/i.test(bg.src)) type = 'video';
    else if (bg.src && /\.(png|jpe?g|gif|webp|svg)(\?|$)/i.test(bg.src)) type = 'image';
    var url = bg.src ? this.ctx.resolve(bg.src) : '';
    var key = type + '|' + url;
    if (key !== this.key) {
      this.key = key;
      this.layer.innerHTML = '';
      this.node = null;
      if (type === 'video' && url) {
        var v = h('video', { position: 'absolute', inset: '0', width: '100%', height: '100%' }, this.layer);
        v.muted = true; v.loop = true; v.autoplay = true; v.playsInline = true;
        // L-Connect's browser has no H.264 (MP4) decoder: say so on the screen instead of staying black
        var layer = this.layer;
        v.addEventListener('error', function () {
          if (layer.querySelector('.hs-media-error')) return;
          var m = h('div', { position: 'absolute', left: '40px', right: '40px', top: '200px', padding: '10px 12px',
            background: 'rgba(0,0,0,0.75)', color: '#ff6b6b', font: 'bold 15px sans-serif', textAlign: 'center',
            borderRadius: '8px', border: '1px solid #ff6b6b' }, layer);
          m.className = 'hs-media-error';
          // editor: its interface language; screen: the language of L-Connect's browser
          var fr = window.I18N ? window.I18N.lang === 'fr' : /^fr/i.test(navigator.language || '');
          var codec = /\.mp4(\?|$)/i.test(url) ? ' (MP4 / H.264)' : '';
          m.textContent = fr ? 'Vidéo illisible ici' + codec + ' : convertis-la en WebM dans l’éditeur.'
            : 'This video cannot play here' + codec + ': convert it to WebM in the editor.';
        });
        v.src = url;
        v.play && v.play().catch(function () {});
        this.node = v;
      } else if (type === 'image' && url) {
        this.node = h('img', { position: 'absolute', inset: '0', width: '100%', height: '100%' }, this.layer);
        this.node.src = url;
      }
    }
    this.layer.style.background = pick(bg.color, '#000');
    if (this.node) {
      this.node.style.objectFit = pick(bg.fit, 'cover');
      var f = bg.filter || {};
      this.node.style.filter =
        'hue-rotate(' + pick(f.hue, 0) + 'deg) saturate(' + pick(f.saturate, 1) + ') brightness(' +
        pick(f.brightness, 1) + ') blur(' + pick(f.blur, 0) + 'px)';
      if (this.node.tagName === 'VIDEO') this.node.playbackRate = pick(bg.playbackRate, 1);
    }
  };
  Background.prototype.setPlaying = function (on) {
    if (this.node && this.node.tagName === 'VIDEO') { if (on) this.node.play().catch(function () {}); else this.node.pause(); }
  };

  // ---------- dynamic rules & continuous bindings ----------
  // theme.rules: [{ id, name, enabled, match: 'all'|'any', hysteresis,
  //                 when: [{ sensor, op: '>='|'>'|'<='|'<', value }],
  //                 actions: [{ target: '<element id>'|'@background', prop: 'color'|'filter.hue'|..., value }] }]
  // element.bindings / background.bindings: [{ prop, sensor, in: [min, max], out: [from, to] }] (numbers or colours)
  function condHolds(c, v, wasOn, hy) {
    if (v === null || c.value === undefined || c.value === null || c.value === '') return false;
    var t = +c.value, h = wasOn ? hy : 0;   // once on, the rule stays on until the value is back past the threshold by hy
    switch (c.op) {
      case '<=': return v <= t + h;
      case '<': return v < t + h;
      case '>': return v > t - h;
      default: return v >= t - h;
    }
  }
  function parseColor(c) {
    if (typeof c !== 'string') return null;
    var m = c.match(/^#([0-9a-f]{3,8})$/i);
    if (m) {
      var x = m[1];
      if (x.length === 3 || x.length === 4) x = x.split('').map(function (ch) { return ch + ch; }).join('');
      return [parseInt(x.slice(0, 2), 16), parseInt(x.slice(2, 4), 16), parseInt(x.slice(4, 6), 16), x.length === 8 ? parseInt(x.slice(6, 8), 16) / 255 : 1];
    }
    m = c.match(/rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:[ ,/]+([\d.]+))?/i);
    return m ? [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]] : null;
  }
  function lerpValue(a, b, t) {
    if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * t;
    var ca = parseColor(a), cb = parseColor(b);
    if (ca && cb) {
      var r = [0, 1, 2].map(function (i) { return Math.round(ca[i] + (cb[i] - ca[i]) * t); });
      return 'rgba(' + r.join(',') + ',' + Math.round((ca[3] + (cb[3] - ca[3]) * t) * 1000) / 1000 + ')';
    }
    return t < 0.5 ? a : b;
  }
  function setPath(obj, path, value) {
    var parts = String(path).split('.');
    var o = obj;
    for (var i = 0; i < parts.length - 1; i++) {
      o[parts[i]] = Object.assign({}, o[parts[i]] || {});   // copy-on-write: never touch the theme itself
      o = o[parts[i]];
    }
    o[parts[parts.length - 1]] = value;
  }
  function withDynamics(base, sets, bindings, sensors) {
    if (!(sets && sets.length) && !(bindings && bindings.length)) return base;
    var p = Object.assign({}, base);
    (bindings || []).forEach(function (b) {
      var v = sensorNumber(sensors, b.sensor);
      if (v === null || !b.prop || !b.out || b.out.length < 2) return;
      var inn = b['in'] || [0, 100];
      setPath(p, b.prop, lerpValue(b.out[0], b.out[1], ratio(v, +inn[0], +inn[1])));
    });
    (sets || []).forEach(function (kv) { setPath(p, kv[0], kv[1]); });   // rules win over bindings
    return p;
  }

  // ---------- instance ----------
  function Instance(container, theme, opts) {
    opts = opts || {};
    this.theme = theme;
    this.ctx = { resolve: opts.resolve || function (x) { return x; } };
    this.sensors = null;
    this.root = h('div', { position: 'absolute', left: '0', top: '0', width: SIZE + 'px', height: SIZE + 'px',
      overflow: 'hidden', background: '#000' }, container);
    this.root.className = 'hs-theme';
    this.bgLayer = h('div', { position: 'absolute', inset: '0' }, this.root);
    this.elLayer = h('div', { position: 'absolute', inset: '0' }, this.root);
    this.background = new Background(this.bgLayer, this.ctx);
    registerFonts(theme, this.ctx);
    this.nodes = [];
    this.ruleState = {};      // rule id -> active (from sensors)
    this.forced = {};         // rule id -> true: forced on (editor preview)
    this.overrides = {};
    this.render();
    var self = this;
    this.timer = setInterval(function () { self.tick(); }, 1000);
  }

  Instance.prototype.render = function () {
    var t = this.theme || {};
    this.background.apply(t.background);
    this.elLayer.innerHTML = '';
    this.nodes = [];
    var els = t.elements || [];
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      var type = TYPES[el.type];
      if (!type) { console.warn('[HSEngine] unknown element type', el.type); continue; }
      var node = type.build(el, this.ctx);
      node.style.position = 'absolute';
      node.dataset.id = el.id || ('el' + i);
      this.elLayer.appendChild(node);
      this.nodes.push({ el: el, node: node, type: type, display: node.style.display });
    }
    this.refresh();
  };

  Instance.prototype.evalRules = function () {
    var rules = (this.theme && this.theme.rules) || [], sensors = this.sensors, st = this.ruleState, forced = this.forced;
    var ov = {}, seen = {};
    rules.forEach(function (r, i) {
      var id = r.id || ('rule' + i);
      seen[id] = 1;
      var conds = r.when || [], on = false;
      if (r.enabled !== false && conds.length) {
        var hy = Math.abs(+pick(r.hysteresis, 0)) || 0, was = !!st[id];
        var res = conds.map(function (c) { return condHolds(c, sensorNumber(sensors, c.sensor), was, hy); });
        on = r.match === 'any' ? res.indexOf(true) >= 0 : res.indexOf(false) < 0;
      }
      st[id] = on;
      if (!(on || forced[id])) return;
      (r.actions || []).forEach(function (a) {
        if (!a.target || !a.prop) return;
        (ov[a.target] = ov[a.target] || []).push([a.prop, a.value]);
      });
    });
    for (var k in st) if (!seen[k]) delete st[k];
    this.overrides = ov;
  };

  Instance.prototype.effective = function (el) {
    return withDynamics(el, this.overrides[el.id], el.bindings, this.sensors);
  };

  Instance.prototype.refresh = function () {
    this.evalRules();
    var bg = (this.theme && this.theme.background) || null;
    this.background.apply(bg ? withDynamics(bg, this.overrides['@background'], bg.bindings, this.sensors) : bg);
    for (var i = 0; i < this.nodes.length; i++) {
      var it = this.nodes[i], p = this.effective(it.el);
      var st = it.node.style;
      st.left = pick(p.x, 0) + 'px'; st.top = pick(p.y, 0) + 'px';
      st.width = pick(p.w, 100) + 'px'; st.height = pick(p.h, 40) + 'px';
      st.opacity = pick(p.opacity, 1);
      st.transform = p.rotate ? 'rotate(' + p.rotate + 'deg)' : '';
      st.transition = it.el.bindings && it.el.bindings.length ? 'opacity .8s ease, transform .9s ease' : '';
      st.display = p.hidden ? 'none' : it.display;
      if (it.el.type !== 'indicator') {   // the indicator has its own "blink when lit"
        var anims = [];
        if (p.blink) { ensureBlinkStyle(); anims.push('hs-blink ' + pick(p.blinkSpeed, 0.8) + 's linear infinite'); }
        if (it.type.textFx) { var fx = textFxAnimation(p); if (fx) anims.push(fx); }
        var anim = anims.join(', ');
        if (st.animation !== anim) st.animation = anim;   // unchanged: keep the running animation
      }
      it.type.update(it.node, p, this.sensors, this.ctx);
    }
  };

  Instance.prototype.update = function (sensors) {
    this.sensors = sensors;
    this.ctx.tick = (this.ctx.tick || 0) + 1;   // new sensor sample (graphs record one point per tick)
    this.refresh();
  };

  Instance.prototype.tick = function () {
    for (var i = 0; i < this.nodes.length; i++) {
      var it = this.nodes[i];
      if (it.type.ticks) it.type.update(it.node, this.effective(it.el), this.sensors, this.ctx);
    }
  };

  Instance.prototype.setTheme = function (theme) { this.theme = theme; registerFonts(theme, this.ctx); this.render(); };
  // Editor helpers: which rules are active from the sensors, and force some on for preview
  Instance.prototype.ruleStates = function () { return Object.assign({}, this.ruleState); };
  Instance.prototype.setForcedRules = function (ids) { this.forced = Object.assign({}, ids || {}); this.refresh(); };

  Instance.prototype.setVisible = function (on) {
    this.root.style.display = on ? '' : 'none';
    this.background.setPlaying(on);
  };

  Instance.prototype.destroy = function () {
    clearInterval(this.timer);
    if (this.root.parentNode) this.root.parentNode.removeChild(this.root);
  };

  global.HSEngine = {
    version: '0.3.2',
    SIZE: SIZE,
    TYPES: TYPES,
    formatClock: formatClock,
    create: function (container, theme, opts) { return new Instance(container, theme, opts); }
  };
})(window);
