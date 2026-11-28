package fr.walid.teleweb;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.Message;
import android.os.SystemClock;
import android.util.Log;
import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.webkit.JavascriptInterface;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.WebBackForwardList;
import android.widget.FrameLayout;

import android.webkit.WebResourceResponse;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Une WebView plein écran sur un seul site, pilotable à la télécommande.
 * Le site se change sans recompiler : adb shell am start -n fr.walid.teleweb2/fr.walid.teleweb.ActivitePrincipale -d <url>
 */
public class ActivitePrincipale extends Activity {

    // Site chargé tant qu'aucune adresse n'a été envoyée par intent
    private static final String URL_PAR_DEFAUT = "https://cineregal.biz/";
    private static final String CLE_URL = "url_biz2";   // nouvelle clé : l'adresse cineregal.onl mémorisée par la v1.3 est ignorée
    private static final String JOURNAL = "TeleWeb";

    // Largeur de mise en page imposée au site, en pixels CSS (0 = celle du site).
    // Sans ça, la WebView du Fire TV met la page en page sur 960 px : tout paraît zoomé.
    private static final int LARGEUR_PAGE = 1280;

    // Nom du site autorisé (« cineregal » pour cineregal.onl, quel que soit le domaine de premier niveau).
    // Les pop-ups et les redirections de la page vers un autre site (publicités) sont bloqués.
    private String etiquetteSite = "";

    // Plein écran « maison » : le plein écran natif de la WebView (vue dédiée) décale et rogne l'image
    // du lecteur de ce site. tv.js l'annule et étire l'iframe du lecteur sur toute la page en CSS.
    // Doit correspondre à PLEIN_ECRAN_MAISON dans assets/tv.js.
    private static final boolean PLEIN_ECRAN_MAISON = true;
    private boolean pleinEcranMaison = false;   // signalé par tv.js

    private FrameLayout conteneur;
    private WebView vueWeb;
    private View vuePleinEcran;
    private WebChromeClient.CustomViewCallback rappelPleinEcran;
    private String scriptTele;
    // assets/lecteur-vidzy.js : ajouté à la page du lecteur vidzy (iframe d'un autre domaine) par intercepterLecteur
    private String scriptLecteur;
    private String agentUtilisateur;

    // Vrai quand le focus est passé dans un lecteur en iframe (autre domaine, inaccessible au JS)
    private boolean dansLecteur = false;
    private float lecteurX, lecteurY;   // centre du lecteur, en pixels de la vue
    private final Handler ui = new Handler(Looper.getMainLooper());

    // Mode pointeur (appui long sur Menu ≡) : une flèche déplacée au pavé, OK = appui à cet endroit.
    // Atteint tout ce que la navigation au focus ne peut pas atteindre (croix des pubs, lecteur en iframe).
    private boolean modePointeur = false;
    private boolean menuLong = false;   // appui long sur Menu en cours (pointeur déjà basculé)
    private VuePointeur pointeur;
    private float pointeurX = -1, pointeurY = -1;   // pointe de la flèche, en pixels de l'écran

    /** Pont JS → Java : tv.js demande un appui tactile au centre d'une iframe. */
    private class Pont {
        @JavascriptInterface
        public void toucher(final float cssX, final float cssY, final float largeurCss) {
            ui.post(new Runnable() {
                @Override public void run() {
                    memoriserLecteur(cssX, cssY, largeurCss);
                    toucherLecteur();
                }
            });
        }

        /** tv.js entre dans son plein écran maison ou en sort. */
        @JavascriptInterface
        public void pleinEcran(final boolean actif) {
            ui.post(new Runnable() {
                @Override public void run() {
                    pleinEcranMaison = actif;
                    dansLecteur = actif;   // en sortie, le focus revient sur la page (iframe seulement visée)
                }
            });
        }

        /** Le focus vient d'entrer dans l'iframe (flèche, clic…) : on active le mode lecteur sans appui. */
        @JavascriptInterface
        public void entrer(final float cssX, final float cssY, final float largeurCss) {
            ui.post(new Runnable() {
                @Override public void run() { memoriserLecteur(cssX, cssY, largeurCss); }
            });
        }
    }

