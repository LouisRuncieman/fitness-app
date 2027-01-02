package com.louisruncieman.quarter;

import android.content.ContentResolver;
import android.content.Context;
import android.content.SharedPreferences;
import android.net.Uri;
import android.provider.DocumentsContract;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.time.DayOfWeek;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.time.temporal.TemporalAdjusters;
import java.util.concurrent.TimeUnit;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * The backup that makes itself, without the app being opened: a broken app is when it is needed. It copies
 * the app's files as they are into the same file as Back up now makes, which Restore reads. See src/backup/auto.ts.
 */
final class AutoBackup {

    static final String WORK = "auto-backup";
    /** One file, written over each time. */
    static final String ONE = "one";
    /** A new file each time, in a folder. Google Drive has no folders to pick. */
    static final String EACH = "each";
    /** A log under half its size in the last backup is damaged or emptied, unless it was small anyway. */
    private static final int SMALL = 2000;

    private AutoBackup() {}

    static SharedPreferences state(Context context) {
        return context.getSharedPreferences(WORK, Context.MODE_PRIVATE);
    }

    private static String read(File file) throws IOException {
        return file.exists() ? new String(Files.readAllBytes(file.toPath()), StandardCharsets.UTF_8) : null;
    }

    /** The file, or the app's second copy of it if that is the whole one. */
    private static Object whole(File folder, String name) throws IOException {
        for (String file : new String[] { name + ".json", name + "-backup.json" }) {
            String text = read(new File(folder, file));
            if (text == null) continue;
            try {
                new JSONObject(text);
                return text;
            } catch (JSONException damaged) {
                // Perhaps the other one is whole.
            }
        }
        return JSONObject.NULL;
    }

    static JSONObject contents(Context context, Instant now) throws IOException, JSONException {
        File folder = context.getFilesDir();
        String log = read(new File(folder, "log.jsonl"));
        Object profile = whole(folder, "profile");
        Object program = whole(folder, "program");
        String settings = read(new File(folder, "auto-backup-settings.json"));
        return new JSONObject()
            .put("app", "quarter")
            .put("version", profile == JSONObject.NULL || program == JSONObject.NULL ? 2 : 1)
            // A part the app cannot read is then left out, and the rest still restores.
            .put("auto", true)
            .put("savedAt", now.truncatedTo(ChronoUnit.MILLIS).toString())
            .put("log", log == null ? "" : log)
            .put("profile", profile)
            .put("program", program)
            .put("settings", settings == null ? new JSONObject() : new JSONObject(settings));
    }

    /**
     * Writes one now. What went wrong is kept, to be shown, and false means that it is worth trying again.
     */
    static synchronized boolean run(Context context) {
        SharedPreferences state = state(context);
        String target = state.getString("uri", null);
        if (target == null) return true;
        try {
            // A restore that is waiting for the app to start has not written its files yet.
            if (new File(context.getFilesDir(), "restore.json").exists()) return false;
            LocalDateTime now = LocalDateTime.now();
            JSONObject backup = contents(context, Instant.now());
            int size = backup.getString("log").length();
            boolean isOne = ONE.equals(state.getString("mode", ONE));
            int before = state.getInt("size", 0);
            if (isOne && before > SMALL && size < before / 2) {
                fail(state, "Your log is much smaller than in the last automatic backup, so that one was left as it is. To replace it, choose where to save again.");
                return true;
            }
            ContentResolver resolver = context.getContentResolver();
            Uri uri = Uri.parse(target);
            if (!isOne) {
                Uri folder = DocumentsContract.buildDocumentUriUsingTree(uri, DocumentsContract.getTreeDocumentId(uri));
                String name = "quarter-backup-" + now.format(DateTimeFormatter.ofPattern("yyyy-MM-dd-HHmm")) + ".json";
                uri = DocumentsContract.createDocument(resolver, folder, "application/json", name);
                if (uri == null) throw new IOException("The folder did not take a new file.");
            }
            try (OutputStream out = resolver.openOutputStream(uri, "wt")) {
                if (out == null) throw new IOException("The file could not be opened.");
                out.write(backup.toString().getBytes(StandardCharsets.UTF_8));
            }
            state.edit().putLong("lastAt", System.currentTimeMillis()).putInt("size", size).remove("error").apply();
            return true;
        } catch (SecurityException | FileNotFoundException | IllegalArgumentException gone) {
            fail(state, "The automatic backup can no longer reach its file. Choose where to save again.");
            return true;
        } catch (Exception failed) {
            fail(state, "The last automatic backup did not work. It will be tried again.");
            return false;
        }
    }

    private static void fail(SharedPreferences state, String why) {
        state.edit().putString("error", why).apply();
    }

    /** Until about 3 in the morning, on a Monday if it is weekly. Android picks the exact minute. */
    static Duration untilNext(LocalDateTime now, boolean isWeekly) {
        LocalDateTime next = now.toLocalDate().atTime(LocalTime.of(3, 0));
        if (!next.isAfter(now)) next = next.plusDays(1);
        if (isWeekly) next = next.with(TemporalAdjusters.nextOrSame(DayOfWeek.MONDAY));
        return Duration.between(now, next);
    }

    static void schedule(Context context) {
        boolean isWeekly = "week".equals(state(context).getString("every", "day"));
        PeriodicWorkRequest request = new PeriodicWorkRequest.Builder(AutoBackupWorker.class, isWeekly ? 7 : 1, TimeUnit.DAYS)
            .setInitialDelay(untilNext(LocalDateTime.now(), isWeekly).toMillis(), TimeUnit.MILLISECONDS)
            .build();
        WorkManager.getInstance(context).enqueueUniquePeriodicWork(WORK, ExistingPeriodicWorkPolicy.CANCEL_AND_REENQUEUE, request);
    }

    static void stop(Context context) {
        WorkManager.getInstance(context).cancelUniqueWork(WORK);
        state(context).edit().remove("uri").remove("error").apply();
    }
}
