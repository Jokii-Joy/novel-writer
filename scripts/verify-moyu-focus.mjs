// R223: 摸鱼模式打开时，宿主让位、光标接力。
//
// 三件会被一次重构悄悄弄丢的事，都只在运行时看得出来，所以用源码契约钉住：
//   1. 打开的瞬间宿主窗口最小化（三条渲染面里两条由本仓库的代码负责：Electron
//      窗口在 lib/moyu.js，PowerShell 稿纸条在 lib/moyu.ps1）。R223b 起**关纸条
//      不还原宿主**：用户要的是「ESC 只让摸鱼框消失，不要弹出宿主窗口」。
//   2. 纸条的光标落在编辑页光标所在的偏移上 —— 客户端算好 caret 交给宿主，宿主
//      再交给三个渲染面，谁都不能把这个字段丢在路中间。
//   3. 没有可继承的光标（从书架点摸鱼，编辑页根本没挂载）时落在末尾。
//
// 用法：node scripts/verify-moyu-focus.mjs [client/client.js]
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const bundlePath = process.argv[2] || join(root, 'client', 'client.js');

const editor = readFileSync(join(root, 'client', 'src', '60-editor.js'), 'utf8');
const app = readFileSync(join(root, 'client', 'src', '90-app.js'), 'utf8');
const bundle = readFileSync(bundlePath, 'utf8');
const host = readFileSync(join(root, 'lib', 'moyu.js'), 'utf8');
const html = readFileSync(join(root, 'lib', 'moyu.html'), 'utf8');
const ps1 = readFileSync(join(root, 'lib', 'moyu.ps1'), 'utf8');

const problems = [];
let checks = 0;
const ok = (cond, message) => {
  checks += 1;
  if (!cond) problems.push(message);
};

// --- 1. the editor hands out a caret seed ------------------------------------
const seedAt = editor.indexOf('caretSeed() {');
ok(seedAt > 0, '60-editor.js: the editor no longer exposes caretSeed()');
const seed = seedAt > 0 ? editor.slice(seedAt, editor.indexOf('caretSeed() {', seedAt + 1) > 0
  ? editor.indexOf('caretSeed() {', seedAt + 1)
  : seedAt + 1400) : '';
ok(/if \(!ta\) return \{ caret: null, focused: false \};/.test(seed),
  'caretSeed() no longer reports "no caret to inherit" when the manuscript is unmounted');
ok(/clampNum\(numOf\(ta\.selectionStart, len\), 0, len\)/.test(seed),
  'caretSeed() no longer clamps the caret into the buffer');
ok(/focused: document\.activeElement === ta/.test(seed),
  'caretSeed() no longer reports whether the manuscript itself had the focus');

// --- 2. openMoyu threads the seed through every surface ----------------------
const openAt = app.indexOf('const openMoyu = useCallback(');
ok(openAt > 0, '90-app.js: openMoyu is gone');
const opener = openAt > 0 ? app.slice(openAt, app.indexOf('}, [flushEditor, openMoyuPip, pollMoyu, pushToast]);', openAt) + 60) : '';
ok(/editor\.caretSeed\(\)/.test(opener), 'openMoyu no longer asks the editor for a caret');
ok(/let caret = text\.length;/.test(opener),
  'openMoyu no longer defaults the strip caret to the end of the chapter');
ok(/Math\.max\(0, Math\.min\(text\.length, Math\.round\(caret\)\)\)/.test(opener),
  'openMoyu no longer clamps the inherited caret into the text it sends');
