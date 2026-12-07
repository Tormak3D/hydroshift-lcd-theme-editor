# `theme.json` format (version 1)

*[Français](THEME-FORMAT.fr.md) · English*

A theme is a folder `<id>/` in the library `%ProgramData%\HydroShift LCD Theme Editor\themes\` (shared by every user of the PC; the versioned examples are in `examples/`) holding a `theme.json` and its files, if any
(images, GIFs, videos). The screen is **480 × 480 px**; all positions are in pixels,
origin at the top left.

```json
{
  "format": 1,
  "id": "my-theme",
  "name": "My theme",
  "slot": "Robot",
  "background": { ... },
  "elements": [ ... ]
}
```

| Field | Role |
|---|---|
| `id` | Unique identifier (default: folder name). |
| `name` | Name shown in the tools. |
| `slot` | Style Express replaced: `Atmosphere`, `PlanetCity`, `Radio`, `Robot`, `Steampunk` or `Time`. One theme per slot. |
| `palette` | Theme favorite colors (editor tool, ignored by the renderer). |
| `fonts` | Theme fonts: `[{ "family": "Orbitron", "src": "@shared/Orbitron.ttf" }]` (`.ttf`, `.otf`, `.woff`, `.woff2` files from the shared library or the theme folder). `family` is the name to put in the `font` fields. The name is shared by the whole page: two themes must not give the same name to two different files. |

## File paths

- `@shared/background.mp4`: file in the shared library `%ProgramData%\HydroShift LCD Theme Editor\media\`,
  shared by all themes (that is where the editor stores imported files). When publishing, only the files
  used by a theme are copied to the screen; a `.zip` export puts them in the theme folder so it stays self-contained.
- `background.mp4`: file in the theme folder (older themes, themes imported as `.zip`).
- `@ga2v/media/xxx.webm`: original L-Connect file (`Assets/ga2v/`), not copied into the repository.
- `https://…` / `data:`: used as is.

## Background (`background`)

| Field | Values | Default |
|---|---|---|
| `type` | `color`, `image`, `gif`, `video` | `color` |
| `src` | file path | |
| `color` | CSS color (under the image/video, or solid background) | `#000` |
| `fit` | `cover`, `contain`, `fill` | `cover` |
| `filter` | `{ "hue": deg, "saturate": n, "brightness": n, "blur": px }` | neutral |
| `playbackRate` | video speed | `1` |

## Elements (`elements`)

Common fields: `id`, `name` (layer name, optional), `type`, `x`, `y`, `w`, `h`, `opacity` (0–1), `rotate` (deg), `hidden`.
The array order is the stacking order (the last one is on top).

Common text style (`text`, `clock`, `value`, center of `ring`):
`font` (L-Connect font or `family` of a theme font), `size`, `color`, `weight`, `align` (`left`/`center`/`right`),
`letterSpacing`, `glow` (glow color), `glowSize`.

Text effects (`text`, `clock`, `value`):
`italic`, `uppercase` (booleans); `outline` (outline color), `outlineWidth` (px, default 1);
`shadow` (drop shadow color), `shadowX`, `shadowY` (default 2), `shadowBlur` (default 4);
`gradient` (2nd color of a gradient from `color` to `gradient`), `gradientAngle` (deg, default 180 = top → bottom);
`textFx` (animated effect: `pulse`, `flicker` flickering neon, `glitch`, `wave`), `textFxSpeed` (cycle duration in s),
`glitchColor1`, `glitchColor2` (default `#ff00c1`, `#00fff9`).

### Sensors (`sensor`)

`CPUTemperature`, `CPULoad`, `GPUTemperature`, `GPULoad`, `RAM`, `CPUPower`, `PumpRPM`, `CoolantTemp`.
The unit comes from L-Connect (°C/°F depending on your settings).

### `text`
`text`: free text (line breaks are kept).

