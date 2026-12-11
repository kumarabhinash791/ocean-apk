package com.ocean.app;

import android.app.Application;
import android.content.Context;
import android.util.Log;

import androidx.annotation.NonNull;

import org.mozilla.geckoview.GeckoRuntime;
import org.mozilla.geckoview.GeckoRuntimeSettings;

public class OceanApp extends Application {
    private static final String TAG = "OCEAN_APP";
    private static GeckoRuntime sRuntime;
    public static volatile String sInitError = null;

    @Override
    public void onCreate() {
        super.onCreate();
        // Child process mein GeckoRuntime.create() call na ho isliye yahan blank rakha hai
    }

    public static synchronized GeckoRuntime getGeckoRuntime(@NonNull Context context) {
        if (sRuntime == null && sInitError == null) {
            try {
                Context appCtx = context.getApplicationContext();
                GeckoRuntimeSettings settings = new GeckoRuntimeSettings.Builder()
                        .javaScriptEnabled(true)
                        .remoteDebuggingEnabled(false)
                        .build();
                sRuntime = GeckoRuntime.create(appCtx, settings);
                Log.i(TAG, "GeckoRuntime initialized");
            } catch (Throwable t) {
                sInitError = t.getClass().getSimpleName() + ": "
                        + (t.getMessage() != null ? t.getMessage() : "unknown");
                Log.e(TAG, "GeckoRuntime.create failed", t);
            }
        }
        return sRuntime;
    }
}