    private void memoriserLecteur(float cssX, float cssY, float largeurCss) {
        float echelle = vueWeb.getWidth() / Math.max(1f, largeurCss);
        lecteurX = cssX * echelle;
        lecteurY = cssY * echelle;
        dansLecteur = true;
    }

    /** Simule un appui du doigt sur le lecteur (démarre / met en pause la vidéo). */
    private void toucherLecteur() {
        View cible = vueActive();
        boolean centre = vuePleinEcran != null || pleinEcranMaison;   // plein écran : milieu de l'écran
        toucher(cible, centre ? cible.getWidth() / 2f : lecteurX, centre ? cible.getHeight() / 2f : lecteurY);
    }

    /** Vue qui reçoit les appuis : la vue plein écran si elle est affichée, sinon la page. */
    private View vueActive() {
        return vuePleinEcran != null ? vuePleinEcran : vueWeb;
    }

    /** Appui du doigt (bref) en (x, y), coordonnées de la vue. */
    private void toucher(final View cible, final float x, final float y) {
        long t = SystemClock.uptimeMillis();
        cible.dispatchTouchEvent(MotionEvent.obtain(t, t, MotionEvent.ACTION_DOWN, x, y, 0));
        ui.postDelayed(new Runnable() {
            @Override public void run() {
                long t2 = SystemClock.uptimeMillis();
                cible.dispatchTouchEvent(MotionEvent.obtain(t2, t2, MotionEvent.ACTION_UP, x, y, 0));
            }
        }, 60);
    }

    // ---- Mode pointeur ----------------------------------------------------------

    /** Flèche de souris dessinée par-dessus la page ; sa pointe est à (MARGE, MARGE). */
    private static class VuePointeur extends View {
        static final float MARGE = 4;
        private final Path fleche = new Path();
        private final Paint fond = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final Paint bord = new Paint(Paint.ANTI_ALIAS_FLAG);

        VuePointeur(Context contexte) {
            super(contexte);
            float k = 1.7f;
            fleche.moveTo(0, 0);
            fleche.lineTo(0, 34 * k);
            fleche.lineTo(9 * k, 26 * k);
            fleche.lineTo(15 * k, 39 * k);
            fleche.lineTo(21 * k, 36 * k);
            fleche.lineTo(15 * k, 24 * k);
            fleche.lineTo(27 * k, 24 * k);
            fleche.close();
            fond.setColor(0xFFFFFFFF);
            bord.setColor(0xFF000000);
            bord.setStyle(Paint.Style.STROKE);
            bord.setStrokeWidth(3);
            bord.setStrokeJoin(Paint.Join.ROUND);
        }

        @Override
        protected void onDraw(Canvas toile) {
            toile.translate(MARGE, MARGE);
            toile.drawPath(fleche, fond);
            toile.drawPath(fleche, bord);
        }
    }

    private void basculerPointeur() {
        modePointeur = !modePointeur;
        if (!modePointeur) {
            pointeur.setVisibility(View.GONE);
            return;
        }
        if (pointeurX < 0) {
            pointeurX = conteneur.getWidth() / 2f;
            pointeurY = conteneur.getHeight() / 2f;
        }
        pointeur.setVisibility(View.VISIBLE);
        pointeur.bringToFront();
        placerPointeur();
    }

    private void placerPointeur() {
        pointeur.setTranslationX(pointeurX - VuePointeur.MARGE);
        pointeur.setTranslationY(pointeurY - VuePointeur.MARGE);
        evenementSouris(MotionEvent.ACTION_HOVER_MOVE, 0, 0);   // fait apparaître les commandes du lecteur
    }

    /** Déplacement au pavé, plus rapide quand la touche reste enfoncée ; au bord, la page défile. */
    private void deplacerPointeur(int dx, int dy, int repetition) {
        float pas = Math.min(12 + repetition * 6, 60);
        float l = conteneur.getWidth() - 1, h = conteneur.getHeight() - 1;
        float x = pointeurX + dx * pas, y = pointeurY + dy * pas;
        if (x < 0 || x > l || y < 0 || y > h) {
            // Molette à l'endroit du pointeur : fait défiler le bon bloc, même dans une iframe
            evenementSouris(MotionEvent.ACTION_SCROLL, -dy, dx);
        }
        pointeurX = Math.max(0, Math.min(l, x));
        pointeurY = Math.max(0, Math.min(h, y));
        placerPointeur();
    }

