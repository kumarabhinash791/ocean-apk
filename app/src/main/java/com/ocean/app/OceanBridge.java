package com.ocean.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.util.Base64;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Iterator;

public class OceanBridge {
    private final MainActivity activity;
    private final WebView wvUi;
    private final WebView wvTarget;
    private final WebView wvHost;
    private final TextView tvStatus;
    private final LinearLayout qrOverlay;
    private final ImageView ivQr;
    private final SharedPreferences prefs;
    private boolean finalStatusLocked = false;

    public OceanBridge(MainActivity activity, WebView wvUi, WebView wvTarget, WebView wvHost,
                       TextView tvStatus, LinearLayout qrOverlay, ImageView ivQr) {
        this.activity = activity;
        this.wvUi = wvUi;
        this.wvTarget = wvTarget;
        this.wvHost = wvHost;
        this.tvStatus = tvStatus;
        this.qrOverlay = qrOverlay;
        this.ivQr = ivQr;
        this.prefs = activity.getSharedPreferences("ocean_store", Context.MODE_PRIVATE);
    }

    @JavascriptInterface
    public String getCollection(String kind) {
        return prefs.getString("col_" + kind, "[]");
    }

    @JavascriptInterface
    public void saveCollection(String kind, String jsonArray) {
        prefs.edit().putString("col_" + kind, jsonArray != null ? jsonArray : "[]").apply();
    }

    @JavascriptInterface
    public String getUiState() {
        return prefs.getString("ui_state", "{}");
    }

    @JavascriptInterface
    public void setUiState(String jsonState) {
        prefs.edit().putString("ui_state", jsonState != null ? jsonState : "{}").apply();
    }

    @JavascriptInterface
    public void pushStatus(final String text) {
        activity.runOnUiThread(() -> {
            if (tvStatus == null || text == null) return;
            String clean = text.trim();
            if (clean.isEmpty()) return;
            if (finalStatusLocked && clean.startsWith("SCRIPT END")) {
                return;
            }
            if (clean.startsWith("BOOKED") || clean.startsWith("SUCCESS!") || clean.contains("510/Client IP")) {
                finalStatusLocked = true;
            }
            tvStatus.setText(clean);
        });
    }

    @JavascriptInterface
    public void showQr(final String base64OrDataUrl) {
        activity.runOnUiThread(() -> {
            if (base64OrDataUrl == null || base64OrDataUrl.trim().isEmpty()) return;
            boolean nativeShown = false;
            try {
                if (qrOverlay != null && ivQr != null) {
                    String clean = base64OrDataUrl.contains(",")
                            ? base64OrDataUrl.substring(base64OrDataUrl.indexOf(',') + 1)
                            : base64OrDataUrl;
                    byte[] bytes = Base64.decode(clean, Base64.DEFAULT);
                    Bitmap bmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
                    if (bmp != null) {
                        ivQr.setImageBitmap(bmp);
                        qrOverlay.bringToFront();
                        qrOverlay.setVisibility(View.VISIBLE);
                        nativeShown = true;
                    }
                }
            } catch (Exception ignored) {}

            // Fallback in-page overlay on wvTarget so QR is always visible
            if (!nativeShown && wvTarget != null) {
                String src = base64OrDataUrl.startsWith("data:")
                        ? base64OrDataUrl
                        : "data:image/png;base64," + base64OrDataUrl;
                String js =
                        "(function(){" +
                        "  var old = document.getElementById('ocean_android_qr_box');" +
                        "  if (old) old.remove();" +
                        "  var box = document.createElement('div');" +
                        "  box.id = 'ocean_android_qr_box';" +
                        "  box.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);z-index:2147483647;background:#fff;padding:18px;border-radius:12px;box-shadow:0 8px 30px rgba(0,0,0,0.45);text-align:center;';" +
                        "  var title = document.createElement('div');" +
                        "  title.textContent = 'SCAN & PAY QR';" +
                        "  title.style.cssText = 'font-weight:bold;color:#111;margin-bottom:10px;font-size:16px;';" +
                        "  var img = document.createElement('img');" +
                        "  img.src = " + JSONObject.quote(src) + ";" +
                        "  img.style.cssText = 'width:240px;height:240px;display:block;margin:0 auto;';" +
                        "  box.appendChild(title); box.appendChild(img);" +
                        "  document.body.appendChild(box);" +
                        "})();";
                wvTarget.evaluateJavascript(js, null);
            }
        });
    }

