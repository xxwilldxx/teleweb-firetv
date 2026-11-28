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

  // Iframe « visée » : le focus réel reste dans la page, sur un témoin invisible.
  // Donner le focus à une iframe le fait entrer dans son document : les touches partent alors
  // dans l'iframe et la navigation de la page ne les reçoit plus (bloqué sur l'iframe).
  // On n'entre dans l'iframe qu'avec OK.
  var temoin = document.createElement('div');
  temoin.tabIndex = -1;
  temoin.setAttribute('aria-hidden', 'true');
  temoin.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none;outline:none;';
  (document.body || document.documentElement).appendChild(temoin);
  var iframeVisee = null;

  // Élément qui a le focus pour la navigation : l'iframe visée, sinon l'élément actif
  function elementActif() {
    var a = document.activeElement;
    if (a === temoin) return iframeVisee && iframeVisee.isConnected ? iframeVisee : null;
    return a;
  }

  // Donne le focus à un élément ; une iframe est seulement visée
  function focaliser(el) {
    if (el.tagName === 'IFRAME') {
      iframeVisee = el;
      temoin.focus({ preventScroll: true });
    } else {
      el.focus();
    }
    marquer();
  }

  // Calque de focus : un cadre fixe posé par-dessus l'élément actif (le contour CSS d'une iframe est peu fiable)
  var cadre = document.createElement('div');
  cadre.style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;display:none;' +
    'border:5px solid #4da3ff;box-shadow:0 0 0 2px #fff,0 0 18px 4px #4da3ff;border-radius:6px;box-sizing:border-box;';
  (document.body || document.documentElement).appendChild(cadre);
  function marquer() {
    if (pleinEcran) { cadre.style.display = 'none'; return; }
    var a = elementActif();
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
    if (s.visibility === 'hidden' || s.display === 'none' || s.pointerEvents === 'none') return false;
    // Transparent par un parent (diapo inactive d'un carrousel, menu replié…) : invisible
    for (var e = el; e && e !== document.body; e = e.parentElement) {
      if (parseFloat(getComputedStyle(e).opacity) < 0.05) return false;
    }
    return true;
  }

  // Meilleur candidat dans la direction (dx, dy), ou null.
  // Même règle que la navigation d'Android (FocusFinder) :
  //  - candidat = élément qui s'étend au-delà du bord de départ dans la direction ;
  //  - « faisceau » = candidats alignés avec l'élément de départ (même ligne pour ←/→, même colonne pour ↑/↓) ;
  //    en ←/→, un candidat dans le faisceau gagne toujours ; en ↑/↓, s'il est plus proche que le bord
  //    lointain de l'autre ;
  //  - sinon : distance pondérée 13 × axe principal² + axe secondaire².
  function chercherVoisin(courant, dx, dy) {
    var s = courant.getBoundingClientRect();
    var horizontal = dx !== 0;
    var liste = document.querySelectorAll(FOCUSABLES);
    var meilleur = null, meilleurR = null;
    for (var i = 0; i < liste.length; i++) {
      var el = liste[i];
      if (el === courant || courant.contains(el) || el.contains(courant)) continue;
      var r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      if (!dansDirection(s, r, dx, dy)) continue;
      if (meilleurR && !meilleurQue(s, r, meilleurR, dx, dy, horizontal)) continue;
      // getComputedStyle (coûteux sur le stick) seulement pour les candidats qui battent le meilleur
      if (!visible(el, r)) continue;
      meilleur = el; meilleurR = r;
    }
    return meilleur;
  }

  function dansDirection(s, r, dx, dy) {
    if (dx > 0) return (s.left < r.left || s.right <= r.left) && s.right < r.right;
    if (dx < 0) return (s.right > r.right || s.left >= r.right) && s.left > r.left;
    if (dy > 0) return (s.top < r.top || s.bottom <= r.top) && s.bottom < r.bottom;
    return (s.bottom > r.bottom || s.top >= r.bottom) && s.top > r.top;
  }

  // Entièrement au-delà du bord de départ
  function auDela(s, r, dx, dy) {
    if (dx > 0) return s.right <= r.left;
    if (dx < 0) return s.left >= r.right;
    if (dy > 0) return s.bottom <= r.top;
    return s.top >= r.bottom;
  }

  function faisceau(s, r, horizontal) {
    return horizontal ? (r.bottom > s.top && r.top < s.bottom) : (r.right > s.left && r.left < s.right);
  }

  function distancePrincipale(s, r, dx, dy) {
    var d = dx > 0 ? r.left - s.right : dx < 0 ? s.left - r.right : dy > 0 ? r.top - s.bottom : s.top - r.bottom;
    return Math.max(0, d);
  }

  function distanceBordLointain(s, r, dx, dy) {
    var d = dx > 0 ? r.right - s.right : dx < 0 ? s.left - r.left : dy > 0 ? r.bottom - s.bottom : s.top - r.top;
    return Math.max(1, d);
  }

  function distanceSecondaire(s, r, horizontal) {
    return horizontal ? Math.abs((r.top + r.bottom) / 2 - (s.top + s.bottom) / 2)
                      : Math.abs((r.left + r.right) / 2 - (s.left + s.right) / 2);
  }

  // r1 (dans le faisceau) bat r2 (hors faisceau) ?
  function faisceauGagne(s, r1, r2, dx, dy, horizontal) {
    if (faisceau(s, r2, horizontal) || !faisceau(s, r1, horizontal)) return false;
    if (!auDela(s, r2, dx, dy) || horizontal) return true;
    return distancePrincipale(s, r1, dx, dy) < distanceBordLointain(s, r2, dx, dy);
  }

  function meilleurQue(s, r1, r2, dx, dy, horizontal) {
    if (faisceauGagne(s, r1, r2, dx, dy, horizontal)) return true;
    if (faisceauGagne(s, r2, r1, dx, dy, horizontal)) return false;
    var p1 = distancePrincipale(s, r1, dx, dy), m1 = distanceSecondaire(s, r1, horizontal);
    var p2 = distancePrincipale(s, r2, dx, dy), m2 = distanceSecondaire(s, r2, horizontal);
    return 13 * p1 * p1 + m1 * m1 < 13 * p2 * p2 + m2 * m2;
  }

  // Hauteur du bandeau fixé en haut de l'écran (en-tête du site), 0 s'il n'y en a pas
  function margeHaute() {
    var pile = document.elementsFromPoint(innerWidth / 2, 2);
    for (var i = 0; i < pile.length; i++) {
      var e = pile[i];
      if (e === document.body || e === document.documentElement) continue;
      var p = getComputedStyle(e).position;
      if (p !== 'fixed' && p !== 'sticky') continue;
      var r = e.getBoundingClientRect();
      if (r.top <= 2 && r.width > innerWidth / 2 && r.height < innerHeight / 3) return r.bottom;
    }
    return 0;
  }

  // Fait défiler juste ce qu'il faut pour voir l'élément, sans qu'il passe sous l'en-tête fixe
  // (sinon l'en-tête n'est plus « au-dessus » de lui et la flèche haut ne mène nulle part)
  function montrer(el) {
    document.documentElement.style.scrollPaddingTop = (margeHaute() + 8) + 'px';
    if (el.scrollIntoView) el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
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
    if (pleinEcran) return;   // en plein écran, les touches sont pour le lecteur
    var dir = DIRECTIONS[e.key];
    if (dir && !e.defaultPrevented) {
      var el = elementActif();
      if (el === document.body || el === document.documentElement) el = null;
      // Dans un champ texte, gauche/droite déplacent le curseur
      if (el && estChampTexte(el) && dir[0] !== 0) return;
      if (!el) {
        // Aucun focus : premier élément visible à l'écran
        var tous = document.querySelectorAll(FOCUSABLES);
        for (var i = 0; i < tous.length; i++) {
          var r = tous[i].getBoundingClientRect();
          if (visible(tous[i], r) && r.top >= 0 && r.top < innerHeight) { focaliser(tous[i]); e.preventDefault(); return; }
        }
        return;
      }
      var cible = chercherVoisin(el, dir[0], dir[1]);
      if (cible) {
        focaliser(cible);
        montrer(cible);
        e.preventDefault();
      }
      // Pas de voisin : on laisse la page défiler (sur une iframe visée, le focus reste dans la page)
      return;
    }

    // OK de la télécommande sur un élément rendu focusable = clic
    var actif = elementActif();
    if (e.key !== 'Enter' || !actif || actif === document.body) return;
    // Lecteur en iframe d'un autre domaine : inaccessible au JS, on demande un appui tactile à Java
    if (actif.tagName === 'IFRAME') {
      var c = centreVisible(actif);
      if (window.TeleWebPont) { if (c) window.TeleWebPont.toucher(c[0], c[1], innerWidth); }
      else actif.focus();   // aperçu PC : pas de pont Java, on entre simplement dans l'iframe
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

  // ---- Pop-ups : même site → même vue (avec geste) ; autre site (pub) → rien ne s'ouvre ----
  // Pour une pub, on renvoie une fausse fenêtre au lieu de null, et on signale le « retour » sur la page
  // 1,3 s plus tard : certains sites ne lancent le film qu'après N pubs ouvertes (cineregal.biz :
  // « Ouvrez quelques pages pour débloquer votre vidéo », compte au retour du focus ≥ 1 s). La pub n'est jamais chargée.
  function etiquetteHote(h) { var p = (h || '').toLowerCase().split('.'); return p.length >= 2 ? p[p.length - 2] : p[0]; }
  function fausseFenetre() {
    var f = { closed: false, opener: window, location: { href: 'about:blank' },
      close: function () { f.closed = true; }, focus: function () {}, blur: function () {}, postMessage: function () {} };
    return f;
  }
  window.open = function (adresse) {
    var geste = navigator.userActivation ? navigator.userActivation.isActive : true;
    var url = null;
    try { url = new URL(adresse, location.href); } catch (x) { return null; }
    if (etiquetteHote(url.hostname) === etiquetteHote(location.hostname)) {
      if (geste) location.href = url.href;
      return null;
    }
    var avant = document.activeElement;
    setTimeout(function () {
      window.dispatchEvent(new Event('focus'));
      // Le bouton de la page a pu être désactivé pendant l'attente : on lui rend le focus de la télécommande
      setTimeout(function () {
        var a = document.activeElement;
        if ((!a || a === document.body) && avant && avant !== document.body && document.contains(avant)) avant.focus();
      }, 400);
    }, 1300);
    return fausseFenetre();
  };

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

  // ---- Plein écran « maison » des lecteurs en iframe --------------------------
  // Le plein écran natif de la WebView Fire TV décale et rogne l'image de certains lecteurs.
  // Quand une iframe passe en plein écran, on annule ce plein écran et on étire l'iframe sur
  // toute la fenêtre en CSS. Doit correspondre à PLEIN_ECRAN_MAISON dans ActivitePrincipale.java.
  var PLEIN_ECRAN_MAISON = true;
  var pleinEcran = null;   // { iframe, styles: [[élément, cssText d'origine]…] }

  function forcer(el, propriete, valeur) { el.style.setProperty(propriete, valeur, 'important'); }

  function entrerPleinEcran(iframe) {
    if (pleinEcran) return;
    var styles = [];
    // Un ancêtre transformé / filtré / « contain » servirait de repère à position:fixed,
    // et un ancêtre à z-index ou opacité enfermerait l'iframe sous l'en-tête du site.
    for (var e = iframe.parentElement; e && e !== document.documentElement; e = e.parentElement) {
      var cs = getComputedStyle(e);
      var zIndex = cs.position !== 'static' && cs.zIndex !== 'auto';
      if (cs.transform === 'none' && cs.filter === 'none' && cs.perspective === 'none' && cs.contain === 'none' &&
          cs.willChange === 'auto' && cs.backdropFilter === 'none' && !zIndex &&
          parseFloat(cs.opacity) >= 1 && cs.isolation !== 'isolate') continue;
      styles.push([e, e.style.cssText]);
      forcer(e, 'transform', 'none'); forcer(e, 'filter', 'none'); forcer(e, 'perspective', 'none');
      forcer(e, 'contain', 'none'); forcer(e, 'will-change', 'auto'); forcer(e, 'backdrop-filter', 'none');
      forcer(e, 'opacity', '1'); forcer(e, 'isolation', 'auto');
      if (zIndex) forcer(e, 'z-index', '2147483646');
    }
    styles.push([document.documentElement, document.documentElement.style.cssText]);
    forcer(document.documentElement, 'overflow', 'hidden');
    styles.push([iframe, iframe.style.cssText]);
    ['position:fixed', 'left:0', 'top:0', 'right:auto', 'bottom:auto', 'width:100vw', 'height:100vh',
     'max-width:none', 'max-height:none', 'min-width:0', 'min-height:0', 'margin:0', 'border:0',
     'border-radius:0', 'transform:none', 'z-index:2147483646', 'background:#000'].forEach(function (d) {
      var i = d.indexOf(':');
      forcer(iframe, d.slice(0, i), d.slice(i + 1));
    });
    pleinEcran = { iframe: iframe, styles: styles };
    cadre.style.display = 'none';
    iframe.focus();   // les touches vont au lecteur
    if (window.TeleWebPont && window.TeleWebPont.pleinEcran) window.TeleWebPont.pleinEcran(true);
  }

  function sortirPleinEcran() {
    if (!pleinEcran) return;
    var p = pleinEcran;
    pleinEcran = null;
    for (var i = p.styles.length - 1; i >= 0; i--) p.styles[i][0].style.cssText = p.styles[i][1];
    if (window.TeleWebPont && window.TeleWebPont.pleinEcran) window.TeleWebPont.pleinEcran(false);
    focaliser(p.iframe);
    montrer(p.iframe);
  }

  // Lecteur à mettre en plein écran : iframe en plein écran natif, sinon iframe active,
  // sinon la plus grande iframe visible
  function iframeLecteur() {
    var f = document.fullscreenElement;
    if (f && f.tagName === 'IFRAME') return f;
    var a = elementActif();
    if (a && a.tagName === 'IFRAME') return a;
    var meilleure = null, surface = 0;
    document.querySelectorAll('iframe').forEach(function (i) {
      var r = i.getBoundingClientRect();
      if (r.width * r.height > surface && visible(i, r)) { surface = r.width * r.height; meilleure = i; }
    });
    return meilleure;
  }

  // Appelée depuis Java : touche Menu, bouton plein écran du lecteur (onShowCustomView), Retour.
  // Sans argument : bascule.
  window.__telewebPleinEcran = function (actif) {
    if (actif === false || (actif === undefined && pleinEcran)) { sortirPleinEcran(); return false; }
    var f = iframeLecteur();
    if (f) entrerPleinEcran(f);
    return !!pleinEcran;
  };

  // Aperçu PC seulement (pas de pont Java) : le lecteur demande le plein écran, on bascule ici.
  // Dans l'appli, c'est Java qui bascule (la WebView n'envoie pas fullscreenchange si sa vue
  // native n'est pas affichée).
  document.addEventListener('fullscreenchange', function () {
    var f = document.fullscreenElement;
    if (window.TeleWebPont || !PLEIN_ECRAN_MAISON || !f || f.tagName !== 'IFRAME') return;
    document.exitFullscreen().catch(function () {});
    if (pleinEcran) sortirPleinEcran(); else entrerPleinEcran(f);
  });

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
      focaliser(cible);
      montrer(cible);
    } else {
      // Rien autour : l'iframe redevient seulement visée, le focus réel revient dans la page
      focaliser(f);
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
