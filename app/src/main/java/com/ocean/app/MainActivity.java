package com.ocean.app;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.os.Bundle;
import android.util.Base64;
import android.util.Log;
import android.view.View;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.TextView;

import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.appcompat.app.AppCompatActivity;

import org.json.JSONObject;
import org.mozilla.geckoview.GeckoResult;
import org.mozilla.geckoview.GeckoRuntime;
import org.mozilla.geckoview.GeckoSession;
import org.mozilla.geckoview.GeckoView;
import org.mozilla.geckoview.WebExtension;
import org.mozilla.geckoview.WebExtensionController;

public class MainActivity extends AppCompatActivity {
    private static final String TAG = "OCEAN_GECKOVIEW";
    private static final String TARGET_URL = "https://www.irctc.co.in/nget/train-search";
    private static final String EXT_LOCATION = "resource://android/assets/extension/";
    private static final String EXT_ID = "ocean-direct@ocean.app";
    private static final String NATIVE_PORT = "oceanNative";

    private GeckoView geckoView;
    private GeckoSession session;
    private WebExtension activeExtension;
    private String extensionBaseUrl = null;

    private TextView tvStatus;
    private Button btnFormTab;
    private Button btnWebTab;
    private LinearLayout qrOverlay;
    private ImageView ivQr;
    private Button btnHideQr;

    @Override
    protected void onCreate(@Nullable Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);

        geckoView = findViewById(R.id.geckoView);
        tvStatus = findViewById(R.id.tvStatus);
        btnFormTab = findViewById(R.id.btnFormTab);
        btnWebTab = findViewById(R.id.btnWebTab);
        qrOverlay = findViewById(R.id.qrOverlay);
        ivQr = findViewById(R.id.ivQr);
        btnHideQr = findViewById(R.id.btnHideQr);

        setupUiListeners();

        if (OceanApp.sInitError != null) {
            setStatus("Runtime ERR: " + OceanApp.sInitError);
            return;
        }

        setStatus("Initializing GeckoView...");

