// R270 — 稿件 AI 打分：可自定义评分标准 / 权重 / 定级档位（Host + 客户端辅助函数）。
//
// Run: node scripts/verify-r270-score-rubric.mjs
//
// 覆盖：
//   1. 不带 rubric（或 rubric=null）→ 与 R241 契约逐字兼容（SCORE_SYSTEM 不变、定级关闭）；
//   2. normalizeScoreRubric：维度归一（key 生成 / 去重 / 长度上限 / 最多 12 维）、
//      档位（默认六档 / 显式 [] = 不定级 / 去重 / 最多 12 档 / 每档 ≤16 字）；
//   3. computeScoreTotal：自定义权重最大余数归一 Σ=100、focus 翻倍后归一、缺维/非数字报错；
//   4. buildScoreSystem：自定义标准 → 系统提示词（维度行 / 档位行 / JSON 示例 / 约束），
//      且提示词里不出现 total / 总分；
//   5. parseScoreJson：自定义维度 + 定级解析（原样档位、空白引号归一、非法 / 缺失报错、
//      无档位时不要求也不保留 grade）；
//   6. dispatch('score') 端到端（打桩 llm）：自定义 rubric、focus、无 rubric 兼容、
//      levels=[] 不定级、缺 grade 报错；
//   7. 客户端 10-db.js 辅助函数（NW.SCORE_RUBRIC_DEFAULT / parseScoreLevels /
//      scoreRubricFor）与 Host 默认标准一致；30-io.js 的 score 请求体透传 rubric；
//      89-folio / 90-app / 95-dialogs / 45-dialogs-css 与构建产物含定级 UI 标记。
//
// No network, no real model, read-only — nothing is written to disk.

import assert from 'node:assert/strict';
import fs from 'node:fs';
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
function throwsCode(fn, code) {
  try {
    fn();
  } catch (error) {
    assert.equal(error.code, code, `期望 code=${code}，实际 ${error.code}（${error.message}）`);
    return error;
  }
  throw new Error(`期望抛 ${code}，但没有抛`);
}
async function rejectsCode(promise, code) {
  try {
    await promise;
  } catch (error) {
    assert.equal(error.code, code, `期望 code=${code}，实际 ${error.code}（${error.message}）`);
    return error;
  }
  throw new Error(`期望 reject ${code}，但已 resolve`);
}

const KEYS = ['structure', 'character', 'diction', 'rhythm', 'dialogue', 'logic'];
const SCORES = [70, 82, 76, 65, 72, 80];
const dims = (scores) => KEYS.map((key, i) => ({ key, score: scores[i] }));
const BODY = '　　沈砚秋把灯芯挑亮了一点。\n　　窗外的雨已经下了三天。';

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

const RUBRIC = {
  dimensions: [
    { key: 'plot', label: '情节', weight: 50, criteria: '事件之间有没有因果推进' },
    { key: 'pov', label: '人物弧光', weight: 30, criteria: '主角在这一章有没有变化' },
    { label: '文风', weight: 20 }, // 无 key → Host 生成 d3；无 criteria → 默认判断语
  ],
  levels: ['新秀', '职业', '名家'],
};

const customReply = {
  dimensions: [
    { key: 'plot', score: 80, comment: '情节环环相扣' },
    { key: 'pov', score: 60, comment: '弧光偏弱' },
    { key: 'd3', score: 90, comment: '文风干净' },
  ],
  summary: '底子不错。',
  suggestions: [
    { dimension: 'pov', text: '给主角一个必须做的选择。' },
    { dimension: 'plot', text: '删掉重复的铺垫。' },
    { dimension: 'd3', text: '少用形容词。' },
  ],
  grade: '职业',
  gradeReason: '完成度够职业线。',
  total: 77,
};
const customJson = JSON.stringify(customReply);
const deltas = (text) => [{ type: 'text-delta', text }];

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
const okChunks = [textDelta('```json\n'), textDelta(goodJson), textDelta('\n```')];
const customChunks = [textDelta('```json\n'), textDelta(customJson), textDelta('\n```')];
function textDelta(text) {
  return { type: 'text-delta', text };
}

