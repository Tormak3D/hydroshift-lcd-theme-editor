# HydroShift LCD Theme Editor

*Français · [English](README.md)*

Thèmes d'écran personnalisés pour l'AIO **Lian Li HydroShift LCD (1ʳᵉ génération)** sous L-Connect 3,
à la place des 6 Style Express d'origine.

> Projet non officiel, sans lien avec Lian Li. Il modifie des fichiers de L-Connect 3 :
> `scripts/uninstall.ps1` remet tout dans l'état d'origine.

## Aperçu

**L'éditeur visuel** (ici en anglais) : éléments placés à la souris, propriétés à droite, capteurs simulés en bas, règles dynamiques à gauche.

![Éditeur de thèmes](docs/images/editor.webp)

**Les thèmes d'exemple fournis** (*Racing Dash*, *Reactor*, *Tuning Garage*) : une fois publié, un thème remplace un Style Express
de L-Connect 3 et s'affiche sur l'écran avec les vraies valeurs des capteurs.

![Thèmes d'exemple fournis](docs/images/themes.webp)

## Fonctionnalités
- **Éléments** : texte, heure, date, valeur, jauges circulaires (continues ou segmentées), barres, compteurs à aiguille
  (sens normal ou miroir), compte-tours, barre LED « shift light », afficheur 7 segments, jauge linéaire, thermomètre,
  compteur à rouleaux, témoins lumineux, graphique d'historique, cadres, images.
- **Fonds** : couleur, image, GIF ou vidéo, avec filtres (teinte, saturation, luminosité, flou).
  L'écran ne lit que les vidéos **WebM** (le navigateur de L-Connect n'a pas de décodeur H.264) : une vidéo MP4 / MOV
  importée est convertie automatiquement en WebM par l'éditeur (en temps réel, garder l'onglet au premier plan), et un
  bouton **Convertir en WebM** apparaît sous une vidéo MP4 déjà utilisée.
- **Polices personnalisées** (`.ttf`, `.otf`, `.woff`) importées dans le thème, et **effets de texte** : contour, ombre portée,
  dégradé, italique, majuscules, effets animés (pulsation, néon qui grésille, glitch, vague).
- **Zones de couleur** par seuil et **mémoire du maximum** sur les jauges.
- **Règles dynamiques** : au-delà d'un seuil (avec hystérésis), n'importe quelle propriété change : couleurs, texte,
  clignotement, vidéo de fond…
- **Liaisons capteur** : une propriété suit un capteur en continu (opacité, rotation, couleur, teinte du fond…).
- **Publication instantanée** sur l'écran, sans droits admin ni redémarrage, après une première installation.
- **Gestion** des emplacements Style Express, import / export de thèmes en `.zip`, palette de couleurs favorites.
- **Interface multilingue** : français et anglais (sélecteur en haut à droite, langue du navigateur par défaut).

## Traductions
Le texte français du code sert de clé ; `editor/locales/<langue>.js` donne sa traduction (une traduction absente
affiche le français). Les messages envoyés par le serveur sont marqués `T("...")` dans `tools/*.py`.

```powershell
python tools\i18n_check.py            # traductions manquantes ou inutilisées, par langue
python tools\i18n_check.py --sync     # ajoute les clés manquantes (vides) et retire les inutilisées
python tools\i18n_check.py --new de   # crée editor/locales/de.js à traduire
```

Ajouter une langue : `--new <code>`, traduire le fichier, puis l'ajouter à `LANGS` dans `editor/i18n.js` et une ligne
`<script src="locales/<code>.js">` dans `editor/index.html`.

## Principe
L-Connect affiche l'écran à partir d'une page web (`Assets/ga2v`). On y ajoute un petit moteur
(`runtime/`) qui dessine nos thèmes (`<id>/theme.json` de la bibliothèque) quand l'emplacement Style Express
choisi dans `slot` est sélectionné. Détails : [docs/REVERSE-ENGINEERING.fr.md](docs/REVERSE-ENGINEERING.fr.md).

