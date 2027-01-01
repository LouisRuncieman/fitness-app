package com.louisruncieman.quarter;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapShader;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.os.Bundle;
import android.view.View;
import android.widget.RemoteViews;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.temporal.TemporalAdjusters;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * The widgets with numbers: the week, the analytics, one subject, and the circles. They are drawn as
 * pictures in the app's own colours and patterns, from `numbers` in src/widget/widget.ts. They only know
 * what the app knew when it was last open, and say from when that is. Those in ALL could once be added
 * by themselves, and stay for home screens that still have them.
 */
public class StatWidgets {

    private static final Class<?>[] ALL = {
        Week.class, Analytics.class, Running.class, Strength.class, Sleep.class, StreakCircle.class, SleepCircle.class, BatteryCircle.class,
    };
    private static final int EDGE = 3;

    /** How many there are on the home screen. */
    static int updateAll(Context context, AppWidgetManager manager) {
        int count = 0;
        for (Class<?> kind : ALL) {
            int[] ids = manager.getAppWidgetIds(new ComponentName(context, kind));
            count += ids.length;
            if (ids.length == 0) continue;
            try {
                Base widget = (Base) kind.getDeclaredConstructor().newInstance();
                for (int id : ids) widget.update(context, manager, id);
            } catch (ReflectiveOperationException e) {
                throw new IllegalStateException(e);
            }
        }
        return count;
    }

    abstract static class Base extends AppWidgetProvider {

        /** `numbers` is never null. Sizes are in dp. */
        abstract RemoteViews draw(Context context, JSONObject numbers, JSONObject data, LocalDate today, int width, int height) throws JSONException;

        boolean isRound() {
            return false;
        }

        final RemoteViews build(Context context, String data, LocalDate today, int width, int height) {
            try {
                JSONObject all = data == null ? null : new JSONObject(data);
                // The version before this one saved no numbers.
                if (all != null && all.has("numbers")) return draw(context, all.getJSONObject("numbers"), all, today, width, height);
            } catch (JSONException e) {
                // Opening the app saves it again, which is also what the empty widget says.
            }
            RemoteViews empty = new RemoteViews(context.getPackageName(), isRound() ? R.layout.widget_time_empty : R.layout.widget_empty);
            empty.setOnClickPendingIntent(R.id.widget, TrainingWidget.open(context, today));
            return empty;
        }

        final void update(Context context, AppWidgetManager manager, int id) {
            Bundle options = manager.getAppWidgetOptions(id);
            int width = TrainingWidget.sizeOf(options, true, isRound() ? 60 : 250);
            int height = TrainingWidget.sizeOf(options, false, isRound() ? 60 : 110);
            manager.updateAppWidget(id, build(context, TrainingWidget.data(context), LocalDate.now(), width, height));
        }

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
    }

    // ---- The week

    /** Monday to Sunday, each in the colour of what was done. */
    public static class Week extends Base {

        private static final int[] DAYS = { R.id.day0, R.id.day1, R.id.day2, R.id.day3, R.id.day4, R.id.day5, R.id.day6 };

