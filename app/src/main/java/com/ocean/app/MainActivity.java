package com.ocean.app; // Apne build.gradle namespace ke saath match karein[span_7](start_span)[span_7](end_span)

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
            "Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";[span_8](start_span)[span_8](end_span)

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);[span_9](start_span)[span_9](end_span)

        tvStatus = findViewById(R.id.tvStatus);[span_10](start_span)[span_10](end_span)
        wvUi = findViewById(R.id.wvUi);[span_11](start_span)[span_11](end_span)
        wvTarget = findViewById(R.id.wvTarget);[span_12](start_span)[span_12](end_span)
        wvHost = findViewById(R.id.wvHost);[span_13](start_span)[span_13](end_span)
        qrOverlay = findViewById(R.id.qrOverlay);[span_14](start_span)[span_14](end_span)
        ivQr = findViewById(R.id.ivQr);[span_15](start_span)[span_15](end_span)

        Button btnFormTab = findViewById(R.id.btnFormTab);[span_16](start_span)[span_16](end_span)
        Button btnWebTab = findViewById(R.id.btnWebTab);[span_17](start_span)[span_17](end_span)
        Button btnHideQr = findViewById(R.id.btnHideQr);[span_18](start_span)[span_18](end_span)

        OceanBridge bridge = new OceanBridge(this, wvUi, wvTarget, wvHost, tvStatus, qrOverlay, ivQr);[span_19](start_span)[span_19](end_span)

        configureWebView(wvUi, bridge, true);[span_20](start_span)[span_20](end_span)
        configureWebView(wvTarget, bridge, false);[span_21](start_span)[span_21](end_span)
        configureWebView(wvHost, bridge, true);[span_22](start_span)[span_22](end_span)

        wvHost.setWebViewClient(new WebViewClient());[span_23](start_span)[span_23](end_span)
        wvHost.loadUrl("file:///android_asset/host/direct-host.html");[span_24](start_span)[span_24](end_span)

        wvTarget.setWebViewClient(new WebViewClient() {[span_25](start_span)[span_25](end_span)
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {[span_26](start_span)[span_26](end_span)
                String u = request != null && request.getUrl() != null ? request.getUrl().toString() : "";[span_27](start_span)[span_27](end_span)
                if (u.startsWith("http://")) {[span_28](start_span)[span_28](end_span)
                    view.loadUrl("https://" + u.substring("http://".length()));[span_29](start_span)[span_29](end_span)
                    return true;[span_30](start_span)[span_30](end_span)
                }
                return false;[span_31](start_span)[span_31](end_span)
            }

            @Override
            public void onPageFinished(WebView view, String url) {[span_32](start_span)[span_32](end_span)
                super.onPageFinished(view, url);[span_33](start_span)[span_33](end_span)
                injectTargetAutomation(view, url, bridge.getActiveRunMode());[span_34](start_span)[span_34](end_span)
            }
        });

        wvUi.setWebViewClient(new WebViewClient());[span_35](start_span)[span_35](end_span)
        wvUi.loadUrl("file:///android_asset/ui/index.html");[span_36](start_span)[span_36](end_span)

        btnFormTab.setOnClickListener(v -> {[span_37](start_span)[span_37](end_span)
            wvUi.setVisibility(View.VISIBLE);[span_38](start_span)[span_38](end_span)
            wvTarget.setVisibility(View.GONE);[span_39](start_span)[span_39](end_span)
        });

        btnWebTab.setOnClickListener(v -> {[span_40](start_span)[span_40](end_span)
            wvUi.setVisibility(View.GONE);[span_41](start_span)[span_41](end_span)
            wvTarget.setVisibility(View.VISIBLE);[span_42](start_span)[span_42](end_span)
        });

        btnHideQr.setOnClickListener(v -> {[span_43](start_span)[span_43](end_span)
            if (qrOverlay != null) qrOverlay.setVisibility(View.GONE);[span_44](start_span)[span_44](end_span)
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

    private void configureWebView(WebView wv, OceanBridge bridge, boolean isLocalFile) {[span_45](start_span)[span_45](end_span)
        if (wv == null) return;[span_46](start_span)[span_46](end_span)
        CookieManager cookieManager = CookieManager.getInstance();[span_47](start_span)[span_47](end_span)
        cookieManager.setAcceptCookie(true);[span_48](start_span)[span_48](end_span)
        cookieManager.setAcceptThirdPartyCookies(wv, true);[span_49](start_span)[span_49](end_span)

        WebSettings settings = wv.getSettings();[span_50](start_span)[span_50](end_span)
        settings.setJavaScriptEnabled(true);[span_51](start_span)[span_51](end_span)
        settings.setDomStorageEnabled(true);[span_52](start_span)[span_52](end_span)
        settings.setDatabaseEnabled(true);[span_53](start_span)[span_53](end_span)
        if (isLocalFile) {[span_54](start_span)[span_54](end_span)
            settings.setAllowFileAccess(true);[span_55](start_span)[span_55](end_span)
            settings.setAllowFileAccessFromFileURLs(true);[span_56](start_span)[span_56](end_span)
            settings.setAllowUniversalAccessFromFileURLs(true);[span_57](start_span)[span_57](end_span)
        } else {[span_58](start_span)[span_58](end_span)
            settings.setUserAgentString(MOBILE_CHROME_UA);[span_59](start_span)[span_59](end_span)
        }

        wv.setWebChromeClient(new WebChromeClient());[span_60](start_span)[span_60](end_span)
        wv.addJavascriptInterface(bridge, "OceanBridge");[span_61](start_span)[span_61](end_span)
    }

    public void injectTargetAutomation(WebView webView, String url, String mode) {[span_62](start_span)[span_62](end_span)
        if (webView == null) return;[span_63](start_span)[span_63](end_span)
        boolean isDirect = "direct".equalsIgnoreCase(mode);[span_64](start_span)[span_64](end_span)
        boolean isBeta = "eticket".equalsIgnoreCase(mode) || (url != null && url.contains("/eticket"));[span_65](start_span)[span_65](end_span)

        StringBuilder bundleJs = new StringBuilder();[span_66](start_span)[span_66](end_span)
        bundleJs.append("(function(){\n");[span_67](start_span)[span_67](end_span)
        bundleJs.append("  try {\n");[span_68](start_span)[span_68](end_span)
        if (isDirect) {[span_69](start_span)[span_69](end_span)
            bundleJs.append("    window.__OCEAN_DIRECT_BOOK__ = true;\n");[span_70](start_span)[span_70](end_span)
        }

        String[] files = isDirect[span_71](start_span)[span_71](end_span)
                ? new String[]{[span_72](start_span)[span_72](end_span)
                    "irctc-network.js",[span_73](start_span)[span_73](end_span)
                    "inject/token-injector.js",[span_74](start_span)[span_74](end_span)
                    "inject/chrome-shim.js",[span_75](start_span)[span_75](end_span)
                    "inject/booking_direct.js",[span_76](start_span)[span_76](end_span)
                    "inject/ewallet_direct.js",[span_77](start_span)[span_77](end_span)
                    "inject/direct_book_boot.js",[span_78](start_span)[span_78](end_span)
                    "inject/content_script.js[span_79](start_span)"[span_79](end_span)
                }
                : isBeta[span_80](start_span)[span_80](end_span)
                ? new String[]{[span_81](start_span)[span_81](end_span)
                    "irctc-network.js",[span_82](start_span)[span_82](end_span)
                    "inject/token-injector.js",[span_83](start_span)[span_83](end_span)
                    "inject/chrome-shim.js",[span_84](start_span)[span_84](end_span)
                    "inject/content_script_beta.js[span_85](start_span)"[span_85](end_span)
                }
                : new String[]{[span_86](start_span)[span_86](end_span)
                    "irctc-network.js",[span_87](start_span)[span_87](end_span)
                    "inject/token-injector.js",[span_88](start_span)[span_88](end_span)
                    "inject/chrome-shim.js",[span_89](start_span)[span_89](end_span)
                    "inject/content_script.js[span_90](start_span)"[span_90](end_span)
                };

        for (String path : files) {[span_91](start_span)[span_91](end_span)
            String code = readAssetText(path);[span_92](start_span)[span_92](end_span)
            if (code != null && !code.trim().isEmpty()) {[span_93](start_span)[span_93](end_span)
                bundleJs.append("\n// --- ").append(path).append(" ---\n");[span_94](start_span)[span_94](end_span)
                bundleJs.append(code).append("\n");[span_95](start_span)[span_95](end_span)
            }
        }

        if (!isDirect && url != null) {[span_96](start_span)[span_96](end_span)
            String action = actionFromUrl(url);[span_97](start_span)[span_97](end_span)
            if (action != null) {[span_98](start_span)[span_98](end_span)
                bundleJs.append("    setTimeout(function(){\n");[span_99](start_span)[span_99](end_span)
                bundleJs.append("      if (typeof window.__oceanDispatchMessage === 'function') {\n");[span_100](start_span)[span_100](end_span)
                bundleJs.append("        window.__oceanDispatchMessage({ id: 'irctc', sender: 'android', beta: ")[span_101](start_span)[span_101](end_span)
                        .append(isBeta).append(", msg: { type: ").append(JSONObject.quote(action)).append(", data: null } });\n");[span_102](start_span)[span_102](end_span)
                bundleJs.append("      }\n");[span_103](start_span)[span_103](end_span)
                bundleJs.append("    }, 700);\n");[span_104](start_span)[span_104](end_span)
            }
        }

        bundleJs.append("  } catch (e) {\n");[span_105](start_span)[span_105](end_span)
        bundleJs.append("    if (window.OceanBridge) window.OceanBridge.pushStatus('Inject err: ' + (e.message || e));\n");[span_106](start_span)[span_106](end_span)
        bundleJs.append("  }\n");[span_107](start_span)[span_107](end_span)
        bundleJs.append("})();");[span_108](start_span)[span_108](end_span)

        final String finalScript = bundleJs.toString();[span_109](start_span)[span_109](end_span)
        webView.post(() -> webView.evaluateJavascript(finalScript, null));[span_110](start_span)[span_110](end_span)
    }

    private String actionFromUrl(String url) {[span_111](start_span)[span_111](end_span)
        if (url.contains("booking-confirm")) return "showPnrAnimation";[span_112](start_span)[span_112](end_span)
        if (url.contains("booking/train-list")) return "selectJourney";[span_113](start_span)[span_113](end_span)
        if (url.contains("booking/psgninput")) return "fillPassengerDetails";[span_114](start_span)[span_114](end_span)
        if (url.contains("booking/reviewBooking")) return "reviewBooking";[span_115](start_span)[span_115](end_span)
        if (url.contains("payment/bkgPaymentOptions")) return "bkgPaymentOptions";[span_116](start_span)[span_116](end_span)
        return null;[span_117](start_span)[span_117](end_span)
    }

    public String readAssetText(String assetPath) {[span_118](start_span)[span_118](end_span)
        StringBuilder sb = new StringBuilder();[span_119](start_span)[span_119](end_span)
        try (InputStream is = getAssets().open(assetPath);[span_120](start_span)[span_120](end_span)
             BufferedReader reader = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8))) {[span_121](start_span)[span_121](end_span)
            String line;[span_122](start_span)[span_122](end_span)
            while ((line = reader.readLine()) != null) {[span_123](start_span)[span_123](end_span)
                sb.append(line).append('\n');[span_124](start_span)[span_124](end_span)
            }
        } catch (IOException e) {[span_125](start_span)[span_125](end_span)
            return null;[span_126](start_span)[span_126](end_span)
        }
        return sb.toString();[span_127](start_span)[span_127](end_span)
    }
}
