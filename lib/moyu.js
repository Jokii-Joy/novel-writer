// 「摸鱼模式」— a tiny native document strip that sits over whatever else is
// on screen, so the writer can keep typing while pretending to work in Word.
//
// It is deliberately a *host* feature: the plugin host already runs inside the
// Electron main process (see clipboard.js), and only the main process can create
// a frameless, always-on-top window. In a plain `dsh web` Node process
// `require('electron')` returns the binary path instead of the API, so `open()`
// reports `electron-unavailable` and the client falls back with a message.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import { spawn } from 'node:child_process';

import { dataRoot } from './paths.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MAX_TEXT = 2 * 1024 * 1024;
const WINDOW_WIDTH = 900;
const HOTKEY = 'Alt+`';

let electronApi;
let electronChecked = false;
function electron() {
  if (electronChecked) return electronApi;
  electronChecked = true;
  try {
    const api = createRequire(import.meta.url)('electron');
    if (api && api.BrowserWindow && api.ipcMain) electronApi = api;
  } catch (err) {
    electronApi = null;
  }
  return electronApi;
}

// --- Windows fallback -------------------------------------------------------
// The packaged DSH desktop app runs this module inside a Node-mode child of
// Electron (ELECTRON_RUN_AS_NODE=1), so `require('electron')` is unavailable
// and no BrowserWindow can be created. On Windows we shell out to a tiny WPF
// strip instead: PowerShell 5.1 ships with every supported Windows build, so
// the writer still gets an always-on-top document window without installing
// anything else.

const POWERSHELL = process.platform === 'win32'
  ? path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
  : '';

let psChild = null;

function powershellAvailable() {
  try {
    return !!(POWERSHELL && fs.existsSync(POWERSHELL) && fs.existsSync(path.join(HERE, 'moyu.ps1')));
  } catch (err) {
    return false;
  }
}

function stopPowershell() {
  if (!psChild) return;
  const child = psChild;
  psChild = null;
  // R236: the strip saves on Add_Closing, but a kill never runs that handler.
  // Read the last flushed draft before terminating, so close() / chapter switch
  // cannot lose everything typed since the previous poll.
  if (session && session.psOut && !session.closed) commitPowershell(session.psOut, session);
  try {
    child.kill();
  } catch (err) {
    /* the strip may already be gone */
  }
}

function commitPowershell(outFile, own) {
  let text = null;
  try {
    text = fs.readFileSync(outFile, 'utf8');
  } catch (err) {
    text = null;
  }
  if (session !== own) return; // a newer window owns the session now
  commitSession(text);
}

// R236: a draft can outlive the page that opened it. The client mirrors the
// strip every 280ms, but a hidden DSH window throttles timers, so the final
// revision may still be sitting here when the writer reloads the page. Keep the
// committed draft on disk until the client acknowledges that it reached the
// manuscript; the next page start recovers it instead of silently dropping it.
function pendingPath() {
  return path.join(dataRoot(), 'moyu-pending.json');
}

function persistPending(own) {
  if (!own || own.chapterId == null) return;
  const text = String(own.text == null ? '' : own.text);
  if (!text) return;
  const payload = {
    text,
    chapterId: own.chapterId,
    novelId: own.novelId,
    title: own.title,
    at: own.at,
    revision: own.revision,
  };
  try {
    const file = pendingPath();
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(payload), 'utf8');
    fs.renameSync(tmp, file);
  } catch (err) {
    /* best effort: the live session still holds the text */
  }
}

function readPending() {
  try {
    const raw = fs.readFileSync(pendingPath(), 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || parsed.chapterId == null) return null;
    // P2 审计: 纸条把参数原样写进 pending；ID 在启动时被 shieldArg() 护过一个
    // 空格，回给客户端前要还原，否则章节 id 对不上，草稿会认领失败。
    if (parsed.chapterId != null) parsed.chapterId = unshieldArg(parsed.chapterId);
    if (parsed.novelId != null) parsed.novelId = unshieldArg(parsed.novelId);
    return parsed;
  } catch (err) {
    return null;
  }
}

function clearPending() {
  try {
    fs.unlinkSync(pendingPath());
  } catch (err) {
    /* already gone */
  }
}

