#!/usr/bin/env node
/**
 * R210: 键盘可达——对话框进得去出得来，菜单走得动，Ctrl+S 在哪都存得住。
 *
 *   node scripts/verify-keys.mjs [bundle]
 *
 * 这一轮修的都是「键盘用户根本用不了」的问题：
 *   - 对话框打开后焦点还在身后的纸上，Tab 一路走进被蒙住的背景；
 *   - 关掉之后焦点掉回 <body>，得从页面开头重新摸；
 *   - 菜单是 role="menu" 却只有 Tab 能走，走到最后出不去（它靠 mouseleave 收）；
 *   - Ctrl+S 只写在 textarea 的 onKeyDown 里，焦点一离开纸面就变成浏览器另存为。
 *
 * 第 1 组读源码契约，第 2 组把两个纯函数（`tabTarget` / `menuStep`）从构建产物
 * 里抠出来真跑：越界回绕是最容易写错又最不容易在肉眼演示里发现的东西。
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
function at(name) {
  // 有函数声明，也有 const 箭头函数（menuKeyNav / returnMenuFocus 都是后者）。
  const forms = ['function ' + name + '(', 'const ' + name + ' = (', 'const ' + name + ' = function'];
  for (let i = 0; i < forms.length; i += 1) {
    const found = code.indexOf(forms[i]);
    if (found >= 0) return found;
  }
  throw new Error('bundle 里找不到 ' + name);
}
function body(name, len) {
  return code.slice(at(name), at(name) + (len || 1600));
}
/** 连函数签名一起取，参数名不能丢（new Function 会把第一段当参数表）。 */
function grab(name) {
  const start = at(name);
  const open = code.indexOf('{', code.indexOf('(', start));
  let depth = 0;
  let quote = '';
  for (let i = open; i < code.length; i += 1) {
    const ch = code[i];
    if (quote) {
      if (ch === '\\') i += 1;
      else if (ch === quote) quote = '';
    } else if (ch === "'" || ch === '"' || ch === '`') quote = ch;
    else if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return code.slice(start, i + 1);
    }
  }
  throw new Error('没能取到 ' + name + ' 的函数体');
}

// ---------------------------------------------------------------------------
// 1. 对话框
// ---------------------------------------------------------------------------
check('对话框有一组键盘规则：自动聚焦、Tab 不出口、关掉还焦点', () => {
  assert(/const FOCUSABLE_SELECTOR =/.test(code), '没有 FOCUSABLE_SELECTOR');
  assert(/NW\.useDialogFocus = useDialogFocus;/.test(code), 'useDialogFocus 没有对外暴露');
  const hook = body('useDialogFocus', 2600);
  assert(/firstStopIn\(box\)/.test(hook), '打开时没有找落点');
  assert(/first\.focus\(\)/.test(hook), '打开时没有把焦点送进去');
  assert(/back\.focus\(\)/.test(hook), '关闭时没有把焦点还回去');
  assert(/addEventListener\('keydown', onKey, true\)/.test(hook), '没有装 Tab 拦截');
  assert(/tabTarget\(at, list\.length, ev\.shiftKey\)/.test(hook), 'Tab 没有走回绕规则');
});

check('落点优先正文：一进来落在「✕」上的话空格就把框关了', () => {
  const stop = body('firstStopIn', 500);
  const bodyAt = stop.indexOf('.nw-modal-body');
  const footAt = stop.indexOf('.nw-modal-foot');
  assert(bodyAt > 0 && footAt > bodyAt, 'firstStopIn 的先后顺序不是正文 → 页脚');
});

check('两个对话框容器都用上了这套规则', () => {
  const modal = body('Modal', 1200);
  assert(/useDialogFocus\(\)/.test(modal), '40-ui 的 Modal 没有接');
  assert(/ref: boxRef/.test(modal), '40-ui 的 Modal 没有把 ref 挂到 .nw-modal 上');
  const reqAt = code.indexOf('function ModalRequest');
  assert(reqAt > 0, '找不到 ModalRequest');
  const req = code.slice(reqAt, reqAt + 1800);
  assert(/NW\.useDialogFocus\(\)/.test(req), 'prompt/确认框没有接');
  assert(/ref: boxRef/.test(req), 'prompt/确认框没有挂 ref');
});