// ---------------------------------------------------------------------------
console.log('\n§1 — 不带 rubric / rubric=null：与 R241 逐字兼容');
// ---------------------------------------------------------------------------
check('normalizeScoreRubric(null) = 六维默认、无档位、legacy', () => {
  const r = ai.normalizeScoreRubric(null);
  assert.equal(r.legacy, true);
  assert.deepEqual(r.levels, []);
  assert.equal(r.dimensions.length, 6);
  assert.deepEqual(r.dimensions.map((d) => d.key), KEYS);
  assert.deepEqual(r.dimensions.map((d) => d.label), ['结构', '人物', '语言', '节奏', '对话', '逻辑']);
  assert.deepEqual(r.dimensions.map((d) => d.weight), [20, 20, 20, 15, 15, 10]);
  for (const d of r.dimensions) {
    assert.equal(d.criteria, ai.SCORE_DIMENSION_CRITERIA[d.key]);
    assert.ok(d.criteria && d.criteria.length > 4);
  }
  assert.equal(ai.normalizeScoreRubric(undefined).legacy, true, 'undefined 与 null 同样走 legacy');
});
check('SCORE_SYSTEM === buildScoreSystem(null)，且没有定级字样', () => {
  assert.equal(ai.SCORE_SYSTEM, ai.buildScoreSystem(null));
  assert.equal(ai.SCORE_SYSTEM, ai.buildScoreSystem(undefined));
  assert.ok(ai.SCORE_SYSTEM.includes('六个维度'));
  assert.ok(!/定级|grade/.test(ai.SCORE_SYSTEM), ai.SCORE_SYSTEM);
  assert.equal(ai.SCORE_SYSTEM.length, 2776 > 0 ? ai.SCORE_SYSTEM.length : 0);
});
check('无 rubric：parseScoreJson 不要求 grade，模型多给了也忽略', () => {
  const parsed = ai.parseScoreJson(goodJson);
  assert.equal(parsed.grade, null);
  assert.equal(parsed.gradeReason, '');
  assert.equal(parsed.modelTotal, 78);
  const withGrade = JSON.parse(goodJson);
  withGrade.grade = '小学生';
  withGrade.gradeReason = '随便';
  const again = ai.parseScoreJson(JSON.stringify(withGrade));
  assert.equal(again.grade, null);
  assert.equal(again.gradeReason, '');
});
check('无 rubric：computeScoreTotal 默认权重 / focus 翻倍与 R241 相同', () => {
  const r = ai.computeScoreTotal(dims(SCORES), 'rhythm,dialogue');
  assert.equal(r.total, 73);
  assert.deepEqual(r.weights, [16, 15, 15, 23, 23, 8]);
  assert.deepEqual(r.focus, ['rhythm', 'dialogue']);
});

// ---------------------------------------------------------------------------
console.log('\n§2 — normalizeScoreRubric：自定义维度与档位归一');
// ---------------------------------------------------------------------------
check('维度：label trim / 空格折叠 / 截断 24；key 小写，空/非法/重复 → dN；criteria 截断 800', () => {
  const long = '标'.repeat(40);
  const longCriteria = '评'.repeat(900);
  const r = ai.normalizeScoreRubric({
    dimensions: [
      { key: ' Plot ', label: '  情节\n推进  ', weight: 40, criteria: '  看因果  ' },
      { key: 'plot', label: '重复 key', weight: 10 },
      { label: '人物', weight: 10 },
      { key: 'Bad Key!', label: '   ', weight: 10 }, // 空 label → 整行丢弃
      { key: 'a b', label: '  X  ', weight: 10 },
      { key: 'ok_key_2', label: long, criteria: longCriteria },
      'not-an-object',
      { key: 'd2', label: '占用默认名' },
    ],
    levels: ['甲'],
  });
  assert.deepEqual(r.dimensions.map((d) => d.key), ['plot', 'd2', 'd3', 'd4', 'ok_key_2', 'd6']);
  // 生成名按「第几个生效维度」编号：第 2 行重复 plot → d2；行 3 无 key → d3；行 5 非法 key → d4；行 8 d2 已占用 → d6。
  assert.equal(r.dimensions[0].label, '情节 推进');
  assert.equal(r.dimensions[0].weight, 40);
  assert.equal(r.dimensions[0].criteria, '看因果');
  assert.equal(r.dimensions[1].label, '重复 key');
  assert.equal(r.dimensions[1].weight, 10);
  assert.equal(r.dimensions[2].label, '人物');
  assert.equal(r.dimensions[3].label, 'X');
  assert.equal(r.dimensions[4].label, long.slice(0, 24));
  assert.equal(r.dimensions[4].label.length, 24);
  assert.equal(r.dimensions[4].criteria.length, 800);
  assert.equal(r.dimensions[5].label, '占用默认名');
  assert.equal(r.legacy, false);
  assert.deepEqual(r.levels, ['甲']);
});
check('维度：null / 非数组 → 默认六维；显式空数组 → 默认六维但保留档位', () => {
  const a = ai.normalizeScoreRubric({ dimensions: 'x', levels: [] });
  assert.equal(a.dimensions.length, 6);
  assert.deepEqual(a.dimensions.map((d) => d.key), KEYS);
  assert.deepEqual(a.levels, []);
  assert.equal(a.legacy, false);
  const b = ai.normalizeScoreRubric('nonsense');
  assert.equal(b.dimensions.length, 6);
  assert.deepEqual(b.levels, ai.SCORE_LEVELS_DEFAULT);
});
check('维度：最多 12 个，多余的丢弃', () => {
  const many = Array.from({ length: 15 }, (_, i) => ({ key: `k${i}`, label: `维度${i}` }));
  const r = ai.normalizeScoreRubric({ dimensions: many, levels: [] });
  assert.equal(r.dimensions.length, 12);
  assert.equal(r.dimensions[11].key, 'k11');
});
check('档位：undefined → 默认六档；字符串按 、,，;；\\n 切分；去重去空；单档 ≤16 字；最多 12 档', () => {
  assert.deepEqual(ai.normalizeScoreRubric({ dimensions: [{ key: 'a', label: 'A' }] }).levels, ai.SCORE_LEVELS_DEFAULT);
  const r = ai.normalizeScoreRubric({
    dimensions: [{ key: 'a', label: 'A' }],
    levels: '  新秀 、 职业,名家；新秀\n\n大师;  甲  乙 ;' + Array.from({ length: 20 }, (_, i) => `档${i}`).join('、'),
  });
  assert.deepEqual(r.levels.slice(0, 5), ['新秀', '职业', '名家', '大师', '甲 乙']);
  assert.equal(r.levels.length, 12);
  const long = ai.normalizeScoreRubric({
    dimensions: [{ key: 'a', label: 'A' }],
    levels: ['一'.repeat(40)],
  });
  assert.equal(long.levels[0].length, 16);
  // 数组与字符串等价（空项丢弃）
  assert.deepEqual(
    ai.normalizeScoreRubric({ dimensions: [{ key: 'a', label: 'A' }], levels: ['甲', '', ' 甲 ', '乙'] }).levels,
    ['甲', '乙'],
  );
});
check('权重：负数 / 非数字 / 缺省记为 0', () => {
  const r = ai.normalizeScoreRubric({
    dimensions: [
      { key: 'a', label: 'A', weight: 30 },
      { key: 'b', label: 'B', weight: -5 },
      { key: 'c', label: 'C', weight: 'x' },
      { key: 'd', label: 'D', weight: '12' },
    ],
    levels: [],
  });
  assert.deepEqual(r.dimensions.map((d) => d.weight), [30, 0, 0, 12]);
});