/**
 * R222: the WPF strip writes its whole box to out.txt on a 280ms timer, so the
 * file *is* a live draft stream. Returns the new text, or null when the file is
 * gone or unchanged since the last poll (the stat gate keeps the 400ms poll off
 * the disk).
 */
function readPowerShellDraft(own) {
  if (!own || !own.psOut) return null;
  try {
    const stat = fs.statSync(own.psOut);
    if (own.psSize === stat.size && own.psMtime === stat.mtimeMs) return null;
    own.psSize = stat.size;
    own.psMtime = stat.mtimeMs;
    return textOf(fs.readFileSync(own.psOut, 'utf8'));
  } catch (err) {
    return null;
  }
}

/**
 * P2 审计: 等 PowerShell 真正起来再回客户端。旧代码 spawn 后立刻回 ok:true：
 * powershell.exe 不在、进程创建失败、或脚本参数被拒/脚本秒退时，客户端
 * 会撤掉回退方案，守着一个永远不存在的纸条。
 * - 收到 'spawn' 之前出错（ENOENT 等）→ false；
 * - 起来后早点退出（参数错误、脚本异常）→ false；
 * - 起来并熬过宽限期仍在运行 → true。
 */
function waitForPowershellStart(child, timeoutMs = 4000, graceMs = 500) {
  return new Promise((resolve) => {
    let settled = false;
    let spawned = false;
    let ended = false;
    let graceTimer = null;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutTimer);
      clearTimeout(graceTimer);
      resolve(ok);
    };
    // 一直收不到 'spawn' 也按失败收口，别让 open 永远挂着。
    const timeoutTimer = setTimeout(() => finish(false), timeoutMs);
    child.once('spawn', () => {
      spawned = true;
      graceTimer = setTimeout(() => finish(!ended), graceMs);
    });
    child.once('error', () => {
      if (!spawned) finish(false);
      ended = true;
    });
    child.once('exit', () => {
      ended = true;
      if (!spawned) finish(false);
    });
  });
}

async function openPowershell(payload) {
  stopPowershell();
  let dir;
  let inFile;
  let outFile;
  try {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nw-moyu-'));
    inFile = path.join(dir, 'in.txt');
    outFile = path.join(dir, 'out.txt');
    fs.writeFileSync(inFile, textOf(payload.text), 'utf8');
    fs.writeFileSync(outFile, textOf(payload.text), 'utf8');
  } catch (err) {
    return { ok: false, reason: 'powershell-failed' };
  }

  const own = makeSession(payload);
  // R222: the strip's flushed buffer is polled from poll() so the manuscript
  // mirrors the draft while it is being typed.
  own.psOut = outFile;
  // R236: a sentinel the strip watches for. Closing through it runs Add_Closing
  // (which flushes the last typed characters) instead of killing the process
  // and losing everything since the previous 280ms tick.
  own.psStop = path.join(dir, 'stop');
  session = own;

  let child;
  try {
    const caret = caretOf(payload.caret);
    // P2 审计: 同 titleOf/fontOf —— PS 5.1 的 -File 会把「恰好是脚本参数名」的
    // 实参当成新参数，章节/小说 id 以 '-' 开头时纸条会直接起不来。用空格
    // 护住，pending 读回时再 unshieldArg() 还原。先算好再进参数表。
    const chapterArg = shieldArg(own.chapterId == null ? '' : String(own.chapterId));
    const novelArg = shieldArg(own.novelId == null ? '' : String(own.novelId));
    child = spawn(POWERSHELL, [
      '-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass',
      '-File', path.join(HERE, 'moyu.ps1'),
      '-In', inFile, '-Out', outFile,
      '-StopFile', own.psStop,
      // R223: -1 means "no caret to inherit" — the strip then opens at the end.
      '-Caret', String(caret == null ? -1 : caret),
      '-Title', titleOf(payload.title) || '文档1 - Word',
      // R231: same typeface and size as the writing page.
      '-Font', fontOf(payload.fontFamily),
      '-FontSize', String(fontSizeOf(payload.fontSize)),
      // R239: 父进程 pid + 草稿回落文件。宿主退出（崩溃/被结束/插件卸载）时
      // 纸条不会变成永远置顶的孤儿，也不会把最后敲的字留在 %TEMP% 里：它先
      // 写到 pending 文件（客户端下次启动会恢复），再自己关掉。
      '-OwnerPid', String(process.pid),
      '-PendingFile', pendingPath(),
      '-ChapterId', chapterArg,
      '-NovelId', novelArg,
    ], { windowsHide: true, stdio: 'ignore' });
  } catch (err) {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (cleanupErr) { /* ignore */ }
    if (session === own) session = null;
    return { ok: false, reason: 'powershell-failed' };
  }

  psChild = child;
  child.on('error', () => {
    if (psChild === child) psChild = null;
    // The strip never started: close the session so the client stops waiting.
    commitPowershell(outFile, own);
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (err) { /* ignore */ }
  });
  child.on('exit', () => {
    if (psChild === child) psChild = null;
    commitPowershell(outFile, own);
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (err) { /* ignore */ }
  });
  // P2 审计: 等进程真正起来并熬过最初的宽限期再回报；早退/起不来要如实说失败，
  // 让客户端走它的「画中画 / 报错」分支，而不是撤掉退路去等一个不存在的纸条。
  const started = await waitForPowershellStart(child);
  if (!started) {
    if (psChild === child) psChild = null;
    try { child.kill(); } catch (err) { /* 早已退出 */ }
    // 退出处理可能已经把本次会话收尾并落了 pending（客户端可据此恢复草稿）；
    // 这里清掉宿主侧的会话引用，poll 不再把它当成还活着的纸条。
    if (session === own) session = null;
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch (err) { /* ignore */ }
    return { ok: false, reason: 'powershell-failed' };
  }
  return { ok: true, powershell: true };
}