// ---------------------------------------------------------------------------
// 2. 菜单
// ---------------------------------------------------------------------------
check('菜单有方向键 / Home / End / Esc / Tab 的处理器', () => {
  const nav = body('menuKeyNav', 1600);
  assert(/ArrowDown/.test(nav) && /ArrowUp/.test(nav), '没有上下方向键');
  assert(/Home/.test(nav) && /End/.test(nav), '没有 Home / End');
  assert(/Escape/.test(nav), '没有 Esc');
  assert(/key === 'Tab'/.test(nav), '没有处理 Tab');
  assert(/menuStep\(at,/.test(nav), '方向键没有走回绕规则');
});

check('章节菜单和侧栏「更多」都挂上了处理器', () => {
  assert(/onKeyDown: onMenuKeyDown,/.test(code), '章节菜单没有挂 onKeyDown');
  const count = (code.match(/onKeyDown: onToolMenuKeyDown/g) || []).length;
  assert(count === 2, `侧栏「更多」有两个容器（顶栏/底栏），实际挂上了 ${count} 个`);
});

check('Esc 收起菜单并把焦点还给触发它的按钮', () => {
  const close = body('returnMenuFocus', 500);
  assert(/menuAnchorRef\.current/.test(close), '没有记住触发者');
  assert(/at\.focus\(\)/.test(close), '没有把焦点还回去');
  assert(/menuAnchorRef\.current = anchor \|\| null;/.test(code), '打开菜单时没有存下触发者');
  assert(/returnMenuFocus\(\)/.test(body('onMenuKeyDown', 400)), 'Esc 路径没有还焦点');
});

check('只有键盘打开的菜单才搬焦点（悬停抢焦点会打断正在写字的人）', () => {
  assert(/fromKey: !!fromKey/.test(code), '菜单状态里没有记「是不是键盘打开的」');
  assert(/ev\.detail === 0/.test(code), '没有用 detail === 0 判断键盘激活');
  const eff = code.slice(code.indexOf('if (!opened || !menu.fromKey) return;'), code.indexOf('if (!opened || !menu.fromKey) return;') + 400);
  assert(/querySelector\('\[role="menuitem"\]'\)/.test(eff), '键盘打开时没有聚焦第一项');
});

// ---------------------------------------------------------------------------
// 3. Ctrl+S
// ---------------------------------------------------------------------------
check('Ctrl+S 是窗口级捕获监听，焦点不在纸面上也存得住', () => {
  assert(/const onSaveShortcut = \(ev\) =>/.test(code), '没有 onSaveShortcut');
  const fn = code.slice(code.indexOf('const onSaveShortcut'), code.indexOf('const onSaveShortcut') + 700);
  assert(/ctrlKey \|\| ev\.metaKey/.test(fn), '没有认 Ctrl / Cmd');
  assert(/toLowerCase\(\) !== 's'/.test(fn), '没有只认 s 键');
  assert(/closest\('\.nw-modal-mask'\)/.test(fn), '没有让对话框先拿这个键');
  assert(/flushNow\(\)/.test(fn), '没有真的保存');
  assert(/addEventListener\('keydown', onSaveShortcut, true\)/.test(code), '没有装上去');
  assert(/removeEventListener\('keydown', onSaveShortcut, true\)/.test(code), '卸载时没有摘掉');
});

// ---------------------------------------------------------------------------
// 4. 两个纯函数，真跑
// ---------------------------------------------------------------------------
const tabTarget = new Function(grab('tabTarget') + '\nreturn tabTarget;')();
const menuStep = new Function(grab('menuStep') + '\nreturn menuStep;')();

check('Tab 正向：只有走到最后一项才回绕', () => {
  assert(tabTarget(0, 3, false) === -1, '第一项就回绕了，中间的项会跳不过去');
  assert(tabTarget(1, 3, false) === -1, '第二项不该回绕');
  assert(tabTarget(2, 3, false) === 0, '最后一项没有回到第一项');
});

check('Tab 反向：只有走到第一项才回绕到末尾', () => {
  assert(tabTarget(0, 3, true) === 2, '第一项反向没有回绕到末尾');
  assert(tabTarget(2, 3, true) === -1, '最后一项反向不该回绕');
  assert(tabTarget(1, 3, true) === -1, '中间项反向不该回绕');
});

check('焦点丢到框外时拽回框内', () => {
  assert(tabTarget(-1, 3, false) === 0, '焦点在框外时正向没有回到第一项');
  assert(tabTarget(-1, 3, true) === 2, '焦点在框外时反向没有落到最后一项');
  assert(tabTarget(0, 0, false) === -1, '空对话框不该给下标');
});

check('菜单方向键上下循环，第一项按 ↑ 落到最后一项', () => {
  assert(menuStep(-1, 1, 4) === 0, '焦点还在触发按钮上时 ↓ 没有落到第一项');
  assert(menuStep(-1, -1, 4) === 3, '焦点还在触发按钮上时 ↑ 没有落到最后一项');
  assert(menuStep(0, -1, 4) === 3, '第一项按 ↑ 没有回绕');
  assert(menuStep(3, 1, 4) === 0, '最后一项按 ↓ 没有回绕');
  assert(menuStep(1, 1, 4) === 2, '普通步进算错了');
  assert(menuStep(0, 1, 0) === -1, '空菜单不该给下标');
});

console.log('');
if (problems.length) {
  console.log(`结果: ${passed} 通过, ${problems.length} 失败`);
  process.exit(1);
}
console.log(`结果: ${passed} 通过, 0 失败`);
