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
  var THEME_KEY = 'nw-mobile-theme';
  var MAX_OPS_PER_REQUEST = 30;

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
    back: iconSvg('<path d="M15 5l-7 7 7 7"/>'),
    plus: iconSvg('<path d="M12 5v14M5 12h14"/>', 16),
    sync: iconSvg('<path d="M20 11a8 8 0 0 0-14.5-4.6L4 8"/><path d="M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.5 4.6L20 16"/><path d="M20 20v-4h-4"/>', 16),
    menu: iconSvg('<path d="M4 7h16M4 12h16M4 17h16"/>'),
    chevron: iconSvg('<path d="M9 5l7 7-7 7"/>', 16),
    arrow: iconSvg('<path d="M5 12h14M13 6l6 6-6 6"/>', 16),
    book: iconSvg('<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 1 6.5 18H20v3H6.5A2.5 2.5 0 0 1 4 20.5z"/>', 28),
    feather: iconSvg('<path d="M20 4c-6 .5-11 4.5-13 11l-2 5 5-2c6.5-2 10.5-7 10-14z"/><path d="M4 20L14 10"/>', 28),
    moon: iconSvg('<path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5 8.5 8.5 0 1 0 20.5 14.2z"/>', 20),
    sun: iconSvg('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6"/>', 20)
  };

  // -------------------------------------------------------------------------
  // day / night theme (remembered on this phone, otherwise follows the system)
  // -------------------------------------------------------------------------

  function storedTheme() {
    try {
      var v = window.localStorage.getItem(THEME_KEY);
      return v === 'dark' || v === 'light' ? v : '';
    } catch (e) { return ''; }
  }

  function systemTheme() {
    try {
      return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    } catch (e) { return 'light'; }
  }

  function currentTheme() { return storedTheme() || systemTheme(); }

  function applyTheme(theme) {
    var dark = theme === 'dark';
    var root = document.documentElement;
    root.setAttribute('data-theme', dark ? 'dark' : 'light');
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#14110d' : '#f4eee1');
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
    var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    try { window.localStorage.setItem(THEME_KEY, next); } catch (e) { /* private mode: still switch for this page */ }
    applyTheme(next);
  }

  function themeButtonHtml() {
    var dark = document.documentElement.getAttribute('data-theme') === 'dark';
    var label = dark ? '切换到白天模式' : '切换到夜间模式';
    return '<button type="button" class="icon-btn theme-btn" data-action="toggle-theme" aria-label="' + label + '" title="' + label + '" aria-pressed="' + (dark ? 'true' : 'false') + '">' + (dark ? ICON.sun : ICON.moon) + '</button>';
  }

  // -------------------------------------------------------------------------
  // punctuation shortcut row docked above the soft keyboard
  // -------------------------------------------------------------------------

  var PUNCT_KEYS = [
    { key: '，', label: '，', name: '逗号' },
    { key: '。', label: '。', name: '句号' },
    { key: '、', label: '、', name: '顿号' },
    { key: '？', label: '？', name: '问号' },
    { key: '！', label: '！', name: '感叹号' },
    { open: '“', close: '”', label: '“”', name: '双引号' },
    { key: '……', label: '……', name: '省略号' },
    { key: '——', label: '——', name: '破折号' },
    { key: '：', label: '：', name: '冒号' },
    { key: '；', label: '；', name: '分号' },
    { open: '（', close: '）', label: '（）', name: '圆括号' },
    { open: '《', close: '》', label: '《》', name: '书名号' },
    { open: '‘', close: '’', label: '‘’', name: '单引号' }
  ];

  function renderPunctBar() {
    var html = '<div class="punct-bar" id="punctBar" role="toolbar" aria-label="常用标点">';
    for (var i = 0; i < PUNCT_KEYS.length; i += 1) {
      var k = PUNCT_KEYS[i];
      var open = k.open || k.key || '';
      var close = k.close || '';
      html += '<button type="button" class="punct-key" tabindex="-1" aria-label="插入' + esc(k.name) + '" data-punct="' + esc(k.label) + '" data-open="' + esc(open) + '"' + (close ? ' data-close="' + esc(close) + '"' : '') + '>' + esc(k.label) + '</button>';
    }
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

  // -------------------------------------------------------------------------
  // visual viewport: keep the full-height editor and punctuation row sitting
  // directly above the soft keyboard on both iOS (overlay keyboard) and
  // Android (resizes-content viewport).
  // -------------------------------------------------------------------------

  var viewportFrame = 0;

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
    window.addEventListener('orientationchange', queueViewportSync);
    if (window.visualViewport) {
      try {
        window.visualViewport.addEventListener('resize', queueViewportSync);
        window.visualViewport.addEventListener('scroll', queueViewportSync);
      } catch (e) { /* ignore */ }
    }
    document.addEventListener('focusin', function (ev) {
      if (ev.target && ev.target.id === 'editorArea') {
        setTyping(true);
        setTimeout(queueViewportSync, 300);
      }
    });
    document.addEventListener('focusout', function (ev) {
      if (ev.target && ev.target.id === 'editorArea') setTyping(false);
    });
    window.addEventListener('blur', function () { setTyping(false); });
  }

  // -------------------------------------------------------------------------
  // state
  // -------------------------------------------------------------------------

  var state = {
    token: '',
    session: null,
    library: { version: 1, updatedAt: 0, books: [] },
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
    retargetPending: false,
    lastSyncAt: 0,
    sheetOpen: false,
    modal: null,
    storageWarned: false,
    booted: false
  };

  var syncTimer = null;
  var persistTimer = null;
  var toastTimer = null;
  var tickTimer = null;
  var syncInFlight = null;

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
        chapters.push({
          id: String(c.id),
          title: String(c.title == null ? '' : c.title),
          content: String(c.content == null ? '' : c.content),
          order: Number(c.order) || 0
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
    return { version: src.version == null ? 1 : src.version, updatedAt: Number(src.updatedAt) || 0, books: books };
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

  function findChapter(bookId, chapterId) {
    return findChapterInBook(findBook(bookId), chapterId);
  }

  function bookStats(book) {
    var words = 0;
    for (var i = 0; i < book.chapters.length; i += 1) words += countWords(book.chapters[i].content);
    return { chapters: book.chapters.length, words: words };
  }

  function latestChapter(book) {
    for (var i = book.chapters.length - 1; i >= 0; i -= 1) {
      if (String(book.chapters[i].content || '').trim()) return book.chapters[i];
    }
    return book.chapters.length ? book.chapters[book.chapters.length - 1] : null;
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

  function persistNow() {
    if (persistTimer) { clearTimeout(persistTimer); persistTimer = null; }
    if (!state.session) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
        v: 1,
        session: state.session,
        library: state.library,
        drafts: state.drafts,
        pendingOps: state.pendingOps,
        conflicts: state.conflicts,
        lastSyncAt: state.lastSyncAt
      }));
    } catch (e) {
      if (!state.storageWarned) {
        state.storageWarned = true;
        showToast('手机浏览器缓存空间不足；改动先留在当前页面，请尽快连电脑同步', 4000);
      }
    }
  }

  function persistSoon() {
    if (persistTimer) return;
    persistTimer = setTimeout(function () { persistTimer = null; persistNow(); }, 350);
  }

  function loadLocal() {
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      var data = JSON.parse(raw);
      if (!data || !data.session || !data.session.deviceId || !data.session.secret) return null;
      return data;
    } catch (e) { return null; }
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
  function closeModal() { state.modal = null; renderOverlays(); }

  function renderOverlays() {
    var root = document.getElementById('modalRoot');
    if (!root) return;
    var html = '';
    if (state.sheetOpen && state.session) html += renderSheetHTML();
    if (state.modal) html += renderModalHTML();
    root.innerHTML = html;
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
    return '' +
      '<div class="sheet-overlay" data-overlay="sheet">' +
        '<div class="sheet" role="dialog" aria-modal="true" aria-label="连接与同步">' +
          '<div class="sheet-grip"></div>' +
          '<h2 class="sheet-title">连接与同步</h2>' +
          '<p class="sheet-sub">精神空间 · 手机版</p>' +
          '<div class="conn-card">' +
            '<div class="conn-line"><span class="k">电脑</span><span class="v">' + esc(s.hostName || '我的电脑') + '</span></div>' +
            '<div class="conn-line"><span class="k">状态</span><span class="v ' + (status.cls === 'ok' ? 'good' : '') + '">' + esc(status.text) + '</span></div>' +
            '<div class="conn-line"><span class="k">上次同步</span><span class="v">' + esc(formatRelative(state.lastSyncAt)) + '</span></div>' +
            '<div class="conn-line"><span class="k">待同步</span><span class="v">' + (pending ? pending + ' 项改动' : '没有') + '</span></div>' +
          '</div>' +
          '<div class="sheet-actions">' +
            '<button class="btn btn-primary btn-block" data-action="sheet-sync">' + ICON.sync + '立即同步</button>' +
            '<button class="btn btn-ghost btn-block" data-action="sheet-repair">重新配对 / 换一台电脑</button>' +
            '<button class="btn btn-danger btn-block" data-action="sheet-unpair">断开此手机</button>' +
          '</div>' +
          '<p class="sheet-note">手机和电脑需要在同一个 Wi-Fi 下，且电脑上的 DSH 与精神空间保持打开。改动会先留存在手机浏览器里，连上电脑后自动同步；两边同时改了同一章时，两份都会保留。</p>' +
        '</div>' +
      '</div>';
  }

  function renderModalHTML() {
    var modal = state.modal;
    if (!modal) return '';
    if (modal.type === 'newBook') {
      return '' +
        '<div class="modal-overlay" data-overlay="modal">' +
          '<form class="modal-card" id="newBookForm" autocomplete="off">' +
            '<h2 class="modal-title">新建一本书</h2>' +
            '<p class="modal-desc">书名和作者之后都可以改。它会自动同步到电脑的精神空间。</p>' +
            '<label class="field-label" for="newBookTitle">书名</label>' +
            '<input class="input" id="newBookTitle" name="title" maxlength="200" placeholder="比如：长夜将明" required>' +
            '<label class="field-label" for="newBookAuthor">作者（可不填）</label>' +
            '<input class="input" id="newBookAuthor" name="author" maxlength="120" placeholder="笔名">' +
            '<div class="modal-actions">' +
              '<button type="button" class="btn btn-ghost" data-action="modal-close">取消</button>' +
              '<button type="submit" class="btn btn-primary">创建</button>' +
            '</div>' +
          '</form>' +
        '</div>';
    }
    if (modal.type === 'renameBook') {
      var book = findBook(modal.bookId);
      return '' +
        '<div class="modal-overlay" data-overlay="modal">' +
          '<form class="modal-card" id="renameBookForm" autocomplete="off">' +
            '<h2 class="modal-title">修改书名</h2>' +
            '<p class="modal-desc">只改书名，不会动书里的章节和正文。</p>' +
            '<label class="field-label" for="renameBookTitle">书名</label>' +
            '<input class="input" id="renameBookTitle" name="title" maxlength="200" value="' + esc(book ? book.title : '') + '" required>' +
            '<div class="modal-actions">' +
              '<button type="button" class="btn btn-ghost" data-action="modal-close">取消</button>' +
              '<button type="submit" class="btn btn-primary">保存</button>' +
            '</div>' +
          '</form>' +
        '</div>';
    }
    if (modal.type === 'repair') {
      return '' +
        '<div class="modal-overlay" data-overlay="modal">' +
          '<div class="modal-card" role="dialog" aria-modal="true">' +
            '<h2 class="modal-title">换一台设备或重新配对</h2>' +
            '<p class="modal-desc">在电脑上打开精神空间的「设置 → 手机」，点「生成手机配对码」（或「换一个二维码」），然后用手机重新扫一扫。新的二维码会直接打开一个连接页面，配对完成后自动回到书架。</p>' +
            '<div class="modal-actions"><button type="button" class="btn btn-primary btn-block" data-action="modal-close">知道了</button></div>' +
          '</div>' +
        '</div>';
    }
    if (modal.type === 'unpair') {
      return '' +
        '<div class="modal-overlay" data-overlay="modal">' +
          '<div class="modal-card" role="dialog" aria-modal="true">' +
            '<h2 class="modal-title">断开这台手机？</h2>' +
            '<p class="modal-desc">会清除本机保存的配对凭据和缓存。已经同步到电脑上的内容不受影响；本机还没有同步到电脑的改动会丢失。</p>' +
            '<div class="modal-actions">' +
              '<button type="button" class="btn btn-ghost" data-action="modal-close">取消</button>' +
              '<button type="button" class="btn btn-danger" data-action="confirm-unpair">断开</button>' +
            '</div>' +
          '</div>' +
        '</div>';
    }
    return '';
  }

  // -------------------------------------------------------------------------
  // status
  // -------------------------------------------------------------------------

  function computeStatus() {
    if (state.syncing) return { cls: 'busy', text: '同步中…' };
    if (state.syncError) {
      if (state.authLost) return { cls: 'warn', text: '需重新配对' };
      if (state.blockSync) return { cls: 'warn', text: '同步受阻' };
      return { cls: 'warn', text: '未连接电脑' };
    }
    if (hasPendingChanges()) return { cls: 'dirty', text: '待同步' };
    if (state.lastSyncAt) return { cls: 'ok', text: '已同步 ' + formatClock(state.lastSyncAt) };
    return { cls: 'ok', text: '已连接' };
  }

  function updateTopStatus() {
    var chip = document.getElementById('statusChip');
    if (chip) {
      var s = computeStatus();
      chip.className = 'status-chip ' + s.cls;
      var textEl = document.getElementById('statusText');
      if (textEl) textEl.textContent = s.text;
    }
    updateEditorIndicators();
  }

  function updateEditorIndicators() {
    var area = document.getElementById('editorArea');
    if (!area) return;
    var wc = document.getElementById('editorWordCount');
    if (wc) wc.textContent = countWords(area.value).toLocaleString('zh-CN') + ' 字';
    var flag = document.getElementById('editorSaveFlag');
    if (!flag) return;
    var pending = hasPendingChanges();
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
    flag.className = cls;
    flag.textContent = text;
    flag.title = title;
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
          '<button class="icon-btn" data-action="open-menu" aria-label="连接与同步菜单">' + ICON.menu + '</button>' +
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
    for (var i = 0; i < books.length; i += 1) {
      var st = bookStats(books[i]);
      totalChapters += st.chapters; totalWords += st.words;
    }
    var html = '<section class="view">';
    html += '' +
      '<div class="hero">' +
        '<div>' +
          '<h1 class="hero-title">我的书架</h1>' +
          '<div class="hero-meta">' + books.length + ' 本书 · ' + totalChapters + ' 章 · ' + formatCount(totalWords) + ' 字</div>' +
        '</div>' +
        '<button class="btn btn-primary btn-small hero-add" data-action="new-book">' + ICON.plus + '新建</button>' +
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
      html += '<div class="book-grid">';
      for (var b = 0; b < books.length; b += 1) {
        var book = books[b];
        var stats = bookStats(book);
        var last = latestChapter(book);
        var excerpt = last ? excerptOf(last.content) : '翻开这本书，写下第一章。';
        var spine = hashCode(book.id) % 5;
        html += '' +
          '<article class="book-card spine-' + spine + '" data-action="open-book" data-book="' + esc(book.id) + '" role="button" tabindex="0">' +
            '<div class="book-top"><h2 class="book-title">' + esc(book.title) + '</h2><span class="book-arrow">' + ICON.arrow + '</span></div>' +
            '<div class="book-author">' + esc(book.author || '未署名') + '</div>' +
            '<p class="book-excerpt">' + esc(excerpt) + '</p>' +
            '<div class="book-foot">' +
              '<span class="book-stats">' + stats.chapters + ' 章 <span class="sep">·</span> ' + formatCount(stats.words) + ' 字</span>' +
              '<span class="book-stats">' + esc(formatUpdated(book.updatedAt)) + '</span>' +
            '</div>' +
          '</article>';
      }
      html += '</div>';
    }
    html += '</section>';
    return html;
  }

  function renderBookView(book) {
    var stats = bookStats(book);
    var html = '<section class="view">';
    html += '' +
      '<div class="view-head">' +
        '<button class="back-btn" data-action="go-shelf" aria-label="返回书架">' + ICON.back + '</button>' +
      '</div>' +
      '<div class="book-hero">' +
        '<h1 class="book-hero-title">' + esc(book.title) + '</h1>' +
        '<div class="book-hero-meta">' + esc(book.author || '未署名') + ' · ' + stats.chapters + ' 章 · ' + formatCount(stats.words) + ' 字' + (book.updatedAt ? ' · 更新于 ' + esc(formatUpdated(book.updatedAt)) : '') + '</div>' +
        '<div class="book-hero-actions">' +
          '<button class="btn btn-primary btn-small" data-action="new-chapter">' + ICON.plus + '新章节</button>' +
          '<button class="btn btn-ghost btn-small" data-action="rename-book" data-book="' + esc(book.id) + '">修改书名</button>' +
        '</div>' +
      '</div>';
    if (!book.chapters.length) {
      html += '' +
        '<div class="chapter-list"><div class="empty-state" style="border:none;background:transparent;box-shadow:none;">' +
          '<div class="empty-mark">' + ICON.book + '</div>' +
          '<h3>还没有章节</h3>' +
          '<p>写下第一章吧。每一章都会单独保存，停笔后自动同步到电脑。</p>' +
          '<button class="btn btn-primary" data-action="new-chapter">' + ICON.plus + '写第一章</button>' +
        '</div></div>';
    } else {
      html += '<div class="chapter-list">';
      for (var i = 0; i < book.chapters.length; i += 1) {
        var ch = book.chapters[i];
        var isConflict = String(ch.title || '').indexOf('手机冲突副本') >= 0;
        html += '' +
          '<div class="chapter-row' + (isConflict ? ' conflict' : '') + '" data-action="open-chapter" data-book="' + esc(book.id) + '" data-chapter="' + esc(ch.id) + '" role="button" tabindex="0">' +
            '<div class="chapter-no">' + pad3(i + 1) + '</div>' +
            '<div class="chapter-main">' +
              '<div class="chapter-title">' + (isConflict ? '<span class="conflict-chip">冲突副本</span>' : '') + esc(ch.title || '未命名章节') + '</div>' +
              '<div class="chapter-sub">' + countWords(ch.content) + ' 字 · ' + esc(excerptOf(ch.content)) + '</div>' +
            '</div>' +
            '<span class="chapter-chevron">' + ICON.chevron + '</span>' +
          '</div>';
      }
      html += '</div>';
    }
    html += '</section>';
    return html;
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
    var html = '<section class="view editor-view">';
    html += '' +
      '<div class="editor-head">' +
        '<button type="button" class="back-btn" data-action="back-book" aria-label="返回章节列表">' + ICON.back + '</button>' +
        '<div class="editor-head-book">' + esc(book.title || '未命名小说') + ' · 第 ' + (index + 1) + ' 章</div>' +
        '<span class="editor-save-flag" id="editorSaveFlag"></span>' +
        themeButtonHtml() +
      '</div>' +
      '<div class="editor-sheet">' +
        '<input id="editorTitle" class="editor-title-input" type="text" maxlength="200" aria-label="章节标题" placeholder="章节标题" autocomplete="off" autocapitalize="off" spellcheck="false">' +
        '<div class="editor-meta"><span id="editorWordCount">0 字</span>' + (isConflict ? '<span class="conflict-chip">手机冲突副本</span>' : '') + '</div>' +
        '<textarea id="editorArea" class="editor-area" aria-label="正文" placeholder="从这里开始写…" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off"></textarea>' +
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

  function hydrateEditor() {
    var ctx = resolveEditorContext();
    var area = document.getElementById('editorArea');
    var title = document.getElementById('editorTitle');
    if (!area) return;
    var content = ctx.draft ? String(ctx.draft.content == null ? '' : ctx.draft.content) : String(ctx.chapter ? ctx.chapter.content : '');
    if (area.value !== content) area.value = content;
    if (title && ctx.chapter) title.value = ctx.chapter.title || '';
    updateEditorIndicators();
  }

  function render() {
    var app = document.getElementById('app');
    if (!app) return;
    document.documentElement.classList.remove('is-typing');
    if (!state.session) {
      document.documentElement.classList.remove('is-editing');
      app.innerHTML = renderPairView();
      return;
    }
    if (state.view === 'editor' && !resolveEditorContext().chapter) state.view = 'shelf';
    if (state.view === 'book' && !findBook(state.bookId)) state.view = 'shelf';
    var isEditor = state.view === 'editor';
    if (isEditor) document.documentElement.classList.add('is-editing');
    else document.documentElement.classList.remove('is-editing');
    app.innerHTML = '<div class="shell' + (isEditor ? ' is-editor' : '') + '">' + (isEditor ? '' : renderTopbar()) + '<main class="main">' + renderMain() + '</main></div>';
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
    requestSyncSoon(1200);
  }

  function onTitleInput(input) {
    if (!state.session) return;
    var book = findBook(state.bookId);
    if (!book) return;
    var chapter = findChapterInBook(book, state.chapterId);
    if (!chapter) return;
    var value = String(input.value == null ? '' : input.value);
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

  function createBook(title, author) {
    var now = Date.now();
    var bookId = 'mbook_' + randomHex(10);
    var book = { id: bookId, title: title, author: author || '', updatedAt: now, deleted: false, chapters: [] };
    state.library.books.unshift(book);
    state.pendingOps.push({ opId: newOpId(), type: 'createBook', bookId: bookId, title: title, author: author || '' });
    state.view = 'book'; state.bookId = bookId; state.chapterId = null;
    state.modal = null;
    renderOverlays(); render();
    window.scrollTo(0, 0);
    persistNow();
    syncNow('create-book');
  }

  function createChapter() {
    var book = findBook(state.bookId);
    if (!book) return;
    var now = Date.now();
    var chapterId = 'mchap_' + randomHex(10);
    var order = 0;
    for (var i = 0; i < book.chapters.length; i += 1) order = Math.max(order, Number(book.chapters[i].order) || 0);
    var chapter = { id: chapterId, title: '新章节', content: '', order: order + 1 };
    book.chapters.push(chapter);
    book.updatedAt = now;
    state.pendingOps.push({ opId: newOpId(), type: 'createChapter', bookId: book.id, bookTitle: book.title, chapterId: chapterId, title: chapter.title, content: '' });
    state.view = 'editor'; state.chapterId = chapterId;
    render();
    window.scrollTo(0, 0);
    persistNow();
    syncNow('create-chapter');
  }

  // -------------------------------------------------------------------------
  // signed API client
  // -------------------------------------------------------------------------

  function fetchWithTimeout(path, options, timeoutMs) {
    var controller = null;
    try { if (window.AbortController) controller = new window.AbortController(); } catch (e) { controller = null; }
    if (controller) {
      options = Object.assign({}, options, { signal: controller.signal });
    }
    var timer = null;
    if (controller) timer = setTimeout(function () { try { controller.abort(); } catch (e) { /* ignore */ } }, timeoutMs || 15000);
    return fetch(path, options).then(function (res) {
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
        try { if (window.location.hash) window.history.replaceState(null, '', window.location.pathname + window.location.search); } catch (e) { /* ignore */ }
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

  function adoptLibrary(raw) {
    var prevView = state.view;
    var prevChapterId = state.chapterId;
    state.library = normalizeLibrary(raw);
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
        }
        var titleInput = document.getElementById('editorTitle');
        if (titleInput && document.activeElement !== titleInput && titleInput.value !== (chapter.title || '')) titleInput.value = chapter.title || '';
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
    if (state.syncing) { state.syncAgain = true; return Promise.resolve(); }
    state.syncing = true;
    state.syncAgain = false;
    state.syncError = '';
    updateTopStatus();
    var adoptedAny = false;
    var changedDuring = false;

    var work = (async function () {
      try {
        var guard = 0;
        while (guard < 25) {
          guard += 1;
          var allOps = collectOutgoingOps();
          if (!allOps.length) break;
          var ops = allOps.slice(0, MAX_OPS_PER_REQUEST);
          if (allOps.length > MAX_OPS_PER_REQUEST) state.syncAgain = true;
          var resp = await apiSigned('/nw/v1/mobile/sync', { lastRev: state.session.rev || '', ops: ops });
          handleBatchResults(ops, resp.results || []);
          if (resp.rev) state.session.rev = resp.rev;
          if (resp.library) { adoptedAny = true; adoptLibrary(resp.library); changedDuring = true; }
          state.lastSyncAt = Date.now();
          state.session.lastSyncAt = state.lastSyncAt;
          state.authLost = false;
          state.syncError = '';
          persistNow();
          updateTopStatus();
          if (state.blockSync) break;
        }
        if (!state.blockSync) {
          var pull = await apiSigned('/nw/v1/mobile/sync', { lastRev: state.session.rev || '', ops: [] });
          if (pull.rev) state.session.rev = pull.rev;
          if (pull.library) { adoptedAny = true; adoptLibrary(pull.library); changedDuring = true; }
          state.lastSyncAt = Date.now();
          state.session.lastSyncAt = state.lastSyncAt;
          state.authLost = false;
          state.syncError = '';
          persistNow();
        }
      } catch (error) {
        state.syncError = humanError(error);
        state.authLost = !!(error && error.status === 401);
      } finally {
        state.syncing = false;
        try { persistNow(); } catch (e) { /* ignore */ }
        if (state.retargetPending) {
          state.retargetPending = false;
          render();
        } else if (adoptedAny && state.view !== 'editor') {
          render();
        } else {
          updateTopStatus();
        }
        if (!state.blockSync && !state.syncError && (state.syncAgain || hasPendingChanges())) {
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

  function doUnpair() {
    state.modal = null;
    state.sheetOpen = false;
    state.session = null;
    state.library = { version: 1, updatedAt: 0, books: [] };
    state.drafts = {};
    state.pendingOps = [];
    state.conflicts = [];
    state.view = 'shelf';
    state.bookId = null;
    state.chapterId = null;
    state.syncError = '';
    state.authLost = false;
    state.blockSync = false;
    state.lastSyncAt = 0;
    state.token = '';
    try { window.localStorage.removeItem(STORAGE_KEY); } catch (e) { /* ignore */ }
    renderOverlays();
    render();
    showToast('已断开这台手机');
  }

  function handleAction(action, el) {
    // Lazy declarations keep older WebViews happy about function hoisting.
    if (action === 'toggle-theme') { toggleTheme(); return; }
    if (action === 'sync') { syncNow('manual'); return; }
    if (action === 'go-shelf') {
      state.view = 'shelf'; state.bookId = null; state.chapterId = null;
      render(); window.scrollTo(0, 0);
      return;
    }
    if (action === 'open-book') {
      var bid = el.getAttribute('data-book');
      if (!findBook(bid)) { showToast('这本书已经不在书架上了'); syncNow('manual'); return; }
      state.bookId = bid; state.chapterId = null; state.view = 'book';
      render(); window.scrollTo(0, 0);
      return;
    }
    if (action === 'open-chapter') {
      var cb = el.getAttribute('data-book');
      var cc = el.getAttribute('data-chapter');
      if (!findChapter(cb, cc)) { showToast('这一章已经不在书架上了'); syncNow('manual'); return; }
      state.bookId = cb; state.chapterId = cc; state.view = 'editor';
      render(); window.scrollTo(0, 0);
      return;
    }
    if (action === 'back-book') {
      state.view = state.bookId && findBook(state.bookId) ? 'book' : 'shelf';
      state.chapterId = null;
      render(); window.scrollTo(0, 0);
      if (state.session && hasPendingChanges()) syncNow('leave-editor');
      return;
    }
    if (action === 'new-book') {
      state.sheetOpen = false;
      state.modal = { type: 'newBook', focusId: 'newBookTitle' };
      renderOverlays();
      return;
    }
    if (action === 'new-chapter') { createChapter(); return; }
    if (action === 'rename-book') {
      var rb = el.getAttribute('data-book') || state.bookId;
      if (!findBook(rb)) return;
      state.modal = { type: 'renameBook', bookId: rb, focusId: 'renameBookTitle', selectAll: true };
      renderOverlays();
      return;
    }
    if (action === 'open-menu') {
      state.sheetOpen = true;
      renderOverlays();
      return;
    }
    if (action === 'sheet-sync') {
      state.sheetOpen = false; renderOverlays(); syncNow('manual');
      return;
    }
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
    if (action === 'confirm-unpair') { doUnpair(); return; }
    if (action === 'pair-retry') {
      if (state.token) pairWithToken(state.token); else render();
      return;
    }
  }

  document.addEventListener('mousedown', function (ev) {
    var target = ev.target;
    if (target && target.closest && target.closest('.punct-key')) ev.preventDefault();
  }, false);

  document.addEventListener('click', function (ev) {
    var target = ev.target;
    var punctEl = target && target.closest ? target.closest('.punct-key') : null;
    if (punctEl) {
      ev.preventDefault();
      insertPunctuation(punctEl);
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

  document.addEventListener('submit', function (ev) {
    var form = ev.target;
    if (!form || !form.id) return;
    if (form.id === 'newBookForm') {
      ev.preventDefault();
      var titleInput = document.getElementById('newBookTitle');
      var authorInput = document.getElementById('newBookAuthor');
      var title = String(titleInput && titleInput.value ? titleInput.value : '').trim();
      if (!title) { showToast('给新书起个名字吧'); if (titleInput) titleInput.focus(); return; }
      createBook(title, String(authorInput && authorInput.value ? authorInput.value : '').trim());
      return;
    }
    if (form.id === 'renameBookForm') {
      ev.preventDefault();
      var modal = state.modal;
      if (!modal || modal.type !== 'renameBook') return;
      var book = findBook(modal.bookId);
      var input = document.getElementById('renameBookTitle');
      var newTitle = String(input && input.value ? input.value : '').trim();
      if (!book) { closeModal(); return; }
      if (!newTitle) { showToast('书名不能为空'); if (input) input.focus(); return; }
      if (book.title !== newTitle) {
        book.title = newTitle;
        book.updatedAt = Date.now();
        queueRenameBook(book, newTitle);
        Object.keys(state.drafts).forEach(function (key) {
          var d = state.drafts[key];
          if (d && d.bookId === book.id) d.bookTitle = newTitle;
        });
        state.modal = null;
        renderOverlays();
        render();
        persistNow();
        syncNow('rename-book');
      } else {
        closeModal();
      }
      return;
    }
  });

  document.addEventListener('input', function (ev) {
    var t = ev.target;
    if (!t || !t.id) return;
    if (t.id === 'editorArea') onContentInput(t);
    else if (t.id === 'editorTitle') onTitleInput(t);
  });

  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape') {
      if (state.modal) { state.modal = null; renderOverlays(); }
      else if (state.sheetOpen) { state.sheetOpen = false; renderOverlays(); }
    }
    if ((ev.key === 'Enter' || ev.key === ' ') && ev.target && ev.target.getAttribute && ev.target.getAttribute('data-action')) {
      var a = ev.target.getAttribute('data-action');
      if (a === 'open-book' || a === 'open-chapter') {
        ev.preventDefault();
        handleAction(a, ev.target);
      }
    }
  });

  window.addEventListener('online', function () { if (state.session) syncNow('online'); });
  window.addEventListener('focus', function () { if (state.session) syncNow('focus'); });

  document.addEventListener('visibilitychange', function () {
    if (!state.session) return;
    if (document.visibilityState === 'hidden') {
      persistNow();
      if (hasPendingChanges()) syncNow('hidden');
    } else {
      syncNow('visible');
    }
  });

  window.addEventListener('pagehide', function () {
    persistNow();
    if (state.session && hasPendingChanges()) syncNow('pagehide');
  });

  // -------------------------------------------------------------------------
  // boot
  // -------------------------------------------------------------------------

  function boot() {
    if (state.booted) return;
    state.booted = true;
    var saved = loadLocal();
    if (saved) {
      state.session = saved.session;
      state.library = normalizeLibrary(saved.library);
      state.drafts = saved.drafts && typeof saved.drafts === 'object' ? saved.drafts : {};
      state.pendingOps = Array.isArray(saved.pendingOps) ? saved.pendingOps : [];
      state.conflicts = Array.isArray(saved.conflicts) ? saved.conflicts : [];
      state.lastSyncAt = saved.lastSyncAt || saved.session.lastSyncAt || 0;
      state.view = 'shelf';
    }
    var token = tokenFromHash();
    render();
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
      syncNow('tick');
    }, 7000);
  }

  function initTheme() {
    applyTheme(currentTheme());
    try {
      if (window.matchMedia) {
        var mq = window.matchMedia('(prefers-color-scheme: dark)');
        var onChange = function () { if (!storedTheme()) applyTheme(systemTheme()); };
        if (mq.addEventListener) mq.addEventListener('change', onChange);
        else if (mq.addListener) mq.addListener(onChange);
      }
    } catch (e) { /* ignore */ }
  }

  initTheme();
  initViewport();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  // Small debugging surface for the desktop's smoke tests (not used by the UI).
  window.__NWM__ = {
    state: state,
    syncNow: syncNow,
    toggleTheme: toggleTheme,
    syncViewportVars: syncViewportVars,
    hashText: hashText,
    b64urlEncode: b64urlEncode,
    b64urlDecode: b64urlDecode,
    hmacSha256: hmacSha256,
    utf8Encode: utf8Encode
  };
}());
