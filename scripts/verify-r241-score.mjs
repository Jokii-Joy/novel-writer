// R241 · F2 — L2 selftest for the `score` route (Host side).
//
// Run: node scripts/verify-r241-score.mjs
//
// Contract: docs/CONTRACT-R241.md §2 / §2.4.1 (L2-W1..W6) / §2.7, plus
// docs/LEAD-RULINGS.md A-07 / A-08 / A-09 / A-10.
//
// No network and no real model: a stubbed `llm` service feeds canned chunks
// through the real `dispatch()` path. Read-only — nothing is written to disk.
// Exit code is non-zero when any check fails, so it can gate CI.

import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');

const ai = await import(new URL('../lib/ai.js', import.meta.url).href);
const routes = await import(new URL('../lib/routes.js', import.meta.url).href);

let passed = 0;
const failures = [];

function record(name, error) {
  failures.push(`${name} :: ${error && error.message ? error.message : String(error)}`);
  console.log(`  ✗ ${name} — ${error && error.message ? error.message : String(error)}`);
}
function check(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`  ✓ ${name}`);
  } catch (error) {
    record(name, error);
  }
}
async function checkAsync(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`  ✓ ${name}`);
  } catch (error) {
    record(name, error);
  }
}
/** Assert that `fn` throws an error carrying `code`, quoting the raw reply. */
function throwsCode(fn, code, raw) {
  try {
    fn();
  } catch (error) {
    assert.equal(
      error.code,
      code,
      `期望 code=${code}，实际 ${error.code}（${error.message}）\n      模型返回原文：${String(raw).slice(0, 200)}`,
    );
    return error;
  }
  throw new Error(`期望抛 ${code}，但没有抛\n      模型返回原文：${String(raw).slice(0, 200)}`);
}

const KEYS = ['structure', 'character', 'diction', 'rhythm', 'dialogue', 'logic'];
const LABELS = ['结构', '人物', '语言', '节奏', '对话', '逻辑'];
const SCORES = [70, 82, 76, 65, 72, 80];
const dims = (scores) => KEYS.map((key, i) => ({ key, score: scores[i] }));

const goodJson = JSON.stringify({
  dimensions: KEYS.map((key, i) => ({ key, score: SCORES[i], comment: `${key} 的一句评语` })),
  summary: '骨架是好的，主要问题在节奏。',
  suggestions: [
    { dimension: 'rhythm', text: '把雨夜对话压到三段。' },
    { dimension: 'diction', text: '「淡淡的」删掉三处。' },
    { dimension: 'character', text: '给老周一个自己的目的。' },
  ],
  total: 78,
});

const BODY = '　　沈砚秋把灯芯挑亮了一点。\n　　窗外的雨已经下了三天。';

function makeCtx(chunks, capture) {
  const llm = {
    stream(request) {
      if (capture) capture.push(request);
      return (async function* () {
        for (const chunk of chunks) yield chunk;
      })();
    },
  };
  return { get: (name) => (name === 'llm' ? llm : undefined) };
}
const textDelta = (text) => ({ type: 'text-delta', text });
const okChunks = [textDelta('```json\n'), textDelta(goodJson), textDelta('\n```')];

// ---------------------------------------------------------------------------
console.log('\n§2.4.1 / A-09 — computeScoreTotal（返回形状 + L2-W1..W6）');
// ---------------------------------------------------------------------------

check('A-09 返回形状恰为 { total, weights, focus }', () => {
  const r = ai.computeScoreTotal(dims(SCORES), 'rhythm,dialogue');
  assert.deepEqual(Object.keys(r).sort(), ['focus', 'total', 'weights']);
  assert.equal(typeof r.total, 'number');
  assert.equal(Array.isArray(r.weights), true);
  assert.equal(Array.isArray(r.focus), true);
});

check('L2-W1 focus 空 → W=[20,20,20,15,15,10] total=74', () => {
  const r = ai.computeScoreTotal(dims(SCORES), '');
  assert.deepEqual(r.weights, [20, 20, 20, 15, 15, 10]);
  assert.equal(r.total, 74);
  assert.deepEqual(r.focus, []);
});

check('L2-W2 focus=rhythm,dialogue → W=[16,15,15,23,23,8] total=73', () => {
  const r = ai.computeScoreTotal(dims(SCORES), 'rhythm,dialogue');
  assert.deepEqual(r.weights, [16, 15, 15, 23, 23, 8]);
  assert.equal(r.total, 73);
  assert.deepEqual(r.focus, ['rhythm', 'dialogue']);
});

