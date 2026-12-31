package com.louisruncieman.fitnessapp;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Typeface;
import android.os.Bundle;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.StaticLayout;
import android.text.TextPaint;
import android.text.style.RelativeSizeSpan;
import android.view.View;
import android.widget.RemoteViews;
import java.time.LocalDate;
import java.time.ZoneId;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * The home screen widget. It shows more as it gets bigger: the ring, today's workout, its details or
 * what was done, and then tomorrow as well. It works from what the app last saved, so it can move on
 * to the next day by itself.
 */
public class TrainingWidget extends AppWidgetProvider {

    private static final String DATA = "data";
    private static final String NEW_DAY = "com.louisruncieman.fitnessapp.NEW_DAY";
    private static final int[] STATS = { R.id.stat0, R.id.stat1, R.id.stat2, R.id.stat3 };

    /** Saves what the app knows and shows it. */
    static void save(Context context, String data) {
        context.getSharedPreferences("widget", Context.MODE_PRIVATE).edit().putString(DATA, data).apply();
        updateAll(context);
    }

    private static void updateAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, TrainingWidget.class));
        for (int id : ids) update(context, manager, id);
        if (ids.length > 0) updateAfterMidnight(context);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        String action = intent.getAction();
        boolean isNewTime = Intent.ACTION_TIME_CHANGED.equals(action) || Intent.ACTION_TIMEZONE_CHANGED.equals(action);
        if (isNewTime || NEW_DAY.equals(action)) updateAll(context);
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        updateAll(context);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        update(context, manager, id);
    }

    @Override
    public void onDisabled(Context context) {
        context.getSystemService(AlarmManager.class).cancel(updateIntent(context));
    }

    /** Does not wake the phone: being right when the screen is next on is enough. */
    private static void updateAfterMidnight(Context context) {
        long midnight = LocalDate.now().plusDays(1).atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli();
        context.getSystemService(AlarmManager.class).setWindow(AlarmManager.RTC, midnight + 1000, 10 * 60_000, updateIntent(context));
    }

    private static PendingIntent updateIntent(Context context) {
        Intent intent = new Intent(context, TrainingWidget.class).setAction(NEW_DAY);
        return PendingIntent.getBroadcast(context, 0, intent, PendingIntent.FLAG_IMMUTABLE);
    }

    private static void update(Context context, AppWidgetManager manager, int id) {
        Bundle options = manager.getAppWidgetOptions(id);
        // The size when the phone is upright.
        int width = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH);
        int height = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT);
        // Some launchers say 0 until the widget has been laid out.
        if (width <= 0) width = 250;
        if (height <= 0) height = 110;
        String data = context.getSharedPreferences("widget", Context.MODE_PRIVATE).getString(DATA, null);
        RemoteViews views = build(context, data, LocalDate.now(), width, height);
        Intent open = new Intent(context, MainActivity.class).setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
        views.setOnClickPendingIntent(R.id.widget, PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_IMMUTABLE));
        manager.updateAppWidget(id, views);
    }

    /** Sizes are in dp. */
    static RemoteViews build(Context context, String data, LocalDate today, int width, int height) {
        try {
            if (data != null) return build(context, new JSONObject(data), today, width, height);
        } catch (JSONException e) {
            // Opening the app saves it again, which is also what the empty widget says.
        }
        return new RemoteViews(context.getPackageName(), R.layout.widget_empty);
    }

    private static RemoteViews build(Context context, JSONObject data, LocalDate today, int width, int height) throws JSONException {
        boolean wide = width >= 320 && height >= 130;
        boolean tall = height >= 280 && width >= 120;
        if (!wide && !tall) {
            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_one);
            put(views, R.id.widget_today, day(context, data, today, true, width, height));
            return views;
        }
        // Next to each other if there is room for that, or else below each other.
        int cardWidth = wide ? (width - 8) / 2 : width;
        int cardHeight = wide ? height : (height - 8) / 2;
        RemoteViews views = new RemoteViews(context.getPackageName(), wide ? R.layout.widget_wide : R.layout.widget_tall);
        put(views, R.id.widget_today, day(context, data, today, true, cardWidth, cardHeight));
        put(views, R.id.widget_tomorrow, day(context, data, today.plusDays(1), false, cardWidth, cardHeight));
        return views;
    }

    /** The launcher reuses what is on screen, so without clearing it cards would pile up. */
    private static void put(RemoteViews views, int container, RemoteViews card) {
        views.removeAllViews(container);
        views.addView(container, card);
    }

    private static RemoteViews day(Context context, JSONObject data, LocalDate date, boolean isToday, int width, int height)
        throws JSONException {
        JSONObject plan = find(data.getJSONArray("days"), date);
        JSONObject log = data.getJSONObject("today");
        // Yesterday's log says nothing about today.
        if (!isToday || !log.getString("date").equals(date.toString())) log = new JSONObject();
        double done = log.optDouble("done", 0);
        int minimum = data.getInt("minimumMinutes");
        boolean isDone = done >= 1;

        String type = plan == null ? "" : plan.getString("type");
        String name = context.getPackageName();
        int layout;
        if (width < 110 || height < 50) layout = R.layout.widget_tiny;
        else if (height < 130) layout = R.layout.widget_small;
        else if (!isDone) layout = R.layout.widget_plan;
        else layout = log.getJSONArray("stats").length() > 0 ? R.layout.widget_summary : R.layout.widget_lines;
        RemoteViews views = new RemoteViews(name, layout);

        // A finished day turns into the box from the app.
        boolean isBox = isDone && layout != R.layout.widget_tiny && layout != R.layout.widget_small;
        // The box is the opposite of the phone's mode, as in the app. Its colours are fixed together here:
        // the launcher would look up only some of them again when the mode changes.
        boolean isNight = (context.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        boolean hasType = !isBox && !type.isEmpty();
        int background = hasType ? backgroundOf(type) : isNight ? R.drawable.widget_box_light : R.drawable.widget_box_dark;
        int cardColor = context.getColor(hasType ? colorOf(type) : isNight ? R.color.box_light : R.color.box_dark);
        int text = context.getColor(hasType ? textOf(type) : isNight ? R.color.box_dark : R.color.box_light);
        views.setInt(R.id.card, "setBackgroundResource", background);

        String title = plan == null ? "No session planned" : plan.getString("title");
        String least = plan == null ? "At least " + minimum + " minutes, and make it hard." : plan.getString("minimum");
        String status = isDone ? "Minimum done" : done > 0 ? (minimum - log.optInt("minutes")) + " min to go" : minimum + " min to do";

        if (isToday) {
            int fill = isBox ? context.getColor(R.color.accent) : text;
            int mark = isBox ? context.getColor(R.color.on_running) : cardColor;
            int size = layout == R.layout.widget_tiny ? Math.min(width, height) : 44;
            float density = context.getResources().getDisplayMetrics().density;
            views.setImageViewBitmap(R.id.ring, ring(Math.max(1, Math.round(size * density)), done, minimum, fill, mark));
            views.setContentDescription(R.id.ring, layout == R.layout.widget_tiny ? title + ". " + status : status);
        } else {
            views.setViewVisibility(R.id.ring, View.GONE);
        }
        if (layout == R.layout.widget_tiny) return views;

        views.setTextViewText(R.id.title, isBox ? log.getString("title") : title);
        views.setTextColor(R.id.title, text);
        if (layout == R.layout.widget_summary) {
            showStats(views, log.getJSONArray("stats"), text, Math.round(width / fontScale(context)), Math.round(height / fontScale(context)));
            return views;
        }
        views.setTextColor(R.id.detail, text);
        if (layout == R.layout.widget_small) {
            views.setTextViewText(R.id.detail, isToday ? smallDetail(log, status) : "Tomorrow");
        } else if (layout == R.layout.widget_lines) {
            JSONArray lines = log.getJSONArray("lines");
            StringBuilder list = new StringBuilder();
            for (int i = 0; i < lines.length(); i++) list.append(i == 0 ? "" : "\n").append(lines.getString(i));
            views.setTextViewText(R.id.detail, list);
            views.setInt(R.id.detail, "setMaxLines", linesIn(height - 28 - 44 - 6, 14, context));
        } else {
            views.setTextColor(R.id.label, text);
            String label = plan == null ? "" : plan.getString("label");
            views.setTextViewText(R.id.label, isToday ? label : label.isEmpty() ? "Tomorrow" : "Tomorrow\n" + label);
            int titleHeight = Math.round(titleLines(context, title, width - 28) * 26 * fontScale(context));
            int labelHeight = Math.max(isToday ? 44 : 0, Math.round(32 * fontScale(context)));
            views.setInt(R.id.detail, "setMaxLines", linesIn(height - 28 - labelHeight - titleHeight - 8, 13, context));
            views.setTextViewText(R.id.detail, plan == null ? least : plan.getString("goal") + "\nAt least: " + least);
        }
        return views;
    }

    /** A finished workout's first numbers, such as "27:31 · 5.02 km". */
    private static String smallDetail(JSONObject log, String status) throws JSONException {
        JSONArray stats = log.optJSONArray("stats");
        if (log.optDouble("done", 0) < 1 || stats == null || stats.length() == 0) return status;
        StringBuilder text = new StringBuilder();
        for (int i = 0; i < Math.min(2, stats.length()); i++) {
            JSONObject stat = stats.getJSONObject(i);
            text.append(i == 0 ? "" : " · ").append(stat.getString("value"));
            if (stat.has("unit")) text.append(" ").append(stat.getString("unit"));
        }
        return text.toString();
    }

    private static float fontScale(Context context) {
        return context.getResources().getConfiguration().fontScale;
    }

    /** How many whole lines fit, because a TextView would show half a line at the end. */
    private static int linesIn(int height, int textSize, Context context) {
        return Math.max(1, (int) (height / (textSize * 1.2f * fontScale(context))));
    }

    private static int titleLines(Context context, String title, int width) {
        TextPaint paint = new TextPaint();
        paint.setTypeface(Typeface.create("sans-serif-black", Typeface.NORMAL));
        paint.setTextSize(21 * fontScale(context));
        return Math.min(2, StaticLayout.Builder.obtain(title, 0, title.length(), paint, Math.max(1, width)).build().getLineCount());
    }

    private static JSONObject find(JSONArray days, LocalDate date) throws JSONException {
        for (int i = 0; i < days.length(); i++) {
            if (days.getJSONObject(i).getString("date").equals(date.toString())) return days.getJSONObject(i);
        }
        return null;
    }

    /** Two rows of two. In a narrow or low widget only the first ones fit. */
    private static void showStats(RemoteViews views, JSONArray stats, int color, int width, int height) throws JSONException {
        boolean isNarrow = width < 160;
        int fits = isNarrow ? 2 : height < 165 ? 2 : 4;
        for (int i = 0; i < STATS.length; i++) {
            // One in each row if narrow.
            int index = isNarrow ? (i % 2 == 0 ? i / 2 : STATS.length) : i;
            if (index >= Math.min(fits, stats.length())) {
                views.setViewVisibility(STATS[i], isNarrow || index >= fits ? View.GONE : View.INVISIBLE);
                continue;
            }
            JSONObject stat = stats.getJSONObject(index);
            SpannableStringBuilder text = new SpannableStringBuilder(stat.getString("value"));
            int end = text.length();
            if (stat.has("unit")) text.append(" ").append(stat.getString("unit"));
            text.append("\n").append(stat.getString("label").replace("Average heart rate", width < 250 ? "Avg HR" : "Avg heart rate"));
            text.setSpan(new RelativeSizeSpan(0.55f), end, text.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
            views.setTextViewText(STATS[i], text);
            views.setTextColor(STATS[i], color);
        }
    }

    /** The quarter ring with the minutes to do, or a filled one with a tick. */
    private static Bitmap ring(int size, double done, int minutes, int color, int mark) {
        Bitmap bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bitmap);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        paint.setColor(color);
        float middle = size / 2f;
        float line = size * 0.11f;
        if (done >= 1) {
            canvas.drawCircle(middle, middle, middle, paint);
            Path tick = new Path();
            tick.moveTo(size * 0.29f, size * 0.52f);
            tick.lineTo(size * 0.44f, size * 0.67f);
            tick.lineTo(size * 0.72f, size * 0.36f);
            paint.setColor(mark);
            paint.setStyle(Paint.Style.STROKE);
            paint.setStrokeWidth(line);
            paint.setStrokeCap(Paint.Cap.ROUND);
            paint.setStrokeJoin(Paint.Join.ROUND);
            canvas.drawPath(tick, paint);
            return bitmap;
        }
        paint.setTypeface(Typeface.create("sans-serif-black", Typeface.NORMAL));
        paint.setTextAlign(Paint.Align.CENTER);
        paint.setTextSize(size * 0.42f);
        canvas.drawText(String.valueOf(minutes), middle, middle - (paint.ascent() + paint.descent()) / 2, paint);
        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeWidth(line);
        paint.setAlpha(70);
        canvas.drawCircle(middle, middle, middle - line / 2, paint);
        paint.setAlpha(255);
        canvas.drawArc(line / 2, line / 2, size - line / 2, size - line / 2, -90, (float) (360 * done), false, paint);
        return bitmap;
    }

    private static int backgroundOf(String type) {
        switch (type) {
            case "running": return R.drawable.widget_running;
            case "powerlifting": return R.drawable.widget_powerlifting;
            case "calisthenics": return R.drawable.widget_calisthenics;
            case "bodybuilding": return R.drawable.widget_bodybuilding;
            case "yoga": return R.drawable.widget_yoga;
            default: return R.drawable.widget_conditioning;
        }
    }

    private static int colorOf(String type) {
        switch (type) {
            case "running": return R.color.running;
            case "powerlifting": return R.color.powerlifting;
            case "calisthenics": return R.color.calisthenics;
            case "bodybuilding": return R.color.bodybuilding;
            case "yoga": return R.color.yoga;
            default: return R.color.conditioning;
        }
    }

    private static int textOf(String type) {
        switch (type) {
            case "running": return R.color.on_running;
            case "powerlifting": return R.color.on_powerlifting;
            case "calisthenics": return R.color.on_calisthenics;
            case "bodybuilding": return R.color.on_bodybuilding;
            case "yoga": return R.color.on_yoga;
            default: return R.color.on_conditioning;
        }
    }
}
