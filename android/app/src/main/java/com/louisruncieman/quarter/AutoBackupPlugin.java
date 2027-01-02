package com.louisruncieman.quarter;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Turns the automatic backup on and off, and tells how it went. See src/backup/auto.ts. */
@CapacitorPlugin(name = "AutoBackup")
public class AutoBackupPlugin extends Plugin {

    @PluginMethod
    public void status(PluginCall call) {
        SharedPreferences state = AutoBackup.state(getContext());
        String uri = state.getString("uri", null);
        JSObject result = new JSObject()
            .put("isOn", uri != null)
            .put("every", state.getString("every", "day"))
            .put("mode", state.getString("mode", AutoBackup.ONE));
        // A new phone brings the choice over, but not the leave to write there, nor the job.
        boolean isHeld = uri == null || getContext().getContentResolver().getPersistedUriPermissions().stream().anyMatch((held) -> held.isWritePermission() && held.getUri().toString().equals(uri));
        if (!isHeld) state.edit().putString("error", "The automatic backup can no longer reach its file. Choose where to save again.").apply();
        if (uri != null) result.put("isInDrive", String.valueOf(Uri.parse(uri).getAuthority()).startsWith("com.google.android.apps.docs"));
        if (state.contains("lastAt")) result.put("lastAt", state.getLong("lastAt", 0));
        if (state.contains("error")) result.put("error", state.getString("error", ""));
        call.resolve(result);
    }

    /** Android's own picker: a file in Google Drive or on the phone, or a folder on the phone. */
    @PluginMethod
    public void choose(PluginCall call) {
        boolean isEach = AutoBackup.EACH.equals(call.getString("mode"));
        Intent intent = isEach
            ? new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE)
            : new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/json").putExtra(Intent.EXTRA_TITLE, "quarter-backup.json");
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        try {
            startActivityForResult(call, intent, "onChosen");
        } catch (ActivityNotFoundException missing) {
            call.reject("This phone has nothing to choose a file with.");
        }
    }

    @ActivityCallback
    private void onChosen(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri uri = result.getResultCode() == Activity.RESULT_OK && result.getData() != null ? result.getData().getData() : null;
        if (uri == null) {
            call.resolve();
            return;
        }
        try {
            getContext().getContentResolver().takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
        } catch (SecurityException refused) {
            call.reject("Android would not let the app keep writing there. Choose another place.");
            return;
        }
        // Chosen afresh, there is nothing yet to compare the next one with.
        AutoBackup.state(getContext())
            .edit()
            .putString("uri", uri.toString())
            .putString("mode", call.getString("mode", AutoBackup.ONE))
            .putString("every", call.getString("every", "day"))
            .remove("size")
            .remove("lastAt")
            .remove("error")
            .apply();
        AutoBackup.schedule(getContext());
        // One at once, so it is seen to work.
        getBridge().execute(() -> {
            AutoBackup.run(getContext());
            call.resolve();
        });
    }

    @PluginMethod
    public void every(PluginCall call) {
        AutoBackup.state(getContext()).edit().putString("every", call.getString("every", "day")).apply();
        if (AutoBackup.state(getContext()).contains("uri")) AutoBackup.schedule(getContext());
        call.resolve();
    }

    @PluginMethod
    public void stop(PluginCall call) {
        AutoBackup.stop(getContext());
        call.resolve();
    }
}
