package com.louisruncieman.quarter;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.RemoteViews;
import android.widget.TextView;
import java.io.File;
import java.io.FileOutputStream;
import java.time.LocalDate;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.Shadows;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.GraphicsMode;

/** Also draws each size to build/widget, to look at without a phone. */
@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, qualifiers = "xhdpi")
@GraphicsMode(GraphicsMode.Mode.NATIVE)
public class TrainingWidgetTest {

    private static final LocalDate TODAY = LocalDate.of(2026, 12, 30);
    private static final String DAYS =
        "'minimumMinutes':15,'days':[" +
        "{'date':'2026-12-29','title':'Squat','type':'powerlifting','label':'Powerlifting · big day'}," +
        "{'date':'2026-12-30','title':'Easy run','type':'running','label':'Running · easy day'}," +
        "{'date':'2026-12-31','title':'Upper + core','type':'calisthenics','label':'Calisthenics · easy day'}," +
        "{'date':'2027-01-01','title':'S2OH technique + upper','type':'powerlifting','label':'Powerlifting · solid day'}]";
    private static final String YESTERDAY = "{'date':'2026-12-29','done':1,'minutes':42,'type':'powerlifting','title':'Strength','stats':[],'lines':[]}";
    private static final String TODO = "{" + DAYS + ",'logs':[" + YESTERDAY + ",{'date':'2026-12-30','done':0,'title':'Easy run','stats':[],'lines':[]}]}";
    private static final String PART = "{" + DAYS + ",'logs':[" + YESTERDAY + ",{'date':'2026-12-30','done':0.6,'minutes':9,'title':'Run','stats':[],'lines':[]}]}";
    private static final String GARMIN =
        "{" + DAYS + ",'logs':[" + YESTERDAY + ",{'date':'2026-12-30','done':1,'minutes':27,'type':'running','title':'Run','lines':[],'stats':[" +
        "{'label':'Time','value':'27:31'},{'label':'Distance','value':'5.02','unit':'km'},{'label':'Pace','value':'5:29','unit':'/km'},{'label':'Average heart rate','value':'152','unit':'bpm'}]}]}";
    private static final String TYPED =
        "{" + DAYS + ",'logs':[" + YESTERDAY + ",{'date':'2026-12-30','done':1,'title':'Gym','stats':[],'lines':['Bench press 3×5 80kg','Plank 3×30 sec']}]}";

    private static final String QUOTE =
        "'quotes':[{'date':'2026-12-30','text':'You have power over your mind, not outside events. Realise this, and you will find strength.','by':'Marcus Aurelius'}],";

    private final Context context = RuntimeEnvironment.getApplication();

    private View full(String name, String data, int width, int height) throws Exception {
        return draw(name, TrainingWidget.buildFull(context, data.replace('\'', '"'), TODAY, width, height), width, height);
    }

    @Test
    public void showsTodayInFullWithItsQuote() throws Exception {
        String data = "{" + QUOTE + TODO.substring(1);
        View card = full("full", data, 360, 230);
        assertEquals("Easy run", text(card, R.id.title));
        assertEquals("15 min to do", text(card, R.id.status));
        assertEquals("Marcus Aurelius", text(card, R.id.by));
        View done = full("full-done", "{" + QUOTE + GARMIN.substring(1), 300, 190);
        assertEquals("Minimum done, 27 min", text(done, R.id.status));
        assertEquals("Minimum done", done.findViewById(R.id.ring).getContentDescription());
        assertEquals(View.GONE, full("full-no-quote", TODO, 360, 230).findViewById(R.id.line).getVisibility());
        // Low, the quote still has room to be read, or is left out.
        View low = full("full-low", data, 300, 190);
        assertTrue(low.findViewById(R.id.quote).getHeight() >= 2 * 36);
        // Lower still, the minutes to do give way to it.
        View lower = full("full-lower", data, 300, 150);
        assertEquals(View.GONE, lower.findViewById(R.id.status).getVisibility());
        assertTrue(lower.findViewById(R.id.quote).getHeight() >= 2 * 36);
        // Too small for the quote.
        assertNull(full("full-small", data, 150, 100).findViewById(R.id.quote));
    }