check('L2-W3 focus=logic 全 100 → W=[18,18,18,14,14,18] total=100', () => {
  const r = ai.computeScoreTotal(dims([100, 100, 100, 100, 100, 100]), 'logic');
  assert.deepEqual(r.weights, [18, 18, 18, 14, 14, 18]);
  assert.equal(r.total, 100);
});

check('L2-W4 去重 + 过滤未知 → 与 L2-W2 同值', () => {
  const r = ai.computeScoreTotal(dims(SCORES), 'rhythm,dialogue,rhythm,unknownkey');
  assert.deepEqual(r.weights, [16, 15, 15, 23, 23, 8]);
  assert.equal(r.total, 73);
  assert.deepEqual(r.focus, ['rhythm', 'dialogue'], 'focus 是生效后列表，不是入参原样');
});

check('L2-W5 全 0 → total=0', () => {
  assert.equal(ai.computeScoreTotal(dims([0, 0, 0, 0, 0, 0]), 'rhythm,dialogue').total, 0);
});

check('L2-W6 ΣW 恒等于 100（6 组 focus）', () => {
  for (const focus of ['', 'all', 'logic', 'rhythm,dialogue',
    'structure,character,diction,rhythm,dialogue,logic', 'logic,logic']) {
    const r = ai.computeScoreTotal(dims(SCORES), focus);
    const sum = r.weights.reduce((a, b) => a + b, 0);
    assert.equal(sum, 100, `focus=${focus} 时 ΣW=${sum}`);
    assert.equal(r.weights.length, 6);
  }
});

check('focus 书写顺序不影响结果（按维度序重排）', () => {
  const a = ai.computeScoreTotal(dims(SCORES), 'dialogue,rhythm');
  const b = ai.computeScoreTotal(dims(SCORES), 'rhythm,dialogue');
  assert.deepEqual(a.weights, b.weights);
  assert.deepEqual(a.focus, ['rhythm', 'dialogue']);
});

check('focus=all → 无侧重（W0）', () => {
  const r = ai.computeScoreTotal(dims(SCORES), 'all');
  assert.deepEqual(r.weights, [20, 20, 20, 15, 15, 10]);
  assert.deepEqual(r.focus, []);
});

check('focus 传数组也接受', () => {
  assert.deepEqual(ai.computeScoreTotal(dims(SCORES), ['rhythm', 'dialogue']).weights, [16, 15, 15, 23, 23, 8]);
});

check('维度顺序无关（按 key 查表）', () => {
  const r = ai.computeScoreTotal([...dims(SCORES)].reverse(), 'rhythm,dialogue');
  assert.deepEqual(r.weights, [16, 15, 15, 23, 23, 8]);
  assert.equal(r.total, 73);
});

check('缺维度 → score-parse-failed（不补 0 分）', () => {
  throwsCode(() => ai.computeScoreTotal(dims(SCORES).slice(1), ''), 'score-parse-failed', '<缺 logic>');
});

check('分数非数字 → score-parse-failed（不静默当 0）', () => {
  const bad = dims(SCORES);
  bad[2] = { key: 'diction', score: 'abc' };
  throwsCode(() => ai.computeScoreTotal(bad, ''), 'score-parse-failed', JSON.stringify(bad[2]));
});

check('并列裁决：r 相等时按维度序（focus=logic 手算复核）', () => {
  // boosted=[20,20,20,15,15,20] S=110 → r=[.1818×4, .6363×2]，取前 R=2 → rhythm,dialogue
  assert.deepEqual(
    ai.computeScoreTotal(dims([100, 100, 100, 100, 100, 100]), 'logic').weights,
    [18, 18, 18, 14, 14, 18],
  );
});

// ---------------------------------------------------------------------------
console.log('\n§2.7 #3 — parseScoreJson');
// ---------------------------------------------------------------------------

check('裸 JSON 解析 + 归一', () => {
  const p = ai.parseScoreJson(goodJson);
  assert.equal(p.dimensions.length, 6);
  assert.deepEqual(p.dimensions.map((d) => d.key), KEYS);
  assert.deepEqual(p.dimensions.map((d) => d.label), LABELS);
  assert.deepEqual(p.dimensions.map((d) => d.max), [100, 100, 100, 100, 100, 100]);
  assert.deepEqual(p.dimensions.map((d) => d.score), SCORES);
  assert.equal(p.summary, '骨架是好的，主要问题在节奏。');
  assert.equal(p.suggestions.length, 3);
  assert.equal(p.modelTotal, 78);
  assert.equal(p.dimensions.every((d) => d.weight === undefined), true, 'weight 由 scoreChapter 填');
});

