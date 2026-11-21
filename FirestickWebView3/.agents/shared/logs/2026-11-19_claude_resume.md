---
auteur: claude
date: 2026-11-19
session: Copie de l'appli Firestick pour anime-sama.to
---

## Ce qui a été fait
- Dossier copié depuis `../FirestickWebView2` (sans `build/` ni les anciens logs).
- `URL_PAR_DEFAUT` = https://anime-sama.to/ ; nom affiché « Anime-Sama » ; `build.sh` renomme le package en `fr.walid.teleweb3` (installable à côté d'ODRAB et de CineRegal).
- Logo : `python3 outils/dessiner_logo.py res/drawable "ANIME-SAMA" "#1B2A4A" "#FFFFFF"` (placeholder, pas le vrai logo du site).
- Build vérifié (aapt2 : package `fr.walid.teleweb3`, label « Anime-Sama »), installé sur le Firestick 192.168.0.4:5555 (`Success`), l'appli a pris le focus.

## Fichiers modifiés
- `src/fr/walid/teleweb/ActivitePrincipale.java` — URL par défaut et commentaires.
- `build.sh`, `res/values/strings.xml`, `res/drawable/*.png`, `.agents/handoffs/global_handoff.md`.

## État actuel
Installée et lancée. Pas testée à la télécommande : navigation, lecteur et plein écran à vérifier.

## Points d'attention pour le prochain agent
- `assets/tv.js` et le pont lecteur viennent de CineRegal (lecteur jwplayer en iframe) : anime-sama peut utiliser d'autres lecteurs, à tester.
- Lancement manuel : `adb shell am start -n fr.walid.teleweb3/fr.walid.teleweb.ActivitePrincipale -d <url>`.

## Test réel sur le stick (2026-11-19, via adb + DevTools, avec l'accord de l'utilisateur)
Fonctionne : page chargée (UA Chrome Windows, viewport 1280), `tv.js` et le pont `TeleWebPont` présents, cadre bleu de focus,
flèches (logo, bandeau, carrousel, liens), OK ouvre une fiche, DOWN depuis SUIVANT vise le lecteur `ansembed.net`,
OK lance la vidéo (image qui change), aucune pop-up de pub ouverte, l'appli garde le focus.
À améliorer :
- Les menus « Saison / Épisode / Lecteur » du site s'ouvrent dès que le focus arrive dessus ; BAS reste dans la liste ouverte
  (liste en 2 colonnes, boucle). Sortir : OK sur un élément (referme), puis DROITE jusqu'à « Cinéma », puis BAS ×3
  (× de la bannière, SUIVANT, lecteur). Piste : refermer le menu au BAS sur le dernier élément, ou viser le lecteur directement.
- Le carrousel d'accueil donne le focus à un DIV de 960 px et à de petits boutons de 8 px (points).
- Pas testés : plein écran, touche Retour, autres lecteurs (VOE, Uqload, Sendvid, Earnvids), recherche au clavier, iframes de pub (cadre-*).

## Corrections des menus (2026-11-19, testées sur le stick, validées par l'utilisateur)
- `assets/site.js` réécrit pour Anime-Sama (les réglages CineRegal — carrousel React, bandeau — sont retirés).
- Menus du site `.as-dd` (Saison / Épisode / Lecteur) : le site gère déjà haut/bas et tv.js déplaçait aussi le focus
  (une option sur deux sautée, impossible de descendre vers le lecteur). Maintenant : OK ouvre, haut/bas dans la liste
  sont laissés au site, haut/bas sur un bouton fermé avancent sans ouvrir, gauche/droite referment le menu, un menu
  resté ouvert est refermé quand le focus en sort. Fermeture = clic sur le bouton (l'Échap simulé ne marche pas).
- Liste longue (> 30 options, ex. 220 épisodes) : le focus arrive dans « Aller à l'épisode… » (taper un numéro, BAS, OK).
- `ActivitePrincipale.onBackPressed` appelle `window.__telewebRetourPage()` (site.js) : Retour referme un menu ouvert
  avant de reculer dans l'historique.
- Vérifié : recherche (saisie, liste, OK), saison, épisode (dont 150 sur Naruto), lecteur ; APK installé = dernier build.
- Pubs : pop-ups vers un autre site et redirections de page entière bloquées ; encarts de pub NON masqués (pas de filtre).