    @Test
    public void showsTheWorkoutOnATallCard() throws Exception {
        String data = TODO.replace("'label':'Running · easy day'", "'label':'Running · easy day','goal':'15–20 min relaxed conversational jog.'");
        View quoted = full("full-tall", "{" + QUOTE + data.substring(1), 360, 400);
        assertEquals(View.VISIBLE, quoted.findViewById(R.id.plan).getVisibility());
        assertEquals("15–20 min relaxed conversational jog.", text(quoted, R.id.plan));
        assertEquals(View.VISIBLE, full("full-tall-no-quote", data, 360, 400).findViewById(R.id.plan).getVisibility());
        assertEquals(View.GONE, full("full-not-tall", "{" + QUOTE + data.substring(1), 300, 190).findViewById(R.id.plan).getVisibility());
    }

    @Test
    public void givesTheThreeDaysOneTextSize() throws Exception {
        View wide = show("three", TODO, TODAY, 360, 200);
        float size = ((TextView) wide.findViewById(R.id.widget_today).findViewById(R.id.title)).getTextSize();
        for (int id : new int[] { R.id.widget_yesterday, R.id.widget_tomorrow }) {
            assertEquals(size, ((TextView) wide.findViewById(id).findViewById(R.id.title)).getTextSize(), 0);
        }
        assertEquals("Minimum done", wide.findViewById(R.id.widget_yesterday).findViewById(R.id.ring).getContentDescription());
    }

    private View show(String name, String data, LocalDate today, int width, int height) throws Exception {
        return draw(name, TrainingWidget.build(context, data == null ? null : data.replace('\'', '"'), today, width, height), width, height);
    }