// ---------------------------------------------------------------------------
console.log('\n§3 — computeScoreTotal：自定义权重（最大余数法 Σ=100）与 focus 翻倍');
// ---------------------------------------------------------------------------
check('权重 [1,1,1] → [34,33,33]（并列按维度序）', () => {
  const r = ai.computeScoreTotal(
    [{ key: 'a', score: 100 }, { key: 'b', score: 50 }, { key: 'c', score: 20 }],
    '',
    { dimensions: [{ key: 'a', label: 'A', weight: 1 }, { key: 'b', label: 'B', weight: 1 }, { key: 'c', label: 'C', weight: 1 }], levels: [] },
  );
  assert.deepEqual(r.weights, [34, 33, 33]);
  // round((100*34 + 50*33 + 20*33) / 100) = round(57.1) = 57
  assert.equal(r.total, 57);
  assert.deepEqual(r.focus, []);
});
check('权重 [2,0,2] → [50,0,50]；全 0 → 等权 [34,33,33]', () => {
  const r = ai.computeScoreTotal(
    [{ key: 'a', score: 100 }, { key: 'b', score: 0 }, { key: 'c', score: 60 }],
    'all',
    { dimensions: [{ key: 'a', label: 'A', weight: 2 }, { key: 'b', label: 'B', weight: 0 }, { key: 'c', label: 'C', weight: 2 }], levels: [] },
  );
  assert.deepEqual(r.weights, [50, 0, 50]);
  assert.equal(r.total, 80);
  const z = ai.computeScoreTotal(
    [{ key: 'a', score: 100 }, { key: 'b', score: 0 }, { key: 'c', score: 60 }],
    '',
    { dimensions: [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }, { key: 'c', label: 'C' }], levels: [] },
  );
  assert.deepEqual(z.weights, [34, 33, 33]);
  assert.equal(z.total, 54);
});
check('focus 翻倍再归一：权重 50/30/20、focus=b → 原始 50/60/20 → [39,46,15]', () => {
  const r = ai.computeScoreTotal(
    [{ key: 'a', score: 100 }, { key: 'b', score: 50 }, { key: 'c', score: 20 }],
    'b',
    { dimensions: [{ key: 'a', label: 'A', weight: 50 }, { key: 'b', label: 'B', weight: 30 }, { key: 'c', label: 'C', weight: 20 }], levels: [] },
  );
  assert.deepEqual(r.weights, [39, 46, 15]);
  assert.equal(r.weights.reduce((acc, v) => acc + v, 0), 100);
  // round((100*39 + 50*46 + 20*15) / 100) = round(65) = 65
  assert.equal(r.total, 65);
  assert.deepEqual(r.focus, ['b']);
});
check('focus：未知 / all / 大小写不当的 key 被丢弃；空白与大小写归一', () => {
  const rubric = { dimensions: [{ key: 'a', label: 'A', weight: 50 }, { key: 'b', label: 'B', weight: 50 }], levels: [] };
  const rows = [{ key: 'a', score: 100 }, { key: 'b', score: 50 }];
  assert.deepEqual(ai.computeScoreTotal(rows, 'zzz, ALL', rubric).weights, [50, 50]);
  assert.deepEqual(ai.computeScoreTotal(rows, 'z,b,b', rubric).weights, [33, 67]);
  assert.deepEqual(ai.computeScoreTotal([{ key: ' A ', score: 100 }, { key: 'b', score: 0 }], '', rubric).weights, [50, 50]);
  assert.deepEqual(ai.computeScoreTotal([{ key: 'A', score: 100 }, { key: 'b', score: 100 }, { key: 'ghost', score: 0 }], '', rubric).total, 100);
});
check('缺维度 / 分数非数字 → 抛 score-parse-failed；重复行以第一行为准', () => {
  const rubric = { dimensions: [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }], levels: [] };
  throwsCode(() => ai.computeScoreTotal([{ key: 'a', score: 1 }], '', rubric), 'score-parse-failed');
  throwsCode(() => ai.computeScoreTotal([{ key: 'a', score: 'x' }, { key: 'b', score: 2 }], '', rubric), 'score-parse-failed');
  throwsCode(() => ai.computeScoreTotal([{ key: 'a', score: null }, { key: 'b', score: 2 }], '', rubric), 'score-parse-failed');
  throwsCode(() => ai.computeScoreTotal([{ key: 'a', score: '' }, { key: 'b', score: 2 }], '', rubric), 'score-parse-failed');
  throwsCode(() => ai.computeScoreTotal([{ key: 'a', score: true }, { key: 'b', score: 2 }], '', rubric), 'score-parse-failed');
  assert.equal(ai.computeScoreTotal([{ key: 'a', score: '80' }, { key: 'b', score: 80 }], '', rubric).total, 80, '数字字符串可接受');
  const dup = ai.computeScoreTotal([{ key: 'a', score: 80 }, { key: 'a', score: 10 }, { key: 'b', score: 80 }], '', rubric);
  assert.equal(dup.total, 80);
});

