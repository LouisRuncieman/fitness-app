package com.louisruncieman.quarter;

import static org.junit.Assert.assertEquals;

import android.content.Context;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.RemoteViews;
import android.widget.TextView;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;

/** Draws the widgets from what the app really sends. src/widget/contract.test.ts keeps widget.json the same as that. */
@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, qualifiers = "xhdpi")
public class WidgetContractTest {

    private static final LocalDate TODAY = LocalDate.of(2026, 12, 31);
    private final Context context = RuntimeEnvironment.getApplication();
    private String data;

    @Before
    public void read() throws Exception {
        try (InputStream in = getClass().getResourceAsStream("/widget.json")) {
            data = new String(in.readAllBytes(), StandardCharsets.UTF_8);
        }
    }

    private View view(RemoteViews views) {
        return views.apply(context, new FrameLayout(context));
    }

    private View stat(StatWidgets.Base widget) throws Exception {
        return view(widget.build(context, data, TODAY, 360, 220));
    }

    private static String says(View view, int id) {
        return view.findViewById(id).getContentDescription().toString();
    }

    @Test
    public void showsTheDay() throws Exception {
        View today = view(TrainingWidget.build(context, data, TODAY, 276, 220));
        assertEquals("Run", ((TextView) today.findViewById(R.id.title)).getText().toString());
        assertEquals("Run. Minimum done, 27 minutes", says(view(TrainingWidget.build(context, data, TODAY, 57, 102)), R.id.ring));
        // The day after, from the plan alone.
        View next = view(TrainingWidget.build(context, data, TODAY.plusDays(1), 276, 220));
        assertEquals("Weight training · solid day", ((TextView) next.findViewById(R.id.label)).getText().toString());
    }

    @Test
    public void showsTheNumbers() throws Exception {
        assertEquals("42 min this week, 2 days done, 2 in a row", says(stat(new StatWidgets.Week()), R.id.drawing));
        assertEquals("Running: 5.0 km, last 4 weeks", says(stat(new StatWidgets.Analytics()), R.id.tile1));
        assertEquals("2 days in a row", says(stat(new StatWidgets.StreakCircle()), R.id.drawing));
        assertEquals("6:40 hours of sleep last night", says(stat(new StatWidgets.SleepCircle()), R.id.drawing));
        assertEquals("Body Battery 64 at 18:05", says(stat(new StatWidgets.BatteryCircle()), R.id.drawing));
    }
}
