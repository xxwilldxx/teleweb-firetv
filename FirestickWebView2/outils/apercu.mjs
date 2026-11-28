// Aperçu de l'appli sur le PC : Chrome réglé comme la WebView du Fire TV.
//   - écran du stick : 960x540 points en densité 2 (1920x1080), mode « mobile » (balise viewport prise
//     en compte), tactile déclaré ; balise viewport remplacée comme dans l'appli (LARGEUR_PAGE)
//   - même User-Agent bureau, pour la page et toutes ses iframes (option de lancement de Chrome)
//   - assets/tv.js puis assets/site.js injectés au chargement de chaque page (comme l'appli)
//   - pop-ups d'un autre site fermées d'office (comme l'appli)
//   - toute modification de assets/*.js recharge la page aussitôt
//
// Usage :
//   node outils/apercu.mjs lancer [url]      ouvre la fenêtre et reste actif (à lancer en arrière-plan)
//   node outils/apercu.mjs eval '<js>'       évalue dans la page, affiche le résultat en JSON
//   node outils/apercu.mjs eval-cadre <motif> '<js>'  idem dans l'iframe dont l'adresse contient <motif>
//   node outils/apercu.mjs capture <png>     capture de la page telle qu'elle s'affiche
//   node outils/apercu.mjs clic <x> <y>      appui tactile (coordonnées CSS de la page)
//   node outils/apercu.mjs fermer            ferme la fenêtre d'aperçu
// Le pavé directionnel se simule avec les flèches du clavier, OK avec Entrée.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = 9223;
const RACINE = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const ASSETS = path.join(RACINE, 'assets');
const JAVA = fs.readFileSync(path.join(RACINE, 'src/fr/walid/teleweb/ActivitePrincipale.java'), 'utf8');
const URL_DEFAUT = (JAVA.match(/URL_PAR_DEFAUT = "([^"]+)"/) || [])[1];
const LARGEUR = +((JAVA.match(/LARGEUR_PAGE = (\d+)/) || [])[1]) || 960;
const HAUTEUR = Math.round(LARGEUR * 9 / 16);
const ECRAN = { width: 960, height: 540, deviceScaleFactor: 2, mobile: true };   // Fire TV Stick Lite
const PROFIL = path.join(os.homedir(), '.cache', 'teleweb-apercu-chrome');

const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
const etiquette = (u) => { try { const p = new URL(u).hostname.split('.'); return p[p.length - 2] || ''; } catch { return ''; } };

async function json(chemin) {
  const r = await fetch(`http://127.0.0.1:${PORT}${chemin}`);
  return r.json();
}

// Connexion CDP minimale (WebSocket natif de Node 22)
async function connecter(adresseWs) {
  const ws = new WebSocket(adresseWs);
  await new Promise((ok, ko) => { ws.onopen = ok; ws.onerror = ko; });
  let id = 0;
  const attente = new Map();
  const ecouteurs = [];
  ws.onmessage = (m) => {
    const r = JSON.parse(m.data);
    if (r.id && attente.has(r.id)) {
      const { ok, ko } = attente.get(r.id);
      attente.delete(r.id);
      r.error ? ko(new Error(r.error.message)) : ok(r.result);
    } else {
      ecouteurs.forEach((f) => f(r));
    }
  };
  const envoyer = (method, params = {}, sessionId) => new Promise((ok, ko) => {
    const i = ++id;
    attente.set(i, { ok, ko });
    ws.send(JSON.stringify({ id: i, method, params, sessionId }));
  });
  return { ws, envoyer, ecouter: (f) => ecouteurs.push(f) };
}

async function pagePrincipale() {
  const pages = (await json('/json')).filter((p) => p.type === 'page');
  if (!pages.length) throw new Error('aucune page : lancer d\'abord « node outils/apercu.mjs lancer »');
  return pages[0];
}

// Script injecté : page principale seulement, au chargement complet (comme onPageFinished)
// Même remplacement de la balise viewport que imposerLargeur() dans ActivitePrincipale.java
const VIEWPORT = `(function(l){var t=document.head||document.documentElement;if(!t)return;
var e=(screen.width/l).toFixed(4);var c='width='+l+',initial-scale='+e+',minimum-scale='+e+',maximum-scale='+e;
var m=document.querySelectorAll('meta[name=viewport]');if(m.length){for(var i=0;i<m.length;i++)if(m[i].content!==c)m[i].setAttribute('content',c);return;}
var n=document.createElement('meta');n.name='viewport';n.content=c;t.appendChild(n);
})(${LARGEUR})`;

function scriptInjecte() {
  const tv = fs.readFileSync(path.join(ASSETS, 'tv.js'), 'utf8');
  const site = fs.existsSync(path.join(ASSETS, 'site.js')) ? fs.readFileSync(path.join(ASSETS, 'site.js'), 'utf8') : '';
  return `if (window === window.top) {
  document.addEventListener('DOMContentLoaded', function () { ${VIEWPORT}; });
  var __telewebInjecter = function () {\n${VIEWPORT};\n${tv}\n${site}\n};
  if (document.readyState === 'complete') __telewebInjecter();
  else window.addEventListener('load', __telewebInjecter);
}`;
}