check('```json 围栏 + 前后多说话 → 仍能解析', () => {
  const wrapped = `好的，这是评分：\n\`\`\`json\n${goodJson}\n\`\`\`\n希望对你有帮助。`;
  const p = ai.parseScoreJson(wrapped);
  assert.equal(p.dimensions.length, 6);
  assert.equal(p.modelTotal, 78);
});

check('尾逗号 → 一次修复后解析成功', () => {
  assert.equal(ai.parseScoreJson(goodJson.replace('}],"summary"', '},],"summary"')).dimensions.length, 6);
});

check('key 大小写/空白归一（"  Rhythm " → rhythm）', () => {
  const messy = JSON.parse(goodJson);
  messy.dimensions[3].key = '  Rhythm ';
  const p = ai.parseScoreJson(JSON.stringify(messy));
  assert.equal(p.dimensions[3].key, 'rhythm');
  assert.equal(p.dimensions[3].label, '节奏');
});

check('多余维度忽略', () => {
  const extra = JSON.parse(goodJson);
  extra.dimensions.push({ key: 'pov', score: 99, comment: '不该出现' });
  assert.equal(ai.parseScoreJson(JSON.stringify(extra)).dimensions.length, 6);
});

check('score 越界夹取到 0..max', () => {
  const wild = JSON.parse(goodJson);
  wild.dimensions[0].score = 250;
  wild.dimensions[1].score = -40;
  const p = ai.parseScoreJson(JSON.stringify(wild));
  assert.equal(p.dimensions[0].score, 100);
  assert.equal(p.dimensions[1].score, 0);
});

check('suggestions 多于 3 条 → 取前 3', () => {
  const more = JSON.parse(goodJson);
  more.suggestions.push({ dimension: 'logic', text: '第四条不该出现' });
  const p = ai.parseScoreJson(JSON.stringify(more));
  assert.equal(p.suggestions.length, 3);
  assert.equal(p.suggestions[2].dimension, 'character');
});

check('suggestions 未知 dimension → 空串', () => {
  const unknown = JSON.parse(goodJson);
  unknown.suggestions[0].dimension = 'pov';
  assert.equal(ai.parseScoreJson(JSON.stringify(unknown)).suggestions[0].dimension, '');
});

check('modelTotal 缺失 → null（不是 0）', () => {
  const noTotal = JSON.parse(goodJson);
  delete noTotal.total;
  assert.equal(ai.parseScoreJson(JSON.stringify(noTotal)).modelTotal, null);
});

check('modelTotal 为 null → null（Number(null) 不能变成 0）', () => {
  const nullTotal = JSON.parse(goodJson);
  nullTotal.total = null;
  assert.equal(ai.parseScoreJson(JSON.stringify(nullTotal)).modelTotal, null);
});

check('modelTotal 为数字字符串 → 归一', () => {
  const strTotal = JSON.parse(goodJson);
  strTotal.total = '78.6';
  assert.equal(ai.parseScoreJson(JSON.stringify(strTotal)).modelTotal, 79);
});

check('找不到 {} → score-parse-failed', () => {
  const raw = '模型这次只回了这句话';
  throwsCode(() => ai.parseScoreJson(raw), 'score-parse-failed', raw);
});

check('JSON 彻底损坏 → score-parse-failed', () => {
  const raw = '{"dimensions": [oops';
  throwsCode(() => ai.parseScoreJson(raw), 'score-parse-failed', raw);
});

check('解析结果是数组 → score-parse-failed', () => {
  const raw = '[1,2,3]';
  throwsCode(() => ai.parseScoreJson(raw), 'score-parse-failed', raw);
});

check('缺一个维度 → score-parse-failed', () => {
  const missing = JSON.parse(goodJson);
  missing.dimensions.pop();
  const raw = JSON.stringify(missing);
  throwsCode(() => ai.parseScoreJson(raw), 'score-parse-failed', raw);
});