ok(/NW\.io\.moyu\.open\(\{\s*\n\s*text,\s*\n\s*caret,/.test(opener),
  'the native strip no longer receives the caret');
const pipCalls = (opener.match(/openMoyuPip\(\{ text, caret, chapterId: current\.id, title: current\.title \}\)/g) || []).length;
ok(pipCalls === 2, `the two openMoyuPip fallbacks no longer both receive the caret (found ${pipCalls})`);

const pipAt = app.indexOf('const openMoyuPip = useCallback(');
ok(pipAt > 0, '90-app.js: openMoyuPip is gone');
const pip = pipAt > 0 ? app.slice(pipAt, app.indexOf('      [applyMoyuDraft],', pipAt) + 24) : '';
ok(/async \(\{ text, caret, chapterId, title \}\) => \{/.test(pip),
  'openMoyuPip no longer accepts the caret');
ok(/const top = caretTopOf\(at\);/.test(pip) && /area\.scrollTop = Math\.max\(0, top - area\.clientHeight \/ 2\)/.test(pip),
  'the PiP strip no longer scrolls to the inherited caret before focusing');
ok(/area\.setSelectionRange\(at, at\)/.test(pip), 'the PiP strip no longer places its caret');
ok(/placeCaret\(\);/.test(pip) && !/pipRef\.current = win;\s*\n\s*area\.focus\(\);/.test(pip),
  'the PiP strip still focuses the bare box instead of placeCaret()');

// --- 3. the host carries the caret and hides itself --------------------------
ok(/function caretOf\(value\)/.test(host) && /if \(!Number\.isFinite\(n\)\) return null;/.test(host),
  'lib/moyu.js: caretOf() no longer rejects a missing caret');
ok(/caret: caretOf\(payload\.caret\),/.test(host), 'lib/moyu.js: the session no longer stores the caret');
ok(/return \{ text: session\.text, title: session\.title, caret: session\.caret \};/.test(host),
  'lib/moyu.js: nw-moyu:init no longer hands the caret to the window');
ok(/'\-Caret', String\(caret == null \? -1 : caret\)/.test(host),
  'lib/moyu.js: the PowerShell strip no longer receives -Caret');
ok(/function rememberHost\(\)/.test(host) && /function minimizeHost\(\)/.test(host),
  'lib/moyu.js: the host-window minimize helpers are gone');
ok(/win\.show\(\);\s*\n\s*focusStrip\(\);/.test(host) && /minimizeHost\(\);/.test(host),
  'lib/moyu.js: opening the strip no longer shows it, takes the keyboard, then minimizes the host');
// R223b: ESC 只关纸条。宿主一旦被顶回来，用户刚离开的那个写满字的窗口就重新
// 占满屏幕，等于替用户决定了他接下来要看什么。
ok(!/restoreHost/.test(host) && !/hostMinimized/.test(host),
  'lib/moyu.js: closing the strip must not raise the host window again (ESC only closes the strip)');
ok(/rememberHost\(\);\s*\n\s*session = makeSession\(payload\);/.test(host),
  'lib/moyu.js: rememberHost() must run before the strip window exists (it would capture the strip itself)');
// R223c: 窗口在前台 ≠ 输入框有插入点。
ok(/function focusStrip\(\)/.test(host) && /win\.webContents\.focus\(\)/.test(host),
  'lib/moyu.js: the strip no longer asks for the keyboard (focusStrip)');
ok(/setTimeout\(\(\) => \{\s*\n\s*if \(!win\) return;\s*\n\s*minimizeHost\(\);\s*\n\s*focusStrip\(\);/.test(host),
  'lib/moyu.js: the host tuck must be deferred and the strip re-focused right after');
ok(/setTimeout\(focusStrip, 0\);/.test(host),
  'lib/moyu.js: nw-moyu:init must hand the keyboard to the freshly mounted box');

// --- 4. the Electron window opens on the caret -------------------------------
ok(/typeof state\.caret === 'number'/.test(html), 'moyu.html: init() ignores the inherited caret');
ok(/editor\.scrollTop = Math\.max\(0, top - editor\.clientHeight \/ 2\)/.test(html),
  'moyu.html: init() no longer scrolls to the caret line');
ok(/editor\.setSelectionRange\(at, at\)/.test(html), 'moyu.html: init() no longer places the caret');
ok(!/editor\.scrollTop = editor\.scrollHeight;\s*\n\s*editor\.focus\(\);/.test(html),
  'moyu.html: init() still jumps to the end of the chapter regardless');
ok(/window\.addEventListener\('focus', \(\) => \{/.test(html),
  'moyu.html: coming back to the window no longer puts the keyboard back in the box');

// --- 5. the PowerShell strip opens on the caret and hides the host ----------
ok(/\[int\]\$Caret = -1,/.test(ps1), 'moyu.ps1: -Caret is no longer accepted');
ok(/\$box\.CaretIndex = \$at/.test(ps1), 'moyu.ps1: the caret is never placed');
ok(/\$box\.ScrollToLine\(\[Math\]::Max\(0, \$line - 2\)\)/.test(ps1),
  'moyu.ps1: the strip no longer leaves two lines of context above the caret');
ok(/\$box\.Focus\(\) \| Out-Null\s*\n\s*# R223: ask for the foreground here/.test(ps1),
  'moyu.ps1: the box must be focused before the strip asks for the foreground');
// R223c: 最小化只能在 Activated 里做 —— Loaded 时 Activate() 可能还没成功，
// 那一刻最小化宿主等于把键盘交给别的程序，纸条就「亮着但没有插入点」。
const activatedAt = ps1.indexOf('$win.Add_Activated({');
const activated = activatedAt > 0 ? ps1.slice(activatedAt, ps1.indexOf('$win.ShowDialog()')) : '';
ok(activatedAt > 0, 'moyu.ps1: the host tuck no longer waits for Add_Activated');
ok(/ShowWindowAsync\(\$script:hostWindow, 6\)/.test(activated),
  'moyu.ps1: the host window is no longer minimized from Activated (SW_MINIMIZE = 6)');
ok(/\$script:hostTucked/.test(activated), 'moyu.ps1: the tuck is no longer guarded to happen once');
ok(activated.indexOf('$box.Focus()') > activated.indexOf('ShowWindowAsync'),
  'moyu.ps1: the box must get the keyboard back after the host is tucked away');
const loadedBlock = ps1.slice(ps1.indexOf('$win.Add_Loaded({'), activatedAt > 0 ? activatedAt : ps1.length);
ok(!/ShowWindowAsync/.test(loadedBlock),
  'moyu.ps1: Loaded must not minimize the host (Activate() may not have taken yet)');
ok(!/ShowWindowAsync\(\$script:hostWindow, 9\)/.test(ps1) && !/hostMinimized/.test(ps1),
  'moyu.ps1: closing the strip must not restore the host window (SW_RESTORE = 9 is gone)');
ok(/\$win\.Add_Closing\(\{\s*\n\s*& \$save/.test(ps1),
  'moyu.ps1: the closing handler must still flush the draft');
const loadedAt = ps1.indexOf('$win.Add_Loaded({');
const showAt = ps1.indexOf('$win.ShowDialog()');
ok(loadedAt > 0 && showAt > loadedAt, 'moyu.ps1: the caret work must run from Add_Loaded before ShowDialog()');

// --- 6. the built bundle carries the client half -----------------------------
ok(/caretSeed\(\) \{/.test(bundle), 'client.js: the built bundle predates caretSeed() — rebuild before shipping');
ok(/openMoyuPip\(\{ text, caret, chapterId: current\.id, title: current\.title \}\)/.test(bundle),
  'client.js: the built bundle does not thread the caret into the PiP strip — rebuild');

if (problems.length) {
  console.error(`verify-moyu-focus: ${problems.length} problem(s), ${checks} checks`);
  for (const p of problems) console.error(`  ! ${p}`);
  process.exit(1);
}
console.log(`verify-moyu-focus: ${checks} passed, 0 failed`);