let win = null;
let session = null;
let shortcutOn = false;
let ipcInstalled = false;
let quittingHook = false;

function textOf(value) {
  return String(value == null ? '' : value).slice(0, MAX_TEXT);
}

function titleOf(value) {
  const text = String(value == null ? '' : value).slice(0, 160);
  // R239: PS 5.1 的 -File 会把「恰好是脚本参数名」的实参当成新参数，章节名
  // 以 '-' 开头（例如 "-Caret"）时纸条会直接起不来。前缀一个空格让它保持
  // 普通字符串；无边框窗口里标题不可见，这不影响任何展示。
  return text.startsWith('-') ? ' ' + text : text;
}

/**
 * P2 审计: PS 5.1 的 -File 参数防护（与 titleOf/fontOf 同一招）。章节 / 小说 id
 * 来自客户端，不保证不以 '-' 开头；前缀一个空格，脚本拿到的仍是字符串，
 * 原样写进 pending 后由 unshieldArg() 还原。
 */
function shieldArg(value) {
  const text = String(value == null ? '' : value);
  return text.startsWith('-') ? ' ' + text : text;
}

/** 撤销 shieldArg() 的空格：只剥真正被护过（' -' 开头）的值。 */
function unshieldArg(value) {
  const text = String(value == null ? '' : value);
  return text.startsWith(' -') ? text.slice(1) : text;
}

/**
 * R231: the manuscript's typography, carried to whichever strip renders it.
 * The CSS stack is passed through untouched (the WPF side turns it into a
 * FontFamily list); size/line-height are clamped to the editor's own range so a
 * stale or hostile settings row cannot blow up the strip.
 */
function fontOf(value) {
  const text = String(value == null ? '' : value).replace(/[\r\n]/g, ' ').slice(0, 400);
  // R239: 同 titleOf —— 以 '-' 开头的 CSS 字体栈若正好撞上脚本参数名，会
  // 被 -File 解析成参数。空格对 "a,b" 字体栈没有任何副作用。
  return text.startsWith('-') ? ' ' + text : text;
}

function fontSizeOf(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 20;
  return Math.max(11, Math.min(42, Math.round(n * 10) / 10));
}

/**
 * R223: the offset the strip should drop its own caret at. The client sends the
 * manuscript's caret; anything that is not a finite number means "no caret to
 * inherit" and the strip continues at the end of the chapter, which is where
 * opening a chapter always used to land.
 */
function caretOf(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return Math.max(0, Math.floor(n));
}

