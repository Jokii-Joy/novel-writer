/*
 * 精神空间 · 手机版 — a zero-install, zero-build LAN client.
 *
 * Served straight from the desktop plugin's LAN listener (/m). The page talks
 * only to that same listener, so there is no cloud, no account, and no app
 * store. Editing goes through small hashed operations (lib/mobile-sync.js):
 * a brand-new phone can write chapters, rename, and create books, while any
 * same-chapter collision becomes a conflict copy instead of a lost paragraph.
 *
 * This file is deliberately dependency-free and older-WebView friendly. It
 * carries its own SHA-256 / HMAC because crypto.subtle is unavailable on a
 * plain http:// LAN origin.
 */
(function () {
  'use strict';

  var SIG_DOMAIN = 'nw-lansync-request-v2';
  var STORAGE_KEY = 'nw-mobile-v1';
  // R341：保存成功后留下一枚与 savedAt 对应的小标记，热启动可直接跳过无谓的整簿重写。
  var STORAGE_CANON_KEY = 'nw-mobile-v1-canon';
  var STORAGE_META_KEY = 'nw-mobile-state-meta-v1';
  var FONT_KEY = 'nw-mobile-editor-font-size';
  var EDITOR_FONT_KEY = 'nw-mobile-editor-font-family';
  var EDITOR_FONT_DEFAULT = 'hei';
  var FONT_MIN = 15;
  var FONT_MAX = 30;
  var FONT_DEFAULT = 19;
  var MAX_OPS_PER_REQUEST = 30;
  // R314：静默自动备份（原生私有文件 + 下载目录副本；浏览器用 IndexedDB）。
  var AUTO_BACKUP_DELAY = 1800;
  var AUTO_BACKUP_INTERVAL = 12000;
  var WEB_BACKUP_DB = 'nw-mobile-autobackup';
  // R327：仿宋、楷体、书宋随网页、离线文件与 APK 内嵌（GB2312 常用字 + ASCII
  // + 标点）；黑体、宋体使用设备系统字族，内嵌字库缺字时也由后面的系统字体补齐。
  var EDITOR_FONT_FILES = [
    { family: 'NW FangSong', file: 'nw-fangsong.woff2' },
    { family: 'NW Kai', file: 'nw-kai.woff2' },
    { family: 'NW ShuSong', file: 'nw-shusong.woff2' }
  ];
  var EDITOR_FONTS = [
    { id: 'hei', label: '黑体', stack: '-apple-system, BlinkMacSystemFont, "PingFang SC", "MiSans", "HarmonyOS Sans SC", "OPPO Sans", "vivo Sans", "Heiti SC", "Noto Sans CJK SC", "Noto Sans SC", "Source Han Sans SC", "Microsoft YaHei", sans-serif' },
    { id: 'song', label: '宋体', stack: '"Songti SC", "STSong", "Source Han Serif SC", "Noto Serif CJK SC", "Noto Serif SC", "SimSun", serif' },
    { id: 'fangsong', label: '仿宋', stack: '"NW FangSong", "FangSong", "FangSong_GB2312", "STFangsong", "华文仿宋", "仿宋", "Noto Serif CJK SC", serif', family: 'NW FangSong' },
    { id: 'kai', label: '楷体', stack: '"NW Kai", "Kaiti SC", "STKaiti", "KaiTi", "KaiTi_GB2312", "华文楷体", "楷体", "Noto Serif CJK SC", serif', family: 'NW Kai' },
    { id: 'shusong', label: '书宋', stack: '"NW ShuSong", "Source Han Serif SC", "Noto Serif CJK SC", "Noto Serif SC", "Songti SC", "STSong", "SimSun", serif', family: 'NW ShuSong' }
  ];

  // -------------------------------------------------------------------------
  // small utilities
  // -------------------------------------------------------------------------

  function pad2(n) { return n < 10 ? '0' + n : String(n); }
  function pad3(n) { return n < 100 ? (n < 10 ? '00' + n : '0' + n) : String(n); }

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function countWords(text) {
    return String(text == null ? '' : text).replace(/\s+/g, '').length;
  }

  function formatCount(n) {
    if (n >= 10000) return (n / 10000).toFixed(1).replace(/\.0$/, '') + ' 万';
    return String(n);
  }

  function excerptOf(text) {
    var s = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
    if (!s) return '还没有正文';
    return s.length > 42 ? s.slice(0, 42) + '…' : s;
  }

  function bookGlyph(title) {
    var s = String(title == null ? '' : title).replace(/\s+/g, '');
    return s ? s.charAt(0) : '书';
  }

  function formatClock(ts) {
    if (!ts) return '';
    var d = new Date(Number(ts));
    return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function sameDay(a, b) {
    return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  }

  function formatUpdated(ts) {
    if (!ts) return '';
    var d = new Date(Number(ts));
    var now = new Date();
    if (sameDay(d, now)) return '今天 ' + formatClock(ts);
    var y = new Date(now.getTime() - 86400000);
    if (sameDay(d, y)) return '昨天 ' + formatClock(ts);
    if (d.getFullYear() === now.getFullYear()) return (d.getMonth() + 1) + '月' + d.getDate() + '日';
    return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日';
  }

  // R293/R294：完稿列表的时间精确到分钟，同一天保存的几份完稿也能区分。
  function formatVersionTime(ts) {
    if (!ts) return '时间未记录';
    var d = new Date(Number(ts));
    var now = new Date();
    var clock = formatClock(ts);
    if (sameDay(d, now)) return '今天 ' + clock;
    var y = new Date(now.getTime() - 86400000);
    if (sameDay(d, y)) return '昨天 ' + clock;
    if (d.getFullYear() === now.getFullYear()) return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + clock;
    return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + clock;
  }

  function formatRelative(ts) {
    if (!ts) return '还没有同步过';
    var diff = Date.now() - Number(ts);
    if (diff < 60000) return '刚刚';
    if (diff < 3600000) return Math.floor(diff / 60000) + ' 分钟前';
    if (diff < 86400000 && sameDay(new Date(Number(ts)), new Date())) return '今天 ' + formatClock(ts);
    return formatUpdated(ts);
  }

  function hashCode(text) {
    var h = 0, s = String(text || '');
    for (var i = 0; i < s.length; i += 1) { h = ((h * 31) + s.charCodeAt(i)) >>> 0; }
    return h;
  }

  // -------------------------------------------------------------------------
  // random and encoding helpers
  // -------------------------------------------------------------------------

  function randomBytes(n) {
    var out = new Uint8Array(n);
    try {
      if (window.crypto && window.crypto.getRandomValues) {
        window.crypto.getRandomValues(out);
        return out;
      }
    } catch (e) { /* fall through */ }
    for (var i = 0; i < n; i += 1) out[i] = Math.floor(Math.random() * 256);
    return out;
  }

  function randomHex(n) {
    var bytes = randomBytes(n), out = '';
    for (var i = 0; i < bytes.length; i += 1) out += (bytes[i] < 16 ? '0' : '') + bytes[i].toString(16);
    return out;
  }

  function newOpId() {
    return 'op-' + Date.now().toString(36) + '-' + randomHex(4);
  }

  var B64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  var B64_LOOKUP = (function () {
    var table = {};
    for (var i = 0; i < B64_ALPHABET.length; i += 1) table[B64_ALPHABET.charAt(i)] = i;
    return table;
  }());

  function b64urlEncode(bytes) {
    var out = '', i, n, len = bytes.length;
    for (i = 0; i + 2 < len; i += 3) {
      n = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
      out += B64_ALPHABET[(n >>> 18) & 63] + B64_ALPHABET[(n >>> 12) & 63] + B64_ALPHABET[(n >>> 6) & 63] + B64_ALPHABET[n & 63];
    }
    if (i < len) {
      var remain = len - i;
      n = (bytes[i] << 16) | (remain === 2 ? (bytes[i + 1] << 8) : 0);
      out += B64_ALPHABET[(n >>> 18) & 63] + B64_ALPHABET[(n >>> 12) & 63];
      if (remain === 2) out += B64_ALPHABET[(n >>> 6) & 63];
    }
    return out;
  }

  function b64urlDecode(text) {
    var str = String(text == null ? '' : text).replace(/=+$/, '');
    var out = [], i, len = str.length;
    for (i = 0; i < len; i += 4) {
      var c0 = B64_LOOKUP[str.charAt(i)];
      var c1 = B64_LOOKUP[str.charAt(i + 1)];
      var c2 = i + 2 < len ? B64_LOOKUP[str.charAt(i + 2)] : -1;
      var c3 = i + 3 < len ? B64_LOOKUP[str.charAt(i + 3)] : -1;
      if (c0 === undefined || c1 === undefined) break;
      var n = (c0 << 18) | (c1 << 12) | ((c2 > -1 ? c2 : 0) << 6) | (c3 > -1 ? c3 : 0);
      out.push((n >>> 16) & 255);
      if (c2 > -1) out.push((n >>> 8) & 255);
      if (c3 > -1) out.push(n & 255);
    }
    return new Uint8Array(out);
  }

  function randomB64url(n) { return b64urlEncode(randomBytes(n)); }

  function utf8Encode(str) {
    var text = String(str == null ? '' : str);
    var out = [], i, code, next;
    for (i = 0; i < text.length; i += 1) {
      code = text.charCodeAt(i);
      if (code >= 0xD800 && code <= 0xDBFF && i + 1 < text.length) {
        next = text.charCodeAt(i + 1);
        if (next >= 0xDC00 && next <= 0xDFFF) {
          code = 0x10000 + ((code - 0xD800) << 10) + (next - 0xDC00);
          i += 1;
        }
      }
      if (code < 0x80) out.push(code);
      else if (code < 0x800) { out.push(0xC0 | (code >>> 6), 0x80 | (code & 63)); }
      else if (code < 0x10000) { out.push(0xE0 | (code >>> 12), 0x80 | ((code >>> 6) & 63), 0x80 | (code & 63)); }
      else { out.push(0xF0 | (code >>> 18), 0x80 | ((code >>> 12) & 63), 0x80 | ((code >>> 6) & 63), 0x80 | (code & 63)); }
    }
    return new Uint8Array(out);
  }

  // -------------------------------------------------------------------------
  // SHA-256 and HMAC-SHA256 (pure JS: crypto.subtle needs a secure origin)
  // -------------------------------------------------------------------------

  var SHA256_K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];

  function rotr(x, n) { return (x >>> n) | (x << (32 - n)); }

  function sha256Bytes(bytes) {
    var len = bytes.length;
    var paddedLen = Math.ceil((len + 9) / 64) * 64;
    var msg = new Uint8Array(paddedLen);
    msg.set(bytes);
    msg[len] = 0x80;
    var bitLen = len * 8;
    var hi = Math.floor(bitLen / 4294967296);
    var lo = bitLen >>> 0;
    msg[paddedLen - 8] = (hi >>> 24) & 255;
    msg[paddedLen - 7] = (hi >>> 16) & 255;
    msg[paddedLen - 6] = (hi >>> 8) & 255;
    msg[paddedLen - 5] = hi & 255;
    msg[paddedLen - 4] = (lo >>> 24) & 255;
    msg[paddedLen - 3] = (lo >>> 16) & 255;
    msg[paddedLen - 2] = (lo >>> 8) & 255;
    msg[paddedLen - 1] = lo & 255;

    var h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
    var h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
    var w = new Uint32Array(64);
    var offset, i, a, b, c, d, e, f, g, h, s0, s1, ch, maj, t1, t2;

    for (offset = 0; offset < paddedLen; offset += 64) {
      for (i = 0; i < 16; i += 1) {
        w[i] = ((msg[offset + i * 4] << 24) | (msg[offset + i * 4 + 1] << 16) | (msg[offset + i * 4 + 2] << 8) | msg[offset + i * 4 + 3]) >>> 0;
      }
      for (i = 16; i < 64; i += 1) {
        s0 = (rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3)) >>> 0;
        s1 = (rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10)) >>> 0;
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }
      a = h0; b = h1; c = h2; d = h3; e = h4; f = h5; g = h6; h = h7;
      for (i = 0; i < 64; i += 1) {
        s1 = (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) >>> 0;
        ch = ((e & f) ^ (~e & g)) >>> 0;
        t1 = (h + s1 + ch + SHA256_K[i] + w[i]) >>> 0;
        s0 = (rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) >>> 0;
        maj = ((a & b) ^ (a & c) ^ (b & c)) >>> 0;
        t2 = (s0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0;
        d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
      h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
    }

    var out = new Uint8Array(32);
    var hs = [h0, h1, h2, h3, h4, h5, h6, h7];
    for (i = 0; i < 8; i += 1) {
      out[i * 4] = (hs[i] >>> 24) & 255;
      out[i * 4 + 1] = (hs[i] >>> 16) & 255;
      out[i * 4 + 2] = (hs[i] >>> 8) & 255;
      out[i * 4 + 3] = hs[i] & 255;
    }
    return out;
  }

  function bytesToHex(bytes) {
    var out = '', i;
    for (i = 0; i < bytes.length; i += 1) {
      var h = bytes[i].toString(16);
      out += h.length === 1 ? '0' + h : h;
    }
    return out;
  }

  function hashText(text) {
    return bytesToHex(sha256Bytes(utf8Encode(text)));
  }

  function hmacSha256(keyBytes, messageBytes) {
    var key = keyBytes;
    if (key.length > 64) key = sha256Bytes(key);
    var block = new Uint8Array(64);
    block.set(key);
    var inner = new Uint8Array(64 + messageBytes.length);
    var outer = new Uint8Array(64 + 32);
    var i;
    for (i = 0; i < 64; i += 1) { inner[i] = block[i] ^ 0x36; outer[i] = block[i] ^ 0x5c; }
    inner.set(messageBytes, 64);
    var innerHash = sha256Bytes(inner);
    outer.set(innerHash, 64);
    return sha256Bytes(outer);
  }

  // -------------------------------------------------------------------------
  // icons
  // -------------------------------------------------------------------------

  function iconSvg(content, size) {
    var s = size || 20;
    return '<svg class="icon" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + content + '</svg>';
  }

  var ICON = {
    plus: iconSvg('<path d="M12 5v14M5 12h14"/>', 16),
    sync: iconSvg('<path d="M20 11a8 8 0 0 0-14.5-4.6L4 8"/><path d="M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.5 4.6L20 16"/><path d="M20 20v-4h-4"/>', 16),
    menu: iconSvg('<path d="M4 7h16M4 12h16M4 17h16"/>'),
    chevron: iconSvg('<path d="M9 5l7 7-7 7"/>', 16),
    arrow: iconSvg('<path d="M5 12h14M13 6l6 6-6 6"/>', 16),
    close: iconSvg('<path d="M6 6l12 12M18 6L6 18"/>', 18),
    back: iconSvg('<path d="M19 12H5M11 6l-6 6 6 6"/>', 18),
    book: iconSvg('<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 1 6.5 18H20v3H6.5A2.5 2.5 0 0 1 4 20.5z"/>', 28),
    feather: iconSvg('<path d="M20 4c-6 .5-11 4.5-13 11l-2 5 5-2c6.5-2 10.5-7 10-14z"/><path d="M4 20L14 10"/>', 28),
    moon: iconSvg('<path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5 8.5 8.5 0 1 0 20.5 14.2z"/>', 20),
    sun: iconSvg('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6"/>', 20)
  };

  // -------------------------------------------------------------------------
  // day / night theme (follows the phone on every launch; a tap overrides it only for this run)
  // -------------------------------------------------------------------------

  var themeFollowsSystem = true;

  function nativeThemeInfo() {
    var info = window.__NWNativeTheme;
    return info && typeof info === 'object' ? info : null;
  }

  function systemTheme() {
    var info = nativeThemeInfo();
    if (info && (info.system === 'dark' || info.system === 'light')) return info.system;
    try {
      return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    } catch (e) { return 'light'; }
  }

  function followsSystemTheme() {
    var info = nativeThemeInfo();
    return themeFollowsSystem && !(info && info.follows === false);
  }

  function currentTheme() {
    return systemTheme();
  }

  function setTheme(theme) {
    var next = theme === 'dark' ? 'dark' : 'light';
    var info = nativeThemeInfo();
    themeFollowsSystem = false;
    if (info) { info.follows = false; info.launch = next; }
    applyTheme(next, false);
    return next;
  }

  // R338: Android 的 WebView 不会随 uiMode 配置热切换 matchMedia；壳在系统深浅变化时显式通知。
  // 只有仍跟随系统时才采用系统新主题，手动选择始终优先。
  function applySystemTheme(theme) {
    if (theme !== 'dark' && theme !== 'light') return false;
    var info = nativeThemeInfo();
    if (info) info.system = theme;
    if (!followsSystemTheme()) return false;
    applyTheme(theme, true);
    return true;
  }

  function applyTheme(theme, followsSystem) {
    var dark = theme === 'dark';
    var info = nativeThemeInfo();
    themeFollowsSystem = followsSystem !== false;
    if (info) info.follows = followsSystem !== false;
    var root = document.documentElement;
    root.setAttribute('data-theme', dark ? 'dark' : 'light');
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#0b0b0b' : '#ffffff');
    try {
      if (window.NWAndroid && typeof window.NWAndroid.setStatusBarTheme === 'function') window.NWAndroid.setStatusBarTheme(dark ? 'dark' : 'light');
      if (window.NWAndroid && typeof window.NWAndroid.setApplicationTheme === 'function') window.NWAndroid.setApplicationTheme(dark ? 'dark' : 'light', followsSystem !== false);
    } catch (e) { /* browser / older shell: meta theme-color already follows the theme */ }
    var btns = document.querySelectorAll('[data-action="toggle-theme"]');
    var label = dark ? '切换到白天模式' : '切换到夜间模式';
    for (var i = 0; i < btns.length; i += 1) {
      btns[i].innerHTML = dark ? ICON.sun : ICON.moon;
      btns[i].setAttribute('aria-label', label);
      btns[i].setAttribute('title', label);
      btns[i].setAttribute('aria-pressed', dark ? 'true' : 'false');
    }
  }

  function toggleTheme() {
    return setTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
  }

  function themeButtonHtml() {
    var dark = document.documentElement.getAttribute('data-theme') === 'dark';
    var label = dark ? '切换到白天模式' : '切换到夜间模式';
    return '<button type="button" class="icon-btn theme-btn" data-action="toggle-theme" aria-label="' + label + '" title="' + label + '" aria-pressed="' + (dark ? 'true' : 'false') + '">' + (dark ? ICON.sun : ICON.moon) + '</button>';
  }

  // -------------------------------------------------------------------------
  // manuscript font size (R282): remembered on this phone, 15–30 px
  // -------------------------------------------------------------------------

  function defaultEditorFontSize() {
    try {
      // Keep the old narrow-phone reading density until the writer picks a size.
      return window.matchMedia && window.matchMedia('(max-width: 380px)').matches ? 18 : FONT_DEFAULT;
    } catch (e) { return FONT_DEFAULT; }
  }

  function clampEditorFontSize(value) {
    var n = Number(value);
    if (!isFinite(n)) return defaultEditorFontSize();
    n = Math.round(n);
    if (n < FONT_MIN) return FONT_MIN;
    if (n > FONT_MAX) return FONT_MAX;
    return n;
  }

  function storedEditorFontSize() {
    try {
      var raw = window.localStorage.getItem(FONT_KEY);
      if (raw === null || raw === '') return 0;
      var n = Math.round(Number(raw));
      return isFinite(n) && n >= FONT_MIN && n <= FONT_MAX ? n : 0;
    } catch (e) { return 0; }
  }

  function currentEditorFontSize() {
    return storedEditorFontSize() || defaultEditorFontSize();
  }

  function applyEditorFontSize(value) {
    var px = value == null ? currentEditorFontSize() : clampEditorFontSize(value);
    var root = document.documentElement;
    root.style.setProperty('--editor-font-size', px + 'px');
    root.setAttribute('data-editor-font-size', String(px));
    var label = document.getElementById('editorFontValue');
    if (label) {
      var def = defaultEditorFontSize();
      label.textContent = String(px);
      label.setAttribute('aria-label', '当前正文字号 ' + px + ' 像素，点按恢复默认 ' + def + ' 像素');
      label.setAttribute('title', '当前正文字号 ' + px + 'px · 点按恢复默认 ' + def + 'px');
    }
    var dec = document.querySelector('[data-action="font-dec"]');
    var inc = document.querySelector('[data-action="font-inc"]');
    if (dec) dec.disabled = px <= FONT_MIN;
    if (inc) inc.disabled = px >= FONT_MAX;
    return px;
  }

  function setEditorFontSize(value) {
    var px = clampEditorFontSize(value);
    try { window.localStorage.setItem(FONT_KEY, String(px)); } catch (e) { /* private mode: still applies to this page */ }
    var applied = applyEditorFontSize(px);
    queueEditorCaret(true);
    return applied;
  }

  function adjustEditorFontSize(delta) {
    var before = currentEditorFontSize();
    var next = setEditorFontSize(before + delta);
    if (next !== before) showToast('正文字号 ' + next + 'px', 1200);
    return next;
  }

  function resetEditorFontSize() {
    var px = setEditorFontSize(defaultEditorFontSize());
    showToast('已恢复默认字号 ' + px + 'px', 1400);
    return px;
  }

  // R306: typeface is a phone-local reading/writing preference, like font size.
  // Only the manuscript and its read-only archive use it; app chrome stays sans.
  function editorFontById(id) {
    var wanted = String(id == null ? '' : id);
    for (var i = 0; i < EDITOR_FONTS.length; i += 1) {
      if (EDITOR_FONTS[i].id === wanted) return EDITOR_FONTS[i];
    }
    return null;
  }

  function storedEditorFontFamily() {
    try {
      var raw = window.localStorage.getItem(EDITOR_FONT_KEY);
      var face = editorFontById(raw);
      return face ? face.id : '';
    } catch (e) { return ''; }
  }

  function currentEditorFontFamily() {
    return storedEditorFontFamily() || EDITOR_FONT_DEFAULT;
  }

  function applyEditorFontFamily(value) {
    var face = editorFontById(value) || editorFontById(EDITOR_FONT_DEFAULT);
    var root = document.documentElement;
    // R340: only the three bundled faces need their offline font payload; the
    // system default must not parse any bundled font CSS at startup.
    if (face.id !== EDITOR_FONT_DEFAULT && window.__NW_OFFLINE__ &&
        typeof window.__NW_OFFLINE__.ensureFont === 'function') {
      try {
        window.__NW_OFFLINE__.ensureFont(face.family);
        if (document.fonts && typeof document.fonts.load === 'function') {
          document.fonts.load('19px "' + face.family + '"', '天地玄黄').then(function () {
            queueEditorCaret(true);
          }, function () { /* keep fallback font metrics */ });
        }
      } catch (e) { /* system fallback */ }
    }
    root.style.setProperty('--editor-font-family', face.stack);
    root.setAttribute('data-editor-font', face.id);
    queueEditorCaret(true);
    return face.id;
  }

  // R314：WebView 的原生 textarea 光标只有几个像素宽、也不随字号/行高增长。
  // 用透明的镜像排版量出插入点，再按当前字号和行高画一条细墨线。只读测量，
  // 不改正文；组字、选区、失焦时隐藏。镜像使用与 textarea 完全相同的排版属性。
  var caretMirror = null;
  var caretUpdateFrame = 0;
  var caretResetPending = false;
  // 长章节里每敲一个字都不必把光标前的全文重新排版：按逻辑段落缓存行高，
  // 当前段落用完整文字配合 Range 测插入点（保留相邻标点的字距整形）；
  // 排版条件（宽度/字体/字号/间距等）变化时整体失效。
  var caretLayoutCache = { sig: '', items: [], firstTop: null };
  // R329：软折行恰好落在两行交界时，同一个 selectionStart 同时贴着上一行尾和下一行首。
  // 记住最近一次点按的纵向位置和左移到行首的意图，量出另一侧的落点后再决定画在哪一行。
  var caretTapY = null;
  var caretKeyAffinity = '';
  // R340: scroll only translates the already measured caret. Cache keeps the
  // sheet-relative point and the result even when the caret is out of view.
  var caretScrollCache = null;

  function hideEditorCaret() {
    var caret = document.getElementById('editorCaret');
    if (!caret) return;
    caret.classList.remove('is-visible');
    caret.classList.remove('is-blink');
  }

  function syncEditorCaret(resetBlink) {
    caretScrollCache = null;
    var area = document.getElementById('editorArea');
    var caret = document.getElementById('editorCaret');
    if (!area || !caret) return;
    var active = false;
    try { active = document.activeElement === area; } catch (e) { /* ignore */ }
    var start = 0, end = 0;
    try { start = area.selectionStart; end = area.selectionEnd; } catch (e2) { hideEditorCaret(); return; }
    if (!active || composingEditor || start !== end || start == null ||
        document.documentElement.classList.contains('is-composing')) {
      hideEditorCaret();
      return;
    }
    var cs;
    try { cs = window.getComputedStyle(area); } catch (e3) { hideEditorCaret(); return; }
    var sheet = caret.parentNode;
    var sheetRect = sheet.getBoundingClientRect();
    var areaRect = area.getBoundingClientRect();
    if (!area.clientWidth || sheetRect.height <= 0) { hideEditorCaret(); return; }
    if (!caretMirror || !caretMirror.parentNode) {
      caretMirror = document.createElement('div');
      caretMirror.setAttribute('aria-hidden', 'true');
      (document.body || document.documentElement).appendChild(caretMirror);
    }
    var m = caretMirror;
    m.style.cssText = 'position:fixed;left:-100000px;top:0;visibility:hidden;pointer-events:none;' +
      'z-index:-1;margin:0;border:0;box-sizing:border-box;height:auto;overflow:visible;white-space:pre-wrap;';
    var copied = ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'fontVariant', 'letterSpacing',
      'wordSpacing', 'lineHeight', 'textTransform', 'textAlign', 'textIndent', 'direction', 'textWrapStyle',
      'overflowWrap', 'wordBreak', 'tabSize', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft'];
    for (var i = 0; i < copied.length; i += 1) {
      try { m.style[copied[i]] = cs[copied[i]]; } catch (e4) { /* old WebView */ }
    }
    m.style.width = area.clientWidth + 'px';
    var value = String(area.value == null ? '' : area.value);
    var fontPx = parseFloat(cs.fontSize) || 19;
    var linePx = parseFloat(cs.lineHeight);
    if (!isFinite(linePx)) linePx = fontPx * 1.5;
    var caretHeight = Math.max(fontPx * 1.1, linePx * 0.88, 18);
    var caretWidth = Math.max(2, Math.round(fontPx * 0.105 * 10) / 10);
    var sigParts = [area.clientWidth];
    for (var s = 0; s < copied.length; s += 1) sigParts.push(cs[copied[s]]);
    var sig = sigParts.join('|');
    if (caretLayoutCache.sig !== sig) {
      if (caretLayoutCache.sig) { caretTapY = null; caretKeyAffinity = ''; }
      caretLayoutCache = { sig: sig, items: [], firstTop: null };
    }
    var items = caretLayoutCache.items;
    var marker = document.createElement('span');
    marker.textContent = '\u200b';
    // 空前缀的落点含镜像的 paddingTop 与首行基线偏移；这两项只在光标定位时加一次，
    // 段落缓存里只存纯行高，否则每多一个换行就会把首行偏移重复累加。
    if (caretLayoutCache.firstTop == null) {
      m.textContent = '';
      m.appendChild(marker);
      caretLayoutCache.firstTop = marker.getBoundingClientRect().top - m.getBoundingClientRect().top;
    }
    var firstTop = caretLayoutCache.firstTop;
    var topBase = 0;
    var paraStart = 0;
    var paraIndex = 0;
    // 逐段累加光标之前的段落高度（含各自换行）；命中的段落不再排版。
    while (true) {
      var nl = value.indexOf('\n', paraStart);
      if (nl === -1 || nl >= start) break;
      var paraText = value.slice(paraStart, nl);
      var entry = items[paraIndex];
      if (!entry || entry.text !== paraText) {
        m.textContent = paraText + '\n';
        m.appendChild(marker);
        var paraRect = marker.getBoundingClientRect();
        var paraMirrorRect = m.getBoundingClientRect();
        entry = { text: paraText, height: paraRect.top - paraMirrorRect.top - firstTop };
        items[paraIndex] = entry;
      }
      topBase += entry.height;
      paraIndex += 1;
      paraStart = nl + 1;
    }
    var nextNl = value.indexOf('\n', paraStart);
    var paraEnd = nextNl === -1 ? value.length : nextNl;
    // R330：相邻全角标点会被浏览器挤压字距，只排前缀量出的位置会偏移甚至误换行。
    // 当前段排完整文字，再用零宽 Range 取插入点的真实边界；前段高度仍逐段缓存。
    var currentPara = value.slice(paraStart, paraEnd);
    var paraOffset = start - paraStart;
    m.textContent = currentPara;
    var mirrorRect = m.getBoundingClientRect();
    var glyphRect = null;
    var nextRect = null;
    if (currentPara.length) {
      var textNode = m.firstChild;
      var caretRange = document.createRange();
      caretRange.setStart(textNode, paraOffset);
      caretRange.setEnd(textNode, paraOffset);
      glyphRect = caretRange.getBoundingClientRect();
      // R329：软折行交界处，Range 的默认落点贴着上一行尾；再量下一个字，
      // 若它被折到下一行，就有两侧落点。点按/左移决定取下一行首，其余取上一行尾。
      if (paraOffset < currentPara.length && caretKeyAffinity !== 'upstream' &&
          (caretKeyAffinity === 'downstream' || caretTapY != null)) {
        var nextLen = 1;
        if (paraOffset + 1 < currentPara.length) {
          var firstCode = currentPara.charCodeAt(paraOffset);
          var secondCode = currentPara.charCodeAt(paraOffset + 1);
          if (firstCode >= 0xD800 && firstCode <= 0xDBFF && secondCode >= 0xDC00 && secondCode <= 0xDFFF) nextLen = 2;
        }
        var nextRange = document.createRange();
        nextRange.setStart(textNode, paraOffset);
        nextRange.setEnd(textNode, paraOffset + nextLen);
        try {
          var nextRects = nextRange.getClientRects();
          nextRect = nextRects && nextRects.length ? nextRects[0] : nextRange.getBoundingClientRect();
        } catch (e5) { nextRect = null; }
      }
    } else {
      // 空段落没有可测量的文字节点，用零宽标记取段首的稳定高度。
      m.appendChild(marker);
      glyphRect = marker.getBoundingClientRect();
    }
    if (nextRect && glyphRect && nextRect.top - glyphRect.top > linePx * 0.5) {
      var preferDownstream = caretKeyAffinity === 'downstream';
      if (!preferDownstream && caretTapY != null) {
        var upAdjust = ((glyphRect.height || fontPx) - caretHeight) / 2;
        var downAdjust = ((nextRect.height || fontPx) - caretHeight) / 2;
        var upY = topBase + (glyphRect.top - mirrorRect.top) + upAdjust;
        var downY = topBase + (nextRect.top - mirrorRect.top) + downAdjust;
        var boundaryY = (upY + downY) / 2 + caretHeight / 2;
        preferDownstream = caretTapY >= boundaryY;
      }
      if (preferDownstream) glyphRect = nextRect;
    }
    var x = (areaRect.left - sheetRect.left) + (glyphRect.left - mirrorRect.left) - area.scrollLeft;
    var y = (areaRect.top - sheetRect.top) + topBase + (glyphRect.top - mirrorRect.top) - area.scrollTop +
      ((glyphRect.height || fontPx) - caretHeight) / 2;
    m.textContent = '';
    caretScrollCache = {
      start: start, x: x, y: y,
      scrollLeft: area.scrollLeft, scrollTop: area.scrollTop,
      sheetWidth: sheetRect.width, sheetHeight: sheetRect.height,
      caretWidth: caretWidth, caretHeight: caretHeight
    };
    if (x < -4 || x > sheetRect.width + 4 || y + caretHeight < 0 || y > sheetRect.height) {
      hideEditorCaret();
      return;
    }
    caret.style.width = caretWidth + 'px';
    caret.style.height = caretHeight.toFixed(1) + 'px';
    caret.style.transform = 'translate3d(' + x.toFixed(2) + 'px,' + y.toFixed(2) + 'px,0)';
    var wasVisible = caret.classList.contains('is-visible');
    caret.classList.add('is-visible');
    if (resetBlink || !wasVisible) {
      caret.classList.remove('is-blink');
      void caret.offsetWidth;
      caret.classList.add('is-blink');
    }
  }

  function queueEditorCaret(resetBlink) {
    caretScrollCache = null;
    if (resetBlink) caretResetPending = true;
    if (caretUpdateFrame) return;
    var raf = window.requestAnimationFrame || function (fn) { return setTimeout(fn, 16); };
    caretUpdateFrame = raf(function () {
      caretUpdateFrame = 0;
      var reset = caretResetPending;
      caretResetPending = false;
      syncEditorCaret(reset);
    });
  }

  function syncEditorCaretOnScroll() {
    var cache = caretScrollCache;
    var area = document.getElementById('editorArea');
    var caret = document.getElementById('editorCaret');
    if (!cache || !area || !caret) { queueEditorCaret(false); return; }
    var active = false;
    try { active = document.activeElement === area; } catch (e) { active = false; }
    var start = null, end = null;
    try { start = area.selectionStart; end = area.selectionEnd; } catch (e2) { start = null; }
    if (!active || composingEditor || start == null || start !== end || start !== cache.start ||
        document.documentElement.classList.contains('is-composing')) {
      caretScrollCache = null;
      queueEditorCaret(false);
      return;
    }
    var dx = area.scrollLeft - cache.scrollLeft;
    var dy = area.scrollTop - cache.scrollTop;
    if (!dx && !dy) return;
    cache.x -= dx;
    cache.y -= dy;
    cache.scrollLeft = area.scrollLeft;
    cache.scrollTop = area.scrollTop;
    var x = cache.x, y = cache.y;
    if (x < -4 || x > cache.sheetWidth + 4 || y + cache.caretHeight < 0 || y > cache.sheetHeight) {
      hideEditorCaret();
      return;
    }
    caret.style.transform = 'translate3d(' + x.toFixed(2) + 'px,' + y.toFixed(2) + 'px,0)';
    var wasVisible = caret.classList.contains('is-visible');
    caret.classList.add('is-visible');
    if (!wasVisible) {
      caret.classList.remove('is-blink');
      void caret.offsetWidth;
      caret.classList.add('is-blink');
    }
  }

  function setEditorFontFamily(value) {
    var id = applyEditorFontFamily(value);
    try { window.localStorage.setItem(EDITOR_FONT_KEY, id); } catch (e) { /* private mode: still applies */ }
    return id;
  }

  function editorFontButtonHtml() {
    var face = editorFontById(currentEditorFontFamily()) || EDITOR_FONTS[0];
    return '<button type="button" class="editor-font-btn" id="editorFontBtn" data-action="open-font-picker" aria-label="选择正文字体，当前' + esc(face.label) + '" title="正文字体 · ' + esc(face.label) + '" aria-haspopup="dialog">' + esc(face.label) + '</button>';
  }

  function fontPickerItemsHtml() {
    var current = currentEditorFontFamily();
    var html = '';
    for (var i = 0; i < EDITOR_FONTS.length; i += 1) {
      var face = EDITOR_FONTS[i];
      var active = face.id === current;
      html += '<button type="button" class="font-picker-item' + (active ? ' is-current' : '') + '" data-action="pick-editor-font" data-font="' + esc(face.id) + '"' + (active ? ' aria-current="true"' : '') + '>' +
        '<span class="font-picker-name">' + esc(face.label) + '</span>' +
        (active ? '<span class="font-picker-check" aria-hidden="true">✓</span>' : '') +
        '</button>';
    }
    return html;
  }

  function fontSizeControlHtml() {
    var size = currentEditorFontSize();
    var def = defaultEditorFontSize();
    return '<div class="font-ctl" role="group" aria-label="正文字号">' +
      '<button type="button" class="font-step" data-action="font-dec" aria-label="缩小正文字号" title="缩小字号"' + (size <= FONT_MIN ? ' disabled' : '') + '>A−</button>' +
      '<button type="button" class="font-size-val" id="editorFontValue" data-action="font-reset" aria-live="polite" aria-label="当前正文字号 ' + size + ' 像素，点按恢复默认 ' + def + ' 像素" title="当前 ' + size + 'px · 点按恢复默认 ' + def + 'px">' + size + '</button>' +
      '<button type="button" class="font-step" data-action="font-inc" aria-label="放大正文字号" title="放大字号"' + (size >= FONT_MAX ? ' disabled' : '') + '>A+</button>' +
      '</div>';
  }

  function initEditorFontSize() {
    applyEditorFontSize();
    try {
      if (window.matchMedia) {
        var mq = window.matchMedia('(max-width: 380px)');
        var onChange = function () { if (!storedEditorFontSize()) applyEditorFontSize(defaultEditorFontSize()); };
        if (mq.addEventListener) mq.addEventListener('change', onChange);
        else if (mq.addListener) mq.addListener(onChange);
      }
    } catch (e) { /* ignore */ }
  }

  // -------------------------------------------------------------------------
  // punctuation shortcut row docked above the soft keyboard
  // -------------------------------------------------------------------------

  var PUNCT_KEYS = [
    { key: '\u3000\u3000', label: 'Tab', name: '两个全角空格缩进', tab: true },
    { key: '，', label: '，', name: '逗号' },
    { key: '。', label: '。', name: '句号' },
    { key: '：', label: '：', name: '冒号' },
    { open: '“', close: '”', label: '“”', name: '双引号' }
  ];

  // R287：每个章节各留一份轻量撤销栈（只存输入前的快照，最多 80 步 / 60 万字符）。
  // 原生的 beforeinput 捕捉键入、删除、粘贴与输入法落字；点按标点/Tab 时由
  // insertPunctuation 在改字前手动留快照。没有任何网络调用，离线也可用。
  var UNDO_MAX_STEPS = 80;
  var UNDO_MAX_CHARS = 600000;
  var undoHistory = Object.create(null);
  var undoBase = Object.create(null);
  var composingEditor = false;
  var lastPunctPointer = { btn: null, at: 0 };

  function undoStackFor(chapterId) {
    var key = String(chapterId == null ? '' : chapterId);
    if (!undoHistory[key]) undoHistory[key] = [];
    return undoHistory[key];
  }

  function trimUndoStack(stack) {
    while (stack.length > UNDO_MAX_STEPS) stack.shift();
    var total = 0;
    for (var i = 0; i < stack.length; i += 1) total += stack[i].value.length;
    while (stack.length > 1 && total > UNDO_MAX_CHARS) total -= stack.shift().value.length;
  }

  function updateUndoUi() {
    var btn = document.getElementById('punctUndo');
    if (!btn) return;
    var available = !!(state.chapterId && state.view === 'editor' && undoStackFor(state.chapterId).length);
    btn.disabled = !available;
    btn.setAttribute('aria-disabled', available ? 'false' : 'true');
  }

  function resetUndoHistory(chapterId) {
    if (chapterId == null) {
      Object.keys(undoHistory).forEach(function (key) { delete undoHistory[key]; });
      Object.keys(undoBase).forEach(function (key) { delete undoBase[key]; });
    } else {
      delete undoHistory[String(chapterId)];
      delete undoBase[String(chapterId)];
    }
    updateUndoUi();
  }

  function captureUndoSnapshot(area, chapterId, force) {
    if (!area || chapterId == null || chapterId === '') return false;
    var id = String(chapterId);
    var stack = undoStackFor(id);
    var value = String(area.value == null ? '' : area.value);
    var top = stack[stack.length - 1];
    // 连续输入法更新或移动光标会带出相同的值：相同值不重复压栈。
    if (!force && top && top.value === value) return false;
    var start = typeof area.selectionStart === 'number' ? area.selectionStart : value.length;
    var end = typeof area.selectionEnd === 'number' ? area.selectionEnd : start;
    if (start > end) { var swap = start; start = end; end = swap; }
    start = Math.max(0, Math.min(value.length, start));
    end = Math.max(start, Math.min(value.length, end));
    stack.push({ value: value, start: start, end: end });
    trimUndoStack(stack);
    updateUndoUi();
    return true;
  }

  function undoTyping() {
    var chapterId = state.chapterId;
    if (!chapterId) return false;
    var area = document.getElementById('editorArea');
    if (!area) return false;
    var stack = undoStackFor(chapterId);
    if (!stack.length) { updateUndoUi(); return false; }
    var snapshot = stack.pop();
    var value = String(snapshot.value == null ? '' : snapshot.value);
    area.value = value;
    var start = Math.max(0, Math.min(value.length, snapshot.start));
    var end = Math.max(start, Math.min(value.length, snapshot.end));
    try { area.setSelectionRange(start, end); } catch (e) { /* ignore */ }
    onContentInput(area);
    updateUndoUi();
    return true;
  }

  function renderPunctBar() {
    var html = '<div class="punct-bar" id="punctBar" role="toolbar" aria-label="常用标点与缩进">';
    for (var i = 0; i < PUNCT_KEYS.length; i += 1) {
      var k = PUNCT_KEYS[i];
      var open = k.open || k.key || '';
      var close = k.close || '';
      html += '<button type="button" class="punct-key' + (k.tab ? ' punct-tab' : '') + '" tabindex="-1" aria-label="插入' + esc(k.name) + '" data-punct="' + esc(k.label) + '" data-open="' + esc(open) + '"' + (close ? ' data-close="' + esc(close) + '"' : '') + '>' + esc(k.label) + '</button>';
    }
    html += '<button type="button" class="punct-key punct-undo" id="punctUndo" data-undo="1" tabindex="-1" aria-label="撤销上一步输入" disabled aria-disabled="true">撤销</button>';
    html += '</div>';
    return html;
  }

  function insertPunctuation(btn) {
    var area = document.getElementById('editorArea');
    if (!area || !btn) return;
    var value = String(area.value == null ? '' : area.value);
    var start = typeof area.selectionStart === 'number' ? area.selectionStart : value.length;
    var end = typeof area.selectionEnd === 'number' ? area.selectionEnd : start;
    if (start > end) { var swap = start; start = end; end = swap; }
    start = Math.max(0, Math.min(value.length, start));
    end = Math.max(start, Math.min(value.length, end));
    var open = btn.getAttribute('data-open') || '';
    var close = btn.getAttribute('data-close') || '';
    var insert = '';
    var caret = start + open.length;
    if (close) {
      if (end > start) {
        insert = open + value.slice(start, end) + close;
        caret = start + insert.length;
      } else {
        insert = open + close;
        caret = start + open.length;
      }
    } else {
      insert = open;
      caret = start + insert.length;
    }
    var next = value.slice(0, start) + insert + value.slice(end);
    // 点按标点/Tab 前先记下原文、原选区，撤销才能回到这一次点按之前。
    captureUndoSnapshot(area, state.chapterId, false);
    if (document.activeElement !== area) {
      try { area.focus({ preventScroll: true }); } catch (e) { try { area.focus(); } catch (e2) { /* ignore */ } }
    }
    if (typeof area.setRangeText === 'function') {
      try { area.setRangeText(insert, start, end, 'end'); } catch (e) { area.value = next; }
    } else {
      area.value = next;
    }
    if (area.value !== next) area.value = next;
    try { area.setSelectionRange(caret, caret); } catch (e) { /* ignore */ }
    onContentInput(area);
  }

  function activatePunctButton(btn) {
    if (!btn || btn.disabled) return;
    if (btn.getAttribute('data-undo') === '1') { undoTyping(); return; }
    insertPunctuation(btn);
  }

  // -------------------------------------------------------------------------
  // visual viewport: keep the full-height editor and punctuation row sitting
  // directly above the soft keyboard on both iOS (overlay keyboard) and
  // Android (resizes-content viewport).
  // -------------------------------------------------------------------------

  var viewportFrame = 0;
  var keyboardBaseH = 0;
  var keyboardOpen = false;
  var KEYBOARD_MIN_PX = 120;

  function virtualKeyboardHeight() {
    try {
      var vk = window.navigator && window.navigator.virtualKeyboard;
      if (vk && vk.boundingRect) return Math.max(0, Number(vk.boundingRect.height) || 0);
    } catch (e) { /* ignore */ }
    return 0;
  }

  function editorAreaFocused() {
    var active = document.activeElement;
    return !!(active && active.id === 'editorArea');
  }

  // R276: a soft keyboard can close without blurring the textarea (Android back
  // key and some iOS dismiss buttons), so focus alone is not enough to keep the
  // punctuation row. Detect the keyboard from viewport geometry: iOS shrinks
  // visualViewport while innerHeight stays tall; Android's resizes-content also
  // shrinks innerHeight, so compare against the last closed-keyboard height.
  // Only a transition from "keyboard seen" to "keyboard gone" hides the row, so
  // desktop focus / hardware keyboards (no viewport change) keep it visible.
  function syncKeyboardState(h, layoutInset) {
    var vk = virtualKeyboardHeight();
    if (!keyboardBaseH) keyboardBaseH = h;
    var drop = keyboardBaseH - h;
    var shown = drop >= KEYBOARD_MIN_PX || layoutInset >= KEYBOARD_MIN_PX || vk >= KEYBOARD_MIN_PX;
    if (!editorAreaFocused()) {
      keyboardOpen = false;
      if (!shown && h > keyboardBaseH) keyboardBaseH = h;
      return;
    }
    if (shown) {
      keyboardOpen = true;
      setTyping(true);
    } else if (keyboardOpen) {
      keyboardOpen = false;
      setTyping(false);
    }
  }

  function syncViewportVars() {
    var root = document.documentElement;
    var vv = window.visualViewport;
    var h, top, kb;
    if (vv) {
      h = vv.height;
      top = vv.offsetTop || 0;
      kb = Math.max(0, window.innerHeight - vv.height - top);
    } else {
      h = window.innerHeight;
      top = 0;
      kb = 0;
    }
    root.style.setProperty('--app-h', Math.round(h) + 'px');
    root.style.setProperty('--app-top', Math.round(top) + 'px');
    root.style.setProperty('--kb-inset', Math.round(kb) + 'px');
    syncKeyboardState(h, kb);
    fitEditorTitle();
    if (caretScrollCache) {
      caretScrollCache = null;
      queueEditorCaret(false);
    }
  }

  function queueViewportSync() {
    if (viewportFrame) return;
    var raf = window.requestAnimationFrame || function (fn) { return setTimeout(fn, 16); };
    viewportFrame = raf(function () { viewportFrame = 0; syncViewportVars(); });
  }

  function setTyping(on) {
    var root = document.documentElement;
    if (on) root.classList.add('is-typing');
    else root.classList.remove('is-typing');
  }

  function initViewport() {
    syncViewportVars();
    window.addEventListener('resize', queueViewportSync);
    window.addEventListener('orientationchange', function () {
      queueViewportSync();
      setTimeout(function () {
        if (!keyboardOpen) keyboardBaseH = 0;
        syncViewportVars();
      }, 350);
    });
    if (window.visualViewport) {
      try {
        window.visualViewport.addEventListener('resize', queueViewportSync);
        window.visualViewport.addEventListener('scroll', queueViewportSync);
      } catch (e) { /* ignore */ }
    }
    try {
      if (window.navigator && window.navigator.virtualKeyboard && window.navigator.virtualKeyboard.addEventListener) {
        window.navigator.virtualKeyboard.addEventListener('geometrychange', queueViewportSync);
      }
    } catch (e) { /* ignore */ }
    document.addEventListener('focusin', function (ev) {
      if (ev.target && ev.target.id === 'editorArea') {
        setTyping(true);
        setTimeout(queueViewportSync, 300);
      }
    });
    document.addEventListener('focusout', function (ev) {
      if (ev.target && ev.target.id === 'editorArea') {
        keyboardOpen = false;
        setTyping(false);
      }
    });
    window.addEventListener('blur', function () {
      keyboardOpen = false;
      setTyping(false);
    });
  }

  // -------------------------------------------------------------------------
  // state
  // -------------------------------------------------------------------------

  var state = {
    token: '',
    session: null,
    library: { version: 1, updatedAt: 0, books: [], versions: [] },
    drafts: {},
    pendingOps: [],
    conflicts: [],
    view: 'shelf',
    bookId: null,
    chapterId: null,
    pairing: false,
    pairError: '',
    syncing: false,
    syncAgain: false,
    syncError: '',
    authLost: false,
    blockSync: false,
    restoreBlocked: false,
    retargetPending: false,
    lastSyncAt: 0,
    sheetOpen: false,
    modal: null,
    storageWarned: false,
    exporting: false,
    booted: false
  };

  var syncTimer = null;
  var persistTimer = null;
  var toastTimer = null;
  var tickTimer = null;
  var autoBackupTimer = null;
  var autoBackupPendingRaw = '';
  var autoBackupFingerprint = '';
  var lastPersistedFingerprint = '';
  var lastLoadedLocalRaw = '';
  var autoBackupLastAt = 0;
  var autoBackupRestored = false;
  var autoBackupStatus = { mode: '', ok: false, lastAt: 0, error: '' };
  var autoBackupPickInFlight = false;
  var syncInFlight = null;
  var forceResync = false;
  var organizeInputTimer = null;
  // 同步失败后的重试间隔逐级拉长，避免离线时每次轮询/停笔都探测地址、扫描局域网。
  var SYNC_RETRY_BACKOFF = [7000, 15000, 30000, 60000];
  var syncBackoffStep = 0;
  var syncRetryNotBefore = 0;
  // R307：手机上长按书/章进入删除确认（仍在手机上显式确认后才修改并排队）。
  var longPress = null;
  var longPressClickGuardUntil = 0;
  var longPressClickGuardRow = null;

  // -------------------------------------------------------------------------
  // R283：应用内导航历史（让安卓系统返回键/WebView.goBack 逐级返回）
  //
  // 历史栈形如 [书架0] → [书1] → [章节2] → [浮层3]。视图由 pushState 进入；
  // 浮层单独占一层，关闭浮层时 history.back() 只撤掉浮层。根层保持 depth 0，
  // 此时 WebView.canGoBack() 为 false，原生壳才会退出应用。
  // -------------------------------------------------------------------------
  var historyDropPending = false;
  var historyDropTimer = null;

  function historyMarked(st) {
    return !!(st && typeof st === 'object' && st.__nwm === 1 && typeof st.depth === 'number' && isFinite(st.depth));
  }

  function baseHistoryEntry() {
    return { __nwm: 1, layer: 'view', depth: 0, view: 'shelf', bookId: null, chapterId: null };
  }

  function historyEntry(layer, depth) {
    return {
      __nwm: 1,
      layer: layer,
      depth: depth,
      view: state.view,
      bookId: state.bookId || null,
      chapterId: state.chapterId || null,
      kind: layer === 'overlay' ? (state.modal ? 'modal' : 'sheet') : ''
    };
  }

  function currentHistoryDepth() {
    var st = window.history.state;
    return historyMarked(st) ? st.depth : 0;
  }

  function clearHistoryDropTimer() {
    if (historyDropTimer) { clearTimeout(historyDropTimer); historyDropTimer = null; }
  }

  function normalizedViewFromHistory(st) {
    var view = st && st.view;
    var bookId = st && st.bookId ? String(st.bookId) : null;
    var chapterId = st && st.chapterId ? String(st.chapterId) : null;
    if (view === 'editor' && findChapter(bookId, chapterId)) return { view: 'editor', bookId: bookId, chapterId: chapterId };
    if ((view === 'editor' || view === 'book') && findBook(bookId)) return { view: 'book', bookId: bookId, chapterId: null };
    return { view: 'shelf', bookId: null, chapterId: null };
  }

  // 打开新视图：push 一层；若当前正停在浮层记录上（如「新建书」弹窗确认后直接
  // 进入新书），用 replaceState 把浮层记录升级成视图记录，避免残留两层浮层。
  function pushOrReplaceViewHistory() {
    if (!state.session) return;
    var st = window.history.state;
    var marked = historyMarked(st);
    var depth = marked ? st.depth : 0;
    try {
      if (marked && st.layer === 'overlay') window.history.replaceState(historyEntry('view', depth), '');
      else window.history.pushState(historyEntry('view', depth + 1), '');
    } catch (e) { /* 极旧 WebView 不支持 pushState 时仍保留原 SPA 行为 */ }
  }

  function replaceCurrentViewHistory() {
    if (!state.session) return;
    try { window.history.replaceState(historyEntry('view', currentHistoryDepth()), ''); } catch (e) { /* ignore */ }
  }

  // 回到书架/解除配对时，把历史收拢到根层；根层 depth 0，再按返回才退出应用。
  function collapseHistoryToRoot() {
    var st = window.history.state;
    if (!historyMarked(st) || st.depth <= 0) return;
    clearHistoryDropTimer();
    historyDropPending = true;
    try {
      window.history.go(-st.depth);
    } catch (e) {
      historyDropPending = false;
      return;
    }
    historyDropTimer = setTimeout(function () {
      historyDropPending = false;
      historyDropTimer = null;
    }, 1200);
  }

  // 让浏览器历史与当前浮层状态保持一致：
  // - 浮层打开且当前记录不是浮层 → push 一层；从浮层切到另一浮层 → replace 同层
  // - 浮层关闭而当前仍停在浮层记录 → history.back() 撤掉这层（用 pending 防止重复后退）
  function syncOverlayHistory() {
    if (!state.booted) return;
    var st = window.history.state;
    var marked = historyMarked(st);
    var overlayEntry = marked && st.layer === 'overlay';
    var open = !!(state.modal || (state.sheetOpen && state.session));
    if (open) {
      var depth = marked ? st.depth + (overlayEntry ? 0 : 1) : 1;
      var entry = historyEntry('overlay', depth);
      try {
        if (overlayEntry) window.history.replaceState(entry, '');
        else window.history.pushState(entry, '');
      } catch (e) { /* ignore */ }
      return;
    }
    if (overlayEntry && !historyDropPending) {
      historyDropPending = true;
      try {
        window.history.back();
      } catch (e) {
        historyDropPending = false;
        return;
      }
      clearHistoryDropTimer();
      historyDropTimer = setTimeout(function () {
        historyDropPending = false;
        historyDropTimer = null;
      }, 1200);
    }
  }

  // 渲染时如果发现当前 view 对应的书/章已被同步删除，修正历史记录本身，
  // 避免下一次返回又落回失效的视图。
  function repairCurrentViewHistory() {
    var st = window.history.state;
    if (!state.session || !historyMarked(st) || st.layer !== 'view') return;
    if (st.view !== state.view || (st.bookId || null) !== (state.bookId || null) || (st.chapterId || null) !== (state.chapterId || null)) {
      try { window.history.replaceState(historyEntry('view', st.depth), ''); } catch (e) { /* ignore */ }
    }
  }

  function applyHistoryView(st) {
    if (!state.session || !historyMarked(st)) return false;
    var target = normalizedViewFromHistory(st);
    // 失效的书/章记录（被删/被同步覆盖）顺手修正成兜底视图。
    if (st.layer === 'view' && (st.view !== target.view || (st.bookId || null) !== target.bookId || (st.chapterId || null) !== target.chapterId)) {
      try { window.history.replaceState(historyEntry('view', st.depth), ''); } catch (e) { /* ignore */ }
    }
    var currentBook = state.bookId || null;
    var currentChapter = state.chapterId || null;
    if (state.view === target.view && currentBook === target.bookId && currentChapter === target.chapterId) return false;
    var wasEditor = state.view === 'editor';
    state.view = target.view;
    state.bookId = target.bookId;
    state.chapterId = target.chapterId;
    state.sheetOpen = false;
    state.modal = null;
    render();
    resetViewScroll();
    persistNow();
    if (wasEditor && state.session && hasPendingChanges()) syncNow('leave-editor');
    return true;
  }

  function onHistoryPop(ev) {
    historyDropPending = false;
    clearHistoryDropTimer();
    // 系统返回键从浮层记录退回下层的视图记录：先关浮层，正文编辑状态原样保留。
    if (state.sheetOpen || state.modal) {
      if (state.modal && state.modal.type === 'organize' && state.modal.confirm) {
        state.modal.confirm = null;
        state.modal.focusId = 'bookFindInput';
        renderOverlays();
        return;
      }
      state.sheetOpen = false;
      state.modal = null;
      renderOverlays();
    }
    var st = ev && ev.state !== undefined ? ev.state : window.history.state;
    if (!state.session) return;
    // 若浏览器“前进”回到旧的浮层记录，只恢复它下面的视图，不重新弹窗。
    if (historyMarked(st)) applyHistoryView(st);
  }

  // -------------------------------------------------------------------------
  // library helpers
  // -------------------------------------------------------------------------

  function normalizeLibrary(raw) {
    var src = raw && typeof raw === 'object' ? raw : {};
    var rawBooks = Array.isArray(src.books) ? src.books : [];
    var books = [];
    for (var i = 0; i < rawBooks.length; i += 1) {
      var b = rawBooks[i];
      if (!b || typeof b !== 'object' || !b.id) continue;
      var chapters = [];
      var rawChapters = Array.isArray(b.chapters) ? b.chapters : [];
      for (var j = 0; j < rawChapters.length; j += 1) {
        var c = rawChapters[j];
        if (!c || typeof c !== 'object' || !c.id) continue;
        var pin = c.finalVersionId == null ? '' : String(c.finalVersionId);
        chapters.push({
          id: String(c.id),
          title: String(c.title == null ? '' : c.title),
          content: String(c.content == null ? '' : c.content),
          order: Number(c.order) || 0,
          finalVersionId: pin || null
        });
      }
      chapters.sort(function (x, y) { return (Number(x.order) || 0) - (Number(y.order) || 0) || String(x.id).localeCompare(String(y.id)); });
      books.push({
        id: String(b.id),
        title: String(b.title == null ? '未命名小说' : b.title),
        author: String(b.author == null ? '' : b.author),
        updatedAt: Number(b.updatedAt) || 0,
        deleted: !!b.deleted,
        chapters: chapters
      });
    }
    books.sort(function (x, y) {
      if (x.deleted !== y.deleted) return x.deleted ? 1 : -1;
      return (y.updatedAt || 0) - (x.updatedAt || 0) || String(x.id).localeCompare(String(y.id));
    });
    // R294：只接收电脑端保存的完稿；自动快照与冲突保护稿永远不进完稿列表，
    // 旧缓存里混入的非完稿也在 boot 归一化时被丢弃。断网仍可翻看本机完稿。
    var versions = [];
    var rawVersions = Array.isArray(src.versions) ? src.versions : [];
    var seenVersions = {};
    for (var k = 0; k < rawVersions.length; k += 1) {
      var v = rawVersions[k];
      if (!v || typeof v !== 'object' || v.kind !== 'final' || v.id == null || v.chapterId == null) continue;
      var vid = String(v.id);
      if (!vid || seenVersions[vid]) continue;
      seenVersions[vid] = true;
      var row = {
        id: vid,
        chapterId: String(v.chapterId),
        kind: 'final',
        content: String(v.content == null ? '' : v.content),
        words: isFinite(Number(v.words)) ? Math.max(0, Math.floor(Number(v.words))) : 0,
        createdAt: Number(v.createdAt) || 0
      };
      var vlabel = String(v.label == null ? '' : v.label).trim().slice(0, 80);
      if (vlabel) row.label = vlabel;
      var vnote = String(v.note == null ? '' : v.note).trim().slice(0, 400);
      if (vnote) row.note = vnote;
      versions.push(row);
    }
    versions.sort(function (x, y) { return (y.createdAt || 0) - (x.createdAt || 0) || String(x.id).localeCompare(String(y.id)); });
    return { version: src.version == null ? 1 : src.version, updatedAt: Number(src.updatedAt) || 0, books: books, versions: versions };
  }

  function liveBooks() {
    return state.library.books.filter(function (b) { return !b.deleted; });
  }

  function findBook(id) {
    if (!id) return null;
    for (var i = 0; i < state.library.books.length; i += 1) {
      var b = state.library.books[i];
      if (String(b.id) === String(id) && !b.deleted) return b;
    }
    return null;
  }

  function findChapterInBook(book, chapterId) {
    if (!book || !Array.isArray(book.chapters)) return null;
    for (var i = 0; i < book.chapters.length; i += 1) {
      if (String(book.chapters[i].id) === String(chapterId)) return book.chapters[i];
    }
    return null;
  }

  function findChapterIndex(book, chapterId) {
    if (!book || !Array.isArray(book.chapters)) return -1;
    for (var i = 0; i < book.chapters.length; i += 1) {
      if (String(book.chapters[i].id) === String(chapterId)) return i;
    }
    return -1;
  }

  // 完稿列表（kind:'final'，且章节当前还在这本书里）。
  // 防御旧缓存或旧宿主仍夹带自动快照，列表读取时再筛一次。
  function versionsForBook(book) {
    if (!book) return [];
    var ids = {};
    for (var i = 0; i < book.chapters.length; i += 1) ids[String(book.chapters[i].id)] = true;
    var rows = [];
    var all = state.library && Array.isArray(state.library.versions) ? state.library.versions : [];
    for (var j = 0; j < all.length; j += 1) {
      var v = all[j];
      if (v && v.kind === 'final' && ids[String(v.chapterId)]) rows.push(v);
    }
    rows.sort(function (x, y) { return (Number(y.createdAt) || 0) - (Number(x.createdAt) || 0) || String(x.id).localeCompare(String(y.id)); });
    return rows;
  }

  function findVersionForBook(book, versionId) {
    var rows = versionsForBook(book);
    for (var i = 0; i < rows.length; i += 1) {
      if (String(rows[i].id) === String(versionId)) return rows[i];
    }
    return null;
  }

  // R295：章节的付印指针。指针必须指向同一章仍存在的完稿；否则视为未定，
  // 导出时回到当前正文，绝不拿另一章或已经不存在的稿子充数。
  function printCopyForChapter(chapter) {
    if (!chapter || !chapter.finalVersionId) return null;
    var id = String(chapter.finalVersionId);
    var all = state.library && Array.isArray(state.library.versions) ? state.library.versions : [];
    for (var i = 0; i < all.length; i += 1) {
      var v = all[i];
      if (v && v.kind === 'final' && String(v.id) === id && String(v.chapterId) === String(chapter.id)) return v;
    }
    return null;
  }

  function isPrintCopy(chapter, version) {
    if (!chapter || !version) return false;
    return String(chapter.finalVersionId || '') === String(version.id) &&
      String(version.chapterId) === String(chapter.id) && version.kind === 'final';
  }

  function versionChapterTitle(book, version) {
    var ch = findChapterInBook(book, version && version.chapterId);
    return ch ? String(ch.title || '未命名章节') : '未归档章节';
  }

  function versionTag(version) {
    var label = version && version.label ? String(version.label).trim() : '';
    // 列表里每一项都是完稿，不再重复加完稿后缀，只保留用户起的稿次名。
    return label || '完稿';
  }

  function findChapter(bookId, chapterId) {
    return findChapterInBook(findBook(bookId), chapterId);
  }

  function bookStats(book) {
    var words = 0;
    for (var i = 0; i < book.chapters.length; i += 1) words += countWords(organizeChapterText(book, book.chapters[i]));
    return { chapters: book.chapters.length, words: words };
  }

  function latestChapter(book) {
    for (var i = book.chapters.length - 1; i >= 0; i -= 1) {
      if (String(organizeChapterText(book, book.chapters[i]) || '').trim()) return book.chapters[i];
    }
    return book.chapters.length ? book.chapters[book.chapters.length - 1] : null;
  }

  // -------------------------------------------------------------------------
  // R292：整本导出 TXT / Word（docx）
  //
  // 手机端可能没有网络，导出必须完全在本机完成：TXT 是 UTF-8 字节，DOCX 是
  // 一份最小但完整的 OOXML 包（手写 store-only ZIP，无第三方依赖）。
  // R295：某章定了付印稿就整章取那份完稿（忽略当前正文和未保存草稿）；
  // 没定付印稿的章仍优先取 state.drafts 里尚未同步的正文，确保新写下的字
  // 不会漏掉。只读快照，不改 state、不触发同步。安卓壳通过
  // NWAndroid.saveExport 保存到手机，普通浏览器继续走 Blob 下载。
  // -------------------------------------------------------------------------

  function exportSnapshot(bookId) {
    var book = findBook(bookId);
    if (!book) return null;
    var chapters = [];
    var known = {};
    var drafts = state.drafts || {};
    var printChapters = 0;
    for (var i = 0; i < book.chapters.length; i += 1) {
      var ch = book.chapters[i];
      var pinned = printCopyForChapter(ch);
      if (pinned) {
        printChapters += 1;
        chapters.push({
          id: String(ch.id),
          title: String(ch.title == null ? '' : ch.title),
          content: String(pinned.content == null ? '' : pinned.content),
          order: Number(ch.order) || 0,
          source: 'final',
          finalVersionId: String(pinned.id)
        });
        known[String(ch.id)] = true;
        continue;
      }
      var d = drafts[ch.id] || null;
      if (d && d.chapterId && String(d.chapterId) !== String(ch.id)) d = drafts[d.chapterId] || d;
      var hasDraft = !!(d && String(d.bookId == null ? book.id : d.bookId) === String(book.id));
      chapters.push({
        id: String(ch.id),
        title: String(ch.title == null ? '' : ch.title),
        content: String(hasDraft && d.content != null ? d.content : (ch.content == null ? '' : ch.content)),
        order: Number(ch.order) || 0,
        source: hasDraft ? 'draft' : 'live'
      });
      known[String(ch.id)] = true;
    }
    // 极少数情况下草稿已经写在新章里、library 还停留在上一次同步：仍把草稿
    // 补到整本末尾，宁可多带一段，也不能悄悄吞掉作者写下的文字。
    var extra = [];
    var draftKeys = Object.keys(drafts);
    for (var j = 0; j < draftKeys.length; j += 1) {
      var dd = drafts[draftKeys[j]];
      if (!dd || String(dd.bookId || '') !== String(book.id)) continue;
      var cid = String(dd.chapterId || draftKeys[j]);
      if (known[cid]) continue;
      known[cid] = true;
      extra.push({
        id: cid,
        title: String(dd.chapterTitle || ''),
        content: String(dd.content == null ? '' : dd.content),
        order: Number(dd.updatedAt) || 0
      });
    }
    extra.sort(function (a, b) { return a.order - b.order || a.id.localeCompare(b.id); });
    for (var k = 0; k < extra.length; k += 1) chapters.push(extra[k]);
    return {
      id: String(book.id),
      title: String(book.title == null || !String(book.title).trim() ? '未命名小说' : book.title),
      author: String(book.author == null ? '' : book.author).trim(),
      updatedAt: Number(book.updatedAt) || 0,
      printChapters: printChapters,
      chapters: chapters
    };
  }

  function exportFileBase(title) {
    var base = String(title == null ? '' : title)
      .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_')
      .replace(/\s+/g, ' ')
      .trim();
    if (base.length > 80) base = base.slice(0, 80).trim();
    return base || 'novel';
  }

  function buildTxtText(snapshot) {
    var parts = [snapshot.title];
    if (snapshot.author) parts.push('作者：' + snapshot.author);
    parts.push('');
    // R328：只有一章就是一篇连续的正文，不再把章节名当作小标题写进去。
    var single = snapshot.chapters.length === 1;
    for (var i = 0; i < snapshot.chapters.length; i += 1) {
      var ch = snapshot.chapters[i];
      if (!single && String(ch.title || '').trim()) {
        parts.push(String(ch.title));
        parts.push('');
      }
      parts.push(String(ch.content == null ? '' : ch.content));
      parts.push('');
      parts.push('');
    }
    // 与电脑端 buildTxt（lib/routes.js）保持同一版式：空行最多连续三行。
    return parts.join('\n').replace(/\n{4,}/g, '\n\n\n');
  }

  var DOCX_NS_W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  var DOCX_NS_R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  var DOCX_NS_RELS = 'http://schemas.openxmlformats.org/package/2006/relationships';
  var DOCX_XML_DECL = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  var DOCX_RPR_BODY = '<w:rFonts w:ascii="宋体" w:hAnsi="宋体" w:eastAsia="宋体" w:cs="宋体"/><w:sz w:val="28"/><w:szCs w:val="28"/>';
  var DOCX_RPR_TITLE = '<w:rFonts w:ascii="黑体" w:hAnsi="黑体" w:eastAsia="黑体" w:cs="黑体"/><w:b/><w:bCs/><w:sz w:val="56"/><w:szCs w:val="56"/>';
  var DOCX_RPR_SUBTITLE = '<w:rFonts w:ascii="楷体" w:hAnsi="楷体" w:eastAsia="楷体" w:cs="楷体"/><w:sz w:val="32"/><w:szCs w:val="32"/>';
  var DOCX_RPR_HEADING = '<w:rFonts w:ascii="黑体" w:hAnsi="黑体" w:eastAsia="黑体" w:cs="黑体"/><w:b/><w:bCs/><w:sz w:val="36"/><w:szCs w:val="36"/>';

  function docxEscape(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;')
      // XML 1.0 不接受的控制字符直接剔除，避免 Word 报文档损坏。
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '');
  }

  function docxRuns(text, rPr) {
    var chunks = String(text == null ? '' : text).split('\t');
    var out = '';
    for (var i = 0; i < chunks.length; i += 1) {
      if (i > 0) out += '<w:r><w:rPr>' + rPr + '</w:rPr><w:tab/></w:r>';
      if (chunks[i].length) out += '<w:r><w:rPr>' + rPr + '</w:rPr><w:t xml:space="preserve">' + docxEscape(chunks[i]) + '</w:t></w:r>';
    }
    return out;
  }

  function docxTitleParagraph(text) {
    return '<w:p><w:pPr><w:pStyle w:val="Title"/><w:spacing w:before="240" w:after="360" w:line="360" w:lineRule="auto"/><w:ind w:firstLine="0"/><w:jc w:val="center"/></w:pPr>' +
      docxRuns(text, DOCX_RPR_TITLE) + '</w:p>';
  }

  function docxSubtitleParagraph(text) {
    return '<w:p><w:pPr><w:pStyle w:val="Subtitle"/><w:spacing w:after="240" w:line="360" w:lineRule="auto"/><w:ind w:firstLine="0"/><w:jc w:val="center"/></w:pPr>' +
      docxRuns(text, DOCX_RPR_SUBTITLE) + '</w:p>';
  }

  function docxHeadingParagraph(text) {
    return '<w:p><w:pPr><w:pStyle w:val="Heading1"/><w:keepNext/><w:keepLines/><w:spacing w:before="240" w:after="240" w:line="360" w:lineRule="auto"/><w:jc w:val="center"/><w:outlineLvl w:val="0"/></w:pPr>' +
      docxRuns(text, DOCX_RPR_HEADING) + '</w:p>';
  }

  function docxBodyParagraph(line) {
    // Word 已为正文加 2 字符首行缩进；编辑器的 Tab 会写入两个全角空格，
    // 先移除行首缩进，避免在 Word 里叠加成 4 个字符。
    var text = String(line == null ? '' : line).replace(/^[\s\uFEFF]+/, '');
    var indent = /\S/.test(text) ? '<w:ind w:firstLine="560" w:firstLineChars="200"/>' : '';
    return '<w:p><w:pPr><w:pStyle w:val="Normal"/><w:spacing w:line="360" w:lineRule="auto"/>' + indent + '<w:jc w:val="both"/></w:pPr>' +
      docxRuns(text, DOCX_RPR_BODY) + '</w:p>';
  }

  function docxStylesXml() {
    var heading = '<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="9"/><w:qFormat/>' +
      '<w:pPr><w:keepNext/><w:keepLines/><w:spacing w:before="240" w:after="240" w:line="360" w:lineRule="auto"/><w:jc w:val="center"/><w:outlineLvl w:val="0"/></w:pPr>' +
      '<w:rPr><w:rFonts w:ascii="黑体" w:hAnsi="黑体" w:eastAsia="黑体" w:cs="黑体"/><w:b/><w:bCs/><w:sz w:val="36"/><w:szCs w:val="36"/></w:rPr></w:style>';
    return DOCX_XML_DECL + '<w:styles xmlns:w="' + DOCX_NS_W + '">' +
      '<w:docDefaults><w:rPrDefault><w:rPr>' +
      '<w:rFonts w:ascii="宋体" w:hAnsi="宋体" w:eastAsia="宋体" w:cs="宋体"/><w:sz w:val="28"/><w:szCs w:val="28"/>' +
      '<w:lang w:val="en-US" w:eastAsia="zh-CN" w:bidi="ar-SA"/>' +
      '</w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:line="360" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
      '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/>' +
      '<w:pPr><w:spacing w:line="360" w:lineRule="auto"/><w:jc w:val="both"/></w:pPr>' +
      '<w:rPr><w:rFonts w:ascii="宋体" w:hAnsi="宋体" w:eastAsia="宋体" w:cs="宋体"/><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>' +
      '<w:pPr><w:spacing w:before="240" w:after="360" w:line="360" w:lineRule="auto"/><w:jc w:val="center"/><w:ind w:firstLine="0"/></w:pPr>' +
      '<w:rPr><w:rFonts w:ascii="黑体" w:hAnsi="黑体" w:eastAsia="黑体" w:cs="黑体"/><w:b/><w:bCs/><w:sz w:val="56"/><w:szCs w:val="56"/></w:rPr></w:style>' +
      '<w:style w:type="paragraph" w:styleId="Subtitle"><w:name w:val="Subtitle"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>' +
      '<w:pPr><w:spacing w:after="240" w:line="360" w:lineRule="auto"/><w:jc w:val="center"/><w:ind w:firstLine="0"/></w:pPr>' +
      '<w:rPr><w:rFonts w:ascii="楷体" w:hAnsi="楷体" w:eastAsia="楷体" w:cs="楷体"/><w:sz w:val="32"/><w:szCs w:val="32"/></w:rPr></w:style>' +
      heading + '</w:styles>';
  }

  function docxSettingsXml() {
    return DOCX_XML_DECL + '<w:settings xmlns:w="' + DOCX_NS_W + '">' +
      '<w:zoom w:percent="100"/><w:defaultTabStop w:val="420"/>' +
      '<w:characterSpacingControl w:val="compressPunctuation"/>' +
      '<w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat>' +
      '<w:themeFontLang w:val="en-US" w:eastAsia="zh-CN"/></w:settings>';
  }

  function docxContentTypesXml() {
    return DOCX_XML_DECL + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
      '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
      '<Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>' +
      '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
      '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>' +
      '</Types>';
  }

  function docxRootRelsXml() {
    return DOCX_XML_DECL + '<Relationships xmlns="' + DOCX_NS_RELS + '">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
      '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
      '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>' +
      '</Relationships>';
  }

  function docxDocumentRelsXml() {
    return DOCX_XML_DECL + '<Relationships xmlns="' + DOCX_NS_RELS + '">' +
      '<Relationship Id="rIdStyles" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '<Relationship Id="rIdSettings" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/>' +
      '</Relationships>';
  }

  function docxCoreXml(snapshot, created) {
    var date = new Date(Number(created) || Date.now());
    if (isNaN(date.getTime())) date = new Date();
    var iso = date.toISOString().replace(/\.\d{3}Z$/, 'Z');
    var author = snapshot.author || '';
    return DOCX_XML_DECL + '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
      '<dc:title>' + docxEscape(snapshot.title) + '</dc:title>' +
      '<dc:creator>' + docxEscape(author) + '</dc:creator>' +
      '<dc:subject></dc:subject>' +
      '<dc:description>' + docxEscape('由精神空间导出') + '</dc:description>' +
      '<cp:lastModifiedBy>' + docxEscape(author) + '</cp:lastModifiedBy>' +
      '<cp:revision>1</cp:revision>' +
      '<dcterms:created xsi:type="dcterms:W3CDTF">' + iso + '</dcterms:created>' +
      '<dcterms:modified xsi:type="dcterms:W3CDTF">' + iso + '</dcterms:modified>' +
      '</cp:coreProperties>';
  }

  function docxAppXml() {
    return DOCX_XML_DECL + '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">' +
      '<Application>Novel Writer</Application><DocSecurity>0</DocSecurity><ScaleCrop>false</ScaleCrop>' +
      '<Company></Company><LinksUpToDate>false</LinksUpToDate><SharedDoc>false</SharedDoc>' +
      '<HyperlinksChanged>false</HyperlinksChanged><AppVersion>16.0000</AppVersion></Properties>';
  }

  function buildDocxDocumentXml(snapshot) {
    var body = docxTitleParagraph(snapshot.title);
    if (snapshot.author) body += docxSubtitleParagraph(snapshot.author);
    var exported = 0;
    // R328：单章导出只留书名和正文，不再把章节名排成一级标题。
    var single = snapshot.chapters.length === 1;
    for (var i = 0; i < snapshot.chapters.length; i += 1) {
      var ch = snapshot.chapters[i];
      var content = String(ch.content == null ? '' : ch.content);
      // 没写正文的空章不导出，与电脑端 Word 导出的约定一致。
      if (!content.trim()) continue;
      if (exported > 0) body += '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
      var title = String(ch.title == null ? '' : ch.title);
      if (!single && title.trim()) body += docxHeadingParagraph(title);
      var lines = content.replace(/\r\n|\r/g, '\n').split('\n');
      for (var j = 0; j < lines.length; j += 1) body += docxBodyParagraph(lines[j]);
      exported += 1;
    }
    var sectPr = '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/>' +
      '<w:pgMar w:top="1440" w:right="1247" w:bottom="1440" w:left="1247" w:header="720" w:footer="720" w:gutter="0"/>' +
      '<w:cols w:space="425"/><w:docGrid w:type="lines" w:linePitch="312"/></w:sectPr>';
    return DOCX_XML_DECL + '<w:document xmlns:w="' + DOCX_NS_W + '" xmlns:r="' + DOCX_NS_R + '"><w:body>' + body + sectPr + '</w:body></w:document>';
  }

  var CRC32_TABLE = null;
  function crc32Of(bytes) {
    if (!CRC32_TABLE) {
      CRC32_TABLE = [];
      for (var n = 0; n < 256; n += 1) {
        var c = n;
        for (var k = 0; k < 8; k += 1) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
        CRC32_TABLE[n] = c >>> 0;
      }
    }
    var crc = 0xFFFFFFFF;
    for (var i = 0; i < bytes.length; i += 1) crc = (CRC32_TABLE[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8)) >>> 0;
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }

  function joinBytes(chunks) {
    var total = 0;
    for (var i = 0; i < chunks.length; i += 1) total += chunks[i].length;
    var out = new Uint8Array(total);
    var at = 0;
    for (var j = 0; j < chunks.length; j += 1) { out.set(chunks[j], at); at += chunks[j].length; }
    return out;
  }

  function zipStore(files, created) {
    var date = new Date(Number(created) || Date.now());
    if (isNaN(date.getTime())) date = new Date();
    var year = date.getFullYear();
    if (year < 1980) date = new Date(1980, 0, 1, 0, 0, 0);
    else if (year > 2107) date = new Date(2107, 11, 31, 23, 59, 58);
    var dosTime = ((date.getHours() & 31) << 11) | ((date.getMinutes() & 63) << 5) | (Math.floor(date.getSeconds() / 2) & 31);
    var dosDate = (((date.getFullYear() - 1980) & 127) << 9) | (((date.getMonth() + 1) & 15) << 5) | (date.getDate() & 31);
    var names = Object.keys(files);
    var local = [];
    var central = [];
    var offset = 0;
    for (var i = 0; i < names.length; i += 1) {
      var name = names[i];
      var data = typeof files[name] === 'string' ? utf8Encode(files[name]) : files[name];
      var nameBytes = utf8Encode(name);
      var crc = crc32Of(data);
      var localHead = new Uint8Array(30 + nameBytes.length);
      localHead[0] = 0x50; localHead[1] = 0x4B; localHead[2] = 0x03; localHead[3] = 0x04;
      localHead[4] = 20; localHead[5] = 0;
      localHead[6] = 0x00; localHead[7] = 0x08; // general purpose bit 11: UTF-8 names
      localHead[8] = 0; localHead[9] = 0; // stored
      localHead[10] = dosTime & 0xFF; localHead[11] = (dosTime >>> 8) & 0xFF;
      localHead[12] = dosDate & 0xFF; localHead[13] = (dosDate >>> 8) & 0xFF;
      localHead[14] = crc & 0xFF; localHead[15] = (crc >>> 8) & 0xFF; localHead[16] = (crc >>> 16) & 0xFF; localHead[17] = (crc >>> 24) & 0xFF;
      localHead[18] = data.length & 0xFF; localHead[19] = (data.length >>> 8) & 0xFF; localHead[20] = (data.length >>> 16) & 0xFF; localHead[21] = (data.length >>> 24) & 0xFF;
      localHead[22] = localHead[18]; localHead[23] = localHead[19]; localHead[24] = localHead[20]; localHead[25] = localHead[21];
      localHead[26] = nameBytes.length & 0xFF; localHead[27] = (nameBytes.length >>> 8) & 0xFF;
      localHead[28] = 0; localHead[29] = 0;
      localHead.set(nameBytes, 30);
      local.push(localHead, data);

      var centralHead = new Uint8Array(46 + nameBytes.length);
      centralHead[0] = 0x50; centralHead[1] = 0x4B; centralHead[2] = 0x01; centralHead[3] = 0x02;
      centralHead[4] = 20; centralHead[5] = 0;
      centralHead[6] = 20; centralHead[7] = 0;
      centralHead[8] = 0x00; centralHead[9] = 0x08;
      centralHead[10] = 0; centralHead[11] = 0;
      centralHead[12] = dosTime & 0xFF; centralHead[13] = (dosTime >>> 8) & 0xFF;
      centralHead[14] = dosDate & 0xFF; centralHead[15] = (dosDate >>> 8) & 0xFF;
      centralHead[16] = crc & 0xFF; centralHead[17] = (crc >>> 8) & 0xFF; centralHead[18] = (crc >>> 16) & 0xFF; centralHead[19] = (crc >>> 24) & 0xFF;
      centralHead[20] = data.length & 0xFF; centralHead[21] = (data.length >>> 8) & 0xFF; centralHead[22] = (data.length >>> 16) & 0xFF; centralHead[23] = (data.length >>> 24) & 0xFF;
      centralHead[24] = centralHead[20]; centralHead[25] = centralHead[21]; centralHead[26] = centralHead[22]; centralHead[27] = centralHead[23];
      centralHead[28] = nameBytes.length & 0xFF; centralHead[29] = (nameBytes.length >>> 8) & 0xFF;
      centralHead[30] = 0; centralHead[31] = 0;
      centralHead[32] = 0; centralHead[33] = 0;
      centralHead[34] = 0; centralHead[35] = 0;
      centralHead[36] = 0; centralHead[37] = 0;
      centralHead[38] = 0; centralHead[39] = 0;
      centralHead[40] = 0; centralHead[41] = 0;
      centralHead[42] = offset & 0xFF; centralHead[43] = (offset >>> 8) & 0xFF; centralHead[44] = (offset >>> 16) & 0xFF; centralHead[45] = (offset >>> 24) & 0xFF;
      centralHead.set(nameBytes, 46);
      central.push(centralHead);
      offset += localHead.length + data.length;
    }
    var centralOffset = offset;
    var centralSize = 0;
    for (var c = 0; c < central.length; c += 1) { centralSize += central[c].length; offset += central[c].length; }
    var end = new Uint8Array(22);
    end[0] = 0x50; end[1] = 0x4B; end[2] = 0x05; end[3] = 0x06;
    end[4] = 0; end[5] = 0; end[6] = 0; end[7] = 0;
    end[8] = names.length & 0xFF; end[9] = (names.length >>> 8) & 0xFF;
    end[10] = names.length & 0xFF; end[11] = (names.length >>> 8) & 0xFF;
    end[12] = centralSize & 0xFF; end[13] = (centralSize >>> 8) & 0xFF; end[14] = (centralSize >>> 16) & 0xFF; end[15] = (centralSize >>> 24) & 0xFF;
    end[16] = centralOffset & 0xFF; end[17] = (centralOffset >>> 8) & 0xFF; end[18] = (centralOffset >>> 16) & 0xFF; end[19] = (centralOffset >>> 24) & 0xFF;
    end[20] = 0; end[21] = 0;
    return joinBytes(local.concat(central, [end]));
  }

  function buildDocxBytes(snapshot, created) {
    var stamp = Number(created) || Date.now();
    var parts = {};
    parts['[Content_Types].xml'] = docxContentTypesXml();
    parts['_rels/.rels'] = docxRootRelsXml();
    parts['word/document.xml'] = buildDocxDocumentXml(snapshot);
    parts['word/styles.xml'] = docxStylesXml();
    parts['word/settings.xml'] = docxSettingsXml();
    parts['word/_rels/document.xml.rels'] = docxDocumentRelsXml();
    parts['docProps/core.xml'] = docxCoreXml(snapshot, stamp);
    parts['docProps/app.xml'] = docxAppXml();
    return zipStore(parts, stamp);
  }

  function buildBookExportData(bookId, format) {
    var snapshot = exportSnapshot(bookId);
    if (!snapshot) throw new Error('这本书已经不在书架上了');
    var base = exportFileBase(snapshot.title);
    if (format === 'txt') {
      return {
        format: 'txt',
        label: 'TXT',
        filename: base + '.txt',
        mime: 'text/plain',
        printChapters: snapshot.printChapters || 0,
        bytes: utf8Encode(buildTxtText(snapshot))
      };
    }
    if (format === 'docx') {
      return {
        format: 'docx',
        label: 'Word 文档',
        filename: base + '.docx',
        mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        printChapters: snapshot.printChapters || 0,
        bytes: buildDocxBytes(snapshot, Date.now())
      };
    }
    throw new Error('不支持的导出格式');
  }

  function bytesToBase64(bytes) {
    var encoded = b64urlEncode(bytes).replace(/-/g, '+').replace(/_/g, '/');
    while (encoded.length % 4) encoded += '=';
    return encoded;
  }

  function saveExportedFile(filename, mime, bytes) {
    var bridge = window.NWAndroid;
    if (bridge && typeof bridge.saveExport === 'function') {
      return new Promise(function (resolve, reject) {
        try {
          var raw = bridge.saveExport(String(filename), String(mime), bytesToBase64(bytes));
          var data = null;
          try { data = JSON.parse(String(raw || '')); } catch (e) { data = null; }
          if (!data || !data.ok) { reject(new Error(data && data.error ? String(data.error) : '手机没有保存成功，请稍后再试')); return; }
          resolve({ via: 'android', filename: String(data.filename || filename), location: String(data.location || '') });
        } catch (err) {
          reject(new Error((err && err.message) || '手机没有保存成功，请稍后再试'));
        }
      });
    }
    if (/\bwv\b/.test(navigator.userAgent || '')) {
      return Promise.reject(new Error('请安装新版 APK 后再导出（当前安卓壳还不支持保存文件）'));
    }
    return new Promise(function (resolve, reject) {
      try {
        var blob = new Blob([bytes], { type: mime + (/^text\//.test(mime) ? ';charset=utf-8' : '') });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = filename;
        a.rel = 'noopener';
        a.style.display = 'none';
        (document.body || document.documentElement).appendChild(a);
        a.click();
        setTimeout(function () {
          try { a.remove(); } catch (e) { /* ignore */ }
          try { URL.revokeObjectURL(url); } catch (e2) { /* ignore */ }
        }, 4000);
        resolve({ via: 'browser', filename: filename, location: '' });
      } catch (err) {
        reject(new Error('浏览器没有开始下载，请稍后再试'));
      }
    });
  }

  function exportBookFromUi(bookId, format) {
    var data;
    try {
      data = buildBookExportData(bookId, format);
    } catch (err) {
      showToast((err && err.message) || '导出失败，请稍后再试', 3200);
      return;
    }
    state.modal = null;
    state.sheetOpen = false;
    renderOverlays();
    showToast('正在生成 ' + data.label + '…', 1500);
    setTimeout(function () {
      saveExportedFile(data.filename, data.mime, data.bytes).then(function (result) {
        var where = result.via === 'android'
          ? (result.location ? '，已保存到手机「' + result.location + '」' : '，已保存到手机')
          : '，已开始下载';
        showToast(data.label + ' 已导出' + where + '：' + result.filename, 4600);
      }).catch(function (err) {
        showToast('导出失败：' + ((err && err.message) || '请稍后再试'), 4200);
      });
    }, 80);
  }

  // -------------------------------------------------------------------------
  // R310: 全书查找、替换与章节排序。全部在手机本地完成，替换和排序进入
  // 正常的离线队列；不另开页面，也不把入口挤进顶栏。
  // -------------------------------------------------------------------------

  var ORGANIZE_HIT_LIMIT = 60;

  // 返回这本书这一章当前可见的正文草稿（只匹配同步状态里的章节）。
  function organizeDraftFor(book, chapter) {
    var drafts = state.drafts || {};
    var d = drafts[chapter.id] || null;
    if (d && d.chapterId && String(d.chapterId) !== String(chapter.id)) d = drafts[d.chapterId] || d;
    if (!d || String(d.bookId == null ? book.id : d.bookId) !== String(book.id)) return null;
    return d;
  }

  function organizeChapterText(book, chapter) {
    var d = organizeDraftFor(book, chapter);
    if (d) return String(d.content == null ? '' : d.content);
    return String(chapter.content == null ? '' : chapter.content);
  }

  // 一次扫完全书：统计每章的总处数，并按章节保留前 ORGANIZE_HIT_LIMIT 个位置。
  // offset 是 JS/textarea 的 UTF-16 下标，后面直接用来定位编辑光标。
  function findBookMatches(book, query) {
    var needle = String(query == null ? '' : query);
    var result = { total: 0, hits: [], groups: [] };
    if (!book || !needle) return result;
    for (var i = 0; i < book.chapters.length; i += 1) {
      var chapter = book.chapters[i];
      var text = organizeChapterText(book, chapter);
      var from = 0;
      var group = null;
      while (from <= text.length - needle.length) {
        var at = text.indexOf(needle, from);
        if (at < 0) break;
        result.total += 1;
        if (!group) {
          group = {
            chapterId: String(chapter.id),
            title: chapter.title || '未命名章节',
            count: 0,
            offsets: []
          };
          result.groups.push(group);
        }
        group.count += 1;
        if (group.offsets.length < ORGANIZE_HIT_LIMIT) group.offsets.push(at);
        if (result.hits.length < ORGANIZE_HIT_LIMIT) {
          result.hits.push({ chapterId: String(chapter.id), offset: at, text: text });
        }
        from = at + needle.length;
      }
    }
    return result;
  }

  // 展开是可选的单章上下文；任何时刻最多只展开一章。没有展开时，替换作用
  // 于全书；展开某一章时，只作用于该章。
  function organizeExpandedGroup(book, modal, found) {
    if (!modal || !modal.expandedChapterId || !found || !found.groups) return null;
    var wanted = String(modal.expandedChapterId);
    for (var i = 0; i < found.groups.length; i += 1) {
      if (String(found.groups[i].chapterId) === wanted) return found.groups[i];
    }
    return null;
  }

  function organizeSnippetHtml(text, offset, query) {
    var beforeStart = Math.max(0, offset - 18);
    var afterEnd = Math.min(text.length, offset + query.length + 32);
    var before = text.slice(beforeStart, offset).replace(/\s+/g, ' ');
    var hit = text.slice(offset, offset + query.length).replace(/\s+/g, ' ');
    var after = text.slice(offset + query.length, afterEnd).replace(/\s+/g, ' ');
    return (beforeStart > 0 ? '…' : '') + esc(before) +
      '<mark class="organize-hit-mark">' + esc(hit) + '</mark>' + esc(after) +
      (afterEnd < text.length ? '…' : '');
  }

  function organizeResultsView(book) {
    var modal = state.modal && state.modal.type === 'organize' ? state.modal : null;
    var query = modal ? String(modal.query || '') : '';
    if (!query) {
      return { total: 0, html: '' };
    }
    var found = findBookMatches(book, query);
    if (!found.total) {
      return { total: 0, html: '<p class="organize-empty">没有找到「' + esc(query) + '」。</p>' };
    }
    var openGroup = organizeExpandedGroup(book, modal, found);
    var openId = openGroup ? String(openGroup.chapterId) : '';
    var html = '<div class="organize-summary">' + found.total + ' 处 · ' + found.groups.length + ' 章</div><div class="organize-groups">';
    for (var g = 0; g < found.groups.length; g += 1) {
      var group = found.groups[g];
      var isOpen = String(group.chapterId) === openId;
      html += '<div class="organize-group' + (isOpen ? ' is-open' : '') + '">' +
        '<button type="button" class="organize-group-head" data-action="organize-toggle-chapter" data-chapter="' +
        esc(group.chapterId) + '" aria-expanded="' + (isOpen ? 'true' : 'false') + '">' +
          '<span class="organize-group-name">' + esc(group.title) + '</span>' +
          '<span class="organize-group-count">' + group.count + ' 处</span>' +
          '<span class="organize-group-chevron" aria-hidden="true">' + ICON.chevron + '</span>' +
        '</button>';
      if (isOpen) {
        var chapter = findChapterInBook(book, group.chapterId);
        var text = chapter ? organizeChapterText(book, chapter) : '';
        html += '<div class="organize-group-hits">';
        for (var h = 0; h < group.offsets.length; h += 1) {
          var offset = group.offsets[h];
          html += '<button type="button" class="organize-hit" data-action="organize-open-hit" data-book="' +
            esc(book.id) + '" data-chapter="' + esc(group.chapterId) + '" data-offset="' + offset + '">' +
            organizeSnippetHtml(text, offset, query) + '</button>';
        }
        html += '</div>';
      }
      html += '</div>';
    }
    html += '</div>';
    return { total: found.total, groups: found.groups, expandedGroup: openGroup, html: html };
  }

  function syncOrganizeInputs() {
    var m = state.modal;
    if (!m || m.type !== 'organize') return;
    var findInput = document.getElementById('bookFindInput');
    var replaceInput = document.getElementById('bookReplaceInput');
    if (findInput) m.query = String(findInput.value == null ? '' : findInput.value);
    if (replaceInput) m.replace = String(replaceInput.value == null ? '' : replaceInput.value);
  }

  function updateOrganizeResults(keepScroll) {
    if (organizeInputTimer) { clearTimeout(organizeInputTimer); organizeInputTimer = null; }
    var m = state.modal;
    if (!m || m.type !== 'organize') return;
    var book = findBook(m.bookId);
    var box = document.getElementById('organizeResults');
    var replaceBtn = document.getElementById('organizeReplaceBtn');
    if (!book) {
      if (box) box.innerHTML = '<p class="organize-empty">这本书已经不在书架上了。</p>';
      if (replaceBtn) { replaceBtn.disabled = true; replaceBtn.textContent = '全部替换'; }
      return;
    }
    var view = organizeResultsView(book);
    if (m.expandedChapterId && !view.expandedGroup) m.expandedChapterId = null;
    var oldScroll = box ? box.scrollTop : 0;
    if (box) {
      box.innerHTML = view.html;
      if (keepScroll) box.scrollTop = oldScroll;
    }
    if (replaceBtn) {
      replaceBtn.disabled = !view.total || m.query === m.replace;
      var replaceLabel = view.expandedGroup ? '替换本章' : '全部替换';
      replaceBtn.textContent = replaceLabel;
      replaceBtn.setAttribute('aria-label', view.expandedGroup ? '仅替换已展开的章节' : '替换全书');
    }
  }

  // R315: build a small, self-contained description of exactly what the next
  // replace action will touch. The calculation always follows the currently
  // expanded chapter; with no expansion the whole book is in scope.
  function organizeReplacePlan() {
    var m = state.modal;
    if (!m || m.type !== 'organize' || m.confirm) return null;
    syncOrganizeInputs();
    var book = findBook(m.bookId);
    var query = String(m.query || '');
    var replacement = String(m.replace == null ? '' : m.replace);
    if (!book) { showToast('这本书已经不在书架上了', 2800); return null; }
    if (!query) { showToast('先输入要查找的内容', 2600); return null; }
    if (query === replacement) { showToast('查找和替换的内容相同', 2600); return null; }
    var found = findBookMatches(book, query);
    if (!found.total) {
      showToast('没有可替换的内容', 2600);
      updateOrganizeResults();
      return null;
    }
    var openGroup = organizeExpandedGroup(book, m, found);
    if (openGroup) {
      return {
        scope: 'chapter',
        chapterId: String(openGroup.chapterId),
        chapterTitle: openGroup.title,
        count: openGroup.count,
        chapters: 1,
        query: query,
        replacement: replacement
      };
    }
    return {
      scope: 'book',
      chapterId: '',
      chapterTitle: '',
      count: found.total,
      chapters: found.groups.length,
      query: query,
      replacement: replacement
    };
  }

  function requestOrganizeReplace() {
    var m = state.modal;
    if (!m || m.type !== 'organize' || m.confirm) return;
    var plan = organizeReplacePlan();
    if (!plan) return;
    m.confirm = plan;
    m.focusId = 'organizeConfirmBtn';
    m.selectAll = false;
    renderOverlays();
  }

  function cancelOrganizeReplace() {
    var m = state.modal;
    if (!m || m.type !== 'organize' || !m.confirm) return;
    m.confirm = null;
    m.focusId = 'bookFindInput';
    m.selectAll = false;
    renderOverlays();
  }

  // R310：同步回来后，打开着的整理窗口也要换成新的章节顺序/正文；
  // 若用户正在输入，保留焦点和光标位置，避免定时同步打断输入。
  function refreshOrganizeOverlay() {
    var m = state.modal;
    if (!m || m.type !== 'organize') return;
    var active = document.activeElement;
    var focusId = active && (active.id === 'bookFindInput' || active.id === 'bookReplaceInput') ? active.id : '';
    var caret = active && typeof active.selectionStart === 'number' ? active.selectionStart : 0;
    renderOverlays();
    if (!focusId) return;
    var input = document.getElementById(focusId);
    if (!input) return;
    try {
      input.focus();
      input.setSelectionRange(caret, caret);
    } catch (e) { /* ignore */ }
  }

  function replaceAllInBook(bookId, onlyChapterId) {
    var m = state.modal;
    if (!m || m.type !== 'organize') return;
    syncOrganizeInputs();
    var book = findBook(bookId || m.bookId);
    var query = String(m.query || '');
    var replacement = String(m.replace == null ? '' : m.replace);
    var scopeId = onlyChapterId == null ? '' : String(onlyChapterId);
    if (!book) { showToast('这本书已经不在书架上了', 2800); return; }
    if (!query) { showToast('先输入要查找的内容', 2600); return; }
    if (query === replacement) { showToast('查找和替换的内容相同', 2600); return; }
    var changedChapters = 0;
    var replaced = 0;
    var now = Date.now();
    for (var i = 0; i < book.chapters.length; i += 1) {
      var chapter = book.chapters[i];
      if (scopeId && String(chapter.id) !== scopeId) continue;
      var text = organizeChapterText(book, chapter);
      if (text.indexOf(query) < 0) continue;
      var pieces = text.split(query);
      var count = pieces.length - 1;
      if (!count) continue;
      var nextText = pieces.join(replacement);
      if (nextText === text) continue;
      var draft = organizeDraftFor(book, chapter);
      if (!draft) {
        draft = {
          opId: newOpId(),
          bookId: book.id,
          bookTitle: book.title || '未命名小说',
          chapterId: String(chapter.id),
          chapterTitle: chapter.title || '新章节',
          baseHash: hashText(chapter.content || ''),
          content: nextText,
          dirty: true,
          updatedAt: now
        };
        state.drafts[chapter.id] = draft;
      } else {
        draft.content = nextText;
        draft.dirty = true;
        draft.updatedAt = now;
        if (!draft.opId) draft.opId = newOpId();
      }
      changedChapters += 1;
      replaced += count;
    }
    if (!replaced) { showToast('没有可替换的内容', 2600); updateOrganizeResults(true); return; }
    state.blockSync = false;
    if (state.syncError && !state.authLost) state.syncError = '';
    persistNow();
    requestSyncSoon(120);
    updateTopStatus();
    render();
    updateOrganizeResults(true);
    showToast('已替换 ' + replaced + ' 处', 3000);
  }

  // 替换后的新顺序需要作为一条可重试、可去重的操作同步到电脑，
  // 否则下一次整库拉取会把本地顺序覆盖回去。
  function queueReorderChapters(book) {
    var ids = [];
    for (var c = 0; c < book.chapters.length; c += 1) ids.push(String(book.chapters[c].id));
    for (var i = 0; i < state.pendingOps.length; i += 1) {
      var op = state.pendingOps[i];
      if (op && op.type === 'reorderChapters' && String(op.bookId) === String(book.id)) {
        // 在途请求持有的可能是这个旧对象：换成新对象，旧响应回来时才不会
        // 误把继续调整后的新顺序当成已确认的操作删掉。
        state.pendingOps[i] = { opId: newOpId(), type: 'reorderChapters', bookId: book.id, chapterIds: ids };
        return;
      }
    }
    state.pendingOps.push({ opId: newOpId(), type: 'reorderChapters', bookId: book.id, chapterIds: ids });
  }

  function moveChapterInOrder(bookId, chapterId, direction) {
    var book = findBook(bookId);
    if (!book) { showToast('这本书已经不在书架上了', 2600); return; }
    var index = findChapterIndex(book, chapterId);
    var next = index + (direction < 0 ? -1 : 1);
    if (index < 0 || next < 0 || next >= book.chapters.length) return;
    var moved = book.chapters[index];
    book.chapters[index] = book.chapters[next];
    book.chapters[next] = moved;
    for (var i = 0; i < book.chapters.length; i += 1) book.chapters[i].order = i;
    book.updatedAt = Date.now();
    queueReorderChapters(book);
    state.blockSync = false;
    if (state.syncError && !state.authLost) state.syncError = '';
    persistNow();
    requestSyncSoon(120);
    updateTopStatus();
    var orderModal = state.modal && state.modal.type === 'organize' ? state.modal : null;
    var orderList = orderModal && orderModal.tab === 'order' ? document.querySelector('#organizePane .organize-order-list') : null;
    if (!orderModal || orderModal.tab !== 'order' || !orderList) {
      render();
      renderOverlays();
      return;
    }
    // 只重画排序列表本身；不重建整页和浮层，滚动位置与无障碍焦点不被冲掉。
    orderList.innerHTML = renderChapterOrderRows(book);
    var wantedDir = direction < 0 ? '-1' : '1';
    var otherDir = direction < 0 ? '1' : '-1';
    var buttons = orderList.querySelectorAll('.organize-move-btn');
    var focusTarget = null, focusOther = null;
    for (var b = 0; b < buttons.length; b += 1) {
      var btnEl = buttons[b];
      if (String(btnEl.getAttribute('data-chapter')) !== String(chapterId)) continue;
      var btnDir = String(btnEl.getAttribute('data-dir'));
      if (btnDir === wantedDir) focusTarget = btnEl;
      else if (btnDir === otherDir) focusOther = btnEl;
    }
    // 同一方向移到头/尾后按钮会失效，就把焦点交给同一章的反方向按钮，焦点不丢。
    if (focusTarget && !focusTarget.disabled) {
      try { focusTarget.focus(); } catch (e) { /* ignore */ }
    } else if (focusOther && !focusOther.disabled) {
      try { focusOther.focus(); } catch (e2) { /* ignore */ }
    }
  }

  function openOrganizeHit(bookId, chapterId, offset) {
    var book = findBook(bookId);
    var chapter = book ? findChapterInBook(book, chapterId) : null;
    if (!book || !chapter) { showToast('这一章已经不在书架上了'); syncNow('manual'); return; }
    var query = state.modal && state.modal.type === 'organize' ? String(state.modal.query || '') : '';
    state.modal = null;
    state.sheetOpen = false;
    state.view = 'editor';
    state.bookId = book.id;
    state.chapterId = String(chapter.id);
    pushOrReplaceViewHistory();
    // 命中跳转是把浮层记录直接换成编辑页记录，必须同时清掉已经渲染的浮层 DOM；
    // render() 只负责主界面，不会移除 #modalRoot。
    renderOverlays();
    render();
    resetViewScroll();
    setTimeout(function () {
      var area = document.getElementById('editorArea');
      if (!area) return;
      var start = Math.max(0, Math.min(area.value.length, Number(offset) || 0));
      var end = Math.min(area.value.length, start + query.length);
      try {
        area.focus();
        area.setSelectionRange(start, end);
      } catch (e) { /* ignore */ }
    }, 120);
  }

  function hasPendingChanges() {
    if (state.pendingOps && state.pendingOps.length) return true;
    var keys = Object.keys(state.drafts || {});
    for (var i = 0; i < keys.length; i += 1) {
      var d = state.drafts[keys[i]];
      if (d && d.dirty) return true;
    }
    return false;
  }

  function pendingCount() {
    var n = state.pendingOps ? state.pendingOps.length : 0;
    var keys = Object.keys(state.drafts || {});
    for (var i = 0; i < keys.length; i += 1) if (state.drafts[keys[i]] && state.drafts[keys[i]].dirty) n += 1;
    return n;
  }

  // -------------------------------------------------------------------------
  // persistence
  // -------------------------------------------------------------------------

  function contentFingerprint() {
    if (!state.session) return '';
    try {
      // lastSyncAt 只表示“最近一次联系上电脑”的时间，不代表书稿有变化；
      // 把它排除掉，同步成功后的空转就不会反复写盘和触发自动备份。
      var stableSession = {};
      var sessionKeys = Object.keys(state.session);
      for (var i = 0; i < sessionKeys.length; i += 1) {
        if (sessionKeys[i] !== 'lastSyncAt') stableSession[sessionKeys[i]] = state.session[sessionKeys[i]];
      }
      return JSON.stringify({
        session: stableSession,
        library: state.library,
        drafts: state.drafts,
        pendingOps: state.pendingOps,
        conflicts: state.conflicts
      });
    } catch (e) { return ''; }
  }

  function persistNow() {
    if (persistTimer) { clearTimeout(persistTimer); persistTimer = null; }
    if (!state.session) return;
    // 先算内容指纹：书稿、队列、会话信息都没变时，直接跳过整次写盘与备份排程。
    var fingerprint = contentFingerprint();
    if (fingerprint && fingerprint === lastPersistedFingerprint) return;
    var raw = '';
    var wrote = false;
    var savedAt = Date.now();
    try {
      // R340: 复用刚才序列化出的稳定内容作为保存信封主体，实际落盘只序列化一次。
      // lastSyncAt 由信封顶层保存（启动读取与旧格式一致），不触发仅时间戳变化的写盘。
      if (fingerprint && fingerprint.charAt(0) === '{') {
        raw = '{"v":1,"savedAt":' + savedAt + ',"lastSyncAt":' + (Number(state.lastSyncAt) || 0) + ',' + fingerprint.slice(1);
      } else {
        raw = JSON.stringify({
          v: 1,
          savedAt: savedAt,
          session: state.session,
          library: state.library,
          drafts: state.drafts,
          pendingOps: state.pendingOps,
          conflicts: state.conflicts,
          lastSyncAt: state.lastSyncAt
        });
      }
      // 先撤掉旧标记再写正文：即使这次配额写入失败，下一次启动也不会把旧正文当成已规范保存。
      try { window.localStorage.removeItem(STORAGE_CANON_KEY); window.localStorage.removeItem(STORAGE_META_KEY); } catch (eClear) { /* ignore */ }
      window.localStorage.setItem(STORAGE_KEY, raw);
      wrote = true;
      try {
        window.localStorage.setItem(STORAGE_CANON_KEY, 'v1:' + savedAt);
        window.localStorage.setItem(STORAGE_META_KEY, JSON.stringify({
          v: 1, savedAt: savedAt, chars: raw.length,
          deviceId: String(state.session.deviceId || ''),
          secret: String(state.session.secret || ''),
          unsynced: pendingCount() > 0
        }));
      } catch (eMeta) { /* 小标记写入失败只影响下次启动的加速，原始保存仍然有效。 */ }
    } catch (e) {
      if (!state.storageWarned) {
        state.storageWarned = true;
        showToast('本机缓存空间不足；改动仍会写入自动备份，请尽快同步到电脑', 4000);
      }
    }
    if (!raw) return;
    // 只有 localStorage 真的写成功才记住指纹；配额不足时下次仍会重试落盘。
    if (fingerprint && wrote) lastPersistedFingerprint = fingerprint;
    // 自动备份与界面无关：只有书稿/草稿/队列真的变了才排一次写入，同步时间戳
    // 的变化不触发；即使 localStorage 满了，原生备份仍能保住最新正文。
    if (autoBackupTimer) autoBackupPendingRaw = raw;
    if (fingerprint && fingerprint !== autoBackupFingerprint) {
      autoBackupFingerprint = fingerprint;
      scheduleAutoBackup(raw);
    }
  }

  function persistSoon() {
    // R340: trailing debounce. Continuous typing keeps one pending save instead
    // of paying full-state serialization every 350 ms; pagehide/visibility flush.
    if (persistTimer) clearTimeout(persistTimer);
    persistTimer = setTimeout(function () { persistTimer = null; persistNow(); }, 350);
  }

  function parseStoredState(raw) {
    if (!raw) return null;
    try {
      var data = JSON.parse(raw);
      if (!data || !data.session || !data.session.deviceId || !data.session.secret) return null;
      if (!data.library || !Array.isArray(data.library.books)) return null;
      // 早期离线文件把应用内存里的 state 直接写进了 localStorage（没有 v/savedAt）。
      // 自动备份改为校验持久化信封后，继续接受这种旧信封，并交给 boot 重新写成标准格式，
      // 避免已经下载的离线手稿打开后停在配对页。
      if (data.v !== 1) {
        if (data.v !== undefined) return null;
        data = {
          v: 1,
          savedAt: Number(data.savedAt) || 0,
          session: data.session,
          library: data.library,
          drafts: data.drafts && typeof data.drafts === 'object' ? data.drafts : {},
          pendingOps: Array.isArray(data.pendingOps) ? data.pendingOps : [],
          conflicts: Array.isArray(data.conflicts) ? data.conflicts : [],
          lastSyncAt: Number(data.lastSyncAt) || 0
        };
      }
      return data;
    } catch (e) { return null; }
  }

  function readNativeAutoBackupRaw() {
    try {
      var bridge = window.NWAndroid;
      if (!bridge || typeof bridge.loadAutoBackup !== 'function') return '';
      var raw = bridge.loadAutoBackup();
      return typeof raw === 'string' && raw.length > 2 ? raw : '';
    } catch (e) { return ''; }
  }

  function autoBackupAddressText() {
    var bridge = window.NWAndroid;
    if (bridge && typeof bridge.saveAutoBackup === 'function') {
      try {
        if (typeof bridge.getAutoBackupAddress === 'function') {
          var address = bridge.getAutoBackupAddress();
          if (address) return String(address);
        }
      } catch (e) { /* use the documented Android location */ }
      return 'Download/精神空间自动备份/精神空间-自动备份.json';
    }
    return '本机浏览器存储（IndexedDB）';
  }

  function webAutoBackupAvailable() {
    return !!(window.indexedDB && typeof window.Promise === 'function');
  }

  function openWebBackupDb() {
    return new Promise(function (resolve, reject) {
      var request;
      try { request = window.indexedDB.open(WEB_BACKUP_DB, 1); } catch (e) { reject(e); return; }
      request.onupgradeneeded = function () {
        try {
          if (!request.result.objectStoreNames.contains('backups')) request.result.createObjectStore('backups');
        } catch (e2) { /* ignore */ }
      };
      request.onsuccess = function () { resolve(request.result); };
      request.onerror = function () { reject(request.error || new Error('backup-db')); };
      request.onblocked = function () { reject(new Error('backup-db-blocked')); };
    });
  }

  function writeWebAutoBackup(raw) {
    if (!webAutoBackupAvailable()) return false;
    openWebBackupDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx;
        try {
          tx = db.transaction('backups', 'readwrite');
          tx.oncomplete = function () { resolve(); };
          tx.onerror = function () { reject(tx.error || new Error('backup-write')); };
          tx.onabort = function () { reject(tx.error || new Error('backup-abort')); };
          tx.objectStore('backups').put({ raw: raw, savedAt: Date.now() }, 'latest');
        } catch (e) { reject(e); }
      }).then(function () { try { db.close(); } catch (e2) { /* ignore */ } },
        function (err) { try { db.close(); } catch (e3) { /* ignore */ } throw err; });
    }).then(function () {
      autoBackupStatus.ok = true; autoBackupStatus.error = ''; autoBackupStatus.lastAt = Date.now(); autoBackupLastAt = autoBackupStatus.lastAt;
    }).catch(function (e) {
      autoBackupStatus.ok = false; autoBackupStatus.error = String(e && e.message ? e.message : e);
    });
    return true;
  }

  function readWebAutoBackupRaw() {
    if (!webAutoBackupAvailable()) return Promise.resolve('');
    return openWebBackupDb().then(function (db) {
      return new Promise(function (resolve) {
        try {
          var tx = db.transaction('backups', 'readonly');
          var req = tx.objectStore('backups').get('latest');
          req.onsuccess = function () {
            var value = req.result;
            resolve(value && typeof value.raw === 'string' ? value.raw : '');
          };
          req.onerror = function () { resolve(''); };
        } catch (e) { resolve(''); }
      }).then(function (raw) { try { db.close(); } catch (e2) { /* ignore */ } return raw; });
    }).catch(function () { return ''; });
  }

  function clearWebAutoBackup() {
    if (!webAutoBackupAvailable()) return;
    openWebBackupDb().then(function (db) {
      return new Promise(function (resolve) {
        try {
          var tx = db.transaction('backups', 'readwrite');
          tx.oncomplete = function () { resolve(); };
          tx.onerror = function () { resolve(); };
          tx.objectStore('backups').delete('latest');
        } catch (e) { resolve(); }
      }).then(function () { try { db.close(); } catch (e2) { /* ignore */ } });
    }).catch(function () { /* ignore */ });
  }

  function writeAutoBackupNow(raw) {
    if (!raw || !state.session) return false;
    var bridge = window.NWAndroid;
    if (bridge && typeof bridge.saveAutoBackup === 'function') {
      try {
        var reply = bridge.saveAutoBackup(raw);
        var parsed = null;
        try { parsed = JSON.parse(reply || '{}'); } catch (e) { parsed = { ok: true }; }
        autoBackupStatus.mode = 'native';
        autoBackupStatus.ok = !(parsed && parsed.ok === false);
        autoBackupStatus.error = autoBackupStatus.ok ? '' : String(parsed && parsed.error ? parsed.error : '');
        autoBackupStatus.lastAt = Date.now();
        autoBackupLastAt = autoBackupStatus.lastAt;
        return autoBackupStatus.ok;
      } catch (e2) {
        autoBackupStatus.mode = 'native'; autoBackupStatus.ok = false; autoBackupStatus.error = String(e2 && e2.message ? e2.message : e2);
        return false;
      }
    }
    autoBackupStatus.mode = 'indexeddb';
    return writeWebAutoBackup(raw);
  }

  function flushAutoBackup() {
    if (autoBackupTimer) { clearTimeout(autoBackupTimer); autoBackupTimer = null; }
    var raw = autoBackupPendingRaw;
    autoBackupPendingRaw = '';
    if (!raw) return false;
    var wrote = writeAutoBackupNow(raw);
    if (!wrote) {
      // 原生写入失败（例如存储暂不可用）时保留快照并退避重试；
      // 不改指纹之外的持久化逻辑，下一次内容变化仍会刷新快照。
      autoBackupPendingRaw = raw;
      autoBackupFingerprint = '';
      autoBackupTimer = setTimeout(function () {
        autoBackupTimer = null;
        flushAutoBackup();
      }, AUTO_BACKUP_INTERVAL);
    }
    return wrote;
  }

  function scheduleAutoBackup(raw) {
    autoBackupPendingRaw = raw;
    if (autoBackupTimer) return;
    var elapsed = autoBackupLastAt ? Date.now() - autoBackupLastAt : AUTO_BACKUP_INTERVAL;
    var delay = elapsed < AUTO_BACKUP_INTERVAL ? Math.max(AUTO_BACKUP_DELAY, AUTO_BACKUP_INTERVAL - elapsed) : AUTO_BACKUP_DELAY;
    autoBackupTimer = setTimeout(function () {
      autoBackupTimer = null;
      flushAutoBackup();
    }, delay);
  }

  function clearAutoBackupStorage() {
    if (autoBackupTimer) { clearTimeout(autoBackupTimer); autoBackupTimer = null; }
    try { window.localStorage.removeItem(STORAGE_CANON_KEY); window.localStorage.removeItem(STORAGE_META_KEY); } catch (eClear) { /* ignore */ }
    autoBackupPendingRaw = '';
    autoBackupFingerprint = '';
    lastPersistedFingerprint = '';
    autoBackupLastAt = 0;
    autoBackupStatus.ok = false; autoBackupStatus.lastAt = 0; autoBackupStatus.error = '';
    var bridge = window.NWAndroid;
    if (bridge && typeof bridge.clearAutoBackup === 'function') {
      try { bridge.clearAutoBackup(); } catch (e) { /* ignore */ }
    }
    clearWebAutoBackup();
  }

  function loadLocal() {
    var local = null, localRaw = '';
    try {
      localRaw = window.localStorage.getItem(STORAGE_KEY) || '';
      lastLoadedLocalRaw = localRaw;
      local = parseStoredState(localRaw);
    } catch (e) { /* ignore */ }
    var backupRaw = readNativeAutoBackupRaw();
    var backup = parseStoredState(backupRaw);
    if (backup && (!local || (Number(backup.savedAt) || 0) > (Number(local.savedAt) || 0))) {
      autoBackupRestored = true;
      try { window.localStorage.setItem(STORAGE_KEY, backupRaw); } catch (e2) { /* quota: native backup stays authoritative */ }
      return backup;
    }
    return local;
  }

  function isLocallyCanonical(saved) {
    if (!saved) return false;
    try {
      return window.localStorage.getItem(STORAGE_CANON_KEY) === 'v1:' + (Number(saved.savedAt) || 0);
    } catch (e) { return false; }
  }

  // -------------------------------------------------------------------------
  // R317: restore any JSON backup chosen by the writer.
  // The backup is local-first. We then queue one whole-library restore so the
  // desktop returns to the same snapshot instead of silently overwriting the
  // restored phone with its newer copy. Unsynced drafts are kept and sent after
  // that restore operation, rebased onto the restored chapters.
  // -------------------------------------------------------------------------
  function readPickedBackupText(file) {
    if (file && typeof file.text === 'function') return file.text();
    return new Promise(function (resolve, reject) {
      try {
        var reader = new FileReader();
        reader.onload = function () { resolve(String(reader.result || '')); };
        reader.onerror = function () { reject(reader.error || new Error('read-backup')); };
        reader.readAsText(file);
      } catch (e) { reject(e); }
    });
  }

  function restoreDraftsFromBackup(rawDrafts, library) {
    var chapters = {};
    var books = Array.isArray(library.books) ? library.books : [];
    for (var i = 0; i < books.length; i += 1) {
      var book = books[i];
      if (!book || book.deleted || !Array.isArray(book.chapters)) continue;
      for (var j = 0; j < book.chapters.length; j += 1) {
        var chapter = book.chapters[j];
        if (chapter && chapter.id) chapters[String(chapter.id)] = { book: book, chapter: chapter };
      }
    }
    var restored = {};
    var keys = rawDrafts && typeof rawDrafts === 'object' ? Object.keys(rawDrafts) : [];
    for (var k = 0; k < keys.length; k += 1) {
      var d = rawDrafts[keys[k]];
      if (!d || typeof d !== 'object' || typeof d.content !== 'string' || d.dirty === false) continue;
      var chapterId = String(d.chapterId || keys[k]);
      var target = chapters[chapterId];
      if (!target) continue;
      restored[chapterId] = {
        bookId: target.book.id,
        chapterId: chapterId,
        bookTitle: target.book.title,
        chapterTitle: target.chapter.title,
        content: d.content,
        baseHash: hashText(target.chapter.content || ''),
        dirty: true,
        savedAt: Number(d.savedAt) || Date.now(),
        opId: newOpId()
      };
    }
    return restored;
  }

  function importAutoBackupRaw(raw) {
    var data = parseStoredState(raw);
    if (!data || !data.session || !data.library || !Array.isArray(data.library.books)) {
      showToast('这份文件不是有效的精神空间备份', 3600);
      return false;
    }
    if (state.syncing && syncInFlight) {
      syncInFlight.then(function () { importAutoBackupRaw(raw); });
      return true;
    }
    var restoredLibrary = normalizeLibrary(data.library);
    var restoredDrafts = restoreDraftsFromBackup(data.drafts, restoredLibrary);
    var sessionSource = state.session || data.session;
    var nextSession;
    try { nextSession = JSON.parse(JSON.stringify(sessionSource)); } catch (e) { nextSession = null; }
    if (!nextSession || !nextSession.deviceId || !nextSession.secret) {
      showToast('备份里没有可用的配对信息', 3600);
      return false;
    }
    nextSession.rev = '';
    state.session = nextSession;
    state.token = '';
    state.library = restoredLibrary;
    state.drafts = restoredDrafts;
    state.pendingOps = [{
      opId: newOpId(),
      type: 'restoreBackup',
      library: JSON.parse(JSON.stringify(restoredLibrary))
    }];
    state.conflicts = [];
    state.lastSyncAt = Number(data.lastSyncAt) || 0;
    state.view = 'shelf';
    state.bookId = null;
    state.chapterId = null;
    state.sheetOpen = false;
    state.modal = null;
    state.syncError = '';
    state.authLost = false;
    state.blockSync = false;
    state.needFreshPull = false;
    state.syncAgain = true;
    state.retargetPending = false;
    resetUndoHistory();
    collapseHistoryToRoot();
    renderOverlays();
    render();
    resetViewScroll();
    persistNow();
    flushAutoBackup();
    requestSyncSoon(120);
    showToast('已从备份恢复，正在同步到电脑', 3600);
    return true;
  }

  function handleAutoBackupPick(raw, error) {
    autoBackupPickInFlight = false;
    if (error) { showToast(String(error), 3600); return; }
    if (raw === null || raw === undefined || raw === '') return;
    importAutoBackupRaw(String(raw));
  }

  window.__nwAutoBackupPicked = function (raw, error) {
    handleAutoBackupPick(raw, error);
  };

  function openAutoBackupPicker() {
    var bridge = window.NWAndroid;
    if (bridge && typeof bridge.pickAutoBackup === 'function') {
      if (autoBackupPickInFlight) return;
      autoBackupPickInFlight = true;
      try { bridge.pickAutoBackup(); } catch (e) {
        autoBackupPickInFlight = false;
        showToast('无法打开文件选择器', 3200);
      }
      return;
    }
    var input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json,text/plain';
    input.setAttribute('aria-hidden', 'true');
    input.style.position = 'fixed';
    input.style.left = '-9999px';
    input.style.top = '0';
    input.style.opacity = '0';
    function cleanup() { try { input.remove(); } catch (e) { /* ignore */ } }
    input.addEventListener('change', function () {
      var file = input.files && input.files[0];
      if (!file) { cleanup(); return; }
      readPickedBackupText(file).then(function (text) {
        cleanup();
        handleAutoBackupPick(text, '');
      }, function () {
        cleanup();
        showToast('读取备份文件失败', 3400);
      });
    });
    (document.body || document.documentElement).appendChild(input);
    input.click();
  }

  // -------------------------------------------------------------------------
  // toast / overlays
  // -------------------------------------------------------------------------

  function showToast(message, duration) {
    var el = document.getElementById('toast');
    if (!el) return;
    el.textContent = String(message || '');
    el.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, duration || 2600);
  }

  function closeSheet() { state.sheetOpen = false; renderOverlays(); }
  function closeModal() {
    if (organizeInputTimer) { clearTimeout(organizeInputTimer); organizeInputTimer = null; }
    if (state.modal && state.modal.type === 'organize' && state.modal.confirm) {
      state.modal.confirm = null;
      renderOverlays();
      return;
    }
    state.modal = null;
    renderOverlays();
  }

  // -------------------------------------------------------------------------
  // R307：删除书 / 章 / 单篇完稿
  // 手机上先明确确认，再乐观更新并把删除操作排进同步队列；离线时也不会丢。
  // -------------------------------------------------------------------------
  function dropPendingOps(predicate) {
    var kept = [];
    var ops = Array.isArray(state.pendingOps) ? state.pendingOps : [];
    for (var i = 0; i < ops.length; i += 1) {
      var op = ops[i];
      if (op && predicate(op)) continue;
      kept.push(op);
    }
    state.pendingOps = kept;
  }

  function openDeleteDialog(kind, bookId, chapterId, versionId) {
    var book = findBook(bookId);
    if (!book) {
      showToast('这本书已经不在书架上了');
      syncNow('manual');
      return false;
    }
    var targetChapterId = String(chapterId || '');
    var targetVersionId = String(versionId || '');
    if (kind === 'chapter' && !findChapterInBook(book, targetChapterId)) {
      showToast('这一章已经不在书架上了');
      syncNow('manual');
      return false;
    }
    if (kind === 'version') {
      var version = findVersionForBook(book, targetVersionId);
      if (!version) {
        showToast('这一版已经不在手机里了，正在刷新完稿');
        syncNow('manual');
        return false;
      }
      targetChapterId = String(version.chapterId);
    }
    var returnModal = state.modal && state.modal.type !== 'confirmDelete' ? state.modal : null;
    state.sheetOpen = false;
    state.modal = {
      type: 'confirmDelete',
      targetKind: kind,
      bookId: String(book.id),
      chapterId: targetChapterId,
      versionId: targetVersionId,
      returnModal: returnModal,
      focusId: 'deleteDialogCancel'
    };
    renderOverlays();
    return true;
  }

  function cancelDeleteDialog() {
    var current = state.modal;
    if (!current || current.type !== 'confirmDelete') return;
    state.modal = current.returnModal || null;
    renderOverlays();
  }

  function removeDraftsFor(bookId, chapterIds) {
    Object.keys(state.drafts || {}).forEach(function (key) {
      var d = state.drafts[key];
      if (!d) { delete state.drafts[key]; return; }
      var dBook = String(d.bookId || '');
      var dChapter = String(d.chapterId || key);
      if (dBook === String(bookId) && (!chapterIds || chapterIds[dChapter])) delete state.drafts[key];
    });
  }

  function performDeleteBook(modal) {
    var book = findBook(modal.bookId);
    if (!book) { state.modal = null; state.view = 'shelf'; state.bookId = null; state.chapterId = null; collapseHistoryToRoot(); renderOverlays(); render(); return; }
    var bookId = String(book.id);
    var title = book.title;
    var chapterIds = {};
    for (var i = 0; i < book.chapters.length; i += 1) {
      chapterIds[String(book.chapters[i].id)] = true;
      resetUndoHistory(book.chapters[i].id);
    }
    removeDraftsFor(bookId, null);
    state.library.versions = (state.library.versions || []).filter(function (v) {
      return !v || !chapterIds[String(v.chapterId)];
    });
    dropPendingOps(function (op) { return String(op.bookId || '') === bookId; });
    var now = Date.now();
    book.chapters = [];
    book.deleted = true;
    book.updatedAt = now;
    state.pendingOps.push({ opId: newOpId(), type: 'deleteBook', bookId: bookId });
    state.modal = null;
    state.sheetOpen = false;
    state.view = 'shelf';
    state.bookId = null;
    state.chapterId = null;
    collapseHistoryToRoot();
    renderOverlays();
    render();
    resetViewScroll();
    persistNow();
    requestSyncSoon(120);
    updateTopStatus();
    showToast('已删除《' + title + '》' + (window.__NW_OFFLINE__ || state.syncError ? '，会自动同步到电脑' : ''), 2800);
  }

  function performDeleteChapter(modal) {
    var book = findBook(modal.bookId);
    var chapterId = String(modal.chapterId || '');
    var index = book ? findChapterIndex(book, chapterId) : -1;
    if (!book || index < 0) { syncNow('manual'); return; }
    var chapter = book.chapters[index];
    var title = chapter.title || '未命名章节';
    var ids = {};
    ids[chapterId] = true;
    book.chapters.splice(index, 1);
    state.library.versions = (state.library.versions || []).filter(function (v) {
      return !v || !(String(v.chapterId) === chapterId);
    });
    removeDraftsFor(book.id, ids);
    resetUndoHistory(chapterId);
    dropPendingOps(function (op) {
      if (String(op.bookId || '') !== String(book.id)) return false;
      if (String(op.chapterId || '') === chapterId) return true;
      return op.type === 'setFinalVersion' && String(op.previousVersionId || '') === chapterId;
    });
    var now = Date.now();
    book.updatedAt = now;
    state.pendingOps.push({ opId: newOpId(), type: 'deleteChapter', bookId: book.id, chapterId: chapterId });
    var fromEditor = state.view === 'editor' && String(state.chapterId || '') === chapterId;
    if (fromEditor) {
      state.view = 'book';
      state.chapterId = null;
      replaceCurrentViewHistory();
    }
    state.modal = null;
    state.sheetOpen = false;
    render();
    renderOverlays();
    persistNow();
    requestSyncSoon(120);
    updateTopStatus();
    showToast('已删除「' + title + '」' + (window.__NW_OFFLINE__ || state.syncError ? '，会自动同步到电脑' : ''), 2800);
  }

  function performDeleteVersion(modal) {
    var book = findBook(modal.bookId);
    var versionId = String(modal.versionId || '');
    var version = book ? findVersionForBook(book, versionId) : null;
    if (!book || !version) { syncNow('manual'); return; }
    var chapter = findChapterInBook(book, version.chapterId);
    var wasPin = isPrintCopy(chapter, version);
    state.library.versions = (state.library.versions || []).filter(function (v) {
      return !v || String(v.id) !== versionId;
    });
    if (wasPin && chapter) {
      delete chapter.finalVersionId;
      delete chapter.finalVersionAt;
    }
    dropPendingOps(function (op) {
      if (String(op.bookId || '') !== String(book.id)) return false;
      if (op.type === 'saveFinal' || op.type === 'deleteVersion') return String(op.versionId || '') === versionId;
      if (op.type === 'setFinalVersion') {
        return String(op.versionId || '') === versionId ||
          (String(op.versionId || '') === '' && String(op.previousVersionId || '') === versionId);
      }
      return false;
    });
    var now = Date.now();
    book.updatedAt = now;
    state.pendingOps.push({ opId: newOpId(), type: 'deleteVersion', bookId: book.id, chapterId: String(version.chapterId), versionId: versionId });
    state.modal = { type: 'versions', bookId: book.id };
    renderOverlays();
    persistNow();
    requestSyncSoon(120);
    updateTopStatus();
    showToast('已删除这份完稿' + (wasPin ? '，并取消付印标记' : '') + (window.__NW_OFFLINE__ || state.syncError ? '，会自动同步到电脑' : ''), 3000);
  }

  function confirmDeleteDialog() {
    var current = state.modal;
    if (!current || current.type !== 'confirmDelete') return;
    if (current.targetKind === 'book') performDeleteBook(current);
    else if (current.targetKind === 'chapter') performDeleteChapter(current);
    else if (current.targetKind === 'version') performDeleteVersion(current);
  }

  function renderOverlays() {
    var root = document.getElementById('modalRoot');
    if (!root) return;
    syncOverlayHistory();
    // R315: only the first open gets an entrance animation. Re-rendering the
    // same sheet (delete an address, toggle a tab, sync status) must not make
    // the whole card blink. Individual rows can still animate inside it.
    var hadOverlay = !!root.querySelector('.sheet-overlay, .modal-overlay');
    var html = '';
    if (state.sheetOpen && state.session) html += renderSheetHTML();
    if (state.modal) html += renderModalHTML();
    root.innerHTML = html;
    if (hadOverlay) {
      var overlays = root.querySelectorAll('.sheet-overlay, .modal-overlay');
      for (var oi = 0; oi < overlays.length; oi += 1) overlays[oi].classList.add('is-settled');
    }
    if (state.modal && state.modal.focusId) {
      var focusId = state.modal.focusId;
      var select = !!state.modal.selectAll;
      setTimeout(function () {
        var el = document.getElementById(focusId);
        if (el) { try { el.focus(); if (select && el.select) el.select(); } catch (e) { /* ignore */ } }
      }, 80);
    }
  }

  function renderSheetHTML() {
    var s = state.session;
    var status = computeStatus();
    var pending = pendingCount();
    var offline = !!window.__NW_OFFLINE__;
    var canEditAddr = offline && typeof window.__NW_OFFLINE__.setApiBase === 'function';
    var currentBase = offline ? String(window.__NW_OFFLINE__.apiBase || '') : '';
    var savedApis = [];
    if (offline && typeof window.__NW_OFFLINE__.getApiBases === 'function') {
      savedApis = window.__NW_OFFLINE__.getApiBases();
    } else if (currentBase) {
      savedApis = [currentBase];
    }
    var addrItems = savedApis.map(function (base) {
      var isActive = base === currentBase;
      var label = String(base).replace(/^https?:\/\//, '');
      return '<div class="addr-item' + (isActive ? ' is-active' : '') + '">' +
        '<button type="button" class="addr-pick" data-action="offline-use-addr" data-addr="' + esc(base) + '" aria-pressed="' + (isActive ? 'true' : 'false') + '">' +
          '<span class="addr-dot" aria-hidden="true"></span>' +
          '<span class="addr-text">' + esc(label) + '</span>' +
        '</button>' +
        (savedApis.length > 1
          ? '<button type="button" class="addr-del" data-action="offline-remove-addr" data-addr="' + esc(base) + '" aria-label="删除地址 ' + esc(label) + '">×</button>'
          : '') +
      '</div>';
    }).join('');
    var addrForm = canEditAddr
      ? '<form class="offline-addr" id="offlineAddrForm" autocomplete="off" novalidate>' +
          '<div class="addr-list" id="offlineAddrList" role="group" aria-label="已保存的同步地址">' + addrItems + '</div>' +
          '<label class="sheet-field-label" for="offlineAddrInput">电脑地址</label>' +
          '<input class="input" id="offlineAddrInput" name="addr" type="text" inputmode="url" autocapitalize="off" spellcheck="false" aria-label="电脑同步地址">' +
          '<div class="sheet-action-row"><button type="submit" class="menu-action sheet-addr-submit">连接</button></div>' +
        '</form>'
      : '';
    var downloadBtn = offline ? '' : '<div class="sheet-action-row"><button type="button" class="menu-action offline-download-btn" data-action="offline-download">' + (state.exporting ? '正在准备…' : '下载离线版') + '</button></div>';
    var statusLine = esc(status.text) +
      (s.hostName ? '<span class="sheet-status-sep" aria-hidden="true"> · </span>' + esc(s.hostName) : '');
    var sheetActions = downloadBtn ? '<div class="sheet-actions">' + downloadBtn + '</div>' : '';
    var backupInfo =
      '<div class="sheet-backup-group">' +
        '<div class="sheet-action-row"><button type="button" class="menu-action sheet-restore-btn" data-action="import-auto-backup">恢复书籍</button></div>' +
        '<div class="sheet-backup" id="autoBackupAddress">' +
          '<span class="sheet-backup-label">自动备份</span>' +
          '<span class="sheet-backup-path">' + esc(autoBackupAddressText()) + '</span>' +
        '</div>' +
      '</div>';
    return '' +
      '<div class="sheet-overlay" data-overlay="sheet">' +
        '<div class="sheet menu-page" role="dialog" aria-modal="true" aria-labelledby="sheetTitle">' +
          '<div class="menu-page-head sheet-head">' +
            '<div class="menu-page-head-text">' +
              '<h2 class="menu-page-title sheet-title" id="sheetTitle">连接与同步</h2>' +
            '</div>' +
            '<button type="button" class="menu-close sheet-close" data-action="close-sheet" aria-label="关闭连接与同步菜单">' + ICON.close + '</button>' +
          '</div>' +
          '<p class="sheet-status ' + status.cls + '">' + statusLine + '</p>' +
          addrForm +
          backupInfo +
          sheetActions +
        '</div>' +
      '</div>';
  }

  // 章节排序列表单独成函数：首次打开、以及每挪一步后的局部刷新共用同一份标记，
  // 挪动时只重画这一个列表，不再整页重建浮层/书架，手指和读屏焦点都能留在原处。
  function renderChapterOrderRows(book) {
    var rows = '';
    var chapters = book && Array.isArray(book.chapters) ? book.chapters : [];
    for (var oi = 0; oi < chapters.length; oi += 1) {
      var orderChapter = chapters[oi];
      var orderTitle = orderChapter.title || '未命名章节';
      rows += '' +
        '<div class="organize-order-row">' +
          '<span class="organize-order-title">' + esc(orderTitle) + '</span>' +
          '<span class="organize-order-tools">' +
            '<button type="button" class="organize-move-btn" data-action="move-chapter" data-book="' + esc(book.id) + '" data-chapter="' + esc(orderChapter.id) + '" data-dir="-1" aria-label="上移《' + esc(orderTitle) + '》" title="上移"' + (oi === 0 ? ' disabled' : '') + '>↑</button>' +
            '<button type="button" class="organize-move-btn" data-action="move-chapter" data-book="' + esc(book.id) + '" data-chapter="' + esc(orderChapter.id) + '" data-dir="1" aria-label="下移《' + esc(orderTitle) + '》" title="下移"' + (oi === chapters.length - 1 ? ' disabled' : '') + '>↓</button>' +
          '</span>' +
        '</div>';
    }
    return rows;
  }

  function renderModalHTML() {
    var modal = state.modal;
    if (!modal) return '';
    if (modal.type === 'fontPicker') {
      return '' +
        '<div class="modal-overlay book-menu-overlay flat-dialog-overlay font-picker-overlay" data-overlay="modal">' +
          '<div class="modal-card flat-dialog-card font-picker-card" role="dialog" aria-modal="true" aria-labelledby="fontPickerTitle">' +
            '<div class="flat-dialog-head">' +
              '<h2 class="flat-dialog-title" id="fontPickerTitle">正文字体</h2>' +
              '<button type="button" class="book-menu-close" data-action="modal-close" aria-label="关闭字体选择">' + ICON.close + '</button>' +
            '</div>' +
            '<div class="font-picker-list" role="listbox" aria-label="正文字体">' + fontPickerItemsHtml() + '</div>' +
          '</div>' +
        '</div>';
    }
    if (modal.type === 'bookMenu') {
      var menuBook = findBook(modal.bookId);
      if (!menuBook) return '';
      var menuFinalCount = versionsForBook(menuBook).length;
      return '' +
        '<div class="modal-overlay book-menu-overlay" data-overlay="modal">' +
          '<div class="modal-card book-menu-card" role="dialog" aria-modal="true" aria-labelledby="bookMenuTitle">' +
            '<div class="book-menu-head">' +
              '<h2 class="book-menu-title" id="bookMenuTitle">《' + esc(menuBook.title) + '》</h2>' +
              '<button type="button" class="book-menu-close" data-action="modal-close" aria-label="关闭本书操作">' + ICON.close + '</button>' +
            '</div>' +
            '<div class="book-menu-list">' +
              '<button type="button" class="book-menu-item" data-action="open-export" data-book="' + esc(menuBook.id) + '"><span class="book-menu-label">导出整本</span><span class="book-menu-note">Word · TXT</span></button>' +
              '<button type="button" class="book-menu-item" data-action="open-versions" data-book="' + esc(menuBook.id) + '"><span class="book-menu-label">完稿</span><span class="book-menu-note">' + menuFinalCount + ' 篇</span></button>' +
              '<button type="button" class="book-menu-item" data-action="open-find-replace" data-book="' + esc(menuBook.id) + '"><span class="book-menu-label">查找替换</span></button>' +
              '<button type="button" class="book-menu-item" data-action="open-chapter-order" data-book="' + esc(menuBook.id) + '"><span class="book-menu-label">章节排序</span></button>' +
            '</div>' +
          '</div>' +
        '</div>';
    }
    if (modal.type === 'versions') {
      var vBook = findBook(modal.bookId);
      if (!vBook) return '';
      var list = versionsForBook(vBook);
      var detail = modal.versionId ? findVersionForBook(vBook, modal.versionId) : null;
      if (detail) {
        var dTag = versionTag(detail);
        var dChapter = findChapterInBook(vBook, detail.chapterId);
        var dPinned = isPrintCopy(dChapter, detail);
        var dNote = detail.note ? '<p class="versions-note">' + esc(detail.note) + '</p>' : '';
        var dBody = String(detail.content == null ? '' : detail.content);
        var dDelete = '<button type="button" class="flat-text-btn versions-delete-btn is-danger" data-action="ask-delete-version" data-book="' + esc(vBook.id) + '" data-version="' + esc(detail.id) + '" aria-label="删除这份完稿">删除</button>';
        var dFoot = dPinned
          ? '<div class="versions-foot"><span class="versions-pin-note">当前付印稿</span><span class="versions-foot-actions"><button type="button" class="flat-text-btn versions-pin-btn" data-action="pin-version" data-book="' + esc(vBook.id) + '" data-version="' + esc(detail.id) + '" data-pin="0" aria-label="取消这一稿的付印标记">取消付印标记</button>' + dDelete + '</span></div>'
          : '<div class="versions-foot"><button type="button" class="flat-text-btn is-primary versions-pin-btn" data-action="pin-version" data-book="' + esc(vBook.id) + '" data-version="' + esc(detail.id) + '" data-pin="1" aria-label="把这一稿定为付印稿">定为付印稿</button>' + dDelete + '</div>';
        return '' +
          '<div class="modal-overlay" data-overlay="modal">' +
            '<div class="modal-card versions-card" role="dialog" aria-modal="true" aria-labelledby="versionsTitle">' +
              '<div class="versions-head">' +
                '<button type="button" class="icon-btn versions-back" data-action="versions-list" aria-label="返回完稿列表">' + ICON.back + '</button>' +
                '<div class="versions-head-text">' +
                  '<h2 class="versions-title" id="versionsTitle">' + esc(versionChapterTitle(vBook, detail)) + '</h2>' +
                  '<p class="versions-sub">' + esc(formatVersionTime(detail.createdAt)) + ' · ' + (Number(detail.words) || 0).toLocaleString('zh-CN') + ' 字' + (dTag ? ' · ' + esc(dTag) : '') + '</p>' +
                '</div>' +
                '<button type="button" class="icon-btn versions-close" data-action="modal-close" aria-label="关闭完稿">' + ICON.close + '</button>' +
              '</div>' +
              '<div class="versions-body versions-read" tabindex="0" role="region" aria-label="完稿正文">' +
                dNote +
                (dBody.trim()
                  ? '<div class="versions-read-body">' + esc(dBody) + '</div>'
                  : '<div class="versions-empty"><p class="versions-empty-note">这一版没有正文。</p></div>') +
              '</div>' +
              dFoot +
            '</div>' +
          '</div>';
      }
      var items = '';
      for (var vi = 0; vi < list.length; vi += 1) {
        var item = list[vi];
        var itTag = versionTag(item);
        var itChapter = findChapterInBook(vBook, item.chapterId);
        var itPinned = isPrintCopy(itChapter, item);
        items += '' +
          '<button type="button" class="versions-item" data-action="open-version" data-version="' + esc(item.id) + '">' +
            '<span class="versions-item-main">' +
              '<span class="versions-item-title">' + esc(versionChapterTitle(vBook, item)) + (itTag ? '<span class="version-tag">' + esc(itTag) + '</span>' : '') + (itPinned ? '<span class="version-tag is-print">付印稿</span>' : '') + '</span>' +
              '<span class="versions-item-meta">' + esc(formatVersionTime(item.createdAt)) + ' · ' + (Number(item.words) || 0).toLocaleString('zh-CN') + ' 字</span>' +
            '</span>' +
            '<span class="versions-item-arrow" aria-hidden="true">' + ICON.chevron + '</span>' +
          '</button>';
      }
      var listBody = list.length
        ? '<div class="versions-list">' + items + '</div>'
        : '<div class="versions-empty"><p class="versions-empty-title">还没有完稿</p><p class="versions-empty-note">在编辑页点「完稿」，或在电脑上保存完稿后，会出现在这里。</p></div>';
      return '' +
        '<div class="modal-overlay" data-overlay="modal">' +
          '<div class="modal-card versions-card" role="dialog" aria-modal="true" aria-labelledby="versionsTitle">' +
            '<div class="versions-head">' +
              '<div class="versions-head-text">' +
                '<h2 class="versions-title" id="versionsTitle">完稿</h2>' +
                '<p class="versions-sub">《' + esc(vBook.title) + '》 · 共 ' + list.length + ' 稿</p>' +
              '</div>' +
              '<button type="button" class="icon-btn versions-close" data-action="modal-close" aria-label="关闭完稿">' + ICON.close + '</button>' +
            '</div>' +
            '<div class="versions-body" tabindex="0" role="region" aria-label="完稿列表">' + listBody + '</div>' +
          '</div>' +
        '</div>';
    }
    if (modal.type === 'confirmDelete') {
      var deleteKind = String(modal.targetKind || '');
      var deleteBook = findBook(modal.bookId);
      if (!deleteBook) return '';
      var deleteTitle = '删除';
      var deleteDesc = '';
      var deleteButtonLabel = '删除';
      if (deleteKind === 'book') {
        deleteTitle = '删除这本书？';
        deleteDesc = '《' + esc(deleteBook.title) + '》里的全部章节和完稿会一起从手机和电脑上删除，无法恢复。';
      } else if (deleteKind === 'chapter') {
        var deleteChapter = findChapterInBook(deleteBook, modal.chapterId);
        if (!deleteChapter) return '';
        deleteTitle = '删除这一章？';
        deleteDesc = '「' + esc(deleteChapter.title || '未命名章节') + '」和它的全部完稿会从手机和电脑上删除，无法恢复。';
      } else if (deleteKind === 'version') {
        var deleteVersion = findVersionForBook(deleteBook, modal.versionId);
        if (!deleteVersion) return '';
        var deleteVersionChapter = findChapterInBook(deleteBook, deleteVersion.chapterId);
        deleteTitle = '删除这份完稿？';
        deleteDesc = '《' + esc(deleteBook.title) + '》' + (deleteVersionChapter ? ' · ' + esc(deleteVersionChapter.title || '未命名章节') : '') + ' 的这份完稿会从手机和电脑上删除，无法恢复。';
        if (isPrintCopy(deleteVersionChapter, deleteVersion)) deleteDesc += '这一稿目前是付印稿，删除后这一章会取消付印标记。';
      } else {
        return '';
      }
      return '' +
        '<div class="modal-overlay book-menu-overlay flat-dialog-overlay" data-overlay="modal">' +
          '<div class="modal-card book-menu-card flat-dialog-card delete-dialog-card" role="alertdialog" aria-modal="true" aria-labelledby="deleteDialogTitle" aria-describedby="deleteDialogDesc">' +
            '<div class="flat-dialog-head">' +
              '<h2 class="flat-dialog-title" id="deleteDialogTitle">' + esc(deleteTitle) + '</h2>' +
              '<button type="button" class="book-menu-close" data-action="cancel-delete" aria-label="关闭删除确认">' + ICON.close + '</button>' +
            '</div>' +
            '<p class="flat-dialog-desc is-long delete-dialog-desc" id="deleteDialogDesc">' + esc(deleteDesc) + '</p>' +
            '<div class="flat-dialog-actions">' +
              '<button type="button" class="flat-text-btn" id="deleteDialogCancel" data-action="cancel-delete">取消</button>' +
              '<button type="button" class="flat-text-btn is-danger delete-confirm-btn" data-action="confirm-delete">' + esc(deleteButtonLabel) + '</button>' +
            '</div>' +
          '</div>' +
        '</div>';
    }
    if (modal.type === 'exportBook') {
      var exportBook = findBook(modal.bookId);
      if (!exportBook) return '';
      var exportPrintCount = 0;
      for (var ep = 0; ep < exportBook.chapters.length; ep += 1) {
        if (printCopyForChapter(exportBook.chapters[ep])) exportPrintCount += 1;
      }
      var exportPolicy;
      if (exportPrintCount === exportBook.chapters.length && exportPrintCount > 0) {
        exportPolicy = '全书 ' + exportPrintCount + ' 章都已定付印稿，会按各章选定的付印稿导出（未保存的草稿不包含在内）。';
      } else if (exportPrintCount > 0) {
        exportPolicy = '其中 ' + exportPrintCount + ' 章已定付印稿，会按付印稿导出；其余章节用当前正文（包括还没同步到电脑的改动）。';
      } else {
        exportPolicy = '各章尚未定付印稿，会按当前正文导出（包括还没同步到电脑的改动）。';
      }
      return '' +
        '<div class="modal-overlay book-menu-overlay flat-dialog-overlay" data-overlay="modal">' +
          '<div class="modal-card book-menu-card flat-dialog-card" role="dialog" aria-modal="true" aria-labelledby="exportBookTitle">' +
            '<div class="flat-dialog-head">' +
              '<h2 class="flat-dialog-title" id="exportBookTitle">导出整本</h2>' +
              '<button type="button" class="book-menu-close" data-action="modal-close" aria-label="关闭导出整本">' + ICON.close + '</button>' +
            '</div>' +
            '<p class="flat-dialog-sub">《' + esc(exportBook.title) + '》 · 共 ' + exportBook.chapters.length + ' 章</p>' +
            '<p class="flat-dialog-desc">' + exportPolicy + '整理成一份文件，保存到手机的「下载」或本应用目录。</p>' +
            '<div class="export-options flat-options">' +
              '<button type="button" class="export-option flat-option" data-action="export-format" data-book="' + esc(exportBook.id) + '" data-format="docx">' +
                '<span class="export-option-name">Word 文档</span><span class="export-option-note">.docx · 保留章节与排版，适合打印、投稿</span>' +
              '</button>' +
              '<button type="button" class="export-option flat-option" data-action="export-format" data-book="' + esc(exportBook.id) + '" data-format="txt">' +
                '<span class="export-option-name">TXT 文本</span><span class="export-option-note">.txt · 纯文字，便于复制和分享</span>' +
              '</button>' +
            '</div>' +
            '<div class="flat-dialog-actions"><button type="button" class="flat-text-btn" data-action="modal-close">取消</button></div>' +
          '</div>' +
        '</div>';
    }
    if (modal.type === 'organize' && modal.confirm) {
      var confirmPlan = modal.confirm;
      var confirmQuery = String(confirmPlan.query || '');
      var confirmReplacement = String(confirmPlan.replacement == null ? '' : confirmPlan.replacement);
      if (confirmQuery.length > 40) confirmQuery = confirmQuery.slice(0, 40) + '…';
      if (confirmReplacement.length > 40) confirmReplacement = confirmReplacement.slice(0, 40) + '…';
      var confirmScopeText = confirmPlan.scope === 'chapter'
        ? '<strong>《' + esc(confirmPlan.chapterTitle) + '》</strong><span>' + confirmPlan.count + ' 处</span>'
        : '<strong>全书</strong><span>' + confirmPlan.chapters + ' 章 · ' + confirmPlan.count + ' 处</span>';
      var confirmActionText = confirmPlan.scope === 'chapter' ? '替换本章' : '全部替换';
      return '' +
        '<div class="modal-overlay book-menu-overlay flat-dialog-overlay" data-overlay="modal">' +
          '<div class="modal-card book-menu-card flat-dialog-card organize-confirm-card" role="alertdialog" aria-modal="true" aria-labelledby="organizeConfirmTitle" aria-describedby="organizeConfirmDesc">' +
            '<div class="flat-dialog-head">' +
              '<h2 class="flat-dialog-title" id="organizeConfirmTitle">' + confirmActionText + '</h2>' +
              '<button type="button" class="book-menu-close" data-action="modal-close" aria-label="取消替换">' + ICON.close + '</button>' +
            '</div>' +
            '<p class="organize-confirm-meta" id="organizeConfirmDesc">' + confirmScopeText + '</p>' +
            '<p class="organize-confirm-pair">「' + esc(confirmQuery) + '」<span aria-hidden="true"> → </span>' +
              (confirmReplacement ? '「' + esc(confirmReplacement) + '」' : '空（删除）') + '</p>' +
            '<div class="flat-dialog-actions">' +
              '<button type="button" class="flat-text-btn" data-action="organize-confirm-cancel">取消</button>' +
              '<button type="button" class="flat-text-btn is-primary" id="organizeConfirmBtn" data-action="organize-confirm-replace">' + confirmActionText + '</button>' +
            '</div>' +
          '</div>' +
        '</div>';
    }
    if (modal.type === 'organize') {
      var organizeBook = findBook(modal.bookId);
      if (!organizeBook) return '';
      var organizeTab = modal.tab === 'order' ? 'order' : 'find';
      var organizeTitleText = organizeTab === 'order' ? '章节排序' : '查找替换';
      var organizeQuery = String(modal.query || '');
      var organizeReplace = String(modal.replace == null ? '' : modal.replace);
      var organizeBody = '';
      if (organizeTab === 'find') {
        var organizeView = organizeResultsView(organizeBook);
        var canReplace = organizeView.total > 0 && organizeQuery !== organizeReplace;
        var organizeReplaceText = organizeView.expandedGroup ? '替换本章' : '全部替换';
        organizeBody = '' +
          '<div class="organize-fields">' +
            '<label class="organize-field"><span class="organize-field-label">查找</span>' +
              '<input class="organize-input" id="bookFindInput" type="search" value="' + esc(organizeQuery) + '" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search">' +
            '</label>' +
            '<label class="organize-field"><span class="organize-field-label">替换为</span>' +
              '<input class="organize-input" id="bookReplaceInput" type="text" value="' + esc(organizeReplace) + '" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done">' +
            '</label>' +
          '</div>' +
          '<div class="organize-results" id="organizeResults" aria-live="polite">' + organizeView.html + '</div>' +
          '<div class="flat-dialog-actions organize-actions">' +
            '<button type="button" class="flat-text-btn" data-action="modal-close">关闭</button>' +
            '<button type="button" class="flat-text-btn organize-replace-btn" id="organizeReplaceBtn" data-action="organize-replace-all"' + (canReplace ? '' : ' disabled') + '>' + organizeReplaceText + '</button>' +
          '</div>';
      } else {
        var orderRows = renderChapterOrderRows(organizeBook);
        organizeBody = '' +
          '<div class="organize-order-list" role="list">' + orderRows + '</div>' +
          '<div class="flat-dialog-actions organize-actions">' +
            '<button type="button" class="flat-text-btn" data-action="modal-close">完成</button>' +
          '</div>';
      }
      return '' +
        '<div class="modal-overlay book-menu-overlay flat-dialog-overlay" data-overlay="modal">' +
          '<div class="modal-card book-menu-card flat-dialog-card organize-card" role="dialog" aria-modal="true" aria-labelledby="organizeTitle">' +
            '<div class="flat-dialog-head">' +
              '<h2 class="flat-dialog-title" id="organizeTitle">' + organizeTitleText + '</h2>' +
              '<button type="button" class="book-menu-close" data-action="modal-close" aria-label="关闭' + organizeTitleText + '">' + ICON.close + '</button>' +
            '</div>' +
            '<p class="flat-dialog-sub organize-book">《' + esc(organizeBook.title) + '》 · ' + organizeBook.chapters.length + ' 章</p>' +
            '<div class="organize-pane" id="organizePane" role="region" aria-label="' + organizeTitleText + '">' + organizeBody + '</div>' +
          '</div>' +
        '</div>';
    }
    if (modal.type === 'newBook') {
      return '' +
        '<div class="modal-overlay book-menu-overlay flat-dialog-overlay" data-overlay="modal">' +
          '<form class="modal-card book-menu-card flat-dialog-card" id="newBookForm" autocomplete="off" role="dialog" aria-modal="true" aria-labelledby="newBookTitleHeading">' +
            '<div class="flat-dialog-head">' +
              '<h2 class="flat-dialog-title" id="newBookTitleHeading">新建一本书</h2>' +
              '<button type="button" class="book-menu-close" data-action="modal-close" aria-label="关闭新建书籍">' + ICON.close + '</button>' +
            '</div>' +
            '<label class="flat-field-label" for="newBookTitle">书名</label>' +
            '<input class="flat-input" id="newBookTitle" name="title" maxlength="200" required>' +
            '<div class="flat-dialog-actions">' +
              '<button type="button" class="flat-text-btn" data-action="modal-close">取消</button>' +
              '<button type="submit" class="flat-text-btn is-primary">创建</button>' +
            '</div>' +
          '</form>' +
        '</div>';
    }
        if (modal.type === 'repair') {
      return '' +
        '<div class="modal-overlay book-menu-overlay flat-dialog-overlay" data-overlay="modal">' +
          '<div class="modal-card book-menu-card flat-dialog-card" role="dialog" aria-modal="true" aria-labelledby="repairTitle">' +
            '<div class="flat-dialog-head">' +
              '<h2 class="flat-dialog-title" id="repairTitle">换一台设备或重新配对</h2>' +
              '<button type="button" class="book-menu-close" data-action="modal-close" aria-label="关闭重新配对说明">' + ICON.close + '</button>' +
            '</div>' +
            '<p class="flat-dialog-desc is-long">在电脑上打开精神空间的「设置 → 手机」，点「生成手机配对码」（或「换一个二维码」），然后用手机重新扫一扫。新的二维码会直接打开一个连接页面，配对完成后自动回到书架。</p>' +
            '<div class="flat-dialog-actions"><button type="button" class="flat-text-btn is-primary" data-action="modal-close">知道了</button></div>' +
          '</div>' +
        '</div>';
    }
    if (modal.type === 'unpair') {
      return '' +
        '<div class="modal-overlay book-menu-overlay flat-dialog-overlay" data-overlay="modal">' +
          '<div class="modal-card book-menu-card flat-dialog-card" role="dialog" aria-modal="true" aria-labelledby="unpairTitle">' +
            '<div class="flat-dialog-head">' +
              '<h2 class="flat-dialog-title" id="unpairTitle">断开这台手机？</h2>' +
              '<button type="button" class="book-menu-close" data-action="modal-close" aria-label="关闭断开连接">' + ICON.close + '</button>' +
            '</div>' +
            '<p class="flat-dialog-desc is-long">会清除本机保存的配对凭据和缓存。已经同步到电脑上的内容不受影响；本机还没有同步到电脑的改动会丢失。</p>' +
            '<div class="flat-dialog-actions">' +
              '<button type="button" class="flat-text-btn" data-action="modal-close">取消</button>' +
              '<button type="button" class="flat-text-btn is-primary" data-action="confirm-unpair">断开</button>' +
            '</div>' +
          '</div>' +
        '</div>';
    }
    return '';
  }

  // -------------------------------------------------------------------------
  // status
  // -------------------------------------------------------------------------

  function computeStatus(pending) {
    if (state.syncing) return { cls: 'busy', text: '同步中…' };
    if (state.syncError) {
      if (state.authLost) return { cls: 'warn', text: '需重新配对' };
      if (state.blockSync) return { cls: 'warn', text: '同步受阻' };
      if (window.__NW_OFFLINE__) return { cls: 'warn', text: '离线中' };
      return { cls: 'warn', text: '未连接电脑' };
    }
    if (typeof pending !== 'boolean') pending = hasPendingChanges();
    if (pending) return { cls: 'dirty', text: '待同步' };
    if (state.lastSyncAt) return { cls: 'ok', text: '已同步' };
    return { cls: 'ok', text: '已连接' };
  }

  function updateTopStatus() {
    var chip = document.getElementById('statusChip');
    // R340: scan drafts once, not again in computeStatus + the editor badge.
    var pending = hasPendingChanges();
    if (chip) {
      var s = computeStatus(pending);
      var chipClass = 'status-chip ' + s.cls;
      if (chip.className !== chipClass) chip.className = chipClass;
      var textEl = document.getElementById('statusText');
      if (textEl && textEl.textContent !== s.text) textEl.textContent = s.text;
    }
    updateEditorIndicators(pending);
  }

  function updateEditorIndicators(pending) {
    var area = document.getElementById('editorArea');
    if (!area) return;
    var wc = document.getElementById('editorWordCount');
    if (wc) scheduleEditorWordCount();
    var flag = document.getElementById('editorSaveFlag');
    if (!flag) return;
    if (typeof pending !== 'boolean') pending = hasPendingChanges();
    var cls = 'editor-save-flag';
    var text = '已保存';
    var title = '已保存到电脑' + (state.lastSyncAt ? ' · ' + formatClock(state.lastSyncAt) : '');
    if (state.syncing) {
      text = '同步中…';
      title = '正在同步到电脑…';
    } else if (state.syncError) {
      cls += ' dirty';
      if (state.authLost) text = '需重新配对';
      else if (state.blockSync) text = '同步受阻';
      else text = '离线保存';
      title = state.blockSync ? state.syncError : (state.authLost ? '配对已失效，请重新扫码' : '未连接电脑 · 改动先存在本机，恢复后自动同步');
    } else if (pending) {
      cls += ' dirty';
      text = '待同步';
      title = '有改动 · 停笔片刻自动保存';
    } else {
      cls += ' saved';
    }
    if (flag.className !== cls) flag.className = cls;
    if (flag.textContent !== text) flag.textContent = text;
    if (flag.title !== title) flag.title = title;
  }

  // 字数统计随每次输入都扫全文，长章节里会卡住按键回显：合并到停笔后的一个任务里算一次；
  // 进编辑器 / 换章时由 hydrateEditor 立即算一次，首屏与离线导出的数字仍然即时。
  var wordCountTimer = 0;

  function updateEditorWordCount() {
    if (wordCountTimer) { clearTimeout(wordCountTimer); wordCountTimer = 0; }
    var area = document.getElementById('editorArea');
    var wc = document.getElementById('editorWordCount');
    if (!area || !wc) return;
    wc.textContent = countWords(area.value).toLocaleString('zh-CN') + ' 字';
  }

  function scheduleEditorWordCount() {
    if (wordCountTimer) clearTimeout(wordCountTimer);
    wordCountTimer = setTimeout(function () {
      wordCountTimer = 0;
      updateEditorWordCount();
    }, 180);
  }

  // -------------------------------------------------------------------------
  // renderers
  // -------------------------------------------------------------------------

  function renderTopbar() {
    return '' +
      '<header class="topbar">' +
        '<button class="brand" data-action="go-shelf" aria-label="回到书架">' +
          '<span class="brand-mark">精</span>' +
          '<span class="brand-name">精神空间</span>' +
        '</button>' +
        '<div class="top-actions">' +
          '<button class="status-chip" id="statusChip" data-action="sync" aria-label="立即同步"><span class="status-dot"></span><span id="statusText">同步</span></button>' +
          themeButtonHtml() +
          '<button type="button" class="icon-btn top-more-btn" data-action="open-menu" aria-label="连接与同步菜单" aria-haspopup="dialog"><span class="more-dots" aria-hidden="true">···</span></button>' +
        '</div>' +
      '</header>';
  }

  function renderPairView() {
    var card;
    if (state.pairing) {
      card = '' +
        '<div class="pair-logo">精</div>' +
        '<div class="pair-eyebrow">正在连接</div>' +
        '<h1 class="pair-title">和电脑握手…</h1>' +
        '<div class="pair-progress"><div class="spinner"></div><div class="pair-progress-text">正在核对配对码，请稍候</div></div>' +
        '<p class="pair-foot">请保持手机和电脑在同一个 Wi-Fi 下，并且电脑端的精神空间处于打开状态。</p>';
    } else if (state.pairError) {
      card = '' +
        '<div class="pair-logo">精</div>' +
        '<div class="pair-eyebrow">连接没有成功</div>' +
        '<h1 class="pair-title">暂时没连上电脑</h1>' +
        '<div class="pair-error">' + esc(state.pairError) + '</div>' +
        (state.token ? '<button class="btn btn-primary btn-block" data-action="pair-retry">重新连接</button>' : '') +
        '<p class="pair-foot">如果配对码已经过期，请在电脑上打开「设置 → 手机」，重新点「生成手机配对码」生成一张新二维码，再用手机扫一次。</p>';
    } else if (state.token) {
      card = '' +
        '<div class="pair-logo">精</div>' +
        '<div class="pair-eyebrow">准备连接</div>' +
        '<h1 class="pair-title">连接你的精神空间</h1>' +
        '<div class="pair-progress"><div class="spinner"></div><div class="pair-progress-text">正在读取配对信息…</div></div>';
    } else {
      card = '' +
        '<div class="pair-logo">精</div>' +
        '<div class="pair-eyebrow">精神空间 · 手机版</div>' +
        '<h1 class="pair-title">在手机上，继续你的故事</h1>' +
        '<p class="pair-desc">不用安装 App，也不用等更新。电脑开着、手机和电脑连着同一个 Wi-Fi，扫一下二维码就能在手机上看书、续写，改动自动回到电脑。这个页面也可以用微信内打开，建议点右上角「…」选择在浏览器中打开并添加到主屏幕。</p>' +
        '<div class="steps">' +
          '<div class="step"><div class="step-no">1</div><div class="step-body"><div class="step-title">打开电脑上的手机同步</div><div class="step-note">精神空间 → 设置 → 手机 → 生成手机配对码</div></div></div>' +
          '<div class="step"><div class="step-no">2</div><div class="step-body"><div class="step-title">确认手机连着同一个 Wi-Fi</div><div class="step-note">没有 Wi-Fi 时，也可以用手机开热点让电脑连上</div></div></div>' +
          '<div class="step"><div class="step-no">3</div><div class="step-body"><div class="step-title">用手机扫一扫二维码</div><div class="step-note">微信扫一扫或手机相机都可以，会直接打开这个页面并自动连上</div></div></div>' +
        '</div>' +
        '<p class="pair-foot">手稿只通过家里的局域网在你的手机和电脑之间直连，不经过任何第三方服务器。</p>';
    }
    return '<div class="pair-wrap"><section class="pair-card">' + card + '</section></div>';
  }

  function renderShelf() {
    var books = liveBooks();
    var totalChapters = 0, totalWords = 0;
    var summaries = [];
    for (var i = 0; i < books.length; i += 1) {
      var summaryBook = books[i];
      var summaryWords = 0, summaryLast = null, summaryText = null;
      for (var si = 0; si < summaryBook.chapters.length; si += 1) {
        var summaryChapter = summaryBook.chapters[si];
        var visibleText = organizeChapterText(summaryBook, summaryChapter);
        summaryWords += countWords(visibleText);
        if (String(visibleText || '').trim()) { summaryLast = summaryChapter; summaryText = visibleText; }
      }
      if (!summaryLast && summaryBook.chapters.length) {
        summaryLast = summaryBook.chapters[summaryBook.chapters.length - 1];
        summaryText = organizeChapterText(summaryBook, summaryLast);
      }
      summaries.push({ chapters: summaryBook.chapters.length, words: summaryWords, lastText: summaryText });
      totalChapters += summaryBook.chapters.length; totalWords += summaryWords;
    }
    // R297 · 白描：白纸、近黑字、细线分隔。所有书名/章名/按钮用无衬线，
    // 不显示作者、用户标题以外的序号或「第 N 章」。
    var html = '<section class="view shelf-view">';
    html += '' +
      '<div class="hero">' +
        '<div class="hero-copy">' +
          '<div class="hero-title-row">' +
            '<h1 class="hero-title">书架</h1>' +
            '<div class="hero-actions">' +
              '<button type="button" class="btn btn-new-book shelf-add" data-action="new-book" aria-label="新建一本书" title="新建一本书">' + ICON.plus + '</button>' +
            '</div>' +
          '</div>' +
          '<div class="hero-meta"><span><b>' + books.length + '</b> 本书</span><span class="meta-dot" aria-hidden="true">·</span><span><b>' + totalChapters + '</b> 章</span><span class="meta-dot" aria-hidden="true">·</span><span><b>' + formatCount(totalWords) + '</b> 字</span></div>' +
        '</div>' +
      '</div>';
    if (!books.length) {
      html += '' +
        '<div class="empty-state">' +
          '<div class="empty-mark">' + ICON.feather + '</div>' +
          '<h3>书架还是空的</h3>' +
          '<p>电脑上的精神空间里还没有书，或者都删掉了。可以直接在手机上写下第一本，它会自动同步回电脑。</p>' +
          '<button class="btn btn-primary" data-action="new-book">' + ICON.plus + '写下第一本书</button>' +
        '</div>';
    } else {
      html += '<div class="book-list">';
      for (var b = 0; b < books.length; b += 1) {
        var book = books[b];
        var stats = summaries[b];
        var excerpt = stats.lastText == null ? '翻开这本书，写下第一章。' : excerptOf(stats.lastText);
        html += '' +
          '<article class="book-row" data-action="open-book" data-book="' + esc(book.id) + '" role="button" tabindex="0">' +
            '<div class="book-main">' +
              '<h2 class="book-title">' + esc(book.title) + '</h2>' +
              '<div class="book-meta"><span>' + stats.chapters + ' 章</span><span class="dot" aria-hidden="true">·</span><span>' + formatCount(stats.words) + ' 字</span><span class="dot" aria-hidden="true">·</span><span>' + esc(formatUpdated(book.updatedAt)) + '</span></div>' +
              '<p class="book-excerpt">' + esc(excerpt) + '</p>' +
            '</div>' +
            '<span class="book-arrow" aria-hidden="true">' + ICON.arrow + '</span>' +
          '</article>';
      }
      html += '</div>';
    }
    html += '</section>';
    return html;
  }

  function renderBookView(book) {
    var totalWords = 0;
    var chapterRowsHtml = '';
    for (var ci = 0; ci < book.chapters.length; ci += 1) {
      var countedChapter = book.chapters[ci];
      var countedText = organizeChapterText(book, countedChapter);
      var countedWords = countWords(countedText);
      totalWords += countedWords;
      chapterRowsHtml += renderBookChapterRow(book, countedChapter, countedWords, countedText);
    }
    var html = '<section class="view book-view">';
    html += '' +
      '<header class="book-hero">' +
        '<div class="book-hero-top">' +
          '<input id="bookTitleInput" class="book-hero-title book-title-input" type="text" maxlength="200" value="' + esc(book.title) + '" data-book="' + esc(book.id) + '" aria-label="书名，点按修改" title="点按修改书名" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done">' +
          '<button type="button" class="icon-btn book-more-btn" data-action="open-book-menu" data-book="' + esc(book.id) + '" aria-label="更多本书操作" title="更多本书操作"><span class="more-dots" aria-hidden="true">···</span></button>' +
        '</div>' +
        '<p class="book-hero-meta"><span>' + book.chapters.length + ' 章</span><span class="dot" aria-hidden="true">·</span><span>' + formatCount(totalWords) + ' 字</span>' + (book.updatedAt ? '<span class="dot" aria-hidden="true">·</span><span>更新于 ' + esc(formatUpdated(book.updatedAt)) + '</span>' : '') + '</p>' +
      '</header>';
    if (!book.chapters.length) {
      html += '' +
        '<div class="empty-state chapter-empty">' +
          '<div class="empty-mark">' + ICON.book + '</div>' +
          '<h3>还没有章节</h3>' +
          '<p>写下第一章吧。每一章都会单独保存，停笔后自动同步到电脑。</p>' +
          '<button class="btn btn-primary" data-action="new-chapter">' + ICON.plus + '写第一章</button>' +
        '</div>';
    } else {
      html += '' +
        '<div class="chapter-head">' +
          '<span class="chapter-head-title">章节目录</span>' +
          '<span class="chapter-head-side">' +
            '<span class="chapter-head-count">共 ' + book.chapters.length + ' 章</span>' +
            '<button type="button" class="chapter-add-btn" data-action="new-chapter" aria-label="新建章节" title="新建章节">' + ICON.plus + '</button>' +
          '</span>' +
        '</div>';
      html += '<div class="chapter-list">';
      html += chapterRowsHtml;
      html += '</div>';
    }
    html += '</section>';
    return html;
  }

  // R328/R341：目录、书架和字数都取当前可见正文（未同步草稿优先），全书只扫一遍。
  function renderBookChapterRow(book, ch, words, currentText) {
    var isConflict = String(ch.title || '').indexOf('手机冲突副本') >= 0;
    return '' +
      '<div class="chapter-row' + (isConflict ? ' conflict' : '') + '" data-action="open-chapter" data-book="' + esc(book.id) + '" data-chapter="' + esc(ch.id) + '" role="button" tabindex="0">' +
        '<div class="chapter-main">' +
          '<div class="chapter-title">' + (isConflict ? '<span class="conflict-chip">冲突副本</span>' : '') + esc(ch.title || '未命名章节') + '</div>' +
          '<div class="chapter-sub">' + words + ' 字 · ' + esc(excerptOf(currentText)) + '</div>' +
        '</div>' +
        '<span class="chapter-chevron">' + ICON.chevron + '</span>' +
      '</div>';
  }

  function resolveEditorContext() {
    var book = findBook(state.bookId);
    var chapter = book ? findChapterInBook(book, state.chapterId) : null;
    var draft = state.drafts[state.chapterId] || null;
    if (!chapter && draft) {
      book = book || { id: draft.bookId || state.bookId, title: draft.bookTitle || '未命名小说', author: '', updatedAt: 0, deleted: false, chapters: [] };
      chapter = { id: state.chapterId, title: draft.chapterTitle || '新章节', content: '', order: 0 };
    }
    return { book: book, chapter: chapter, draft: draft };
  }

  function renderEditorView(book, chapter) {
    var index = 0;
    if (book && Array.isArray(book.chapters)) {
      for (var i = 0; i < book.chapters.length; i += 1) {
        if (String(book.chapters[i].id) === String(chapter.id)) { index = i; break; }
      }
    }
    var isConflict = String(chapter.title || '').indexOf('手机冲突副本') >= 0;
    var editorDark = document.documentElement.getAttribute('data-theme') === 'dark';
    var themeLabel = editorDark ? '切换到白天模式' : '切换到夜间模式';
    var html = '<section class="view editor-view">';
    html += '' +
      '<div class="editor-topline">' +
        '<textarea id="editorTitle" class="editor-title-input" rows="1" maxlength="200" aria-label="章节标题" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done"></textarea>' +
        '<div class="editor-top-tools">' +
          editorFontButtonHtml() +
          fontSizeControlHtml() +
          '<button type="button" class="editor-top-final" data-action="save-final" data-book="' + esc(book.id) + '" data-chapter="' + esc(chapter.id) + '" aria-label="保存当前正文为完稿" title="保存为完稿">完稿</button>' +
          '<button type="button" class="editor-theme-btn" data-action="toggle-theme" aria-label="' + themeLabel + '" title="' + themeLabel + '" aria-pressed="' + (editorDark ? 'true' : 'false') + '">' + (editorDark ? ICON.sun : ICON.moon) + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="editor-head">' +
        '<span class="editor-save-flag" id="editorSaveFlag"></span>' +
        '<div class="editor-meta">' + (isConflict ? '<span class="conflict-chip">手机冲突副本</span>' : '') + '<span id="editorWordCount">0 字</span></div>' +
      '</div>' +
      '<div class="editor-sheet">' +
        '<textarea id="editorArea" class="editor-area" aria-label="正文" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off"></textarea>' +
        '<span id="editorCaret" class="editor-caret" aria-hidden="true"></span>' +
      '</div>' +
      renderPunctBar() +
      '</section>';
    return html;
  }

  function renderMain() {
    if (state.view === 'editor') {
      var ctx = resolveEditorContext();
      if (ctx.chapter) return renderEditorView(ctx.book, ctx.chapter);
      state.view = 'shelf'; state.chapterId = null;
      return renderShelf();
    }
    if (state.view === 'book') {
      var book = findBook(state.bookId);
      if (book) return renderBookView(book);
      state.view = 'shelf'; state.bookId = null;
    }
    return renderShelf();
  }

  // R320：标题栏高度固定，名字越长字越小并自然折行；所有行都收在原有顶栏内，
  // 不再向下撑高占正文空间。最小字号仍放不下时只在标题框内滚动。
  function fitEditorTitle() {
    var title = document.getElementById('editorTitle');
    if (!title) return;
    var fixedHeight = 36;
    var maxPx = 22, minPx = 7.5;
    title.style.height = '0px';
    title.style.minHeight = '0px';
    title.style.paddingTop = '0px';
    title.style.paddingBottom = '0px';
    title.style.overflowY = 'hidden';
    var chosenPx = 0, contentHeight = 0;
    for (var px = maxPx; px >= minPx; px -= 0.5) {
      var lineHeight = Math.round(px * 1.2 * 10) / 10;
      title.style.fontSize = px + 'px';
      title.style.lineHeight = lineHeight + 'px';
      var needed = title.scrollHeight;
      if (needed <= fixedHeight) {
        chosenPx = px;
        contentHeight = needed;
        break;
      }
    }
    if (!chosenPx) {
      title.style.fontSize = minPx + 'px';
      title.style.lineHeight = Math.round(minPx * 1.2 * 10) / 10 + 'px';
      title.style.height = fixedHeight + 'px';
      title.style.minHeight = fixedHeight + 'px';
      title.style.overflowY = 'auto';
      return;
    }
    var free = Math.max(0, fixedHeight - contentHeight);
    var padTop = Math.floor(free / 2);
    title.style.fontSize = chosenPx + 'px';
    title.style.height = fixedHeight + 'px';
    title.style.minHeight = fixedHeight + 'px';
    title.style.paddingTop = padTop + 'px';
    title.style.paddingBottom = (free - padTop) + 'px';
    title.style.overflowY = 'hidden';
  }

  function hydrateEditor() {
    var ctx = resolveEditorContext();
    var area = document.getElementById('editorArea');
    var title = document.getElementById('editorTitle');
    if (!area) return;
    var content = ctx.draft ? String(ctx.draft.content == null ? '' : ctx.draft.content) : String(ctx.chapter ? ctx.chapter.content : '');
    if (area.value !== content) area.value = content;
    var undoId = String(state.chapterId || '');
    // 只有正文仍是上次在本机编辑时的同一个值，才保留那份撤销栈；
    // 刷新、换章时被电脑下发的不同正文覆盖，就清掉旧栈避免“撤销回旧稿”。
    if (!undoId || undoBase[undoId] !== content) {
      delete undoHistory[undoId];
      if (undoId) undoBase[undoId] = content;
    }
    if (title && ctx.chapter) title.value = ctx.chapter.title || '';
    fitEditorTitle();
    applyEditorFontFamily(currentEditorFontFamily());
    updateEditorIndicators();
    updateEditorWordCount();
    updateUndoUi();
    queueEditorCaret(true);
  }

  // R342：固定页首后，返回/切换/删除等原来滚回整页顶部的动作，也把列表滚回顶部。
  function resetViewScroll() {
    window.scrollTo(0, 0);
    var list = document.querySelector('.book-list, .chapter-list');
    if (list) list.scrollTop = 0;
  }

  function render() {
    var app = document.getElementById('app');
    if (!app) return;
    document.documentElement.classList.remove('is-typing');
    document.documentElement.classList.remove('is-composing');
    composingEditor = false;
    if (!state.session) {
      document.documentElement.classList.remove('is-editing');
      app.innerHTML = renderPairView();
      return;
    }
    if (state.view === 'editor' && !resolveEditorContext().chapter) { state.view = 'shelf'; state.bookId = null; state.chapterId = null; }
    if (state.view === 'book' && !findBook(state.bookId)) { state.view = 'shelf'; state.bookId = null; state.chapterId = null; }
    repairCurrentViewHistory();
    var isEditor = state.view === 'editor';
    var isList = state.view === 'shelf' || state.view === 'book';
    if (isEditor) document.documentElement.classList.add('is-editing');
    else document.documentElement.classList.remove('is-editing');
    // 同步或整理会重画主界面；同一本书/书架的列表位置在重画后恢复。
    var oldList = null, oldListKind = '', oldListTop = 0, oldListBook = '';
    if (!isEditor) {
      oldList = app.querySelector('.book-list, .chapter-list');
      if (oldList) {
        oldListKind = oldList.classList.contains('book-list') ? 'book-list' : 'chapter-list';
        oldListTop = oldList.scrollTop;
        if (oldListKind === 'chapter-list') {
          var oldBookTitle = app.querySelector('#bookTitleInput');
          oldListBook = oldBookTitle ? String(oldBookTitle.getAttribute('data-book') || '') : '';
        }
      }
    }
    app.innerHTML = '<div class="shell' + (isEditor ? ' is-editor' : '') + (isList ? ' is-list' : '') + '">' + (isEditor ? '' : renderTopbar()) + '<main class="main">' + renderMain() + '</main></div>';
    if (!isEditor && oldList && oldListTop > 0) {
      var nextList = app.querySelector('.' + oldListKind);
      if (nextList) {
        var keepListScroll = true;
        if (oldListKind === 'chapter-list') {
          var nextBookTitle = app.querySelector('#bookTitleInput');
          keepListScroll = !!(nextBookTitle && String(nextBookTitle.getAttribute('data-book') || '') === oldListBook);
        }
        if (keepListScroll) nextList.scrollTop = oldListTop;
      }
    }
    if (isEditor) hydrateEditor();
    updateTopStatus();
    syncViewportVars();
  }

  // -------------------------------------------------------------------------
  // editing
  // -------------------------------------------------------------------------

  function onContentInput(area) {
    var chapterId = state.chapterId;
    if (!chapterId) return;
    var ctx = resolveEditorContext();
    var book = ctx.book, chapter = ctx.chapter;
    if (!book || !chapter) return;
    var text = String(area.value == null ? '' : area.value);
    undoBase[String(chapterId)] = text;
    var draft = state.drafts[chapterId];
    if (!draft) {
      draft = {
        opId: newOpId(),
        bookId: book.id,
        bookTitle: book.title || '未命名小说',
        chapterId: chapterId,
        chapterTitle: chapter.title || '新章节',
        baseHash: hashText(chapter.content || ''),
        content: text,
        dirty: true,
        updatedAt: Date.now()
      };
      state.drafts[chapterId] = draft;
    } else {
      draft.content = text;
      draft.dirty = true;
      draft.updatedAt = Date.now();
      if (!draft.opId) draft.opId = newOpId();
    }
    state.blockSync = false;
    if (state.syncError && !state.authLost) state.syncError = '';
    updateTopStatus();
    persistSoon();
    // 停笔 3 秒再同步正文，连续打字时不反复发请求；离开页面/隐藏时仍会立即落盘并同步。
    requestSyncSoon(3000);
  }

  function onTitleInput(input) {
    if (!state.session) return;
    var book = findBook(state.bookId);
    if (!book) return;
    var chapter = findChapterInBook(book, state.chapterId);
    if (!chapter) return;
    var value = String(input.value == null ? '' : input.value).replace(/[\r\n]+/g, ' ');
    if (input.value !== value) input.value = value;
    fitEditorTitle();
    if (chapter.title === value) return;
    chapter.title = value;
    book.updatedAt = Date.now();
    queueRenameChapter(book, chapter, value);
    // Keep any dirty draft's display title in step with the rename.
    Object.keys(state.drafts).forEach(function (key) {
      var d = state.drafts[key];
      if (d && d.chapterId === chapter.id) d.chapterTitle = value;
    });
    updateTopStatus();
    persistSoon();
    requestSyncSoon(1200);
  }

  function queueRenameChapter(book, chapter, title) {
    for (var i = 0; i < state.pendingOps.length; i += 1) {
      var op = state.pendingOps[i];
      if (op && op.type === 'renameChapter' && op.bookId === book.id && op.chapterId === chapter.id) {
        op.title = title;
        return;
      }
    }
    state.pendingOps.push({ opId: newOpId(), type: 'renameChapter', bookId: book.id, chapterId: chapter.id, title: title });
  }

  function queueRenameBook(book, title) {
    for (var i = 0; i < state.pendingOps.length; i += 1) {
      var op = state.pendingOps[i];
      if (op && op.type === 'renameBook' && op.bookId === book.id) { op.title = title; return; }
    }
    state.pendingOps.push({ opId: newOpId(), type: 'renameBook', bookId: book.id, title: title });
  }

  // R313：书名直接就是输入框。逐字写入草稿和待同步队列，失焦时统一去掉首尾空白。
  function onBookTitleInput(input) {
    if (!input) return;
    var book = findBook(input.getAttribute('data-book') || state.bookId);
    if (!book) return;
    var value = String(input.value == null ? '' : input.value).trim();
    // 输入到空串的中间状态不往库或同步队列里写；失焦时再恢复/校验。
    if (!value || value === book.title) return;
    book.title = value;
    book.updatedAt = Date.now();
    queueRenameBook(book, value);
    Object.keys(state.drafts).forEach(function (key) {
      var d = state.drafts[key];
      if (d && d.bookId === book.id) d.bookTitle = value;
    });
    updateTopStatus();
    persistSoon();
    requestSyncSoon(1200);
  }

  function finishBookTitleEdit(input) {
    if (!input) return;
    var book = findBook(input.getAttribute('data-book') || state.bookId);
    if (!book) return;
    var value = String(input.value == null ? '' : input.value).trim();
    if (!value) {
      input.value = book.title || '';
      showToast('书名不能为空');
      return;
    }
    input.value = value;
    if (value !== book.title) {
      book.title = value;
      book.updatedAt = Date.now();
      queueRenameBook(book, value);
      Object.keys(state.drafts).forEach(function (key) {
        var d = state.drafts[key];
        if (d && d.bookId === book.id) d.bookTitle = value;
      });
    }
    updateTopStatus();
    persistNow();
    requestSyncSoon(120);
  }

  function createBook(title, author) {
    var now = Date.now();
    var bookId = 'mbook_' + randomHex(10);
    var book = { id: bookId, title: title, author: author || '', updatedAt: now, deleted: false, chapters: [] };
    state.library.books.unshift(book);
    state.pendingOps.push({ opId: newOpId(), type: 'createBook', bookId: bookId, title: title, author: author || '' });
    state.view = 'book'; state.bookId = bookId; state.chapterId = null;
    state.modal = null;
    pushOrReplaceViewHistory();
    renderOverlays(); render();
    resetViewScroll();
    persistNow();
    syncNow('create-book');
  }

  function cnChapterNumber(value) {
    var digits = '零一二三四五六七八九';
    var units = ['', '十', '百', '千'];
    var groups = ['', '万', '亿', '万亿'];
    var powers = [1000, 100, 10, 1];
    var n = Math.floor(Number(value) || 0);
    if (!isFinite(n) || n <= 0) return '';
    if (n > 9999999999999999) return String(n);
    var sections = [];
    var rest = n;
    while (rest > 0) { sections.push(rest % 10000); rest = Math.floor(rest / 10000); }
    if (sections.length > groups.length) return String(n);
    var out = '';
    var pendingZero = false;
    for (var g = sections.length - 1; g >= 0; g -= 1) {
      var section = sections[g];
      if (!section) {
        if (out) pendingZero = true;
        continue;
      }
      if (out && (pendingZero || section < 1000)) out += '零';
      var part = '';
      var pendingSectionZero = false;
      for (var i = 0; i < 4; i += 1) {
        var digit = Math.floor(section / powers[i]) % 10;
        if (!digit) {
          if (part) pendingSectionZero = true;
        } else {
          if (pendingSectionZero) { part += '零'; pendingSectionZero = false; }
          part += digits.charAt(digit) + units[3 - i];
        }
      }
      out += part + groups[g];
      pendingZero = false;
    }
    if (out.indexOf('一十') === 0) out = out.slice(1);
    return out;
  }

  function createChapter() {
    var book = findBook(state.bookId);
    if (!book) return;
    var now = Date.now();
    var chapterId = 'mchap_' + randomHex(10);
    var order = 0;
    for (var i = 0; i < book.chapters.length; i += 1) order = Math.max(order, Number(book.chapters[i].order) || 0);
    var chapter = { id: chapterId, title: '第' + cnChapterNumber(book.chapters.length + 1) + '章', content: '', order: order + 1 };
    book.chapters.push(chapter);
    book.updatedAt = now;
    state.pendingOps.push({ opId: newOpId(), type: 'createChapter', bookId: book.id, bookTitle: book.title, chapterId: chapterId, title: chapter.title, content: '' });
    state.view = 'editor'; state.chapterId = chapterId;
    pushOrReplaceViewHistory();
    render();
    resetViewScroll();
    persistNow();
    syncNow('create-chapter');
  }

  // -------------------------------------------------------------------------
  // signed API client
  // -------------------------------------------------------------------------

  function apiUrl(path) {
    // R277：离线版以 file:// 打开，同步引擎的请求统一指向下载时的电脑地址。
    var offline = window.__NW_OFFLINE__;
    if (offline && offline.apiBase) return offline.apiBase + path;
    return path;
  }

  function fetchWithTimeout(path, options, timeoutMs) {
    var url = apiUrl(path);
    var controller = null;
    try { if (window.AbortController) controller = new window.AbortController(); } catch (e) { controller = null; }
    if (controller) {
      options = Object.assign({}, options, { signal: controller.signal });
    }
    var timer = null;
    if (controller) timer = setTimeout(function () { try { controller.abort(); } catch (e) { /* ignore */ } }, timeoutMs || 15000);
    return fetch(url, options).then(function (res) {
      if (timer) clearTimeout(timer);
      return res;
    }, function (error) {
      if (timer) clearTimeout(timer);
      throw error;
    });
  }

  function networkError(cause) {
    var e = new Error((cause && cause.name === 'AbortError') ? 'timeout' : 'network');
    e.name = cause && cause.name ? cause.name : 'Error';
    e.network = true;
    e.cause = cause;
    return e;
  }

  function apiPublic(path, payload) {
    var options = {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
      cache: 'no-store'
    };
    return fetchWithTimeout(path, options, 12000).then(function (res) {
      return res.json().catch(function () { return null; }).then(function (data) {
        if (!res.ok || !data || data.ok === false) {
          var err = new Error((data && data.message) || ('电脑返回错误（' + res.status + '）'));
          err.status = res.status;
          err.code = data && data.code;
          throw err;
        }
        return data;
      });
    }, function (error) { throw networkError(error); });
  }

  function apiSigned(path, payload) {
    if (!state.session) return Promise.reject(new Error('尚未连接电脑'));
    var body = b64urlEncode(utf8Encode(JSON.stringify(payload)));
    var ts = Date.now();
    var nonce = randomB64url(16);
    var material = [SIG_DOMAIN, 'POST', path, state.session.deviceId, String(ts), nonce, body].join('\n');
    var signature = b64urlEncode(hmacSha256(b64urlDecode(state.session.secret), utf8Encode(material)));
    var wrapper = {
      deviceId: state.session.deviceId,
      signature: signature,
      body: body,
      ts: ts,
      nonce: nonce,
      path: path,
      method: 'POST'
    };
    var options = {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(wrapper),
      cache: 'no-store'
    };
    return fetchWithTimeout(path, options, 15000).then(function (res) {
      return res.json().catch(function () { return null; }).then(function (data) {
        if (!res.ok || !data || data.ok === false) {
          var err = new Error((data && data.message) || ('电脑返回错误（' + res.status + '）'));
          err.status = res.status;
          err.code = data && data.code;
          throw err;
        }
        return data;
      });
    }, function (error) { throw networkError(error); });
  }

  function humanError(error) {
    if (!error) return '连接不到电脑，请确认手机和电脑在同一个 Wi-Fi';
    if (error.name === 'AbortError' || (error.network && /timeout/.test(error.message || ''))) return '连接电脑超时，请检查 Wi-Fi 后重试';
    if (error.network && window.__NW_OFFLINE__) return '当前离线；改动已保存在本机，回到同一 Wi-Fi 并打开电脑端后会自动同步';
    if (error.network) return '连接不到电脑，请确认手机和电脑连着同一个 Wi-Fi，并且电脑端精神空间已打开';
    if (error.status === 401) return '配对已失效，请在电脑上打开「设置 → 手机」重新生成配对码，再用手机重新扫码';
    return error.message || '同步失败，请稍后重试';
  }

  // -------------------------------------------------------------------------
  // pairing
  // -------------------------------------------------------------------------

  function tokenFromHash() {
    var hash = String(window.location.hash || '');
    var m = /[#&]p=([^&]+)/.exec(hash);
    if (!m) return '';
    try { return decodeURIComponent(m[1]); } catch (e) { return m[1]; }
  }

  function guessDeviceName() {
    var ua = (navigator && navigator.userAgent) || '';
    if (/iPhone/i.test(ua)) return 'iPhone 浏览器';
    if (/iPad/i.test(ua)) return 'iPad 浏览器';
    if (/Android/i.test(ua)) return 'Android 手机浏览器';
    if (/HarmonyOS|OpenHarmony/i.test(ua)) return '鸿蒙手机浏览器';
    return '手机浏览器';
  }

  function humanPairError(error) {
    if (!error) return '配对没有成功，请重试';
    if (error.network) return '连接不到电脑。请确认手机和电脑连着同一个 Wi-Fi，并且电脑端 DSH 与精神空间已经打开。';
    return error.message || '配对没有成功，请重试';
  }

  function pairWithToken(token) {
    if (state.pairing) return Promise.resolve();
    state.token = token;
    state.pairing = true;
    state.pairError = '';
    render();
    var pre = Promise.resolve();
    if (state.session && hasPendingChanges()) pre = syncNow('before-pair').catch(function () {});
    return pre.then(function () {
      // 换新配对会用电脑的新书库整体替换本机书库并清空草稿：旧连接若有未同步改动还没送出去，
      // 宁可停下来让作者先连回原电脑同步完，也不能继续用新凭据把本机草稿默默抹掉。
      if (state.session && hasPendingChanges()) {
        throw new Error('本机还有改动没同步到原来的电脑，先连回原来的电脑等它同步完，再换新连接，免得草稿被新书库盖掉。');
      }
      return apiPublic('/nw/v1/pair/handshake', { token: token });
    }).then(function () {
      var deviceId = 'mweb_' + randomHex(16);
      return apiPublic('/nw/v1/pair/accept', {
        token: token,
        deviceId: deviceId,
        deviceName: guessDeviceName(),
        publicKey: randomB64url(32),
        address: window.location.hostname || ''
      }).then(function (accepted) {
        if (!accepted || !accepted.secret) throw new Error('电脑没有返回配对凭据，请重试');
        var now = Date.now();
        state.session = {
          deviceId: deviceId,
          secret: accepted.secret,
          hostId: accepted.deviceId || '',
          hostName: accepted.deviceName || '我的电脑',
          port: accepted.port || 0,
          rev: accepted.rev || '',
          pairedAt: now,
          lastSyncAt: now
        };
        state.library = normalizeLibrary(accepted.library);
        state.drafts = {};
        state.pendingOps = [];
        state.conflicts = [];
        state.lastSyncAt = now;
        state.syncError = '';
        state.authLost = false;
        state.blockSync = false;
        state.token = '';
        state.pairing = false;
        state.pairError = '';
        state.view = 'shelf'; state.bookId = null; state.chapterId = null;
        resetUndoHistory();
        try {
          // 清掉配对 token 的 hash，同时把历史重置成书架根层。
          window.history.replaceState(baseHistoryEntry(), '', window.location.pathname + window.location.search);
        } catch (e) {
          try { if (window.location.hash) window.history.replaceState(null, '', window.location.pathname + window.location.search); } catch (e2) { /* ignore */ }
        }
        persistNow();
        renderOverlays();
        render();
        showToast('已连接「' + state.session.hostName + '」');
        setTimeout(function () { syncNow('paired'); }, 400);
      });
    }).catch(function (error) {
      state.pairing = false;
      state.pairError = humanPairError(error);
      render();
    });
  }

  // -------------------------------------------------------------------------
  // sync engine
  // -------------------------------------------------------------------------

  function requestSyncSoon(delay) {
    if (!state.session) return;
    if (syncTimer) clearTimeout(syncTimer);
    syncTimer = setTimeout(function () { syncTimer = null; syncNow('debounced'); }, delay || 1000);
  }

  // R295: finals written on the phone. The version id carries the mver_ prefix
  // so the desktop host can tell it apart from versions created on the PC.
  function newFinalVersionId() {
    var used = {};
    var all = state.library && Array.isArray(state.library.versions) ? state.library.versions : [];
    for (var i = 0; i < all.length; i += 1) if (all[i] && all[i].id) used[String(all[i].id)] = true;
    var pending = state.pendingOps || [];
    for (var j = 0; j < pending.length; j += 1) if (pending[j] && pending[j].versionId) used[String(pending[j].versionId)] = true;
    var id;
    do {
      id = 'mver_' + randomHex(10);
    } while (used[id]);
    return id;
  }

  function nextFinalLabel(chapterId) {
    var all = state.library && Array.isArray(state.library.versions) ? state.library.versions : [];
    var count = 0;
    var highest = 0;
    for (var i = 0; i < all.length; i += 1) {
      var v = all[i];
      if (!v || v.kind !== 'final' || String(v.chapterId) !== String(chapterId)) continue;
      count += 1;
      var match = /^第\s*(\d+)\s*稿$/.exec(String(v.label || ''));
      if (match) highest = Math.max(highest, Number(match[1]) || 0);
    }
    return '第' + (Math.max(count, highest) + 1) + '稿';
  }

  function currentEditorText(bookId, chapterId) {
    if (state.view === 'editor' && String(state.bookId || '') === String(bookId) && String(state.chapterId || '') === String(chapterId)) {
      var area = document.getElementById('editorArea');
      if (area && typeof area.value === 'string') return area.value;
    }
    return null;
  }

  function saveCurrentAsFinal(bookId, chapterId) {
    var book = findBook(bookId);
    var chapter = book ? findChapterInBook(book, chapterId) : null;
    if (!chapter) {
      showToast('这一章已经不在书架上了，请先同步后再试', 3000);
      return false;
    }
    var content = currentEditorText(bookId, chapterId);
    if (content === null) {
      var draft = state.drafts[chapter.id];
      content = draft && typeof draft.content === 'string' ? draft.content : String(chapter.content || '');
    }
    if (!content.trim()) {
      showToast('正文还是空的，先写一点再存完稿', 2800);
      return false;
    }
    var previousPin = printCopyForChapter(chapter);
    var shouldPin = !previousPin;
    var versionId = newFinalVersionId();
    var label = nextFinalLabel(chapter.id);
    var version = {
      id: versionId,
      chapterId: chapter.id,
      kind: 'final',
      content: content,
      words: countWords(content),
      createdAt: Date.now(),
      label: label
    };
    if (!Array.isArray(state.library.versions)) state.library.versions = [];
    state.library.versions.unshift(version);
    if (shouldPin) {
      chapter.finalVersionId = versionId;
      delete chapter.finalVersionAt;
    }
    state.pendingOps.push({
      opId: newOpId(),
      type: 'saveFinal',
      bookId: book.id,
      chapterId: chapter.id,
      versionId: versionId,
      content: content,
      words: version.words,
      setFinal: shouldPin
    });
    persistNow();
    requestSyncSoon(120);
    updateTopStatus();
    var toast = label + '已存为完稿' + (shouldPin ? '，并定为付印稿' : '；付印稿仍是「' + versionTag(previousPin) + '」');
    if (window.__NW_OFFLINE__ || state.syncError) toast += '，联网后会自动同步';
    showToast(toast, shouldPin ? 2600 : 3400);
    return true;
  }

  function rollbackPin(op) {
    var book = findBook(op.bookId);
    var chapter = book ? findChapterInBook(book, op.chapterId) : null;
    if (!chapter) return;
    if (String(chapter.finalVersionId || '') !== String(op.versionId || '')) return;
    var previousId = String(op.previousVersionId || '');
    var previous = previousId ? findVersionForBook(book, previousId) : null;
    if (previous && String(previous.chapterId) === String(chapter.id)) {
      chapter.finalVersionId = previous.id;
      if (previous.createdAt) chapter.finalVersionAt = previous.createdAt;
    } else {
      delete chapter.finalVersionId;
      delete chapter.finalVersionAt;
    }
  }

  function changePrintCopy(bookId, versionId, pin) {
    var book = findBook(bookId);
    var version = book ? findVersionForBook(book, versionId) : null;
    var chapter = version && book ? findChapterInBook(book, version.chapterId) : null;
    if (!version || !chapter) {
      showToast('这一版已经不在手机里了，正在刷新完稿');
      syncNow('manual');
      return;
    }
    var targetId = pin ? String(version.id) : '';
    var currentId = String(chapter.finalVersionId || '');
    if (currentId === targetId) return;
    if (pin || currentId === String(version.id)) {
      state.pendingOps.push({
        opId: newOpId(),
        type: 'setFinalVersion',
        bookId: book.id,
        chapterId: chapter.id,
        versionId: targetId,
        previousVersionId: currentId
      });
      if (pin) {
        chapter.finalVersionId = version.id;
        delete chapter.finalVersionAt;
      } else {
        delete chapter.finalVersionId;
        delete chapter.finalVersionAt;
      }
    }
    persistNow();
    requestSyncSoon(120);
    updateTopStatus();
    var body = document.querySelector('.versions-body');
    var keepScroll = body ? body.scrollTop : 0;
    renderOverlays();
    var nextBody = document.querySelector('.versions-body');
    if (nextBody && keepScroll) nextBody.scrollTop = keepScroll;
    var nextButton = document.querySelector('.versions-pin-btn');
    if (nextButton && typeof nextButton.focus === 'function') {
      try { nextButton.focus({ preventScroll: true }); } catch (e) { /* older WebView */ }
    }
    showToast(pin ? '已定为付印稿 · ' + versionTag(version) : '已取消付印标记', 2600);
  }

  function collectOutgoingOps() {
    var ops = (state.pendingOps || []).slice();
    var keys = Object.keys(state.drafts || {});
    for (var i = 0; i < keys.length; i += 1) {
      var d = state.drafts[keys[i]];
      if (!d || !d.dirty) continue;
      if (!d.opId) d.opId = newOpId();
      ops.push({
        opId: d.opId,
        type: 'saveChapter',
        bookId: d.bookId,
        bookTitle: d.bookTitle || '',
        chapterId: d.chapterId || keys[i],
        chapterTitle: d.chapterTitle || '',
        baseHash: d.baseHash || '',
        content: d.content == null ? '' : d.content
      });
    }
    return ops;
  }

  function removePendingIfSame(sentOp) {
    var sentKey = JSON.stringify(sentOp);
    for (var i = 0; i < state.pendingOps.length; i += 1) {
      var op = state.pendingOps[i];
      if (op && op.opId === sentOp.opId) {
        if (JSON.stringify(op) === sentKey) state.pendingOps.splice(i, 1);
        return;
      }
    }
  }

  function processResult(op, res) {
    if (!res || typeof res !== 'object') res = { status: 'error', code: 'no-result', message: '电脑没有返回处理结果' };
    if (op.type === 'restoreBackup') {
      if (res.status === 'error') {
        // Keep the imported snapshot and the restore operation on the phone.
        // An older desktop build may not know this operation yet; stop the
        // automatic loop and let the writer retry after updating the desktop.
        state.restoreBlocked = true;
        state.blockSync = true;
        state.syncError = '备份已恢复到手机，但电脑端尚未接受；请更新电脑端后手动同步';
        showToast(state.syncError, 4400);
        return;
      }
      state.restoreBlocked = false;
      removePendingIfSame(op);
      return;
    }
    if (op.type === 'saveChapter') {
      var key = op.chapterId;
      var draft = state.drafts[key] || null;
      if (draft && draft.chapterId && draft.chapterId !== key) draft = state.drafts[draft.chapterId] || draft;
      if (res.status === 'applied' || res.status === 'same' || res.status === 'duplicate') {
        if (draft && draft.opId === op.opId) {
          if (draft.content === op.content) {
            delete state.drafts[op.chapterId];
          } else {
            draft.baseHash = res.baseHash || hashText(op.content);
            draft.opId = newOpId();
            draft.dirty = true;
          }
        }
        return;
      }
      if (res.status === 'conflict') {
        state.conflicts.push({ at: Date.now(), message: res.message || '手机上的版本已另存为冲突副本' });
        if (state.conflicts.length > 20) state.conflicts.shift();
        var newBookId = res.conflictBookId || op.bookId;
        var newChapterId = res.conflictChapterId || op.chapterId;
        if (draft && draft.opId === op.opId) {
          if (draft.content === op.content) {
            delete state.drafts[op.chapterId];
            if (state.view === 'editor' && state.chapterId === op.chapterId) {
              state.bookId = newBookId; state.chapterId = newChapterId; state.retargetPending = true;
            }
            showToast(res.message || '手机上的版本已另存为冲突副本，两份内容都保留了', 3800);
          } else {
            // The writer kept typing while the request was in flight: move the
            // draft onto the fresh conflict copy so the next save applies there.
            delete state.drafts[op.chapterId];
            draft.chapterId = newChapterId;
            draft.bookId = newBookId;
            draft.baseHash = res.baseHash || hashText(op.content);
            draft.opId = newOpId();
            draft.dirty = true;
            draft.chapterTitle = (draft.chapterTitle || '') + '（冲突副本）';
            state.drafts[newChapterId] = draft;
            if (state.view === 'editor' && state.chapterId === op.chapterId) {
              state.bookId = newBookId; state.chapterId = newChapterId; state.retargetPending = true;
            }
            showToast(res.message || '手机上的版本已另存为冲突副本，两份内容都保留了', 3800);
          }
        } else if (!draft) {
          showToast(res.message || '检测到同时修改，电脑已保留两份内容', 3800);
        }
        return;
      }
      // error
      var msg = res.message || '保存章节失败';
      showToast(msg, 3600);
      if (res.code === 'content-too-large') {
        state.syncError = msg;
        state.blockSync = true;
      } else if (draft && draft.opId === op.opId) {
        draft.opId = newOpId();
      }
      return;
    }

    if (op.type === 'saveFinal') {
      if (res.status === 'error') {
        var failedId = String(op.versionId || '');
        var failedChapter = findChapter(op.bookId, op.chapterId);
        state.library.versions = (state.library.versions || []).filter(function (v) { return String(v.id) !== failedId; });
        if (failedChapter && String(failedChapter.finalVersionId || '') === failedId) {
          delete failedChapter.finalVersionId;
          delete failedChapter.finalVersionAt;
        }
        removePendingIfSame(op);
        showToast(res.message || '保存完稿失败', 3600);
        if (res.code === 'content-too-large') {
          state.syncError = res.message || '这一稿太长了';
          state.blockSync = true;
        }
        return;
      }
      removePendingIfSame(op);
      return;
    }

    if (op.type === 'setFinalVersion') {
      if (res.status === 'error') {
        rollbackPin(op);
        removePendingIfSame(op);
        showToast(res.message || '设置付印稿失败', 3600);
        return;
      }
      removePendingIfSame(op);
      return;
    }

    if (op.type === 'reorderChapters') {
      if (res.status === 'error') {
        var reorderBookId = String(op.bookId || '');
        if (res.code === 'bad-op' || res.code === 'bad-id' || res.code === 'book-missing' || res.code === 'order-stale') {
          // 电脑上的章节已经变化（或旧宿主不认得排序）：丢掉这本书的排序，
          // 拉回电脑的真实章序，避免下一次整库拉取之前短暂显示错序。
          state.pendingOps = (state.pendingOps || []).filter(function (item) {
            return !(item && item.type === 'reorderChapters' && String(item.bookId) === reorderBookId);
          });
        }
        showToast(res.message || '章节顺序还没同步到电脑，稍后会自动重试', 3600);
        if (res.code === 'order-stale' || res.code === 'book-missing') {
          state.needFreshPull = true;
          state.syncAgain = true;
        } else if (res.code === 'bad-op') {
          state.syncError = res.message || '手机端版本太旧，请刷新后再试';
          state.blockSync = true;
        }
        return;
      }
      removePendingIfSame(op);
      return;
    }

    if (op.type === 'deleteBook' || op.type === 'deleteChapter' || op.type === 'deleteVersion') {
      if (res.status === 'error') {
        if (res.code === 'book-missing' || res.code === 'chapter-missing' || res.code === 'version-missing') {
          // 目标在电脑上早就不存在了：删除的目的已经达成，不让队列卡住。
          removePendingIfSame(op);
          return;
        }
        var deleteError = res.message || '删除还没同步到电脑，稍后会自动重试';
        if (res.code === 'bad-op') {
          state.syncError = deleteError;
          state.blockSync = true;
        }
        showToast(deleteError, 3600);
        // 其余错误保留这条删除操作，本地也保持已删除，等下次同步重试。
        return;
      }
      removePendingIfSame(op);
      return;
    }

    if (res.status === 'error') {
      showToast(res.message || '同步操作失败', 3400);
      if (res.code === 'bad-op' || res.code === 'bad-id' || res.code === 'book-missing' || res.code === 'chapter-missing') {
        removePendingIfSame(op);
      }
      return;
    }

    removePendingIfSame(op);
    if (op.type === 'createChapter' && res.redirectedBookId && res.bookId && res.bookId !== op.bookId) {
      // The original book vanished on the desktop; the host rescued the chapter
      // into a new book. Follow it if the writer is still looking at it.
      if (state.bookId === op.bookId) state.bookId = res.bookId;
    }
  }

  function handleBatchResults(batch, results) {
    var list = Array.isArray(results) ? results : [];
    var byId = {};
    for (var i = 0; i < list.length; i += 1) if (list[i] && list[i].opId) byId[list[i].opId] = list[i];
    for (var j = 0; j < batch.length; j += 1) {
      var op = batch[j];
      var res = byId[op.opId] || list[j] || { status: 'error', code: 'no-result', message: '电脑没有返回处理结果' };
      try { processResult(op, res); } catch (e) { /* one bad op must not stop the batch */ }
    }
  }

  // 排序已进入离线队列时，整库拉取仍可能带回电脑上的旧章序；在本地重放一次
  // 尚未确认的排序，界面就不会先跳回旧顺序，等服务端确认后再自然落定。
  function reapplyPendingReorders(library) {
    if (!library || !Array.isArray(library.books) || !Array.isArray(state.pendingOps)) return;
    for (var i = 0; i < state.pendingOps.length; i += 1) {
      var op = state.pendingOps[i];
      if (!op || op.type !== 'reorderChapters' || !Array.isArray(op.chapterIds)) continue;
      var book = null;
      for (var b = 0; b < library.books.length; b += 1) {
        if (String(library.books[b].id) === String(op.bookId)) { book = library.books[b]; break; }
      }
      if (!book || !Array.isArray(book.chapters)) continue;
      var byId = {};
      for (var c = 0; c < book.chapters.length; c += 1) byId[String(book.chapters[c].id)] = book.chapters[c];
      var ordered = [];
      var seen = {};
      for (var k = 0; k < op.chapterIds.length; k += 1) {
        var id = String(op.chapterIds[k]);
        if (byId[id] && !seen[id]) { ordered.push(byId[id]); seen[id] = true; }
      }
      for (var rest = 0; rest < book.chapters.length; rest += 1) {
        var chapter = book.chapters[rest];
        if (!seen[String(chapter.id)]) ordered.push(chapter);
      }
      book.chapters = ordered;
      for (var o = 0; o < ordered.length; o += 1) ordered[o].order = o;
    }
  }

  function adoptLibrary(raw) {
    var prevView = state.view;
    var prevChapterId = state.chapterId;
    state.library = normalizeLibrary(raw);
    reapplyPendingReorders(state.library);
    if (prevView === 'editor') {
      var book = findBook(state.bookId);
      var chapter = book ? findChapterInBook(book, prevChapterId) : null;
      var draft = state.drafts[prevChapterId];
      if (chapter && !draft) {
        var area = document.getElementById('editorArea');
        if (area && area.value !== chapter.content) {
          var pos = area.selectionStart || 0;
          area.value = chapter.content;
          try { area.selectionStart = area.selectionEnd = Math.min(pos, area.value.length); } catch (e) { /* ignore */ }
          resetUndoHistory(prevChapterId);
          undoBase[String(prevChapterId)] = chapter.content;
        }
        var titleInput = document.getElementById('editorTitle');
        if (titleInput && document.activeElement !== titleInput && titleInput.value !== (chapter.title || '')) titleInput.value = chapter.title || '';
        fitEditorTitle();
        updateEditorIndicators();
      } else if (!chapter && !draft) {
        state.view = book ? 'book' : 'shelf';
        state.chapterId = null;
        if (!book) state.bookId = null;
        render();
        showToast('正在看的这一章在电脑上被删除了');
      }
    } else if (prevView === 'book') {
      if (!findBook(state.bookId)) { state.view = 'shelf'; state.bookId = null; }
    }
    // Refresh draft titles/ids for drafts that still exist and still map to a live chapter.
    Object.keys(state.drafts).forEach(function (key) {
      var d = state.drafts[key];
      if (!d) return;
      if (d.chapterId && d.chapterId !== key) { state.drafts[d.chapterId] = state.drafts[d.chapterId] || d; delete state.drafts[key]; }
    });
  }

  function syncNow(reason) {
    if (!state.session) return Promise.resolve();
    if (reason === 'manual') {
      state.blockSync = false;
      if (state.authLost) state.syncError = '';
    }
    if (state.blockSync && reason !== 'manual') return Promise.resolve();
    if ((reason === 'tick' || reason === 'debounced') && syncRetryNotBefore && Date.now() < syncRetryNotBefore) return Promise.resolve();
    if (state.syncing) { state.syncAgain = true; return Promise.resolve(); }
    state.syncing = true;
    state.syncAgain = false;
    state.syncError = '';
    updateTopStatus();
    var adoptedAny = false;
    var changedDuring = false;
    var offlineBridge = window.__NW_OFFLINE__;
    var canProbe = !!(offlineBridge && typeof offlineBridge.ensureReachableBase === 'function');
    var hostId = state.session.hostId || '';

    var work = (async function () {
      var networkAttempt = 0;
      try {
        while (true) {
          networkAttempt += 1;
          try {
            // R280：启动、回到前台、网络恢复、手动同步（或上次失败后的重试）时，
            // 先在记住的地址里探测电脑并自动切换；平时健康的 7 秒轮询不额外发 ping。
            if (canProbe && reason !== 'tick') {
              var pickedBase = await offlineBridge.ensureReachableBase(hostId, {});
              if (!pickedBase) {
                var unreachable = networkError(new Error('offline'));
                unreachable.skipSwitch = true;
                throw unreachable;
              }
            }
            var guard = 0;
            var lastBatchSynced = false;
            while (guard < 25) {
              guard += 1;
              var allOps = collectOutgoingOps();
              if (!allOps.length) break;
              var ops = allOps.slice(0, MAX_OPS_PER_REQUEST);
              if (allOps.length > MAX_OPS_PER_REQUEST) state.syncAgain = true;
              var sendsRestore = ops.some(function (op) { return op && op.type === 'restoreBackup'; });
              if (sendsRestore) state.restoreBlocked = true;
              var resp = await apiSigned('/nw/v1/mobile/sync', { lastRev: state.session.rev || '', ops: ops });
              handleBatchResults(ops, resp.results || []);
              if (resp.rev) state.session.rev = resp.rev;
              // If the desktop rejected a whole-library restore, do not let its
              // old snapshot overwrite the backup the writer just chose.
              if (resp.library && !state.restoreBlocked) { adoptedAny = true; adoptLibrary(resp.library); changedDuring = true; }
              var needPullAfterBatch = false;
              if (state.needFreshPull) {
                state.needFreshPull = false;
                state.session.rev = '';
                state.syncAgain = true;
                needPullAfterBatch = true;
              }
              lastBatchSynced = !!resp.rev && !needPullAfterBatch;
              if (!state.restoreBlocked) {
                state.lastSyncAt = Date.now();
                state.session.lastSyncAt = state.lastSyncAt;
                state.authLost = false;
                state.syncError = '';
              }
              persistNow();
              updateTopStatus();
              if (state.blockSync) break;
            }
            // 最后一批操作已随同步拿到最新修订和书库，就不必再空拉一次。
            if (!state.blockSync && !lastBatchSynced) {
              var pull = await apiSigned('/nw/v1/mobile/sync', { lastRev: state.session.rev || '', ops: [] });
              if (pull.rev) state.session.rev = pull.rev;
              if (pull.library) { adoptedAny = true; adoptLibrary(pull.library); changedDuring = true; }
              state.lastSyncAt = Date.now();
              state.session.lastSyncAt = state.lastSyncAt;
              state.authLost = false;
              state.syncError = '';
              persistNow();
            }
            syncBackoffStep = 0;
            syncRetryNotBefore = 0;
            break;
          } catch (error) {
            // 当前地址在请求途中失效（例如 Wi-Fi 悄悄切走）：立刻探测其他已保存地址；
            // 只有确实换到了另一个可用地址才重跑一次，否则如实报错，绝不重复提交同一批操作。
            if (error && error.network && !error.skipSwitch && networkAttempt === 1 && canProbe && reason !== 'tick') {
              var beforeBase = offlineBridge.apiBase;
              var nextBase = await offlineBridge.ensureReachableBase(hostId, { force: true });
              if (nextBase && nextBase !== beforeBase) {
                state.syncError = '';
                state.authLost = false;
                continue;
              }
            }
            throw error;
          }
        }
      } catch (error) {
        state.syncError = humanError(error);
        state.authLost = !!(error && error.status === 401);
        syncRetryNotBefore = Date.now() + SYNC_RETRY_BACKOFF[Math.min(syncBackoffStep, SYNC_RETRY_BACKOFF.length - 1)];
        syncBackoffStep += 1;
      } finally {
        state.syncing = false;
        // R341：成功收包/发完操作的路径已经各自保存；失败时只改了同步状态与退避时间，
        // 不属于书稿指纹。这里不再为一次离线失败重算整本百万字指纹。
        if (state.retargetPending) {
          state.retargetPending = false;
          render();
        } else if (adoptedAny && state.view !== 'editor') {
          render();
          refreshOrganizeOverlay();
        } else {
          updateTopStatus();
        }
        if (forceResync) {
          // R278: 改同步地址时如果正好有旧地址的请求在途，等它结束后立刻用新地址重试一次。
          forceResync = false;
          state.syncAgain = false;
          state.syncError = '';
          state.authLost = false;
          state.blockSync = false;
          syncBackoffStep = 0;
          syncRetryNotBefore = 0;
          requestSyncSoon(120);
        } else if (!state.blockSync && !state.syncError && (state.syncAgain || hasPendingChanges())) {
          state.syncAgain = false;
          requestSyncSoon(350);
        } else if (changedDuring && !state.syncError) {
          // Library refreshed while dirty drafts (typed mid-flight) still exist.
          if (hasPendingChanges() && !state.blockSync) requestSyncSoon(350);
        }
      }
    }());
    syncInFlight = work;
    return work;
  }

  // -------------------------------------------------------------------------
  // actions
  // -------------------------------------------------------------------------

  // R277: single-file offline edition. The downloaded HTML embeds the current
  // hand-written snapshot plus the app; once opened as file:// its localStorage
  // owns all edits, and the sync engine talks to the LAN address baked in at
  // export time. Returning to the LAN therefore resumes the normal sync path.
  function offlineAssetText(path) {
    return fetch(path, { cache: 'no-store' }).then(function (res) {
      if (!res.ok) throw new Error('asset ' + res.status);
      return res.text();
    });
  }

  function offlineAssetBuffer(path) {
    return fetch(path, { cache: 'no-store' }).then(function (res) {
      if (!res.ok) throw new Error('asset ' + res.status);
      return res.arrayBuffer();
    });
  }

  function offlineFontAssets() {
    return Promise.all(EDITOR_FONT_FILES.map(function (entry) {
      return offlineAssetBuffer('/m/fonts/' + entry.file).then(function (buf) {
        return { family: entry.family, data: bytesToBase64(new Uint8Array(buf)) };
      });
    }));
  }

  function buildOfflineHtml(appJs, appCss, loaderJs, snapshot, fontAssets, bootThemeJs) {
    var root = document.documentElement.cloneNode(true);
    root.querySelectorAll('script, link[rel="stylesheet"], link[rel="manifest"], link[rel="icon"]').forEach(function (n) { n.remove(); });
    root.querySelectorAll('[data-nw-offline]').forEach(function (n) { n.remove(); });
    root.removeAttribute('class');
    var head = root.querySelector('head');
    // R334: the exported page must paint the same theme as the app it carries,
    // even before the loader has restored the large inline stylesheet and script.
    var themeBoot = document.createElement('script');
    themeBoot.id = 'nwOfflineTheme';
    themeBoot.setAttribute('data-nw-offline', '1');
    themeBoot.textContent = bootThemeJs || '';
    head.appendChild(themeBoot);
    var style = document.createElement('style');
    style.id = 'nwOfflineStyle';
    style.setAttribute('data-nw-offline', '1');
    head.appendChild(style);
    var app = root.querySelector('#app');
    if (app) {
      app.innerHTML = '<div class="boot-screen"><div class="boot-mark">精</div><div class="boot-text">正在打开手稿…</div></div>';
    }
    var toast = root.querySelector('#toast');
    if (toast) { toast.textContent = ''; toast.className = 'toast'; toast.removeAttribute('style'); }
    var modal = root.querySelector('#modalRoot');
    if (modal) modal.innerHTML = '';
    var liveState = snapshot.state || {};
    var storedState = {
      v: 1,
      savedAt: Number(snapshot.exportedAt) || Date.now(),
      session: liveState.session,
      library: liveState.library || { version: 1, updatedAt: 0, books: [], versions: [] },
      drafts: liveState.drafts && typeof liveState.drafts === 'object' ? liveState.drafts : {},
      pendingOps: Array.isArray(liveState.pendingOps) ? liveState.pendingOps : [],
      conflicts: Array.isArray(liveState.conflicts) ? liveState.conflicts : [],
      lastSyncAt: Number(liveState.lastSyncAt) || 0
    };
    var seed = {
      v: 1,
      exportedAt: snapshot.exportedAt,
      assetsAt: snapshot.assetsAt,
      apiBase: snapshot.apiBase,
      hostName: snapshot.hostName || '',
      css: appCss,
      js: appJs,
      fonts: [],
      state: storedState
    };
    // R340: keep the font bytes in inert script blocks, not in the JSON seed.
    // Startup then skips a ~13 MB JSON parse and the matching three CSS rules;
    // loader.ensureFont(family) injects one face only when the writer picks it.
    var fontMeta = [];
    var fontNodes = [];
    var fontList = Array.isArray(fontAssets) ? fontAssets : [];
    for (var f = 0; f < fontList.length; f += 1) {
      var font = fontList[f];
      if (!font || typeof font.family !== 'string' || typeof font.data !== 'string' ||
          font.data.length < 10000 || font.data.indexOf('<') >= 0) continue;
      fontMeta.push({ family: font.family });
      var fontNode = document.createElement('script');
      fontNode.type = 'application/octet-stream';
      fontNode.setAttribute('data-nw-offline', '1');
      fontNode.setAttribute('data-nw-offline-font', font.family);
      fontNode.textContent = font.data;
      fontNodes.push(fontNode);
    }
    seed.fonts = fontMeta;
    var seedEl = document.createElement('script');
    seedEl.type = 'application/json';
    seedEl.id = 'nwOfflineSeed';
    seedEl.setAttribute('data-nw-offline', '1');
    // Escape '<' so manuscript text can never terminate the JSON script block.
    seedEl.textContent = JSON.stringify(seed).replace(/</g, '\\u003c');
    var boot = document.createElement('script');
    boot.setAttribute('data-nw-offline', '1');
    boot.setAttribute('data-nw-offline-boot', '1');
    boot.textContent = loaderJs;
    var body = root.querySelector('body');
    if (!body) body = root.appendChild(document.createElement('body'));
    for (var fn = 0; fn < fontNodes.length; fn += 1) body.appendChild(fontNodes[fn]);
    body.appendChild(seedEl);
    body.appendChild(boot);
    return '<!doctype html>\n' + root.outerHTML;
  }

  function downloadOfflineFile() {
    if (state.exporting) return;
    if (window.__NW_OFFLINE__) { showToast('你现在用的已经是离线版'); return; }
    if (!state.session || !state.session.secret || !state.session.deviceId) { showToast('请先完成配对再下载离线版'); return; }
    state.exporting = true;
    state.sheetOpen = false;
    renderOverlays();
    var apiBase = window.location.origin.replace(/\/+$/, '');
    Promise.all([
      offlineAssetText('/m/app.js'),
      offlineAssetText('/m/style.css'),
      offlineAssetText('/m/offline-loader.js'),
      offlineAssetText('/m/boot-theme.js'),
      offlineFontAssets()
    ]).then(function (parts) {
      persistNow();
      var snapshotState = JSON.parse(JSON.stringify(state));
      snapshotState.exporting = false;
      snapshotState.sheetOpen = false;
      snapshotState.modal = null;
      snapshotState.syncing = false;
      snapshotState.syncError = '';
      snapshotState.authLost = false;
      snapshotState.blockSync = false;
      if (snapshotState.view === 'editor' && !(snapshotState.bookId && findChapter(snapshotState.bookId, snapshotState.chapterId))) {
        snapshotState.view = snapshotState.bookId && findBook(snapshotState.bookId) ? 'book' : 'shelf';
      }
      var now = Date.now();
      var html = buildOfflineHtml(parts[0], parts[1], parts[2], {
        exportedAt: now,
        assetsAt: now,
        apiBase: apiBase,
        hostName: state.session.hostName || '',
        state: snapshotState
      }, parts[4], parts[3]);
      var blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = '精神空间离线版.html';
      a.style.display = 'none';
      (document.body || document.documentElement).appendChild(a);
      a.click();
      setTimeout(function () {
        try { a.remove(); } catch (e) { /* ignore */ }
        try { URL.revokeObjectURL(url); } catch (e2) { /* ignore */ }
      }, 4000);
      state.exporting = false;
      renderOverlays();
      showToast('离线版已生成，保存到手机后即可随时打开');
    }).catch(function () {
      state.exporting = false;
      renderOverlays();
      showToast('离线版导出失败，请确认连接着电脑后重试');
    });
  }

  function doUnpair() {
    state.modal = null;
    state.sheetOpen = false;
    clearAutoBackupStorage();
    state.session = null;
    state.library = { version: 1, updatedAt: 0, books: [], versions: [] };
    state.drafts = {};
    state.pendingOps = [];
    state.conflicts = [];
    state.view = 'shelf';
    state.bookId = null;
    state.chapterId = null;
    resetUndoHistory();
    state.syncError = '';
    state.authLost = false;
    state.blockSync = false;
    state.lastSyncAt = 0;
    state.token = '';
    try { window.localStorage.removeItem(STORAGE_KEY); } catch (e) { /* ignore */ }
    collapseHistoryToRoot();
    renderOverlays();
    render();
    showToast('已断开这台手机');
  }

  function handleAction(action, el) {
    // Lazy declarations keep older WebViews happy about function hoisting.
    if (action === 'font-dec') { adjustEditorFontSize(-1); return; }
    if (action === 'font-inc') { adjustEditorFontSize(1); return; }
    if (action === 'font-reset') { resetEditorFontSize(); return; }
    if (action === 'toggle-theme') { toggleTheme(); return; }
    if (action === 'sync') { syncNow('manual'); return; }
    if (action === 'import-auto-backup') { openAutoBackupPicker(); return; }
    if (action === 'go-shelf') {
      var shelfFromEditor = state.view === 'editor';
      state.view = 'shelf'; state.bookId = null; state.chapterId = null;
      render(); resetViewScroll();
      collapseHistoryToRoot();
      persistNow();
      if (shelfFromEditor && state.session && hasPendingChanges()) syncNow('leave-editor');
      return;
    }
    if (action === 'open-font-picker') {
      if (state.view !== 'editor') return;
      state.modal = { type: 'fontPicker' };
      renderOverlays();
      return;
    }
    if (action === 'pick-editor-font') {
      var pickedFont = editorFontById(el.getAttribute('data-font') || '');
      if (!pickedFont) return;
      setEditorFontFamily(pickedFont.id);
      state.modal = null;
      renderOverlays();
      var fontBtn = document.getElementById('editorFontBtn');
      if (fontBtn) {
        fontBtn.textContent = pickedFont.label;
        fontBtn.setAttribute('aria-label', '选择正文字体，当前' + pickedFont.label);
        fontBtn.setAttribute('title', '正文字体 · ' + pickedFont.label);
      }
      queueEditorCaret(true);
      return;
    }
    if (action === 'open-book') {
      var bid = el.getAttribute('data-book');
      if (!findBook(bid)) { showToast('这本书已经不在书架上了'); syncNow('manual'); return; }
      state.bookId = bid; state.chapterId = null; state.view = 'book';
      pushOrReplaceViewHistory();
      render(); resetViewScroll();
      return;
    }
    if (action === 'open-chapter') {
      var cb = el.getAttribute('data-book');
      var cc = el.getAttribute('data-chapter');
      if (!findChapter(cb, cc)) { showToast('这一章已经不在书架上了'); syncNow('manual'); return; }
      state.bookId = cb; state.chapterId = cc; state.view = 'editor';
      pushOrReplaceViewHistory();
      render(); resetViewScroll();
      return;
    }
    if (action === 'back-book') {
      var backFromEditor = state.view === 'editor';
      state.view = state.bookId && findBook(state.bookId) ? 'book' : 'shelf';
      if (state.view === 'shelf') state.bookId = null;
      state.chapterId = null;
      render(); resetViewScroll();
      persistNow();
      if (backFromEditor) {
        if (state.view === 'shelf') {
          collapseHistoryToRoot();
        } else {
          var backHist = window.history.state;
          if (historyMarked(backHist) && backHist.layer === 'view' && backHist.depth > 0) {
            try { window.history.back(); } catch (e) { replaceCurrentViewHistory(); }
          } else {
            // 没有可退的视图记录（极少数恢复异常的情况）：现场补一层根书架再放书视图。
            try {
              window.history.replaceState(baseHistoryEntry(), '');
              window.history.pushState(historyEntry('view', 1), '');
            } catch (e) { /* ignore */ }
          }
        }
      }
      if (state.session && hasPendingChanges()) syncNow('leave-editor');
      return;
    }
    if (action === 'new-book') {
      state.sheetOpen = false;
      state.modal = { type: 'newBook', focusId: 'newBookTitle' };
      renderOverlays();
      return;
    }
    if (action === 'open-book-menu') {
      var menuId = el.getAttribute('data-book') || state.bookId;
      if (!findBook(menuId)) { showToast('这本书已经不在书架上了'); syncNow('manual'); return; }
      state.sheetOpen = false;
      state.modal = { type: 'bookMenu', bookId: menuId };
      renderOverlays();
      return;
    }
    if (action === 'open-export') {
      var exportId = el.getAttribute('data-book') || state.bookId;
      if (!findBook(exportId)) { showToast('这本书已经不在书架上了'); return; }
      state.sheetOpen = false;
      state.modal = { type: 'exportBook', bookId: exportId };
      renderOverlays();
      return;
    }
    if (action === 'export-format') {
      exportBookFromUi(el.getAttribute('data-book') || state.bookId, el.getAttribute('data-format') || 'txt');
      return;
    }
    if (action === 'open-find-replace' || action === 'open-chapter-order') {
      var organizeId = el.getAttribute('data-book') || state.bookId;
      var organizeBook = findBook(organizeId);
      if (!organizeBook) { showToast('这本书已经不在书架上了', 2800); syncNow('manual'); return; }
      if (!Array.isArray(organizeBook.chapters) || !organizeBook.chapters.length) {
        showToast(action === 'open-chapter-order' ? '还没有章节可以排序' : '还没有章节可以查找', 2600);
        return;
      }
      state.sheetOpen = false;
      state.modal = {
        type: 'organize',
        bookId: organizeId,
        tab: action === 'open-chapter-order' ? 'order' : 'find',
        query: '',
        replace: '',
        focusId: action === 'open-find-replace' ? 'bookFindInput' : null
      };
      renderOverlays();
      return;
    }
    if (action === 'organize-replace-all') {
      var replaceModal = state.modal;
      if (!replaceModal || replaceModal.type !== 'organize') return;
      requestOrganizeReplace();
      return;
    }
    if (action === 'organize-confirm-cancel') { cancelOrganizeReplace(); return; }
    if (action === 'organize-confirm-replace') {
      var confirmModal = state.modal;
      if (!confirmModal || confirmModal.type !== 'organize' || !confirmModal.confirm) return;
      var confirmPlan = confirmModal.confirm;
      confirmModal.confirm = null;
      confirmModal.focusId = '';
      confirmModal.selectAll = false;
      renderOverlays();
      replaceAllInBook(confirmModal.bookId, confirmPlan.scope === 'chapter' ? confirmPlan.chapterId : null);
      return;
    }
    if (action === 'organize-toggle-chapter') {
      var toggleModal = state.modal;
      if (!toggleModal || toggleModal.type !== 'organize' || toggleModal.tab === 'order' || toggleModal.confirm) return;
      var toggleId = String(el.getAttribute('data-chapter') || '');
      if (!toggleId) return;
      toggleModal.expandedChapterId = String(toggleModal.expandedChapterId || '') === toggleId ? '' : toggleId;
      updateOrganizeResults(true);
      return;
    }
    if (action === 'organize-open-hit') {
      var hitModal = state.modal;
      if (!hitModal || hitModal.type !== 'organize') return;
      openOrganizeHit(el.getAttribute('data-book') || hitModal.bookId, el.getAttribute('data-chapter'), Number(el.getAttribute('data-offset')) || 0);
      return;
    }
    if (action === 'move-chapter') {
      var moveModal = state.modal;
      if (!moveModal || moveModal.type !== 'organize' || moveModal.tab !== 'order') return;
      var moveDir = Number(el.getAttribute('data-dir')) === -1 ? -1 : 1;
      moveChapterInOrder(el.getAttribute('data-book') || moveModal.bookId, el.getAttribute('data-chapter'), moveDir);
      return;
    }
    if (action === 'save-final') {
      saveCurrentAsFinal(el.getAttribute('data-book') || state.bookId, el.getAttribute('data-chapter') || state.chapterId);
      return;
    }
    if (action === 'pin-version') {
      var pinModal = state.modal;
      if (!pinModal || pinModal.type !== 'versions') return;
      changePrintCopy(pinModal.bookId, el.getAttribute('data-version') || pinModal.versionId || '', el.getAttribute('data-pin') === '1');
      return;
    }
    if (action === 'open-versions') {
      var versionsId = el.getAttribute('data-book') || state.bookId;
      if (!findBook(versionsId)) { showToast('这本书已经不在书架上了'); syncNow('manual'); return; }
      state.sheetOpen = false;
      state.modal = { type: 'versions', bookId: versionsId };
      renderOverlays();
      return;
    }
    if (action === 'open-version') {
      var vModal = state.modal;
      if (!vModal || vModal.type !== 'versions') return;
      var versionBook = findBook(vModal.bookId);
      var versionId = el.getAttribute('data-version') || '';
      if (!versionBook || !findVersionForBook(versionBook, versionId)) {
        showToast('这一版已经不在手机里了，正在刷新完稿');
        syncNow('manual');
        return;
      }
      state.modal = { type: 'versions', bookId: vModal.bookId, versionId: versionId };
      renderOverlays();
      var versionBody = document.querySelector('.versions-body');
      if (versionBody) versionBody.scrollTop = 0;
      return;
    }
    if (action === 'versions-list') {
      var backModal = state.modal;
      if (!backModal || backModal.type !== 'versions') return;
      state.modal = { type: 'versions', bookId: backModal.bookId };
      renderOverlays();
      return;
    }
    if (action === 'new-chapter') { createChapter(); return; }
    if (action === 'open-menu') {
      state.sheetOpen = true;
      renderOverlays();
      return;
    }
    if (action === 'offline-use-addr') {
      var useOffline = window.__NW_OFFLINE__;
      var useBase = el.getAttribute('data-addr') || '';
      if (!useOffline || typeof useOffline.setApiBase !== 'function') return;
      var selectedBase = useOffline.setApiBase(useBase);
      if (!selectedBase) { showToast('这个地址格式不对', 2800); return; }
      state.sheetOpen = false;
      state.syncError = '';
      state.authLost = false;
      state.blockSync = false;
      if (state.syncing) forceResync = true;
      renderOverlays();
      showToast('已切换到 ' + selectedBase.replace(/^https?:\/\//, '') + '，正在连接电脑…', 3000);
      syncNow('manual');
      return;
    }
    if (action === 'offline-remove-addr') {
      var removeOffline = window.__NW_OFFLINE__;
      if (!removeOffline || typeof removeOffline.removeApiBase !== 'function') return;
      var removeBase = el.getAttribute('data-addr') || '';
      var addrRow = el.closest ? el.closest('.addr-item') : null;
      el.disabled = true;
      var finishAddrRemove = function () {
        addrRow = null;
        var removed = removeOffline.removeApiBase(removeBase);
        if (!removed || !removed.ok) {
          showToast(removed && removed.reason === 'last' ? '至少要保留一个同步地址' : '这个地址已经不在列表里了', 2800);
          renderOverlays();
          return;
        }
        if (removed.switched) {
          state.syncError = '';
          state.authLost = false;
          state.blockSync = false;
          if (state.syncing) forceResync = true;
        }
        renderOverlays();
        showToast(removed.switched ? '已删除地址，切换到 ' + String(removed.base).replace(/^https?:\/\//, '') : '已删除地址', 2800);
        if (removed.switched) syncNow('manual');
      };
      var reduceMotion = false;
      try { reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { /* ignore */ }
      if (addrRow && !reduceMotion) {
        addrRow.classList.add('is-removing');
        setTimeout(finishAddrRemove, 190);
      } else {
        finishAddrRemove();
      }
      return;
    }
    if (action === 'offline-download') { downloadOfflineFile(); return; }
    if (action === 'sheet-repair') {
      state.sheetOpen = false;
      state.modal = { type: 'repair' };
      renderOverlays();
      return;
    }
    if (action === 'sheet-unpair') {
      state.sheetOpen = false;
      state.modal = { type: 'unpair' };
      renderOverlays();
      return;
    }
    if (action === 'modal-close') { closeModal(); return; }
    if (action === 'close-sheet') { closeSheet(); return; }
    if (action === 'confirm-unpair') { doUnpair(); return; }
    if (action === 'ask-delete-chapter') {
      openDeleteDialog('chapter', el.getAttribute('data-book') || state.bookId, el.getAttribute('data-chapter') || state.chapterId, '');
      return;
    }
    if (action === 'ask-delete-version') {
      var deleteModal = state.modal;
      if (!deleteModal || deleteModal.type !== 'versions') return;
      openDeleteDialog('version', el.getAttribute('data-book') || deleteModal.bookId, '', el.getAttribute('data-version') || deleteModal.versionId || '');
      return;
    }
    if (action === 'confirm-delete') { confirmDeleteDialog(); return; }
    if (action === 'cancel-delete') { cancelDeleteDialog(); return; }
    if (action === 'pair-retry') {
      if (state.token) pairWithToken(state.token); else render();
      return;
    }
  }

  // R287：触屏上有时会在 click 到来前先发生一次 focusout，标点栏随之被
  // setTyping(false) 隐藏，于是那一次 Tab/标点“不灵”。现在 pointerdown 就
  // 立即执行并阻止按钮抢走正文焦点；随后的 click 仅作键盘/脚本点击的兜底。
  document.addEventListener('pointerdown', function (ev) {
    var target = ev.target;
    if (!target || !target.closest) return;
    if (!target.closest('.punct-bar')) return;
    if (ev.isPrimary === false) return;
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    ev.preventDefault();
    var btn = target.closest('.punct-key');
    if (!btn) { lastPunctPointer.btn = null; return; }
    if (btn.disabled) { lastPunctPointer.btn = null; return; }
    lastPunctPointer.btn = btn;
    lastPunctPointer.at = Date.now();
    activatePunctButton(btn);
  }, { passive: false });

  document.addEventListener('mousedown', function (ev) {
    var target = ev.target;
    if (target && target.closest && target.closest('.punct-bar, .punct-key, .font-ctl')) ev.preventDefault();
  }, false);

  document.addEventListener('click', function (ev) {
    var target = ev.target;
    if (Date.now() < longPressClickGuardUntil) {
      var guardedRow = longPressClickGuardRow;
      longPressClickGuardUntil = 0;
      longPressClickGuardRow = null;
      // 长按后浏览器补发的 click 只吞在原来那一行上；弹窗里的
      // 取消/删除按钮仍是用户的下一次点击，不能被误吞。
      if (guardedRow && target && target.closest && target.closest('.chapter-row, .book-row') === guardedRow) {
        ev.preventDefault();
        ev.stopPropagation();
        return;
      }
    }
    var punctEl = target && target.closest ? target.closest('.punct-key') : null;
    if (punctEl) {
      ev.preventDefault();
      if (punctEl.disabled) return;
      var now = Date.now();
      if (ev.isTrusted && lastPunctPointer.btn === punctEl && now - lastPunctPointer.at < 1000) {
        lastPunctPointer.btn = null; lastPunctPointer.at = 0;
        return;
      }
      lastPunctPointer.btn = null; lastPunctPointer.at = 0;
      activatePunctButton(punctEl);
      return;
    }
    var actionEl = target && target.closest ? target.closest('[data-action]') : null;
    if (actionEl) {
      ev.preventDefault();
      handleAction(actionEl.getAttribute('data-action'), actionEl);
      return;
    }
    if (target && target.classList && target.classList.contains('sheet-overlay')) {
      state.sheetOpen = false; renderOverlays();
      return;
    }
    if (target && target.classList && target.classList.contains('modal-overlay')) {
      state.modal = null; renderOverlays();
    }
  });

  // R307：长按书（列表）或章节进入删除确认。移动超过 10px 或 pointercancel
  // 就当作滚动，不触发；触发后的那次 click 会被吞掉，避免顺手打开书/章。
  function cancelRowLongPress() {
    if (!longPress) return;
    if (longPress.timer) { clearTimeout(longPress.timer); longPress.timer = null; }
    if (longPress.row && longPress.row.classList) longPress.row.classList.remove('is-pressing');
    longPress = null;
  }

  document.addEventListener('pointerdown', function (ev) {
    if (state.modal || state.sheetOpen) return;
    if (ev.isPrimary === false) return;
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    var target = ev.target;
    if (!target || !target.closest) return;
    if (target.closest('.punct-bar')) return;
    var row = target.closest('.chapter-row[data-action="open-chapter"], .book-row[data-action="open-book"]');
    if (!row) return;
    cancelRowLongPress();
    var press = {
      row: row,
      pointerId: ev.pointerId,
      x: ev.clientX,
      y: ev.clientY,
      fired: false,
      timer: null
    };
    row.classList.add('is-pressing');
    press.timer = setTimeout(function () {
      press.timer = null;
      if (!longPress || longPress !== press) return;
      press.fired = true;
      longPressClickGuardUntil = Date.now() + 1400;
      longPressClickGuardRow = row;
      row.classList.remove('is-pressing');
      var kind = row.classList.contains('chapter-row') ? 'chapter' : 'book';
      openDeleteDialog(kind, row.getAttribute('data-book') || state.bookId, row.getAttribute('data-chapter') || '', '');
    }, 520);
    longPress = press;
  }, { passive: true });

  document.addEventListener('pointermove', function (ev) {
    if (!longPress || longPress.fired || ev.pointerId !== longPress.pointerId) return;
    if (Math.abs(ev.clientX - longPress.x) > 10 || Math.abs(ev.clientY - longPress.y) > 10) cancelRowLongPress();
  }, { passive: true });
  document.addEventListener('pointerup', function (ev) {
    if (longPress && (ev.pointerId == null || ev.pointerId === longPress.pointerId)) cancelRowLongPress();
  }, { passive: true });
  document.addEventListener('pointercancel', cancelRowLongPress, { passive: true });
  window.addEventListener('blur', cancelRowLongPress);
  document.addEventListener('contextmenu', function (ev) {
    var target = ev.target;
    if (target && target.closest && target.closest('.book-row, .chapter-row')) ev.preventDefault();
  });

  document.addEventListener('submit', function (ev) {
    var form = ev.target;
    if (!form || !form.id) return;
    if (form.id === 'offlineAddrForm') {
      ev.preventDefault();
      var addrInput = document.getElementById('offlineAddrInput');
      var rawAddr = String(addrInput && addrInput.value ? addrInput.value : '').trim();
      var offlineBridge = window.__NW_OFFLINE__;
      var setter = offlineBridge && offlineBridge.setApiBase;
      if (typeof setter !== 'function') return;
      var knownBefore = typeof offlineBridge.getApiBases === 'function' ? offlineBridge.getApiBases() : [];
      var nextBase = setter(rawAddr);
      if (!nextBase) {
        showToast('地址格式不对，例如 192.168.1.20:41288', 3200);
        if (addrInput) { try { addrInput.focus(); addrInput.select(); } catch (e) { /* ignore */ } }
        return;
      }
      var wasKnown = knownBefore.indexOf(nextBase) >= 0;
      state.sheetOpen = false;
      state.syncError = '';
      state.authLost = false;
      state.blockSync = false;
      if (state.syncing) forceResync = true;
      renderOverlays();
      showToast((wasKnown ? '已切换到 ' : '已添加并切换到 ') + nextBase.replace(/^https?:\/\//, '') + '，正在连接电脑…', 3200);
      syncNow('manual');
      return;
    }
    if (form.id === 'newBookForm') {
      ev.preventDefault();
      var titleInput = document.getElementById('newBookTitle');
      var title = String(titleInput && titleInput.value ? titleInput.value : '').trim();
      if (!title) { showToast('给新书起个名字吧'); if (titleInput) titleInput.focus(); return; }
      createBook(title, '');
      return;
    }
  });

  document.addEventListener('input', function (ev) {
    var t = ev.target;
    if (!t || !t.id) return;
    if (t.id === 'editorArea') onContentInput(t);
    else if (t.id === 'editorTitle') onTitleInput(t);
    else if (t.id === 'bookTitleInput') onBookTitleInput(t);
    else if (t.id === 'bookFindInput' || t.id === 'bookReplaceInput') {
      var inputModal = state.modal;
      var previousQuery = inputModal && inputModal.type === 'organize' ? String(inputModal.query || '') : '';
      syncOrganizeInputs();
      if (t.id === 'bookFindInput' && inputModal && inputModal.type === 'organize' && String(inputModal.query || '') !== previousQuery) {
        inputModal.expandedChapterId = '';
      }
      if (organizeInputTimer) clearTimeout(organizeInputTimer);
      organizeInputTimer = setTimeout(function () {
        organizeInputTimer = null;
        var pendingModal = state.modal;
        if (!pendingModal || pendingModal.type !== 'organize' || pendingModal.tab === 'order' || pendingModal.confirm) return;
        updateOrganizeResults();
      }, 160);
    }
  });
  document.addEventListener('input', function (ev) {
    if (ev.target && ev.target.id === 'editorArea') {
      caretTapY = null; caretKeyAffinity = '';
      queueEditorCaret(true);
    }
  });
  // R287：原生键入、退格、粘贴、剪切以及输入法落字前的快照。
  document.addEventListener('beforeinput', function (ev) {
    var t = ev.target;
    if (!t || t.id !== 'editorArea') return;
    if (composingEditor) return;
    if (ev.inputType === 'insertCompositionText' || ev.inputType === 'deleteCompositionText') return;
    if (ev.inputType === 'historyUndo' || ev.inputType === 'historyRedo') return;
    captureUndoSnapshot(t, state.chapterId, false);
  });
  document.addEventListener('compositionstart', function (ev) {
    if (!ev.target || ev.target.id !== 'editorArea') return;
    composingEditor = true;
    caretTapY = null; caretKeyAffinity = '';
    document.documentElement.classList.add('is-composing');
    hideEditorCaret();
    captureUndoSnapshot(ev.target, state.chapterId, false);
  });
  document.addEventListener('compositionend', function (ev) {
    if (ev.target && ev.target.id === 'editorTitle') fitEditorTitle();
    if (!ev.target || ev.target.id !== 'editorArea') return;
    composingEditor = false;
    document.documentElement.classList.remove('is-composing');
    queueEditorCaret(true);
  });
  // R329：软折行交界处，点按在哪一行就把光标放在哪一行；左移或 Home 到行首时优先下一行。
  document.addEventListener('pointerdown', function (ev) {
    var t = ev.target;
    if (!t || t.id !== 'editorArea' || ev.isPrimary === false) return;
    if (ev.pointerType === 'mouse' && ev.button !== 0) return;
    var rect = t.getBoundingClientRect();
    caretTapY = ev.clientY - rect.top + t.scrollTop;
    caretKeyAffinity = '';
  }, { passive: true });
  document.addEventListener('keyup', function (ev) {
    if (ev.target && ev.target.id === 'editorArea') queueEditorCaret(true);
  });
  document.addEventListener('click', function (ev) {
    if (ev.target && ev.target.id === 'editorArea') queueEditorCaret(true);
  });
  document.addEventListener('selectionchange', function () {
    var active = null;
    try { active = document.activeElement; } catch (e) { /* ignore */ }
    if (active && active.id === 'editorArea') queueEditorCaret(true);
  });
  document.addEventListener('scroll', function (ev) {
    if (ev.target && ev.target.id === 'editorArea') syncEditorCaretOnScroll();
  }, true);

  document.addEventListener('keydown', function (ev) {
    if (ev.target && ev.target.id === 'editorArea') {
      // 左移或跳到行首时，若恰好落在两行交界，应停在下一行行首；其他按键以原生选区为准。
      caretTapY = null;
      if (!ev.isComposing && !ev.ctrlKey && !ev.metaKey && !ev.altKey && (ev.key === 'ArrowLeft' || ev.key === 'Home')) caretKeyAffinity = 'downstream';
      else caretKeyAffinity = '';
    }
    if (ev.key === 'Escape') {
      if (state.modal) { closeModal(); }
      else if (state.sheetOpen) { state.sheetOpen = false; renderOverlays(); }
    }
    if ((ev.key === 'Enter' || ev.key === ' ') && ev.target && ev.target.getAttribute && ev.target.getAttribute('data-action')) {
      var a = ev.target.getAttribute('data-action');
      if (a === 'open-book' || a === 'open-chapter') {
        ev.preventDefault();
        handleAction(a, ev.target);
      }
    }
    if (ev.key === 'Enter' && ev.target && ev.target.id === 'bookTitleInput' && !ev.isComposing) {
      ev.preventDefault();
      ev.target.blur();
    }
    if (ev.key === 'Enter' && ev.target && ev.target.id === 'editorTitle' && !ev.isComposing && ev.keyCode !== 229) {
      ev.preventDefault();
      fitEditorTitle();
      ev.target.blur();
    }
  });
  document.addEventListener('focusout', function (ev) {
    if (ev.target && ev.target.id === 'bookTitleInput') finishBookTitleEdit(ev.target);
    if (ev.target && ev.target.id === 'editorArea') {
      caretTapY = null; caretKeyAffinity = '';
      queueEditorCaret(false);
    }
  });

  window.addEventListener('online', function () { if (state.session) syncNow('online'); });
  window.addEventListener('focus', function () { if (state.session) syncNow('focus'); });

  // R280：离线版同步引擎在已保存地址之间自动切换后，给用户一个简短提示。
  // 不在此时重绘设置面板，避免冲掉用户正在输入的新地址。
  window.addEventListener('nw-api-base-change', function (ev) {
    var detail = (ev && ev.detail) || {};
    if (!detail.auto || !detail.base) return;
    updateTopStatus();
    var shownBase = String(detail.base).replace(/^https?:\/\//, '');
    showToast((detail.reason === 'discover' ? '已自动找到电脑并切换到 ' : '已自动切换到 ') + shownBase, 3200);
  });
  window.addEventListener('nw-offline-assets-updated', function () {
    showToast('已获取新版界面，下次打开生效', 3600);
  });

  document.addEventListener('visibilitychange', function () {
    if (!state.session) return;
    if (document.visibilityState === 'hidden') {
      persistNow();
      flushAutoBackup();
      if (hasPendingChanges()) syncNow('hidden');
    } else {
      syncNow('visible');
    }
  });

  window.addEventListener('pagehide', function () {
    persistNow();
    flushAutoBackup();
    if (state.session && hasPendingChanges()) syncNow('pagehide');
  });
  window.addEventListener('popstate', onHistoryPop);

  // -------------------------------------------------------------------------
  // boot
  // -------------------------------------------------------------------------

  function restoreWebAutoBackupAtBoot() {
    if (!webAutoBackupAvailable()) return;
    readWebAutoBackupRaw().then(function (raw) {
      if (!raw || state.session || tokenFromHash()) return;
      var data = parseStoredState(raw);
      if (!data) return;
      autoBackupRestored = true;
      state.session = data.session;
      state.library = normalizeLibrary(data.library);
      state.drafts = data.drafts && typeof data.drafts === 'object' ? data.drafts : {};
      state.pendingOps = Array.isArray(data.pendingOps) ? data.pendingOps : [];
      state.conflicts = Array.isArray(data.conflicts) ? data.conflicts : [];
      state.lastSyncAt = data.lastSyncAt || data.session.lastSyncAt || 0;
      state.view = 'shelf'; state.bookId = null; state.chapterId = null;
      state.booted = true;
      try { window.localStorage.setItem(STORAGE_KEY, raw); } catch (e) { /* quota */ }
      try { window.history.replaceState(baseHistoryEntry(), ''); } catch (e2) { /* ignore */ }
      render();
      showToast('已从本机自动备份恢复', 3000);
      persistNow();
      setTimeout(function () { syncNow('backup-restore'); }, 150);
    });
  }

  function boot() {
    if (state.booted) return;
    state.booted = true;
    var saved = loadLocal();
    // R341：只有当前版本亲自规范化并成功保存的快照才可跳过启动重写；旧版/新离线种子仍迁移一次。
    var skipBootPersist = !!(saved && saved.session && !autoBackupRestored && isLocallyCanonical(saved));
    var historyDepthToKeep = 0;
    if (saved) {
      state.session = saved.session;
      state.library = normalizeLibrary(saved.library);
      state.drafts = saved.drafts && typeof saved.drafts === 'object' ? saved.drafts : {};
      state.pendingOps = Array.isArray(saved.pendingOps) ? saved.pendingOps : [];
      state.conflicts = Array.isArray(saved.conflicts) ? saved.conflicts : [];
      state.lastSyncAt = saved.lastSyncAt || saved.session.lastSyncAt || 0;
      state.view = 'shelf'; state.bookId = null; state.chapterId = null;
      if (skipBootPersist) {
        // R341：当前版本保存的信封里已经包含稳定内容指纹（savedAt/lastSyncAt 之前的部分之外）；
        // 复用这段字符串作为热启基线，首次同步只改时间或状态时不必重新序列化整本书。
        var fpStart = lastLoadedLocalRaw.indexOf('"session":');
        if (fpStart > 0) lastPersistedFingerprint = '{' + lastLoadedLocalRaw.slice(fpStart);
      }
    }
    lastLoadedLocalRaw = '';
    var token = tokenFromHash();
    var previousHistory = window.history.state;
    var dropRestoredOverlay = false;
    if (saved && state.session && !token && historyMarked(previousHistory)) {
      // 刷新/安卓 WebView 进程被系统回收后恢复页面：沿用当前历史记录恢复所在视图，
      // 让系统返回键仍从当前位置逐级后退；若书/章已不存在则 normalized 会兜底。
      var restoredView = normalizedViewFromHistory(previousHistory);
      state.view = restoredView.view;
      state.bookId = restoredView.bookId;
      state.chapterId = restoredView.chapterId;
      if (previousHistory.layer === 'overlay' && previousHistory.depth > 0) {
        // 刷新时正停在浮层记录上：浮层不恢复，退回它下面那层视图记录（不要复制一层）。
        historyDepthToKeep = previousHistory.depth - 1;
        dropRestoredOverlay = true;
      } else {
        historyDepthToKeep = previousHistory.depth > 0 ? previousHistory.depth : 0;
      }
    }
    if (!dropRestoredOverlay) {
      try {
        window.history.replaceState(historyEntry('view', historyDepthToKeep), '');
      } catch (e) { /* ignore */ }
      if (!saved || !state.session) {
        // 未配对时始终从根记录开始，避免旧历史残留影响之后配对完成后的返回层级。
        try { window.history.replaceState(baseHistoryEntry(), ''); } catch (e2) { /* ignore */ }
      }
    }
    render();
    if (saved && autoBackupRestored) showToast('已从本机自动备份恢复', 3000);
    if (saved && state.session && !skipBootPersist) persistNow();
    if (dropRestoredOverlay) {
      historyDropPending = true;
      try {
        window.history.back();
      } catch (e3) {
        historyDropPending = false;
        try { window.history.replaceState(historyEntry('view', historyDepthToKeep), ''); } catch (e4) { /* ignore */ }
      }
      clearHistoryDropTimer();
      historyDropTimer = setTimeout(function () {
        historyDropPending = false;
        historyDropTimer = null;
      }, 1200);
    }
    if (token) {
      // A fresh QR scan always wins over a cached session (the writer is
      // deliberately pairing this phone again).
      pairWithToken(token);
    } else if (state.session) {
      setTimeout(function () { syncNow('boot'); }, 150);
    }
    if (tickTimer) clearInterval(tickTimer);
    tickTimer = setInterval(function () {
      if (!state.session || state.syncing || state.blockSync) return;
      if (document.visibilityState === 'hidden') return;
      if (syncRetryNotBefore && Date.now() < syncRetryNotBefore) return;
      syncNow('tick');
    }, 7000);
    // R336：安卓壳第一帧先画同一张加载页；等这里真正画出书稿/书架后再撤掉原生遮罩。
    if (window.NWAndroid && typeof window.NWAndroid.bootReady === 'function') {
      var reportBootReady = function () {
        try { window.NWAndroid.bootReady(); } catch (e) { /* 旧壳或测试环境 */ }
      };
      if (window.requestAnimationFrame) {
        window.requestAnimationFrame(function () { window.requestAnimationFrame(reportBootReady); });
      } else setTimeout(reportBootReady, 50);
    }
    if (!saved && !token && !window.NWAndroid) restoreWebAutoBackupAtBoot();
  }

  function initTheme() {
    applyTheme(currentTheme(), followsSystemTheme());
    try {
      if (window.matchMedia) {
        var mq = window.matchMedia('(prefers-color-scheme: dark)');
        var onChange = function () { if (followsSystemTheme()) applyTheme(systemTheme(), true); };
        if (mq.addEventListener) mq.addEventListener('change', onChange);
        else if (mq.addListener) mq.addListener(onChange);
      }
    } catch (e) { /* ignore */ }
  }

  initTheme();
  applyEditorFontFamily(currentEditorFontFamily());
  initEditorFontSize();
  initViewport();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  // Small debugging surface for the desktop's smoke tests (not used by the UI).
  window.__NWM__ = {
    state: state,
    syncNow: syncNow,
    downloadOfflineFile: downloadOfflineFile,
    buildOfflineHtml: buildOfflineHtml,
    offlineFontAssets: offlineFontAssets,
    apiUrl: apiUrl,
    toggleTheme: toggleTheme,
    applySystemTheme: applySystemTheme,
    currentEditorFontSize: currentEditorFontSize,
    setEditorFontSize: setEditorFontSize,
    adjustEditorFontSize: adjustEditorFontSize,
    resetEditorFontSize: resetEditorFontSize,
    editorFonts: EDITOR_FONTS,
    currentEditorFontFamily: currentEditorFontFamily,
    setEditorFontFamily: setEditorFontFamily,
    flushAutoBackup: flushAutoBackup,
    autoBackupStatus: function () {
      return { mode: autoBackupStatus.mode, ok: autoBackupStatus.ok, lastAt: autoBackupStatus.lastAt, error: autoBackupStatus.error, pending: !!autoBackupTimer };
    },
    readAutoBackupRaw: readNativeAutoBackupRaw,
    exportSnapshot: exportSnapshot,
    buildTxtText: buildTxtText,
    buildDocxBytes: buildDocxBytes,
    buildBookExportData: buildBookExportData,
    findBookMatches: findBookMatches,
    organizeResultsView: organizeResultsView,
    replaceAllInBook: replaceAllInBook,
    queueReorderChapters: queueReorderChapters,
    moveChapterInOrder: moveChapterInOrder,
    zipStore: zipStore,
    bytesToBase64: bytesToBase64,
    saveExportedFile: saveExportedFile,
    exportBookFromUi: exportBookFromUi,
    undoDepth: function (chapterId) { return undoStackFor(chapterId || state.chapterId).length; },
    undoTyping: undoTyping,
    captureUndoSnapshot: captureUndoSnapshot,
    resetUndoHistory: resetUndoHistory,
    syncViewportVars: syncViewportVars,
    hashText: hashText,
    fitEditorTitle: fitEditorTitle,
    b64urlEncode: b64urlEncode,
    b64urlDecode: b64urlDecode,
    hmacSha256: hmacSha256,
    utf8Encode: utf8Encode
  };
}());
