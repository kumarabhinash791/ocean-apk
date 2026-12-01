package com.ocean.app; // Apna package name yahan rakhein

import android.app.Activity;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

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
    private final Activity activity;
    private final WebView webView;

    public OceanBridge(Activity activity, WebView webView) {
        this.activity = activity;
        this.webView = webView;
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

                // Default irctc-network headers (x-requested-with nahi bhejna hai)
                conn.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
                conn.setRequestProperty("Accept", "application/json, text/plain, */*");
                conn.setRequestProperty("Origin", "https://www.irctc.co.in");
                conn.setRequestProperty("Referer", "https://www.irctc.co.in/nget/booking/psgninput");
                conn.setRequestProperty("Accept-Language", "en-US,en;q=0.9");
                conn.setRequestProperty("Content-Language", "en");

                if (headersObj != null) {
                    Iterator<String> keys = headersObj.keys();
                    while (keys.hasNext()) {
                        String key = keys.next();
                        if (key == null || "x-requested-with".equalsIgnoreCase(key)) continue;
                        String val = headersObj.optString(key, "");
                        if (!val.isEmpty()) {
                            conn.setRequestProperty(key, val);
                        }
                    }
                }

                String accessToken = tokens.optString("access_token", "");
                String csrf = tokens.optString("csrf", "");
                String greq = tokens.optString("greq", "");
                String bmiyek = tokens.optString("bmiyek", "");

                if (!accessToken.isEmpty()) {
                    conn.setRequestProperty("Authorization", "Bearer " + accessToken);
                }
                if (!csrf.isEmpty()) {
                    conn.setRequestProperty("spa-csrf-token", csrf);
                }
                if (!greq.isEmpty()) {
                    conn.setRequestProperty("greq", greq);
                }
                if (!bmiyek.isEmpty()) {
                    conn.setRequestProperty("bmiyek", bmiyek);
                }
                if (!cookie.isEmpty()) {
                    conn.setRequestProperty("Cookie", cookie);
                }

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
                } catch (Exception ignored) {
                }
            } finally {
                if (conn != null) conn.disconnect();
            }
        }).start();
    }

    private void deliverResult(final String callId, final String jsonResult) {
        final String js = "window.__onBridgeResult && window.__onBridgeResult("
                + JSONObject.quote(callId) + "," + JSONObject.quote(jsonResult) + ");";
        activity.runOnUiThread(() -> webView.evaluateJavascript(js, null));
    }
}