function makeSession(payload) {
  return {
    text: textOf(payload.text),
    caret: caretOf(payload.caret),
    title: titleOf(payload.title),
    chapterId: payload.chapterId == null ? null : String(payload.chapterId),
    novelId: payload.novelId == null ? null : String(payload.novelId),
    // R231: the Electron strip page reads these through nw-moyu:init.
    fontFamily: fontOf(payload.fontFamily),
    fontSize: fontSizeOf(payload.fontSize),
    // R239: 页面在 init 返回之前不能提交草稿（那时输入框还是空的）。
    ready: false,
    revision: 1,
    at: Date.now(),
    closed: false,
    open: true,
  };
}

function commitSession(text) {
  if (!session) return;
  if (text != null) session.text = textOf(text);
  session.revision += 1;
  session.at = Date.now();
  session.closed = true;
  session.open = false;
  // R236: survive a missed final poll (hidden tab, reload, host quit).
  persistPending(session);
}

function unregisterShortcut() {
  if (!shortcutOn) return;
  shortcutOn = false;
  try {
    electron().globalShortcut.unregister(HOTKEY);
  } catch (err) {
    /* the shortcut may already be gone */
  }
}

// R223: 摸鱼模式打开时把宿主藏到后台 —— the point of the strip is that the DSH
// window is *not* on screen while the writer pretends to be in Word. The window
// to hide is whatever was in front a moment ago (the writer clicked the dock
// button there), captured before the strip takes the foreground.
//
// R228: 用户要求「宿主直接在后台运行，不是最小化」。最小化会留一个任务栏按钮，
// 屏幕上收起动画也仍然发生；改成 win.hide()：进程继续跑、托盘（DSH 的
// DesktopTray）还在，点托盘图标就能回来。
//
// R223b: 纸条关掉时**不再**把宿主还原。用户的原话是「按 ESC 只让摸鱼框消失，
// 不要弹出宿主窗口」——ESC 是「离开摸鱼」，不是「回去写」；擅自把整窗顶回来，
// 等于替用户决定了他接下来要看什么。
let hostWin = null;

function rememberHost() {
  const api = electron();
  if (!api || !api.BrowserWindow || typeof api.BrowserWindow.getFocusedWindow !== 'function') return;
  try {
    const focused = api.BrowserWindow.getFocusedWindow();
    hostWin = focused && focused !== win ? focused : null;
  } catch (err) {
    hostWin = null;
  }
}

function backgroundHost() {
  if (!hostWin) return;
  try {
    if (!hostWin.isDestroyed() && hostWin.isVisible()) hostWin.hide();
  } catch (err) {
    /* the host window may already be gone */
  }
}

// R223c: 键盘焦点要落在纸条的输入框里，不是「窗口在前台」就算完。Electron 的
// win.focus() 只把窗口提到前台，网页里的 caret 由页面自己抢；宿主一旦在这一刻
// 被藏起来，Windows 会把激活权在几个窗口之间倒一手，纸条就变成「亮着但没有
// 插入点」。所以藏宿主推迟一帧半（160ms），做完再把焦点要回来一次。
function focusStrip() {
  if (!win || win.isDestroyed()) return;
  try {
    win.focus();
  } catch (err) {
    /* window vanished */
  }
  try {
    if (win.webContents && !win.webContents.isDestroyed()) win.webContents.focus();
  } catch (err) {
    /* webContents may already be gone */
  }
}

function hideAndCommit(text) {
  if (!win) return;
  commitSession(text);
  unregisterShortcut();
  const current = win;
  win = null;
  try {
    if (!current.isDestroyed()) current.destroy();
  } catch (err) {
    /* already gone */
  }
}

function trusted(event) {
  return !!(win && event && event.sender === win.webContents);
}

