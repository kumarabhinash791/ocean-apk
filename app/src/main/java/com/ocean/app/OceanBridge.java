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
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Iterator;
import java.util.List;
import java.util.Map;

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
    public void showQr(final String qrData) {
        activity.runOnUiThread(() -> {
            if (qrData == null || qrData.trim().isEmpty()) {
                pushStatus("QR empty mila");
                return;
            }
            String trimmed = qrData.trim();
            pushStatus("QR Ready — Scan & Pay");

            try {
                if (qrOverlay != null && ivQr != null && !trimmed.startsWith("upi://") && !trimmed.startsWith("http")) {
                    String clean = trimmed.contains(",")
                            ? trimmed.substring(trimmed.indexOf(',') + 1)
                            : trimmed;
                    byte[] bytes = Base64.decode(clean, Base64.DEFAULT);
                    Bitmap bmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
                    if (bmp != null) {
                        ivQr.setImageBitmap(bmp);
                        qrOverlay.bringToFront();
                        qrOverlay.setVisibility(View.VISIBLE);
                    }
                }
            } catch (Exception ignored) {}

            if (wvTarget != null) {
                wvTarget.setVisibility(View.VISIBLE);
                if (wvUi != null) wvUi.setVisibility(View.GONE);

                String imgSrc;
                if (trimmed.startsWith("data:image")) {
                    imgSrc = trimmed;
                } else if (trimmed.startsWith("upi://") || trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
                    try {
                        imgSrc = "https://api.qrserver.com/v1/create-qr-code/?size=260x260&data="
                                + URLEncoder.encode(trimmed, "UTF-8");
                    } catch (Exception e) {
                        imgSrc = trimmed;
                    }
                } else {
                    imgSrc = "data:image/png;base64," + trimmed;
                }

                String js =
                        "(function(){" +
                        "  var old = document.getElementById('ocean_android_qr_box');" +
                        "  if (old) old.remove();" +
                        "  var backdrop = document.createElement('div');" +
                        "  backdrop.id = 'ocean_android_qr_box';" +
                        "  backdrop.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,0.75);display:flex;align-items:center;justify-content:center;';" +
                        "  var card = document.createElement('div');" +
                        "  card.style.cssText = 'background:#fff;padding:20px;border-radius:14px;box-shadow:0 10px 35px rgba(0,0,0,0.5);text-align:center;max-width:300px;width:88%;';" +
                        "  var title = document.createElement('div');" +
                        "  title.textContent = 'SCAN & PAY QR';" +
                        "  title.style.cssText = 'font-weight:700;color:#111;margin-bottom:12px;font-size:16px;';" +
                        "  var img = document.createElement('img');" +
                        "  img.src = " + JSONObject.quote(imgSrc) + ";" +
                        "  img.style.cssText = 'width:240px;height:240px;display:block;margin:0 auto 14px auto;border:1px solid #eee;';" +
                        "  var btn = document.createElement('button');" +
                        "  btn.textContent = 'Close QR';" +
                        "  btn.style.cssText = 'background:#e11d48;color:#fff;border:none;padding:8px 18px;border-radius:8px;font-weight:600;font-size:14px;';" +
                        "  btn.onclick = function(){ backdrop.remove(); };" +
                        "  card.appendChild(title); card.appendChild(img); card.appendChild(btn);" +
                        "  backdrop.appendChild(card);" +
                        "  document.body.appendChild(backdrop);" +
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
    public String getStationsJson() {
        String[] candidates = new String[]{
                "ui/stationlist.json",
                "ui/StationsList.json",
                "ui/stationsList.json",
                "stationlist.json",
                "StationsList.json",
                "stationsList.json"
        };
        for (String path : candidates) {
            String txt = activity.readAssetText(path);
            if (txt != null && txt.trim().startsWith("[")) {
                return txt;
            }
        }
        return "[]";
    }
    @JavascriptInterface
    @JavascriptInterface
    public String fetchAvailabilityJson(final String requestJson) {
        HttpURLConnection conn = null;
        try {
            JSONObject req = new JSONObject(requestJson);
            String step = req.optString("step", "captcha");
            CookieManager cm = CookieManager.getInstance();
            cm.setAcceptCookie(true);

            if ("get".equals(step)) {
                String urlStr = req.optString("url", "");
                conn = (HttpURLConnection) new URL(urlStr).openConnection();
                conn.setRequestMethod("GET");
                conn.setConnectTimeout(12000);
                conn.setReadTimeout(15000);
                conn.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36");
                conn.setRequestProperty("Accept", "*/*");
                conn.setRequestProperty("Referer", "https://erail.in/");
                conn.setRequestProperty("X-Requested-With", "XMLHttpRequest");

                int code = conn.getResponseCode();
                InputStream is = (code >= 200 && code < 400) ? conn.getInputStream() : conn.getErrorStream();
                StringBuilder sb = new StringBuilder();
                if (is != null) {
                    try (BufferedReader br = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8))) {
                        String line;
                        while ((line = br.readLine()) != null) sb.append(line);
                    }
                }
                JSONObject out = new JSONObject();
                out.put("ok", code >= 200 && code < 300);
                out.put("status", code);
                out.put("body", sb.toString());
                return out.toString();
            }
                        if ("getBase64".equals(step)) {
                String urlStr = req.optString("url", "");
                conn = (HttpURLConnection) new URL(urlStr).openConnection();
                conn.setRequestMethod("GET");
                conn.setConnectTimeout(15000);
                conn.setReadTimeout(25000);
                conn.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36");

                int code = conn.getResponseCode();
                if (code < 200 || code >= 300) {
                    return "{\"ok\":false,\"error\":\"HTTP " + code + "\"}";
                }
                InputStream is = conn.getInputStream();
                byte[] buf = new byte[8192];
                ByteArrayOutputStream bos = new ByteArrayOutputStream();
                int n;
                while ((n = is.read(buf)) != -1) bos.write(buf, 0, n);
                String b64 = Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP);

                JSONObject out = new JSONObject();
                out.put("ok", true);
                out.put("base64", b64);
                return out.toString();
            }
            if ("captcha".equals(step)) {
                String homeUrl = "https://www.indianrail.gov.in/enquiry/StaticPages/StaticEnquiry.jsp?lang=en";
                conn = (HttpURLConnection) new URL(homeUrl).openConnection();
                conn.setRequestMethod("GET");
                conn.setConnectTimeout(12000);
                conn.setReadTimeout(15000);
                conn.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36");
                String c0 = cm.getCookie(homeUrl);
                if (c0 != null && !c0.isEmpty()) conn.setRequestProperty("Cookie", c0);
                conn.getResponseCode();
                saveResponseCookies(conn, homeUrl, "https://www.indianrail.gov.in/enquiry/");
                conn.disconnect();

                String capUrl = "https://www.indianrail.gov.in/enquiry/captchaDraw.png?" + System.currentTimeMillis();
                conn = (HttpURLConnection) new URL(capUrl).openConnection();
                conn.setRequestMethod("GET");
                conn.setConnectTimeout(12000);
                conn.setReadTimeout(15000);
                conn.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36");
                conn.setRequestProperty("Referer", homeUrl);
                String c1 = cm.getCookie(capUrl);
                if (c1 != null && !c1.isEmpty()) conn.setRequestProperty("Cookie", c1);

                int code = conn.getResponseCode();
                saveResponseCookies(conn, capUrl, "https://www.indianrail.gov.in/enquiry/");
                if (code != 200) {
                    return "{\"ok\":false,\"error\":\"Captcha HTTP " + code + "\"}";
                }
                InputStream is = conn.getInputStream();
                byte[] buf = new byte[8192];
                java.io.ByteArrayOutputStream bos = new java.io.ByteArrayOutputStream();
                int n;
                while ((n = is.read(buf)) != -1) bos.write(buf, 0, n);
                String b64 = Base64.encodeToString(bos.toByteArray(), Base64.NO_WRAP);
                JSONObject out = new JSONObject();
                out.put("ok", true);
                out.put("captchaBase64", b64);
                return out.toString();
            }

            String apiUrl = "https://www.indianrail.gov.in/enquiry/CommonCaptcha?"
                    + "inputCaptcha=" + URLEncoder.encode(req.optString("captcha", ""), "UTF-8")
                    + "&inputPage=TBIS_CALL_FOR_FARE"
                    + "&trainNo=" + URLEncoder.encode(req.optString("trainNo", ""), "UTF-8")
                    + "&dt=" + URLEncoder.encode(req.optString("dt", ""), "UTF-8")
                    + "&sourceStation=" + URLEncoder.encode(req.optString("sourceStation", ""), "UTF-8")
                    + "&destinationStation=" + URLEncoder.encode(req.optString("destinationStation", ""), "UTF-8")
                    + "&classc=" + URLEncoder.encode(req.optString("classc", ""), "UTF-8")
                    + "&quota=" + URLEncoder.encode(req.optString("quota", "TQ"), "UTF-8")
                    + "&traintype=" + URLEncoder.encode(req.optString("traintype", "EXP"), "UTF-8")
                    + "&language=en&_=" + System.currentTimeMillis();

            conn = (HttpURLConnection) new URL(apiUrl).openConnection();
            conn.setRequestMethod("GET");
            conn.setConnectTimeout(12000);
            conn.setReadTimeout(15000);
            conn.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36");
            conn.setRequestProperty("Referer", "https://www.indianrail.gov.in/enquiry/StaticPages/StaticEnquiry.jsp?lang=en");
            conn.setRequestProperty("X-Requested-With", "XMLHttpRequest");
            String c2 = cm.getCookie(apiUrl);
            if (c2 != null && !c2.isEmpty()) conn.setRequestProperty("Cookie", c2);

            int code = conn.getResponseCode();
            saveResponseCookies(conn, apiUrl, null);
            InputStream is = (code >= 200 && code < 400) ? conn.getInputStream() : conn.getErrorStream();
            StringBuilder sb = new StringBuilder();
            if (is != null) {
                try (BufferedReader br = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8))) {
                    String line;
                    while ((line = br.readLine()) != null) sb.append(line);
                }
            }
            JSONObject out = new JSONObject();
            out.put("ok", code >= 200 && code < 300);
            out.put("status", code);
            out.put("body", sb.toString());
            return out.toString();
        } catch (Exception e) {
            try {
                JSONObject err = new JSONObject();
                err.put("ok", false);
                err.put("error", e.getMessage() != null ? e.getMessage() : "Availability bridge failed");
                return err.toString();
            } catch (Exception ignored) {
                return "{\"ok\":false,\"error\":\"Bridge error\"}";
            }
        } finally {
            if (conn != null) conn.disconnect();
        }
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
    public void sendHostFetch(final String callId, final String requestJson) {
        new Thread(() -> {
            HttpURLConnection conn = null;
            try {
                JSONObject req = new JSONObject(requestJson);
                String urlStr = req.optString("url", "");
                String method = req.optString("method", "GET");
                String bodyStr = req.optString("body", "");
                String redirectMode = req.optString("redirect", "follow");
                JSONObject hdrs = req.optJSONObject("headers");

                boolean manualRedirect = "manual".equalsIgnoreCase(redirectMode);
                URL url = new URL(urlStr);
                conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod(method);
                conn.setConnectTimeout(15000);
                conn.setReadTimeout(20000);
                conn.setUseCaches(false);
                conn.setInstanceFollowRedirects(false);

                String liveCookie = CookieManager.getInstance().getCookie(urlStr);
                if (liveCookie != null && !liveCookie.isEmpty()) {
                    conn.setRequestProperty("Cookie", liveCookie);
                }

                if (hdrs != null) {
                    Iterator<String> keys = hdrs.keys();
                    while (keys.hasNext()) {
                        String k = keys.next();
                        if (k == null || "cookie".equalsIgnoreCase(k) || "host".equalsIgnoreCase(k)) continue;
                        String v = hdrs.optString(k, "");
                        if (!v.isEmpty()) conn.setRequestProperty(k, v);
                    }
                }

                if (("POST".equalsIgnoreCase(method) || "PUT".equalsIgnoreCase(method)) && !bodyStr.isEmpty()) {
                    conn.setDoOutput(true);
                    byte[] outBytes = bodyStr.getBytes(StandardCharsets.UTF_8);
                    try (OutputStream os = conn.getOutputStream()) {
                        os.write(outBytes);
                    }
                }

                int code = conn.getResponseCode();
                saveResponseCookies(conn, urlStr, null);

                int hops = 0;
                while (!manualRedirect && (code == 301 || code == 302 || code == 303 || code == 307 || code == 308) && hops < 5) {
                    String loc = conn.getHeaderField("Location");
                    if (loc == null || loc.isEmpty()) break;
                    URL nextUrl = new URL(conn.getURL(), loc);
                    saveResponseCookies(conn, conn.getURL().toString(), nextUrl.toString());
                    conn.disconnect();
                    conn = (HttpURLConnection) nextUrl.openConnection();
                    conn.setRequestMethod("GET");
                    conn.setConnectTimeout(15000);
                    conn.setReadTimeout(20000);
                    conn.setInstanceFollowRedirects(false);
                    String c2 = CookieManager.getInstance().getCookie(nextUrl.toString());
                    if (c2 != null && !c2.isEmpty()) conn.setRequestProperty("Cookie", c2);
                    code = conn.getResponseCode();
                    saveResponseCookies(conn, nextUrl.toString(), null);
                    hops++;
                }

                InputStream is = (code >= 200 && code < 400) ? conn.getInputStream() : conn.getErrorStream();
                StringBuilder sb = new StringBuilder();
                if (is != null) {
                    try (BufferedReader br = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8))) {
                        String line;
                        while ((line = br.readLine()) != null) sb.append(line).append('\n');
                    }
                }

                JSONObject outHeaders = new JSONObject();
                for (int i = 1; ; i++) {
                    String hk = conn.getHeaderFieldKey(i);
                    String hv = conn.getHeaderField(i);
                    if (hk == null && hv == null) break;
                    if (hk != null && hv != null) outHeaders.put(hk.toLowerCase(), hv);
                }

                boolean isOpaque = manualRedirect && (code >= 300 && code < 400);
                JSONObject res = new JSONObject();
                res.put("status", code);
                res.put("opaque", isOpaque);
                res.put("finalUrl", conn.getURL() != null ? conn.getURL().toString() : urlStr);
                res.put("headers", outHeaders);
                res.put("body", sb.toString());

                final String js = "window.__onHostFetchDone && window.__onHostFetchDone("
                        + JSONObject.quote(callId) + "," + JSONObject.quote(res.toString()) + ");";
                activity.runOnUiThread(() -> {
                    if (wvHost != null) wvHost.evaluateJavascript(js, null);
                });
            } catch (Exception e) {
                try {
                    JSONObject err = new JSONObject();
                    err.put("status", 0);
                    err.put("error", e.getMessage() != null ? e.getMessage() : "Host fetch failed");
                    final String js = "window.__onHostFetchDone && window.__onHostFetchDone("
                            + JSONObject.quote(callId) + "," + JSONObject.quote(err.toString()) + ");";
                    activity.runOnUiThread(() -> {
                        if (wvHost != null) wvHost.evaluateJavascript(js, null);
                    });
                } catch (Exception ignored) {}
            } finally {
                if (conn != null) conn.disconnect();
            }
        }).start();
    }

    private void saveResponseCookies(HttpURLConnection conn, String primaryUrl, String secondaryUrl) {
        Map<String, List<String>> headerFields = conn.getHeaderFields();
        if (headerFields == null) return;
        boolean updated = false;
        for (Map.Entry<String, List<String>> entry : headerFields.entrySet()) {
            if (entry.getKey() != null && "Set-Cookie".equalsIgnoreCase(entry.getKey()) && entry.getValue() != null) {
                for (String sc : entry.getValue()) {
                    if (sc != null && !sc.isEmpty()) {
                        if (primaryUrl != null) CookieManager.getInstance().setCookie(primaryUrl, sc);
                        if (secondaryUrl != null) CookieManager.getInstance().setCookie(secondaryUrl, sc);
                        updated = true;
                    }
                }
            }
        }
        if (updated) {
            try {
                CookieManager.getInstance().flush();
            } catch (Exception ignored) {}
        }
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
