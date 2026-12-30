package com.novelwriter.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.UiModeManager;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Intent;
import android.content.res.Configuration;
import android.database.Cursor;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewTreeObserver;
import android.view.animation.DecelerateInterpolator;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.JavascriptInterface;
import android.widget.FrameLayout;
import android.window.SplashScreen;
import android.window.SplashScreenView;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.AtomicMoveNotSupportedException;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.List;

/**
 * 精神空间 · 安卓 WebView 壳（R279）。
 *
 * 页面本体是构建时打进 assets/offline.html 的「精神空间离线版」：一份自带最新
 * app.js / style.css / offline-loader.js、配对会话和书稿快照的单文件网页。
 * 它不依赖任何远程页面就能打开和编辑；同步由网页自身完成（回到同一 Wi-Fi 且
 * 电脑端打开时自动推送本机改动并拉取电脑更新）。壳本身不解析书稿、不保存密钥，
 * 只负责提供 WebView、DOM Storage、明文局域网访问和系统返回键。
 */
public class MainActivity extends Activity {
    private static final String START_URL = "file:///android_asset/offline.html";
    private static final int PAPER = Color.WHITE;
    private static final int INK = Color.rgb(0x0B, 0x0B, 0x0B);
    private static final int NIGHT_PAPER = Color.rgb(0x1F, 0x1F, 0x1F);
    private static final int NIGHT_INK = Color.rgb(0xD9, 0xD9, 0xD9);
    private static final int REQUEST_PICK_BACKUP = 4011;

    private WebView webView;
    private View bootCover;
    private View fadingCover;
    private boolean bootFinished = false;
    private ExportBridge exportBridge;
    private boolean backupPickInFlight = false;
    private boolean lastSystemDark = false;
    // R339: a manual day/night choice lasts only inside this open Activity; every launch starts in follow mode.
    private volatile boolean sessionFollowsSystem = true;
    // Only a fallback if the page never reports its first painted frame; the normal handoff is bootReady().
    private static final long BOOT_COVER_TIMEOUT_MS = 30000;
    private static final long SPLASH_FADE_MS = 180;
    // R346: let the ink-drop intro play on the UI thread before WebView construction begins.
    private static final long BOOT_INTRO_MS = 1100;
    private final Runnable finishBoot = new Runnable() {
        @Override
        public void run() {
            if (bootFinished) return;
            bootFinished = true;
            final View cover = bootCover;
            bootCover = null;
            if (cover == null) return;
            fadingCover = cover;
            cover.animate().alpha(0f).setDuration(SPLASH_FADE_MS)
                .setInterpolator(new DecelerateInterpolator())
                .withEndAction(new Runnable() {
                    @Override
                    public void run() {
                        if (fadingCover == cover) fadingCover = null;
                        ViewGroup parent = (ViewGroup) cover.getParent();
                        if (parent != null) parent.removeView(cover);
                    }
                }).start();
        }
    };

