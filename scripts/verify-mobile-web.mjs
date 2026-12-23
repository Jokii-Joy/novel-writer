// 精神空间 R272 · 手机网页版与局域网同步宿主 API 集成检查
// 运行：node scripts/verify-mobile-web.mjs（不依赖浏览器或第三方包，会被 verify-all 自动纳入）
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'nw-mobile-test-'));
const { setDataRoot } = await import('file:///' + path.join(root, 'lib', 'paths.js').replace(/\\/g, '/'));
const lanServer = await import('file:///' + path.join(root, 'lib', 'lansync-server.js').replace(/\\/g, '/'));
const lansync = await import('file:///' + path.join(root, 'lib', 'lansync.js').replace(/\\/g, '/'));
setDataRoot(tmp);

const port = 43871;
const base = `http://127.0.0.1:${port}`;
const sha = (t) => crypto.createHash('sha256').update(t, 'utf8').digest('hex');
let passed = 0;
function ok(cond, msg) { assert.ok(cond, msg); passed += 1; if (process.env.NW_TEST_TRACE) console.error('ok', passed, msg); }

async function postJson(url, body, rawHeaders) {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...(rawHeaders || {}) }, body: JSON.stringify(body) });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* ignore */ }
  return { res, json, text };
}

const started = await lanServer.start({ port });
ok(started.ok === true && started.port === port, 'LAN listener starts on test port');
const offer = await lansync.startPairing({ port, address: '127.0.0.1' });
ok(offer.token && offer.payload.startsWith('nw1:'), 'pairing offer created');

