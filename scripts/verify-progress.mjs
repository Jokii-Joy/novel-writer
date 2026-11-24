#!/usr/bin/env node
// R207: long jobs report how far they have got.
//
// Before this round the shell carried a `busy` string set by 导出 / 导出全部 /
// 导入 and rendered **nowhere** — clicking 导出 froze the UI with no sign of
// life at all. The strip that fixes it is easy to break silently: drop the
// CSS and it renders as plain text, forget the yield and React batches every
// step into one paint (bar jumps straight to the end), invent a total for the
// host phase and the bar lies.
//
// Static, so it runs on every build.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const src = join(root, 'client', 'src');

const app = readFileSync(join(src, '90-app.js'), 'utf8');
const ui = readFileSync(join(src, '40-ui.js'), 'utf8');
const built = process.argv[2] ? readFileSync(process.argv[2], 'utf8') : '';

const problems = [];
const ok = (cond, message) => { if (!cond) problems.push(message); };

function ruleAt(text, selector) {
  const at = text.indexOf(selector + '{');
  if (at < 0) return null;
  const end = text.indexOf('}', at);
  return end < 0 ? null : text.slice(at + selector.length + 1, end);
}

/** Slices one named function body out of the source (same trick as the
 *  mark-card verifier: brace matching that skips strings and comments). */
function bodyOf(text, name) {
  const at = text.indexOf('function ' + name + '(');
  if (at < 0) return null;
  const open = text.indexOf('{', at);
  if (open < 0) return null;
  let depth = 0;
  let i = open;
  let quote = '';
  while (i < text.length) {
    const ch = text[i];
    const next = text[i + 1];
    if (quote) {
      if (ch === '\\') { i += 2; continue; }
      if (ch === quote) quote = '';
      i += 1;
      continue;
    }
    if (ch === '/' && next === '/') { i = text.indexOf('\n', i); if (i < 0) break; continue; }
    if (ch === '/' && next === '*') { const end = text.indexOf('*/', i + 2); if (end < 0) break; i = end + 2; continue; }
    if (ch === '"' || ch === "'" || ch === '`') { quote = ch; i += 1; continue; }
    if (ch === '{') depth += 1;
    if (ch === '}') { depth -= 1; if (depth === 0) return text.slice(open + 1, i); }
    i += 1;
  }
  return null;
}

// ---- 1. the strip exists and can be styled --------------------------------
const wrap = ruleAt(ui, '.nw-prog-wrap');
const track = ruleAt(ui, '.nw-prog-track');
const fill = ruleAt(ui, '.nw-prog-fill');
ok(!!wrap, '40-ui.js 里没有 .nw-prog-wrap —— 进度条没有定位容器');
ok(!!track, '40-ui.js 里没有 .nw-prog-track —— 没有轨道就看不见进度');
ok(!!fill, '40-ui.js 里没有 .nw-prog-fill');
ok(!!fill && /background:/.test(fill), '.nw-prog-fill 没写底色，进度条会是一条透明的线');
ok(!wrap || /position:absolute/.test(wrap), '.nw-prog-wrap 必须绝对定位，否则会挤动正文');
ok(!wrap || /z-index:var\(--nw-z-toast\)/.test(wrap), '.nw-prog-wrap 的层级要和 toast 同级，否则会被稿纸压住');
// Indeterminate mode must be a real animation, and must respect the motion
// preference the rest of the app honours.
const indet = ui.indexOf('[data-indet="1"]');
ok(indet >= 0, '缺少 .nw-prog-fill[data-indet="1"] —— 不知道总数的任务没有形态');
ok(/@keyframes nw-prog-run/.test(ui), '缺少 nw-prog-run 关键帧，不定长条不会动');
ok(/prefers-reduced-motion[\s\S]{0,200}nw-prog-fill/.test(ui), '进度条没照顾 prefers-reduced-motion');

