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
r = await fetch(base + '/m/boot-theme.js');
const bootThemeJs = await r.text();
ok(r.status === 200 && /application\/javascript/.test(r.headers.get('content-type') || '') && bootThemeJs.includes("removeItem('nw-mobile-theme')") && bootThemeJs.includes('prefers-color-scheme: dark') && bootThemeJs.includes("follows: true") && bootThemeJs.includes("? '#1f1f1f' : '#ffffff'") && bootThemeJs.indexOf('matchMedia') < bootThemeJs.indexOf("setAttribute('data-theme'") && !bootThemeJs.includes('localStorage.getItem'), 'R339 early boot theme clears any old stored choice and picks the native/system theme before first paint');
ok(text.includes('/m/boot-theme.js?v=') && !text.includes('__ASSET_VERSION__') && text.indexOf('/m/boot-theme.js?v=') < text.indexOf('/m/style.css?v=') && /<script src="\/m\/boot-theme\.js\?v=[a-f0-9]+"><\/script>/.test(text), 'R334 boot theme is a synchronous head script, ahead of the render-blocking stylesheets');
ok(appJs.includes('themeFollowsSystem') && appJs.includes('PUNCT_KEYS') && appJs.includes('visualViewport') && appJs.includes('insertPunctuation') && appJs.includes('toggleTheme'), 'R273 day/night theme, punctuation keyboard and visual viewport hooks served');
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
const punctKeys = Array.from(punctBlock.matchAll(/\{ (?:key|open): '([^']+)'/g), (m) => m[1]);
ok(punctEntries === 6 && JSON.stringify(punctKeys) === JSON.stringify(['，', '。', '“', '：', '？', '！']) && punctBlock.includes("close: '”'") && punctBlock.includes("name: '双引号'") && punctBlock.includes("name: '问号'") && punctBlock.includes("name: '感叹号'") && !punctBlock.includes('Tab') && !punctBlock.includes('\\u3000') && !punctBlock.includes('……') && !punctBlock.includes('——'), 'R357 punctuation row lists comma, period, quotes, colon, question mark and exclamation mark in descending usage frequency; Tab, ellipsis and dash are gone');
ok(appJs.includes("FONT_KEY = 'nw-mobile-editor-font-size'") && appJs.includes('FONT_MIN = 15') && appJs.includes('FONT_MAX = 30') && appJs.includes('function fontSizeControlHtml') && appJs.includes('function adjustEditorFontSize') && appJs.includes('function applyEditorFontSize') && appJs.includes('data-action="font-dec"') && appJs.includes('data-action="font-inc"') && appJs.includes('data-action="font-reset"'), 'R282 editor header renders 15–30px font-size stepper with reset and persistence hooks');
r = await fetch(base + '/m/style.css', { headers: { 'if-none-match': etag } });
// style has a different etag than html, so this should be 200; now test 304 with its own etag
ok(r.status === 200, 'different ETag returns fresh stylesheet');
const styleText = await r.text();
ok(styleText.includes(':root[data-theme="dark"]') && styleText.includes('.punct-key') && styleText.includes('.shell.is-editor'), 'R273 night theme, full-screen editor and punctuation bar styles served');
ok(styleText.includes('html.is-typing .punct-bar') && styleText.includes('grid-template-columns: repeat(6, minmax(0, 1fr)) minmax(0, 1.15fr) minmax(0, 1.45fr)') && styleText.includes('overflow: hidden') && !styleText.includes('.punct-tab') && styleText.includes('.punct-key.punct-note') && styleText.includes('.punct-key.punct-undo') && !appJs.includes('punct-tab') && !appJs.includes('aria-label="常用标点与缩进"'), 'R357 typing bar is a full-width row: six punctuation marks, note and wide undo without horizontal scrolling; the removed Tab has no leftover style or markup');
ok(styleText.includes('font-size: var(--editor-font-size, 19px)') && styleText.includes('.font-ctl') && styleText.includes('.font-step') && styleText.includes('.font-size-val') && styleText.includes('width: 156px; height: 48px;') && styleText.includes('width: 146px; height: 46px;') && !styleText.includes('height: 39px; background: var(--paper-deep);'), 'R299 manuscript font size follows the saved CSS variable; the borderless A−/A+ glyph stepper stays touch-sized on narrow screens');
const editorViewStart = appJs.indexOf('function renderEditorView');
const editorViewBlock = editorViewStart >= 0 ? appJs.slice(editorViewStart, appJs.indexOf('function ', editorViewStart + 10)) : '';
const editorMenuStart = appJs.indexOf("if (modal.type === 'editorMenu')");
const editorMenuEnd = editorMenuStart >= 0 ? appJs.indexOf("if (modal.type === 'bookMenu')", editorMenuStart) : -1;
const editorMenuBlock = editorMenuStart >= 0 && editorMenuEnd > editorMenuStart ? appJs.slice(editorMenuStart, editorMenuEnd) : '';
ok(editorViewBlock.includes('editorSaveFlag') && editorViewBlock.includes('editor-topline') && editorViewBlock.includes('editor-top-tools') && editorViewBlock.includes('fontSizeControlHtml()') && editorViewBlock.includes('data-action="toggle-theme"') && editorViewBlock.includes('data-action="save-final"') && !editorViewBlock.includes('open-editor-menu') && !editorViewBlock.includes('editor-more-btn') && !editorViewBlock.includes('editor-final-btn'), 'R300/R301 editor top line keeps compact inline A−/A+, 完稿 and the day/night glyph beside the chapter title; the save flag stays in the quieter second row');
ok(styleText.includes('.font-step:disabled { opacity: 0.32; cursor: default; pointer-events: none; }') && appJs.includes(".punct-key, .font-ctl") && appJs.includes("document.addEventListener('mousedown'"), 'R282 disabled font stepper taps fall through to the non-blurring wrapper and do not dismiss the writing bar');
ok(appJs.includes('function historyEntry(') && appJs.includes('function pushOrReplaceViewHistory(') && appJs.includes('function collapseHistoryToRoot(') && appJs.includes('function syncOverlayHistory(') && appJs.includes('function repairCurrentViewHistory(') && appJs.includes('function applyHistoryView(') && appJs.includes('function normalizedViewFromHistory(') && appJs.includes("window.addEventListener('popstate', onHistoryPop)") && appJs.includes('dropRestoredOverlay') && appJs.includes('historyDropPending'), 'R283 mobile SPA pushes real history layers and handles popstate for the Android system back button');
const editorHeadStart = editorViewBlock.indexOf('<div class="editor-head">');
const editorHeadEnd = editorViewBlock.indexOf('<div class="editor-sheet">');
const editorHeadBlock = editorHeadStart >= 0 && editorHeadEnd > editorHeadStart ? editorViewBlock.slice(editorHeadStart, editorHeadEnd) : '';
ok(!editorViewBlock.includes('data-action="back-book"') && !editorViewBlock.includes('back-btn') && !styleText.includes('.editor-head .back-btn') && editorHeadBlock.includes('editorSaveFlag') && !editorHeadBlock.includes('fontSizeControlHtml()') && !editorHeadBlock.includes('themeButtonHtml()') && !editorViewBlock.includes('ICON.menu') && appJs.includes('data-action="open-menu" aria-label="连接与同步菜单"'), 'R284/R300/R301 editor has no back or sync-menu button; metadata row stays quiet while type, final and theme controls live in the title row');
const bookViewStart = appJs.indexOf('function renderBookView');
const bookViewBlock = bookViewStart >= 0 ? appJs.slice(bookViewStart, appJs.indexOf('\n  function ', bookViewStart + 10)) : '';
ok(bookViewBlock.includes('class="book-hero"') && !bookViewBlock.includes('data-action="go-shelf"') && !bookViewBlock.includes('aria-label="返回书架"') && !styleText.includes('.back-btn') && !styleText.includes('.view-head'), 'R285 book page on-screen back button is removed as well; returning to the shelf relies on the system back button/gesture');
ok(appJs.includes("window.addEventListener('nw-offline-assets-updated'") && appJs.includes('已获取新版界面，下次打开生效') && appJs.includes("detail.reason === 'discover' ? '已自动找到电脑并切换到 '"), 'R284 app reports LAN auto-discovery and pending offline UI updates');
const shelfStart = appJs.indexOf('function renderShelf');
const shelfBlock = shelfStart >= 0 ? appJs.slice(shelfStart, appJs.indexOf('\n  function renderBookView', shelfStart)) : '';
ok(shelfBlock.includes('class="hero-title-row"') && shelfBlock.includes('<h1 class="hero-title">书架</h1>') && shelfBlock.includes('shelf-add"') && shelfBlock.includes('aria-label="新建一本书"') && shelfBlock.includes('title="新建一本书"') && shelfBlock.includes("ICON.plus + '</button>'") && !shelfBlock.includes('<span>新书</span>') && !shelfBlock.includes('hero-kicker') && !shelfBlock.includes('class="book-no"') && shelfBlock.includes('class="book-row"') && shelfBlock.includes('class="row-chevron"') && shelfBlock.includes('ICON.chevron') && shelfBlock.includes('class="hero-meta"') && shelfBlock.indexOf('class="hero-title-row"') < shelfBlock.indexOf('shelf-add"') && shelfBlock.indexOf('shelf-add"') < shelfBlock.indexOf('class="hero-meta"') && shelfBlock.indexOf('class="hero-meta"') < shelfBlock.indexOf('class="book-list"') && shelfBlock.indexOf('class="book-list"') < shelfBlock.indexOf('class="book-row"') && appJs.includes('class="chapter-head"') && !appJs.includes('class="book-cover"') && !appJs.includes('class="hero-seal"'), 'R305 shelf keeps the plain 白描 directory and its 新书 trigger is a plus-only icon button with an accessible name');
ok(styleText.includes('--paper: #ffffff') && styleText.includes('--ink: #0b0b0b') && styleText.includes('--line: #deded8') && styleText.includes('--editor-bg: #ffffff') && styleText.includes('--key-bg: #ffffff') && styleText.includes('--card-soft: #fafaf8') && !styleText.includes('--serif') && !styleText.includes('Georgia') && !styleText.includes('Times New Roman') && !styleText.includes('Songti') && !styleText.includes('SimSun') && styleText.includes('font-family: var(--sans)') && !styleText.includes('gradient') && !styleText.includes('text-shadow') && !styleText.includes('box-shadow: 0 1px') && !styleText.includes('.book-no') && !styleText.includes('.book-cover') && !styleText.includes('.hero-seal') && !styleText.includes('body::before'), 'R297 white-drawing palette is pure white paper, near-black type and neutral soft fills; no decorative fonts, gradients, shadows, covers or seals remain');
ok(appJs.includes('function undoTyping()') && appJs.includes('function captureUndoSnapshot(') && appJs.includes('id="punctUndo"') && appJs.includes('data-undo="1"') && appJs.includes("document.addEventListener('beforeinput'") && appJs.includes("document.addEventListener('compositionstart'"), 'R287 punctuation bar adds an undo key backed by per-chapter snapshots captured before native input, IME composition and punctuation taps');
ok(appJs.includes('function trimUndoStack(') && appJs.includes('UNDO_MAX_STEPS = 80') && appJs.includes('UNDO_MAX_CHARS = 600000') && appJs.includes('resetUndoHistory(prevChapterId)') && appJs.includes('resetUndoHistory()'), 'R287 undo history is bounded, resets when synced text replaces the editor and clears on unpair/re-pair');
ok(appJs.includes("document.addEventListener('pointerdown'") && appJs.includes('activatePunctButton(btn)') && appJs.includes('ev.isTrusted && lastPunctPointer.btn === punctEl') && appJs.includes('.punct-bar, .punct-key, .font-ctl'), 'R287 punctuation acts immediately on pointerdown with trusted-click dedupe so a blur cannot swallow a tap');
ok(styleText.includes('.punct-key.punct-undo') && styleText.includes('.punct-key.punct-undo:disabled') && styleText.includes('.punct-key:active') && styleText.includes('scroll-padding-bottom: 40px') && styleText.includes('padding: 26px 0 40px') && styleText.includes('position: relative; z-index: 5;') && styleText.includes('border: none; background: transparent; color: var(--ink-mid);'), 'R297 punctuation row is plain glyphs with no key boxes; the manuscript keeps bottom workspace so the bar never overlaps text');
ok(styleText.includes('--topbar-bg: #ffffff') && styleText.includes('--editor-bg: #ffffff') && styleText.includes('.brand-name {') && styleText.includes('.more-dots {') && styleText.includes('.punct-key {') && styleText.includes(':focus-visible') && styleText.includes('background: transparent;'), 'R297/R300 topbar and editor use white paper, near-black ink, plain punctuation glyphs and focus-only outlines; the old boxed hairline classes are not required');
ok(styleText.includes('--editor-ink: #1c1c1c') && styleText.includes('--editor-bg: #ffffff') && styleText.includes('line-height: 2;') && styleText.includes('.editor-title-input {'), 'R297/R300 editor keeps near-black ink on white, a sans-serif chapter title input and generous manuscript line height');
ok(styleText.includes('.editor-topline {') && styleText.includes('.editor-top-tools {') && styleText.includes('.editor-topline .font-ctl { width: 96px; height: 36px;') && styleText.includes('.editor-top-final {') && styleText.includes('.editor-theme-btn {') && !styleText.includes('.editor-aa-btn') && !styleText.includes('.editor-final-btn'), 'R300/R301 the title row carries inline A−/A+, 完稿 and the day/night glyph with spaced breathing room; no extra Aa launcher or boxed toolbar remains');
ok(styleText.includes('.brand-name {') && styleText.includes('font-family: var(--sans); font-size: 12px; font-weight: 600;') && styleText.includes('.hero { margin: 0; padding: 0 0 12px; border-bottom: none; }') && styleText.includes('.hero-title {') && styleText.includes('font-size: 28px; line-height: 1.15;') && styleText.includes('font-size: 17px; line-height: 1.4; font-weight: 600;') && styleText.includes('.shelf-add {') && styleText.includes('width: 44px; height: 44px; min-height: 44px; margin: 0 -13px 0 0; padding: 0;') && styleText.includes('.shelf-add .icon { width: 18px; height: 18px; margin: 0; }') && styleText.includes('.chapter-add-btn .icon { width: 18px; height: 18px; }') && styleText.includes('padding: 18px 0 17px; border-bottom: none;'), 'R305 shelf rhythm stays restrained, while both add triggers use centered 44px hit areas with an 18px plus and no visible label');
const editorToplineStart = editorViewBlock.indexOf('<div class="editor-topline">');
const editorHeadStartR291 = editorViewBlock.indexOf('<div class="editor-head">');
const editorSheetStart = editorViewBlock.indexOf('<div class="editor-sheet">');
const editorToplineBlock = editorToplineStart >= 0 && editorHeadStartR291 > editorToplineStart ? editorViewBlock.slice(editorToplineStart, editorHeadStartR291) : '';
const editorSheetBlock = editorSheetStart >= 0 ? editorViewBlock.slice(editorSheetStart) : '';
ok(editorToplineStart >= 0 && editorToplineStart < editorHeadStartR291 && editorHeadStartR291 < editorSheetStart && editorToplineBlock.includes('id="editorTitle"') && !editorToplineBlock.includes('id="editorWordCount"') && editorViewBlock.slice(editorHeadStartR291, editorSheetStart).includes('id="editorWordCount"') && !editorSheetBlock.includes('id="editorTitle"') && !editorSheetBlock.includes('id="editorWordCount"') && editorSheetBlock.includes('id="editorArea"'), 'R300/R303 chapter title owns the top row with inline tools; book name, word count and save state sit together in the slim meta row; the sheet contains only the manuscript');
ok(styleText.includes('.editor-topline {') && styleText.includes('padding: calc(8px + env(safe-area-inset-top)) 15px 4px 20px;') && styleText.includes('.editor-head {') && styleText.includes('padding: 0 15px 4px 20px;') && styleText.includes('.editor-sheet {') && styleText.includes('width: 100%; max-width: 760px; margin: 0 auto; padding: 0 24px;') && styleText.includes('.editor-area {') && styleText.includes('font-family: var(--editor-font-family, var(--sans));') && styleText.includes('font-size: var(--editor-font-size, 19px); line-height: 2;') && styleText.includes('padding: 26px 0 40px; scroll-padding-bottom: 40px;') && styleText.includes('padding: 6px 14px calc(8px + env(safe-area-inset-bottom, 0px));') && styleText.includes('padding: 6px 10px calc(8px + env(safe-area-inset-bottom, 0px));'), 'R300/R303 title and meta rows, generous manuscript white space and the plain-glyph punctuation row share the same calm white-paper layout on regular and narrow screens');
const mainActivity = fs.readFileSync(path.join(root, 'android-shell', 'src', 'com', 'novelwriter', 'app', 'MainActivity.java'), 'utf8');
ok(mainActivity.includes('webView != null && webView.canGoBack()') && mainActivity.includes('webView.goBack();') && mainActivity.includes('else super.onBackPressed();'), 'R283 Android shell routes system back through WebView history before exiting');
ok(mainActivity.includes('view.addJavascriptInterface(exportBridge, "NWAndroid")') && mainActivity.includes('@JavascriptInterface') && mainActivity.includes('public String saveExport(String rawName, String rawMime, String base64Data)') && mainActivity.includes('MediaStore.Downloads') && mainActivity.includes('Environment.DIRECTORY_DOWNLOADS') && mainActivity.includes('new File(getFilesDir(), "downloads")') && mainActivity.includes('return !"file".equalsIgnoreCase(scheme);') && mainActivity.includes('successJson(savedName, "下载", uri.toString())') && mainActivity.includes('successJson(target.getName(), "应用目录", Uri.fromFile(target).toString())'), 'R292 Android shell only allows local file pages and exposes a native export bridge saving to Downloads with an app-directory fallback');
ok(appJs.includes('function exportSnapshot(') && appJs.includes('function buildTxtText(') && appJs.includes('function buildDocxBytes(') && appJs.includes('function buildBookExportData(') && appJs.includes('function saveExportedFile(') && appJs.includes('window.NWAndroid') && appJs.includes("modal.type === 'exportBook'") && appJs.includes('data-action="export-format"') && appJs.includes("format === 'docx'") && appJs.includes("format === 'txt'"), 'R292 mobile app exports whole books offline as UTF-8 TXT or DOCX and saves through NWAndroid or a browser download');
ok(appJs.includes('function docxEscape(') && appJs.includes('function docxRuns(') && appJs.includes('function docxBodyParagraph(') && appJs.includes('function docxNoteHeadingParagraph(') && appJs.includes('function docxNoteParagraph(') && appJs.includes('<w:br w:type="page"/>') && appJs.includes('<w:tab/>') && appJs.includes('word/document.xml') && appJs.includes('[Content_Types].xml') && appJs.includes('crc32Of(') && appJs.includes('zipStore('), 'R292/R354 DOCX is built fully client-side with OOXML parts, escaped runs, tab runs, note runs and page breaks');
const r354DocxBody = appJs.slice(appJs.indexOf('function docxBodyParagraph('), appJs.indexOf('function docxStylesXml()'));
const r354DocxStyles = appJs.slice(appJs.indexOf('function docxStylesXml()'), appJs.indexOf('function docxSettingsXml()'));
const r354IndentFn = appJs.slice(appJs.indexOf('function exportIndentParagraph('), appJs.indexOf('function exportIndentLines('));
ok(r354IndentFn.includes("/^[\\s\\uFEFF]/.test(text)") && r354IndentFn.includes("return '\\u3000\\u3000' + text;") && r354DocxBody.includes('var text = exportIndentParagraph(line);') && r354DocxBody.includes('docxRuns(text, DOCX_RPR_BODY)') && r354DocxBody.includes("docxRuns(exportIndentParagraph(line), DOCX_RPR_NOTE)") && !r354DocxStyles.includes('w:firstLine="560"') && !r354DocxStyles.includes('黑体') && !r354DocxStyles.includes('楷体'), 'R354 DOCX writes two full-width spaces into every unindented body and note paragraph, keeps existing indentation and uses Song type throughout instead of a decorative fake indent');
const fontStackLine = (id) => { const hit = appJs.match(new RegExp("\\{ id: '" + id + "', label: '[^']+', stack: '([^']+)'")); return hit ? hit[1] : ''; };
const embeddedFontFaces = [['NW FangSong', 'nw-fangsong.woff2'], ['NW Kai', 'nw-kai.woff2'], ['NW ShuSong', 'nw-shusong.woff2']];
ok(appJs.includes("EDITOR_FONT_KEY = 'nw-mobile-editor-font-family'") && appJs.includes("EDITOR_FONT_DEFAULT = 'hei'") && ['黑体', '宋体', '仿宋', '楷体', '书宋'].every((name) => appJs.includes(`label: '${name}'`)) && embeddedFontFaces.every(([family, file]) => appJs.includes(`{ family: '${family}', file: '${file}' }`)) && fontStackLine('fangsong').startsWith('"NW FangSong", "FangSong"') && fontStackLine('kai').startsWith('"NW Kai", "Kaiti SC"') && fontStackLine('shusong').startsWith('"NW ShuSong", "Source Han Serif SC"') && !fontStackLine('hei').includes('NW ') && !fontStackLine('song').includes('NW ') && ['"PingFang SC"', '"Songti SC"', '"FangSong"', '"KaiTi"', '"Source Han Serif SC"', 'sans-serif', 'serif'].every((f) => appJs.includes(f)) && !appJs.includes("label: '文楷'") && !appJs.includes('NW WenKai'), 'R327 five typefaces keep system 黑体/宋体 and put the three bundled faces first for 仿宋/楷体/书宋 with system fallbacks; 文楷 stays removed');
ok(appJs.includes("window.localStorage.getItem(EDITOR_FONT_KEY)") && appJs.includes('function applyEditorFontFamily(value)') && appJs.includes('function setEditorFontFamily(value)') && appJs.includes("root.style.setProperty('--editor-font-family', face.stack)") && appJs.includes("root.setAttribute('data-editor-font', face.id)") && appJs.includes("window.localStorage.setItem(EDITOR_FONT_KEY, id)") && appJs.includes('applyEditorFontFamily(currentEditorFontFamily())'), 'R306/R309 typeface choice persists per phone, updates the live manuscript variable and is applied on startup');
ok(appJs.includes('editorFonts: EDITOR_FONTS') && appJs.includes('setEditorFontFamily: setEditorFontFamily') && appJs.includes('editorFontButtonHtml()') && appJs.includes("action === 'open-font-picker'") && appJs.includes("modal.type === 'fontPicker'") && appJs.includes('font-picker-card') && appJs.includes('data-action="pick-editor-font"'), 'R317 the editor exposes the five-item typeface picker again and keeps its testable helpers');
ok(editorViewBlock.includes('editor-top-tools') && editorViewBlock.includes('editorFontButtonHtml()') && editorViewBlock.includes('fontSizeControlHtml()') && appJs.includes('editor-font-label') === false && !appJs.includes('>字体</label>'), 'R317 the font button sits quietly beside the font-size stepper and the other top-line tools, with no separate label row');
ok(styleText.includes('.editor-font-btn') && styleText.includes('.font-picker-') && styleText.includes('.editor-font-select') === false && styleText.includes('.editor-fontline') === false && styleText.includes('--editor-font-family, var(--sans)') && styleText.includes('.versions-read-body {'), 'R317 the restored font picker uses the compact centered paper dialog and borderless trigger');
const offlineFontsAt = appJs.indexOf('function offlineFontAssets()');
const offlineFontsBlock = offlineFontsAt >= 0 ? appJs.slice(offlineFontsAt, appJs.indexOf('function buildOfflineHtml', offlineFontsAt)) : '';
ok(appJs.includes('function buildOfflineHtml(appJs, appCss, loaderJs, snapshot, fontAssets, bootThemeJs)') && appJs.includes('function offlineAssetBuffer(path)') && offlineFontsBlock.includes("offlineAssetBuffer('/m/fonts/' + entry.file)") && offlineFontsBlock.includes('family: entry.family, data: bytesToBase64(new Uint8Array(buf))') && appJs.includes('var fontMeta = [];') && appJs.includes("fontNode.setAttribute('data-nw-offline-font', font.family)") && appJs.includes('seed.fonts = fontMeta;') && appJs.includes('fonts: [],') && !appJs.includes('fonts: Array.isArray(fontAssets) ? fontAssets : []') && appJs.includes("offlineAssetText('/m/app.js')") && appJs.includes("offlineAssetText('/m/style.css')") && appJs.includes("offlineAssetText('/m/offline-loader.js'),") && appJs.includes("offlineAssetText('/m/boot-theme.js'),") && appJs.includes('      offlineFontAssets()') && appJs.includes("themeBoot.id = 'nwOfflineTheme'") && appJs.includes('head.appendChild(themeBoot);') && appJs.includes('head.appendChild(style);') && appJs.indexOf('head.appendChild(themeBoot);') < appJs.indexOf('head.appendChild(style);') && appJs.includes('buildOfflineHtml(parts[0], parts[1], parts[2], {') && appJs.includes('      }, parts[4], parts[3]);') && appJs.includes('offlineFontAssets: offlineFontAssets') && appJs.includes('id="editorFontFamily"') === false, 'R327 offline HTML fetches and embeds app JS, stylesheet, loader and the three woff2 font buffers as a fonts seed');
const fontDir = path.join(root, 'mobile', 'fonts');
const fontsCss = fs.readFileSync(path.join(root, 'mobile', 'fonts.css'), 'utf8');
const fontDigests = {
  'nw-fangsong.woff2': ['3505176', 'b7c9d07079ee29144c7a67bb476e46c7efba3574bb63024e67eee7069bdf8802'],
  'nw-kai.woff2': ['3575920', 'a4b686aba9de79b63b8bd6a5cfaf3454b2835264a0086b68dc4d2790c014e80a'],
  'nw-shusong.woff2': ['2645760', '3ba0ca049f3e80c67569ef4624bedf9c7b98a60082c4c936764372a5c1ca474b'],
};
const bundledFontBuffers = Object.fromEntries(Object.keys(fontDigests).map((name) => [name, fs.readFileSync(path.join(fontDir, name))]));
const fontsCssFamilies = (fontsCss.match(/font-family:\s*"([^"]+)"/g) || []).map((hit) => hit.replace(/^font-family:\s*"/, '').replace(/"$/, ''));
ok(Object.entries(fontDigests).every(([name, [size, digest]]) => bundledFontBuffers[name].length === Number(size) && bundledFontBuffers[name].subarray(0, 4).toString('latin1') === 'wOF2' && crypto.createHash('sha256').update(bundledFontBuffers[name]).digest('hex') === digest) && !fs.existsSync(path.join(fontDir, 'nw-wenkai.woff2')) && !fs.existsSync(path.join(fontDir, 'LICENSE-LXGW-WenKai.txt')) && fs.existsSync(path.join(fontDir, 'LICENSE-Fandol.txt')) && fs.existsSync(path.join(fontDir, 'README-Fandol.txt')) && fs.readFileSync(path.join(fontDir, 'NOTICE.md'), 'utf8').includes('Fandol') && !fs.readFileSync(path.join(fontDir, 'NOTICE.md'), 'utf8').includes('WenKai'), 'R327 the three real WOFF2 faces match their original byte sizes and SHA-256 hashes; Fandol notices are present while WenKai/LXGW files stay absent');
ok(fontsCssFamilies.join(',') === 'NW FangSong,NW Kai,NW ShuSong' && (fontsCss.match(/@font-face/g) || []).length === 3 && embeddedFontFaces.every(([, file]) => fontsCss.includes(`url("fonts/${file}") format("woff2")`)) && !fontsCss.includes('NW WenKai') && /href="\/m\/fonts\.css\?v=[a-f0-9]+"/.test(text) && text.includes('/m/style.css?v=') && text.indexOf('/m/style.css?v=') < text.indexOf('/m/fonts.css?v=') && !styleText.includes('@font-face'), 'R327 the page links one font stylesheet defining exactly the three bundled faces; the main stylesheet remains free of font rules');
ok(styleText.includes('.sheet-overlay {') && styleText.includes('align-items: center; justify-content: center; padding: 20px;') && styleText.includes('.sheet.menu-page {') && styleText.includes('width: min(100%, 352px); max-width: 352px;') && styleText.includes('height: auto; max-height: min(82dvh, 640px); margin: 0;') && styleText.includes('border-radius: 18px; background: var(--paper);') && styleText.includes('box-shadow: 0 18px 48px rgba(0, 0, 0, 0.16), 0 2px 8px rgba(0, 0, 0, 0.08);') && styleText.includes('animation: popIn 0.18s ease both;'), 'R306 sync sheet is no longer a full screen: it is a compact, centered and scroll-safe paper window');
ok(styleText.includes('.modal-overlay.book-menu-overlay {') && styleText.includes('align-items: center; justify-content: center; padding: 20px;') && styleText.includes('background: var(--overlay-bg); animation: fadeIn 0.14s ease both;') && !styleText.includes('align-items: flex-start; justify-content: flex-end;'), 'R306 book detail menu and every secondary dialog it opens share centered modal layers instead of a corner drawer');
ok(styleText.includes('.export-options {') && styleText.includes('.export-option {') && styleText.includes('.export-option-name {') && styleText.includes('.export-option-note {'), 'R292 export format picker is styled in the modal');
// R294: only deliberate desktop finals ("完稿") travel with the library.
const clientBundle = fs.readFileSync(path.join(root, 'client', 'client.js'), 'utf8');
const lansyncSource = fs.readFileSync(path.join(root, 'lib', 'lansync.js'), 'utf8');
ok(lansyncSource.includes('function normalizeVersion(raw)') && lansyncSource.includes("if (!isObject(raw) || raw.kind !== 'final') return null;") && lansyncSource.includes("kind: 'final',") && !lansyncSource.includes('version.score') && lansyncSource.includes('if (Array.isArray(raw && raw.versions))') && lansyncSource.includes('function mergeLibraries(localRaw, remoteRaw)') && lansyncSource.includes('deletedVersionIds') && lansyncSource.includes("id.startsWith('mver_')") && lansyncSource.includes('const liveChapters = new Set();'), 'R295 host accepts only deliberate finals and merges desktop/mobile finals with tombstones and live-chapter pruning');
ok(clientBundle.includes('const versions = [];') && clientBundle.includes('for (const row of snapshot.versions || [])') && clientBundle.includes("if (!row || row.kind !== 'final' || row.id == null || row.chapterId == null) continue;") && clientBundle.includes("kind: 'final',") && clientBundle.includes('NW.crypto.isEncrypted(content)') && clientBundle.includes('NW.io.sync.push({ books, versions, deletedVersionIds })') && !clientBundle.includes('version.score = Number(row.score)'), 'R294/R295 desktop sync sends only deliberate finals (decrypting sealed bodies when unlocked) together with books and deletion tombstones');
const desktopAppSource = fs.readFileSync(path.join(root, 'client', 'src', '90-app.js'), 'utf8');
ok(desktopAppSource.includes("return novelPart + '|' + chapterPart + '|db' + dbTick;") && desktopAppSource.includes('[novels, chapters, dbTick]'), 'R293 DB notifications (saving/deleting/tagging a version) re-arm the desktop sync timer even when no chapter row changed');
ok(appJs.includes('versions: []') && appJs.includes('Array.isArray(src.versions)') && appJs.includes("v.kind !== 'final'") && appJs.includes("kind: 'final',") && appJs.includes("v && v.kind === 'final' && ids[String(v.chapterId)]") && appJs.includes('function versionsForBook(book)') && appJs.includes('function versionTag(version)') && appJs.includes("return label || '完稿';"), 'R294 mobile cache and book list keep only kind:final finals (defending against stale cached autos) and show a compact label');
ok(bookViewBlock.includes('data-action="open-book-menu"') && bookViewBlock.includes('data-action="new-chapter"') && !bookViewBlock.includes('data-action="open-versions"') && !bookViewBlock.includes('data-action="open-export"') && appJs.includes('<span class="book-menu-label">导出整本</span>') && appJs.includes('<span class="book-menu-label">完稿</span>') && appJs.includes('<span class="book-menu-label">查找替换</span>') && !appJs.includes('<span class="book-menu-label">章节排序</span>') && appJs.includes("modal.type === 'bookMenu'") && appJs.includes("modal.type === 'versions'") && appJs.includes('role="dialog" aria-modal="true" aria-labelledby="versionsTitle"') && appJs.includes('data-action="open-version"') && appJs.includes('data-action="versions-list"') && appJs.includes('versions-read-body') && appJs.includes('还没有完稿') && appJs.includes('在电脑上保存完稿后，会出现在这里。') && appJs.includes('>完稿</h2>') && appJs.includes('返回完稿列表') && appJs.includes('完稿正文') && appJs.includes('完稿列表') && appJs.includes('正在刷新完稿') && !appJs.includes('>历史版本</button>') && !appJs.includes('还没有历史版本') && !appJs.includes('· 完稿'), 'R298/R312 book page keeps only a quiet ··· menu at top right and 新章节 in the chapter heading; the book sheet holds 导出整本 / 完稿 / 查找替换 and R395 removes 章节排序, while the versions sheet still says 完稿 only');
ok(styleText.includes('.versions-card {') && styleText.includes('max-height: min(82dvh, 740px);') && styleText.includes('.versions-head {') && styleText.includes('.versions-item {') && styleText.includes('.version-tag {') && styleText.includes('.versions-empty-title {') && styleText.includes('.versions-read-body {') && styleText.includes('white-space: pre-wrap;') && styleText.includes('overflow-wrap: anywhere;') && styleText.includes('[data-theme="dark"]'), 'R294 finals sheet keeps the restrained paper dialog (list rows, tags, empty state, pre-wrapped reading area) compatible with dark theme');
  ok(styleText.includes('.offline-addr') && styleText.includes('.sheet-status') && styleText.includes('.sheet-backup') && !styleText.includes('.sheet-addr-hint') && !styleText.includes('.sheet-note') && !styleText.includes('.sheet-sync-action') && !styleText.includes('.sheet-sub') && !styleText.includes('.conn-card') && !appJs.includes('data-action="sheet-repair"') && !appJs.includes('data-action="sheet-unpair"') && !appJs.includes('>重新配对<') && !appJs.includes('>断开此手机<') && appJs.includes('class="sheet-status ') && appJs.includes("data-action=\"offline-download\"") && appJs.includes('id="autoBackupAddress"') && appJs.includes('function autoBackupAddressText()') && appJs.includes('Download/精神空间自动备份/精神空间-自动备份.json') && !appJs.includes("data-action=\"sheet-sync\"") && !appJs.includes('>立即同步<') && !appJs.includes('>下载离线版（无网也能写）<') && !appJs.includes('重新配对 / 换一台电脑') && !appJs.includes('class="sheet-note"') && !appJs.includes('class="conn-card"') && !appJs.includes('class="sheet-sub"'), 'R305/R314 connection page is reduced to a quiet status line, optional address controls, automatic sync and a passive auto-backup address; repair/unpair actions are removed');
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
r = await fetch(base + '/m/fonts.css');
const servedFontsCss = await r.text();
const fontsCssTag = r.headers.get('etag');
ok(r.status === 200 && /text\/css/.test(r.headers.get('content-type') || '') && servedFontsCss === fontsCss && r.headers.get('access-control-allow-origin') === '*' && r.headers.get('access-control-allow-private-network') === 'true', 'R327 LAN server serves the bundled font stylesheet as CSS with offline CORS headers');
r = await fetch(base + '/m/fonts.css', { headers: { 'if-none-match': fontsCssTag } });
await r.arrayBuffer();
ok(r.status === 304, 'R327 bundled font stylesheet supports conditional cache revalidation');
const servedFontPaths = Object.keys(fontDigests).map((name) => '/m/fonts/' + name);
const fontResponses = await Promise.all(servedFontPaths.map((url) => fetch(base + url)));
const servedFontBuffers = await Promise.all(fontResponses.map((res) => res.arrayBuffer().then((buf) => Buffer.from(buf))));
ok(fontResponses.every((res, index) => res.status === 200 && /^font\/woff2/.test(res.headers.get('content-type') || '') && res.headers.get('access-control-allow-origin') === '*' && res.headers.get('access-control-allow-private-network') === 'true' && res.headers.get('etag') && servedFontBuffers[index].equals(bundledFontBuffers[path.basename(servedFontPaths[index])])), 'R327 LAN server serves all three WOFF2 faces byte-for-byte with font MIME type, ETag and offline CORS headers');
const fontFaceTag = fontResponses[0].headers.get('etag');
r = await fetch(base + '/m/fonts/nw-fangsong.woff2', { headers: { 'if-none-match': fontFaceTag } });
await r.arrayBuffer();
ok(r.status === 304, 'R327 a bundled WOFF2 face returns 304 for its matching ETag');
r = await fetch(base + '/m/fonts/nw-wenkai.woff2');
await r.arrayBuffer();
ok(r.status === 404 && !loaderJs.includes('NW WenKai'), 'R327 removed WenKai face is neither served nor referenced by the offline loader');
ok(loaderJs.includes('nwOfflineFonts') && loaderJs.includes("OFFLINE_FONT_FAMILIES = ['NW FangSong', 'NW Kai', 'NW ShuSong']") && loaderJs.includes('function rawFontData(family)') && loaderJs.includes('function ensureFont(family)') && loaderJs.includes("document.querySelectorAll('script[data-nw-offline-font]')") && loaderJs.includes("typeof font.data !== 'string'") && loaderJs.includes('seed.fonts') && loaderJs.includes('data:font/woff2;base64,') && loaderJs.includes('format("woff2")') && loaderJs.includes('font-display:swap') && loaderJs.indexOf('function ensureFont(family)') < loaderJs.indexOf('var appScript') && !loaderJs.includes('NW WenKai'), 'R327/R340 offline loader keeps all three bundled fonts embedded, accepts only the three Fandol faces and no longer parses or injects their data-URI rules at startup');
const adaptiveIcon = path.join(root, 'android-shell', 'res', 'mipmap-anydpi-v26', 'ic_launcher.xml');
const oldBitmapForeground = path.join(root, 'android-shell', 'res', 'drawable-nodpi', 'ic_launcher_foreground.png');
const lightForeground = path.join(root, 'android-shell', 'res', 'drawable', 'ic_launcher_foreground.xml');
const removedNightForeground = path.join(root, 'android-shell', 'res', 'drawable-night', 'ic_launcher_foreground.xml');
const removedNightColors = path.join(root, 'android-shell', 'res', 'values-night', 'colors.xml');
const lightForegroundXml = fs.readFileSync(lightForeground, 'utf8');
const sealVectorShape = 'M37.9,30.9 H70.1 A7,7 0 0 1 77.1,37.9 V70.1 A7,7 0 0 1 70.1,77.1 H37.9 A7,7 0 0 1 30.9,70.1 V37.9 A7,7 0 0 1 37.9,30.9 Z';
const orbitVectorShape = 'M34.58,78.86 L33.7,78.17';
const iconResourceDirs = fs.readdirSync(path.join(root, 'android-shell', 'res'));
ok(fs.readFileSync(adaptiveIcon, 'utf8').includes('<adaptive-icon') && fs.readFileSync(adaptiveIcon, 'utf8').includes('android:drawable="@drawable/ic_launcher_foreground"') && !fs.existsSync(oldBitmapForeground) && !fs.existsSync(removedNightForeground) && !fs.existsSync(removedNightColors) && lightForegroundXml.includes('android:width="108dp"') && lightForegroundXml.includes('android:height="108dp"') && lightForegroundXml.includes('android:viewportWidth="108"') && lightForegroundXml.includes('android:viewportHeight="108"') && lightForegroundXml.includes(sealVectorShape) && lightForegroundXml.includes('M46.72 43.87H48.86') && lightForegroundXml.includes(orbitVectorShape) && (lightForegroundXml.match(/<path/g) || []).length === 3 && lightForegroundXml.includes('环行墨线') && lightForegroundXml.includes('固定为白底版本') && !lightForegroundXml.includes('rotate(225)'), 'R348 the one adaptive launcher foreground is the outlined 精 seal with its surrounding orbit ink line and fixed white-background wording, not the old pen bitmap or an ink droplet');
const vectorFills = xml => Array.from(xml.matchAll(/android:fillColor="(#[0-9A-F]+)"/g), match => match[1]);
ok(vectorFills(lightForegroundXml).join('|') === '#0B0B0B|#FFFFFF|#0B0B0B' && !lightForegroundXml.includes('#F3F3EF') && !lightForegroundXml.includes('values-night'), 'R348 seal and orbit are always black ink and the glyph stays white; there is no warm-ink night variant');
const mobileIconSvg = fs.readFileSync(path.join(root, 'mobile', 'icon.svg'), 'utf8');
const launcherColors = fs.readFileSync(path.join(root, 'android-shell', 'res', 'values', 'colors.xml'), 'utf8');
const launcherStyles = fs.readFileSync(path.join(root, 'android-shell', 'res', 'values', 'styles.xml'), 'utf8');
ok(mobileIconSvg.includes('viewBox="0 0 80 80"') && mobileIconSvg.includes('role="img" aria-label="精神空间"') && mobileIconSvg.includes('.paper { fill: #ffffff; }') && mobileIconSvg.includes('.ink { fill: #0b0b0b; }') && mobileIconSvg.includes('.glyph { fill: #ffffff; }') && !mobileIconSvg.includes('@media') && !mobileIconSvg.includes('prefers-color-scheme') && !mobileIconSvg.includes('#f3f3ef') && (mobileIconSvg.match(/fill: #0b0b0b/g) || []).length === 1 && mobileIconSvg.includes('class="glyph"') && (mobileIconSvg.match(/class="ink"/g) || []).length === 2 && (mobileIconSvg.match(/<path/g) || []).length === 3 && mobileIconSvg.includes('d="M18.42,67.62 L17.44,66.85') && mobileIconSvg.includes('环行墨线') && mobileIconSvg.includes('固定白底黑墨') && !mobileIconSvg.includes('Goran Spasojevic') && !mobileIconSvg.includes('rotate(225)') && !mobileIconSvg.includes('stroke="#000000"'), 'R348 web icon uses the rounded 精 seal with its surrounding orbit ink line on a fixed white background, without a dark color-scheme override or the retired fountain-pen drawing');
ok(launcherColors.includes('<color name="paper">#FFFFFF</color>') && launcherColors.includes('<color name="ink">#0B0B0B</color>') && launcherColors.includes('<color name="ic_launcher_background">#FFFFFF</color>') && !fs.existsSync(removedNightColors) && launcherStyles.includes('<item name="android:statusBarColor">@color/paper</item>') && launcherStyles.includes('<item name="android:navigationBarColor">@color/ink</item>') && launcherStyles.includes('<item name="android:windowLightStatusBar">true</item>'), 'R348 the adaptive launcher backdrop only has its fixed white default; the night override was removed while the shell paper and bars keep their palette');
const legacyIconSizes = { 'mipmap-mdpi': 48, 'mipmap-hdpi': 72, 'mipmap-xhdpi': 96, 'mipmap-xxhdpi': 144, 'mipmap-xxxhdpi': 192 };
ok(Object.entries(legacyIconSizes).every(([dir, size]) => {
  const png = fs.readFileSync(path.join(root, 'android-shell', 'res', dir, 'ic_launcher.png'));
  return png.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) && png.length > 1000 && png.readUInt32BE(16) === size && png.readUInt32BE(20) === size && png[24] === 8 && png[25] === 2;
}) && !iconResourceDirs.some(name => name === 'drawable-night' || name.startsWith('mipmap-night-')), 'R348 five opaque white-background fallback PNGs remain for API 24-25; API 26+ uses only the fixed day adaptive icon, with no night drawable/color override or extra legacy layer')
ok(appJs.includes("window.NWAndroid.setStatusBarTheme(dark ? 'dark' : 'light')") && mainActivity.includes('public void setStatusBarTheme(final String theme)') && mainActivity.includes('"dark".equalsIgnoreCase(theme)') && mainActivity.includes('runOnUiThread(new Runnable()') && mainActivity.includes('applySystemBars(dark);') && !mainActivity.includes('getSharedPreferences'), 'R339 mobile theme changes update the live native status bars through the bridge without saving a startup theme');
ok(mainActivity.includes('private void applySystemBars(boolean dark)') && mainActivity.includes('int barColor = dark ? NIGHT_PAPER : PAPER;') && mainActivity.includes('getWindow().setStatusBarColor(barColor);') && mainActivity.includes('flags &= ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;') && mainActivity.includes('flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;') && mainActivity.includes('setNavigationBarColor(barColor);') && mainActivity.includes('View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR') && mainActivity.includes('webView.setBackgroundColor(barColor);') && mainActivity.includes('applySystemBars(launchDark);'), 'R304 native system bars follow the web night/day theme: black status bar with light icons at night, white with dark icons by day, plus matching WebView background');
const nightStyles = fs.readFileSync(path.join(root, 'android-shell', 'res', 'values-night', 'styles.xml'), 'utf8');
ok(appJs.includes('function applyTheme(theme, followsSystem)') && appJs.includes("window.NWAndroid.setApplicationTheme(dark ? 'dark' : 'light', followsSystem !== false)") && appJs.includes('applyTheme(next, false);') && appJs.includes('applyTheme(currentTheme(), followsSystemTheme());') && appJs.includes("if (followsSystemTheme()) applyTheme(systemTheme(), true);"), 'R338 the page tells the shell whether the reader chose a theme or is following the phone');
ok(launcherStyles.includes('name="AppThemeDark"') && launcherStyles.includes('name="AppThemeLight"') && launcherStyles.includes('@color/night_paper') && launcherStyles.includes('@color/night_ink') && launcherStyles.includes('<item name="android:windowSplashScreenBackground">@color/paper</item>') && launcherStyles.includes('<item name="android:windowLightNavigationBar">true</item>') && launcherColors.includes('<color name="night_paper">#1F1F1F</color>') && launcherColors.includes('<color name="night_ink">#D9D9D9</color>') && /<style name="AppTheme"[^>]*Theme\.Material\.NoActionBar/.test(nightStyles) && nightStyles.includes('@color/night_paper') && nightStyles.includes('<item name="android:windowLightStatusBar">false</item>') && nightStyles.includes('<item name="android:windowLightNavigationBar">false</item>'), 'R334 Android cold-start window and splash have a real ink-dark resource variant with light system icons');
ok(mainActivity.includes('resetApplicationNightMode();') && mainActivity.indexOf('resetApplicationNightMode();') < mainActivity.indexOf('boolean systemDark = isSystemNightMode();') && mainActivity.includes('launchDark ? "AppThemeDark" : "AppThemeLight", "style", getPackageName()') && mainActivity.includes('if (launchTheme != 0) setTheme(launchTheme);') && mainActivity.indexOf('setTheme(launchTheme);') < mainActivity.indexOf('super.onCreate(savedInstanceState);') && mainActivity.includes('boolean launchDark = systemDark;') && mainActivity.includes('private static final int NIGHT_PAPER = Color.rgb(0x1F, 0x1F, 0x1F);') && mainActivity.includes('launchRoot.setBackgroundColor(launchDark ? NIGHT_PAPER : PAPER);') && mainActivity.includes('view.setBackgroundColor(currentDark ? NIGHT_PAPER : PAPER);') && !mainActivity.includes('themePrefs'), 'R339 every fresh launch clears any old app night override and chooses its native launch window and splash from the phone before the first frame');
ok(mainActivity.includes('private boolean isSystemNightMode()') && mainActivity.includes('Configuration.UI_MODE_NIGHT_MASK') && mainActivity.includes('private void resetApplicationNightMode()') && mainActivity.includes('manager.setApplicationNightMode(UiModeManager.MODE_NIGHT_AUTO);') && !mainActivity.includes('MODE_NIGHT_YES : UiModeManager.MODE_NIGHT_NO') && !mainActivity.includes('appliedApplicationNightMode') && mainActivity.includes('public void setApplicationTheme(final String theme, final boolean followsSystem)') && mainActivity.includes('sessionFollowsSystem = followsSystem;') && !mainActivity.includes('putBoolean('), 'R339 Android 12+ only resets legacy app night overrides to AUTO; manual choices never become a persistent system override');
const blankSplashIcon = '<item name="android:windowSplashScreenAnimatedIcon">@drawable/nw_splash_blank</item>';
const splashIconBg = '<item name="android:windowSplashScreenIconBackgroundColor">@android:color/transparent</item>';
const adaptiveIconXml = fs.readFileSync(path.join(root, 'android-shell', 'res', 'mipmap-anydpi-v26', 'ic_launcher.xml'), 'utf8');
const blankSplashXml = fs.readFileSync(path.join(root, 'android-shell', 'res', 'drawable', 'nw_splash_blank.xml'), 'utf8');
const removedSplashDrawables = ['nw_splash_loading_light.xml', 'nw_splash_loading_dark.xml'].map(name => path.join(root, 'android-shell', 'res', 'drawable', name));
ok(launcherStyles.split(blankSplashIcon).length === 4 && nightStyles.split(blankSplashIcon).length === 2 && launcherStyles.split(splashIconBg).length === 4 && nightStyles.split(splashIconBg).length === 2 && !launcherStyles.includes('@mipmap/ic_launcher</item>') && !nightStyles.includes('@mipmap/ic_launcher</item>') && blankSplashXml.includes('android:shape="rectangle"') && blankSplashXml.includes('android:width="288dp" android:height="288dp"') && blankSplashXml.includes('<solid android:color="@android:color/transparent" />') && removedSplashDrawables.every(file => !fs.existsSync(file)) && adaptiveIconXml.includes('<foreground android:drawable="@drawable/ic_launcher_foreground" />'), 'R346 all four day/night starting windows use only a transparent blank icon, never the pen launcher icon or an obsolete static splash; the launcher icon resource itself is preserved');
const bootCoverSource = fs.readFileSync(path.join(root, 'android-shell', 'src', 'com', 'novelwriter', 'app', 'BootCoverView.java'), 'utf8');
ok(bootCoverSource.includes('final class BootCoverView extends View') && bootCoverSource.includes('private static final float MARK_DP = 64f;') && bootCoverSource.includes('private static final float ORBIT_RADIUS_DP = 40f;') && bootCoverSource.includes('private static final float ORBIT_TRAIL_DEGREES = 118f;') && bootCoverSource.includes('private static final float ORBIT_SPEED_DEGREES_PER_SECOND = 150f;') && bootCoverSource.includes('private SweepGradient orbitShader;') && bootCoverSource.slice(bootCoverSource.indexOf('protected void onAttachedToWindow()'), bootCoverSource.indexOf('protected void onDetachedFromWindow()')).indexOf('startedAtNanos') < 0 && bootCoverSource.includes('if (startedAtNanos == 0L) startedAtNanos = now;') && bootCoverSource.includes('float seconds = (now - startedAtNanos) / 1000000000f;') && bootCoverSource.includes('drawRipple(canvas, seconds, 0.09f') && bootCoverSource.includes('drawRipple(canvas, seconds, 0.23f') && bootCoverSource.includes('canvas.drawCircle(centerX, centerY, radius, sealPaint);') && bootCoverSource.includes('canvas.drawRoundRect(centerX - width / 2f, centerY - height / 2f,') && bootCoverSource.includes('float glyphAppear = easeOutCubic(clamp((seconds - 0.52f) / 0.35f));') && bootCoverSource.includes('canvas.drawText("精", 0f, glyphBaseline, glyphPaint);') && bootCoverSource.includes('float captionAppear = easeOutCubic(clamp((seconds - 0.68f) / 0.38f));') && bootCoverSource.includes('float orbitAppear = easeOutCubic(clamp((seconds - 0.36f) / 0.50f));') && bootCoverSource.includes('canvas.rotate(headDegrees - ORBIT_TRAIL_DEGREES);') && bootCoverSource.includes('canvas.drawArc(-radius, -radius, radius, radius, 0f, ORBIT_TRAIL_DEGREES, false, orbitPaint);') && bootCoverSource.includes('orbitPaint.setStrokeCap(Paint.Cap.ROUND);') && bootCoverSource.includes('if (isAttachedToWindow()) postInvalidateOnAnimation();') && bootCoverSource.includes('protected void onDetachedFromWindow()') && bootCoverSource.includes('startedAtNanos = 0L;') && bootCoverSource.includes('setLetterSpacing(0.16f)') && !bootCoverSource.includes('ic_launcher') && !bootCoverSource.includes('Bitmap'), 'R346 ink drop blooms into a rounded seal, the title and caption appear once, and a gradient brush orbit keeps moving until detach; all drawn natively without the pen artwork or bitmaps');
const createWebViewAt = mainActivity.indexOf('private void createWebView(FrameLayout launchRoot, boolean launchDark)');
const onCreateText = mainActivity.slice(mainActivity.indexOf('protected void onCreate(Bundle savedInstanceState)'), createWebViewAt);
const createWebViewText = mainActivity.slice(createWebViewAt, mainActivity.indexOf('private String launchUrl(boolean dark)'));
const apiSplashStart = onCreateText.indexOf('if (Build.VERSION.SDK_INT >= 31)');
const apiSplashBranch = onCreateText.slice(apiSplashStart, onCreateText.indexOf('launchRoot.getViewTreeObserver()'));
const coverAddAt = onCreateText.indexOf('bootCover = new BootCoverView(this, launchDark);');
const coverContentAt = onCreateText.indexOf('setContentView(launchRoot, new ViewGroup.LayoutParams', coverAddAt);
const coverDrawAt = onCreateText.indexOf('launchRoot.getViewTreeObserver().addOnDrawListener(new ViewTreeObserver.OnDrawListener()', apiSplashStart);
const coverBuildAt = onCreateText.indexOf('createWebView(launchRoot, launchDark);', coverDrawAt);
ok(apiSplashStart > 0 && coverAddAt > 0 && coverAddAt < coverContentAt && coverContentAt < apiSplashStart && apiSplashStart < coverDrawAt && coverDrawAt < coverBuildAt && onCreateText.indexOf('launchRoot.addView(bootCover, new FrameLayout.LayoutParams') > coverAddAt && onCreateText.indexOf('launchRoot.addView(bootCover, new FrameLayout.LayoutParams') < coverContentAt && onCreateText.split('createWebView(launchRoot, launchDark);').length === 2 && onCreateText.includes('launchRoot.postDelayed(new Runnable()') && onCreateText.indexOf('launchRoot.postDelayed(new Runnable()') < coverBuildAt && onCreateText.includes('}, BOOT_INTRO_MS);') && mainActivity.includes('BOOT_INTRO_MS = 1100;') && onCreateText.includes('if (scheduled) return;') && onCreateText.includes('scheduled = true;') && apiSplashBranch.includes('getSplashScreen().setOnExitAnimationListener') && apiSplashBranch.includes('splashScreenView.remove();') && !apiSplashBranch.includes('nativeSplash =') && !apiSplashBranch.includes('createWebView') && !onCreateText.includes('new WebView(this)') && createWebViewText.includes('if (webView != null || isFinishing() || isDestroyed()) return;') && createWebViewText.includes('boolean currentDark = sessionFollowsSystem ? isSystemNightMode() : launchDark;') && createWebViewText.includes('launchRoot.addView(view, 0, new FrameLayout.LayoutParams') && createWebViewText.includes('view.loadUrl(launchUrl(currentDark));') && createWebViewText.includes('applySystemBars(currentDark);') && mainActivity.split('new WebView(this)').length === 2, 'R346 every API uses the animated cover above a WebView built only after its first draw; Android 12+ dismisses the blank platform splash immediately and never holds or morphs it');
ok(mainActivity.includes('private static final long SPLASH_FADE_MS = 180;') && mainActivity.includes('private View fadingCover;') && mainActivity.includes('private final Runnable finishBoot = new Runnable()') && mainActivity.includes('if (bootFinished) return;') && mainActivity.includes('final View cover = bootCover;') && mainActivity.includes('bootCover = null;') && mainActivity.includes('if (cover == null) return;') && mainActivity.includes('cover.animate().alpha(0f).setDuration(SPLASH_FADE_MS)') && mainActivity.includes('new DecelerateInterpolator()') && mainActivity.includes('parent.removeView(cover);') && mainActivity.includes('if (fadingCover != null) {') && mainActivity.includes('fadingCover.animate().cancel();') && !mainActivity.includes('nativeSplash') && !mainActivity.includes('fadingSplash') && mainActivity.includes('public void bootReady()') && mainActivity.includes('runOnUiThread(finishBoot);') && createWebViewText.includes('view.postDelayed(finishBoot, BOOT_COVER_TIMEOUT_MS);') && mainActivity.includes('BOOT_COVER_TIMEOUT_MS = 30000') && appJs.includes('window.NWAndroid.bootReady()') && appJs.includes('window.requestAnimationFrame(function () { window.requestAnimationFrame(reportBootReady); });'), 'R346 the moving cover stays until two painted web frames or the fallback timeout, then fades once for 180ms and is removed; cleanup and boot bridge remain intact');
ok(styleText.includes('.top-more-btn:active, .theme-btn:active { background: transparent; color: var(--ink); }') && styleText.includes('.book-more-btn:active { background: transparent; }') && !styleText.includes('.book-more-btn:active { background: var(--paper-deep); }') , 'R337 more menus and theme toggles have no pressed fill on shelf/book pages');
ok(styleText.includes('.more-dots { display: block; width: 3px; height: 3px; border-radius: 50%; background: currentColor; box-shadow: -6px 0 0 currentColor, 6px 0 0 currentColor; font-size: 0; line-height: 0; letter-spacing: 0; transform: none; }') && !styleText.includes('transform: translateY(-2px);'), 'R350 both more-menu buttons center three equal CSS dots vertically and horizontally instead of nudging a font glyph upward');
ok(styleText.includes('padding: calc(12px + env(safe-area-inset-top)) 15px 12px 24px;') && styleText.includes('width: 44px; height: 44px; min-height: 44px; margin: 0 -13px 0 0; padding: 0;') && styleText.includes('.icon-btn.book-more-btn { width: 44px; height: 44px; margin: 0 -13px 0 0;') && styleText.includes('width: 44px; height: 44px; min-height: 44px; padding: 0; margin: -10px -13px -10px 0;') && styleText.includes('.topbar { padding-left: 20px; padding-right: 11px; gap: 6px; }') && !styleText.includes('.shelf-add { margin-right: -8px; }') && !styleText.includes('.book-more-btn { width: 44px; height: 44px; margin-right: -8px; }') && !styleText.includes('.chapter-add-btn { margin-right: -8px; }'), 'R351 the top-more button, both plus buttons and the shelf/chapter row arrows share the same right-hand vertical axis at every width; narrow layout no longer overrides those margins');
ok(appJs.includes('function followsSystemTheme()') && appJs.includes('function applySystemTheme(theme)') && appJs.includes('var themeFollowsSystem = true;') && appJs.includes('themeFollowsSystem && !(info && info.follows === false)') && appJs.includes('themeFollowsSystem = false;') && appJs.includes('if (!followsSystemTheme()) return false;') && appJs.includes('if (info) info.system = theme;') && appJs.includes('if (followsSystemTheme()) applyTheme(systemTheme(), true);') && appJs.includes('applySystemTheme: applySystemTheme,') && !appJs.includes('nw-mobile-theme') && !appJs.includes('localStorage.setItem(THEME_KEY') && mainActivity.includes('private volatile boolean sessionFollowsSystem = true;') && mainActivity.includes('public void onConfigurationChanged(Configuration newConfig)') && mainActivity.includes('syncFollowedSystemTheme();') && mainActivity.includes('syncWebSystemTheme(systemDark);') && mainActivity.includes('if (!sessionFollowsSystem) return;') && mainActivity.includes('view.loadUrl(launchUrl(currentDark));') && mainActivity.includes('nwLaunchTheme=') && mainActivity.includes('&nwFollowsSystem=1') && !mainActivity.includes('onSaveInstanceState') && bootThemeJs.includes('window.__NWNativeTheme = { system: nativeTheme, launch: nativeLaunch || nativeTheme, follows: true };') && bootThemeJs.includes("window.localStorage.removeItem('nw-mobile-theme')") && bootThemeJs.includes('var theme = nativeTheme;'), 'R339 each launch follows the phone before first paint and pushes live uiMode changes only while this run still follows it; a manual pick lasts only for the current run and is never saved');
ok(styleText.includes(':root[data-theme="dark"] .boot-text { color: var(--ink); }') && bootCoverSource.includes('Color.rgb(0xD9, 0xD9, 0xD9)') && bootCoverSource.includes('Color.rgb(0x74, 0x74, 0x6E)'), 'R368 the dark loading caption uses the graphite palette ink across the web loader and native first frame');
ok(styleText.includes('--paper: #1f1f1f;') && styleText.includes('--ink: #d9d9d9;') && styleText.includes('--editor-ink: #d9d9d9;') && styleText.includes('--muted: #9a9a9a;') && styleText.includes('--card: #242424;') && styleText.includes('--note-mark: #e3a397;') && styleText.includes('background: var(--card);') && !styleText.includes('background: #151515;') && bootThemeJs.includes("theme === 'dark' ? '#1f1f1f' : '#ffffff'") && appJs.includes("dark ? '#1f1f1f' : '#ffffff'") && bootCoverSource.includes('paperColor = dark ? Color.rgb(0x1F, 0x1F, 0x1F) : Color.WHITE;') && bootCoverSource.includes('markColor = dark ? Color.rgb(0xD9, 0xD9, 0xD9) : Color.rgb(0x0B, 0x0B, 0x0B);') && bootCoverSource.includes('onMarkColor = dark ? Color.rgb(0x1F, 0x1F, 0x1F) : Color.WHITE;') && mainActivity.includes('private static final int NIGHT_INK = Color.rgb(0xD9, 0xD9, 0xD9);'), 'R368 dark mode and launch surfaces use the specified graphite #1F1F1F ground, #D9D9D9 ink and neutral gray layers while light stays unchanged');
ok(styleText.includes('padding: calc(8px + env(safe-area-inset-top)) 15px 4px 20px;') && styleText.includes('padding: 0 15px 4px 20px; border-bottom: none;') && styleText.includes('.editor-topline { padding: calc(6px + env(safe-area-inset-top)) 11px 3px 16px; gap: 4px; }') && styleText.includes('.editor-head { padding: 0 11px 4px 16px; gap: 6px; min-height: 34px; }') && styleText.includes('transform: translateX(4px);') && styleText.includes('.delete-dialog-card .flat-dialog-actions { gap: 18px; padding: 2px 4px 2px 8px; transform: translateX(8px); }') && styleText.includes('.flat-dialog-card[aria-labelledby="repairTitle"] .flat-dialog-actions { transform: translateX(8px); }') && styleText.includes('.sheet-secondary-arrow { flex: none; margin-right: 12px;') && styleText.includes('position: relative; left: -4.5px;') && styleText.includes('padding: 10px 10px 11px 20px;') && styleText.includes('.versions-foot { padding-left: 16px; padding-right: 6px;') && styleText.includes('.font-picker-check { flex: none; position: relative; left: 2px;') && styleText.includes('.organize-card .book-menu-close,\n.organize-confirm-card .book-menu-close { transform: translateX(-7.4px); }') && styleText.includes('.organize-actions { flex: none; margin-top: 0; transform: translateX(-3.4px); }') && styleText.includes('.organize-results + .organize-actions { transform: translateX(7.4px); }') && styleText.includes('.organize-confirm-card .flat-dialog-actions { transform: translateX(7.4px); }'), 'R352 editor tools, modal close icons, text actions, chevrons and organizer controls share optical right-hand axes without clipping long labels or buttons; organizer uses a balanced middle axis and the manuscript mirror geometry stays unchanged');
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

// --- R294 only deliberate finals ("完稿") ride the mirror with the library
const versionRows = [
  { id: 'ver_r294_old', chapterId: c1, content: '更早的完稿', words: 5, createdAt: 1700000000000, kind: 'final', label: '第1稿', note: '第一稿完稿', score: 88.5, junk: 'drop me' },
  { id: 'ver_r294_new', chapterId: c1, content: '最新完稿\n第二行', words: 8, createdAt: 1800000000000, kind: 'final' },
  { id: 'ver_r294_auto', chapterId: c1, content: '自动快照不该上桌', words: 9, createdAt: 1850000000000, kind: 'auto', label: '自动快照' },
  { id: 'ver_r294_plain', chapterId: c1, content: '没有 kind 的旧记录', words: 9, createdAt: 1860000000000, label: '旧快照' },
  { id: 'ver_r294_old', chapterId: c1, content: 'duplicate id should be ignored', createdAt: 1900000000000, kind: 'final' },
  { id: '', chapterId: c1, content: 'missing id', kind: 'final' },
  { id: 'ver_r294_no_chapter', content: 'missing chapter', kind: 'final' },
];
let hp = await lansync.pushLibrary({
  books: [{
    id: 'mbook_r294_finals', title: '完稿样例', updatedAt: 1700000000000,
    chapters: [{ id: c1, title: '第一章', content: '正文', order: 0, finalVersionId: '' }],
  }],
  versions: versionRows,
});
ok(hp.library.versions.length === 2 && hp.library.versions[0].id === 'ver_r294_new' && hp.library.versions[1].id === 'ver_r294_old', 'R294 host push keeps only deliberate finals, drops autos/plain rows and deduplicates/sorts them');
ok(hp.library.versions[1].label === '第1稿' && hp.library.versions[1].note === '第一稿完稿' && !('score' in hp.library.versions[1]) && !('junk' in hp.library.versions[1]) && hp.library.versions.every((v) => v.kind === 'final'), 'R294 final label and note survive normalization while score, auto snapshots and unknown fields are dropped');
res = await signed({ lastRev: '', ops: [] });
ok(res.res.status === 200 && res.json.ok === true && Array.isArray(res.json.library.versions) && res.json.library.versions.length === 2 && res.json.library.versions[0].content === '最新完稿\n第二行' && res.json.library.versions.every((v) => v.kind === 'final'), 'R294 signed mobile pull receives only finals with readable content');
hp = await lansync.pushLibrary({ books: [] });
ok(hp.library.versions.length === 2 && hp.library.versions[0].id === 'ver_r294_new', 'R294 older desktop/mobile payloads without versions leave the mirror finals untouched');
const keptHistory = await lansync.mutateLibrary((working) => ({ write: true, seen: working.versions.length }));
ok(keptHistory.seen === 2 && keptHistory.library.versions.length === 2 && keptHistory.library.versions.every((v) => v.kind === 'final'), 'R294 mobile chapter mutations preserve finals');
hp = await lansync.pushLibrary({ books: [], versions: [{ id: 'ver_r294_only_auto', chapterId: c1, content: 'only auto', kind: 'auto' }] });
ok(Array.isArray(hp.library.versions) && hp.library.versions.length === 0, 'R294 a desktop push carrying only auto snapshots clears the final set instead of leaking snapshots');
hp = await lansync.pushLibrary({ books: [], versions: [] });
ok(Array.isArray(hp.library.versions) && hp.library.versions.length === 0, 'R294 an explicit empty final list clears the final set');

// --- R295 mobile finalize / choose print copy / tombstones / desktop pull guard
ok(lansyncSource.includes('const hasVersionData = Array.isArray(local.versions) || Array.isArray(remote.versions);') && lansyncSource.includes('if (!liveChapters.has(String(version.chapterId))) finals.delete(id);') && lansyncSource.includes('if (chapter.finalVersionId && !finals.has(String(chapter.finalVersionId))) delete chapter.finalVersionId;'), 'R295 mirror drops finals whose chapter was deleted and clears dangling print pins');
const emptyPinBook = lansync.normalizeLibrary({ books: [{ id: 'b_pin', chapters: [{ id: 'c_pin', finalVersionId: '' }] }] }).books[0];
const absentPinBook = lansync.normalizeLibrary({ books: [{ id: 'b_pin', chapters: [{ id: 'c_pin' }] }] }).books[0];
ok(Object.prototype.hasOwnProperty.call(emptyPinBook.chapters[0], 'finalVersionId') && emptyPinBook.chapters[0].finalVersionId === '' && !Object.prototype.hasOwnProperty.call(absentPinBook.chapters[0], 'finalVersionId'), 'R295 explicit empty pin survives normalization so desktop can clear it; absent legacy pins stay unknown');
ok(clientBundle.includes('deletedVersionIds') && clientBundle.includes('applyFinals') && clientBundle.includes('NW.db.clearVersionTombstones') && clientBundle.includes('finalVersionId: String(row.finalVersionId || \'\')') && clientBundle.includes('liveRemoteChapters'), 'R295 desktop bundle pushes pins and deletion tombstones, applies mobile finals, and guards against orphan finals');
ok(appJs.includes('function saveCurrentAsFinal(') && appJs.includes('function changePrintCopy(') && appJs.includes('function rollbackPin(') && appJs.includes('function newFinalVersionId(') && appJs.includes("type: 'saveFinal'") && appJs.includes("type: 'setFinalVersion'") && appJs.includes('data-action="save-final"') && appJs.includes('data-action="pin-version"') && appJs.includes('function printCopyForChapter(') && appJs.includes('function isPrintCopy(') && appJs.includes('exportPrintCount'), 'R295 mobile has finalize, choose print copy, optimistic rollback and export pin awareness');
ok(styleText.includes('.editor-top-final {') && styleText.includes('.versions-pin-btn {') && styleText.includes('.versions-foot {') && styleText.includes('.version-tag.is-print {') && !styleText.includes('.editor-final-btn') && !styleText.includes('.editor-menu-save') && !styleText.includes('.editor-save-final-btn'), 'finalize is a quiet inline action beside the chapter title, dead editor-sheet menu styles are gone, and print-copy styling remains intact');

// --- R298 book page: borderless title + ··· menu, chapter add beside the directory label
const bookHeroStart = bookViewBlock.indexOf('<header class="book-hero">');
const bookHeroEnd = bookViewBlock.indexOf('</header>', bookHeroStart);
const bookHeroBlock = bookHeroStart >= 0 && bookHeroEnd > bookHeroStart ? bookViewBlock.slice(bookHeroStart, bookHeroEnd) : '';
const chapterHeadStart = bookViewBlock.indexOf('<div class="chapter-head">');
const chapterHeadEnd = bookViewBlock.indexOf('</div>', chapterHeadStart);
const chapterHeadBlock = chapterHeadStart >= 0 && chapterHeadEnd > chapterHeadStart ? bookViewBlock.slice(chapterHeadStart, chapterHeadEnd) : '';
const menuStart = appJs.indexOf("if (modal.type === 'bookMenu')");
const menuEnd = menuStart >= 0 ? appJs.indexOf("if (modal.type === 'versions')", menuStart) : -1;
const menuBlock = menuStart >= 0 && menuEnd > menuStart ? appJs.slice(menuStart, menuEnd) : '';
const menuExportIdx = menuBlock.indexOf('data-action="open-export"');
const menuFinalsIdx = menuBlock.indexOf('data-action="open-versions"');
const menuFindIdx = menuBlock.indexOf('data-action="open-find-replace"');

ok(bookHeroBlock.includes('class="book-hero-top"') && bookHeroBlock.includes('id="bookTitleInput"') && bookHeroBlock.includes('class="book-hero-title book-title-input"') && bookHeroBlock.includes('type="text"') && bookHeroBlock.includes('value="\' + esc(book.title) + \'"') && bookHeroBlock.includes('data-book="\' + esc(book.id) + \'"') && bookHeroBlock.includes('aria-label="书名，点按修改"') && bookHeroBlock.includes('title="点按修改书名"') && bookHeroBlock.includes('data-action="open-book-menu"') && bookHeroBlock.includes('aria-label="更多本书操作"') && bookHeroBlock.includes('more-dots') && !bookHeroBlock.includes('data-action="new-chapter"') && !bookHeroBlock.includes('data-action="open-export"') && !bookHeroBlock.includes('data-action="open-versions"') && !bookHeroBlock.includes('data-action="rename-book"') && !bookViewBlock.includes('book-hero-actions') && chapterHeadBlock.includes('class="chapter-head-side"') && chapterHeadBlock.includes('chapter-head-count') && chapterHeadBlock.includes('data-action="new-chapter"') && chapterHeadBlock.includes('aria-label="新建章节"') && chapterHeadBlock.includes('title="新建章节"') && chapterHeadBlock.includes("ICON.plus + '</button>'") && !chapterHeadBlock.includes('＋ 新章节') && !chapterHeadBlock.includes('chapter-organize-btn') && !chapterHeadBlock.includes('整理'), 'R313 the book page header holds the directly editable book title and quiet ··· menu; beside 共 N 章 there is only the plus new-chapter button and no organize/rename buttons');
ok(styleText.includes('.book-hero-top { display: flex; align-items: flex-start; gap: 10px; }') && styleText.includes('.book-hero-title {') && styleText.includes('font-size: 26px; line-height: 1.25;') && styleText.includes('.more-dots { display: block;') && styleText.includes('.chapter-add-btn {') && styleText.includes('.book-menu-card {') && styleText.includes('width: min(100%, 288px); max-width: 288px;') && styleText.includes('.book-menu-title {') && styleText.includes('font-size: 13px; font-weight: 500;') && styleText.includes('.book-menu-close {') && styleText.includes('.book-menu-item {') && styleText.includes('min-height: 48px;') && styleText.includes('.book-menu-label { flex: 1;') && styleText.includes('.book-menu-note {') && !styleText.includes('.book-hero-actions') && !styleText.includes('.book-new-btn') && !styleText.includes('.book-hero-tools') && menuStart >= 0 && menuBlock.includes('class="modal-overlay book-menu-overlay"') && menuBlock.includes('class="modal-card book-menu-card"') && menuBlock.includes('role="dialog" aria-modal="true" aria-labelledby="bookMenuTitle"') && menuBlock.includes('class="book-menu-title"') && menuBlock.includes('class="book-menu-label">导出整本</span>') && menuBlock.includes('class="book-menu-label">完稿</span>') && menuBlock.includes('class="book-menu-label">查找替换</span>') && !menuBlock.includes('class="book-menu-label">章节排序</span>') && menuBlock.includes('data-action="open-export"') && menuBlock.includes('data-action="open-versions"') && menuBlock.includes('data-action="open-find-replace"') && !menuBlock.includes('data-action="open-chapter-order"') && menuBlock.includes('data-action="modal-close"') && !menuBlock.includes('删除') && !menuBlock.includes('ask-delete-book') && !menuBlock.includes('is-danger') && !menuBlock.includes('book-menu-arrow') && !menuBlock.includes('book-menu-sub') && !menuBlock.includes('修改书名') && menuExportIdx >= 0 && menuExportIdx < menuFinalsIdx && menuFinalsIdx < menuFindIdx && !menuBlock.includes('book-menu-label">作者') && menuBlock.includes('data-action="set-colophon-date"') && menuBlock.includes('class="book-colophon-clear"') && menuBlock.includes('aria-label="清除文末日期">清除</button>') && !menuBlock.includes('edit-book-author'), 'R312/R395 the book ··· opens a compact rounded white-paper card with four plain-text rows 导出整本 / 完稿 / 查找替换 and the inline date with a small 清除; author belongs in global settings and there are no rename or delete actions');
ok(appJs.includes('function openDeleteDialog(') && appJs.includes('function performDeleteBook(') && appJs.includes('function performDeleteChapter(') && appJs.includes('function performDeleteVersion(') && appJs.includes('function confirmDeleteDialog(') && appJs.includes('function cancelRowLongPress(') && appJs.includes('function dropPendingOps(') && appJs.includes("type: 'deleteBook'") && appJs.includes("type: 'deleteChapter'") && appJs.includes("type: 'deleteVersion', bookId: book.id, chapterId: String(version.chapterId)") && appJs.includes('class="flat-text-btn versions-delete-btn is-danger"') && appJs.includes('data-action="confirm-delete"') && appJs.includes('id="deleteDialogCancel"') && appJs.includes("action === 'cancel-delete'") && appJs.includes("res.code === 'book-missing' || res.code === 'chapter-missing' || res.code === 'version-missing'") && appJs.includes('共 \' + book.chapters.length + \' 章</span>') && !appJs.includes('长按可删') && appJs.includes("var deleteButtonLabel = '删除';") && !appJs.includes("deleteButtonLabel = '删除这") && (appJs.match(/deleteButtonLabel/g) || []).length === 2, 'R307/R309 mobile can delete a book, a chapter (long-press) or one final after confirming, clears local pins/drafts and retries offline deletions safely; every destructive confirm button says only 删除 and the chapter count no longer mentions long-press deleting');
ok(styleText.includes('--danger-ink: #96362d;') && styleText.includes('--danger-press: #302222;') && !styleText.includes('.book-menu-item.is-danger') && styleText.includes('.versions-foot-actions { display: inline-flex;') && styleText.includes('.delete-dialog-card .flat-dialog-title') && styleText.includes('.delete-dialog-desc {') && styleText.includes('.delete-confirm-btn { color: var(--danger-ink);') && styleText.includes('border-radius: 18px; padding: 24px 22px 20px;') && styleText.includes('.modal-card.menu-page, .modal-card.versions-card, .modal-card.book-menu-card, .modal-card.flat-dialog-card { border-radius: 16px; }') && styleText.includes('.book-row, .chapter-row { -webkit-user-select: none;') && styleText.includes('.book-row.is-pressing, .chapter-row.is-pressing { opacity: 0.55; }'), 'R307 destructive actions keep the 白描 flat-card/text buttons and only introduce a restrained dark-red ink; all small windows share rounded corners');

// fresh revision after the direct mirror edits above
res = await signed({ lastRev: '', ops: [] });
rev = res.json.rev;
const b2 = 'mbook_r295';
const c2 = 'mchap_r295';
const v2a = 'mver_r295_a';
const v2b = 'mver_r295_b';
res = await signed({ lastRev: rev, ops: [
  { opId: 'r295_op1', type: 'createBook', bookId: b2, title: '付印稿之书', author: '作者' },
  { opId: 'r295_op2', type: 'createChapter', bookId: b2, bookTitle: '付印稿之书', chapterId: c2, title: '第一章', content: '' },
  { opId: 'r295_op3', type: 'saveChapter', bookId: b2, chapterId: c2, baseHash: sha(''), content: '正在写的初稿' },
  { opId: 'r295_op4', type: 'saveFinal', bookId: b2, chapterId: c2, versionId: v2a, content: '定下来的\n第一稿', words: 9, setFinal: true },
] });
ok(res.json.results.every((x) => x.status === 'applied'), 'R295 mobile can create a final from the current draft');
ok(res.json.results[3].pinned === true && res.json.results[3].finalVersionId === v2a && res.json.results[3].label === '第1稿', 'R295 first final is automatically the chapter print copy');
book = res.json.library.books.find((b) => b.id === b2);
ok(book.chapters[0].finalVersionId === v2a && book.chapters[0].content === '正在写的初稿', 'R295 pinning a final never overwrites the live chapter buffer');
let finalA = res.json.library.versions.find((v) => v.id === v2a);
ok(finalA && finalA.kind === 'final' && finalA.chapterId === c2 && finalA.content === '定下来的\n第一稿' && finalA.label === '第1稿', 'R295 final content and label are mirrored');
rev = res.json.rev;
res = await signed({ lastRev: rev, ops: [
  { opId: 'r295_op4', type: 'saveFinal', bookId: b2, chapterId: c2, versionId: v2a, content: '定下来的\n第一稿', words: 9, setFinal: true },
  { opId: 'r295_op5', type: 'saveFinal', bookId: b2, chapterId: c2, versionId: v2b, content: '第二稿正文', words: 5, setFinal: false },
] });
ok(res.json.results[0].status === 'same' && res.json.results[1].status === 'applied', 'R295 identical saveFinal retry is idempotent; a second final is accepted without changing the chosen print copy');
book = res.json.library.books.find((b) => b.id === b2);
ok(book.chapters[0].finalVersionId === v2a && res.json.results[1].pinned === false && res.json.results[1].label === '第2稿' && res.json.library.versions.filter((v) => v.chapterId === c2).length === 2, 'R295 subsequent finals do not steal the print pin; labels increment');
rev = res.json.rev;
res = await signed({ lastRev: rev, ops: [
  { opId: 'r295_op6', type: 'setFinalVersion', bookId: b2, chapterId: c2, versionId: v2b },
] });
ok(res.json.results[0].status === 'applied' && res.json.results[0].pinned === true && res.json.results[0].finalVersionId === v2b && res.json.library.books.find((b) => b.id === b2).chapters[0].finalVersionId === v2b, 'R295 mobile can choose another final as the print copy');
rev = res.json.rev;
const beforePinBump = res.json.library.books.find((b) => b.id === b2).updatedAt;
res = await signed({ lastRev: rev, ops: [
  { opId: 'r295_op7', type: 'setFinalVersion', bookId: b2, chapterId: c2, versionId: 'mver_not_mine' },
  { opId: 'r295_op8', type: 'saveFinal', bookId: b2, chapterId: c2, versionId: 'mver_bad', content: '   ', setFinal: true },
  { opId: 'r295_op9', type: 'setFinalVersion', bookId: b2, chapterId: c2, versionId: v2a },
] });
ok(res.json.results[0].status === 'error' && res.json.results[0].code === 'version-missing', 'R295 pinning a non-existent final is rejected with a helpful code');
ok(res.json.results[1].status === 'error' && res.json.results[1].code === 'empty-final', 'R295 blank final is rejected');
ok(res.json.results[2].status === 'applied' && res.json.results[2].finalVersionId === v2a && res.json.library.books.find((b) => b.id === b2).updatedAt >= beforePinBump, 'R295 switching the print copy bumps the book so desktop pull notices');
rev = res.json.rev;
res = await signed({ lastRev: rev, ops: [
  { opId: 'r295_op10', type: 'setFinalVersion', bookId: b2, chapterId: c2, versionId: '' },
] });
ok(res.json.results[0].status === 'applied' && res.json.results[0].pinned === false && res.json.results[0].finalVersionId === '', 'R295 mobile can clear the print copy pin');
rev = res.json.rev;

// desktop receives a plain push that omits the mobile finals: the mirror must keep
// both mver_ finals until the desktop actually pulls and includes them next time.
const keepBook = {
  id: b2, title: '付印稿之书', updatedAt: Date.now() + 100000,
  chapters: [{ id: c2, title: '第一章', content: '正在写的初稿', order: 0, finalVersionId: v2a }],
};
hp = await lansync.pushLibrary({ books: [keepBook], versions: [] });
ok(hp.library.versions.filter((v) => v.chapterId === c2).length === 2 && hp.library.books.find((b) => b.id === b2).chapters[0].finalVersionId === v2a, 'R295 desktop whole-library push cannot wipe unpublished mobile finals or their pin');
hp = await lansync.pushLibrary({ books: [Object.assign({}, keepBook, { updatedAt: keepBook.updatedAt - 100000 })], versions: [], deletedVersionIds: [v2a] });
ok(!hp.library.versions.some((v) => v.id === v2a) && hp.library.versions.some((v) => v.id === v2b), 'R295 explicit version tombstone removes only the chosen final');
hp = await lansync.pushLibrary({ books: [Object.assign({}, keepBook, { updatedAt: keepBook.updatedAt - 200000 })], versions: [{ id: v2a, chapterId: c2, kind: 'final', content: '过期副本', createdAt: 1 }] });
ok(!hp.library.versions.some((v) => v.id === v2a) && hp.library.deletedVersionIds.includes(v2a), 'R295 mirror keeps tombstones so an older push cannot resurrect a deleted final');
hp = await lansync.pushLibrary({
  books: [Object.assign({}, keepBook, {
    updatedAt: keepBook.updatedAt + 300000,
    chapters: [{ id: c2, title: '第一章', content: '正在写的初稿', order: 0, finalVersionId: '' }],
  })],
  versions: [], deletedVersionIds: [],
});
ok(hp.library.books.find((b) => b.id === b2).chapters[0].finalVersionId === '', 'R295 an explicit empty pin survives the mirror so desktop can clear its old print copy');
const anotherChapter = 'mchap_r295_gone';
const v2c = 'mver_r295_c';
hp = await lansync.mutateLibrary((working) => {
  const target = working.books.find((b) => b.id === b2);
  target.chapters.push({ id: anotherChapter, title: '临时章', content: '临时', order: 1 });
  working.versions.push({ id: v2c, chapterId: anotherChapter, kind: 'final', content: '临时章完稿', words: 5, createdAt: Date.now() + 10, label: '第1稿' });
  return { write: true };
});
ok(hp.library.versions.some((v) => v.id === v2c), 'R295 mobile final on a second chapter is present before deletion');
hp = await lansync.pushLibrary({
  books: [{
    id: b2, title: '付印稿之书', updatedAt: keepBook.updatedAt + 600000,
    chapters: [{ id: c2, title: '第一章', content: '正在写的初稿', order: 0, finalVersionId: 'missing-pin' }],
  }],
  versions: [{ id: v2b, chapterId: c2, kind: 'final', content: '第二稿正文', words: 5, createdAt: Date.now(), label: '第2稿' }],
  deletedVersionIds: [],
});
ok(!hp.library.versions.some((v) => v.id === v2c) && !hp.library.versions.some((v) => v.id === v2a) && hp.library.books.find((b) => b.id === b2).chapters[0].finalVersionId === undefined, 'R295 deleting a chapter prunes its orphan finals and a dangling print pin');
res = await signed({ lastRev: '', ops: [] });
ok(res.json.ok === true && !res.json.library.versions.some((v) => v.chapterId === anotherChapter) && res.json.library.books.find((b) => b.id === b2).chapters.length === 1, 'R295 signed mobile pull after deletion returns no orphan final or chapter');

// --- R307 explicit deletions from the phone
const b3 = 'mbook_r307';
const c3a = 'mchap_r307_a';
const c3b = 'mchap_r307_b';
const v3a = 'mver_r307_a';
const v3b = 'mver_r307_b';
const v3c = 'mver_r307_c';
res = await signed({ lastRev: rev, ops: [
  { opId: 'r307_op1', type: 'createBook', bookId: b3, title: '会删除的书', author: '作者' },
  { opId: 'r307_op2', type: 'createChapter', bookId: b3, bookTitle: '会删除的书', chapterId: c3a, title: '第一章', content: '第一章正文' },
  { opId: 'r307_op3', type: 'createChapter', bookId: b3, bookTitle: '会删除的书', chapterId: c3b, title: '第二章', content: '第二章正文' },
  { opId: 'r307_op4', type: 'saveFinal', bookId: b3, chapterId: c3a, versionId: v3a, content: '第一章完稿A', words: 6, label: '第1稿', setFinal: true },
  { opId: 'r307_op5', type: 'saveFinal', bookId: b3, chapterId: c3a, versionId: v3b, content: '第一章完稿B', words: 6, setFinal: false },
  { opId: 'r307_op6', type: 'saveFinal', bookId: b3, chapterId: c3b, versionId: v3c, content: '第二章完稿', words: 5, setFinal: true },
] });
ok(res.json.results.every((x) => x.status === 'applied'), 'R307 delete fixture: two chapters and their finals are created');
rev = res.json.rev;
res = await signed({ lastRev: rev, ops: [
  { opId: 'r307_op7', type: 'deleteVersion', bookId: b3, versionId: v3a },
] });
ok(res.json.results[0].status === 'error' && res.json.results[0].code === 'bad-id', 'R307 deleting a final without its chapter id is rejected without touching data');
res = await signed({ lastRev: rev, ops: [
  { opId: 'r307_op8', type: 'deleteVersion', bookId: b3, chapterId: c3a, versionId: v3a },
] });
book = res.json.library.books.find((b) => b.id === b3);
ok(res.json.results[0].status === 'applied' && res.json.results[0].deleted === true && !res.json.library.versions.some((v) => v.id === v3a) && res.json.library.versions.some((v) => v.id === v3b) && book.chapters.find((c) => c.id === c3a).finalVersionId === undefined && res.json.library.deletedVersionIds.includes(v3a), 'R307 deleting the pinned final removes only it from the mirror, clears the chapter pin and records a tombstone');
let r307lib = res.json.library;
rev = res.json.rev;
res = await signed({ lastRev: rev, ops: [
  { opId: 'r307_op9', type: 'deleteVersion', bookId: b3, chapterId: c3a, versionId: v3a },
] });
ok(res.json.results[0].status === 'same' && res.json.results[0].deleted === true && !r307lib.versions.some((v) => v.id === v3a), 'R307 retrying a deleted final is idempotent and never resurrects it');
rev = res.json.rev;
res = await signed({ lastRev: rev, ops: [
  { opId: 'r307_op10', type: 'deleteChapter', bookId: b3, chapterId: c3a },
] });
book = res.json.library.books.find((b) => b.id === b3);
ok(res.json.results[0].status === 'applied' && res.json.results[0].deleted === true && book.chapters.length === 1 && book.chapters[0].id === c3b && !res.json.library.versions.some((v) => v.chapterId === c3a), 'R307 deleting a chapter removes the chapter and all of its finals from the mirror');
r307lib = res.json.library;
rev = res.json.rev;
res = await signed({ lastRev: rev, ops: [
  { opId: 'r307_op11', type: 'deleteChapter', bookId: b3, chapterId: c3a },
] });
ok(res.json.results[0].status === 'error' && res.json.results[0].code === 'chapter-missing' && r307lib.books.find((b) => b.id === b3).chapters.length === 1, 'R307 retrying a deleted chapter reports chapter-missing without creating a conflict copy');
res = await signed({ lastRev: rev, ops: [
  { opId: 'r307_op12', type: 'deleteBook', bookId: b3 },
] });
book = res.json.library.books.find((b) => b.id === b3);
ok(res.json.results[0].status === 'applied' && res.json.results[0].deleted === true && book.deleted === true && book.chapters.length === 0 && !res.json.library.versions.some((v) => v.chapterId === c3b), 'R307 deleting a book hides it and clears its chapters and finals');
r307lib = res.json.library;
rev = res.json.rev;
res = await signed({ lastRev: rev, ops: [
  { opId: 'r307_op13', type: 'deleteBook', bookId: b3 },
] });
ok(res.json.results[0].status === 'same' && res.json.results[0].deleted === true && !r307lib.versions.some((v) => v.chapterId === c3b), 'R307 retrying a deleted book is idempotent and does not restore any final');

// --- R310/R312 whole-book organize; R317 removes the shelf export-all entry again
ok(!appJs.includes('function buildAllBooksExportData') && !appJs.includes('function exportAllBooksFromUi') && !appJs.includes('data-action="export-all-format"') && !appJs.includes('data-action="open-export-all"') && !appJs.includes('导出全部书籍')
  && !appJs.includes('function queueReorderChapters') && !appJs.includes('function moveChapterInOrder') && appJs.includes('function openOrganizeHit')
  && /function openOrganizeHit[\s\S]*?pushOrReplaceViewHistory\(\);[\s\S]*?renderOverlays\(\);\s*render\(\);/.test(appJs)
  && appJs.includes("'organize-replace-all'") && !appJs.includes('data-action="move-chapter"') && appJs.includes("'open-find-replace'") && !appJs.includes("'open-chapter-order'"),
  'R310–R312 mobile keeps whole-book search-replace; R395 retires chapter reordering while R317 keeps the bulk export-all entry removed');
ok(styleText.includes('.organize-card') && !appJs.includes('export-all-card') && !styleText.includes('.chapter-organize-btn') && !styleText.includes('.organize-tabs') && !styleText.includes('.organize-tab'),
  'R312 organize stays in compact centered dialogs matching the white minimal UI; no tab bar or extra chapter-head button remains');
ok(fs.readFileSync(path.join(root, 'android-shell', 'src', 'com', 'novelwriter', 'app', 'MainActivity.java'), 'utf8').includes('application/zip'),
  'R311 Android export bridge recognizes ZIP so a multi-book archive keeps its .zip extension');

// --- R312/R313 separate organize sheets + directly editable book title
ok(appJs.includes("if (action === 'open-find-replace')")
  && appJs.includes("focusId: 'bookFindInput'")
  && appJs.includes("var organizeTitleText = '查找替换';")
  && appJs.includes('role="region" aria-label="\' + organizeTitleText')
  && !appJs.includes("action === 'open-organize'") && !appJs.includes("action === 'organize-tab'") && !appJs.includes('class="organize-tabs"')
  && !appJs.includes('organizeTab') && !appJs.includes('expandedChapterId') === false && !appJs.includes('renderChapterOrderRows')
  && !styleText.includes('.organize-order-list') && !styleText.includes('.organize-move-btn') && !styleText.includes('.organize-order-row')
  && !styleText.includes('.editor-note-back'),
  'R312/R395 查找替换 is the sole organize dialog with its own title and no tab switch; chapter reordering and its templates, actions, helpers and styles are gone');
ok(!appJs.includes("modal.type === 'renameBook'") && !appJs.includes("form.id === 'renameBookForm'")
  && !appJs.includes("action === 'rename-book'") && !appJs.includes('data-action="rename-book"')
  && appJs.includes('function onBookTitleInput(input)') && appJs.includes('function finishBookTitleEdit(input)')
  && appJs.includes("else if (t.id === 'bookTitleInput') onBookTitleInput(t);")
  && appJs.includes("if (ev.key === 'Enter' && ev.target && ev.target.id === 'bookTitleInput' && !ev.isComposing)")
  && appJs.includes("if (ev.target && ev.target.id === 'bookTitleInput') finishBookTitleEdit(ev.target);")
  && appJs.includes("input.value = book.title || '';") && appJs.includes("showToast('书名不能为空');")
  && appJs.includes('queueRenameBook(book, value);'),
  'R313 the old 修改书名 dialog and menu action are removed; the book title itself edits inline, queues rename ops and restores an empty title on blur');
ok(styleText.includes('.book-hero-title.book-title-input {') && styleText.includes('background: transparent;') && styleText.includes('border: none; border-radius: 0; outline: none;')
  && styleText.includes('.book-hero-title.book-title-input:focus') && !styleText.includes('.chapter-organize-btn') && !styleText.includes('.organize-tab'),
  'R312/R313 title input and separate organize windows keep the borderless white minimal style');

// --- R314/R315 cursor, silent backup, folded search, scoped replace and address collapse
const mainActivityText = fs.readFileSync(path.join(root, 'android-shell', 'src', 'com', 'novelwriter', 'app', 'MainActivity.java'), 'utf8');
ok(appJs.includes('function syncEditorCaret(') && appJs.includes("class=\"editor-caret\"") && appJs.includes('function clearAutoBackupStorage()')
  && appJs.includes('function writeAutoBackupNow(raw)') && appJs.includes("var AUTO_BACKUP_DELAY = 1800;") && appJs.includes("var AUTO_BACKUP_INTERVAL = 12000;")
  && styleText.includes('.editor-caret {') && styleText.includes('@keyframes nwCaretBreathe') && styleText.includes('html.is-composing .editor-area { caret-color: var(--editor-ink); }')
  && mainActivityText.includes('saveAutoBackup(String rawJson)') && mainActivityText.includes('loadAutoBackup()') && mainActivityText.includes('clearAutoBackup()')
  && mainActivityText.includes('getAutoBackupAddress()'),
  'R314 the native-sized caret follows font and line height, and silent backups use both IndexedDB and the Android bridge');
ok(appJs.includes('if (data.v !== 1) {') && appJs.includes('if (data.v !== undefined) return null;') && appJs.includes('var storedState = {') && appJs.includes('v: 1,') && appJs.includes('savedAt: Number(snapshot.exportedAt) || Date.now(),') && appJs.includes('state: storedState')
  && loaderJs.includes('var seedStoredState = seed.state.v === 1 ? seed.state : {') && loaderJs.includes('v: 1,') && loaderJs.includes('session: seedSession,') && loaderJs.includes('library: seed.state.library ||') && loaderJs.includes('var seedRaw = JSON.stringify(seedStoredState);') && loaderJs.includes('window.localStorage.setItem(STATE_KEY, seedRaw);'),
  'R316/R341 offline snapshots write a canonical versioned state envelope, while legacy seed states remain readable without landing on pairing');
ok(appJs.includes('function organizeResultsView(book)') && appJs.includes("data-action=\"organize-toggle-chapter\"") && appJs.includes("modal.type === 'organize' && modal.confirm")
  && appJs.includes('function organizeReplacePlan()') && appJs.includes('function requestOrganizeReplace()') && appJs.includes('function replaceAllInBook(bookId, onlyChapterId)')
  && appJs.includes('if (scopeId && String(chapter.id) !== scopeId) continue;') && appJs.includes('else if (t.id === \'bookFindInput\'') && appJs.includes("inputModal.expandedChapterId = '';")
  && appJs.includes('data-action=\"organize-confirm-cancel\"') && appJs.includes('data-action=\"organize-confirm-replace\"') && appJs.includes("if (state.modal && state.modal.type === 'organize' && state.modal.confirm)")
  && appJs.includes('class=\"organize-confirm-meta\"') && !appJs.includes('其余章节不会改动') && !appJs.includes('取消后折叠这一章') && !appJs.includes('想只改一章时') && !appJs.includes('替换仍会处理本章全部匹配') && !appJs.includes('改动会自动保存'),
  'R315 search results fold by chapter; an expanded chapter replaces only itself, while no expansion replaces the whole book behind a small confirmation');
ok(styleText.includes('.sheet-overlay.is-settled,') && styleText.includes('.modal-overlay.is-settled .modal-card { animation: none; }')
  && styleText.includes('.addr-item.is-removing {') && styleText.includes('max-height: 0; opacity: 0;') && appJs.includes("addrRow.classList.add('is-removing')")
  && appJs.includes('setTimeout(finishAddrRemove, 190)') && appJs.includes("var addrRow = el.closest ? el.closest('.addr-item') : null;")
  && styleText.includes('.organize-group-head {') && styleText.includes('.organize-group.is-open .organize-group-chevron { transform: rotate(90deg); }')
  && styleText.includes('.organize-confirm-card') && styleText.includes('.organize-confirm-meta') && styleText.includes('.organize-confirm-pair')
  && !styleText.includes('.organize-confirm-note') && styleText.includes('.flat-text-btn:focus-visible {\n  outline: none; text-decoration: underline; text-underline-offset: 5px;')
  && styleText.includes('.organize-group-head:focus-visible { outline: none; background: var(--paper-deep); }'),
  'R315 sync overlays settle without replaying entrance animation, a removed address row collapses in place, and folded search plus its confirmation keep the quiet bordered-less style');

// --- R317: five usable typefaces, quieter editor header, JSON backup restore
ok(editorViewBlock.includes('editorSaveFlag') && editorViewBlock.includes('editorWordCount') && !editorViewBlock.includes('book.title') && !editorViewBlock.includes('editor-book-name') && !editorViewBlock.includes('editorBookName'),
  'R317 the editor header keeps only save state and word count; the redundant book title is gone');
ok(appJs.includes('function readPickedBackupText(') && appJs.includes('function importAutoBackupRaw(') && appJs.includes('function openAutoBackupPicker(')
  && appJs.includes('window.__nwAutoBackupPicked') && appJs.includes("type: 'restoreBackup'") && appJs.includes("action === 'import-auto-backup'")
  && appJs.includes('state.restoreBlocked') && appJs.includes('if (resp.library && !state.restoreBlocked && !state.legacyBlocked)'),
  'R317 the phone can pick a JSON backup, restore it locally, queue a whole-library restore and avoid overwriting it with an older desktop snapshot');
{
  const backupPaneStart = appJs.indexOf("if (sheetPane === 'backup') {");
  const backupPaneEnd = appJs.indexOf('var s = state.session;', backupPaneStart);
  const backupPane = backupPaneStart >= 0 && backupPaneEnd > backupPaneStart ? appJs.slice(backupPaneStart, backupPaneEnd) : '';
  const secondaryStart = appJs.indexOf('var sheetSecondary =');
 const secondaryBlock = secondaryStart >= 0 ? appJs.slice(secondaryStart, secondaryStart + 1100) : '';
  ok(backupPaneStart >= 0 && !backupPane.includes('sheet-backup-back') && !backupPane.includes('sheet-back-btn') && !backupPane.includes('ICON.back')
    && backupPane.includes('>备份与恢复</h2>') && backupPane.includes('data-action="close-sheet"')
    && backupPane.includes('class="sheet-overlay backup-overlay"') && backupPane.includes('class="sheet menu-page backup-page"')
    && backupPane.includes('id="autoBackupAddress"') && backupPane.includes('<span class="sheet-backup-label">本机自动备份</span>')
    && backupPane.includes('id="autoBackupToggle"') && backupPane.includes('data-action="toggle-auto-backup" role="switch"')
    && backupPane.includes('<div class="sheet-backup-head">')
    && backupPane.includes('<div class="sheet-backup-file">') && backupPane.includes('<span class="sheet-backup-label">备份文件</span>')
    && backupPane.includes('esc(backupAddress.name)') && backupPane.includes('esc(backupAddress.location)')
    && appJs.includes('function autoBackupAddressParts()')
    && backupPane.indexOf('id="autoBackupAddress"') < backupPane.indexOf('data-action="import-auto-backup"')
    && backupPane.includes('<button type="button" class="menu-action sheet-restore-btn" data-action="import-auto-backup"><span>从备份文件恢复</span><span class="sheet-restore-arrow" aria-hidden="true">\' + ICON.chevron + \'</span></button>')
    && !backupPane.includes('offlineAddrInput') && !backupPane.includes('offline-download'),
    'R362/R363 backup restore lives in a second pane as a text-led rounded card without a back arrow: the title aligns with the card content, and the auto-backup row, filename/location block and full-width restore row keep their trailing chevron');
  ok(appJs.includes("var sheetPane = 'sync';") && appJs.includes("if (action === 'open-sheet-backup')") && appJs.includes("sheetPane = 'backup';")
    && !appJs.includes("if (action === 'sheet-backup-back')")
    && appJs.includes("function closeSheet() { addrIdleExpanded = false; state.sheetOpen = false; sheetPane = 'sync'; renderOverlays(); }")
    && appJs.includes("if (action === 'open-menu') {\n      sheetPane = 'sync';\n      addrIdleExpanded = false;")
    && appJs.includes('var overlayStack = [];') && appJs.includes('function overlayPageKey()') && appJs.includes('function makeOverlaySnapshot()') && appJs.includes('function applyOverlaySnapshot(saved)')
    && appJs.includes("return 'sheet:' + sheetKey + '|modal:' + modalKey;")
    && appJs.includes("window.history.pushState(historyEntry('overlay', browserDepth, overlayStack[i].key, i + 1), '');")
    && appJs.includes("if (historyMarked(st) && st.layer === 'overlay') {") && appJs.includes('overlayStack = overlayStack.slice(0, targetDepth);')
    && appJs.includes('applyOverlaySnapshot(saved.state);') && appJs.includes('window.history.go(-dropCount)')
    && !appJs.includes('class="sheet-backup-group"') && !appJs.includes('>恢复书籍</button>') && !appJs.includes('data-action="sheet-unpair"'),
    'R349/R355/R363 overlay pages use one browser history entry each: browser back returns from backup detail to connection sync, then sync closes to the view underneath; closing drops every overlay page and reopening resets to the main pane');
  ok(secondaryBlock.includes('<div class="sheet-secondary-links">')
    && secondaryBlock.includes('class="sheet-secondary-link sheet-author-link" data-action="open-author-settings"')
    && secondaryBlock.includes('<span>作者</span><span class="sheet-author-value">')
    && secondaryBlock.indexOf('sheet-author-link') < secondaryBlock.indexOf('downloadBtn +')
    && secondaryBlock.includes('downloadBtn +')
    && secondaryBlock.indexOf('downloadBtn +') < secondaryBlock.indexOf('sheet-backup-link')
    && appJs.includes('class="sheet-secondary-link offline-download-btn" data-action="offline-download"')
    && secondaryBlock.includes('class="sheet-secondary-link sheet-backup-link" data-action="open-sheet-backup"')
    && secondaryBlock.includes('<span>备份与恢复</span><span class="sheet-secondary-arrow" aria-hidden="true">\' + ICON.chevron + \'</span>')
    && appJs.includes("var downloadBtn = offline ? '' : '<button type=\"button\" class=\"sheet-secondary-link offline-download-btn\" data-action=\"offline-download\">'"),
    'R349/R395 the global author entry, online download and backup sit together in one quiet secondary link group under the connection task');
  ok(styleText.includes('.sheet-secondary-links {') && styleText.includes('.sheet-secondary-link {') && styleText.includes('min-height: 44px;')
    && styleText.includes('border: none; border-radius: 0; background: transparent; box-shadow: none;')
    && styleText.includes('color: var(--muted);') && styleText.includes('font-size: 13px; font-weight: 500;')
    && styleText.includes('.sheet-secondary-link:focus-visible {') && styleText.includes('.sheet-secondary-link:active {')
    && styleText.includes('.sheet-backup-detail {') && styleText.includes('.sheet-backup-head {') && styleText.includes('.sheet-backup-state {')
    && styleText.includes('.sheet-backup-file { border: none; border-bottom: none; }') && styleText.includes('.sheet-backup-name {')
    && styleText.includes('.sheet-backup-restore { margin: 0; }') && styleText.includes('.sheet.menu-page .sheet-backup-restore .menu-action {')
    && !styleText.includes('.sheet-back-btn') && styleText.includes('.sheet-restore-arrow {')
    && styleText.includes('.sheet.menu-page.backup-page {') && styleText.includes('.sheet.menu-page.backup-page, .sheet.menu-page.backup-page * { font-family: var(--sans) !important; }')
    && !styleText.includes('.sheet-backup-path') && !styleText.includes('.sheet-backup-group') && !styleText.includes('.sheet.menu-page .sheet-backup {')
    && !styleText.includes('.sheet.menu-page .sheet-restore-btn'),
    'R349/R353/R356/R360 secondary links and restore stay frameless text targets with 44px touch height; the backup detail is a roomy rounded card with separated rows while only the status control reacts independently');
}
{
  const backupPaneStart = appJs.indexOf("if (sheetPane === 'backup') {");
  const backupPaneEnd = appJs.indexOf('var s = state.session;', backupPaneStart);
  const backupPane = backupPaneStart >= 0 && backupPaneEnd > backupPaneStart ? appJs.slice(backupPaneStart, backupPaneEnd) : '';
  const backupToggleStart = appJs.indexOf('function syncAutoBackupToggleUi()');
  const backupToggleEnd = appJs.indexOf('function clearAutoBackupStorage()', backupToggleStart);
  const backupToggle = backupToggleStart >= 0 && backupToggleEnd > backupToggleStart ? appJs.slice(backupToggleStart, backupToggleEnd) : '';
  const backupHeadCss = (styleText.match(/\.sheet-backup-head \{[^}]*\}/) || [''])[0];
  const backupLabelCss = (styleText.match(/\.sheet-backup-label \{[^}]*\}/) || [''])[0];
  const backupStateCss = (styleText.match(/\.sheet-backup-state \{[^}]*\}/) || [''])[0];
  const backupStateActiveCss = (styleText.match(/\.sheet-backup-state:active \{[^}]*\}/) || [''])[0];
  const backupStateFocusCss = (styleText.match(/\.sheet-backup-state:focus-visible \{[^}]*\}/) || [''])[0];
  ok(appJs.includes("var AUTO_BACKUP_ENABLED_KEY = 'nw-mobile-auto-backup-enabled';")
    && appJs.includes("autoBackupEnabled = window.localStorage.getItem(AUTO_BACKUP_ENABLED_KEY) === '1';")
    && backupPane.includes('<div class="sheet-backup-head">')
    && backupPane.includes('<span class="sheet-backup-label">本机自动备份</span>')
    && backupPane.includes('<button type="button" class="sheet-backup-state" id="autoBackupToggle" data-action="toggle-auto-backup" role="switch" aria-checked="\' + (autoBackupEnabled ? \'true\' : \'false\') + \'" aria-label="本机自动备份">\' + (autoBackupEnabled ? \'已开启\' : \'已关闭\') + \'</button>')
    && !backupPane.includes('<button type="button" class="sheet-backup-head"')
    && backupToggle.includes('toggle.setAttribute(\'aria-checked\', autoBackupEnabled ? \'true\' : \'false\');')
    && backupToggle.includes("toggle.textContent = autoBackupEnabled ? '已开启' : '已关闭';")
    && !backupToggle.includes('querySelector(')
    && backupToggle.includes('autoBackupEnabled = !autoBackupEnabled;')
    && backupToggle.includes('window.localStorage.setItem(AUTO_BACKUP_ENABLED_KEY, autoBackupEnabled ? \'1\' : \'0\')')
    && backupToggle.includes('clearTimeout(autoBackupTimer); autoBackupTimer = null;')
    && backupToggle.includes("autoBackupPendingRaw = '';")
    && backupToggle.includes("autoBackupFingerprint = '';")
    && backupToggle.includes('autoBackupFingerprint = fingerprint;')
    && backupToggle.includes('scheduleAutoBackup(buildPersistRaw(fingerprint, Date.now()));')
    && backupToggle.includes('syncAutoBackupToggleUi();')
    && appJs.includes("if (action === 'toggle-auto-backup') { toggleAutoBackup(); return; }")
    && appJs.includes('if (autoBackupEnabled) {\n      if (autoBackupTimer) autoBackupPendingRaw = raw;')
    && appJs.includes("if (!autoBackupEnabled) { autoBackupPendingRaw = ''; return false; }")
    && appJs.includes('if (!autoBackupEnabled) return;\n    autoBackupPendingRaw = raw;')
    && appJs.includes('if (!autoBackupEnabled || !raw || !state.session) return false;')
    && appJs.includes('if (!autoBackupEnabled || !webAutoBackupAvailable()) return false;')
    && appJs.includes('enabled: autoBackupEnabled, mode: autoBackupStatus.mode'),
    'R353 backup pane exposes a quiet role=switch text control; disabling persists, cancels scheduled/write work and gates new local backups, and re-enabling queues the current snapshot');
  ok(appJs.includes("var AUTO_BACKUP_ENABLED_KEY = 'nw-mobile-auto-backup-enabled';")
    && appJs.includes('var autoBackupEnabled = false;')
    && appJs.includes("autoBackupEnabled = window.localStorage.getItem(AUTO_BACKUP_ENABLED_KEY) === '1';")
    && !appJs.includes("AUTO_BACKUP_ENABLED_KEY) !== '0'")
    && backupToggle.includes("window.localStorage.setItem(AUTO_BACKUP_ENABLED_KEY, autoBackupEnabled ? '1' : '0')")
    && appJs.includes("if (!autoBackupEnabled) { autoBackupPendingRaw = ''; return false; }")
    && appJs.includes('if (!autoBackupEnabled || !webAutoBackupAvailable()) return false;'),
    'R356 local automatic backup defaults off when unset or from the old off value, only an explicit opt-in enables writes, and turning it off persists that choice');
  ok(appJs.includes('var addrIdleExpanded = false;')
    && appJs.includes('var addrCollapsed = addrHasCurrent && addrIdleCount > 3 && !addrIdleExpanded;')
    && appJs.includes("if (addrCollapsed && !isActive) return '';")
    && appJs.includes('addrHasCurrent && addrIdleCount > 3')
    && appJs.includes('data-action="offline-toggle-addrs" aria-expanded="')
    && appJs.includes("action === 'offline-toggle-addrs'")
    && appJs.includes('addrIdleExpanded = !addrIdleExpanded;')
    && appJs.includes("addrIdleExpanded = false; state.sheetOpen = false; sheetPane = 'sync'; renderOverlays();")
    && appJs.includes('addrIdleExpanded = false;\n      state.sheetOpen = true;')
    && styleText.includes('.addr-toggle {') && styleText.includes('.addr-toggle:active {') && styleText.includes('.addr-toggle:focus-visible {'),
    'R356 sync addresses keep the current row visible and fold all idle rows when more than three exist; a quiet expand/collapse control restores access, and reopening the sheet folds again');
  const swipeNavBody = appJs.slice(appJs.indexOf('function performSwipeNavigation('), appJs.indexOf('function finishSwipeGesture('));
  ok(swipeNavBody.includes('if (dx > 0) {') && swipeNavBody.indexOf('if (dx > 0) {') < swipeNavBody.indexOf("if (state.view === 'shelf') {")
    && swipeNavBody.includes("backHist.layer === 'view' && backHist.depth > 0")
    && swipeNavBody.includes('window.history.back(); return true;')
    && swipeNavBody.indexOf('window.history.back(); return true;') < swipeNavBody.indexOf("handleAction('back-book', document.body)")
    && swipeNavBody.includes("handleAction('go-shelf', document.body)")
    && swipeNavBody.includes("handleAction('open-book', opener)") && swipeNavBody.includes('openSwipeChapter(book, chapter)'),
    'R355/R356/R358 physical rightward swipe returns through one real browser-history entry first (in-memory recovery is only a fallback), while leftward swipe opens the first shelf book or the last authored chapter');
  const swipeScript = appJs.slice(appJs.indexOf('var swipeTouch = null;'), appJs.indexOf("document.addEventListener('submit'"));
  const swipePreviewBody = appJs.slice(appJs.indexOf('function startSwipePreview('), appJs.indexOf('function resetSwipeShell('));
  const swipeSettleBody = appJs.slice(appJs.indexOf('function settleSwipeShell('), appJs.indexOf('function swipeCanMove('));
  const swipeCommitBody = appJs.slice(appJs.indexOf('function beginSwipeCommit('), appJs.indexOf('function performSwipeNavigation('));
  const swipeFinishBody = appJs.slice(appJs.indexOf('function finishSwipeCommitVisuals('), appJs.indexOf('function completeSwipeCommit('));
  ok(!appJs.includes('function startSwipeGhost(') && !appJs.includes('swipeGhost') && !styleText.includes('.swipe-ghost')
    && swipeScript.includes('function startSwipePreview(') && swipeScript.includes("shell.classList.add('is-swiping');")
    && swipeScript.includes("shell.style.transition = 'none';")
    && swipeScript.includes('if (start.direction > 0) start.shell.style.transform = swipeTransform(offset, start.top);')
    && swipeScript.includes("else if (swipePreview) swipePreview.style.transform = 'translate3d(' + Math.round(width + offset) + 'px, 0, 0)';")
    && swipeScript.includes('ev.preventDefault();') && swipeScript.includes('}, { passive: false });')
    && swipePreviewBody.includes("preview.className = direction < 0 ? 'swipe-preview is-forward' : 'swipe-preview';") && swipePreviewBody.includes("preview.setAttribute('aria-hidden', 'true');")
    && swipePreviewBody.includes('mainHtml = renderBookView(backBook, 12);') && swipePreviewBody.includes('mainHtml = renderShelf(18);')
    && swipePreviewBody.includes('mainHtml = renderBookView(books[0], 12);') && swipePreviewBody.includes('mainHtml = renderEditorView(targetBook, targetChapter);')
    && swipePreviewBody.includes('preview.style.width = width + \'px\';') && swipePreviewBody.includes('document.body.appendChild(preview);')
    && swipePreviewBody.includes("targetChapter = lastAuthoredChapter(targetBook);") && swipePreviewBody.includes('previewText.length > 6000 ? previewText.slice(0, 6000) : previewText')
    && swipeSettleBody.includes('var transition = \'transform \' + duration + \'ms \' + ease;')
    && swipeSettleBody.includes('if (swipePreview && direction < 0) {') && swipeSettleBody.includes("swipePreview.style.transform = 'translate3d(' + Math.round(window.innerWidth || 390) + 'px, 0, 0)';")
    && swipeFinishBody.includes('resetSwipeShell(shell);') && swipeFinishBody.includes('stopSwipePreview();')
    && swipeCommitBody.includes("shell.style.transition = reduced ? 'none' : 'transform ' + duration + 'ms ' + ease;")
    && swipeCommitBody.includes('if (direction > 0) {\n        shell.style.transition') && swipeCommitBody.includes('shell.style.transform = swipeTransform(width, baseTop);')
    && swipeCommitBody.includes('if (swipePreview && direction < 0) {') && swipeCommitBody.includes("swipePreview.style.transform = 'translate3d(0, 0, 0)';")
    && swipeCommitBody.indexOf('swipePreview.style.transition = reduced') > swipeCommitBody.indexOf('shell.style.pointerEvents = \'none\';')
    && swipeCommitBody.includes('if (reduced) { completeSwipeCommit(); return; }')
    && styleText.includes('.shell.is-swiping { position: relative; z-index: 22; background: var(--paper); }')
    && styleText.includes('.shell.is-editor.is-swiping { z-index: 23; background: var(--editor-bg); }')
    && styleText.includes('.swipe-preview {\n  position: fixed;') && styleText.includes('pointer-events: none;')
    && styleText.includes('will-change: transform;') && styleText.includes('.swipe-preview .shell { pointer-events: none; }')
    && styleText.includes('.swipe-preview.is-forward { z-index: 24; }')
    && swipeSettleBody.includes('if (direction > 0) {') && swipeSettleBody.includes('if (swipePreview && direction < 0) {')
    && swipeCommitBody.includes('if (direction > 0) {') && swipeCommitBody.includes('if (swipePreview && direction < 0) {')
    && swipeScript.includes('// R364：左滑前进让目标页盖着静止的当前页滑入，仅移动一层；右滑返回仍由当前页滑出。')
    && styleText.includes('.shell { max-width: 720px; margin: 0 auto; min-height: 100dvh; display: flex; flex-direction: column; touch-action: pan-y; }'),
    'R358/R361/R364 swipes follow the finger with compositor-only transforms and suppress native horizontal history gestures; back swipes slide only the live page out over a still target, forward swipes slide only a top target over the still live page, with no cloned shell ghost, and reduced motion skips animation');
  ok(backupHeadCss.includes('justify-content: space-between; gap: 12px;')
    && backupHeadCss.includes('width: 100%; min-height: 62px; margin: 0; padding: 8px 0;')
    && backupHeadCss.includes('border: none; border-bottom: none;') && !backupHeadCss.includes('1px')
    && !backupHeadCss.includes('cursor:') && !backupHeadCss.includes('touch-action:')
    && backupLabelCss.includes('color: var(--muted);') && backupLabelCss.includes('font-size: 12px; font-weight: 500;')
    && backupLabelCss.includes('pointer-events: none;') && !backupLabelCss.includes('cursor:')
    && backupStateCss.includes('min-width: 56px; min-height: 44px; margin: 0 -10px 0 0; padding: 0 10px;')
    && backupStateCss.includes('border: none; border-radius: 6px; background: transparent; box-shadow: none;')
    && backupStateCss.includes('color: var(--ink);') && backupStateCss.includes('font-weight: 600;')
    && backupStateCss.includes('cursor: pointer; touch-action: manipulation;')
    && backupStateCss.includes('transition: background-color 0.12s ease;') && !backupStateCss.includes('opacity')
    && backupStateActiveCss.trim() === '.sheet-backup-state:active { background: transparent; }'
    && backupStateFocusCss.includes('outline: 2px solid var(--ink); outline-offset: -2px;')
    && !styleText.includes('.sheet-backup-head:active') && !styleText.includes('.sheet-backup-head:focus-visible')
    && !styleText.includes('.sheet-backup-head[aria-checked') && !styleText.includes('.sheet-backup-head .sheet-backup-state')
    && !styleText.includes('.sheet-backup-state { color: var(--ink-soft)'),
    'R353/R400 only the ink-coloured right-hand 已开启/已关闭 button responds to taps or keyboard focus; its 56x44 target stays transparent on press while the muted non-interactive name never reacts, and keyboard focus keeps its outline');
}
{
  const pointerBlock = appJs.slice(appJs.indexOf("document.addEventListener('pointerdown', function (ev) {"), appJs.indexOf("document.addEventListener('mousedown', function (ev) {"));
  const clickStart = appJs.indexOf("var punctEl = target && target.closest ? target.closest('.punct-key') : null;");
  const clickBlock = appJs.slice(clickStart, clickStart + 1300);
  const activateBlock = appJs.slice(appJs.indexOf('function activatePunctButton(btn) {'), appJs.indexOf('var NOTE_SECTION_LABEL'));
  ok(appJs.includes('id="punctNote" data-note="1" tabindex="-1" aria-label="添加注释">注</button>')
    && activateBlock.includes("if (btn.getAttribute('data-note') === '1') { openEditorNote(); return; }")
    && pointerBlock.includes("if (btn.getAttribute('data-note') === '1') {")
    && pointerBlock.indexOf("if (btn.getAttribute('data-note') === '1') {") < pointerBlock.indexOf('activatePunctButton(btn);')
    && pointerBlock.slice(pointerBlock.indexOf("if (btn.getAttribute('data-note') === '1') {"), pointerBlock.indexOf('activatePunctButton(btn);')).includes('return;')
    && pointerBlock.includes('lastPunctPointer.at = 0;')
    && clickBlock.includes('if (punctEl) {') && clickBlock.indexOf('activatePunctButton(punctEl);') > clickBlock.indexOf('if (punctEl) {'),
    'R359 tapping 注 leaves pointerdown harmlessly so the same tap can open through click, without a delayed punctuation-style action or a stray overlay tap closing the note dialog');
}
{
  const noteEditModal = appJs.slice(appJs.indexOf('function renderModalHTML()'), appJs.indexOf('function renderTopbar()'));
  const previewBlock = appJs.slice(appJs.indexOf('function startSwipePreview('), appJs.indexOf('function stopSwipeSettle()'));
  const markerBlock = appJs.slice(appJs.indexOf('function editorMarkerContainsPoint('), appJs.indexOf('function deleteEditorNote('));
  const noteActivateBlock = appJs.slice(appJs.indexOf('function activateEditorNoteAt('), appJs.indexOf('// visual viewport: keep the full-height editor'));
  const restoreEditorBlock = appJs.slice(appJs.indexOf('function restoreEditorFocusOnOpen(area) {'), appJs.indexOf('function lastAuthoredChapter(book) {'));
  const fontCaretBlock = appJs.slice(appJs.indexOf('function syncEditorCaretAfterFontChange() {'), appJs.indexOf('function syncEditorCaretOnScroll() {'));
  const fitNoteBlock = appJs.slice(appJs.indexOf('function fitNoteInput(input) {'), appJs.indexOf('function renderSheetHTML() {'));
  const backupPageBlock = appJs.slice(appJs.indexOf('function renderSheetHTML() {'), appJs.indexOf('function renderModalHTML() {'));
  ok(appJs.includes('function editorNoteMarkerAt(value, parsed, offset)') && !appJs.includes('function editorNoteMarkerAt(value, parsed, offset, includeContent)')
    && appJs.includes('function editorOffsetFromPoint(area, clientX, clientY)') && appJs.includes('document.caretPositionFromPoint(clientX, clientY)')
    && appJs.includes('function editorJumpToNoteOffset(area, offset, savedScrollTop)') && appJs.includes('var editorNoteReturn = null;')
    && appJs.includes('var editorNotePress = null;') && appJs.includes('var editorNoteClickGuardUntil = 0;')
    && !appJs.includes('editorNoteBack') && !appJs.includes('data-action="return-note"') && !appJs.includes('function returnToEditorNoteReference()')
    && !appJs.includes("'返回[注' + editorNoteReturn.number + ']'")
    && !appJs.includes("if (action === 'return-note') {") && !appJs.includes('syncEditorNoteReturnUi(')
    && appJs.includes('end: match.index + match[0].length')
    && noteActivateBlock.includes("if (hit.kind === 'ref') {") && noteActivateBlock.includes('editorJumpToNoteOffset(area, def.contentStart + def.content.length, NaN);')
    && noteActivateBlock.includes('offset: hit.end, scrollTop: area.scrollTop') && noteActivateBlock.includes('editorJumpToNoteOffset(area, backOffset, backScroll);')
    && noteActivateBlock.includes('var first = new RegExp(') && noteActivateBlock.includes('exec(body);') && noteActivateBlock.includes('var backOffset = restorable ? editorNoteReturn.offset : (first ? first.index + first[0].length : -1);'),
    'R367 taps on a note reference land the caret at the end of its definition text; tapping a definition places it immediately after the remembered (or first) reference marker; R395 removes the extra toolbar 返回[注N] button and its handler');
  ok(appJs.includes('return Math.max(0, Math.min(maxTop, y - Math.max(40, area.clientHeight * 0.32)));') && !appJs.includes('area.scrollTop + y - Math.max(40, area.clientHeight * 0.32)'),
    'R367 scroll targeting uses the absolute mirror offset so returning from a definition at the bottom to a reference higher up brings the caret back into view');
  ok(noteActivateBlock.includes('if (lngPress) {')
    && noteActivateBlock.includes('var pointOffset = editorOffsetFromPoint(area, Number(pointX), Number(pointY));')
    && noteActivateBlock.includes('var clickOffset = editorOffsetFromPoint(area, Number(pointX), Number(pointY));')
    && noteActivateBlock.includes('if (clickOffset >= 0) { start = clickOffset; end = clickOffset; }')
    && noteActivateBlock.includes('if (!useForced && !editorMarkerContainsPoint(area, hit.start, hit.end, Number(pointX), Number(pointY))) return false;')
    && noteActivateBlock.includes('return openDeleteEditorNoteConfirm(hit, parsed);')
    && markerBlock.includes('var range = document.createRange();') && markerBlock.includes('var rects = range.getClientRects();')
    && markerBlock.includes('var left = areaBox.left + rr.left - mirrorBox.left - (area.scrollLeft || 0);')
    && markerBlock.includes('var top = areaBox.top + rr.top - mirrorBox.top - (area.scrollTop || 0);')
    && markerBlock.includes('var insetX = Math.min(1, rr.width / 6);')
    && markerBlock.includes('clientX >= left + insetX && clientX <= left + rr.width - insetX && clientY >= top && clientY <= top + rr.height')
    && appJs.includes("return { kind: 'def', number: def.number, def: def, start: def.rawStart, end: def.rawStart + markerLength };")
    && appJs.includes('if (offset >= def.rawStart && offset <= def.rawStart + markerLength) {')
    && appJs.includes('var nextBody = body.replace(new RegExp(') && appJs.includes("var built = canonicalChapterNotes(nextBody + value.slice(body.length));")
    && appJs.includes('captureUndoSnapshot(area, state.chapterId, false);\n    editorNoteReturn = null;\n    area.value = built.text;')
    && appJs.includes('if (activateEditorNoteAt(true, press.x, press.y, press.start == null ? undefined : press.start)) press.fired = true;') && appJs.includes('}, 520);')
    && appJs.includes('if (target && target.id === \'editorArea\' && (editorNotePress || Date.now() < editorNoteClickGuardUntil)) ev.preventDefault();')
    && !appJs.includes('function openEditorNoteEditorAt(') && !appJs.includes("mode: 'edit', editNumber") && !appJs.includes('noteEditing'),
    'R362 long press samples the actual pressed glyph through caretPositionFromPoint and measured marker rectangles, so only a touch inside [注N] opens the delete confirmation; deletion still calls canonicalChapterNotes once, renumbers remaining notes, restores caret and records undo, with no long-press editing dialog');
  ok(noteEditModal.includes('<h2 class="flat-dialog-title" id="noteTitle">注释</h2>')
    && noteEditModal.includes('<textarea class="flat-input note-input" id="noteInput" name="note" rows="1" maxlength="2000" autocomplete="off" autocapitalize="off" spellcheck="false">')
    && noteEditModal.includes('<button type="submit" class="flat-text-btn is-primary">添加</button>')
    && appJs.includes("state.modal = { type: 'note', chapterId: String(state.chapterId), start: start, end: end, focusId: 'noteInput' };")
    && appJs.includes('reconcileEditorNotes(area, value)') && appJs.includes('var nextText = base.slice(0, end) + marker + base.slice(end) +')
    && appJs.includes("captureUndoSnapshot(area, state.chapterId, false);\n    state.modal = null;\n    renderOverlays();\n    area.value = nextText;")
    && appJs.includes('onContentInput(area);\n    caretTapY = null;') && appJs.includes('if (!noteContent) { if (noteInput) noteInput.focus(); return; }')
    && styleText.includes('.flat-input.note-input {') && styleText.includes('min-height: 44px;') && styleText.includes('resize: none;'),
    'R361 the 注 key opens a fixed plain add-note dialog; submitting keeps selected text, appends a new numbered reference at the caret and its definition at chapter end, lets reconciliation assign body-order numbers, restores editor focus and records undo');
  ok(appJs.includes("'textTransform', 'textWrapStyle'];")
    && markerBlock.includes('var insetX = Math.min(1, rr.width / 6);')
    && markerBlock.includes('clientX >= left + insetX && clientX <= left + rr.width - insetX && clientY >= top && clientY <= top + rr.height')
    && noteActivateBlock.includes("if (clickOffset >= 0) { start = clickOffset; end = clickOffset; }")
    && noteActivateBlock.includes("if (!useForced && !editorMarkerContainsPoint(area, hit.start, hit.end, Number(pointX), Number(pointY))) return false;")
    && noteActivateBlock.includes("var useForced = typeof forcedOffset === 'number' && isFinite(forcedOffset);")
    && restoreEditorBlock.includes('area.scrollTop = editorScrollTopLimit(area, editorScrollTarget(area, position));')
    && restoreEditorBlock.includes('editorCaretResting = true;')
    && restoreEditorBlock.includes('area.setSelectionRange(position, position);')
    && !restoreEditorBlock.includes('area.focus'),
    'R369 active taps and long-presses share the same mirrored glyph rectangles, including text-wrap-style and a one-pixel horizontal inset so the caret slot immediately before [注N] stays clickable; passive entry/return restores the remembered selection at its scrolled position without focusing the textarea or opening the keyboard');
  ok(appJs.includes('function editorCaretFontMetrics(cs)')
    && appJs.includes("var key = [cs.fontStyle, cs.fontWeight, cs.fontSize, cs.fontFamily].join('|');")
    && appJs.includes("var ctx = caretMetricCanvas.getContext('2d');")
    && appJs.includes("ctx.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;")
    && appJs.includes("var m = ctx.measureText('国');")
    && appJs.includes('var fa = Number(m.fontBoundingBoxAscent), fd = Number(m.fontBoundingBoxDescent);')
    && appJs.includes('var ia = Number(m.actualBoundingBoxAscent), id = Number(m.actualBoundingBoxDescent);')
    && appJs.includes('fontMetric.fontAsc + (fontMetric.inkDesc - fontMetric.inkAsc) / 2 - caretHeight / 2;')
    && appJs.includes('var caretFallbackShift = fontPx * 0.03;')
    && appJs.includes('var upY = topBase + (glyphRect.top - mirrorRect.top) + (caretInkTop == null ?')
    && appJs.includes('var downY = topBase + (nextRect.top - mirrorRect.top) + (caretInkTop == null ?')
    && appJs.includes('((glyphRect.height || fontPx) - caretHeight) / 2 + caretFallbackShift : caretInkTop);')
    && appJs.includes('((nextRect.height || fontPx) - caretHeight) / 2 + caretFallbackShift : caretInkTop);')
    && appJs.includes('var boundaryY = (upY + downY) / 2 + caretHeight / 2;')
    && appJs.includes('(glyphRect.top - mirrorRect.top) - area.scrollTop +')
    && !appJs.includes('caretOpticalShift') && !appJs.includes('upAdjust') && !appJs.includes('downAdjust'),
    'R370 aligns the caret to each face and size using canvas font and ink ascent/descent, applying the same calibrated placement to wrapped-line hit boundaries with a font-size fallback for old WebViews');
  ok(!/editorOpenScroll|startEditorOpenScroll|stopEditorOpenScroll|retargetEditorOpenScroll|editorMotionNow/.test(appJs)
    && restoreEditorBlock.includes('area.scrollTop = editorScrollTopLimit(area, editorScrollTarget(area, position));')
    && restoreEditorBlock.indexOf('area.scrollTop = editorScrollTopLimit') > restoreEditorBlock.indexOf('area.setSelectionRange(position, position);')
    && restoreEditorBlock.indexOf('area.scrollTop = editorScrollTopLimit') < restoreEditorBlock.indexOf('editorCaretResting = true;')
    && fontCaretBlock.includes("if (area && state.view === 'editor') {")
    && fontCaretBlock.includes('area.scrollTop = editorScrollTopLimit(area, editorScrollTarget(area, position));')
    && fontCaretBlock.includes('queueEditorCaret(true);')
    && appJs.includes('var applied = applyEditorFontSize(px);\n    syncEditorCaretAfterFontChange();')
    && appJs.includes("root.setAttribute('data-editor-font', face.id);\n    syncEditorCaretAfterFontChange();")
    && appJs.includes('syncEditorCaretAfterFontChange();\n          }, function () { /* keep fallback font metrics */ });'),
    'R372 opening and returning to the editor places the viewport directly on the remembered caret line with no scroll animation; font size and face changes still keep that caret in view, and the editor still never focuses the textarea by itself');
  const caretSyncBlock = appJs.slice(appJs.indexOf('function syncEditorCaret(resetBlink) {'), appJs.indexOf('function queueEditorCaret(resetBlink) {'));
  ok(caretSyncBlock.includes('if (paraOffset < currentPara.length) {')
    && caretSyncBlock.includes("var preferDownstream = caretKeyAffinity !== 'upstream';")
    && caretSyncBlock.includes('- area.scrollLeft - caretWidth / 2;')
    && !caretSyncBlock.includes("caretKeyAffinity === 'downstream' || caretTapY != null"),
    'R381 the custom caret centers its stroke on the insertion boundary, matching the native handle tip, and defaults to the next visual line at a soft-wrap boundary unless the user explicitly tapped the previous line');
  ok(appJs.includes("mark.setAttribute('data-note-start', String(range.start));")
    && appJs.includes("mark.setAttribute('data-note-end', String(range.end));")
    && appJs.includes("var noteMarkTarget = target && target.closest ? target.closest('.editor-note-mark') : null;")
    && appJs.includes("target.classList.add('is-note-pressing');")
    && appJs.includes('if (ev.cancelable) ev.preventDefault();\n    var press = { pointerId: ev.pointerId, x: ev.clientX, y: ev.clientY, area: target, start: isFinite(markedStart) ? markedStart : null, fired: false, timer: null };')
    && appJs.includes('if (activateEditorNoteAt(true, press.x, press.y, press.start == null ? undefined : press.start)) press.fired = true;')
    && appJs.includes("activateEditorNoteAt(false, ev.clientX, ev.clientY, Number(tappedNoteMark.getAttribute('data-note-start')));")
    && appJs.includes("target.closest('.punct-bar, .punct-key, .font-ctl, .editor-note-mark, #editorTopBack')")
    && appJs.includes("document.addEventListener('contextmenu', function (ev) {")
    && appJs.includes("if (target.closest('.editor-note-mark') || (editorNotePress && target.id === 'editorArea')) ev.preventDefault();")
    && appJs.includes('function snapEditorNoteCaret(area)')
    && appJs.includes("if (start > range.start && (start < range.end || (start === range.end && caretKeyAffinity === 'downstream'))) {")
    && appJs.includes("if (active && active.id === 'editorArea') { snapEditorNoteCaret(active); rememberEditorCaret(); queueEditorCaret(true); }")
    && styleText.includes('.editor-note-mark {\n  color: var(--note-mark); position: relative; pointer-events: auto; cursor: pointer;')
    && styleText.includes('-webkit-user-select: none; user-select: none; -webkit-touch-callout: none;')
    && styleText.includes('-webkit-tap-highlight-color: transparent; touch-action: pan-y;')
    && styleText.includes("content: ''; position: absolute; left: -1px; right: -1px; top: -0.28em; bottom: -0.28em;"),
    'R370 draws [注N] in an independent select-disabled overlay above the textarea, activates only its exact marker offset by tap or long press, blocks native selection/context menus and focus, keeps collapsing carets outside marker interiors in both keyboard directions, and never edits the underlying text');
  const shelfOrderBlock = appJs.slice(appJs.indexOf('function liveBooks() {'), appJs.indexOf('function findBook(id) {'));
  const contentInputBlock = appJs.slice(appJs.indexOf('function onContentInput(area) {'), appJs.indexOf('function onTitleInput(input) {'));
  const replaceAllBlock = appJs.slice(appJs.indexOf('function replaceAllInBook('), appJs.indexOf('function openOrganizeHit('));
  const deleteNoteFocusBlock = appJs.slice(appJs.indexOf('function restoreDeleteNoteDialogFocus() {'), appJs.indexOf('function cancelEditorNotePress() {'));
  ok(shelfOrderBlock.includes('Object.keys(state.drafts || {}).forEach(function (key) {')
    && shelfOrderBlock.includes('var openedAt = Number(editorMemory.openedAt[b.id]) || 0;')
    && shelfOrderBlock.includes('return openedAt > 0 ? openedAt : Math.max(Number(b.updatedAt) || 0, latest[b.id] || 0);')
    && shelfOrderBlock.includes('return recentAt(y) - recentAt(x) || String(x.id).localeCompare(String(y.id));')
    && appJs.includes("editorMemory.openedAt[bid] = oldAt >= now ? oldAt + 1 : now;")
    && appJs.includes('rememberBookOpened(bid);')
    && appJs.includes('rememberBookOpened(bookId);')
    && contentInputBlock.includes('var editedAt = Date.now();') && contentInputBlock.includes('book.updatedAt = editedAt;')
    && contentInputBlock.includes('updatedAt: editedAt') && contentInputBlock.includes('draft.updatedAt = editedAt;')
    && replaceAllBlock.includes('book.updatedAt = now;'),
    'R372/R395 shelf lists live books by most recent open time, falling back to the newer of book or saved-draft edit time only for books without an open record; old persisted memory loads the new openedAt map');
  ok(appJs.includes('function editorNoteAreaAtTouch(target, x, y) {')
    && appJs.includes('if (target.closest(\'.editor-note-mark\')) return area;')
    && appJs.includes('if (editorNoteAreaAtTouch(ev.target, touch.clientX, touch.clientY) && ev.cancelable) ev.preventDefault();')
    && appJs.includes('}, { passive: false, capture: true });')
    && appJs.includes("var touchTap = ev.pointerType !== 'mouse';")
    && appJs.includes('if (activateEditorNoteAt(false, ev.clientX, ev.clientY, tapStart == null ? undefined : tapStart)) editorNoteClickGuardUntil = Date.now() + 650;')
    && appJs.includes("target.closest('#editorArea, .modal-overlay, .editor-note-mark')")
    && appJs.includes('noteScroll: !!editorNoteAreaAtTouch(target, t.clientX, t.clientY)')
    && appJs.includes('if (start.noteScroll) {') && appJs.includes('Number(scrollArea.scrollTop || 0) + start.y - t.clientY'),
    'R372 a touch on [注N] cancels native selection, context menu and keyboard defaults from touchstart, completes a short tap once on pointerup, swallows only its ghost click, and turns a vertical drag starting on the marker into scrolling instead of selecting text');
  ok(appJs.includes("if (state.modal && state.modal.type === 'confirmDeleteNote') {")
    && appJs.includes("if (pointerCancel) pointerCancel.classList.add('is-pointer-focus');")
    && deleteNoteFocusBlock.includes("cancelButton.classList.add('is-pointer-focus');")
    && deleteNoteFocusBlock.indexOf("cancelButton.classList.add('is-pointer-focus');") < deleteNoteFocusBlock.indexOf("if (document.activeElement === cancelButton) return;")
    && deleteNoteFocusBlock.includes("cancelButton.addEventListener('blur', function () { cancelButton.classList.remove('is-pointer-focus'); }, { once: true });")
    && styleText.includes('.flat-text-btn.is-pointer-focus:focus-visible { text-decoration: none; }')
    && styleText.includes('.flat-text-btn:focus-visible {\n  outline: none; text-decoration: underline; text-underline-offset: 5px;\n}'),
    'R372 the cancel button focused by a touch long-press is marked as pointer-focused before it gains focus, so it never shows the keyboard-navigation underline; keyboard focus still does');
  const topReturnPointerBlock = appJs.slice(appJs.indexOf("// R394：返回顶部同样在同一次触摸抬手里完成"), appJs.indexOf('function editorNoteAreaAtTouch(target, x, y) {'));
  ok(appJs.includes('function editorJumpToNoteOffset(area, offset, savedScrollTop)')
    && /function activateEditorNoteAt[\s\S]*?editorJumpToNoteOffset\(area, backOffset, backScroll\);/.test(appJs)
    && appJs.includes("var editorTopBackPointer = null;")
    && !appJs.includes('editorNoteBackPointer') && !appJs.includes('#editorNoteBack')
    && topReturnPointerBlock.includes("var button = target && target.closest ? target.closest('#editorTopBack') : null;")
    && topReturnPointerBlock.includes('if (!button || button.hidden) return;')
    && topReturnPointerBlock.includes('if (ev.cancelable) ev.preventDefault();')
    && topReturnPointerBlock.includes('if (Math.abs(ev.clientX - editorTopBackPointer.x) > 10 || Math.abs(ev.clientY - editorTopBackPointer.y) > 10) editorTopBackPointer = null;')
    && topReturnPointerBlock.includes("if (!button || button.hidden || button.id !== 'editorTopBack') return;\n    returnToEditorTop();")
    && topReturnPointerBlock.includes('if (editorTopBackPointer && ev.pointerId === editorTopBackPointer.pointerId) editorTopBackPointer = null;')
    && appJs.includes("target.closest('.punct-bar, .punct-key, .font-ctl, .editor-note-mark, #editorTopBack')")
    && !appJs.includes('setNativeEditorInsertionHandle') && !appJs.includes('syncNativeEditorInsertionHandle')
    && !mainActivityText.includes('EditorInsertionHandleBridge') && !mainActivityText.includes('setEditorInsertionHandleHidden')
    && !fs.existsSync(path.join(root, 'android-shell', 'src', 'com', 'novelwriter', 'app', 'EditorInsertionHandleBridge.java')),
    'R375/R394/R395 withdraws the native insertion-handle bridge and the old note-return button; return-to-top completes on pointerup from a touch or mouse without focusing the editor, allows a short activation threshold, and keyboard clicks keep the existing action path');
  const addrRowStart = appJs.indexOf("'<div class=\"sheet-action-row sheet-addr-row\">' +");
  const addrInputAt = appJs.indexOf("'<input class=\"input\" id=\"offlineAddrInput\" name=\"addr\" type=\"text\" inputmode=\"url\" autocapitalize=\"off\" spellcheck=\"false\" aria-label=\"电脑同步地址\">' +");
  const addrSubmitAt = appJs.indexOf("'<button type=\"submit\" class=\"menu-action sheet-addr-submit\" aria-label=\"连接\">' + ICON.arrow + '</button>' +");
  const addrRowEnd = appJs.indexOf("'</div>' +", addrSubmitAt);
  const addrLabelAt = appJs.indexOf("'<label class=\"sheet-field-label\" for=\"offlineAddrInput\">电脑地址</label>' +");
  ok(addrRowStart > addrLabelAt && addrInputAt > addrRowStart && addrSubmitAt > addrInputAt && addrRowEnd > addrSubmitAt && addrRowEnd - addrSubmitAt < 220
    && styleText.includes('.sheet.menu-page .sheet-action-row { display: flex; align-items: center; justify-content: flex-end; }')
    && styleText.includes('width: auto; min-width: 44px; min-height: 44px; margin: 0; padding: 0 4px;')
    && styleText.includes('.sheet.menu-page .sheet-addr-row { gap: 12px; margin-top: -4px; }')
    && styleText.includes('.sheet.menu-page .sheet-addr-row .input {\n  flex: 1 1 auto; width: auto; min-width: 0; margin: 0;\n}')
    && appJs.includes("aria-label=\"连接\">' + ICON.arrow + '</button>'") && !appJs.includes('sheet-addr-submit">连接</button>'),
    'R376 the connect action sits directly to the right of the address input in one plain flex row, with the input shrinking to make room, a 44px touch target, the existing underlined field and no added copy or wrapper card; its visible label is now the plain right-arrow icon while the accessible name and existing submit handler remain');
  ok(styleText.includes('.sheet.menu-page .addr-del { margin-right: -4px; }')
    && styleText.includes('.sheet-secondary-arrow { flex: none; margin-right: 12px; font-size: 17px; font-weight: 400; line-height: 1; }')
    && styleText.includes('/* R380：下方删除、连接、备份三项再收内一档，窗口关闭仍在外侧原轴。 */\n.sheet.menu-page .sheet-addr-row .sheet-addr-submit { padding-right: 10px; }')
    && styleText.includes('flex: none; width: 44px; height: 44px;')
    && styleText.includes('width: auto; min-width: 44px; min-height: 44px; margin: 0; padding: 0 4px;'),
    'R380 the delete cross, connect arrow and backup chevron share a deeper inner content right edge while the dialog close cross stays on its outer axis; hierarchy remains clear without shrinking any touch target or adding copy');
  const scrollTargetBlock = appJs.slice(appJs.indexOf('function editorScrollTarget'), appJs.indexOf('function editorJumpToNoteOffset'));
  ok(styleText.includes('/* R382：连接与同步页的可操作项统一用墨色；标签、状态说明保持浅色。 */\n.sheet.menu-page .menu-close { opacity: 1; }\n.sheet.menu-page .menu-close:active { opacity: 0.28; }\n.sheet.menu-page .sheet-secondary-link,\n.sheet.menu-page .addr-toggle { color: var(--ink); }')
    && styleText.includes('color: var(--ui-button-color); font-size: 13px; font-weight: 500;'),
    'R382 the sync-page close cross, secondary links including the backup chevron, and the address list toggle use the same ink color as the connect and delete controls; non-interactive labels and status stay quiet and active feedback remains');
  const r383CloseRuleEnd = '.modal-card .versions-head { padding: 7px 52px 10px 20px; }';
  const r383CloseRule = styleText.slice(styleText.indexOf('/* R383：'), styleText.indexOf(r383CloseRuleEnd) + r383CloseRuleEnd.length);
  const r383CloseTemplates = appJs.match(/class="[^"]*(?:book-menu-close|versions-close|menu-close)[^"]*"[^\n]*ICON\.close/g) || [];
  ok(r383CloseRule.includes('width: 44px; height: 44px; margin: 0; padding: 0;')
    && r383CloseRule.includes('position: absolute; top: 8px; right: 8px;')
    && r383CloseRule.includes('background: transparent; color: var(--ink); opacity: 1;')
    && r383CloseRule.includes('{ width: 18px; height: 18px; }')
    && r383CloseRule.includes(':active { opacity: 0.28; background: transparent; color: var(--ink); }')
    && r383CloseRule.includes(':focus-visible { outline: 2px solid var(--ink); outline-offset: -2px; }')
    && r383CloseRule.includes('.sheet.menu-page .menu-page-head { padding-right: 40px; }')
    && r383CloseRule.includes('.sheet.menu-page.backup-page { padding-top: 12px; }')
    && r383CloseRule.includes('.sheet.menu-page.backup-page .menu-page-head { padding-right: 28px; }')
    && r383CloseRule.includes('.modal-card .flat-dialog-head { padding-right: 40px; }')
    && r383CloseRule.includes('.modal-card .book-menu-head { min-height: 48px; padding: 2px 46px 2px 10px; }')
    && r383CloseRule.includes('.modal-card .versions-head { padding: 7px 52px 10px 20px; }')
    && r383CloseTemplates.length === 17,
    'R383 every sheet and dialog close cross uses the same plain 18px ink icon inside a 44px invisible touch target inset 8px from the card top and right, with consistent pressed and keyboard-focus feedback; headers reserve space so titles never sit under it');
  const r385CloseInk = [
    '/* R385：浅色模式下所有小窗的关闭叉使用纯黑；暗色模式沿用原来的浅墨色。 */',
    ':root[data-theme="light"] .sheet.menu-page .menu-close,',
    ':root[data-theme="light"] .modal-card .book-menu-close,',
    ':root[data-theme="light"] .modal-card .icon-btn.versions-close { color: #000000; }'
  ].join('\n');
  ok(styleText.includes(r385CloseInk)
    && appJs.includes('stroke="currentColor"'),
    'R385 in light mode every sheet and dialog close cross is pure black, including its currentColor icon; the rule is scoped to the light theme so dark mode keeps its existing ink color');
  const r389EdgeCss = [
    '/* R389：边界与极限输入。超长连续文字在小窗、提示条里仍能折行；',
    '   短视口把整张弹窗交给浮层滚动，保证顶部关闭和底部操作都可到达。 */',
    '.flat-dialog-desc,',
    '.modal-desc { overflow-wrap: anywhere; word-break: break-word; }',
    '.toast { overflow-wrap: anywhere; word-break: break-word; }',
    '.modal-overlay, .modal-overlay.book-menu-overlay {',
    '  align-items: flex-start; overflow-y: auto; overflow-x: hidden;',
    '  overscroll-behavior: contain; -webkit-overflow-scrolling: touch;',
    '}',
    '.modal-overlay > .modal-card { flex: none; margin: auto 0; }',
    '/* R389：地址删除的 44px 触控框向右借位，行内的收起动画不能裁掉它的右侧 4px。 */',
    '.sheet.menu-page .addr-item { margin-right: -4px; padding-right: 4px; }',
    '@media (max-height: 380px) {',
    '  .modal-card.book-menu-card.flat-dialog-card.organize-card { max-height: none; }',
    '}'
  ].join('\n');
  ok(styleText.includes(r389EdgeCss)
    && appJs.includes('id="deleteDialogDesc"'),
    'R389 long unbroken titles and toast messages wrap inside cards and toasts; modal overlays scroll as one surface on short viewports, with auto margins keeping ordinary dialogs centered and the organize card free to exceed 82 percent height so its bottom actions stay reachable');
  const longPressReleaseBlock = appJs.slice(appJs.indexOf('    if (Date.now() < longPressClickGuardUntil) {'), appJs.indexOf('    if (Date.now() < swipeClickGuardUntil'));
  ok(longPressReleaseBlock.includes('var sameGuardedPointer = guardedPointer != null && ev.pointerId != null && ev.pointerId === guardedPointer;')
    && longPressReleaseBlock.includes('var legacyGuardedClick = ev.pointerId == null && guardedReleasedAt && Date.now() - guardedReleasedAt < 450;')
    && longPressReleaseBlock.includes('if (ev.detail !== 0 && (sameGuardedPointer || legacyGuardedClick || onGuardedRow)) {')
    && appJs.includes('longPressClickGuardPointer = press.pointerId;')
    && appJs.includes('if (longPress.fired) longPressClickGuardReleasedAt = Date.now();')
    && appJs.includes('longPressClickGuardPointer = null;\n    longPressClickGuardReleasedAt = 0;\n    if (state.modal && state.modal.type === \'confirmDeleteNote\')'),
    'R389 a row long press swallows only the release click from that same pointer even when the new confirmation dialog retargets it onto the overlay or dialog content; the next finger down clears the guard so explicit cancel and delete remain clickable');
  const r390Css = [
    '/* R390：确认小窗与通知条中的过长内容收束显示，超出部分用省略号，不再靠换行撑高或出现滚动条。 */',
    '.modal-overlay.confirm-dialog-overlay { overflow-y: hidden; }',
    '.delete-dialog-desc {',
    '  display: -webkit-box; -webkit-box-orient: vertical;',
    '  -webkit-line-clamp: 4; line-clamp: 4;',
    '  overflow: hidden; text-overflow: ellipsis;',
    '}',
    '.organize-confirm-pair .organize-confirm-clamp {',
    '  display: -webkit-box; -webkit-box-orient: vertical;',
    '  -webkit-line-clamp: 3; line-clamp: 3;',
    '  overflow: hidden; text-overflow: ellipsis;',
    '}',
    '.toast { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }'
  ].join('\n');
  ok(styleText.includes(r390Css)
    && appJs.split('class="modal-overlay book-menu-overlay flat-dialog-overlay confirm-dialog-overlay"').length - 1 === 4
    && appJs.split('role="alertdialog"').length - 1 === 4
    && !styleText.includes('.organize-confirm-pair {\n  display: -webkit-box;')
    && styleText.includes('.organize-confirm-pair {\n  margin: 0 8px 8px; padding: 10px 0;'),
    'R390 the original three confirmation dialogs plus R393 clearing the colophon date hide their own overlay scrollbar and clamp only their message text; delete and note explanations show at most four lines; toasts stay one line and truncate long deletion or sync messages with an ellipsis; replacement preview refinements are verified by R392');
  const r391Css = [
    '/* R391：查找结果摘录最多四行，长原句用省略号收束；无结果提示可在窄屏折行。 */',
    '.organize-hit-snippet {',
    '  display: -webkit-box; -webkit-box-orient: vertical;',
    '  -webkit-line-clamp: 4; line-clamp: 4;',
    '  overflow: hidden; text-overflow: ellipsis;',
    '}',
    '.organize-empty { overflow-wrap: anywhere; word-break: break-word; }'
  ].join('\n');
  const organizeClipBlock = appJs.slice(appJs.indexOf('function organizeClipText'), appJs.indexOf('function organizeSnippetHtml'));
  const organizeSnippetBlock = appJs.slice(appJs.indexOf('function organizeSnippetHtml'), appJs.indexOf('function organizeResultsView'));
  const r391EmptyLine = appJs.split('\n').find(l => l.includes('var emptyQuery = organizeClipText'));
  ok(styleText.includes(r391Css)
    && organizeClipBlock.includes('var end = 0, count = 0;')
    && organizeClipBlock.includes('end += code >= 55296 && code <= 56319 && end + 1 < text.length ? 2 : 1;')
    && organizeClipBlock.includes("return { text: clipped ? text.slice(0, end) + '…' : text, clipped: clipped };")
    && organizeSnippetBlock.includes("var hit = organizeClipText(text.slice(offset, offset + query.length).replace(/\\s+/g, ' '), 24);")
    && organizeSnippetBlock.includes('offset + query.length + (hit.clipped ? 24 : 32)')
    && organizeSnippetBlock.includes("'<mark class=\"organize-hit-mark\">' + esc(hit.text) + '</mark>'")
    && !organizeSnippetBlock.includes('esc(hit)')
    && appJs.includes("'<span class=\"organize-hit-snippet\">' + organizeSnippetHtml(text, offset, query) + '</span></button>'")
    && !!r391EmptyLine && r391EmptyLine.includes("organizeClipText(query.replace(/\\s+/g, ' '), 24).text")
    && appJs.includes("'<p class=\"organize-empty\">没有找到「' + esc(emptyQuery) + '」。</p>'"),
    'R391 long original queries remain complete in the editable search field, while expanded result rows show at most 24 highlighted characters followed by an ellipsis and at most four clean lines with a final ellipsis; the no-result sentence shortens its quoted query the same way and wraps unbroken tokens without horizontal overflow; ordinary short matches keep their existing context budgets');
  const r392Css = [
    '/* R392：深色下命中用白字、加重和浅灰衬底与正文拉开；查找结果隐藏滚动条，仍保留触摸滚动。 */',
    ':root[data-theme="dark"] .organize-hit-mark {',
    '  color: #ffffff;',
    '  background: rgba(255, 255, 255, 0.2);',
    '  font-weight: 700;',
    '  border-radius: 2px;',
    '  -webkit-box-decoration-break: clone;',
    '  box-decoration-break: clone;',
    '}',
    '.organize-results {',
    '  scrollbar-width: none;',
    '  -ms-overflow-style: none;',
    '}',
    '.organize-results::-webkit-scrollbar { display: none; width: 0; height: 0; }'
  ].join('\n');
  const r392ConfirmCss = [
    '/* R392：替换确认窗的原句与替换句各自成行，两句都显示；过长时各收为两行并以省略号收尾。 */',
    '.organize-confirm-pair .organize-confirm-row {',
    '  display: flex; align-items: flex-start; gap: 10px;',
    '}',
    '.organize-confirm-pair .organize-confirm-row + .organize-confirm-row { margin-top: 6px; }',
    '.organize-confirm-pair .organize-confirm-label {',
    '  flex: none; color: var(--muted); font-weight: 400; white-space: nowrap;',
    '}',
    '.organize-confirm-pair .organize-confirm-clamp {',
    '  flex: 1 1 auto; min-width: 0;',
    '  -webkit-line-clamp: 2; line-clamp: 2;',
    '}'
  ].join('\n');
  const confirmBlock = appJs.slice(appJs.indexOf("    if (modal.type === 'organize' && modal.confirm) {"), appJs.indexOf("    if (modal.type === 'organize') {"));
  const baseHitMarkCss = (styleText.match(/\.organize-hit-mark \{[^}]*\}/) || [''])[0];
  const baseResultsCss = (styleText.match(/\.organize-results \{[^}]*\}/) || [''])[0];
  ok(styleText.includes(r392ConfirmCss)
    && styleText.includes(r392Css)
    && styleText.indexOf(r391Css) >= 0 && styleText.indexOf(r391Css) < styleText.indexOf(r392Css)
    && confirmBlock.includes('var confirmQuery = String(confirmPlan.query || \'\');')
    && confirmBlock.includes('var confirmReplacement = String(confirmPlan.replacement == null ? \'\' : confirmPlan.replacement);')
    && !confirmBlock.includes('confirmQuery.length > 40') && !confirmBlock.includes('confirmReplacement.length > 40')
    && !confirmBlock.includes('slice(0, 40)')
    && confirmBlock.includes('aria-describedby="organizeConfirmDesc organizeConfirmPair"')
    && appJs.includes("'<p class=\"organize-confirm-pair\" id=\"organizeConfirmPair\">' +")
    && confirmBlock.includes(`<span class="organize-confirm-row"><span class="organize-confirm-label">原句</span><span class="organize-confirm-clamp">「' + esc(confirmQuery) + '」</span></span>`)
    && confirmBlock.includes(`<span class="organize-confirm-row"><span class="organize-confirm-label">替换</span><span class="organize-confirm-clamp">' +`)
    && confirmBlock.includes(`(confirmReplacement ? '「' + esc(confirmReplacement) + '」' : '空（删除）') + '</span></span>' +`)
    && styleText.includes('  -webkit-line-clamp: 2; line-clamp: 2;')
    && baseHitMarkCss.includes('background: transparent; color: var(--ink); font-weight: 600;')
    && baseResultsCss.includes('max-height: 268px; overflow-y: auto;')
    && baseResultsCss.includes('overscroll-behavior: contain; -webkit-overflow-scrolling: touch;')
    && !styleText.includes(':root[data-theme="light"] .organize-hit-mark')
    && !styleText.includes('.organize-results { overflow-y: hidden')
    , 'R392 replacement confirmation names and shows original and replacement on separate rows; both keep their full text for replacement while each clamps independently to two lines with an ellipsis; dark matches turn white, weight 700 with a 20 percent white tint and cloned rounded marks, while light ink stays unchanged; the result list hides its scrollbar on Chromium and Firefox yet keeps its vertical overflow and touch scrolling');
  const rowChevronSnippet = "'<span class=\"row-chevron\" aria-hidden=\"true\">' + ICON.chevron + '</span>'";
  const rowChevronRule = styleText.slice(styleText.indexOf('.row-chevron {'), styleText.indexOf('.chapter-row.conflict'));
  ok(appJs.split(rowChevronSnippet).length - 1 === 2
    && !shelfBlock.includes('ICON.arrow')
    && !styleText.includes('.book-arrow')
    && !styleText.includes('translateX(2px)')
    && styleText.includes('.book-row {\n  display: flex; align-items: center; gap: 14px;')
    && styleText.includes('.chapter-row {\n  display: flex; align-items: center; gap: 14px;')
    && rowChevronRule.includes('.row-chevron { flex: none; width: 18px; height: 18px; display: grid; place-items: center; color: var(--muted); background: transparent; }')
    && rowChevronRule.includes('.row-chevron .icon { width: 15px; height: 15px; }')
    && styleText.includes('.book-row:active { opacity: 0.55; }')
    && styleText.includes('.chapter-row:active { opacity: 0.55; }'),
    'R387 shelf and chapter rows share the same muted 15px chevron inside an 18px box, vertically centered in the row; pressing fades the whole row for both with no separate arrow nudge');
  ok(scrollTargetBlock.includes('offset >= mirror.firstChild.length')
    && scrollTargetBlock.includes("mirror.firstChild.data.charAt(lastIndex) === '\\n'")
    && scrollTargetBlock.includes('if (rangeRect.height || rangeRect.width) y = rangeTop - mirror.getBoundingClientRect().top;'),
    'R375 note jumps to a definition ending at a trailing newline still measure and reach the chapter end instead of resetting scroll to zero');
  ok(fitNoteBlock.includes("input.style.height = 'auto';")
    && fitNoteBlock.includes('var maxHeight = parseFloat(cs.maxHeight);')
    && fitNoteBlock.includes('if (!isFinite(maxHeight) || maxHeight <= 0) maxHeight = Math.max(44, (window.innerHeight || 0) * 0.4);')
    && fitNoteBlock.includes('var minHeight = Math.max(44, parseFloat(cs.minHeight) || 0);')
    && fitNoteBlock.includes('var needed = Math.max(minHeight, input.scrollHeight || 0);')
    && fitNoteBlock.includes("input.style.height = Math.min(needed, maxHeight) + 'px';")
    && appJs.includes("fitNoteInput(document.getElementById('noteInput'));")
    && appJs.includes("if (el.id === 'noteInput') fitNoteInput(el);")
    && appJs.includes("else if (t.id === 'noteInput') fitNoteInput(t);")
    && styleText.includes('.flat-input.note-input {') && styleText.includes('min-height: 44px;') && styleText.includes('max-height: 40dvh;') && styleText.includes('overflow-y: auto;') && styleText.includes('resize: none;'),
    'R369 note input starts on one line at 44px and grows with its scrollHeight up to 40dvh before scrolling internally; both rendered overlays and typing resize it');
  ok(backupPageBlock.includes('class="menu-page-head sheet-head"')
    && backupPageBlock.includes('<h2 class="menu-page-title sheet-title" id="sheetTitle">备份与恢复</h2>')
    && backupPageBlock.includes('<div class="sheet-backup-detail" id="autoBackupAddress">')
    && styleText.includes('.sheet.menu-page.backup-page .menu-page-head { align-items: center; gap: 8px; padding: 0 0 10px; }')
    && styleText.includes('.sheet.menu-page.backup-page .menu-page-title { font-size: 17px; font-weight: 600; line-height: 36px; letter-spacing: 0.012em; }'),
    'R369 removes the inherited four-pixel left offset from the backup page header so its title shares the same left baseline as the backup rows');
  ok(previewBlock.includes("var editorTarget = direction < 0 && state.view === 'book';")
    && previewBlock.includes('mainHtml = renderBookView(backBook, 12);') && previewBlock.includes('mainHtml = renderShelf(18);')
    && previewBlock.includes('mainHtml = renderBookView(books[0], 12);') && previewBlock.includes('mainHtml = renderEditorView(targetBook, targetChapter);')
    && previewBlock.includes("preview.className = direction < 0 ? 'swipe-preview is-forward' : 'swipe-preview';") && previewBlock.includes("preview.setAttribute('aria-hidden', 'true');")
    && previewBlock.includes('targetChapter = lastAuthoredChapter(targetBook);') && previewBlock.includes("preview.innerHTML = '<div class=\"shell'")
    && previewBlock.includes('previewArea.value = previewText.length > 6000 ? previewText.slice(0, 6000) : previewText;')
    && previewBlock.includes("previewWords.textContent = countWords(previewText).toLocaleString('zh-CN') + ' 字';")
    && previewBlock.includes("preview.style.transform = direction > 0 ? 'translate3d(0, 0, 0)' : 'translate3d(' + Math.round(width + offset) + 'px, 0, 0)';")
    && previewBlock.includes('preview.style.width = width + \'px\';') && previewBlock.includes('document.body.appendChild(preview);') && previewBlock.includes('swipePreview = preview;')
    && !/\bstate\.(?:view|bookId|chapterId)\s*=(?!=)/.test(previewBlock)
    && appJs.includes('function stopSwipePreview() {') && appJs.includes('if (swipePreview && swipePreview.parentNode) swipePreview.parentNode.removeChild(swipePreview);')
    && appJs.includes('if (!state.booted || !state.session || state.modal || state.sheetOpen) return;')
    && appJs.includes('if (!ev.touches || ev.touches.length !== 1) return;'),
    'R361 swipes preview the real target for each direction (first book, last authored chapter with full word count and bounded text for layout) in a fixed screen-width layer without mutating app state; only single-finger gestures outside modals, shelves, tools, editor title and active selections participate');
  ok(appJs.includes('function autoBackupAddressParts() {') && appJs.includes('return { name: raw, location: \'\' };')
    && appJs.includes("var slash = raw.lastIndexOf('/');")
    && appJs.includes("if (slash > 0) return { name: raw.slice(slash + 1), location: '位于 ' + raw.slice(0, slash + 1) };")
    && styleText.includes('.sheet.menu-page.backup-page {') && styleText.includes('border-radius: 28px;')
    && styleText.includes('.sheet.menu-page.backup-page .menu-page-title { font-size: 17px; font-weight: 600;')
    && styleText.includes('.sheet-backup-label {') && styleText.includes('font-size: 12px; font-weight: 500;')
    && styleText.includes('.sheet-backup-state {') && styleText.includes('min-width: 56px; min-height: 44px;') && styleText.includes('font-size: 12px; font-weight: 600;')
    && styleText.includes('.sheet-backup-name {') && styleText.includes('font-size: 12px; font-weight: 500;')
    && styleText.includes('.sheet-backup-location {') && styleText.includes('font-size: 11.5px;')
    && styleText.includes('.sheet.menu-page .sheet-backup-restore .menu-action {') && styleText.includes('font-size: 14px; font-weight: 500; line-height: 1.5;')
    && styleText.includes('.sheet-backup-file { border: none; border-bottom: none; }')
    && styleText.includes('.sheet-restore-arrow {') && !styleText.includes('.sheet.menu-page.backup-page .sheet-backup-restore .sheet-restore-btn {')
    && styleText.includes('.sheet.menu-page.backup-page, .sheet.menu-page.backup-page * { font-family: var(--sans) !important; }')
    && styleText.includes('.flat-input.note-input {') && styleText.includes('min-height: 44px;') && styleText.includes('overflow-y: auto;') && styleText.includes('resize: none;'),
    'R360/R361 backup keeps the Android filename/folder contract and spacious rounded paper card, but follows the menu small type scale with every descendant explicitly sans-serif; note input remains a plain multiline field');
  ok((styleText.match(/\.sheet-backup-head \{[^}]*\}/) || [''])[0].includes('border: none; border-bottom: none;')
  && !(styleText.match(/\.sheet-backup-head \{[^}]*\}/) || [''])[0].includes('1px')
  && styleText.includes('.sheet-backup-file { border: none; border-bottom: none; }'),
  'R362 backup and restore remove both persistent divider lines from the auto-backup row and the backup-file block');
