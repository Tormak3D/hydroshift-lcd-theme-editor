# HydroShift LCD Theme Editor

Thèmes d'écran personnalisés pour l'AIO **Lian Li HydroShift LCD (1ʳᵉ génération)** sous L-Connect 3,
à la place des 6 Style Express d'origine.

> Projet non officiel, sans lien avec Lian Li. Il modifie des fichiers de L-Connect 3 :
> `scripts/uninstall.ps1` remet tout dans l'état d'origine.

## Principe
L-Connect affiche l'écran à partir d'une page web (`Assets/ga2v`). On y ajoute un petit moteur
(`runtime/`) qui dessine nos thèmes (`themes/<id>/theme.json`) quand l'emplacement Style Express
choisi dans `slot` est sélectionné. Détails : [docs/REVERSE-ENGINEERING.md](docs/REVERSE-ENGINEERING.md).

## Arborescence
| Dossier | Contenu |
|---|---|
| `runtime/` | `hs-engine.js` (rendu d'un thème), `hs-loader.js` (liaison avec la page L-Connect) |
| `themes/` | Un dossier par thème : `theme.json` + fichiers (images, vidéos) |
| `scripts/` | `install.ps1`, `uninstall.ps1` (demandent les droits admin) |
| `tools/` | `devserver.py` + `preview.html` : aperçu 480×480 avec capteurs simulés |
| `docs/` | [Format des thèmes](docs/THEME-FORMAT.md), notes de rétro-ingénierie |

## Utilisation
Aperçu d'un thème (aucune modification de L-Connect) :
```powershell
python tools/devserver.py
```
puis ouvrir <http://127.0.0.1:8765/tools/preview.html>.

Installer tous les thèmes de `themes/` :
```powershell
.\scripts\install.ps1
```
puis, dans L-Connect 3 → HydroShift LCD → Style Express, choisir l'emplacement du thème (ex. **Robot**).
À relancer après chaque mise à jour de L-Connect.

Désinstaller :
```powershell
.\scripts\uninstall.ps1
```

## Feuille de route
1. ✅ Format `theme.json` + moteur de rendu
2. Éditeur visuel (placement à la souris, jauges, barres, textes, fonds, simulation des capteurs, export)
3. Règles dynamiques (seuils, hystérésis) et liaisons continues capteur → propriété
4. Gestion de plusieurs thèmes et des emplacements, réinstallation en un clic
