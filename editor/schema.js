/*
 * Editor schema: which properties each element type exposes, and presets for the palette.
 * Field kinds: number, range, text, textarea, color, select, sensor, font, check, file
 */
(function (global) {
  'use strict';

  var SENSORS = [
    ['CPUTemperature', t('Température CPU')], ['CPULoad', t('Charge CPU')],
    ['GPUTemperature', t('Température GPU')], ['GPULoad', t('Charge GPU')],
    ['RAM', t('RAM')], ['CPUPower', t('Puissance CPU')],
    ['PumpRPM', t('Vitesse pompe')], ['CoolantTemp', t('Température liquide')]
  ];
  var SENSOR_RANGE = {
    CPUTemperature: [20, 100], CPULoad: [0, 100], GPUTemperature: [20, 100], GPULoad: [0, 100],
    RAM: [0, 100], CPUPower: [0, 300], PumpRPM: [0, 3200], CoolantTemp: [20, 50]
  };
  var SLOTS = ['', 'Atmosphere', 'PlanetCity', 'Radio', 'Robot', 'Steampunk', 'Time'];

  var GEOMETRY = { title: t('Position'), fields: [
    { key: 'x', label: t('X'), kind: 'number', half: true }, { key: 'y', label: t('Y'), kind: 'number', half: true },
    { key: 'w', label: t('Largeur'), kind: 'number', half: true, min: 1 }, { key: 'h', label: t('Hauteur'), kind: 'number', half: true, min: 1 },
    { key: 'rotate', label: t('Rotation (°)'), kind: 'number', half: true }, { key: 'opacity', label: t('Opacité'), kind: 'range', min: 0, max: 1, step: 0.05, def: 1, half: true }
  ] };

  var TEXT_STYLE = { title: t('Texte'), fields: [
    { key: 'font', label: t('Police'), kind: 'font' },
    { key: 'size', label: t('Taille'), kind: 'number', half: true, def: 24 },
    { key: 'weight', label: t('Graisse'), kind: 'select', half: true, options: [['normal', t('Normal')], ['bold', t('Gras')]] },
    { key: 'color', label: t('Couleur'), kind: 'color', def: '#ffffff' },
    { key: 'align', label: t('Alignement'), kind: 'select', options: [['left', t('Gauche')], ['center', t('Centre')], ['right', t('Droite')]], def: 'center', half: true },
    { key: 'letterSpacing', label: t('Espacement'), kind: 'number', half: true, def: 0 },
    { key: 'glow', label: t('Halo'), kind: 'color', optional: true },
    { key: 'glowSize', label: t('Taille du halo'), kind: 'number', def: 8 }
  ] };

  var TEXT_FX = { title: t('Effets du texte'), fields: [
    { key: 'italic', label: t('Italique'), kind: 'check', half: true, def: false },
    { key: 'uppercase', label: t('Majuscules'), kind: 'check', half: true, def: false },
    { key: 'outline', label: t('Contour'), kind: 'color', optional: true },
    { key: 'outlineWidth', label: t('Épaisseur du contour'), kind: 'number', def: 1, min: 0, step: 0.5 },
    { key: 'shadow', label: t('Ombre portée'), kind: 'color', optional: true },
    { key: 'shadowX', label: t('Décalage X'), kind: 'number', half: true, def: 2 },
    { key: 'shadowY', label: t('Décalage Y'), kind: 'number', half: true, def: 2 },
    { key: 'shadowBlur', label: t('Flou de l’ombre'), kind: 'number', def: 4, min: 0 },
    { key: 'gradient', label: t('Dégradé : 2ᵉ couleur (la 1ʳᵉ est la couleur du texte)'), kind: 'color', optional: true },
    { key: 'gradientAngle', label: t('Angle du dégradé (°)'), kind: 'number', def: 180 },
    { key: 'textFx', label: t('Effet animé'), kind: 'select', options: [['', t('Aucun')], ['pulse', t('Pulsation')],
      ['flicker', t('Néon qui grésille')], ['glitch', t('Glitch')], ['wave', t('Vague')]] },
    { key: 'textFxSpeed', label: t('Durée d’un cycle (s)'), kind: 'number', optional: true, min: 0.1, step: 0.1 },
    { key: 'glitchColor1', label: t('Glitch : couleur 1'), kind: 'color', half: true, def: '#ff00c1' },
    { key: 'glitchColor2', label: t('Glitch : couleur 2'), kind: 'color', half: true, def: '#00fff9' }
  ] };

  var SENSOR_RANGE_GROUP = { title: t('Capteur'), fields: [
    { key: 'sensor', label: t('Capteur'), kind: 'sensor' },
    { key: 'min', label: t('Min'), kind: 'number', half: true, def: 0 },
    { key: 'max', label: t('Max'), kind: 'number', half: true, def: 100 }
  ] };

  var ZONES = { key: 'zones', label: t('Zones de couleur (à partir de la valeur…)'), kind: 'zones' };
  var ANIMATION = { key: 'animation', label: t('Animation'), kind: 'select', options: [['spring', t('Ressort (dépasse un peu)')], ['smooth', t('Douce')], ['none', t('Aucune')]] };
  var PEAK_HOLD = { key: 'peakHold', label: t('Mémoire du maximum (secondes, 0 = non)'), kind: 'number', def: 0, min: 0, max: 600 };
  var PEAK_COLOR = { key: 'peakColor', label: t('Couleur du repère maximum'), kind: 'color', def: '#ffe100' };
  var ICONS = [['warning', t('⚠ Attention')], ['temp', t('🌡 Température')], ['fan', t('Ventilateur')], ['bolt', t('⚡ Puissance')], ['drop', t('💧 Liquide')],
    ['engine', t('Moteur')], ['cpu', t('Processeur')], ['pump', t('Pompe')], ['circle', t('● Rond')]];
  var DIRECTION = { key: 'direction', label: t('Sens'), kind: 'select', options: [['cw', t('Gauche → droite (horaire)')], ['ccw', t('Droite → gauche (miroir)')]], def: 'cw' };

  var TYPES = {
    text: { label: t('Texte'), icon: 'T', groups: [
      { title: t('Contenu'), fields: [{ key: 'text', label: t('Texte'), kind: 'textarea' }] }, TEXT_STYLE, TEXT_FX, GEOMETRY] },

    clock: { label: t('Horloge'), icon: '◷', groups: [
      { title: t('Format'), fields: [{ key: 'format', label: t('Format'), kind: 'select', options: [
        ['HH:mm', t('23:59')], ['HH:mm:ss', t('23:59:59')], ['hh:mm A', t('11:59 PM')], ['DD/MM', t('31/12')],
        ['DD/MM/YYYY', t('31/12/2026')], ['ddd DD/MM', t('LUN 31/12')], ['ddd', t('LUN')]], allowCustom: true }] },
      TEXT_STYLE, TEXT_FX, GEOMETRY] },

    value: { label: t('Valeur'), icon: '42', groups: [
      { title: t('Capteur'), fields: [
        { key: 'sensor', label: t('Capteur'), kind: 'sensor' },
        { key: 'decimals', label: t('Décimales'), kind: 'number', half: true, def: 0, min: 0, max: 2 },
        { key: 'showUnit', label: t('Afficher l\'unité'), kind: 'check', def: true, half: true },
        { key: 'unitSize', label: t('Taille unité'), kind: 'number', optional: true },
        { key: 'label', label: t('Libellé'), kind: 'text' },
        { key: 'labelSize', label: t('Taille libellé'), kind: 'number', half: true, optional: true },
        { key: 'labelColor', label: t('Couleur libellé'), kind: 'color', optional: true }] },
      TEXT_STYLE, TEXT_FX, GEOMETRY] },

    ring: { label: t('Jauge circulaire'), icon: '◔', groups: [
      SENSOR_RANGE_GROUP,
      { title: t('Jauge'), fields: [
        { key: 'sweep', label: t('Angle couvert'), kind: 'select', options: [[360, t('Cercle (360°)')], [270, t('Classique (270°)')], [240, t('240°')], [180, t('Demi-cercle (180°)')], [90, t('Quart (90°)')]], def: 270, numeric: true, allowCustom: true },
        DIRECTION,
        { key: 'startAngle', label: t('Angle de départ (°)'), kind: 'number', optional: true },
        { key: 'thickness', label: t('Épaisseur'), kind: 'number', half: true, def: 14 },
        { key: 'cap', label: t('Extrémités'), kind: 'select', half: true, options: [['round', t('Arrondies')], ['butt', t('Droites')]], def: 'round' },
        { key: 'segments', label: t('Segments (0 = continu)'), kind: 'number', half: true, def: 0, min: 0, max: 120 },
        { key: 'segmentGap', label: t('Écart segments (°)'), kind: 'number', half: true, def: 3 },
        { key: 'color', label: t('Couleur'), kind: 'color', def: '#ff4fd8' },
        { key: 'trackColor', label: t('Couleur du fond'), kind: 'color', def: 'rgba(255,255,255,0.15)' },
        { key: 'glow', label: t('Halo'), kind: 'color', optional: true },
        ZONES, ANIMATION] },
      { title: t('Centre'), fields: [
        { key: 'showValue', label: t('Afficher la valeur'), kind: 'check', def: true },
        { key: 'label', label: t('Libellé'), kind: 'text' },
        { key: 'labelColor', label: t('Couleur libellé'), kind: 'color', def: '#7df9ff' },
        { key: 'font', label: t('Police'), kind: 'font' },
        { key: 'valueSize', label: t('Taille valeur'), kind: 'number', half: true, optional: true },
        { key: 'unitSize', label: t('Taille unité'), kind: 'number', half: true, optional: true },
        { key: 'valueColor', label: t('Couleur valeur'), kind: 'color', def: '#ffffff' },
        { key: 'textGlow', label: t('Halo du texte'), kind: 'color', optional: true },
        { key: 'decimals', label: t('Décimales'), kind: 'number', half: true, def: 0 },
        { key: 'showUnit', label: t('Unité'), kind: 'check', def: true, half: true }] },
      GEOMETRY] },

    bar: { label: t('Barre'), icon: '▬', groups: [
      SENSOR_RANGE_GROUP,
      { title: t('Barre'), fields: [
        { key: 'orientation', label: t('Orientation'), kind: 'select', options: [['horizontal', t('Horizontale')], ['vertical', t('Verticale')]], def: 'horizontal' },
        { key: 'reverse', label: t('Inverser le sens (droite → gauche / haut → bas)'), kind: 'check', def: false },
        { key: 'colors', label: t('Couleurs (dégradé)'), kind: 'colors' },
        { key: 'trackColor', label: t('Couleur du fond'), kind: 'color', def: 'rgba(255,255,255,0.18)' },
        { key: 'radius', label: t('Arrondi'), kind: 'number', optional: true },
        { key: 'glow', label: t('Halo'), kind: 'color', optional: true },
        ZONES, ANIMATION, PEAK_HOLD, PEAK_COLOR] },
      GEOMETRY] },

    dial: { label: t('Compteur à aiguille'), icon: '⏲', groups: [
      SENSOR_RANGE_GROUP,
      { title: t('Cadran'), fields: [
        { key: 'sweep', label: t('Angle couvert'), kind: 'select', options: [[270, t('270°')], [240, t('240° (compteur)')], [180, t('Demi-cercle')], [120, t('120°')], [90, t('Quart (90°)')]], def: 240, numeric: true, allowCustom: true },
        DIRECTION,
        { key: 'startAngle', label: t('Angle de départ (°)'), kind: 'number', optional: true },
        { key: 'faceColor', label: t('Fond du cadran'), kind: 'color', optional: true },
        { key: 'faceBorder', label: t('Bord du cadran'), kind: 'color', optional: true },
        { key: 'arcColor', label: t('Arc'), kind: 'color', optional: true },
        { key: 'arcWidth', label: t('Épaisseur arc'), kind: 'number', def: 4 },
        ZONES] },
      { title: t('Graduations'), fields: [
        { key: 'majorTicks', label: t('Graduations principales'), kind: 'number', half: true, def: 8, min: 1, max: 30 },
        { key: 'minorTicks', label: t('Subdivisions'), kind: 'number', half: true, def: 4, min: 1, max: 10 },
        { key: 'tickLength', label: t('Longueur'), kind: 'number', half: true, optional: true },
        { key: 'tickColor', label: t('Couleur'), kind: 'color', def: '#ffffff' },
        { key: 'zonesOnTicks', label: t('Colorer selon les zones'), kind: 'check', def: true },
        { key: 'showNumbers', label: t('Afficher les nombres'), kind: 'check', def: true },
        { key: 'numberSize', label: t('Taille nombres'), kind: 'number', half: true, optional: true },
        { key: 'numberDivisor', label: t('Diviser par (×1000…)'), kind: 'number', half: true, def: 1 },
        { key: 'numberColor', label: t('Couleur nombres'), kind: 'color', def: '#ffffff' },
        { key: 'font', label: t('Police'), kind: 'font' }] },
      { title: t('Aiguille'), fields: [
        { key: 'needleStyle', label: t('Forme'), kind: 'select', options: [['classic', t('Classique')], ['triangle', t('Triangle')], ['line', t('Trait')], ['thin', t('Fine')]], def: 'classic' },
        { key: 'needleColor', label: t('Couleur'), kind: 'color', def: '#ff3b3b' },
        { key: 'needleLength', label: t('Longueur'), kind: 'range', min: 0.3, max: 1, step: 0.02, def: 0.82 },
        { key: 'needleWidth', label: t('Largeur'), kind: 'number', half: true, optional: true },
        { key: 'hubSize', label: t('Moyeu'), kind: 'number', half: true, optional: true },
        { key: 'hubColor', label: t('Couleur moyeu'), kind: 'color', def: '#222222' },
        { key: 'needleGlow', label: t('Halo aiguille'), kind: 'color', optional: true },
        ANIMATION, PEAK_HOLD, PEAK_COLOR] },
      { title: t('Valeur'), fields: [
        { key: 'showValue', label: t('Afficher la valeur'), kind: 'check', def: true },
        { key: 'label', label: t('Libellé'), kind: 'text' },
        { key: 'labelColor', label: t('Couleur libellé'), kind: 'color', def: '#7df9ff' },
        { key: 'labelPosition', label: t('Position libellé'), kind: 'range', min: -0.9, max: 0.9, step: 0.02, def: -0.32 },
        { key: 'valueSize', label: t('Taille valeur'), kind: 'number', half: true, optional: true },
        { key: 'decimals', label: t('Décimales'), kind: 'number', half: true, def: 0 },
        { key: 'valueColor', label: t('Couleur valeur'), kind: 'color', def: '#ffffff' },
        { key: 'valuePosition', label: t('Position valeur'), kind: 'range', min: -0.9, max: 0.95, step: 0.02, def: 0.55 },
        { key: 'textGlow', label: t('Halo du texte'), kind: 'color', optional: true },
        { key: 'showUnit', label: t('Unité'), kind: 'check', def: true }] },
      GEOMETRY] },

    segments: { label: t('Barre LED'), icon: '▤', groups: [
      SENSOR_RANGE_GROUP,
      { title: t('LED'), fields: [
        { key: 'count', label: t('Nombre de LED'), kind: 'number', half: true, def: 20, min: 1, max: 100 },
        { key: 'gap', label: t('Écart (px)'), kind: 'number', half: true, def: 3 },
        { key: 'orientation', label: t('Orientation'), kind: 'select', options: [['horizontal', t('Horizontale')], ['vertical', t('Verticale')]], def: 'horizontal' },
        { key: 'reverse', label: t('Inverser le sens'), kind: 'check', def: false },
        { key: 'shape', label: t('Forme'), kind: 'select', options: [['rect', t('Rectangle')], ['round', t('Arrondie')], ['skew', t('Penchée (sport)')]], def: 'rect' },
        { key: 'color', label: t('Couleur allumée'), kind: 'color', def: '#36ff7a' },
        { key: 'offColor', label: t('Couleur éteinte'), kind: 'color', def: 'rgba(255,255,255,0.08)' },
        { key: 'glow', label: t('Halo'), kind: 'color', optional: true, auto: true },
        ZONES, PEAK_HOLD] },
      GEOMETRY] },

    digital: { label: t('Afficheur digital'), icon: '8.', groups: [
      { title: t('Capteur'), fields: [
        { key: 'sensor', label: t('Capteur'), kind: 'sensor' },
        { key: 'digits', label: t('Chiffres'), kind: 'number', half: true, def: 3, min: 1, max: 8 },
        { key: 'decimals', label: t('Décimales'), kind: 'number', half: true, def: 0, min: 0, max: 3 },
        { key: 'showUnit', label: t('Unité'), kind: 'check', def: true }] },
      { title: t('Afficheur'), fields: [
        { key: 'color', label: t('Couleur'), kind: 'color', def: '#ff3b3b' },
        { key: 'offColor', label: t('Segments éteints'), kind: 'color', def: 'rgba(255,255,255,0.07)' },
        { key: 'unitColor', label: t('Couleur unité'), kind: 'color', optional: true },
        { key: 'thickness', label: t('Épaisseur segments'), kind: 'number', half: true, def: 12 },
        { key: 'skew', label: t('Inclinaison (°)'), kind: 'number', half: true, def: 8 },
        { key: 'align', label: t('Alignement'), kind: 'select', options: [['left', t('Gauche')], ['center', t('Centre')], ['right', t('Droite')]], def: 'center' },
        { key: 'glow', label: t('Halo'), kind: 'color', optional: true, auto: true },
        { key: 'font', label: t('Police de l\'unité'), kind: 'font' },
        ZONES] },
      GEOMETRY] },

    graph: { label: t('Graphique'), icon: '📈', groups: [
      SENSOR_RANGE_GROUP,
      { title: t('Graphique'), fields: [
        { key: 'style', label: t('Style'), kind: 'select', options: [['area', t('Aire')], ['line', t('Ligne')], ['bars', t('Barres')]], def: 'area' },
        { key: 'points', label: t('Historique (points ≈ secondes)'), kind: 'number', def: 60, min: 5, max: 600 },
        { key: 'color', label: t('Couleur'), kind: 'color', def: '#7df9ff' },
        { key: 'lineWidth', label: t('Épaisseur'), kind: 'number', half: true, def: 2 },
        { key: 'fillOpacity', label: t('Opacité aire'), kind: 'range', min: 0, max: 1, step: 0.05, def: 0.45 },
        { key: 'gridColor', label: t('Grille'), kind: 'color', optional: true },
        { key: 'glow', label: t('Lueur'), kind: 'check', def: false },
        ZONES] },
      GEOMETRY] },

    linear: { label: t('Jauge linéaire'), icon: '⊢', groups: [
      SENSOR_RANGE_GROUP,
      { title: t('Échelle'), fields: [
        { key: 'orientation', label: t('Orientation'), kind: 'select', options: [['horizontal', t('Horizontale')], ['vertical', t('Verticale')]], def: 'horizontal' },
        { key: 'reverse', label: t('Inverser le sens'), kind: 'check', def: false },
        { key: 'bandWidth', label: t('Épaisseur bande'), kind: 'number', half: true, optional: true },
        { key: 'trackColor', label: t('Couleur bande'), kind: 'color', def: 'rgba(255,255,255,0.15)' },
        { key: 'majorTicks', label: t('Graduations'), kind: 'number', half: true, def: 5, min: 1, max: 30 },
        { key: 'minorTicks', label: t('Subdivisions'), kind: 'number', half: true, def: 4, min: 1, max: 10 },
        { key: 'tickLength', label: t('Longueur grad.'), kind: 'number', half: true, optional: true },
        { key: 'tickColor', label: t('Couleur graduations'), kind: 'color', def: '#ffffff' },
        { key: 'showNumbers', label: t('Afficher les nombres'), kind: 'check', def: true },
        { key: 'numberSize', label: t('Taille nombres'), kind: 'number', half: true, optional: true },
        { key: 'numberDivisor', label: t('Diviser par'), kind: 'number', half: true, def: 1 },
        { key: 'numberColor', label: t('Couleur nombres'), kind: 'color', def: '#ffffff' },
        { key: 'font', label: t('Police'), kind: 'font' },
        ZONES] },
      { title: t('Curseur'), fields: [
        { key: 'pointerStyle', label: t('Style'), kind: 'select', options: [['triangle', t('Flèche')], ['line', t('Trait')], ['fill', t('Remplissage (thermomètre)')]], def: 'triangle' },
        { key: 'pointerColor', label: t('Couleur'), kind: 'color', def: '#ff3b3b' },
        { key: 'pointerGlow', label: t('Halo'), kind: 'color', optional: true },
        ANIMATION, PEAK_HOLD, PEAK_COLOR] },
      GEOMETRY] },

    odometer: { label: t('Compteur à rouleaux'), icon: '🔢', groups: [
      { title: t('Capteur'), fields: [
        { key: 'sensor', label: t('Capteur'), kind: 'sensor' },
        { key: 'digits', label: t('Chiffres'), kind: 'number', half: true, def: 4, min: 1, max: 8 },
        { key: 'decimals', label: t('Décimales'), kind: 'number', half: true, def: 0, min: 0, max: 3 },
        { key: 'showUnit', label: t('Unité'), kind: 'check', def: true }] },
      { title: t('Rouleaux'), fields: [
        { key: 'color', label: t('Chiffres'), kind: 'color', def: '#f2f2f2' },
        { key: 'digitBg', label: t('Fond rouleaux'), kind: 'color', def: '#111111' },
        { key: 'decimalColor', label: t('Chiffres décimaux'), kind: 'color', def: '#ffffff' },
        { key: 'decimalBg', label: t('Fond décimales'), kind: 'color', def: '#c8102e' },
        { key: 'borderColor', label: t('Bordure'), kind: 'color', def: 'rgba(255,255,255,0.15)' },
        { key: 'unitColor', label: t('Couleur unité'), kind: 'color', optional: true },
        { key: 'gap', label: t('Écart'), kind: 'number', half: true, def: 3 },
        { key: 'radius', label: t('Arrondi'), kind: 'number', half: true, def: 4 },
        { key: 'font', label: t('Police'), kind: 'font' },
        ANIMATION] },
      GEOMETRY] },

    indicator: { label: t('Témoin lumineux'), icon: '⚠', groups: [
      { title: t('Déclenchement'), fields: [
        { key: 'sensor', label: t('Capteur'), kind: 'sensor' },
        { key: 'mode', label: t('S\'allume quand la valeur est'), kind: 'select', options: [['above', t('au-dessus du seuil')], ['below', t('en dessous du seuil')]], def: 'above' },
        { key: 'threshold', label: t('Seuil'), kind: 'number', half: true, def: 80, step: 'any' },
        { key: 'hysteresis', label: t('Hystérésis'), kind: 'number', half: true, def: 2, step: 'any' },
        { key: 'test', label: t('Toujours allumé (pour tester le rendu)'), kind: 'check', def: false }] },
      { title: t('Témoin'), fields: [
        { key: 'icon', label: t('Icône'), kind: 'select', options: ICONS, def: 'warning' },
        { key: 'filled', label: t('Icône pleine'), kind: 'check', def: false },
        { key: 'strokeWidth', label: t('Épaisseur trait'), kind: 'number', half: true, def: 1.8, step: 0.1 },
        { key: 'glowSize', label: t('Taille halo'), kind: 'number', half: true, def: 6 },
        { key: 'onColor', label: t('Couleur allumé'), kind: 'color', def: '#ff3b3b' },
        { key: 'offColor', label: t('Couleur éteint'), kind: 'color', def: 'rgba(255,255,255,0.14)' },
        { key: 'glow', label: t('Halo quand allumé'), kind: 'check', def: true },
        { key: 'blink', label: t('Clignote quand allumé'), kind: 'check', def: false },
        { key: 'blinkSpeed', label: t('Période clignotement (s)'), kind: 'number', def: 0.8, step: 0.1, min: 0.1 },
        { key: 'label', label: t('Texte sous l\'icône'), kind: 'text' },
        { key: 'labelSize', label: t('Taille texte'), kind: 'number', optional: true },
        { key: 'font', label: t('Police'), kind: 'font' }] },
      GEOMETRY] },

    panel: { label: t('Cadre'), icon: '▢', groups: [
      { title: t('Cadre'), fields: [
        { key: 'fill', label: t('Remplissage'), kind: 'color', def: 'rgba(0,0,0,0.45)' },
        { key: 'borderWidth', label: t('Bordure'), kind: 'number', half: true, def: 0 },
        { key: 'radius', label: t('Arrondi'), kind: 'number', half: true, def: 16 },
        { key: 'borderColor', label: t('Couleur bordure'), kind: 'color', optional: true },
        { key: 'blur', label: t('Flou arrière-plan'), kind: 'number', optional: true }] },
      GEOMETRY] },

    image: { label: t('Image'), icon: '▣', groups: [
      { title: t('Image'), fields: [
        { key: 'src', label: t('Fichier'), kind: 'file', accept: 'image/*' },
        { key: 'fit', label: t('Ajustement'), kind: 'select', options: [['contain', t('Contenir')], ['cover', t('Couvrir')], ['fill', t('Étirer')]], def: 'contain' }] },
      GEOMETRY] }
  };

  var BACKGROUND = [
    { title: t('Thème'), fields: [
      { key: 'name', label: t('Nom'), kind: 'text', target: 'theme' },
      { key: 'slot', label: t('Emplacement Style Express remplacé'), kind: 'select', target: 'theme',
        options: SLOTS.map(function (s) { return [s, s || t('(aucun)')]; }) }] },
    { title: t('Fond'), fields: [
      { key: 'type', label: t('Type'), kind: 'select', target: 'bg', options: [['color', t('Couleur unie')], ['image', t('Image')], ['gif', t('GIF animé')], ['video', t('Vidéo')]], def: 'color' },
      { key: 'src', label: t('Fichier'), kind: 'file', target: 'bg', accept: 'image/*,video/*', showIf: function (bg) { return bg.type && bg.type !== 'color'; } },
      { key: 'color', label: t('Couleur'), kind: 'color', target: 'bg', def: '#000000' },
      { key: 'fit', label: t('Ajustement'), kind: 'select', target: 'bg', options: [['cover', t('Couvrir')], ['contain', t('Contenir')], ['fill', t('Étirer')]], def: 'cover', showIf: function (bg) { return bg.type && bg.type !== 'color'; } },
      { key: 'playbackRate', label: t('Vitesse vidéo'), kind: 'range', target: 'bg', min: 0.25, max: 3, step: 0.05, def: 1, showIf: function (bg) { return bg.type === 'video'; } }] },
    { title: t('Filtres du fond'), fields: [
      { key: 'hue', label: t('Teinte (°)'), kind: 'range', target: 'filter', min: 0, max: 360, step: 1, def: 0 },
      { key: 'saturate', label: t('Saturation'), kind: 'range', target: 'filter', min: 0, max: 3, step: 0.05, def: 1 },
      { key: 'brightness', label: t('Luminosité'), kind: 'range', target: 'filter', min: 0, max: 2, step: 0.05, def: 1 },
      { key: 'blur', label: t('Flou (px)'), kind: 'range', target: 'filter', min: 0, max: 20, step: 0.5, def: 0 }] }
  ];

  // Palette: what "add" creates (centred, sensible defaults)
  var HOT = [{ from: 70, color: '#ffb02e' }, { from: 85, color: '#ff3b3b' }];
  var PRESETS = [
    { label: t('Compteur'), icon: '⏲', el: { type: 'dial', w: 220, h: 220, sensor: 'CPUTemperature', min: 20, max: 100, sweep: 240,
      majorTicks: 8, minorTicks: 4, faceColor: 'rgba(0,0,0,0.55)', faceBorder: 'rgba(255,255,255,0.25)', zones: HOT, label: t('CPU'), needleGlow: '#ff3b3b' } },
    { label: t('Compteur miroir'), icon: '⏲', el: { type: 'dial', w: 220, h: 220, sensor: 'GPUTemperature', min: 20, max: 100, sweep: 240, direction: 'ccw',
      majorTicks: 8, minorTicks: 4, faceColor: 'rgba(0,0,0,0.55)', faceBorder: 'rgba(255,255,255,0.25)', zones: HOT, label: t('GPU'), needleGlow: '#ff3b3b' } },
    { label: t('Compte-tours'), icon: '⏲', el: { type: 'dial', w: 240, h: 240, sensor: 'PumpRPM', min: 0, max: 3200, sweep: 270, majorTicks: 8, minorTicks: 5,
      numberDivisor: 100, zones: [{ from: 2800, color: '#ff3b3b' }], arcColor: 'rgba(255,255,255,0.3)', needleStyle: 'triangle', needleColor: '#ffb02e', label: 'PUMP RPM' } },
    { label: t('LED shift-light'), icon: '▤', el: { type: 'segments', w: 300, h: 22, sensor: 'CPULoad', count: 15, gap: 4, shape: 'skew',
      zones: [{ from: 60, color: '#ffe100' }, { from: 85, color: '#ff3b3b' }], glow: true } },
    { label: t('Arc segmenté'), icon: '◌', el: { type: 'ring', w: 200, h: 200, sensor: 'GPULoad', min: 0, max: 100, sweep: 270, thickness: 16, segments: 24,
      segmentGap: 3, cap: 'butt', color: '#36ff7a', zones: [{ from: 60, color: '#ffe100' }, { from: 85, color: '#ff3b3b' }], label: t('GPU') } },
    { label: t('Afficheur digital'), icon: '8.', el: { type: 'digital', w: 180, h: 70, sensor: 'CoolantTemp', digits: 3, decimals: 1, color: '#ff3b3b', glow: true } },
    { label: t('Jauge linéaire'), icon: '⊢', el: { type: 'linear', w: 260, h: 60, sensor: 'CoolantTemp', min: 20, max: 60, majorTicks: 4,
      zones: [{ from: 40, color: '#ffb02e' }, { from: 50, color: '#ff3b3b' }], pointerColor: '#ffffff', pointerGlow: '#ffffff', peakHold: 30 } },
    { label: t('Thermomètre'), icon: '🌡', el: { type: 'linear', w: 70, h: 220, orientation: 'vertical', sensor: 'CPUTemperature', min: 20, max: 100,
      majorTicks: 4, pointerStyle: 'fill', pointerColor: '#36c5ff', zones: [{ from: 70, color: '#ffb02e' }, { from: 85, color: '#ff3b3b' }], bandWidth: 14 } },
    { label: t('Compteur à rouleaux'), icon: '🔢', el: { type: 'odometer', w: 220, h: 56, sensor: 'PumpRPM', digits: 4, showUnit: false } },
    { label: t('Témoin surchauffe'), icon: '⚠', el: { type: 'indicator', w: 60, h: 70, sensor: 'CPUTemperature', threshold: 85, icon: 'temp',
      onColor: '#ff3b3b', blink: true, label: 'HOT' } },
    { label: t('Graphique'), icon: '📈', el: { type: 'graph', w: 300, h: 90, sensor: 'CPULoad', style: 'area', points: 60, color: '#7df9ff', glow: true } },
    { label: t('Jauge circulaire'), icon: '◔', el: { type: 'ring', w: 180, h: 180, sensor: 'CPUTemperature', min: 20, max: 100, sweep: 270, thickness: 14, color: '#ff4fd8', label: t('CPU') } },
    { label: t('Demi-jauge'), icon: '◠', el: { type: 'ring', w: 200, h: 200, sensor: 'GPULoad', min: 0, max: 100, sweep: 180, thickness: 16, color: '#7df9ff', label: t('GPU') } },
    { label: t('Barre horizontale'), icon: '▬', el: { type: 'bar', w: 240, h: 14, sensor: 'CPULoad', colors: ['#7df9ff', '#ff4fd8'] } },
    { label: t('Barre verticale'), icon: '▮', el: { type: 'bar', w: 18, h: 160, sensor: 'GPULoad', orientation: 'vertical', colors: ['#7df9ff', '#ff4fd8'] } },
    { label: t('Valeur'), icon: '42', el: { type: 'value', w: 140, h: 80, sensor: 'GPUTemperature', size: 48, label: t('GPU') } },
    { label: t('Texte'), icon: 'T', el: { type: 'text', w: 200, h: 40, text: t('Texte'), size: 28 } },
    { label: t('Heure'), icon: '◷', el: { type: 'clock', w: 220, h: 64, format: 'HH:mm', size: 54 } },
    { label: t('Date'), icon: '▦', el: { type: 'clock', w: 220, h: 34, format: 'ddd DD/MM', size: 24 } },
    { label: t('Cadre'), icon: '▢', el: { type: 'panel', w: 160, h: 120, fill: 'rgba(0,0,0,0.45)', borderWidth: 2, borderColor: 'rgba(125,249,255,0.6)', radius: 16 } },
    { label: t('Image'), icon: '▣', el: { type: 'image', w: 120, h: 120, fit: 'contain' } }
  ];

  global.HSSchema = { SENSORS: SENSORS, SENSOR_RANGE: SENSOR_RANGE, SLOTS: SLOTS, TYPES: TYPES, BACKGROUND: BACKGROUND, PRESETS: PRESETS };
})(window);
