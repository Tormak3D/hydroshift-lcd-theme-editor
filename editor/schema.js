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

  var TEXT_FX = { title: 'Effets du texte', fields: [
    { key: 'italic', label: 'Italique', kind: 'check', half: true, def: false },
    { key: 'uppercase', label: 'Majuscules', kind: 'check', half: true, def: false },
    { key: 'outline', label: 'Contour', kind: 'color', optional: true },
    { key: 'outlineWidth', label: 'Épaisseur du contour', kind: 'number', def: 1, min: 0, step: 0.5 },
    { key: 'shadow', label: 'Ombre portée', kind: 'color', optional: true },
    { key: 'shadowX', label: 'Décalage X', kind: 'number', half: true, def: 2 },
    { key: 'shadowY', label: 'Décalage Y', kind: 'number', half: true, def: 2 },
    { key: 'shadowBlur', label: 'Flou de l’ombre', kind: 'number', def: 4, min: 0 },
    { key: 'gradient', label: 'Dégradé : 2ᵉ couleur (la 1ʳᵉ est la couleur du texte)', kind: 'color', optional: true },
    { key: 'gradientAngle', label: 'Angle du dégradé (°)', kind: 'number', def: 180 },
    { key: 'textFx', label: 'Effet animé', kind: 'select', options: [['', 'Aucun'], ['pulse', 'Pulsation'],
      ['flicker', 'Néon qui grésille'], ['glitch', 'Glitch'], ['wave', 'Vague']] },
    { key: 'textFxSpeed', label: 'Durée d’un cycle (s)', kind: 'number', optional: true, min: 0.1, step: 0.1 },
    { key: 'glitchColor1', label: 'Glitch : couleur 1', kind: 'color', half: true, def: '#ff00c1' },
    { key: 'glitchColor2', label: 'Glitch : couleur 2', kind: 'color', half: true, def: '#00fff9' }
  ] };

  var SENSOR_RANGE_GROUP = { title: 'Capteur', fields: [
    { key: 'sensor', label: 'Capteur', kind: 'sensor' },
    { key: 'min', label: 'Min', kind: 'number', half: true, def: 0 },
    { key: 'max', label: 'Max', kind: 'number', half: true, def: 100 }
  ] };

  var ZONES = { key: 'zones', label: 'Zones de couleur (à partir de la valeur…)', kind: 'zones' };
  var ANIMATION = { key: 'animation', label: 'Animation', kind: 'select', options: [['spring', 'Ressort (dépasse un peu)'], ['smooth', 'Douce'], ['none', 'Aucune']] };
  var PEAK_HOLD = { key: 'peakHold', label: 'Mémoire du maximum (secondes, 0 = non)', kind: 'number', def: 0, min: 0, max: 600 };
  var PEAK_COLOR = { key: 'peakColor', label: 'Couleur du repère maximum', kind: 'color', def: '#ffe100' };
  var ICONS = [['warning', '⚠ Attention'], ['temp', '🌡 Température'], ['fan', 'Ventilateur'], ['bolt', '⚡ Puissance'], ['drop', '💧 Liquide'],
    ['engine', 'Moteur'], ['cpu', 'Processeur'], ['pump', 'Pompe'], ['circle', '● Rond']];
  var DIRECTION = { key: 'direction', label: 'Sens', kind: 'select', options: [['cw', 'Gauche → droite (horaire)'], ['ccw', 'Droite → gauche (miroir)']], def: 'cw' };

  var TYPES = {
    text: { label: 'Texte', icon: 'T', groups: [
      { title: 'Contenu', fields: [{ key: 'text', label: 'Texte', kind: 'textarea' }] }, TEXT_STYLE, TEXT_FX, GEOMETRY] },

    clock: { label: 'Horloge', icon: '◷', groups: [
      { title: 'Format', fields: [{ key: 'format', label: 'Format', kind: 'select', options: [
        ['HH:mm', '23:59'], ['HH:mm:ss', '23:59:59'], ['hh:mm A', '11:59 PM'], ['DD/MM', '31/12'],
        ['DD/MM/YYYY', '31/12/2026'], ['ddd DD/MM', 'LUN 31/12'], ['ddd', 'LUN']], allowCustom: true }] },
      TEXT_STYLE, TEXT_FX, GEOMETRY] },

    value: { label: 'Valeur', icon: '42', groups: [
      { title: 'Capteur', fields: [
        { key: 'sensor', label: 'Capteur', kind: 'sensor' },
        { key: 'decimals', label: 'Décimales', kind: 'number', half: true, def: 0, min: 0, max: 2 },
        { key: 'showUnit', label: 'Afficher l\'unité', kind: 'check', def: true, half: true },
        { key: 'unitSize', label: 'Taille unité', kind: 'number', optional: true },
        { key: 'label', label: 'Libellé', kind: 'text' },
        { key: 'labelSize', label: 'Taille libellé', kind: 'number', half: true, optional: true },
        { key: 'labelColor', label: 'Couleur libellé', kind: 'color', optional: true }] },
      TEXT_STYLE, TEXT_FX, GEOMETRY] },

    ring: { label: 'Jauge circulaire', icon: '◔', groups: [
      SENSOR_RANGE_GROUP,
      { title: 'Jauge', fields: [
        { key: 'sweep', label: 'Angle couvert', kind: 'select', options: [[360, 'Cercle (360°)'], [270, 'Classique (270°)'], [240, '240°'], [180, 'Demi-cercle (180°)'], [90, 'Quart (90°)']], def: 270, numeric: true, allowCustom: true },
        DIRECTION,
        { key: 'startAngle', label: 'Angle de départ (°)', kind: 'number', optional: true },
        { key: 'thickness', label: 'Épaisseur', kind: 'number', half: true, def: 14 },
        { key: 'cap', label: 'Extrémités', kind: 'select', half: true, options: [['round', 'Arrondies'], ['butt', 'Droites']], def: 'round' },
        { key: 'segments', label: 'Segments (0 = continu)', kind: 'number', half: true, def: 0, min: 0, max: 120 },
        { key: 'segmentGap', label: 'Écart segments (°)', kind: 'number', half: true, def: 3 },
        { key: 'color', label: 'Couleur', kind: 'color', def: '#ff4fd8' },
        { key: 'trackColor', label: 'Couleur du fond', kind: 'color', def: 'rgba(255,255,255,0.15)' },
        { key: 'glow', label: 'Halo', kind: 'color', optional: true },
        ZONES, ANIMATION] },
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
        { key: 'reverse', label: 'Inverser le sens (droite → gauche / haut → bas)', kind: 'check', def: false },
        { key: 'colors', label: 'Couleurs (dégradé)', kind: 'colors' },
        { key: 'trackColor', label: 'Couleur du fond', kind: 'color', def: 'rgba(255,255,255,0.18)' },
        { key: 'radius', label: 'Arrondi', kind: 'number', optional: true },
        { key: 'glow', label: 'Halo', kind: 'color', optional: true },
        ZONES, ANIMATION, PEAK_HOLD, PEAK_COLOR] },
      GEOMETRY] },

    dial: { label: 'Compteur à aiguille', icon: '⏲', groups: [
      SENSOR_RANGE_GROUP,
      { title: 'Cadran', fields: [
        { key: 'sweep', label: 'Angle couvert', kind: 'select', options: [[270, '270°'], [240, '240° (compteur)'], [180, 'Demi-cercle'], [120, '120°'], [90, 'Quart (90°)']], def: 240, numeric: true, allowCustom: true },
        DIRECTION,
        { key: 'startAngle', label: 'Angle de départ (°)', kind: 'number', optional: true },
        { key: 'faceColor', label: 'Fond du cadran', kind: 'color', optional: true },
        { key: 'faceBorder', label: 'Bord du cadran', kind: 'color', optional: true },
        { key: 'arcColor', label: 'Arc', kind: 'color', optional: true },
        { key: 'arcWidth', label: 'Épaisseur arc', kind: 'number', def: 4 },
        ZONES] },
      { title: 'Graduations', fields: [
        { key: 'majorTicks', label: 'Graduations principales', kind: 'number', half: true, def: 8, min: 1, max: 30 },
        { key: 'minorTicks', label: 'Subdivisions', kind: 'number', half: true, def: 4, min: 1, max: 10 },
        { key: 'tickLength', label: 'Longueur', kind: 'number', half: true, optional: true },
        { key: 'tickColor', label: 'Couleur', kind: 'color', def: '#ffffff' },
        { key: 'zonesOnTicks', label: 'Colorer selon les zones', kind: 'check', def: true },
        { key: 'showNumbers', label: 'Afficher les nombres', kind: 'check', def: true },
        { key: 'numberSize', label: 'Taille nombres', kind: 'number', half: true, optional: true },
        { key: 'numberDivisor', label: 'Diviser par (×1000…)', kind: 'number', half: true, def: 1 },
        { key: 'numberColor', label: 'Couleur nombres', kind: 'color', def: '#ffffff' },
        { key: 'font', label: 'Police', kind: 'font' }] },
      { title: 'Aiguille', fields: [
        { key: 'needleStyle', label: 'Forme', kind: 'select', options: [['classic', 'Classique'], ['triangle', 'Triangle'], ['line', 'Trait'], ['thin', 'Fine']], def: 'classic' },
        { key: 'needleColor', label: 'Couleur', kind: 'color', def: '#ff3b3b' },
        { key: 'needleLength', label: 'Longueur', kind: 'range', min: 0.3, max: 1, step: 0.02, def: 0.82 },
        { key: 'needleWidth', label: 'Largeur', kind: 'number', half: true, optional: true },
        { key: 'hubSize', label: 'Moyeu', kind: 'number', half: true, optional: true },
        { key: 'hubColor', label: 'Couleur moyeu', kind: 'color', def: '#222222' },
        { key: 'needleGlow', label: 'Halo aiguille', kind: 'color', optional: true },
        ANIMATION, PEAK_HOLD, PEAK_COLOR] },
      { title: 'Valeur', fields: [
        { key: 'showValue', label: 'Afficher la valeur', kind: 'check', def: true },
        { key: 'label', label: 'Libellé', kind: 'text' },
        { key: 'labelColor', label: 'Couleur libellé', kind: 'color', def: '#7df9ff' },
        { key: 'labelPosition', label: 'Position libellé', kind: 'range', min: -0.9, max: 0.9, step: 0.02, def: -0.32 },
        { key: 'valueSize', label: 'Taille valeur', kind: 'number', half: true, optional: true },
        { key: 'decimals', label: 'Décimales', kind: 'number', half: true, def: 0 },
        { key: 'valueColor', label: 'Couleur valeur', kind: 'color', def: '#ffffff' },
        { key: 'valuePosition', label: 'Position valeur', kind: 'range', min: -0.9, max: 0.95, step: 0.02, def: 0.55 },
        { key: 'textGlow', label: 'Halo du texte', kind: 'color', optional: true },
        { key: 'showUnit', label: 'Unité', kind: 'check', def: true }] },
      GEOMETRY] },

    segments: { label: 'Barre LED', icon: '▤', groups: [
      SENSOR_RANGE_GROUP,
      { title: 'LED', fields: [
        { key: 'count', label: 'Nombre de LED', kind: 'number', half: true, def: 20, min: 1, max: 100 },
        { key: 'gap', label: 'Écart (px)', kind: 'number', half: true, def: 3 },
        { key: 'orientation', label: 'Orientation', kind: 'select', options: [['horizontal', 'Horizontale'], ['vertical', 'Verticale']], def: 'horizontal' },
        { key: 'reverse', label: 'Inverser le sens', kind: 'check', def: false },
        { key: 'shape', label: 'Forme', kind: 'select', options: [['rect', 'Rectangle'], ['round', 'Arrondie'], ['skew', 'Penchée (sport)']], def: 'rect' },
        { key: 'color', label: 'Couleur allumée', kind: 'color', def: '#36ff7a' },
        { key: 'offColor', label: 'Couleur éteinte', kind: 'color', def: 'rgba(255,255,255,0.08)' },
        { key: 'glow', label: 'Halo', kind: 'color', optional: true, auto: true },
        ZONES, PEAK_HOLD] },
      GEOMETRY] },

    digital: { label: 'Afficheur digital', icon: '8.', groups: [
      { title: 'Capteur', fields: [
        { key: 'sensor', label: 'Capteur', kind: 'sensor' },
        { key: 'digits', label: 'Chiffres', kind: 'number', half: true, def: 3, min: 1, max: 8 },
        { key: 'decimals', label: 'Décimales', kind: 'number', half: true, def: 0, min: 0, max: 3 },
        { key: 'showUnit', label: 'Unité', kind: 'check', def: true }] },
      { title: 'Afficheur', fields: [
        { key: 'color', label: 'Couleur', kind: 'color', def: '#ff3b3b' },
        { key: 'offColor', label: 'Segments éteints', kind: 'color', def: 'rgba(255,255,255,0.07)' },
        { key: 'unitColor', label: 'Couleur unité', kind: 'color', optional: true },
        { key: 'thickness', label: 'Épaisseur segments', kind: 'number', half: true, def: 12 },
        { key: 'skew', label: 'Inclinaison (°)', kind: 'number', half: true, def: 8 },
        { key: 'align', label: 'Alignement', kind: 'select', options: [['left', 'Gauche'], ['center', 'Centre'], ['right', 'Droite']], def: 'center' },
        { key: 'glow', label: 'Halo', kind: 'color', optional: true, auto: true },
        { key: 'font', label: 'Police de l\'unité', kind: 'font' },
        ZONES] },
      GEOMETRY] },

    graph: { label: 'Graphique', icon: '📈', groups: [
      SENSOR_RANGE_GROUP,
      { title: 'Graphique', fields: [
        { key: 'style', label: 'Style', kind: 'select', options: [['area', 'Aire'], ['line', 'Ligne'], ['bars', 'Barres']], def: 'area' },
        { key: 'points', label: 'Historique (points ≈ secondes)', kind: 'number', def: 60, min: 5, max: 600 },
        { key: 'color', label: 'Couleur', kind: 'color', def: '#7df9ff' },
        { key: 'lineWidth', label: 'Épaisseur', kind: 'number', half: true, def: 2 },
        { key: 'fillOpacity', label: 'Opacité aire', kind: 'range', min: 0, max: 1, step: 0.05, def: 0.45 },
        { key: 'gridColor', label: 'Grille', kind: 'color', optional: true },
        { key: 'glow', label: 'Lueur', kind: 'check', def: false },
        ZONES] },
      GEOMETRY] },

    linear: { label: 'Jauge linéaire', icon: '⊢', groups: [
      SENSOR_RANGE_GROUP,
      { title: 'Échelle', fields: [
        { key: 'orientation', label: 'Orientation', kind: 'select', options: [['horizontal', 'Horizontale'], ['vertical', 'Verticale']], def: 'horizontal' },
        { key: 'reverse', label: 'Inverser le sens', kind: 'check', def: false },
        { key: 'bandWidth', label: 'Épaisseur bande', kind: 'number', half: true, optional: true },
        { key: 'trackColor', label: 'Couleur bande', kind: 'color', def: 'rgba(255,255,255,0.15)' },
        { key: 'majorTicks', label: 'Graduations', kind: 'number', half: true, def: 5, min: 1, max: 30 },
        { key: 'minorTicks', label: 'Subdivisions', kind: 'number', half: true, def: 4, min: 1, max: 10 },
        { key: 'tickLength', label: 'Longueur grad.', kind: 'number', half: true, optional: true },
        { key: 'tickColor', label: 'Couleur graduations', kind: 'color', def: '#ffffff' },
        { key: 'showNumbers', label: 'Afficher les nombres', kind: 'check', def: true },
        { key: 'numberSize', label: 'Taille nombres', kind: 'number', half: true, optional: true },
        { key: 'numberDivisor', label: 'Diviser par', kind: 'number', half: true, def: 1 },
        { key: 'numberColor', label: 'Couleur nombres', kind: 'color', def: '#ffffff' },
        { key: 'font', label: 'Police', kind: 'font' },
        ZONES] },
      { title: 'Curseur', fields: [
        { key: 'pointerStyle', label: 'Style', kind: 'select', options: [['triangle', 'Flèche'], ['line', 'Trait'], ['fill', 'Remplissage (thermomètre)']], def: 'triangle' },
        { key: 'pointerColor', label: 'Couleur', kind: 'color', def: '#ff3b3b' },
        { key: 'pointerGlow', label: 'Halo', kind: 'color', optional: true },
        ANIMATION, PEAK_HOLD, PEAK_COLOR] },
      GEOMETRY] },

    odometer: { label: 'Compteur à rouleaux', icon: '🔢', groups: [
      { title: 'Capteur', fields: [
        { key: 'sensor', label: 'Capteur', kind: 'sensor' },
        { key: 'digits', label: 'Chiffres', kind: 'number', half: true, def: 4, min: 1, max: 8 },
        { key: 'decimals', label: 'Décimales', kind: 'number', half: true, def: 0, min: 0, max: 3 },
        { key: 'showUnit', label: 'Unité', kind: 'check', def: true }] },
      { title: 'Rouleaux', fields: [
        { key: 'color', label: 'Chiffres', kind: 'color', def: '#f2f2f2' },
        { key: 'digitBg', label: 'Fond rouleaux', kind: 'color', def: '#111111' },
        { key: 'decimalColor', label: 'Chiffres décimaux', kind: 'color', def: '#ffffff' },
        { key: 'decimalBg', label: 'Fond décimales', kind: 'color', def: '#c8102e' },
        { key: 'borderColor', label: 'Bordure', kind: 'color', def: 'rgba(255,255,255,0.15)' },
        { key: 'unitColor', label: 'Couleur unité', kind: 'color', optional: true },
        { key: 'gap', label: 'Écart', kind: 'number', half: true, def: 3 },
        { key: 'radius', label: 'Arrondi', kind: 'number', half: true, def: 4 },
        { key: 'font', label: 'Police', kind: 'font' },
        ANIMATION] },
      GEOMETRY] },

    indicator: { label: 'Témoin lumineux', icon: '⚠', groups: [
      { title: 'Déclenchement', fields: [
        { key: 'sensor', label: 'Capteur', kind: 'sensor' },
        { key: 'mode', label: 'S\'allume quand la valeur est', kind: 'select', options: [['above', 'au-dessus du seuil'], ['below', 'en dessous du seuil']], def: 'above' },
        { key: 'threshold', label: 'Seuil', kind: 'number', half: true, def: 80, step: 'any' },
        { key: 'hysteresis', label: 'Hystérésis', kind: 'number', half: true, def: 2, step: 'any' },
        { key: 'test', label: 'Toujours allumé (pour tester le rendu)', kind: 'check', def: false }] },
      { title: 'Témoin', fields: [
        { key: 'icon', label: 'Icône', kind: 'select', options: ICONS, def: 'warning' },
        { key: 'filled', label: 'Icône pleine', kind: 'check', def: false },
        { key: 'strokeWidth', label: 'Épaisseur trait', kind: 'number', half: true, def: 1.8, step: 0.1 },
        { key: 'glowSize', label: 'Taille halo', kind: 'number', half: true, def: 6 },
        { key: 'onColor', label: 'Couleur allumé', kind: 'color', def: '#ff3b3b' },
        { key: 'offColor', label: 'Couleur éteint', kind: 'color', def: 'rgba(255,255,255,0.14)' },
        { key: 'glow', label: 'Halo quand allumé', kind: 'check', def: true },
        { key: 'blink', label: 'Clignote quand allumé', kind: 'check', def: false },
        { key: 'blinkSpeed', label: 'Période clignotement (s)', kind: 'number', def: 0.8, step: 0.1, min: 0.1 },
        { key: 'label', label: 'Texte sous l\'icône', kind: 'text' },
        { key: 'labelSize', label: 'Taille texte', kind: 'number', optional: true },
        { key: 'font', label: 'Police', kind: 'font' }] },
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
  var HOT = [{ from: 70, color: '#ffb02e' }, { from: 85, color: '#ff3b3b' }];
  var PRESETS = [
    { label: 'Compteur', icon: '⏲', el: { type: 'dial', w: 220, h: 220, sensor: 'CPUTemperature', min: 20, max: 100, sweep: 240,
      majorTicks: 8, minorTicks: 4, faceColor: 'rgba(0,0,0,0.55)', faceBorder: 'rgba(255,255,255,0.25)', zones: HOT, label: 'CPU', needleGlow: '#ff3b3b' } },
    { label: 'Compteur miroir', icon: '⏲', el: { type: 'dial', w: 220, h: 220, sensor: 'GPUTemperature', min: 20, max: 100, sweep: 240, direction: 'ccw',
      majorTicks: 8, minorTicks: 4, faceColor: 'rgba(0,0,0,0.55)', faceBorder: 'rgba(255,255,255,0.25)', zones: HOT, label: 'GPU', needleGlow: '#ff3b3b' } },
    { label: 'Compte-tours', icon: '⏲', el: { type: 'dial', w: 240, h: 240, sensor: 'PumpRPM', min: 0, max: 3200, sweep: 270, majorTicks: 8, minorTicks: 5,
      numberDivisor: 100, zones: [{ from: 2800, color: '#ff3b3b' }], arcColor: 'rgba(255,255,255,0.3)', needleStyle: 'triangle', needleColor: '#ffb02e', label: 'PUMP RPM' } },
    { label: 'LED shift-light', icon: '▤', el: { type: 'segments', w: 300, h: 22, sensor: 'CPULoad', count: 15, gap: 4, shape: 'skew',
      zones: [{ from: 60, color: '#ffe100' }, { from: 85, color: '#ff3b3b' }], glow: true } },
    { label: 'Arc segmenté', icon: '◌', el: { type: 'ring', w: 200, h: 200, sensor: 'GPULoad', min: 0, max: 100, sweep: 270, thickness: 16, segments: 24,
      segmentGap: 3, cap: 'butt', color: '#36ff7a', zones: [{ from: 60, color: '#ffe100' }, { from: 85, color: '#ff3b3b' }], label: 'GPU' } },
    { label: 'Afficheur digital', icon: '8.', el: { type: 'digital', w: 180, h: 70, sensor: 'CoolantTemp', digits: 3, decimals: 1, color: '#ff3b3b', glow: true } },
    { label: 'Jauge linéaire', icon: '⊢', el: { type: 'linear', w: 260, h: 60, sensor: 'CoolantTemp', min: 20, max: 60, majorTicks: 4,
      zones: [{ from: 40, color: '#ffb02e' }, { from: 50, color: '#ff3b3b' }], pointerColor: '#ffffff', pointerGlow: '#ffffff', peakHold: 30 } },
    { label: 'Thermomètre', icon: '🌡', el: { type: 'linear', w: 70, h: 220, orientation: 'vertical', sensor: 'CPUTemperature', min: 20, max: 100,
      majorTicks: 4, pointerStyle: 'fill', pointerColor: '#36c5ff', zones: [{ from: 70, color: '#ffb02e' }, { from: 85, color: '#ff3b3b' }], bandWidth: 14 } },
    { label: 'Compteur à rouleaux', icon: '🔢', el: { type: 'odometer', w: 220, h: 56, sensor: 'PumpRPM', digits: 4, showUnit: false } },
    { label: 'Témoin surchauffe', icon: '⚠', el: { type: 'indicator', w: 60, h: 70, sensor: 'CPUTemperature', threshold: 85, icon: 'temp',
      onColor: '#ff3b3b', blink: true, label: 'HOT' } },
    { label: 'Graphique', icon: '📈', el: { type: 'graph', w: 300, h: 90, sensor: 'CPULoad', style: 'area', points: 60, color: '#7df9ff', glow: true } },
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
