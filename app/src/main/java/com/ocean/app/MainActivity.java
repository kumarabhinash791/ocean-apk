package com.ocean.app;

import android.os.Bundle;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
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
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;

public class MainActivity extends AppCompatActivity {
    private WebView wvUi;
    private WebView wvTarget;
    private WebView wvHost;
    private TextView tvStatus;
    private LinearLayout qrOverlay;
    private ImageView ivQr;

    private static final long AUTOMATION_GRACE_MS = 8000L;
    private Runnable pendingInjectTask = null;

    private static final String MOBILE_CHROME_UA =
            "Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);

        tvStatus = findViewById(R.id.tvStatus);
        wvUi = findViewById(R.id.wvUi);
        wvTarget = findViewById(R.id.wvTarget);
        wvHost = findViewById(R.id.wvHost);
        qrOverlay = findViewById(R.id.qrOverlay);
        ivQr = findViewById(R.id.ivQr);

        Button btnFormTab = findViewById(R.id.btnFormTab);
        Button btnWebTab = findViewById(R.id.btnWebTab);
        Button btnHideQr = findViewById(R.id.btnHideQr);

        OceanBridge bridge = new OceanBridge(this, wvUi, wvTarget, wvHost, tvStatus, qrOverlay, ivQr);

        configureWebView(wvUi, bridge, true);
        configureWebView(wvTarget, bridge, false);
        configureWebView(wvHost, bridge, true);

        wvHost.setWebViewClient(new WebViewClient());
        wvHost.loadUrl("file:///android_asset/host/direct-host.html");

        wvTarget.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String u = request != null && request.getUrl() != null ? request.getUrl().toString() : "";
                if (u.startsWith("http://")) {
                    view.loadUrl("https://" + u.substring("http://".length()));
                    return true;
                }
                return false;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                if (url == null || !url.contains("irctc.co.in")) return;

                if (pendingInjectTask != null) {
                    view.removeCallbacks(pendingInjectTask);
                }

                final String mode = bridge.getActiveRunMode();
                final boolean isFirstSearchPage = url.contains("train-search");
                long delayMs = isFirstSearchPage ? AUTOMATION_GRACE_MS : 1000L;

                if (isFirstSearchPage && tvStatus != null) {
                    runOnUiThread(() -> tvStatus.setText("LOADING irctc · Waiting 8s..."));
                }

