package com.ocean.app;

import android.os.Bundle;
import android.util.Log;
import android.widget.TextView;

import androidx.annotation.Nullable;
import androidx.appcompat.app.AppCompatActivity;

import org.mozilla.geckoview.GeckoRuntime;
import org.mozilla.geckoview.GeckoSession;
import org.mozilla.geckoview.GeckoView;

public class MainActivity extends AppCompatActivity {
    private static final String TAG = "OCEAN_GECKOVIEW";
    private static final String TARGET_URL = "https://www.irctc.co.in/nget/train-search";

    private GeckoView geckoView;
    private GeckoSession session;
    private TextView tvStatus;

    @Override
    protected void onCreate(@Nullable Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);

        geckoView = findViewById(R.id.geckoView);
        tvStatus = findViewById(R.id.tvStatus);

        if (OceanApp.sInitError != null) {
            if (tvStatus != null) tvStatus.setText("Runtime ERR: " + OceanApp.sInitError);
            return;
        }

        if (tvStatus != null) tvStatus.setText("Testing plain GeckoView...");

        try {
            GeckoRuntime runtime = OceanApp.getGeckoRuntime(this);
            if (runtime == null) {
                if (tvStatus != null) tvStatus.setText("Runtime null");
                return;
            }

            session = new GeckoSession();
            session.open(runtime);

            if (geckoView != null) {
                geckoView.setSession(session);
            }

            session.loadUri(TARGET_URL);
            if (tvStatus != null) tvStatus.setText("Plain GeckoView OK");
        } catch (Throwable t) {
            Log.e(TAG, "Plain GeckoView failed", t);
            String msg = t.getClass().getSimpleName() + ": "
                    + (t.getMessage() != null ? t.getMessage() : "unknown");
            if (tvStatus != null) tvStatus.setText("ERR: " + msg);
        }
    }

    @Override
    protected void onDestroy() {
        if (session != null) {
            session.close();
            session = null;
        }
        super.onDestroy();
    }
}
