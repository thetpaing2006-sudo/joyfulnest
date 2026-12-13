package com.joyfulnest.uat;
import android.app.Activity;
import android.os.Bundle;
import android.content.Intent;
import android.net.Uri;
import android.widget.TextView;

public final class MainActivity extends Activity {
    private static final Uri PORTAL = Uri.parse("https://joyfulnest.thetpaing2006.workers.dev/");
    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        Intent browser = new Intent(Intent.ACTION_VIEW, PORTAL);
        // Custom Tabs use the browser's authentication and cookie store. No embedded WebView.
        Bundle extras = new Bundle();
        extras.putBinder("android.support.customtabs.extra.SESSION", null);
        browser.putExtras(extras);
        browser.putExtra("android.support.customtabs.extra.TITLE_VISIBILITY", 1);
        try { startActivity(browser); finish(); }
        catch (android.content.ActivityNotFoundException e) {
            TextView message = new TextView(this);
            message.setText("Install or enable an Android browser to open Joyfulnest.");
            message.setPadding(32,32,32,32);
            setContentView(message);
        }
    }
}