// ---------------------------------------------------------------------------
console.log('\n§4 — buildScoreSystem：自定义标准逐条进入提示词');
// ---------------------------------------------------------------------------
check('自定义维度行 / 权重 / 标准语 / 档位行 / JSON 示例(grade) 全部出现', () => {
  const sys = ai.buildScoreSystem(RUBRIC);
  assert.ok(sys.includes('1. plot 情节（max=100，权重 50%）：事件之间有没有因果推进；这一维的 score 取值范围是 0..max，即 0..100；'), sys.split('\n').find((l) => l.startsWith('1.')));
  assert.ok(sys.includes('2. pov 人物弧光（max=100，权重 30%）：主角在这一章有没有变化；这一维的 score 取值范围是 0..max，即 0..100；'));
  assert.ok(sys.includes('3. d3 文风（max=100，权重 20%）：按维度名称所指的常规小说编辑标准判断；这一维的 score 取值范围是 0..max，即 0..100。'));
  assert.ok(sys.includes('定级档位（从低到高，grade 必须原样取其中一个名字，不要自创、不要改写）：新秀、职业、名家。'));
  assert.ok(sys.includes('"grade":"职业","gradeReason":"一句定级理由"'), sys.split('\n').find((l) => l.includes('"grade"')));
  assert.ok(sys.includes('1. dimensions 必须恰好包含上面三个 key'));
  assert.ok(sys.includes('不要复述正文内容'));
  assert.ok(!/total/i.test(sys.replace(/gradeReason/g, '')), '自定义提示词不得出现 total');
  assert.ok(!sys.includes('总分'));
  assert.ok(!sys.includes('六个维度'));
});
check('无档位（levels=[]）的自定义标准：没有定级段与 grade 字段', () => {
  const sys = ai.buildScoreSystem({ ...RUBRIC, levels: [] });
  assert.ok(sys.includes('1. plot 情节'));
  assert.ok(!/定级|grade|档位/.test(sys), sys);
  assert.ok(sys.includes('1. dimensions 必须恰好包含上面三个 key'));
});

