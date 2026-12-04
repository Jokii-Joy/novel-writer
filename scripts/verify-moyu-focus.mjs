// R223: 摸鱼模式打开时，宿主让位、光标接力。
//
// 三件会被一次重构悄悄弄丢的事，都只在运行时看得出来，所以用源码契约钉住：
//   1. 打开的瞬间宿主窗口藏到后台（不是最小化；三条渲染面里两条由本仓库的代码
//      负责：Electron 窗口在 lib/moyu.js，PowerShell 稿纸条在 lib/moyu.ps1）。
//      R223b 起**关纸条不还原宿主**：用户要的是「ESC 只让摸鱼框消失，不要弹出
//      宿主窗口」；R228 起用 hide/SW_HIDE，托盘图标负责把宿主叫回来。
//   2. 纸条的光标落在全章最后一个字（或标点）之后 —— R230 起不再继承编辑页
//      的 selectionStart（章节刚切过来时它常是 0，纸条会开在开头）。
//   3. 三个渲染面都必须把末尾那一行滚到底边，而不是居中留白。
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
const io = readFileSync(join(root, 'client', 'src', '30-io.js'), 'utf8');
const routes = readFileSync(join(root, 'lib', 'routes.js'), 'utf8');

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

// --- 2. openMoyu always seeds the end of the chapter -------------------------
const openAt = app.indexOf('const openMoyu = useCallback(');
ok(openAt > 0, '90-app.js: openMoyu is gone');
const opener = openAt > 0 ? app.slice(openAt, app.indexOf('}, [flushEditor, openMoyuPip, pollMoyu, pushToast, settings.fontFamily', openAt) + 20) : '';
ok(!/editor\.caretSeed\(\)/.test(opener),
  'openMoyu inherits the editor caret again (a chapter just switched in opens at offset 0)');
ok(/await NW\.io\.client\.saveSettings\(await NW\.db\.getSettings\(\)\)/.test(opener),
  'openMoyu no longer flushes the host-side settings copy, so a fresh font change can lose the 1.5s debounce race');
ok(/const caret = text\.replace\(\/\\s\+\$\/, ''\)\.length;/.test(opener),
  'openMoyu no longer drops trailing whitespace before seeding the end of the chapter');
