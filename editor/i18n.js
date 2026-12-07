/*
 * Editor translations (gettext style): the French text in the code is the key, editor/locales/<lang>.js
 * gives its translation. Missing translations fall back to French.
 *
 *   t('Thème « {name} » créé', { name: n })   -> translated text with {placeholders} filled in
 *   tn(n, '{n} fichier', '{n} fichiers')       -> singular / plural form for n
 *
 * Adding a language: python tools/i18n_check.py --new <code>, translate the new file, add it to LANGS below
 * and to the <script> tags of editor/index.html.
 */
(function (g) {
  'use strict';
  var LOCALES = g.HS_LOCALES = g.HS_LOCALES || {};
  var LANGS = [['fr', 'Français'], ['en', 'English']];
  var SOURCE = 'fr';

  function known(code) { return code === SOURCE || !!LOCALES[code]; }
  function detect() {
    var saved = null;
    try { saved = localStorage.getItem('hs-lang'); } catch (e) { /* private mode */ }
    if (saved && known(saved)) return saved;
    var prefs = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'en'];
    for (var i = 0; i < prefs.length; i++) {
      var code = String(prefs[i]).slice(0, 2).toLowerCase();
      if (known(code)) return code;
    }
    return 'en';
  }
  var lang = detect();
  var dict = lang === SOURCE ? null : LOCALES[lang];

  function fill(s, params) {
    if (!params) return s;
    return s.replace(/\{(\w+)\}/g, function (m, k) { return Object.prototype.hasOwnProperty.call(params, k) ? params[k] : m; });
  }
  function t(s, params) {
    var out = dict && Object.prototype.hasOwnProperty.call(dict, s) && dict[s] ? dict[s] : s;
    return fill(out, params);
  }
  // French: 0 and 1 are singular; English (and the default): only 1
  function tn(n, one, many, params) {
    var single = lang === 'fr' ? Math.abs(n) < 2 : Math.abs(n) === 1;
    return t(single ? one : many, Object.assign({ n: n }, params || {}));
  }

  // Static page: translates text nodes and title / placeholder / aria-label attributes whose text is a key
  function translateDom(root) {
    if (!dict) return;
    var walker = document.createTreeWalker(root || document.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    var node;
    while ((node = walker.nextNode())) {
      if (node.nodeType === 3) {
        var raw = node.nodeValue, key = raw.replace(/\s+/g, ' ').trim();
        if (key && Object.prototype.hasOwnProperty.call(dict, key) && dict[key]) {
          var lead = raw.match(/^\s*/)[0], trail = raw.match(/\s*$/)[0];
          node.nodeValue = lead + dict[key] + trail;
        }
      } else {
        if (node.tagName === 'SCRIPT' || node.tagName === 'STYLE') continue;
        ['title', 'placeholder', 'aria-label'].forEach(function (a) {
          var v = node.getAttribute(a);
          if (v) { var k = v.replace(/\s+/g, ' ').trim(); if (Object.prototype.hasOwnProperty.call(dict, k) && dict[k]) node.setAttribute(a, dict[k]); }
        });
      }
    }
  }

  function setLang(code) {
    try { localStorage.setItem('hs-lang', code); } catch (e) { /* ignore */ }
    location.reload();
  }

  document.documentElement.lang = lang;
  g.I18N = { lang: lang, langs: LANGS, t: t, tn: tn, translateDom: translateDom, setLang: setLang };
  g.t = t;
  g.tn = tn;
})(window);