## Arborescence
| Dossier | Contenu |
|---|---|
| `runtime/` | `hs-engine.js` (rendu d'un thème), `hs-loader.js` (liaison avec la page L-Connect) |
| `examples/` | Thèmes d'exemple versionnés, copiés une fois dans la bibliothèque au premier lancement de l'éditeur |
| `scripts/` | `install.ps1`, `uninstall.ps1` (demandent les droits admin) |
| `editor/` | L'éditeur visuel (servi par `tools/devserver.py`) |
| `tools/` | `devserver.py` (serveur local de l'éditeur), `publish.py` (publication sur l'écran), `preview.html` (aperçu simple, `?theme=<dossier>` ouvre un thème), `i18n_check.py` (traductions) |
| `docs/` | [Format des thèmes](docs/THEME-FORMAT.fr.md), notes de rétro-ingénierie |

### Où sont les thèmes
Dans une **bibliothèque commune à tous les comptes Windows du PC** :
`%ProgramData%\HydroShift LCD Theme Editor\themes\` (un dossier par thème : `theme.json` + images, vidéos).
Menu **Thème ▾ → Ouvrir le dossier des thèmes** pour y accéder. Elle ne fait pas partie du dépôt et
`uninstall.ps1` ne la supprime pas.

Les **images, vidéos et polices importées** vont dans la **bibliothèque commune** voisine,
`%ProgramData%\HydroShift LCD Theme Editor\media\` : importées une fois, elles sont proposées dans tous les thèmes
(groupe « Bibliothèque commune » des listes de fichiers, « Ajouter une police de la bibliothèque »). Un fichier identique
déjà présent est réutilisé ; un fichier différent du même nom reçoit un autre nom, jamais d'écrasement. Seuls les fichiers
utilisés sont publiés sur l'écran, et l'export `.zip` d'un thème les embarque.
Les fichiers rangés dans le dossier d'un thème (thèmes plus anciens, `.zip` importés) apparaissent dans le groupe
**Fichiers de ce thème** des réglages du thème : **→ Commun** (ou **Tout déplacer…**) les met dans la bibliothèque commune
et met le thème à jour ; les originaux vont dans `.trash`.

**Gérer la bibliothèque** : menu **Thème ▾ → Bibliothèque commune…** : aperçu de chaque fichier, thèmes qui l'utilisent,
filtres (images, vidéos, polices, pas utilisés), **+ Ajouter des fichiers…** (plusieurs à la fois, MP4 convertis en WebM),
**Renommer** (double-clic sur le nom ; les thèmes qui l'utilisent sont mis à jour) et **Supprimer** (déplacé dans
`media\.trash`, avec avertissement si des thèmes l'utilisent).

- L'installation admin donne au groupe *Utilisateurs* le droit de modifier la bibliothèque et
  `Assets\ga2v\custom\` : n'importe quel compte peut éditer et publier. Contrepartie : tout compte local
  peut changer ce qu'affiche l'écran (`-GrantTo` de `install.ps1` pour restreindre à un compte).
- Les thèmes de l'ancien dossier `themes\` du dépôt (versions précédentes) y sont copiés automatiquement
  une fois ; l'original reste en place, marqué `.migrated`.
- Autre emplacement : variable d'environnement `HS_THEMES_DIR`, ou `--themes` (`devserver.py`, `publish.py`)
  et `-Themes` (`install.ps1`).

## Utilisation
Lancer l'éditeur (Python 3 requis) :
```powershell
.\scripts\editor.ps1
```
Il s'ouvre sur <http://127.0.0.1:8765/>. Rien n'est modifié dans L-Connect tant que tu ne cliques pas
sur **Publier sur l'écran**.
Après une mise à jour du projet, un bandeau propose **Redémarrer le serveur** si celui qui tourne date d'une version
précédente (pas besoin de fermer la fenêtre).

**Première fois** (et après chaque mise à jour de L-Connect, qui efface ses fichiers) : « Publier » lance
l'installation avec les droits admin, puis le service L-Connect redémarre. **Ensuite**, publier est instantané :
pas de droits admin, pas de redémarrage, l'écran recharge les thèmes tout seul en 3 secondes.
Le badge à côté du bouton indique l'état : *Écran à jour*, *Modifications non publiées*, *Installation à mettre à jour*
ou *Installation admin requise*.

L'installation est **versionnée** (`scripts/install.version`, enregistrée dans `Assets\ga2v\custom\install.json`) : quand une
nouvelle version de l'outil change ce que fait l'installation, l'éditeur affiche un bandeau **Mettre à jour l'installation**
(un clic, droits admin, une fois). Les publications continuent de marcher en attendant.

| Action | Comment |
|---|---|
| Ajouter un élément | Palette « Ajouter » : compteurs à aiguille (normal ou miroir), compte-tours, barre LED « shift light », arc segmenté, afficheur 7 segments, jauge linéaire, thermomètre, compteur à rouleaux, témoins lumineux, graphique d'historique, jauges, barres, valeur, texte, heure, date, cadre, image |
| Mémoire du maximum | « Mémoire du maximum » (compteurs, barres, LED, jauges linéaires) : un repère garde la valeur la plus haute quelques secondes |
| Couleurs par seuil | Champ « Zones de couleur » : à partir de telle valeur, la jauge / l'aiguille / les LED changent de couleur |
| Déplacer / redimensionner | Glisser l'élément / ses poignées (Maj = garder les proportions), flèches = 1 px (Maj = 10 px) |
| Aligner | Magnétisme sur le centre, les bords de l'écran et les autres éléments |
| Modifier | Panneau de droite (élément sélectionné) ou réglages du thème et du fond (rien de sélectionné) |
| Polices | Réglages du thème (rien de sélectionné) → **Polices du thème** → **+ Importer une police…** ou **Ajouter une police de la bibliothèque** ; elle apparaît ensuite dans tous les champs « Police » du thème (renommer : modifier son nom, les éléments suivent) |
| Effets de texte | Groupe « Effets du texte » des textes, heures et valeurs : contour, ombre, dégradé, effet animé |
| Couleurs | Bouton ◐ à côté de chaque couleur : favoris du thème (« + » pour ajouter la couleur actuelle, clic droit pour retirer), couleurs récentes, couleurs déjà utilisées dans le thème |
| Fond / images | Liste de la bibliothèque commune, des fichiers du thème et des médias L-Connect, bouton **Importer…** pour ajouter les tiens (rangés dans la bibliothèque commune) |
| Calques | Ordre ▲ ▼, masquer ●, renommer (double-clic ou F2), dupliquer (Ctrl+D), supprimer (Suppr) |
| Règles dynamiques | Section « Règles » (en bas à gauche) : **+ règle**, puis condition (capteur, seuil, hystérésis) et actions (n'importe quelle propriété d'un élément ou du fond : couleur, texte, clignotement, masquage, vidéo de fond…). Le voyant vert montre si la règle est déclenchée, **Tester** la force dans l'aperçu |
| Liaisons capteur | Groupe « Liaisons capteur » d'un élément (ou « Liaisons du fond ») : une propriété suit un capteur en continu (opacité, rotation, couleur, teinte du fond…) |
| Tester | Curseurs « Capteurs simulés » ou « Animer » |
| Annuler / Enregistrer | Ctrl+Z / Ctrl+Y, Ctrl+S |
| Envoyer sur l'écran | **Publier sur l'écran** (enregistre puis publie tous les thèmes ; la première fois : installation admin) |
| Emplacements | Bouton **Emplacements** : quel thème remplace chacun des 6 Style Express, sans conflit possible (« Appliquer et publier ») |
| Gérer les thèmes | Menu **Thème ▾** : nouveau, dupliquer, importer / exporter en `.zip` (pour partager un thème), ouvrir le dossier des thèmes ou la bibliothèque commune, supprimer (déplacé dans `.trash` de la bibliothèque) |

Chaque thème remplace l'emplacement Style Express choisi dans ses propriétés : sélectionne cet
emplacement dans L-Connect 3 → HydroShift LCD → Style Express.

En ligne de commande : installation (admin, une fois et après chaque mise à jour de L-Connect)
```powershell
.\scripts\install.ps1
```
puis publications suivantes (sans droits admin)
```powershell
python tools\publish.py
```
et, dans L-Connect 3 → HydroShift LCD → Style Express, choisir l'emplacement du thème (ex. **Robot**).

Désinstaller :
```powershell
.\scripts\uninstall.ps1
```

## Feuille de route
1. ✅ Format `theme.json` + moteur de rendu
2. ✅ Éditeur visuel (placement à la souris, jauges, barres, textes, fonds, simulation des capteurs, installation)
   - ✅ Jauges « tableau de bord » : compteurs à aiguille (sens normal / miroir), LED, 7 segments, graphique, zones de couleur
   - ✅ Jauge linéaire / thermomètre, compteur à rouleaux, témoins lumineux, mémoire du maximum
3. ✅ Règles dynamiques (seuils, hystérésis) et liaisons continues capteur → propriété
4. ✅ Gestion des thèmes (import/export .zip, corbeille) et des emplacements, publication instantanée sans droits admin avec rechargement à chaud sur l'écran
   - ✅ Bibliothèque de thèmes commune à tous les utilisateurs (`%ProgramData%`)
5. ✅ Polices personnalisées et effets de texte, bibliothèque commune d'images, vidéos et polices
6. ✅ Interface traduisible (i18n), français et anglais

## Licence
Copyright © 2026 [Tormak3D](https://github.com/Tormak3D). Publié sous [licence publique générale GNU v3.0](LICENSE) (GPL-3.0).

Tu peux utiliser, étudier, modifier et partager ce projet, y compris commercialement, à condition que toute version
distribuée reste sous GPL-3.0, avec son code source et cette mention. Une copie fermée vendue n'est pas autorisée.

Lian Li, HydroShift et L-Connect sont des marques de leurs propriétaires ; ce projet n'a aucun lien avec eux.
