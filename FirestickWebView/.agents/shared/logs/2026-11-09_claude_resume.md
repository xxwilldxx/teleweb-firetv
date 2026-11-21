---
auteur: claude
date: 2026-11-09
session: Lecteur iframe externe pilotable à la télécommande
---

## Ce qui a été fait
- Pont Java `TeleWebPont` : appui tactile simulé au centre d'une iframe (OK / lecture-pause).
- Retour dans le lecteur : rend le focus à la page au lieu de reculer l'historique.
- `tv.js` : `iframe` ajouté aux éléments focusables, OK sur iframe appelle le pont.

## Fichiers modifiés
- `src/fr/walid/teleweb/ActivitePrincipale.java` — pont, dispatchKeyEvent, mode dansLecteur
- `assets/tv.js` — iframe focusable, appel du pont
- `.agents/handoffs/architecture_handoff.md` — section lecteur iframe

## État actuel
Compile (build/teleweb.apk). NON installé ni testé sur le stick.

## Points d'attention pour le prochain agent
- Plein écran du lecteur non pilotable aux touches. Le pont est exposé à toutes les frames (risque faible : seulement un appui).

## Suite de session (2026-11-09)
- Cadre de focus dessiné par un calque fixe (`tv.js`), navigation par bords (grands blocs atteignables).
- Entrée dans l'iframe détectée (méthode `entrer` du pont) ; flèche bloquée sur une iframe sans voisin.
- Image noire : plein écran = image OK. Plein écran auto par JS abandonné (refusé sans geste).
- Cause probable trouvée : coins arrondis (`border-radius` + `overflow:hidden`) du conteneur. Neutralisés par `libererLecteurs()`.
- Touches télécommande associées au lecteur : Menu = plein écran (F), ⏪⏩, OK/lecture-pause, Retour.
- Extra `temporaire` pour tester une URL sans écraser l'adresse mémorisée.
- À vérifier par l'utilisateur (c'est lui qui teste, ne pas lancer de tests sur le stick) : image dans la page, Menu = plein écran.
- Vidéo dans la page : OK (confirmé par l'utilisateur). Plein écran : image dans un coin → rafraîchissement forcé ajouté (`rafraichirPleinEcran`), à confirmer.
- Sortie du lecteur impossible (flèches prises par jwplayer) : ↑↓ hors plein écran et Retour sortent via `__telewebSortirLecteur`. À confirmer.
- Plein écran mal cadré : WebView masquée en INVISIBLE au lieu de GONE (la SurfaceView vidéo est dans la WebView). À confirmer.
- Plein écran INVISIBLE : confirmé par l'utilisateur (« Parfait »).
- Nouveau logo (icône + bannière) généré par `outils/dessiner_logo.py`, installé sur le stick.
- Logo refait au style du bouton ODRAB (demande de l'utilisateur), installé. Nom affiché de l'appli : « ODRAB » (res/values/strings.xml, nom_app).

## 2026-11-15
- `URL_PAR_DEFAUT` = https://odrab.com/elvfzdln/home/odrab (l'adresse n'était mémorisée qu'en
  SharedPreferences sur le stick, perdue à la désinstallation).
- Désinstallation + réinstallation d'ODRAB à la demande de l'utilisateur (icône « bizarre » sur le lanceur).
  Les PNG `res/drawable/` sont corrects ; problème probable de cache du lanceur Fire TV.
- Copie de l'appli pour cineregal.onl dans `../FirestickWebView2`.
