/*
 * hs-loader.js - glue between L-Connect 3's ga2v page and HSEngine.
 *
 * Installed as Assets/ga2v/custom/hs-loader.js, loaded from ga2v/index.html after:
 *   custom/hs-engine.js  (renderer)
 *   custom/themes.js     (generated: window.HS_THEMES = [...])
 *
 * The ga2v app dispatches DOM events:
 *   configChanged  -> detail = {"Style":"Full","Screens":[{"Theme":{"Effect":"Robot",...}}]}
 *   sensorChanged  -> detail = {"CPULoad":{"Value":..,"Unit":".."}, ...}
 * When the selected Effect is a slot taken by one of our themes, we draw it on top
 * of the original app and hide the latter. Any other Effect: we stay out of the way.
 *
 * Hot reload: every few seconds custom/version.js is re-read. It sets
 *   window.HS_LIVE = { themes: "<stamp>", engine: "<sha1>", loader: "<sha1>" }
 * When something changed (the editor's "Publish" rewrote custom/), the changed scripts are
 * injected again and the themes are rebuilt, without restarting the L-Connect service.
 * A new loader takes over from the old one (state handed over through dispose()).
 */
(function () {
  'use strict';

  var POLL_MS = 3000;
  var prev = window.HSLoader;
  var handover = prev && prev.handover ? prev.handover() : {};
  if (prev && prev.dispose) prev.dispose();

  var bySlot = {};
  var entries = [];
  var host = null;
  var instances = {};
  var current = null;
  var lastEffect = handover.lastEffect || null;
  var lastSensors = handover.lastSensors || null;
  var live = handover.live || null;     // versions currently running
  var disposed = false;
  var timer = null;

  function index(list) {
    entries = (list || []).slice();
    bySlot = {};
    entries.forEach(function (e) {
      var key = e.slot || (e.theme && e.theme.slot);
      if (!key) return;
      if (bySlot[key]) { console.warn('[HS] slot ' + key + ' already taken by ' + bySlot[key].id + ', ignoring ' + e.id); return; }
      bySlot[key] = e;
    });
    // A theme can also be selected by its own id (when the config is edited by hand)
    entries.forEach(function (e) { if (!bySlot[e.id]) bySlot[e.id] = e; });
  }

  function ensureHost() {
    if (host) return host;
    host = document.getElementById('hs-host');
    if (!host) {
      host = document.createElement('div');
      host.id = 'hs-host';
      Object.assign(host.style, { position: 'fixed', left: '0', top: '0', width: '480px', height: '480px',
        zIndex: '9999', display: 'none', overflow: 'hidden' });
      document.body.appendChild(host);
    }
    return host;
  }

  function resolverFor(entry) {
    return function (src) {
      if (!src) return '';
      if (/^(https?:|data:|file:)/.test(src)) return src;
      if (src.indexOf('@ga2v/') === 0) return src.slice(6);             // original L-Connect media
      if (src.indexOf('@shared/') === 0) return (entry.shared || '') + src.slice(8);   // shared media of all themes
      return (entry.base || '') + src;                                   // theme's own assets
    };
  }

  function destroyAll() {
    for (var k in instances) { try { instances[k].destroy(); } catch (e) { /* ignore */ } }
    instances = {};
    current = null;
    if (host) host.innerHTML = '';
  }

  function show(entry) {
    var app = document.getElementById('app');
    if (current && current !== entry && instances[current.id]) instances[current.id].setVisible(false);
    current = entry;
    if (!entry) {
      if (host) host.style.display = 'none';
      if (app) app.style.visibility = '';
      return;
    }
    ensureHost().style.display = 'block';
    if (!instances[entry.id]) instances[entry.id] = window.HSEngine.create(host, entry.theme, { resolve: resolverFor(entry) });
    instances[entry.id].setVisible(true);
    if (lastSensors) instances[entry.id].update(lastSensors);
    if (app) app.style.visibility = 'hidden';
  }

  function applyEffect() { show(lastEffect && bySlot[lastEffect] ? bySlot[lastEffect] : null); }

  function effectOf(cfg) {
    try {
      var sc = cfg && cfg.Screens && cfg.Screens[0];
      return sc && sc.Theme && sc.Theme.Effect;
    } catch (e) { return null; }
  }

  function onConfig(e) { lastEffect = effectOf(e.detail); applyEffect(); }
  function onSensors(e) {
    lastSensors = e.detail;
    if (current && instances[current.id]) instances[current.id].update(e.detail);
  }

  // ---- hot reload ----
  function inject(src, done) {
    var s = document.createElement('script');
    var tried = false;
    s.src = src + '?v=' + Date.now();
    s.onload = function () { s.remove(); done(true); };
    s.onerror = function () {
      s.remove();
      if (tried) return done(false);
      tried = true;                                // some schemes refuse a query string: retry without
      var s2 = document.createElement('script');
      s2.src = src;
      s2.onload = function () { s2.remove(); done(true); };
      s2.onerror = function () { s2.remove(); done(false); };
      document.head.appendChild(s2);
    };
    document.head.appendChild(s);
  }

  function reloadThemes(next) {
    inject('custom/themes.js', function (ok) {
      if (!ok || disposed) return;
      destroyAll();
      index(window.HS_THEMES);
      live = next;
      applyEffect();
      console.log('[HS] themes reloaded (' + next.themes + ')');
    });
  }

  function poll() {
    if (disposed) return;
    inject('custom/version.js', function (ok) {
      if (disposed) return;
      var next = window.HS_LIVE;
      if (ok && next) {
        if (!live) live = next;                       // first poll: what is on disk is what was loaded
        else if (next.loader !== live.loader) {
          // the new loader takes over (and reloads the engine and themes itself)
          if (next.engine !== live.engine) inject('custom/hs-engine.js', function () { inject('custom/hs-loader.js', function () {}); });
          else inject('custom/hs-loader.js', function () {});
          live = next;                                // the new loader receives this through handover()
          return;
        } else if (next.engine !== live.engine) {
          inject('custom/hs-engine.js', function (ok2) { if (ok2) reloadThemes(next); });
        } else if (next.themes !== live.themes) {
          reloadThemes(next);
        }
      }
      timer = setTimeout(poll, POLL_MS);
    });
  }

  document.addEventListener('configChanged', onConfig);
  document.addEventListener('sensorChanged', onSensors);
  index(window.HS_THEMES);
  if (prev) {
    // taking over from a previous loader: rebuild everything with the (maybe new) engine and themes
    if (host || document.getElementById('hs-host')) { ensureHost().innerHTML = ''; }
    reloadThemes(window.HS_LIVE || live || {});
  }
  timer = setTimeout(poll, POLL_MS);

  window.HSLoader = {
    get themes() { return entries; },
    get slots() { return bySlot; },
    show: show,
    handover: function () { return { lastEffect: lastEffect, lastSensors: lastSensors, live: live }; },
    dispose: function () {
      disposed = true;
      clearTimeout(timer);
      document.removeEventListener('configChanged', onConfig);
      document.removeEventListener('sensorChanged', onSensors);
      destroyAll();
    }
  };
})();