// --- static assets
let r = await fetch(base + '/m');
let text = await r.text();
ok(r.status === 200 && /text\/html/.test(r.headers.get('content-type')), 'GET /m serves HTML');
ok(text.includes('精神空间 · 手机版') && /__ASSET_VERSION__/.test(text) === false, 'HTML has version placeholder replaced');
ok((r.headers.get('content-security-policy') || '').includes("script-src 'self'"), 'HTML has CSP');
ok(text.includes('data-theme="light"') && text.includes('interactive-widget=resizes-content'), 'R273 HTML carries theme attribute and keyboard-resize hint');
const etag = r.headers.get('etag');
r = await fetch(base + '/m/app.js');
ok(r.status === 200 && /application\/javascript/.test(r.headers.get('content-type')), 'GET /m/app.js serves JS');
const appJs = await r.text();
ok(appJs.includes('nw-mobile-v1'), 'app.js body served');
ok(appJs.includes('nw-mobile-theme') && appJs.includes('PUNCT_KEYS') && appJs.includes('visualViewport') && appJs.includes('insertPunctuation') && appJs.includes('toggleTheme'), 'R273 day/night theme, punctuation keyboard and visual viewport hooks served');
ok(appJs.includes('is-typing') && appJs.includes('setTyping') && appJs.includes('focusout'), 'R274 punct bar enters typing mode on manuscript focus and leaves on blur');
ok(appJs.includes('syncKeyboardState') && appJs.includes('virtualKeyboard') && appJs.includes('geometrychange') && appJs.includes('KEYBOARD_MIN_PX'), 'R276 punct bar also hides when the soft keyboard closes without blurring the textarea');
ok(appJs.includes('data-action="offline-download"') && appJs.includes('function buildOfflineHtml') && appJs.includes('window.__NW_OFFLINE__') && appJs.includes('function apiUrl'), 'R277 offline edition export + file:// API routing served');
ok(appJs.includes('function downloadOfflineFile') && appJs.includes("seedEl.id = 'nwOfflineSeed'") && appJs.includes("boot.setAttribute('data-nw-offline-boot'") && appJs.includes('精神空间离线版.html'), 'R277 export builds a self-contained offline HTML with embedded seed, loader and assets');
ok(appJs.includes('id="offlineAddrForm"') && appJs.includes('id="offlineAddrInput"') && appJs.includes('window.__NW_OFFLINE__.setApiBase') && appJs.includes('forceResync'), 'R278 offline connection sheet can change the sync address and retry against it');
ok(appJs.includes('offlineAddrList') && appJs.includes('offline-use-addr') && appJs.includes('offline-remove-addr') && appJs.includes('nw-api-base-change') && appJs.includes('ensureReachableBase'), 'R280 offline sheet lists saved addresses, supports switching/removing and auto-failover events');
ok(!appJs.includes('editor-footbar'), 'R273 editor no longer renders the old footer bar');
const punctStart = appJs.indexOf('var PUNCT_KEYS = [');
const punctBlock = punctStart >= 0 ? appJs.slice(punctStart, appJs.indexOf('];', punctStart)) : '';
const punctEntries = (punctBlock.match(/\{ (?:key|open):/g) || []).length;
ok(punctEntries === 9 && !punctBlock.includes("'；'") && !punctBlock.includes('（') && !punctBlock.includes('《') && punctBlock.includes("'‘'"), 'R275/R282 punctuation row keeps 9 keys (semicolon, parentheses and book-title marks removed)');
ok(punctBlock.includes("key: '\\u3000\\u3000', label: 'Tab'") && punctBlock.includes('tab: true') && appJs.includes("' punct-tab'") && !punctBlock.includes('……') && !punctBlock.includes('——') && !punctBlock.includes("name: '省略号'") && !punctBlock.includes("name: '破折号'"), 'R282 punctuation row adds a Tab key inserting two full-width spaces and removes ellipsis and dash');
ok(appJs.includes("FONT_KEY = 'nw-mobile-editor-font-size'") && appJs.includes('FONT_MIN = 15') && appJs.includes('FONT_MAX = 30') && appJs.includes('function fontSizeControlHtml') && appJs.includes('function adjustEditorFontSize') && appJs.includes('function applyEditorFontSize') && appJs.includes('data-action="font-dec"') && appJs.includes('data-action="font-inc"') && appJs.includes('data-action="font-reset"'), 'R282 editor header renders 15–30px font-size stepper with reset and persistence hooks');
r = await fetch(base + '/m/style.css', { headers: { 'if-none-match': etag } });
// style has a different etag than html, so this should be 200; now test 304 with its own etag
ok(r.status === 200, 'different ETag returns fresh stylesheet');
const styleText = await r.text();
ok(styleText.includes(':root[data-theme="dark"]') && styleText.includes('.punct-key') && styleText.includes('.shell.is-editor'), 'R273 night theme, full-screen editor and punctuation bar styles served');
ok(styleText.includes('html.is-typing .punct-bar') && styleText.includes('grid-template-columns: minmax(0, 1.38fr) repeat(8, minmax(0, 1fr)) minmax(0, 1.58fr)') && styleText.includes('overflow: hidden') && styleText.includes('.punct-key.punct-tab') && styleText.includes('.punct-key.punct-undo'), 'R290 typing bar is a full-width 10-key row (wide Tab + 8 punctuation keys + wide undo) with no horizontal scrolling');
ok(styleText.includes('font-size: var(--editor-font-size, 19px)') && styleText.includes('font-size: var(--editor-font-size, 18px)') && styleText.includes('.font-ctl') && styleText.includes('.font-step') && styleText.includes('.font-size-val') && !styleText.includes('.editor-area { font-size: 18px;'), 'R282 manuscript font size follows the saved CSS variable in both desktop and narrow layouts and font stepper is styled');
const editorViewStart = appJs.indexOf('function renderEditorView');
const editorViewBlock = editorViewStart >= 0 ? appJs.slice(editorViewStart, appJs.indexOf('function ', editorViewStart + 10)) : '';
ok(editorViewBlock.includes('fontSizeControlHtml()') && editorViewBlock.indexOf('fontSizeControlHtml()') < editorViewBlock.indexOf('themeButtonHtml()') && editorViewBlock.includes('editorSaveFlag') && editorViewBlock.indexOf('editorSaveFlag') < editorViewBlock.indexOf('fontSizeControlHtml()'), 'R282 font stepper sits in the upper editor header between save flag and theme toggle');
ok(styleText.includes('.font-step:disabled { opacity: 0.32; cursor: default; pointer-events: none; }') && appJs.includes(".punct-key, .font-ctl") && appJs.includes("document.addEventListener('mousedown'"), 'R282 disabled font stepper taps fall through to the non-blurring wrapper and do not dismiss the writing bar');
ok(appJs.includes('function historyEntry(') && appJs.includes('function pushOrReplaceViewHistory(') && appJs.includes('function collapseHistoryToRoot(') && appJs.includes('function syncOverlayHistory(') && appJs.includes('function repairCurrentViewHistory(') && appJs.includes('function applyHistoryView(') && appJs.includes('function normalizedViewFromHistory(') && appJs.includes("window.addEventListener('popstate', onHistoryPop)") && appJs.includes('dropRestoredOverlay') && appJs.includes('historyDropPending'), 'R283 mobile SPA pushes real history layers and handles popstate for the Android system back button');
const editorHeadStart = editorViewBlock.indexOf('<div class="editor-head">');
const editorHeadEnd = editorViewBlock.indexOf('<div class="editor-sheet">');
const editorHeadBlock = editorHeadStart >= 0 && editorHeadEnd > editorHeadStart ? editorViewBlock.slice(editorHeadStart, editorHeadEnd) : '';
ok(!editorViewBlock.includes('data-action="back-book"') && !editorViewBlock.includes('back-btn') && !styleText.includes('.editor-head .back-btn') && editorHeadBlock.includes('fontSizeControlHtml()') && editorHeadBlock.includes('themeButtonHtml()') && !editorHeadBlock.includes('data-action="open-menu"') && !editorHeadBlock.includes('editor-menu-btn') && !styleText.includes('.editor-menu-btn') && !editorHeadBlock.includes('ICON.menu') && appJs.includes('data-action="open-menu" aria-label="连接与同步菜单"'), 'R284/R290 editor top bar has no back or sync-menu button; only save flag, font stepper and theme remain (shelf/book still have their menu overlay)');
const bookViewStart = appJs.indexOf('function renderBookView');
const bookViewBlock = bookViewStart >= 0 ? appJs.slice(bookViewStart, appJs.indexOf('\n  function ', bookViewStart + 10)) : '';
ok(bookViewBlock.includes('class="book-hero"') && !bookViewBlock.includes('data-action="go-shelf"') && !bookViewBlock.includes('aria-label="返回书架"') && !styleText.includes('.back-btn') && !styleText.includes('.view-head'), 'R285 book page on-screen back button is removed as well; returning to the shelf relies on the system back button/gesture');
ok(appJs.includes("window.addEventListener('nw-offline-assets-updated'") && appJs.includes('已获取新版界面，下次打开生效') && appJs.includes("detail.reason === 'discover' ? '已自动找到电脑并切换到 '"), 'R284 app reports LAN auto-discovery and pending offline UI updates');
const shelfStart = appJs.indexOf('function renderShelf');
const shelfBlock = shelfStart >= 0 ? appJs.slice(shelfStart, appJs.indexOf('\n  function renderBookView', shelfStart)) : '';
ok(appJs.includes('class="hero-kicker"') && shelfBlock.includes('class="hero-title-row"') && shelfBlock.includes('shelf-add"') && shelfBlock.includes('aria-label="新建一本书"') && !shelfBlock.includes('class="book-no"') && !shelfBlock.includes('kicker-mark') && !shelfBlock.includes('<span>新建一本书</span>') && shelfBlock.includes('class="book-row"') && shelfBlock.includes('class="book-arrow"') && shelfBlock.includes('class="hero-meta"') && shelfBlock.indexOf('class="hero-title-row"') < shelfBlock.indexOf('shelf-add"') && shelfBlock.indexOf('shelf-add"') < shelfBlock.indexOf('class="hero-meta"') && shelfBlock.indexOf('shelf-add"') < shelfBlock.indexOf('class="book-list"') && shelfBlock.indexOf('class="book-list"') < shelfBlock.indexOf('class="book-row"') && shelfBlock.indexOf('class="book-row"') > 0 && appJs.includes('class="chapter-head"') && !appJs.includes('class="book-cover"') && !appJs.includes('class="hero-seal"') && !appJs.includes('class="book-hero-seal"'), 'R290 shelf renders the reference-style quiet directory: circular icon-only new-book button right of 书架, no serial numbers, no kicker dots, no cover art or seals');
ok(styleText.includes('--paper: #faf9f5') && styleText.includes('--accent: #b4432e') && styleText.includes('--ink-faint: #a09a90') && styleText.includes('--line: #eae6de') && styleText.includes('--key-bg: #f2efe8') && styleText.includes('.book-list') && styleText.includes('.book-row') && styleText.includes('.shelf-add') && styleText.includes('.book-hero-kicker') && !styleText.includes('kicker-mark') && !styleText.includes('.book-no') && !styleText.includes('radial-gradient') && !styleText.includes('linear-gradient') && !styleText.includes('body::before') && !styleText.includes('.book-cover') && !styleText.includes('.hero-seal'), 'R290 素笺 reference palette (warm paper, ink, vermilion, quiet lines and key fill) has no gradients, covers, serial columns or grain decoration');
ok(appJs.includes('function undoTyping()') && appJs.includes('function captureUndoSnapshot(') && appJs.includes('id="punctUndo"') && appJs.includes('data-undo="1"') && appJs.includes("document.addEventListener('beforeinput'") && appJs.includes("document.addEventListener('compositionstart'"), 'R287 punctuation bar adds an undo key backed by per-chapter snapshots captured before native input, IME composition and punctuation taps');
ok(appJs.includes('function trimUndoStack(') && appJs.includes('UNDO_MAX_STEPS = 80') && appJs.includes('UNDO_MAX_CHARS = 600000') && appJs.includes('resetUndoHistory(prevChapterId)') && appJs.includes('resetUndoHistory()'), 'R287 undo history is bounded, resets when synced text replaces the editor and clears on unpair/re-pair');
ok(appJs.includes("document.addEventListener('pointerdown'") && appJs.includes('activatePunctButton(btn)') && appJs.includes('ev.isTrusted && lastPunctPointer.btn === punctEl') && appJs.includes('.punct-bar, .punct-key, .font-ctl'), 'R287 punctuation and Tab act immediately on pointerdown with trusted-click dedupe so a blur cannot swallow a tap');
ok(styleText.includes('.punct-key.punct-undo') && styleText.includes('.punct-key.punct-undo:disabled') && styleText.includes('.punct-key.punct-tab:active') && styleText.includes('scroll-padding-bottom: 44px') && styleText.includes('padding: 33px 0 44px') && styleText.includes('position: relative; z-index: 5;'), 'R287/R290 punctuation row is a separate opaque flex row and the manuscript keeps bottom workspace so the bar no longer overlaps text');
ok(styleText.includes('padding: calc(13px + env(safe-area-inset-top)) 18px 13px 24px') && styleText.includes('padding: 38px 24px calc(56px + env(safe-area-inset-bottom))') && styleText.includes('.topbar {') && styleText.includes('border-bottom: none;') && styleText.includes('border-radius: 10px'), 'R290 topbar breathes without a rule, shelf padding and rounded 10px punctuation keys follow the reference');
ok(styleText.includes('--editor-ink: #3d3a35') && styleText.includes('padding: 40px 24px 0; overflow: hidden;') && styleText.includes('font-size: 30px; font-weight: 600;') && styleText.includes('line-height: 42px; height: 42px;') && styleText.includes('line-height: 2.05') && styleText.includes('--editor-bg: #faf9f5'), 'R290 editor sheet has 30px display title, 2.05 manuscript leading and ink/paper tones matched to the reference');
ok(styleText.includes('width: 92px; height: 30px; padding: 0 3px; border: 1px solid var(--line); border-radius: 10px;') && styleText.includes('.font-step { width: 28px;') && styleText.includes('.editor-head .theme-btn { margin-right: 0; margin-left: 3px;') && styleText.includes('.editor-save-flag {') && styleText.includes('gap: 6px;') && styleText.includes('font-size: 11px; line-height: 1;') && styleText.includes('.font-ctl { width: 84px; height: 28px; }') && styleText.includes('padding: 14px 18px calc(30px + env(safe-area-inset-bottom, 0px))') && styleText.includes('gap: 7.5px') && styleText.includes('background: var(--key-bg)') && styleText.includes('height: 38px') && styleText.includes('.punct-key.punct-undo {') && styleText.includes('border-color: var(--accent); background: transparent;'), 'R290 editor header uses the reference 92px rounded font stepper (84px on narrow screens) with save flag/theme spacing and punctuation bar uses raised paper keys with wide Tab/undo and outlined vermilion undo');
ok(styleText.includes('.brand-name { font-family: var(--serif); font-size: 15.5px;') && styleText.includes('.hero { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; margin: 0 0 30px; }') && styleText.includes('gap: 6.5px; margin-top: 12px;') && styleText.includes('padding: 31px 0 25px; border-bottom: 1px solid var(--line);') && styleText.includes('.book-meta { display: flex; align-items: center; flex-wrap: wrap; gap: 6.5px; margin-top: 7.5px;') && styleText.includes('margin: 13px 0 0;') && styleText.includes('padding: 40px 24px 0; overflow: hidden;') && styleText.includes('letter-spacing: 0.04em; line-height: 42px; height: 42px;') && styleText.includes('padding: 33px 0 44px;'), 'R290 shelf vertical rhythm and editor sheet spacing are calibrated against the user reference screenshots');
const mainActivity = fs.readFileSync(path.join(root, 'android-shell', 'src', 'com', 'novelwriter', 'app', 'MainActivity.java'), 'utf8');
ok(mainActivity.includes('webView != null && webView.canGoBack()') && mainActivity.includes('webView.goBack();') && mainActivity.includes('else super.onBackPressed();'), 'R283 Android shell routes system back through WebView history before exiting');
ok(styleText.includes('.offline-addr') && styleText.includes('.sheet-addr-hint'), 'R278 offline address form is styled in the connection sheet');
ok(styleText.includes('.addr-list') && styleText.includes('.addr-item.is-active') && styleText.includes('.addr-del'), 'R280 saved address list and active address are styled');
const styleTag = r.headers.get('etag');
r = await fetch(base + '/m/style.css', { headers: { 'if-none-match': styleTag } });
ok(r.status === 304, 'If-None-Match returns 304');
ok(r.headers.get('access-control-allow-origin') === '*' && r.headers.get('access-control-allow-private-network') === 'true', 'R277 static assets allow file:// offline edition fetch (CORS + private network)');
r = await fetch(base + '/m/offline-loader.js');
const loaderJs = await r.text();
ok(r.status === 200 && /application\/javascript/.test(r.headers.get('content-type')) && loaderJs.includes('nw-mobile-offline-assets-v1') && loaderJs.includes('__NW_OFFLINE__'), 'R277 offline loader is served');
ok(loaderJs.includes('nw-mobile-offline-seed-v1') && loaderJs.includes('hasUnsynced') && loaderJs.includes('seedExportAt > existingExportAt') && loaderJs.includes('mismatchWithPending') && loaderJs.includes('nw-mobile-offline-assets-v1'), 'R277 loader protects unsynced edits, upgrades clean snapshots and caches updated app assets');
ok(loaderJs.includes('nw-mobile-offline-api-v1') && loaderJs.includes('function normalizeApiBase') && loaderJs.includes('setApiBase') && loaderJs.includes("u.port = '41288'"), 'R278 loader persists a manual LAN address override and normalizes bare IP input');
ok(loaderJs.includes('nw-mobile-offline-apis-v1') && loaderJs.includes('function getApiBases') && loaderJs.includes('function removeApiBase') && loaderJs.includes('function ensureReachableBase') && loaderJs.includes("'/nw/v1/ping?probe='") && loaderJs.includes("LAN_PROTOCOL = 'nw-lan/1'"), 'R280 loader remembers multiple addresses, probes /nw/v1/ping and auto-switches to a reachable paired computer');
ok(loaderJs.includes('function isPrivateLanIPv4') && loaderJs.includes('function discoveryTargets') && loaderJs.includes('function scanLanForHost') && loaderJs.includes('SCAN_MAX_SUBNETS') && loaderJs.includes("reason: 'discover'") && loaderJs.includes('info.deviceId === hostId'), 'R284 loader scans known private /24 LAN when saved addresses all miss and only adopts the paired host deviceId');
ok(loaderJs.includes("addEventListener('nw-api-base-change'") && loaderJs.includes('ensureReachableBase(seedHostId') && loaderJs.includes("fetch(base + '/m/app.js?offline-check='") && loaderJs.includes('notifyAssetsUpdated') && loaderJs.includes('nw-offline-assets-updated'), 'R284 refreshAssets resolves the current/re-discovered base before fetching app.js and style.css and announces pending updates');
const adaptiveIcon = path.join(root, 'android-shell', 'res', 'mipmap-anydpi-v26', 'ic_launcher.xml');
const adaptiveForeground = path.join(root, 'android-shell', 'res', 'drawable', 'ic_launcher_foreground.xml');
ok(fs.existsSync(adaptiveIcon) && fs.existsSync(adaptiveForeground) && fs.readFileSync(adaptiveIcon, 'utf8').includes('<adaptive-icon') && fs.readFileSync(adaptiveForeground, 'utf8').includes('<vector'), 'R280 launcher icon uses adaptive vector foreground for sharp high-DPI rendering');
r = await fetch(base + '/m/app.js', { method: 'OPTIONS', headers: { origin: 'null', 'access-control-request-method': 'GET', 'access-control-request-private-network': 'true' } });
ok((r.status === 204 || r.status === 200) && r.headers.get('access-control-allow-origin') === '*' && r.headers.get('access-control-allow-private-network') === 'true', 'R277 private-network preflight for offline edition is allowed');
r = await fetch(base + '/m/does-not-exist');
ok(r.status === 404, 'unknown mobile asset returns 404');
r = await fetch(base + '/m/../lib/lansync.js');
ok(r.status === 404 || r.status === 400 || r.status === 405, 'path traversal-like request does not leak source');

// --- unauthenticated sync rejected
let p = await postJson(base + '/nw/v1/mobile/sync', { lastRev: '', ops: [] });
ok(p.res.status === 401 && p.json.ok === false, 'unsigned mobile sync rejected');

// --- pairing
p = await postJson(base + '/nw/v1/pair/handshake', { token: offer.token });
ok(p.res.status === 200 && p.json.ok === true && p.json.signature, 'handshake succeeds');
const deviceId = 'mweb_test_' + crypto.randomBytes(4).toString('hex');
p = await postJson(base + '/nw/v1/pair/accept', { token: offer.token, deviceId, deviceName: '测试手机', publicKey: 'test-public', address: '127.0.0.1' });
ok(p.res.status === 200 && p.json.ok === true && typeof p.json.secret === 'string', 'pair accept returns secret');
ok(typeof p.json.rev === 'string' && p.json.rev.startsWith('r'), 'pair accept returns rev');
ok(typeof p.json.serverTime === 'number', 'pair accept returns serverTime');
ok(p.json.library && Array.isArray(p.json.library.books), 'pair accept returns library');
const secret = p.json.secret;
// token is single-use
p = await postJson(base + '/nw/v1/pair/accept', { token: offer.token, deviceId: 'x', deviceName: 'x', publicKey: 'x' });
ok(p.res.status === 410, 'pair token is single-use');

let nonceCounter = 0;
async function signed(payload) {
  const pathName = '/nw/v1/mobile/sync';
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const ts = Date.now();
  const nonce = 'nonce_' + (++nonceCounter) + '_' + crypto.randomBytes(4).toString('hex');
  const material = ['nw-lansync-request-v2', 'POST', pathName, deviceId, String(ts), nonce, body].join('\n');
  const signature = crypto.createHmac('sha256', Buffer.from(secret, 'base64url')).update(material).digest('base64url');
  return postJson(base + pathName, { deviceId, signature, body, ts, nonce, path: pathName, method: 'POST' });
}

// --- initial pull
let res = await signed({ lastRev: '', ops: [] });
ok(res.res.status === 200 && res.json.ok === true, 'signed pull succeeds');
ok(Array.isArray(res.json.library.books) && res.json.unchanged === false, 'initial pull includes library');
let rev = res.json.rev;
ok(rev === p.json.rev || typeof rev === 'string', 'rev present');

// --- create + save
const b1 = 'mbook_test1';
const c1 = 'mchap_test1';
res = await signed({ lastRev: rev, ops: [
  { opId: 'op1', type: 'createBook', bookId: b1, title: '测试书', author: '作者' },
  { opId: 'op2', type: 'createChapter', bookId: b1, bookTitle: '测试书', chapterId: c1, title: '第一章', content: '' },
  { opId: 'op3', type: 'saveChapter', bookId: b1, bookTitle: '测试书', chapterId: c1, chapterTitle: '第一章', baseHash: sha(''), content: '第一段\n第二段' },
] });
ok(res.res.status === 200 && res.json.ok === true, 'create book/chapter + save succeeds');
ok(res.json.results.length === 3 && res.json.results.every((x) => x.status === 'applied'), 'all three ops applied: ' + JSON.stringify(res.json.results));
let book = res.json.library.books.find((b) => b.id === b1);
ok(book && book.title === '测试书' && book.author === '作者' && book.chapters.length === 1, 'book created with one chapter');
ok(book.chapters[0].content === '第一段\n第二段', 'chapter content saved');
ok(res.json.changed === true && res.json.rev !== rev, 'rev changed after operations');
rev = res.json.rev;

// --- idempotent retry returns same
res = await signed({ lastRev: '', ops: [
  { opId: 'op3', type: 'saveChapter', bookId: b1, bookTitle: '测试书', chapterId: c1, chapterTitle: '第一章', baseHash: sha(''), content: '第一段\n第二段' },
] });
ok(res.json.results[0].status === 'same', 'retrying identical save returns same');
book = res.json.library.books.find((b) => b.id === b1);
ok(book.chapters.length === 1, 'idempotent retry creates no conflict copy');

// --- stale save becomes conflict copy
res = await signed({ lastRev: rev, ops: [
  { opId: 'op4', type: 'saveChapter', bookId: b1, bookTitle: '测试书', chapterId: c1, chapterTitle: '第一章', baseHash: sha('旧的版本'), content: '手机另一版本' },
] });
ok(res.json.results[0].status === 'conflict', 'stale save returns conflict');
const conflictId = res.json.results[0].conflictChapterId;
ok(conflictId && conflictId !== c1, 'conflict copy has fresh id');
book = res.json.library.books.find((b) => b.id === b1);
ok(book.chapters.find((c) => c.id === c1).content === '第一段\n第二段', 'original chapter preserved');
const copy = book.chapters.find((c) => c.id === conflictId);
ok(copy && copy.content === '手机另一版本' && copy.title.includes('手机冲突副本'), 'conflict copy holds phone text');
ok(book.chapters.length === 2, 'exactly one conflict copy added');
rev = res.json.rev;

// --- rename chapter & book
res = await signed({ lastRev: rev, ops: [
  { opId: 'op5', type: 'renameChapter', bookId: b1, chapterId: c1, title: '改名后的第一章' },
  { opId: 'op6', type: 'renameBook', bookId: b1, title: '测试书 · 改' },
] });
ok(res.json.results.every((x) => x.status === 'applied'), 'renames applied');
book = res.json.library.books.find((b) => b.id === b1);
ok(book.title === '测试书 · 改' && book.chapters.find((c) => c.id === c1).title === '改名后的第一章', 'renamed values stored');
rev = res.json.rev;

// --- save to a missing chapter → conflict copy in same book
res = await signed({ lastRev: rev, ops: [
  { opId: 'op7', type: 'saveChapter', bookId: b1, bookTitle: '测试书 · 改', chapterId: 'missing_chapter', chapterTitle: '消失的章节', baseHash: sha('x'), content: '不该丢的内容' },
] });
ok(res.json.results[0].status === 'conflict' && res.json.results[0].conflictBookId === b1, 'save to missing chapter creates conflict copy');
book = res.json.library.books.find((b) => b.id === b1);
ok(book.chapters.some((c) => c.content === '不该丢的内容'), 'orphan text rescued in same book');
rev = res.json.rev;

// --- simulate desktop deleting the book, then phone saves → rescued into new book
await lansync.mutateLibrary((working) => {
  const target = working.books.find((b) => b.id === b1);
  target.deleted = true; target.updatedAt = Date.now();
  return { write: true };
});
res = await signed({ lastRev: rev, ops: [
  { opId: 'op8', type: 'saveChapter', bookId: b1, bookTitle: '被删的书', chapterId: c1, chapterTitle: '第一章', baseHash: sha('第一段\n第二段'), content: '删除后手机写的内容' },
] });
const rescue = res.json.results[0];
ok(rescue.status === 'conflict' && rescue.rescued === true && rescue.conflictBookId && rescue.conflictBookId !== b1, 'save to deleted book rescues text into new book');
const rescueBook = res.json.library.books.find((b) => b.id === rescue.conflictBookId);
ok(rescueBook && rescueBook.chapters.some((c) => c.content === '删除后手机写的内容'), 'rescued book contains phone content');
ok(res.json.library.books.find((b) => b.id === b1).deleted === true, 'deleted book stays tombstoned');
rev = res.json.rev;

// --- createChapter in deleted book redirects to rescue book
res = await signed({ lastRev: rev, ops: [
  { opId: 'op9', type: 'createChapter', bookId: b1, bookTitle: '被删的书', chapterId: 'mchap_new', title: '新章', content: '' },
] });
const cc = res.json.results[0];
ok(cc.status === 'applied' && cc.rescued === true && cc.redirectedBookId && cc.redirectedBookId !== b1, 'createChapter in missing book rescues');
rev = res.json.rev;

// --- unchanged pull returns unchanged
res = await signed({ lastRev: rev, ops: [] });
ok(res.json.ok === true && res.json.unchanged === true && !('library' in res.json), 'pull with current rev returns unchanged and no library');

// --- invalid ops produce per-op errors, not a failed batch
res = await signed({ lastRev: rev, ops: [
  { opId: 'bad1', type: 'nonsense' },
  { opId: 'bad2', type: 'saveChapter', bookId: rescue.conflictBookId, chapterId: 'x', content: 'x'.repeat(2000001) },
] });
ok(res.json.ok === true && res.json.results[0].status === 'error' && res.json.results[0].code === 'bad-op', 'unknown op returns error result');
ok(res.json.results[1].status === 'error' && res.json.results[1].code === 'content-too-large', 'oversized chapter rejected');
rev = res.json.rev || rev;

// --- backups written
const backups = await fsp.readdir(path.join(tmp, 'mobile-backups'));
ok(backups.some((n) => n.startsWith('mobile-safety-latest.')), 'safety backup exists: ' + backups.join(','));

// --- replay protection: resend same signed wrapper
const pathName = '/nw/v1/mobile/sync';
const body = Buffer.from(JSON.stringify({ lastRev: rev, ops: [] }), 'utf8').toString('base64url');
const ts = Date.now();
const nonce = 'replay_' + crypto.randomBytes(4).toString('hex');
const material = ['nw-lansync-request-v2', 'POST', pathName, deviceId, String(ts), nonce, body].join('\n');
const signature = crypto.createHmac('sha256', Buffer.from(secret, 'base64url')).update(material).digest('base64url');
const wrapper = { deviceId, signature, body, ts, nonce, path: pathName, method: 'POST' };
let rr = await postJson(base + pathName, wrapper);
ok(rr.res.status === 200 && rr.json.ok === true, 'fresh signed request accepted');
rr = await postJson(base + pathName, wrapper);
ok(rr.res.status === 401 && /replay|重放/.test(rr.json.message || ''), 'identical signed request is rejected as replay');

lanServer.stop();
await fsp.rm(tmp, { recursive: true, force: true });
console.log(`mobile API integration checks passed: ${passed}`);