    @SuppressLint({"SetJavaScriptEnabled", "SetJavaScriptCanAccessClipboard"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // R339: every fresh launch follows the phone again. Older versions stored an app-wide
        // night override in UiModeManager; clear it before choosing the launch window and splash.
        resetApplicationNightMode();
        boolean systemDark = isSystemNightMode();
        lastSystemDark = systemDark;
        boolean launchDark = systemDark;
        int launchTheme = getResources().getIdentifier(
            launchDark ? "AppThemeDark" : "AppThemeLight", "style", getPackageName());
        if (launchTheme != 0) setTheme(launchTheme);
        else setTheme(launchDark ? android.R.style.Theme_Material_NoActionBar
            : android.R.style.Theme_Material_Light_NoActionBar);
        super.onCreate(savedInstanceState);

        // R346: the starting window is only theme paper. Every supported Android version
        // shows the same native-drawn animated ink seal above the not-yet-painted WebView.
        // Draw the animated cover first, give its short intro time to play, then build the WebView
        // behind it so construction cannot stall the opening frames; hand off with one short fade.
        final FrameLayout launchRoot = new FrameLayout(this);
        launchRoot.setBackgroundColor(launchDark ? NIGHT_PAPER : PAPER);
        bootCover = new BootCoverView(this, launchDark);
        launchRoot.addView(bootCover, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(launchRoot, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        applySystemBars(launchDark);
        if (Build.VERSION.SDK_INT >= 31) {
            getSplashScreen().setOnExitAnimationListener(new SplashScreen.OnExitAnimationListener() {
                @Override
                public void onSplashScreenExit(SplashScreenView splashScreenView) {
                    // Only background paper was drawn there; the animated cover is already underneath.
                    splashScreenView.remove();
                }
            });
        }
        launchRoot.getViewTreeObserver().addOnDrawListener(new ViewTreeObserver.OnDrawListener() {
            private boolean scheduled = false;

            @Override
            public void onDraw() {
                if (scheduled) return;
                scheduled = true;
                // Keep the UI thread free for the ink-drop intro; then construct the WebView
                // behind the still-moving cover. The timeout starts only with that work.
                launchRoot.postDelayed(new Runnable() {
                    @Override
                    public void run() {
                        createWebView(launchRoot, launchDark);
                    }
                }, BOOT_INTRO_MS);
            }
        });
    }

    /** R346: build the WebView behind the already-moving ink seal. */
    private void createWebView(FrameLayout launchRoot, boolean launchDark) {
        if (webView != null || isFinishing() || isDestroyed()) return;
        // The system may have changed while the first frame was being drawn.
        boolean currentDark = sessionFollowsSystem ? isSystemNightMode() : launchDark;
        WebView view = new WebView(this);
        view.setBackgroundColor(currentDark ? NIGHT_PAPER : PAPER);
        WebSettings settings = view.getSettings();

        // 页面本体是随包携带的可信本地 HTML；脚本和同步逻辑全部来自它。
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(false);
        // file:// 页面需要访问电脑在局域网里的明文 HTTP 同步接口；离线 HTML 本身
        // 是应用私有且不可篡改的资产，只允许它发起这些请求。
        settings.setAllowFileAccessFromFileURLs(true);
        settings.setAllowUniversalAccessFromFileURLs(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(false);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setTextZoom(100);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);

        view.setWebChromeClient(new WebChromeClient());
        // R292：整本导出时把生成的 TXT/DOCX 字节交给原生层保存。只注册给这份
        // 本地可信页面；WebView 不导航到远程页面（见下方 shouldOverrideUrlLoading）。
        exportBridge = new ExportBridge();
        view.addJavascriptInterface(exportBridge, "NWAndroid");
        view.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String scheme = request.getUrl().getScheme();
                // 只允许加载应用私有资产；远程页面不进入带原生导出接口的 WebView。
                return !"file".equalsIgnoreCase(scheme);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                syncFollowedSystemTheme();
            }
        });
        webView = view;
        // Under the cover: no frame of empty paper or unstyled HTML is exposed while loading.
        launchRoot.addView(view, 0, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        applySystemBars(currentDark);
        // Always load the fresh URL: a restored page from an earlier run must not bring back a manual theme.
        view.loadUrl(launchUrl(currentDark));
        view.postDelayed(finishBoot, BOOT_COVER_TIMEOUT_MS);
    }

    /** R339: the first page always starts automatic, using the same light/dark value as the launch window. */
    private String launchUrl(boolean dark) {
        String theme = dark ? "dark" : "light";
        return START_URL + "?nwSystemTheme=" + theme + "&nwLaunchTheme=" + theme + "&nwFollowsSystem=1";
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) webView.goBack();
        else super.onBackPressed();
    }

