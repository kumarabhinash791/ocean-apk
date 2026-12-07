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
import androidx.webkit.WebSettingsCompat;
import androidx.webkit.WebViewFeature;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.Collections;

public class MainActivity extends AppCompatActivity {
    private WebView wvUi;
    private WebView wvTarget;
    private WebView wvHost;
    private TextView tvStatus;
    private LinearLayout qrOverlay;
    private ImageView ivQr;

    private static final long AUTOMATION_GRACE_MS = 8000L;
    private Runnable pendingInjectTask = null;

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

        initDirectHostWebView(wvHost);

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

        btnHideQr.setOnClickListener(v -> bridge.hideQr());
    }

    private String readAssetWithFallback(String name) {
        String s = readAssetText("inject/" + name);
        if (s == null || s.trim().isEmpty()) {
            s = readAssetText(name);
        }
        return s != null ? s : "";
    }

    private void initDirectHostWebView(WebView hostWebView) {
        if (hostWebView == null) return;
        hostWebView.setWebViewClient(new WebViewClient());

        StringBuilder html = new StringBuilder();
        html.append("<!DOCTYPE html><html><head><meta charset=\"utf-8\"></head><body><script>\n");

        html.append(
            "window.__hostFetchPending = new Map();\n" +
            "window.__onHostFetchDone = function(id, raw) {\n" +
            "  var res = window.__hostFetchPending.get(id);\n" +
            "  if (!res) return;\n" +
            "  window.__hostFetchPending.delete(id);\n" +
            "  try {\n" +
            "    var obj = typeof raw === 'string' ? JSON.parse(raw) : raw;\n" +
            "    if (obj.error && !obj.status) {\n" +
            "      res.reject(new TypeError(obj.error));\n" +
            "      return;\n" +
            "    }\n" +
            "    var hdrs = new Headers(obj.headers || {});\n" +
            "    var st = Number(obj.status || 0);\n" +
            "    var isOpaque = obj.opaque === true;\n" +
            "    res.resolve({\n" +
            "      ok: st >= 200 && st < 300,\n" +
            "      status: isOpaque ? 0 : st,\n" +
            "      statusText: String(st),\n" +
            "      url: obj.finalUrl || '',\n" +
            "      type: isOpaque ? 'opaqueredirect' : 'basic',\n" +
            "      headers: hdrs,\n" +
            "      text: async function() { return String(obj.body || ''); },\n" +
            "      json: async function() { return JSON.parse(obj.body || '{}'); }\n" +
            "    });\n" +
            "  } catch (e) {\n" +
            "    res.reject(e);\n" +
            "  }\n" +
            "};\n" +
            "window.fetch = function(input, init) {\n" +
            "  var url = typeof input === 'string' ? input : (input && input.url) || '';\n" +
            "  var opts = init || {};\n" +
            "  return new Promise(function(resolve, reject) {\n" +
            "    if (!window.OceanBridge || typeof window.OceanBridge.sendHostFetch !== 'function') {\n" +
            "      reject(new TypeError('OceanBridge.sendHostFetch missing'));\n" +
            "      return;\n" +
            "    }\n" +
            "    var id = 'hf_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);\n" +
            "    window.__hostFetchPending.set(id, { resolve: resolve, reject: reject });\n" +
            "    var bodyOut = '';\n" +
            "    var contentTypeOverride = '';\n" +
            "    if (typeof URLSearchParams !== 'undefined' && opts.body instanceof URLSearchParams) {\n" +
            "      bodyOut = opts.body.toString();\n" +
            "      contentTypeOverride = 'application/x-www-form-urlencoded';\n" +
            "    } else if (typeof FormData !== 'undefined' && opts.body instanceof FormData) {\n" +
            "      var parts = [];\n" +
            "      opts.body.forEach(function(v, k) {\n" +
            "        parts.push(encodeURIComponent(k) + '=' + encodeURIComponent(String(v)));\n" +
            "      });\n" +
            "      bodyOut = parts.join('&');\n" +
            "      contentTypeOverride = 'application/x-www-form-urlencoded';\n" +
            "    } else if (opts.body != null) {\n" +
            "      bodyOut = String(opts.body);\n" +
            "    }\n" +
            "    var hdrObj = {};\n" +
            "    if (opts.headers) {\n" +
            "      if (typeof Headers !== 'undefined' && opts.headers instanceof Headers) {\n" +
            "        opts.headers.forEach(function(v, k) { hdrObj[k] = v; });\n" +
            "      } else {\n" +
            "        hdrObj = Object.assign({}, opts.headers);\n" +
            "      }\n" +
            "    }\n" +
            "    if (contentTypeOverride && !hdrObj['Content-Type'] && !hdrObj['content-type']) {\n" +
            "      hdrObj['Content-Type'] = contentTypeOverride;\n" +
            "    }\n" +
            "    var packet = JSON.stringify({\n" +
            "      url: url,\n" +
            "      method: opts.method || 'GET',\n" +
            "      headers: hdrObj,\n" +
            "      body: bodyOut,\n" +
            "      redirect: opts.redirect || 'follow'\n" +
            "    });\n" +
            "    window.OceanBridge.sendHostFetch(id, packet);\n" +
            "  });\n" +
            "};\n"
        );

        html.append(readAssetWithFallback("qr_flow_filelog.js")).append("\n");
        html.append(readAssetWithFallback("phonepe_qr.js")).append("\n");
        html.append(readAssetWithFallback("paytm_qr.js")).append("\n");
        html.append(readAssetWithFallback("razorpay_upi.js")).append("\n");
        html.append(readAssetWithFallback("ipay_qr.js")).append("\n");

        html.append(
            "window.__oceanPushPanelStatus = function(msg) {\n" +
            "  if (window.OceanBridge) window.OceanBridge.pushStatus(String(msg || ''));\n" +
            "};\n" +
            "window.oceanDirectHost = {\n" +
            "  status: function(msg) { if (window.OceanBridge) window.OceanBridge.pushStatus(String(msg || '')); },\n" +
            "  showQr: function(qr) { if (window.OceanBridge) window.OceanBridge.showQr(String(qr || '')); },\n" +
            "  hideQr: function() { if (window.OceanBridge) window.OceanBridge.hideQr(); }\n" +
            "};\n" +
            "window.__runAndroidDirectHost = async function(reqId, payload) {\n" +
            "  var lastLog = '';\n" +
            "  try {\n" +
            "    var mode = String((payload && payload.mode) || 'phonepe').toLowerCase();\n" +
            "    if (window.OceanBridge) window.OceanBridge.pushStatus('Direct Host: starting ' + mode + '...');\n" +
            "    var TOK = (payload && payload.tokens) || {};\n" +
            "    var wsUser = (payload && payload.wsUser) || '';\n" +
            "    var clientTxnId = (payload && payload.clientTxnId) || '';\n" +
            "    var Engine = typeof PhonePeQRHandlerJS !== 'undefined' ? PhonePeQRHandlerJS : null;\n" +
            "    if (mode === 'paytm' && typeof PaytmQRHandlerJS !== 'undefined') Engine = PaytmQRHandlerJS;\n" +
            "    if (mode === 'razorpay' && typeof RazorpayUPIHandlerJS !== 'undefined') Engine = RazorpayUPIHandlerJS;\n" +
            "    if (mode === 'ipay' && typeof IpayQRHandlerJS !== 'undefined') Engine = IpayQRHandlerJS;\n" +
            "    if (!Engine) throw new Error(mode + ' handler missing in Direct Host');\n" +
            "    var opts = {};\n" +
            "    if (payload && payload.vpa) opts.vpa = payload.vpa;\n" +
            "    if (payload && payload.amount) opts.amount = payload.amount;\n" +
            "    var engine = new Engine(wsUser, clientTxnId, TOK, function(m) {\n" +
            "      lastLog = String(m || '');\n" +
            "      if (window.OceanBridge) window.OceanBridge.pushStatus(lastLog);\n" +
            "    }, opts);\n" +
            "    var res = await engine.start_process();\n" +
            "    if (!res || res === false) {\n" +
            "      var reason = lastLog || (mode + ' failed');\n" +
            "      if (window.OceanBridge) {\n" +
            "        window.OceanBridge.pushStatus(reason);\n" +
            "        window.OceanBridge.finishDirectHost(reqId, JSON.stringify({ ok: false, error: reason }));\n" +
            "      }\n" +
            "      return;\n" +
            "    }\n" +
            "    if (window.OceanBridge) window.OceanBridge.finishDirectHost(reqId, JSON.stringify(res));\n" +
            "  } catch (e) {\n" +
            "    var errMsg = (e && e.message) ? e.message : (lastLog || String(e));\n" +
            "    if (window.OceanBridge) {\n" +
            "      window.OceanBridge.pushStatus('Host err: ' + errMsg);\n" +
            "      window.OceanBridge.finishDirectHost(reqId, JSON.stringify({ ok: false, error: errMsg }));\n" +
            "    }\n" +
            "  }\n" +
            "};\n"
        );
        html.append("</script></body></html>");

        hostWebView.loadDataWithBaseURL(
                "https://www.wps.irctc.co.in/",
                html.toString(),
                "text/html",
                "UTF-8",
                null
        );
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
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);

        if (isLocalFile) {
            settings.setAllowFileAccess(true);
            settings.setAllowFileAccessFromFileURLs(true);
            settings.setAllowUniversalAccessFromFileURLs(true);
        } else {
            // Real WebView Chrome version rakho, sirf "; wv)" aur "Version/x.x" hatao (sec-ch-ua match rahega)
            String defaultUa = settings.getUserAgentString();
            if (defaultUa != null && !defaultUa.isEmpty()) {
                String cleanUa = defaultUa
                        .replace("; wv)", ")")
                        .replaceFirst("Version/\\d+\\.\\d+\\s+", "");
                settings.setUserAgentString(cleanUa);
            }
            // Android WebView ka X-Requested-With: com.ocean.app header band karo
            if (WebViewFeature.isFeatureSupported(WebViewFeature.REQUESTED_WITH_HEADER_ALLOW_LIST)) {
                WebSettingsCompat.setRequestedWithHeaderOriginAllowList(settings, Collections.emptySet());
            }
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

        evalScript(webView, readAssetWithFallback("token-injector.js"));
        evalScript(webView, readAssetWithFallback("chrome-shim.js"));

        if (isDirect) {
            String bookingDirect = readAssetWithFallback("booking_direct.js");
            if (bookingDirect.trim().isEmpty()) {
                if (tvStatus != null) {
                    runOnUiThread(() -> tvStatus.setText("ASSET MISSING: booking_direct.js"));
                }
                return;
            }
            String ewalletDirect = readAssetWithFallback("ewallet_direct.js");
            String directBoot = readAssetWithFallback("direct_book_boot.js");

            String directBundle =
                    "window.__OCEAN_DIRECT_BOOK__ = true;\n" +
                    "if (!window.__OCEAN_DIRECT_LOADED__) {\n" +
                    "  window.__OCEAN_DIRECT_LOADED__ = true;\n" +
                    "  (function(){\n" +
                    "    var loggedIn = Array.from(document.querySelectorAll('a.search_btn.loginText, a.loginText, a.search_btn, app-header a, label b')).some(function(el){\n" +
                    "      var t = ((el.innerText || el.textContent || '') + '').replace(/\\s+/g, ' ').trim().toUpperCase();\n" +
                    "      return t === 'LOGOUT' || t === 'LOG OUT' || /^LOGOUT\\b/.test(t);\n" +
                    "    });\n" +
                    "    if (!loggedIn) {\n" +
                    "      try { localStorage.removeItem('ir:tokens'); } catch(_) {}\n" +
                    "      window.__OCEAN_LOGIN_OK__ = false;\n" +
                    "    } else {\n" +
                    "      window.__OCEAN_LOGIN_OK__ = true;\n" +
                    "    }\n" +
                    "  })();\n" +
                    bookingDirect + "\n" +
                    "  if (typeof irctcDirectBookingJS !== 'undefined') window.irctcDirectBookingJS = irctcDirectBookingJS;\n" +
                    (!ewalletDirect.trim().isEmpty()
                            ? ewalletDirect + "\n  if (typeof EwalletDirectHandlerJS !== 'undefined') window.EwalletDirectHandlerJS = EwalletDirectHandlerJS;\n"
                            : "") +
                    directBoot + "\n" +
                    "  try {\n" +
                    "    for (var k of Object.getOwnPropertyNames(window)) {\n" +
                    "      if (k.indexOf('__ocean') === 0 || k.indexOf('__OCEAN') === 0 || k.indexOf('__oc') === 0) {\n" +
                    "        try { Object.defineProperty(window, k, { value: window[k], writable: true, configurable: true, enumerable: false }); } catch(_) {}\n" +
                    "      }\n" +
                    "    }\n" +
                    "  } catch(_) {}\n" +
                    "}\n";

            evalScript(webView, directBundle);
        }

        String contentFile = isBeta ? "content_script_beta.js" : "content_script.js";
        String contentCode = readAssetWithFallback(contentFile);
        if (!contentCode.trim().isEmpty()) {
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
