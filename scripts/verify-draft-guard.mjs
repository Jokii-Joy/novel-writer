#!/usr/bin/env node
/**
 * R208: 两条「数据已经没了」的路，都不能只靠肉眼验。
 *
 *   node scripts/verify-draft-guard.mjs [bundle]
 *
 * 1. 「全部替换」把整章换掉再立刻 flushNow 落盘；老实现是 `ta.value = text`，
 *    浏览器不记录赋值，Ctrl+Z 救不回来。现在必须走 execCommand('insertText')
 *    在一段全选的文本上换，这样原生撤销栈里有一份「换之前」。
 *
 * 2. 打开章节时，localStorage 里的草稿过去无条件覆盖磁盘正文：同步、恢复版本、
 *    另一个标签页都能让磁盘比草稿新，而草稿照样盖上去。现在草稿里存了它所基于
 *    的那份正文的签名（`base`），draftVerdict 只在这份签名对得上（或是 R208 之前
 *    的老草稿、但比行新）时才放行，放不放行都要告诉 app。
 *
 * 第 1 组读源码契约，第 2 组把随 bundle 出厂的 textSig / draftVerdict 抠出来真跑。
 */
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const target = process.argv[2] ? resolve(process.argv[2]) : join(root, 'client', 'client.js');
const code = readFileSync(target, 'utf8');
const NL = String.fromCharCode(10);

let passed = 0;
const problems = [];
function check(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`  ok   ${name}`);
  } catch (error) {
    problems.push(`${name}: ${error && error.message ? error.message : error}`);
    console.log(`  FAIL ${name}`);
    console.log(`       ${error && error.message ? error.message : error}`);
  }
}
function assert(cond, message) {
  if (!cond) throw new Error(message);
}
function has(needle) {
  return code.indexOf(needle) >= 0;
}
/** Start offset of `function name(` — the bundle keeps one copy of each. */
function sourceOf(name) {
  const at = code.indexOf('function ' + name + '(');
  assert(at >= 0, 'bundle 里找不到 function ' + name);
  return at;
}
/** End (exclusive) of the braces that open after `from`, ignoring strings/comments. */
function braceEnd(from) {
  let depth = 0;
  let i = from;
  let quote = '';
  while (i < code.length) {
    const ch = code[i];
    const next = code[i + 1];
    if (quote) {
      if (ch === '\\') i += 1;
      else if (ch === quote) quote = '';
    } else if (ch === '/' && next === '/') {
      const nl = code.indexOf(NL, i);
      i = nl < 0 ? code.length : nl;
      continue;
    } else if (ch === '/' && next === '*') {
      const end = code.indexOf('*/', i + 2);
      i = end < 0 ? code.length : end + 1;
    } else if (ch === "'" || ch === '"' || ch === '`') {
      quote = ch;
    } else if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return i + 1;
    }
    i += 1;
  }
  throw new Error('花括号没配上');
}
function grab(name) {
  const start = sourceOf(name);
  const open = code.indexOf('{', start);
  const end = braceEnd(open);
  const body = code.slice(open, end);
  // Keep the real parameter list: the bodies read their arguments by name.
  const params = code.slice(code.indexOf('(', start), open);
  return 'function ' + name + params + body;
}
/** Wraps the extracted declaration so it can be called from here. */
function load1(name, deps) {
  const names = Object.keys(deps || {});
  const values = names.map((key) => deps[key]);
  const src = grab(name);
  return new Function(names.join(','), src + ';return ' + name + ';')(...values);
}

