# TéléWeb — 3 applis pour Fire TV et Android TV

Des applis toutes simples qui ouvrent un site en plein écran et le rendent pilotable
à la télécommande : un cadre bleu montre où on est, les flèches se déplacent, OK clique,
Retour revient en arrière.

| Appli | Site ouvert | Code source |
|---|---|---|
| **ODRAB** | odrab.com | [`FirestickWebView/`](FirestickWebView) |
| **CineRegal** | cineregal.onl | [`FirestickWebView2/`](FirestickWebView2) |
| **Anime-Sama** | anime-sama.to | [`FirestickWebView3/`](FirestickWebView3) |

Les trois s'installent côte à côte sur le même appareil.

## Est-ce que ça marche sur ma télé ?

✅ **Oui**
- Fire TV sous Fire OS : Fire TV Stick (Lite, 4K, 4K Max, 4K Plus), Fire TV Cube, télés avec Fire TV intégré.
- Android TV / Google TV : télés Sony, Philips, TCL, Xiaomi, certaines Hisense ;
  Chromecast avec Google TV, Google TV Streamer, Nvidia Shield, Xiaomi TV Box.

❌ **Non**
- Télés Samsung (Tizen), LG (webOS), Hisense sous VIDAA : elles n'acceptent pas les APK.
  Solution : brancher un Fire TV Stick ou une clé Google TV en HDMI.
- Fire TV sous **Vega OS** : Fire TV Stick 4K Select, nouveau Fire TV Stick HD (2026).
  Pour vérifier : Paramètres → Ma Fire TV → À propos. Si la version commence par « 1. », c'est Vega OS.

## Installer

### 1. Installer l'appli Downloader
- **Fire TV** : chercher « Downloader » (icône orange, éditeur AFTVnews) et l'installer.
- **Google TV / Android TV** : installer « Downloader by AFTVnews » depuis le Play Store.

### 2. Autoriser Downloader à installer des applis (une seule fois)
- **Fire TV** : Paramètres → Ma Fire TV → À propos → cliquer **7 fois** sur le nom de l'appareil
  (ça débloque les « Options pour les développeurs »). Revenir en arrière → Options pour les développeurs
  → Installer des applis inconnues (ou « Applis de sources inconnues ») → **Downloader : activé**.
- **Google TV** : Paramètres → Système → À propos → cliquer **7 fois** sur « Build de l'OS Android TV ».
  Puis Paramètres → Applis → Sécurité et restrictions → Sources inconnues → **Downloader : activé**.

Le nom exact des menus peut varier un peu selon le modèle.

### 3. Télécharger l'appli
Dans Downloader, taper dans le champ d'adresse :

```
bensaoula-walid.fr/tv
```

Une page s'ouvre avec un bouton par appli : choisir, attendre le téléchargement, puis **Installer**.

Liens directs, si besoin :
- ODRAB : `https://github.com/xxwilldxx/teleweb-firetv/releases/latest/download/ODRAB.apk`
- CineRegal : `https://github.com/xxwilldxx/teleweb-firetv/releases/latest/download/CineRegal.apk`
- Anime-Sama : `https://github.com/xxwilldxx/teleweb-firetv/releases/latest/download/Anime-Sama.apk`

L'appli apparaît ensuite dans la liste des applis de la télé.

## Utilisation
- **Flèches** : déplacer le cadre bleu.
- **OK** : cliquer (ouvrir une fiche, lancer la vidéo).
- **Retour** : page précédente. Sur Anime-Sama, Retour referme d'abord un menu ouvert (Saison, Épisode, Lecteur).
- Les pop-ups de pub qui ouvrent un autre site sont bloquées.

Les applis n'hébergent aucun contenu : elles affichent le site tel quel, comme un navigateur.

## Compiler soi-même
Sans Gradle, un seul script par appli :

```bash
cd FirestickWebView3
./build.sh            # → build/teleweb.apk
./build.sh install    # compile puis installe sur l'appareil (FIRESTICK=ip:5555)
```

Il faut le SDK Android (platform 34, build-tools 34.0.0) et un JDK 17, par défaut dans
`~/Android/Sdk` et `~/Android/jdk-17` (sinon `ANDROID_HOME` et `JAVA_HOME`).

La clé de signature n'est pas dans le dépôt : `build.sh` en crée une nouvelle. Un APK signé avec
une autre clé ne peut pas remplacer celui de la page de téléchargement : il faut d'abord désinstaller l'ancien.

Changer de site sans recompiler :
`adb shell am start -n fr.walid.teleweb3/fr.walid.teleweb.ActivitePrincipale -d <url>`
