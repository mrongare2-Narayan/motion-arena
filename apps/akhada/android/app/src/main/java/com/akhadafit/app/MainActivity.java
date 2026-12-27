package com.akhadafit.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.util.Log;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.MimeTypeMap;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.window.OnBackInvokedDispatcher;

import java.io.IOException;
import java.util.Collections;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * Shows the Akhada web app (packed in assets/www) in a WebView. Every request is answered from the app's own files;
 * the app has no internet permission. The bridge adds what a WebView cannot do: speech, landscape + screen on.
 */
public class MainActivity extends Activity {
    private static final String TAG = "Akhada";
    private static final String HOST = "appassets.androidplatform.net"; // reserved by Google for in-app files
    private static final String START = "https://" + HOST + "/index.html";
    private static final int ASK_CAMERA = 1;

    private WebView web;
    private FrameLayout root;
    private TextToSpeech tts;
    private volatile boolean ttsReady;
    private volatile String lang = "hi"; // language of the coach, set by the page
    private volatile boolean workout;
    private PermissionRequest waiting;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        root = new FrameLayout(this);
        root.setBackgroundColor(Color.rgb(0x2a, 0x10, 0x0a));
        root.setOnApplyWindowInsetsListener((v, in) -> { pad(in); return in; });
        setContentView(root);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::goBack);
        }
        tts = new TextToSpeech(this, status -> { if (status == TextToSpeech.SUCCESS) setUpVoice(); });
        openWeb();
    }

    // ---------------- the page ----------------
    @SuppressLint("SetJavaScriptEnabled")
    private void openWeb() {
        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) WebView.setWebContentsDebuggingEnabled(true); // debug builds only (test/device.mjs)
        web = new WebView(this);
        web.setBackgroundColor(Color.TRANSPARENT);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        web.addJavascriptInterface(new Bridge(), "AkhadaNative");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return answer(r.getUrl()); }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return !HOST.equals(r.getUrl().getHost()); }

            @Override
            public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { // low memory: reload instead of crashing
                root.removeView(web);
                web.destroy();
                setWorkout(false);
                openWeb();
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(PermissionRequest r) { runOnUiThread(() -> cameraFor(r)); }

            @Override
            public boolean onConsoleMessage(ConsoleMessage m) {
                Log.println(m.messageLevel() == ConsoleMessage.MessageLevel.ERROR ? Log.ERROR : Log.INFO, TAG, m.message());
                return true;
            }
        });
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        web.loadUrl(START);
    }

    private WebResourceResponse answer(Uri u) {
        Map<String, String> h = new HashMap<>();
        h.put("Cache-Control", "no-cache");
        String path = u.getPath();
        if (HOST.equals(u.getHost()) && path != null) {
            if (path.endsWith("/")) path += "index.html";
            try {
                String mime = mimeOf(path);
                boolean text = mime.startsWith("text/") || mime.endsWith("json");
                return new WebResourceResponse(mime, text ? "utf-8" : null, 200, "OK", h, getAssets().open("www" + path));
            } catch (IOException e) {
                Log.w(TAG, "missing file " + path);
            }
        }
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", Collections.emptyMap(), new java.io.ByteArrayInputStream(new byte[0]));
    }

    private static String mimeOf(String path) {
        String ext = path.substring(path.lastIndexOf('.') + 1);
        switch (ext) {
            case "js": case "mjs": return "text/javascript";
            case "wasm": return "application/wasm";
            case "woff2": return "font/woff2";
            case "webmanifest": return "application/manifest+json";
            default: {
                String m = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext);
                return m == null ? "application/octet-stream" : m;
            }
        }
    }

    // ---------------- camera permission ----------------
    private void cameraFor(PermissionRequest r) {
        boolean camera = false;
        for (String x : r.getResources()) if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(x)) camera = true;
        if (!camera || !HOST.equals(r.getOrigin().getHost())) { r.deny(); return; }
        if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
            r.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
        } else {
            if (waiting != null) waiting.deny();
            waiting = r;
            requestPermissions(new String[]{Manifest.permission.CAMERA}, ASK_CAMERA);
        }
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        super.onRequestPermissionsResult(code, names, results);
        if (code != ASK_CAMERA || waiting == null) return;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) waiting.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
        else waiting.deny();
        waiting = null;
    }

    // ---------------- back button ----------------
    private void goBack() {
        web.evaluateJavascript("window.__back ? String(window.__back()) : 'page'", v -> {
            if ("\"true\"".equals(v)) return;
            if ("\"page\"".equals(v) && web.canGoBack()) web.goBack(); // guide / privacy page
            else finish();
        });
    }

    @SuppressLint("GestureBackNavigation") // Android 12 and older; newer versions use the callback above
    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() { goBack(); }

    // ---------------- workout: landscape, full screen, screen on ----------------
    private void setWorkout(boolean on) {
        workout = on;
        setRequestedOrientation(on ? ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE : ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
        if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        bars(!on);
        root.requestApplyInsets();
    }

    @SuppressWarnings("deprecation")
    private void bars(boolean show) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c == null) return;
            c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            if (show) c.show(WindowInsets.Type.systemBars()); else c.hide(WindowInsets.Type.systemBars());
        } else {
            getWindow().getDecorView().setSystemUiVisibility(show ? 0 : View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION);
        }
    }

    // Android 15+ draws under the system bars; keep the page out from under them and the camera cut-out.
    private void pad(WindowInsets in) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) return;
        Insets i = in.getInsets((workout ? 0 : WindowInsets.Type.systemBars()) | WindowInsets.Type.displayCutout());
        root.setPadding(i.left, i.top, i.right, i.bottom);
    }

    // ---------------- voice ----------------
    private void setUpVoice() {
        tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String id) { }
            @Override public void onDone(String id) { spoken(id); }
            @Override public void onError(String id) { spoken(id); }
            @Override public void onStop(String id, boolean interrupted) { spoken(id); }
        });
        findVoice();
    }

    private boolean findVoice() {
        ttsReady = tts.setLanguage(new Locale(lang, "IN")) >= TextToSpeech.LANG_AVAILABLE || (lang.equals("en") && tts.setLanguage(Locale.US) >= TextToSpeech.LANG_AVAILABLE);
        return ttsReady;
    }

    private void spoken(String id) { runOnUiThread(() -> web.evaluateJavascript("window.__ttsDone && window.__ttsDone(" + Integer.parseInt(id) + ")", null)); }

    /** Called from JavaScript (js/speech.js, js/device.js). Only the app's own pages are ever loaded. */
    private class Bridge {
        @JavascriptInterface
        public boolean canSpeak() { return ttsReady; }

        @JavascriptInterface
        public void setLanguage(String l) {
            lang = "en".equals(l) ? "en" : "hi";
            try { findVoice(); } catch (RuntimeException e) { Log.w(TAG, "voice not ready", e); }
        }

        @JavascriptInterface
        public void speak(int id, String text, float rate, float pitch) {
            tts.setSpeechRate(rate);
            tts.setPitch(pitch);
            if (tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, String.valueOf(id)) != TextToSpeech.SUCCESS) spoken(String.valueOf(id));
        }

        @JavascriptInterface
        public void stopSpeaking() { tts.stop(); }

        @JavascriptInterface
        public void workoutMode(boolean on) { runOnUiThread(() -> setWorkout(on)); }

        @JavascriptInterface
        public void openAppSettings() {
            runOnUiThread(() -> startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getPackageName(), null))));
        }
    }

    // ---------------- life cycle ----------------
    @Override
    protected void onPause() { super.onPause(); tts.stop(); web.onPause(); }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
        if (!ttsReady) try { findVoice(); } catch (RuntimeException e) { Log.w(TAG, "voice not ready", e); } // a voice may have been installed meanwhile
    }

    @Override
    protected void onDestroy() {
        tts.shutdown();
        root.removeView(web);
        web.destroy();
        super.onDestroy();
    }
}
