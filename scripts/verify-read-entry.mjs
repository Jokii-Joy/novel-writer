// 目录里的「读这一章 / 读整本」审计。
//
// 为什么要有这个脚本：这两个入口横跨四个文件——图标（42-icons）、目录行与菜单
// 与底栏（50-shelf）、状态与接线（90-app）、阅读页的起读章（62-read）。任何一段
// 被删掉，症状都不是报错，而是「点了没反应」或者「点了却从编辑器当前章读起」，
// 后者尤其难发现：阅读页确实开了，只是停错页。
//
// 断言的都是「这条链路还在」这件事本身：
//   ① 图标表里有 openbook，两个入口都用它；
//   ② 目录的章节行、章节菜单、书籍行、目录底栏各自有入口；
//   ③ App 有 readAt 状态、传给 ReadView 的 startId、退出时清空；
//   ④ 阅读页真的用 startId 做开场定位（而不是 currentId）；
//   ⑤ 「读另一本书」时先等章节到位再开（readPendingRef）。
//
// 用法：node scripts/verify-read-entry.mjs

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const read = (name) => readFileSync(join(here, '..', 'client', 'src', name), 'utf8');

const icons = read('42-icons.js');
const shelf = read('50-shelf.js');
const app = read('90-app.js');
const reader = read('62-read.js');

const problems = [];
const notes = [];
const has = (src, re, label, where) => {
  if (!re.test(src)) problems.push(`${where} 里找不到「${label}」`);
};

