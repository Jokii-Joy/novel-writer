#!/usr/bin/env node
/**
 * R211: 阅读页的目录、页内字号、以及「位置不再按页记」。
 *
 *   node scripts/verify-read-nav.mjs [bundle]
 *
 * 三件事各自有一处容易退化的地方：
 *   1. 目录行来自 measure() 量出来的 layout.starts；谁要是改成从 chapters 直接
 *      按序号推算页，翻到时就会跳到不相干的一页——所以查「jumpToChapter 用的是
 *      starts 里那一行」。
 *   2. 页内字号是**只属于阅读页**的覆盖值（nw.read.font），不能写进 settings，
 *      否则改读书字号会把编辑器正文一起改掉。
 *   3. 位置从页号换成「章 + 章内第几个字」：offsetPageOf 是纯函数，直接喂数据
 *      就能验；pageOfOffsetAt 那一侧要确认它真的被接进了开场定位。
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
function sourceOf(name) {
  const at = code.indexOf('function ' + name + '(');
  assert(at >= 0, 'bundle 里找不到 function ' + name);
  return at;
}
// 花括号配对：跳过字符串、模板串与注释，取完整的函数源码。
function grab(name) {
  const start = sourceOf(name);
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
  // 保留真实参数表：new Function(body) 会把函数体当参数表解析。
  const body = source + '\nreturn {' + names.join(',') + '};';
  // eslint-disable-next-line no-new-func
  return new Function(keys.join(','), body)(...values);
}

// 函数有三种写法：function 声明、const x = () =>、const x = React.useCallback(。
function fnAt(name) {
  const forms = [
    'function ' + name + '(',
    'const ' + name + ' = (',
    'const ' + name + ' = function',
    'const ' + name + ' = React.useCallback(',
  ];
  for (const form of forms) {
    const at = code.indexOf(form);
    if (at >= 0) return at;
  }
  throw new Error('bundle 里找不到 ' + name);
}

// ---------------------------------------------------------------------------
// 1. 样式与常量
// ---------------------------------------------------------------------------
check('目录浮层有自己的框：可滚、限高、行不换行', () => {
  const box = ruleBody('.nw-read-toc');
  assert(/max-height:/.test(box), '.nw-read-toc 没有限高，长目录会把整页顶穿');
  assert(/overflow-y:auto/.test(box), '.nw-read-toc 不能滚');
  const title = ruleBody('.nw-read-toc-title');
  assert(/text-overflow:ellipsis/.test(title), '目录标题没有省略号，长标题会把页码挤掉');
  assert(/white-space:nowrap/.test(title), '目录标题会折行');
});

check('字号按钮的禁用态有样式，不是只有属性', () => {
  assert(ruleBody('.nw-read-bar-btn:disabled').length > 0, '缺少 .nw-read-bar-btn:disabled 规则');
});

check('阅读页字号的键与上下限是模块级常量', () => {
  assert(/const READ_FONT_KEY = 'nw\.read\.font';/.test(code), '找不到 READ_FONT_KEY');
  assert(/const READ_FONT_MIN = 14;/.test(code), 'READ_FONT_MIN 不是 14');
  assert(/const READ_FONT_MAX = 34;/.test(code), 'READ_FONT_MAX 不是 34');
});

// ---------------------------------------------------------------------------
// 2. 两个纯函数真跑一遍
// ---------------------------------------------------------------------------
check('stepFontSize：一次一级，撞到上下限就停住', () => {
  const fn = evalWith(grab('stepFontSize'), ['stepFontSize'], {
    clampNum: (v, lo, hi) => Math.min(hi, Math.max(lo, v)),
    READ_FONT_MIN: 14,
    READ_FONT_MAX: 34,
  }).stepFontSize;
  assert(fn(20, 1) === 21, '20 加一级应当是 21，实际 ' + fn(20, 1));
  assert(fn(20, -1) === 19, '20 减一级应当是 19，实际 ' + fn(20, -1));
  assert(fn(33, 1) === 34, '33 加一级应当封顶 34，实际 ' + fn(33, 1));
  assert(fn(34, 1) === 34, '34 再加应当还是 34，实际 ' + fn(34, 1));
  assert(fn(15, -1) === 14, '15 减一级应当落在 14，实际 ' + fn(15, -1));
  assert(fn(14, -1) === 14, '14 再减应当还是 14，实际 ' + fn(14, -1));
  assert(fn(NaN, 1) === 21, '没设过字号时以 20 为基准，实际 ' + fn(NaN, 1));
});

check('offsetPageOf：按「章内第几个字」找栏，找不到时落到第一栏', () => {
  const fn = evalWith(grab('offsetPageOf'), ['offsetPageOf'], {}).offsetPageOf;
  const marks = [
    { base: 0, page: 0 },
    { base: 1200, page: 3 },
    { base: 5000, page: 9 },
  ];
  assert(fn(marks, 0) === 0, '偏移 0 应当在第 0 栏');
  assert(fn(marks, 1199) === 0, '偏移 1199 还属于第 0 栏');
  assert(fn(marks, 1200) === 3, '偏移 1200 应当落到第 3 栏');
  assert(fn(marks, 4999) === 3, '偏移 4999 还属于第 3 栏');
  assert(fn(marks, 99999) === 9, '超出末尾应当停在最后一栏');
  assert(fn(marks, -20) === 0, '负偏移应当夹回第一栏');
  assert(fn(marks, NaN) === null, '非数字应当返回 null（交回页号后备）');
  assert(fn([], 100) === null, '空表应当返回 null');
});

// ---------------------------------------------------------------------------
// 3. 接线契约
// ---------------------------------------------------------------------------
check('字号只落在阅读页自己的覆盖值上，不写 settings', () => {
  assert(/const \[fontPref, setFontPref\] = React\.useState\(readFontPref\);/.test(code), '阅读页没有 fontPref 状态');
  assert(/const fontSize = fontPref == null \? bookFont : clampNum\(fontPref, 11, 42\);/.test(code), 'fontSize 没有接上覆盖值');
  const at = fnAt('changeFont');
  // R219：changeFont 后面紧跟着面板的 handlers，窗口不能按字数截，按它自己的收尾截。
  const body = code.slice(at, code.indexOf('}, [fontSize]);', at) + 1);
  assert(/stepFontSize\(base, dir\)/.test(body), 'changeFont 没有走 stepFontSize');
  assert(/writeFontPref\(next\)/.test(body), 'changeFont 没有把字号存下来');
  assert(/setFontPref/.test(body), 'changeFont 没有更新状态');
  assert(!/onReadSetting/.test(body), 'changeFont 不该碰 settings');
});

check('顶栏有目录与两个字号按钮，撞到上下限时真的禁用', () => {
  assert(/'aria-label': NW\.t\('目录'\)/.test(code), '顶栏没有目录按钮');
  assert(/'aria-label': NW\.t\('字号变小'\)/.test(code), '顶栏没有「字号变小」');
  assert(/'aria-label': NW\.t\('字号变大'\)/.test(code), '顶栏没有「字号变大」');
  assert(/disabled: fontSize <= READ_FONT_MIN/.test(code), '小号没有在下限处禁用');
  assert(/disabled: fontSize >= READ_FONT_MAX/.test(code), '大号没有在上限处禁用');
  assert(/onClick: \(\) => changeFont\(-1\)/.test(code), '「字号变小」没有调 changeFont(-1)');
  assert(/onClick: \(\) => changeFont\(1\)/.test(code), '「字号变大」没有调 changeFont(1)');
});

check('目录行来自量出来的 starts，点一下跳到那一栏', () => {
  const at = code.indexOf('const tocRows = React.useMemo(');
  assert(at >= 0, '找不到 tocRows');
  const body = code.slice(at, at + 1400);
  assert(/const starts = layout\.starts \|\| \[\];/.test(body), '目录没有读 layout.starts');
  assert(/entry\.title/.test(body) && /row\.title/.test(body), '目录标题没有「量出来的 → 章节标题」的回退');
  const jump = code.indexOf('const jumpToChapter = React.useCallback(');
  assert(jump >= 0, '找不到 jumpToChapter');
  const jumpBody = code.slice(jump, jump + 700);
  assert(/scrollToPage\(hit\.page\)/.test(jumpBody), 'jumpToChapter 没有按 starts 里的页去落位');
  assert(/setTocOpen\(false\)/.test(jumpBody), '点完目录没有收起');
});

check('目录行标出当前在讲哪一章，空目录有话可说', () => {
  assert(/'nw-read-toc-row'/.test(code), '目录行没有类名');
  assert(/'data-on': row\.current \? '1' : '0'/.test(code), '目录行没有标当前章');
  assert(/'nw-read-toc-empty'/.test(code), '空目录没有占位');
});

check('Esc 先收目录，不关整本书', () => {
  const at = code.indexOf('NW.useModalEscape(true, () => {');
  assert(at >= 0, '找不到阅读页的 Esc 总入口');
  const body = code.slice(at, at + 520);
  assert(/if \(tocOpen\) \{[\s\S]{0,80}setTocOpen\(false\);[\s\S]{0,40}return;/.test(body), '目录没有先于整本书处理 Escape');
  // Scoped to the reader: another dialog may legitimately own its own Esc key.
  assert(!/const onKey = \(ev\) => \{\s*if \(ev\.key !== 'Escape'\) return;[\s\S]{0,200}setTocOpen\(false\)/.test(code), '旧的目录 Esc 监听还在');
});

check('翻页时把「章 + 第几个字」报上去', () => {
  assert(/const onProgressRef = React\.useRef\(p\.onProgress\);/.test(code), '找不到 onProgressRef');
  assert(/document\.caretRangeFromPoint/.test(code), '没有从纸上反推字符位置');
  assert(/offsetIn\(caret\.startContainer, caret\.startOffset\)/.test(code), '反推出来的点没有换成章内偏移');
  const at = code.indexOf('onProgressRef.current({');
  assert(at > 0, '没有把位置报给上层');
  const body = code.slice(at, at + 160);
  assert(/chapterId: pos\.chapterId/.test(body) && /at: pos\.at/.test(body), '报上去的位置字段不全');
});

check('开场定位优先用字符偏移，页号退成后备', () => {
  const at = code.indexOf('const viaChar = startAt == null');
  assert(at >= 0, '开场定位没有接字符偏移');
  const body = code.slice(at, at + 320);
  assert(/pageOfOffsetAt\(marksRef\.current\[startId\], startAt, step\)/.test(body), 'pageOfOffsetAt 没有拿到这一章与步长');
  assert(/start = viaChar/.test(body), '量出栏之后没有采用');
  assert(/\} else if \(startPage != null\) \{/.test(body), '页号后备分支被删掉了');
  assert(/startPage, startAt, chapters/.test(code), 'measure 的依赖里没有 startAt，字号变了不会重定位');
});

check('上层把位置存成「章 + 偏移」，并交给阅读页', () => {
  assert(/const READ_AT_KEY = 'nw-read-at-v1';/.test(code), '找不到 READ_AT_KEY');
  for (const name of ['readLastAtOf', 'rememberReadAt']) {
    assert(code.includes('function ' + name + '('), '找不到 ' + name);
  }
  assert(/chapterId: String\(pos\.chapterId\)/.test(code), 'rememberReadAt 没有存章 id');
  assert(/onProgress: \(pos\) => rememberReadAt\(activeNovelId, pos\)/.test(code), 'ReadView 的 onProgress 没有接上');
  const at = code.indexOf('startAt: (() => {');
  assert(at >= 0, 'ReadView 没有拿到 startAt');
  const body = code.slice(at, at + 420);
  assert(/pos\.chapterId === want \? pos\.at : null/.test(body), 'startAt 没有核对是不是同一章就用了');
});

// R217：阅读行距与写作行距分开。
check('阅读页的行距走自己的设置', () => {
  // 编辑器那一行也用 `const lineHeight = clampNum(`，所以要按 readLineHeight 定位，
  // 不能拿到全文第一处就断言。
  const at = code.indexOf('const lineHeight = clampNum(numOf(settings.readLineHeight');
  assert(at >= 0, '阅读页没有读 readLineHeight');
  const line = code.slice(at, code.indexOf(';', at));
  assert(/^const lineHeight = clampNum\(numOf\(settings\.readLineHeight,/.test(line), '阅读行距的形式不对');
  assert(/clampNum\(numOf\(settings\.readLineHeight/.test(line) && line.includes('1.2, 2.6'), '阅读行距的上下限没有单独夹');
  // R219：这条滑杆从设置对话框搬到了阅读页上方的面板里。
  assert(/NW\.t\('行距'\)/.test(code), '阅读面板里没有「行距」这一条');
  assert(/patchReadSettings\(\{ readLineHeight: Number\(ev\.target\.value\) \}\)/.test(code), '面板里的行距没有写进 readLineHeight');
});
// R217：目录按钮与字号之间要有缝。R227：目录改成点击/键盘开合，不再靠悬停。
check('目录与字号分开，目录改成点击开合', () => {
  assert(/\.nw-read-navgap\{/.test(code), '没有 .nw-read-navgap');
  assert(/className: 'nw-read-navgap'/.test(code), '导航条里没有插那道细缝');
  assert(code.indexOf('tocCloseTimerRef') < 0, '目录还在用收起定时器');
  assert(code.indexOf('onPointerEnter: openToc') < 0, '目录还在悬停展开');
  assert(/const tocPanelRef = React\.useRef\(null\);/.test(code), '没有目录面板 ref');
  assert(/const tocFocusRef = React\.useRef\(false\);/.test(code), '没有目录焦点标记');
  const at = code.indexOf("'aria-haspopup': 'dialog'");
  assert(at >= 0, '目录按钮没有声明弹出层');
  const body = code.slice(at, at + 1000);
  assert(/'data-read-toc': '1'/.test(body), '目录按钮没有标记');
  assert(/onClick: \(ev\) => \{[\s\S]{0,220}const next = !tocOpen;/.test(body), '目录按钮没有点击开合');
  assert(/if \(next\) setReadSetOpen\(false\)/.test(body), '目录打开时没有收起阅读设置');
  assert(/ev\.key !== 'ArrowDown'/.test(body) && /setTocOpen\(true\)/.test(body), '键盘不能打开目录');
  const panelAt = code.indexOf("className: 'nw-read-toc'");
  assert(panelAt > 0, '找不到目录面板');
  const panel = code.slice(panelAt, panelAt + 420);
  assert(/ref: tocPanelRef/.test(panel), '目录面板没有挂 ref');
  assert(/tabIndex: -1/.test(panel), '目录面板不能接住焦点');
  assert(panel.indexOf('onPointerEnter') < 0, '目录面板还在用悬停取消收起');
});
// ---------------------------------------------------------------------------
// R218：阅读字体与写作字体分开。空的 readFontFamily 要回落写作那个值，
// 所以读侧必须写成「先 readFontFamily，空了再用 fontFamily」。
check('阅读字体与写作字体分开', () => {
  const at = code.indexOf('const wanted = String(settings.readFontFamily');
  assert(at >= 0, '阅读页没有读 readFontFamily');
  const body = code.slice(at, at + 320);
  assert(/const raw = wanted \|\| String\(settings\.fontFamily/.test(body), '阅读字体没有回落到写作字体');
  // R219：阅读字体这一栏从设置对话框搬到了阅读页上方的面板；清单本身也挪到了
  // client/src/40-ui.js 的 NW.FONT_PRESETS，两处共用一份。
  assert(/NW\.FONT_PRESETS/.test(code), '字体清单没有提到 40-ui 的 NW.FONT_PRESETS');
  assert(/const FONT_PRESETS = NW\.FONT_PRESETS;/.test(code), '设置页没有引用同一份字体清单');
  assert(/patchReadSettings\(\{ readFontFamily: preset\.value \}\)/.test(code), '面板里的字没有写进 readFontFamily');
  assert(/patchReadSettings\(\{ readFontFamily: '' \}\)/.test(code), '面板里没有「跟写作一样」（清空值）');
  assert(/NW\.t\('跟写作一样'\)/.test(code), '缺少「跟写作一样」这个选项');
  assert(/children: fontPicker\(\{\s*label: NW\.t\('字体'\)/.test(code), '写作字体没有走同一个 fontPicker');
});
// R219：阅读相关设置搬到阅读页上方。是「搬」不是「复制」——设置对话框里不该
// 再留 readLineHeight / readFontFamily / readColumns 三处可写入口。
check('阅读设置搬到阅读页上方，设置对话框里不再留一套', () => {
  assert(/className: 'nw-read-set'/.test(code), '阅读页没有设置面板');
  assert(/NW\.icon\('gear'/.test(code), '面板没有入口按钮');
  assert(/patchReadSettings\(\{ readColumns: 2 \}\)/.test(code), '面板里没有「双栏」');
  assert(/if \(readSetOpen\) \{[\s\S]{0,80}setReadSetOpen\(false\);[\s\S]{0,40}return;/.test(code), '阅读设置没有并入 Esc 总入口');
  assert(/if \(next\) setReadSetOpen\(false\);/.test(code), '目录开时没把设置面板收起来');
  assert(/if \(next\) setTocOpen\(false\);/.test(code), '面板开时没把目录收起来');
  assert(!/set\('readLineHeight'/.test(code), '设置对话框里还留着阅读行距');
  assert(!/set\('readFontFamily'/.test(code), '设置对话框里还留着阅读字体');
  assert(!/set\('readColumns'/.test(code), '设置对话框里还留着每页栏数');
  assert(/阅读页上方的设置里调/.test(code), '设置对话框里没有说明这些设置搬去哪了');
});

console.log('');
if (problems.length) {
  console.log(`verify-read-nav: ${passed} passed, ${problems.length} failed`);
  process.exit(1);
}
console.log(`verify-read-nav: ${passed} passed, 0 failed`);
