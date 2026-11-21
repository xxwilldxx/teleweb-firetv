---
updated: 2026-11-15
---

# TéléWeb — appli Firestick dédiée à un site de streaming

Nom affiché sur le Fire TV : « ODRAB » (logo au style du site). Nom de code / package : TéléWeb, `fr.walid.teleweb`.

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
- Site par défaut : `URL_PAR_DEFAUT` = https://odrab.com/elvfzdln/home/odrab (2026-11-15) ;
  il se change aussi par intent (`am start -d <url>`), mémorisé en SharedPreferences.
- Copie pour un 2e site : `../FirestickWebView2` (CineRegal, package `fr.walid.teleweb2`).
- Copie pour un 3e site : `../FirestickWebView3` (Anime-Sama, package `fr.walid.teleweb3`, 2026-11-19).

## Pointeurs
- Stack, build, appareils, débogage : `architecture_handoff.md`.
