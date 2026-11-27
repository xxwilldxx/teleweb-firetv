---
updated: 2026-11-27
---

# TéléWeb — appli Firestick dédiée à un site de streaming

Copie de l'appli ODRAB (`../FirestickWebView`, 2026-11-15) pour le site https://cineregal.onl/.
Nom affiché : « CineRegal » (logo bordeaux + clap, fait sans consulter le site). Package installé : `fr.walid.teleweb2`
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
- **Correctifs du site** (`assets/site.js`) — styles, carrousel, et arrêt de la boucle `movies.codes/fr/server.js`
  (2026-11-27). **Lecteur vidzy** (`assets/lecteur-vidzy.js`) — referme le message d'erreur si le film continue.

## Relations clés
- `ActivitePrincipale.java` injecte `assets/tv.js` + `site.js` à chaque fin de chargement de page,
  et `lecteur-vidzy.js` dans l'iframe vidzy (`shouldInterceptRequest`).
- Site par défaut : `URL_PAR_DEFAUT` dans `ActivitePrincipale.java` ; il se change aussi par intent (`am start -d <url>`), mémorisé en SharedPreferences.

## Publication (2026-11-21)
- Dépôt public https://github.com/xxwilldxx/teleweb-firetv : racine git = `Maison-Connectee/`, `.gitignore` en liste blanche
  (seuls les 3 dossiers FirestickWebView*, `page-tv/` et le README partent). Clé `.jks` et APK jamais suivis.
- APK diffusés en Release GitHub (`ODRAB.apk`, `CineRegal.apk`, `Anime-Sama.apk`, lien `releases/latest/download/<nom>.apk`) ;
  page Downloader `bensaoula-walid.fr/tv` (source `../page-tv/`, envoi FTPS).
- Nouvelle version : `./build.sh`, renommer l'APK, `gh release create vX.Y ...`. Toujours la même clé de signature,
  sinon les amis ne peuvent pas mettre à jour.

## Pointeurs
- Stack, build, appareils, débogage : `architecture_handoff.md`.