check('维度 comment 为空 → score-parse-failed', () => {
  const noComment = JSON.parse(goodJson);
  noComment.dimensions[2].comment = '   ';
  const raw = JSON.stringify(noComment);
  throwsCode(() => ai.parseScoreJson(raw), 'score-parse-failed', raw);
});

check('summary 为空 → score-parse-failed', () => {
  const noSummary = JSON.parse(goodJson);
  noSummary.summary = '';
  const raw = JSON.stringify(noSummary);
  throwsCode(() => ai.parseScoreJson(raw), 'score-parse-failed', raw);
});

check('有效建议不足 3 条 → score-parse-failed', () => {
  const two = JSON.parse(goodJson);
  two.suggestions.pop();
  const raw = JSON.stringify(two);
  throwsCode(() => ai.parseScoreJson(raw), 'score-parse-failed', raw);
});

check('建议 text 为空被丢弃 → 不足 3 条则失败', () => {
  const blank = JSON.parse(goodJson);
  blank.suggestions[1].text = '   ';
  const raw = JSON.stringify(blank);
  throwsCode(() => ai.parseScoreJson(raw), 'score-parse-failed', raw);
});

// ---------------------------------------------------------------------------
console.log('\n§2.7 #7 / A-08 / A-10 — SCORE_SYSTEM 导出与 5 条内容约束');
// ---------------------------------------------------------------------------

check('A-08 SCORE_SYSTEM 已导出且非空', () => {
  assert.equal(typeof ai.SCORE_SYSTEM, 'string');
  assert.ok(ai.SCORE_SYSTEM.length > 200, `长度 ${ai.SCORE_SYSTEM.length} 过短`);
});

check('A-08 SCORE_SYSTEM 含全部 6 个维度 key', () => {
  for (const key of KEYS) assert.ok(ai.SCORE_SYSTEM.includes(key), `SCORE_SYSTEM 缺 ${key}`);
});

check('A-10 ① 只输出 JSON、不要解释文字、不要 markdown 围栏', () => {
  const s = ai.SCORE_SYSTEM;
  assert.ok(s.includes('只输出一个 JSON 对象'));
  assert.ok(s.includes('不要任何解释'));
  assert.ok(s.includes('代码围栏'));
});

check('A-10 ② 6 个 key 与中文 label 一一对应，且要求英文小写', () => {
  const s = ai.SCORE_SYSTEM;
  KEYS.forEach((key, i) => {
    assert.ok(s.includes(`${key} ${LABELS[i]}`), `缺「${key} ${LABELS[i]}」配对`);
  });
  assert.ok(s.includes('英文小写'), '必须要求 key 用英文小写');
  assert.ok(s.includes('不要翻译'), '必须要求不要翻译 key');
});

check('A-10 ③ 每个维度各自声明 score 取值范围 0..max', () => {
  const s = ai.SCORE_SYSTEM;
  for (const key of KEYS) {
    const line = s.split('\n').find((l) => l.includes(`${key} `));
    assert.ok(line, `找不到 ${key} 那一行`);
    assert.ok(line.includes('0..max'), `${key} 行未声明 0..max：${line}`);
    assert.ok(line.includes('max=100'), `${key} 行未声明 max=100：${line}`);
  }
});

check('A-10 ④ 不得要求模型输出总分', () => {
  const s = ai.SCORE_SYSTEM;
  assert.equal(s.includes('total'), false, 'SCORE_SYSTEM 不得出现 total');
  assert.equal(s.includes('总分'), false, 'SCORE_SYSTEM 不得要求模型给总分');
  assert.equal(s.includes('印象分'), false);
});

check('A-10 ⑤ 不得要求复述正文', () => {
  assert.ok(ai.SCORE_SYSTEM.includes('不要复述正文'));
});

check('§2.7 #7 导出常量值与契约一致', () => {
  assert.equal(ai.SCORE_DIMENSIONS.length, 6);
  assert.deepEqual(ai.SCORE_DIMENSIONS.map((d) => d.key), KEYS);
  assert.deepEqual(ai.SCORE_DIMENSIONS.map((d) => d.label), LABELS);
  assert.deepEqual(ai.SCORE_DIMENSIONS.map((d) => d.baseWeight), [20, 20, 20, 15, 15, 10]);
  assert.equal(ai.SCORE_DIMENSIONS.reduce((a, d) => a + d.baseWeight, 0), 100);
  assert.equal(ai.SCORE_MAX_CHARS, 20000);
  assert.equal(ai.SCORE_HARD_MAX_CHARS, 120000);
  assert.equal(ai.SCORE_MAX_TOKENS, 8000);
});