// ---------------------------------------------------------------------------
// 1. source contracts
// ---------------------------------------------------------------------------
check('「全部替换」走 replaceWholeText，不再直接赋值', () => {
  const at = code.indexOf('function replaceAll(');
  assert(at >= 0, '找不到 replaceAll');
  const body = code.slice(at, code.indexOf('function handleInput(', at));
  assert(!/setEditorText\(out/.test(body), 'replaceAll 又在直接 setEditorText（Ctrl+Z 救不回来）');
  assert(/replaceWholeText\(out/.test(body), 'replaceAll 没有走 replaceWholeText');
});

check('replaceWholeText 用 execCommand 造一个可撤销的编辑单元', () => {
  const src = grab('replaceWholeText');
  assert(/document\.execCommand\('insertText'/.test(src), '没有走 execCommand insertText');
  assert(/setSelectionRange\(0, ta\.value\.length\)/.test(src), '没有先全选再替换（那样只会插在光标处）');
  assert(/setEditorText\(text, selStart, selEnd\)/.test(src), 'execCommand 不可用时没有回退');
});

check('两条整章替换路径共用 settleFullReplace 的记账', () => {
  const setSrc = grab('setEditorText');
  const wholeSrc = grab('replaceWholeText');
  assert(/settleFullReplace\(ta, text, selStart, selEnd\)/.test(setSrc), 'setEditorText 没有走 settleFullReplace');
  assert(/settleFullReplace\(ta, text, selStart, selEnd\)/.test(wholeSrc), 'replaceWholeText 没有走 settleFullReplace');
  const settle = grab('settleFullReplace');
  assert(/dirtyRef\.current = true/.test(settle), 'settleFullReplace 不标脏（状态栏会说已保存）');
  assert(/scheduleSave\(\)/.test(settle), 'settleFullReplace 不排保存');
  assert(/rebuildHighlights\(\)/.test(settle), 'settleFullReplace 不重画标注');
});

check('草稿写入带上它所基于的正文签名', () => {
  const src = grab('writeDraftFor');
  assert(/record\.base = textSig\(baseText\)/.test(src), 'writeDraftFor 不再记录 base');
  // R247: draft timestamps moved to epoch ms so a draft written just before a
  // reload still compares correctly against `savedAt` (performance.now resets).
  assert(/at: Date\.now\(\)/.test(src), 'writeDraftFor 不再记录时间');
  const now = grab('writeDraftNow');
  assert(/writeDraftFor\(id, ta\.value, lastSavedRef\.current\)/.test(now), 'writeDraftNow 不再把基准正文交给 writeDraftFor');
});

check('读草稿时把 base 一起读出来', () => {
  const src = grab('readDraft');
  assert(/base: typeof parsed\.base === 'string'/.test(src), 'readDraft 丢掉了 base');
});

check('开章时按 draftVerdict 裁断，并能通知 app', () => {
  const at = code.indexOf('const verdict = draftVerdict(');
  assert(at >= 0, '开章路径没有调用 draftVerdict');
  const around = code.slice(at, at + 900);
  assert(/dropDraft\(nextId\)/.test(around), '过期的草稿没有被丢掉');
  assert(/onDraft/.test(around), '恢复/拒收都没有通知 app（还是静默的）');
  assert(/verdict === 'recover' \? draft\.text : text/.test(around), '正文取值没有跟着裁断走');
});

check('app 侧把草稿结论说出来', () => {
  assert(has('onDraft: (info) =>'), '90-app.js 没有接 onDraft');
  assert(has('磁盘上的正文比草稿新'), '没有「草稿过期」的提示文案');
  assert(has('已恢复未保存的草稿'), '没有「已恢复」的提示文案');
  assert(has('const clockOf = (ms) =>'), '没有 clockOf，提示里给不出时间');
});

// ---------------------------------------------------------------------------
// 2. the shipped functions, run for real
// ---------------------------------------------------------------------------
const textSig = load1('textSig');
const draftVerdict = load1('draftVerdict', { textSig });

check('textSig 稳定、且不同正文签名不同', () => {
  const a = textSig('第一章 风起');
  const b = textSig('第一章 风起');
  const c = textSig('第一章 风起。');
  assert(a === b, '同一段文字算出了不同签名');
  assert(a !== c, '不同正文算出了相同签名');
  assert(typeof a === 'string' && a.indexOf(':') > 0, '签名格式不是 len:hash');
  assert(textSig('') === '0:811c9dc5', '空文本的签名变了：' + textSig(''));
});

check('草稿与磁盘一致时什么都不做', () => {
  assert(draftVerdict(null, '正文', 0) === 'none', '没有草稿却不是 none');
  assert(draftVerdict({ text: '' }, '正文', 0) === 'none', '空草稿却不是 none');
  assert(draftVerdict({ text: '正文', at: 1, base: textSig('正文') }, '正文', 0) === 'none', '与磁盘相同的草稿不该恢复');
});

check('草稿基于这份正文时才恢复', () => {
  const disk = '她推开门，雨还在下。';
  const draft = { text: disk + '他把伞收起来。', at: 5, base: textSig(disk) };
  assert(draftVerdict(draft, disk, 0) === 'recover', '对得上的草稿被拒了');
});

check('磁盘被改写过的旧草稿不再覆盖它', () => {
  const disk = '她推开门，雨还在下。他把伞收起来。'; // 同步/恢复版本之后的正文
  const draft = { text: '她推开门，雨还', at: 5, base: textSig('她推开门，雨还') };
  assert(draftVerdict(draft, disk, 9) === 'stale', '旧草稿仍然会盖掉新正文');
});

check('老草稿（没有 base）回退到和 updatedAt 比时间', () => {
  const draft = { text: '更长的正文', at: 200 };
  assert(draftVerdict(draft, '正文', 100) === 'recover', '比行新的老草稿被拒了');
  assert(draftVerdict(draft, '正文', 300) === 'stale', '比行旧的老草稿被恢复了');
  assert(draftVerdict(draft, '正文', 0) === 'recover', '没有 updatedAt 时老草稿被无端拒了');
});

console.log('');
if (problems.length) {
  console.log(`结果: ${passed} 通过, ${problems.length} 失败`);
  process.exit(1);
}
console.log(`结果: ${passed} 通过, 0 失败`);
