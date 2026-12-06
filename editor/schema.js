/*
 * Editor schema: which properties each element type exposes, and presets for the palette.
 * Field kinds: number, range, text, textarea, color, select, sensor, font, check, file
 */
(function (global) {
  'use strict';

  var SENSORS = [
    ['CPUTemperature', 'Température CPU'], ['CPULoad', 'Charge CPU'],
    ['GPUTemperature', 'Température GPU'], ['GPULoad', 'Charge GPU'],
    ['RAM', 'RAM'], ['CPUPower', 'Puissance CPU'],
    ['PumpRPM', 'Vitesse pompe'], ['CoolantTemp', 'Température liquide']
  ];
  var SENSOR_RANGE = {
    CPUTemperature: [20, 100], CPULoad: [0, 100], GPUTemperature: [20, 100], GPULoad: [0, 100],
    RAM: [0, 100], CPUPower: [0, 300], PumpRPM: [0, 3200], CoolantTemp: [20, 50]
  };
  var SLOTS = ['', 'Atmosphere', 'PlanetCity', 'Radio', 'Robot', 'Steampunk', 'Time'];

  var GEOMETRY = { title: 'Position', fields: [
    { key: 'x', label: 'X', kind: 'number', half: true }, { key: 'y', label: 'Y', kind: 'number', half: true },
    { key: 'w', label: 'Largeur', kind: 'number', half: true, min: 1 }, { key: 'h', label: 'Hauteur', kind: 'number', half: true, min: 1 },
    { key: 'rotate', label: 'Rotation (°)', kind: 'number', half: true }, { key: 'opacity', label: 'Opacité', kind: 'range', min: 0, max: 1, step: 0.05, def: 1, half: true }
  ] };

  var TEXT_STYLE = { title: 'Texte', fields: [
    { key: 'font', label: 'Police', kind: 'font' },
    { key: 'size', label: 'Taille', kind: 'number', half: true, def: 24 },
    { key: 'weight', label: 'Graisse', kind: 'select', half: true, options: [['normal', 'Normal'], ['bold', 'Gras']] },
    { key: 'color', label: 'Couleur', kind: 'color', def: '#ffffff' },
    { key: 'align', label: 'Alignement', kind: 'select', options: [['left', 'Gauche'], ['center', 'Centre'], ['right', 'Droite']], def: 'center', half: true },
    { key: 'letterSpacing', label: 'Espacement', kind: 'number', half: true, def: 0 },
    { key: 'glow', label: 'Halo', kind: 'color', optional: true },
    { key: 'glowSize', label: 'Taille du halo', kind: 'number', def: 8 }
  ] };

  var SENSOR_RANGE_GROUP = { title: 'Capteur', fields: [
    { key: 'sensor', label: 'Capteur', kind: 'sensor' },
    { key: 'min', label: 'Min', kind: 'number', half: true, def: 0 },
    { key: 'max', label: 'Max', kind: 'number', half: true, def: 100 }
  ] };

  var TYPES = {
    text: { label: 'Texte', icon: 'T', groups: [
      { title: 'Contenu', fields: [{ key: 'text', label: 'Texte', kind: 'textarea' }] }, TEXT_STYLE, GEOMETRY] },

    clock: { label: 'Horloge', icon: '◷', groups: [
      { title: 'Format', fields: [{ key: 'format', label: 'Format', kind: 'select', options: [
        ['HH:mm', '23:59'], ['HH:mm:ss', '23:59:59'], ['hh:mm A', '11:59 PM'], ['DD/MM', '31/12'],
        ['DD/MM/YYYY', '31/12/2026'], ['ddd DD/MM', 'LUN 31/12'], ['ddd', 'LUN']], allowCustom: true }] },
      TEXT_STYLE, GEOMETRY] },

    value: { label: 'Valeur', icon: '42', groups: [
      { title: 'Capteur', fields: [
        { key: 'sensor', label: 'Capteur', kind: 'sensor' },
        { key: 'decimals', label: 'Décimales', kind: 'number', half: true, def: 0, min: 0, max: 2 },
        { key: 'showUnit', label: 'Afficher l\'unité', kind: 'check', def: true, half: true },
        { key: 'unitSize', label: 'Taille unité', kind: 'number', optional: true },
        { key: 'label', label: 'Libellé', kind: 'text' },
        { key: 'labelSize', label: 'Taille libellé', kind: 'number', half: true, optional: true },
        { key: 'labelColor', label: 'Couleur libellé', kind: 'color', optional: true }] },
      TEXT_STYLE, GEOMETRY] },

    ring: { label: 'Jauge circulaire', icon: '◔', groups: [
      SENSOR_RANGE_GROUP,
      { title: 'Jauge', fields: [
        { key: 'sweep', label: 'Angle couvert', kind: 'select', options: [[360, 'Cercle (360°)'], [270, 'Classique (270°)'], [240, '240°'], [180, 'Demi-cercle (180°)']], def: 270, numeric: true, allowCustom: true },
        { key: 'thickness', label: 'Épaisseur', kind: 'number', half: true, def: 14 },
        { key: 'cap', label: 'Extrémités', kind: 'select', half: true, options: [['round', 'Arrondies'], ['butt', 'Droites']], def: 'round' },
        { key: 'color', label: 'Couleur', kind: 'color', def: '#ff4fd8' },
        { key: 'trackColor', label: 'Couleur du fond', kind: 'color', def: 'rgba(255,255,255,0.15)' },
        { key: 'glow', label: 'Halo', kind: 'color', optional: true }] },
      { title: 'Centre', fields: [
        { key: 'showValue', label: 'Afficher la valeur', kind: 'check', def: true },
        { key: 'label', label: 'Libellé', kind: 'text' },
        { key: 'labelColor', label: 'Couleur libellé', kind: 'color', def: '#7df9ff' },
        { key: 'font', label: 'Police', kind: 'font' },
        { key: 'valueSize', label: 'Taille valeur', kind: 'number', half: true, optional: true },
        { key: 'unitSize', label: 'Taille unité', kind: 'number', half: true, optional: true },
        { key: 'valueColor', label: 'Couleur valeur', kind: 'color', def: '#ffffff' },
        { key: 'textGlow', label: 'Halo du texte', kind: 'color', optional: true },
        { key: 'decimals', label: 'Décimales', kind: 'number', half: true, def: 0 },
        { key: 'showUnit', label: 'Unité', kind: 'check', def: true, half: true }] },
      GEOMETRY] },

    bar: { label: 'Barre', icon: '▬', groups: [
      SENSOR_RANGE_GROUP,
      { title: 'Barre', fields: [
        { key: 'orientation', label: 'Orientation', kind: 'select', options: [['horizontal', 'Horizontale'], ['vertical', 'Verticale']], def: 'horizontal' },
        { key: 'colors', label: 'Couleurs (dégradé)', kind: 'colors' },
        { key: 'trackColor', label: 'Couleur du fond', kind: 'color', def: 'rgba(255,255,255,0.18)' },
        { key: 'radius', label: 'Arrondi', kind: 'number', optional: true },
        { key: 'glow', label: 'Halo', kind: 'color', optional: true }] },
      GEOMETRY] },

    panel: { label: 'Cadre', icon: '▢', groups: [
      { title: 'Cadre', fields: [
        { key: 'fill', label: 'Remplissage', kind: 'color', def: 'rgba(0,0,0,0.45)' },
        { key: 'borderWidth', label: 'Bordure', kind: 'number', half: true, def: 0 },
        { key: 'radius', label: 'Arrondi', kind: 'number', half: true, def: 16 },
        { key: 'borderColor', label: 'Couleur bordure', kind: 'color', optional: true },
        { key: 'blur', label: 'Flou arrière-plan', kind: 'number', optional: true }] },
      GEOMETRY] },

    image: { label: 'Image', icon: '▣', groups: [
      { title: 'Image', fields: [
        { key: 'src', label: 'Fichier', kind: 'file', accept: 'image/*' },
        { key: 'fit', label: 'Ajustement', kind: 'select', options: [['contain', 'Contenir'], ['cover', 'Couvrir'], ['fill', 'Étirer']], def: 'contain' }] },
      GEOMETRY] }
  };

  var BACKGROUND = [
    { title: 'Thème', fields: [
      { key: 'name', label: 'Nom', kind: 'text', target: 'theme' },
      { key: 'slot', label: 'Emplacement Style Express remplacé', kind: 'select', target: 'theme',
        options: SLOTS.map(function (s) { return [s, s || '(aucun)']; }) }] },
    { title: 'Fond', fields: [
      { key: 'type', label: 'Type', kind: 'select', target: 'bg', options: [['color', 'Couleur unie'], ['image', 'Image'], ['gif', 'GIF animé'], ['video', 'Vidéo']], def: 'color' },
      { key: 'src', label: 'Fichier', kind: 'file', target: 'bg', accept: 'image/*,video/*', showIf: function (bg) { return bg.type && bg.type !== 'color'; } },
      { key: 'color', label: 'Couleur', kind: 'color', target: 'bg', def: '#000000' },
      { key: 'fit', label: 'Ajustement', kind: 'select', target: 'bg', options: [['cover', 'Couvrir'], ['contain', 'Contenir'], ['fill', 'Étirer']], def: 'cover', showIf: function (bg) { return bg.type && bg.type !== 'color'; } },
      { key: 'playbackRate', label: 'Vitesse vidéo', kind: 'range', target: 'bg', min: 0.25, max: 3, step: 0.05, def: 1, showIf: function (bg) { return bg.type === 'video'; } }] },
    { title: 'Filtres du fond', fields: [
      { key: 'hue', label: 'Teinte (°)', kind: 'range', target: 'filter', min: 0, max: 360, step: 1, def: 0 },
      { key: 'saturate', label: 'Saturation', kind: 'range', target: 'filter', min: 0, max: 3, step: 0.05, def: 1 },
      { key: 'brightness', label: 'Luminosité', kind: 'range', target: 'filter', min: 0, max: 2, step: 0.05, def: 1 },
      { key: 'blur', label: 'Flou (px)', kind: 'range', target: 'filter', min: 0, max: 20, step: 0.5, def: 0 }] }
  ];

  // Palette: what "add" creates (centred, sensible defaults)
  var PRESETS = [
    { label: 'Jauge circulaire', icon: '◔', el: { type: 'ring', w: 180, h: 180, sensor: 'CPUTemperature', min: 20, max: 100, sweep: 270, thickness: 14, color: '#ff4fd8', label: 'CPU' } },
    { label: 'Demi-jauge', icon: '◠', el: { type: 'ring', w: 200, h: 200, sensor: 'GPULoad', min: 0, max: 100, sweep: 180, thickness: 16, color: '#7df9ff', label: 'GPU' } },
    { label: 'Barre horizontale', icon: '▬', el: { type: 'bar', w: 240, h: 14, sensor: 'CPULoad', colors: ['#7df9ff', '#ff4fd8'] } },
    { label: 'Barre verticale', icon: '▮', el: { type: 'bar', w: 18, h: 160, sensor: 'GPULoad', orientation: 'vertical', colors: ['#7df9ff', '#ff4fd8'] } },
    { label: 'Valeur', icon: '42', el: { type: 'value', w: 140, h: 80, sensor: 'GPUTemperature', size: 48, label: 'GPU' } },
    { label: 'Texte', icon: 'T', el: { type: 'text', w: 200, h: 40, text: 'Texte', size: 28 } },
    { label: 'Heure', icon: '◷', el: { type: 'clock', w: 220, h: 64, format: 'HH:mm', size: 54 } },
    { label: 'Date', icon: '▦', el: { type: 'clock', w: 220, h: 34, format: 'ddd DD/MM', size: 24 } },
    { label: 'Cadre', icon: '▢', el: { type: 'panel', w: 160, h: 120, fill: 'rgba(0,0,0,0.45)', borderWidth: 2, borderColor: 'rgba(125,249,255,0.6)', radius: 16 } },
    { label: 'Image', icon: '▣', el: { type: 'image', w: 120, h: 120, fit: 'contain' } }
  ];

  global.HSSchema = { SENSORS: SENSORS, SENSOR_RANGE: SENSOR_RANGE, SLOTS: SLOTS, TYPES: TYPES, BACKGROUND: BACKGROUND, PRESETS: PRESETS };
})(window);
