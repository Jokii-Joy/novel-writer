#!/usr/bin/env node
/**
 * R212: 全书搜索——按章分组的结果列表、点一下就跳过去、以及「整本替换」。
 *
 *   node scripts/verify-book-search.mjs [bundle]
 *
 * 这一轮容易退化的地方是**顺序**，肉眼看不出来：
 *   1. 整本替换必须先存版本快照、再写正文、再按同一份 diff 平移标注。顺序
 *      颠倒一次，用户就只丢一次数据。
 *   2. 跳转是「先换章、再落光标」，而且换章前要把当前章的缓冲存盘——否则刚
 *      敲的字还没进库，搜出来的是旧文本。
 *   3. 全书替换可能写到正在打开的那一章，纸面上的缓冲必须同步成新文本，不然
 *      下一次自动保存会用旧缓冲把它盖回去。
 * 四个纯函数（命中、摘要、替换、diff）直接抠出来喂数据跑，剩下的查接线。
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
function ruleBody(selector) {
  const at = code.indexOf('\n' + selector + '{');
  assert(at >= 0, 'bundle 里找不到样式规则 ' + selector);
  const end = code.indexOf('}', at);
  assert(end > at, '样式规则 ' + selector + ' 没有闭合');
  return code.slice(at, end + 1);
}
function fnAt(name) {
  const forms = [
    'function ' + name + '(',
    'const ' + name + ' = (',
    'const ' + name + ' = async (',
    'const ' + name + ' = function',
    'const ' + name + ' = async function',
    'const ' + name + ' = React.useCallback(',
    // 90-app.js 把 useCallback 解构出来了，所以写法是 useCallback( 而不是 React.useCallback(。
    'const ' + name + ' = useCallback(',
  ];
  for (const form of forms) {
    const at = code.indexOf(form);
    if (at >= 0) return at;
  }
  throw new Error('bundle 里找不到 ' + name);
}
// 花括号配对：跳过字符串、模板串与注释，取完整的函数源码。
function grab(name) {
  const start = fnAt(name);
  const open = code.indexOf('{', start);
  assert(open > start, name + ' 没有函数体');
  let depth = 0;
  let quote = '';
  for (let i = open; i < code.length; i += 1) {
    const ch = code[i];
    const next = code[i + 1];
    if (quote) {
      if (ch === '\\') i += 1;
      else if (ch === quote) quote = '';
      continue;
    }
    if (ch === '/' && next === '/') {
      const nl = code.indexOf('\n', i);
      i = nl < 0 ? code.length : nl;
      continue;
    }
    if (ch === '/' && next === '*') {
      const close = code.indexOf('*/', i + 2);
      i = close < 0 ? code.length : close + 1;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
      continue;
    }
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return code.slice(start, i + 1);
    }
  }
  throw new Error(name + ' 的函数体没有闭合');
}
function evalWith(source, names, scope) {
  const keys = Object.keys(scope);
  const values = keys.map((k) => scope[k]);
  const body = source + '\nreturn {' + names.join(',') + '};';
  // eslint-disable-next-line no-new-func
  return new Function(keys.join(','), body)(...values);
}
function between(hay, needle, label) {
  const at = hay.indexOf(needle);
  assert(at >= 0, '找不到 ' + label);
  return at;
}

