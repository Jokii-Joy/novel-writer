#!/usr/bin/env node
/**
 * R227: 数字开头的正文不是章标题。
 *
 *   1.5倍的差距让他愣住了。   → 不能当标题，也不能在分章时被切开
 *   3.14 是圆周率。           → 同上
 *   5. 他推门进来。           → 同上（带句末标点的编号段落）
 *   2023.11 我开始写作        → 同上（日期）
 *   1. 初见 / 第一章 雨夜     → 仍然是标题
 *
 * 20-format.js 是不碰 DOM 的纯 IIFE，直接在 vm 里跑，调 NW.format。
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const source = readFileSync(join(root, 'client', 'src', '20-format.js'), 'utf8');

const sandbox = { NW: {} };
vm.runInNewContext(source, sandbox, { filename: '20-format.js' });
const F = sandbox.NW.format;

let passed = 0;
let failed = 0;
function check(name, fn) {
  try {
    fn();
    passed += 1;
    console.log('  ok   ' + name);
  } catch (err) {
    failed += 1;
    console.log('  FAIL ' + name);
    console.log('       ' + (err && err.message ? err.message : err));
  }
}
function eq(actual, expected, message) {
  if (actual !== expected) {
    throw new Error((message ? message + ': ' : '') + JSON.stringify(actual) + ' ≠ ' + JSON.stringify(expected));
  }
}

const prose = [
  '1.5倍的差距让他愣住了。',
  '3.14 是圆周率。',
  '5. 他推门进来。',
  '2023.11 我开始写作',
];

check('小数/日期/带句号的数字行不会被排版成章节', () => {
  for (const line of prose) {
    const out = F.typeset(line).text;
    if (!out.includes(line)) throw new Error('正文被改写：' + JSON.stringify(out));
    if (/第[一二三四五六七八九十百千万两0-9]+章/.test(out)) throw new Error('被当成了章标题：' + JSON.stringify(out));
  }
});

check('真正的编号标题仍然会被排版成「第X章」', () => {
  const out = F.typeset('1. 初见').text;
  if (!out.includes('第一章 初见')) throw new Error('没有生成第一章：' + JSON.stringify(out));
});

check('导入分章不会从数字句中间切开', () => {
  const chapters = F.autoChapterSplit('1.5倍的差距让他愣住了。\n第二章 雨夜\n正文');
  eq(chapters.length, 2, '章数');
  eq(chapters[0].content, '1.5倍的差距让他愣住了。', '首句被移出正文');
  eq(chapters[1].title, '第二章 雨夜', '第二章标题');
});

check('编号标题仍会单独成章', () => {
  const chapters = F.autoChapterSplit('1. 初见\n正文一\n2. 旧事\n正文二');
  eq(chapters.length, 2, '章数');
  eq(chapters[0].title, '1. 初见', '第一章标题');
  eq(chapters[0].content, '正文一', '第一章正文');
  eq(chapters[1].title, '2. 旧事', '第二章标题');
});

console.log('\nverify-typeset: ' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
