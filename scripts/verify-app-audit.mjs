#!/usr/bin/env node
/**
 * 应用层审计回归（app-audit 范围）。
 *
 *   node scripts/verify-app-audit.mjs
 *
 * 这些修复大多在一个 7000 行的 IIFE 片段里，没有可挂的测试钩子，所以本脚本
 * 以「源码断言 + 纯函数提取」为主：每一项都对着审计条目写明它为什么必须成立，
 * 一旦有人回退到旧写法（整份 settings 回写、写死菜单高度、hover-only 操作、
 * 全局滚动条规则盖住编辑器……）这里会立刻失败。
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { runInNewContext } from 'node:vm';

const HERE = dirname(fileURLToPath(import.meta.url));
const SRC = join(HERE, '..', 'client', 'src');
const read = (name) => readFileSync(join(SRC, name), 'utf8');

const APP = read('90-app.js');
const SHELF = read('50-shelf.js');
const UI = read('40-ui.js');
const WELCOME = read('55-welcome.js');
const CSS = read('05-css.js');
const RESPONSIVE = read('98b-responsive.js');
const MOTION = read('96-motion.js');
const SIGNATURE = read('98c-signature.js');
const THEME = read('97-theme.js');
const EDITOR = read('60-editor.js');

let passed = 0;
let failed = 0;
const failures = [];

function check(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`  ok   ${name}`);
  } catch (error) {
    failed += 1;
    failures.push({ name, error });
    console.log(`  FAIL ${name}`);
    console.log(`       ${error && error.message ? error.message : error}`);
  }
}

function has(hay, needle) {
  return hay.indexOf(needle) >= 0;
}

function count(hay, needle) {
  let n = 0;
  let at = hay.indexOf(needle);
  while (at >= 0) {
    n += 1;
    at = hay.indexOf(needle, at + needle.length);
  }
  return n;
}

/** Extracts `function <name>(...) { ... }` with balanced braces. */
function extractFunction(source, name) {
  const start = source.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `未找到 function ${name}`);
  const brace = source.indexOf('{', start);
  assert.ok(brace >= 0, `${name} 没有函数体`);
  let depth = 0;
  for (let i = brace; i < source.length; i += 1) {
    if (source[i] === '{') depth += 1;
    else if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(start, i + 1);
    }
  }
  throw new Error(`${name} 的函数体没有闭合`);
}

console.log('\nB10 — 设置只回写本次 patch 的键');
check('applySettings 不再用整份服务端快照覆盖本地状态', () => {
  assert.ok(!/setSettings\s*\(\s*saved\s*\)/.test(APP), '仍然 setSettings(saved) 整份覆盖');
  assert.ok(
    has(APP, 'Object.keys(asked).forEach((key) =>') &&
      has(APP, 'next[key] = saved[key];'),
    '缺少「只合并本次键」的回写逻辑',
  );
});

console.log('\nB23/B24/B25 — 建议栏宽度、拖拽与样式泄漏');
check('窄屏下限跟随容器（min(300px,42%)）', () => {
  assert.ok(has(APP, 'min-width:min(300px,42%)'), '90-app 仍把 min-width 写死 300px');
  assert.ok(has(RESPONSIVE, '.nw-suggest{width:min(320px,42%) !important;max-width:42% !important;}'), '窄屏 42% 上限丢了');
});
check('手动拖拽宽度真正参与布局（flex-basis:auto）', () => {
  assert.ok(
    has(APP, '.nw-suggest[data-manual="1"]{max-width:640px;flex:0 1 auto;}'),
    'data-manual 模式没有改回 auto basis，inline width 仍会被 300px basis 压掉',
  );
  assert.ok(has(APP, 'flex:1 1 300px;'), '自动模式的首屏占位被改坏了');
});
check('面板清掉校对卡皮肤（padding/圆角/四边框）', () => {
  assert.ok(has(APP, 'padding:0;border-radius:0;border:0;'), '45-dialogs-css 的 .nw-suggest 卡片皮肤没有复位');
  assert.ok(has(APP, 'border-left:1px solid var(--nw-line);'), '面板与纸面的分割线丢了');
});

