package com.louisruncieman.quarter;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.view.View;
import android.widget.FrameLayout;
import java.io.File;
import java.io.FileOutputStream;
import java.time.LocalDate;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.GraphicsMode;

/** Also draws each one to build/widget, to look at without a phone. */
@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, qualifiers = "xhdpi")
@GraphicsMode(GraphicsMode.Mode.NATIVE)
public class StatWidgetsTest {

    /** A Thursday. */
    private static final LocalDate TODAY = LocalDate.of(2026, 12, 31);
    private static final String BARS = "'bars':[0.6,0.9,0.55,0.75,1,0.6,0.7,0.45]}";
    private static final String DATA = (
        "{'minimumMinutes':15,'days':[{'date':'2026-12-31','title':'Upper + core','type':'calisthenics','label':''},{'date':'2027-01-01','title':'S2OH','type':'powerlifting','label':''}],'logs':[]," +
        "'numbers':{'date':'2026-12-31','streak':13,'isDone':true,'sleep':'6:40','battery':{'value':64,'at':'18:05'},'week':[" +
        "{'date':'2026-12-27','done':true,'minutes':40,'type':'yoga'},{'date':'2026-12-28','done':true,'minutes':27.5,'type':'running'},{'date':'2026-12-29','done':true,'minutes':42,'type':'powerlifting'}," +
        "{'date':'2026-12-30','done':false,'minutes':0},{'date':'2026-12-31','done':true,'minutes':25,'type':'calisthenics'}],'cards':[" +
        "{'page':'training','title':'Training','value':'2 h 5','line':'this week'," + BARS + ",{'page':'running','title':'Running','value':'52.5 km','line':'last 4 weeks'," + BARS +
        ",{'page':'strength','title':'Strength','value':'160 kg','line':'Squat, estimated max'," + BARS + ",{'page':'recovery','title':'Recovery','value':'7 h 6','line':'of sleep a night, last 7 days'," + BARS + "]}}"
    ).replace('\'', '"');

    private final Context context = RuntimeEnvironment.getApplication();

    private View draw(String name, StatWidgets.Base widget, String data, LocalDate today, int width, int height) throws Exception {
        FrameLayout parent = new FrameLayout(context);
        View view = widget.build(context, data, today, width, height).apply(context, parent);
        parent.addView(view);
        parent.measure(View.MeasureSpec.makeMeasureSpec(width * 2, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(height * 2, View.MeasureSpec.EXACTLY));
        parent.layout(0, 0, width * 2, height * 2);
        Bitmap bitmap = Bitmap.createBitmap(width * 2, height * 2, Bitmap.Config.ARGB_8888);
        parent.draw(new Canvas(bitmap));
        new File("build/widget").mkdirs();
        try (FileOutputStream out = new FileOutputStream("build/widget/stat-" + name + ".png")) {
            bitmap.compress(Bitmap.CompressFormat.PNG, 100, out);
        }
        return view;
    }

    private String says(View view) {
        return view.findViewById(R.id.drawing).getContentDescription().toString();
    }

    @Test
    public void showsTheWeek() throws Exception {
        assertEquals("1 h 35 this week, 3 days done, 13 in a row", says(draw("week", new StatWidgets.Week(), DATA, TODAY, 360, 110)));
        draw("week-low", new StatWidgets.Week(), DATA, TODAY, 360, 60);
        draw("week-small", new StatWidgets.Week(), DATA, TODAY, 170, 102);
        // Yesterday was done, so the streak still stands. After another day there is no telling.
        assertEquals("1 h 35 this week, 3 days done, 13 in a row", says(draw("week-next", new StatWidgets.Week(), DATA, TODAY.plusDays(1), 360, 110)));
        assertEquals("– this week, 0 days done, – in a row", says(draw("week-later", new StatWidgets.Week(), DATA, TODAY.plusDays(4), 360, 110)));
    }

    @Test
    public void showsTheAnalytics() throws Exception {
        View view = draw("analytics", new StatWidgets.Analytics(), DATA, TODAY, 360, 220);
        assertEquals("Running: 52.5 km, last 4 weeks", view.findViewById(R.id.tile1).getContentDescription());
        draw("analytics-low", new StatWidgets.Analytics(), DATA, TODAY, 360, 110);
        View later = draw("analytics-later", new StatWidgets.Analytics(), DATA, TODAY.plusDays(1), 360, 220);
        assertEquals("Training: 2 h 5, as of 31st Dec", later.findViewById(R.id.tile0).getContentDescription());
    }

    @Test
    public void showsOneSubject() throws Exception {
        draw("running", new StatWidgets.Running(), DATA, TODAY, 176, 220);
        draw("strength", new StatWidgets.Strength(), DATA, TODAY, 176, 220);
        draw("sleep", new StatWidgets.Sleep(), DATA, TODAY, 176, 220);
        draw("running-low", new StatWidgets.Running(), DATA, TODAY, 176, 102);
        draw("running-tiny", new StatWidgets.Running(), DATA, TODAY, 100, 50);
    }

    @Test
    public void showsTheCircles() throws Exception {
        assertEquals("13 days in a row", says(draw("streak", new StatWidgets.StreakCircle(), DATA, TODAY, 73, 90)));
        assertEquals("6:40 hours of sleep last night", says(draw("sleep-circle", new StatWidgets.SleepCircle(), DATA, TODAY, 73, 90)));
        assertEquals("Body Battery 64 at 18:05", says(draw("battery", new StatWidgets.BatteryCircle(), DATA, TODAY, 73, 90)));
        assertEquals("Body Battery is not known yet", says(draw("battery-next", new StatWidgets.BatteryCircle(), DATA, TODAY.plusDays(1), 73, 90)));
    }

    @Test
    public void survivesMissingOrOldData() throws Exception {
        assertNotNull(draw("none", new StatWidgets.Week(), null, TODAY, 360, 110));
        assertNotNull(draw("old", new StatWidgets.StreakCircle(), "{\"minimumMinutes\":15,\"days\":[]}", TODAY, 73, 90));
        assertNotNull(draw("broken", new StatWidgets.Analytics(), "{\"numbers\":{}}", TODAY, 360, 220));
    }
}
