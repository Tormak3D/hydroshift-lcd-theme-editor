# Format `theme.json` (version 1)

*Français · [English](THEME-FORMAT.en.md)*

Un thème est un dossier `<id>/` de la bibliothèque `%ProgramData%\HydroShift LCD Theme Editor\themes\` (commune à tous les utilisateurs du PC ; les exemples versionnés sont dans `examples/`) contenant un `theme.json` et ses éventuels fichiers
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
| `palette` | Couleurs favorites du thème (outil de l'éditeur, ignoré par le rendu). |
| `fonts` | Polices du thème : `[{ "family": "Orbitron", "src": "@shared/Orbitron.ttf" }]` (fichiers `.ttf`, `.otf`, `.woff`, `.woff2` de la bibliothèque commune ou du dossier du thème). `family` est le nom à mettre dans les champs `font`. Le nom est commun à toute la page : deux thèmes ne doivent pas donner le même nom à deux fichiers différents. |

## Chemins de fichiers

- `@shared/fond.mp4` : fichier de la bibliothèque commune `%ProgramData%\HydroShift LCD Theme Editor\media\`,
  partagée par tous les thèmes (c'est là que l'éditeur range les fichiers importés). À la publication, seuls les fichiers
  utilisés par un thème sont copiés sur l'écran ; un export `.zip` les met dans le dossier du thème pour qu'il reste autonome.
- `fond.mp4` : fichier du dossier du thème (thèmes plus anciens, thèmes importés en `.zip`).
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
`font` (police de L-Connect ou `family` d'une police du thème), `size`, `color`, `weight`, `align` (`left`/`center`/`right`),
`letterSpacing`, `glow` (couleur du halo), `glowSize`.

Effets de texte (`text`, `clock`, `value`) :
`italic`, `uppercase` (booléens) ; `outline` (couleur du contour), `outlineWidth` (px, défaut 1) ;
`shadow` (couleur de l'ombre portée), `shadowX`, `shadowY` (défaut 2), `shadowBlur` (défaut 4) ;
`gradient` (2ᵉ couleur d'un dégradé allant de `color` à `gradient`), `gradientAngle` (deg, défaut 180 = haut → bas) ;
`textFx` (effet animé : `pulse`, `flicker` néon qui grésille, `glitch`, `wave`), `textFxSpeed` (durée d'un cycle en s),
`glitchColor1`, `glitchColor2` (défaut `#ff00c1`, `#00fff9`).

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

## Effets communs
Tous les éléments (sauf `indicator`, qui a son propre clignotement) : `blink` (clignote), `blinkSpeed` (période en s).
Surtout utiles comme actions de règles.

## Règles dynamiques (`rules`)
Au niveau du thème. Quand les conditions sont vraies, les actions remplacent des propriétés d'éléments
ou du fond ; quand elles redeviennent fausses, tout revient à la normale.

```json
"rules": [
  { "id": "rule1", "name": "Surchauffe CPU", "enabled": true,
    "match": "all", "hysteresis": 3,
    "when": [ { "sensor": "CPUTemperature", "op": ">=", "value": 85 } ],
    "actions": [
      { "target": "status", "prop": "text", "value": "⚠ SURCHAUFFE" },
      { "target": "status", "prop": "blink", "value": true },
      { "target": "@background", "prop": "src", "value": "alerte.mp4" },
      { "target": "@background", "prop": "filter.hue", "value": 300 }
    ] }
]
```

| Champ | Rôle |
|---|---|
| `when` | Conditions : `sensor`, `op` (`>=`, `>`, `<=`, `<`), `value`. |
| `match` | `all` (toutes vraies, défaut) ou `any` (au moins une). |
| `hysteresis` | Marge de retour : active à 85, la règle ne s'éteint que sous 85 − 3 = 82. Évite le clignotement autour du seuil. |
| `actions` | `target` = `id` d'un élément ou `@background` ; `prop` = nom de propriété (chemin pointé possible : `filter.hue`) ; `value`. |
| `enabled` | `false` pour désactiver la règle sans la supprimer. |

Si plusieurs règles actives changent la même propriété, la dernière de la liste l'emporte.
Pour le fond, changer seulement `src` suffit : le type (image / vidéo) se déduit de l'extension.

## Liaisons continues (`bindings`)
Sur un élément ou sur `background` : une propriété suit un capteur en continu, par interpolation linéaire.

```json
"bindings": [
  { "prop": "opacity", "sensor": "GPULoad", "in": [0, 100], "out": [0.2, 1] },
  { "prop": "color", "sensor": "CPUTemperature", "in": [35, 95], "out": ["#36c5ff", "#ff3b3b"] }
]
```

`out` accepte des nombres ou deux couleurs (dégradé). Les valeurs hors de `in` sont bornées.
Les règles actives l'emportent sur les liaisons.