console.log('\nB34 — 窄屏目录抽屉：遮罩、浮层、Esc 与焦点');
check('抽屉的浮层/遮罩样式存在且只在窄屏生效', () => {
  assert.ok(has(RESPONSIVE, '@container nw (max-width: 560px)'), '缺少窄屏抽屉容器查询');
  assert.ok(has(RESPONSIVE, '.nw-side[data-drawer="1"]'), '抽屉没有脱离文档流');
  assert.ok(has(RESPONSIVE, 'position:absolute;left:0;top:0;bottom:0;z-index:var(--nw-z-panel);'), '抽屉没有浮起来');
  assert.ok(has(RESPONSIVE, '.nw-side-scrim{'), '空遮罩按钮仍没有样式');
  assert.ok(has(RESPONSIVE, 'background:color-mix(in srgb, #000 38%, transparent);'), '遮罩没有可见底色');
  assert.ok(has(RESPONSIVE, 'width:min(84%,300px) !important;'), '抽屉宽度没有脱离 inline shelfWidth');
});
check('App 给抽屉打标记并负责 Esc / 焦点归还', () => {
  assert.ok(has(APP, "'data-drawer': narrow ? '1' : undefined"), '未在窄屏给 .nw-side 打 data-drawer');
  assert.ok(has(APP, "const side = rootRef.current && rootRef.current.querySelector('.nw-side');"), 'Esc 处理器没有找到抽屉');
  assert.ok(has(APP, 'setShelfOpen(false);'), 'Esc 没有收起抽屉');
  assert.ok(has(APP, "t.closest('.nw-shelf-menu,[role=\"menu\"],input,textarea,[contenteditable=\"true\"]')"), 'Esc 会抢菜单/搜索框的键');
  assert.ok(has(APP, 'opener.focus();'), '关闭抽屉后没有把焦点还回去');
});

console.log('\nB35/B36 — «⋯» 菜单高度与键盘焦点');
check('菜单高度按项数计算，不再写死 136', () => {
  assert.ok(!has(SHELF, 'const menuH = 136;'), '仍然是写死的 136px');
  assert.ok(has(SHELF, "const itemCount = kind === 'chapter' ? (childCount > 0 ? 6 : 5) : 4;"), '项数没有按真实菜单项算');
  assert.ok(has(SHELF, 'const menuH = 8 + 38 * itemCount;'), '高度算式与行高/间距/内边距不符');
});
check('只有键盘激活才把焦点送进菜单，hover 不再抢焦点', () => {
  assert.ok(!has(SHELF, 'onFocus: (ev) => api.openMenuAt('), 'onFocus 仍会自动打开菜单');
  assert.ok(has(SHELF, 'menu.fromKey'), '打开的菜单没有记录键盘来源');
  assert.ok(has(SHELF, 'api.openMenu = (ev, kind, entity) =>'), '缺少统一的 openMenu 入口');
  assert.ok(has(SHELF, 'ev.detail === 0'), '没有用 detail===0 识别键盘点击');
  assert.ok(has(SHELF, 'if (inside) returnMenuFocus();'), 'Esc 关闭行内菜单后焦点没有还给「⋯」');
});

console.log('\nB37 — 搜索回车用原始输入');
check('Enter 现算 matchChapters(rawQuery)，不读防抖旧 term', () => {
  assert.ok(has(SHELF, 'const typed = String(rawQuery == null ? \'\' : rawQuery).trim();'), '回车没有取原始输入');
  assert.ok(has(SHELF, 'const hits = typed ? matchChapters(P.chapters, P.novels, typed).items : [];'), '回车没有现算匹配');
  assert.ok(has(SHELF, '() => (term ? matchChapters(P.chapters, P.novels, term) : null)'), '列表本身没共用同一套匹配逻辑');
});
check('matchChapters 纯函数：标题优先、正文其次、空查询为空、总数受限', () => {
  const fn = extractFunction(SHELF, 'matchChapters');
  const ctx = { EMPTY: [], SEARCH_RESULT_LIMIT: 240 };
  const matchChapters = runInNewContext(`(() => { ${fn}; return matchChapters; })()`, ctx);
  const books = [{ id: 'n1', title: '书一' }];
  const chapters = [
    { id: 1, novelId: 'n1', title: 'Alpha 章', content: '' },
    { id: 2, novelId: 'n1', title: 'Beta 章', content: 'alpha 在正文里' },
  ];
  const hit = matchChapters(chapters, books, 'alpha');
  // vm 沙箱里的数组与宿主不是同一个 Array 原型，用值比较而不是 deepEqual。
  assert.equal(hit.items.map((row) => row.id).join(','), '1,2', '标题命中必须排在正文命中之前');
  assert.equal(hit.novelTitles.get('n1'), '书一');
  assert.equal(matchChapters(chapters, books, '   ').items.length, 0, '空查询应返回空');
  const many = Array.from({ length: 300 }, (_, i) => ({ id: i, title: 'alpha ' + i, content: '' }));
  assert.equal(matchChapters(many, books, 'alpha').items.length, 240, '结果上限被突破了');
});

