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
        float scale = Math.max(w / 200f, h / 120f);
        canvas.translate(w - 200 * scale, 0);
        canvas.scale(scale, scale);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeWidth(10);
        paint.setColor(color);
        canvas.drawPath(pathOf(type), paint);
        canvas.restore();
        // Fades out towards the text, which starts at the left and ends at the bottom.
        Paint fade = new Paint();
        fade.setShader(new LinearGradient(0, h, w, 0, new int[] {Color.TRANSPARENT, Color.BLACK}, new float[] {0.36f, 0.66f}, Shader.TileMode.CLAMP));
        fade.setXfermode(new PorterDuffXfermode(PorterDuff.Mode.DST_IN));
        canvas.drawRect(0, 0, w, h, fade);
        return bitmap;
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
                for (int radius = 22; radius <= 118; radius += 24) path.addCircle(180, 10, radius, Path.Direction.CW);
                break;
            case "calisthenics":
                for (int x = 60; x <= 195; x += 27) {
                    path.moveTo(x, 130);
                    path.lineTo(x + 54, -10);
                }
                break;
            case "bodybuilding":
                for (int y = 20; y <= 150; y += 26) {
                    path.moveTo(80, y);
                    path.lineTo(140, y - 47);
                    path.lineTo(200, y);
                }
                break;
            case "yoga":
                for (int h = 36; h <= 156; h += 30) {
                    path.moveTo(140, 130);
                    path.rCubicTo(-0.49f * h, -0.29f * h, -0.44f * h, -0.68f * h, 0, -h);
                    path.rCubicTo(0.44f * h, 0.32f * h, 0.49f * h, 0.71f * h, 0, h);
                }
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
