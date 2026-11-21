// Couche télécommande injectée à chaque chargement de page.
// Générique : navigation spatiale, OK = clic, ancres sans historique, pop-ups maîtrisés.
(function () {
  if (window.__teleweb) return;
  window.__teleweb = true;

  // Contour de focus bien visible à 3 mètres
  var style = document.createElement('style');
  style.textContent =
    ':focus { outline: 4px solid #4da3ff !important; outline-offset: 3px !important; }';
  (document.head || document.documentElement).appendChild(style);

  // Calque de focus : un cadre fixe posé par-dessus l'élément actif (le contour CSS d'une iframe est peu fiable)
  var cadre = document.createElement('div');
  cadre.style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;display:none;' +
    'border:5px solid #4da3ff;box-shadow:0 0 0 2px #fff,0 0 18px 4px #4da3ff;border-radius:6px;box-sizing:border-box;';
  (document.body || document.documentElement).appendChild(cadre);
  function marquer() {
    var a = document.activeElement;
    if (!a || a === document.body || a === document.documentElement) { cadre.style.display = 'none'; return; }
    var r = a.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) { cadre.style.display = 'none'; return; }
    cadre.style.display = 'block';
    cadre.style.left = (r.left - 4) + 'px'; cadre.style.top = (r.top - 4) + 'px';
    cadre.style.width = (r.width + 8) + 'px'; cadre.style.height = (r.height + 8) + 'px';
  }
  setInterval(marquer, 250);
  document.addEventListener('focusin', marquer, true);
  document.addEventListener('focusout', function () { setTimeout(marquer, 0); }, true);
  window.addEventListener('scroll', marquer, true);
  window.addEventListener('blur', marquer);
  window.addEventListener('focus', marquer);

  var CLIQUABLES = '[onclick], [role="button"], [data-href]';
  var FOCUSABLES = 'a[href], iframe, button, input:not([type="hidden"]), select, textarea, video, ' +
    '[tabindex]:not([tabindex="-1"]), ' + CLIQUABLES;

  // Rend focusables les éléments cliquables qui ne le sont pas nativement
  function rendreFocusables() {
    document.querySelectorAll(CLIQUABLES).forEach(function (el) {
      if (el.tabIndex < 0 && !el.closest('a, button')) el.tabIndex = 0;
    });
  }

  // Lecteurs vidéo : la couche vidéo matérielle de la WebView Amazon ne sait pas être découpée
  // en arrondi (border-radius + overflow) — l'image reste noire alors que le son passe.
  // On remet des angles droits sur l'iframe / la vidéo et leurs conteneurs.
  function libererLecteurs() {
    document.querySelectorAll('iframe, video').forEach(function (el) {
      for (var e = el; e && e !== document.body && e !== document.documentElement; e = e.parentElement) {
        if (e.__telewebLibre) continue;
        var s = getComputedStyle(e);
        if (s.borderRadius && s.borderRadius !== '0px') e.style.setProperty('border-radius', '0', 'important');
        if (s.clipPath && s.clipPath !== 'none') e.style.setProperty('clip-path', 'none', 'important');
        e.__telewebLibre = true;
      }
    });
  }

  // Regroupe les mutations : le stick n'a qu'1 Go de mémoire
  var minuteur = null;
  function planifier() {
    if (minuteur) return;
    minuteur = setTimeout(function () { minuteur = null; rendreFocusables(); libererLecteurs(); }, 400);
  }
  rendreFocusables();
  libererLecteurs();
  new MutationObserver(planifier).observe(document.documentElement, { childList: true, subtree: true });

  // ---- Navigation spatiale -------------------------------------------------
  function visible(el, r) {
    if (r.width < 2 || r.height < 2) return false;
    if (r.bottom < 0 || r.right < 0) return false;
    if (el.disabled) return false;
    var s = getComputedStyle(el);
    return s.visibility !== 'hidden' && s.display !== 'none';
  }

  // Meilleur candidat dans la direction (dx, dy), ou null
  function chercherVoisin(courant, dx, dy) {
    var r0 = courant.getBoundingClientRect();
    var cx = r0.left + r0.width / 2, cy = r0.top + r0.height / 2;
    var meilleur = null, meilleurScore = Infinity;
    var liste = document.querySelectorAll(FOCUSABLES);
    for (var i = 0; i < liste.length; i++) {
      var el = liste[i];
      if (el === courant || courant.contains(el) || el.contains(courant)) continue;
      var r = el.getBoundingClientRect();
      if (!visible(el, r)) continue;
      var ex = r.left + r.width / 2, ey = r.top + r.height / 2;
      // Distance le long de l'axe demandé (bord à bord) et décalage sur l'axe croisé
      var principal = dx ? (dx > 0 ? r.left - r0.right : r0.left - r.right)
                         : (dy > 0 ? r.top - r0.bottom : r0.top - r.bottom);
      var centreAxe = dx ? (ex - cx) * dx : (ey - cy) * dy;
      if (centreAxe <= 0) continue;          // pas dans la bonne direction
      if (principal < 0) principal = 0;      // chevauchement : on tolère
      var croise = dx ? Math.max(0, Math.max(r.top - r0.bottom, r0.top - r.bottom))
                      : Math.max(0, Math.max(r.left - r0.right, r0.left - r.right));
      var ecartCentre = dx ? Math.abs(ey - cy) : Math.abs(ex - cx);
      var score = principal + croise * 2 + ecartCentre * 0.1;
      if (score < meilleurScore) { meilleurScore = score; meilleur = el; }
    }
    return meilleur;
  }

  // Centre visible d'un élément, en pixels CSS : [x, y] ou null
  function centreVisible(el) {
    var r = el.getBoundingClientRect();
    var x1 = Math.max(r.left, 0), x2 = Math.min(r.right, innerWidth);
    var y1 = Math.max(r.top, 0), y2 = Math.min(r.bottom, innerHeight);
    return (x2 > x1 && y2 > y1) ? [(x1 + x2) / 2, (y1 + y2) / 2] : null;
  }

  // Le focus entre dans une iframe (le JS de la page perd alors les touches) : on prévient Java
  window.addEventListener('blur', function () {
    var a = document.activeElement;
    if (a && a.tagName === 'IFRAME' && window.TeleWebPont) {
      var c = centreVisible(a);
      if (c) window.TeleWebPont.entrer(c[0], c[1], innerWidth);
    }
  });

  function estChampTexte(el) {
    return el && (el.isContentEditable || el.tagName === 'TEXTAREA' ||
      (el.tagName === 'INPUT' && /^(text|search|email|url|tel|password|number)$/.test(el.type)));
  }

  var DIRECTIONS = {
    ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1]
  };

  document.addEventListener('keydown', function (e) {
    var dir = DIRECTIONS[e.key];
    if (dir && !e.defaultPrevented) {
      var el = document.activeElement;
      if (el === document.body || el === document.documentElement) el = null;
      // Dans un champ texte, gauche/droite déplacent le curseur
      if (el && estChampTexte(el) && dir[0] !== 0) return;
      if (!el) {
        // Aucun focus : premier élément visible à l'écran
        var tous = document.querySelectorAll(FOCUSABLES);
        for (var i = 0; i < tous.length; i++) {
          var r = tous[i].getBoundingClientRect();
          if (visible(tous[i], r) && r.top >= 0 && r.top < innerHeight) { el = null; tous[i].focus(); e.preventDefault(); return; }
        }
        return;
      }
      var cible = chercherVoisin(el, dir[0], dir[1]);
      if (cible) {
        cible.focus();
        marquer();
        if (cible.scrollIntoView) cible.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        e.preventDefault();
      }
      // Sur une iframe, une flèche sans voisin ne doit pas pousser le focus à l'intérieur du lecteur
      if (el.tagName === 'IFRAME') e.preventDefault();
      // Sinon on laisse la WebView faire défiler la page
      return;
    }

    // OK de la télécommande sur un élément rendu focusable = clic
    var actif = document.activeElement;
    if (e.key !== 'Enter' || !actif || actif === document.body) return;
    // Lecteur en iframe d'un autre domaine : inaccessible au JS, on demande un appui tactile à Java
    if (actif.tagName === 'IFRAME' && window.TeleWebPont) {
      var c = centreVisible(actif);
      if (c) window.TeleWebPont.toucher(c[0], c[1], innerWidth);
      e.preventDefault();
      return;
    }
    if (/^(A|BUTTON|INPUT|TEXTAREA|SELECT|VIDEO)$/.test(actif.tagName)) return;
    actif.click();
    e.preventDefault();
  }, true);

  // ---- Ancres : pas d'entrée d'historique, on défile directement ----------
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a || e.defaultPrevented) return;
    var url;
    try { url = new URL(a.href, location.href); } catch (x) { return; }
    if (!url.hash || url.origin + url.pathname + url.search !== location.origin + location.pathname + location.search) return;
    e.preventDefault();
    var cible = document.getElementById(decodeURIComponent(url.hash.slice(1)));
    if (cible) cible.scrollIntoView();
  }, true);

  // ---- Pop-ups : bloqués sans geste de l'utilisateur, sinon même vue ------
  var ouvrirOrigine = window.open;
  window.open = function (adresse) {
    var geste = navigator.userActivation ? navigator.userActivation.isActive : true;
    if (geste && adresse) { location.href = adresse; }
    return null;
  };
  void ouvrirOrigine;

  // ---- Focus conservé à la sortie du plein écran / retour sur la fenêtre --
  var dernierFocus = null;
  document.addEventListener('focusin', function (e) { dernierFocus = e.target; }, true);
  function restaurerFocus() {
    var a = document.activeElement;
    if ((!a || a === document.body) && dernierFocus && document.contains(dernierFocus)) {
      dernierFocus.focus({ preventScroll: true });
    }
  }
  window.addEventListener('focus', restaurerFocus);
  document.addEventListener('fullscreenchange', function () { setTimeout(restaurerFocus, 50); });
  document.addEventListener('webkitfullscreenchange', function () { setTimeout(restaurerFocus, 50); });

  // ---- Sortie du lecteur : appelée depuis Java ------------------------------
  // blur() sur l'iframe ne reprend pas le focus à son contenu ; donner le focus à un vrai
  // élément de la page, si. dy = 1 : élément sous le lecteur, -1 : au-dessus.
  window.__telewebSortirLecteur = function (dy) {
    var f = document.activeElement;
    if (!f || f.tagName !== 'IFRAME') f = document.querySelector('iframe');
    if (!f) return false;
    var sens = dy < 0 ? -1 : 1;
    var cible = chercherVoisin(f, 0, sens) || chercherVoisin(f, 0, -sens);
    if (cible) {
      cible.focus();
      if (cible.scrollIntoView) cible.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    } else {
      f.blur();
      window.focus();
    }
    marquer();
    return !!cible;
  };

  // ---- Touches média : appelées depuis Java -------------------------------
  window.__telewebMedia = function (action) {
    var v = document.querySelector('video');
    if (!v) return false;
    if (action === 'play') v.play();
    else if (action === 'pause') v.pause();
    else if (v.paused) v.play(); else v.pause();
    return true;
  };
})();