// ---------------------------------------------------------------------------
console.log('\n§2.2 / §2.3 / §2.5 — dispatch("score") 端到端（打桩 llm）');
// ---------------------------------------------------------------------------

await checkAsync('正常流：total / weights / model / focus / scoredChars / truncated / modelTotal', async () => {
  const data = await routes.dispatch(makeCtx(okChunks), {}, 'score', {
    text: BODY, chapterTitle: '第三章 雨夜', novelTitle: '灯下集',
    focus: 'rhythm,dialogue', provider: 'stub', model: 'stub-model',
  });
  assert.equal(data.score.total, 73);
  assert.deepEqual(data.score.dimensions.map((d) => d.weight), [16, 15, 15, 23, 23, 8]);
  assert.deepEqual(data.score.dimensions.map((d) => d.score), SCORES);
  assert.equal(data.score.dimensions.length, 6);
  assert.deepEqual(data.score.dimensions.map((d) => d.label), LABELS);
  assert.deepEqual(data.score.dimensions.map((d) => d.max), [100, 100, 100, 100, 100, 100]);
  assert.equal(data.score.summary, '骨架是好的，主要问题在节奏。');
  assert.equal(data.score.suggestions.length, 3);
  assert.equal(data.model, 'stub/stub-model');
  assert.deepEqual(data.focus, ['rhythm', 'dialogue']);
  assert.equal(data.scoredChars, BODY.length);
  assert.equal(data.truncated, false);
  assert.equal(data.modelTotal, 78);
});

await checkAsync('H-1 阻断级：request 必须带 sessionId（缺省回退 nw-web）', async () => {
  const capture = [];
  await routes.dispatch(makeCtx(okChunks, capture), {}, 'score', { text: BODY, provider: 'stub', model: 'stub-model' });
  assert.equal(capture.length, 1);
  assert.equal(capture[0].sessionId, 'nw-web');
});

await checkAsync('H-1：显式 sessionId 原样透传', async () => {
  const capture = [];
  await routes.dispatch(makeCtx(okChunks, capture), {}, 'score', {
    text: BODY, provider: 'stub', model: 'stub-model', sessionId: 'my-session',
  });
  assert.equal(capture[0].sessionId, 'my-session');
});

await checkAsync('H-1：maxTokens === SCORE_MAX_TOKENS（不是 MAX_TOKENS=2000）', async () => {
  const capture = [];
  await routes.dispatch(makeCtx(okChunks, capture), {}, 'score', { text: BODY, provider: 'stub', model: 'stub-model' });
  assert.equal(capture[0].maxTokens, 8000);
});

await checkAsync('H-1：messages 单条 user，system 已折进 prompt', async () => {
  const capture = [];
  await routes.dispatch(makeCtx(okChunks, capture), {}, 'score', {
    text: BODY, chapterTitle: '第三章 雨夜', novelTitle: '灯下集', provider: 'stub', model: 'stub-model',
  });
  assert.equal(capture[0].messages.length, 1);
  assert.equal(capture[0].messages[0].role, 'user');
  const prompt = capture[0].messages[0].content[0].text;
  assert.ok(prompt.includes('structure'), 'system prompt 应折进同一条 user message');
  assert.ok(prompt.includes('章节标题：第三章 雨夜'));
  assert.ok(prompt.includes('书名：灯下集'));
  assert.ok(prompt.includes('<<<正文开始>>>'));
  assert.ok(prompt.includes(BODY));
});

await checkAsync('无 chapterTitle/novelTitle → prompt 省略该行（不写占位）', async () => {
  const capture = [];
  await routes.dispatch(makeCtx(okChunks, capture), {}, 'score', { text: BODY, provider: 'stub', model: 'stub-model' });
  const prompt = capture[0].messages[0].content[0].text;
  assert.equal(prompt.includes('章节标题：'), false);
  assert.equal(prompt.includes('书名：'), false);
  assert.equal(prompt.includes('未命名'), false);
});

await checkAsync('A-10 ④ 端到端：prompt 里不含 total / 总分', async () => {
  const capture = [];
  await routes.dispatch(makeCtx(okChunks, capture), {}, 'score', { text: BODY, provider: 'stub', model: 'stub-model' });
  const prompt = capture[0].messages[0].content[0].text;
  assert.equal(prompt.includes('total'), false);
  assert.equal(prompt.includes('总分'), false);
});

