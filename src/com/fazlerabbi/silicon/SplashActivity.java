
package com.fazlerabbi.silicon;

import android.app.Activity;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.view.animation.DecelerateInterpolator;

public class SplashActivity extends Activity {

    private static final int SPLASH_DELAY_MS = 1200;

    private final Handler handler = new Handler(Looper.getMainLooper());

    private final Runnable launchMain = new Runnable() {
        @Override
        public void run() {
            if (isFinishing()) return;

            startActivity(new Intent(
                    SplashActivity.this,
                    MainActivity.class
            ));

            overridePendingTransition(
                    android.R.anim.fade_in,
                    android.R.anim.fade_out
            );

            finish();
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        requestWindowFeature(Window.FEATURE_NO_TITLE);
        setContentView(R.layout.activity_splash);

        applyStatusBar();

        // SPLASH ANIMATION
        final View root = findViewById(R.id.splash_root);
        final View mark = findViewById(R.id.splash_mark);

        if (root != null) {
            root.setAlpha(0f);

            root.animate()
                    .alpha(1f)
                    .setDuration(320)
                    .setInterpolator(new DecelerateInterpolator())
                    .start();
        }

        if (mark != null) {
            mark.setScaleX(0.88f);
            mark.setScaleY(0.88f);

            mark.animate()
                    .scaleX(1f)
                    .scaleY(1f)
                    .setDuration(460)
                    .setStartDelay(60)
                    .setInterpolator(new DecelerateInterpolator())
                    .start();
        }

        handler.postDelayed(launchMain, SPLASH_DELAY_MS);
    }

    private void applyStatusBar() {

        Window w = getWindow();

        w.clearFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN);

        w.addFlags(
                WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS
        );

        w.setStatusBarColor(Color.TRANSPARENT);

        boolean night =
                (getResources().getConfiguration().uiMode
                & Configuration.UI_MODE_NIGHT_MASK)
                == Configuration.UI_MODE_NIGHT_YES;

        int flags = View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN;

        if (!night) {

            flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;

            if (Build.VERSION.SDK_INT >= 26) {
                flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            }
        }

        w.getDecorView().setSystemUiVisibility(flags);
    }

    @Override
    protected void onDestroy() {
        handler.removeCallbacks(launchMain);
        super.onDestroy();
    }
}
