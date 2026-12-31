package com.louisruncieman.fitnessapp;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;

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
        "{'date':'2026-12-30','title':'Easy run','type':'running','label':'Running · easy day','goal':'15–20 min relaxed conversational jog.','minimum':'15 min run at a pushing pace. No walking.'}," +
        "{'date':'2026-12-31','title':'Upper + core','type':'calisthenics','label':'Calisthenics · easy day','goal':'15–20 min upper body and core circuit.','minimum':'15 min: rounds of 15 push-ups, 20 dumbbell rows, 30 sec plank.'}," +
        "{'date':'2027-01-01','title':'S2OH technique + upper','type':'powerlifting','label':'Powerlifting · solid day','goal':'5 min split jerk drills, S2OH 5×3 at RPE 6–7, DB bench 2×8 easy.','minimum':'15 min technique and light S2OH sets.'}]";
    private static final String TODO = "{" + DAYS + ",'today':{'date':'2026-12-30','done':0,'title':'Easy run','stats':[],'lines':[]}}";
    private static final String PART = "{" + DAYS + ",'today':{'date':'2026-12-30','done':0.6,'minutes':9,'title':'Run','stats':[],'lines':[]}}";
    private static final String GARMIN =
        "{" + DAYS + ",'today':{'date':'2026-12-30','done':1,'minutes':27,'title':'Run','lines':[],'stats':[" +
        "{'label':'Time','value':'27:31'},{'label':'Distance','value':'5.02','unit':'km'},{'label':'Pace','value':'5:29','unit':'/km'},{'label':'Average heart rate','value':'152','unit':'bpm'}]}}";
    private static final String TYPED =
        "{" + DAYS + ",'today':{'date':'2026-12-30','done':1,'title':'Gym','stats':[],'lines':['Bench press 3×5 80kg','Plank 3×30 sec']}}";

    private final Context context = RuntimeEnvironment.getApplication();

    private View show(String name, String data, LocalDate today, int width, int height) throws Exception {
        FrameLayout parent = new FrameLayout(context);
        View view = TrainingWidget.build(context, data == null ? null : data.replace('\'', '"'), today, width, height).apply(context, parent);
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
        assertEquals("15 min to do", text(small, R.id.detail));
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
        assertEquals("Bench press 3×5 80kg\nPlank 3×30 sec", text(show("typed-4x2", TYPED, TODAY, 276, 220), R.id.detail));
    }

    @Test
    @Config(qualifiers = "night-xhdpi")
    public void isWhiteWhenDoneInDarkMode() throws Exception {
        show("night-done", GARMIN, TODAY, 276, 220);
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
        assertEquals(context.getColor(R.color.box_light), text);
        assertEquals(context.getColor(R.color.box_dark), backgroundColor(view.findViewById(R.id.card)));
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
        assertEquals("S2OH technique + upper", text(after, R.id.title));
        assertEquals("No session planned", text(after.findViewById(R.id.widget_tomorrow), R.id.title));
        assertEquals("6 min to go", text(show("part-3x1", PART, TODAY, 203, 102), R.id.detail));
    }

    @Test
    public void survivesMissingOrDamagedData() throws Exception {
        assertNotNull(show("empty", null, TODAY, 276, 110));
        assertNotNull(show("damaged", "{'days':[]}", TODAY, 276, 110));
    }
}
