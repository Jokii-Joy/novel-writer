#!/usr/bin/env node
// R239 阅读页审计回归：A5（卸载不停声）、B29（朗读列表下标错位），
// 外加这一轮修掉的三个朗读生命周期问题，以及 R227 的目录/双栏换算。
//
// 这里尽量不做「源码里出现某句话」的检查：能拿出来的纯函数就直接跑，
// `speechParagraphs` / `startSpeakHere` / `restartAt` 也是从组件里抽出
// 函数体、用桩跑真代码，避免测试和实现各说各话。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const file = path.resolve(here, '../client/src/62-read.js');
const src = fs.readFileSync(file, 'utf8');

let passed = 0;
const failed = [];

function check(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`  ok   ${name}`);
  } catch (err) {
    failed.push({ name, err });
    console.log(`  FAIL ${name}`);
    console.log(`       ${err && err.message ? err.message : String(err)}`);
  }
}

function assert(cond, message) {
  if (!cond) throw new Error(message || '断言失败');
}

function eq(actual, expected, message) {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) throw new Error(`${message || '值不相等'}：实际 ${a}，期望 ${b}`);
}

// ---- 从源文件里取出真正在跑的那段函数 -------------------------------------

function topLevelFunction(name) {
  const start = src.indexOf(`function ${name}(`);
  assert(start >= 0, `找不到函数 ${name}`);
  // 这个文件里的顶层函数都缩进 2 格，函数体闭合行就是 `\n  }\n`。
  const end = src.indexOf('\n  }\n', start);
  assert(end > start, `函数 ${name} 没有闭合`);
  return src.slice(start, end + 4);
}

function loadFunction(name) {
  // eslint-disable-next-line no-new-func
  return new Function(`${topLevelFunction(name)}\nreturn ${name};`)();
}

function callbackBody(name) {
  const marker = `const ${name} = React.useCallback(`;
  const at = src.indexOf(marker);
  assert(at >= 0, `找不到 useCallback ${name}`);
  const arrow = src.indexOf('=>', at);
  assert(arrow > at, `${name} 不是箭头函数`);
  const open = src.indexOf('{', arrow);
  assert(open > arrow, `${name} 没有函数体`);
  const close = src.indexOf('\n    }, [', open);
  assert(close > open, `${name} 的依赖数组没有找到`);
  return src.slice(open + 1, close);
}

function loadCallback(name, params) {
  // eslint-disable-next-line no-new-func
  return new Function(...params, callbackBody(name));
}

// ---- 假 DOM --------------------------------------------------------------

function node(text, offsetLeft) {
  return {
    textContent: text,
    offsetLeft: Number(offsetLeft) || 0,
    classList: { add() {}, remove() {} },
  };
}

function flowOf(nodes, speakingEl) {
  return {
    querySelectorAll(selector) {
      assert(selector === 'p.nw-read-p', `意外选择器 ${selector}`);
      return nodes;
    },
    querySelector(selector) {
      assert(selector === '.nw-read-p.is-speaking', `意外选择器 ${selector}`);
      return speakingEl || null;
    },
  };
}

function sectionOf(rows) {
  return {
    querySelectorAll(selector) {
      assert(selector === 'p[data-start]', `意外选择器 ${selector}`);
      return rows.map(([base, left]) => ({
        offsetLeft: left,
        getAttribute(key) {
          return key === 'data-start' ? String(base) : null;
        },
      }));
    },
  };
}

// ---- A5：卸载即停声 ------------------------------------------------------

check('A5 卸载 cleanup：作废这一轮、清列表、取消重启计时器、丢掉 Audio、cancel 系统语音', () => {
  const m = src.match(/React\.useEffect\(\(\) => \(\) => \{[\s\S]*?window\.speechSynthesis[\s\S]*?\n    \}, \[\]\);/);
  assert(m, '找不到朗读的卸载 cleanup');
  const block = m[0];
  const gen = block.indexOf('speakRef.current.gen += 1;');
  const list = block.indexOf('speakRef.current.list = [];');
  const timer = block.indexOf('clearTimeout(restartTimerRef.current)');
  const drop = block.indexOf('dropAudio();');
  const cancel = block.indexOf('synth.cancel()');
  assert(gen >= 0, 'cleanup 没有作废 generation');
  assert(list > gen, 'cleanup 没有在作废 generation 之后清空段落列表');
  assert(timer > list, 'cleanup 没有取消 30ms 的自动重念计时器');
  assert(drop > timer, 'cleanup 没有丢弃复用的 Audio / object URL');
  assert(cancel > drop, 'cleanup 没有在停 Audio 之后取消 speechSynthesis');
});