    @JavascriptInterface
    public void hideQr() {
        activity.runOnUiThread(() -> {
            if (qrOverlay != null) qrOverlay.setVisibility(View.GONE);
            if (wvTarget != null) {
                wvTarget.evaluateJavascript(
                        "var b=document.getElementById('ocean_android_qr_box');if(b)b.remove();",
                        null
                );
            }
        });
    }

    @JavascriptInterface
    public void startRun(final String runJson) {
        activity.runOnUiThread(() -> {
            try {
                finalStatusLocked = false;
                JSONObject cfg = new JSONObject(runJson);
                String mode = cfg.optString("mode", "direct");
                String startUrl = cfg.optString("startUrl", "https://www.irctc.co.in/nget/train-search");
                if (startUrl.startsWith("http://")) {
                    startUrl = "https://" + startUrl.substring("http://".length());
                }
                String storageJson = cfg.optString("storageJson", "{}");
                prefs.edit()
                        .putString("active_run_mode", mode)
                        .putString("active_run_storage", storageJson)
                        .apply();

                if (tvStatus != null) tvStatus.setText("Loading " + mode + "...");
                if (wvUi != null) wvUi.setVisibility(View.GONE);
                if (wvTarget != null) {
                    wvTarget.clearCache(true);
                    wvTarget.setVisibility(View.VISIBLE);
                    wvTarget.loadUrl(startUrl);
                }
            } catch (Exception e) {
                pushStatus("Start error: " + e.getMessage());
            }
        });
    }

    public String getActiveRunMode() {
        return prefs.getString("active_run_mode", "direct");
    }

    @JavascriptInterface
    public String getActiveRunStorage() {
        return prefs.getString("active_run_storage", "{}");
    }

    @JavascriptInterface
    public void startDirectHost(final String reqId, final String payloadJson) {
        activity.runOnUiThread(() -> {
            if (wvHost == null) {
                pushStatus("Direct Host WebView missing");
                finishDirectHost(reqId, "{\"ok\":false,\"error\":\"wvHost missing\"}");
                return;
            }
            String js =
                    "(function(){" +
                    "  if (typeof window.__runAndroidDirectHost === 'function') {" +
                    "    window.__runAndroidDirectHost(" + JSONObject.quote(reqId) + "," + payloadJson + ");" +
                    "  } else if (window.OceanBridge) {" +
                    "    window.OceanBridge.pushStatus('Direct Host script not loaded');" +
                    "    window.OceanBridge.finishDirectHost(" + JSONObject.quote(reqId) + ", JSON.stringify({ok:false,error:'Direct Host script not loaded'}));" +
                    "  }" +
                    "})();";
            wvHost.evaluateJavascript(js, null);
        });
    }

    @JavascriptInterface
    public void finishDirectHost(final String reqId, final String resultJson) {
        activity.runOnUiThread(() -> {
            if (wvTarget == null) return;
            String js = "window.__onDirectHostDone && window.__onDirectHostDone("
                    + JSONObject.quote(reqId) + "," + JSONObject.quote(resultJson) + ");";
            wvTarget.evaluateJavascript(js, null);
        });
    }

    @JavascriptInterface
    public void quitApp() {
        activity.runOnUiThread(activity::finish);
    }

