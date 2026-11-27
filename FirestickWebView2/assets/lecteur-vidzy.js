// Injecté dans la page du lecteur vidzy (iframe vidzy.cc/embed-*.html) par ActivitePrincipale
// (shouldInterceptRequest → intercepterLecteur). Le lecteur est video.js 8 + VHS.
//
// Sur le Fire TV Stick, video.js affiche régulièrement « video append of …b failed for segment #N »
// alors que le film continue : le message reste par-dessus l'image jusqu'à la fin.
// Ici : si la lecture avance encore après une erreur, le message est refermé (player.error(null)).
// Si le film est vraiment bloqué (temps figé), le message reste affiché.
(function () {
  if (window.__telewebLecteur) return;
  window.__telewebLecteur = true;

  var AVANCE_MIN = 1;        // secondes de film lues depuis l'erreur pour la juger sans gravité
  var INTERVALLE = 1000;     // vérification toutes les secondes

  function elementVideo(p) {
    try { var t = p.tech(true); return t && t.el ? t.el() : null; } catch (e) { return null; }
  }

  function surveiller(p) {
    if (!p || p.__telewebSurveille) return;
    p.__telewebSurveille = true;
    try { console.log('[TeleWeb] lecteur vidzy surveillé'); } catch (e) {}
    var tempsErreur = null;   // position du film au moment de l'erreur

    p.on('error', function () {
      var v = elementVideo(p);
      tempsErreur = v ? v.currentTime : null;
    });

    setInterval(function () {
      if (!p.error || !p.error()) { tempsErreur = null; return; }
      var v = elementVideo(p);
      if (!v) return;
      if (tempsErreur === null) tempsErreur = v.currentTime;   // erreur antérieure à la surveillance
      if (!v.paused && v.currentTime >= tempsErreur + AVANCE_MIN) {
        try { console.log('[TeleWeb] erreur du lecteur refermée, le film continue :', p.error().message); } catch (e) {}
        p.error(null);
        tempsErreur = null;
      }
    }, INTERVALLE);
  }

  // video.js est chargé après ce script : on attend que le lecteur existe (2 min au plus)
  var essais = 0;
  var attente = setInterval(function () {
    essais++;
    var V = window.videojs;
    if (V && V.getPlayers) {
      var lecteurs = V.getPlayers();
      for (var k in lecteurs) if (lecteurs[k]) surveiller(lecteurs[k]);
      for (var j in lecteurs) if (lecteurs[j] && lecteurs[j].__telewebSurveille) { clearInterval(attente); return; }
    }
    if (essais > 240) clearInterval(attente);
  }, 500);
})();
