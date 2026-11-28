package com.thirteenthhour.game;

import android.os.Bundle;
import android.view.View;
import android.view.Window;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

/**
 * The Thirteenth Hour (ship round 8). The game is the web bundle in assets/public; this class only makes the
 * tablet behave like a game console while it is in front:
 *  - the status bar and the three buttons at the bottom are hidden, and a swipe from the edge brings them back for a
 *    moment (on Fire tablets and older Android the plain "hide" would bring them back at the first tap);
 *  - letters stay the size the game drew them, whatever "font size" the tablet is set to.
 */
public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(StorePlugin.class);      // ship round 9: the store's age range and rating card (must come before super.onCreate)
        super.onCreate(savedInstanceState);
        try {
            if (getBridge() != null && getBridge().getWebView() != null) {
                getBridge().getWebView().getSettings().setTextZoom(100);
                getBridge().getWebView().setOverScrollMode(View.OVER_SCROLL_NEVER);
                getBridge().getWebView().setLongClickable(false);
                getBridge().getWebView().setHapticFeedbackEnabled(false);
            }
        } catch (Exception ignored) {
            // the game still runs with the tablet's own settings
        }
        hideBars();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideBars();
    }

    @Override
    public void onResume() {
        super.onResume();
        hideBars();
    }

    private void hideBars() {
        try {
            Window window = getWindow();
            WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(window, window.getDecorView());
            bars.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            bars.hide(WindowInsetsCompat.Type.systemBars());
        } catch (Exception ignored) {
            // bars stay: the game keeps clear of them anyway
        }
    }
}
