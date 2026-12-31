package com.louisruncieman.quarter;

import android.appwidget.AppWidgetManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.widget.RemoteViews;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * What each circle and each card on the home screen shows. The user chooses it in WidgetSettings. One
 * from before there was a choice shows what it always did.
 */
final class WidgetChoice {

    static final String CIRCLE_USUAL = "minutes";
    static final String CARD_USUAL = "today";

    /** In the order they are offered, with their names. */
    static final Map<String, String> CIRCLES = new LinkedHashMap<>();
    static final Map<String, String> CARDS = new LinkedHashMap<>();

    static {
        CIRCLES.put(CIRCLE_USUAL, "Minutes today");
        CIRCLES.put("streak", "Day streak");
        CIRCLES.put("days", "Days this week");
        CIRCLES.put("sleep", "Sleep");
        CIRCLES.put("score", "Sleep score");
        CIRCLES.put("battery", "Body Battery");
        CIRCLES.put("steps", "Steps");
        CIRCLES.put("vo2", "VO2 max");
        CARDS.put(CARD_USUAL, "Today’s training");
        CARDS.put("week", "Your week");
        CARDS.put("training", "Time trained");
        CARDS.put("running", "Running");
        CARDS.put("strength", "Strength");
        CARDS.put("recovery", "Sleep");
        CARDS.put("analytics", "All four");
    }

    private WidgetChoice() {}

    private static SharedPreferences stored(Context context) {
        return context.getSharedPreferences("widget-choices", Context.MODE_PRIVATE);
    }

    static String of(Context context, int id, boolean isCircle) {
        String kind = stored(context).getString(String.valueOf(id), "");
        return (isCircle ? CIRCLES : CARDS).containsKey(kind) ? kind : isCircle ? CIRCLE_USUAL : CARD_USUAL;
    }

    static void set(Context context, int id, String kind) {
        stored(context).edit().putString(String.valueOf(id), kind).apply();
    }

    static void forget(Context context, int[] ids) {
        SharedPreferences.Editor editor = stored(context).edit();
        for (int id : ids) editor.remove(String.valueOf(id));
        editor.apply();
    }

    /** On a new phone, Android gives the widgets other numbers. */
    static void move(Context context, int[] from, int[] to) {
        SharedPreferences choices = stored(context);
        String[] kinds = new String[from.length];
        for (int i = 0; i < from.length; i++) kinds[i] = choices.getString(String.valueOf(from[i]), null);
        // All read first, because a new number can be the same as another one's old number.
        SharedPreferences.Editor editor = choices.edit().clear();
        for (Map.Entry<String, ?> choice : choices.getAll().entrySet()) editor.putString(choice.getKey(), String.valueOf(choice.getValue()));
        for (int id : from) editor.remove(String.valueOf(id));
        for (int i = 0; i < to.length; i++) if (kinds[i] != null) editor.putString(String.valueOf(to[i]), kinds[i]);
        editor.apply();
    }

    /** Sizes are in dp. */
    static RemoteViews draw(Context context, boolean isCircle, String kind, String data, LocalDate today, int width, int height) {
        StatWidgets.Base widget = widgetFor(kind);
        if (widget != null) return widget.build(context, data, today, width, height);
        RemoteViews views = isCircle ? TimeWidget.build(context, data, today, width, height) : TrainingWidget.build(context, data, today, width, height);
        // The empty widget and the gap between two cards open the app too.
        views.setOnClickPendingIntent(R.id.widget, TrainingWidget.open(context, today));
        return views;
    }

    /** Null for the ones that have a class of their own. */
    private static StatWidgets.Base widgetFor(String kind) {
        switch (kind) {
            case "streak": return new StatWidgets.StreakCircle();
            case "days": return new StatWidgets.DaysCircle();
            case "sleep": return new StatWidgets.SleepCircle();
            case "score": return new StatWidgets.ScoreCircle();
            case "battery": return new StatWidgets.BatteryCircle();
            case "steps": return new StatWidgets.StepsCircle();
            case "vo2": return new StatWidgets.Vo2Circle();
            case "week": return new StatWidgets.Week();
            case "training": return new StatWidgets.Training();
            case "running": return new StatWidgets.Running();
            case "strength": return new StatWidgets.Strength();
            case "recovery": return new StatWidgets.Sleep();
            case "analytics": return new StatWidgets.Analytics();
            default: return null;
        }
    }

    static void update(Context context, AppWidgetManager manager, int id, boolean isCircle) {
        int width = TrainingWidget.sizeOf(manager.getAppWidgetOptions(id), true, isCircle ? 60 : 250);
        int height = TrainingWidget.sizeOf(manager.getAppWidgetOptions(id), false, isCircle ? 60 : 110);
        manager.updateAppWidget(id, draw(context, isCircle, of(context, id, isCircle), TrainingWidget.data(context), LocalDate.now(), width, height));
    }
}
