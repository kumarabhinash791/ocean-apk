package com.ocean.app; // Apne build.gradle namespace ke saath match karein[span_1](start_span)[span_1](end_span)

import android.os.Bundle;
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

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;

public class MainActivity extends AppCompatActivity {
    private WebView wvUi;
    private WebView wvTarget;
    private WebView wvHost;
    private TextView tvStatus;
    private LinearLayout qrOverlay;
    private ImageView ivQr;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main); //[span_2](start_span)[span_2](end_span)

        tvStatus = findViewById(R.id.tvStatus); //[span_3](start_span)[span_3](end_span)
        wvUi = findViewById(R.id.wvUi); //[span_4](start_span)[span_4](end_span)
        wvTarget = findViewById(R.id.wvTarget); //[span_5](start_span)[span_5](end_span)
        wvHost = findViewById(R.id.wvHost); //[span_6](start_span)[span_6](end_span)
        qrOverlay = findViewById(R.id.qrOverlay); //[span_7](start_span)[span_7](end_span)
        ivQr = findViewById(R.id.ivQr); //[span_8](start_span)[span_8](end_span)

        Button btnFormTab = findViewById(R.id.btnFormTab); //[span_9](start_span)[span_9](end_span)
        Button btnWebTab = findViewById(R.id.btnWebTab); //[span_10](start_span)[span_10](end_span)
        Button btnHideQr = findViewById(R.id.btnHideQr); //[span_11](start_span)[span_11](end_span)

        OceanBridge bridge = new OceanBridge(this, wvUi, wvTarget, wvHost, tvStatus, qrOverlay, ivQr); //[span_12](start_span)[span_12](end_span)

        configureWebView(wvUi, bridge, true); //[span_13](start_span)[span_13](end_span)
        configureWebView(wvTarget, bridge, false); //[span_14](start_span)[span_14](end_span)
        configureWebView(wvHost, bridge, false); //[span_15](start_span)[span_15](end_span)

        wvTarget.setWebViewClient(new WebViewClient() { //[span_16](start_span)[span_16](end_span)
            @Override
            public void onPageFinished(WebView view, String url) { //[span_17](start_span)[span_17](end_span)
                super.onPageFinished(view, url); //[span_18](start_span)[span_18](end_span)
                setStatusSafe("Target loaded · Running scripts...");
                injectirctcNetwork(view); //[span_19](start_span)[span_19](end_span)
                injectFolderScripts(view, "host");
                injectFolderScripts(view, "inject");
                runPageAutomationHelper(view);
            }
        });

        wvUi.setWebViewClient(new WebViewClient()); //[span_20](start_span)[span_20](end_span)
        wvUi.loadUrl("file:///android_asset/ui/index.html"); //[span_21](start_span)[span_21](end_span)

        btnFormTab.setOnClickListener(v -> { //[span_22](start_span)[span_22](end_span)
            wvUi.setVisibility(View.VISIBLE); //[span_23](start_span)[span_23](end_span)
            wvTarget.setVisibility(View.GONE); //[span_24](start_span)[span_24](end_span)
        });

        btnWebTab.setOnClickListener(v -> { //[span_25](start_span)[span_25](end_span)
            wvUi.setVisibility(View.GONE); //[span_26](start_span)[span_26](end_span)
            wvTarget.setVisibility(View.VISIBLE); //[span_27](start_span)[span_27](end_span)
        });

        btnHideQr.setOnClickListener(v -> { //[span_28](start_span)[span_28](end_span)
            if (qrOverlay != null) qrOverlay.setVisibility(View.GONE); //[span_29](start_span)[span_29](end_span)
        });
    }

    private void setStatusSafe(final String text) {
        if (tvStatus == null) return;
        runOnUiThread(() -> tvStatus.setText(text));
    }

    private void configureWebView(WebView wv, OceanBridge bridge, boolean isLocalUi) { //[span_30](start_span)[span_30](end_span)
        if (wv == null) return; //[span_31](start_span)[span_31](end_span)
        CookieManager cookieManager = CookieManager.getInstance(); //[span_32](start_span)[span_32](end_span)
        cookieManager.setAcceptCookie(true); //[span_33](start_span)[span_33](end_span)
        cookieManager.setAcceptThirdPartyCookies(wv, true); //[span_34](start_span)[span_34](end_span)

        WebSettings settings = wv.getSettings(); //[span_35](start_span)[span_35](end_span)
        settings.setJavaScriptEnabled(true); //[span_36](start_span)[span_36](end_span)
        settings.setDomStorageEnabled(true); //[span_37](start_span)[span_37](end_span)
        settings.setDatabaseEnabled(true); //[span_38](start_span)[span_38](end_span)
        if (isLocalUi) { //[span_39](start_span)[span_39](end_span)
            settings.setAllowFileAccess(true); //[span_40](start_span)[span_40](end_span)
            settings.setAllowFileAccessFromFileURLs(true); //[span_41](start_span)[span_41](end_span)
            settings.setAllowUniversalAccessFromFileURLs(true); //[span_42](start_span)[span_42](end_span)
        }

        wv.setWebChromeClient(new WebChromeClient()); //[span_43](start_span)[span_43](end_span)
        wv.addJavascriptInterface(bridge, "OceanBridge"); //[span_44](start_span)[span_44](end_span)
    }

    public void injectirctcNetwork(WebView targetWebView) { //[span_45](start_span)[span_45](end_span)
        if (targetWebView == null) return; //[span_46](start_span)[span_46](end_span)
        String jsCode = readAssetText("irctc-network.js"); //[span_47](start_span)[span_47](end_span)
        if (jsCode == null || jsCode.trim().isEmpty()) return; //[span_48](start_span)[span_48](end_span)

        String guardedScript =
                "(function(){" +
                "  try {" +
                "    if (window.__irctc_NETWORK_LOADED__) return 'already_loaded';" +
                "    " + jsCode + "\n" +
                "    window.__irctc_NETWORK_LOADED__ = true;" +
                "    return 'loaded';" +
                "  } catch(e) { return 'err:' + e; }" +
                "})();";

        targetWebView.post(() -> targetWebView.evaluateJavascript(guardedScript, null)); //[span_49](start_span)[span_49](end_span)
    }

    public void injectFolderScripts(WebView targetWebView, String folderName) {
        if (targetWebView == null || folderName == null || folderName.trim().isEmpty()) return;
        try {
            String[] files = getAssets().list(folderName);
            if (files == null || files.length == 0) return;
            Arrays.sort(files);

            for (String fileName : files) {
                if (!fileName.endsWith(".js")) continue;
                String jsCode = readAssetText(folderName + "/" + fileName);
                if (jsCode == null || jsCode.trim().isEmpty()) continue;

                String guardKey = "__OCEAN_SCRIPT_" + (folderName + "_" + fileName).replaceAll("[^a-zA-Z0-9_]", "_");
                String wrapped =
                        "(function(){" +
                        "  try {" +
                        "    if (window['" + guardKey + "']) return 'already';" +
                        "    " + jsCode + "\n" +
                        "    window['" + guardKey + "'] = true;" +
                        "    return 'ok';" +
                        "  } catch(e) { return 'err:' + e; }" +
                        "})();";

                targetWebView.post(() -> targetWebView.evaluateJavascript(wrapped, null));
            }
        } catch (IOException ignored) {}
    }

    private void runPageAutomationHelper(WebView targetWebView) {
        if (targetWebView == null) return;
        String helperJs =
                "(function(){" +
                "  try {" +
                "    const btns = Array.from(document.querySelectorAll('button, a, span, div, li'));" +
                "    const eng = btns.find(el => /^(english|en)$/i.test((el.textContent || '').trim()));" +
                "    if (eng && typeof eng.click === 'function') eng.click();" +
                "    const okBtn = btns.find(el => /^(ok|agree|accept|continue|got it|close)$/i.test((el.textContent || '').trim()));" +
                "    if (okBtn && typeof okBtn.click === 'function') okBtn.click();" +
                "    if (window.OceanBridge && typeof window.OceanBridge.pushStatus === 'function') {" +
                "      window.OceanBridge.pushStatus('Page ready · Automation active');" +
                "    }" +
                "  } catch(e) {}" +
                "})();";

        targetWebView.postDelayed(() -> targetWebView.evaluateJavascript(helperJs, null), 600);
    }

    public String readAssetText(String assetPath) { //[span_50](start_span)[span_50](end_span)
        StringBuilder sb = new StringBuilder(); //[span_51](start_span)[span_51](end_span)
        try (InputStream is = getAssets().open(assetPath); //[span_52](start_span)[span_52](end_span)
             BufferedReader reader = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8))) { //[span_53](start_span)[span_53](end_span)
            String line; //[span_54](start_span)[span_54](end_span)
            while ((line = reader.readLine()) != null) { //[span_55](start_span)[span_55](end_span)
                sb.append(line).append('\n'); //[span_56](start_span)[span_56](end_span)
            }
        } catch (IOException e) { //[span_57](start_span)[span_57](end_span)
            return null; //[span_58](start_span)[span_58](end_span)
        }
        return sb.toString(); //[span_59](start_span)[span_59](end_span)
    }
}
