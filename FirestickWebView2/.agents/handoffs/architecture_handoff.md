---
updated: 2026-11-15
---

# Architecture — TéléWeb

## Stack
- Java 8 (sans AndroidX, sans Gradle), minSdk 25, targetSdk 34. Package installé `fr.walid.teleweb2`
  (renommé au build par `--rename-manifest-package`), classes Java dans `fr.walid.teleweb`.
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
  rectangle uni #141414, « CINEREGAL » ambre #F59E0B en Ubuntu Bold (2026-11-15).

## Appareils (réseau maison, vérifié le 2026-11-09)
- Fire TV Stick Lite (AFTSS, « sheldon », MT8695) : 192.168.0.4, Fire OS 7.7.1.7 (Android 9),
  Amazon WebView 138, 1 Go de RAM (~170 Mo libres), 1080p. ADB réseau actif, clé PC autorisée
  (`~/.android/adbkey`).
- Second Fire TV non identifié : 192.168.0.5 (n'a pas accepté la connexion ADB).
- Télé Hisense sous VIDAA : 192.168.0.3 — pas d'ADB, aucun OS alternatif possible.

## Constats techniques
- Widevine L1 disponible dans la WebView (`HW_SECURE_ALL` accepté), lecture chiffrée testée OK
  sur l'exemple dash.js Widevine.
- Viewport CSS 960x540 (dpr 2) et user-agent « Mobile » : le site peut servir sa version mobile.

## Débogage
```
adb connect 192.168.0.4:5555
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

## Spécifique CineRegal (2026-11-15, installé, non testé)
Retours de l'utilisateur : plein écran décentré (image coupée à gauche), site « trop zoomé » et lent,
pubs en pop-up et sur l'iframe difficiles à fermer. Lecteur vu sur photo : icône cadenas = interface
mobile (type ArtPlayer). Le site n'a PAS été consulté (demande de l'utilisateur).
- User-Agent Chrome Windows (version Chrome reprise de la WebView) : version bureau du site et du lecteur.
- `LARGEUR_PAGE = 1280` : `imposerLargeur()` remplace la balise viewport (width=1280, échelle fixe
  écran/1280) à `onPageCommitVisible` et `onPageFinished`. 0 = désactivé.
- Pop-ups : `setSupportMultipleWindows(true)` + `onCreateWindow` avec une WebView jetable qui lit
  l'adresse ; chargée seulement si même site (`etiquetteSite`, ex. « cineregal »). Sans geste : refusée.
- `shouldOverrideUrlLoading` bloque les navigations de la page principale vers un autre site (hors
  redirections serveur). Journal logcat `TeleWeb` : « pop-up bloquée » / « redirection bloquée ».
- Mode pointeur : appui LONG sur Menu (≡) affiche/range une flèche (`VuePointeur`) ; pavé = déplacement accéléré,
  bord = molette (ACTION_SCROLL souris), OK = appui tactile, Retour = range le pointeur. Survol souris
  envoyé à chaque déplacement (commandes du lecteur). Menu appui COURT = plein écran (`basculerPleinEcran`).
- `tv.js` : `chercherVoisin` = règle FocusFinder d'Android (faisceau, puis 13·principal² + secondaire²) ;
  `visible()` exclut pointer-events:none et parents transparents. Une iframe n'est que « visée »
  (focus réel sur un témoin invisible) : OK pour y entrer. `montrer()` défile sous l'en-tête fixe.
- `site.js` (CineRegal) : pub du bas, flou, points du carrousel masqués ; carrousel en pause sous le
  focus (minuteur React remplacé) ; miniature focus = diapo ; ← depuis miniature → « Regarder ».
- `assets/site.js` : ajustements propres au site (CSS / JS), injecté après `tv.js` (Java concatène les deux).
- Plein écran « maison » (`PLEIN_ECRAN_MAISON`, Java + tv.js) : le natif décalait/rognait l'image du
  lecteur vidzy (video.js, iframe dans iframe). `onShowCustomView` refuse la vue native et appelle
  `__telewebPleinEcran()` (sans vue native, la WebView n'envoie PAS fullscreenchange ; ce chemin-là ne sert
  qu'à l'aperçu PC) ; tv.js étire l'iframe en `position:fixed` 100vw×100vh
  (ancêtres neutralisés : transform, filter, contain, z-index, opacité). Re-demande ou Retour = sortie.
  Java : `pleinEcranMaison` (pont `pleinEcran`) → OK = appui au centre, ↑↓ au lecteur, Retour = sortie.
- Aperçu PC : `node outils/apercu.mjs lancer` (Chrome, profil `~/.cache/teleweb-apercu-chrome`, port 9223,
  émulation du stick : 960x540 x2 mobile + tactile, UA bureau pour toutes les frames, viewport remplacé
  comme l'appli, tv.js + site.js au `load`, pop-ups d'autres sites fermées, rechargement auto à chaque
  modif de `assets/`). Puis `eval`, `eval-cadre <motif>` (iframe), `capture`, `clic x y` (appui tactile,
  coordonnées CSS ; n'atteint pas les iframes d'autres domaines), `fermer`. Le plein écran natif de
  Chrome PC ne reproduit PAS celui de la WebView.
