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
                injectTargetAutomation(view, url, bridge.getActiveRunMode());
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

    public void injectTargetAutomation(WebView webView, String url, String mode) {
        if (webView == null) return;
        boolean isDirect = "direct".equalsIgnoreCase(mode);
        boolean isBeta = "eticket".equalsIgnoreCase(mode) || (url != null && url.contains("/eticket"));

        StringBuilder bundleJs = new StringBuilder();
        bundleJs.append("(function(){\n");
        bundleJs.append("  try {\n");
        if (isDirect) {
            bundleJs.append("    window.__OCEAN_DIRECT_BOOK__ = true;\n");
        }

        String[] files = isDirect
                ? new String[]{
                    "irctc-network.js",
                    "inject/token-injector.js",
                    "inject/chrome-shim.js",
                    "inject/booking_direct.js",
                    "inject/ewallet_direct.js",
                    "inject/direct_book_boot.js",
                    "inject/content_script.js"
                }
                : isBeta
                ? new String[]{
                    "irctc-network.js",
                    "inject/token-injector.js",
                    "inject/chrome-shim.js",
                    "inject/content_script_beta.js"
                }
                : new String[]{
                    "irctc-network.js",
                    "inject/token-injector.js",
                    "inject/chrome-shim.js",
                    "inject/content_script.js"
                };

        for (String path : files) {
            String code = readAssetText(path);
            if (code != null && !code.trim().isEmpty()) {
                bundleJs.append("\n// --- ").append(path).append(" ---\n");
                bundleJs.append(code).append("\n");
            }
        }

        if (!isDirect && url != null) {
            String action = actionFromUrl(url);
            if (action != null) {
                bundleJs.append("    setTimeout(function(){\n");
                bundleJs.append("      if (typeof window.__oceanDispatchMessage === 'function') {\n");
                bundleJs.append("        window.__oceanDispatchMessage({ id: 'irctc', sender: 'android', beta: ")
                        .append(isBeta).append(", msg: { type: ").append(JSONObject.quote(action)).append(", data: null } });\n");
                bundleJs.append("      }\n");
                bundleJs.append("    }, 700);\n");
            }
        }

        bundleJs.append("  } catch (e) {\n");
        bundleJs.append("    if (window.OceanBridge) window.OceanBridge.pushStatus('Inject err: ' + (e.message || e));\n");
        bundleJs.append("  }\n");
        bundleJs.append("})();");

        final String finalScript = bundleJs.toString();
        webView.post(() -> webView.evaluateJavascript(finalScript, null));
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