await checkAsync('modelTotal：模型没给 → null，宿主 total 不受影响', async () => {
  const noTotal = JSON.parse(goodJson);
  delete noTotal.total;
  const data = await routes.dispatch(makeCtx([textDelta(JSON.stringify(noTotal))]), {}, 'score', {
    text: BODY, provider: 'stub', model: 'stub-model',
  });
  assert.equal(data.modelTotal, null);
  assert.equal(data.score.total, 74, '未传 focus → W0 → L2-W1 的 74');
});

await checkAsync('modelTotal：模型自愿给 → 捕获，但 score.total 仍由宿主算', async () => {
  const data = await routes.dispatch(makeCtx(okChunks), {}, 'score', { text: BODY, provider: 'stub', model: 'stub-model' });
  assert.equal(data.modelTotal, 78);
  assert.equal(data.score.total, 74, 'score.total 必须是宿主算的 74，不是 modelTotal 的 78');
});

// ---------------------------------------------------------------------------
console.log('\n裁定 C — focus 必须进 prompt（照 REVISE_FOCUS 的做法）');
// ---------------------------------------------------------------------------

await checkAsync('focus=rhythm,dialogue → prompt 含两条提示，按维度序', async () => {
  const capture = [];
  await routes.dispatch(makeCtx(okChunks, capture), {}, 'score', {
    text: BODY, focus: 'rhythm,dialogue', provider: 'stub', model: 'stub-model',
  });
  const prompt = capture[0].messages[0].content[0].text;
  assert.ok(prompt.includes('本次请重点看节奏'), '缺 rhythm 提示行');
  assert.ok(prompt.includes('本次请重点看对话'), '缺 dialogue 提示行');
  assert.ok(prompt.indexOf('本次请重点看节奏') < prompt.indexOf('本次请重点看对话'), '提示行须按维度序');
});

await checkAsync('focus=all → 不贡献任何提示行', async () => {
  const capture = [];
  await routes.dispatch(makeCtx(okChunks, capture), {}, 'score', {
    text: BODY, focus: 'all', provider: 'stub', model: 'stub-model',
  });
  const prompt = capture[0].messages[0].content[0].text;
  assert.equal(prompt.includes('本次请重点看'), false);
});

await checkAsync('focus 未传 → 不贡献任何提示行', async () => {
  const capture = [];
  await routes.dispatch(makeCtx(okChunks, capture), {}, 'score', { text: BODY, provider: 'stub', model: 'stub-model' });
  assert.equal(capture[0].messages[0].content[0].text.includes('本次请重点看'), false);
});

await checkAsync('focus 含未知 key → 未知 id 不贡献', async () => {
  const capture = [];
  await routes.dispatch(makeCtx(okChunks, capture), {}, 'score', {
    text: BODY, focus: 'unknownkey', provider: 'stub', model: 'stub-model',
  });
  assert.equal(capture[0].messages[0].content[0].text.includes('本次请重点看'), false);
});

await checkAsync('focus 重复 id → 提示行只打印一次', async () => {
  const capture = [];
  await routes.dispatch(makeCtx(okChunks, capture), {}, 'score', {
    text: BODY, focus: 'rhythm,rhythm,rhythm', provider: 'stub', model: 'stub-model',
  });
  const prompt = capture[0].messages[0].content[0].text;
  const hits = prompt.split('本次请重点看节奏').length - 1;
  assert.equal(hits, 1, `提示行出现 ${hits} 次，应为 1`);
});

await checkAsync('focus 提示行不违反 A-10（不含 total / 总分，不要求复述）', async () => {
  const capture = [];
  await routes.dispatch(makeCtx(okChunks, capture), {}, 'score', {
    text: BODY, focus: 'structure,character,diction,rhythm,dialogue,logic', provider: 'stub', model: 'stub-model',
  });
  const prompt = capture[0].messages[0].content[0].text;
  assert.equal(prompt.includes('total'), false);
  assert.equal(prompt.includes('总分'), false);
  assert.ok(prompt.includes('只输出一个 JSON 对象'), 'focus 提示不得破坏「只输出 JSON」');
});

