package com.escapezyra.game;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.TextView;
import android.window.OnBackInvokedDispatcher;
import java.io.ByteArrayInputStream;
import java.io.IOException;

/** Shows the game, which is stored inside the app, full screen. It never opens any other page. */
public final class MainActivity extends Activity {
    /** Android keeps this address for files inside an app. It is never looked up on the internet. */
    private static final String HOST = "appassets.androidplatform.net";
    private static final String HOME = "https://" + HOST + "/index.html";
    private static final int MAX_SAVE = 1_000_000;
    private WebView web;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::goBack);
        }
        openGame();
    }

    private void openGame() {
        try {
            web = new WebView(this);
        } catch (RuntimeException noWebView) {
            // "Android System WebView" is missing, switched off or being updated
            TextView t = new TextView(this);
            t.setText(R.string.no_webview);
            t.setTextColor(Color.WHITE);
            t.setTextSize(18);
            t.setGravity(Gravity.CENTER);
            setContentView(t);
            return;
        }
        web.setBackgroundColor(Color.rgb(14, 10, 40));
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        web.setLongClickable(false);
        web.setOnLongClickListener(v -> true);
        web.setHapticFeedbackEnabled(false);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setGeolocationEnabled(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(100);
        web.addJavascriptInterface(new Bridge(), "GFA");
        web.setWebViewClient(new GameFiles());
        setContentView(web, new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        web.loadUrl(HOME);
        fullScreen();
    }

    /** Answers every request from the files inside the app, and refuses everything else. */
    private final class GameFiles extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (HOST.equals(u.getHost()) && "/index.html".equals(u.getPath())) {
                try {
                    return new WebResourceResponse("text/html", "utf-8", getAssets().open("index.html"));
                } catch (IOException e) {
                    // falls through to "not found"
                }
            }
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", null,
                    new ByteArrayInputStream(new byte[0]));
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            return !HOME.equals(r.getUrl().toString());
        }

        /** If the phone runs out of memory and stops the game page, start it again. Progress is saved. */
        @Override
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            if (v == web) {
                ((ViewGroup) v.getParent()).removeView(v);
                v.destroy();
                web = null;
                openGame();
            }
            return true;
        }
    }

    /** The three things the game page may ask the phone to do. */
    private final class Bridge {
        private final SharedPreferences store = getSharedPreferences("save", MODE_PRIVATE);

        @JavascriptInterface
        public String load() {
            return store.getString("d", "");
        }

        @JavascriptInterface
        public void save(String json) {
            if (json != null && json.length() <= MAX_SAVE) store.edit().putString("d", json).apply();
        }

        @JavascriptInterface
        public void share(String text) {
            if (text == null || text.length() > 2000) return;
            runOnUiThread(() -> startActivity(Intent.createChooser(
                    new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), null)));
        }
    }

    /** Back: pause while playing, one screen back in menus, close on the main menu. */
    private void goBack() {
        if (web == null) {
            finish();
            return;
        }
        web.evaluateJavascript("window.GFback?GFback():false", handled -> {
            if (!"true".equals(handled)) finish();
        });
    }

    @Override
    @SuppressLint("GestureBackNavigation") // Android 13+ uses the callback registered in onCreate
    @SuppressWarnings("deprecation") // Android 12 and older
    public void onBackPressed() {
        goBack();
    }

    @SuppressWarnings("deprecation") // Android 10 and older
    private void fullScreen() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController c = getWindow().getInsetsController();
            if (c != null) {
                c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
                c.hide(WindowInsets.Type.systemBars());
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);
        if (focus) fullScreen();
    }

    @Override
    protected void onPause() {
        if (web != null) web.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            WebView w = web;
            web = null;
            ((ViewGroup) w.getParent()).removeView(w);
            w.destroy();
        }
        super.onDestroy();
    }
}
