#!/usr/bin/env node
// R239: the 摸鱼 strip was never security-audited. It is a tiny editor that opens
// during work hours and shows the *whole manuscript*, which makes it the most
// sensitive window the plugin owns: one bad IPC handler, one innerHTML, or one
// stray navigation and a chapter can leak or be overwritten with nothing.
//
// This audit pins the guarantees the code now relies on, in the same spirit as
// verify-moyu-focus/strip (static, runs on every build, no dependencies):
//   - the strip only talks to itself: context isolation, trusted sender checks,
//     no window.open, no navigation, no remote content, no HTML sinks;
//   - a page that has not received the manuscript yet can never submit an empty
//     draft over it (the "typed once before init, pressed Esc" empty-chapter bug);
//   - a strip whose host died stops being an always-on-top orphan and hands its
//     typed tail back through the pending file instead of %TEMP%;
//   - the PowerShell bridge cannot be steered by a value that looks like a
//     parameter, and the host/ps1 argument contract still matches.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const host = readFileSync(join(root, 'lib', 'moyu.js'), 'utf8');
const html = readFileSync(join(root, 'lib', 'moyu.html'), 'utf8');
const ps1 = readFileSync(join(root, 'lib', 'moyu.ps1'), 'utf8');
const preload = readFileSync(join(root, 'lib', 'moyu-preload.cjs'), 'utf8');
const ps1Bytes = readFileSync(join(root, 'lib', 'moyu.ps1'));

const problems = [];
let checks = 0;
const ok = (cond, message) => { checks += 1; if (!cond) problems.push(message); };