    private View draw(String name, RemoteViews views, int width, int height) throws Exception {
        FrameLayout parent = new FrameLayout(context);
        View view = views.apply(context, parent);
        parent.addView(view);
        float density = context.getResources().getDisplayMetrics().density;
        int w = Math.round(width * density);
        int h = Math.round(height * density);
        parent.measure(View.MeasureSpec.makeMeasureSpec(w, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(h, View.MeasureSpec.EXACTLY));
        parent.layout(0, 0, w, h);
        Bitmap bitmap = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        parent.draw(new Canvas(bitmap));
        File folder = new File("build/widget");
        folder.mkdirs();
        try (FileOutputStream out = new FileOutputStream(new File(folder, name + ".png"))) {
            bitmap.compress(Bitmap.CompressFormat.PNG, 100, out);
        }
        return view;
    }

    private static String text(View view, int id) {
        TextView found = view.findViewById(id);
        return found == null || found.getVisibility() != View.VISIBLE ? null : found.getText().toString();
    }

    @Test
    public void showsMoreAsItGetsBigger() throws Exception {
        View tiny = show("todo-1x1", TODO, TODAY, 57, 102);
        assertNull(text(tiny, R.id.title));
        assertEquals("Easy run. 15 min to do", tiny.findViewById(R.id.ring).getContentDescription());
        View small = show("todo-3x1", TODO, TODAY, 203, 102);
        assertEquals("Easy run", text(small, R.id.title));
        assertEquals("Running · easy day", text(small, R.id.detail));
        View medium = show("todo-4x2", TODO, TODAY, 276, 220);
        assertEquals("Running · easy day", text(medium, R.id.label));
        assertNull(medium.findViewById(R.id.widget_tomorrow));
        for (int[] size : new int[][] { { 360, 160 }, { 360, 220 }, { 130, 456 } }) {
            View large = show("todo-large-" + size[0] + "x" + size[1], TODO, TODAY, size[0], size[1]);
            assertEquals("Upper + core", text(large.findViewById(R.id.widget_tomorrow), R.id.title));
        }
    }

    @Test
    public void turnsIntoTheSummaryWhenDone() throws Exception {
        show("done-1x1", GARMIN, TODAY, 57, 102);
        assertEquals("27:31 · 5.02 km", text(show("done-3x1", GARMIN, TODAY, 203, 102), R.id.detail));
        assertEquals("Minimum done", text(show("typed-3x1", TYPED, TODAY, 203, 102), R.id.detail));
        View medium = show("done-4x2", GARMIN, TODAY, 276, 220);
        assertEquals("Run", text(medium, R.id.title));
        assertEquals("27:31\nTime", text(medium, R.id.stat0));
        assertEquals("152 bpm\nAvg heart rate", text(medium, R.id.stat3));
        show("done-2x2", GARMIN, TODAY, 130, 220);
        show("done-large-360x160", GARMIN, TODAY, 360, 160);
        show("done-large-360x220", GARMIN, TODAY, 360, 220);
        show("done-large-130x456", GARMIN, TODAY, 130, 456);
        show("long-title", GARMIN.replace("'title':'Run'", "'title':'Treadmill run'"), TODAY, 360, 220);
        assertEquals("Bench press 3×5 80kg\nPlank 3×30 sec", text(show("typed-4x2", TYPED, TODAY, 276, 220), R.id.detail));
    }

    @Test
    @Config(qualifiers = "night-xhdpi")
    public void keepsItsColourWhenDone() throws Exception {
        View view = show("night-done", GARMIN, TODAY, 276, 220);
        assertEquals(context.getColor(R.color.running), backgroundColor(view.findViewById(R.id.card)));
        assertEquals("Minimum done, 27 minutes", view.findViewById(R.id.ring).getContentDescription().toString());
    }

    @Test
    public void fitsWithLargeText() throws Exception {
        context.getResources().getConfiguration().fontScale = 1.5f;
        context.getResources().updateConfiguration(context.getResources().getConfiguration(), null);
        show("big-text-todo", TODO, TODAY, 276, 220);
        show("big-text-done", GARMIN, TODAY, 276, 220);
        show("big-text-large", GARMIN, TODAY, 360, 220);
        show("big-text-3x1", TODO, TODAY, 203, 102);
    }

    @Test
    public void staysReadableWhenThePhoneTurnsDark() throws Exception {
        RemoteViews views = TrainingWidget.build(context, GARMIN.replace('\'', '"'), TODAY, 276, 220);
        RuntimeEnvironment.setQualifiers("+night");
        View view = views.apply(context, new FrameLayout(context));
        int text = ((TextView) view.findViewById(R.id.title)).getCurrentTextColor();
        assertEquals(context.getColor(R.color.on_type), text);
        assertEquals(context.getColor(R.color.running), backgroundColor(view.findViewById(R.id.card)));
    }

    private static int backgroundColor(View view) {
        view.layout(0, 0, 100, 100);
        Bitmap bitmap = Bitmap.createBitmap(100, 100, Bitmap.Config.ARGB_8888);
        view.getBackground().setBounds(0, 0, 100, 100);
        view.getBackground().draw(new Canvas(bitmap));
        return bitmap.getPixel(50, 50);
    }

    @Test
    public void doesNotPileUpCards() throws Exception {
        RemoteViews views = TrainingWidget.build(context, GARMIN.replace('\'', '"'), TODAY, 360, 220);
        View view = views.apply(context, new FrameLayout(context));
        views.reapply(context, view);
        assertEquals(1, ((ViewGroup) view.findViewById(R.id.widget_today)).getChildCount());
        assertEquals(1, ((ViewGroup) view.findViewById(R.id.widget_tomorrow)).getChildCount());
    }

    @Test
    public void movesOnByItself() throws Exception {
        View next = show("next-day", GARMIN, TODAY.plusDays(1), 276, 220);
        assertEquals("Upper + core", text(next, R.id.title));
        View after = show("after-program", GARMIN, TODAY.plusDays(2), 360, 220);
        assertEquals("S2OH technique + upper", text(after.findViewById(R.id.widget_today), R.id.title));
        assertEquals("No session", text(after.findViewById(R.id.widget_tomorrow), R.id.title));
        View part = show("part-3x1", PART, TODAY, 203, 102);
        assertEquals("6 min to go", part.findViewById(R.id.ring).getContentDescription());
        // What was done today is yesterday's a day later.
        View wide = show("next-day-wide", GARMIN, TODAY.plusDays(1), 360, 220);
        assertEquals("Run", text(wide.findViewById(R.id.widget_yesterday), R.id.title));
        View missed = show("missed-wide", TODO, TODAY.plusDays(1), 360, 220);
        assertEquals("Easy run", text(missed.findViewById(R.id.widget_yesterday), R.id.title));
        assertEquals("0 minutes done", missed.findViewById(R.id.widget_yesterday).findViewById(R.id.ring).getContentDescription());
    }

    @Test
    public void drawsEachPattern() throws Exception {
        for (String type : new String[] { "running", "powerlifting", "calisthenics", "bodybuilding", "yoga", "conditioning" }) {
            // Saved by the version before this one.
            String day = "'title':'Metcon familiarisation','type':'" + type + "','label':'" + type + "'}";
            String data = "{'minimumMinutes':15,'days':[{'date':'2026-12-30'," + day + ",{'date':'2026-12-31'," + day + "],'today':{'date':'2026-12-30','done':0,'title':'','stats':[],'lines':[]}}";
            show("type-" + type, data, TODAY, 360, 220);
        }
    }

    @Test
    public void opensTheDayOfEachCard() {
        // Different addresses, or Android would use one of them for all.
        for (int days = -1; days <= 1; days++) {
            LocalDate date = TODAY.plusDays(days);
            assertEquals("quarter://day/" + date, Shadows.shadowOf(TrainingWidget.open(context, date)).getSavedIntent().getDataString());
        }
    }

    private View time(String name, String data, LocalDate today, int width, int height) throws Exception {
        return draw(name, TimeWidget.build(context, data == null ? null : data.replace('\'', '"'), today, width, height), width, height);
    }

    @Test
    public void showsTheMinutesOfToday() throws Exception {
        assertEquals("27 minutes trained today", time("time-done", GARMIN, TODAY, 73, 90).findViewById(R.id.ring).getContentDescription());
        time("time-part", PART, TODAY, 73, 73);
        time("time-none", TODO, TODAY, 57, 102);
        time("time-long", GARMIN.replace("27,", "127,"), TODAY, 130, 130);
        assertEquals("Trained today", time("time-ticked", TYPED, TODAY, 73, 90).findViewById(R.id.ring).getContentDescription());
        assertEquals("0 minutes trained today", time("time-next-day", GARMIN, TODAY.plusDays(1), 73, 90).findViewById(R.id.ring).getContentDescription());
        assertNotNull(time("time-empty", null, TODAY, 73, 90));
        for (String type : new String[] { "running", "powerlifting", "calisthenics", "bodybuilding", "yoga", "conditioning" }) {
            time("time-" + type, TODO.replace("'type':'running'", "'type':'" + type + "'"), TODAY, 73, 90);
        }
    }

    @Test
    public void theMinutesAreRound() throws Exception {
        View view = time("time-square", GARMIN, TODAY, 80, 80);
        Bitmap card = ((android.graphics.drawable.BitmapDrawable) ((android.widget.ImageView) view.findViewById(R.id.pattern)).getDrawable()).getBitmap();
        assertEquals(card.getWidth(), card.getHeight());
        assertEquals(0, android.graphics.Color.alpha(card.getPixel(card.getWidth() / 12, card.getHeight() / 12)));
        assertEquals(255, android.graphics.Color.alpha(card.getPixel(card.getWidth() / 2, 2)));
    }

    @Test
    public void survivesMissingOrDamagedData() throws Exception {
        assertNotNull(show("empty", null, TODAY, 276, 110));
        assertNotNull(show("damaged", "{'days':[]}", TODAY, 276, 110));
    }
}