ok(/NW\.io\.moyu\.open\(\{\s*\n\s*text,\s*\n\s*caret,/.test(opener),
  'the native strip no longer receives the caret');
const pipCalls = (opener.match(/openMoyuPip\(\{ text, caret, chapterId: current\.id, title: current\.title, \.\.\.font \}\)/g) || []).length;
ok(pipCalls === 2, `the two openMoyuPip fallbacks no longer both receive the caret/font (found ${pipCalls})`);
ok(/fontFamily: String\(settings\.fontFamily/.test(opener) && /\.\.\.font,/.test(opener),
  'openMoyu no longer carries the writing page font into the strip');
ok(/fontSize: clampNum\(Number\(settings\.fontSize\) \|\| 20, 11, 42\)/.test(opener),
  'the strip font size no longer follows the editor settings');

const pipAt = app.indexOf('const openMoyuPip = useCallback(');
ok(pipAt > 0, '90-app.js: openMoyuPip is gone');
const pip = pipAt > 0 ? app.slice(pipAt, app.indexOf('      [applyMoyuDraft],', pipAt) + 24) : '';
ok(/async \(\{ text, caret, chapterId, title, fontFamily, fontSize \}\) => \{/.test(pip),
  'openMoyuPip no longer accepts the typography');
ok(/body\{font-family:' \+ cssFamily \+ '\}/.test(pip) &&
   /font-size:' \+ cssSize \+ 'px;line-height:1\.9/.test(pip),
  'the PiP strip no longer applies the editor font/size');
ok(/const pipHeight = Math\.ceil\(cssSize \* 1\.9 \* 2 \+ 28\);/.test(pip) &&
   /requestWindow\(\{ width: 900, height: pipHeight \}\)/.test(pip),
  'the PiP strip is a fixed 188px box instead of two lines at the current font size');
ok(/const lastText = area\.value\.replace\(\/\\s\+\$\/, ''\)\.length;/.test(pip),
  'the PiP strip no longer ignores trailing whitespace when deciding the last visible line');
ok(/if \(at >= lastText\) \{\s*area\.scrollTop = area\.scrollHeight;/.test(pip),
  'the PiP strip no longer puts the last visible line at the bottom edge');
ok(/area\.setSelectionRange\(at, at\)/.test(pip), 'the PiP strip no longer places its caret');
ok(/event.key === 'Tab'/.test(pip) &&
   /setRangeText\('\\u3000\\u3000'/.test(pip) &&
   /new win\.Event\('input'/.test(pip),
  'the PiP strip lets Tab walk focus away instead of indenting');
ok(/placeCaret\(\);/.test(pip) && !/pipRef\.current = win;\s*\n\s*area\.focus\(\);/.test(pip),
  'the PiP strip still focuses the bare box instead of placeCaret()');

// --- 3. the host carries the caret and hides itself --------------------------
ok(/function caretOf\(value\)/.test(host) && /if \(!Number\.isFinite\(n\)\) return null;/.test(host),
  'lib/moyu.js: caretOf() no longer rejects a missing caret');
ok(/caret: caretOf\(payload\.caret\),/.test(host), 'lib/moyu.js: the session no longer stores the caret');
ok(/return \{[\s\S]{0,320}?fontFamily: session\.fontFamily,[\s\S]{0,120}?fontSize: session\.fontSize,/.test(host),
  'lib/moyu.js: nw-moyu:init no longer hands the typography to the window');
ok(/'\-Font', fontOf\(payload\.fontFamily\)/.test(host) &&
   /'\-FontSize', String\(fontSizeOf\(payload\.fontSize\)\)/.test(host),
  'lib/moyu.js: the PowerShell strip no longer receives the writing page font/size');
ok(/fontFamily: fontOf\(payload\.fontFamily\),/.test(host) &&
   /fontSize: fontSizeOf\(payload\.fontSize\),/.test(host),
  'lib/moyu.js: the session no longer stores the strip typography');
ok(/const desiredHeight = Math\.ceil\(stripFont \* 1\.9 \* 2 \+ 27\);/.test(host) &&
   /const height = Math\.max\(60, Math\.min\(desiredHeight, workArea\.height - 80\)\);/.test(host),
  'lib/moyu.js: the native strip is not sized to exactly two lines at the current font size');
ok(/'\-Caret', String\(caret == null \? -1 : caret\)/.test(host),
  'lib/moyu.js: the PowerShell strip no longer receives -Caret');
ok(/function rememberHost\(\)/.test(host) && /function backgroundHost\(\)/.test(host),
  'lib/moyu.js: the host-window background helpers are gone');
ok(/win\.show\(\);\s*\n\s*focusStrip\(\);/.test(host) && /backgroundHost\(\);/.test(host),
  'lib/moyu.js: opening the strip no longer shows it, takes the keyboard, then backgrounds the host');
// R223b: ESC 只关纸条。宿主一旦被顶回来，用户刚离开的那个写满字的窗口就重新
// 占满屏幕，等于替用户决定了他接下来要看什么。
ok(!/restoreHost/.test(host) && !/hostMinimized/.test(host),
  'lib/moyu.js: closing the strip must not raise the host window again (ESC only closes the strip)');
ok(/rememberHost\(\);\s*\n\s*session = makeSession\(payload\);/.test(host),
  'lib/moyu.js: rememberHost() must run before the strip window exists (it would capture the strip itself)');
// R223c: 窗口在前台 ≠ 输入框有插入点。
ok(/function focusStrip\(\)/.test(host) && /win\.webContents\.focus\(\)/.test(host),
  'lib/moyu.js: the strip no longer asks for the keyboard (focusStrip)');
ok(/setTimeout\(\(\) => \{\s*\n\s*if \(!win\) return;\s*\n\s*backgroundHost\(\);\s*\n\s*focusStrip\(\);/.test(host),
  'lib/moyu.js: the host tuck must be deferred and the strip re-focused right after');
ok(/setTimeout\(focusStrip, 0\);/.test(host),
  'lib/moyu.js: nw-moyu:init must hand the keyboard to the freshly mounted box');

// --- 4. the Electron window opens at the end --------------------------------
ok(/editor\.style\.fontFamily = state\.fontFamily/.test(html) &&
   /editor\.style\.fontSize = Math\.max\(11, Math\.min\(42, Number\(state\.fontSize\)\)\)/.test(html),
  'moyu.html: init() no longer applies the writing page typography');
ok(/typeof state\.caret === 'number'/.test(html), 'moyu.html: init() ignores the inherited caret');
ok(/const lastText = editor\.value\.replace\(\/\\s\+\$\/, ''\)\.length;/.test(html),
  'moyu.html: init() no longer ignores trailing whitespace when deciding the last visible line');
ok(/if \(at >= lastText\) \{\s*editor\.scrollTop = editor\.scrollHeight;/.test(html),
  'moyu.html: init() no longer puts the last visible line at the bottom edge');
ok(/editor\.setSelectionRange\(at, at\)/.test(html), 'moyu.html: init() no longer places the caret');
ok(/event.key === 'Tab'/.test(html) && /setRangeText\('\\u3000\\u3000'/.test(html),
  'moyu.html: Tab moves focus out of the strip instead of indenting');
ok(/window\.addEventListener\('focus', \(\) => \{/.test(html),
  'moyu.html: coming back to the window no longer puts the keyboard back in the box');

// --- 5. the PowerShell strip opens on the caret and hides the host ----------
ok(/\[int\]\$Caret = -1,/.test(ps1), 'moyu.ps1: -Caret is no longer accepted');
ok(/\[string\]\$Font = ''/.test(ps1) && /\[double\]\$FontSize = 20/.test(ps1),
  'moyu.ps1: -Font / -FontSize are no longer accepted');
ok(/function ConvertTo-WpfFont/.test(ps1) &&
   /\$wpfFont = ConvertTo-WpfFont \$Font/.test(ps1) && /\$box\.FontFamily = \$wpfFont/.test(ps1),
  'moyu.ps1: the CSS font stack is no longer turned into a WPF FontFamily');
ok(/\$box\.FontSize = \[Math\]::Max\(8, \[Math\]::Min\(72, \$FontSize\)\)/.test(ps1),
  'moyu.ps1: the strip no longer follows the editor font size');
ok(/FormattedText\(\(\[string\]\[char\]0x6D4B\)/.test(ps1) &&
   /\$win\.Height = \[Math\]::Round\(\$lineHeight \* 2 \+ 24, 2\)/.test(ps1),
  'moyu.ps1: the strip height is not measured from two lines of the current typeface');
ok(/SetWindowPos\(IntPtr hWnd, IntPtr after/.test(ps1) &&
   /HWND_TOPMOST = new IntPtr\(-1\)/.test(ps1) &&
   /HWND_BOTTOM = new IntPtr\(1\)/.test(ps1),
  'moyu.ps1: the z-order helpers are gone');
ok(/wps\|wpp\|et\|wpspdf\|wpsoffice\|winword\|excel\|powerpnt\|outlook\|olk\|onenote/.test(ps1),
  'moyu.ps1: Office/WPS detection no longer lists the word processors');
ok(/\$win\.Topmost = \$true[\s\S]{0,160}?HWND_TOPMOST[\s\S]{0,900}?\$win\.Topmost = \$false[\s\S]{0,160}?HWND_BOTTOM/.test(ps1),
  'moyu.ps1: Office no longer keeps the strip on top / other apps no longer push it behind');
ok(/\$fgPid -eq \$script:hostPid/.test(ps1) && /\$track\.Stop\(\)/.test(ps1),
  'moyu.ps1: the strip no longer closes when the DSH host comes forward');
ok(/\[string\]::IsNullOrWhiteSpace\(\$Font\)/.test(ps1) &&
   /client-state\.json/.test(ps1) &&
   /\$state\.settings\.fontFamily/.test(ps1),
  'moyu.ps1: an older host (no -Font) no longer reads the saved editor settings, so the strip stays on 仿宋');
ok(/\$box\.CaretIndex = \$at/.test(ps1), 'moyu.ps1: the caret is never placed');
ok(/\$box\.Add_PreviewKeyDown/.test(ps1) && /Key\]::Tab/.test(ps1) && /0x3000/.test(ps1) &&
   /\$box\.SelectedText = \$pad/.test(ps1),
  'moyu.ps1: Tab still moves focus out of the strip instead of indenting');
ok(/\$box\.ScrollToEnd\(\)/.test(ps1),
  'moyu.ps1: opening at the end no longer scrolls the last line into view');
ok(/\$tail\.Trim\(\)\.Length -eq 0/.test(ps1),
  'moyu.ps1: a trailing newline still counts as a visible line (caret lands on the blank line)');
ok(/\$box\.ScrollToLine\(\[Math\]::Max\(0, \$line - 2\)\)/.test(ps1),
  'moyu.ps1: an explicit mid-chapter caret lost its two lines of context');
ok(/\$box\.Focus\(\) \| Out-Null/.test(ps1),
  'moyu.ps1: the box is never focused');
// R223c: 藏宿主只能在 Activated 里做 —— Loaded 时 Activate() 可能还没成功，
// 那一刻藏宿主等于把键盘交给别的程序，纸条就「亮着但没有插入点」。
const activatedAt = ps1.indexOf('$win.Add_Activated({');
const activated = activatedAt > 0 ? ps1.slice(activatedAt, ps1.indexOf('$win.ShowDialog()')) : '';
ok(activatedAt > 0, 'moyu.ps1: the host tuck no longer waits for Add_Activated');
ok(/ShowWindowAsync\(\$script:hostWindow, 0\)/.test(activated),
  'moyu.ps1: the host window is no longer sent to the background from Activated (SW_HIDE = 0)');
ok(/\$script:hostTucked/.test(activated), 'moyu.ps1: the tuck is no longer guarded to happen once');
ok(activated.indexOf('$box.Focus()') > activated.indexOf('ShowWindowAsync'),
  'moyu.ps1: the box must get the keyboard back after the host is tucked away');
ok(/ScrollToEnd\(\)/.test(activated),
  'moyu.ps1: the final re-focus can leave the end-of-chapter line off the bottom');
const loadedBlock = ps1.slice(ps1.indexOf('$win.Add_Loaded({'), activatedAt > 0 ? activatedAt : ps1.length);
ok(!/ShowWindowAsync/.test(loadedBlock),
  'moyu.ps1: Loaded must not hide the host (Activate() may not have taken yet)');
ok(!/ShowWindowAsync\(\$script:hostWindow, 9\)/.test(ps1) && !/hostMinimized/.test(ps1),
  'moyu.ps1: closing the strip must not restore the host window (SW_RESTORE = 9 is gone)');
ok(/\$win\.Add_Closing\(\{\s*\n\s*\$track\.Stop\(\)\s*\n\s*& \$save/.test(ps1),
  'moyu.ps1: the closing handler must still flush the draft');
const loadedAt = ps1.indexOf('$win.Add_Loaded({');
const showAt = ps1.indexOf('$win.ShowDialog()');
ok(loadedAt > 0 && showAt > loadedAt, 'moyu.ps1: the caret work must run from Add_Loaded before ShowDialog()');

// --- 5b. R236: a draft must survive a close/reload ---------------------------
const killAt = host.indexOf('child.kill()');
const commitAt = host.indexOf('commitPowershell(session.psOut, session)');
ok(commitAt > 0 && killAt > commitAt,
  'lib/moyu.js: close/kill must flush the last out.txt before terminating the strip');
ok(/persistPending\(session\);/.test(host) && /moyu-pending\.json/.test(host),
  'lib/moyu.js: a committed draft is no longer kept on disk for the next page load');
ok(/pending: true/.test(host) && /export function ack\(payload = \{\}\)/.test(host),
  'lib/moyu.js: poll/ack no longer hand back (and clear) an unacknowledged draft');
ok(/case 'moyu\.ack':/.test(routes) && /function moyuAck\(revision\)/.test(io),
  'the client/route no longer has a way to acknowledge a recovered draft');
const pollAt = app.indexOf('const pollMoyu = useCallback');
const pollBody = pollAt > 0 ? app.slice(pollAt, app.indexOf('}, [applyMoyuDraft]);', pollAt)) : '';
ok(/if \(moyuPollingRef\.current\) return;/.test(pollBody),
  'open-app.js: overlapping polls can apply an older revision after a newer one');
ok(/await applyMoyuDraft\(state, \{ live: !closed \}\);\s*\n\s*moyuRef\.current\.revision = revision;/.test(pollBody),
  'open-app.js: the revision is advanced before the text is saved (a failed write is never retried)');
ok(/await NW\.io\.moyu\.ack\(revision\)/.test(pollBody),
  'open-app.js: the host copy is never cleared, so every reload replays the old draft');
ok(/state = await NW\.io\.moyu\.poll\(0\)/.test(app) &&
   /Number\(row\.updatedAt\) > Number\(state\.at\) \+ 2000/.test(app),
  'open-app.js: a draft stranded by a reload is not recovered (or may clobber newer text)');
ok(/\[string\]\$StopFile = ''/.test(ps1) && /Test-Path -LiteralPath \$StopFile/.test(ps1) &&
   /\$stopWatch\.Add_Tick\(\{[\s\S]{0,240}?\$win\.Close\(\)/.test(ps1),
  'moyu.ps1: the host cannot ask the strip to close through Add_Closing');
ok(/'\-StopFile', own\.psStop/.test(host) && /await waitForExit\(child, 900\)/.test(host) &&
   /fs\.writeFileSync\(stop, '1'\)/.test(host),
  'lib/moyu.js: close() still kills the strip instead of waiting for its final flush');

// --- 6. the built bundle carries the client half -----------------------------
ok(/const caret = text\.replace\(\/\\s\+\$\/, ''\)\.length;/.test(bundle),
  'client.js: the built bundle still counts trailing whitespace as the end — rebuild before shipping');
ok(/caretSeed\(\) \{/.test(bundle), 'client.js: the built bundle predates caretSeed() — rebuild before shipping');
ok(/openMoyuPip\(\{ text, caret, chapterId: current\.id, title: current\.title, \.\.\.font \}\)/.test(bundle),
  'client.js: the built bundle does not thread the font into the PiP strip — rebuild');
ok(/fontFamily: String\(settings\.fontFamily/.test(bundle) && /\.\.\.font,/.test(bundle),
  'client.js: the built bundle predates the editor-font payload — rebuild');

if (problems.length) {
  console.error(`verify-moyu-focus: ${problems.length} problem(s), ${checks} checks`);
  for (const p of problems) console.error(`  ! ${p}`);
  process.exit(1);
}
console.log(`verify-moyu-focus: ${checks} passed, 0 failed`);
