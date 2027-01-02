package com.louisruncieman.quarter;

import android.content.Intent;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    /** True if Android closed the app to free memory and is now bringing it back, false on a fresh start. */
    static boolean wasRestored;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        wasRestored = savedInstanceState != null;
        registerPlugin(TrainingWidgetPlugin.class);
        registerPlugin(ScreenPlugin.class);
        registerPlugin(SecretsPlugin.class);
        registerPlugin(UpdatePlugin.class);
        registerPlugin(SpeechPlugin.class);
        registerPlugin(AutoBackupPlugin.class);
        // Android starts a closed app again with the tap that first opened it, perhaps days ago.
        boolean isRestored = savedInstanceState != null || (getIntent().getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0;
        if (isRestored && Intent.ACTION_VIEW.equals(getIntent().getAction())) setIntent(new Intent(Intent.ACTION_MAIN));
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // Without this the app flashes white while the page loads. There is no bridge if WebView is unavailable.
        if (getBridge() != null) getBridge().getWebView().setBackgroundColor(ContextCompat.getColor(this, R.color.page));
    }
}