    @JavascriptInterface
    public void sendBridgeRequest(final String callId, final String requestJson) {
        new Thread(() -> {
            HttpURLConnection conn = null;
            try {
                JSONObject reqObj = new JSONObject(requestJson);
                String targetUrl = reqObj.optString("targetUrl", "");
                String method = reqObj.optString("method", "POST");
                String payloadStr = reqObj.optString("payload", "");
                JSONObject headersObj = reqObj.optJSONObject("headers");
                JSONObject tokens = reqObj.optJSONObject("tokens");
                if (tokens == null) tokens = new JSONObject();

                String cookie = reqObj.optString("cookie", "");
                if (cookie.isEmpty() && !targetUrl.isEmpty()) {
                    String liveCookie = CookieManager.getInstance().getCookie(targetUrl);
                    if (liveCookie != null) cookie = liveCookie;
                }

                URL url = new URL(targetUrl);
                conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod(method);
                conn.setConnectTimeout(12000);
                conn.setReadTimeout(15000);
                conn.setUseCaches(false);

                conn.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
                conn.setRequestProperty("Accept", "application/json, text/plain, */*");
                conn.setRequestProperty("Origin", "https://www.irctc.co.in");
                conn.setRequestProperty("Accept-Language", "en-US,en;q=0.9");
                conn.setRequestProperty("Content-Language", "en");

                if (headersObj != null) {
                    Iterator<String> keys = headersObj.keys();
                    while (keys.hasNext()) {
                        String key = keys.next();
                        if (key == null || "x-requested-with".equalsIgnoreCase(key)) continue;
                        String val = headersObj.optString(key, "");
                        if (!val.isEmpty()) conn.setRequestProperty(key, val);
                    }
                }

                String accessToken = tokens.optString("access_token", "");
                String csrf = tokens.optString("csrf", "");
                String greq = tokens.optString("greq", "");
                String bmiyek = tokens.optString("bmiyek", "");

                if (!accessToken.isEmpty()) conn.setRequestProperty("Authorization", "Bearer " + accessToken);
                if (!csrf.isEmpty()) conn.setRequestProperty("spa-csrf-token", csrf);
                if (!greq.isEmpty()) conn.setRequestProperty("greq", greq);
                if (!bmiyek.isEmpty()) conn.setRequestProperty("bmiyek", bmiyek);
                if (!cookie.isEmpty()) conn.setRequestProperty("Cookie", cookie);

                if ("POST".equalsIgnoreCase(method) || "PUT".equalsIgnoreCase(method)) {
                    conn.setDoOutput(true);
                    byte[] bodyBytes = payloadStr.getBytes(StandardCharsets.UTF_8);
                    try (OutputStream os = conn.getOutputStream()) {
                        os.write(bodyBytes);
                    }
                }

                int statusCode = conn.getResponseCode();
                InputStream stream = (statusCode >= 200 && statusCode < 400)
                        ? conn.getInputStream()
                        : conn.getErrorStream();

                StringBuilder bodyBuilder = new StringBuilder();
                if (stream != null) {
                    try (BufferedReader reader = new BufferedReader(
                            new InputStreamReader(stream, StandardCharsets.UTF_8))) {
                        String line;
                        while ((line = reader.readLine()) != null) {
                            bodyBuilder.append(line);
                        }
                    }
                }

                JSONObject result = new JSONObject();
                result.put("ok", statusCode >= 200 && statusCode < 300);
                result.put("status", statusCode);
                result.put("body", bodyBuilder.toString());

                deliverResult(callId, result.toString());
            } catch (Exception e) {
                try {
                    JSONObject err = new JSONObject();
                    err.put("ok", false);
                    err.put("status", 0);
                    err.put("body", "");
                    err.put("error", e.getMessage() != null ? e.getMessage() : "Bridge error");
                    deliverResult(callId, err.toString());
                } catch (Exception ignored) {}
            } finally {
                if (conn != null) conn.disconnect();
            }
        }).start();
    }

    private void deliverResult(final String callId, final String jsonResult) {
        final String js = "window.__onBridgeResult && window.__onBridgeResult("
                + JSONObject.quote(callId) + "," + JSONObject.quote(jsonResult) + ");";
        activity.runOnUiThread(() -> {
            if (wvTarget != null) wvTarget.evaluateJavascript(js, null);
        });
    }
}
