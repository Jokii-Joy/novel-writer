#!/usr/bin/env node
/**
 * R209: 接受标注之后，Ctrl+Z 要把标注也带回来。
 *
 *   node scripts/verify-mark-undo.mjs [bundle]
 *
 * 接受一条删除线会走 replaceRange → execCommand（R191 已经让它可撤销），
 * 但那条标注的数据库行是**当场删掉**的。于是撤销只把字还给你，纸上的线、
 * 页边的签、以及那句「这里删了两个字」的批注永久消失。
 *
 * 修法：裁决之前记下整章原文，撤销落到那份原文上时把标注按原 id 重新挂回去。
 * 这条链路没有返回值，所以第 1 组读源码契约（谁记、谁清、谁恢复、上限多少），
 * 第 2 组把匹配规则抠出来真跑（最新一条优先、没有命中返回 -1）。
 *
 * 浏览器那一半（execCommand 的删除是否可撤销、撤销是否真的发 input 事件）
 * 由探针 .probe/undo.html 在真 Chrome 里验过：
 *   {"deleted":true,"shorter":true,"inputEvents":2,"undoneBackToOld":true}
 */
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const target = process.argv[2] ? resolve(process.argv[2]) : join(root, 'client', 'client.js');
const code = readFileSync(target, 'utf8');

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
function sourceOf(name) {
  const at = code.indexOf('function ' + name + '(');
  assert(at >= 0, 'bundle 里找不到 function ' + name);
  return at;
}

// ---------------------------------------------------------------------------
// 1. source contracts
// ---------------------------------------------------------------------------
check('裁决前记下整章原文，且只对「接受」和「会改字」的标注记', () => {
  const at = sourceOf('decideMarkOf');
  const body = code.slice(at, at + 1600);
  assert(
    /const before = ta && accept && kind !== 'underline' \? ta\.value : ''/.test(body),
    'decideMarkOf 没有在改文本之前取 before（或条件写错了）',
  );
  assert(/rememberAccepted\(row, before\)/.test(body), '接受之后没有记住这条标注');
  const removeAt = body.indexOf('removeMarkOf(id)');
  const rememberAt = body.indexOf('rememberAccepted(row, before)');
  assert(removeAt >= 0 && rememberAt > removeAt, 'rememberAccepted 必须在 removeMarkOf 之后（否则行已经没了）');
});

check('记忆有上限，不会无限堆', () => {
  const body = code.slice(sourceOf('rememberAccepted'), sourceOf('rememberAccepted') + 500);
  assert(/list\.push\(\{ row: row, before: before \}\)/.test(body), 'rememberAccepted 没有把 (row, before) 入栈');
  assert(/while \(list\.length > ACCEPTED_UNDO_MAX\) list\.shift\(\)/.test(body), '记忆没有上限');
  assert(/const ACCEPTED_UNDO_MAX = 4;/.test(code), 'ACCEPTED_UNDO_MAX 常量没了');
});

check('撤销时按原 id 重新挂回，并重画正文与页边签', () => {
  const body = code.slice(sourceOf('restoreAcceptedMarks'), sourceOf('restoreAcceptedMarks') + 1700);
  assert(/acceptedUndoIndex\(list, text\)/.test(body), '没有用匹配规则找该恢复哪一条');
  assert(/list\.splice\(at, 1\)\[0\]\.row/.test(body), '恢复之后没有把记忆出栈（会重复恢复）');
  assert(/rows\.concat\(\[row\]\)/.test(body), '没有把标注挂回本地列表');
  assert(/propsRef\.current\.onMarkCreate/.test(body), '没有把它重新交给 app 持久化');
  assert(/rebuildHighlights\(\)/.test(body), '没有重画下划线');
  assert(/scheduleGutter\(\)/.test(body), '没有重画页边签');
});

check('input 事件里触发恢复（原生撤销也走 input）', () => {
  const body = code.slice(sourceOf('handleInput'), sourceOf('handleInput') + 700);
  assert(
    /if \(acceptedUndoRef\.current\.length\) restoreAcceptedMarks\(\)/.test(body),
    'handleInput 没有调用 restoreAcceptedMarks',
  );
});

check('切章清空记忆，不让上一章的 before 命中下一章', () => {
  const at = code.indexOf('acceptedUndoRef.current = [];');
  assert(at > 0, '切章时没有清空 acceptedUndoRef');
  const before = code.slice(Math.max(0, at - 400), at);
  assert(/highlightsRef\.current = \[\];/.test(before), '这段清理不在切章 effect 里（位置可疑）');
});

check('接受删除线仍然走可撤销的 replaceRange', () => {
  const body = code.slice(sourceOf('decideMarkOf'), sourceOf('decideMarkOf') + 1600);
  assert(/replaceRange\(start, end, ''\)/.test(body), '删除线接受没有走 replaceRange');
  const rangeBody = code.slice(sourceOf('replaceRange'), sourceOf('replaceRange') + 900);
  assert(/document\.execCommand\('delete'/.test(rangeBody), 'replaceRange 的删除不再可撤销');
});

// ---------------------------------------------------------------------------
// 2. the matching rule, run for real
// ---------------------------------------------------------------------------
/**
 * Pull `function name(...) { ... }` out of the bundle verbatim (参数表不能丢：
 * 只留函数体会让 new Function 把 body 当参数表解析)。
 */
function grab(name) {
  const at = sourceOf(name);
  const open = code.indexOf('{', code.indexOf('(', at));
  let depth = 0;
  let i = open;
  let quote = '';
  for (; i < code.length; i += 1) {
    const ch = code[i];
    if (quote) {
      if (ch === '\\') i += 1;
      else if (ch === quote) quote = '';
    } else if (ch === "'" || ch === '"' || ch === '`') quote = ch;
    else if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) break;
    }
  }
  assert(i > open, '没能取到 ' + name + ' 的函数体');
  return code.slice(at, i + 1);
}

const acceptedUndoIndex = new Function(grab('acceptedUndoIndex') + '\nreturn acceptedUndoIndex;')();

check('没有记忆时返回 -1', () => {
  assert(acceptedUndoIndex([], '正文') === -1, '空列表不该命中');
  assert(acceptedUndoIndex(null, '正文') === -1, 'null 列表不该命中');
});

check('只有文本回到「裁决之前」才算撤销', () => {
  const list = [{ row: { id: 'a' }, before: '原文' }];
  assert(acceptedUndoIndex(list, '原文') === 0, '回到原文却没有命中');
  assert(acceptedUndoIndex(list, '原文改了一半') === -1, '文本没回到原样就命中了');
});

check('同一份原文的多条记忆，取最新的一条', () => {
  const list = [
    { row: { id: 'old' }, before: '原文' },
    { row: { id: 'new' }, before: '原文' },
  ];
  assert(acceptedUndoIndex(list, '原文') === 1, '没有取最新的一条');
});

console.log('');
if (problems.length) {
  console.log(`结果: ${passed} 通过, ${problems.length} 失败`);
  process.exit(1);
}
console.log(`结果: ${passed} 通过, 0 失败`);
