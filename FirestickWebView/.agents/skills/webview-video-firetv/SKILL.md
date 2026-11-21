---
title: Vidéo dans une WebView Amazon (Fire TV)
description: Corriger la vidéo noire (son OK) et le plein écran mal cadré d'un lecteur web dans une WebView Fire TV
---

# Vidéo dans une WebView Amazon (Fire TV Stick, WebView 138)

La WebView Amazon décode la vidéo en matériel et l'affiche sur une couche séparée (SurfaceView),
placée sous la fenêtre ; la page « perce un trou » à l'endroit du `<video>`.

## Symptôme 1 — image noire, son OK, uniquement dans la page
- Cause : un conteneur du lecteur a `border-radius` (+ `overflow:hidden`). Le trou ne sait pas être arrondi.
- Correctif : remettre `border-radius:0 !important` (et `clip-path:none`) sur l'iframe/la vidéo et tous leurs ancêtres.
  Voir `libererLecteurs()` dans `assets/tv.js`. Vérifié le 2026-11-09 sur odrab (iframe jwplayer).
- Silk n'a pas ce problème : il compose la vidéo autrement.

## Symptôme 2 — plein écran : image dans un coin / mal dimensionnée
- La SurfaceView vidéo est un enfant de la WebView, même quand le contenu passe dans la vue de `onShowCustomView`.
- Ne PAS masquer la WebView avec `View.GONE` pendant le plein écran : plus de mise en page → vidéo figée.
  Utiliser `View.INVISIBLE`. Vérifié le 2026-11-09.

## Diagnostic sans voir l'écran
- `adb logcat | grep -E "MediaCodecLogger|cr_MediaCodecBridge"` : « Rendering first frame », images comptées = décodage OK.
- `adb exec-out screencap -p` capture aussi la couche vidéo (utile pour comparer page / plein écran).
- `adb shell dumpsys SurfaceFlinger` : section « HWC layers », ligne `SurfaceView - <appli>` = géométrie réelle de la vidéo.
- Lire les pixels de la vidéo via canvas renvoie 0 : non concluant pour une vidéo décodée en matériel.