await checkAsync('focus 同时改权重与提示（同一份生效列表）', async () => {
  const data = await routes.dispatch(makeCtx(okChunks), {}, 'score', {
    text: BODY, focus: 'dialogue,rhythm', provider: 'stub', model: 'stub-model',
  });
  assert.deepEqual(data.focus, ['rhythm', 'dialogue']);
  assert.deepEqual(data.score.dimensions.map((d) => d.weight), [16, 15, 15, 23, 23, 8]);
});

// ---------------------------------------------------------------------------
console.log('\n§2.5 — 错误码与归一化');
// ---------------------------------------------------------------------------

await checkAsync('text 为空 → score-empty-text', async () => {
  await assert.rejects(
    () => routes.dispatch(makeCtx(okChunks), {}, 'score', { text: '   ', provider: 'stub', model: 'stub-model' }),
    (e) => e.code === 'score-empty-text',
  );
});

await checkAsync('text 非字符串 → score-empty-text', async () => {
  await assert.rejects(
    () => routes.dispatch(makeCtx(okChunks), {}, 'score', { text: 123, provider: 'stub', model: 'stub-model' }),
    (e) => e.code === 'score-empty-text',
  );
});

await checkAsync('text > 120000 → score-text-too-long，且不发起模型调用', async () => {
  const capture = [];
  await assert.rejects(
    () => routes.dispatch(makeCtx(okChunks, capture), {}, 'score', {
      text: '字'.repeat(120001), provider: 'stub', model: 'stub-model',
    }),
    (e) => e.code === 'score-text-too-long',
  );
  assert.equal(capture.length, 0, '超长必须在调用模型之前就拒绝');
});

await checkAsync('20000 < text ≤ 120000 → 段落边界截断 + truncated:true', async () => {
  const para = '　　这是一段正文。'.repeat(20) + '\n';
  const long = para.repeat(200);
  assert.ok(long.length > 20000 && long.length <= 120000, `构造长度 ${long.length}`);
  const capture = [];
  const data = await routes.dispatch(makeCtx(okChunks, capture), {}, 'score', {
    text: long, provider: 'stub', model: 'stub-model',
  });
  assert.equal(data.truncated, true);
  assert.ok(data.scoredChars <= 20000, `scoredChars=${data.scoredChars} 必须 ≤20000`);
  assert.ok(data.scoredChars > 0);
  const sent = capture[0].messages[0].content[0].text;
  const body = sent.split('<<<正文开始>>>\n')[1].split('\n<<<正文结束>>>')[0];
  assert.ok(body.endsWith('\n'), '截断必须落在段落边界');
  assert.equal(data.scoredChars, body.length);
});

await checkAsync('模型回复为空 → empty-model（复用既有 code）', async () => {
  await assert.rejects(
    () => routes.dispatch(makeCtx([textDelta('   ')]), {}, 'score', { text: BODY, provider: 'stub', model: 'stub-model' }),
    (e) => e.code === 'empty-model',
  );
});

await checkAsync('模型回复格式错 → score-parse-failed', async () => {
  await assert.rejects(
    () => routes.dispatch(makeCtx([textDelta('我不知道该给多少分')]), {}, 'score', {
      text: BODY, provider: 'stub', model: 'stub-model',
    }),
    (e) => e.code === 'score-parse-failed',
  );
});

await checkAsync('上游 error chunk → score-upstream-failed 且保留上游原文', async () => {
  let caught;
  try {
    await routes.dispatch(
      makeCtx([{ type: 'error', error: { message: '上游 502 Bad Gateway' } }]),
      {}, 'score', { text: BODY, provider: 'stub', model: 'stub-model' },
    );
  } catch (error) {
    caught = error;
  }
  assert.ok(caught, '必须抛错');
  assert.equal(caught.code, 'score-upstream-failed');
  assert.equal(caught.message, '上游 502 Bad Gateway');
  assert.notEqual(caught.code, 'internal-error');
});

await checkAsync('finish.reason.kind=error → score-upstream-failed', async () => {
  await assert.rejects(
    () => routes.dispatch(
      makeCtx([{ type: 'finish', reason: { kind: 'error', failure: { message: 'rate limited' } } }]),
      {}, 'score', { text: BODY, provider: 'stub', model: 'stub-model' },
    ),
    (e) => e.code === 'score-upstream-failed' && e.message === 'rate limited',
  );
});

