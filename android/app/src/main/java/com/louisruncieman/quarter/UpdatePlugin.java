package com.louisruncieman.quarter;

import android.content.Intent;
import android.net.Uri;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;

/**
 * Downloads a release of this app and hands it to Android, which asks before it installs anything and
 * only accepts a version signed with the same key. See src/update/update.ts.
 */
@CapacitorPlugin(name = "Update")
public class UpdatePlugin extends Plugin {

    static final String RELEASES = "https://github.com/LouisRuncieman/quarter/releases/download/";

    private volatile boolean isOnScreen = true;

    @Override
    protected void handleOnResume() {
        isOnScreen = true;
    }

    @Override
    protected void handleOnPause() {
        isOnScreen = false;
    }

    @PluginMethod
    public void install(PluginCall call) {
        String url = call.getString("url", "");
        String sha256 = call.getString("sha256", "");
        if (!url.startsWith(RELEASES) || sha256.isEmpty()) {
            call.reject("This is not a release of the app.");
            return;
        }
        // Not Capacitor's own thread, which would hold up everything else for as long as the download takes.
        new Thread(() -> {
            try {
                File folder = new File(getContext().getCacheDir(), "update");
                folder.mkdirs();
                File file = new File(folder, "quarter.apk");
                if (!download(url, file).equalsIgnoreCase(sha256)) {
                    file.delete();
                    call.reject("The download was damaged. Try again.");
                    return;
                }
                // Android would ignore it without a word.
                if (!isOnScreen) {
                    call.reject("The update was not opened, because you left the app. Tap Update again.");
                    return;
                }
                Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", file);
                Intent intent = new Intent(Intent.ACTION_VIEW)
                    .setDataAndType(uri, "application/vnd.android.package-archive")
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(intent);
                call.resolve();
            } catch (IOException problem) {
                call.reject("The update could not be downloaded. Is the phone online?");
            } catch (NoSuchAlgorithmException | RuntimeException problem) {
                call.reject("Android could not open the update.");
            }
        }).start();
    }

    /** Gives the SHA-256 of what was downloaded. */
    private String download(String url, File file) throws IOException, NoSuchAlgorithmException {
        HttpURLConnection connection = (HttpURLConnection) new URL(url).openConnection();
        connection.setConnectTimeout(15_000);
        connection.setReadTimeout(30_000);
        try {
            if (connection.getResponseCode() != 200) throw new IOException();
            long size = connection.getContentLengthLong();
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            try (InputStream in = connection.getInputStream(); OutputStream out = new FileOutputStream(file)) {
                byte[] buffer = new byte[65_536];
                long done = 0;
                int shown = -1;
                for (int count = in.read(buffer); count >= 0; count = in.read(buffer)) {
                    out.write(buffer, 0, count);
                    digest.update(buffer, 0, count);
                    done += count;
                    int percent = size > 0 ? (int) ((done * 100) / size) : 0;
                    if (percent != shown) notifyListeners("progress", new JSObject().put("percent", percent));
                    shown = percent;
                }
            }
            return hex(digest.digest());
        } finally {
            connection.disconnect();
        }
    }

    static String hex(byte[] bytes) {
        StringBuilder text = new StringBuilder();
        for (byte value : bytes) text.append(String.format("%02x", value));
        return text.toString();
    }
}