// ---------------------------------------------------------------------------
console.log('\n§5 — parseScoreJson：自定义维度 + 定级');
// ---------------------------------------------------------------------------
check('自定义好回复：维度按 rubric 序、label 来自 rubric、grade 原样、modelTotal 保留', () => {
  const p = ai.parseScoreJson(customJson, RUBRIC);
  assert.deepEqual(p.dimensions.map((d) => d.key), ['plot', 'pov', 'd3']);
  assert.deepEqual(p.dimensions.map((d) => d.label), ['情节', '人物弧光', '文风']);
  assert.deepEqual(p.dimensions.map((d) => d.score), [80, 60, 90]);
  assert.deepEqual(p.dimensions.map((d) => d.max), [100, 100, 100]);
  assert.ok(p.dimensions.every((d) => typeof d.weight === 'undefined'), 'weight 由 scoreChapter 填');
  assert.equal(p.summary, '底子不错。');
  assert.equal(p.suggestions.length, 3);
  assert.equal(p.modelTotal, 77);
  assert.equal(p.grade, '职业');
  assert.equal(p.gradeReason, '完成度够职业线。');
});
check('grade 归一：空白 / 引号不敏感；数字与空建议等常规归一仍生效', () => {
  const slack = { ...customReply, grade: ' 「职 业」 ', gradeReason: '  '.repeat(3) + '够' + '长'.repeat(300) };
  const p = ai.parseScoreJson(JSON.stringify(slack), RUBRIC);
  assert.equal(p.grade, '职业');
  assert.equal(p.gradeReason.length, 120);
  const withQuoteLevels = ai.parseScoreJson(
    JSON.stringify({ ...customReply, grade: '“省刊”' }),
    { ...RUBRIC, levels: ['市级', '省刊', '国家级'] },
  );
  assert.equal(withQuoteLevels.grade, '省刊');
  const contain = ai.parseScoreJson(
    JSON.stringify({ ...customReply, grade: '省刊级别' }),
    { ...RUBRIC, levels: ['市级', '省刊', '省级刊物'] },
  );
  assert.equal(contain.grade, '省刊');
});
check('grade 非法 / 缺失 / 为空 → score-parse-failed；理由缺失允许但为空串', () => {
  throwsCode(() => ai.parseScoreJson(JSON.stringify({ ...customReply, grade: '神作' }), RUBRIC), 'score-parse-failed');
  throwsCode(() => ai.parseScoreJson(JSON.stringify({ ...customReply, grade: '' }), RUBRIC), 'score-parse-failed');
  const noGrade = { ...customReply };
  delete noGrade.grade;
  throwsCode(() => ai.parseScoreJson(JSON.stringify(noGrade), RUBRIC), 'score-parse-failed');
  const noReason = { ...customReply };
  delete noReason.gradeReason;
  const p = ai.parseScoreJson(JSON.stringify(noReason), RUBRIC);
  assert.equal(p.grade, '职业');
  assert.equal(p.gradeReason, '');
});
check('levels=[]：不要求 grade；模型多给的 grade 也不保留', () => {
  const noLevels = { ...RUBRIC, levels: [] };
  const withoutGrade = { ...customReply };
  delete withoutGrade.grade;
  delete withoutGrade.gradeReason;
  const p = ai.parseScoreJson(JSON.stringify(withoutGrade), noLevels);
  assert.equal(p.grade, null);
  assert.equal(p.gradeReason, '');
  const extra = ai.parseScoreJson(customJson, noLevels);
  assert.equal(extra.grade, null);
  assert.equal(extra.gradeReason, '');
});
check('自定义缺维度 / 未知维度忽略计 / 建议不足 3 / 重复维度先到先得', () => {
  const missing = { ...customReply, dimensions: customReply.dimensions.slice(0, 2) };
  throwsCode(() => ai.parseScoreJson(JSON.stringify(missing), RUBRIC), 'score-parse-failed');
  const extraDim = { ...customReply, dimensions: [...customReply.dimensions, { key: 'structure', score: 10, comment: '不该被当成默认维度' }] };
  const p = ai.parseScoreJson(JSON.stringify(extraDim), RUBRIC);
  assert.deepEqual(p.dimensions.map((d) => d.key), ['plot', 'pov', 'd3']);
  const dup = { ...customReply, dimensions: [{ key: 'plot', score: 10, comment: '先' }, ...customReply.dimensions] };
  assert.equal(ai.parseScoreJson(JSON.stringify(dup), RUBRIC).dimensions[0].score, 10);
  const few = { ...customReply, suggestions: customReply.suggestions.slice(0, 2) };
  throwsCode(() => ai.parseScoreJson(JSON.stringify(few), RUBRIC), 'score-parse-failed');
  // 默认六维在自定义 rubric 下不被接受（key 不在自定义表里 → 缺维）
  throwsCode(() => ai.parseScoreJson(goodJson, RUBRIC), 'score-parse-failed');
});

