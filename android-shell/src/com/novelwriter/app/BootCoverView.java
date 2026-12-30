package com.novelwriter.app;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.SweepGradient;
import android.graphics.Typeface;
import android.os.Build;
import android.view.View;

/**
 * R346：原创动态墨印启动画面，Android 8 起共用。纸面上先落下一滴墨，墨迹舒展为圆角印面，
 * 「精」与当前正在打开手稿的说明依次浮现；随后一道渐细的墨痕沿印外缓缓环行，加载多久就动多久。
 * 纯原生 Canvas 绘制，不依赖第三方库或位图，日夜与既有纸墨配色一致；网页首帧画好后由壳淡出。
 */
final class BootCoverView extends View {
    private static final float MARK_DP = 64f;
    private static final float GAP_DP = 24f;
    private static final float CAPTION_LINE_HEIGHT_DP = 19.2f;
    private static final float CAPTION_TEXT_DP = 12f;
    private static final float GLYPH_TEXT_DP = 31f;
    private static final float ORBIT_RADIUS_DP = 40f;
    private static final float ORBIT_STROKE_DP = 1.8f;
    private static final float ORBIT_TRAIL_DEGREES = 118f;
    private static final float ORBIT_SPEED_DEGREES_PER_SECOND = 150f;

    private final float density;
    private final float markSize;
    private final float gap;
    private final float captionLineHeight;
    private final Paint sealPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint glyphPaint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.SUBPIXEL_TEXT_FLAG);
    private final Paint captionPaint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.SUBPIXEL_TEXT_FLAG);
    private final Paint ripplePaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint orbitPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final float glyphBaseline;
    private SweepGradient orbitShader;
    private int paperColor;
    private int markColor;
    private int onMarkColor;
    private int captionColor;
    private long startedAtNanos = 0L;

    BootCoverView(Context context, boolean dark) {
        super(context);
        density = getResources().getDisplayMetrics().density;
        markSize = dp(MARK_DP);
        gap = dp(GAP_DP);
        captionLineHeight = dp(CAPTION_LINE_HEIGHT_DP);

        sealPaint.setStyle(Paint.Style.FILL);
        glyphPaint.setTextSize(dp(GLYPH_TEXT_DP));
        glyphPaint.setTypeface(Build.VERSION.SDK_INT >= 28
            ? Typeface.create(Typeface.SANS_SERIF, 600, false)
            : Typeface.create("sans-serif-medium", Typeface.NORMAL));
        glyphPaint.setTextAlign(Paint.Align.CENTER);
        Paint.FontMetrics glyphMetrics = glyphPaint.getFontMetrics();
        glyphBaseline = -(glyphMetrics.ascent + glyphMetrics.descent) / 2f;
        captionPaint.setTextSize(dp(CAPTION_TEXT_DP));
        captionPaint.setTypeface(Typeface.create("sans-serif", Typeface.NORMAL));
        captionPaint.setLetterSpacing(0.16f);
        ripplePaint.setStyle(Paint.Style.STROKE);
        orbitPaint.setStyle(Paint.Style.STROKE);
        orbitPaint.setStrokeCap(Paint.Cap.ROUND);
        orbitPaint.setStrokeWidth(dp(ORBIT_STROKE_DP));
        applyColors(dark);
        setBackgroundColor(paperColor);
        setContentDescription("正在打开手稿…");
    }

    private float dp(float value) {
        return value * density;
    }

    private void applyColors(boolean dark) {
        paperColor = dark ? Color.rgb(0x1F, 0x1F, 0x1F) : Color.WHITE;
        markColor = dark ? Color.rgb(0xD9, 0xD9, 0xD9) : Color.rgb(0x0B, 0x0B, 0x0B);
        onMarkColor = dark ? Color.rgb(0x1F, 0x1F, 0x1F) : Color.WHITE;
        captionColor = dark ? Color.rgb(0xD9, 0xD9, 0xD9) : Color.rgb(0x74, 0x74, 0x6E);
        sealPaint.setColor(markColor);
        glyphPaint.setColor(onMarkColor);
        captionPaint.setColor(captionColor);
        ripplePaint.setColor(markColor);
        orbitShader = new SweepGradient(0f, 0f,
            new int[] { markColor & 0x00FFFFFF, markColor, markColor },
            new float[] { 0f, ORBIT_TRAIL_DEGREES / 360f, 1f });
        orbitPaint.setShader(orbitShader);
    }

    @Override
    protected void onAttachedToWindow() {
        super.onAttachedToWindow();
        // 使用系统 VSync 调度；动画时钟在首次真正绘制时才起算，慢设备不会绕过墨滴展开。
        postInvalidateOnAnimation();
    }

    @Override
    protected void onDetachedFromWindow() {
        startedAtNanos = 0L;
        super.onDetachedFromWindow();
    }

    @Override
    protected void onWindowVisibilityChanged(int visibility) {
        super.onWindowVisibilityChanged(visibility);
        if (visibility == VISIBLE) postInvalidateOnAnimation();
    }

    @Override
    protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        long now = System.nanoTime();
        if (startedAtNanos == 0L) startedAtNanos = now;
        float seconds = (now - startedAtNanos) / 1000000000f;
        float centerX = getWidth() / 2f;
        float centerY = getHeight() / 2f - (gap + captionLineHeight) / 2f;

        // 1. 两圈由墨点向外散开的淡墨晕，首圈先起，第二圈稍后，均在印面成形时淡去。
        drawRipple(canvas, seconds, 0.09f, 1.05f, 71f, 0.24f, centerX, centerY);
        drawRipple(canvas, seconds, 0.23f, 1.12f, 62f, 0.17f, centerX, centerY);

        // 2. 墨滴先出现，再沿横向铺成墨痕，随后纵向舒展开来成为圆角印面，尺寸只增不减。
        if (seconds < 0.13f) {
            float radius = dp(4.5f) * easeOutCubic(clamp(seconds / 0.13f));
            if (radius > 0f) canvas.drawCircle(centerX, centerY, radius, sealPaint);
        } else {
            float width = dp(9f + 55f * easeOutCubic(clamp((seconds - 0.13f) / 0.38f)));
            float height = dp(9f + 55f * easeOutCubic(clamp((seconds - 0.27f) / 0.38f)));
            float radius = Math.min(height / 2f, dp(10f));
            canvas.drawRoundRect(centerX - width / 2f, centerY - height / 2f,
                centerX + width / 2f, centerY + height / 2f, radius, radius, sealPaint);
        }

        // 3. 印面接近成形后，「精」浮起，手稿说明同时淡入并停止在固定位置，字号不再变化。
        float glyphAppear = easeOutCubic(clamp((seconds - 0.52f) / 0.35f));
        if (glyphAppear > 0f) {
            int save = canvas.save();
            glyphPaint.setAlpha(Math.round(255f * glyphAppear));
            canvas.translate(centerX, centerY + dp(0.35f) + (1f - glyphAppear) * dp(2.8f));
            float glyphScale = 0.90f + 0.10f * glyphAppear;
            canvas.scale(glyphScale, glyphScale);
            canvas.drawText("精", 0f, glyphBaseline, glyphPaint);
            canvas.restoreToCount(save);
        }

        float captionAppear = easeOutCubic(clamp((seconds - 0.68f) / 0.38f));
        if (captionAppear > 0f) {
            captionPaint.setAlpha(Math.round(255f * captionAppear));
            float captionTop = centerY + markSize / 2f + gap + (1f - captionAppear) * dp(3f);
            drawCenteredLine(canvas, captionPaint, "正在打开手稿…", centerX, captionTop, captionLineHeight);
        }

        // 4. 印面外沿一道尾迹渐隐的墨痕匀速环行；只转淡出的尾迹，不缩放印面。
        float orbitAppear = easeOutCubic(clamp((seconds - 0.36f) / 0.50f));
        if (orbitAppear > 0f) {
            float headDegrees = -105f + (seconds * ORBIT_SPEED_DEGREES_PER_SECOND) % 360f;
            float radius = dp(ORBIT_RADIUS_DP);
            int save = canvas.save();
            canvas.translate(centerX, centerY);
            canvas.rotate(headDegrees - ORBIT_TRAIL_DEGREES);
            orbitPaint.setAlpha(Math.round(255f * 0.90f * orbitAppear));
            canvas.drawArc(-radius, -radius, radius, radius, 0f, ORBIT_TRAIL_DEGREES, false, orbitPaint);
            canvas.restoreToCount(save);
        }

        if (isAttachedToWindow()) postInvalidateOnAnimation();
    }

    private void drawRipple(Canvas canvas, float seconds, float start, float duration,
                            float maxRadiusDp, float strength, float centerX, float centerY) {
        if (seconds < start || seconds > start + duration) return;
        float progress = clamp((seconds - start) / duration);
        float radius = dp(4.5f) + dp(maxRadiusDp - 4.5f) * easeOutCubic(progress);
        float rest = 1f - progress;
        ripplePaint.setAlpha(Math.round(255f * strength * rest * rest));
        ripplePaint.setStrokeWidth(dp(1.15f) * (1f - 0.3f * progress));
        canvas.drawCircle(centerX, centerY, radius, ripplePaint);
    }

    private float clamp(float value) {
        return value < 0f ? 0f : (value > 1f ? 1f : value);
    }

    private float easeOutCubic(float progress) {
        float rest = 1f - clamp(progress);
        return 1f - rest * rest * rest;
    }

    private void drawCenteredLine(Canvas canvas, Paint paint, String text, float centerX, float lineTop, float lineHeight) {
        Paint.FontMetrics metrics = paint.getFontMetrics();
        float baseline = lineTop + (lineHeight - (metrics.descent - metrics.ascent)) / 2f - metrics.ascent;
        canvas.drawText(text, centerX - paint.measureText(text) / 2f, baseline, paint);
    }
}
