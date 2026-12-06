# Comment L-Connect 3 pilote l'écran du HydroShift LCD (1ʳᵉ génération)

Observé sur L-Connect 3 **v2.1.29**, AIO HydroShift LCD 360S (HSLCD36SW), firmware 1.3,
HID `VID_0416 PID_7398`.

## Chaîne d'affichage
1. `L-Connect-Service.exe` ouvre `Assets/ga2v/index.html` dans un navigateur caché
   (CefSharp, 480 × 480) — log : `[HydroShift LCD] Initializing browser`.
2. Il capture l'image, l'encode en H.264 (libav) et l'envoie par USB HID
   (`Enable 512 bytes h264 frame mode`). L'écran ne fait qu'afficher le flux.

## La page `ga2v`
Application Vue (`js/app.*.js`) commune au Galahad II LCD. Elle expose :

- `window.setConfigs(json)` → événement DOM `configChanged`
  ```json
  {"Style":"Full","Screens":[{"Theme":{"Type":"Effect","Effect":"PlanetCity"}}]}
  ```
- `window.setSensorValue(json)` → événement DOM `sensorChanged`
  ```json
  {"CPULoad":{"Type":"CPU","Value":10,"Label":"LOAD","Unit":"%"}, "CPUTemperature":{...},
   "GPULoad":{...}, "GPUTemperature":{...}, "PumpRPM":{...}, "CoolantTemp":{...},
   "RAM":{...}, "CPUPower":{...}}
  ```

Style Express ↔ médias : Atmosphere (`media/atmosphere_video_bg`), PlanetCity (`media/planet_city_video_bg`),
Robot (`media/robot_video_bg`), Steampunk (`media/steampunk_video_bg`), Radio (`img/radio_image_bg` …),
Time (`img/mainClock`, `img/secondHand`).

## Où est stocké le choix
Fichiers JSON compressés en gzip :
- `C:\ProgramData\Lian-Li\L-Connect 3\device\<hash>\<hash>.0`
  (`"DeviceID":"HydroShiftLCD","Type":"ScreenConfigJson"`) : lu par le service.
- `C:\ProgramData\Lian-Li\L-Connect 3\profile\<hash>` : profil de l'interface
  (`ScreenConfigJson`, `ScreenEffectType`, `StyleExpressScreenEffectType`, 20 = PlanetCity).

L'interface renvoie son profil au service à son ouverture.

## Ce qui a été testé
- Un `Effect` inconnu (`CustomPlanet`) écrit dans les deux fichiers **s'affiche** sur l'écran,
  mais l'interface le remplace par PlanetCity à son ouverture (liste figée dans
  `L-Connect 3.exe`, enum `StyleExpressScreenEffectType`).
- D'où l'approche retenue : **reprendre un emplacement existant** (`slot`). Quand l'interface
  sélectionne cet emplacement, `hs-loader.js` affiche notre thème par-dessus l'app d'origine.

## Limites
- Les mises à jour de L-Connect réécrivent `ga2v` → relancer `scripts/install.ps1`.
- `Program Files` exige les droits admin.
- Pas de 7ᵉ entrée dans la liste sans modifier l'exécutable.