### `clock`
`format`: tokens `HH` `hh` `mm` `ss` `A` (AM/PM) `DD` `MM` `YYYY` `ddd` (short day name). Default `HH:mm`.

### `value`
A sensor value. `sensor`, `decimals`, `showUnit`, `unit` (if missing), `unitSize`,
`label`, `labelSize`, `labelColor`.

### Color zones (`zones`)
Available on `ring`, `bar`, `dial`, `segments`, `digital`, `graph`:
`[{ "from": 70, "color": "#ffb02e" }, { "from": 85, "color": "#ff3b3b" }]`.
From each `from` value on, the color replaces `color`. For split elements (LEDs,
segmented arc, ticks), each piece takes the color of its own position: green → yellow → red.

### Animation (`animation`)
`ring`, `bar`, `dial`: `spring` (overshoots slightly then settles, like a needle), `smooth`, `none`.

### Peak hold (`peakHold`)
`dial`, `bar`, `segments`, `linear`: `peakHold` = duration in seconds (0 or missing = off).
A marker stays on the highest value reached for that long (ghost needle, line or
lit LED), then comes back down. `peakColor` (default `#ffe100`) except for `segments`, `peakWidth` for `bar`.

### `ring` (circular gauge)
`sensor`, `min`, `max`, `sweep` (angle covered, 360 = full circle, 270 = classic gauge, 180 = half circle),
`direction` (`cw` left → right, `ccw` mirrored), `startAngle` (optional), `thickness`, `cap` (`round`/`butt`),
`segments` (number of segments, 0 = continuous arc), `segmentGap` (gap in degrees),
`color`, `trackColor`, `glow`, `zones`, `animation`,
center: `showValue`, `valueSize`, `valueColor`, `textGlow`, `decimals`, `showUnit`, `unitSize`, `label`, `labelSize`, `labelColor`.

### `bar`
`sensor`, `min`, `max`, `orientation` (`horizontal`/`vertical`), `reverse` (fills from the right / the top),
`color` or `colors` (gradient), `zones` (solid color depending on the value, replaces the gradient),
`trackColor`, `radius`, `glow`, `animation`.

### `dial` (needle gauge)
- Sensor: `sensor`, `min`, `max`.
- Dial: `sweep` (default 240), `direction` (`cw` / `ccw` for a mirrored gauge), `startAngle`,
  `faceColor`, `faceBorder`, `arcColor`, `arcWidth`, `zones` (colored arcs on the rim).
- Ticks: `majorTicks` (8), `minorTicks` (subdivisions, 4), `tickLength`, `tickColor`, `zonesOnTicks`,
  `showNumbers`, `numberSize`, `numberColor`, `numberDivisor` (e.g. 100 to show 32 instead of 3200), `font`.
- Needle: `needleStyle` (`classic`, `triangle`, `line`, `thin`), `needleColor`, `needleLength` (0–1 of the radius),
  `needleWidth`, `needleGlow`, `hubSize`, `hubColor`, `animation` (default `spring`).
- Text: `label`, `labelColor`, `labelSize`, `labelPosition` (−1…1 of the radius, negative = above the center),
  `showValue`, `valueSize`, `valueColor` (follows the zones unless `valueZones: false`), `valuePosition`,
  `decimals`, `showUnit`, `unitSize`, `textGlow`.

### `segments` (LED bar)
`sensor`, `min`, `max`, `count` (20), `gap` (px), `orientation`, `reverse`, `shape` (`rect`, `round`, `skew`),
`radius`, `color`, `offColor` (unlit LEDs), `zones`, `glow` (color, or `true` = color of each LED).

### `digital` (7-segment display)
`sensor`, `digits` (3), `decimals`, `thickness`, `skew` (slant in degrees), `color`, `offColor`
(unlit segments visible as ghosts), `zones`, `glow` (color or `true`), `showUnit`, `unit`, `unitColor`,
`font` (of the unit), `align`.

