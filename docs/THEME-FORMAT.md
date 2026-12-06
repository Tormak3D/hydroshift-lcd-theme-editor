# Format `theme.json` (version 1)

Un thème est un dossier `themes/<id>/` contenant un `theme.json` et ses éventuels fichiers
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

### `ring` (jauge circulaire)
`sensor`, `min`, `max`, `sweep` (angle couvert, 360 = cercle complet, 270 = jauge classique, 180 = demi-cercle),
`startAngle` (optionnel), `thickness`, `cap` (`round`/`butt`), `color`, `trackColor`, `glow`,
centre : `showValue`, `valueSize`, `valueColor`, `textGlow`, `decimals`, `showUnit`, `unitSize`, `label`, `labelSize`, `labelColor`.

### `bar`
`sensor`, `min`, `max`, `orientation` (`horizontal`/`vertical`), `color` ou `colors` (dégradé),
`trackColor`, `radius`, `glow`.

### `panel`
Cadre décoratif : `fill`, `borderWidth`, `borderColor`, `radius`, `blur` (flou de l'arrière-plan).

### `image`
`src`, `fit`.

## Prévu (étape 3)
`rules` (changements par seuil, avec hystérésis) et liaisons continues (une propriété qui suit un capteur).
