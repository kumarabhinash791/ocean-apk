package com.ocean.app; // Apne build.gradle namespace ke saath match karein[span_128](start_span)[span_128](end_span)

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
                       TextView tvStatus, LinearLayout qrOverlay, ImageView ivQr) {[span_129](start_span)[span_129](end_span)
        this.activity = activity;[span_130](start_span)[span_130](end_span)
        this.wvUi = wvUi;[span_131](start_span)[span_131](end_span)
        this.wvTarget = wvTarget;[span_132](start_span)[span_132](end_span)
        this.wvHost = wvHost;[span_133](start_span)[span_133](end_span)
        this.tvStatus = tvStatus;[span_134](start_span)[span_134](end_span)
        this.qrOverlay = qrOverlay;[span_135](start_span)[span_135](end_span)
        this.ivQr = ivQr;[span_136](start_span)[span_136](end_span)
        this.prefs = activity.getSharedPreferences("ocean_store", Context.MODE_PRIVATE);[span_137](start_span)[span_137](end_span)
    }

    @JavascriptInterface
    public String getCollection(String kind) {[span_138](start_span)[span_138](end_span)
        return prefs.getString("col_" + kind, "[]");[span_139](start_span)[span_139](end_span)
    }

    @JavascriptInterface
    public void saveCollection(String kind, String jsonArray) {[span_140](start_span)[span_140](end_span)
        prefs.edit().putString("col_" + kind, jsonArray != null ? jsonArray : "[]").apply();[span_141](start_span)[span_141](end_span)
    }

    @JavascriptInterface
    public String getUiState() {[span_142](start_span)[span_142](end_span)
        return prefs.getString("ui_state", "{}");[span_143](start_span)[span_143](end_span)
    }

    @JavascriptInterface
    public void setUiState(String jsonState) {[span_144](start_span)[span_144](end_span)
        prefs.edit().putString("ui_state", jsonState != null ? jsonState : "{}").apply();[span_145](start_span)[span_145](end_span)
    }

    @JavascriptInterface
    public void pushStatus(final String text) {[span_146](start_span)[span_146](end_span)
        activity.runOnUiThread(() -> {[span_147](start_span)[span_147](end_span)
            if (tvStatus == null || text == null) return;
            String clean = text.trim();
            if (clean.isEmpty()) return;
            if (finalStatusLocked && clean.startsWith("SCRIPT END")) {
                return;
            }
            if (clean.startsWith("BOOKED") || clean.startsWith("SUCCESS!") || clean.contains("510/Client IP")) {
                finalStatusLocked = true;
            }
            tvStatus.setText(clean);[span_148](start_span)[span_148](end_span)
        });
    }

    @JavascriptInterface
    public void showQr(final String base64OrDataUrl) {[span_149](start_span)[span_149](end_span)
        activity.runOnUiThread(() -> {[span_150](start_span)[span_150](end_span)
            try {[span_151](start_span)[span_151](end_span)
                if (qrOverlay == null || ivQr == null || base64OrDataUrl == null) return;[span_152](start_span)[span_152](end_span)
                String clean = base64OrDataUrl.contains(",")[span_153](start_span)[span_153](end_span)
                        ? base64OrDataUrl.substring(base64OrDataUrl.indexOf(',') + 1)[span_154](start_span)[span_154](end_span)
                        : base64OrDataUrl;[span_155](start_span)[span_155](end_span)
                byte[] bytes = Base64.decode(clean, Base64.DEFAULT);[span_156](start_span)[span_156](end_span)
                Bitmap bmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.length);[span_157](start_span)[span_157](end_span)
                if (bmp != null) {[span_158](start_span)[span_158](end_span)
                    ivQr.setImageBitmap(bmp);[span_159](start_span)[span_159](end_span)
                    qrOverlay.setVisibility(View.VISIBLE);[span_160](start_span)[span_160](end_span)
                }
            } catch (Exception ignored) {}[span_161](start_span)[span_161](end_span)
        });
    }

    @JavascriptInterface
    public void hideQr() {[span_162](start_span)[span_162](end_span)
        activity.runOnUiThread(() -> {[span_163](start_span)[span_163](end_span)
            if (qrOverlay != null) qrOverlay.setVisibility(View.GONE);[span_164](start_span)[span_164](end_span)
        });
    }

    @JavascriptInterface
    public void startRun(final String runJson) {[span_165](start_span)[span_165](end_span)
        activity.runOnUiThread(() -> {[span_166](start_span)[span_166](end_span)
            try {[span_167](start_span)[span_167](end_span)
                finalStatusLocked = false;
                JSONObject cfg = new JSONObject(runJson);[span_168](start_span)[span_168](end_span)
                String mode = cfg.optString("mode", "direct");[span_169](start_span)[span_169](end_span)
                String startUrl = cfg.optString("startUrl", "https://www.irctc.co.in/nget/train-search");[span_170](start_span)[span_170](end_span)
                if (startUrl.startsWith("http://")) {
                    startUrl = "https://" + startUrl.substring("http://".length());
                }
                String storageJson = cfg.optString("storageJson", "{}");[span_171](start_span)[span_171](end_span)
                prefs.edit()[span_172](start_span)[span_172](end_span)
                        .putString("active_run_mode", mode)[span_173](start_span)[span_173](end_span)
                        .putString("active_run_storage", storageJson)[span_174](start_span)[span_174](end_span)
                        .apply();[span_175](start_span)[span_175](end_span)

                if (tvStatus != null) tvStatus.setText("Loading " + mode + "...");[span_176](start_span)[span_176](end_span)
                if (wvUi != null) wvUi.setVisibility(View.GONE);[span_177](start_span)[span_177](end_span)
                if (wvTarget != null) {[span_178](start_span)[span_178](end_span)
                    wvTarget.clearCache(true);
                    wvTarget.setVisibility(View.VISIBLE);[span_179](start_span)[span_179](end_span)
                    wvTarget.loadUrl(startUrl);[span_180](start_span)[span_180](end_span)
                }
            } catch (Exception e) {[span_181](start_span)[span_181](end_span)
                pushStatus("Start error: " + e.getMessage());[span_182](start_span)[span_182](end_span)
            }
        });
    }

    public String getActiveRunMode() {[span_183](start_span)[span_183](end_span)
        return prefs.getString("active_run_mode", "direct");[span_184](start_span)[span_184](end_span)
    }

    @JavascriptInterface
    public String getActiveRunStorage() {[span_185](start_span)[span_185](end_span)
        return prefs.getString("active_run_storage", "{}");[span_186](start_span)[span_186](end_span)
    }

    @JavascriptInterface
    public void startDirectHost(final String reqId, final String payloadJson) {[span_187](start_span)[span_187](end_span)
        activity.runOnUiThread(() -> {[span_188](start_span)[span_188](end_span)
            if (wvHost == null) {[span_189](start_span)[span_189](end_span)
                finishDirectHost(reqId, "{\"ok\":false,\"error\":\"wvHost missing\"}");[span_190](start_span)[span_190](end_span)
                return;[span_191](start_span)[span_191](end_span)
            }
            String js = "window.__runAndroidDirectHost && window.__runAndroidDirectHost([span_192](start_span)"[span_192](end_span)
                    + JSONObject.quote(reqId) + "," + payloadJson + ");";[span_193](start_span)[span_193](end_span)
            wvHost.evaluateJavascript(js, null);[span_194](start_span)[span_194](end_span)
        });
    }

    @JavascriptInterface
    public void finishDirectHost(final String reqId, final String resultJson) {[span_195](start_span)[span_195](end_span)
        activity.runOnUiThread(() -> {[span_196](start_span)[span_196](end_span)
            if (wvTarget == null) return;[span_197](start_span)[span_197](end_span)
            String js = "window.__onDirectHostDone && window.__onDirectHostDone([span_198](start_span)"[span_198](end_span)
                    + JSONObject.quote(reqId) + "," + JSONObject.quote(resultJson) + ");";[span_199](start_span)[span_199](end_span)
            wvTarget.evaluateJavascript(js, null);[span_200](start_span)[span_200](end_span)
        });
    }

    @JavascriptInterface
    public void quitApp() {[span_201](start_span)[span_201](end_span)
        activity.runOnUiThread(activity::finish);[span_202](start_span)[span_202](end_span)
    }

    @JavascriptInterface
    public void sendBridgeRequest(final String callId, final String requestJson) {[span_203](start_span)[span_203](end_span)
        new Thread(() -> {[span_204](start_span)[span_204](end_span)
            HttpURLConnection conn = null;[span_205](start_span)[span_205](end_span)
            try {[span_206](start_span)[span_206](end_span)
                JSONObject reqObj = new JSONObject(requestJson);[span_207](start_span)[span_207](end_span)
                String targetUrl = reqObj.optString("targetUrl", "");[span_208](start_span)[span_208](end_span)
                String method = reqObj.optString("method", "POST");[span_209](start_span)[span_209](end_span)
                String payloadStr = reqObj.optString("payload", "");[span_210](start_span)[span_210](end_span)
                JSONObject headersObj = reqObj.optJSONObject("headers");[span_211](start_span)[span_211](end_span)
                JSONObject tokens = reqObj.optJSONObject("tokens");[span_212](start_span)[span_212](end_span)
                if (tokens == null) tokens = new JSONObject();[span_213](start_span)[span_213](end_span)

                String cookie = reqObj.optString("cookie", "");[span_214](start_span)[span_214](end_span)
                if (cookie.isEmpty() && !targetUrl.isEmpty()) {[span_215](start_span)[span_215](end_span)
                    String liveCookie = CookieManager.getInstance().getCookie(targetUrl);[span_216](start_span)[span_216](end_span)
                    if (liveCookie != null) cookie = liveCookie;[span_217](start_span)[span_217](end_span)
                }

                URL url = new URL(targetUrl);[span_218](start_span)[span_218](end_span)
                conn = (HttpURLConnection) url.openConnection();[span_219](start_span)[span_219](end_span)
                conn.setRequestMethod(method);[span_220](start_span)[span_220](end_span)
                conn.setConnectTimeout(12000);[span_221](start_span)[span_221](end_span)
                conn.setReadTimeout(15000);[span_222](start_span)[span_222](end_span)
                conn.setUseCaches(false);[span_223](start_span)[span_223](end_span)

                conn.setRequestProperty("Content-Type", "application/json; charset=UTF-8");[span_224](start_span)[span_224](end_span)
                conn.setRequestProperty("Accept", "application/json, text/plain, */*");[span_225](start_span)[span_225](end_span)
                conn.setRequestProperty("Origin", "https://www.irctc.co.in");[span_226](start_span)[span_226](end_span)
                conn.setRequestProperty("Accept-Language", "en-US,en;q=0.9");[span_227](start_span)[span_227](end_span)
                conn.setRequestProperty("Content-Language", "en");[span_228](start_span)[span_228](end_span)

                if (headersObj != null) {[span_229](start_span)[span_229](end_span)
                    Iterator<String> keys = headersObj.keys();[span_230](start_span)[span_230](end_span)
                    while (keys.hasNext()) {[span_231](start_span)[span_231](end_span)
                        String key = keys.next();[span_232](start_span)[span_232](end_span)
                        if (key == null || "x-requested-with".equalsIgnoreCase(key)) continue;[span_233](start_span)[span_233](end_span)
                        String val = headersObj.optString(key, "");[span_234](start_span)[span_234](end_span)
                        if (!val.isEmpty()) conn.setRequestProperty(key, val);[span_235](start_span)[span_235](end_span)
                    }
                }

                String accessToken = tokens.optString("access_token", "");[span_236](start_span)[span_236](end_span)
                String csrf = tokens.optString("csrf", "");[span_237](start_span)[span_237](end_span)
                String greq = tokens.optString("greq", "");[span_238](start_span)[span_238](end_span)
                String bmiyek = tokens.optString("bmiyek", "");[span_239](start_span)[span_239](end_span)

                if (!accessToken.isEmpty()) conn.setRequestProperty("Authorization", "Bearer " + accessToken);[span_240](start_span)[span_240](end_span)
                if (!csrf.isEmpty()) conn.setRequestProperty("spa-csrf-token", csrf);[span_241](start_span)[span_241](end_span)
                if (!greq.isEmpty()) conn.setRequestProperty("greq", greq);[span_242](start_span)[span_242](end_span)
                if (!bmiyek.isEmpty()) conn.setRequestProperty("bmiyek", bmiyek);[span_243](start_span)[span_243](end_span)
                if (!cookie.isEmpty()) conn.setRequestProperty("Cookie", cookie);[span_244](start_span)[span_244](end_span)

                if ("POST".equalsIgnoreCase(method) || "PUT".equalsIgnoreCase(method)) {[span_245](start_span)[span_245](end_span)
                    conn.setDoOutput(true);[span_246](start_span)[span_246](end_span)
                    byte[] bodyBytes = payloadStr.getBytes(StandardCharsets.UTF_8);[span_247](start_span)[span_247](end_span)
                    try (OutputStream os = conn.getOutputStream()) {[span_248](start_span)[span_248](end_span)
                        os.write(bodyBytes);[span_249](start_span)[span_249](end_span)
                    }
                }

                int statusCode = conn.getResponseCode();[span_250](start_span)[span_250](end_span)
                InputStream stream = (statusCode >= 200 && statusCode < 400)[span_251](start_span)[span_251](end_span)
                        ? conn.getInputStream()[span_252](start_span)[span_252](end_span)
                        : conn.getErrorStream();[span_253](start_span)[span_253](end_span)

                StringBuilder bodyBuilder = new StringBuilder();[span_254](start_span)[span_254](end_span)
                if (stream != null) {[span_255](start_span)[span_255](end_span)
                    try (BufferedReader reader = new BufferedReader([span_256](start_span)[span_256](end_span)
                            new InputStreamReader(stream, StandardCharsets.UTF_8))) {[span_257](start_span)[span_257](end_span)
                        String line;[span_258](start_span)[span_258](end_span)
                        while ((line = reader.readLine()) != null) {[span_259](start_span)[span_259](end_span)
                            bodyBuilder.append(line);[span_260](start_span)[span_260](end_span)
                        }
                    }
                }

                JSONObject result = new JSONObject();[span_261](start_span)[span_261](end_span)
                result.put("ok", statusCode >= 200 && statusCode < 300);[span_262](start_span)[span_262](end_span)
                result.put("status", statusCode);[span_263](start_span)[span_263](end_span)
                result.put("body", bodyBuilder.toString());[span_264](start_span)[span_264](end_span)

                deliverResult(callId, result.toString());[span_265](start_span)[span_265](end_span)
            } catch (Exception e) {[span_266](start_span)[span_266](end_span)
                try {[span_267](start_span)[span_267](end_span)
                    JSONObject err = new JSONObject();[span_268](start_span)[span_268](end_span)
                    err.put("ok", false);[span_269](start_span)[span_269](end_span)
                    err.put("status", 0);[span_270](start_span)[span_270](end_span)
                    err.put("body", "");[span_271](start_span)[span_271](end_span)
                    err.put("error", e.getMessage() != null ? e.getMessage() : "Bridge error");[span_272](start_span)[span_272](end_span)
                    deliverResult(callId, err.toString());[span_273](start_span)[span_273](end_span)
                } catch (Exception ignored) {}[span_274](start_span)[span_274](end_span)
            } finally {[span_275](start_span)[span_275](end_span)
                if (conn != null) conn.disconnect();[span_276](start_span)[span_276](end_span)
            }
        }).start();
    }

    private void deliverResult(final String callId, final String jsonResult) {[span_277](start_span)[span_277](end_span)
        final String js = "window.__onBridgeResult && window.__onBridgeResult([span_278](start_span)"[span_278](end_span)
                + JSONObject.quote(callId) + "," + JSONObject.quote(jsonResult) + ");";[span_279](start_span)[span_279](end_span)
        activity.runOnUiThread(() -> {[span_280](start_span)[span_280](end_span)
            if (wvTarget != null) wvTarget.evaluateJavascript(js, null);[span_281](start_span)[span_281](end_span)
        });
    }
}
