---
updated: 2026-11-27
---

# Architecture — TéléWeb

## Stack
- Java 8 (sans AndroidX, sans Gradle), minSdk 25, targetSdk 34. Package `fr.walid.teleweb`.
- Outils installés dans `~/Android` : JDK 17 (`jdk-17/`), SDK (`Sdk/` : platform 34,
  build-tools 34.0.0, platform-tools).
- `build.sh` : aapt2 → javac → d8 → zipalign → apksigner. `./build.sh install` installe sur le stick.
- Signature : `cle-signature.jks` (mot de passe `teleweb`), hors git — à garder pour les mises à jour.

## Fichiers
- `AndroidManifest.xml` — lanceur LEANBACK, bannière `res/drawable/banniere.png`.
- `src/fr/walid/teleweb/ActivitePrincipale.java` — WebView, permission DRM
  (`RESOURCE_PROTECTED_MEDIA_ID`), `onShowCustomView` pour le plein écran, Retour.
- `assets/tv.js` — couche télécommande injectée.
- `outils/cdp.py` — exécute du JS dans la WebView via DevTools (débogage activé dans l'appli).
- `outils/dessiner_logo.py <dossier> <texte> <fond> <texte-couleur>` : icône 192x192 et bannière 320x180,
  rectangle uni sarcelle #4C7B81, « ODRAB » blanc en Ubuntu Bold (2026-11-15).

## Appareils (réseau maison, vérifié le 2026-11-09)
- Fire TV Stick Lite du salon (AFTSS, « sheldon », MT8695, série G071CQ1245261RRR) : IP variable (.4, .7, .14 au 2026-11-27), Fire OS 7.7.1.7 (Android 9),
  Amazon WebView 138, 1 Go de RAM (~170 Mo libres), 1080p. ADB réseau actif, clé PC autorisée
  (`~/.android/adbkey`).
- Second Fire TV Stick Lite (AFTSS, même Fire OS 7.7.1.7, série GT51CQ2060550UGB) : IP variable (.16 au 2026-11-27), ADB autorisé le 2026-11-22.
- La box change les IP : retrouver les sticks par `ip neigh` (MAC Amazon, ex. ac:cc:fc) ou le port 5555 ouvert sur 192.168.0.0/24.
- Télé Hisense sous VIDAA (IP variable) — pas d'ADB, aucun OS alternatif possible.

## Constats techniques
- Widevine L1 disponible dans la WebView (`HW_SECURE_ALL` accepté), lecture chiffrée testée OK
  sur l'exemple dash.js Widevine.
- Viewport CSS 960x540 (dpr 2) et user-agent « Mobile » : le site peut servir sa version mobile.

## Débogage
```
adb connect <ip du stick>:5555
adb shell 'cat /proc/net/unix | grep -o "webview_devtools_remote_[0-9]*"'
adb forward tcp:9222 localabstract:webview_devtools_remote_<pid>
python outils/cdp.py '<expression JS>'   # nécessite websocket-client
```

## Couche télécommande (2026-11-09)
- `assets/tv.js` : navigation spatiale, ancres, window.open, média. `ActivitePrincipale.java` : Retour filtré, touches média.

## Lecteur en iframe externe (2026-11-09)
- Le JS ne peut pas entrer dans une iframe d'un autre domaine. `tv.js` rend `iframe` focusable ; OK dessus appelle
  `window.TeleWebPont.toucher(x, y, largeurCss)` (pont `addJavascriptInterface`, classe `Pont`).
- `ActivitePrincipale` simule un appui tactile au centre de l'iframe (`toucherLecteur`) et passe en mode `dansLecteur`.
- Dans ce mode, `dispatchKeyEvent` intercepte : OK / lecture-pause = nouvel appui (play/pause), Retour = `sortirDuLecteur()`
  (blur de l'iframe, focus rendu à la page). Le mode est remis à zéro à chaque `onPageStarted`.
- Limite : le bouton plein écran du lecteur n'est pas atteignable à la télécommande. Non testé sur le stick.

## Vidéo noire dans la page (2026-11-09, diagnostiqué sur le stick)
- Lecteur odrab = iframe `sharecloudy.com` qui redirige vers un domaine variable (vromov.com, sadrip.com…), jwplayer + hls.js, H.264 1920x800.
- Dans la page : décodage matériel OK (images comptées, 0 perdue, son OK) mais image NOIRE (WebView Amazon 138, couche SurfaceView).
- En plein écran (`onShowCustomView`) : l'image s'affiche. `requestFullscreen()` depuis tv.js échoue (« Permissions check failed », pas de geste reconnu).
- Cause probable du noir : `.film-player` a `border-radius:12px` + `overflow:hidden` ; la couche vidéo matérielle ne supporte pas
  le découpage arrondi. `tv.js` (`libererLecteurs`) remet des angles droits sur iframe/vidéo et leurs conteneurs.
  VÉRIFIÉ par l'utilisateur le 2026-11-09 : la vidéo s'affiche dans la page.
- Plein écran : image mal placée (coin, ~3/4). Parfaite 1-2 s à la sortie → la couche vidéo (SurfaceView) est dans la WebView.
  `onShowCustomView` masque la WebView en INVISIBLE (pas GONE : plus de mise en page → vidéo figée à l'ancienne géométrie).
  Le redimensionnement d'1 px de la vue plein écran (essayé) ne servait à rien : retiré. INVISIBLE vérifié le 2026-11-09.
- Touches dans le lecteur / plein écran (`dispatchKeyEvent`) : OK et lecture/pause = appui, Menu = F (plein écran jwplayer),
  ⏪⏩ = flèches, ←→ = avance/recul (jwplayer). ↑↓ : dans la page = sortie du lecteur vers le haut/bas,
  en plein écran = volume. Retour = quitte le plein écran, puis sort du lecteur.
- Sortie du lecteur : `window.__telewebSortirLecteur(dy)` (tv.js) donne le focus à l'élément voisin ;
  `iframe.blur()` seul ne reprend pas le focus au contenu de l'iframe.
- Débogage iframe : `Runtime.enable` sur la cible « page » donne les contextes des iframes inter-domaines (pas de cible séparée).
  `outils/cdp.py` exige `websocket-client` (absent du PC, pas de pip) ; un client node (WebSocket natif, Node 22) fonctionne.
- Extra d'intent `--ez temporaire true` : charge une page sans écraser l'adresse mémorisée.
