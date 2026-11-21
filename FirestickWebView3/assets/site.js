// Ajustements propres au site (Anime-Sama), injectés après tv.js à chaque chargement de page.
// Même fichier dans l'appli et dans l'aperçu PC (outils/apercu.mjs).
(function () {
  if (window.__telewebSite) return;
  window.__telewebSite = true;

  // Flou d'arrière-plan : très coûteux pour le processeur graphique du stick à chaque défilement.
  var style = document.createElement('style');
  style.id = 'teleweb-site';
  style.textContent = '*, *::before, *::after { -webkit-backdrop-filter: none !important; backdrop-filter: none !important; }';
  (document.head || document.documentElement).appendChild(style);

  // ---- Menus Saison / Épisode / Lecteur ------------------------------------
  // Composant du site : un bouton « .as-dd-bouton » ouvre un panneau « .as-dd-panneau » (options « .as-dd-option »,
  // plus un champ « Aller à l'épisode… » sur les longues listes). Le site gère déjà le clavier : haut/bas sur le
  // bouton ouvre la liste, haut/bas dans la liste change d'option, Entrée choisit, Échap referme.
  // Sans ajustement, tv.js déplace aussi le focus au même moment : une option sur deux est sautée (1, 3, 5…)
  // et, depuis un bouton fermé, on ne peut plus descendre vers le lecteur.
  var NB_OPTIONS_RECHERCHE = 30;   // au-delà, on arrive directement dans le champ « Aller à l'épisode… »

  function dansPanneau(el) { return !!(el && el.closest && el.closest('.as-dd-panneau')); }
  function surBouton(el) { return !!(el && el.closest && el.closest('.as-dd-bouton')); }
  function menuOuvert() { return document.querySelector('.as-dd-bouton[aria-expanded="true"]'); }

  // Referme le menu ouvert : un clic sur son bouton (l'Échap simulé ne referme pas le menu du site).
  // Le site rend alors le focus au bouton. Vrai s'il y avait un menu ouvert.
  function fermerMenu() {
    var b = menuOuvert();
    if (!b) return false;
    b.click();
    return true;
  }

  // 1) Avant tv.js (écoute sur window en capture) : dans un menu ouvert, haut/bas sont laissés au site seul
  //    (tv.js ignore un événement déjà « defaultPrevented ») ; gauche/droite referment le menu (le focus revient au bouton), puis tv.js
  //    poursuit depuis le bouton (sauf dans le champ de recherche, où ils déplacent le curseur).
  window.addEventListener('keydown', function (e) {
    if (!dansPanneau(e.target)) return;
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
    } else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && e.target.tagName !== 'INPUT') {
      fermerMenu();
    }
  }, true);

  // 2) Après tv.js (même nœud, même phase, enregistré ensuite) : haut/bas sur un bouton fermé ne doit plus
  //    ouvrir la liste (c'est OK qui l'ouvre) ; la navigation de tv.js a déjà déplacé le focus.
  document.addEventListener('keydown', function (e) {
    if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && surBouton(e.target)) e.stopPropagation();
  }, true);

  // 2 bis) Le site ne referme pas un menu quand le focus en sort : on le referme (et on garde le focus où il est allé).
  document.addEventListener('focusin', function (e) {
    var b = menuOuvert();
    if (!b || b.closest('.as-dd').contains(e.target)) return;
    var cible = e.target;
    b.click();
    cible.focus({ preventScroll: true });
  }, true);

  // 3) Liste longue (ex. 220 épisodes) : à l'ouverture, le focus va au champ « Aller à l'épisode… »
  //    (taper un numéro, puis bas, puis OK) plutôt qu'à l'option courante.
  new MutationObserver(function (muts) {
    for (var i = 0; i < muts.length; i++) {
      var b = muts[i].target;
      if (!b.classList || !b.classList.contains('as-dd-bouton') || b.getAttribute('aria-expanded') !== 'true') continue;
      var cadre = b.closest('.as-dd');
      var champ = cadre && cadre.querySelector('.as-dd-recherche:not([hidden]) input');
      var nb = cadre ? cadre.querySelectorAll('.as-dd-option').length : 0;
      if (champ && nb > NB_OPTIONS_RECHERCHE) setTimeout(function (c) { c.focus(); }.bind(null, champ), 60);
    }
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['aria-expanded'], subtree: true });

  // 4) Touche Retour (appelée par ActivitePrincipale.onBackPressed) : referme un menu ouvert au lieu de quitter la page.
  window.__telewebRetourPage = function () { return fermerMenu(); };
})();