ok(appJs.includes('function openDeleteEditorNoteConfirm(hit, parsed)') && appJs.includes('function cancelDeleteEditorNote()') && appJs.includes('function confirmDeleteEditorNote()')
  && appJs.includes('function focusEditorAfterNoteDialog(area)')
  && appJs.includes("type: 'confirmDeleteNote',") && appJs.includes("focusId: 'noteDeleteCancel'")
  && appJs.includes('editorNoteClickGuardUntil = Date.now() + 650;')
  && appJs.includes('role="alertdialog" aria-modal="true" aria-labelledby="noteDeleteTitle" aria-describedby="noteDeleteDesc"')
  && appJs.includes('id="noteDeleteTitle">删除注释？</h2>') && appJs.includes('id="noteDeleteDesc"')
  && appJs.includes('和正文中的对应引用会一起删除，其余注释将重新编号。')
  && appJs.includes('id="noteDeleteCancel" data-action="cancel-note-delete">取消</button>')
  && appJs.includes('data-action="confirm-note-delete">删除</button>')
  && appJs.includes("if (action === 'confirm-note-delete') { confirmDeleteEditorNote(); return; }") && appJs.includes("if (action === 'cancel-note-delete') { cancelDeleteEditorNote(); return; }")
  && appJs.includes("if (state.modal && state.modal.type === 'confirmDeleteNote') { cancelDeleteEditorNote(); return; }")
  && appJs.includes('focusEditorAfterNoteDialog(area);') && appJs.includes('deleteEditorNote(hit, parsed, area);')
  && appJs.includes('if (Date.now() < editorNoteClickGuardUntil && ev.detail !== 0) {') && appJs.includes('var noteGuarded = target && target.closest ? target.closest(\'#editorArea, .modal-overlay, .editor-note-mark\') : null;')
  && appJs.includes('function restoreDeleteNoteDialogFocus() {') && appJs.includes('if (fired) restoreDeleteNoteDialogFocus();')
  && appJs.includes("if (state.modal && state.modal.type === 'confirmDeleteNote') editorNoteClickGuardUntil = 0;")
  && appJs.split('if (fired) restoreDeleteNoteDialogFocus();').length === 3
  && appJs.includes("if (activateEditorNoteAt(false, ev.clientX, ev.clientY)) { ev.preventDefault(); return; }")
  && appJs.includes("editorNotePress.area.classList.remove('is-note-pressing')")
  && appJs.includes("target.classList.add('is-note-pressing')")
  && appJs.includes("document.addEventListener('selectstart', function (ev) {")
  && appJs.includes("if (editorNotePress && ev.target && (ev.target.id === 'editorArea' || (ev.target.closest && ev.target.closest('.editor-note-mark')))) ev.preventDefault();")
  && styleText.includes('.editor-area.is-note-pressing { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }'),
  'R362 only a press that hits the rendered note marker pauses native selection and suppresses selectstart; holding opens a plain delete confirmation without touching the chapter, cancel/backdrop/history leave it untouched and return to the editor, and only explicit delete removes the note');
  ok(styleText.includes('.sheet.menu-page .menu-page-head { align-items: center; padding: 2px 0 10px 4px; gap: 8px; }')
    && styleText.includes('.sheet.menu-page .menu-page-head-text { padding-top: 0; }')
    && styleText.includes('.sheet.menu-page .offline-addr { margin: 0 0 6px; padding: 0 4px; }')
    && styleText.includes('margin: 0; padding: 0 8px 0 0; border: none; border-radius: 0;')
    && styleText.includes('height: 44px; margin: -4px 0 0; padding: 0;\n  box-shadow: inset 0 -1px 0 var(--line);')
    && styleText.includes('.sheet.menu-page .sheet-addr-row { gap: 12px; margin-top: -4px; }')
    && styleText.includes('.sheet.menu-page .sheet-addr-row .input {\n  flex: 1 1 auto; width: auto; min-width: 0; margin: 0;\n}')
    && !styleText.includes('.sheet-action-row .sheet-addr-submit {\n  margin-right: auto;')
    && !styleText.includes('.sheet-back-btn') && !appJs.includes('sheet-backup-back')
    && appJs.includes('var noteConfirmPopped = !!(state.modal && state.modal.type === \'confirmDeleteNote\');')
    && appJs.split('if (noteConfirmPopped && state.view === \'editor\' && !state.modal && !state.sheetOpen) focusEditorAfterNoteDialog(document.getElementById(\'editorArea\'));').length === 3,
    'R363 connection and sync share the same four-pixel left baseline for title, status, address, fold control, input and links; backup no longer renders or routes a back arrow, and closing the note confirmation by history restores editor focus');
  ok(appJs.includes('var editorNotePaintCache = { paint: null, text: null, sig: \'\', hasMarks: false };')
    && appJs.includes('function editorNotePaintRanges(value)')
    && appJs.includes('if (!valid[Number(match[1])]) continue;')
    && appJs.includes('ranges.push({ start: note.rawStart, end: note.rawStart + 3 + String(note.number).length });')
    && appJs.includes('function syncEditorNotePaint()') && appJs.includes('function syncEditorNotePaintScroll()')
    && appJs.includes('id="editorNoteLayer" class="editor-note-layer" aria-hidden="true"')
    && appJs.includes('id="editorNotePaint" class="editor-note-paint"')
    && appJs.includes("paint.style.whiteSpace = 'pre-wrap'; paint.style.overflow = 'visible'; paint.style.height = 'auto';")
    && appJs.includes("paint.style.color = 'var(--editor-ink)';")
    && appJs.includes("paint.style.transform = 'translate3d(' + (-area.scrollLeft) + 'px,' + (-area.scrollTop) + 'px,0)';")
    && appJs.includes("mark.className = 'editor-note-mark';") && appJs.includes('paint.appendChild(document.createTextNode(')
    && appJs.includes('syncEditorColophon();\n      syncEditorNotePaint();\n      syncEditorTopReturnUi();\n      syncEditorCaret(reset);')
    && appJs.includes('syncEditorNotePaintScroll();\n      syncEditorColophonScroll();\n      syncEditorFocusShadeScroll();\n      syncEditorTopReturnUi();\n      syncEditorCaretOnScroll();')
    && !appJs.includes('contenteditable')
    && styleText.includes('--note-mark: #9f4a3a;') && styleText.includes('--note-mark: #e3a397;')
    && styleText.includes('.editor-note-layer {') && styleText.includes('pointer-events: none; user-select: none; -webkit-user-select: none;')
    && styleText.includes('.editor-note-mark {\n  color: var(--note-mark); position: relative; pointer-events: auto; cursor: pointer;')
    && styleText.includes('.editor-sheet.is-note-painted .editor-area { -webkit-text-fill-color: transparent; }')
    && styleText.includes('html.is-composing .editor-sheet.is-note-painted .editor-area { -webkit-text-fill-color: var(--editor-ink); }')
    && styleText.includes('html.is-composing .editor-note-layer { visibility: hidden; }'),
    'R366 valid [注N] refs and definitions use a theme-aware distinct color while the caption keeps a pure-text textarea, matching text metrics, caret stacking, scrolling, resize and native IME visibility; ordinary chapters stay on native text');
}
 ok(mainActivityText.includes('public void pickAutoBackup()') && mainActivityText.includes('Intent.ACTION_OPEN_DOCUMENT') && mainActivityText.includes('REQUEST_PICK_BACKUP')
  && mainActivityText.includes('protected void onActivityResult(int requestCode, int resultCode, Intent data)') && mainActivityText.includes('readUtf8Limited(in)')
  && mainActivityText.includes('window.__nwAutoBackupPicked') && mainActivityText.includes('AUTO_BACKUP_MAX_BYTES = 64 * 1024 * 1024'),
  'R317 Android opens the system document picker, reads a bounded UTF-8 JSON backup and returns it to the page');