function installIpc() {
  const api = electron();
  if (!api || ipcInstalled) return;
  const { ipcMain } = api;
  try {
    ipcMain.removeHandler('nw-moyu:init');
    ipcMain.removeAllListeners('nw-moyu:draft');
    ipcMain.removeAllListeners('nw-moyu:hide');
  } catch (err) {
    /* no previous handlers */
  }
  ipcMain.handle('nw-moyu:init', (event) => {
    if (!trusted(event) || !session) return { text: '', title: '', caret: null };
    // R239: 页面马上要拿到正文了，此后它发来的草稿才算数。
    session.ready = true;
    // R223: the caret rides along with the opening text so the strip can open on
    // the writer's sentence instead of the top of the chapter.
    // R231: the writing page's font travels with the text so the strip does not
    // fall back to the browser's default serif/sans mix.
    // R223c: the page has just mounted its textarea — hand it the keyboard now,
    // while we still own the foreground, so the first keystroke lands in it.
    setTimeout(focusStrip, 0);
    return {
      text: session.text,
      title: session.title,
      caret: session.caret,
      fontFamily: session.fontFamily,
      fontSize: session.fontSize,
    };
  });
  ipcMain.on('nw-moyu:draft', (event, text) => {
    if (!trusted(event) || !session) return;
    // R239: init 之前的输入框是空的，一条「全选删除」式的空草稿会覆盖整章。
    if (!session.ready) return;
    const next = textOf(text);
    if (next === session.text) return;
    session.text = next;
    // R222: the client mirrors live by watching `revision`. Without the bump a
    // draft typed in the strip only ever reached the manuscript with the
    // closing commit — the "ESC 才同步" report.
    session.revision += 1;
    session.at = Date.now();
  });
  ipcMain.on('nw-moyu:hide', (event, text) => {
    if (!trusted(event)) return;
    // R239: 还没 ready 就关窗（Esc 抢在 init 前面）时保留 session 原文；
    // undefined 让 hideAndCommit 只关窗、不覆盖文本。
    hideAndCommit(session && !session.ready ? undefined : text);
  });
  ipcInstalled = true;
}

function installQuitHook() {
  if (quittingHook) return;
  const api = electron();
  if (!api || !api.app) return;
  quittingHook = true;
  try {
    api.app.on('before-quit', () => hideAndCommit());
  } catch (err) {
    /* nothing to do in a non-Electron host */
  }
}

/** True when the current process can actually create a native window. */
export function available() {
  const api = electron();
  return !!(api && api.BrowserWindow) || powershellAvailable();
}

/** Open or focus the document strip. Returns `{ok, reason?, reused?}`. */
export async function open(payload = {}) {
  const api = electron();
  if (!api) {
    if (!powershellAvailable()) return { ok: false, reason: 'electron-unavailable' };
    return openPowershell(payload);
  }

  // A second open always starts from the caller's current chapter. The client
  // refuses to call open while its own session is armed, so a call here means
  // the window was left behind (reload, chapter switch, or a previous open
  // failed halfway). Retire the old session so it cannot be written back over
  // the chapter the caller is looking at now.
  if (win && !win.isDestroyed()) hideAndCommit();

  installIpc();
  installQuitHook();
  rememberHost();
  session = makeSession(payload);

  const { BrowserWindow, screen } = api;
  if (typeof BrowserWindow !== 'function') {
    return { ok: false, reason: 'electron-unavailable' };
  }

  let workArea;
  try {
    const display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    workArea = display.workArea;
  } catch (err) {
    workArea = { x: 0, y: 0, width: 1440, height: 900 };
  }
  const width = Math.max(560, Math.min(WINDOW_WIDTH, workArea.width - 80));
  // R232: the strip is a two-line window. The page uses `line-height: 1.9`, plus
  // 13px drag area and 14px bottom padding; asking for exactly that height keeps
  // two full lines visible at any supported font size instead of the old fixed
  // 188px (which showed five lines at 11px and clipped at 42px).
  const stripFont = Math.max(11, Math.min(42, Number(session.fontSize) || 20));
  const desiredHeight = Math.ceil(stripFont * 1.9 * 2 + 27);
  const height = Math.max(60, Math.min(desiredHeight, workArea.height - 80));
  const x = Math.round(workArea.x + (workArea.width - width) / 2);
  const y = Math.round(workArea.y + workArea.height - height - 28);

  win = new BrowserWindow({
    x,
    y,
    width,
    height,
    frame: false,
    transparent: false,
    backgroundColor: '#ffffff',
    hasShadow: false,
    resizable: false,
    movable: true,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    show: false,
    title: '文档1 - Word',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(HERE, 'moyu-preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false,
      backgroundThrottling: false,
    },
  });

  try {
    win.setMenu(null);
    win.setAlwaysOnTop(true, 'floating');
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  } catch (err) {
    /* older Electron builds may not support one of these */
  }

  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  // R239: 纸条永远只显示本地 moyu.html；任何脚本/拖拽触发的导航都拒掉。
  win.webContents.on('will-navigate', (event) => event.preventDefault());
  // R239: 页面没加载出来时窗口停在「永远不会 init」的空页上，poll 会一直报
  // open，客户端就永远等下去。按一次正常关闭处理：正文原样保留。
  win.loadFile(path.join(HERE, 'moyu.html')).catch(() => {
    hideAndCommit();
  });
  // R239: 渲染进程崩了窗口不再有任何事件，同样收尾，别让会话挂死。
  win.webContents.on('render-process-gone', () => {
    hideAndCommit();
  });
  win.once('ready-to-show', () => {
    if (!win) return;
    try {
      win.show();
      focusStrip();
      // R223: after the strip owns the foreground, get the writing app out of the
      // way (hiding first would hand the activation to whatever window was
      // behind it and the strip would open unfocused). R223c: not in the same
      // tick — give the window a moment to actually take the keyboard, then put
      // the host into the background and take it back.
      setTimeout(() => {
        if (!win) return;
        backgroundHost();
        focusStrip();
      }, 160);
    } catch (err) {
      /* window vanished while loading */
    }
  });
  win.on('closed', () => {
    if (!win) return; // hideAndCommit already detached it
    win = null;
    commitSession();
    unregisterShortcut();
  });

  try {
    shortcutOn = api.globalShortcut.register(HOTKEY, () => hideAndCommit());
  } catch (err) {
    shortcutOn = false;
  }

  return { ok: true, bounds: { x, y, width, height } };
}