check('A5 在线播放链的 onended/onerror/定时器都检查 generation', () => {
  assert(
    /el\.onended = \(\) => \{\s*if \(speakRef\.current\.gen === gen\) play\(at \+ 1\);\s*\};/.test(src),
    'onended → play(at+1) 没有 gen 保护',
  );
  assert(
    /el\.onerror = \(\) => \{\s*if \(speakRef\.current\.gen === gen\) fail\(/.test(src),
    'onerror 没有 gen 保护',
  );
  assert(
    /window\.setTimeout\(\(\) => \{ if \(speakRef\.current\.gen === gen\) play\(at \+ 1\); \}, 0\);/.test(src),
    '空音频跳过的 setTimeout 没有 gen 保护',
  );
  const guards = src.match(/if \(speakRef\.current\.gen !== gen\) return;/g) || [];
  assert(guards.length >= 4, `播放链的 gen 检查太少：${guards.length}`);
});

check('A5 预取失败已标记处理，不会先冒 unhandledrejection', () => {
  const at = src.indexOf('pending[at] = job;');
  assert(at >= 0, '找不到预取缓存');
  const after = src.slice(at, at + 400);
  assert(/pending\[at\] = job;[\s\S]{0,120}job\.catch\(\(\) => \{\}\);/.test(after), '预取 job 的 rejection 没有先接住');
});

// ---- B29：只有一张段落表，单字段落也要念 ---------------------------------

check('B29 朗读只保留一张段落表，所有入口都走 speechParagraphs()', () => {
  assert(src.includes('const speechParagraphs = React.useCallback(() => {'), '没有统一的段落表');
  // R242：入口从 4 个长到 7 个（上一段 / 下一段 / 从头读 也各要一张表）。
  // 逐个入口认领，而不是钉死个数——少一个就报出是谁，加一个也不必来改测试。
  const entries = [
    'speakRemote',
    'speakFrom',
    'startSpeakHere',
    'restartAt',
    'currentSpeakIndex',
    'speakFromStart',
    'speakNext',
  ];
  for (const entry of entries) {
    const at = src.indexOf(`const ${entry} = React.useCallback`);
    assert(at >= 0, `找不到朗读入口 ${entry}`);
    const next = src.indexOf('React.useCallback(', at + 40);
    const body = src.slice(at, next > at ? next : at + 4000);
    assert(body.includes('speechParagraphs()'), `${entry} 没有走统一段落表`);
  }
  const all = src.match(/querySelectorAll\('p\.nw-read-p'\)/g) || [];
  eq(all.length, 1, '还有入口在直接查未过滤的段落');
  const tts = src.slice(
    src.indexOf('const speechParagraphs = React.useCallback'),
    src.indexOf('const startSpeakHere = React.useCallback'),
  );
  assert(!/length\s*>\s*1/.test(tts), '朗读段里还留着 length > 1 的过滤');
});

check('B29 speechParagraphs 保留单字段落，只丢空段落', () => {
  const speechParagraphs = loadCallback('speechParagraphs', ['flowRef']);
  const nodes = [node('一', 0), node('   ', 0), node('二二', 600), node('三', 600)];
  const list = speechParagraphs({ current: flowOf(nodes) });
  eq(list.map((el) => el.textContent), ['一', '二二', '三'], '单字段落被过滤掉了');
  eq(speechParagraphs({ current: null }).length, 0, '没有正文时应该返回空表');
});

check('B29 startSpeakHere 用同一张表取「当前页第一段」', () => {
  const startSpeakHere = loadCallback('startSpeakHere', [
    'speaking',
    'stopSpeak',
    'flowRef',
    'step',
    'speechParagraphs',
    'pageRef',
    'speakFrom',
  ]);
  const speechParagraphs = loadCallback('speechParagraphs', ['flowRef']);
  const nodes = [node('一', 0), node('二二', 0), node('三', 600), node('四四', 600)];

  const run = (page, speaking = false, list = nodes) => {
    const calls = { stop: 0, from: [] };
    const flow = list.length ? flowOf(list) : null;
    // 组件里的 speechParagraphs 闭包着 flowRef；这里把同一个 flow 包进去，
    // 让 startSpeakHere 调用它时和真实现一样不带参数。
    const speechList = () => speechParagraphs({ current: flow });
    startSpeakHere(
      speaking,
      () => { calls.stop += 1; },
      { current: flow },
      600,
      speechList,
      { current: page },
      (index) => { calls.from.push(index); },
    );
    return calls;
  };

  eq(run(0).from, [0], '当前页应从第一段（单字）开始');
  eq(run(1).from, [2], '第二页应从该页第一段开始');
  eq(run(5).from, [3], '当前页已越过正文时应从最后一段开始，而不是回到书首');
  eq(run(0, true).stop, 1, '正在朗读时再点喇叭应先停');
  eq(run(0, true).from, [], '正在朗读时不应再启动一条播放链');
  eq(run(0, false, []).from, [], '没有正文时不应启动播放');
});

check('B29 restartAt 在统一表里找正在念的那段，下标不会整体后移', () => {
  const restartAt = loadCallback('restartAt', [
    'flowRef',
    'speechParagraphs',
    'stopSpeak',
    'restartTimerRef',
    'speakFromRef',
    'window',
  ]);
  const speechParagraphs = loadCallback('speechParagraphs', ['flowRef']);
  const nodes = [node('一', 0), node('二二', 0), node('三三', 0)];

  const run = (speakingEl) => {
    const calls = { stop: 0, from: [], timeout: [] };
    const timerRef = { current: 0 };
    const flow = flowOf(nodes, speakingEl);
    const speechList = () => speechParagraphs({ current: flow });
    const win = {
      setTimeout(fn, ms) {
        calls.timeout.push(ms);
        timerRef.callback = fn;
        return 42;
      },
    };
    restartAt(
      { current: flow },
      speechList,
      () => { calls.stop += 1; },
      timerRef,
      { current: (index) => { calls.from.push(index); } },
      win,
    );
    return { calls, timerRef };
  };

  const first = run(nodes[1]);
  eq(first.calls.stop, 1, '换档前应先 stop');
  eq(first.calls.timeout, [30], '30ms 后应重念');
  eq(first.timerRef.current, 42, '应记下重启计时器以便停止时取消');
  first.timerRef.callback();
  eq(first.calls.from, [1], '重念取到了错误的下标');
  eq(first.timerRef.current, 0, '计时器触发后应清零');

  const single = run(nodes[0]);
  single.timerRef.callback();
  eq(single.calls.from, [0], '正在念单字段落时重启下标应为 0，不能被当成无效值');

  const none = run(null);
  eq(none.calls.timeout, [], '没有正在念的段落时不应安排重启');
});

check('B29 restartAt 的定时器取最新一帧的 speakFrom，不吃换档前的旧闭包', () => {
  const body = callbackBody('restartAt');
  assert(body.includes('speakFromRef.current(at)'), '定时器没有取最新的 speakFrom');
  assert(!/\bspeakFrom\(at\)/.test(body), '定时器还在调用旧的 speakFrom');
  const start = src.indexOf('const restartAt = React.useCallback');
  const depsStart = src.indexOf('\n    }, [', start);
  const depsEnd = src.indexOf(']);', depsStart);
  assert(start >= 0 && depsStart > start && depsEnd > depsStart, '找不到 restartAt 的依赖数组');
  const deps = src.slice(depsStart, depsEnd + 3);
  assert(deps.includes('[speechParagraphs, stopSpeak]'), `restartAt 的依赖数组不对：${deps}`);
  assert(!deps.includes('[speakFrom,'), 'restartAt 仍然依赖旧的 speakFrom');
});

check('A5 stop 会取消还没触发的 30ms 自动重念', () => {
  const start = src.indexOf('const stopSpeak = React.useCallback');
  const end = src.indexOf('}, [dropAudio]);', start);
  assert(start >= 0 && end > start, '找不到 stopSpeak');
  const block = src.slice(start, end);
  const timer = block.indexOf('clearTimeout(restartTimerRef.current)');
  const cancel = block.indexOf('synth.cancel()');
  assert(timer >= 0, 'stopSpeak 没有取消自动重念计时器');
  assert(timer < cancel, '应先取消计时器再停系统语音');
});

// ---- 纯函数：位置还原 / 双栏页号（R211、R227 防回退） ---------------------

check('offsetPageOf 按章内字符下标选出页号（R211）', () => {
  const offsetPageOf = loadFunction('offsetPageOf');
  const marks = [
    { base: 0, page: 0 },
    { base: 10, page: 2 },
    { base: 20, page: 4 },
  ];
  eq(offsetPageOf(marks, 0), 0);
  eq(offsetPageOf(marks, 15), 2);
  eq(offsetPageOf(marks, 99), 4);
  eq(offsetPageOf(marks, -1), 0);
  eq(offsetPageOf([], 0), null);
  eq(offsetPageOf(marks, 'x'), null);
});

check('pageOfOffsetAt 第二栏向下取整，不会多跳一页（B28 / R227）', () => {
  const pageOfOffsetAt = loadFunction('pageOfOffsetAt');
  const two = sectionOf([
    [0, 0],
    [50, 599],
    [100, 600],
  ]);
  eq(pageOfOffsetAt(two, 0, 600), 0, '章首在第一栏');
  eq(pageOfOffsetAt(two, 50, 600), 0, '第二栏边缘 offsetLeft=599 必须向下取整');
  eq(pageOfOffsetAt(two, 100, 600), 1, '下一页章首');
  eq(pageOfOffsetAt(sectionOf([[0, 0]]), -3, 600), 0, '首个下标之前应落到第一段');
  eq(pageOfOffsetAt(null, 0, 600), null);
  eq(pageOfOffsetAt(two, 0, 0), null, '页宽为 0 时不应除零');
  eq(pageOfOffsetAt(sectionOf([]), 0, 600), null);
});

// ---- 目录 / Esc：R227 的关键顺序仍在 --------------------------------------

check('R227 目录与朗读菜单仍先于关书处理 Esc', () => {
  assert(
    /if \(tocOpen\) \{[\s\S]{0,100}setTocOpen\(false\);[\s\S]{0,40}return;/.test(src),
    'Esc 未先收起目录',
  );
  assert(
    /if \(speakMenu\) \{[\s\S]{0,100}setSpeakMenu\(false\);[\s\S]{0,40}return;/.test(src),
    'Esc 未先收起朗读菜单',
  );
  assert(
    /if \(readSetOpen\) \{[\s\S]{0,100}setReadSetOpen\(false\);[\s\S]{0,40}return;/.test(src),
    'Esc 未先收起阅读设置',
  );
});

// ---- R258：超长段落在客户端按 ≤1200 切块，不再被宿主静默截掉 --------

check('R258 超长段落按 ≤1200 切块：句末优先、不拆代理对、不丢字', () => {
  const split = loadFunction('splitSpeechText');
  eq(split('', 1200), [], '空串不应产出块');
  eq(split('   ', 1200), [], '纯空白不应产出块');
  eq(split('短段。', 1200), ['短段。'], '未超限的段落应原样一块');

  const sentence = '第一句很长。'.repeat(300);
  const parts = split(sentence, 1200);
  assert(parts.length >= 2, '超过上限仍然只有一块');
  for (const p of parts) {
    assert(p.length <= 1200, `块超长：${p.length}`);
    assert(p.endsWith('。'), '句末有标点却没用它切');
  }
  eq(parts.join(''), sentence, '切块丢字或多了字');

  // 1200 处正好落在一个 emoji 的高代理上：必须退一格，绝不能拆开代理对。
  const pair = '\uD83D\uDE00';
  const emoji = 'a'.repeat(1199) + pair + 'b'.repeat(100);
  const e = split(emoji, 1200);
  for (const p of e) {
    assert(p.length <= 1200, '块超长（emoji 场景）');
    for (let i = 0; i < p.length; i += 1) {
      const c = p.charCodeAt(i);
      if (c >= 0xD800 && c <= 0xDBFF) {
        assert(p.charCodeAt(i + 1) >= 0xDC00 && p.charCodeAt(i + 1) <= 0xDFFF, '代理对被拆开');
        i += 1;
      } else {
        assert(!(c >= 0xDC00 && c <= 0xDFFF), '出现了孤立的低代理');
      }
    }
  }
  eq(e.join(''), emoji, '硬切丢了字');

  // 没有任何标点 / 空白：按上限硬切，余数留到最后一块。
  const plain = '字'.repeat(2500);
  eq(split(plain, 1200), ['字'.repeat(1200), '字'.repeat(1200), '字'.repeat(100)]);
});

console.log(`\nverify-read-audit: ${passed} passed, ${failed.length} failed`);
if (failed.length) {
  for (const f of failed) console.log(`  - ${f.name}`);
  process.exitCode = 1;
}
