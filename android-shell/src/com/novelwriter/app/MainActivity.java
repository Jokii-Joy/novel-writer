package com.novelwriter.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.graphics.Color;
import android.os.Bundle;
import android.view.ViewGroup;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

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
    private static final int PAPER = Color.rgb(0xF4, 0xEF, 0xE7);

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
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String scheme = request.getUrl().getScheme();
                // 其余 scheme（intent:、market: 等）一律不交给壳处理。
                return !("file".equalsIgnoreCase(scheme) || "http".equalsIgnoreCase(scheme) || "https".equalsIgnoreCase(scheme));
            }
        });

        setContentView(webView, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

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
}
