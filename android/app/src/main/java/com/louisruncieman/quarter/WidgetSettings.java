package com.louisruncieman.quarter;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProviderInfo;
import android.content.Context;
import android.content.Intent;
import android.graphics.Insets;
import android.graphics.Typeface;
import android.os.Build;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowInsets;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Android opens this when a circle or a card is put on the home screen, or to change it later. It shows
 * every choice as it would look, with today's numbers. One tap chooses it.
 */
public class WidgetSettings extends Activity {

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        int id = getIntent().getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID);
        // Going back without a choice puts no widget there, or leaves it as it was.
        setResult(RESULT_CANCELED, new Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id));
        AppWidgetProviderInfo info = AppWidgetManager.getInstance(this).getAppWidgetInfo(id);
        if (info == null) {
            finish();
            return;
        }
        boolean isCircle = TimeWidget.class.getName().equals(info.provider.getClassName());
        setContentView(page(this, isCircle, WidgetChoice.of(this, id, isCircle), TrainingWidget.data(this), LocalDate.now(), (kind) -> choose(id, isCircle, kind)));
    }

    private void choose(int id, boolean isCircle, String kind) {
        WidgetChoice.set(this, id, isCircle, kind);
        WidgetChoice.update(this, AppWidgetManager.getInstance(this), id, isCircle);
        // For the change at midnight, in case this is the first one.
        TrainingWidget.updateAll(this);
        setResult(RESULT_OK, new Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id));
        finish();
    }

    interface Chosen {
        void choose(String kind);
    }

    static View page(Context context, boolean isCircle, String current, String data, LocalDate today, Chosen chosen) {
        int ink = context.getColor(R.color.on_page);
        LinearLayout list = new LinearLayout(context);
        list.setOrientation(LinearLayout.VERTICAL);
        int edge = dp(context, 16);
        list.setPadding(edge, edge, edge, edge);
        TextView title = text(context, "What should it show?", 26, ink);
        title.setTypeface(Typeface.create("sans-serif-black", Typeface.NORMAL));
        title.setPadding(0, dp(context, 8), 0, dp(context, 16));
        if (Build.VERSION.SDK_INT >= 28) title.setAccessibilityHeading(true);
        list.addView(title);

        List<View> choices = new ArrayList<>();
        for (Map.Entry<String, String> choice : (isCircle ? WidgetChoice.CIRCLES : WidgetChoice.CARDS).entrySet()) {
            String kind = choice.getKey();
            choices.add(choice(context, isCircle, kind, choice.getValue(), kind.equals(current), data, today, chosen));
        }
        int columns = isCircle ? 3 : 1;
        for (int start = 0; start < choices.size(); start += columns) {
            LinearLayout row = new LinearLayout(context);
            for (int i = start; i < start + columns; i++) {
                View item = i < choices.size() ? choices.get(i) : new View(context);
                row.addView(item, new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1));
            }
            list.addView(row);
        }

        ScrollView page = new ScrollView(context);
        page.setBackgroundColor(context.getColor(R.color.page));
        page.setClipToPadding(false);
        page.setOnApplyWindowInsetsListener((view, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                Insets edges = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                view.setPadding(edges.left, edges.top, edges.right, edges.bottom);
            } else {
                view.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(), insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            }
            return insets;
        });
        page.addView(list);
        return page;
    }

    private static View choice(Context context, boolean isCircle, String kind, String name, boolean isCurrent, String data, LocalDate today, Chosen chosen) {
        LinearLayout item = new LinearLayout(context);
        item.setOrientation(LinearLayout.VERTICAL);
        item.setGravity(isCircle ? Gravity.CENTER_HORIZONTAL : Gravity.START);
        item.setPadding(0, 0, 0, dp(context, 20));
        item.setClickable(true);
        item.setFocusable(true);
        item.setContentDescription(isCurrent ? name + ", chosen" : name);
        item.setOnClickListener((view) -> chosen.choose(kind));

        int width = isCircle ? 88 : Math.min(400, context.getResources().getConfiguration().screenWidthDp - 32);
        int height = isCircle ? 88 : kind.equals("analytics") ? 200 : kind.equals("week") ? 110 : kind.equals("full") ? 230 : 150;
        Picture picture = new Picture(context);
        picture.addView(WidgetChoice.draw(context, isCircle, kind, data, today, width, height).apply(context, picture));
        item.addView(picture, new LinearLayout.LayoutParams(dp(context, width), dp(context, height)));
        TextView label = text(context, isCurrent ? "✓ " + name : name, 15, context.getColor(R.color.on_page));
        label.setTypeface(Typeface.create("sans-serif-medium", isCurrent ? Typeface.BOLD : Typeface.NORMAL));
        label.setPadding(0, dp(context, 6), 0, 0);
        label.setGravity(isCircle ? Gravity.CENTER : Gravity.START);
        item.addView(label);
        return item;
    }

    private static TextView text(Context context, String text, int size, int color) {
        TextView view = new TextView(context);
        view.setText(text);
        view.setTextSize(TypedValue.COMPLEX_UNIT_SP, size);
        view.setTextColor(color);
        return view;
    }

    private static int dp(Context context, int size) {
        return Math.round(size * context.getResources().getDisplayMetrics().density);
    }

    /** A widget to look at. Without this, a tap would open the app, as on the home screen. */
    private static class Picture extends FrameLayout {

        Picture(Context context) {
            super(context);
            setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
            setDescendantFocusability(FOCUS_BLOCK_DESCENDANTS);
        }

        @Override
        public boolean onInterceptTouchEvent(MotionEvent event) {
            return true;
        }
    }
}
