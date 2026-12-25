package com.novelwriter.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentValues;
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

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;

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

    private WebView webView;

    @SuppressLint({"SetJavaScriptEnabled", "SetJavaScriptCanAccessClipboard"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        webView = new WebView(this);
        webView.setBackgroundColor(PAPER);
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
        webView.addJavascriptInterface(new ExportBridge(), "NWAndroid");
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String scheme = request.getUrl().getScheme();
                // 只允许加载应用私有资产；远程页面不进入带原生导出接口的 WebView。
                return !"file".equalsIgnoreCase(scheme);
            }
        });

        setContentView(webView, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        applySystemBars(getSharedPreferences(THEME_PREFS, MODE_PRIVATE).getBoolean(THEME_DARK, false));

        if (savedInstanceState != null) {
            if (webView.restoreState(savedInstanceState) == null) webView.loadUrl(START_URL);
        } else {
            webView.loadUrl(START_URL);
        }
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
