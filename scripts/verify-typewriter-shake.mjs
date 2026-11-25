#!/usr/bin/env node
/**
 * R222: 打字机与段落光带不能同时拥有同一帧，摸鱼纸条必须边打边同步。
 *
 *   node scripts/verify-typewriter-shake.mjs [bundle]
 *
 * 1. 「在非最后一行打字时页面上下抖动」的成因是两条滚动规则在同一帧里轮流
 *    生效：`caretScrollTop('center')` 在光标已经落在中间时按死区返回 null，
 *    `planCaretScroll` 于是落到 `planBandScroll`（把整段顶到上沿），下一帧
 *    居中规则又把视口拽回去。段落超过半个窗格高就互相触发，一次一行。现在
 *    typewriter 开着时只允许居中规则碰 scrollTop。
 *
 * 2. 摸鱼纸条（PiP 与原生条）过去只在 pagehide / Esc 时写回。现在输入即镜像：
 *    编辑器给一条不抢视口的 `setContentLive`（保住光标、只做布局测量），
 *    app 侧 poll 到新 revision 就落一次，条文自身用 260ms 防抖。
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
  }
}
function assert(cond, message) {
  if (!cond) throw new Error(message);
}
/** End (exclusive) of the braces that open at `open`. */
function braceEnd(open) {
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
  const at = code.indexOf('function ' + name + '(');
  assert(at >= 0, 'bundle 里找不到 function ' + name);
  const open = code.indexOf('{', at);
  return code.slice(at, braceEnd(open));
}
function grabMethod(name, argHint) {
  const needle = name + '(' + argHint + ') {';
  const at = code.indexOf(needle);
  assert(at >= 0, 'bundle 里找不到方法 ' + needle);
  return code.slice(at, braceEnd(code.indexOf('{', at)));
}

// ---------------------------------------------------------------------------
// 1. one scroll rule per frame
// ---------------------------------------------------------------------------
check('打字机居中时，planCaretScroll 不再落到段落光带', () => {
  const src = grab('planCaretScroll');
  const guard = src.indexOf("if (mode === 'center') return null;");
  const band = src.indexOf('return planBandScroll(view, getM);');
  assert(guard >= 0, 'planCaretScroll 缺少 mode === "center" 的拦截（抖动会回来）');
  assert(band >= 0, 'planCaretScroll 不再有段落光带这条兜底');
  assert(guard < band, '拦截必须在光带兜底之前，否则那一帧仍旧是两条规则轮流');
});

check('typewriter 关掉时段落光带仍然生效', () => {
  const src = grab('planCaretScroll');
  assert(/return planBandScroll\(view, getM\);\s*\}\s*$/.test(src), '光带兜底不再是最后一步（非打字机模式会失去段落跟随）');
  assert(/cfg\.typewriterOn !== false && !arrowNav \? 'center' : 'nearest'/.test(src), 'mode 的判定变了，拦截条件会对不上');
});

check('居中规则保留半个行高的死区与 typewriterRoom 的下限', () => {
  const src = grab('caretScrollTop');
  assert(/Math\.abs\(target - current\) < Math\.max\(1, lineHeightPx\(\) \* 0\.5\)/.test(src), '居中的死区被改动（亚行级别的重排会把页面推动）');
  assert(/const floor = typewriterRoom\(v\)/.test(src), '居中目标缺少 typewriterRoom 下限（文首那几行无法居中）');
});

// ---------------------------------------------------------------------------
// 2. live mirror from the 摸鱼 strip
// ---------------------------------------------------------------------------
check('编辑器提供不抢视口的 setContentLive', () => {
  const src = grabMethod('setContentLive', 'next');
  assert(/setSelectionRange\(caret, caret\)/.test(src), 'setContentLive 没有保住原来的光标');
  assert(/scheduleMeasure\(false\)/.test(src), 'setContentLive 必须只做布局测量（传 true 会把稿纸重新居中）');
  assert(!/settleFullReplace\(/.test(src), 'setContentLive 不能走 settleFullReplace（它会 scheduleMeasure(true) 并落保存）');
  assert(/ta\.value = text/.test(src), 'setContentLive 没有真的换掉缓冲区');
});

check('摸鱼草稿的收尾写入仍然走 applyMoyuDraft', () => {
  const at = code.indexOf('const applyMoyuDraft = useCallback');
  assert(at >= 0, '找不到 applyMoyuDraft');
  const body = code.slice(at, code.indexOf('const pollMoyu = useCallback', at));
  assert(/live && typeof editor\.setContentLive === 'function'/.test(body), '实时镜像没有优先用 setContentLive');
  assert(/if \(live\) return;/.test(body), '换章时实时镜像仍然会写进当前章');
});

check('pollMoyu 收下「未关闭」的 revision', () => {
  const at = code.indexOf('const pollMoyu = useCallback');
  assert(at >= 0, '找不到 pollMoyu');
  const body = code.slice(at, code.indexOf('const openMoyuPip = useCallback', at));
  assert(!/if \(!state\.closed\) return;/.test(body), 'pollMoyu 又在等 closed（ESC 才同步）');
  assert(/applyMoyuDraft\(state, \{ live: !closed \}\)/.test(body), 'pollMoyu 没有把实时 revision 交给 applyMoyuDraft');
});

check('PiP 条文边打边推，关闭前把最后一笔也推出去', () => {
  const at = code.indexOf('const openMoyuPip = useCallback');
  assert(at >= 0, '找不到 openMoyuPip');
  const body = code.slice(at, code.indexOf('const openMoyu = useCallback', at));
  assert(/addEventListener\('input'/.test(body), 'PiP 条文没有 input 监听（不会实时同步）');
  assert(/260\)/.test(body), '实时同步的防抖不见了（每个键都写一次库）');
  assert(/addEventListener\('pagehide'/.test(body) && /flushDraft\(false\)/.test(body), '关闭时不再写最后一笔');
});

// ---------------------------------------------------------------------------
for (const message of problems) console.log('  FAIL ' + message);
if (problems.length) {
  console.log(`verify-typewriter-shake: ${problems.length} failed of ${passed + problems.length}`);
  process.exit(1);
}
console.log(`verify-typewriter-shake: ${passed} passed, 0 failed`);