### `graph` (history)
`sensor`, `min`, `max`, `points` (number of samples kept, one per sensor update, ≈ 1 s),
`style` (`area`, `line`, `bars`), `color`, `zones` (color from the latest value), `lineWidth`,
`fillOpacity`, `barGap`, `gridColor`, `glow` (`true`/`false`).

### `linear` (linear gauge / thermometer)
`sensor`, `min`, `max`, `orientation`, `reverse`, `bandWidth`, `trackColor`, `zones` (colored bands),
`majorTicks` (5), `minorTicks` (4), `tickLength`, `tickColor`, `showNumbers`, `numberSize`, `numberColor`,
`numberDivisor`, `font`, `pointerStyle` (`triangle`, `line`, `fill` = filled band like a thermometer),
`pointerColor` (follows the zones), `pointerGlow`, `animation`, `peakHold`, `peakColor`.

### `odometer` (rolling counter)
`sensor`, `digits` (4), `decimals` (red rollers on the right), `color`, `digitBg`, `decimalColor`, `decimalBg`,
`borderColor`, `radius`, `gap`, `font`, `showUnit`, `unit`, `unitColor`, `animation` (default `smooth`).

### `indicator` (indicator light)
`sensor`, `mode` (`above` / `below`), `threshold`, `hysteresis` (default 2: turns off only once
back to threshold − 2, prevents flickering around the threshold), `icon` (`warning`, `temp`, `fan`, `bolt`, `drop`,
`engine`, `cpu`, `pump`, `circle`), `filled`, `strokeWidth`, `onColor`, `offColor`, `glow`, `glowSize`,
`blink`, `blinkSpeed` (s), `label`, `labelSize`, `font`, `test` (always on, to tune the look).

### `panel`
Decorative frame: `fill`, `borderWidth`, `borderColor`, `radius`, `blur` (backdrop blur).

### `image`
`src`, `fit`.

## Common effects
Every element (except `indicator`, which has its own blinking): `blink` (blinks), `blinkSpeed` (period in s).
Mostly useful as rule actions.

## Dynamic rules (`rules`)
At theme level. When the conditions are true, the actions replace properties of elements
or of the background; when they become false again, everything goes back to normal.

```json
"rules": [
  { "id": "rule1", "name": "CPU overheat", "enabled": true,
    "match": "all", "hysteresis": 3,
    "when": [ { "sensor": "CPUTemperature", "op": ">=", "value": 85 } ],
    "actions": [
      { "target": "status", "prop": "text", "value": "⚠ OVERHEAT" },
      { "target": "status", "prop": "blink", "value": true },
      { "target": "@background", "prop": "src", "value": "alert.mp4" },
      { "target": "@background", "prop": "filter.hue", "value": 300 }
    ] }
]
```

| Field | Role |
|---|---|
| `when` | Conditions: `sensor`, `op` (`>=`, `>`, `<=`, `<`), `value`. |
| `match` | `all` (all true, default) or `any` (at least one). |
| `hysteresis` | Return margin: active at 85, the rule only turns off below 85 − 3 = 82. Prevents flickering around the threshold. |
| `actions` | `target` = `id` of an element or `@background`; `prop` = property name (dotted path allowed: `filter.hue`); `value`. |
| `enabled` | `false` to disable the rule without deleting it. |

If several active rules change the same property, the last one in the list wins.
For the background, changing only `src` is enough: the type (image / video) is deduced from the extension.

## Continuous bindings (`bindings`)
On an element or on `background`: a property follows a sensor continuously, by linear interpolation.

```json
"bindings": [
  { "prop": "opacity", "sensor": "GPULoad", "in": [0, 100], "out": [0.2, 1] },
  { "prop": "color", "sensor": "CPUTemperature", "in": [35, 95], "out": ["#36c5ff", "#ff3b3b"] }
]
```

`out` accepts numbers or two colors (gradient). Values outside `in` are clamped.
Active rules win over bindings.
