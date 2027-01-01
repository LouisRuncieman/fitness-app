package com.louisruncieman.quarter;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PorterDuff;
import android.graphics.PorterDuffXfermode;
import android.graphics.Shader;

/** The pattern of each type of training, drawn as in the app. Keep it the same as TypePattern.vue. */
class TypePattern {

    private static final int CORNER = 24;
    /** The outline of the card, which stays free. As in the drawables. */
    private static final int OUTLINE = 3;
    /** A card up to this wide has a smaller flower. In dp, as in the app. */
    private static final int SMALL = 160;

    /** Sizes are in dp. */
    static Bitmap draw(String type, int color, int width, int height, float density) {
        int w = Math.max(1, Math.round(width * density));
        int h = Math.max(1, Math.round(height * density));
        Bitmap bitmap = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bitmap);
        Path card = new Path();
        float edge = OUTLINE * density;
        float corner = (CORNER - OUTLINE) * density;
        card.addRoundRect(edge, edge, w - edge, h - edge, corner, corner, Path.Direction.CW);
        canvas.save();
        canvas.clipPath(card);
        // The app draws in a box of 200 by 120 that covers the card, from the top right corner.
        if (type.equals("yoga")) {
            // The flower has the same size on every card, and is smaller on a small one. Its middle is near the corner.
            float size = (width <= SMALL ? 0.6f : 1) * density;
            canvas.translate(w - 29 * size, 23 * size);
            canvas.scale(size, size);
        } else {
            float scale = Math.max(w / 200f, h / 120f);
            canvas.translate(w - 200 * scale, 0);
            canvas.scale(scale, scale);
        }
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeWidth(10);
        paint.setColor(color);
        // A little quieter, as in the app.
        if (type.equals("yoga")) paint.setAlpha(204);
        canvas.drawPath(pathOf(type), paint);
        canvas.restore();
        // Fades out towards the text, which starts at the left and ends at the bottom.
        Paint fade = new Paint();
        fade.setShader(new LinearGradient(0, h, w, 0, new int[] {Color.TRANSPARENT, Color.BLACK}, new float[] {0.36f, 0.66f}, Shader.TileMode.CLAMP));
        fade.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.DST_IN));
        canvas.drawRect(0, 0, w, h, fade);
        return bitmap;
    }

    /** Five round petals with their tips at the radius, and dips between them. As in flower.ts. */
    private static void addPetals(Path path, float radius, float depth) {
        double turn = 2 * Math.PI / 5;
        double start = Math.PI * 0.18;
        float dip = radius - depth;
        float bulge = dip + depth * 4 / 3;
        path.moveTo(xAt(dip, start - turn / 2), yAt(dip, start - turn / 2));
        for (int petal = 0; petal < 5; petal++) {
            double from = start + (petal - 0.5) * turn;
            path.cubicTo(xAt(bulge, from + turn * 0.1), yAt(bulge, from + turn * 0.1), xAt(bulge, from + turn * 0.9), yAt(bulge, from + turn * 0.9), xAt(dip, from + turn), yAt(dip, from + turn));
        }
        path.close();
    }

    private static float xAt(float radius, double angle) {
        return (float) (radius * Math.sin(angle));
    }

    private static float yAt(float radius, double angle) {
        return (float) (-radius * Math.cos(angle));
    }

    private static Path pathOf(String type) {
        Path path = new Path();
        switch (type) {
            case "running":
                for (int x = 60; x <= 195; x += 27) {
                    path.moveTo(x, 130);
                    path.cubicTo(x, 60, x + 54, 60, x + 54, -10);
                }
                break;
            case "powerlifting":
            case "bodybuilding":
                for (int radius = 22; radius <= 118; radius += 24) path.addCircle(180, 10, radius, Path.Direction.CW);
                break;
            case "calisthenics":
                for (int x = 60; x <= 195; x += 27) {
                    path.moveTo(x, 130);
                    path.lineTo(x + 54, -10);
                }
                break;
            case "yoga":
                for (int ring = 0; ring < 12; ring++) addPetals(path, 58 + ring * 52, Math.min(60, 20 + ring * 12));
                break;
            default:
                for (int y = 0; y <= 130; y += 26) {
                    path.moveTo(70, y);
                    for (int i = 0; i < 6; i++) path.rLineTo(24, i % 2 == 0 ? -24 : 24);
                }
        }
        return path;
    }
}