/** Latest committed draft, if any. The client passes the revision it has. */
export function poll(payload = {}) {
  if (!session) {
    // R236: a previous run left a committed draft that never reached the page
    // (reload / app restart). Hand it back once so the client can recover it.
    const pending = readPending();
    if (pending) {
      return {
        session: false,
        pending: true,
        revision: Number(pending.revision) || 0,
        text: textOf(pending.text),
        at: Number(pending.at) || 0,
        closed: true,
        open: false,
        chapterId: pending.chapterId == null ? null : String(pending.chapterId),
        novelId: pending.novelId == null ? null : String(pending.novelId),
        title: String(pending.title == null ? '' : pending.title),
      };
    }
    return { session: false };
  }
  // R222: the WPF strip (moyu.ps1) flushes its box to out.txt every 280ms;
  // reading that file here is what lets the manuscript mirror the draft live
  // instead of only at Esc. Cheap: a stat gate, then one small read.
  if (session.psOut && !session.closed) {
    const live = readPowerShellDraft(session);
    if (live != null && live !== session.text) {
      session.text = live;
      session.revision += 1;
      session.at = Date.now();
    }
  }
  return {
    session: true,
    revision: session.revision,
    text: session.text,
    at: session.at,
    closed: session.closed,
    open: !!((win && !win.isDestroyed()) || psChild),
    chapterId: session.chapterId,
    novelId: session.novelId,
    title: session.title,
  };
}

/**
 * R236: the client confirms that a closed draft reached the manuscript. Only
 * then is the on-disk copy removed — if the write failed, the next page start
 * still has a chance to recover it.
 */
export function ack(payload = {}) {
  const revision = Number(payload.revision);
  if (session && session.closed && (!Number.isFinite(revision) || revision === session.revision)) {
    session = null;
  }
  const pending = readPending();
  if (pending) {
    const rev = Number(pending.revision) || 0;
    if (!Number.isFinite(revision) || revision === rev) clearPending();
  }
  return { ok: true };
}

function waitForExit(child, ms) {
  return new Promise((resolve) => {
    if (!child || child.exitCode != null) return resolve();
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(finish, ms);
    child.once('exit', finish);
  });
}

/** Hide and commit from the client side (plugin teardown, explicit close). */
export async function close() {
  if (win) hideAndCommit();
  if (psChild) {
    const child = psChild;
    const stop = session && session.psStop;
    if (stop && session && !session.closed) {
      // R236: ask the WPF strip to close itself so Add_Closing flushes the
      // TextBox. Only kill if it does not honour the request in time.
      try {
        fs.writeFileSync(stop, '1');
      } catch (err) {
        /* the temp dir may already be gone */
      }
      await waitForExit(child, 900);
    }
    if (psChild === child) stopPowershell();
  }
  return { ok: true };
}

/** Release everything the module owns. Called on plugin disposal. */
export function dispose() {
  hideAndCommit();
  stopPowershell();
  unregisterShortcut();
}