ok(loaderJs.includes('nwOfflineFonts') && loaderJs.includes('data:font/woff2;base64,') && loaderJs.includes("OFFLINE_FONT_FAMILIES = ['NW FangSong', 'NW Kai', 'NW ShuSong']") && loaderJs.includes('return { family: family, data: font.data, node: null };') && loaderJs.includes("document.querySelectorAll('script[data-nw-offline-font]')") && loaderJs.includes('ensureFont: ensureFont') && loaderJs.includes('ensureFonts: ensureFonts') && appJs.includes("window.__NW_OFFLINE__.ensureFont(face.family)") && appJs.includes("if (face.id !== EDITOR_FONT_DEFAULT") && appJs.includes('seed.fonts = fontMeta;') && loaderJs.includes("if (font.node) font.node.textContent = '';") && appJs.includes("fontNode.type = 'application/octet-stream';") && appJs.includes('offlineFontAssets()') && appJs.includes('function offlineFontAssets()'),
  'R340 offline HTML keeps all three fonts in inert raw blocks with metadata only in seed; the default system face parses none, a chosen bundled face injects its one @font-face, and legacy inline seed.fonts data stays readable');

ok(appJs.includes('if (persistTimer) clearTimeout(persistTimer);') && appJs.includes('var pending = hasPendingChanges();') && appJs.includes('var s = computeStatus(pending);') && appJs.includes('updateEditorIndicators(pending);') && appJs.includes('var caretScrollCache = null;') && appJs.includes('function syncEditorCaretOnScroll()') && appJs.includes("if (ev.target && ev.target.id === 'editorArea') {\n      if (Date.now() < editorTopSettleUntil && state.view === 'editor') {\n        var pinned = document.getElementById('editorArea');\n        if (pinned && Number(pinned.scrollTop) > 0) pinned.scrollTop = 0;\n      }\n      syncEditorNotePaintScroll();\n      syncEditorColophonScroll();\n      syncEditorFocusShadeScroll();\n      syncEditorTopReturnUi();\n      syncEditorCaretOnScroll();\n    }") && appJs.includes('cache.x -= dx;') && appJs.includes('cache.y -= dy;') && appJs.includes('caretScrollCache = null;\n    queueEditorCaret(false);'),
  'R340 continuous typing trails one 350ms local save, top status scans drafts once and only writes changed DOM text, and scrolling translates a cached caret point (still invalidated by typing, selection, font and viewport changes)');