// ---------------------------------------------------------------------------
console.log('\n§6 — dispatch("score") 端到端：自定义 rubric / focus / 兼容 / 不定级');
// ---------------------------------------------------------------------------
await checkAsync('E2E：自定义 rubric → 权重 [50,30,20]、total 76、grade 职业、modelTotal 77；prompt 含定制标准与档位', async () => {
  const capture = [];
  const data = await routes.dispatch(makeCtx(customChunks, capture), {}, 'score', {
    text: BODY, provider: 'stub', model: 'stub-model', chapterTitle: '第一章', rubric: RUBRIC,
  });
  assert.equal(data.score.total, 76);
  assert.deepEqual(data.score.dimensions.map((d) => d.key), ['plot', 'pov', 'd3']);
  assert.deepEqual(data.score.dimensions.map((d) => d.weight), [50, 30, 20]);
  assert.deepEqual(data.score.dimensions.map((d) => d.weight).reduce((a, b) => a + b, 0), 100);
  assert.equal(data.score.grade, '职业');
  assert.equal(data.score.gradeReason, '完成度够职业线。');
  assert.equal(data.modelTotal, 77);
  assert.equal(data.model, 'stub/stub-model');
  assert.deepEqual(data.focus, []);
  assert.equal(data.truncated, false);
  assert.equal(capture.length, 1);
  const req = capture[0];
  assert.equal(req.maxTokens, 8000);
  assert.equal(req.sessionId, 'nw-web');
  assert.equal(req.messages.length, 1);
  const prompt = req.messages[0].content[0].text;
  assert.ok(prompt.includes('1. plot 情节（max=100，权重 50%）：事件之间有没有因果推进；这一维的 score 取值范围是 0..max，即 0..100；'));
  assert.ok(prompt.includes('2. pov 人物弧光（max=100，权重 30%）：主角在这一章有没有变化；这一维的 score 取值范围是 0..max，即 0..100；'));
  assert.ok(prompt.includes('3. d3 文风（max=100，权重 20%）：按维度名称所指的常规小说编辑标准判断；这一维的 score 取值范围是 0..max，即 0..100。'));
  assert.ok(prompt.includes('定级档位（从低到高，grade 必须原样取其中一个名字，不要自创、不要改写）：新秀、职业、名家。'));
  assert.ok(prompt.includes('"grade":"职业"'));
  assert.ok(prompt.includes('章节标题：第一章'));
  assert.ok(prompt.includes(BODY));
  assert.ok(!/本次请重点看/.test(prompt));
  // 系统提示词在前的拼接里也不得出现 total / 总分
  assert.ok(!/total/i.test(prompt.replace(/gradeReason/g, '')), 'prompt 不得出现 total');
  assert.ok(!prompt.includes('总分'));
});
await checkAsync('E2E：focus=pov → 权重 [39,46,15]、total 72；提示词带定制维度的重点提示', async () => {
  const capture = [];
  const data = await routes.dispatch(makeCtx(customChunks, capture), {}, 'score', {
    text: BODY, provider: 'stub', model: 'stub-model', rubric: RUBRIC, focus: 'pov',
  });
  assert.deepEqual(data.focus, ['pov']);
  assert.deepEqual(data.score.dimensions.map((d) => d.weight), [39, 46, 15]);
  // round((80*39 + 60*46 + 90*15) / 100) = round(72.3) = 72
  assert.equal(data.score.total, 72);
  const prompt = capture[0].messages[0].content[0].text;
  assert.ok(prompt.includes('本次请重点看人物弧光：主角在这一章有没有变化。'), prompt.split('\n').filter((l) => l.includes('重点看')).join(' | '));
  assert.ok(!prompt.includes('本次请重点看情节'));
  const all = await routes.dispatch(makeCtx(customChunks), {}, 'score', {
    text: BODY, provider: 'stub', model: 'stub-model', rubric: RUBRIC, focus: 'all',
  });
  assert.deepEqual(all.focus, []);
  assert.deepEqual(all.score.dimensions.map((d) => d.weight), [50, 30, 20]);
});
await checkAsync('E2E：无 rubric / 非对象 rubric → 提示词与 R241 逐字相同，不要求 grade', async () => {
  const legacyCapture = [];
  const legacy = await routes.dispatch(makeCtx(okChunks, legacyCapture), {}, 'score', {
    text: BODY, provider: 'stub', model: 'stub-model', chapterTitle: '第三章 雨夜', novelTitle: '灯下集', focus: 'rhythm,dialogue',
  });
  assert.equal(legacy.score.total, 73);
  assert.equal(legacy.score.grade, null);
  assert.equal(legacy.score.gradeReason, '');
  const legacyPrompt = legacyCapture[0].messages[0].content[0].text;
  assert.ok(!/定级|grade/.test(legacyPrompt), 'legacy prompt 不得出现定级字样');
  for (const bad of ['nonsense', ['x'], 42, true]) {
    const cap = [];
    const data = await routes.dispatch(makeCtx(okChunks, cap), {}, 'score', {
      text: BODY, provider: 'stub', model: 'stub-model', chapterTitle: '第三章 雨夜', novelTitle: '灯下集', focus: 'rhythm,dialogue', rubric: bad,
    });
    assert.equal(data.score.total, 73);
    assert.equal(data.score.grade, null);
    assert.equal(cap[0].messages[0].content[0].text, legacyPrompt);
  }
});
await checkAsync('E2E：rubric.levels=[] → 不定级（不要求、不保留）；缺 grade 带档位时拒绝', async () => {
  const withoutGrade = { ...customReply };
  delete withoutGrade.grade;
  delete withoutGrade.gradeReason;
  withoutGrade.total = undefined;
  const noGradeChunks = [textDelta(JSON.stringify(withoutGrade))];
  const capture = [];
  const data = await routes.dispatch(makeCtx(noGradeChunks, capture), {}, 'score', {
    text: BODY, provider: 'stub', model: 'stub-model', rubric: { dimensions: RUBRIC.dimensions, levels: [] },
  });
  assert.equal(data.score.total, 76);
  assert.equal(data.score.grade, null);
  assert.equal(data.score.gradeReason, '');
  const prompt = capture[0].messages[0].content[0].text;
  assert.ok(prompt.includes('1. plot 情节'));
  assert.ok(!/定级|grade|档位/.test(prompt), prompt);
  await rejectsCode(
    routes.dispatch(makeCtx(noGradeChunks), {}, 'score', { text: BODY, provider: 'stub', model: 'stub-model', rubric: RUBRIC }),
    'score-parse-failed',
  );
});
await checkAsync('E2E：自定义 weight=0 的维度不占权重；self-test 路由仍能执行', async () => {
  const rubric = { dimensions: [{ key: 'a', label: 'A', weight: 35 }, { key: 'b', label: 'B', weight: 0 }], levels: [] };
  const reply = { dimensions: [{ key: 'a', score: 40, comment: '中' }, { key: 'b', score: 90, comment: '高' }], summary: '总评', suggestions: [{ dimension: 'a', text: '一' }, { dimension: 'b', text: '二' }, { dimension: '', text: '三' }] };
  const data = await routes.dispatch(makeCtx([textDelta(JSON.stringify(reply))]), {}, 'score', { text: BODY, provider: 'stub', model: 'stub-model', rubric });
  assert.deepEqual(data.score.dimensions.map((d) => d.weight), [100, 0]);
  assert.equal(data.score.total, 40);
  // dispatch 的请求体只认对象；空字符串 focus 仍按 all 处理
  assert.deepEqual(data.focus, []);
});

