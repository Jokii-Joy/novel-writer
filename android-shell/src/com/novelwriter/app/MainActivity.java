package com.novelwriter.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.UiModeManager;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Intent;
import android.content.SharedPreferences;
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
    private static final String THEME_PREFS = "nw_mobile_theme";
    private static final String THEME_DARK = "dark";
    private static final String THEME_FOLLOWS_SYSTEM = "followsSystem";
    private static final int REQUEST_PICK_BACKUP = 4011;

    private WebView webView;
    private View bootCover;
    private ExportBridge exportBridge;
    private boolean backupPickInFlight = false;
    private int appliedApplicationNightMode = Integer.MIN_VALUE;
    private final Runnable hideBootCover = new Runnable() {
        @Override
        public void run() {
            View cover = bootCover;
            if (cover == null) return;
            bootCover = null;
            ViewGroup parent = (ViewGroup) cover.getParent();
            if (parent != null) parent.removeView(cover);
        }
    };

    @SuppressLint({"SetJavaScriptEnabled", "SetJavaScriptCanAccessClipboard"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // R334: pick the launch window and splash colours before the first frame.
        SharedPreferences themePrefs = getSharedPreferences(THEME_PREFS, MODE_PRIVATE);
        boolean followsSystem = themePrefs.contains(THEME_FOLLOWS_SYSTEM)
            ? themePrefs.getBoolean(THEME_FOLLOWS_SYSTEM, true)
            : !themePrefs.contains(THEME_DARK);
        boolean launchDark = followsSystem ? isSystemNightMode() : themePrefs.getBoolean(THEME_DARK, false);
        int launchTheme = getResources().getIdentifier(
            launchDark ? "AppThemeDark" : "AppThemeLight", "style", getPackageName());
        if (launchTheme != 0) setTheme(launchTheme);
        else setTheme(launchDark ? android.R.style.Theme_Material_NoActionBar
            : android.R.style.Theme_Material_Light_NoActionBar);
        super.onCreate(savedInstanceState);
        applyApplicationNightMode(followsSystem, launchDark);

        webView = new WebView(this);
        webView.setBackgroundColor(launchDark ? INK : PAPER);
        WebSettings settings = webView.getSettings();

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

        webView.setWebChromeClient(new WebChromeClient());
        // R292：整本导出时把生成的 TXT/DOCX 字节交给原生层保存。只注册给这份
        // 本地可信页面；WebView 不导航到远程页面（见下方 shouldOverrideUrlLoading）。
        exportBridge = new ExportBridge();
        webView.addJavascriptInterface(exportBridge, "NWAndroid");
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String scheme = request.getUrl().getScheme();
                // 只允许加载应用私有资产；远程页面不进入带原生导出接口的 WebView。
                return !"file".equalsIgnoreCase(scheme);
            }
        });

        // R336: draw the same loading page natively on the first app frame. It stays above
        // WebView only until the page reports two painted frames, so parsing the large offline
        // snapshot never shows an empty paper first.
        FrameLayout launchRoot = new FrameLayout(this);
        launchRoot.setBackgroundColor(launchDark ? INK : PAPER);
        launchRoot.addView(webView, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        bootCover = new BootCoverView(this, launchDark);
        launchRoot.addView(bootCover, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        setContentView(launchRoot, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        applySystemBars(launchDark);
        if (Build.VERSION.SDK_INT >= 31) {
            // The system splash already shows this same loading artwork; hand straight over
            // to the native page instead of animating the artwork towards the launcher icon.
            getSplashScreen().setOnExitAnimationListener(new SplashScreen.OnExitAnimationListener() {
                @Override
                public void onSplashScreenExit(SplashScreenView splashScreenView) {
                    splashScreenView.remove();
                }
            });
        }

        if (savedInstanceState != null) {
            if (webView.restoreState(savedInstanceState) == null) webView.loadUrl(START_URL);
        } else {
            webView.loadUrl(START_URL);
        }
        webView.postDelayed(hideBootCover, 3500);
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) webView.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        if (webView != null) webView.saveState(outState);
        super.onSaveInstanceState(outState);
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
    }

    @Override
    protected void onDestroy() {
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
     * R334: Android 12+ remembers an app-specific night mode and uses it for the
     * system starting window too. AUTO keeps following the phone when the reader
     * has not made an explicit choice inside the app.
     */
    private void applyApplicationNightMode(boolean followsSystem, boolean dark) {
        if (Build.VERSION.SDK_INT < 31) return;
        int mode = followsSystem ? UiModeManager.MODE_NIGHT_AUTO
            : (dark ? UiModeManager.MODE_NIGHT_YES : UiModeManager.MODE_NIGHT_NO);
        if (mode == appliedApplicationNightMode) return;
        try {
            UiModeManager manager = (UiModeManager) getSystemService(UI_MODE_SERVICE);
            if (manager == null) return;
            manager.setApplicationNightMode(mode);
            appliedApplicationNightMode = mode;
        } catch (Throwable ignored) {
            // Older/vendor ROMs still get the matching windowBackground and WebView colours.
        }
    }

    /**
     * R304：网页主题切换时，同步真实系统栏颜色与深浅图标。
     * WebView 内网页的亮色是纯白 #FFFFFF、夜色是 #0B0B0B；Android 8.0 以下
     * 不支持浅色导航栏图标，底部保持墨黑，避免白底白图标看不清。
     */
    private void applySystemBars(boolean dark) {
        int barColor = dark ? INK : PAPER;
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
            getSharedPreferences(THEME_PREFS, MODE_PRIVATE).edit().putBoolean(THEME_DARK, dark).apply();
            runOnUiThread(new Runnable() {
                @Override
                public void run() { applySystemBars(dark); }
            });
        }

        @JavascriptInterface
        public void setApplicationTheme(final String theme, final boolean followsSystem) {
            final boolean dark = "dark".equalsIgnoreCase(theme);
            getSharedPreferences(THEME_PREFS, MODE_PRIVATE).edit()
                .putBoolean(THEME_DARK, dark)
                .putBoolean(THEME_FOLLOWS_SYSTEM, followsSystem)
                .apply();
            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    applyApplicationNightMode(followsSystem, dark);
                    applySystemBars(dark);
                }
            });
        }

        @JavascriptInterface
        public void bootReady() {
            runOnUiThread(hideBootCover);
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
