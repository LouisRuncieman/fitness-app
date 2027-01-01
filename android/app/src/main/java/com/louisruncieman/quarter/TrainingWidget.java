package com.louisruncieman.quarter;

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
import android.net.Uri;
import android.os.Bundle;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.StaticLayout;
import android.text.TextPaint;
import android.text.style.RelativeSizeSpan;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;
import java.time.LocalDate;
import java.time.ZoneId;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * The card on the home screen. Its usual one is drawn here, and WidgetChoice has the others. It shows more as it gets bigger: the ring, today's card, and then tomorrow's
 * as well. Across the whole screen there is also yesterday's. A finished day shows what was done. It works from what the app last saved, so it can move
 * on to the next day by itself. TimeWidget is the circle.
 */
public class TrainingWidget extends AppWidgetProvider {

    private static final String DATA = "data";
    private static final String NEW_DAY = "com.louisruncieman.quarter.NEW_DAY";
    private static final int[] STATS = { R.id.stat0, R.id.stat1, R.id.stat2, R.id.stat3 };

    /** Saves what the app knows and shows it. */
    static void save(Context context, String data) {
        context.getSharedPreferences("widget", Context.MODE_PRIVATE).edit().putString(DATA, data).apply();
        updateAll(context);
    }

    static void updateAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, TrainingWidget.class));
        int[] timeIds = manager.getAppWidgetIds(new ComponentName(context, TimeWidget.class));
        for (int id : ids) WidgetChoice.update(context, manager, id, false);
        for (int id : timeIds) WidgetChoice.update(context, manager, id, true);
        int stats = StatWidgets.updateAll(context, manager);
        if (ids.length + timeIds.length + stats > 0) updateAfterMidnight(context);
        else context.getSystemService(AlarmManager.class).cancel(updateIntent(context));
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
        WidgetChoice.update(context, manager, id, false);
    }

    @Override
    public void onDeleted(Context context, int[] ids) {
        WidgetChoice.forget(context, ids, false);
    }

    @Override
    public void onRestored(Context context, int[] from, int[] to) {
        WidgetChoice.move(context, from, to, false);
    }

    @Override
    public void onDisabled(Context context) {
        updateAll(context);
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

    static String data(Context context) {
        return context.getSharedPreferences("widget", Context.MODE_PRIVATE).getString(DATA, null);
    }

    /** In dp, when the phone is upright. Some launchers say 0 until the widget has been laid out. */
    static int sizeOf(Bundle options, boolean isWidth, int usual) {
        int size = options.getInt(isWidth ? AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH : AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT);
        return size > 0 ? size : usual;
    }

    /** Opens the app on this day. App.vue reads the address. */
    static PendingIntent open(Context context, LocalDate date) {
        return open(context, "quarter://day/" + date);
    }

    /** Opens the app on this page. */
    static PendingIntent show(Context context, String page) {
        return open(context, "quarter://show/" + page);
    }

    private static PendingIntent open(Context context, String address) {
        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(address), context, MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_IMMUTABLE);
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
        boolean wide = width >= 300 && height >= 130;
        boolean tall = height >= 280 && width >= 120;
        if (!wide && !tall) {
            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_one);
            put(views, R.id.widget_today, day(context, data, today, true, width, height));
            views.setOnClickPendingIntent(R.id.widget_today, open(context, today));
            return views;
        }
        // Next to each other if there is room for that, or else below each other.
        int cardWidth = wide ? Math.round((width - 16) / 3f) : width;
        int cardHeight = wide ? height : (height - 8) / 2;
        RemoteViews views = new RemoteViews(context.getPackageName(), wide ? R.layout.widget_wide : R.layout.widget_tall);
        if (wide) {
            putThree(context, views, data, today, cardWidth, cardHeight);
        } else {
            put(views, R.id.widget_today, day(context, data, today, true, cardWidth, cardHeight));
            put(views, R.id.widget_tomorrow, day(context, data, today.plusDays(1), false, cardWidth, cardHeight));
        }
        views.setOnClickPendingIntent(R.id.widget_today, open(context, today));
        views.setOnClickPendingIntent(R.id.widget_tomorrow, open(context, today.plusDays(1)));
        return views;
    }

    /** Yesterday, today and tomorrow, alike, with one size of text so that they read as one row. */
    private static void putThree(Context context, RemoteViews views, JSONObject data, LocalDate today, int width, int height)
        throws JSONException {
        int[] containers = { R.id.widget_yesterday, R.id.widget_today, R.id.widget_tomorrow };
        String[] names = { "Yesterday", "Today", "Tomorrow" };
        int size = 40;
        // The label and the ring are above the title.
        int titleHeight = height - 24 - 20 - 46 - 4;
        for (int i = 0; i < 3; i++) size = Math.min(size, titleSize(shownOn(data, today, i - 1).title, width - 16, titleHeight, 40, 11));
        for (int i = 0; i < 3; i++) {
            LocalDate date = today.plusDays(i - 1);
            put(views, containers[i], column(context, data, date, i - 1, names[i], size, width, height));
        }
        views.setOnClickPendingIntent(R.id.widget_yesterday, open(context, today.minusDays(1)));
    }

    /** What a day is about: what was done, once there is something to say, or else the plan. */
    private static final class Shown {

        String title;
        String type;
        JSONObject log;
    }

    private static Shown shownOn(JSONObject data, LocalDate today, int offset) throws JSONException {
        LocalDate date = today.plusDays(offset);
        JSONObject plan = find(data.getJSONArray("days"), date);
        JSONObject log = logOf(data, date);
        double done = log.optDouble("done", 0);
        // Yesterday is over, so anything done counts. Today's plan stands until the day is done.
        boolean isDone = offset < 0 ? done > 0 : offset == 0 && done >= 1;
        Shown shown = new Shown();
        shown.log = log;
        shown.type = isDone && log.has("type") ? log.getString("type") : plan == null ? "" : plan.getString("type");
        shown.title = isDone ? log.getString("title") : plan == null ? "No session" : plan.getString("title");
        return shown;
    }

    private static RemoteViews column(Context context, JSONObject data, LocalDate date, int offset, String name, int size, int width, int height)
        throws JSONException {
        Shown shown = shownOn(data, date.minusDays(offset), offset);
        JSONObject log = shown.log;
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_side);
        Look look = lookOf(context, shown.type);
        paintCard(context, views, look, shown.type, width, height);
        views.setTextViewText(R.id.label, name);
        views.setTextColor(R.id.label, look.text);
        views.setTextViewText(R.id.title, shown.title);
        views.setTextColor(R.id.title, look.text);
        views.setTextViewTextSize(R.id.title, TypedValue.COMPLEX_UNIT_DIP, size);
        // After days without opening the app there is no telling.
        if (offset <= 0 && (offset == 0 || log.has("done"))) {
            showRing(context, views, log, offset == 0 ? data.getInt("minimumMinutes") : -1, 40, look);
        } else {
            views.setViewVisibility(R.id.ring, View.INVISIBLE);
        }
        return views;
    }

    /** A tick once done. Before that the minimum to do, or for a day that is over the minutes that were done. */
    private static void showRing(Context context, RemoteViews views, JSONObject log, int toDo, int size, Look look) throws JSONException {
        double done = log.optDouble("done", 0);
        String number = done >= 1 ? "" : String.valueOf(toDo >= 0 ? toDo : log.optInt("minutes", 0));
        float density = context.getResources().getDisplayMetrics().density;
        views.setImageViewBitmap(R.id.ring, ring(Math.round(size * density), done, number, "", look.text, look.card));
        views.setContentDescription(R.id.ring, done >= 1 ? "Minimum done" : toDo >= 0 ? number + " minutes to do" : number + " minutes done");
    }

    /** Today alone, with all that Home's card says: what it is, how far it got and the day's line. */
    static RemoteViews buildFull(Context context, String data, LocalDate today, int width, int height) {
        try {
            if (data != null) return full(context, new JSONObject(data), today, width, height);
        } catch (JSONException e) {
            // Opening the app saves it again, which is also what the empty widget says.
        }
        return new RemoteViews(context.getPackageName(), R.layout.widget_empty);
    }

    private static RemoteViews full(Context context, JSONObject data, LocalDate today, int width, int height) throws JSONException {
        // Too small for a quote, so it is the usual small card.
        if (width < 180 || height < 120) {
            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_one);
            put(views, R.id.widget_today, day(context, data, today, true, width, height));
            views.setOnClickPendingIntent(R.id.widget_today, open(context, today));
            return views;
        }
        JSONObject plan = find(data.getJSONArray("days"), today);
        Shown shown = shownOn(data, today, 0);
        JSONObject log = shown.log;
        double done = log.optDouble("done", 0);
        int minimum = data.getInt("minimumMinutes");
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_full);
        Look look = lookOf(context, shown.type);
        paintCard(context, views, look, shown.type, width, height);
        String status = done >= 1 ? "Minimum done" + (log.has("minutes") ? ", " + log.getInt("minutes") + " min" : "")
            : done > 0 ? (minimum > log.optInt("minutes") ? (minimum - log.optInt("minutes")) + " min to go" : "Log the work") : minimum + " min to do";
        // The plan's name says its type, so not once something else was done.
        String label = plan == null || !shown.type.equals(plan.getString("type")) ? "" : plan.getString("label");
        views.setTextViewText(R.id.label, label.isEmpty() ? "Today" : "Today · " + label);
        views.setTextViewText(R.id.title, shown.title);
        views.setTextViewText(R.id.status, status);
        for (int id : new int[] { R.id.label, R.id.title, R.id.status, R.id.mark, R.id.quote, R.id.by }) views.setTextColor(id, look.text);
        showRing(context, views, log, minimum, 34, look);

        JSONObject quote = data.has("quotes") ? find(data.getJSONArray("quotes"), today) : null;
        // The quote's room comes first. On a short card the minutes to do give way to it, and the title keeps to one line.
        float scale = fontScale(context);
        boolean isTight = height < 160 * scale;
        int padding = isTight ? 10 : 14;
        int free = height - 2 * padding - Math.max(34, Math.round(18 * scale)) - (isTight ? 0 : Math.round(20 * scale)) - 16;
        int byHeight = quote != null && quote.has("by") ? Math.round(16 * scale) : 0;
        // Two small lines at the least.
        int least = Math.round(27 * scale);
        int leastTitle = Math.round(22 * scale);
        boolean hasQuote = quote != null && free - leastTitle >= least;
        boolean hasBy = hasQuote && byHeight > 0 && free - leastTitle - byHeight >= least;
        int titleHeight = !hasQuote ? free + 16 : isTight ? leastTitle : Math.max(leastTitle, Math.min(60, free - Math.round(40 * scale) - (hasBy ? byHeight : 0)));
        int size = titleSize(shown.title, width - 28, titleHeight, isTight ? 22 : 34, isTight ? 16 : 18);
        views.setTextViewTextSize(R.id.title, TypedValue.COMPLEX_UNIT_DIP, size);
        views.setInt(R.id.title, "setMaxLines", Math.max(1, Math.min(2, (int) (titleHeight / (size * 1.17f)))));
        float density = context.getResources().getDisplayMetrics().density;
        int side = Math.round(padding * density);
        views.setViewPadding(R.id.content, side, side, side, side);
        // What is left over once the quote has its share goes to the workout.
        // Gone first, because what is set later wins.
        views.setViewVisibility(R.id.plan, View.GONE);
        String goal = label.isEmpty() ? "" : plan.optString("goal");
        int spare = free - (hasQuote ? titleHeight : Math.min(60, free)) - (hasBy ? byHeight : 0) - (hasQuote ? Math.round(60 * scale) : 0) - 6;
        int planLines = goal.isEmpty() ? 0 : Math.min(8, spare / Math.round(18 * scale));
        int planHeight = 0;
        if (planLines >= 2) {
            planHeight = planLines * Math.round(18 * scale) + 6;
            views.setViewVisibility(R.id.plan, View.VISIBLE);
            views.setTextViewText(R.id.plan, goal);
            views.setTextColor(R.id.plan, look.text);
            views.setInt(R.id.plan, "setMaxLines", planLines);
        }
        // Both ways, because a resize can draw onto what is there.
        views.setViewVisibility(R.id.status, isTight ? View.GONE : View.VISIBLE);
        views.setViewVisibility(R.id.rule, hasQuote ? View.VISIBLE : View.GONE);
        views.setViewVisibility(R.id.line, hasQuote ? View.VISIBLE : View.GONE);
        if (hasQuote) {
            views.setInt(R.id.rule, "setBackgroundColor", look.text);
            String text = quote.getString("text");
            views.setTextViewText(R.id.quote, text);
            // Beside the mark.
            int room = free - titleHeight - (hasBy ? byHeight : 0) - planHeight;
            // In sp, so it follows the phone's text size, and with as many lines as there is room for.
            int textSize = titleSize(text, Math.round((width - 2 * padding - 36) / scale), Math.round(room / scale), 18, 10, 12);
            views.setTextViewTextSize(R.id.quote, TypedValue.COMPLEX_UNIT_SP, textSize);
            // So that one that is still too long ends in dots.
            views.setInt(R.id.quote, "setMaxLines", Math.max(1, (int) (room / (textSize * scale * 1.25f))));
            views.setTextViewText(R.id.by, quote.optString("by"));
        }
        views.setViewVisibility(R.id.by, hasBy ? View.VISIBLE : View.GONE);
        views.setOnClickPendingIntent(R.id.card, open(context, today));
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
        JSONObject log = logOf(data, date);
        double done = log.optDouble("done", 0);
        int minimum = data.getInt("minimumMinutes");
        boolean isDone = done >= 1;

        // Once done, it is about what was done, which may not be what was planned.
        String type = isDone && log.has("type") ? log.getString("type") : plan == null ? "" : plan.getString("type");
        String name = context.getPackageName();
        int layout;
        if (width < 110 || height < 50) layout = R.layout.widget_tiny;
        else if (height < 130) layout = R.layout.widget_small;
        else if (!isDone) layout = R.layout.widget_plan;
        else layout = log.getJSONArray("stats").length() > 0 ? R.layout.widget_summary : R.layout.widget_lines;
        RemoteViews views = new RemoteViews(name, layout);

        boolean isSummary = layout == R.layout.widget_summary || layout == R.layout.widget_lines;
        Look look = lookOf(context, type);
        int text = look.text;
        paintCard(context, views, look, type, width, height);

        String title = isDone ? log.getString("title") : plan == null ? "No session planned" : plan.getString("title");
        String status = isDone ? "Minimum done" : done > 0 ? (minimum > log.optInt("minutes") ? (minimum - log.optInt("minutes")) + " min to go" : "Log the work") : minimum + " min to do";

        if (isToday) {
            int size = layout == R.layout.widget_tiny ? Math.min(width, height) : 44;
            float density = context.getResources().getDisplayMetrics().density;
            // The minutes that were done. A day that was only ticked off has none, so it gets a tick.
            String number = !isDone ? String.valueOf(minimum) : log.has("minutes") ? String.valueOf(log.getInt("minutes")) : "";
            views.setImageViewBitmap(R.id.ring, ring(Math.max(1, Math.round(size * density)), done, number, "", text, look.card));
            if (isDone && !number.isEmpty()) status += ", " + number + " minutes";
            views.setContentDescription(R.id.ring, layout == R.layout.widget_tiny ? title + ". " + status : status);
        } else {
            views.setViewVisibility(R.id.ring, View.GONE);
        }
        if (layout == R.layout.widget_tiny) return views;

        String label = plan == null ? "" : plan.getString("label");
        views.setTextViewText(R.id.title, title);
        views.setTextColor(R.id.title, text);
        // Beside the ring. The plan's title has a size of its own.
        if (isSummary) views.setTextViewTextSize(R.id.title, TypedValue.COMPLEX_UNIT_DIP, titleSize(title, width - 82, 46, 21, 12));
        if (layout == R.layout.widget_summary) {
            showStats(views, log.getJSONArray("stats"), text, Math.round(width / fontScale(context)), Math.round(height / fontScale(context)));
        } else if (layout == R.layout.widget_lines) {
            JSONArray lines = log.getJSONArray("lines");
            StringBuilder list = new StringBuilder();
            for (int i = 0; i < lines.length(); i++) list.append(i == 0 ? "" : "\n").append(lines.getString(i));
            views.setTextViewText(R.id.detail, list);
            views.setTextColor(R.id.detail, text);
            views.setInt(R.id.detail, "setMaxLines", linesIn(height - 28 - 44 - 6, 14, context));
        } else if (layout == R.layout.widget_small) {
            String line = isDone ? smallDetail(log, status) : isToday ? label : "Tomorrow";
            views.setTextViewText(R.id.detail, line);
            views.setTextColor(R.id.detail, text);
            views.setViewVisibility(R.id.detail, line.isEmpty() ? View.GONE : View.VISIBLE);
        } else {
            views.setTextColor(R.id.label, text);
            // A narrow card has no room for the type, but its colour and pattern say it.
            String day = isToday ? "Today" : "Tomorrow";
            boolean isRoomy = width >= 200 && !label.isEmpty();
            views.setTextViewText(R.id.label, !isRoomy ? day : isToday ? label : day + "\n" + label);
            int labelHeight = Math.max(isToday ? 44 : 0, Math.round((isToday || !isRoomy ? 16 : 32) * fontScale(context)));
            views.setTextViewTextSize(R.id.title, TypedValue.COMPLEX_UNIT_DIP, titleSize(title, width - 30, height - 28 - labelHeight - 6, 40, 14));
        }
        return views;
    }

    /** Empty if nothing is known about this day, such as after midnight. */
    static JSONObject logOf(JSONObject data, LocalDate date) throws JSONException {
        // The version before this one saved only today's.
        JSONArray logs = data.has("logs") ? data.getJSONArray("logs") : new JSONArray().put(data.getJSONObject("today"));
        JSONObject log = find(logs, date);
        return log == null ? new JSONObject() : log;
    }

    static class Look {

        int background;
        int card;
        int text;
    }

    /**
     * Without a type it is the box, the opposite of the phone's mode, as in the app. Its colours are fixed
     * together here: the launcher would look up only some of them again when the mode changes.
     */
    static Look lookOf(Context context, String type) {
        boolean isNight = (context.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        boolean hasType = !type.isEmpty();
        Look look = new Look();
        look.background = hasType ? backgroundOf(type) : isNight ? R.drawable.widget_box_light : R.drawable.widget_box_dark;
        look.card = context.getColor(hasType ? colorOf(type) : isNight ? R.color.box_light : R.color.box_dark);
        look.text = context.getColor(hasType ? R.color.on_type : isNight ? R.color.box_dark : R.color.box_light);
        return look;
    }

    static void paintCard(Context context, RemoteViews views, Look look, String type, int width, int height) {
        views.setInt(R.id.card, "setBackgroundResource", look.background);
        if (type.isEmpty()) {
            views.setViewVisibility(R.id.pattern, View.GONE);
            return;
        }
        views.setViewVisibility(R.id.pattern, View.VISIBLE);
        views.setImageViewBitmap(R.id.pattern, TypePattern.draw(type, context.getColor(patternOf(type)), width, height, context.getResources().getDisplayMetrics().density));
    }

    /** The biggest that fits without breaking a word, in dp, so a large text setting cannot push it out. */
    private static int titleSize(String title, int width, int height, int biggest, int smallest) {
        return titleSize(title, width, height, biggest, smallest, 4);
    }

    private static int titleSize(String title, int width, int height, int biggest, int smallest, int lines) {
        TextPaint paint = new TextPaint();
        paint.setTypeface(Typeface.create("sans-serif-black", Typeface.NORMAL));
        for (int size = biggest; size > smallest; size--) {
            paint.setTextSize(size);
            float widest = 0;
            for (String word : title.split(" ")) widest = Math.max(widest, paint.measureText(word));
            StaticLayout layout = StaticLayout.Builder.obtain(title, 0, title.length(), paint, Math.max(1, width)).setIncludePad(false).build();
            if (widest <= width && layout.getHeight() <= height && layout.getLineCount() <= lines) return size;
        }
        return smallest;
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

    static JSONObject find(JSONArray days, LocalDate date) throws JSONException {
        for (int i = 0; i < days.length(); i++) {
            if (days.getJSONObject(i).getString("date").equals(date.toString())) return days.getJSONObject(i);
        }
        return null;
    }

    /** Two rows of two. In a narrow or low widget only the first ones fit. */
    private static void showStats(RemoteViews views, JSONArray stats, int color, int width, int height) throws JSONException {
        boolean isNarrow = width < 160;
        int fits = isNarrow ? (height < 176 ? 1 : 2) : height < 165 ? 2 : 4;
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

    /** The quarter ring around a number, or a filled one with a tick if there is none. */
    static Bitmap ring(int size, double done, String number, String unit, int color, int mark) {
        Bitmap bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bitmap);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        paint.setColor(color);
        float middle = size / 2f;
        float line = size * 0.11f;
        if (number.isEmpty()) {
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
        paint.setTextSize(size * (number.length() > 2 ? 0.31f : 0.42f));
        // A little higher if the unit is below it.
        float base = middle - (paint.ascent() + paint.descent()) / 2 - (unit.isEmpty() ? 0 : size * 0.06f);
        canvas.drawText(number, middle, base, paint);
        paint.setTypeface(Typeface.create("sans-serif-medium", Typeface.BOLD));
        paint.setTextSize(size * 0.14f);
        canvas.drawText(unit, middle, middle + size * 0.27f, paint);
        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeWidth(line);
        paint.setAlpha(70);
        canvas.drawCircle(middle, middle, middle - line / 2, paint);
        paint.setAlpha(255);
        canvas.drawArc(line / 2, line / 2, size - line / 2, size - line / 2, -90, (float) (360 * Math.min(1, done)), false, paint);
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

    static int colorOf(String type) {
        switch (type) {
            case "running": return R.color.running;
            case "powerlifting": return R.color.powerlifting;
            case "calisthenics": return R.color.calisthenics;
            case "bodybuilding": return R.color.bodybuilding;
            case "yoga": return R.color.yoga;
            default: return R.color.conditioning;
        }
    }

    static int patternOf(String type) {
        switch (type) {
            case "running": return R.color.running_pattern;
            case "powerlifting": return R.color.powerlifting_pattern;
            case "calisthenics": return R.color.calisthenics_pattern;
            case "bodybuilding": return R.color.bodybuilding_pattern;
            case "yoga": return R.color.yoga_pattern;
            default: return R.color.conditioning_pattern;
        }
    }
}