// --- R341: million-character books keep startup, totals, and local saves proportional to one pass
ok(appJs.includes("var STORAGE_CANON_KEY = 'nw-mobile-v1-canon';") && appJs.includes("var STORAGE_META_KEY = 'nw-mobile-state-meta-v1';")
  && appJs.includes('function isLocallyCanonical(saved)') && appJs.includes('return window.localStorage.getItem(STORAGE_CANON_KEY) === \'v1:\' + (Number(saved.savedAt) || 0);')
  && appJs.includes('var skipBootPersist = !!(saved && saved.session && !autoBackupRestored && isLocallyCanonical(saved));')
  && appJs.includes("lastPersistedFingerprint = '{' + lastLoadedLocalRaw.slice(fpStart);") && appJs.includes('lastLoadedLocalRaw = \'\';')
  && appJs.includes('if (saved && state.session && !skipBootPersist) persistNow();') && appJs.includes('window.localStorage.setItem(STORAGE_CANON_KEY, \'v1:\' + savedAt);')
  && appJs.includes('window.localStorage.removeItem(STORAGE_CANON_KEY); window.localStorage.removeItem(STORAGE_META_KEY);')
  && !appJs.includes('state.syncing = false;\n        try { persistNow(); }'),
  'R341 canonical snapshots skip redundant warm-boot rewriting; their stable fingerprint is rebuilt from the stored envelope, and offline sync failures do not rescan a million-character book');