    /** Événement de souris (survol ou molette) à la position du pointeur. */
    private void evenementSouris(int action, float molletteV, float molletteH) {
        MotionEvent.PointerProperties[] proprietes = { new MotionEvent.PointerProperties() };
        proprietes[0].id = 0;
        proprietes[0].toolType = MotionEvent.TOOL_TYPE_MOUSE;
        MotionEvent.PointerCoords[] coords = { new MotionEvent.PointerCoords() };
        coords[0].x = pointeurX;
        coords[0].y = pointeurY;
        if (molletteV != 0) coords[0].setAxisValue(MotionEvent.AXIS_VSCROLL, molletteV);
        if (molletteH != 0) coords[0].setAxisValue(MotionEvent.AXIS_HSCROLL, molletteH);
        long t = SystemClock.uptimeMillis();
        MotionEvent evt = MotionEvent.obtain(t, t, action, 1, proprietes, coords,
                0, 0, 1f, 1f, 0, 0, InputDevice.SOURCE_MOUSE, 0);
        vueActive().dispatchGenericMotionEvent(evt);
        evt.recycle();
    }

    /** Touches en mode pointeur. Renvoie vrai si la touche est consommée. */
    private boolean touchePointeur(KeyEvent evt) {
        boolean appui = evt.getAction() == KeyEvent.ACTION_DOWN;
        boolean premier = appui && evt.getRepeatCount() == 0;
        switch (evt.getKeyCode()) {
            case KeyEvent.KEYCODE_DPAD_LEFT:  if (appui) deplacerPointeur(-1, 0, evt.getRepeatCount()); return true;
            case KeyEvent.KEYCODE_DPAD_RIGHT: if (appui) deplacerPointeur(1, 0, evt.getRepeatCount()); return true;
            case KeyEvent.KEYCODE_DPAD_UP:    if (appui) deplacerPointeur(0, -1, evt.getRepeatCount()); return true;
            case KeyEvent.KEYCODE_DPAD_DOWN:  if (appui) deplacerPointeur(0, 1, evt.getRepeatCount()); return true;
            case KeyEvent.KEYCODE_DPAD_CENTER:
            case KeyEvent.KEYCODE_ENTER:
                if (premier) toucher(vueActive(), pointeurX, pointeurY);
                return true;
            case KeyEvent.KEYCODE_BACK:
                // Retour range d'abord le pointeur ; le relâchement n'est alors pas suivi, donc sans effet
                if (premier) basculerPointeur();
                return true;
            default:
                return false;
        }
    }

    // ---- Publicités : pop-ups et redirections vers d'autres sites ---------------

    /** « cineregal » pour www.cineregal.onl : l'avant-dernier élément du nom d'hôte. */
    private static String etiquette(String hote) {
        if (hote == null) return "";
        String[] parties = hote.toLowerCase().split("\\.");
        return parties.length >= 2 ? parties[parties.length - 2] : hote.toLowerCase();
    }

    private boolean memeSite(Uri adresse) {
        return etiquetteSite.isEmpty() || etiquetteSite.equals(etiquette(adresse.getHost()));
    }

    /** Fenêtre demandée par la page (pop-up, target="_blank") : chargée dans la vue si c'est le même site. */
    private void ouvrirFenetre(String adresse) {
        if (adresse == null || adresse.startsWith("about:")) return;
        Uri uri = Uri.parse(adresse);
        if (memeSite(uri)) {
            vueWeb.loadUrl(adresse);
        } else {
            Log.i(JOURNAL, "pop-up bloquée : " + adresse);
            // Certains sites (cineregal.biz : « Ouvrez quelques pages pour débloquer votre vidéo ») comptent la pub
            // quand la page reprend le focus ≥ 1 s après window.open. La pub n'est jamais affichée : on signale ce retour.
            ui.postDelayed(new Runnable() {
                @Override public void run() {
                    vueWeb.evaluateJavascript("window.dispatchEvent(new Event('focus'))", null);
                }
            }, 1300);
        }
    }