// --- 1. the Electron host: isolation, trusted senders, no way out ------------
ok(/function trusted\(event\) \{[\s\S]{0,160}?event\.sender === win\.webContents/.test(host),
  'lib/moyu.js: IPC messages are no longer tied to the strip window (trusted sender check gone)');
const ipcCfg = host.slice(host.indexOf('webPreferences: {'), host.indexOf('},', host.indexOf('webPreferences: {')));
ok(/contextIsolation: true/.test(ipcCfg), 'lib/moyu.js: contextIsolation is off — the preload can be clobbered by the page');
ok(/nodeIntegration: false/.test(ipcCfg), 'lib/moyu.js: nodeIntegration is on — the page can require() the filesystem');
ok(/setWindowOpenHandler\(\(\) => \(\{ action: 'deny' \}\)\)/.test(host),
  'lib/moyu.js: the strip can open a new window again');
ok(/on\('will-navigate', \(event\) => event\.preventDefault\(\)\)/.test(host),
  'lib/moyu.js: the strip can navigate away from moyu.html');
ok(/preload: path\.join\(HERE, 'moyu-preload\.cjs'\)/.test(host),
  'lib/moyu.js: the strip preload is no longer the packaged file');
ok(/loadFile\(path\.join\(HERE, 'moyu\.html'\)\)\.catch\(\(\) => \{\s*\n\s*hideAndCommit\(\);/.test(host),
  'lib/moyu.js: a failed page load leaves a window that reports open forever');
ok(/on\('render-process-gone'/.test(host),
  'lib/moyu.js: a crashed renderer leaves the session open forever');
ok(/revision: 1,/.test(host) && /open: !!\(\(win && !win\.isDestroyed\(\)\) \|\| psChild\)/.test(host),
  'lib/moyu.js: poll() no longer reports the strip lifetime');
ok(/fs\.writeFileSync\(tmp, JSON\.stringify\(payload\), 'utf8'\)/.test(host) &&
   /fs\.renameSync\(tmp, file\)/.test(host),
  'lib/moyu.js: the pending draft is no longer written atomically');
ok(/export function dispose\(\)/.test(host), 'lib/moyu.js: dispose() is gone');
ok(/writeFileSync\(stop, '1'\)/.test(host) && /waitForExit\(child, 900\)/.test(host),
  'lib/moyu.js: close() kills the strip instead of letting it flush');
ok(/'-StopFile', own\.psStop/.test(host), 'lib/moyu.js: the graceful-close sentinel is not passed to the strip');
ok(!/console\.(log|info|warn|error|debug)/.test(host),
  'lib/moyu.js: the host logs — anything it prints can carry manuscript text');
ok(!/\beval\(|new Function\(|createServer|\.listen\(|require\('ws'\)|new WebSocket/.test(host),
  'lib/moyu.js: the host gained a shell/HTTP/WS surface it does not need');
ok(/stdio: 'ignore'/.test(host) && /windowsHide: true/.test(host),
  'lib/moyu.js: the PowerShell process can inherit stdio / flash a console again');

// --- 2. nothing typed before the manuscript arrives may overwrite it --------
ok(/ready: false,/.test(host), 'lib/moyu.js: a fresh session starts ready — a draft can land before init');
ok(/\n\s+session\.ready = true;/.test(host), 'lib/moyu.js: nw-moyu:init never marks the session ready');
ok(/ipcMain\.on\('nw-moyu:draft', \(event, text\) => \{\s*\n\s*if \(!trusted\(event\) \|\| !session\) return;\s*\n\s*\/\/[^\n]*\n\s*if \(!session\.ready\) return;/.test(host),
  'lib/moyu.js: a draft sent before init is accepted');
ok(/hideAndCommit\(session && !session\.ready \? undefined : text\)/.test(host),
  'lib/moyu.js: Esc before init commits the empty box over the chapter');

// --- 3. the page: no HTML sink, no remote content, no early commit ---------
ok(!/\.innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\(|new Function/.test(html),
  'lib/moyu.html: an HTML/JS sink was added — manuscript text must only reach editor.value');
ok(!/https?:\/\//.test(html) && !/<script[^>]+src=/i.test(html) && !/<link/i.test(html) &&
   !/@import|fetch\(|XMLHttpRequest/.test(html),
  'lib/moyu.html: the strip can load remote content again');
ok(/http-equiv="Content-Security-Policy"/.test(html) && /default-src 'none'/.test(html),
  'lib/moyu.html: the CSP that pins the page to its own inline code is missing');
ok(/let ready = false;/.test(html), 'lib/moyu.html: the page no longer gates commits on init');
ok(/if \(!alive \|\| !ready\) return;/.test(html), 'lib/moyu.html: commitInput sends drafts before init');
ok(/window\.moyu\.hide\(ready \? editor\.value : undefined\)/.test(html),
  'lib/moyu.html: hide() sends the empty box before init');
ok(/if \(!ready\) return;[\s\S]{0,120}?window\.moyu\.draft\(editor\.value\)/.test(html.slice(html.indexOf("addEventListener('beforeunload'"))),
  'lib/moyu.html: beforeunload pushes the empty box during init');
ok(/if \(window\.moyu\) window\.moyu\.hide\(\);[\s\S]{0,140}?window\.close\(\);/.test(html),
  'lib/moyu.html: a failed init leaves an empty, typable box over the chapter');
ok(!/editor\.value = '';/.test(html), 'lib/moyu.html: init failure still replaces the editor with an empty string');
ok(/editor\.setSelectionRange\(at, at\)/.test(html) && /const at = Math\.max\(0, Math\.min\(len,/.test(html),
  'lib/moyu.html: the caret is clamped against the loaded text');
ok(/if \(state && typeof state\.text === 'string'\) editor\.value = state\.text;/.test(html),
  'lib/moyu.html: the manuscript is no longer what init() writes into the box');

// --- 4. the preload exposes exactly the three channels ---------------------
const channels = [...preload.matchAll(/ipcRenderer\.(?:send|invoke)\('([^']+)'/g)].map((m) => m[1]).sort();
ok(channels.join(',') === 'nw-moyu:draft,nw-moyu:hide,nw-moyu:init',
  'lib/moyu-preload.cjs: the bridge surface changed — ' + channels.join(','));
ok(/contextBridge\.exposeInMainWorld\('moyu'/.test(preload),
  'lib/moyu-preload.cjs: the API is no longer exposed through contextBridge');
ok(!/ipcRenderer\.(on|sendSync|sendToHost)/.test(preload),
  'lib/moyu-preload.cjs: the page can subscribe to arbitrary IPC again');
ok(!/require\('node:fs'\)|require\('electron'\)\.remote/.test(preload),
  'lib/moyu-preload.cjs: the preload pulls filesystem access into the page');

// --- 5. the PowerShell bridge: no parameter smuggling, no orphan -----------
const spawnBlock = host.slice(host.indexOf('spawn(POWERSHELL, ['), host.indexOf('], { windowsHide: true'));
const hostFlags = [...spawnBlock.matchAll(/-([A-Za-z]+)'/g)].map((m) => m[1]);
const exeFlags = new Set(['NoProfile', 'STA', 'ExecutionPolicy', 'File']);
const scriptFlags = [...new Set(hostFlags.filter((f) => !exeFlags.has(f)))].sort();
// The param block is the only place a caller can bind a flag; function
// signatures such as ConvertTo-WpfFont([string]$css) also match the type
// pattern, so slice up to the closing ")" of param(...).
const paramBlock = ps1.slice(ps1.indexOf('param('), ps1.indexOf('\n)') + 2);
const paramNames = [...paramBlock.matchAll(/\[(?:string|int|double|switch)\]\$(\w+)/g)].map((m) => m[1]);
ok(scriptFlags.every((f) => paramNames.includes(f)),
  'lib/moyu.js: the host passes a flag moyu.ps1 does not declare — ' +
  scriptFlags.filter((f) => !paramNames.includes(f)).join(','));
const declared = paramNames.filter((n) => n !== 'SelfTest').sort();
ok(declared.join(',') === scriptFlags.join(','),
  'lib/moyu.js/moyu.ps1: the argument contract and the script no longer match — host ' +
  scriptFlags.join(',') + ' / ps1 ' + declared.join(','));
ok(/'-OwnerPid', String\(process\.pid\)/.test(host), 'lib/moyu.js: the strip no longer learns its owner pid');
ok(/'-PendingFile', pendingPath\(\)/.test(host), 'lib/moyu.js: the strip is not told where to hand the tail back');
ok(/-PendingFile[\s\S]{0,120}?-ChapterId[\s\S]{0,120}?-NovelId/.test(spawnBlock) ||
   /-ChapterId[\s\S]{0,120}?-NovelId/.test(spawnBlock),
  'lib/moyu.js: the strip is not told which chapter the draft belongs to');
ok(/startsWith\('-'\) \? ' ' \+ text : text/.test(host) &&
   /function titleOf\(value\) \{[\s\S]{0,400}?startsWith\('-'\)/.test(host),
  'lib/moyu.js: a chapter title starting with "-" can still be parsed as a ps1 parameter');
ok(/function fontOf\(value\) \{[\s\S]{0,400}?startsWith\('-'\)/.test(host),
  'lib/moyu.js: a font stack starting with "-" can still be parsed as a ps1 parameter');

ok(/\[string\]\$OwnerPid = ''/.test(ps1) && /\[string\]\$PendingFile = ''/.test(ps1) &&
   /\[string\]\$ChapterId = ''/.test(ps1) && /\[string\]\$NovelId = ''/.test(ps1),
  'lib/moyu.ps1: the owner/pending arguments have no safe defaults for older hosts');
ok(/Get-Process -Id \$script:ownerPid -ErrorAction SilentlyContinue/.test(ps1),
  'lib/moyu.ps1: the strip no longer notices that its host is gone');
ok(/Save-NwPendingDraft\r?\n\s+\$track\.Stop\(\)\r?\n\s+\$win\.Close\(\)/.test(ps1),
  'lib/moyu.ps1: the orphaned strip no longer hands the draft back before closing');
const pendingFn = ps1.slice(ps1.indexOf('function Save-NwPendingDraft {'), ps1.indexOf('if ($script:ownerPid -gt 0)'));
ok(['text', 'chapterId', 'novelId', 'title', 'at', 'revision'].every((key) =>
  new RegExp('\\b' + key + '\\s*=').test(pendingFn)),
  'lib/moyu.ps1: the recovered draft no longer carries the fields the client needs');
ok(/WriteAllText\(\$PendingFile, \(\$payload \| ConvertTo-Json -Compress\), \$utf8\)/.test(ps1),
  'lib/moyu.ps1: the pending draft is not written as UTF-8 JSON');
ok(/New-Object System\.Text\.UTF8Encoding\(\$false\)/.test(ps1) &&
   /ReadAllText\(\$In, \$utf8\)/.test(ps1) &&
   /\$save = \{\s*\n\s*try \{ \[IO\.File\]::WriteAllText\(\$Out, \$box\.Text, \$utf8\) \}/.test(ps1),
  'lib/moyu.ps1: the manuscript is no longer read/written as BOM-less UTF-8');
ok(!/Invoke-Expression|\biex\b|DownloadString|Invoke-WebRequest|Start-Process/.test(ps1),
  'lib/moyu.ps1: the strip gained a download/exec surface');
ok(ps1Bytes[0] !== 0xef && ps1Bytes[1] !== 0xbb,
  'lib/moyu.ps1: a UTF-8 BOM was added — PS 5.1 would read the file as ANSI');
ok(/\r\n/.test(ps1) && !/[^\r]\n/.test(ps1),
  'lib/moyu.ps1: line endings are mixed (the file ships as CRLF)');

// --- 6. pure helpers: clamps and the "-" guard -----------------------------
function grab(source, header) {
  const start = source.indexOf(header);
  if (start < 0) return null;
  let depth = 0;
  for (let i = source.indexOf('{', start); i < source.length; i += 1) {
    if (source[i] === '{') depth += 1;
    else if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(start, i + 1);
    }
  }
  return null;
}
const helperNames = ['textOf', 'titleOf', 'fontOf', 'fontSizeOf', 'caretOf'];
const helperSrc = helperNames.map((name) => grab(host, 'function ' + name + '(value) {'));
const maxTextSrc = (host.match(/const MAX_TEXT = ([^;]+);/) || [])[1];
ok(helperSrc.every(Boolean) && !!maxTextSrc, 'lib/moyu.js: a strip helper could not be read for unit tests');
let h = null;
let maxText = null;
try {
  maxText = new Function('return ' + maxTextSrc)();
  h = new Function('MAX_TEXT',
    helperSrc.join('\n') + '\nreturn { ' + helperNames.join(', ') + ' };')(maxText);
} catch (err) {
  problems.push('lib/moyu.js: the strip helpers cannot be loaded in isolation — ' + err.message);
  checks += 1;
}
ok(!!h, 'lib/moyu.js: helper unit tests could not run');
if (h) {
  ok(h.caretOf(undefined) === null && h.caretOf(NaN) === null && h.caretOf(Infinity) === null,
    'caretOf(): a missing caret must mean "end of chapter" (null), not offset 0');
  ok(h.caretOf('12.9') === 12 && h.caretOf(-5) === 0, 'caretOf(): the caret is not floored/clamped');
  ok(h.fontSizeOf(undefined) === 20 && h.fontSizeOf(5) === 11 && h.fontSizeOf(99) === 42,
    'fontSizeOf(): the strip font can leave 11..42');
  ok(h.fontSizeOf('20.56') === 20.6, 'fontSizeOf(): font sizes are no longer rounded to 0.1px');
  ok(h.textOf(null) === '' && h.textOf('a'.repeat(1024)).length === 1024,
    'textOf(): tiny input is mangled');
  ok(h.textOf('a'.repeat(maxText + 5)).length === maxText, 'textOf(): the 2MB manuscript cap is gone');
  ok(h.titleOf('-Out') === ' -Out' && h.titleOf('第 1 章 - 起') === '第 1 章 - 起',
    'titleOf(): a "-" title is not kept a plain string');
  ok(h.titleOf('x'.repeat(300)).length === 160, 'titleOf(): the 160-char cap is gone');
  ok(h.fontOf('-apple-system, BlinkMacSystemFont') === ' -apple-system, BlinkMacSystemFont',
    'fontOf(): a "-" font stack is not kept a plain string');
  ok(h.fontOf('a\r\nb') === 'a  b' && h.fontOf(undefined) === '',
    'fontOf(): CR/LF is no longer flattened before the stack reaches the strip');
  ok(h.fontOf('x'.repeat(999)).length === 400, 'fontOf(): the 400-char cap is gone');
}

// --- report ----------------------------------------------------------------
for (const message of problems) console.log('  FAIL ' + message);
if (problems.length) {
  console.log(`verify-moyu-audit: ${problems.length} failed of ${checks}`);
  process.exit(1);
}
console.log(`verify-moyu-audit: ${checks} passed, 0 failed`);
