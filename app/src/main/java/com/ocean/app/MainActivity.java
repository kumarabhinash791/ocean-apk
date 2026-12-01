package com.ocean.app; // Apna package name yahan rakhein

import android.os.Bundle;
import android.webkit.CookieManager;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.appcompat.app.AppCompatActivity;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;

public class MainActivity extends AppCompatActivity {
    private WebView wvTarget;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // setContentView(R.layout.activity_main); // Apna layout ID use karein

        // wvTarget ko apne layout view se bind karein, e.g.:
        // wvTarget = findViewById(R.id.wvTarget);
        if (wvTarget != null) {
            setupBridgeWebView(wvTarget);
        }
    }

    public void setupBridgeWebView(WebView targetWebView) {
        if (targetWebView == null) return;
        this.wvTarget = targetWebView;

        CookieManager cookieManager = CookieManager.getInstance();
        cookieManager.setAcceptCookie(true);
        cookieManager.setAcceptThirdPartyCookies(targetWebView, true);

        WebSettings settings = targetWebView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);

        targetWebView.addJavascriptInterface(new OceanBridge(this, targetWebView), "OceanBridge");

        targetWebView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                injectirctcNetwork(view);
            }
        });
    }

    public void injectirctcNetwork(WebView targetWebView) {
        if (targetWebView == null) return;
        String jsCode = readAssetText("irctc-network.js");
        if (jsCode == null || jsCode.trim().isEmpty()) return;

        String guardedScript =
                "(function(){" +
                "  if (window.__irctc_NETWORK_LOADED__) return 'already_loaded';" +
                "  " + jsCode + "\n" +
                "  window.__irctc_NETWORK_LOADED__ = true;" +
                "  return 'loaded';" +
                "})();";

        targetWebView.post(() -> targetWebView.evaluateJavascript(guardedScript, null));
    }

    private String readAssetText(String assetPath) {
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