        @Override
        RemoteViews draw(Context context, JSONObject numbers, JSONObject data, LocalDate today, int width, int height) throws JSONException {
            LocalDate monday = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
            JSONObject plan = TrainingWidget.find(data.getJSONArray("days"), today);
            JSONObject done = TrainingWidget.find(numbers.getJSONArray("week"), today);
            String type = done != null && done.has("type") ? done.getString("type") : plan == null ? "conditioning" : plan.getString("type");
            Card card = new Card(context, type, width, height);

            double minutes = 0;
            int trained = 0;
            boolean hasText = height >= 84;
            float side = 16;
            float gap = 6;
            float size = Math.min((width - 2 * side - 6 * gap) / 7, hasText ? height - 58 : height - 20);
            float step = (width - 2 * side - size) / 6;
            float middle = hasText ? height - 14 - size / 2 : height / 2f;
            for (int i = 0; i < 7; i++) {
                LocalDate date = monday.plusDays(i);
                JSONObject day = TrainingWidget.find(numbers.getJSONArray("week"), date);
                boolean isDone = day != null && day.getBoolean("done");
                if (day != null) minutes += day.getDouble("minutes");
                if (isDone) trained++;
                float x = side + size / 2 + i * step;
                card.day(x, middle, size / 2, isDone ? day.optString("type", "conditioning") : "", date.equals(today), date.getDayOfWeek().name().substring(0, 1));
            }
            // A new week the app has not seen yet is unknown, not empty.
            boolean isKnown = !LocalDate.parse(numbers.getString("date")).isBefore(monday);
            String total = isKnown ? duration(minutes) : "–";
            String right = streakOf(numbers, today) + " in a row";
            if (hasText) {
                float used = card.text(total, side, 30, 20, true, width * 0.4f);
                card.text(asOf(numbers, today, "this week"), side + used + 6, 30, 13, false, width * 0.3f);
                if (width >= 250) card.textRight(right, width - side, 30, 13, width * 0.35f);
            }
            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_week);
            views.setImageViewBitmap(R.id.drawing, card.bitmap);
            views.setContentDescription(R.id.drawing, total + " this week, " + trained + " days done, " + right);
            // Each day opens its own, and the rest of the card today.
            views.setOnClickPendingIntent(R.id.widget, TrainingWidget.open(context, today));
            for (int i = 0; i < DAYS.length; i++) views.setOnClickPendingIntent(DAYS[i], TrainingWidget.open(context, monday.plusDays(i)));
            // So that the places to tap are over the circles.
            int edge = Math.round(Math.max(0, side + size / 2 - step / 2) * context.getResources().getDisplayMetrics().density);
            views.setViewPadding(R.id.days, edge, 0, edge, 0);
            views.setViewVisibility(R.id.head, hasText ? View.VISIBLE : View.GONE);
            return views;
        }
    }

    // ---- Analytics

    /** Four tiles, each of which opens its own page. */
    public static class Analytics extends Base {

        private static final int[] TILES = { R.id.tile0, R.id.tile1, R.id.tile2, R.id.tile3 };
        private static final String[] PAGES = { "training", "running", "strength", "recovery" };

        @Override
        RemoteViews draw(Context context, JSONObject numbers, JSONObject data, LocalDate today, int width, int height) throws JSONException {
            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_tiles);
            for (int i = 0; i < TILES.length; i++) {
                JSONObject about = card(numbers, PAGES[i]);
                Card tile = subject(context, about, numbers, today, (width - 6) / 2, (height - 6) / 2);
                views.setImageViewBitmap(TILES[i], tile.bitmap);
                views.setContentDescription(TILES[i], about.getString("title") + ": " + about.getString("value") + ", " + asOf(numbers, today, about.getString("line")));
                views.setOnClickPendingIntent(TILES[i], TrainingWidget.show(context, PAGES[i]));
            }
            return views;
        }
    }

    // ---- One subject

    abstract static class Subject extends Base {

        abstract String page();

        @Override
        RemoteViews draw(Context context, JSONObject numbers, JSONObject data, LocalDate today, int width, int height) throws JSONException {
            JSONObject about = card(numbers, page());
            String text = about.getString("title") + ": " + about.getString("value") + ", " + asOf(numbers, today, about.getString("line"));
            return single(context, subject(context, about, numbers, today, width, height), text, TrainingWidget.show(context, page()));
        }
    }

    static class Training extends Subject {

        @Override
        String page() {
            return "training";
        }
    }

    public static class Running extends Subject {

        @Override
        String page() {
            return "running";
        }
    }

    public static class Strength extends Subject {

        @Override
        String page() {
            return "strength";
        }
    }

    public static class Sleep extends Subject {

        @Override
        String page() {
            return "recovery";
        }
    }

    // ---- The circles

    abstract static class Circle extends Base {

        abstract String type();

        abstract String page();

        /** The number, what is under it, and both in words. */
        abstract String[] texts(JSONObject numbers, LocalDate today) throws JSONException;

        abstract Path icon();

        @Override
        boolean isRound() {
            return true;
        }

        @Override
        RemoteViews draw(Context context, JSONObject numbers, JSONObject data, LocalDate today, int width, int height) throws JSONException {
            int side = Math.max(24, Math.min(width, height));
            Card card = new Card(context, type(), side);
            String[] texts = texts(numbers, today);
            card.icon(icon(), side * 0.5f, side * 0.22f, side * 0.2f);
            card.textMiddle(texts[0], side / 2f, side * 0.63f, side * 0.34f, true, side * 0.74f);
            card.textMiddle(texts[1], side / 2f, side * 0.8f, side * 0.135f, false, side * 0.56f);
            return single(context, card, texts[2], TrainingWidget.show(context, page()));
        }
    }

    public static class StreakCircle extends Circle {

        @Override
        String type() {
            return "bodybuilding";
        }

        @Override
        String page() {
            return "all";
        }

        @Override
        String[] texts(JSONObject numbers, LocalDate today) throws JSONException {
            String days = streakOf(numbers, today);
            return new String[] { days, "in a row", days + " days in a row" };
        }

        /** A flame, in a box of 24. */
        @Override
        Path icon() {
            Path path = new Path();
            path.moveTo(13, 1);
            path.cubicTo(14, 7, 21, 9, 20, 16);
            path.cubicTo(19, 21, 15, 23, 12, 23);
            path.cubicTo(8, 23, 4, 20, 4, 15);
            path.cubicTo(4, 11, 7, 9, 7.5f, 6);
            path.cubicTo(9.5f, 7, 10, 9, 10, 11);
            path.cubicTo(12.5f, 9, 13.5f, 5, 13, 1);
            path.close();
            return path;
        }
    }

    public static class SleepCircle extends Circle {

        @Override
        String type() {
            return "conditioning";
        }

        @Override
        String page() {
            return "recovery";
        }

        @Override
        String[] texts(JSONObject numbers, LocalDate today) throws JSONException {
            String sleep = isFrom(numbers, today) ? numbers.optString("sleep", "–") : "–";
            return new String[] { sleep, "sleep", sleep.equals("–") ? "Last night’s sleep is not known yet" : sleep + " hours of sleep last night" };
        }

        /** A moon. */
        @Override
        Path icon() {
            Path path = new Path();
            path.moveTo(9, 2);
            path.cubicTo(-1, 6, 0, 22, 12, 22.5f);
            path.cubicTo(17, 22.5f, 21, 19, 22, 14.5f);
            path.cubicTo(13, 18, 5, 11, 9, 2);
            path.close();
            return path;
        }
    }

    public static class BatteryCircle extends Circle {

        @Override
        String type() {
            return "yoga";
        }

        @Override
        String page() {
            return "recovery";
        }

        @Override
        String[] texts(JSONObject numbers, LocalDate today) throws JSONException {
            JSONObject battery = isFrom(numbers, today) ? numbers.optJSONObject("battery") : null;
            if (battery == null) return new String[] { "–", "battery", "Body Battery is not known yet" };
            String value = String.valueOf(Math.round(battery.getDouble("value")));
            // It goes down all day, so it needs its time.
            String at = battery.getString("at");
            return new String[] { value, at, "Body Battery " + value + " at " + at };
        }

        /** A bolt. */
        @Override
        Path icon() {
            Path path = new Path();
            path.moveTo(14, 1);
            path.lineTo(4, 14);
            path.lineTo(11, 14);
            path.lineTo(9, 23);
            path.lineTo(20, 9);
            path.lineTo(13, 9);
            path.close();
            return path;
        }
    }

    static class DaysCircle extends Circle {

        @Override
        String type() {
            return "powerlifting";
        }

        @Override
        String page() {
            return "all";
        }

        @Override
        String[] texts(JSONObject numbers, LocalDate today) throws JSONException {
            LocalDate monday = today.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
            if (!isCurrent(numbers, today)) return new String[] { "–", "this week", "Days trained this week are not known yet" };
            int days = 0;
            for (LocalDate date = monday; !date.isAfter(today); date = date.plusDays(1)) {
                JSONObject day = TrainingWidget.find(numbers.getJSONArray("week"), date);
                if (day != null && day.getBoolean("done")) days++;
            }
            return new String[] { String.valueOf(days), "this week", days + (days == 1 ? " day" : " days") + " trained this week" };
        }

        /** A tick. */
        @Override
        Path icon() {
            return polygon(2, 13, 5.5f, 9.5f, 9.5f, 13.5f, 18.5f, 4, 22, 7.5f, 9.5f, 20.5f);
        }
    }

    static class ScoreCircle extends SleepCircle {

        @Override
        String[] texts(JSONObject numbers, LocalDate today) throws JSONException {
            if (!isFrom(numbers, today) || !numbers.has("sleepScore")) return new String[] { "–", "sleep score", "The sleep score is not known yet" };
            String score = String.valueOf(Math.round(numbers.getDouble("sleepScore")));
            return new String[] { score, "sleep score", "Sleep score " + score };
        }
    }

    static class StepsCircle extends Circle {

        @Override
        String type() {
            return "calisthenics";
        }

        @Override
        String page() {
            return "training";
        }

        @Override
        String[] texts(JSONObject numbers, LocalDate today) throws JSONException {
            if (!isFrom(numbers, today) || !numbers.has("steps")) return new String[] { "–", "steps", "Today’s steps are not known yet" };
            String steps = String.format(Locale.UK, "%,d", numbers.getInt("steps"));
            return new String[] { steps, "steps", steps + " steps today, when the app was last open" };
        }

        /** Stairs. */
        @Override
        Path icon() {
            return polygon(1, 23, 1, 17, 8, 17, 8, 10.5f, 15, 10.5f, 15, 4, 23, 4, 23, 23);
        }
    }

    static class Vo2Circle extends Circle {

        @Override
        String type() {
            return "running";
        }

        @Override
        String page() {
            return "running";
        }

        /** It moves slowly, so one from another day is still right. */
        @Override
        String[] texts(JSONObject numbers, LocalDate today) throws JSONException {
            if (!numbers.has("vo2Max")) return new String[] { "–", "VO2 max", "VO2 max is not known yet" };
            String value = String.valueOf(Math.round(numbers.getDouble("vo2Max")));
            return new String[] { value, "VO2 max", "VO2 max " + value };
        }

        /** Upwards. */
        @Override
        Path icon() {
            return polygon(12, 1, 23, 13, 16, 13, 16, 23, 8, 23, 8, 13, 1, 13);
        }
    }

    // ---- What they share

    /** From x and y in turn, in a box of 24. */
    private static Path polygon(float... points) {
        Path path = new Path();
        path.moveTo(points[0], points[1]);
        for (int i = 2; i < points.length; i += 2) path.lineTo(points[i], points[i + 1]);
        path.close();
        return path;
    }

    private static RemoteViews single(Context context, Card card, String description, android.app.PendingIntent tap) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_drawn);
        views.setImageViewBitmap(R.id.drawing, card.bitmap);
        views.setContentDescription(R.id.drawing, description);
        views.setOnClickPendingIntent(R.id.widget, tap);
        return views;
    }

    private static JSONObject card(JSONObject numbers, String page) throws JSONException {
        JSONArray cards = numbers.getJSONArray("cards");
        for (int i = 0; i < cards.length(); i++) if (page.equals(cards.getJSONObject(i).getString("page"))) return cards.getJSONObject(i);
        throw new JSONException(page);
    }

    private static boolean isFrom(JSONObject numbers, LocalDate today) throws JSONException {
        return numbers.getString("date").equals(today.toString());
    }

    private static String asOf(JSONObject numbers, LocalDate today, String line) throws JSONException {
        if (isFrom(numbers, today)) return line;
        LocalDate date = LocalDate.parse(numbers.getString("date"));
        int day = date.getDayOfMonth();
        // As the app writes it: 31st Dec.
        String ending = day % 10 == 1 && day != 11 ? "st" : day % 10 == 2 && day != 12 ? "nd" : day % 10 == 3 && day != 13 ? "rd" : "th";
        return "as of " + day + ending + " " + date.format(DateTimeFormatter.ofPattern("MMM", Locale.UK));
    }

    /** A dash once a day has passed that the app knows nothing about. */
    private static String streakOf(JSONObject numbers, LocalDate today) throws JSONException {
        return isCurrent(numbers, today) ? String.valueOf(numbers.getInt("streak")) : "–";
    }

    /** Nothing can have been trained since without the app knowing. */
    private static boolean isCurrent(JSONObject numbers, LocalDate today) throws JSONException {
        LocalDate date = LocalDate.parse(numbers.getString("date"));
        return date.equals(today) || (date.plusDays(1).equals(today) && numbers.getBoolean("isDone"));
    }

    /** As in the app: "45 min" or "2 h 5". */
    private static String duration(double minutes) {
        long total = Math.round(minutes);
        return total < 60 ? total + " min" : total / 60 + " h" + (total % 60 == 0 ? "" : " " + total % 60);
    }

    private static String typeOf(String page) {
        switch (page) {
            case "running": return "running";
            case "strength": return "powerlifting";
            case "recovery": return "conditioning";
            default: return "calisthenics";
        }
    }

    private static Card subject(Context context, JSONObject about, JSONObject numbers, LocalDate today, int width, int height) throws JSONException {
        Card card = new Card(context, typeOf(about.getString("page")), width, height);
        float side = 14;
        float room = width - 2 * side;
        String line = asOf(numbers, today, about.getString("line"));
        // The number is the point, so it stays when there is little room.
        if (height < 58) {
            card.text(about.getString("value"), side, height / 2f + 8, 22, true, room);
            return card;
        }
        boolean hasLine = height >= 78;
        card.text(about.getString("title"), side, 25, 13, false, room);
        float big = Math.min(34, height * 0.3f);
        float base = 28 + big;
        card.text(about.getString("value"), side, base, big, true, room);
        if (hasLine) card.text(line, side, base + 17, 12, false, room);
        float top = base + 28;
        if (height - 14 - top >= 24) card.bars(about.getJSONArray("bars"), side, top, width - side, height - 14);
        return card;
    }

    /** A card in the colours of a type, to draw on. All sizes are in dp. */
    private static class Card {

        final Bitmap bitmap;
        private final Context context;
        private final Canvas canvas;
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private final int ink;

        Card(Context context, String type, int width, int height) {
            this(context, type, Math.max(24, width), Math.max(24, height), false);
        }

        /** Round. */
        Card(Context context, String type, int side) {
            this(context, type, side, side, true);
        }

        private Card(Context context, String type, int width, int height, boolean isRound) {
            this.context = context;
            float density = context.getResources().getDisplayMetrics().density;
            bitmap = Bitmap.createBitmap(Math.round(width * density), Math.round(height * density), Bitmap.Config.ARGB_8888);
            canvas = new Canvas(bitmap);
            canvas.scale(density, density);
            ink = context.getColor(R.color.on_type);
            float corner = isRound ? width / 2f : 24;
            paint.setColor(ink);
            canvas.drawRoundRect(0, 0, width, height, corner, corner, paint);
            RectF inside = new RectF(EDGE, EDGE, width - EDGE, height - EDGE);
            paint.setColor(context.getColor(TrainingWidget.colorOf(type)));
            canvas.drawRoundRect(inside, corner - EDGE, corner - EDGE, paint);
            Bitmap pattern = TypePattern.draw(type, context.getColor(TrainingWidget.patternOf(type)), width, height, density);
            BitmapShader shader = new BitmapShader(pattern, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP);
            android.graphics.Matrix matrix = new android.graphics.Matrix();
            matrix.setScale(1 / density, 1 / density);
            shader.setLocalMatrix(matrix);
            paint.setShader(shader);
            canvas.drawRoundRect(inside, corner - EDGE, corner - EDGE, paint);
            paint.setShader(null);
        }

        private void font(float size, boolean isBig, String text, float room) {
            paint.setColor(ink);
            paint.setStyle(Paint.Style.FILL);
            paint.setTypeface(Typeface.create(isBig ? "sans-serif-black" : "sans-serif-medium", isBig ? Typeface.NORMAL : Typeface.BOLD));
            paint.setTextSize(size);
            float wide = paint.measureText(text);
            if (wide > room) paint.setTextSize((size * room) / wide);
        }

        /** From the left, smaller if it would not fit. Gives its width. */
        float text(String text, float x, float base, float size, boolean isBig, float room) {
            font(size, isBig, text, room);
            paint.setTextAlign(Paint.Align.LEFT);
            canvas.drawText(text, x, base, paint);
            return paint.measureText(text);
        }

        void textRight(String text, float x, float base, float size, float room) {
            font(size, false, text, room);
            paint.setTextAlign(Paint.Align.RIGHT);
            canvas.drawText(text, x, base, paint);
        }

        void textMiddle(String text, float x, float base, float size, boolean isBig, float room) {
            font(size, isBig, text, room);
            paint.setTextAlign(Paint.Align.CENTER);
            canvas.drawText(text, x, base, paint);
        }

        /** From a box of 24. */
        void icon(Path icon, float x, float y, float size) {
            canvas.save();
            canvas.translate(x - size / 2, y - size / 2);
            canvas.scale(size / 24, size / 24);
            paint.setColor(ink);
            paint.setStyle(Paint.Style.FILL);
            canvas.drawPath(icon, paint);
            canvas.restore();
        }

        /** One for each week. The latest is the darkest. */
        void bars(JSONArray shares, float left, float top, float right, float bottom) throws JSONException {
            int count = shares.length();
            float gap = 4;
            float width = (right - left - gap * (count - 1)) / Math.max(1, count);
            paint.setStyle(Paint.Style.FILL);
            for (int i = 0; i < count; i++) {
                paint.setColor(ink);
                paint.setAlpha(i == count - 1 ? 255 : 150);
                float x = left + i * (width + gap);
                float high = Math.max(2, (float) shares.getDouble(i) * (bottom - top));
                canvas.drawRoundRect(x, bottom - high, x + width, bottom, 3, 3, paint);
            }
            paint.setAlpha(255);
        }

        /** A day of the week. Without a type it was not done, or not yet. */
        void day(float x, float y, float radius, String type, boolean isToday, String letter) {
            paint.setStyle(Paint.Style.FILL);
            if (isToday) {
                paint.setColor(ink);
                canvas.drawCircle(x, y, radius + 3, paint);
                paint.setColor(context.getColor(R.color.box_light));
                canvas.drawCircle(x, y, radius + 1, paint);
            }
            paint.setColor(ink);
            canvas.drawCircle(x, y, radius, paint);
            float line = Math.max(1.5f, radius * 0.12f);
            paint.setColor(type.isEmpty() ? context.getColor(R.color.box_light) : context.getColor(TrainingWidget.colorOf(type)));
            canvas.drawCircle(x, y, radius - line, paint);
            font(radius * 0.95f, true, letter, radius * 2);
            if (type.isEmpty()) paint.setAlpha(110);
            paint.setTextAlign(Paint.Align.CENTER);
            canvas.drawText(letter, x, y - (paint.ascent() + paint.descent()) / 2, paint);
            paint.setAlpha(255);
        }
    }
}
