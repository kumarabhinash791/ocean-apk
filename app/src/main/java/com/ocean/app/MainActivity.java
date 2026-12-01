package com.ocean.app;

import android.annotation.SuppressLint;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;
import androidx.appcompat.app.AppCompatActivity;
import org.json.JSONObject;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;

public class MainActivity extends AppCompatActivity implements OceanBridge.Callbacks {

    private static final String CHROME_USER_AGENT =
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
    private static final long AUTOMATION_GRACE_MS = 8000L;

    private final Handler graceHandler = new Handler(Looper.getMainLooper());
    private Runnable pendingInjectRunnable = null;

    private WebView wvUi;
    private WebView wvTarget;
    private WebView wvHost;
    private TextView tvStatus;
    private LinearLayout qrOverlay;
    private ImageView ivQr;

    private String currentMode = "direct";
    private String currentStorageJson = "{}";
    private boolean injectedOnce = false;
    private int runGeneration = 0;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);

        wvUi = findViewById(R.id.wvUi);
        wvTarget = findViewById(R.id.wvTarget);
        wvHost = findViewById(R.id.wvHost);
        tvStatus = findViewById(R.id.tvStatus);
        qrOverlay = findViewById(R.id.qrOverlay);
        ivQr = findViewById(R.id.ivQr);

        Button btnFormTab = findViewById(R.id.btnFormTab);
        Button btnWebTab = findViewById(R.id.btnWebTab);
        Button btnHideQr = findViewById(R.id.btnHideQr);

        btnFormTab.setOnClickListener(v -> showFormView());
        btnWebTab.setOnClickListener(v -> showTargetView());
        btnHideQr.setOnClickListener(v -> onQrHide());

        OceanBridge bridge = new OceanBridge(this, this);
        setupWebView(wvUi, bridge);
        setupWebView(wvTarget, bridge);
        setupWebView(wvHost, bridge);
        wvTarget.getSettings().setUserAgentString(CHROME_USER_AGENT);

        CookieManager cookieManager = CookieManager.getInstance();
        cookieManager.setAcceptCookie(true);
        cookieManager.setAcceptThirdPartyCookies(wvTarget, true);
        cookieManager.setAcceptThirdPartyCookies(wvHost, true);

        setupTargetClient();
        onStatus("Ready · STANDBY");

        wvUi.loadUrl("file:///android_asset/ui/index.html");
        wvHost.loadUrl("file:///android_asset/host/direct-host.html");
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void setupWebView(WebView webView, OceanBridge bridge) {
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setJavaScriptCanOpenWindowsAutomatically(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        webView.setWebChromeClient(new WebChromeClient());
        webView.addJavascriptInterface(bridge, "OceanBridge");
    }

    private void showFormView() {
        wvUi.setVisibility(View.VISIBLE);
        wvTarget.setVisibility(View.GONE);
    }

    private void showTargetView() {
        wvUi.setVisibility(View.GONE);
        wvTarget.setVisibility(View.VISIBLE);
    }

    private void cancelPendingGraceInject() {
        if (pendingInjectRunnable != null) {
            graceHandler.removeCallbacks(pendingInjectRunnable);
            pendingInjectRunnable = null;
        }
    }

    private void scheduleGraceInject(WebView view, String url) {
        cancelPendingGraceInject();
        final int expectedGen = runGeneration;
        pendingInjectRunnable = () -> {
            pendingInjectRunnable = null;
            if (isFinishing() || isDestroyed()) return;
            if (expectedGen != runGeneration) return;
            if (view == null || view.getUrl() == null || view.getUrl().startsWith("about:")) return;
            injectScriptsIntoTarget(view);
        };
        graceHandler.postDelayed(pendingInjectRunnable, AUTOMATION_GRACE_MS);
    }

    private void setupTargetClient() {
        wvTarget.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                if (url == null || url.startsWith("about:")) return;
                CookieManager.getInstance().flush();
                if (!injectedOnce) {
                    onStatus("LOADING irctc…");
                    scheduleGraceInject(view, url);
                } else {
                    injectScriptsIntoTarget(view);
                }
            }

            @Override
            public void doUpdateVisitedHistory(WebView view, String url, boolean isReload) {
                super.doUpdateVisitedHistory(view, url, isReload);
                if (injectedOnce && !"direct".equals(currentMode)) {
                    dispatchUrlAction(view, url);
                }
            }
        });
    }

    private void injectScriptsIntoTarget(WebView view) {
        boolean isDirect = "direct".equals(currentMode);

        String resetFlagsJs = !injectedOnce
                ? "window.__OCEAN_DIRECT_PIPELINE_DONE__ = false;" +
                  "window.__OCEAN_DIRECT_TRIGGERED__ = false;" +
                  "window.__OCEAN_POST_LOGIN_FIRED__ = false;" +
                  "window.__OCEAN_LOGIN_WATCH_STARTED__ = false;" +
                  "window.__OCEAN_LOGIN_OK__ = false;" +
                  "window.__OCEAN_DIRECT_BOOT__ = false;" +
                  "window.__OCEAN_WEB2_CS_READY__ = false;"
                : "";

        String bootstrap =
                resetFlagsJs +
                "window.__OCEAN_STORAGE__ = " + currentStorageJson + ";" +
                (isDirect ? "window.__OCEAN_DIRECT_BOOK__ = true;" : "") +
                "window.__oceanPushPanelStatus = function(msg){" +
                "  if(window.OceanBridge && typeof window.OceanBridge.pushStatus === 'function'){" +
                "    window.OceanBridge.pushStatus(String(msg||''));" +
                "  }" +
                "};" +
                "window.__oceanHostPending = window.__oceanHostPending || new Map();" +
                "window.__oceanResolveHostCall = function(reqId, ok, resultJson, errMsg){" +
                "  const p = window.__oceanHostPending.get(String(reqId));" +
                "  if(!p) return;" +
                "  window.__oceanHostPending.delete(String(reqId));" +
                "  if(ok){" +
                "    let parsed = null;" +
                "    try { parsed = resultJson ? JSON.parse(resultJson) : { ok: true }; } catch(_) { parsed = { ok: true, raw: resultJson }; }" +
                "    p.resolve(parsed);" +
                "  } else {" +
                "    p.reject(new Error(errMsg || 'Direct Host failed'));" +
                "  }" +
                "};" +
                "window.__oceanNativeDirectBook = function(payload){" +
                "  return new Promise((resolve, reject) => {" +
                "    const reqId = String(Date.now()) + '_' + Math.random().toString(36).slice(2, 8);" +
                "    const timer = setTimeout(() => {" +
                "      window.__oceanHostPending.delete(reqId);" +
                "      reject(new Error('Direct Host timeout'));" +
                "    }, 360000);" +
                "    window.__oceanHostPending.set(reqId, {" +
                "      resolve: (v) => { clearTimeout(timer); resolve(v); }," +
                "      reject: (e) => { clearTimeout(timer); reject(e); }" +
                "    });" +
                "    const enriched = Object.assign({}, payload || {}, { __reqId: reqId });" +
                "    if(window.OceanBridge && typeof window.OceanBridge.runDirectHost === 'function'){" +
                "      window.OceanBridge.runDirectHost(JSON.stringify(enriched));" +
                "    } else {" +
                "      clearTimeout(timer);" +
                "      window.__oceanHostPending.delete(reqId);" +
                "      reject(new Error('OceanBridge.runDirectHost missing'));" +
                "    }" +
                "  });" +
                "};" +
                "window.__oceanWaitPtFareProceed = function(){ return Promise.resolve(true); };" +
                "window.__oceanWaitIfSiblingInit = function(){ return Promise.resolve(true); };" +
                "window.__oceanMarkInitPaymentSuccess = function(){ return Promise.resolve({ok:true}); };" +
                "window.__oceanReportBookingFull = function(data){ return Promise.resolve(true); };";

        view.evaluateJavascript(bootstrap, null);
        view.evaluateJavascript(readAsset("inject/token-injector.js"), null);
        view.evaluateJavascript(readAsset("inject/chrome-shim.js"), null);

        if (isDirect) {
            view.evaluateJavascript(readAsset("inject/booking_direct.js"), null);
            view.evaluateJavascript(readAsset("inject/ewallet_direct.js"), null);
            view.evaluateJavascript(readAsset("inject/direct_book_boot.js"), null);
        }

        if (!injectedOnce) {
            injectedOnce = true;
            onStatus("AUTOMATING");
            String contentScript = "eticket".equals(currentMode)
                    ? "inject/content_script_beta.js"
                    : "inject/content_script.js";
            String wrapped = "(function(chrome){\n" + readAsset(contentScript) + "\n})(window.__ocRt);";
            view.evaluateJavascript(wrapped, null);
        }
    }

    private void dispatchUrlAction(WebView view, String url) {
        String action = null;
        if (url.contains("booking-confirm")) action = "showPnrAnimation";
        else if (url.contains("booking/train-list")) action = "selectJourney";
        else if (url.contains("booking/psgninput")) action = "fillPassengerDetails";
        else if (url.contains("booking/reviewBooking")) action = "reviewBooking";
        else if (url.contains("payment/bkgPaymentOptions")) action = "bkgPaymentOptions";

        if (action != null) {
            String js = "if (typeof window.__oceanDispatchMessage === 'function') {" +
                    "window.__oceanDispatchMessage({ id:'irctc', sender:'android', beta:false, msg:{ type:'" + action + "', data:null } });" +
                    "}";
            view.postDelayed(() -> view.evaluateJavascript(js, null), 700);
        }
    }

    @Override
    public void onStartRun(String runJson) {
        runOnUiThread(() -> {
            try {
                cancelPendingGraceInject();
                runGeneration += 1;
                JSONObject cfg = new JSONObject(runJson);
                currentMode = cfg.optString("mode", "direct");
                currentStorageJson = cfg.optString("storageJson", "{}");
                String startUrl = cfg.optString("startUrl", "https://www.irctc.co.in/nget/train-search");
                if (startUrl.startsWith("http://")) {
                    startUrl = "https://" + startUrl.substring(7);
                }
                injectedOnce = false;

                onQrHide();
                CookieManager.getInstance().flush();
                onStatus("LAUNCHING...");
                showTargetView();
                wvTarget.loadUrl(startUrl);
            } catch (Exception e) {
                onStatus("Run error: " + e.getMessage());
            }
        });
    }

    @Override
    public void onRunDirectHost(String directJson) {
        runOnUiThread(() -> {
            try {
                JSONObject p = new JSONObject(directJson);
                String reqId = p.optString("__reqId", "");
                String mode = p.optString("mode", "phonepe");
                String runnerFn = "paytm".equals(mode) ? "__oceanRunPaytmOnly"
                        : "razorpay".equals(mode) ? "__oceanRunRazorpayOnly"
                        : "ipay".equals(mode) ? "__oceanRunIpayOnly"
                        : "__oceanRunPhonePeOnly";

                String js = "Promise.resolve().then(() => {" +
                        "  if (typeof window." + runnerFn + " !== 'function') {" +
                        "    throw new Error('" + runnerFn + " not available in host');" +
                        "  }" +
                        "  return window." + runnerFn + "(" + directJson + ");" +
                        "}).then((res) => {" +
                        "  const raw = JSON.stringify(res || { ok: true });" +
                        "  if (window.OceanBridge && typeof window.OceanBridge.onHostResult === 'function') {" +
                        "    window.OceanBridge.onHostResult(" + JSONObject.quote(reqId) + ", true, raw, '');" +
                        "  }" +
                        "}).catch((err) => {" +
                        "  const msg = (err && err.message) ? err.message : String(err || 'Host error');" +
                        "  if (window.OceanBridge && typeof window.OceanBridge.onHostResult === 'function') {" +
                        "    window.OceanBridge.onHostResult(" + JSONObject.quote(reqId) + ", false, '', msg);" +
                        "  }" +
                        "});";

                wvHost.evaluateJavascript(js, null);
            } catch (Exception e) {
                onStatus("Host error: " + e.getMessage());
            }
        });
    }

    @Override
    public void onHostResult(String reqId, boolean ok, String resultJson, String errMsg) {
        deliverHostResultToTarget(reqId, ok, resultJson, errMsg);
    }

    public void deliverHostResultToTarget(String reqId, boolean ok, String resultJson, String errMsg) {
        runOnUiThread(() -> {
            if (wvTarget == null || reqId == null || reqId.isEmpty()) return;
            String js = "if (typeof window.__oceanResolveHostCall === 'function') {" +
                    "  window.__oceanResolveHostCall(" +
                    JSONObject.quote(reqId) + ", " +
                    ok + ", " +
                    JSONObject.quote(resultJson != null ? resultJson : "") + ", " +
                    JSONObject.quote(errMsg != null ? errMsg : "") +
                    ");" +
                    "}";
            wvTarget.evaluateJavascript(js, null);
        });
    }

    @Override
    public void onStatus(String message) {
        runOnUiThread(() -> tvStatus.setText(message != null ? message : ""));
    }

    @Override
    public void onQrShow(String base64Qr) {
        runOnUiThread(() -> {
            if (base64Qr == null || base64Qr.isEmpty()) return;
            try {
                String clean = base64Qr.replaceFirst("^data:image/[^;]+;base64,", "");
                byte[] bytes = Base64.decode(clean, Base64.DEFAULT);
                Bitmap bitmap = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
                if (bitmap != null) {
                    ivQr.setImageBitmap(bitmap);
                    qrOverlay.setVisibility(View.VISIBLE);
                }
            } catch (Exception ignored) {}
        });
    }

    @Override
    public void onQrHide() {
        runOnUiThread(() -> qrOverlay.setVisibility(View.GONE));
    }

    @Override
    public void onCloseApp() {
        runOnUiThread(this::finishAffinity);
    }

    @Override
    protected void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
    }

    @Override
    protected void onDestroy() {
        cancelPendingGraceInject();
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {
        if (qrOverlay.getVisibility() == View.VISIBLE) {
            onQrHide();
            return;
        }
        if (wvTarget.getVisibility() == View.VISIBLE) {
            if (wvTarget.canGoBack()) {
                wvTarget.goBack();
            } else {
                showFormView();
            }
            return;
        }
        super.onBackPressed();
    }

    private String readAsset(String path) {
        StringBuilder sb = new StringBuilder();
        try (BufferedReader br = new BufferedReader(
                new InputStreamReader(getAssets().open(path), StandardCharsets.UTF_8))) {
            String line;
            while ((line = br.readLine()) != null) {
                sb.append(line).append('\n');
            }
        } catch (Exception ignored) {}
        return sb.toString();
    }
}