ok(loaderJs.includes("var STATE_META_KEY = 'nw-mobile-state-meta-v1';") && loaderJs.includes("var CANON_KEY = 'nw-mobile-v1-canon';")
  && loaderJs.includes('compact.v === 1 && compact.savedAt === rawSavedAt && compact.chars === existingRaw.length') && loaderJs.includes('existingDeviceId = compact.deviceId; existingSecret = compact.secret; hasUnsynced = !!compact.unsynced;')
  && /if \(!existingState \|\| !existingState\.session\)/.test(loaderJs) && loaderJs.includes('window.localStorage.removeItem(CANON_KEY); window.localStorage.removeItem(STATE_META_KEY);')
  && loaderJs.includes('v: 1, savedAt: Number(seedStoredState.savedAt) || 0, chars: seedRaw.length,'),
  'R341 offline loader trusts compact metadata only when savedAt and raw length match, falls back to full parsing otherwise, and leaves newly seeded snapshots for one canonical migration pass');
ok(appJs.includes('function renderBookChapterRow(book, ch, words, currentText)') && appJs.includes('chapterRowsHtml += renderBookChapterRow(book, countedChapter, countedWords, countedText);')
  && appJs.includes('summaries.push({ chapters: summaryBook.chapters.length, words: summaryWords, lastText: summaryText });')
  && appJs.includes('var stats = summaries[b];') && appJs.includes('function excerptOf('),
  'R341 shelf totals and book chapter rows reuse a single visible-text scan per chapter while preserving excerpts, draft priority and word counts');