    /** Rend le focus à la page : élément sous le lecteur (dy = 1) ou au-dessus (dy = -1). */
    private void sortirDuLecteur(int dy) {
        dansLecteur = false;
        vueWeb.evaluateJavascript("window.__telewebSortirLecteur ? window.__telewebSortirLecteur(" + dy + ")"
                + " : (function(){var a=document.activeElement;if(a&&a.blur)a.blur();window.focus();})()", null);
    }

    /**
     * Touches de la télécommande dans le lecteur (iframe) ou en plein écran. Le lecteur est un jwplayer :
     * il comprend ses raccourcis clavier (F plein écran, flèches avance/recul et volume).
     *   OK, lecture/pause  → appui sur le lecteur (lecture / pause)
     *   ← →                → reculer / avancer (gérés par le lecteur)
     *   ↑ ↓                → dans la page : sortie du lecteur vers le haut / le bas ;
     *                        en plein écran : volume (géré par le lecteur)
     *   ⏪ ⏩               → reculer / avancer
     *   Retour             → quitte le plein écran, puis rend la main à la page
     * Partout : Menu (≡) appui court = plein écran du lecteur / sortie ;
     *           Menu appui long = affiche / range le pointeur (voir touchePointeur).
     */
    @Override
    public boolean dispatchKeyEvent(KeyEvent evt) {
        if (evt.getKeyCode() == KeyEvent.KEYCODE_MENU) {
            if (evt.getAction() == KeyEvent.ACTION_DOWN) {
                if (evt.getRepeatCount() == 0) {
                    menuLong = false;
                } else if (!menuLong) {
                    // Les répétitions arrivent après le délai d'appui long (~0,5 s)
                    menuLong = true;
                    basculerPointeur();
                }
            } else if (evt.getAction() == KeyEvent.ACTION_UP && !menuLong) {
                basculerPleinEcran();
            }
            return true;
        }
        if (modePointeur && touchePointeur(evt)) return true;

        boolean pleinEcran = vuePleinEcran != null || pleinEcranMaison;
        if (dansLecteur || pleinEcran) {
            boolean premier = evt.getAction() == KeyEvent.ACTION_DOWN && evt.getRepeatCount() == 0;
            switch (evt.getKeyCode()) {
                case KeyEvent.KEYCODE_DPAD_CENTER:
                case KeyEvent.KEYCODE_ENTER:
                case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE:
                case KeyEvent.KEYCODE_MEDIA_PLAY:
                case KeyEvent.KEYCODE_MEDIA_PAUSE:
                    if (premier) toucherLecteur();
                    return true;
                case KeyEvent.KEYCODE_MEDIA_REWIND:
                    return super.dispatchKeyEvent(remplacerTouche(evt, KeyEvent.KEYCODE_DPAD_LEFT));
                case KeyEvent.KEYCODE_MEDIA_FAST_FORWARD:
                    return super.dispatchKeyEvent(remplacerTouche(evt, KeyEvent.KEYCODE_DPAD_RIGHT));
                case KeyEvent.KEYCODE_DPAD_UP:
                case KeyEvent.KEYCODE_DPAD_DOWN:
                    if (pleinEcran) break;          // volume du lecteur
                    if (premier) sortirDuLecteur(evt.getKeyCode() == KeyEvent.KEYCODE_DPAD_UP ? -1 : 1);
                    return true;
                case KeyEvent.KEYCODE_BACK:
                    if (pleinEcran) break;          // onBackPressed quitte le plein écran
                    if (premier) sortirDuLecteur(1);
                    return true;
                default:
                    break;
            }
        }
        return super.dispatchKeyEvent(evt);
    }

    /** Plein écran du lecteur (touche Menu) : natif s'il est affiché, sinon plein écran maison de tv.js. */
    private void basculerPleinEcran() {
        if (vuePleinEcran != null) {
            quitterPleinEcran();
            return;
        }
        vueWeb.evaluateJavascript("window.__telewebPleinEcran && window.__telewebPleinEcran()", null);
    }