        try {
            GeckoRuntime runtime = OceanApp.getGeckoRuntime(this);
            if (runtime == null) {
                setStatus("Runtime null: " + (OceanApp.sInitError != null ? OceanApp.sInitError : "unknown"));
                return;
            }

            session = new GeckoSession();
            setupSessionDelegates(session);
            session.open(runtime);

            if (geckoView != null) {
                geckoView.setSession(session);
            }

            setupBuiltInExtension(runtime.getWebExtensionController());
        } catch (Throwable t) {
            Log.e(TAG, "Startup crash caught in MainActivity", t);
            String errMsg = t.getClass().getSimpleName() + ": "
                    + (t.getMessage() != null ? t.getMessage() : "unknown");
            setStatus("ERR: " + errMsg);
        }
    }

    private void setStatus(String msg) {
        if (tvStatus == null || msg == null) return;
        runOnUiThread(() -> tvStatus.setText(msg));
    }

    private void showQrOverlay(@Nullable String rawQr) {
        if (qrOverlay == null || ivQr == null || rawQr == null || rawQr.trim().isEmpty()) return;
        runOnUiThread(() -> {
            try {
                String clean = rawQr.trim();
                int commaIdx = clean.indexOf(',');
                if (clean.startsWith("data:image") && commaIdx != -1) {
                    clean = clean.substring(commaIdx + 1);
                }
                byte[] decoded = Base64.decode(clean, Base64.DEFAULT);
                Bitmap bmp = BitmapFactory.decodeByteArray(decoded, 0, decoded.length);
                if (bmp != null) {
                    ivQr.setImageBitmap(bmp);
                    qrOverlay.setVisibility(View.VISIBLE);
                }
            } catch (Exception e) {
                Log.e(TAG, "Failed to render QR image", e);
            }
        });
    }

    private void hideQrOverlay() {
        if (qrOverlay == null) return;
        runOnUiThread(() -> qrOverlay.setVisibility(View.GONE));
    }

    private void setupUiListeners() {
        if (btnFormTab != null) {
            btnFormTab.setOnClickListener(v -> {
                if (session == null) return;
                if (extensionBaseUrl != null && !extensionBaseUrl.isEmpty()) {
                    String formUrl = extensionBaseUrl.endsWith("/")
                            ? extensionBaseUrl + "ui/index.html"
                            : extensionBaseUrl + "/ui/index.html";
                    setStatus("Opening Form...");
                    session.loadUri(formUrl);
                } else {
                    setStatus("Extension starting...");
                }
            });
        }

        if (btnWebTab != null) {
            btnWebTab.setOnClickListener(v -> {
                if (session == null) return;
                setStatus("Loading irctc...");
                session.loadUri(TARGET_URL);
            });
        }

        if (btnHideQr != null) {
            btnHideQr.setOnClickListener(v -> hideQrOverlay());
        }
    }

    private void setupSessionDelegates(@NonNull GeckoSession s) {
        s.setNavigationDelegate(new GeckoSession.NavigationDelegate() {
            @Override
            public void onLocationChange(
                    @NonNull GeckoSession geckoSession,
                    @Nullable String url,
                    @NonNull java.util.List<GeckoSession.PermissionDelegate.ContentPermission> perms,
                    @NonNull Boolean hasUserGesture) {
                if (url != null) {
                    setStatus(url.contains("index.html") || url.contains("home_page.html")
                            ? "Form Ready"
                            : "irctc Ready");
                }
            }
        });

        s.setProgressDelegate(new GeckoSession.ProgressDelegate() {
            @Override
            public void onPageStart(@NonNull GeckoSession geckoSession, @NonNull String url) {
                setStatus("Loading...");
            }

            @Override
            public void onPageStop(@NonNull GeckoSession geckoSession, boolean success) {
                if (!success) {
                    setStatus("Load failed · Retry");
                }
            }
        });
    }

    private void setupBuiltInExtension(WebExtensionController controller) {
        if (controller == null) {
            Log.e(TAG, "WebExtensionController is null");
            setStatus("Extension controller error");
            if (session != null) session.loadUri(TARGET_URL);
            return;
        }

        controller.ensureBuiltIn(EXT_LOCATION, EXT_ID).accept(
            extension -> {
                activeExtension = extension;
                if (extension == null) {
                    Log.e(TAG, "ensureBuiltIn returned null extension");
                    setStatus("Extension null");
                    if (session != null) session.loadUri(TARGET_URL);
                    return;
                }
                extensionBaseUrl = extension.metaData != null ? extension.metaData.baseUrl : null;
                Log.i(TAG, "Built-in extension loaded: " + extension.id + ", baseUrl=" + extensionBaseUrl);
                attachMessageDelegate(extension);
                setStatus("Ready · STANDBY");
                if (session != null) {
                    session.loadUri(TARGET_URL);
                }
            },
            err -> {
                Log.e(TAG, "Failed to load built-in extension from " + EXT_LOCATION, err);
                String msg = err != null ? (err.getClass().getSimpleName() + ": " + err.getMessage()) : "unknown";
                setStatus("Ext ERR: " + msg);
                if (session != null) {
                    session.loadUri(TARGET_URL);
                }
            }
        );
    }

    private void attachMessageDelegate(@NonNull WebExtension extension) {
        extension.setMessageDelegate(new WebExtension.MessageDelegate() {
            @Nullable
            @Override
            public GeckoResult<Object> onMessage(
                    @NonNull String nativeApp,
                    @NonNull Object message,
                    @NonNull WebExtension.MessageSender sender) {
                Log.d(TAG, "Message from extension (" + nativeApp + "): " + message);

                if (message instanceof JSONObject) {
                    JSONObject obj = (JSONObject) message;
                    String action = obj.optString("action", "");
                    String type = obj.optString("type", "");
                    String key = !action.isEmpty() ? action : type;

                    switch (key) {
                        case "status":
                        case "panel_status":
                            setStatus(obj.optString("text", obj.optString("msg", "")));
                            break;
                        case "showQr":
                            showQrOverlay(obj.optString("qr", obj.optString("data", "")));
                            break;
                        case "hideQr":
                            hideQrOverlay();
                            break;
                        case "reloadTarget":
                        case "openTarget":
                            runOnUiThread(() -> {
                                if (session != null) {
                                    session.loadUri(TARGET_URL);
                                }
                            });
                            break;
                        case "openForm":
                            runOnUiThread(() -> {
                                if (session != null && extensionBaseUrl != null) {
                                    String formUrl = extensionBaseUrl.endsWith("/")
                                            ? extensionBaseUrl + "ui/index.html"
                                            : extensionBaseUrl + "/ui/index.html";
                                    session.loadUri(formUrl);
                                }
                            });
                            break;
                        default:
                            break;
                    }
                }
                return null;
            }
        }, NATIVE_PORT);
    }

    public void sendToExtension(@NonNull JSONObject payload) {
        if (activeExtension == null) {
            Log.w(TAG, "Extension not ready yet");
            return;
        }
        Log.d(TAG, "Native -> extension event queued: " + payload);
    }

    @Override
    public void onBackPressed() {
        if (qrOverlay != null && qrOverlay.getVisibility() == View.VISIBLE) {
            hideQrOverlay();
            return;
        }
        if (session != null) {
            session.goBack();
            return;
        }
        super.onBackPressed();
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
