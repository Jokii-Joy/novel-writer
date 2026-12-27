package com.novelwriter.app;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Typeface;
import android.os.Build;
import android.view.View;

/**
 * R336：应用第一帧就是加载页，不再等约 13MB 离线单文件解析完才出现。
 * R344：系统启动窗口不再画会被各厂商缩放的图标，这是唯一可见的启动图，固定 52dp。
 * 纯代码绘制，尺寸/颜色/字距与 mobile/style.css 的 .boot-screen 一致（白描，无动画）。
 * WebView 在首帧之后才在其下方初始化；完成首屏渲染后由 bootReady 桥移除，另有超时兜底。
 */
final class BootCoverView extends View {
    private final Paint fillPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint markPaint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.SUBPIXEL_TEXT_FLAG);
    private final Paint markTextPaint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.SUBPIXEL_TEXT_FLAG);
    private final Paint captionPaint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.SUBPIXEL_TEXT_FLAG);
    private final float density;
    private final float markSize;
    private final float gap;
    private final float markLineHeight;
    private final float captionLineHeight;
    private int paperColor;
    private int markColor;
    private int onMarkColor;
    private int captionColor;

    BootCoverView(Context context, boolean dark) {
        super(context);
        density = getResources().getDisplayMetrics().density;
        markSize = 52f * density;
        gap = 18f * density;
        markLineHeight = 22f * 1.6f * density;
        captionLineHeight = 11f * 1.6f * density;
        applyColors(dark);
        setBackgroundColor(paperColor);
        markPaint.setTextSize(22f * density);
        markPaint.setTypeface(Build.VERSION.SDK_INT >= 28
            ? Typeface.create(Typeface.SANS_SERIF, 600, false)
            : Typeface.create("sans-serif-medium", Typeface.NORMAL));
        markTextPaint.setTextSize(22f * density);
        markTextPaint.setTypeface(markPaint.getTypeface());
        captionPaint.setTextSize(11f * density);
        captionPaint.setTypeface(Typeface.create("sans-serif", Typeface.NORMAL));
        captionPaint.setLetterSpacing(0.16f);
        setContentDescription("正在打开手稿…");
    }

    private void applyColors(boolean dark) {
        paperColor = dark ? Color.rgb(0x0B, 0x0B, 0x0B) : Color.WHITE;
        markColor = dark ? Color.rgb(0xF3, 0xF3, 0xEF) : Color.rgb(0x0B, 0x0B, 0x0B);
        onMarkColor = dark ? Color.rgb(0x0B, 0x0B, 0x0B) : Color.WHITE;
        captionColor = dark ? Color.rgb(0xDE, 0xDE, 0xD8) : Color.rgb(0x74, 0x74, 0x6E);
        markTextPaint.setColor(onMarkColor);
        captionPaint.setColor(captionColor);
    }

    @Override
    protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        float centerX = getWidth() / 2f;
        float totalHeight = markSize + gap + captionLineHeight;
        float top = getHeight() / 2f - totalHeight / 2f;
        fillPaint.setColor(markColor);
        canvas.drawRect(centerX - markSize / 2f, top, centerX + markSize / 2f, top + markSize, fillPaint);
        drawCenteredLine(canvas, markTextPaint, "精", centerX, top + (markSize - markLineHeight) / 2f, markLineHeight);
        float captionTop = top + markSize + gap;
        drawCenteredLine(canvas, captionPaint, "正在打开手稿…", centerX, captionTop, captionLineHeight);
    }

    private void drawCenteredLine(Canvas canvas, Paint paint, String text, float centerX, float lineTop, float lineHeight) {
        Paint.FontMetrics metrics = paint.getFontMetrics();
        float baseline = lineTop + (lineHeight - (metrics.descent - metrics.ascent)) / 2f - metrics.ascent;
        canvas.drawText(text, centerX - paint.measureText(text) / 2f, baseline, paint);
    }
}