    // R317：自动备份的恢复按钮交给系统文件选择器，用户可挑选任意一份本应用
    // 生成的 JSON 备份。读取完立即把原文交给网页校验和恢复，不保留 URI 权限。
    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != REQUEST_PICK_BACKUP) return;
        backupPickInFlight = false;
        if (resultCode != RESULT_OK || data == null || data.getData() == null) {
            deliverAutoBackupPick(null, "");
            return;
        }
        try (InputStream in = getContentResolver().openInputStream(data.getData())) {
            if (in == null) throw new IOException("无法读取所选的备份文件");
            String raw = exportBridge.readUtf8Limited(in);
            deliverAutoBackupPick(raw, "");
        } catch (Throwable failure) {
            String message = failure.getMessage() == null || failure.getMessage().trim().isEmpty()
                ? "读取备份文件失败" : failure.getMessage();
            deliverAutoBackupPick(null, message);
        }
    }

    private void deliverAutoBackupPick(final String raw, final String error) {
        final WebView target = webView;
        if (target == null) return;
        runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (webView == null) return;
                String argument = raw == null ? "null" : JSONObject.quote(raw);
                String script = "window.__nwAutoBackupPicked && window.__nwAutoBackupPicked(" +
                    argument + "," + JSONObject.quote(error == null ? "" : error) + ");";
                webView.evaluateJavascript(script, null);
            }
        });
    }

    @Override
    protected void onPause() {
        if (webView != null) webView.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) webView.onResume();
        syncFollowedSystemTheme();
    }

    @Override
    public void onConfigurationChanged(Configuration newConfig) {
        super.onConfigurationChanged(newConfig);
        boolean systemDark = (newConfig.uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES;
        boolean changed = systemDark != lastSystemDark;
        lastSystemDark = systemDark;
        if (!changed) return;
        if (!sessionFollowsSystem) return;
        applySystemBars(systemDark);
        syncWebSystemTheme(systemDark);
    }

    /** 仍在跟随系统时，把当前系统深浅同时推给原生栏和已经切换过配置的 WebView。 */
    private void syncFollowedSystemTheme() {
        if (!sessionFollowsSystem) return;
        boolean dark = isSystemNightMode();
        lastSystemDark = dark;
        applySystemBars(dark);
        syncWebSystemTheme(dark);
    }

    private void syncWebSystemTheme(boolean dark) {
        WebView view = webView;
        if (view == null) return;
        String script = "window.__NWM__ && typeof window.__NWM__.applySystemTheme === 'function' && window.__NWM__.applySystemTheme('"
            + (dark ? "dark" : "light") + "');";
        view.evaluateJavascript(script, null);
    }

    @Override
    protected void onDestroy() {
        if (fadingCover != null) {
            fadingCover.animate().cancel();
            fadingCover = null;
        }
        bootCover = null;
        if (webView != null) {
            webView.stopLoading();
            webView.setWebChromeClient(null);
            webView.loadUrl("about:blank");
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    private boolean isSystemNightMode() {
        int mode = getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        return mode == Configuration.UI_MODE_NIGHT_YES;
    }

    /**
     * R339: do not store a manual theme as an app-wide night override. AUTO only clears
     * any leftover preference written by R334-R338 so the next launch follows the phone again.
     */
    private void resetApplicationNightMode() {
        if (Build.VERSION.SDK_INT < 31) return;
        try {
            UiModeManager manager = (UiModeManager) getSystemService(UI_MODE_SERVICE);
            if (manager == null) return;
            manager.setApplicationNightMode(UiModeManager.MODE_NIGHT_AUTO);
        } catch (Throwable ignored) {
            // Older/vendor ROMs still get the matching windowBackground and WebView colours.
        }
    }

    /**
     * R304：网页主题切换时，同步真实系统栏颜色与深浅图标。
     * WebView 内网页的亮色是纯白 #FFFFFF、夜色是 #1F1F1F / #D9D9D9；Android 8.0 以下
     * 不支持浅色导航栏图标，底部保持墨黑，避免白底白图标看不清。
     */
    private void applySystemBars(boolean dark) {
        int barColor = dark ? NIGHT_PAPER : PAPER;
        getWindow().setStatusBarColor(barColor);
        View decor = getWindow().getDecorView();
        int flags = decor.getSystemUiVisibility();
        if (dark) flags &= ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
        else flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            getWindow().setNavigationBarColor(barColor);
            if (dark) flags &= ~View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            else flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        } else {
            getWindow().setNavigationBarColor(INK);
        }
        decor.setSystemUiVisibility(flags);
        if (webView != null) webView.setBackgroundColor(barColor);
    }

    /**
     * R292：JavaScript bridge for whole-book export.
     * JS runs on the WebView's JavaBridge thread, so MediaStore / file writes are safe here.
     */
    public class ExportBridge {
        private static final String DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
        private static final String AUTO_BACKUP_NAME = "精神空间-自动备份.json";
        private static final String AUTO_BACKUP_DIR = Environment.DIRECTORY_DOWNLOADS + "/精神空间自动备份";
        private static final int AUTO_BACKUP_MAX_BYTES = 64 * 1024 * 1024;

        @JavascriptInterface
        public void setStatusBarTheme(final String theme) {
            final boolean dark = "dark".equalsIgnoreCase(theme);
            runOnUiThread(new Runnable() {
                @Override
                public void run() { applySystemBars(dark); }
            });
        }

        @JavascriptInterface
        public void setApplicationTheme(final String theme, final boolean followsSystem) {
            final boolean dark = "dark".equalsIgnoreCase(theme);
            // Remember only in this Activity instance; never carry a manual choice into a fresh launch.
            sessionFollowsSystem = followsSystem;
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    applySystemBars(dark);
                }
            });
        }

        @JavascriptInterface
        public void bootReady() {
            runOnUiThread(finishBoot);
        }

        @JavascriptInterface
        public String saveExport(String rawName, String rawMime, String base64Data) {
            Uri inserted = null;
            try {
                if (base64Data == null) return errorJson("导出内容为空");
                String name = safeExportName(rawName);
                String mime = normalizedMime(rawMime, name);
                byte[] bytes = Base64.decode(base64Data, Base64.DEFAULT);
                if (bytes == null) return errorJson("导出内容为空");

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    try {
                        return saveToPublicDownloads(name, mime, bytes);
                    } catch (Exception publicError) {
                        // Some vendor ROMs restrict Downloads inserts; still keep the manuscript.
                        return saveToAppStorage(name, mime, bytes);
                    }
                }
                return saveToAppStorage(name, mime, bytes);
            } catch (Throwable failure) {
                String message = failure instanceof OutOfMemoryError
                    ? "手机内存不足，导出文件太大"
                    : ((failure.getMessage() == null || failure.getMessage().trim().isEmpty())
                        ? "保存到手机失败" : failure.getMessage());
                return errorJson(message);
            }
        }

        /**
         * R314: silent local backup. The private copy is written atomically and is
         * auto-restored at startup; Android 10+ also keeps one public Downloads copy
         * so the manuscript can survive clearing app data. No UI/button is involved.
         */
        @JavascriptInterface
        public String saveAutoBackup(String rawJson) {
            boolean privateOk = false;
            boolean publicOk = false;
            String lastError = "";
            try {
                if (rawJson == null || rawJson.length() < 2) return errorJson("备份内容为空");
                byte[] bytes = rawJson.getBytes(StandardCharsets.UTF_8);
                try {
                    writePrivateAutoBackup(bytes);
                    privateOk = true;
                } catch (Throwable failure) {
                    lastError = failure.getMessage() == null ? "私有备份写入失败" : failure.getMessage();
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    try {
                        publicOk = writePublicAutoBackup(bytes);
                    } catch (Throwable failure) {
                        lastError = failure.getMessage() == null ? "下载目录备份写入失败" : failure.getMessage();
                    }
                }
                if (!privateOk && !publicOk) return errorJson(lastError);
                try {
                    JSONObject result = new JSONObject();
                    result.put("ok", true);
                    result.put("private", privateOk);
                    result.put("public", publicOk);
                    result.put("filename", AUTO_BACKUP_NAME);
                    return result.toString();
                } catch (Exception jsonFailure) {
                    return "{\"ok\":true}";
                }
            } catch (Throwable failure) {
                return errorJson(failure.getMessage() == null ? "自动备份失败" : failure.getMessage());
            }
        }

        /** Returns the newest readable local backup, or an empty string. */
        @JavascriptInterface
        public String loadAutoBackup() {
            try {
                String raw = readPrivateAutoBackup();
                if (looksLikeBackup(raw)) return raw;
            } catch (Throwable ignored) { /* try the public copy */ }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                try {
                    String raw = readPublicAutoBackup();
                    if (looksLikeBackup(raw)) return raw;
                } catch (Throwable ignored) { /* unavailable after reinstall on some ROMs */ }
            }
            return "";
        }

        /** Human-readable primary location for the latest local backup. */
        @JavascriptInterface
        public String getAutoBackupAddress() {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                return AUTO_BACKUP_DIR + "/" + AUTO_BACKUP_NAME;
            }
            return "应用私有目录/backup/auto-backup.json";
        }

        /** R317: let the writer choose any JSON backup in the system file picker. */
        @JavascriptInterface
        public void pickAutoBackup() {
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    if (backupPickInFlight) return;
                    try {
                        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                        intent.addCategory(Intent.CATEGORY_OPENABLE);
                        intent.setType("*/*");
                        backupPickInFlight = true;
                        startActivityForResult(intent, REQUEST_PICK_BACKUP);
                    } catch (Throwable failure) {
                        backupPickInFlight = false;
                        String message = failure.getMessage() == null ? "无法打开文件选择器" : failure.getMessage();
                        deliverAutoBackupPick(null, message);
                    }
                }
            });
        }

        @JavascriptInterface
        public void clearAutoBackup() {
            try {
                File dir = new File(getFilesDir(), "backup");
                new File(dir, "auto-backup.json").delete();
                new File(dir, "auto-backup.tmp").delete();
            } catch (Throwable ignored) { /* best effort */ }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                try { deletePublicAutoBackups(getContentResolver()); } catch (Throwable ignored) { /* best effort */ }
            }
        }

        private boolean looksLikeBackup(String raw) {
            if (raw == null || raw.length() < 2) return false;
            try {
                JSONObject object = new JSONObject(raw);
                return object.optJSONObject("session") != null && object.optJSONObject("library") != null;
            } catch (Throwable invalid) {
                return false;
            }
        }

        private void writePrivateAutoBackup(byte[] bytes) throws Exception {
            File dir = new File(getFilesDir(), "backup");
            if (!dir.exists() && !dir.mkdirs()) throw new IOException("无法创建备份目录");
            File temp = new File(dir, "auto-backup.tmp");
            File target = new File(dir, "auto-backup.json");
            try (FileOutputStream out = new FileOutputStream(temp)) {
                out.write(bytes);
                out.flush();
                out.getFD().sync();
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                try {
                    Files.move(temp.toPath(), target.toPath(), StandardCopyOption.REPLACE_EXISTING, StandardCopyOption.ATOMIC_MOVE);
                } catch (AtomicMoveNotSupportedException atomicFailure) {
                    Files.move(temp.toPath(), target.toPath(), StandardCopyOption.REPLACE_EXISTING);
                }
            } else {
                if (target.exists() && !target.delete()) throw new IOException("无法更新旧备份");
                if (!temp.renameTo(target)) throw new IOException("无法保存自动备份");
            }
        }

        private String readPrivateAutoBackup() throws Exception {
            File file = new File(new File(getFilesDir(), "backup"), "auto-backup.json");
            if (!file.isFile() || file.length() < 2 || file.length() > AUTO_BACKUP_MAX_BYTES) return "";
            try (FileInputStream in = new FileInputStream(file)) {
                return readUtf8Limited(in);
            }
        }

        private String readUtf8Limited(InputStream in) throws Exception {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[16 * 1024];
            int total = 0;
            int count;
            while ((count = in.read(buffer)) != -1) {
                total += count;
                if (total > AUTO_BACKUP_MAX_BYTES) throw new IOException("备份文件过大");
                out.write(buffer, 0, count);
            }
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        }

        private boolean writePublicAutoBackup(byte[] bytes) throws Exception {
            ContentResolver resolver = getContentResolver();
            deletePublicAutoBackups(resolver);
            ContentValues values = new ContentValues();
            values.put(MediaStore.Downloads.DISPLAY_NAME, AUTO_BACKUP_NAME);
            values.put(MediaStore.Downloads.MIME_TYPE, "application/json");
            values.put(MediaStore.Downloads.RELATIVE_PATH, AUTO_BACKUP_DIR);
            values.put(MediaStore.Downloads.IS_PENDING, 1);
            Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
            if (uri == null) return false;
            boolean committed = false;
            try {
                OutputStream out = resolver.openOutputStream(uri, "w");
                if (out == null) throw new IOException("无法写入下载目录备份");
                try {
                    out.write(bytes);
                    out.flush();
                } finally {
                    out.close();
                }
                ContentValues done = new ContentValues();
                done.put(MediaStore.Downloads.IS_PENDING, 0);
                resolver.update(uri, done, null, null);
                committed = true;
                return true;
            } finally {
                if (!committed) {
                    try { resolver.delete(uri, null, null); } catch (Exception ignored) { /* best effort */ }
                }
            }
        }

        private void deletePublicAutoBackups(ContentResolver resolver) {
            List<Uri> stale = new ArrayList<>();
            try (Cursor cursor = resolver.query(
                    MediaStore.Downloads.EXTERNAL_CONTENT_URI,
                    new String[]{MediaStore.Downloads._ID},
                    MediaStore.Downloads.DISPLAY_NAME + " LIKE ?",
                    new String[]{"精神空间-自动备份%"},
                    null)) {
                if (cursor != null) {
                    while (cursor.moveToNext()) {
                        stale.add(ContentUris.withAppendedId(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cursor.getLong(0)));
                    }
                }
            } catch (Exception ignored) { /* query may be restricted on some ROMs */ }
            for (Uri uri : stale) {
                try { resolver.delete(uri, null, null); } catch (Exception ignored) { /* keep going */ }
            }
        }

        private String readPublicAutoBackup() throws Exception {
            ContentResolver resolver = getContentResolver();
            Uri collection = MediaStore.Downloads.EXTERNAL_CONTENT_URI;
            try (Cursor cursor = resolver.query(
                    collection,
                    new String[]{MediaStore.Downloads._ID},
                    MediaStore.Downloads.DISPLAY_NAME + " LIKE ?",
                    new String[]{"精神空间-自动备份%"},
                    MediaStore.Downloads.DATE_MODIFIED + " DESC")) {
                if (cursor == null || !cursor.moveToFirst()) return "";
                Uri uri = ContentUris.withAppendedId(collection, cursor.getLong(0));
                try (InputStream in = resolver.openInputStream(uri)) {
                    return in == null ? "" : readUtf8Limited(in);
                }
            }
        }

        private String saveToPublicDownloads(String name, String mime, byte[] bytes) throws Exception {
            ContentResolver resolver = getContentResolver();
            ContentValues values = new ContentValues();
            values.put(MediaStore.Downloads.DISPLAY_NAME, name);
            values.put(MediaStore.Downloads.MIME_TYPE, mime);
            values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
            values.put(MediaStore.Downloads.IS_PENDING, 1);
            Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
            if (uri == null) throw new IllegalStateException("无法创建下载文件");
            boolean committed = false;
            try {
                OutputStream out = resolver.openOutputStream(uri, "w");
                if (out == null) throw new IllegalStateException("无法写入下载文件");
                try {
                    out.write(bytes);
                    out.flush();
                } finally {
                    out.close();
                }
                ContentValues done = new ContentValues();
                done.put(MediaStore.Downloads.IS_PENDING, 0);
                resolver.update(uri, done, null, null);
                committed = true;

                String savedName = name;
                try (android.database.Cursor cursor = resolver.query(uri, new String[]{MediaStore.Downloads.DISPLAY_NAME}, null, null, null)) {
                    if (cursor != null && cursor.moveToFirst()) {
                        String actual = cursor.getString(0);
                        if (actual != null && !actual.trim().isEmpty()) savedName = actual;
                    }
                } catch (Exception ignored) { /* keep requested name */ }
                return successJson(savedName, "下载", uri.toString());
            } finally {
                if (!committed) {
                    try { resolver.delete(uri, null, null); } catch (Exception ignored) { /* best effort */ }
                }
            }
        }

        private String saveToAppStorage(String name, String mime, byte[] bytes) throws Exception {
            File dir = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
            if (dir == null) dir = new File(getFilesDir(), "downloads");
            if (!dir.exists() && !dir.mkdirs()) throw new IllegalStateException("无法创建导出目录");
            File target = uniqueFile(dir, name);
            try (FileOutputStream out = new FileOutputStream(target)) {
                out.write(bytes);
                out.flush();
            }
            return successJson(target.getName(), "应用目录", Uri.fromFile(target).toString());
        }

        private File uniqueFile(File dir, String name) {
            File candidate = new File(dir, name);
            if (!candidate.exists()) return candidate;
            String stem = name;
            String extension = "";
            int dot = name.lastIndexOf('.');
            if (dot > 0) {
                stem = name.substring(0, dot);
                extension = name.substring(dot);
            }
            for (int i = 1; i < 1000; i++) {
                File next = new File(dir, stem + " (" + i + ")" + extension);
                if (!next.exists()) return next;
            }
            return new File(dir, stem + " - " + System.currentTimeMillis() + extension);
        }

        private String safeExportName(String raw) {
            String input = raw == null ? "" : raw;
            StringBuilder cleaned = new StringBuilder();
            for (int i = 0; i < input.length(); i++) {
                char ch = input.charAt(i);
                if (ch < 32 || ch == 127 || "<>:\"/\\|?*".indexOf(ch) >= 0) cleaned.append('_');
                else cleaned.append(ch);
            }
            String name = cleaned.toString().trim();
            if (name.isEmpty() || ".".equals(name) || "..".equals(name)) name = "novel.txt";
            if (name.length() > 120) {
                int dot = name.lastIndexOf('.');
                String extension = dot > 0 ? name.substring(dot) : "";
                if (extension.length() > 10) extension = "";
                int keep = Math.max(1, 120 - extension.length());
                name = name.substring(0, Math.min(keep, name.length())) + extension;
            }
            return name;
        }

        private String normalizedMime(String rawMime, String name) {
            String lowerName = name.toLowerCase(java.util.Locale.ROOT);
            if (lowerName.endsWith(".zip") || "application/zip".equals(rawMime)) return "application/zip";
            if (lowerName.endsWith(".docx")) return DOCX_MIME;
            if (lowerName.endsWith(".txt")) return "text/plain";
            if (DOCX_MIME.equals(rawMime)) return DOCX_MIME;
            return "text/plain";
        }

        private String successJson(String filename, String location, String uri) {
            try {
                JSONObject result = new JSONObject();
                result.put("ok", true);
                result.put("filename", filename);
                result.put("location", location);
                result.put("uri", uri == null ? "" : uri);
                return result.toString();
            } catch (Exception e) {
                return "{\"ok\":true,\"filename\":\"export\"}";
            }
        }

        private String errorJson(String message) {
            try {
                JSONObject result = new JSONObject();
                result.put("ok", false);
                result.put("error", message == null ? "保存到手机失败" : message);
                return result.toString();
            } catch (Exception e) {
                return "{\"ok\":false,\"error\":\"保存到手机失败\"}";
            }
        }
    }
}
