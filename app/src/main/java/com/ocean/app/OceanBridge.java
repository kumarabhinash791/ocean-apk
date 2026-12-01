package com.ocean.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.webkit.JavascriptInterface;

public class OceanBridge {

    public interface Callbacks {
        void onStartRun(String runJson);
        void onRunDirectHost(String directJson);
        void onHostResult(String reqId, boolean ok, String resultJson, String errMsg);
        void onStatus(String message);
        void onQrShow(String base64Qr);
        void onQrHide();
        void onCloseApp();
    }

    private final SharedPreferences prefs;
    private final Callbacks callbacks;

    public OceanBridge(Context context, Callbacks callbacks) {
        this.prefs = context.getSharedPreferences("ocean_store_v1", Context.MODE_PRIVATE);
        this.callbacks = callbacks;
    }

    @JavascriptInterface
    public String getCollection(String kind) {
        return prefs.getString("col_" + kind, "[]");
    }

    @JavascriptInterface
    public void saveCollection(String kind, String jsonArrayStr) {
        prefs.edit().putString("col_" + kind, jsonArrayStr != null ? jsonArrayStr : "[]").apply();
    }

    @JavascriptInterface
    public String getUiState() {
        return prefs.getString("ui_state", "{}");
    }

    @JavascriptInterface
    public void setUiState(String jsonObjStr) {
        prefs.edit().putString("ui_state", jsonObjStr != null ? jsonObjStr : "{}").apply();
    }

    @JavascriptInterface
    public void startRun(String runJson) {
        if (callbacks != null) callbacks.onStartRun(runJson);
    }

    @JavascriptInterface
    public void runDirectHost(String directJson) {
        if (callbacks != null) callbacks.onRunDirectHost(directJson);
    }

    @JavascriptInterface
    public void onHostResult(String reqId, boolean ok, String resultJson, String errMsg) {
        if (callbacks != null) callbacks.onHostResult(reqId, ok, resultJson, errMsg);
    }

    @JavascriptInterface
    public void pushStatus(String message) {
        if (callbacks != null) callbacks.onStatus(message);
    }

    @JavascriptInterface
    public void showQr(String base64Qr) {
        if (callbacks != null) callbacks.onQrShow(base64Qr);
    }

    @JavascriptInterface
    public void hideQr() {
        if (callbacks != null) callbacks.onQrHide();
    }

    @JavascriptInterface
    public void quitApp() {
        if (callbacks != null) callbacks.onCloseApp();
    }
}