    /** Même événement (appui / relâchement, répétition), autre touche. */
    private static KeyEvent remplacerTouche(KeyEvent evt, int code) {
        return new KeyEvent(evt.getDownTime(), evt.getEventTime(), evt.getAction(), code, evt.getRepeatCount());
    }

    @Override
    protected void onCreate(Bundle etat) {
        super.onCreate(etat);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        // Permet d'inspecter et de piloter la page depuis le PC (chrome://inspect ou CDP via adb)
        WebView.setWebContentsDebuggingEnabled(true);

        conteneur = new FrameLayout(this);
        vueWeb = new WebView(this);
        conteneur.addView(vueWeb, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        pointeur = new VuePointeur(this);
        pointeur.setVisibility(View.GONE);
        conteneur.addView(pointeur, new FrameLayout.LayoutParams(56, 76));
        setContentView(conteneur);
        etiquetteSite = etiquette(Uri.parse(getPreferences(MODE_PRIVATE)
                .getString(CLE_URL, URL_PAR_DEFAUT)).getHost());

        // Couche télécommande générique, puis ajustements propres au site
        String site = lireAsset("site.js");
        scriptTele = lireAsset("tv.js") + (site != null ? "\n" + site : "");
        scriptLecteur = lireAsset("lecteur-vidzy.js");
        configurerVueWeb();

        if (etat != null) {
            vueWeb.restoreState(etat);
        } else {
            vueWeb.loadUrl(urlDeDepart(getIntent()));
        }
        vueWeb.requestFocus();
    }

    private void configurerVueWeb() {
        WebSettings reglages = vueWeb.getSettings();
        reglages.setJavaScriptEnabled(true);
        reglages.setDomStorageEnabled(true);
        reglages.setMediaPlaybackRequiresUserGesture(false);
        reglages.setUseWideViewPort(true);
        reglages.setLoadWithOverviewMode(true);
        // Pop-ups : passent par onCreateWindow, qui ne garde que celles du même site.
        reglages.setSupportMultipleWindows(true);
        // Sans geste de l'utilisateur, elles sont refusées d'office.
        reglages.setJavaScriptCanOpenWindowsAutomatically(false);
        // Navigateur d'ordinateur : le site sert sa version bureau et son lecteur en mode bureau
        // (en version Android, il croit être sur un téléphone : interface géante, lecteur « mobile »).
        Matcher chrome = Pattern.compile("Chrome/[\\d.]+").matcher(reglages.getUserAgentString());
        reglages.setUserAgentString("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
                + "(KHTML, like Gecko) " + (chrome.find() ? chrome.group() : "Chrome/138.0.0.0")
                + " Safari/537.36");
        agentUtilisateur = reglages.getUserAgentString();

        CookieManager cookies = CookieManager.getInstance();
        cookies.setAcceptCookie(true);
        cookies.setAcceptThirdPartyCookies(vueWeb, true);

        vueWeb.addJavascriptInterface(new Pont(), "TeleWebPont");

        vueWeb.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageStarted(WebView vue, String url, android.graphics.Bitmap icone) {
                dansLecteur = false;
                pleinEcranMaison = false;
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView vue, WebResourceRequest requete) {
                // Tout reste dans l'appli ; les schémas exotiques (intent:, market:…) sont ignorés
                String schema = requete.getUrl().getScheme();
                if (!"http".equals(schema) && !"https".equals(schema)) return true;
                // Une pub qui emmène la page entière ailleurs est bloquée.
                // Les redirections du serveur (changement de domaine du site) passent.
                if (requete.isForMainFrame() && !requete.isRedirect() && !memeSite(requete.getUrl())) {
                    Log.i(JOURNAL, "redirection bloquée : " + requete.getUrl());
                    return true;
                }
                return false;
            }

            @Override
            public void onPageCommitVisible(WebView vue, String url) {
                imposerLargeur();
            }

            @Override
            public void onPageFinished(WebView vue, String url) {
                imposerLargeur();
                injecterScriptTele();
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView vue, WebResourceRequest requete) {
                return intercepterLecteur(requete);   // appelé hors du fil principal
            }
        });

