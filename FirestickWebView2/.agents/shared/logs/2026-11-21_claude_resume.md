---
auteur: claude
date: 2026-11-21
session: Publication des 3 applis sur GitHub et page de téléchargement Downloader
---

## Ce qui a été fait
- Dépôt git créé à la racine de `Maison-Connectee/` (`.gitignore` en liste blanche : FirestickWebView, FirestickWebView2,
  FirestickWebView3, `page-tv/`, README ; `*.jks`, `*.apk`, `build/` exclus). Identité git locale : xxwilldxx + email noreply GitHub.
- Dépôt public https://github.com/xxwilldxx/teleweb-firetv poussé (branche `main`).
- Release `v1.0` : `ODRAB.apk`, `CineRegal.apk`, `Anime-Sama.apk` = les `build/teleweb.apk` du 2026-11-19 (ceux installés sur le stick).
  Téléchargements testés (HTTP 200, fichiers identiques octet pour octet).
- Page `https://bensaoula-walid.fr/tv/` (3 gros boutons avec les icônes, focus télécommande, `noindex`) envoyée en FTPS
  dans `public_html/tv/` ; source dans `page-tv/`. Taper `bensaoula-walid.fr/tv` dans Downloader suffit (redirection http → /tv/ OK).
- README racine : appareils compatibles (Fire OS, Android/Google TV), incompatibles (Samsung, LG, VIDAA, Fire TV sous Vega OS),
  installation via Downloader, compilation.
- `FirestickWebView3/.agents/handoffs/architecture_handoff.md` : package corrigé (`teleweb3`, il restait `teleweb2`).

## Fichiers modifiés
- `.gitignore`, `README.md`, `page-tv/*` (nouveaux, racine `Maison-Connectee/`).
- `*/.agents/handoffs/global_handoff.md` — section « Publication ».

## État actuel
En ligne et testé côté serveur. Pas encore testé sur la télé d'un ami (aucun test Google TV à ce jour).

## Points d'attention pour le prochain agent
- Ne jamais publier `cle-signature.jks` : c'est elle qui permet de livrer des mises à jour installables par-dessus.
- Nouvelle version : rebuild, renommer, `gh release create vX.Y <apk>` → le lien `releases/latest/download/` suit tout seul.
- Prévu ensuite : nettoyage du Fire TV Stick (dumbtv / CleanYourTV, lecture seule d'abord) et blocage des pubs dans les applis.