// --- R342: shelf/book headers stay put while only the list itself scrolls, with no visible scrollbar
ok(styleText.includes('.shell.is-list { height: var(--app-h, 100dvh); min-height: 0; overflow: hidden; }')
  && styleText.includes('.shell.is-list .main { flex: 1; min-height: 0; display: flex; flex-direction: column; overflow: hidden; }')
  && styleText.includes('.shell.is-list .shelf-view,\n.shell.is-list .book-view { flex: 1; min-height: 0; display: flex; flex-direction: column; }')
  && styleText.includes('.shell.is-list .hero,\n.shell.is-list .book-hero,\n.shell.is-list .chapter-head { flex: none; }')
  && styleText.includes('flex: 1; min-height: 0; overflow-y: auto; overflow-x: hidden;\n  overscroll-behavior: contain; -webkit-overflow-scrolling: touch;\n  scrollbar-width: none; -ms-overflow-style: none;')
  && styleText.includes('.shell.is-list .book-list::-webkit-scrollbar,\n.shell.is-list .chapter-list::-webkit-scrollbar { width: 0; height: 0; display: none; }'),
  'R342 shelf and chapter lists are the only scrollable regions in list views; headers stay fixed, overscroll is contained and WebKit/Firefox scrollbars are hidden');
ok(appJs.includes('function resetViewScroll() {') && appJs.includes("var list = document.querySelector('.book-list, .chapter-list');")
  && appJs.includes('if (list) list.scrollTop = 0;') && appJs.includes("var isList = state.view === 'shelf' || state.view === 'book';")
  && appJs.includes("(isList ? ' is-list' : '')") && appJs.includes("oldListKind = oldList.classList.contains('book-list') ? 'book-list' : 'chapter-list';")
  && appJs.includes("var oldBookTitle = app.querySelector('#bookTitleInput');") && appJs.includes('nextList.scrollTop = oldListTop;')
  && appJs.includes("if (oldListKind === 'chapter-list') {") && appJs.includes('resetViewScroll();')
  && appJs.split('window.scrollTo(0, 0)').length === 2,
  'R342 view navigation resets the active list to the top and same-view sync or organize rerenders preserve list scroll only for the same book; the editor path is untouched');