        vueWeb.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(PermissionRequest demande) {
                // Lecture DRM (Widevine) : sans cette autorisation, la vidéo reste noire
                for (String ressource : demande.getResources()) {
                    if (PermissionRequest.RESOURCE_PROTECTED_MEDIA_ID.equals(ressource)) {
                        demande.grant(new String[]{ressource});
                        return;
                    }
                }
                demande.deny();
            }

            @Override
            public boolean onCreateWindow(WebView vue, boolean dialogue, boolean geste, Message resultat) {
                if (!geste) return false;
                // Vue jetable qui ne sert qu'à lire l'adresse demandée
                final WebView temporaire = new WebView(ActivitePrincipale.this);
                temporaire.setWebViewClient(new WebViewClient() {
                    private boolean traite = false;

                    private void traiter(WebView v, String adresse) {
                        if (traite || adresse == null || adresse.startsWith("about:")) return;
                        traite = true;
                        ouvrirFenetre(adresse);
                        v.stopLoading();
                        ui.post(new Runnable() { @Override public void run() { temporaire.destroy(); } });
                    }

                    @Override
                    public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                        traiter(v, r.getUrl().toString());
                        return true;
                    }

                    @Override
                    public void onPageStarted(WebView v, String adresse, Bitmap icone) {
                        traiter(v, adresse);
                    }
                });
                WebView.WebViewTransport transport = (WebView.WebViewTransport) resultat.obj;
                transport.setWebView(temporaire);
                resultat.sendToTarget();
                return true;
            }

            @Override
            public void onShowCustomView(View vue, final CustomViewCallback rappel) {
                // Plein écran vidéo demandé par la page (requestFullscreen)
                if (PLEIN_ECRAN_MAISON) {
                    // Bouton plein écran du lecteur : on refuse la vue native (image décalée sur ce
                    // lecteur) et tv.js bascule son plein écran maison. Le lecteur se croit ensuite
                    // hors plein écran : son même bouton fait sortir.
                    ui.post(new Runnable() {
                        @Override public void run() { rappel.onCustomViewHidden(); }
                    });
                    basculerPleinEcran();
                    return;
                }
                if (vuePleinEcran != null) {
                    rappel.onCustomViewHidden();
                    return;
                }
                vuePleinEcran = vue;
                rappelPleinEcran = rappel;
                conteneur.addView(vue, new FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
                // INVISIBLE et surtout pas GONE : la couche vidéo (SurfaceView) appartient à la WebView.
                // En GONE, la WebView n'est plus mise en page et la vidéo garde son ancienne position/taille
                // (image dans un coin). En INVISIBLE, elle reste mise en page sans être dessinée.
                vueWeb.setVisibility(View.INVISIBLE);
                pointeur.bringToFront();
                vue.requestFocus();
            }

            @Override
            public void onHideCustomView() {
                quitterPleinEcran();
            }
        });
    }

    private void quitterPleinEcran() {
        if (vuePleinEcran == null) return;
        conteneur.removeView(vuePleinEcran);
        vuePleinEcran = null;
        vueWeb.setVisibility(View.VISIBLE);
        if (rappelPleinEcran != null) rappelPleinEcran.onCustomViewHidden();
        rappelPleinEcran = null;
        vueWeb.requestFocus();
    }

    /**
     * Règle la balise viewport du site : mise en page sur LARGEUR_PAGE px, ramenée à la largeur de l'écran.
     * On modifie la balise existante sans la retirer : React (cineregal.biz, Next.js) la gère et, si elle
     * disparaît, ne change plus de page (adresse modifiée, écran resté sur l'ancienne page) — 2026-11-28.
     */
    private void imposerLargeur() {
        if (LARGEUR_PAGE <= 0) return;
        vueWeb.evaluateJavascript("(function(l){"
                + "var t=document.head||document.documentElement;if(!t)return;"
                + "var e=(screen.width/l).toFixed(4);"
                + "var c='width='+l+',initial-scale='+e+',minimum-scale='+e+',maximum-scale='+e;"
                + "var m=document.querySelectorAll('meta[name=viewport]');"
                + "if(m.length){for(var i=0;i<m.length;i++)if(m[i].content!==c)m[i].setAttribute('content',c);return;}"
                + "var n=document.createElement('meta');n.name='viewport';n.content=c;t.appendChild(n);"
                + "})(" + LARGEUR_PAGE + ")", null);
    }

    private void injecterScriptTele() {
        if (scriptTele != null) vueWeb.evaluateJavascript(scriptTele, null);
    }

    /** Adresse reçue par intent (mémorisée pour les lancements suivants), sinon la dernière connue. */
    private String urlDeDepart(Intent intent) {
        SharedPreferences prefs = getPreferences(MODE_PRIVATE);
        Uri donnees = intent != null ? intent.getData() : null;
        if (donnees != null) {
            // Extra « temporaire » : page de test, l'adresse habituelle n'est pas écrasée
            if (intent.getBooleanExtra("temporaire", false)) return donnees.toString();
            prefs.edit().putString(CLE_URL, donnees.toString()).apply();
            etiquetteSite = etiquette(donnees.getHost());
            return donnees.toString();
        }
        return prefs.getString(CLE_URL, URL_PAR_DEFAUT);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (intent.getData() != null) vueWeb.loadUrl(urlDeDepart(intent));
    }

    @Override
    public void onBackPressed() {
        if (vuePleinEcran != null) {
            quitterPleinEcran();
        } else if (pleinEcranMaison) {
            pleinEcranMaison = false;
            vueWeb.evaluateJavascript("window.__telewebPleinEcran && window.__telewebPleinEcran(false)", null);
        } else if (vueWeb.canGoBack()) {
            reculerSansAncres();
        } else {
            super.onBackPressed();
        }
    }

    /** Retour qui saute les entrées d'historique ne différant que par l'ancre (#…). */
    private void reculerSansAncres() {
        WebBackForwardList liste = vueWeb.copyBackForwardList();
        int i = liste.getCurrentIndex();
        String base = sansAncre(liste.getCurrentItem().getUrl());
        int cible = i - 1;
        while (cible > 0 && base.equals(sansAncre(liste.getItemAtIndex(cible).getUrl()))) cible--;
        if (cible < 0) cible = 0;
        vueWeb.goBackOrForward(cible - i);
    }

    private static String sansAncre(String url) {
        if (url == null) return "";
        int d = url.indexOf('#');
        return d < 0 ? url : url.substring(0, d);
    }

    /** Touches lecture/pause de la télécommande : pilotent la vidéo de la page principale. */
    @Override
    public boolean onKeyDown(int code, KeyEvent evt) {
        String action = null;
        switch (code) {
            case KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE: action = "toggle"; break;
            case KeyEvent.KEYCODE_MEDIA_PLAY: action = "play"; break;
            case KeyEvent.KEYCODE_MEDIA_PAUSE: action = "pause"; break;
            default: break;
        }
        if (action != null && vuePleinEcran == null) {
            vueWeb.evaluateJavascript(
                    "window.__telewebMedia && window.__telewebMedia('" + action + "')", null);
            return true;
        }
        return super.onKeyDown(code, evt);
    }

    @Override
    protected void onSaveInstanceState(Bundle etat) {
        super.onSaveInstanceState(etat);
        vueWeb.saveState(etat);
    }

    @Override
    protected void onPause() {
        super.onPause();
        vueWeb.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        vueWeb.onResume();
    }

    @Override
    protected void onDestroy() {
        vueWeb.destroy();
        super.onDestroy();
    }

    /**
     * Page du lecteur vidzy (vidzy.cc/embed-*.html, iframe dans iframe, d'un autre domaine : evaluateJavascript
     * ne l'atteint pas). L'appli la télécharge elle-même et y ajoute assets/lecteur-vidzy.js en tête, qui
     * referme le message d'erreur de video.js quand le film continue malgré tout.
     * Au moindre écart (autre statut, autre type, erreur réseau) : null, la WebView charge la page normalement.
     */
    private WebResourceResponse intercepterLecteur(WebResourceRequest requete) {
        Uri adresse = requete.getUrl();
        String chemin = adresse.getPath();
        if (requete.isForMainFrame() || !"vidzy".equals(etiquette(adresse.getHost()))) return null;
        String url = adresse.toString();
        if (scriptLecteur == null || !"GET".equals(requete.getMethod()) || chemin == null || !chemin.startsWith("/embed-")) {
            // Diagnostic : pages vidzy qui ne sont pas le lecteur attendu (autre adresse du lecteur ?)
            String accepte = requete.getRequestHeaders().get("Accept");
            if (accepte != null && accepte.contains("text/html")) Log.i(JOURNAL, "lecteur vidzy : page ignorée (" + url + ")");
            return null;
        }
        HttpURLConnection connexion = null;
        try {
            connexion = (HttpURLConnection) new URL(url).openConnection();
            connexion.setConnectTimeout(10000);
            connexion.setReadTimeout(15000);
            for (Map.Entry<String, String> entete : requete.getRequestHeaders().entrySet()) {
                String nom = entete.getKey();
                // Compression gérée par HttpURLConnection ; cookies repris du CookieManager ci-dessous
                if ("Accept-Encoding".equalsIgnoreCase(nom) || "Cookie".equalsIgnoreCase(nom)) continue;
                connexion.setRequestProperty(nom, entete.getValue());
            }
            if (agentUtilisateur != null) connexion.setRequestProperty("User-Agent", agentUtilisateur);
            CookieManager gestionnaire = CookieManager.getInstance();
            String biscuits = gestionnaire.getCookie(url);
            if (biscuits != null) connexion.setRequestProperty("Cookie", biscuits);

            int statut = connexion.getResponseCode();
            String type = connexion.getContentType();
            if (statut != 200 || type == null || !type.toLowerCase().startsWith("text/html")) {
                Log.w(JOURNAL, "lecteur vidzy : page laissée telle quelle (statut " + statut + ", " + type + ")");
                return null;
            }
            for (Map.Entry<String, List<String>> entete : connexion.getHeaderFields().entrySet()) {
                if (!"Set-Cookie".equalsIgnoreCase(entete.getKey())) continue;
                for (String valeur : entete.getValue()) gestionnaire.setCookie(url, valeur);
            }

            Matcher m = Pattern.compile("charset=([\\w-]+)", Pattern.CASE_INSENSITIVE).matcher(type);
            String encodage = m.find() ? m.group(1) : "UTF-8";
            ByteArrayOutputStream corps = new ByteArrayOutputStream();
            try (InputStream entree = connexion.getInputStream()) {
                byte[] tampon = new byte[16384];
                int lus;
                while ((lus = entree.read(tampon)) != -1) corps.write(tampon, 0, lus);
            }
            String html = corps.toString(encodage);

            // Script placé juste après <head …> (avant video.js), sinon tout au début
            String balise = "<script>" + scriptLecteur + "</script>";
            Matcher tete = Pattern.compile("<head[^>]*>", Pattern.CASE_INSENSITIVE).matcher(html);
            html = tete.find() ? html.substring(0, tete.end()) + balise + html.substring(tete.end()) : balise + html;

            Map<String, String> entetes = new HashMap<>();
            entetes.put("Cache-Control", "no-store");
            Log.i(JOURNAL, "lecteur vidzy : script ajouté (" + url + ")");
            return new WebResourceResponse("text/html", encodage, 200, "OK", entetes,
                    new ByteArrayInputStream(html.getBytes(encodage)));
        } catch (Exception e) {
            Log.w(JOURNAL, "lecteur vidzy : page laissée telle quelle (" + e + ")");
            return null;
        } finally {
            if (connexion != null) connexion.disconnect();
        }
    }

    private String lireAsset(String nom) {
        try (InputStream entree = getAssets().open(nom)) {
            ByteArrayOutputStream sortie = new ByteArrayOutputStream();
            byte[] tampon = new byte[8192];
            int lus;
            while ((lus = entree.read(tampon)) != -1) sortie.write(tampon, 0, lus);
            return sortie.toString("UTF-8");
        } catch (Exception e) {
            return null;
        }
    }
}