console.log('\nB38/B40/P2-8/P2-9/P2-10 — 应用层交互');
check('B38 同章选中时切回写作视图', () => {
  assert.ok(has(APP, 'if (view !== \'write\') setView(\'write\');'), '当前章早退仍然什么都不做');
});
check('B40 窄屏不持久化不可见宽度，也不渲染分隔条', () => {
  assert.ok(has(APP, 'if (narrow) return;\n      lsSet(LS_WIDTH, shelfWidth);'), '窄屏仍把拖动值写进 localStorage');
  assert.ok(has(APP, 'showShelf && !narrow'), '窄屏仍渲染分隔条');
});
check('P2-8 底栏目录是切换而不是只开', () => {
  assert.ok(has(APP, 'onShelf: () => setShelfOpen((v) => !v)'), '目录按钮仍然只会打开');
});
check('P2-9 F11/快捷键先判断再吞键', () => {
  const at = APP.indexOf("if (!chord && !plain) return;");
  assert.ok(at > 0);
  const block = APP.slice(at, at + 900);
  const lock = block.indexOf('if (locked) return;');
  const chapter = block.indexOf('if (!immersiveRef.current && chapterRef.current == null) return;');
  const prevent = block.indexOf('ev.preventDefault();');
  assert.ok(lock > 0 && chapter > 0 && prevent > 0, '缺判断或缺 preventDefault');
  assert.ok(lock < prevent && chapter < prevent, '仍然先 preventDefault 再判断');
});
check('P2-10 删除当前章后按同一 parentId 选下一章', () => {
  assert.ok(has(APP, "String(gone && gone.parentId == null ? '' : gone.parentId)"), '兄弟过滤没有带 parentId');
  assert.ok(has(APP, 'const bookRows = (chapterRows || []).filter('), '同父无兄弟时没有退回本书');
});

console.log('\nB49/P2-15 — 对话框焦点栈与关闭按钮');
check('B49 Tab 栈：只有最上层处理 Tab，且只在顶层关闭时归还焦点', () => {
  assert.ok(has(UI, 'const focusStack = [];'), '没有焦点所有者栈');
  assert.ok(has(UI, 'if (focusStack[focusStack.length - 1] !== id) return;'), '下层陷阱仍会抢 Tab');
  assert.ok(has(UI, 'const wasTop = focusStack[focusStack.length - 1] === id;'), '没有记录关闭时是否在顶层');
  assert.ok(has(UI, 'if (!wasTop) return;'), '下层卸载时仍会乱还焦点');
});
check('P2-15 关闭按钮用位置参数调用 IconBtn', () => {
  assert.ok(!has(UI, "h(IconBtn, { label: '✕'"), '仍把 IconBtn 当 props 组件渲染');
  assert.ok(has(UI, "IconBtn('✕', NW.t('关闭'), p.onClose)"), '关闭按钮的 onClick 没有传进去');
});

