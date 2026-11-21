---
auteur: claude
date: 2026-11-15
session: Duplication de l'appli ODRAB pour un deuxième site
---

## Ce qui a été fait
- Copie de `../FirestickWebView` (sans `build/`) dans ce dossier.
- `build.sh` : `--rename-manifest-package fr.walid.teleweb2` → appli distincte d'ODRAB sur le stick.
- `res/values/strings.xml` : nom provisoire « TéléWeb 2 ».
- Commentaire `am start` de `ActivitePrincipale.java` adapté au nouveau package.
- Build vérifié (aapt2 dump : package `fr.walid.teleweb2`, label « TéléWeb 2 »). Pas encore installé.

- Site cible : `URL_PAR_DEFAUT = "https://cineregal.onl/"` dans `ActivitePrincipale.java`.
- Nom affiché « CineRegal », logo régénéré (`outils/dessiner_logo.py` adapté : bordeaux, clap 🎬).
- Installé sur le Firestick (« Success »), à côté d'ODRAB.

## État actuel
Installé, pas encore testé. L'utilisateur a demandé de NE PAS consulter le site : aucun réglage
spécifique à cineregal, seule la couche générique `tv.js` héritée d'ODRAB s'applique.

## Points d'attention pour le prochain agent
- Lancement manuel : `adb shell am start -n fr.walid.teleweb2/fr.walid.teleweb.ActivitePrincipale -d <url>`.
- Même clé de signature que ODRAB (`cle-signature.jks`), à conserver.

## Suite : corrections après premier test (2026-11-15)
- Voir « Spécifique CineRegal » dans `architecture_handoff.md` : UA bureau, largeur 1280, blocage
  pop-ups/redirections, mode pointeur (Menu), navigation au focus allégée. Installé (« Success »).
- À confirmer par l'utilisateur : centrage du plein écran (hypothèse : lecteur en mode mobile),
  taille du texte à 1280 (passer à 1440/1920 si encore trop gros), site toujours fonctionnel
  (si un clic ne fait rien : chercher « bloquée » dans logcat).
- Ajout de `assets/site.js` (vide) et de l'aperçu PC `outils/apercu.mjs` ; fenêtre ouverte sur le PC.
  L'APK avec `site.js` n'est pas encore réinstallé.
- `site.js` : bandeau pub masqué, flou supprimé, points du carrousel masqués, carrousel en pause sous le
  focus, miniature focus = diapo affichée, ← depuis miniature → « Regarder ».
- `tv.js` : `chercherVoisin` réécrit selon FocusFinder d'Android (faisceau + 13·principal² + secondaire²),
  `visible()` exclut pointer-events:none et parents transparents. Installé sur le stick.
- Reste : vérifier la navigation dans l'en-tête (test faussé : le 1er « header a » est un lien masqué 0×0).
- `tv.js` : iframe « visée » sans focus réel (témoin invisible `temoin` + `iframeVisee`, `focaliser()`,
  `elementActif()`) : la navigation n'est plus bloquée sur une iframe ; OK = entrer (appui tactile Java,
  ou focus réel dans l'aperçu PC). `montrer()` : scroll-padding-top = hauteur de l'en-tête fixe
  (`margeHaute()` via elementsFromPoint) avant scrollIntoView. Testé dans l'aperçu, installé.
- Plein écran maison (tv.js + Java, `PLEIN_ECRAN_MAISON`) : testé dans l'aperçu (entrée 1280x720 plein
  cadre, sortie avec page rétablie), installé. À confirmer sur la télé.
- Aperçu PC : émulation du stick (960x540 x2 mobile tactile), `eval-cadre`, `clic` (tactile), `fermer`.
- Plein écran maison sur la télé : ne marchait pas (pas de fullscreenchange sans vue native) → Java appelle
  `__telewebPleinEcran()` dans onShowCustomView. Menu court = plein écran, Menu long = pointeur.
- Logos : rectangles unis avec le nom (les deux applis). Désinstallation + réinstallation des deux applis
  (cookies perdus). `am force-stop com.amazon.tv.launcher` refusé (paquet protégé) : redémarrage du stick
  nécessaire pour rafraîchir les icônes.
