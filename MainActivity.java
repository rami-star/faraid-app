package com.faraid.app;

import android.content.Context;
import android.graphics.Color;
import android.os.Bundle;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        if (getBridge() != null && getBridge().getWebView() != null) {
            WebView webView = getBridge().getWebView();
            webView.addJavascriptInterface(new AndroidPrintBridge(), "AndroidPrint");
            WebSettings webSettings = webView.getSettings();
            webSettings.setSupportZoom(true);
            webSettings.setBuiltInZoomControls(true);
            webSettings.setDisplayZoomControls(false);
        }

        WindowCompat.setDecorFitsSystemWindows(getWindow(), true);

        WindowInsetsControllerCompat controller =
                WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        if (controller != null) {
            controller.setAppearanceLightStatusBars(true);
            controller.setAppearanceLightNavigationBars(true);
        }

        View content = findViewById(android.R.id.content);
        content.setBackgroundColor(Color.WHITE);

        ViewCompat.setOnApplyWindowInsetsListener(content, (v, insets) -> {
            Insets bars = insets.getInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
            );
            Insets ime = insets.getInsets(WindowInsetsCompat.Type.ime());

            int[] loc = new int[2];
            v.getLocationInWindow(loc);
            int decorH = getWindow().getDecorView().getHeight();
            int contentBottom = loc[1] + v.getHeight();
            int bottomShrunk = (decorH > 0 && contentBottom > 0)
                    ? Math.max(0, decorH - contentBottom)
                    : 0;

            int topPad = Math.max(0, bars.top - loc[1]);
            int bottomTarget = Math.max(bars.bottom, ime.bottom);
            int bottomPad = Math.max(0, bottomTarget - bottomShrunk);

            v.setPadding(bars.left, topPad, bars.right, bottomPad);
            return WindowInsetsCompat.CONSUMED;
        });

        content.addOnLayoutChangeListener((v, l, t, r, b, ol, ot, or, ob) -> {
            if ((b - t) != (ob - ot) || t != ot) {
                ViewCompat.requestApplyInsets(v);
            }
        });
        ViewCompat.requestApplyInsets(content);
    }

    private class AndroidPrintBridge {
        @JavascriptInterface
        public void printPage(final String jobName) {
            runOnUiThread(() -> {
                if (getBridge() == null || getBridge().getWebView() == null) return;
                WebView webView = getBridge().getWebView();
                PrintManager printManager = (PrintManager) getSystemService(Context.PRINT_SERVICE);
                if (printManager == null) return;

                String title = (jobName != null && !jobName.trim().isEmpty())
                        ? jobName.trim()
                        : "شهادة إتمام علم الفرائض";
                PrintDocumentAdapter adapter = webView.createPrintDocumentAdapter(title);
                PrintAttributes attributes = new PrintAttributes.Builder()
                        .setMediaSize(PrintAttributes.MediaSize.ISO_A4.asLandscape())
                        .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                        .build();
                printManager.print(title, adapter, attributes);
            });
        }
    }
}