console.log('\nB39/P2-3/P2-4/P2-6/P2-7/P2-11/P2-12/P2-13/P2-16');
check('B39 触屏上常显行内操作', () => {
  assert.ok(has(SHELF, '@media (hover: none)'), '书卡操作仍只靠 hover');
  assert.ok(has(WELCOME, '@media (hover: none)'), '收件箱删除按钮仍只靠 hover');
});
check('P2-3 书卡不再嵌套按钮语义', () => {
  const at = SHELF.indexOf('const novelCard = (n) => {');
  const block = SHELF.slice(at, at + 4000);
  assert.ok(has(block, "role: 'group'"), '书卡容器没有改成 group');
  assert.ok(!has(block, "'aria-pressed'"), '书卡仍在冒充 toggle button');
  assert.ok(has(block, "'aria-current': isActive ? 'true' : undefined"), '当前书没有 aria-current');
});
check('P2-4 减弱动效仍保留加载指示器旋转', () => {
  assert.ok(has(MOTION, '.nw-root .nw-spin,'), '没有把旋转从全局冻结里排除');
  assert.ok(has(MOTION, '.nw-lock-go-spinner{'), '锁屏加载按钮用了不存在的类名');
  assert.ok(has(MOTION, 'animation-iteration-count:1 !important;'), '全局减弱动效规则被误删');
  assert.ok(has(MOTION, 'animation-iteration-count:infinite !important;'), '加载指示器没有恢复无限旋转');
});
check('P2-6 分隔条报出 aria-valuenow/min/max，键盘起点一致', () => {
  assert.ok(has(CSS, "'aria-valuenow': Math.max(min, Math.min(max, Number(props.width) || props.resetWidth || 272)),"));
  assert.ok(has(CSS, "'aria-valuemin': min,") && has(CSS, "'aria-valuemax': max,"));
  assert.ok(has(CSS, 'const base = Math.max(min, Math.min(max, Number(props.width) || props.resetWidth || 272));'));
});
check('P2-7 全局滚动条规则排除编辑器 .nw-scroll', () => {
  assert.equal(count(SIGNATURE, ':not(.nw-scroll)'), 6, '排除规则没有覆盖全部 6 条滚动条选择器');
  assert.ok(has(EDITOR, '.nw-scroll::-webkit-scrollbar{width:8px;height:8px;}'), '编辑器自己的滚动条样式不见了');
  assert.ok(!has(SIGNATURE, ':placeholder{color:var(--nw-ink-faint)'), '98c 仍在和 97-theme 抢占位符颜色');
  assert.ok(has(THEME, '.nw-input::placeholder') && has(THEME, '--nw-fg-soft'), '97-theme 没有接住占位符对比度');
});
check('P2-11 目录卸载后搜索/折叠/滚动位置仍在', () => {
  assert.ok(has(SHELF, 'const shelfUiCache = { rawQuery:'), '没有模块级目录 UI 缓存');
  assert.ok(has(SHELF, 'shelfUiCache.scrollTop = ev.currentTarget.scrollTop;'), '滚动位置没有写回');
  assert.ok(has(SHELF, 'if (scroller && shelfUiCache.scrollTop) scroller.scrollTop = shelfUiCache.scrollTop;'), '重新挂载没有恢复滚动位置');
});
check('P2-12 重命名菜单不再预填「无标题」', () => {
  assert.ok(has(SHELF, 'P.onRename(menu.kind, menu.id, entity.title || \'\')'), '重命名仍塞占位标题');
});
check('P2-13 顶/底「更多」菜单可再次点击收起，键盘打开会聚焦首项', () => {
  assert.ok(has(SHELF, 'const toggleToolMenu = (where) => (ev) =>'), '没有 toggle 入口');
  assert.ok(has(SHELF, 'cur === where ? null : where'), '再次点击不会收起');
  assert.ok(has(SHELF, "ev.target.closest('.nw-shelf-toolwrap')"), 'mousedown 会先关掉菜单，点击无法收起');
  assert.ok(has(SHELF, 'toolMenuKeyRef.current = !!(ev && ev.detail === 0);'), '没有识别键盘打开');
  assert.ok(has(SHELF, 'trigger.focus();'), 'Esc 关菜单后焦点掉回 body');
});
check('P2-16 主题轮换一个半小时槽只换一次，并真的走慢过渡', () => {
  assert.ok(has(APP, 'if (!force && slot === lastSlot) return false;'), 'visibilitychange + focus 仍可能连换两次');
  assert.ok(has(APP, 'rememberRotated(now);'), '换主题后没有记录时间戳');
  assert.ok(has(APP, "setAttribute('data-theme-slow', '1')"), 'R135 慢速过渡没有 setter');
  assert.ok(has(MOTION, '.nw-root[data-theme-slow="1"]'), '慢速过渡的 CSS 规则不见了');
  assert.ok(has(CSS, '.nw-root,\n  .nw-root *,'), '减弱动效没有覆盖根节点自己的主题过渡');
});

console.log('\nA2 — 导出按目标书籍取章节');
check('exportNow 接受 novel 目标并从目标书读章节', () => {
  assert.ok(has(APP, "opts.target.kind === 'novel'"), '仍然只认 chapter 目标');
  assert.ok(has(APP, 'const rows = await NW.db.listChaptersForOutput(novelId);'), '仍在用 activeNovelId 读章节');
  assert.ok(has(APP, 'const own = await NW.db.getChapter(chapterTarget.id).catch(() => null);'), '章节目标的归属书号没有兜底');
});
check('exportTarget 把章节自己的 novelId 带进对话框', () => {
  assert.ok(has(APP, 'novelId: novelId'), '导出目标没有携带 novelId');
  assert.ok(has(APP, '[chapters, novels, activeNovelId, openDialog],'), '文案导出回调缺少 activeNovelId 依赖');
});

console.log('');
console.log(`通过 ${passed} 项，失败 ${failed} 项。`);
if (failed) {
  for (const item of failures) {
    console.log(`\n${item.name}\n${item.error && item.error.stack ? item.error.stack : item.error}`);
  }
  process.exit(1);
}