// The same overlay band carries the toast. A shrink-to-fit band whose children
// are percentage-width collapses to min-content — that is how "已导出 12 部作品"
// ended up wrapped in two lines. The band needs a real width.
const toastWrap = ruleAt(ui, '.nw-toast-wrap');
ok(!!toastWrap && /width:min\(/.test(toastWrap), '.nw-toast-wrap 没有明确宽度，toast 会被压成每行一个字');
const toastRule = ruleAt(ui, '.nw-toast');
ok(!!toastRule && /max-width:100%/.test(toastRule), '.nw-toast 的 max-width 必须相对明确宽度取 100%，百分比套百分比会塌缩');

// ---- 2. the component tells the truth ------------------------------------
const strip = bodyOf(app, 'ProgressStrip');
ok(!!strip, '90-app.js 里没有 ProgressStrip 组件');
ok(!!strip && /role: 'progressbar'/.test(strip), 'ProgressStrip 少了 role="progressbar"，读屏器读不出进度');
ok(!!strip && /'aria-valuenow'/.test(strip), 'ProgressStrip 少了 aria-valuenow');
ok(!!strip && /const indet = total <= 0/.test(strip), 'ProgressStrip 应当把「总数未知」当成不定长，不能假装知道百分比');
ok(!!strip && /indet \? '1' : '0'/.test(strip), 'ProgressStrip 没把不定长状态写到 data-indet 上');
ok(!!strip && /h\(ProgressStrip, \{ prog: prog \}\)/.test(app), '外壳没有渲染 <ProgressStrip>，进度条永远不会出现');

// ---- 3. every long job feeds it -------------------------------------------
const exportOne = app.slice(app.indexOf('setBusy(\'正在导出…\')'), app.indexOf('const exportAllNow'));
ok(/reportProgress\(/.test(exportOne), '导出单本没有报进度');
ok(/clearProgress\(\)/.test(exportOne), '导出单本结束后没有清掉进度条（会让它一直挂在屏幕上）');

const exportAll = app.slice(app.indexOf('const exportAllNow'), app.indexOf('// -------------------------------------------------------------- import --'));
ok(/reportProgress\('正在读取 0 \/ ' \+ books\.length/.test(exportAll), '导出全部没有把总册数告诉进度条');
ok(/reportProgress\('正在读取 ' \+ payloads\.length/.test(exportAll), '导出全部没有在每本书读完后推进计数');
ok(/await yieldFrame\(\)/.test(exportAll), '导出全部没有在册与册之间让出一次宏任务，进度条会被 React 批处理成一步');
ok(/reportProgress\('正在生成并打包/.test(exportAll), '导出全部在交给宿主打包时没有切换文案');

const importNow = app.slice(app.indexOf('const importNow'), app.indexOf('// ----------------------------------------------------------- callbacks --'));
ok(/reportProgress\('正在导入 0 \/ ' \+ files\.length/.test(importNow), '导入没有把文件总数告诉进度条');
ok(/reportProgress\('正在解析 '/.test(importNow), '导入没有报出正在解析哪个文件');
ok(/await yieldFrame\(\)/.test(importNow), '导入没有在文件与文件之间让出一次宏任务');
ok(/clearProgress\(\)/.test(importNow), '导入结束后没有清掉进度条');

// A total of 0 is the "unknown" sentinel; every call must pass a number, not
// undefined, or the bar silently switches shape mid-job. The arguments are
// counted with real paren matching — a regex stops at the first `)` inside
// `'第 ' + (i + 1)` and then reports a false failure.
function callsOf(text) {
  const out = [];
  let at = text.indexOf('reportProgress(');
  while (at >= 0) {
    let depth = 0;
    let i = at + 'reportProgress'.length;
    let quote = '';
    let args = '';
    for (; i < text.length; i += 1) {
      const ch = text[i];
      if (quote) {
        if (ch === '\\') { args += text.slice(i, i + 2); i += 1; continue; }
        if (ch === quote) quote = '';
        args += ch;
        continue;
      }
      if (ch === '"' || ch === "'" || ch === '`') { quote = ch; args += ch; continue; }
      if (ch === '(') { depth += 1; if (depth === 1) continue; }
      if (ch === ')') { depth -= 1; if (depth === 0) { break; } }
      args += ch;
    }
    let top = 0;
    let commas = 0;
    let q2 = '';
    for (let k = 0; k < args.length; k += 1) {
      const ch = args[k];
      if (q2) { if (ch === '\\') { k += 1; continue; } if (ch === q2) q2 = ''; continue; }
      if (ch === '"' || ch === "'" || ch === '`') { q2 = ch; continue; }
      if (ch === '(' || ch === '[' || ch === '{') top += 1;
      else if (ch === ')' || ch === ']' || ch === '}') top -= 1;
      else if (ch === ',' && top === 0) commas += 1;
    }
    out.push({ args: args.trim(), commas });
    at = text.indexOf('reportProgress(', i + 1);
  }
  return out;
}
const calls = callsOf(app);
ok(calls.length >= 6, '进度条的调用点太少（应覆盖导出、导出全部、导入）');
for (const call of calls) {
  ok(call.commas >= 2, 'reportProgress 必须同时给 done 与 total：' + call.args);
}

// ---- 4. the bundle really carries it -------------------------------------
if (built) {
  ok(/\.nw-prog-track\{/.test(built), '构建产物里没有 .nw-prog-track —— 忘了重新构建');
  ok(/function ProgressStrip/.test(built), '构建产物里没有 ProgressStrip');
}

if (problems.length === 0) {
  console.log('verify-progress: ok (' + calls.length + ' 处报数, 导出/导出全部/导入)');
} else {
  for (const line of problems) console.log('FAIL: ' + line);
  console.log('verify-progress: ' + problems.length + ' failed');
  process.exitCode = 1;
}