// ---- ① 图标 ----------------------------------------------------------------
has(icons, /\n\s{4}openbook:\s*\[/, 'openbook 图标', '42-icons.js');
notes.push('图标：openbook（摊开的书）');

// ---- ② 目录里的入口 --------------------------------------------------------
has(shelf, /api\.readChapter = \(ch\) => \{/, 'api.readChapter', '50-shelf.js');
has(shelf, /makeIconBtn\(icon\('openbook'\), tr\('读这一章'\), \(\) => api\.readChapter\(ch\)\)/, '章节行的「读这一章」', '50-shelf.js');
has(shelf, /menu\.kind === 'chapter'\s*\? menuItem\(\s*'openbook',\s*tr\('读这一章'\)/s, '章节菜单的「读这一章」', '50-shelf.js');
// R182 撤掉了书籍卡「⋯」里的「读整本」，R190 又把「点书进阅读页」改回「点书接着写」：
// 书架不再有书籍级阅读入口，只剩章节级的那两个 + 坞里的「读一遍」。断言的正是这个
// 现状：点书先选书，只有 onSelectNovel 缺席时才回退到 onReadBook。
{
  const bookClick = shelf.slice(shelf.indexOf('const open = () => {'), shelf.indexOf('const open = () => {') + 400);
  if (!/onSelectNovel/.test(bookClick) || !/onReadBook/.test(bookClick)) {
    problems.push('50-shelf.js 里「点书」不再「先选书、回退才开卷」（R190 的约定）');
  }
  if (bookClick.indexOf('onSelectNovel') > bookClick.indexOf('onReadBook')) {
    problems.push('50-shelf.js 里「点书」把开卷放在了选书之前：R190 要求点书只接着写');
  }
}
notes.push('目录入口：章节行 / 章节菜单 的「读这一章」；书籍级入口已按 R182+R190 撤掉');

// ---- ③ App 的接线 ----------------------------------------------------------
has(app, /const \[readAt, setReadAt\] = useState\(null\);/, 'readAt 状态', '90-app.js');
// R138：阅读入口统一走 openRead——它把 startId、开卷、沉浸三件事一起做。
has(app, /onReadChapter: \(id\) => \{[\s\S]{0,120}?openRead\(id\);/, 'onReadChapter 接线', '90-app.js');
has(
  app,
  /const openRead = useCallback\(\(startId, startPage\) => \{[\s\S]{0,1200}?setReadAt\(startId == null \? null : startId\);/,
  'openRead 写入 startId',
  '90-app.js',
);
// R173：开卷 = 进沉浸，但**不**向浏览器要全屏（沉浸与全屏是两件事）。
{
  const body = app.slice(app.indexOf('const openRead = useCallback'), app.indexOf('const closeRead = useCallback'));
  if (!/setReadOpen\(true\);/.test(body)) problems.push('90-app.js 里 openRead 没把阅读页打开');
  if (!/setImmersive\(true\);/.test(body)) problems.push('90-app.js 里 openRead 没进入沉浸（R173）');
  if (/enterFullscreen\(/.test(body)) problems.push('90-app.js 里 openRead 又去要浏览器全屏了（R173 只进沉浸）');
}
has(app, /onReadBook: \(novelId\) => \{/, 'onReadBook 接线', '90-app.js');
has(app, /startId: readAt,/, 'ReadView 的 startId', '90-app.js');
has(app, /const readPendingRef = useRef\(null\);/, 'readPendingRef', '90-app.js');
has(app, /readPendingRef\.current = \{ novelId: target \};/, '换书时的待读记录', '90-app.js');
// R173：关卷要还原那层沉浸，startId 与 startPage 一起清。
has(
  app,
  /const closeRead = useCallback\(\(\) => \{\s*setReadOpen\(false\);\s*setReadAt\(null\);\s*setReadPageAt\(null\);/,
  '关卷时清空 readAt / readPageAt',
  '90-app.js',
);
// R44：坞与工具条上的「读一遍」是书籍级阅读入口（R182 之后书架不再有）。
has(app, /barItem\('book', NW\.t\('读一遍'\), p\.onRead,/, '坞里的「读一遍」', '90-app.js');
has(app, /item\('book', NW\.t\('读一遍'\), p\.onRead, true\)/, '工具条里的「读一遍」', '90-app.js');
notes.push('App：readAt / startId / 换书排队 / 关卷清空 / 沉浸（不要全屏）');

// ---- ④ 阅读页真的按 startId 起读 ------------------------------------------
has(reader, /const startId = p\.startId == null \? currentId : String\(p\.startId\);/, 'startId 取值', '62-read.js');
has(reader, /const mark = marksRef\.current\[startId\];/, '开场用 startId 定位', '62-read.js');
// The dep list may grow (R183 added `startPage` for the two-page spread), so the
// contract is "the measure pass re-runs when these change", not one exact order.
{
  const deps = (reader.match(/\}, \[fontSize[^\]]*\]\);/) || [''])[0];
  for (const name of ['fontSize', 'lineHeight', 'readColumns', 'currentId', 'startId', 'chapters', 'abortTurn']) {
    if (!new RegExp('\\b' + name + '\\b').test(deps)) {
      problems.push(`62-read.js 里 measure 的依赖数组少了 ${name}（${deps || '没找到依赖数组'}）`);
    }
  }
}
if (/const mark = marksRef\.current\[currentId\];/.test(reader)) {
  problems.push('62-read.js 的开场定位又用回 currentId 了：目录里「读这一章」会停错页');
}
notes.push('阅读页：开场用 startId（不是 currentId）定位那一章');

// ---- ⑤ 不许切编辑器的当前章 ------------------------------------------------
// 「读一章」只是开个阅读页；如果顺手 selectChapter，退出后光标就被搬到别处了。
const onReadChapter = app.slice(app.indexOf('onReadChapter:'), app.indexOf('onReadBook:'));
if (/selectChapter\s*\(/.test(onReadChapter)) {
  problems.push('onReadChapter 里调用了 selectChapter：读一章不该改变写作上下文');
}

// ---- 报告 ------------------------------------------------------------------
for (const line of notes) console.log('  · ' + line);

if (problems.length) {
  console.log('');
  for (const p of problems) console.log('  FAIL ' + p);
  console.log(`\n结果: ${problems.length} 处问题`);
  process.exit(1);
}
console.log('\n结果: 全部通过 ✅（章节行 / 章节菜单 / 坞与工具条的「读一遍」→ startId → 开场定位）');