ok(styleText.includes('.modal-overlay, .sheet-overlay {\n  top: var(--app-top, 0px); bottom: auto;\n  height: var(--app-h, 100dvh);')
  && styleText.includes('transition: height 0.24s cubic-bezier(0.4, 0, 0.2, 1), top 0.24s cubic-bezier(0.4, 0, 0.2, 1);')
  && styleText.includes('.sheet.menu-page, .organize-card { transition: max-height 0.24s cubic-bezier(0.4, 0, 0.2, 1); }')
  && styleText.includes('@media (prefers-reduced-motion: reduce) {') && styleText.includes('transition-duration: 0.001ms !important'),
  'R343 modal and sheet overlays follow the software-keyboard viewport height with a 240ms eased transition, tall input cards ease their max-height too, and reduced-motion users keep an immediate transition');

// --- R318: system-only fonts, shared form typography, two-line chapter title, no explanatory copy
ok(embeddedFontFaces.every(([family]) => appJs.includes(family)) && !appJs.includes('NW WenKai') && !appJs.includes('@font-face')
  && !styleText.includes('@font-face') && fontsCssFamilies.length === 3 && appJs.includes('"PingFang SC"') && appJs.includes('"Songti SC"') && appJs.includes('"FangSong"') && appJs.includes('"KaiTi"')
  && appJs.includes('"Source Han Serif SC"') && appJs.includes('sans-serif') && appJs.includes('serif'),
  'R327 three bundled Fandol faces are selected by app font stacks while every stack still falls back to installed system fonts; only the font stylesheet owns @font-face rules');
ok(appJs.includes('function fontPickerItemsHtml()') && appJs.includes("'<span class=\"font-picker-name\">' + esc(face.label) + '</span>'")
  && !appJs.includes('font-picker-sample') && !appJs.includes('文字春水') && !appJs.includes('placeholder=') && !appJs.includes('输入字词查找') && !appJs.includes('organize-hint'),
  'R318 the font picker shows names only and all input hints plus explanatory copy have been removed from the phone UI');
ok(styleText.includes('--ui-button-color: var(--ink)') && styleText.includes('--ui-label-color: var(--muted)') && styleText.includes('--ui-field-size: 16px')
  && styleText.includes('.editor-font-btn {') && styleText.includes('.sheet.menu-page .sheet-action-row .menu-action {')
  && styleText.includes('.flat-field-label,') && styleText.includes('.sheet-field-label,') && styleText.includes('.organize-input,')
  && appJs.includes('class="sheet-field-label" for="offlineAddrInput"') && appJs.includes('<div class="sheet-action-row sheet-addr-row">')
  && styleText.includes('.sheet.menu-page .sheet-backup-restore .menu-action {')
  && !styleText.includes('.backup-page .sheet-backup-restore .sheet-restore-btn {')
  && appJs.includes('class="menu-action sheet-restore-btn" data-action="import-auto-backup"><span>从备份文件恢复</span><span class="sheet-restore-arrow" aria-hidden="true">\' + ICON.chevron + \'</span></button>'),
  'R318 shared button and field type scales remain in place while connect stays primary and backup restore follows the same quiet menu scale in its rounded detail pane');
ok(appJs.includes('<textarea id="editorTitle" class="editor-title-input" rows="1" maxlength="200"') && appJs.includes('function fitEditorTitle()')
  && appJs.includes('title.style.overflowY = \'auto\'') && appJs.includes('title.style.fontSize = px + \'px\'') && appJs.includes('function onTitleInput(input)')
  && appJs.includes("String(input.value == null ? '' : input.value).replace(/[\\r\\n]+/g, ' ')") && appJs.includes('fitEditorTitle();') && styleText.includes('line-height: 1.3;') && styleText.includes('min-height: 36px;'),
  'R318 long chapter names shrink into at most two lines inside a textarea title and never overlap the right-hand editor tools');

const b4 = 'mbook_r310';
const c4a = 'mchap_r310_a';
const c4b = 'mchap_r310_b';
const c4c = 'mchap_r310_c';
res = await signed({ lastRev: rev, ops: [
  { opId: 'r310_op1', type: 'createBook', bookId: b4, title: '整理测试书', author: '作者' },
  { opId: 'r310_op2', type: 'createChapter', bookId: b4, bookTitle: '整理测试书', chapterId: c4a, title: '甲章', content: '甲' },
  { opId: 'r310_op3', type: 'createChapter', bookId: b4, bookTitle: '整理测试书', chapterId: c4b, title: '乙章', content: '乙' },
  { opId: 'r310_op4', type: 'createChapter', bookId: b4, bookTitle: '整理测试书', chapterId: c4c, title: '丙章', content: '丙' },
] });
ok(res.json.results.every((x) => x.status === 'applied'), 'R310 reorder fixture: book with three chapters is created');
rev = res.json.rev;
res = await signed({ lastRev: rev, ops: [{ opId: 'r310_op5', type: 'reorderChapters', bookId: b4, chapterIds: [c4b, c4a, c4c] }] });
book = res.json.library.books.find((b) => b.id === b4);
ok(res.json.results[0].status === 'applied' && book.chapters.map((c) => c.id).join(',') === [c4b, c4a, c4c].join(',')
  && book.chapters.map((c) => c.order).join(',') === '0,1,2', 'R310 mobile chapter order updates through the signed sync mirror');
rev = res.json.rev;
res = await signed({ lastRev: rev, ops: [{ opId: 'r310_op6', type: 'reorderChapters', bookId: b4, chapterIds: [c4b, c4a] }] });
ok(res.json.results[0].status === 'error' && res.json.results[0].code === 'order-stale',
  'R310 partial or stale chapter id order is rejected as order-stale');
res = await signed({ lastRev: '', ops: [] });
book = res.json.library.books.find((b) => b.id === b4);
ok(book.chapters.map((c) => c.id).join(',') === [c4b, c4a, c4c].join(','),
  'R310 rejected reorder leaves the book order untouched');

// --- R317 whole-library backup restore
res = await signed({ lastRev: '', ops: [{ opId: 'r317_bad', type: 'restoreBackup', library: { books: 'not-an-array' } }] });
ok(res.json.results[0].status === 'error' && res.json.results[0].code === 'bad-backup',
  'R317 a malformed backup library is rejected without touching the desktop mirror');
res = await signed({ lastRev: '', ops: [] });
const backupLibrary = JSON.parse(JSON.stringify(res.json.library));
const restoreBook = backupLibrary.books.find((b) => b.id === b4);
const oldById = Object.fromEntries(restoreBook.chapters.map((c) => [c.id, c]));
restoreBook.title = '备份恢复后的书';
restoreBook.chapters = [c4c, c4b, c4a].map((id, index) => ({ ...oldById[id], order: index }));
backupLibrary.books.push({
  id: 'mbook_r317', title: '只存在备份里的书', author: '备份作者', updatedAt: Date.now(), deleted: false,
  chapters: [{ id: 'mchap_r317', title: '备份第一章', content: '这是备份里带来的正文。', order: 0, finalVersionId: null }],
});
rev = res.json.rev;
res = await signed({ lastRev: rev, ops: [{ opId: 'r317_op1', type: 'restoreBackup', library: backupLibrary }] });
let restoredBook = res.json.library.books.find((b) => b.id === b4);
let backupOnlyBook = res.json.library.books.find((b) => b.id === 'mbook_r317');
ok(res.json.results[0].status === 'applied' && restoredBook.title === '备份恢复后的书'
  && restoredBook.chapters.map((c) => c.id).join(',') === [c4c, c4b, c4a].join(',')
  && backupOnlyBook && backupOnlyBook.chapters[0].content === '这是备份里带来的正文。',
  'R317 a signed restoreBackup operation replaces the whole library with titles, chapter order and books from the chosen backup');
rev = res.json.rev;
const restoredRev = rev;
res = await signed({ lastRev: '', ops: [{ opId: 'r317_op1', type: 'restoreBackup', library: backupLibrary }] });
ok(res.json.results[0].status === 'same' && res.json.rev === restoredRev,
  'R317 retrying the same restore operation is idempotent');
res = await signed({ lastRev: '', ops: [] });
restoredBook = res.json.library.books.find((b) => b.id === b4);
ok(restoredBook && restoredBook.title === '备份恢复后的书' && restoredBook.chapters[0].id === c4c,
  'R317 a later pull from another device sees the restored library');

// --- R393 author/completion-date metadata travels through the signed mobile library mirror
book = restoredBook;
rev = res.json.rev;
const r393BeforeAuthor = Number(book.updatedAt) || 0;
rev = res.json.rev;
res = await signed({ lastRev: rev, ops: [{ opId: 'r393_author1', type: 'setBookAuthor', bookId: b4, author: '新作者' }] });
book = res.json.library.books.find((b) => b.id === b4);
ok(res.json.results[0].status === 'applied' && book.author === '新作者' && Number(book.updatedAt) > r393BeforeAuthor,
  'R393 setBookAuthor updates the mobile library author and advances the book edit time for desktop pull');
rev = res.json.rev;
const r393AuthorRev = rev;
res = await signed({ lastRev: rev, ops: [{ opId: 'r393_author2', type: 'setBookAuthor', bookId: b4, author: '新作者' }] });
ok(res.json.results[0].status === 'same' && res.json.rev === r393AuthorRev,
  'R393 retrying the same author leaves the revision unchanged');
res = await signed({ lastRev: rev, ops: [{ opId: 'r393_author3', type: 'setBookAuthor', bookId: b4, author: '' }] });
book = res.json.library.books.find((b) => b.id === b4);
ok(res.json.results[0].status === 'applied' && book.author === '' && Object.prototype.hasOwnProperty.call(book, 'author'),
  'R393 clearing a book signature persists as an explicit empty author rather than falling back to an old value');
rev = res.json.rev;
res = await signed({ lastRev: rev, ops: [{ opId: 'r393_colophon1', type: 'setBookColophon', bookId: b4, date: '2026-12-30' }] });
book = res.json.library.books.find((b) => b.id === b4);
const r393DateAt = Number(book.updatedAt) || 0;
ok(res.json.results[0].status === 'applied' && book.colophon && book.colophon.date === '2026-12-30' && r393DateAt > r393BeforeAuthor,
  'R393 setBookColophon stores the completion date as optional book metadata and advances the book edit time');
rev = res.json.rev;
const r393DateRev = rev;
res = await signed({ lastRev: rev, ops: [{ opId: 'r393_colophon2', type: 'setBookColophon', bookId: b4, date: '2026-12-30' }] });
ok(res.json.results[0].status === 'same' && res.json.rev === r393DateRev,
  'R393 the same completion date is idempotent and does not churn the library revision');
