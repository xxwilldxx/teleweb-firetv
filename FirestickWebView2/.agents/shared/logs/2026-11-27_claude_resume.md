---
auteur: claude
date: 2026-11-27
session: CineRegal — message d'erreur vidzy, fermetures et lenteurs sur le stick (2026-11-23 au 2026-11-27)
---

## Ce qui a été fait
- `assets/lecteur-vidzy.js` (nouveau) : referme le message d'erreur video.js (« video append … failed ») quand le film
  continue (`player.error(null)`), le garde si le film est figé. Injecté dans `vidzy.cc/embed-*.html` par
  `intercepterLecteur` (`shouldInterceptRequest`, page retéléchargée en HttpURLConnection). Journaux `TeleWeb`
  « script ajouté » / « page ignorée » / « page laissée telle quelle ». Vérifié sur le stick le 2026-11-25 (CDP).
- Cause des fermetures (2026-11-25) et des 5 s de retard (2026-11-27) trouvée : le site recharge en boucle
  `movies.codes/fr/server.js` (le script s'ajoute lui-même) → jusqu'à 252 000 balises, rendu à 200 % CPU, mémoire pleine.
  Correctif en tête de `assets/site.js` (refus d'un script de même `src` que `document.currentScript`, copies retirées).
  Vérifié PC puis stick : 1 copie, 349 éléments, rendu à ~27 % CPU ; Walid confirme pause/avance fluides.
- Installé sur le stick du salon (versionCode 26112713). Second stick (GT51CQ2060550UGB) encore en 26111919.
- Handoffs : IP des sticks devenues variables (box), architecture + global CineRegal mis à jour.

## Fichiers modifiés
- `FirestickWebView2/assets/lecteur-vidzy.js` — nouveau.
- `FirestickWebView2/assets/site.js` — anti-boucle de scripts.
- `FirestickWebView2/src/fr/walid/teleweb/ActivitePrincipale.java` — `shouldInterceptRequest` → `intercepterLecteur`.
- `FirestickWebView*/.agents/handoffs/architecture_handoff.md` — IP variables ; CineRegal : notes vidzy et boucle.

## État actuel
Correctifs en place et publiés en Release v1.1 (CineRegal.apk ; ODRAB et Anime-Sama inchangés depuis v1.0).

## Points d'attention pour le prochain agent
- La console de la WebView n'apparaît pas dans logcat sur ce stick : vérifier par CDP (adb forward webview_devtools_remote_<pid>).
- `tv.js` : l'observateur de mutations reparcourt toute la page toutes les 0,4 s tant que le DOM bouge ; à alléger si un site
  ajoute beaucoup d'éléments.
- Mettre à jour le second stick quand Walid ne regarde pas la télé.
