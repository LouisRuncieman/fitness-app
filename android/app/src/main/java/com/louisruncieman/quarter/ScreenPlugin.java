package com.louisruncieman.quarter;

import android.view.WindowManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Keeps the screen on while the workout clock runs, and says how the app was started. See src/tools/runner.ts and src/restored.ts. */
@CapacitorPlugin(name = "Screen")
public class ScreenPlugin extends Plugin {

    @PluginMethod
    public void wasRestored(PluginCall call) {
        call.resolve(new JSObject().put("restored", MainActivity.wasRestored));
    }

    @PluginMethod
    public void keepOn(PluginCall call) {
        boolean on = call.getBoolean("on", false);
        getActivity().runOnUiThread(() -> {
            int flag = WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON;
            if (on) getActivity().getWindow().addFlags(flag);
            else getActivity().getWindow().clearFlags(flag);
            call.resolve();
        });
    }
}
