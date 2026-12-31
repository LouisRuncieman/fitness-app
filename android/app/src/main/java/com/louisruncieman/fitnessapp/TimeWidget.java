package com.louisruncieman.fitnessapp;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.os.Bundle;
import android.widget.RemoteViews;
import java.time.LocalDate;
import org.json.JSONException;
import org.json.JSONObject;

/** One cell with the minutes trained today, in the colours of what was done. */
public class TimeWidget extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        TrainingWidget.updateAll(context);
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        update(context, manager, id);
    }

    @Override
    public void onDisabled(Context context) {
        TrainingWidget.updateAll(context);
    }

    static void update(Context context, AppWidgetManager manager, int id) {
        Bundle options = manager.getAppWidgetOptions(id);
        LocalDate today = LocalDate.now();
        int width = TrainingWidget.sizeOf(options, true, 60);
        int height = TrainingWidget.sizeOf(options, false, 60);
        RemoteViews views = build(context, TrainingWidget.data(context), today, width, height);
        views.setOnClickPendingIntent(R.id.widget, TrainingWidget.open(context, today));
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
        JSONObject log = TrainingWidget.logOf(data, today);
        JSONObject plan = TrainingWidget.find(data.getJSONArray("days"), today);
        String type = log.optString("type", plan == null ? "" : plan.getString("type"));
        double done = log.optDouble("done", 0);
        // Ticked off without a time: there is no number to show.
        boolean isTicked = done >= 1 && !log.has("minutes");
        int minutes = log.optInt("minutes", 0);

        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_time);
        TrainingWidget.Look look = TrainingWidget.lookOf(context, type);
        // Square, whatever shape the launcher gives one cell.
        int side = Math.max(1, Math.min(width, height));
        TrainingWidget.paintCard(context, views, look, type, width, height);
        float density = context.getResources().getDisplayMetrics().density;
        views.setImageViewBitmap(
            R.id.ring,
            TrainingWidget.ring(Math.max(1, Math.round((side - 12) * density)), done, isTicked ? "" : String.valueOf(minutes), "min", look.text, look.card)
        );
        views.setContentDescription(R.id.ring, isTicked ? "Trained today" : minutes + " minutes trained today");
        return views;
    }
}
