# Format `theme.json` (version 1)

Un thème est un dossier `themes/<id>/` (tes thèmes, non versionnés ; les exemples versionnés sont dans `examples/`) contenant un `theme.json` et ses éventuels fichiers
(images, GIF, vidéos). L'écran fait **480 × 480 px** ; toutes les positions sont en pixels,
origine en haut à gauche.

```json
{
  "format": 1,
  "id": "mon-theme",
  "name": "Mon thème",
  "slot": "Robot",
  "background": { ... },
  "elements": [ ... ]
}
```

| Champ | Rôle |
|---|---|
| `id` | Identifiant unique (par défaut : nom du dossier). |
| `name` | Nom affiché dans les outils. |
| `slot` | Style Express remplacé : `Atmosphere`, `PlanetCity`, `Radio`, `Robot`, `Steampunk` ou `Time`. Un seul thème par emplacement. |

## Chemins de fichiers

- `fond.mp4` : fichier du dossier du thème.
- `@ga2v/media/xxx.webm` : fichier d'origine de L-Connect (`Assets/ga2v/`), non copié dans le dépôt.
- `https://…` / `data:` : utilisés tels quels.

## Fond (`background`)

| Champ | Valeurs | Défaut |
|---|---|---|
| `type` | `color`, `image`, `gif`, `video` | `color` |
| `src` | chemin du fichier | |
| `color` | couleur CSS (sous l'image/vidéo, ou fond uni) | `#000` |
| `fit` | `cover`, `contain`, `fill` | `cover` |
| `filter` | `{ "hue": deg, "saturate": n, "brightness": n, "blur": px }` | neutre |
| `playbackRate` | vitesse de la vidéo | `1` |

## Éléments (`elements`)

Champs communs : `id`, `name` (nom du calque, facultatif), `type`, `x`, `y`, `w`, `h`, `opacity` (0–1), `rotate` (deg), `hidden`.
L'ordre du tableau est l'ordre d'empilement (le dernier est au-dessus).

Style de texte commun (`text`, `clock`, `value`, centre de `ring`) :
`font`, `size`, `color`, `weight`, `align` (`left`/`center`/`right`), `letterSpacing`, `glow` (couleur du halo), `glowSize`.

### Capteurs (`sensor`)

`CPUTemperature`, `CPULoad`, `GPUTemperature`, `GPULoad`, `RAM`, `CPUPower`, `PumpRPM`, `CoolantTemp`.
L'unité vient de L-Connect (°C/°F selon tes réglages).

### `text`
`text` : texte libre (les retours à la ligne sont conservés).

### `clock`
`format` : jetons `HH` `hh` `mm` `ss` `A` (AM/PM) `DD` `MM` `YYYY` `ddd` (jour abrégé). Défaut `HH:mm`.

### `value`
Valeur d'un capteur. `sensor`, `decimals`, `showUnit`, `unit` (si absente), `unitSize`,
`label`, `labelSize`, `labelColor`.

### Zones de couleur (`zones`)
Disponible sur `ring`, `bar`, `dial`, `segments`, `digital`, `graph` :
`[{ "from": 70, "color": "#ffb02e" }, { "from": 85, "color": "#ff3b3b" }]`.
À partir de chaque valeur `from`, la couleur remplace `color`. Pour les éléments découpés (LED,
arc segmenté, graduations), chaque morceau prend la couleur de sa propre position : vert → jaune → rouge.

### Animation (`animation`)
`ring`, `bar`, `dial` : `spring` (dépasse légèrement puis revient, comme une aiguille), `smooth`, `none`.

### Mémoire du maximum (`peakHold`)
`dial`, `bar`, `segments`, `linear` : `peakHold` = durée en secondes (0 ou absent = désactivé).
Un repère reste sur la valeur la plus haute atteinte pendant cette durée (aiguille fantôme, trait ou
LED allumée), puis redescend. `peakColor` (défaut `#ffe100`) sauf pour `segments`, `peakWidth` pour `bar`.

### `ring` (jauge circulaire)
`sensor`, `min`, `max`, `sweep` (angle couvert, 360 = cercle complet, 270 = jauge classique, 180 = demi-cercle),
`direction` (`cw` gauche → droite, `ccw` miroir), `startAngle` (optionnel), `thickness`, `cap` (`round`/`butt`),
`segments` (nombre de segments, 0 = arc continu), `segmentGap` (écart en degrés),
`color`, `trackColor`, `glow`, `zones`, `animation`,
centre : `showValue`, `valueSize`, `valueColor`, `textGlow`, `decimals`, `showUnit`, `unitSize`, `label`, `labelSize`, `labelColor`.

### `bar`
`sensor`, `min`, `max`, `orientation` (`horizontal`/`vertical`), `reverse` (remplit depuis la droite / le haut),
`color` ou `colors` (dégradé), `zones` (couleur unie selon la valeur, remplace le dégradé),
`trackColor`, `radius`, `glow`, `animation`.

### `dial` (compteur à aiguille)
- Capteur : `sensor`, `min`, `max`.
- Cadran : `sweep` (défaut 240), `direction` (`cw` / `ccw` pour un compteur miroir), `startAngle`,
  `faceColor`, `faceBorder`, `arcColor`, `arcWidth`, `zones` (arcs colorés sur le bord).
- Graduations : `majorTicks` (8), `minorTicks` (subdivisions, 4), `tickLength`, `tickColor`, `zonesOnTicks`,
  `showNumbers`, `numberSize`, `numberColor`, `numberDivisor` (ex. 100 pour afficher 32 au lieu de 3200), `font`.
- Aiguille : `needleStyle` (`classic`, `triangle`, `line`, `thin`), `needleColor`, `needleLength` (0–1 du rayon),
  `needleWidth`, `needleGlow`, `hubSize`, `hubColor`, `animation` (défaut `spring`).
- Texte : `label`, `labelColor`, `labelSize`, `labelPosition` (−1…1 du rayon, négatif = au-dessus du centre),
  `showValue`, `valueSize`, `valueColor` (suit les zones sauf si `valueZones: false`), `valuePosition`,
  `decimals`, `showUnit`, `unitSize`, `textGlow`.

### `segments` (barre LED)
`sensor`, `min`, `max`, `count` (20), `gap` (px), `orientation`, `reverse`, `shape` (`rect`, `round`, `skew`),
`radius`, `color`, `offColor` (LED éteintes), `zones`, `glow` (couleur, ou `true` = couleur de chaque LED).

### `digital` (afficheur 7 segments)
`sensor`, `digits` (3), `decimals`, `thickness`, `skew` (inclinaison en degrés), `color`, `offColor`
(segments éteints visibles en fantôme), `zones`, `glow` (couleur ou `true`), `showUnit`, `unit`, `unitColor`,
`font` (de l'unité), `align`.

### `graph` (historique)
`sensor`, `min`, `max`, `points` (nombre de mesures gardées, une par mise à jour des capteurs, ≈ 1 s),
`style` (`area`, `line`, `bars`), `color`, `zones` (couleur selon la dernière valeur), `lineWidth`,
`fillOpacity`, `barGap`, `gridColor`, `glow` (`true`/`false`).

### `linear` (jauge linéaire / thermomètre)
`sensor`, `min`, `max`, `orientation`, `reverse`, `bandWidth`, `trackColor`, `zones` (bandes colorées),
`majorTicks` (5), `minorTicks` (4), `tickLength`, `tickColor`, `showNumbers`, `numberSize`, `numberColor`,
`numberDivisor`, `font`, `pointerStyle` (`triangle`, `line`, `fill` = bande remplie comme un thermomètre),
`pointerColor` (suit les zones), `pointerGlow`, `animation`, `peakHold`, `peakColor`.

### `odometer` (compteur à rouleaux)
`sensor`, `digits` (4), `decimals` (rouleaux rouges à droite), `color`, `digitBg`, `decimalColor`, `decimalBg`,
`borderColor`, `radius`, `gap`, `font`, `showUnit`, `unit`, `unitColor`, `animation` (défaut `smooth`).

### `indicator` (témoin lumineux)
`sensor`, `mode` (`above` / `below`), `threshold`, `hysteresis` (défaut 2 : s'éteint seulement une fois
revenu à seuil − 2, évite le clignotement autour du seuil), `icon` (`warning`, `temp`, `fan`, `bolt`, `drop`,
`engine`, `cpu`, `pump`, `circle`), `filled`, `strokeWidth`, `onColor`, `offColor`, `glow`, `glowSize`,
`blink`, `blinkSpeed` (s), `label`, `labelSize`, `font`, `test` (toujours allumé, pour régler le rendu).

### `panel`
Cadre décoratif : `fill`, `borderWidth`, `borderColor`, `radius`, `blur` (flou de l'arrière-plan).

### `image`
`src`, `fit`.

## Prévu (étape 3)
`rules` (changements par seuil, avec hystérésis) et liaisons continues (une propriété qui suit un capteur).
