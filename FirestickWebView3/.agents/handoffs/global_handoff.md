---
updated: 2026-11-19
---

# TéléWeb — appli Firestick dédiée à un site de streaming

Copie de l'appli CineRegal (`../FirestickWebView2`, 2026-11-19) pour le site https://anime-sama.to/.
Nom affiché : « Anime-Sama » (logo : texte blanc sur fond bleu nuit, fait avec `outils/dessiner_logo.py`). Package installé : `fr.walid.teleweb3`
(`--rename-manifest-package` dans `build.sh` ; les classes Java restent dans `fr.walid.teleweb`),
donc installable à côté d'ODRAB sans l'écraser.

## Description
Appli Android TV minimale (WebView plein écran) qui ouvre un seul site de streaming légal
et le rend pilotable à la télécommande du Fire TV Stick. Remplace la navigation pénible
de Silk / du navigateur VIDAA de la télé Hisense.

## Features
- **Lecteur WebView** — activité unique, DRM Widevine, plein écran vidéo, bouton Retour.
  Détails : `architecture_handoff.md`.
- **Couche télécommande** (`assets/tv.js`) — cadre de focus, navigation spatiale, OK = clic,
  lecteur en iframe piloté via un pont Java (`TeleWebPont`). Détails : `architecture_handoff.md`.
- **Vidéo Fire TV** — correctifs image noire / plein écran : skill `.agents/skills/webview-video-firetv/`.

## Relations clés
- `ActivitePrincipale.java` injecte `assets/tv.js` à chaque fin de chargement de page.
- Site par défaut : `URL_PAR_DEFAUT` dans `ActivitePrincipale.java` ; il se change aussi par intent (`am start -d <url>`), mémorisé en SharedPreferences.
- `assets/site.js` : réglages propres à Anime-Sama (menus Saison/Épisode/Lecteur à la télécommande, touche Retour). Détails : `architecture_handoff.md`.

## Pointeurs
- Stack, build, appareils, débogage : `architecture_handoff.md`.
