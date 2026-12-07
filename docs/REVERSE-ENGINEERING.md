# Comment L-Connect 3 pilote l'écran du HydroShift LCD (1ʳᵉ génération)

*Français · [English](REVERSE-ENGINEERING.en.md)*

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
- Le navigateur de L-Connect (CefSharp, Chromium 126, sans codecs propriétaires) ne décode pas le H.264 : une vidéo MP4
  reste noire. Les médias d'origine sont en WebM ; l'éditeur convertit les MP4 en WebM (VP9, MediaRecorder) et le moteur
  affiche un message sur l'écran quand une vidéo est illisible.
- Les mises à jour de L-Connect réécrivent `ga2v` → relancer `scripts/install.ps1`.
- `Program Files` exige les droits admin.
- Pas de 7ᵉ entrée dans la liste sans modifier l'exécutable.

## Publication sans redémarrage (étape 4)
- `install.ps1` (admin) donne au groupe *Utilisateurs* (SID `S-1-5-32-545`, indépendant de la langue de Windows) le droit
  de modifier `Assets\ga2v\custom\` et la bibliothèque `%ProgramData%\HydroShift LCD Theme Editor\` (`icacls … (OI)(CI)M`).
- `tools/publish.py` réécrit ensuite `custom\` sans droits admin : thèmes copiés dans `custom\themes-<horodatage>\`
  (les 2 derniers dossiers sont gardés : une vidéo encore lue par l'écran ne peut pas être supprimée),
  `themes.js`, `published.json` (empreinte pour l'état « à jour » de l'éditeur), puis `version.js` en dernier.
- `hs-loader.js` relit `custom/version.js` toutes les 3 s par injection d'un `<script>` (fonctionne quel que soit
  le schéma de la page, file:// ou autre ; repli sans `?v=` si la query est refusée). `window.HS_LIVE` donne
  l'horodatage des thèmes et l'empreinte SHA-1 du moteur et du chargeur :
  thèmes changés → `themes.js` réinjecté ; moteur changé → `hs-engine.js` réinjecté puis thèmes reconstruits ;
  chargeur changé → le nouveau `hs-loader.js` reprend la main (`handover()` / `dispose()` de l'ancien : dernier
  Effect sélectionné, derniers capteurs).
- Version de l'installation : `scripts/install.version` (un entier). `install.ps1` l'écrit dans `custom\install.json`
  (avec la date, le dossier des thèmes et le groupe autorisé) ; `publish.py --status` compare les deux et renvoie l'état
  `install-outdated` quand l'installation est plus ancienne. **À incrémenter** dès qu'`install.ps1` change quelque chose que la
  publication ne refait pas (balises d'`index.html`, droits, dossiers) ; inutile pour le moteur, le chargeur ou les thèmes,
  que la publication recopie.
- Une mise à jour de L-Connect remplace `ga2v` : les balises disparaissent d'`index.html`, l'éditeur affiche
  « Pas installé » et la publication relance l'installation admin.

