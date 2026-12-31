package com.louisruncieman.quarter;

import static org.junit.Assert.assertEquals;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.drawable.AdaptiveIconDrawable;
import java.io.File;
import java.io.FileOutputStream;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.GraphicsMode;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
public class IconTest {

    /** Also draws it to build/widget. */
    @Test
    public void hasFourEqualQuarters() throws Exception {
        AdaptiveIconDrawable icon = (AdaptiveIconDrawable) RuntimeEnvironment.getApplication().getDrawable(R.mipmap.ic_launcher);
        Bitmap bitmap = Bitmap.createBitmap(864, 432, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bitmap);
        icon.getBackground().setBounds(0, 0, 432, 432);
        icon.getBackground().draw(canvas);
        icon.getForeground().setBounds(0, 0, 432, 432);
        icon.getForeground().draw(canvas);
        int brand = bitmap.getPixel(2, 2);
        int[] painted = new int[4];
        for (int y = 0; y < 432; y++) for (int x = 0; x < 432; x++) if (bitmap.getPixel(x, y) != brand) painted[(y / 216) * 2 + x / 216]++;
        for (int count : painted) assertEquals(painted[0], count, painted[0] * 0.01);
        canvas.translate(432, 0);
        canvas.clipRect(0, 0, 432, 432);
        canvas.drawColor(Color.DKGRAY);
        icon.getMonochrome().setBounds(0, 0, 432, 432);
        icon.getMonochrome().draw(canvas);
        new File("build/widget").mkdirs();
        try (FileOutputStream out = new FileOutputStream("build/widget/icon.png")) {
            bitmap.compress(Bitmap.CompressFormat.PNG, 100, out);
        }
    }
}
