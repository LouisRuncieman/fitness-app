package com.louisruncieman.quarter;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.speech.RecognizerIntent;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;

/**
 * Opens the phone's own speech window and gives back what was heard. That window has the microphone,
 * so this app needs no permission for it. See src/log/listen.ts.
 */
@CapacitorPlugin(name = "Speech")
public class SpeechPlugin extends Plugin {

    @PluginMethod
    public void listen(PluginCall call) {
        Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(RecognizerIntent.EXTRA_LANGUAGE, call.getString("language", "en-GB"))
            .putExtra(RecognizerIntent.EXTRA_PROMPT, call.getString("prompt", ""))
            .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
        try {
            startActivityForResult(call, intent, "onHeard");
        } catch (ActivityNotFoundException missing) {
            call.reject("This phone has no speech recognition. Use the microphone on your keyboard instead.");
        }
    }

    /** Empty if it was closed or nothing was heard. */
    @ActivityCallback
    private void onHeard(PluginCall call, ActivityResult result) {
        if (call == null) return;
        ArrayList<String> heard = result.getResultCode() == Activity.RESULT_OK && result.getData() != null
            ? result.getData().getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)
            : null;
        call.resolve(new JSObject().put("text", heard == null || heard.isEmpty() ? "" : heard.get(0)));
    }
}