await checkAsync('A-07：finish.reason.kind=aborted → 按 code 判定为 aborted', async () => {
  let caught;
  try {
    await routes.dispatch(
      makeCtx([{ type: 'finish', reason: { kind: 'aborted' } }]),
      {}, 'score', { text: BODY, provider: 'stub', model: 'stub-model' },
    );
  } catch (error) {
    caught = error;
  }
  assert.ok(caught);
  assert.equal(caught.code, 'aborted', '必须按 code 判定取消');
  assert.equal(caught.message, '校对已取消', 'streamText 的 message 仍是既有写死值（本轮不改）');
});

await checkAsync('A-07：signal 已 abort → code=aborted，且不发起模型调用', async () => {
  const capture = [];
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    () => routes.dispatch(makeCtx(okChunks, capture), {}, 'score',
      { text: BODY, provider: 'stub', model: 'stub-model' }, { signal: controller.signal }),
    (e) => e.code === 'aborted',
  );
  assert.equal(capture.length, 0);
});

await checkAsync('A-07：实现里没有按 message 判定取消', async () => {
  const source = await import('node:fs').then((fs) => fs.readFileSync(path.join(root, 'lib/routes.js'), 'utf8'));
  const scoreRegion = source.slice(source.indexOf('const SCORE_KNOWN_CODES'), source.indexOf('async function handleScore'));
  assert.equal(scoreRegion.includes('message.includes'), false, 'normaliseScoreError 不得用 message.includes');
  assert.equal(scoreRegion.includes('校对已取消'), false, '不得按「校对已取消」文案判定');
});

await checkAsync('llm 服务缺失 → model-unavailable（不是 internal-error）', async () => {
  await assert.rejects(
    () => routes.dispatch({ get: () => undefined }, {}, 'score', { text: BODY, provider: 'stub', model: 'stub-model' }),
    (e) => e.code === 'model-unavailable',
  );
});

await checkAsync('llm 无 stream 方法 → model-unavailable', async () => {
  await assert.rejects(
    () => routes.dispatch({ get: () => ({}) }, {}, 'score', { text: BODY, provider: 'stub', model: 'stub-model' }),
    (e) => e.code === 'model-unavailable',
  );
});

check('全部 score 错误码匹配 errorEnvelope 白名单 /^[a-z][a-z0-9-]*$/', () => {
  for (const code of ['score-empty-text', 'score-text-too-long', 'model-unavailable', 'empty-model',
    'score-parse-failed', 'score-upstream-failed', 'aborted']) {
    assert.match(code, /^[a-z][a-z0-9-]*$/, code);
  }
});

await checkAsync('score 路由无副作用（两次调用结果一致 = 幂等）', async () => {
  const a = await routes.dispatch(makeCtx(okChunks), {}, 'score', { text: BODY, provider: 'stub', model: 'stub-model' });
  const b = await routes.dispatch(makeCtx(okChunks), {}, 'score', { text: BODY, provider: 'stub', model: 'stub-model' });
  assert.deepEqual(a, b);
});

// ---------------------------------------------------------------------------
console.log('\n红线 — 既有能力未被本轮改动');
// ---------------------------------------------------------------------------

check('chatOnce 仍是既有导出（本轮未改）', () => {
  assert.equal(typeof ai.chatOnce, 'function');
});

check('matchJournals 仍是既有导出（Q22 本轮不修）', () => {
  assert.equal(typeof ai.matchJournals, 'function');
});

await checkAsync('revise 路由仍可用（未被本轮破坏）', async () => {
  const chunks = [textDelta(JSON.stringify([
    { quote: '原文', issue: '问题', why: '原因', advice: '建议', kind: 'rhythm', severity: 'low' },
  ]))];
  const data = await routes.dispatch(makeCtx(chunks), {}, 'revise', { text: BODY, provider: 'stub', model: 'stub-model' });
  assert.equal(Array.isArray(data.suggestions), true);
  assert.equal(data.suggestions.length, 1);
  assert.equal(data.suggestions[0].kind, 'rhythm');
});

await checkAsync('revise 路由仍传 sessionId（既有行为不变）', async () => {
  const capture = [];
  await routes.dispatch(makeCtx([textDelta('[]')], capture), {}, 'revise', { text: BODY, provider: 'stub', model: 'stub-model' });
  assert.equal(capture[0].sessionId, 'nw-web');
});

// ---------------------------------------------------------------------------
console.log('\n结果');
console.log(`通过 ${passed} / 失败 ${failures.length}`);
if (failures.length > 0) {
  for (const failure of failures) console.log(`  - ${failure}`);
  process.exit(1);
}
console.log('ALL PASS');
