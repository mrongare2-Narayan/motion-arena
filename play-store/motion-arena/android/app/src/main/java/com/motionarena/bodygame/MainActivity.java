package com.motionarena.bodygame;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.TextView;
import android.window.OnBackInvokedDispatcher;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Shows the game (HTML/JS in assets/www) full screen. The pages are served from inside the app under a private
 * https address, because the camera only works on secure pages. Nothing is loaded from the internet.
 */
public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net"; // reserved by Google for in-app content
    private static final String HOME = "https://" + HOST + "/index.html";
    private static final int REQ_PERMISSION = 1, REQ_FILE = 2;
    private static final Map<String, String> MIME = Map.of(
            "html", "text/html", "css", "text/css", "js", "text/javascript", "mjs", "text/javascript",
            "wasm", "application/wasm");

    private WebView web;
    private PermissionRequest pendingRequest;
    private ValueCallback<Uri[]> pendingFile;
    private TextToSpeech tts;
    private boolean ttsReady;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::goBack);
        }
        tts = new TextToSpeech(this, status -> ttsReady = status == TextToSpeech.SUCCESS);
        tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String id) { }
            @Override public void onDone(String id) { spoken(id); }
            @Override public void onError(String id) { spoken(id); }
        });
        createWebView();
    }

    private void createWebView() {
        try {
            web = new WebView(this);
        } catch (RuntimeException e) { // WebView missing or being updated
            TextView t = new TextView(this);
            t.setText(R.string.no_webview);
            t.setTextSize(20);
            t.setPadding(64, 64, 64, 64);
            setContentView(t);
            return;
        }
        WebView.setWebContentsDebuggingEnabled((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0);
        web.setBackgroundColor(getColor(R.color.bg));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
        web.addJavascriptInterface(new Bridge(), "MANative");
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chrome());
        setContentView(web);
        web.loadUrl(HOME);
    }

    // ---------- pages and files from inside the app ----------
    private class Client extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (!HOST.equals(u.getHost())) return null;
            String path = u.getPath() == null || u.getPath().equals("/") ? "/index.html" : u.getPath();
            String ext = path.substring(path.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
            String mime = MIME.getOrDefault(ext, "application/octet-stream");
            try {
                return new WebResourceResponse(mime, mime.startsWith("text/") ? "utf-8" : null, getAssets().open("www" + path));
            } catch (IOException e) {
                return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, null);
            }
        }

        // Only our own pages open in the app; any other link goes to the browser.
        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            if (HOST.equals(r.getUrl().getHost())) return false;
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl()));
            } catch (ActivityNotFoundException e) { /* no browser installed */ }
            return true;
        }

        // If Android stops the web engine (low memory), start again instead of crashing.
        @Override
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) {
            v.destroy();
            createWebView();
            return true;
        }
    }

    // ---------- camera, microphone and video picker ----------
    private class Chrome extends WebChromeClient {
        @Override
        public void onPermissionRequest(PermissionRequest request) {
            if (!HOST.equals(request.getOrigin().getHost())) { request.deny(); return; }
            List<String> need = new ArrayList<>();
            for (String p : permissionsFor(request)) {
                if (checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) need.add(p);
            }
            if (need.isEmpty()) { answer(request); return; }
            if (pendingRequest != null) pendingRequest.deny();
            pendingRequest = request;
            requestPermissions(need.toArray(new String[0]), REQ_PERMISSION);
        }

        @Override
        public void onPermissionRequestCanceled(PermissionRequest request) {
            if (request == pendingRequest) pendingRequest = null;
        }

        @Override
        public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (pendingFile != null) pendingFile.onReceiveValue(null);
            pendingFile = callback;
            try {
                startActivityForResult(params.createIntent(), REQ_FILE);
            } catch (ActivityNotFoundException e) {
                pendingFile = null;
                return false;
            }
            return true;
        }
    }

    private static List<String> permissionsFor(PermissionRequest request) {
        List<String> out = new ArrayList<>();
        for (String r : request.getResources()) {
            if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(r)) out.add(Manifest.permission.CAMERA);
            if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r)) out.add(Manifest.permission.RECORD_AUDIO);
        }
        return out;
    }

    /** Allows the page's request only if every Android permission behind it was given. */
    private void answer(PermissionRequest request) {
        List<String> perms = permissionsFor(request);
        boolean ok = !perms.isEmpty();
        for (String p : perms) ok &= checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED;
        if (ok && perms.size() == request.getResources().length) request.grant(request.getResources());
        else request.deny();
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code != REQ_PERMISSION || pendingRequest == null) return;
        PermissionRequest r = pendingRequest;
        pendingRequest = null;
        answer(r);
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        if (code != REQ_FILE || pendingFile == null) return;
        pendingFile.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
        pendingFile = null;
    }

    // ---------- helpers the pages can call ----------
    private class Bridge {
        @JavascriptInterface
        public void speak(String id, String text, String lang, double rate) {
            if (!ttsReady) { spoken(id); return; }
            tts.setLanguage(Locale.forLanguageTag(lang));
            tts.setSpeechRate((float) rate);
            if (tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, id) != TextToSpeech.SUCCESS) spoken(id);
        }

        @JavascriptInterface
        public void stopSpeaking() {
            if (ttsReady) tts.stop();
        }

        @JavascriptInterface
        public void openSettings() {
            startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getPackageName(), null)));
        }
    }

    private void spoken(String id) {
        runOnUiThread(() -> {
            if (web != null && id.matches("u\\d+")) web.evaluateJavascript("window.__maSpoken&&__maSpoken('" + id + "')", null);
        });
    }

    // ---------- back button: the game decides first, then start page, then leave ----------
    private void goBack() {
        if (web == null) { finish(); return; }
        web.evaluateJavascript("window.__maBack?(__maBack(),1):0", handled -> {
            if ("1".equals(handled)) return;
            String url = web.getUrl();
            if (url == null || url.startsWith(HOME)) finish();
            else web.loadUrl(HOME);
        });
    }

    // Android 12 and older. Newer versions use the OnBackInvokedCallback registered in onCreate.
    @Override
    @SuppressLint("GestureBackNavigation")
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        goBack();
    }

    // ---------- full screen and lifecycle ----------
    @Override
    public void onWindowFocusChanged(boolean focus) {
        super.onWindowFocusChanged(focus);
        if (focus) hideBars();
    }

    @SuppressWarnings("deprecation")
    private void hideBars() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController c = getWindow().getInsetsController();
            if (c == null) return;
            c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            c.hide(WindowInsets.Type.systemBars());
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
        }
    }

    @Override
    protected void onStart() {
        super.onStart();
        if (web != null) web.onResume();
    }

    @Override
    protected void onStop() {
        if (web != null) web.onPause(); // also tells the page it is hidden: camera off, game paused
        if (ttsReady) tts.stop();
        super.onStop();
    }

    @Override
    protected void onDestroy() {
        if (web != null) { web.destroy(); web = null; }
        tts.shutdown();
        super.onDestroy();
    }
}
