package com.louisruncieman.quarter;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.ArrayList;
import org.junit.Before;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.GraphicsMode;
import org.robolectric.Shadows;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, qualifiers = "w360dp-h800dp-xhdpi")
@GraphicsMode(GraphicsMode.Mode.NATIVE)
public class WidgetChoiceTest {

    private static final LocalDate TODAY = LocalDate.of(2026, 12, 31);
    private final Context context = RuntimeEnvironment.getApplication();
    private String data;

    @Before
    public void read() throws Exception {
        try (InputStream in = getClass().getResourceAsStream("/widget.json")) {
            data = new String(in.readAllBytes(), StandardCharsets.UTF_8);
        }
    }

    private String says(String kind) {
        return says(kind, TODAY);
    }

    private String says(String kind, LocalDate today) {
        View view = WidgetChoice.draw(context, true, kind, data, today, 73, 90).apply(context, new FrameLayout(context));
        return view.findViewById(kind.equals("minutes") ? R.id.ring : R.id.drawing).getContentDescription().toString();
    }

    @Test
    public void showsEachCircle() {
        assertEquals("27 minutes trained today", says("minutes"));
        assertEquals("2 days in a row", says("streak"));
        assertEquals("2 days trained this week", says("days"));
        assertEquals("6:40 hours of sleep last night", says("sleep"));
        assertEquals("Sleep score 81", says("score"));
        assertEquals("Body Battery 64 at 18:05", says("battery"));
        assertEquals("7,421 steps today, when the app was last open", says("steps"));
        assertEquals("VO2 max 50", says("vo2"));
        // Two days on, only what moves slowly is still right.
        LocalDate later = TODAY.plusDays(2);
        assertEquals("Days trained this week are not known yet", says("days", later));
        assertEquals("Today’s steps are not known yet", says("steps", later));
        assertEquals("VO2 max 50", says("vo2", later));
    }

    @Test
    public void keepsAChoiceForEachWidget() {
        // One from before there was a choice.
        assertEquals("minutes", WidgetChoice.of(context, 1, true));
        assertEquals("today", WidgetChoice.of(context, 2, false));
        WidgetChoice.set(context, 1, true, "steps");
        WidgetChoice.set(context, 2, false, "week");
        WidgetChoice.set(context, 9, true, "vo2");
        // One call for each kind. A new number can be another one's old number.
        WidgetChoice.move(context, new int[] { 1 }, new int[] { 2 }, true);
        WidgetChoice.move(context, new int[] { 2 }, new int[] { 3 }, false);
        assertEquals("steps", WidgetChoice.of(context, 2, true));
        assertEquals("week", WidgetChoice.of(context, 3, false));
        assertEquals("vo2", WidgetChoice.of(context, 9, true));
        WidgetChoice.forget(context, new int[] { 2 }, true);
        assertEquals("minutes", WidgetChoice.of(context, 2, true));
    }

    /** Also draws the page to build/widget. */
    private View page(boolean isCircle, String current, WidgetSettings.Chosen chosen) throws Exception {
        View page = WidgetSettings.page(context, isCircle, current, data, TODAY, chosen);
        page.measure(View.MeasureSpec.makeMeasureSpec(720, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(isCircle ? 1000 : 2700, View.MeasureSpec.EXACTLY));
        page.layout(0, 0, page.getMeasuredWidth(), page.getMeasuredHeight());
        Bitmap bitmap = Bitmap.createBitmap(page.getWidth(), page.getHeight(), Bitmap.Config.ARGB_8888);
        page.draw(new Canvas(bitmap));
        new File("build/widget").mkdirs();
        try (FileOutputStream out = new FileOutputStream("build/widget/choose-" + (isCircle ? "circle" : "card") + ".png")) {
            bitmap.compress(Bitmap.CompressFormat.PNG, 100, out);
        }
        return page;
    }

    private static View named(View page, String name) {
        ArrayList<View> found = new ArrayList<>();
        page.findViewsWithText(found, name, View.FIND_VIEWS_WITH_CONTENT_DESCRIPTION);
        return found.get(0);
    }

    @Test
    public void choosesWithOneTap() throws Exception {
        String[] kind = { "" };
        named(page(true, "streak", (chosen) -> kind[0] = chosen), "Sleep score").performClick();
        assertEquals("score", kind[0]);
        View cards = page(false, "today", (chosen) -> kind[0] = chosen);
        named(cards, "Today’s training, chosen").performClick();
        assertEquals("today", kind[0]);
        // The picture does not open the app.
        assertFalse(((ViewGroup) ((ViewGroup) named(cards, "Running")).getChildAt(0)).performClick());
    }

    @Test
    public void addsTheWidgetOnlyOnceSomethingIsChosen() {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int id = Shadows.shadowOf(manager).createWidget(TimeWidget.class, R.layout.widget_time_empty);
        android.appwidget.AppWidgetProviderInfo info = new android.appwidget.AppWidgetProviderInfo();
        info.provider = new ComponentName(context, TimeWidget.class);
        Shadows.shadowOf(manager).addBoundWidget(id, info);
        Intent intent = new Intent(context, WidgetSettings.class).putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id);
        WidgetSettings settings = Robolectric.buildActivity(WidgetSettings.class, intent).setup().get();
        assertEquals(Activity.RESULT_CANCELED, Shadows.shadowOf(settings).getResultCode());
        named(settings.getWindow().getDecorView(), "Steps").performClick();
        assertEquals(Activity.RESULT_OK, Shadows.shadowOf(settings).getResultCode());
        assertEquals(id, Shadows.shadowOf(settings).getResultIntent().getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, 0));
        assertEquals("steps", WidgetChoice.of(context, id, true));
    }
}