// ---------------------------------------------------------------------------
// 1. 接线
// ---------------------------------------------------------------------------
check('对话框注册了，四个纯函数也挂在 NW 上', () => {
  assert(/NW\.dialogs\.BookSearch = function BookSearch\(props\)/.test(code), 'bundle 里没有 NW.dialogs.BookSearch');
  assert(/NW\.bookSearchUtils = \{/.test(code), '四个纯函数没有挂到 NW.bookSearchUtils');
});

check('编辑器：查找条上多一颗「全书」，Ctrl+Shift+F 排在 Ctrl+F 前面', () => {
  assert(/onBookSearch = typeof p\.onBookSearch === 'function'/.test(code), '编辑器没有接 onBookSearch');
  const shift = between(code, "if (meta && ev.shiftKey && (ev.key === 'f' || ev.key === 'F')) {", 'Ctrl+Shift+F 分支');
  const plain = between(code, "if (meta && (ev.key === 'f' || ev.key === 'F')) {", 'Ctrl+F 分支');
  assert(shift < plain, 'Ctrl+Shift+F 必须写在 Ctrl+F 前面，否则 Shift 会被吞掉');
  assert(/NW\.t\('全书'\)/.test(code), '查找条上没有「全书」按钮');
});

check('app：开框前先 flush，跳转先换章再落光标', () => {
  const src = grab('openBookSearch');
  assert(/flushEditor\(\)/.test(src), 'openBookSearch 没有先 flushEditor，搜到的会是旧文本');
  assert(/kind: 'bookSearch'/.test(src), 'openBookSearch 没有打开 bookSearch 对话框');
  const reveal = grab('revealBookHit');
  const selectAt = between(reveal, 'await selectChapter(', 'revealBookHit 里的 selectChapter');
  const jumpAt = between(reveal, 'setJumpTo(', 'revealBookHit 里的 setJumpTo');
  assert(selectAt < jumpAt, '必须先 await selectChapter 再 setJumpTo');
  assert(/nonce: Date\.now\(\)/.test(reveal), 'jumpTo 没带 nonce，编辑器分不清是不是新的一次');
});

check('编辑器：jumpTo 落地时把光标放到偏移处，并把查找词接回本章', () => {
  const at = between(code, 'if (!jumpTo || jumpTo.nonce == null) return;', 'jumpTo 的 effect');
  const body = code.slice(at, at + 2200);
  assert(/clampNum\(numOf\(jumpTo\.offset, 0\), 0, ta\.value\.length\)/.test(body), 'jumpTo 没把偏移夹进正文长度');
  assert(/f\.query = q;/.test(body), 'jumpTo 没把查找词交给查找条');
  assert(/selectMatch\(idx\)/.test(body), 'jumpTo 没选中最接近的那一处');
});

check('整本替换的顺序：快照 → 正文 → 标注 → 建议', () => {
  const src = grab('replaceAllHits');
  const version = between(src, 'NW.db.saveVersion(', 'saveVersion');
  const content = between(src, 'NW.db.saveChapterContent(', 'saveChapterContent');
  const marks = between(src, 'NW.db.shiftMarksForEdit(', 'shiftMarksForEdit');
  const revs = between(src, 'NW.db.shiftRevisionsForEdit(', 'shiftRevisionsForEdit');
  assert(version < content, '必须先存版本快照再写正文');
  assert(content < marks, '必须写完正文再平移标注（diff 取自这一次写入）');
  assert(marks < revs, '标注与已接收建议都要平移，且顺序固定');
  assert(/if \(!confirming\) \{\s*setConfirming\(true\);/.test(src), '整本替换没有两次点击确认');
});

check('页面上给的是 diff 的形状，不是随手一个对象', () => {
  assert(/const diff = commonDiff\(row\.text, next\.text\);/.test(code), '替换时没有按 commonDiff 算出 diff');
  assert(/const BOOK_HITS_PER_CHAPTER = 40;/.test(code), '每章命中上限不是 40');
});

check('替换会写到正在打开的那一章，纸面必须同步', () => {
  const src = grab('bookChapterRewritten');
  assert(/chapterRef\.current/.test(src), 'bookChapterRewritten 没比对当前章');
  assert(/api\.setContent\(/.test(src), '当前章被改写后没有把新文本灌回编辑器');
  assert(/onChapterRewritten: bookChapterRewritten/.test(code), '对话框没接到 onChapterRewritten');
});

check('结果列表与命中行有样式，列表自滚不撑爆对话框', () => {
  const box = ruleBody('.nw-booklist');
  assert(/max-height:/.test(box), '.nw-booklist 没有限高');
  assert(/overflow-y:auto/.test(box), '.nw-booklist 不能滚');
  const hit = ruleBody('.nw-bookhit');
  assert(/text-align:left/.test(hit), '命中行没左对齐');
  assert(ruleBody('.nw-bookhit-hit').length > 0, '命中词没有自己的样式');
});

check('进度条复用 R207 那一条，不是另起炉灶', () => {
  assert(/onProgress: reportProgress/.test(code), '对话框的 onProgress 没接到 reportProgress');
  assert(/onProgressDone: clearProgress/.test(code), '对话框的 onProgressDone 没接到 clearProgress');
});

// ---------------------------------------------------------------------------
// 2. 纯函数
// ---------------------------------------------------------------------------
const utils = evalWith(
  [grab('bookHitsOf'), grab('snippetOf'), grab('applyHits'), grab('commonDiff')].join('\n'),
  ['bookHitsOf', 'snippetOf', 'applyHits', 'commonDiff'],
  {
    BOOK_HITS_PER_CHAPTER: 40,
    BOOK_SNIPPET_PAD: 24,
  },
);
const ROWS = [
  { id: 'c1', title: '第一章', text: '雨落在窗玻璃上。雨声把后半句话盖住。' },
  { id: 'c2', title: '第二章', text: '他把书合上，什么也没说。' },
  { id: 'c3', title: '第三章', text: 'RAIN 之后再没有雨。' },
];

check('bookHitsOf：按章分组、大小写不敏感、没命中的章不出现', () => {
  const hits = utils.bookHitsOf(ROWS, '雨');
  assert(hits.length === 2, '命中章数应为 2，实际 ' + hits.length);
  assert(hits[0].id === 'c1' && hits[0].count === 2, '第一章应命中 2 处');
  assert(hits[1].id === 'c3' && hits[1].count === 1, '第三章应命中 1 处');
  assert(hits[0].hits[1].start === 8, '第二处命中的偏移不对：' + hits[0].hits[1].start);
  const upper = utils.bookHitsOf(ROWS, 'rain');
  assert(upper.length === 1 && upper[0].id === 'c3', '查找词大小写不敏感这一条坏了');
  assert(utils.bookHitsOf(ROWS, '').length === 0, '空词不该有结果');
  assert(utils.bookHitsOf([], '雨').length === 0, '空书不该崩');
});

check('bookHitsOf：每章封顶 40 处', () => {
  const many = '雨'.repeat(60);
  const hits = utils.bookHitsOf([{ id: 'x', title: 't', text: many }], '雨');
  assert(hits.length === 1 && hits[0].count === 40, '上限不是 40，实际 ' + (hits[0] && hits[0].count));
});

check('snippetOf：前后各留一段、远处才打省略号、换行压成空格', () => {
  const text = '开头' + '很长的一段铺垫'.repeat(6) + '命中词' + '后面的内容'.repeat(6);
  const at = text.indexOf('命中词');
  const snip = utils.snippetOf(text, at, at + 3);
  assert(snip.hit === '命中词', '命中词本身不该被改');
  assert(snip.before.length <= 30, '前文没有截短：' + snip.before.length);
  assert(snip.before.indexOf('…') === 0, '截短的前文应以省略号开头');
  assert(snip.after.indexOf('…') === snip.after.length - 1, '截短的后文应以省略号结尾');
  const short = utils.snippetOf('就一句 命中\n词 在这里', 4, 7);
  assert(short.before.indexOf('\n') < 0 && short.after.indexOf('\n') < 0, '摘要把换行留下来了');
});

check('applyHits：单遍替换，偏移不乱、数量对得上', () => {
  const text = '甲乙甲乙甲';
  const out = utils.applyHits(text, [{ start: 0, end: 1 }, { start: 2, end: 3 }, { start: 4, end: 5 }], '丙');
  assert(out.text === '丙乙丙乙丙', '替换结果不对：' + out.text);
  assert(out.count === 3, '替换数量应为 3，实际 ' + out.count);
  assert(utils.applyHits(text, [{ start: 0, end: 2 }], '').text === '甲乙甲', '空替换应删除命中词');
  assert(utils.applyHits(text, [{ start: 3, end: 1 }, { start: 0, end: 99 }], 'x').count === 0, '越界/倒序的命中必须被丢掉');
});

check('commonDiff：中段替换给出 head/tail/两段长度', () => {
  const diff = utils.commonDiff('前面一样「旧」后面一样', '前面一样「新的说法」后面一样');
  assert(diff.head === 5, 'head 应为 5，实际 ' + diff.head);
  assert(diff.tail === 5, 'tail 应为 5，实际 ' + diff.tail);
  assert(diff.oldMid === 1 && diff.newMid === 4, 'oldMid/newMid 不对：' + diff.oldMid + '/' + diff.newMid);
  const same = utils.commonDiff('一模一样', '一模一样');
  assert(same.oldMid === 0 && same.newMid === 0, '完全相同的文本不该有中段');
});

check('替换与 diff 串得起来：head + oldMid + tail 正好是原文长度', () => {
  const before = ROWS[0].text;
  const hits = utils.bookHitsOf(ROWS, '雨')[0].hits;
  assert(hits.length === 2, '这一章应有两处命中');
  const next = utils.applyHits(before, hits, '雷');
  const diff = utils.commonDiff(before, next.text);
  assert(diff.head + diff.oldMid + diff.tail === before.length, 'diff 没有覆盖整段原文');
  assert(diff.head + diff.newMid + diff.tail === next.text.length, 'diff 没有覆盖整段新文');
  // 两处命中之间夹着 7 个字（落在窗玻璃上。），会被并进中段；中段必须为正，
  // 否则 shiftMarksForEdit 会以为「什么都没变」而跳过平移。
  assert(diff.oldMid >= 2 + 7, 'oldMid 太小，标注平移会漏：' + diff.oldMid);
  assert(diff.newMid === diff.oldMid, '同长度替换时新旧中段长度必须相等');
  assert(next.text.indexOf('雷') >= 0 && next.text.indexOf('雨') < 0, '替换没有把所有命中都换掉');
});

// ---------------------------------------------------------------------------
console.log('');
if (problems.length) {
  console.log(`verify-book-search: ${passed} passed, ${problems.length} failed`);
  problems.forEach((line) => console.log('  - ' + line));
  process.exit(1);
}
console.log(`verify-book-search: ${passed} passed, 0 failed`);