                pendingInjectTask = () -> {
                    if (isFirstSearchPage && tvStatus != null) {
                        runOnUiThread(() -> tvStatus.setText("AUTOMATING..."));
                    }
                    injectTargetAutomation(view, url, mode);
                };
                view.postDelayed(pendingInjectTask, delayMs);
            }
        });

        wvUi.setWebViewClient(new WebViewClient());
        wvUi.loadUrl("file:///android_asset/ui/index.html");

        btnFormTab.setOnClickListener(v -> {
            wvUi.setVisibility(View.VISIBLE);
            wvTarget.setVisibility(View.GONE);
        });

        btnWebTab.setOnClickListener(v -> {
            wvUi.setVisibility(View.GONE);
            wvTarget.setVisibility(View.VISIBLE);
        });

        btnHideQr.setOnClickListener(v -> {
            if (qrOverlay != null) qrOverlay.setVisibility(View.GONE);
        });
    }

    @Override
    public void onBackPressed() {
        if (qrOverlay != null && qrOverlay.getVisibility() == View.VISIBLE) {
            qrOverlay.setVisibility(View.GONE);
            return;
        }
        if (wvTarget != null && wvTarget.getVisibility() == View.VISIBLE) {
            if (wvTarget.canGoBack()) {
                wvTarget.goBack();
                return;
            }
            if (wvUi != null) {
                wvTarget.setVisibility(View.GONE);
                wvUi.setVisibility(View.VISIBLE);
                return;
            }
        }
        super.onBackPressed();
    }

    private void configureWebView(WebView wv, OceanBridge bridge, boolean isLocalFile) {
        if (wv == null) return;
        CookieManager cookieManager = CookieManager.getInstance();
        cookieManager.setAcceptCookie(true);
        cookieManager.setAcceptThirdPartyCookies(wv, true);

        WebSettings settings = wv.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        if (isLocalFile) {
            settings.setAllowFileAccess(true);
            settings.setAllowFileAccessFromFileURLs(true);
            settings.setAllowUniversalAccessFromFileURLs(true);
        } else {
            settings.setUserAgentString(MOBILE_CHROME_UA);
        }

        wv.setWebChromeClient(new WebChromeClient());
        wv.addJavascriptInterface(bridge, "OceanBridge");
    }

    private void evalScript(WebView webView, String js) {
        if (webView == null || js == null || js.trim().isEmpty()) return;
        webView.post(() -> webView.evaluateJavascript(js, null));
    }

    public void injectTargetAutomation(WebView webView, String url, String mode) {
        if (webView == null) return;
        boolean isDirect = "direct".equalsIgnoreCase(mode);
        boolean isBeta = "eticket".equalsIgnoreCase(mode) || (url != null && url.contains("/eticket"));
        String injectFlag = isDirect
                ? "__OCEAN_DIRECT_INJECTED__"
                : (isBeta ? "__OCEAN_BETA_INJECTED__" : "__OCEAN_NGET_INJECTED__");

        // 1. Token collector (exact software token-injector.js — no double hook)
        evalScript(webView, readAssetText("inject/token-injector.js"));

        // 2. Android Chrome Shim (storage + debuggerClick/Type + Direct Host bridge)
        evalScript(webView, readAssetText("inject/chrome-shim.js"));

        // 3. Direct mode setup (stale token clear + booking_direct + ewallet_direct + direct_book_boot)
        if (isDirect) {
            String directPrep =
                    "(function(){" +
                    "  window.__OCEAN_DIRECT_BOOK__ = true;" +
                    "  var loggedIn = Array.from(document.querySelectorAll('a.search_btn.loginText, a.loginText, a.search_btn, app-header a, label b')).some(function(el){" +
                    "    var t = ((el.innerText || el.textContent || '') + '').replace(/\\s+/g, ' ').trim().toUpperCase();" +
                    "    return t === 'LOGOUT' || t === 'LOG OUT' || /^LOGOUT\\b/.test(t);" +
                    "  });" +
                    "  if (!loggedIn) {" +
                    "    try { localStorage.removeItem('ir:tokens'); } catch(_) {}" +
                    "    window.__OCEAN_LOGIN_OK__ = false;" +
                    "  } else {" +
                    "    window.__OCEAN_LOGIN_OK__ = true;" +
                    "  }" +
                    "})();";
            evalScript(webView, directPrep);

            String bookingDirect = readAssetText("inject/booking_direct.js");
            if (bookingDirect != null) {
                evalScript(webView, "if (typeof irctcDirectBookingJS === 'undefined') {\n" + bookingDirect + "\n}");
            }

            String ewalletDirect = readAssetText("inject/ewallet_direct.js");
            if (ewalletDirect != null) {
                evalScript(webView, "if (typeof EwalletDirectHandlerJS === 'undefined') {\n" + ewalletDirect + "\n}");
            }

            evalScript(webView, readAssetText("inject/direct_book_boot.js"));
        }

        // 4. Content script (once per page, guarded by injectFlag — exact chrome-runner.js parity)
        String contentFile = isBeta ? "inject/content_script_beta.js" : "inject/content_script.js";
        String contentCode = readAssetText(contentFile);
        if (contentCode != null && !contentCode.trim().isEmpty()) {
            String wrappedContent =
                    "(function(){\n" +
                    "  if (window[" + JSONObject.quote(injectFlag) + "]) return;\n" +
                    "  window[" + JSONObject.quote(injectFlag) + "] = true;\n" +
                    "  try {\n" +
                    "    (function(chrome){\n" +
                    contentCode + "\n" +
                    "    })(window.__ocRt || window.chrome);\n" +
                    "  } catch (e) {\n" +
                    "    if (window.OceanBridge) window.OceanBridge.pushStatus('Script err: ' + (e.message || e));\n" +
                    "  }\n" +
                    "})();";
            evalScript(webView, wrappedContent);
        }

        // 5. URL router for Classic / Beta modes
        if (!isDirect && url != null) {
            String action = actionFromUrl(url);
            if (action != null) {
                String routeJs =
                        "setTimeout(function(){" +
                        "  if (typeof window.__oceanDispatchMessage === 'function') {" +
                        "    window.__oceanDispatchMessage({ id: 'irctc', sender: 'android', beta: " + isBeta + ", msg: { type: " + JSONObject.quote(action) + ", data: null } });" +
                        "  }" +
                        "}, 800);";
                evalScript(webView, routeJs);
            }
        }
    }

    private String actionFromUrl(String url) {
        if (url.contains("booking-confirm")) return "showPnrAnimation";
        if (url.contains("booking/train-list")) return "selectJourney";
        if (url.contains("booking/psgninput")) return "fillPassengerDetails";
        if (url.contains("booking/reviewBooking")) return "reviewBooking";
        if (url.contains("payment/bkgPaymentOptions")) return "bkgPaymentOptions";
        return null;
    }

    public String readAssetText(String assetPath) {
        StringBuilder sb = new StringBuilder();
        try (InputStream is = getAssets().open(assetPath);
             BufferedReader reader = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8))) {
            String line;
            while ((line = reader.readLine()) != null) {
                sb.append(line).append('\n');
            }
        } catch (IOException e) {
            return null;
        }
        return sb.toString();
    }
}
