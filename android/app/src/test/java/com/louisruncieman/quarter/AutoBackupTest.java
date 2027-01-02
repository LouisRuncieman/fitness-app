package com.louisruncieman.quarter;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import android.content.Context;
import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35)
public class AutoBackupTest {

    private static void write(Context context, String name, String text) throws Exception {
        Files.write(new File(context.getFilesDir(), name).toPath(), text.getBytes(StandardCharsets.UTF_8));
    }

    @Test
    public void copiesTheFilesAsRestoreReadsThem() throws Exception {
        Context context = RuntimeEnvironment.getApplication();
        write(context, "log.jsonl", "{\"id\":\"1\"}\n");
        write(context, "profile.json", "{\"cut short");
        write(context, "profile-backup.json", "{\"name\":\"a\"}");
        write(context, "auto-backup-settings.json", "{\"mode\":\"dark\"}");

        JSONObject backup = AutoBackup.contents(context, Instant.parse("2027-01-02T03:00:00Z"));

        assertEquals("quarter", backup.getString("app"));
        assertEquals("{\"id\":\"1\"}\n", backup.getString("log"));
        assertEquals("{\"name\":\"a\"}", backup.getString("profile"));
        // There is no program file, and that is said.
        assertTrue(backup.isNull("program"));
        assertEquals(2, backup.getInt("version"));
        assertEquals("dark", backup.getJSONObject("settings").getString("mode"));
        assertEquals("2027-01-02T03:00:00Z", backup.getString("savedAt"));
    }

    @Test
    public void waitsForThreeInTheMorning() {
        // A Saturday.
        LocalDateTime noon = LocalDateTime.of(2027, 1, 2, 12, 0);
        assertEquals(Duration.ofHours(15), AutoBackup.untilNext(noon, false));
        assertEquals(Duration.ofHours(39), AutoBackup.untilNext(noon, true));
    }
}
