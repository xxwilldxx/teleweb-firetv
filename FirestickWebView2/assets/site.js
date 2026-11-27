// Ajustements propres au site (CineRegal), injectés après tv.js à chaque chargement de page.
// Même fichier dans l'appli et dans l'aperçu PC (outils/apercu.mjs) : on règle ici, on voit tout de suite.
(function () {
  if (window.__telewebSite) return;
  window.__telewebSite = true;

  // ---- Script du site qui se recharge sans fin (constaté le 2026-11-27) ----
  // movies.codes/fr/server.js ajoute à la page une balise <script> qui pointe… vers lui-même :
  // chaque exécution en ajoute une autre. Sur le stick : ~178 000 balises en un film, processeur
  // saturé (pause / avance avec 5 s de retard) puis appli fermée faute de mémoire.
  // On refuse qu'un script s'ajoute lui-même (même adresse que le script en cours d'exécution)
  // et on retire les copies déjà accumulées. Les autres scripts passent normalement.
  (function () {
    function copieDeLuiMeme(noeud) {
      var courant = document.currentScript;
      return noeud && noeud.tagName === 'SCRIPT' && noeud.src && courant && courant.src === noeud.src;
    }
    var ajouter = Node.prototype.appendChild;
    var inserer = Node.prototype.insertBefore;
    Node.prototype.appendChild = function (noeud) {
      return copieDeLuiMeme(noeud) ? noeud : ajouter.call(this, noeud);
    };
    Node.prototype.insertBefore = function (noeud, repere) {
      return copieDeLuiMeme(noeud) ? noeud : inserer.call(this, noeud, repere);
    };
    var vus = {};
    var scripts = document.querySelectorAll('script[src]');
    for (var i = 0; i < scripts.length; i++) {
      var s = scripts[i];
      if (vus[s.src]) s.remove(); else vus[s.src] = true;
    }
  })();

  // Styles : masquer, déplacer, agrandir… (sélecteurs à adapter au site)
  var CSS = [
    // Bandeau de pub fixé en bas de l'écran (cache le bouton « Regarder »)
    '.banner_wrapper, .banner-ngang { display: none !important; }',
    // Flou d'arrière-plan : très coûteux pour le processeur graphique du stick à chaque défilement.
    // L'en-tête fixe devient opaque à la place.
    '*, *::before, *::after { -webkit-backdrop-filter: none !important; backdrop-filter: none !important; }',
    'header.fixed { background-color: #0a0a0a !important; }',
    // Points de pagination du carrousel : doublon des miniatures, minuscules à la télécommande
    'button[aria-label^="Aller à la diapositive"] { display: none !important; }'
  ].join('\n');

  var style = document.createElement('style');
  style.id = 'teleweb-site';
  style.textContent = CSS;
  (document.head || document.documentElement).appendChild(style);

  // ---- Carrousel « À la une » de l'accueil --------------------------------
  // Le site le fait tourner par un useEffect React : setInterval(avancer, 6e3), sans aucune pause.
  // On arrête ce minuteur (fonction de nettoyage de l'effet) et on le remplace par le nôtre,
  // suspendu tant que le focus est dans le carrousel.
  var SELECTEUR_CARROUSEL = 'div.group.touch-pan-y.overflow-hidden';

  function fibre(noeud) {
    for (var k in noeud) if (k.indexOf('__reactFiber$') === 0) return noeud[k];
    return null;
  }

  // Effet React dont le code lance un setInterval de 6 s, dans les hooks d'un composant
  function effetMinuteur(f) {
    for (var h = f.memoizedState; h && typeof h === 'object' && 'next' in h; h = h.next) {
      var e = h.memoizedState;
      if (e && typeof e.create === 'function' && /setInterval\(/.test(String(e.create)) &&
          /6e3|6000/.test(String(e.create))) return e;
    }
    return null;
  }

  function brancherCarrousel() {
    var carrousel = document.querySelector(SELECTEUR_CARROUSEL);
    if (!carrousel) return;
    for (var f = fibre(carrousel); f; f = f.return) {
      if (typeof f.type !== 'function' || !f.memoizedState) continue;
      var e = effetMinuteur(f);
      if (!e) continue;
      if (e.__teleweb) return;
      e.__teleweb = true;
      var arreter = e.inst ? e.inst.destroy : e.destroy;   // React 19 : e.inst.destroy
      var avancer = e.deps && e.deps[0];
      if (typeof arreter !== 'function' || typeof avancer !== 'function') return;
      arreter();
      var notre = setInterval(function () {
        if (!carrousel.contains(document.activeElement)) avancer();
      }, 6000);
      // Démontage du composant (changement de page) : React appellera ceci
      var nettoyer = function () { clearInterval(notre); };
      if (e.inst) e.inst.destroy = nettoyer; else e.destroy = nettoyer;
      return;
    }
  }
  brancherCarrousel();
  setInterval(brancherCarrousel, 1500);   // l'accueil peut être (re)monté plus tard

  // Gauche depuis une miniature : droit sur « Regarder » de la diapo affichée.
  // (Sinon la navigation spatiale part vers la barre de recherche, qui fait toute la largeur.)
  // Écoute sur window en capture : passe avant la navigation de tv.js (écoutée sur document).
  window.addEventListener('keydown', function (e) {
    if (e.key !== 'ArrowLeft') return;
    var a = document.activeElement;
    var carrousel = a && a.closest && a.closest(SELECTEUR_CARROUSEL);
    if (!carrousel || a.tagName !== 'BUTTON' || a.innerText.trim()) return;
    var boutons = carrousel.querySelectorAll('button');
    for (var i = 0; i < boutons.length; i++) {
      var b = boutons[i];
      if (/regarder/i.test(b.innerText) && getComputedStyle(b).pointerEvents !== 'none') {
        b.focus();
        b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        e.preventDefault();
        e.stopPropagation();
        return;
      }
    }
  }, true);

  // Une miniature du carrousel qui reçoit le focus devient la diapo affichée :
  // « Regarder » lance alors bien le film qu'on voit.
  document.addEventListener('focusin', function (e) {
    var b = e.target;
    if (b.tagName === 'BUTTON' && !b.innerText.trim() && b.closest(SELECTEUR_CARROUSEL)) b.click();
  }, true);
})();
