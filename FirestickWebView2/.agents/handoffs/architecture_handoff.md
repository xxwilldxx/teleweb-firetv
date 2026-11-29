---
updated: 2026-11-29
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
- `assets/lecteur-vidzy.js` — ajouté à la page du lecteur vidzy par `intercepterLecteur` (2026-11-23).
- `outils/cdp.py` — exécute du JS dans la WebView via DevTools (débogage activé dans l'appli).
- `outils/dessiner_logo.py <dossier> <texte> <fond> <texte-couleur>` : icône 192x192 et bannière 320x180,
  rectangle uni #141414, « CINEREGAL » ambre #F59E0B en Ubuntu Bold (2026-11-15).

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
- Lecteur vidzy mesuré le 2026-11-23 (aperçu PC) : cineregal → iframe `vidzy.org/movie/<id>/vf` → iframe `vidzy.cc/embed-*.html`,
  video.js 8.20.0 + VHS réglages d'usine (GOAL 30 s → MAX 60 s, BACK 30 s). Morceaux HLS de 10 s ; mesuré ≈ 67 s d'avance
  + 28 s derrière en mémoire. Taille : 1,2 Mo/morceau en 488p, 5,7 Mo/morceau vu sur la photo d'erreur (HD) ≈ 55 Mo en tampon.
  Erreur régulière sur le stick : « video append of …b failed for segment #N » (VHS, ajout refusé hors quota) — cause probable : mémoire.
- Correctif du message (2026-11-23) : le film continue malgré l'erreur, seul le message gêne. `shouldInterceptRequest` →
  `intercepterLecteur` télécharge `vidzy.*/embed-*.html` (HttpURLConnection, en-têtes de la requête, UA de l'appli, cookies
  du CookieManager, Set-Cookie recopiés) et insère `assets/lecteur-vidzy.js` après `<head>`. Le script : film qui avance
  ≥ 1 s après l'erreur → `player.error(null)` (message refermé) ; temps figé ou pause → message gardé. Tout échec → null
  (chargement normal). Testé sur PC (erreur simulée, 2 cas OK). Logcat `TeleWeb` : « lecteur vidzy : script ajouté »,
  console « [TeleWeb] lecteur vidzy surveillé ». Diagnostic (2026-11-25) : « page ignorée » (page vidzy hors `/embed-`),
  « page laissée telle quelle (statut …) ». 1er essai stick 2026-11-24 : aucun de ces journaux, cause non trouvée.
  2026-11-25 : script ajouté à chaque épisode/film, lecteur surveillé (vu par CDP). Mais appli tuée 2 fois au 1er plan
  (12:41, 12:59, série) : mémoire du stick à 95-96 %, le système ferme d'abord le reste puis CineRegal. Lien avec le script non établi.
- Boucle du site (trouvée le 2026-11-27, cause des fermetures et des 5 s de retard) : `movies.codes/fr/server.js`
  s'ajoute lui-même en `<script>` à chaque exécution → 178 000 à 252 000 balises par film, rendu à 200 % CPU, mémoire pleine.
  L'observateur de mutations de `tv.js` (rendreFocusables toutes les 0,4 s) aggrave. Correctif en tête de `assets/site.js` :
  appendChild/insertBefore refusent un script de même `src` que `document.currentScript`, copies existantes retirées.
  Vérifié PC (1 copie, 6 lecteurs dans SHARED_STREAM_SERVERS) et en direct sur le stick par CDP (203 % → 3 % CPU).
- Aperçu PC : `node outils/apercu.mjs lancer` (Chrome, profil `~/.cache/teleweb-apercu-chrome`, port 9223,
  émulation du stick : 960x540 x2 mobile + tactile, UA bureau pour toutes les frames, viewport remplacé
  comme l'appli, tv.js + site.js au `load`, pop-ups d'autres sites fermées, rechargement auto à chaque
  modif de `assets/`). Puis `eval`, `eval-cadre <motif>` (iframe), `capture`, `clic x y` (appui tactile,
  coordonnées CSS ; n'atteint pas les iframes d'autres domaines), `fermer`. Le plein écran natif de
  Chrome PC ne reproduit PAS celui de la WebView.

- Adresse du site (2026-11-28) : `URL_PAR_DEFAUT` = https://cineregal.biz/ (v1.2, demande de Walid, catalogue plus fourni ; `cineregale.biz` n'existe pas).
  Site refait en Next.js (`/fiche/…`, `/lecture/…`), pas le même que cineregal.onl : `site.js`, `tv.js` et la correction de boucle
  y sont NON TESTÉS ; lecteur non lancé dans l'aperçu PC (film récent et ancien). Clé SharedPreferences changée en `url_biz` pour ignorer
  l'ancienne adresse mémorisée. Retour possible vers .onl : v1.1 (tag GitHub) ou remettre l'ancienne adresse.
- 2026-11-28, même soir : v1.2 (.biz) « éclatée » sur la Google TV de Walid (rien ne marchait) → v1.3 remet cineregal.onl,
  clé `url_onl` pour ignorer l'adresse .biz mémorisée. Adapter .biz plus tard (tester d'abord sur le stick).
- v1.4 (2026-11-28) : retour sur cineregal.biz (clé `url_biz2`). Navigation réparée : `imposerLargeur` modifie la balise viewport
  au lieu de la retirer (React/Next la gère ; retirée → adresse changée mais écran figé). `tv.js` : `window.open` vers un autre site
  renvoie une fausse fenêtre et signale le retour (focus à 1,3 s, puis focus rendu au bouton) → les 4 pubs exigées par le site
  passent sans s'afficher. Cloudflare Turnstile qui suit échoue sur le Fire TV Stick (erreur 600010, même avec l'UA Android) :
  non contourné ; à vérifier sur Google TV. Les sticks de la maison restent en v1.3 (.onl).
- 2026-11-28 23:00 : Turnstile échoue aussi SANS aucun script de l'appli (ni tv.js/site.js ni viewport), touches réelles :
  « Échec de la vérification ». Cloudflare refuse la WebView elle-même (Fire TV ; Walid : idem sur Google TV). Films .biz non lisibles dans l'appli.
- 2026-11-29 : essai « cadres about:/data:/blob: autorisés dans shouldOverrideUrlLoading » (APK de test tv/biz.apk) : Turnstile
  échoue toujours sur Google TV. **v1.5 = retour au code de la v1.3 (cineregal.onl)**, versionCode 26112914 (au-dessus des
  essais .biz, sinon Android refuse l'installation). Le travail .biz (viewport modifiée, fausse fenêtre pour les pubs) reste dans
  le commit fc2452d (v1.4) si on y revient. Piste non essayée : UA d'origine + cadres about: ensemble.
