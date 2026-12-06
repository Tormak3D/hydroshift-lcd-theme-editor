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
 * Format reference: docs/THEME-FORMAT.md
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

  // Text style shared by text-like elements
  function applyText(node, p) {
    node.style.fontFamily = (p.font ? p.font + ', ' : '') + 'sans-serif';
    node.style.fontSize = pick(p.size, 24) + 'px';
    node.style.color = pick(p.color, '#ffffff');
    node.style.fontWeight = pick(p.weight, 'normal');
    node.style.letterSpacing = pick(p.letterSpacing, 0) + 'px';
    node.style.textAlign = pick(p.align, 'center');
    node.style.textShadow = p.glow ? '0 0 ' + pick(p.glowSize, 8) + 'px ' + p.glow : 'none';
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
    }
  };

  TYPES.clock = {
    build: TYPES.text.build,
    update: function (n, p) {
      TYPES.text.update(n, Object.assign({}, p, { text: formatClock(p.format, new Date()) }));
    },
    ticks: true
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
    update: function (n, p, sensors) {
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
    }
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
    update: function (n, p, sensors) {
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
      return n;
    },
    update: function (n, p, sensors) {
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
      n._needle = s('g', null, svg);
      n._hub = s('circle', null, svg);
      return n;
    },
    update: function (n, p, sensors) {
      var w = p.w, hgt = p.h, cx = w / 2, cy = hgt / 2;
      var min = pick(p.min, 0), max = pick(p.max, 100);
      var g = dialAngles(p, 240);
      var r = Math.max(4, Math.min(w, hgt) / 2 - 4);
      var font = (p.font ? p.font + ', ' : '') + 'sans-serif';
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
    update: function (n, p, sensors) {
      var count = Math.max(1, Math.min(100, Math.round(pick(p.count, 20))));
      var vertical = p.orientation === 'vertical', rev = !!p.reverse;
      var min = pick(p.min, 0), max = pick(p.max, 100);
      var v = sensorNumber(sensors, p.sensor);
      var lit = Math.round(ratio(v, min, max) * count);
      n.style.flexDirection = vertical ? (rev ? 'column' : 'column-reverse') : (rev ? 'row-reverse' : 'row');
      n.style.gap = pick(p.gap, 3) + 'px';
      if (n.childNodes.length !== count) {
        n.innerHTML = '';
        for (var i = 0; i < count; i++) h('div', { flex: '1', transition: 'background .25s ease, box-shadow .25s ease' }, n);
      }
      var shape = pick(p.shape, 'rect'), color = pick(p.color, '#36ff7a');
      for (var j = 0; j < count; j++) {
        var seg = n.childNodes[j], on = j < lit;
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
    update: function (n, p, sensors) {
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
          'font-family': (p.font ? p.font + ', ' : '') + 'sans-serif' }, svg);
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
    var url = bg.src ? this.ctx.resolve(bg.src) : '';
    var key = type + '|' + url;
    if (key !== this.key) {
      this.key = key;
      this.layer.innerHTML = '';
      this.node = null;
      if (type === 'video' && url) {
        var v = h('video', { position: 'absolute', inset: '0', width: '100%', height: '100%' }, this.layer);
        v.muted = true; v.loop = true; v.autoplay = true; v.playsInline = true; v.src = url;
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
    this.nodes = [];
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

  Instance.prototype.refresh = function () {
    for (var i = 0; i < this.nodes.length; i++) {
      var it = this.nodes[i], p = it.el;
      var st = it.node.style;
      st.left = pick(p.x, 0) + 'px'; st.top = pick(p.y, 0) + 'px';
      st.width = pick(p.w, 100) + 'px'; st.height = pick(p.h, 40) + 'px';
      st.opacity = pick(p.opacity, 1);
      st.transform = p.rotate ? 'rotate(' + p.rotate + 'deg)' : '';
      st.display = p.hidden ? 'none' : it.display;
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
      if (it.type.ticks) it.type.update(it.node, it.el, this.sensors, this.ctx);
    }
  };

  Instance.prototype.setTheme = function (theme) { this.theme = theme; this.render(); };

  Instance.prototype.setVisible = function (on) {
    this.root.style.display = on ? '' : 'none';
    this.background.setPlaying(on);
  };

  Instance.prototype.destroy = function () {
    clearInterval(this.timer);
    if (this.root.parentNode) this.root.parentNode.removeChild(this.root);
  };

  global.HSEngine = {
    version: '0.1.0',
    SIZE: SIZE,
    TYPES: TYPES,
    formatClock: formatClock,
    create: function (container, theme, opts) { return new Instance(container, theme, opts); }
  };
})(window);
