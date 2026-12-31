package com.louisruncieman.quarter;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapShader;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Shader;
import android.os.Bundle;
import android.widget.RemoteViews;
import java.time.LocalDate;
import org.json.JSONException;
import org.json.JSONObject;

/** A circle with the minutes trained today, in the colours and pattern of what was done. */
public class TimeWidget extends AppWidgetProvider {

    /** Between the ring and the edge of the circle, in dp. As in the layout. */
    private static final int RING_EDGE = 7;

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
        return new RemoteViews(context.getPackageName(), R.layout.widget_time_empty);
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
        // Round, whatever shape the launcher gives one cell.
        int side = Math.max(24, Math.min(width, height));
        float density = context.getResources().getDisplayMetrics().density;
        views.setImageViewBitmap(R.id.pattern, disc(context, look, type, side, density));
        views.setImageViewBitmap(
            R.id.ring,
            TrainingWidget.ring(Math.round((side - 2 * RING_EDGE) * density), done, isTicked ? "" : String.valueOf(minutes), "min", look.text, look.card)
        );
        views.setContentDescription(R.id.ring, isTicked ? "Trained today" : minutes + " minutes trained today");
        return views;
    }

    /** The card of the day as a circle. The size is in dp. */
    private static Bitmap disc(Context context, TrainingWidget.Look look, String type, int side, float density) {
        int size = Math.round(side * density);
        Bitmap bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bitmap);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        // As thick as the outline of the other widgets, which is also in the drawables.
        float edge = 3 * density;
        float middle = size / 2f;
        paint.setColor(look.text);
        // The box has no outline.
        if (!type.isEmpty()) canvas.drawCircle(middle, middle, middle, paint);
        float radius = type.isEmpty() ? middle : middle - edge;
        paint.setColor(look.card);
        canvas.drawCircle(middle, middle, radius, paint);
        if (type.isEmpty()) return bitmap;
        // Drawn with the pattern as its paint, because a clipped circle would have rough edges.
        Bitmap pattern = TypePattern.draw(type, context.getColor(TrainingWidget.patternOf(type)), side, side, density);
        paint.setShader(new BitmapShader(pattern, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP));
        canvas.drawCircle(middle, middle, radius, paint);
        return bitmap;
    }
}
