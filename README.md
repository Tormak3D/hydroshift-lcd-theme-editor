# HydroShift LCD Theme Editor

*[Français](README.fr.md) · English*

Custom screen themes for the **Lian Li HydroShift LCD (1st generation)** AIO under L-Connect 3,
in place of the 6 built-in Style Express.

> Unofficial project, not affiliated with Lian Li. It modifies L-Connect 3 files:
> `scripts/uninstall.ps1` puts everything back the way it was.

## Overview

**The visual editor**: elements placed with the mouse, properties on the right, simulated sensors at the bottom, dynamic rules on the left.

![Theme editor](docs/images/editor.webp)

**The bundled example themes** (*Racing Dash*, *Reactor*, *Tuning Garage*): once published, a theme replaces a Style Express of
L-Connect 3 and shows on the screen with the real sensor values.

![Bundled example themes](docs/images/themes.webp)

## Features
- **Elements**: text, time, date, value, circular gauges (continuous or segmented), bars, needle gauges
  (normal or mirrored), tachometer, “shift light” LED bar, 7-segment display, linear gauge, thermometer,
  rolling counter, indicator lights, history chart, panels, images.
- **Backgrounds**: color, image, GIF or video, with filters (hue, saturation, brightness, blur).
  The screen only plays **WebM** videos (L-Connect's browser has no H.264 decoder): an imported MP4 / MOV video
  is converted to WebM automatically by the editor (in real time, keep the tab in the foreground), and a
  **Convert to WebM** button shows up under an MP4 video already in use.
- **Custom fonts** (`.ttf`, `.otf`, `.woff`) imported into the theme, and **text effects**: outline, drop shadow,
  gradient, italic, uppercase, animated effects (pulse, flickering neon, glitch, wave).
- **Color zones** by threshold and **peak hold** on gauges.
- **Dynamic rules**: past a threshold (with hysteresis), any property changes: colors, text,
  blinking, background video…
- **Sensor bindings**: a property follows a sensor continuously (opacity, rotation, color, background hue…).
- **Instant publishing** to the screen, without admin rights or restart, after a first install.
- **Management** of the Style Express slots, theme import / export as `.zip`, favorite color palette.
- **Multilingual interface**: French and English (selector at the top right, browser language by default).

## Translations
The French text in the code is the key; `editor/locales/<language>.js` gives its translation (a missing translation
shows the French text). Messages sent by the server are marked `T("...")` in `tools/*.py`.

```powershell
python tools\i18n_check.py            # missing or unused translations, per language
python tools\i18n_check.py --sync     # adds the missing keys (empty) and drops the unused ones
python tools\i18n_check.py --new de   # creates editor/locales/de.js to translate
```

Adding a language: `--new <code>`, translate the file, then add it to `LANGS` in `editor/i18n.js` and a
`<script src="locales/<code>.js">` line in `editor/index.html`.

## How it works
L-Connect draws the screen from a web page (`Assets/ga2v`). We add a small engine to it
(`runtime/`) that draws our themes (`<id>/theme.json` in the library) when the Style Express slot
chosen in `slot` is selected. Details: [docs/REVERSE-ENGINEERING.md](docs/REVERSE-ENGINEERING.md).

## Layout
| Folder | Contents |
|---|---|
| `runtime/` | `hs-engine.js` (draws a theme), `hs-loader.js` (link with the L-Connect page) |
| `examples/` | Versioned example themes, copied once into the library the first time the editor starts |
| `scripts/` | `install.ps1`, `uninstall.ps1` (ask for admin rights) |
| `editor/` | The visual editor (served by `tools/devserver.py`) |
| `tools/` | `devserver.py` (local editor server), `publish.py` (publishing to the screen), `preview.html` (simple preview, `?theme=<folder>` opens a theme), `i18n_check.py` (translations) |
| `docs/` | [Theme format](docs/THEME-FORMAT.md), reverse-engineering notes |

### Where the themes are
In a **library shared by every Windows account on the PC**:
`%ProgramData%\HydroShift LCD Theme Editor\themes\` (one folder per theme: `theme.json` + images, videos).
Menu **Theme ▾ → Open the themes folder** to get there. It is not part of the repository and
`uninstall.ps1` does not delete it.

**Imported images, videos and fonts** go to the neighboring **shared library**,
`%ProgramData%\HydroShift LCD Theme Editor\media\`: imported once, they are offered in every theme
(“Shared library” group of the file lists, “Add a font from the library”). An identical file
already there is reused; a different file with the same name gets another name, never overwritten. Only the files
in use are published to the screen, and a theme's `.zip` export embeds them.
Files stored in a theme's own folder (older themes, imported `.zip`) show up in the
**This theme's files** group of the theme settings: **→ Shared** (or **Move everything…**) puts them in the shared library
and updates the theme; the originals go to `.trash`.

**Managing the library**: menu **Theme ▾ → Shared library…**: preview of each file, themes that use it,
filters (images, videos, fonts, unused), **+ Add files…** (several at once, MP4 converted to WebM),
**Rename** (double-click the name; themes that use it are updated) and **Delete** (moved to
`media\.trash`, with a warning if themes use it).

- The admin install gives the *Users* group the right to modify the library and
  `Assets\ga2v\custom\`: any account can edit and publish. The trade-off: any local account
  can change what the screen shows (`-GrantTo` of `install.ps1` to restrict it to one account).
- Themes from the repository's old `themes\` folder (earlier versions) are copied there automatically
  once; the original stays in place, marked `.migrated`.
- Another location: `HS_THEMES_DIR` environment variable, or `--themes` (`devserver.py`, `publish.py`)
  and `-Themes` (`install.ps1`).

## Usage
Start the editor (Python 3 required):
```powershell
.\scripts\editor.ps1
```
It opens at <http://127.0.0.1:8765/>. Nothing changes in L-Connect until you click
**Publish to screen**.
After a project update, a banner offers **Restart the server** if the running one comes from an earlier
version (no need to close the window).

**First time** (and after every L-Connect update, which wipes its files): “Publish” starts
the install with admin rights, then the L-Connect service restarts. **After that**, publishing is instant:
no admin rights, no restart, the screen reloads the themes by itself within 3 seconds.
The badge next to the button shows the state: *Screen up to date*, *Unpublished changes*, *Install needs an update*
or *Admin install required*.

The install is **versioned** (`scripts/install.version`, recorded in `Assets\ga2v\custom\install.json`): when a
new version of the tool changes what the install does, the editor shows an **Update the install** banner
(one click, admin rights, once). Publishing keeps working in the meantime.

| Action | How |
|---|---|
| Add an element | “Add” palette: needle gauges (normal or mirrored), tachometer, “shift light” LED bar, segmented arc, 7-segment display, linear gauge, thermometer, rolling counter, indicator lights, history chart, gauges, bars, value, text, time, date, panel, image |
| Peak hold | “Peak hold” (needle gauges, bars, LEDs, linear gauges): a marker keeps the highest value for a few seconds |
| Colors by threshold | “Color zones” field: from a given value on, the gauge / needle / LEDs change color |
| Move / resize | Drag the element / its handles (Shift = keep proportions), arrows = 1 px (Shift = 10 px) |
| Align | Snapping to the center, the screen edges and the other elements |
| Edit | Right panel (selected element) or theme and background settings (nothing selected) |
| Fonts | Theme settings (nothing selected) → **Theme fonts** → **+ Import a font…** or **Add a font from the library**; it then shows up in every “Font” field of the theme (rename: edit its name, the elements follow) |
| Text effects | “Text effects” group of texts, times and values: outline, shadow, gradient, animated effect |
| Colors | ◐ button next to each color: theme favorites (“+” adds the current color, right-click removes), recent colors, colors already used in the theme |
| Background / images | List of the shared library, the theme's files and the L-Connect media, **Import…** button to add your own (stored in the shared library) |
| Layers | Order ▲ ▼, hide ●, rename (double-click or F2), duplicate (Ctrl+D), delete (Del) |
| Dynamic rules | “Rules” section (bottom left): **+ rule**, then condition (sensor, threshold, hysteresis) and actions (any property of an element or of the background: color, text, blinking, hiding, background video…). The green light shows whether the rule is triggered, **Test** forces it in the preview |
| Sensor bindings | “Sensor bindings” group of an element (or “Background bindings”): a property follows a sensor continuously (opacity, rotation, color, background hue…) |
| Test | “Simulated sensors” sliders or “Animate” |
| Undo / Save | Ctrl+Z / Ctrl+Y, Ctrl+S |
| Send to the screen | **Publish to screen** (saves then publishes every theme; the first time: admin install) |
| Slots | **Slots** button: which theme replaces each of the 6 Style Express, with no possible conflict (“Apply and publish”) |
| Manage themes | **Theme ▾** menu: new, duplicate, import / export as `.zip` (to share a theme), open the themes folder or the shared library, delete (moved to the library's `.trash`) |
| Language | Selector at the top right (French / English) |

Each theme replaces the Style Express slot chosen in its properties: select that
slot in L-Connect 3 → HydroShift LCD → Style Express.

From the command line: install (admin, once and after every L-Connect update)
```powershell
.\scripts\install.ps1
```
then the following publications (no admin rights)
```powershell
python tools\publish.py
```
and, in L-Connect 3 → HydroShift LCD → Style Express, pick the theme's slot (e.g. **Robot**).

Uninstall:
```powershell
.\scripts\uninstall.ps1
```

## Roadmap
1. ✅ `theme.json` format + rendering engine
2. ✅ Visual editor (mouse placement, gauges, bars, texts, backgrounds, sensor simulation, install)
   - ✅ “Dashboard” gauges: needle gauges (normal / mirrored), LEDs, 7 segments, chart, color zones
   - ✅ Linear gauge / thermometer, rolling counter, indicator lights, peak hold
3. ✅ Dynamic rules (thresholds, hysteresis) and continuous sensor → property bindings
4. ✅ Theme management (.zip import/export, trash) and slot management, instant publishing without admin rights with hot reload on the screen
   - ✅ Theme library shared by all users (`%ProgramData%`)
5. ✅ Custom fonts and text effects, shared library of images, videos and fonts
6. ✅ Translatable interface (i18n), French and English

## License
Copyright © 2026 [Tormak3D](https://github.com/Tormak3D). Released under the [GNU General Public License v3.0](LICENSE) (GPL-3.0).

You may use, study, modify and share this project, including commercially, as long as any version you distribute
stays under the GPL-3.0 with its source code and keeps this notice. A closed-source copy for sale is not allowed.

Lian Li, HydroShift and L-Connect are trademarks of their owners; this project is not affiliated with them.
