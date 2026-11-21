package fr.walid.teleweb;

import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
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

import java.io.ByteArrayOutputStream;
import java.io.InputStream;

/**
 * Une WebView plein écran sur un seul site, pilotable à la télécommande.
 * Le site se change sans recompiler : adb shell am start -n fr.walid.teleweb/.ActivitePrincipale -d <url>
 */
public class ActivitePrincipale extends Activity {

    // Site chargé tant qu'aucune adresse n'a été envoyée par intent
    private static final String URL_PAR_DEFAUT = "https://odrab.com/elvfzdln/home/odrab";
    private static final String CLE_URL = "url";

    private FrameLayout conteneur;
    private WebView vueWeb;
    private View vuePleinEcran;
    private WebChromeClient.CustomViewCallback rappelPleinEcran;
    private String scriptTele;

    // Vrai quand le focus est passé dans un lecteur en iframe (autre domaine, inaccessible au JS)
    private boolean dansLecteur = false;
    private float lecteurX, lecteurY;   // centre du lecteur, en pixels de la vue
    private final Handler ui = new Handler(Looper.getMainLooper());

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
        final View cible = vuePleinEcran != null ? vuePleinEcran : vueWeb;
        final float x = vuePleinEcran != null ? cible.getWidth() / 2f : lecteurX;
        final float y = vuePleinEcran != null ? cible.getHeight() / 2f : lecteurY;
        long t = SystemClock.uptimeMillis();
        cible.dispatchTouchEvent(MotionEvent.obtain(t, t, MotionEvent.ACTION_DOWN, x, y, 0));
        ui.postDelayed(new Runnable() {
            @Override public void run() {
                long t2 = SystemClock.uptimeMillis();
                cible.dispatchTouchEvent(MotionEvent.obtain(t2, t2, MotionEvent.ACTION_UP, x, y, 0));
            }
        }, 60);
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
     *   Menu (≡)           → plein écran / sortie du plein écran
     *   Retour             → quitte le plein écran, puis rend la main à la page
     */
    @Override
    public boolean dispatchKeyEvent(KeyEvent evt) {
        boolean pleinEcran = vuePleinEcran != null;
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
                case KeyEvent.KEYCODE_MENU:
                    return super.dispatchKeyEvent(remplacerTouche(evt, KeyEvent.KEYCODE_F));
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
        setContentView(conteneur);

        scriptTele = lireAsset("tv.js");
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
        // Les liens target="_blank" s'ouvrent dans la même vue au lieu d'être ignorés
        reglages.setSupportMultipleWindows(false);

        CookieManager cookies = CookieManager.getInstance();
        cookies.setAcceptCookie(true);
        cookies.setAcceptThirdPartyCookies(vueWeb, true);

        vueWeb.addJavascriptInterface(new Pont(), "TeleWebPont");

        vueWeb.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageStarted(WebView vue, String url, android.graphics.Bitmap icone) {
                dansLecteur = false;
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView vue, WebResourceRequest requete) {
                // Tout reste dans l'appli ; les schémas exotiques (intent:, market:…) sont ignorés
                String schema = requete.getUrl().getScheme();
                return !"http".equals(schema) && !"https".equals(schema);
            }

            @Override
            public void onPageFinished(WebView vue, String url) {
                injecterScriptTele();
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
            public void onShowCustomView(View vue, CustomViewCallback rappel) {
                // Plein écran vidéo demandé par la page (requestFullscreen)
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