res = await signed({ lastRev: '', ops: [{ opId: 'r393_colophon3', type: 'setBookColophon', bookId: b4, date: '2026-02-30' }] });
book = res.json.library.books.find((b) => b.id === b4);
ok(res.json.results[0].status === 'error' && res.json.results[0].code === 'bad-date' && book.colophon.date === '2026-12-30',
  'R393 a nonexistent calendar date is rejected without replacing the saved date');
res = await signed({ lastRev: '', ops: [{ opId: 'r393_colophon4', type: 'setBookColophon', bookId: b4, date: '' }] });
book = res.json.library.books.find((b) => b.id === b4);
ok(res.json.results[0].status === 'applied' && !Object.prototype.hasOwnProperty.call(book, 'colophon'),
  'R393 clearing the completion date removes the metadata and keeps the chapters intact');
rev = res.json.rev;
res = await signed({ lastRev: rev, ops: [{ opId: 'r393_colophon5', type: 'setBookColophon', bookId: b4, date: '  ' }] });
ok(res.json.results[0].status === 'same' && res.json.rev === rev,
  'R393 clearing an already absent date is a no-op');
res = await signed({ lastRev: '', ops: [{ opId: 'r393_missing1', type: 'setBookAuthor', bookId: 'mbook_r393_missing', author: '某人' }, { opId: 'r393_missing2', type: 'setBookColophon', bookId: 'mbook_r393_missing', date: '2026-12-30' }] });
ok(res.json.results.every((x) => x.status === 'error' && x.code === 'book-missing'),
  'R393 author and colophon operations cannot attach metadata to a missing book');

// --- R393–R395 global cached author, optional Chinese colophon, exports and return-to-top guards
const r395SaveAuthor = appJs.slice(appJs.indexOf('function saveGlobalAuthor('), appJs.indexOf('function setBookColophonToday('));
const r395CreateBook = appJs.slice(appJs.indexOf('function createBook(title)'), appJs.indexOf('function cnChapterNumber('));
const r395AuthorModal = appJs.slice(appJs.indexOf("if (modal.type === 'bookAuthor')"), appJs.indexOf("if (modal.type === 'confirmColophonClear')"));
const r393WriteColophon = appJs.slice(appJs.indexOf('function setBookColophonToday('), appJs.indexOf('// R313：书名直接就是输入框'));
ok(appJs.includes("var DEFAULT_AUTHOR_KEY = 'nw-mobile-default-author';")
  && appJs.includes("var globalAuthorName = '';") && appJs.includes('var globalAuthorSaved = false;')
  && appJs.includes('globalAuthorSaved = savedAuthorRaw !== null;')
  && appJs.includes("globalAuthorName = savedAuthorRaw !== null ? cleanAuthorName(savedAuthorRaw) : '';")
  && appJs.includes('if (globalAuthorSaved || globalAuthorName) return globalAuthorName;')
  && appJs.includes('return cleanAuthorName(book && book.author);')
  && r395SaveAuthor.includes('globalAuthorName = author;') && r395SaveAuthor.includes('globalAuthorSaved = true;')
  && r395SaveAuthor.includes('window.localStorage.setItem(DEFAULT_AUTHOR_KEY, author);')
  && r395SaveAuthor.includes('if (!book || book.deleted) continue;')
  && r395SaveAuthor.includes('if (cleanAuthorName(book.author) === author) continue;')
  && r395SaveAuthor.includes('book.author = author;') && r395SaveAuthor.includes('bumpBookMetadata(book);')
  && r395SaveAuthor.includes('queueSetBookAuthor(book, author);')
  && r395SaveAuthor.includes('if (changed) {\n      persistNow();\n      requestSyncSoon(120);')
  && !appJs.includes('function updateBookAuthor(') && !appJs.includes('storedDefaultAuthor') && !appJs.includes('rememberDefaultAuthor')
  && r395CreateBook.includes('var author = cleanAuthorName(globalAuthorName);')
  && r395CreateBook.includes("title: title, author: author, updatedAt: now")
  && r395CreateBook.includes('rememberBookOpened(bookId);')
  && appJs.includes('createBook(title);') && !appJs.includes("createBook(title, storedDefaultAuthor())")
  && appJs.includes("author: effectiveBookAuthor(book),")
  && appJs.includes("var organizeTitleText = '查找替换';")
  && r395AuthorModal.includes('value="\' + esc(globalAuthorName) + \'"') && !r395AuthorModal.includes('modal.bookId')
  && appJs.includes("if (form.id === 'bookAuthorForm')") && appJs.includes('saveGlobalAuthor(authorInput ? authorInput.value : \'\');')
  && !appJs.includes('data-action="edit-book-author"')
  && appJs.includes('if (!book || !book.colophon) return false;\n    delete book.colophon;')
  && r393WriteColophon.includes('if (colophonDateOf(book) === today) return { changed: false, date: today };')
  && r393WriteColophon.includes('queueSetBookColophon(book, today);')
  && r393WriteColophon.includes('queueSetBookColophon(book, \'\');')
  && appJs.includes('if (op && op.type === \'setBookAuthor\' && op.bookId === book.id) { op.author = author; return; }')
  && appJs.includes('if (op && op.type === \'setBookColophon\' && op.bookId === book.id) { op.date = date; return; }'),
  'R393–R395 keep one cached global author, distinguishing an explicit empty value from never set; saving writes localStorage once and propagates the name to every live book through sync ops, new books and exports inherit it, and completion date writes stay idempotent per day and removable without touching chapters');
const r393Css = [
  '/* R393：文末落款是独立只读层，不计入正文、字数与撤销；沿正文字体右对齐。 */',
  '.editor-colophon {',
  '  position: absolute; left: 0; top: 0; z-index: 1; display: block; margin: 0; padding: 0;',
  '  color: var(--editor-ink); white-space: nowrap; pointer-events: none;',
  '  -webkit-user-select: none; user-select: none; -webkit-tap-highlight-color: transparent;',
  '}',
  '.editor-colophon[hidden] { display: none; }',
  '/* R394：离开文首时，才在工具栏字数旁显示返回顶部。 */',
  '.editor-top-back {',
  '  display: inline-flex; align-items: center; min-height: 26px; margin: 0 2px 0 0; padding: 0 2px;',
  '  border: none; border-radius: 0; background: transparent; color: var(--ink-soft);',
  '  font-family: var(--sans); font-size: inherit; font-weight: 500; line-height: 1.5; letter-spacing: 0.01em;',
  '  white-space: nowrap; cursor: pointer; touch-action: manipulation; -webkit-tap-highlight-color: transparent;',
  '}',
  '.editor-top-back[hidden] { display: none; }',
  '.editor-top-back:active { opacity: 0.45; }',
  '.editor-top-back:focus-visible { outline: 2px solid var(--ink); outline-offset: -2px; }'
].join('\n');
const r393ReturnTop = appJs.slice(appJs.indexOf('function returnToEditorTop()'), appJs.indexOf('function queueEditorCaret('));
ok(styleText.includes(r393Css)
  && appJs.includes('id="editorTopBack" data-action="return-editor-top" aria-label="返回正文开头" hidden>返回顶部</button>')
  && appJs.includes('id="editorColophon" class="editor-colophon" hidden></div>')
  && r393ReturnTop.includes('if (document.activeElement === area) area.blur();')
  && r393ReturnTop.includes('editorTopSettleUntil = Date.now() + 450;')
  && r393ReturnTop.includes('area.scrollTop = 0;')
  && r393ReturnTop.includes('syncEditorColophonScroll();\n    syncEditorNotePaintScroll();')
  && r393ReturnTop.includes('queueEditorCaret(false);')
  && !/value\s*=|setSelectionRange|pendingOps|drafts|undo|wordCount/.test(r393ReturnTop)
  && appJs.includes('var away = state.view === \'editor\' && Number(area.scrollTop) > 0.5;')
  && appJs.includes('class="sheet-secondary-link sheet-author-link" data-action="open-author-settings"')
  && appJs.includes('class="sheet-author-value">\' + esc(sheetAuthor || \'未填写\')')
  && appJs.includes('data-action="set-colophon-date"') && !appJs.includes('data-action="edit-book-author"')
  && appJs.includes('class="book-colophon-clear" data-action="ask-clear-colophon"') && appJs.includes('aria-label="清除文末日期">清除</button>')
  && appJs.includes('data-action="ask-clear-colophon"') && appJs.includes('id="bookAuthorInput" name="author" maxlength="120"')
  && appJs.includes('>只清除文末的日期，不会改动正文。</p>')
  && appJs.includes('if (!button || button.hidden || button.id !== \'editorTopBack\') return;\n    returnToEditorTop();'),
  'R393–R395 render the date only in a noninteractive right-aligned layer outside the textarea, move the cached author to global ··· settings, keep only a small inline 清除 beside the date with a guarded date-only confirm, and show return-to-top only after scrolling; returning blurs active input, pins the scroll while the keyboard settles, and changes neither manuscript, selection, undo state nor word count');
const r393DocxColophon = appJs.slice(appJs.indexOf('function docxColophonParagraph('), appJs.indexOf('function docxNoteHeadingParagraph('));
const r393Txt = appJs.slice(appJs.indexOf('function buildTxtText('), appJs.indexOf('var DOCX_NS_W ='));
ok(appJs.includes('var snapshotColophon = colophonDateOf(book);\n    if (snapshotColophon) exportedSnapshot.colophon = { date: snapshotColophon };')
  && appJs.includes('if (snapshot.author) parts.push(\'作者：\' + snapshot.author);')
  && r393Txt.includes('if (txtHasBody && txtColophon) parts.push(formatColophonDate(txtColophon));')
  && r393DocxColophon.includes('<w:spacing w:before="720" w:after="0" w:line="360" w:lineRule="auto"/><w:ind w:firstLine="0"/><w:jc w:val="right"/>')
  && r393DocxColophon.includes('docxRuns(text, DOCX_RPR_BODY)')
  && appJs.includes('if (exported > 0 && docxColophon) body += docxColophonParagraph(formatColophonDate(docxColophon));')
  && appJs.includes('if (snapshot.author) parts.push(\'作者：\' + snapshot.author);')
  && appJs.includes('author: effectiveBookAuthor(book),')
  && appJs.includes('if (snapshotColophon) exportedSnapshot.colophon = { date: snapshotColophon };'),
  'R393–R395 exports read the one cached author beneath the title and the optional colophon: TXT and DOCX share formatColophonDate, writing the date in Chinese numerals at the very end after two blank lines in TXT, or as a separate regular Song 12pt right-aligned DOCX paragraph with first-line indent zero and 720 twips before');

// --- R396: one white-ink ruler for every mobile popup, menu and confirmation
const r396Css = styleText.slice(styleText.indexOf('/* R396：小窗共用一套白描标尺。'));
const r396Flat = r396Css.replace(/\s+/g, ' ');
const r396Need = [
  '/* R396：小窗共用一套白描标尺。宽窗 352px，窄窗至多 300px；边距、标题、行、元信息和图标同轴。 */',
  '.sheet-overlay, .modal-overlay, .modal-overlay.book-menu-overlay, .sheet-overlay.backup-overlay { padding: 12px; }',
  '.sheet.menu-page, .modal-card { border-radius: 18px; }',
  '.sheet.menu-page { width: min(100%, 352px); max-width: 352px; padding: 12px 12px calc(8px + env(safe-area-inset-bottom, 0px)); border-radius: 18px; background: var(--card); }',
  '.sheet.menu-page.backup-page { width: min(100%, 352px); max-width: 352px; max-height: min(82dvh, 640px); padding: 12px 12px calc(8px + env(safe-area-inset-bottom, 0px)); border-radius: 18px; background: var(--card); }',
  '.modal-card.book-menu-card.flat-dialog-card, .modal-card.book-menu-card[aria-labelledby="bookMenuTitle"] { width: min(100%, 300px); max-width: 300px; padding: 12px 12px 8px; border-radius: 18px; }',
  '.modal-card.book-menu-card.flat-dialog-card.organize-card { width: min(100%, 352px); max-width: 352px; padding: 12px 12px 8px; }',
  '.modal-card.book-menu-card.flat-dialog-card.organize-confirm-card { width: min(100%, 300px); max-width: 300px; padding: 12px 12px 8px; }',
  '.modal-card.flat-dialog-card.font-picker-card { width: min(100%, 300px); max-width: 300px; padding: 12px 12px 8px; border-radius: 18px; }',
  '.modal-card.versions-card { width: min(100%, 352px); max-width: 352px; border-radius: 18px; background: var(--card); box-shadow: none; }',
  '.sheet.menu-page .menu-page-title, .sheet.menu-page.backup-page .menu-page-title { color: var(--ink); font-family: var(--sans); font-size: 17px; font-weight: 600; line-height: 36px; letter-spacing: 0.01em; }',
  '.modal-card .flat-dialog-title { color: var(--ink); font-family: var(--sans); font-size: 17px; font-weight: 600; line-height: 36px; letter-spacing: 0.01em; }',
  '.modal-card .book-menu-title { color: var(--ink); font-family: var(--sans); font-size: 17px; font-weight: 600; line-height: 36px; letter-spacing: 0.01em; }',
  '.modal-card .versions-title { padding-top: 4px; color: var(--ink); font-family: var(--sans); font-size: 17px; font-weight: 600; line-height: 36px; letter-spacing: 0.01em; }',
  '.modal-card .versions-empty-title { margin: 0 0 8px; color: var(--ink); font-family: var(--sans); font-size: 17px; font-weight: 600; line-height: 36px; letter-spacing: 0.01em; }',
  '.modal-card .flat-text-btn { min-width: 44px; min-height: 44px; padding: 0 12px; font-family: var(--sans); font-size: 13px; font-weight: 500; line-height: 1; letter-spacing: 0.03em; }',
  '.modal-card .flat-text-btn.is-primary { font-weight: 500; }',
  '.modal-card .flat-text-btn.is-danger { color: var(--danger-ink); }',
  '.modal-card .delete-confirm-btn { color: var(--danger-ink); font-weight: 500; }',
  '.modal-card .organize-replace-btn { color: var(--ink); font-weight: 500; }',
  '.modal-card.flat-dialog-card .flat-option .export-option-name { color: var(--ink); font-family: var(--sans); font-size: 16px; font-weight: 500; line-height: 1.4; letter-spacing: 0.01em; }',
  '.modal-card.flat-dialog-card .flat-option .export-option-note { color: var(--muted); font-family: var(--sans); font-size: 12px; font-weight: 400; line-height: 1.4; letter-spacing: 0.01em; }',
  '.modal-card .font-picker-item.is-current .font-picker-name { font-weight: 500; }',
  '.modal-card .font-picker-check { flex: none; position: static; display: grid; place-items: center; width: 18px; height: 18px; margin-right: 1px; color: var(--ink); font-size: inherit; }',
  '.modal-card .organize-input { height: 46px; color: var(--ink); font-family: var(--sans); font-size: 16px; font-weight: 500; line-height: 1.5; letter-spacing: 0.01em; }',
  '.modal-card .organize-group.is-open .organize-group-name { font-weight: 600; }',
  '.sheet.menu-page .sheet-secondary-arrow { flex: none; display: grid; place-items: center; width: 18px; height: 18px; margin-right: 1px; padding: 0; color: var(--ink); font-size: inherit; line-height: 1; }',
  '.sheet-restore-arrow { flex: none; display: grid; place-items: center; width: 18px; height: 18px; margin-right: 1px; padding: 0; color: var(--ink); font-size: inherit; font-weight: 400; line-height: 1; }',
  '.sheet-backup-head .sheet-backup-label { color: var(--muted); font-family: var(--sans); font-size: 12px; font-weight: 500; line-height: 1.6; letter-spacing: 0.01em; }',
  '.sheet.menu-page.backup-page .sheet-backup-state { flex: none; display: inline-flex; align-items: center; justify-content: center; min-width: 44px; min-height: 44px; margin: 0; padding: 0; color: var(--ink); font-family: var(--sans); font-size: 13px; font-weight: 500; line-height: 1; letter-spacing: 0.01em; }',
  '.sheet.menu-page.backup-page .sheet-backup-restore .menu-action { gap: 8px; min-height: 64px; padding: 8px 8px 0; color: var(--ink); font-family: var(--sans); font-size: 16px; font-weight: 500; line-height: 1.5; letter-spacing: 0.01em; }',
  '.sheet.menu-page .addr-del { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 44px; height: 44px; margin: 0; padding: 0; color: var(--ink); }',
  '.sheet.menu-page .sheet-addr-row .sheet-addr-submit { flex: none; justify-content: center; width: 44px; min-width: 44px; height: 44px; min-height: 44px; margin: 0 -12px 0 0; padding: 0; color: var(--ink); line-height: 1; }',
  '.modal-card .versions-head .versions-back { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 44px; height: 44px; margin: 0 0 0 -12px; padding: 0; border: none; border-radius: 0; background: transparent; color: var(--ink); opacity: 1; }',
  '.modal-card .versions-item-arrow { flex: none; position: static; left: auto; display: grid; place-items: center; width: 18px; height: 18px; margin-right: 1px; color: var(--ink); }',
  '.modal-card .version-tag { margin-left: 7px; padding: 0 5px; border-radius: 0; color: var(--ink-soft); font-family: var(--sans); font-size: 11px; font-weight: 500; line-height: 1.65; letter-spacing: 0.02em; vertical-align: 1px; }',
  '.modal-card .version-tag.is-print { background: var(--ink); color: var(--on-accent); font-weight: 600; }',
  '.modal-card .versions-foot .versions-pin-btn, .modal-card .versions-foot .versions-delete-btn { min-height: 44px; margin: 0; padding: 0 12px; font-family: var(--sans); font-size: 13px; font-weight: 500; line-height: 1; letter-spacing: 0.03em; }',
  '.modal-card .versions-foot .versions-delete-btn { color: var(--danger-ink); }',
  '.modal-card .book-colophon-clear { flex: none; display: inline-flex; align-items: center; justify-content: flex-end; min-width: 44px; margin: 0; padding: 0 8px 0 0; border: none; border-radius: 10px; background: transparent; color: var(--muted); font-family: var(--sans); font-size: 11.5px; font-weight: 400; line-height: 1.5; letter-spacing: 0.02em; }',
  '.modal-card .delete-dialog-desc { margin-top: 8px; padding-right: 8px; color: var(--muted); font-size: 12px; line-height: 1.8; }',
  '.modal-card.flat-dialog-card .export-options { gap: 2px; margin: 2px 0 14px; }',
  '.modal-card.flat-dialog-card .flat-option { gap: 3px; min-height: 60px; padding: 9px 8px; border-radius: 10px; }',
  '.font-picker-check .icon { display: block; width: 18px; height: 18px; }',
  '.organize-group-chevron .icon { display: block; width: 18px; height: 18px; }',
  '.sheet-secondary-arrow .icon { display: block; width: 18px; height: 18px; }',
  '.addr-del .icon { display: block; width: 18px; height: 18px; }',
  '.sheet-addr-submit .icon { display: block; width: 18px; height: 18px; }',
  '.sheet-restore-arrow .icon { display: block; width: 18px; height: 18px; }',
  '.versions-back .icon { display: block; width: 18px; height: 18px; }',
  '.versions-item-arrow .icon { display: block; width: 18px; height: 18px; }'
];// end R396 expectations
const r396Missing = r396Need.filter((s) => !r396Flat.includes(s));
ok(r396Flat.length > 4000 && r396Missing.length === 0,
  'R396 gives every popup a shared width, inset, radius and card colour; unifies title/body/label/action hierarchy and makes close, back, check, chevron and address icons 18px ink line art' + (r396Missing.length ? ' — missing: ' + r396Missing[0] : ''));
const r396SvgMarkup = [
  "'<span class=\"font-picker-check\" aria-hidden=\"true\">' + ICON.check + '</span>'",
  "<span class=\"sheet-restore-arrow\" aria-hidden=\"true\">' + ICON.chevron",
  "<span class=\"sheet-secondary-arrow\" aria-hidden=\"true\">' + ICON.chevron + '</span>'"
];
const r396GlyphsGone = [
  /class="font-picker-check"[^>]*>✓/, /class="sheet-restore-arrow"[^>]*>[›»]/, /class="sheet-secondary-arrow"[^>]*>[›»]/, /class="addr-del"[^>]*>×<\/button>/
];
ok(appJs.includes('M5 12.5l4.2 4.2L19 7') && r396SvgMarkup.every((s) => appJs.includes(s))
  && /class="addr-del" data-action="offline-remove-addr"[^\n]*ICON\.close/.test(appJs)
  && r396GlyphsGone.every((re) => !re.test(appJs)),
  'R396 draws font selection, secondary navigation, backup restore and address deletion with the same SVG line icons instead of mixed text glyphs');

// --- R397: reject stale desktop metadata writes without discarding phone edits
// --- R399: extend the find/replace underlines to the close control outer edge
const r399Css = styleText.slice(styleText.indexOf('/* R399：查找替换的两行输入向右伸至关闭叉触控区外缘；左侧仍与标题同轴，底线随栏延伸。 */'), styleText.indexOf('/* R401：'));
const r399Flat = r399Css.replace(/\s+/g, ' ');
const r399CssRule = '.modal-card .organize-fields { width: calc(100% + 4px); max-width: none; }';
ok(r399Css.length > 80 && r399Css.length < 260 && r399Flat.includes(r399CssRule) && !styleText.includes('.modal-card .organize-fields { width: 240px'),
  'R399 extends only the find/replace fields container from the card content inset to the close control outer edge, keeping the shared flat inputs and labels inside it' + (!r399Css.includes(r399CssRule) ? ' — missing extended rule' : ''));

// --- R401: focus paragraph shading, breathing caret and compact right-hand controls
const styleFlat = styleText.replace(/\s+/g, ' ');
const r401CssNeed = [
  '.editor-caret.is-visible.is-blink { animation: nwCaretBreathe 1.7s ease-in-out infinite; }',
  '@keyframes nwCaretBreathe { 0%, 100% { opacity: 1; } 50% { opacity: 0.22; } }',
  '@media (prefers-reduced-motion: reduce) { .editor-caret.is-visible.is-blink { animation: none; opacity: 1; } }',
  '.editor-focus-shade { position: absolute; left: 0; top: 0; display: none; z-index: 1; overflow: hidden; pointer-events: none; user-select: none; -webkit-user-select: none; }',
  '.editor-focus-mask { position: absolute; left: 0; right: 0; background: var(--editor-bg); opacity: 0.56; pointer-events: none; }',
  'html.is-composing .editor-focus-shade { display: none !important; }',
  '.sheet.menu-page .sheet-secondary-link { padding-right: 22px; }',
  '.sheet.menu-page .addr-item { margin-right: 0; }',
  '.sheet.menu-page .addr-pick { font-size: 13px; }',
  '.sheet.menu-page .sheet-addr-row .input { font-size: 13px; letter-spacing: 0.01em; }',
  '.sheet.menu-page .sheet-addr-row .sheet-addr-submit { margin-right: 0; }',
  '.sheet.menu-page.backup-page .sheet-backup-restore .menu-action { font-size: 14px; }',
  '.modal-card .book-menu-list { margin-top: 4px; gap: 0; }',
  '.modal-card .book-menu-item { min-height: 44px; font-size: 15px; }'
];
const r401CssMissing = r401CssNeed.filter((s) => !styleFlat.includes(s));
ok(styleText.includes('will-change: transform, opacity;') && !styleText.includes('nwCaretBlink') && r401CssMissing.length === 0,
  'R401 breathes the caret 1.7s to 22% and rests it under reduced motion; masks above and below the active paragraph use paper colour at 56% and hide during composition; right-hand sync controls inset and menu rows compact to 44px/15px' + (r401CssMissing.length ? ' — missing: ' + r401CssMissing[0] : ''));

const r401SheetAt = appJs.indexOf("'<div class=\"editor-sheet\">' +");
const r401Sheet = r401SheetAt >= 0 ? appJs.slice(r401SheetAt, appJs.indexOf('renderPunctBar()', r401SheetAt)) : '';
const r401Layers = ['id="editorArea"', 'id="editorNoteLayer"', 'id="editorFocusShade"', 'id="editorFocusShadeBefore"', 'id="editorFocusShadeAfter"', 'id="editorColophon"', 'id="editorCaret"'].map((s) => r401Sheet.indexOf(s));
const r401ReturnAt = appJs.indexOf('function returnToEditorTop()');
const r401ReturnEnd = r401ReturnAt >= 0 ? appJs.indexOf('\n  function ', r401ReturnAt + 1) : -1;
const r401Return = r401ReturnAt >= 0 && r401ReturnEnd > r401ReturnAt ? appJs.slice(r401ReturnAt, r401ReturnEnd) : '';
const r401ScrollWiring = 'syncEditorNotePaintScroll();\n      syncEditorColophonScroll();\n      syncEditorFocusShadeScroll();\n      syncEditorTopReturnUi();\n      syncEditorCaretOnScroll();';
ok(appJs.includes('var editorFocusShadeCache = { top: null, height: 0 };')
  && appJs.includes('function hideEditorFocusShade()') && appJs.includes('function paintEditorFocusShade(area, top, height)') && appJs.includes('function syncEditorFocusShadeScroll()')
  && appJs.includes('var topInView = top - (Number(area.scrollTop) || 0);')
  && appJs.includes('paintEditorFocusShade(area, topBase + padTop, activeHeight);')
  && appJs.includes('paintEditorFocusShade(area, editorFocusShadeCache.top, editorFocusShadeCache.height);')
  && appJs.includes('hideEditorCaret();\n      hideEditorFocusShade();\n      return;')
  && r401Return.includes('syncEditorFocusShadeScroll();') && appJs.includes(r401ScrollWiring)
  && r401Layers.every((at, i) => at >= 0 && (i === 0 || at > r401Layers[i - 1])),
  'R401 paints the shade from the caret paragraph bounds inside its own clipped layer above the notes/clipped area and below colophon/caret; non-collapsed selections hide it, and top return plus scroll keep it aligned with the text viewport');

const r397BadAt = appJs.indexOf("if ((op.type === 'setBookAuthor' || op.type === 'setBookColophon') && res.status === 'error' && res.code === 'bad-op') {");
const r397GenericAt = appJs.indexOf("if (res.status === 'error') {", r397BadAt + 1);
const r397Guard = r397BadAt >= 0 && r397GenericAt > r397BadAt ? appJs.slice(r397BadAt, r397GenericAt) : '';
ok(r397Guard.includes('state.legacyBlocked = true;') && r397Guard.includes('state.blockSync = true;') && r397Guard.includes('state.syncAgain = false;') && r397Guard.includes("state.syncError = '手机上的改动已保存；电脑端还是旧版本，重启电脑端后再同步';") && r397Guard.includes('return;') && !r397Guard.includes('removePendingIfSame') && !r397Guard.includes('adoptLibrary'),
  'R397 intercepts bad-op for setBookAuthor and setBookColophon before generic failed-op cleanup: blocks and explains, returns without dropping the op or adopting the old library');
const r397Manual = "if (reason === 'manual') {\n      state.blockSync = false;\n      state.legacyBlocked = false;";
const r397Exit = '// 旧电脑端拒收后的受阻离开路径不能在这里被一并清掉，保留到用户手动重试。\n            if (!state.blockSync) state.legacyBlocked = false;';
ok(appJs.includes(r397Manual) && appJs.includes('if (resp.library && !state.restoreBlocked && !state.legacyBlocked)') && appJs.includes(r397Exit) && !appJs.includes('\n            state.legacyBlocked = false;\n            break;'),
  'R397 keeps the legacy guard through the sync exit when blocked, skips adopting the stale library, and resets it for a manual retry');

lanServer.stop();
await fsp.rm(tmp, { recursive: true, force: true });
console.log(`mobile API integration checks passed: ${passed}`);
