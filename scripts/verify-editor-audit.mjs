#!/usr/bin/env node
/**
 * R227: 写作面（60-editor）与完稿面板（89-folio）的回归闸门。
 *
 *   node scripts/verify-editor-audit.mjs
 *
 * 直接读 client/src 的分片，不读 client/client.js：本轮只改这两个文件，
 * bundle 由 scripts/build-client.mjs 另外拼出来。
 *
 * 1. P2-17 —— scrollTo() 曾经用 |value| <= 1 猜单位：滚 1px 会翻一整页，
 *    比例 1 与 1px 又无法区分。现在像素是唯一单位，比例走 scrollToRatio()，
 *    旧调用只剩 (0,1) 区间的小数窗口。下面把两个方法体抠出来真跑一遍。
 * 2. IME —— 组合期的回车只是提交候选词，不能当回车（keyCode 229 同样要挡）；
 *    组合结束还要补一次 onContent，否则状态栏的字数停在拼音之前。
 * 3. 对话框 —— 完稿预览/并排校样是 aria-modal 的整屏层，Ctrl+F / Ctrl+S 不能
 *    穿透到下面的稿纸；完稿抽屉要有 Esc、要挡住 busy 时的重复完稿。
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const editor = readFileSync(join(root, 'client', 'src', '60-editor.js'), 'utf8');
const folio = readFileSync(join(root, 'client', 'src', '89-folio.js'), 'utf8');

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
  }
}
function assert(cond, message) {
  if (!cond) throw new Error(message);
}
/** End (exclusive) of the braces that open at `open`. */
function braceEnd(code, open) {
  let depth = 0;
  let i = open;
  let quote = '';
  while (i < code.length) {
    const ch = code[i];
    const next = code[i + 1];
    if (quote) {
      if (ch === '\\') i += 1;
      else if (ch === quote) quote = '';
    } else if (ch === '/' && next === '/') {
      const nl = code.indexOf('\n', i);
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
function bodyOf(code, signature) {
  const at = code.indexOf(signature);
  assert(at >= 0, '找不到 ' + signature);
  const open = code.indexOf('{', at);
  return code.slice(open + 1, braceEnd(code, open) - 1);
}
function fnBody(code, name) {
  const at = code.indexOf('function ' + name + '(');
  assert(at >= 0, '找不到 function ' + name);
  const open = code.indexOf('{', at);
  return code.slice(open + 1, braceEnd(code, open) - 1);
}
function arrowBody(code, name) {
  const at = code.indexOf('const ' + name + ' = (');
  assert(at >= 0, '找不到 const ' + name);
  const open = code.indexOf('{', at);
  return code.slice(open + 1, braceEnd(code, open) - 1);
}
/** 去掉注释与字符串，只留代码骨架（给「裸调用有没有实现」的静态扫描用）。 */
function codeOnly(source) {
  let out = '';
  let i = 0;
  let quote = '';
  while (i < source.length) {
    const ch = source[i];
    const next = source[i + 1];
    if (quote) {
      if (ch === '\\') {
        i += 2;
        continue;
      }
      if (ch === quote) quote = '';
      i += 1;
      continue;
    }
    if (ch === '/' && next === '/') {
      const nl = source.indexOf('\n', i);
      i = nl < 0 ? source.length : nl;
      continue;
    }
    if (ch === '/' && next === '*') {
      const end = source.indexOf('*/', i + 2);
      i = end < 0 ? source.length : end + 2;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      quote = ch;
      i += 1;
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

const MAX_SCROLL = 1000;
/** 把方法体放进沙箱跑一次，返回 setScrollTop 收到的值。 */
function runScroll(body, value) {
  const calls = [];
  const pending = { current: true };
  const numOf = (v, fallback) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  };
  const clampNum = (n, min, max) => Math.min(max, Math.max(min, n));
  const setScrollTop = (v) => {
    calls.push(v);
  };
  const maxScrollTop = () => MAX_SCROLL;
  const fn = new Function(
    'numOf',
    'clampNum',
    'setScrollTop',
    'maxScrollTop',
    'pendingCenterRef',
    'px',
    'ratio',
    body
  );
  fn(numOf, clampNum, setScrollTop, maxScrollTop, pending, value, value);
  return { calls, pending };
}

// ---------------------------------------------------------------------------
// 1. P2-17: 像素就是像素
// ---------------------------------------------------------------------------
const scrollToBody = bodyOf(editor, 'scrollTo(px) {');
const scrollToRatioBody = bodyOf(editor, 'scrollToRatio(ratio) {');

check('scrollTo(1) 滚 1px，不再翻一整页', () => {
  const { calls } = runScroll(scrollToBody, 1);
  assert(calls.length === 1, 'setScrollTop 没有被调用');
  assert(calls[0] === 1, `1 被当成 ${calls[0]}（旧的比例猜测回来了）`);
});

check('scrollTo 把其余整数/负数/字符串都当像素', () => {
  const cases = [
    [0, 0],
    [2400, 2400],
    [-160, -160],
    ['42', 42],
    ['nope', 0]
  ];
  for (const pair of cases) {
    const { calls } = runScroll(scrollToBody, pair[0]);
    assert(calls[0] === pair[1], `${String(pair[0])} 被当成 ${calls[0]}，期望 ${pair[1]}`);
  }
});

check('scrollTo 只在 (0,1) 的纯小数上兼容旧的比例调用', () => {
  const { calls } = runScroll(scrollToBody, 0.4);
  assert(calls[0] === MAX_SCROLL * 0.4, `0.4 的比例兼容丢了（得到 ${calls[0]}）`);
  const edge = runScroll(scrollToBody, 1.5);
  assert(edge.calls[0] === 1.5, '1.5 又被当成比例了');
});

check('旧的 |value| <= 1 猜单位判断已经删除', () => {
  assert(!/Math\.abs\(raw\)\s*<=\s*1/.test(editor), '60-editor.js 里还留着 Math.abs(raw) <= 1');
  assert(!/Math\.abs/.test(scrollToBody), 'scrollTo 里还有 Math.abs 的旧判断');
});

check('scrollToRatio 收 0..1 并夹紧', () => {
  const cases = [
    [0.25, 250],
    [0, 0],
    [1, 1000],
    [2, 1000],
    [-1, 0],
    ['0.5', 500],
    ['nope', 0]
  ];
  for (const pair of cases) {
    const { calls } = runScroll(scrollToRatioBody, pair[0]);
    assert(calls[0] === pair[1], `scrollToRatio(${String(pair[0])}) 得到 ${calls[0]}，期望 ${pair[1]}`);
  }
});

check('两个滚动 API 都先撤掉待办的居中', () => {
  assert(/pendingCenterRef\.current = false/.test(scrollToBody), 'scrollTo 不再撤掉待办居中（下一帧会被拽回光标）');
  assert(/pendingCenterRef\.current = false/.test(scrollToRatioBody), 'scrollToRatio 不再撤掉待办居中');
});

check('外部 API 只调用真实存在的函数', () => {
  const apiStart = editor.indexOf('if (!apiRef.current) {');
  assert(apiStart >= 0, '找不到 apiRef 的构建块');
  const block = codeOnly(editor.slice(apiStart, braceEnd(editor, editor.indexOf('{', apiStart))));
  const apiKeys = new Set([...block.matchAll(/^\s{8}([A-Za-z_$][\w$]*)\s*\(/gm)].map((m) => m[1]));
  const declared = new Set();
  for (const m of editor.matchAll(/\bfunction\s+([A-Za-z_$][\w$]*)\s*\(/g)) declared.add(m[1]);
  for (const m of editor.matchAll(/\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=/g)) declared.add(m[1]);
  const builtin = new Set([
    'if', 'for', 'while', 'switch', 'catch', 'return', 'typeof', 'function', 'new',
    'delete', 'void', 'await', 'yield', 'do', 'else', 'in', 'of', 'instanceof',
    'Math', 'Number', 'String', 'Boolean', 'Array', 'Object', 'JSON', 'Date',
    'RegExp', 'Promise', 'Error', 'Map', 'Set', 'Symbol', 'parseInt', 'parseFloat',
    'isNaN', 'isFinite', 'encodeURIComponent', 'decodeURIComponent', 'setTimeout',
    'clearTimeout', 'setInterval', 'clearInterval', 'requestAnimationFrame',
    'cancelAnimationFrame', 'queueMicrotask', 'window', 'document', 'localStorage',
    'sessionStorage', 'console', 'structuredClone', 'navigator', 'performance',
    'React', 'NW', 'h'
  ]);
  const missing = [];
  for (const m of block.matchAll(/(?<![.\w$])([A-Za-z_$][\w$]*)\s*\(/g)) {
    const name = m[1];
    if (declared.has(name) || apiKeys.has(name) || builtin.has(name)) continue;
    if (missing.indexOf(name) < 0) missing.push(name);
  }
  assert(missing.length === 0, 'API 里调用了不存在的函数：' + missing.join(', '));
});

check('段落导航的幽灵 API 已删除', () => {
  assert(editor.indexOf('openParaNav') < 0, '60-editor.js 里还有 openParaNav（R171 已删掉这个功能）');
});

// ---------------------------------------------------------------------------
// 2. IME 与快捷键
// ---------------------------------------------------------------------------
check('组合结束补一次 onContent', () => {
  const body = fnBody(editor, 'handleCompositionEnd');
  assert(/notifyContent\(\)/.test(body), 'handleCompositionEnd 没有 notifyContent（状态栏停在拼音之前）');
  const at = body.indexOf('notifyContent()');
  const measure = body.indexOf('scheduleMeasure(true)');
  assert(measure >= 0 && measure < at, 'notifyContent 应该在布局测量之后');
});

check('组合期的回车与 keyCode 229 都被挡住', () => {
  const body = fnBody(editor, 'handleKeyDown');
  assert(/ev\.isComposing/.test(body), 'handleKeyDown 没有挡 isComposing');
  assert(/ev\.keyCode === 229/.test(body), 'handleKeyDown 没有挡 keyCode 229');
  const find = fnBody(editor, 'onFindKeyDown');
  assert(/ev\.keyCode === 229/.test(find), 'onFindKeyDown 丢了 keyCode 229 的拦截');
});

check('整屏对话框吃掉 Ctrl+F / Ctrl+S', () => {
  assert(arrowBody(editor, 'onFindShortcut').indexOf('inDialogShell(') >= 0, '查找快捷键没有让对话框先吃');
  assert(arrowBody(editor, 'onSaveShortcut').indexOf('inDialogShell(') >= 0, '保存快捷键没有让对话框先吃');
  const at = editor.indexOf('const inDialogShell = (target) =>');
  assert(at >= 0, '找不到 inDialogShell');
  const body = editor.slice(at, editor.indexOf('};', at));
  assert(/\[aria-modal="true"\]/.test(body), 'inDialogShell 不认 aria-modal（完稿预览/校样会漏）');
});

// ---------------------------------------------------------------------------
// 3. 完稿面板
// ---------------------------------------------------------------------------
const drawer = folio.slice(
  folio.indexOf('NW.FolioDrawer = function FolioDrawer'),
  folio.indexOf('NW.FolioPreview = function FolioPreview')
);

check('完稿抽屉按 Esc 关闭，且监听先于早退', () => {
  assert(drawer.indexOf("ev.key !== 'Escape'") >= 0, '抽屉没有 Esc 判断');
  assert(drawer.indexOf('p.onClose();') >= 0, '抽屉的 Esc 没有关掉自己');
  const listen = drawer.indexOf("addEventListener('keydown', onKey, true)");
  const early = drawer.indexOf('if (!p.open) return null;');
  assert(listen >= 0 && early >= 0 && listen < early, 'Esc 监听必须在 if (!p.open) 之前注册');
});

check('抽屉的 hooks 都在早退之前（条件调用会崩）', () => {
  const early = drawer.indexOf('if (!p.open) return null;');
  assert(early >= 0, '找不到抽屉的早退');
  assert(early > drawer.indexOf('useState('), '抽屉的 state 声明跑到早退之后了');
  assert(!/use(State|Effect|Memo|Ref|Callback)\(/.test(drawer.slice(early)), '早退之后还有 hooks（React 会报 hook 顺序错）');
});

check('shell 忙的时候不能重复完稿', () => {
  assert(/if \(saving \|\| p\.busy\) return;/.test(drawer), 'capture 没有挡 p.busy（Enter 会绕过 disabled 按钮）');
});

check('完稿列表的每一项是 listitem', () => {
  assert(/role: 'listitem'/.test(drawer), '列表项没有 role="listitem"（父级 role="list" 名存实亡）');
});

check('版本编号按下标倒序补偿（第 N 稿）', () => {
  assert(/labelOf\(row, all\.length - 1 - index, all\.length\)/.test(folio), '校样左页/右页的编号没有按倒序补偿');
  assert(
    /return '第' \+ Math\.max\(1, total - index\) \+ '稿';/.test(folio),
    'labelOf 的兜底编号变了（最新一稿会变成第 1 稿）'
  );
});

// ---------------------------------------------------------------------------
// 4. 两个分片至少能当脚本解析
// ---------------------------------------------------------------------------
check('两个分片都能解析（语法闸门）', () => {
  for (const pair of [
    ['60-editor.js', editor],
    ['89-folio.js', folio]
  ]) {
    try {
      new Function(pair[1]);
    } catch (error) {
      throw new Error(pair[0] + ' 语法错误：' + (error && error.message ? error.message : error));
    }
  }
});

// ---------------------------------------------------------------------------
for (const message of problems) console.log('  FAIL ' + message);
if (problems.length) {
  console.log(`verify-editor-audit: ${problems.length} failed of ${passed + problems.length}`);
  process.exit(1);
}
console.log(`verify-editor-audit: ${passed} passed, 0 failed`);
