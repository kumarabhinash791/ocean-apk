package com.ocean.app; // Apne build.gradle namespace ke saath match karein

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
        configureWebView(wvHost, bridge, false);

        wvTarget.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                injectirctcNetwork(view);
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

    private void configureWebView(WebView wv, OceanBridge bridge, boolean isLocalUi) {
        if (wv == null) return;
        CookieManager cookieManager = CookieManager.getInstance();
        cookieManager.setAcceptCookie(true);
        cookieManager.setAcceptThirdPartyCookies(wv, true);

        WebSettings settings = wv.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        if (isLocalUi) {
            settings.setAllowFileAccess(true);
            settings.setAllowFileAccessFromFileURLs(true);
            settings.setAllowUniversalAccessFromFileURLs(true);
        }

        wv.setWebChromeClient(new WebChromeClient());
        wv.addJavascriptInterface(bridge, "OceanBridge");
    }

    public void injectirctcNetwork(WebView targetWebView) {
        if (targetWebView == null) return;
        String jsCode = readAssetText("irctc-network.js");
        if (jsCode == null || jsCode.trim().isEmpty()) return;

        String guardedScript =
                "(function(){" +
                "  try {" +
                "    if (window.__irctc_NETWORK_LOADED__) return 'already_loaded';" +
                "    " + jsCode + "\n" +
                "    window.__irctc_NETWORK_LOADED__ = true;" +
                "    return 'loaded';" +
                "  } catch(e) { return 'err:' + e; }" +
                "})();";

        targetWebView.post(() -> targetWebView.evaluateJavascript(guardedScript, null));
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
