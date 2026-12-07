# How L-Connect 3 drives the HydroShift LCD screen (1st generation)

*[Français](REVERSE-ENGINEERING.fr.md) · English*

Observed on L-Connect 3 **v2.1.29**, HydroShift LCD 360S AIO (HSLCD36SW), firmware 1.3,
HID `VID_0416 PID_7398`.

## Display chain
1. `L-Connect-Service.exe` opens `Assets/ga2v/index.html` in a hidden browser
   (CefSharp, 480 × 480) — log: `[HydroShift LCD] Initializing browser`.
2. It captures the picture, encodes it as H.264 (libav) and sends it over USB HID
   (`Enable 512 bytes h264 frame mode`). The screen only displays the stream.

## The `ga2v` page
A Vue application (`js/app.*.js`) shared with the Galahad II LCD. It exposes:

- `window.setConfigs(json)` → DOM event `configChanged`
  ```json
  {"Style":"Full","Screens":[{"Theme":{"Type":"Effect","Effect":"PlanetCity"}}]}
  ```
- `window.setSensorValue(json)` → DOM event `sensorChanged`
  ```json
  {"CPULoad":{"Type":"CPU","Value":10,"Label":"LOAD","Unit":"%"}, "CPUTemperature":{...},
   "GPULoad":{...}, "GPUTemperature":{...}, "PumpRPM":{...}, "CoolantTemp":{...},
   "RAM":{...}, "CPUPower":{...}}
  ```

Style Express ↔ media: Atmosphere (`media/atmosphere_video_bg`), PlanetCity (`media/planet_city_video_bg`),
Robot (`media/robot_video_bg`), Steampunk (`media/steampunk_video_bg`), Radio (`img/radio_image_bg` …),
Time (`img/mainClock`, `img/secondHand`).

## Where the choice is stored
Gzip-compressed JSON files:
- `C:\ProgramData\Lian-Li\L-Connect 3\device\<hash>\<hash>.0`
  (`"DeviceID":"HydroShiftLCD","Type":"ScreenConfigJson"`): read by the service.
- `C:\ProgramData\Lian-Li\L-Connect 3\profile\<hash>`: the interface profile
  (`ScreenConfigJson`, `ScreenEffectType`, `StyleExpressScreenEffectType`, 20 = PlanetCity).

The interface sends its profile back to the service when it opens.

## What was tested
- An unknown `Effect` (`CustomPlanet`) written to both files **shows** on the screen,
  but the interface replaces it with PlanetCity when it opens (list hard-coded in
  `L-Connect 3.exe`, enum `StyleExpressScreenEffectType`).
- Hence the chosen approach: **take over an existing slot** (`slot`). When the interface
  selects that slot, `hs-loader.js` shows our theme on top of the original app.

## Limits
- L-Connect's browser (CefSharp, Chromium 126, no proprietary codecs) does not decode H.264: an MP4 video
  stays black. The original media are WebM; the editor converts MP4 to WebM (VP9, MediaRecorder) and the engine
  shows a message on the screen when a video cannot play.
- L-Connect updates rewrite `ga2v` → run `scripts/install.ps1` again.
- `Program Files` requires admin rights.
- No 7th entry in the list without modifying the executable.

## Publishing without restart (step 4)
- `install.ps1` (admin) gives the *Users* group (SID `S-1-5-32-545`, whatever the Windows language) the right
  to modify `Assets\ga2v\custom\` and the library `%ProgramData%\HydroShift LCD Theme Editor\` (`icacls … (OI)(CI)M`).
- `tools/publish.py` then rewrites `custom\` without admin rights: themes copied to `custom\themes-<timestamp>\`
  (the last 2 folders are kept: a video still playing on the screen cannot be deleted),
  `themes.js`, `published.json` (fingerprint for the editor's “up to date” state), then `version.js` last.
- `hs-loader.js` reloads `custom/version.js` every 3 s by injecting a `<script>` (works whatever the
  page scheme, file:// or other; falls back to no `?v=` if the query is refused). `window.HS_LIVE` gives
  the themes timestamp and the SHA-1 fingerprint of the engine and the loader:
  themes changed → `themes.js` injected again; engine changed → `hs-engine.js` injected again then themes rebuilt;
  loader changed → the new `hs-loader.js` takes over (`handover()` / `dispose()` of the old one: last
  selected Effect, last sensor values).
- Install version: `scripts/install.version` (an integer). `install.ps1` writes it to `custom\install.json`
  (with the date, the themes folder and the allowed group); `publish.py --status` compares both and returns the state
  `install-outdated` when the install is older. **Increment it** whenever `install.ps1` changes something that
  publishing does not redo (`index.html` tags, rights, folders); not needed for the engine, the loader or the themes,
  which publishing copies again.
- An L-Connect update replaces `ga2v`: the tags disappear from `index.html`, the editor shows
  “Not installed” and publishing starts the admin install again.
