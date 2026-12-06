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
      n._track = s('circle', { fill: 'none' }, svg);
      n._fill = s('circle', { fill: 'none' }, svg);
      n._fill.style.transition = 'stroke-dasharray .8s ease, stroke .8s ease';
      n._center = h('div', { position: 'absolute', inset: '0', display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center', lineHeight: '1', pointerEvents: 'none' }, n);
      n._label = h('div', null, n._center);
      var row = h('div', { whiteSpace: 'nowrap' }, n._center);
      n._val = h('span', null, row);
      n._unit = h('span', null, row);
      return n;
    },
    update: function (n, p, sensors) {
      var w = p.w, hgt = p.h;
      var th = pick(p.thickness, 14);
      var r = Math.max(1, Math.min(w, hgt) / 2 - th / 2 - 2);
      var sweep = Math.max(1, Math.min(360, pick(p.sweep, 270)));
      var start = pick(p.startAngle, sweep >= 360 ? -90 : 90 + (360 - sweep) / 2);
      var C = 2 * Math.PI * r;
      var arc = C * sweep / 360;
      var v = sensorNumber(sensors, p.sensor);
      var pct = ratio(v, pick(p.min, 0), pick(p.max, 100));
      n._svg.setAttribute('viewBox', '0 0 ' + w + ' ' + hgt);
      [n._track, n._fill].forEach(function (c) {
        c.setAttribute('cx', w / 2); c.setAttribute('cy', hgt / 2); c.setAttribute('r', r);
        c.setAttribute('stroke-width', th);
        c.setAttribute('stroke-linecap', pick(p.cap, 'round'));
        c.setAttribute('transform', 'rotate(' + start + ' ' + w / 2 + ' ' + hgt / 2 + ')');
      });
      n._track.setAttribute('stroke', pick(p.trackColor, 'rgba(255,255,255,0.15)'));
      n._track.setAttribute('stroke-dasharray', arc + ' ' + C);
      n._fill.setAttribute('stroke', pick(p.color, '#ff4fd8'));
      n._fill.setAttribute('stroke-dasharray', (arc * pct) + ' ' + C);
      n._fill.style.filter = p.glow ? 'drop-shadow(0 0 6px ' + p.glow + ')' : 'none';
      n._fill.style.opacity = pct > 0 ? '1' : '0';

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
      var vertical = p.orientation === 'vertical';
      var pct = ratio(sensorNumber(sensors, p.sensor), pick(p.min, 0), pick(p.max, 100));
      var radius = pick(p.radius, Math.min(p.w, p.h) / 2);
      n.style.background = pick(p.trackColor, 'rgba(255,255,255,0.18)');
      n.style.borderRadius = radius + 'px';
      var colors = p.colors && p.colors.length ? p.colors : [pick(p.color, '#ff4fd8')];
      var bg = colors.length > 1
        ? 'linear-gradient(' + (vertical ? '0deg' : '90deg') + ',' + colors.join(',') + ')'
        : colors[0];
      n._fill.style.background = bg;
      n._fill.style.borderRadius = radius + 'px';
      if (vertical) {
        Object.assign(n._fill.style, { left: '0', right: '0', bottom: '0', top: '', width: '100%', height: (pct * 100) + '%' });
      } else {
        Object.assign(n._fill.style, { left: '0', top: '0', bottom: '0', right: '', height: '100%', width: (pct * 100) + '%' });
      }
      n._fill.style.boxShadow = p.glow ? '0 0 8px ' + p.glow : 'none';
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
      this.nodes.push({ el: el, node: node, type: type });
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
      st.display = p.hidden ? 'none' : '';
      it.type.update(it.node, p, this.sensors, this.ctx);
    }
  };

  Instance.prototype.update = function (sensors) {
    this.sensors = sensors;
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
