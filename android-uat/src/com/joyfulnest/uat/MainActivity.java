package com.joyfulnest.uat;
import android.os.Bundle;
import android.content.Intent;
import android.net.Uri;
import android.util.Log;
import android.widget.TextView;

public final class MainActivity extends com.google.androidbrowserhelper.trusted.LauncherActivity {
    @Override protected void onCreate(Bundle state) {
        try {
            super.onCreate(state);
        } catch (RuntimeException failure) {
            Log.e("Joyfulnest", "TWA startup failed; opening browser", failure);
            try {
                Intent browser = new Intent(Intent.ACTION_VIEW, Uri.parse("https://joyfulnest.thetpaing2006.workers.dev/"));
                startActivity(browser);
                finish();
            } catch (RuntimeException unavailable) {
                TextView message = new TextView(this);
                message.setText("Unable to open Joyfulnest. Please open it in Chrome.");
                message.setPadding(32, 32, 32, 32);
                setContentView(message);
            }
        }
    }
}