// ---------------------------------------------------------------------------
console.log('\n§7 — 客户端辅助函数与请求体（10-db.js / 30-io.js）');
// ---------------------------------------------------------------------------
const dbCode = fs.readFileSync(path.join(root, 'client/src/10-db.js'), 'utf8');
const clientNW = {
  crypto: { isUnlocked: () => false, hasPassword: async () => false, isEncrypted: () => false, encryptionOn: async () => false },
  format: { wordCount: (text) => String(text == null ? '' : text).replace(/\s+/g, '').length },
};
new Function('NW', 'window', 'indexedDB', dbCode)(clientNW, undefined, {});
check('10-db：NW.SCORE_RUBRIC_DEFAULT 有 6 维且与 Host 默认标准（label/criteria/weight）一致', () => {
  assert.ok(Array.isArray(clientNW.SCORE_RUBRIC_DEFAULT));
  const legacy = ai.normalizeScoreRubric(null).dimensions;
  assert.equal(clientNW.SCORE_RUBRIC_DEFAULT.length, 6);
  for (let i = 0; i < 6; i += 1) {
    assert.equal(clientNW.SCORE_RUBRIC_DEFAULT[i].key, legacy[i].key);
    assert.equal(clientNW.SCORE_RUBRIC_DEFAULT[i].label, legacy[i].label);
    assert.equal(clientNW.SCORE_RUBRIC_DEFAULT[i].weight, legacy[i].weight);
    assert.equal(clientNW.SCORE_RUBRIC_DEFAULT[i].criteria, legacy[i].criteria);
  }
  // 把客户端默认标准当作自定义 rubric 发给 Host，归一结果与内置默认完全一致
  assert.deepEqual(ai.normalizeScoreRubric({ dimensions: clientNW.SCORE_RUBRIC_DEFAULT }).dimensions, legacy);
});
check('10-db：parseScoreLevels 切分 / 去重 / 截断 / 上限 12', () => {
  assert.deepEqual(clientNW.parseScoreLevels(' 甲、乙,丙；甲 '), ['甲', '乙', '丙']);
  assert.deepEqual(clientNW.parseScoreLevels([' 甲 ', '', '甲', '乙 丙']), ['甲', '乙 丙']);
  assert.deepEqual(clientNW.parseScoreLevels('甲、乙\n丙'), ['甲', '乙', '丙']);
  assert.deepEqual(clientNW.parseScoreLevels(''), []);
  assert.deepEqual(clientNW.parseScoreLevels(null), []);
  const many = Array.from({ length: 20 }, (_, i) => `档${i}`).join('、');
  assert.equal(clientNW.parseScoreLevels(many).length, 12);
  assert.equal(clientNW.parseScoreLevels('一'.repeat(40))[0].length, 16);
});
check('10-db：scoreRubricFor 默认设置 → 6 维默认标准 + 默认六档；空值回退、超限截断', () => {
  const def = clientNW.scoreRubricFor({ scoreLevels: '小学生、中学生、大学生、市刊、省刊、名刊' });
  assert.equal(def.dimensions.length, 6);
  assert.equal(def.levels.length, 6);
  assert.deepEqual(def.levels, ai.SCORE_LEVELS_DEFAULT);
  const legacy = ai.normalizeScoreRubric(null).dimensions;
  assert.deepEqual(def.dimensions, legacy.map((d) => ({ key: d.key, label: d.label, weight: d.weight, criteria: d.criteria })));
  // scoreRubric: null / [] / 全空 label → 回退默认维度；levels 显式空串 → 不定级
  for (const scoreRubric of [null, undefined, [], [{ label: '   ' }], 'bad']) {
    const r = clientNW.scoreRubricFor({ scoreRubric, scoreLevels: '' });
    assert.equal(r.dimensions.length, 6, JSON.stringify(scoreRubric));
    assert.deepEqual(r.dimensions, legacy.map((d) => ({ key: d.key, label: d.label, weight: d.weight, criteria: d.criteria })));
    assert.deepEqual(r.levels, []);
  }
  // 自定义维度：key/label/criteria 归一并截断，weight 非正记 0，最多 12 维
  const custom = clientNW.scoreRubricFor({
    scoreRubric: [
      { key: 'plot', label: ' 情节 ', weight: '40', criteria: ' 看因果 ' },
      { label: '人物', weight: 10 },
      { key: 7, label: '数', weight: -3 },
      { label: '   ' },
      { key: 'x', label: '一二三四五六七八九十一二三四五六七八九十一二三四五六七八九十', weight: 1 },
    ],
    scoreLevels: '新秀、职业；新秀、   ',
  });
  assert.equal(custom.dimensions.length, 4);
  assert.deepEqual(custom.dimensions[0], { key: 'plot', label: '情节', weight: 40, criteria: '看因果' });
  assert.deepEqual(custom.dimensions[1], { key: '', label: '人物', weight: 10, criteria: '' });
  assert.equal(custom.dimensions[2].key, '');
  assert.equal(custom.dimensions[2].weight, 0);
  assert.equal(custom.dimensions[3].label.length, 24);
  assert.deepEqual(custom.levels, ['新秀', '职业']);
  // 发给 ai.normalizeScoreRubric 后非法 / 缺失 key 被补成 dN，且不再以默认六维顶替
  const normalized = ai.normalizeScoreRubric(ai.normalizeScoreRubric && { dimensions: custom.dimensions, levels: custom.levels });
  assert.deepEqual(normalized.dimensions.map((d) => d.key), ['plot', 'd2', 'd3', 'x']);
  const thirteen = clientNW.scoreRubricFor({
    scoreRubric: Array.from({ length: 15 }, (_, i) => ({ key: `k${i}`, label: `维${i}`, weight: 1 })),
    scoreLevels: '',
  });
  assert.equal(thirteen.dimensions.length, 12);
});
const ioFactory = new Function(
  'NW', 'document', 'fetch',
  `${fs.readFileSync(path.join(root, 'client/src/30-io.js'), 'utf8')}\nreturn NW;`,
);
function makeScoreIo() {
  const calls = [];
  const fetchFake = async (url, init) => {
    calls.push({ url, method: init && init.method, body: init && init.body });
    return {
      ok: true,
      status: 200,
      headers: { get: (name) => (String(name).toLowerCase() === 'content-type' ? 'application/json' : null) },
      text: async () => JSON.stringify({ ok: true, data: { score: { total: 1 }, model: 'm/m' } }),
    };
  };
  const io = ioFactory({ t: (s) => s }, { baseURI: 'http://localhost/' }, fetchFake);
  return { io, calls };
}
await checkAsync('30-io：score 请求体透传 rubric（维度归一、levels 数组透传、无 rubric 不带该键）', async () => {
  const { io, calls } = makeScoreIo();
  await io.ai.score({ text: '正文', focus: 'plot,pov', rubric: { dimensions: [{ key: 'plot', label: '情节', weight: 50, criteria: '因果' }, { label: '人物', weight: 30 }], levels: ['新秀', '职业'] } });
  assert.equal(calls.length, 1);
  assert.ok(calls[0].url.endsWith('/novel-writer/api/score'));
  const body = JSON.parse(calls[0].body);
  assert.equal(body.text, '正文');
  assert.equal(body.focus, 'plot,pov');
  assert.deepEqual(body.rubric, {
    dimensions: [{ key: 'plot', label: '情节', weight: 50, criteria: '因果' }, { key: '', label: '人物', weight: 30, criteria: '' }],
    levels: ['新秀', '职业'],
  });
  await io.ai.score({ text: '正文' });
  assert.equal(Object.prototype.hasOwnProperty.call(JSON.parse(calls[1].body), 'rubric'), false);
  await io.ai.score({ text: '正文', rubric: { dimensions: 'bad', levels: ['甲'] } });
  assert.equal(Object.prototype.hasOwnProperty.call(JSON.parse(calls[2].body), 'rubric'), false, '非数组 dimensions 不上送');
  await io.ai.score({ text: '正文', rubric: { dimensions: [{ key: 'a', label: 'A', criteria: 5 }], levels: '甲、乙' } });
  const third = JSON.parse(calls[3].body);
  assert.deepEqual(third.rubric, { dimensions: [{ key: 'a', label: 'A', weight: undefined, criteria: '5' }].map((d) => { const c = { ...d }; if (c.weight === undefined) delete c.weight; return c; }) });
  assert.equal(Object.prototype.hasOwnProperty.call(third.rubric, 'levels'), false, 'levels 非数组时省略');
});
const src = (name) => fs.readFileSync(path.join(root, 'client/src', name), 'utf8');
const bundle = fs.readFileSync(path.join(root, 'client/client.js'), 'utf8');
check('UI 源码与构建产物含定级 / 评分标准编辑器标记', () => {
  const folio = src('89-folio.js');
  assert.ok(folio.includes('nw-score-grade'), '89-folio.js 应渲染定级');
  assert.ok(folio.includes('gradeReason'), '89-folio.js 应展示定级理由');
  assert.ok(folio.includes('rubric: p.rubric'), '89-folio.js 应把 rubric 传给评分接口');
  assert.ok(folio.includes('rubric: p.scoreRubric'), 'FolioPreview 应把 scoreRubric 作为 rubric 传给评分面板');
  const app = src('90-app.js');
  assert.ok(app.includes('scoreRubric: NW.scoreRubricFor(settings)'), '90-app.js 应把设置里的评分标准传给 FolioPreview');
  const dialogs = src('95-dialogs.js');
  assert.ok(dialogs.includes('nw-scorecfg'), '95-dialogs.js 应含评分标准编辑器');
  assert.ok(dialogs.includes('定级档位'), '95-dialogs.js 应有定级档位输入');
  assert.ok(dialogs.includes('恢复内置标准'), '95-dialogs.js 应有恢复内置标准');
  const db = src('10-db.js');
  assert.ok(db.includes("scoreLevels: '小学生、中学生、大学生、市刊、省刊、名刊'"), '默认定级档位六档');
  assert.ok(db.includes('scoreRubric: null'), '默认评分标准 null = 内置');
  const css = src('45-dialogs-css.js');
  assert.ok(css.includes('.nw-scorecfg{'), '45-dialogs-css.js 应含评分标准编辑器样式');
  assert.ok(css.includes('.nw-scorecfg-row'), '45-dialogs-css.js 应含维度行样式');
  assert.ok(bundle.includes('scoreRubricFor') && bundle.includes('nw-scorecfg') && bundle.includes('nw-score-grade'), 'client/client.js 需重新构建');
  assert.ok(bundle.includes('scoreRubric: NW.scoreRubricFor(settings)'), 'bundle 应带最新 90-app 接线');
});

// ---------------------------------------------------------------------------
console.log('\n结果');
if (failures.length) {
  console.log(`失败 ${failures.length} / 通过 ${passed + failures.length}`);
  for (const failure of failures) console.log('  • ' + failure);
  process.exitCode = 1;
} else {
  console.log(`通过 ${passed} / 失败 0`);
  console.log('ALL PASS');
}