async function lancer(url) {
  fs.mkdirSync(PROFIL, { recursive: true });
  const majeure = (spawnSync('google-chrome', ['--version']).stdout.toString().match(/(\d+)\./) || [])[1] || '138';
  const ua = `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${majeure}.0.0.0 Safari/537.36`;
  const chrome = spawn('google-chrome', [
    `--user-data-dir=${PROFIL}`, `--remote-debugging-port=${PORT}`, `--user-agent=${ua}`,
    '--no-first-run', '--no-default-browser-check', '--autoplay-policy=no-user-gesture-required',
    `--window-size=${ECRAN.width + 20},${ECRAN.height + 110}`, '--app=about:blank',
  ], { detached: true, stdio: 'ignore' });
  chrome.unref();

  let version;
  for (let i = 0; i < 50 && !version; i++) {
    try { version = await json('/json/version'); } catch { await attendre(200); }
  }
  if (!version) throw new Error('Chrome ne répond pas sur le port ' + PORT);
  const page = await pagePrincipale();
  const p = await connecter(page.webSocketDebuggerUrl);
  await p.envoyer('Page.enable');
  await p.envoyer('Emulation.setDeviceMetricsOverride', ECRAN);
  await p.envoyer('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  let idScript = (await p.envoyer('Page.addScriptToEvaluateOnNewDocument', { source: scriptInjecte() })).identifier;
  await p.envoyer('Page.navigate', { url });
  console.log(`aperçu ouvert : ${url} (écran ${ECRAN.width}x${ECRAN.height} x${ECRAN.deviceScaleFactor}, page ${LARGEUR} px)`);

  // Pop-ups : même site → chargée dans la page principale, sinon fermée
  const site = etiquette(url);
  const navigateur = await connecter(version.webSocketDebuggerUrl);
  const traitees = new Set();
  const traiterCible = async (info) => {
    if (info.type !== 'page' || info.targetId === page.id || traitees.has(info.targetId)) return;
    if (!info.url || info.url === 'about:blank') return;   // l'adresse arrive souvent dans un second temps
    traitees.add(info.targetId);
    if (etiquette(info.url) === site) await p.envoyer('Page.navigate', { url: info.url });
    else console.log('pop-up fermée :', info.url);
    await navigateur.envoyer('Target.closeTarget', { targetId: info.targetId }).catch(() => {});
  };
  navigateur.ecouter((m) => {
    if (m.method === 'Target.targetCreated' || m.method === 'Target.targetInfoChanged') traiterCible(m.params.targetInfo);
  });
  await navigateur.envoyer('Target.setDiscoverTargets', { discover: true });

  // Rechargement automatique à chaque modification des scripts
  let minuteur = null;
  fs.watch(ASSETS, () => {
    clearTimeout(minuteur);
    minuteur = setTimeout(async () => {
      try {
        await p.envoyer('Page.removeScriptToEvaluateOnNewDocument', { identifier: idScript });
        idScript = (await p.envoyer('Page.addScriptToEvaluateOnNewDocument', { source: scriptInjecte() })).identifier;
        await p.envoyer('Page.reload');
        console.log(new Date().toLocaleTimeString(), 'scripts modifiés : page rechargée');
      } catch (e) { console.log('rechargement impossible :', e.message); }
    }, 300);
  });
  p.ws.onclose = () => { console.log('fenêtre fermée'); process.exit(0); };
}

async function evaluer(expression, motif) {
  let cible;
  if (motif) {
    cible = (await json('/json')).find((t) => t.type === 'iframe' && t.url.includes(motif));
    if (!cible) throw new Error('aucune iframe dont l\'adresse contient « ' + motif + ' »');
  } else {
    cible = await pagePrincipale();
  }
  const p = await connecter(cible.webSocketDebuggerUrl);
  const r = await p.envoyer('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true });
  console.log(r.exceptionDetails ? 'ERREUR : ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text)
    : JSON.stringify(r.result.value, null, 1));
  p.ws.close();
}

async function cliquer(x, y) {
  const p = await connecter((await pagePrincipale()).webSocketDebuggerUrl);
  // Appui du doigt, comme l'appli (toucherLecteur / mode pointeur) ; la souris est ignorée en mode tactile
  await p.envoyer('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await attendre(60);
  await p.envoyer('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  console.log(`appui en ${x},${y}`);
  p.ws.close();
}

async function capturer(fichier) {
  const p = await connecter((await pagePrincipale()).webSocketDebuggerUrl);
  const r = await p.envoyer('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(fichier, Buffer.from(r.data, 'base64'));
  console.log('capture :', path.resolve(fichier));
  p.ws.close();
}

const [commande, arg, arg2] = process.argv.slice(2);
try {
  if (commande === 'lancer') await lancer(arg || URL_DEFAUT);
  else if (commande === 'eval') await evaluer(arg);
  else if (commande === 'eval-cadre') await evaluer(arg2, arg);
  else if (commande === 'capture') await capturer(arg || 'apercu.png');
  else if (commande === 'clic') await cliquer(+arg, +arg2);
  else if (commande === 'fermer') {
    const v = await json('/json/version');
    const n = await connecter(v.webSocketDebuggerUrl);
    await n.envoyer('Browser.close').catch(() => {});
    console.log('aperçu fermé');
  }
  else console.log('Usage : node outils/apercu.mjs lancer [url] | eval \'<js>\' | capture <png>');
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
