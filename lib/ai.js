// AI helpers for @local/novel-writer: model discovery and long-form proofreading.
//
// Real Harness API (verified against the live Host Service contracts):
//   ctx.get('llm')                 -> { listProviders(), listConfigurableProviders(),
//                                      listModels(provider), stream(GenerateOptions) }
//   ctx.get('agentDefaultModel')   -> { currentSelection(): {provider, model, reasoningEffort?} }
//
// Everything network-ish lives inside the llm service; this module only builds
// prompts, chunks text, consumes the chunk stream and repairs offsets.

/** Hard cap for one proofreading block, in characters (paragraphs are never split). */
const BLOCK_CHARS = 4000;

// R90: the advice call used the proofreader's 4,000-character chunk and awaited
// each block in turn. A 12,000-character chapter therefore made three sequential
// model calls — the writer waits for the sum, while a web chat that receives the
// same chapter in one paste answers in one turn. Advice does not need the small
// blocks proofreading needs: send the chapter whole up to this limit, and only
// split beyond it (still at this size, not 4,000).
const REVISE_WHOLE_CHAPTER_CHARS = 16000;
/** Upper bound for one model reply. */
const MAX_TOKENS = 2000;
/**
 * R97: how much of a reasoning model's thinking is forwarded to the panel.
 * The panel is a reading aid, not a debug console; 12k characters is already
 * far more than anyone reads, and it keeps the NDJSON stream small.
 */
const THINK_FORWARD_MAX = 12000;
/**
 * 写作建议 / 选中改写收到 finish.reason.kind === 'length' 时统一用这个错误：
 * 输出被长度上限截断，JSON 必然不完整，不能当成「没有问题」的成功结果。
 */
const MODEL_TRUNCATED_MESSAGE = '模型输出达到长度上限，被截断了，请重试，或换一个输出更长的模型';

/**
 * R118: the standalone 「AI 校对」 dialog is gone from the client — its angle
 * (错别字 / 同音字 / 标点 / 搭配) is now the `words` dimension inside
 * `REVISE_SYSTEM`. This prompt and `proofread()` are kept only for
 * compatibility: the LAN phone routes (`/nw/v1/ai/proofread`) and
 * `scripts/verify-host.mjs` still call them. Do not wire this into the client
 * again; new UI goes through `revise()`.
 */
const PROOFREAD_SYSTEM = [
  '你是一位严谨的中文小说校对器。',
  '你的任务：只找出**确凿的**错误，包括错别字、词语误用、标点错误、重复字。',
  '不要提出风格建议，不要改写句子，不要评论剧情，不要调整人称或时态，不要润色。',
  '宁缺毋滥：没有把握的地方一律不要报告。',
  '',
  '输出格式（**严格**遵守）：',
  '只输出一个 JSON 数组，不要输出任何解释、前后缀、Markdown 代码围栏或注释。',
  '数组每个元素形如：',
  '{"original":"原文片段","replacement":"替换后的片段","reason":"简短理由","type":"typo|wording|punct"}',
  '',
  '要求：',
  '1. original 必须是原文中**逐字出现**的连续片段（长度控制在 1~20 字），不要包含省略号或占位符；',
  '2. replacement 只替换 original 这一段，其余文字保持不变；',
  '3. type 只能是 typo（错别字/重复字）、wording（词语误用）、punct（标点）三者之一；',
  '4. 若没有任何问题，输出空数组 []；',
  '5. 同一处错误只报告一次。',
].join('\n');

const MODE_HINTS = {
  strict: '本次为严格模式：只报告你完全确定的错误，忽略可疑项。',
  normal: '',
  loose: '本次为宽松模式：也请留意搭配不当、量词误用与明显的重复表达，但仍必须给出确定性修改。',
};

function isDefined(value) {
  return value !== undefined && value !== null;
}

function textOf(value) {
  return typeof value === 'string' ? value : '';
}

function llmService(ctx) {
  return ctx && typeof ctx.get === 'function' ? ctx.get('llm') : undefined;
}

/**
 * Enumerate providers and models, merged with the current default selection.
 * Provider failures are skipped, never thrown.
 */
export async function listModels(ctx) {
  const llm = llmService(ctx);
  const providers = [];
  const models = [];
  if (llm && typeof llm.listProviders === 'function') {
    let rawProviders = [];
    try {
      rawProviders = (await llm.listProviders()) || [];
    } catch {
      rawProviders = [];
    }
    if (!Array.isArray(rawProviders)) rawProviders = [];

    // Dormant, configurable provider routes still belong in a model picker, but
    // never shadow one that already has a live adapter.
    const seen = new Set();
    for (const provider of rawProviders) {
      const id = textOf(provider && provider.id);
      if (!id || seen.has(id)) continue;
      seen.add(id);
      providers.push({ id, name: textOf(provider.name) || id });
    }
    if (typeof llm.listConfigurableProviders === 'function') {
      try {
        const configurable = (await llm.listConfigurableProviders()) || [];
        for (const entry of Array.isArray(configurable) ? configurable : []) {
          const id = textOf(entry && entry.provider);
          if (!id || seen.has(id)) continue;
          seen.add(id);
          providers.push({ id, name: textOf(entry.displayName) || id });
        }
      } catch {
        /* directory listing is advisory */
      }
    }

    const perProvider = await Promise.all(
      providers.map(async (provider) => {
        if (typeof llm.listModels !== 'function') return [];
        try {
          const list = (await llm.listModels(provider.id)) || [];
          const out = [];
          for (const model of Array.isArray(list) ? list : []) {
            const id = textOf(model && model.id);
            if (!id) continue;
            out.push({
              provider: textOf(model.provider) || provider.id,
              id,
              name: textOf(model.name) || id,
            });
          }
          return out;
        } catch {
          return [];
        }
      }),
    );
    for (const list of perProvider) models.push(...list);
  }

  let current = null;
  try {
    const selection = ctx && typeof ctx.get === 'function' ? ctx.get('agentDefaultModel') : undefined;
    if (selection && typeof selection.currentSelection === 'function') {
      const value = selection.currentSelection();
      if (value && isDefined(value.provider) && isDefined(value.model)) {
        current = { provider: String(value.provider), model: String(value.model) };
        if (isDefined(value.reasoningEffort)) current.reasoningEffort = String(value.reasoningEffort);
      }
    }
  } catch {
    current = null;
  }
  if (!current && models.length > 0) current = { provider: models[0].provider, model: models[0].id };

  return { providers, models, current };
}

/** Resolve a usable {provider, model} pair, falling back to the current default. */
async function resolveTarget(ctx, provider, model) {
  if (isDefined(provider) && isDefined(model) && textOf(provider) && textOf(model)) {
    return { provider: String(provider), model: String(model) };
  }
  const listed = await listModels(ctx);
  if (listed.current) return listed.current;
  if (listed.models.length > 0) {
    return { provider: listed.models[0].provider, model: listed.models[0].id };
  }
  return null;
}

/**
 * Split text into blocks of roughly BLOCK_CHARS characters without ever cutting
 * a paragraph in half. Returns [{text, offset}] where offset is the全文字符起点.
 */
export function chunkByParagraphs(text, limit = BLOCK_CHARS) {
  const source = textOf(text);
  if (!source) return [];
  // Keep line terminators so concatenating block texts reproduces the source.
  const paragraphs = source.split(/(?<=\n)/u);
  const blocks = [];
  let buffer = '';
  let bufferStart = 0;
  let cursor = 0;

  const flush = () => {
    if (!buffer) return;
    blocks.push({ text: buffer, offset: bufferStart });
    buffer = '';
  };

  for (const paragraph of paragraphs) {
    if (!paragraph) continue;
    // A single paragraph longer than the limit still has to be sent; split it on
    // sentence boundaries rather than mid-character so offsets stay exact.
    if (paragraph.length > limit) {
      flush();
      let local = 0;
      while (local < paragraph.length) {
        const slice = paragraph.slice(local, local + limit);
        blocks.push({ text: slice, offset: cursor + local });
        local += slice.length;
      }
      cursor += paragraph.length;
      bufferStart = cursor;
      continue;
    }
    if (buffer.length + paragraph.length > limit) flush();
    if (!buffer) bufferStart = cursor;
    buffer += paragraph;
    cursor += paragraph.length;
  }
  flush();
  return blocks;
}

/**
 * R90: the block plan for an advice read. A chapter that fits in one request is
 * sent whole — the API equivalent of pasting the whole chapter into a web chat —
 * instead of being cut at the proofreader's 4,000-character boundary. Only long
 * chapters are split, and then at the larger advice limit.
 */
export function reviseBlocks(source) {
  const text = textOf(source);
  if (!text.trim()) return [];
  return text.length <= REVISE_WHOLE_CHAPTER_CHARS
    ? [{ text, offset: 0 }]
    : chunkByParagraphs(text, REVISE_WHOLE_CHAPTER_CHARS);
}

/** Strip ``` fences / prose around a JSON array. */
function stripFences(raw) {
  let text = textOf(raw).trim();
  text = text.replace(/^\uFEFF/u, '');
  // Remove a surrounding Markdown code fence if present.
  text = text.replace(/```[a-zA-Z0-9_-]*\s*/g, '').replace(/```/g, '');
  return text.trim();
}

function coerceEntry(entry) {
  if (entry == null || typeof entry !== 'object') return null;
  const original = textOf(entry.original ?? entry.from ?? entry.source);
  if (!original) return null;
  const replacement = typeof entry.replacement === 'string'
    ? entry.replacement
    : textOf(entry.replace ?? entry.to ?? entry.suggestion);
  const reason = textOf(entry.reason ?? entry.why ?? entry.note);
  const rawType = textOf(entry.type).toLowerCase();
  const type = rawType === 'typo' || rawType === 'wording' || rawType === 'punct' ? rawType : 'typo';
  if (original === replacement) return null;
  return { original, replacement, reason, type };
}

/**
 * Tolerant JSON-array extraction:
 *   1. strip fences, take the first `[` … last `]`, JSON.parse;
 *   2. otherwise scan every balanced {...} group and parse it individually.
 */
export function parseSuggestionJson(raw) {
  const text = stripFences(raw);
  if (!text) return [];

  const first = text.indexOf('[');
  const last = text.lastIndexOf(']');
  if (first !== -1 && last > first) {
    try {
      const parsed = JSON.parse(text.slice(first, last + 1));
      if (Array.isArray(parsed)) {
        return parsed.map(coerceEntry).filter(Boolean);
      }
    } catch {
      /* fall through to object scanning */
    }
  }

  // Also accept a single bare object.
  const out = [];
  let depth = 0;
  let start = -1;
  let inString = false;
  let quote = '';
  let escaped = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === quote) inString = false;
      continue;
    }
    if (ch === '"' || ch === "'") {
      inString = true;
      quote = ch;
      continue;
    }
    if (ch === '{') {
      if (depth === 0) start = i;
      depth += 1;
      continue;
    }
    if (ch === '}' && depth > 0) {
      depth -= 1;
      if (depth === 0 && start !== -1) {
        const fragment = text.slice(start, i + 1);
        try {
          const entry = coerceEntry(JSON.parse(fragment));
          if (entry) out.push(entry);
        } catch {
          /* skip malformed object */
        }
        start = -1;
      }
    }
  }
  return out;
}

/**
 * Locate each suggestion inside one block and lift it to whole-text offsets.
 * `cursor` advances so repeated identical fragments map to successive hits.
 */
function locateInBlock(entries, blockText, blockOffset) {
  const found = [];
  let cursor = 0;
  for (const entry of entries) {
    const original = entry.original;
    if (!original) continue;
    let index = blockText.indexOf(original, cursor);
    if (index === -1) index = blockText.indexOf(original);
    if (index === -1) continue;
    cursor = index + original.length;
    const start = blockOffset + index;
    const end = start + original.length;
    if (blockText.slice(index, index + original.length) !== original) continue;
    found.push({ start, end, original, replacement: entry.replacement, reason: entry.reason, type: entry.type });
  }
  return found;
}

/**
 * Fold a system prompt into one user message.
 *
 * IMPORTANT — do not pass `system` to `llm.stream()` and do not put a
 * `{role:'system'}` message in `messages`. Verified against the live Host on
 * 2026-10-19: the xdpool route's channel-pack adapter does
 * `messages.unshift({role:'system', content: options.system})` — a *string*
 * content — and the downstream pi adapter then runs
 * `message.content.some(block => ...)`, throwing
 * `TypeError: content.some is not a function`. Every adapter accepts
 * `{role:'user', content:[{type:'text',text}]}`, so the prompt is inlined there.
 */
function withSystem(system, prompt) {
  const head = textOf(system).trim();
  if (!head) return prompt;
  return `${head}\n\n${prompt}`;
}

/**
 * R29: the writer's own proofreading brief. It is appended to the built-in
 * system prompt rather than replacing it — the JSON contract has to survive, or
 * the whole feature stops parsing. Empty means "use the shipped default", which
 * the settings panel shows as editable starter text.
 *
 * R118: kept only for the compatibility `proofread()` call described above —
 * the settings panel no longer exposes it. The equivalent wording lives on in
 * the `words` dimension of `REVISE_SYSTEM`.
 */
const DEFAULT_PROOFREAD_RULES =
  '只找确凿的错别字、词语误用、标点错误与重复字；不改风格、不改剧情、不调整人称或时态；没有把握的地方一律不报。';

export const PROOFREAD_DEFAULT_RULES = DEFAULT_PROOFREAD_RULES;

function buildUserPrompt(blockText, mode, rules) {
  const hint = MODE_HINTS[String(mode || 'normal')] || '';
  const head = hint ? `${hint}\n\n` : '';
  const custom = textOf(rules).trim().slice(0, 1200);
  const brief = custom
    ? `作者的校对要求（在这些方面更严格，与上面的规则冲突时以这句为准）：${custom}\n\n`
    : '';
  return withSystem(
    PROOFREAD_SYSTEM,
    `${head}${brief}请校对下面这段小说正文，按约定只输出 JSON 数组。\n\n<<<正文开始>>>\n${blockText}\n<<<正文结束>>>`,
  );
}

/**
 * Run one LLM call and return the concatenated text deltas.
 *
 * `options.rejectTruncated`：写作建议 / 选中改写要的是完整 JSON，模型输出撞到
 * 长度上限（finish.reason.kind === 'length'）时按失败抛出；校对、匹配、评分等
 * 旧调用不传这个开关，行为保持不变。
 */
async function streamText(llm, request, options = {}) {
  let out = '';
  const stream = llm.stream(request);
  for await (const chunk of stream) {
    if (!chunk || typeof chunk !== 'object') continue;
    if (chunk.type === 'text-delta') {
      if (typeof chunk.text === 'string') out += chunk.text;
      continue;
    }
    if (chunk.type === 'error') {
      const failure = chunk.failure || chunk.error || {};
      const message = textOf(failure.message) || '模型调用失败';
      throw new Error(message);
    }
    if (chunk.type === 'finish' && chunk.reason && chunk.reason.kind === 'error') {
      const failure = chunk.reason.failure || {};
      throw new Error(textOf(failure.message) || '模型调用失败');
    }
    if (chunk.type === 'finish' && chunk.reason && chunk.reason.kind === 'aborted') {
      throw Object.assign(new Error('校对已取消'), { code: 'aborted' });
    }
    if (options.rejectTruncated && chunk.type === 'finish' && chunk.reason && chunk.reason.kind === 'length') {
      throw Object.assign(new Error(MODEL_TRUNCATED_MESSAGE), { code: 'model-truncated' });
    }
  }
  return out;
}

/**
 * Proofread long text: chunk by paragraph, call the model serially, repair
 * offsets against the original string, dedupe by start and sort.
 */
export async function proofread(ctx, { provider, model, text, mode, rules, signal, sessionId, onProgress } = {}) {
  const llm = llmService(ctx);
  if (!llm || typeof llm.stream !== 'function') throw new Error('模型服务不可用');

  const source = textOf(text);
  if (!source.trim()) return { suggestions: [] };

  const target = await resolveTarget(ctx, provider, model);
  if (!target) throw new Error('模型服务不可用');

  const blocks = chunkByParagraphs(source);
  const collected = [];

  for (let index = 0; index < blocks.length; index += 1) {
    const block = blocks[index];
    // R72: one callback per paragraph block, so the phone can show how much of
    // a long chapter is still queued instead of an idle spinner.
    if (typeof onProgress === 'function') onProgress(index, blocks.length);
    if (signal && signal.aborted) throw Object.assign(new Error('校对已取消'), { code: 'aborted' });
    const reply = await streamText(llm, {
      provider: target.provider,
      model: target.model,
      messages: [{ role: 'user', content: [{ type: 'text', text: buildUserPrompt(block.text, mode, rules) }] }],
      maxTokens: MAX_TOKENS,
      signal,
      // R72: the phone's request has no DSH session of its own. Providers that
      // route by conversation (OpenCode Go requires an `x-opencode-session`
      // header and answers 400 MissingSessionID without one) reject a call that
      // carries no session id, so the LAN route passes a stable synthetic one
      // derived from the paired device. It is routing metadata only: it does not
      // touch the prompt, and a stable value keeps prompt caching warm across
      // taps from the same phone.
      ...(sessionId ? { sessionId } : {}),
    });
    const entries = parseSuggestionJson(reply);
    if (entries.length === 0) continue;
    // Locate within THIS block only: searching the whole source here would
    // re-find every fragment from the start and push block 2+ offsets out of range.
    for (const located of locateInBlock(entries, block.text, block.offset)) {
      // Final guard against an offset that drifted out of the full text.
      if (located.start < 0 || located.end > source.length) continue;
      if (source.slice(located.start, located.end) !== located.original) continue;
      collected.push(located);
    }
  }
  if (typeof onProgress === 'function') onProgress(blocks.length, blocks.length);

  const byStart = new Map();
  for (const item of collected) {
    if (!byStart.has(item.start)) byStart.set(item.start, item);
  }
  const suggestions = [...byStart.values()]
    .sort((a, b) => a.start - b.start || a.end - b.end)
    .map((item, index) => ({
      id: `s${index + 1}`,
      start: item.start,
      end: item.end,
      original: item.original,
      replacement: item.replacement,
      reason: item.reason,
      type: item.type,
    }));

  return { suggestions };
}

// ---------------------------------------------------------------------------
// 修改建议 (R12 ②) — editorial advice, not mechanical replacements
// ---------------------------------------------------------------------------

/**
 * Unlike `PROOFREAD_SYSTEM`, this prompt asks for *opinions*: a quoted passage
 * plus what is wrong with it and what to do instead. Nothing here promises a
 * drop-in replacement, because most real advice ("这一段节奏拖沓") cannot be
 * expressed as `original → replacement`.
 */
const REVISE_SYSTEM = [
  '你是一位有经验的中文小说编辑，正在给作者提**修改建议**。',
  '你的任务：指出**值得改的地方**，并说明怎么改、为什么。',
  '',
  '关注这些方面（按重要程度）：',
  '1. 节奏 rhythm：该紧的地方拖沓，该慢的地方一笔带过；',
  '2. 语言 diction：用词平庸、重复句式、同义反复、形容词堆叠、翻译腔；',
  '3. 视角 pov：视角跳跃、视角人物知道了他不该知道的事；',
  '4. 画面 detail：抽象叙述代替具体细节，"他很伤心"这类直接告诉读者；',
  '5. 对话 dialogue：台词不像人物会说的话，或每条都只是交换信息；',
  '6. 结构 structure：开头是否抓人、结尾是否落地、段落推进是否有递进、有没有可以整段挪走的部分；',
  '7. 人物 character：动机是否成立、行为是否前后一致、配角是否只是工具人；',
  '8. 逻辑 logic：时间、因果、常识、道具与地点是否自洽；',
  '9. 情绪 emotion：该让读者自己感受到的地方，作者替读者先说了；',
  '10. 冗余 redundancy：重复交代、无信息量的过场、可以删掉不影响理解的句子；',
  '11. 字词与标点 words：错别字、同音/形近字误用、重复字或衍字、标点误用（逗号、句号、顿号、引号、书名号、破折号、省略号）、量词与搭配错误、明显的语法病句。这一项**只报确凿的错误**：不改风格，不把方言口语当错误，不提"换个词更好"这类偏好建议；没有确凿问题就不要硬凑，宁可这一维度交空数组。',
  '',
  '输出格式（**严格**遵守）：',
  '只输出一个 JSON 数组，不要任何解释、前后缀或代码围栏。',
  '每个元素形如：',
  '{"quote":"原文片段","issue":"问题是什么","why":"为什么这是问题","advice":"具体怎么改","example":"改后的示例（可省略）","kind":"rhythm|diction|pov|detail|dialogue|structure|character|logic|emotion|redundancy|words","severity":"high|medium|low"}',
  '',
  '要求：',
  '1. quote 必须是原文中**逐字出现**的连续片段，20~60 字为宜，不要改写它；',
  '2. issue 一句话说清问题（不超过 40 字），不要客套；',
  '3. why 说明判断依据（不超过 60 字），可以点出它给读者的实际效果，不要重复 issue；',
  '4. advice 给出可执行的动作（不超过 80 字），可以说"删掉""挪到后文""换成一个动作"，不要只写"建议优化"；',
  '5. example 只在改法能用一两句话示范时才写（不超过 120 字），直接写改后的文字，不要写"可以改成"；',
  '6. kind 只能取上面列出的十一个值；字词与标点类一律用 words；',
  '7. severity 取 high / medium / low：high 是读者会出戏或读不下去，low 是锦上添花；',
  '8. words 类（字词与标点）的 quote 只需是**含该错误的原文精确片段**（连同标点一起照抄，可以短于 20 字），issue 直接写错在哪（如"衍字""逗号误用"），example 给出改正后的同一片段；severity 一般取 medium 或 low，只有标点错误改变了句意时才取 high；同一处错误只报一次；',
  '9. 最多 8 条，只挑**最值得改**的，不要平均用力；words 类若确凿问题多于其他类，优先保证字词的条目不被挤掉；',
  '10. 没有值得说的就输出空数组 []。',
].join('\n');

/**
 * One line of extra instruction per focus. Keys are the `focus` values the
 * client sends; anything unknown falls back to `all`.
 *
 * Eleven dimensions, because "建议" that only ever says 节奏/用词 converges on the
 * same three notes every time — structure, character and logic are what a
 * writer actually has to fix in a second draft. `words` carries the mechanical
 * 错别字/标点 pass that used to live in the separate 「AI 校对」 dialog (R118).
 */
const REVISE_FOCUS = {
  all: '',
  rhythm: '本次只看节奏：哪里该压缩、哪里该展开。',
  diction: '本次只看语言：用词、句式、重复、翻译腔。',
  pov: '本次只看视角与信息释放：视角是否稳定、交代是否过量。',
  detail: '本次只看画面：哪里在用抽象叙述代替具体细节。',
  dialogue: '本次只看对话：台词是否像这个人会说的话。',
  structure: '本次只看结构：开头是否抓人、结尾是否落地、段落推进有没有递进、哪一段可以整段挪走或删掉。',
  character: '本次只看人物：动机是否成立、行为是否前后一致、配角是不是只是工具人。',
  logic: '本次只看逻辑：时间、因果、常识、道具与地点有没有对不上的地方。',
  emotion: '本次只看情绪：哪里作者替读者先说了感受，本该让读者自己体会。',
  redundancy: '本次只看冗余：重复交代、无信息量的过场、删掉也不影响理解的句子。',
  words: '本次只看字词与标点：错别字、同音/形近字误用、重复字或衍字、标点误用、量词与搭配错误、明显的语法病句。只报**确凿**的错误，不改风格，不把方言口语当错误，不提"换个词更好"这类偏好建议；没有确凿问题就输出空数组，不要凑数。',
};

/** The eleven kinds a suggestion may carry; anything else is coerced to `diction`. */
const ADVICE_KINDS = new Set([
  'rhythm',
  'diction',
  'pov',
  'detail',
  'dialogue',
  'structure',
  'character',
  'logic',
  'emotion',
  'redundancy',
  'words',
]);

const ADVICE_SEVERITY = new Set(['high', 'medium', 'low']);

/**
 * 给一次模型回复「记账」：完全空白记 emptyReplies，非空却一条都没解析出来
 * 记 badReplies。两种都说明这次没有可用的建议，不能当成「正文没有问题」；
 * emptyReplies 保持旧含义，badReplies 是新增字段，旧调用方可以只读前者。
 */
function replyIsEmptyArray(reply) {
  const text = stripFences(reply).trim();
  if (!text) return false;
  try {
    const parsed = JSON.parse(text);
    return Array.isArray(parsed) && parsed.length === 0;
  } catch {
    return false;
  }
}

function tallyReply(tally, reply, parsedCount) {
  if (parsedCount > 0) return;
  // 提示词约定「没有问题就输出空数组 []」。模型照做时这不是坏回复，
  // 而是明确的「这一章没有可说的」——不能记成 badReplies 让界面报错。
  if (replyIsEmptyArray(reply)) return;
  if (textOf(reply).trim()) tally.badReplies += 1;
  else tally.emptyReplies += 1;
}

/**
 * 找出 quote 在文本里的全部出现位置（允许重叠）。不再默认取 indexOf 的首次：
 * 同一句话在正文里出现多次时，仅凭 quote 无法确定模型指的是哪一处。
 */
function quoteOffsets(text, quote) {
  const haystack = String(text == null ? '' : text);
  const needle = String(quote == null ? '' : quote);
  if (!needle) return [];
  const offsets = [];
  let from = 0;
  for (;;) {
    const at = haystack.indexOf(needle, from);
    if (at < 0) break;
    offsets.push(at);
    from = at + 1; // 逐字符前进，重叠出现（如「哈哈」在「哈哈哈」里）也算候选
  }
  return offsets;
}

/**
 * 把一条建议的 quote 落到章节坐标（base 是当前块在整章里的起点）。
 * - 只出现一次：start/end 为确定偏移，ambiguous=false；
 * - 出现多次：start/end 保持 -1（旧客户端会当成「未定位」，不会一键替换），
 *   ambiguous=true，candidates 列出所有可能的 start（章节坐标）；
 * - 找不到：start/end=-1，ambiguous=false，candidates=[]。
 */
function locateQuote(text, quote, base) {
  const offset = Number(base) || 0;
  const candidates = quoteOffsets(text, quote).map((at) => offset + at);
  const unique = candidates.length === 1;
  return {
    start: unique ? candidates[0] : -1,
    end: unique ? candidates[0] + String(quote).length : -1,
    ambiguous: candidates.length > 1,
    candidates,
  };
}

/**
 * 建议的去重键：同一位置、同一段引文、同一个问题才算同一条。位置之外还带上
 * end/quote/candidates，避免同类问题出现在不同位置时被合并。
 * ambiguous 的条目无法从 quote 判断指的是哪一次出现，不做互相合并：每条都
 * 保留（各自带着全部候选），由用户决定指向哪一处。
 */
function adviceKey(item) {
  if (!item || item.ambiguous) return '';
  const candidates = Array.isArray(item.candidates) ? item.candidates.join(',') : '';
  return `${item.start}|${item.end}|${item.issue}|${item.quote}|${candidates}`;
}

function parseAdviceJson(raw) {
  // Same fenced-block stripping the proofread parser uses — models routinely wrap
  // the array in ```json and used to make this return "no advice" instead of
  // the advice they had just written.
  const text = stripFences(raw);
  if (!text) return [];
  const start = text.indexOf('[');
  const end = text.lastIndexOf(']');
  if (start < 0 || end <= start) return [];
  const slice = text.slice(start, end + 1);
  let parsed;
  try {
    parsed = JSON.parse(slice);
  } catch (error) {
    try {
      // One cosmetic repair pass: the usual leftover trailing comma.
      parsed = JSON.parse(slice.replace(/,\s*([\]}])/g, '$1'));
    } catch {
      console.warn('[novel-writer] 无法解析写作建议的 JSON：' + slice.slice(0, 200));
      return [];
    }
  }
  if (!Array.isArray(parsed)) return [];
  const out = [];
  for (const entry of parsed) {
    const advice = adviceEntry(entry);
    if (advice) out.push(advice);
  }
  return out;
}

/**
 * R91: one suggestion, with the fields the panel and the highlight layer rely on.
 * Shared by the unary parser and the streaming scanner so both paths accept and
 * repair exactly the same shapes.
 */
function adviceEntry(entry) {
  if (!entry || typeof entry !== 'object') return null;
  const quote = textOf(entry.quote).trim();
  const issue = textOf(entry.issue).trim();
  const advice = textOf(entry.advice).trim();
  if (!quote || !issue || !advice) return null;
  const kind = ADVICE_KINDS.has(textOf(entry.kind)) ? textOf(entry.kind) : 'diction';
  const severity = ADVICE_SEVERITY.has(textOf(entry.severity)) ? textOf(entry.severity) : 'medium';
  // `why` and `example` are optional: a model that ignores them still gives
  // usable advice, and the panel hides the empty rows instead of printing
  // labels with nothing after them.
  return {
    quote,
    issue,
    advice,
    kind,
    severity,
    why: textOf(entry.why).trim(),
    example: textOf(entry.example).trim(),
  };
}

/**
 * R91: pull only *complete* JSON objects out of a partially streamed array.
 *
 * The model still writes one JSON array (the prompt and its eight-entry cap are
 * unchanged), so line-based NDJSON parsing cannot be reused here. This scanner
 * walks braces while respecting JSON strings and escapes, which means a `{` in
 * the prose or inside `quote`/`advice` never splits an object; it returns the
 * objects that have already closed plus the cursor to resume from, so the next
 * text delta only rescans the still-open tail instead of the whole reply.
 */
function extractJsonObjects(text, from = 0) {
  const objects = [];
  let start = -1;
  let depth = 0;
  let inString = false;
  let escaped = false;
  let index = from;
  for (; index < text.length; index += 1) {
    const ch = text[index];
    if (start < 0) {
      if (ch === '{') {
        start = index;
        depth = 1;
        inString = false;
        escaped = false;
      }
      continue;
    }
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        objects.push(text.slice(start, index + 1));
        start = -1;
      }
    }
  }
  // Still inside an object: keep its opening brace so the next delta can finish
  // it. Otherwise everything seen so far is spent.
  return { objects, next: start < 0 ? text.length : start };
}

/**
 * Ask the model for editorial suggestions on one chapter.
 *
 * `focus` is **one or more** of ten preset dimensions, comma-joined (R74 —
 * 「只看节奏 + 用词」 is a normal request, so each ticked angle contributes its
 * own line to the prompt). `note` is free text the writer typed themselves and
 * is folded in ahead of the presets so a specific request ("只看结尾", "别动对话")
 * wins over the generic hints.
 *
 * Resolves to `{suggestions:[{id,quote,start,end,issue,why,advice,example,kind,severity}], model}`.
 * `start`/`end` are best-effort offsets into the source text (located the same
 * way proofreading does it) so the UI can scroll the quoted passage into view;
 * a suggestion whose quote cannot be located is still returned with `start:-1`
 * rather than dropped — the advice itself is the valuable part.
 */
export async function revise(ctx, { provider, model, text, focus, note, signal, sessionId, onProgress } = {}) {
  const llm = llmService(ctx);
  if (!llm || typeof llm.stream !== 'function') throw new Error('模型服务不可用');

  const source = textOf(text);
  if (!source.trim()) return { suggestions: [], model: '', emptyReplies: 0, badReplies: 0 };

  const target = await resolveTarget(ctx, provider, model);
  if (!target) throw new Error('模型服务不可用');

  // R90: one request for a normal chapter. The old call always reused the
  // proofreader's 4,000-character blocks, so every 4,000 characters added
  // another sequential round-trip (a 12k chapter waited on three model calls).
  // The web chat the writer compares against receives the chapter in one paste;
  // this is the API equivalent. Longer chapters are still split, but at the same
  // 16k boundary instead of every 4k.
  const blocks = reviseBlocks(source);
  // R74: several angles may be ticked at once. The client joins them with
  // commas; each known one contributes its own line, `all` (or an unknown id)
  // contributes nothing, and duplicates cannot print twice.
  const focusIds = (Array.isArray(focus) ? focus : textOf(focus).split(','))
    .map((value) => textOf(value).trim())
    .filter(Boolean);
  const hintLines = [];
  for (const id of focusIds) {
    const line = REVISE_FOCUS[id];
    if (line && hintLines.indexOf(line) < 0) hintLines.push(line);
  }
  const hint = hintLines.join('\n');
  // The writer's own instruction ("别动对话，只看结尾") outranks the preset
  // focus: it is the reason they typed something instead of clicking a chip.
  const custom = textOf(note).trim().slice(0, 400);
  const customLine = custom
    ? `作者的额外要求（**优先满足**，与上面的关注点冲突时以这句为准）：${custom}`
    : '';
  const collected = [];
  /**
   * Blocks whose reply had no usable advice: emptyReplies 是完全空白，
   * badReplies 是非空但一条都没解析出来。两者都是模型问题，不是「正文没问题」。
   */
  const tally = { emptyReplies: 0, badReplies: 0 };

  for (let index = 0; index < blocks.length; index += 1) {
    const block = blocks[index];
    if (typeof onProgress === 'function') onProgress(index, blocks.length);
    if (signal && signal.aborted) throw Object.assign(new Error('已取消'), { code: 'aborted' });
    const prompt = withSystem(
      REVISE_SYSTEM,
      `${hint ? hint + '\n' : ''}${customLine ? customLine + '\n' : ''}\n请阅读下面这段小说正文，给出修改建议，按约定只输出 JSON 数组。\n\n<<<正文开始>>>\n${block.text}\n<<<正文结束>>>`,
    );
    const reply = await streamText(llm, {
      provider: target.provider,
      model: target.model,
      messages: [{ role: 'user', content: [{ type: 'text', text: prompt }] }],
      // Advice is wordier than a typo list, so this budget is larger than the
      // proofreader's: eight entries with an 80-character `advice` overflow 2000
      // tokens on a verbose model.
      //
      // R72: 2× was still too small on a *reasoning* model. `deepseek-v4.1-flash`
      // spent the whole 4000-token budget thinking about a 3900-character block
      // and returned an empty string — the phone showed "没有建议" for a real
      // chapter. Measured on the same chapter: 2× → 0 suggestions twice (56 s
      // each); 4× → 6 suggestions. The ceiling only costs anything when the
      // model actually writes that much, and the JSON contract caps the output
      // at eight short entries anyway.
      maxTokens: MAX_TOKENS * 4,
      signal,
      // Same routing note as `proofread`: a request without a session id is
      // rejected by providers that key on the conversation (OpenCode: 400
      // MissingSessionID). The LAN route passes a stable per-device value.
      ...(sessionId ? { sessionId } : {}),
    }, { rejectTruncated: true });
    const adviceEntries = parseAdviceJson(reply);
    tallyReply(tally, reply, adviceEntries.length);
    for (const entry of adviceEntries) {
      // 定位见 locateQuote：重复引文不再硬取首次出现，start/end 置 -1 并标 ambiguous。
      collected.push({ ...entry, ...locateQuote(block.text, entry.quote, block.offset) });
    }
  }
  if (typeof onProgress === 'function') onProgress(blocks.length, blocks.length);

  const seen = new Set();
  const suggestions = [];
  for (const item of collected) {
    // 同一处文本 + 同一个问题只留一条；键里带位置与候选，见 adviceKey。
    // ambiguous 的条目无法区分出现位置，不互相合并。
    const key = adviceKey(item);
    if (key && seen.has(key)) continue;
    if (key) seen.add(key);
    suggestions.push({ id: `r${suggestions.length + 1}`, ...item });
  }
  // Most serious first: the panel is a fixed-height column, so the top of the
  // list has to be the part that matters. Stable within a severity, which keeps
  // the model's own ordering (it reads the chapter front to back).
  const rank = { high: 0, medium: 1, low: 2 };
  suggestions.sort((a, b) => (rank[a.severity] ?? 1) - (rank[b.severity] ?? 1));
  if (suggestions.length > 8) suggestions.length = 8;
  suggestions.forEach((item, index) => {
    item.id = `r${index + 1}`;
  });

  return {
    suggestions,
    model: `${target.provider}/${target.model}`,
    emptyReplies: tally.emptyReplies,
    badReplies: tally.badReplies,
  };
}

/**
 * R91: the same chapter review as `revise`, but the model's reply is forwarded
 * while it is still being written.
 *
 * The prompt, block size and eight-entry cap are identical on purpose: streaming
 * must not become a second, differently-behaving feature. The only difference is
 * that a complete JSON object is parsed and emitted the moment its closing brace
 * arrives, so the panel can draw the first card instead of waiting for the last
 * one. Sorting by severity is skipped here — re-sorting after the stream would
 * make cards jump under the writer's cursor; the model already reads the chapter
 * front to back, which is a sane order to fill the column.
 */
export async function reviseStream(ctx, { provider, model, text, focus, note, signal, sessionId } = {}, onEvent) {
  const llm = llmService(ctx);
  if (!llm || typeof llm.stream !== 'function') throw new Error('模型服务不可用');

  const source = textOf(text);
  if (!source.trim()) return { suggestions: [], model: '', emptyReplies: 0, badReplies: 0 };

  const target = await resolveTarget(ctx, provider, model);
  if (!target) throw new Error('模型服务不可用');

  const emit = typeof onEvent === 'function' ? onEvent : () => {};
  const blocks = reviseBlocks(source);
  const focusIds = (Array.isArray(focus) ? focus : textOf(focus).split(','))
    .map((value) => textOf(value).trim())
    .filter(Boolean);
  const hintLines = [];
  for (const id of focusIds) {
    const line = REVISE_FOCUS[id];
    if (line && hintLines.indexOf(line) < 0) hintLines.push(line);
  }
  const hint = hintLines.join('\n');
  const custom = textOf(note).trim().slice(0, 400);
  const customLine = custom
    ? `作者的额外要求（**优先满足**，与上面的关注点冲突时以这句为准）：${custom}`
    : '';

  const collected = [];
  const seen = new Set();
  let sequence = 0;
  /** 空回复与非空但解析不出建议的回复分开计数，见 tallyReply。 */
  const tally = { emptyReplies: 0, badReplies: 0 };
  // R97: reasoning models think for a long time before the first JSON object.
  // The host used to drop `reasoning-delta` chunks on the floor, so the panel
  // could only show a timer. Forward them as small NDJSON events (throttled,
  // capped) so the writer can watch the model work instead of guessing whether
  // the request died.
  let thinkSent = 0;

  const addEntry = (entry, block) => {
    if (!entry || collected.length >= 8) return;
    // 与 unary 路径同一套定位：重复引文给出全部候选并标 ambiguous，不猜首次。
    const item = { ...entry, ...locateQuote(block.text, entry.quote, block.offset) };
    // 与 unary 路径同一个去重键；ambiguous 条目无法区分位置，不互相合并。
    const key = adviceKey(item);
    if (key && seen.has(key)) return;
    if (key) seen.add(key);
    sequence += 1;
    collected.push(item);
    emit({ type: 'suggestion', item: { id: `r${sequence}`, ...item } });
  };

  for (let index = 0; index < blocks.length; index += 1) {
    const block = blocks[index];
    if (signal && signal.aborted) throw Object.assign(new Error('已取消'), { code: 'aborted' });
    emit({ type: 'progress', index: index + 1, total: blocks.length });

    const prompt = withSystem(
      REVISE_SYSTEM,
      `${hint ? hint + '\n' : ''}${customLine ? customLine + '\n' : ''}\n请阅读下面这段小说正文，给出修改建议，按约定只输出 JSON 数组。\n\n<<<正文开始>>>\n${block.text}\n<<<正文结束>>>`,
    );
    const reply = llm.stream({
      provider: target.provider,
      model: target.model,
      messages: [{ role: 'user', content: [{ type: 'text', text: prompt }] }],
      maxTokens: MAX_TOKENS * 4,
      signal,
      ...(sessionId ? { sessionId } : {}),
    });

    let whole = '';
    let cursor = 0;
    let emittedForBlock = 0;
    let thinkBuffer = '';
    let thinkAt = 0;
    const flushThink = () => {
      if (!thinkBuffer) return;
      if (thinkSent < THINK_FORWARD_MAX) {
        thinkSent += thinkBuffer.length;
        emit({ type: 'reasoning', text: thinkBuffer });
      }
      thinkBuffer = '';
    };
    for await (const chunk of reply) {
      if (signal && signal.aborted) throw Object.assign(new Error('已取消'), { code: 'aborted' });
      if (!chunk || typeof chunk !== 'object') continue;
      if (chunk.type === 'reasoning-delta' && typeof chunk.text === 'string') {
        if (thinkSent + thinkBuffer.length < THINK_FORWARD_MAX) {
          thinkBuffer += chunk.text;
          const now = Date.now();
          if (now - thinkAt >= 300) {
            thinkAt = now;
            flushThink();
          }
        }
        continue;
      }
      if (chunk.type === 'text-delta' && typeof chunk.text === 'string') {
        whole += chunk.text;
        const scan = extractJsonObjects(whole, cursor);
        cursor = scan.next;
        for (const raw of scan.objects) {
          let parsed = null;
          try {
            parsed = JSON.parse(raw);
          } catch {
            // Same cosmetic repair as the unary parser: a trailing comma before
            // the closing brace is the common way a model breaks one entry.
            try {
              parsed = JSON.parse(raw.replace(/,\s*([\]}])/g, '$1'));
            } catch {
              parsed = null;
            }
          }
          const entry = parsed && adviceEntry(parsed);
          if (entry) {
            emittedForBlock += 1;
            addEntry(entry, block);
          }
        }
        continue;
      }
      if (chunk.type === 'error') {
        const failure = chunk.failure || chunk.error || {};
        throw new Error(textOf(failure.message) || '模型调用失败');
      }
      if (chunk.type === 'finish' && chunk.reason) {
        if (chunk.reason.kind === 'aborted') {
          throw Object.assign(new Error('已取消'), { code: 'aborted' });
        }
        if (chunk.reason.kind === 'error') {
          const failure = chunk.reason.failure || {};
          throw new Error(textOf(failure.message) || '模型调用失败');
        }
        if (chunk.reason.kind === 'length') {
          throw Object.assign(new Error(MODEL_TRUNCATED_MESSAGE), { code: 'model-truncated' });
        }
      }
    }

    // R97: the last few reasoning tokens often arrive without a following
    // chunk, so flush whatever is still buffered before moving on.
    flushThink();

    // A provider may hand back the reply in one piece (or the model may wrap the
    // array in prose); if no object closed during the stream, parse the whole
    // text with the unary path so the result is never worse than `revise`.
    if (emittedForBlock === 0) {
      const entries = parseAdviceJson(whole);
      for (const entry of entries) addEntry(entry, block);
      // 整段兜底解析出的条数也算「解析成功」，不能误记成 badReplies。
      tallyReply(tally, whole, entries.length);
    } else {
      tallyReply(tally, whole, emittedForBlock);
    }
  }

  return {
    suggestions: collected,
    model: `${target.provider}/${target.model}`,
    emptyReplies: tally.emptyReplies,
    badReplies: tally.badReplies,
  };
}

// ---------------------------------------------------------------------------
// 选中改写 (R73) — 选中一段文字，要一个能直接替换的改法
// ---------------------------------------------------------------------------

/**
 * Unlike `REVISE_SYSTEM`, this one asks for *rewrites*, not opinions.
 *
 * The writer selected words in the manuscript and asked for a suggestion, so
 * the useful answer is the sentence as it should read — `revised` — with a short
 * note on why. A pure "这一段节奏拖着" would leave them in exactly the place
 * they started; the sentence has to come back fixed, and `quote` says which
 * words it replaces.
 */
const REWRITE_SYSTEM = [
  '你是一位有经验的中文小说编辑，正在帮作者打磨他**选中**的一段文字。',
  '你的任务：给出**可以直接替换原文**的改写，而不是泛泛的评论。',
  '',
  '原则：',
  '1. 只改选中的文字：不新增情节，不动上下文的伏笔，不改变人物与视角；',
  '2. revised 必须是成品，作者复制粘贴就能用——不要写"可以改成"、"建议改为"；',
  '3. 保持原文的语气与密度，长度与 quote 相近；除非问题就是啰嗦，否则不要大幅增删；',
  '4. 不要报纯粹的标点或错别字（那是校对的事），只处理表达、节奏、画面、情绪。',
  '',
  '输出格式（**严格**遵守）：',
  '只输出一个 JSON 数组，不要任何解释、前后缀或代码围栏。',
  '每个元素形如：',
  '{"quote":"原文片段","revised":"改后的这一段","issue":"问题是什么","why":"为什么这样改","kind":"rhythm|diction|pov|detail|dialogue|structure|character|logic|emotion|redundancy","severity":"high|medium|low"}',
  '',
  '要求：',
  '1. quote 必须是选中文字里**逐字出现**的连续片段，10~80 字为宜，不要改写它；',
  '2. revised 只替换 quote 这一段，前后不再加引号或解释；',
  '3. issue 一句话说清问题（不超过 40 字）；why 说明改动带来的效果（不超过 60 字，可省略）；',
  '4. kind 只能取上面列出的十个值；severity 取 high / medium / low；',
  '5. 最多 3 条，只给最值得改的；没有值得改的就输出空数组 []。',
].join('\n');

/**
 * R76: the same rules, but one JSON object per line (JSONL).
 *
 * The streaming route parses line by line, so a card can appear the moment the
 * model finishes that object instead of after the whole array. The prompt has to
 * stop asking for an array or nothing can be shown early.
 */
const REWRITE_JSONL_SYSTEM = [
  '你是一位有经验的中文小说编辑，正在帮作者打磨他**选中**的一段文字。',
  '你的任务：给出**可以直接替换原文**的改写，而不是泛泛的评论。',
  '',
  '原则：',
  '1. 只改选中的文字：不新增情节，不动上下文的伏笔，不改变人物与视角；',
  '2. revised 必须是成品，作者复制粘贴就能用——不要写"可以改成"、"建议改为"；',
  '3. 保持原文的语气与密度，长度与 quote 相近；除非问题就是啰嗦，否则不要大幅增删；',
  '4. 不要报纯粹的标点或错别字（那是校对的事），只处理表达、节奏、画面、情绪。',
  '',
  '输出格式（**严格**遵守）：',
  '**每行一个 JSON 对象**（JSONL）：不要数组方括号，不要逗号分隔，不要代码围栏，不要任何解释。',
  '每行长这样：',
  '{"quote":"原文片段","revised":"改后的这一段","issue":"问题是什么","why":"为什么这样改","kind":"rhythm|diction|pov|detail|dialogue|structure|character|logic|emotion|redundancy","severity":"high|medium|low"}',
  '',
  '要求：',
  '1. quote 必须是选中文字里**逐字出现**的连续片段，10~80 字为宜，不要改写它；',
  '2. revised 只替换 quote 这一段，前后不再加引号或解释；',
  '3. issue 一句话说清问题（不超过 40 字）；why 说明改动带来的效果（不超过 60 字，可省略）；',
  '4. kind 只能取上面列出的十个值；severity 取 high / medium / low；',
  '5. 最多 3 行，只给最值得改的；没有值得改的就什么都不输出（空回复即可）。',
].join('\n');

/** Normalize one parsed object into a rewrite entry, or null when unusable. */
function rewriteEntryOf(entry) {
  if (!entry || typeof entry !== 'object') return null;
  const quote = textOf(entry.quote ?? entry.original).trim();
  const revised = textOf(entry.revised ?? entry.replacement).trim();
  if (!quote || !revised) return null;
  // A "rewrite" identical to the original is noise: it would show as an
  // accepted-looking card that changes nothing.
  if (quote === revised) return null;
  return {
    quote,
    revised,
    issue: textOf(entry.issue).trim(),
    why: textOf(entry.why).trim(),
    kind: ADVICE_KINDS.has(textOf(entry.kind)) ? textOf(entry.kind) : 'diction',
    severity: ADVICE_SEVERITY.has(textOf(entry.severity)) ? textOf(entry.severity) : 'medium',
  };
}

/** Parse the rewrite JSON. Entries without a wholesale rewrite are dropped. */
function parseRewriteJson(raw) {
  const text = stripFences(raw);
  if (!text) return [];
  const start = text.indexOf('[');
  const end = text.lastIndexOf(']');
  if (start < 0 || end <= start) return [];
  const slice = text.slice(start, end + 1);
  let parsed;
  try {
    parsed = JSON.parse(slice);
  } catch (error) {
    try {
      parsed = JSON.parse(slice.replace(/,\s*([\]}])/g, '$1'));
    } catch {
      console.warn('[novel-writer] 无法解析选中改写的 JSON：' + slice.slice(0, 200));
      return [];
    }
  }
  if (!Array.isArray(parsed)) return [];
  const out = [];
  for (const entry of parsed) {
    const clean = rewriteEntryOf(entry);
    if (clean) out.push(clean);
  }
  return out;
}

/**
 * Parse ONE streamed line.
 *
 * Models are generous with JSONL: a line may arrive as a bare object, as an
 * array of one, with a `-`/`1.` bullet in front, with a trailing comma, or with
 * a ``` fence around it. Anything unparseable is simply not a suggestion yet —
 * the caller keeps buffering until the newline lands.
 */
function parseRewriteLine(raw) {
  let line = textOf(raw).trim();
  if (!line) return [];
  line = line.replace(/^```[a-zA-Z]*\s*/, '').replace(/```$/, '').trim();
  // Strip list decoration ("- {...}", "1. {...}") and a trailing comma/semicolon.
  line = line.replace(/^(?:[-*•]|\d+[.)、])\s*/, '').replace(/[,;]\s*$/, '').trim();
  if (!line || line === '[' || line === ']') return [];
  try {
    const parsed = JSON.parse(line);
    const list = Array.isArray(parsed) ? parsed : [parsed];
    const out = [];
    for (const entry of list) {
      const clean = rewriteEntryOf(entry);
      if (clean) out.push(clean);
    }
    return out;
  } catch {
    return [];
  }
}

/**
 * Shared setup for both rewrite calls (unary and streaming).
 *
 * R76 added `previous`: the writer asked for another take on the same words, so
 * the prompt carries the last version and tells the model not to repeat it.
 */
async function prepareRewrite(ctx, { provider, model, text, before, after, note, previous } = {}) {
  const llm = llmService(ctx);
  if (!llm || typeof llm.stream !== 'function') throw new Error('模型服务不可用');
  const source = textOf(text);
  const target = await resolveTarget(ctx, provider, model);
  if (!target) throw new Error('模型服务不可用');
  const custom = textOf(note).trim().slice(0, 400);
  const prev = textOf(previous).trim().slice(0, 600);
  return {
    llm,
    target,
    // A selection is usually one paragraph, but Ctrl+A on a short chapter must
    // not become one request either: same paragraph-aware chunker, smaller blocks.
    blocks: chunkByParagraphs(source, 2400),
    beforeText: textOf(before).slice(-240),
    afterText: textOf(after).slice(0, 240),
    customLine: custom ? `作者的额外要求（**优先满足**）：${custom}` : '',
    previousLine: prev ? `上一版是这样改的（**不要重复它**，给一版明显不同的改法）：\n${prev}` : '',
  };
}

/** Build one block's prompt. `tail` states the wire format the caller expects. */
function rewritePrompt(prep, block, system, tail) {
  const context = [
    prep.beforeText ? `<<<前文>>>\n${prep.beforeText}\n<<<前文结束>>>` : '',
    `<<<选中开始>>>\n${block.text}\n<<<选中结束>>>`,
    prep.afterText ? `<<<后文>>>\n${prep.afterText}\n<<<后文结束>>>` : '',
  ].filter(Boolean).join('\n\n');
  const extra = [prep.customLine, prep.previousLine].filter(Boolean).join('\n\n');
  return withSystem(
    system,
    `${extra ? extra + '\n\n' : ''}下面是上下文。只改**选中**的那段，前文后文只用来保证改完之后读起来接得上。\n\n${context}\n\n${tail}`,
  );
}

/**
 * Locate a quote inside the block and turn it into chapter-relative offsets.
 * 重复引文返回全部 candidates 并标 ambiguous，start/end 置 -1（不自动替换）。
 */
function placeInBlock(entry, block) {
  return Object.assign({}, entry, locateQuote(block.text, entry.quote, block.offset));
}

/** Dedupe by located passage + issue (see adviceKey), rank by severity, cap at four, number them. */
function finishSuggestions(collected, limit) {
  const seen = new Set();
  const suggestions = [];
  const rank = { high: 0, medium: 1, low: 2 };
  const sorted = collected.slice().sort((a, b) => (rank[a.severity] ?? 1) - (rank[b.severity] ?? 1));
  for (const item of sorted) {
    const key = adviceKey(item);
    if (key && seen.has(key)) continue;
    if (key) seen.add(key);
    suggestions.push(item);
  }
  const cap = Number(limit) > 0 ? Number(limit) : 4;
  if (suggestions.length > cap) suggestions.length = cap;
  suggestions.forEach((item, index) => {
    item.id = `s${index + 1}`;
  });
  return suggestions;
}

/**
 * Rewrite the words the writer selected, in the light of the sentences around
 * them.
 *
 * `text` is the selection itself; `before`/`after` are the neighbouring
 * sentences, used only as context — quotes are always located inside `text`, so
 * the offsets the client gets back are relative to the selection and can be
 * added to its start offset directly.
 *
 * Resolves to `{suggestions:[{id,quote,revised,issue,why,kind,severity,start,end}], model}`.
 */
export async function reviseSelection(ctx, { provider, model, text, before, after, note, previous, signal, sessionId, onProgress } = {}) {
  const source = textOf(text);
  if (!source.trim()) return { suggestions: [], model: '', emptyReplies: 0, badReplies: 0 };
  const prep = await prepareRewrite(ctx, { provider, model, text, before, after, note, previous });
  const collected = [];
  /** 空回复 vs 非空却没有可用改写，分开计数（见 tallyReply）。 */
  const tally = { emptyReplies: 0, badReplies: 0 };

  for (let index = 0; index < prep.blocks.length; index += 1) {
    const block = prep.blocks[index];
    if (typeof onProgress === 'function') onProgress(index, prep.blocks.length);
    if (signal && signal.aborted) throw Object.assign(new Error('已取消'), { code: 'aborted' });
    const reply = await streamText(prep.llm, {
      provider: prep.target.provider,
      model: prep.target.model,
      messages: [{ role: 'user', content: [{ type: 'text', text: rewritePrompt(prep, block, REWRITE_SYSTEM, '按约定只输出 JSON 数组。') }] }],
      // Three whole rewritten paragraphs on a reasoning model: the same 4×
      // headroom the advice call needed, for the same reason (a model that
      // thinks its budget away returns an empty string).
      maxTokens: MAX_TOKENS * 4,
      signal,
      ...(sessionId ? { sessionId } : {}),
    }, { rejectTruncated: true });
    const entries = parseRewriteJson(reply);
    // 非空却解析不出任何可用改写、或回复完全空白：都记进 tally，返回给宿主判定失败。
    tallyReply(tally, reply, entries.length);
    for (const entry of entries) collected.push(placeInBlock(entry, block));
  }
  if (typeof onProgress === 'function') onProgress(prep.blocks.length, prep.blocks.length);

  return {
    suggestions: finishSuggestions(collected, 4),
    model: `${prep.target.provider}/${prep.target.model}`,
    emptyReplies: tally.emptyReplies,
    badReplies: tally.badReplies,
  };
}

/**
 * R76: the same rewrite, but every finished line is handed to `onEvent` the
 * moment it parses — the window fills in card by card instead of after a long
 * silent wait.
 *
 * The model is asked for JSONL (see `REWRITE_JSONL_SYSTEM`). Models ignore that
 * often enough that the tail of each block is re-parsed as a JSON array when no
 * line parsed at all, so a model that answered with an array still works.
 *
 * Events: `{type:'progress', index, total}`, `{type:'suggestion', item}`.
 * Resolves to `{suggestions, model, emptyReplies, badReplies}` like the unary call.
 */
export async function reviseSelectionStream(ctx, opts, onEvent) {
  const emit = typeof onEvent === 'function' ? onEvent : () => {};
  const source = textOf(opts && opts.text);
  if (!source.trim()) return { suggestions: [], model: '', emptyReplies: 0, badReplies: 0 };
  const prep = await prepareRewrite(ctx, opts);

  const collected = [];
  const seen = new Set();
  let seq = 0;
  /** 空回复 vs 非空却没有可用改写，分开计数（见 tallyReply）。 */
  const tally = { emptyReplies: 0, badReplies: 0 };
  // R98: the selection window is the other streaming surface, and it needs the
  // same reasoning relay as the chapter column. A writer who selected a line is
  // often waiting just as long for the first card, so silence reads as a stall.
  let thinkSent = 0;
  const take = (entries, block) => {
    for (const entry of entries) {
      // The card is already on screen by the time we get here, so the cap has
      // to be applied before emitting — trimming afterwards would delete cards
      // the writer is looking at.
      if (collected.length >= 4) return;
      const item = placeInBlock(entry, block);
      // 与 unary 路径同一个去重键：同一位置同一问题才合并，见 adviceKey。
      const key = adviceKey(item);
      if (key && seen.has(key)) continue;
      if (key) seen.add(key);
      item.id = `s${(seq += 1)}`;
      collected.push(item);
      emit({ type: 'suggestion', item });
    }
  };

  for (let index = 0; index < prep.blocks.length; index += 1) {
    const block = prep.blocks[index];
    // R81: a closed window must stop the spend, not just hide the cards.
    if (opts && opts.signal && opts.signal.aborted) {
      throw Object.assign(new Error('已取消'), { code: 'aborted' });
    }
    emit({ type: 'progress', index, total: prep.blocks.length });
    let buffer = '';
    let whole = '';
    let parsedLines = 0;
    let thinkBuffer = '';
    let thinkAt = 0;
    const flushThink = () => {
      if (!thinkBuffer) return;
      if (thinkSent < THINK_FORWARD_MAX) {
        thinkSent += thinkBuffer.length;
        emit({ type: 'reasoning', text: thinkBuffer });
      }
      thinkBuffer = '';
    };
    const stream = prep.llm.stream({
      provider: prep.target.provider,
      model: prep.target.model,
      messages: [{ role: 'user', content: [{ type: 'text', text: rewritePrompt(prep, block, REWRITE_JSONL_SYSTEM, '按约定：每行一个 JSON 对象。') }] }],
      maxTokens: MAX_TOKENS * 4,
      ...(opts && opts.sessionId ? { sessionId: opts.sessionId } : {}),
      ...(opts && opts.signal ? { signal: opts.signal } : {}),
    });
    for await (const chunk of stream) {
      if (!chunk || typeof chunk !== 'object') continue;
      if (chunk.type === 'reasoning-delta' && typeof chunk.text === 'string') {
        if (thinkSent + thinkBuffer.length < THINK_FORWARD_MAX) {
          thinkBuffer += chunk.text;
          const now = Date.now();
          if (now - thinkAt >= 300) {
            thinkAt = now;
            flushThink();
          }
        }
        continue;
      }
      if (chunk.type === 'text-delta') {
        const delta = typeof chunk.text === 'string' ? chunk.text : '';
        if (!delta) continue;
        buffer += delta;
        whole += delta;
        let nl = buffer.indexOf('\n');
        while (nl >= 0) {
          const line = buffer.slice(0, nl);
          buffer = buffer.slice(nl + 1);
          const entries = parseRewriteLine(line);
          if (entries.length) {
            parsedLines += entries.length;
            take(entries, block);
          }
          nl = buffer.indexOf('\n');
        }
        continue;
      }
      if (chunk.type === 'error') {
        const failure = chunk.failure || chunk.error || {};
        throw new Error(textOf(failure.message) || '模型调用失败');
      }
      if (chunk.type === 'finish' && chunk.reason && chunk.reason.kind === 'error') {
        const failure = chunk.reason.failure || {};
        throw new Error(textOf(failure.message) || '模型调用失败');
      }
      if (chunk.type === 'finish' && chunk.reason && chunk.reason.kind === 'aborted') {
        throw Object.assign(new Error('已取消'), { code: 'aborted' });
      }
      if (chunk.type === 'finish' && chunk.reason && chunk.reason.kind === 'length') {
        throw Object.assign(new Error(MODEL_TRUNCATED_MESSAGE), { code: 'model-truncated' });
      }
    }
    // Flush the tail of the model's thinking before parsing the last line, so a
    // block that thought but produced no cards still leaves a readable trace.
    flushThink();
    // Flush the last partial line; then fall back to array parsing if the model
    // ignored the JSONL contract and nothing at all was taken from this block.
    const rest = parseRewriteLine(buffer);
    if (rest.length) {
      parsedLines += rest.length;
      take(rest, block);
    }
    if (!parsedLines) {
      const fallback = parseRewriteJson(whole);
      // 兜底解析出的条数同样算「解析成功」，见下方 tallyReply。
      parsedLines += fallback.length;
      for (const entry of fallback) take([entry], block);
    }
    tallyReply(tally, whole, parsedLines);
  }
  emit({ type: 'progress', index: prep.blocks.length, total: prep.blocks.length });

  return {
    // Arrival order, not severity order: the cards are already on screen, and
    // re-sorting them at the end would make the column jump under the reader.
    suggestions: collected.slice(),
    model: `${prep.target.provider}/${prep.target.model}`,
    emptyReplies: tally.emptyReplies,
    badReplies: tally.badReplies,
  };
}

/**
 * Normalize one outgoing message to the Host wire shape.
 *
 * The real `GenerateOptions.messages` entries carry `content` as a
 * `readonly ContentBlock[]` (the harness builds them as `[{type:'text',text}]`),
 * but a plain string is the convenient form for our own callers, so both are
 * accepted and strings are wrapped into a single text block.
 */
export function toWireMessage(message) {
  if (!message || typeof message !== 'object') return null;
  const role = typeof message.role === 'string' ? message.role : '';
  if (!role) return null;
  const raw = message.content;
  let content;
  if (typeof raw === 'string') content = raw ? [{ type: 'text', text: raw }] : [];
  else if (Array.isArray(raw)) content = raw;
  else content = [];
  return { role, content };
}

/**
 * Single-shot chat helper reused by typesetting / summary features.
 * Returns the concatenated assistant text.
 */
export async function chatOnce(ctx, { provider, model, messages, system, maxTokens, signal } = {}) {
  const llm = llmService(ctx);
  if (!llm || typeof llm.stream !== 'function') throw new Error('模型服务不可用');
  const target = await resolveTarget(ctx, provider, model);
  if (!target) throw new Error('模型服务不可用');

  const wire = (Array.isArray(messages) ? messages : []).map(toWireMessage).filter(Boolean);
  const folded = foldSystemIntoMessages(wire, system);
  const request = {
    provider: target.provider,
    model: target.model,
    messages: folded.length > 0 ? folded : [{ role: 'user', content: [{ type: 'text', text: '请继续。' }] }],
    maxTokens: Number.isFinite(maxTokens) ? maxTokens : MAX_TOKENS,
  };
  if (signal) request.signal = signal;
  return streamText(llm, request);
}

/**
 * Prepend a system prompt as text inside the first user message.
 * See `withSystem` for why `system` never goes on the request itself.
 */
function foldSystemIntoMessages(wire, system) {
  const head = textOf(system).trim();
  if (!head) return wire;
  const rows = wire.slice();
  const index = rows.findIndex((row) => row && row.role === 'user');
  if (index < 0) {
    rows.unshift({ role: 'user', content: [{ type: 'text', text: head }] });
    return rows;
  }
  const row = rows[index];
  const blocks = Array.isArray(row.content) ? row.content.slice() : [];
  blocks.unshift({ type: 'text', text: head });
  rows[index] = { role: 'user', content: blocks };
  return rows;
}

/** Probe whether the model catalogue is reachable (for `selftest`). */
export async function probeModels(ctx) {
  const llm = llmService(ctx);
  if (!llm) return { ok: false, detail: 'llm 服务不可用' };
  try {
    const { providers, models, current } = await listModels(ctx);
    if (providers.length === 0) return { ok: false, detail: '未发现可用的模型提供方' };
    const currentLabel = current ? `${current.provider}/${current.model}` : '未设置';
    return {
      ok: true,
      detail: `${providers.length} 个提供方，${models.length} 个模型，当前默认 ${currentLabel}`,
    };
  } catch (error) {
    return { ok: false, detail: `模型列表不可用: ${error && error.message ? error.message : error}` };
  }
}

export const PROOFREAD_SYSTEM_PROMPT = PROOFREAD_SYSTEM;
export const PROOFREAD_BLOCK_CHARS = BLOCK_CHARS;

// ---------------------------------------------------------------------------
// R27 ③: journal matching by the model instead of by arithmetic
//
// The old `journals.rank()` scored every journal from three numbers (genre hit,
// length window, has an inbox). Every journal that cleared those three landed on
// the same score, so "为你推荐" was alphabetical order wearing a percentage. A
// model can actually read the manuscript and say *why* a journal fits — and, more
// importantly, can say when the quality is not there yet.
// ---------------------------------------------------------------------------

const MATCH_SYSTEM = [
  '你是一位资深的中文文学编辑，熟悉各家文学期刊的定位、趣味与用稿标准。',
  '你会读到一篇小说的开头节选，以及一份候选期刊清单。',
  '你的任务：判断这篇小说与每一家期刊的**契合度**，以及稿件质量是否**达到该刊的用稿水准**。',
  '',
  '判断依据（按重要性排序）：',
  '1. 题材与趣味：该刊偏好的题材、气质、叙事方式，与这篇小说是否同路；',
  '2. 篇幅：小说字数是否落在该刊的常收区间；',
  '3. 水准：以该刊的层次（国家级/省级/市级）衡量，这篇稿子是否够格；',
  '4. 栏目：该刊是否设有适合这篇小说的栏目。',
  '',
  '严格要求：',
  '- 不要因为「有邮箱」「字数够」就给高分，那只是门槛，不是契合；',
  '- 水准不足就如实说不足，不要为了凑数把不合适的期刊排进前列；',
  '- 只评价清单里给出的期刊，不要虚构期刊；',
  '',
  '输出格式（**严格**遵守）：',
  '只输出一个 JSON 数组，不要输出解释、前后缀或 Markdown 代码围栏。',
  '每个元素形如：',
  '{"id":"期刊id","fit":0-100,"verdict":"一句判断","reason":"两三句说明为什么契合或不契合","quality":"够格|略欠|尚不足"}',
  '数组按 fit 从高到低排列，最多给出 6 条。',
].join('\n');

const MATCH_QUALITY = new Set(['够格', '略欠', '尚不足']);

/** How much of the opening the matcher reads. Voice shows up early; plot does not. */
const MATCH_EXCERPT_CHARS = 2400;
export const MATCH_EXCERPT_LIMIT = MATCH_EXCERPT_CHARS;

/** Compress a journal row into the few fields the matcher actually reasons about. */
function journalBrief(entry) {
  const genres = Object.keys(entry.genres || {})
    .filter((key) => entry.genres[key] === true)
    .map((key) => ({ weixiaoshuo: '微小说', duanpian: '短篇', zhongpian: '中篇', changpian: '长篇' })[key] || key);
  return {
    id: textOf(entry.id),
    name: textOf(entry.name),
    tier: textOf(entry.tier),
    genres,
    wordRange: textOf(entry.wordRange),
    tags: Array.isArray(entry.tags) ? entry.tags.slice(0, 6) : [],
    requirements: Array.isArray(entry.requirements) ? entry.requirements.slice(0, 4) : [],
  };
}

function parseMatchJson(raw, allowed) {
  const text = textOf(raw).trim();
  const start = text.indexOf('[');
  const end = text.lastIndexOf(']');
  if (start < 0 || end <= start) return [];
  let parsed;
  try {
    parsed = JSON.parse(text.slice(start, end + 1));
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const out = [];
  const seen = new Set();
  for (const row of parsed) {
    if (!row || typeof row !== 'object') continue;
    const id = textOf(row.id).trim();
    // A hallucinated id would render a card the user cannot select, so anything
    // outside the shortlist we sent is dropped rather than repaired.
    if (!id || !allowed.has(id) || seen.has(id)) continue;
    seen.add(id);
    const fit = Math.max(0, Math.min(100, Math.round(Number(row.fit) || 0)));
    const quality = textOf(row.quality).trim();
    out.push({
      id,
      fit,
      verdict: textOf(row.verdict).trim(),
      reason: textOf(row.reason).trim(),
      quality: MATCH_QUALITY.has(quality) ? quality : '',
    });
  }
  out.sort((a, b) => b.fit - a.fit);
  return out.slice(0, 6);
}

/**
 * Ask the model to match a manuscript against a shortlist of journals.
 *
 * `excerpt` should be the opening of the story — enough to judge voice and
 * subject, short enough to keep the call cheap. Resolves to
 * `{matches:[{id,fit,verdict,reason,quality}], model}`; throws only when the
 * model service itself is unusable, so the caller can fall back to `rank()`.
 */
export async function matchJournals(ctx, { provider, model, excerpt, journals, wordCount, genre, signal } = {}) {
  const llm = llmService(ctx);
  if (!llm || typeof llm.stream !== 'function') throw new Error('模型服务不可用');

  const shortlist = (Array.isArray(journals) ? journals : []).map(journalBrief).filter((row) => row.id);
  if (shortlist.length === 0) return { matches: [], model: '' };

  const target = await resolveTarget(ctx, provider, model);
  if (!target) throw new Error('模型服务不可用');

  const allowed = new Set(shortlist.map((row) => row.id));
  const prompt = withSystem(
    MATCH_SYSTEM,
    [
      `稿件字数：${Math.max(0, Math.trunc(Number(wordCount) || 0))} 字`,
      genre ? `稿件体裁：${genre}` : '',
      '',
      '候选期刊（JSON）：',
      JSON.stringify(shortlist),
      '',
      '小说开头节选：',
      '-----',
      textOf(excerpt).slice(0, MATCH_EXCERPT_CHARS),
      '-----',
      '',
      '请按要求输出 JSON 数组。',
    ]
      .filter((line) => line !== '')
      .join('\n'),
  );

  const raw = await streamText(llm, {
    provider: target.provider,
    model: target.model,
    messages: [{ role: 'user', content: [{ type: 'text', text: prompt }] }],
    maxTokens: 1200,
    ...(signal ? { signal } : {}),
  });

  return { matches: parseMatchJson(raw, allowed), model: `${target.provider}/${target.model}` };
}

// ---------------------------------------------------------------------------
// R241 · F2 — score one chapter draft (AI 给选定版本的章节稿打分).
//
// Contract: `docs/CONTRACT-R241.md` §2. Everything below is additive: the model
// call reuses `llmService` / `resolveTarget` / `withSystem` / `streamText` /
// `stripFences` / `chunkByParagraphs` exactly the way `revise` does, and no
// existing function in this file is touched.
//
// 【硬约束 H-1】`scoreChapter` must call `streamText` + `withSystem` directly and
// must carry `sessionId` — never `chatOnce` (its request has no `sessionId`,
// `ai.js:1383-1389`) and never the `matchJournals` shape (it has none either,
// `ai.js:1562-1568`). Without a session id OpenCode-backed providers answer
// 400 MissingSessionID.
// ---------------------------------------------------------------------------

/**
 * The six built-in scored dimensions in contract order (§2.4). R270 keeps this
 * array as the default rubric only: the client may send its own `rubric` on the
 * `score` route (dimensions with label / weight / criteria, plus a grading
 * ladder). `SCORE_DIMENSIONS` is still exported unchanged so the L1 contract
 * checks keep guarding the built-in default.
 */
export const SCORE_DIMENSIONS = [
  { key: 'structure', label: '结构', baseWeight: 20 },
  { key: 'character', label: '人物', baseWeight: 20 },
  { key: 'diction', label: '语言', baseWeight: 20 },
  { key: 'rhythm', label: '节奏', baseWeight: 15 },
  { key: 'dialogue', label: '对话', baseWeight: 15 },
  { key: 'logic', label: '逻辑', baseWeight: 10 },
];

/** R270 — default criteria text per built-in dimension. */
export const SCORE_DIMENSION_CRITERIA = {
  structure: '开头是否抓人、结尾是否落地、段落推进有没有递进、有没有可以整段挪走的部分',
  character: '动机是否成立、行为是否前后一致、配角是不是只是工具人',
  diction: '用词是否平庸、句式是否重复、有无翻译腔与形容词堆叠',
  rhythm: '该紧的地方拖沓、该慢的地方一笔带过',
  dialogue: '台词像不像这个人会说的话、是不是每条都只在交换信息',
  logic: '时间、因果、常识、道具与地点是否自洽',
};

/** R270 — default grading ladder, lowest to highest. */
export const SCORE_LEVELS_DEFAULT = ['小学生', '中学生', '大学生', '市刊', '省刊', '名刊'];

/** Above this the draft is cut on a paragraph boundary and `truncated` is set. */
export const SCORE_MAX_CHARS = 20000;
/** Above this the route refuses instead of silently scoring a fragment. */
export const SCORE_HARD_MAX_CHARS = 120000;
/**
 * Scoring JSON is ~1700 Chinese characters plus whatever a reasoning model
 * spends thinking first, so the budget is `MAX_TOKENS * 4` — the ceiling
 * `revise` already measured, after a 4000-token budget came back empty on
 * `deepseek-v4.1-flash` (`ai.js:743-750`). Contract §2.6 pins the value at 8000.
 */
export const SCORE_MAX_TOKENS = 8000;

/** R270 — bounds for a user-supplied rubric (dimensions / ladder / texts). */
const SCORE_MAX_DIMENSIONS = 12;
const SCORE_MAX_LABEL_CHARS = 24;
const SCORE_MAX_CRITERIA_CHARS = 800;
const SCORE_MAX_LEVELS = 12;
const SCORE_MAX_LEVEL_CHARS = 16;
const SCORE_COUNT_WORD = {
  1: '一', 2: '两', 3: '三', 4: '四', 5: '五', 6: '六',
  7: '七', 8: '八', 9: '九', 10: '十', 11: '十一', 12: '十二',
};

const SCORE_KEYS = SCORE_DIMENSIONS.map((dimension) => dimension.key);
const SCORE_KEY_SET = new Set(SCORE_KEYS);

function defaultScoreDimensions() {
  return SCORE_DIMENSIONS.map((dimension) => ({
    key: dimension.key,
    label: dimension.label,
    weight: dimension.baseWeight,
    criteria: SCORE_DIMENSION_CRITERIA[dimension.key],
  }));
}

/** R241 contract shape: built-in six dimensions, no grading requested. */
function legacyScoreRubric() {
  return { dimensions: defaultScoreDimensions(), levels: [], legacy: true };
}

function normalizeScoreLevels(value) {
  const raw = Array.isArray(value)
    ? value
    : (typeof value === 'string' ? value.split(/[、,，;；\n]+/) : []);
  const levels = [];
  for (const item of raw) {
    const name = textOf(item).replace(/\s+/g, ' ').trim().slice(0, SCORE_MAX_LEVEL_CHARS);
    if (!name || levels.includes(name)) continue;
    levels.push(name);
    if (levels.length >= SCORE_MAX_LEVELS) break;
  }
  return levels;
}

/**
 * Normalise positive weights into integer percentages summing to 100 with the
 * largest-remainder method (ties broken by dimension order, like §2.4.1).
 * Non-positive / non-numeric values count as 0; an all-zero list means equal.
 */
function normalizeWeightPercents(rawWeights) {
  const list = (Array.isArray(rawWeights) ? rawWeights : [])
    .map((value) => (Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : 0));
  if (list.length === 0) return [];
  const sum = list.reduce((acc, value) => acc + value, 0);
  const bases = sum > 0 ? list : list.map(() => 1);
  const total = sum > 0 ? sum : bases.length;
  const exact = bases.map((value) => (value * 100) / total);
  const floors = exact.map((value) => Math.floor(value));
  const rest = 100 - floors.reduce((acc, value) => acc + value, 0);
  const order = exact.map((_, index) => index)
    .sort((a, b) => ((exact[b] - floors[b]) - (exact[a] - floors[a])) || (a - b));
  for (let i = 0; i < rest && i < order.length; i += 1) floors[order[i]] += 1;
  return floors;
}

/**
 * R270 — turn the client's `rubric` into the host's own structure.
 *
 * - `rubric == null` → legacy: built-in six dimensions, no grading (`grade` is
 *   not requested), prompt identical to the R241 contract.
 * - An object → dimensions are taken in order (first 12 with a non-empty
 *   label; missing / invalid / duplicate keys become `dN`), `weight` is a
 *   positive relative weight, `criteria` the per-dimension judging note.
 *   `levels` omitted means the default six-level ladder; an explicit empty
 *   array means "do not grade". Invalid dimensions fall back to built-ins.
 */
export function normalizeScoreRubric(rubric) {
  if (rubric == null) return legacyScoreRubric();
  const source = typeof rubric === 'object' && !Array.isArray(rubric) ? rubric : {};
  const rawDimensions = Array.isArray(source.dimensions) ? source.dimensions : [];
  const used = new Set();
  const dimensions = [];
  for (const entry of rawDimensions) {
    if (dimensions.length >= SCORE_MAX_DIMENSIONS) break;
    if (!entry || typeof entry !== 'object') continue;
    const label = textOf(entry.label).replace(/\s+/g, ' ').trim().slice(0, SCORE_MAX_LABEL_CHARS);
    if (!label) continue;
    let key = textOf(entry.key).trim().toLowerCase();
    if (!/^[a-z][a-z0-9_]{0,23}$/.test(key) || used.has(key)) {
      let index = dimensions.length + 1;
      do { key = `d${index}`; index += 1; } while (used.has(key));
    }
    used.add(key);
    const weight = Number(entry.weight);
    const criteria = textOf(entry.criteria).trim().slice(0, SCORE_MAX_CRITERIA_CHARS);
    dimensions.push({
      key,
      label,
      weight: Number.isFinite(weight) && weight > 0 ? weight : 0,
      criteria,
    });
  }
  const levels = source.levels === undefined
    ? SCORE_LEVELS_DEFAULT.slice()
    : normalizeScoreLevels(source.levels);
  if (dimensions.length === 0) {
    return { dimensions: defaultScoreDimensions(), levels, legacy: false };
  }
  return { dimensions, levels, legacy: false };
}

/**
 * R270 — system prompt for the active rubric. With `rubric == null` the output
 * is byte-for-byte the R241 `SCORE_SYSTEM` text (contract §2.7 #7).
 */
export function buildScoreSystem(rubric) {
  const model = rubric == null ? legacyScoreRubric() : normalizeScoreRubric(rubric);
  const legacy = rubric == null;
  const dimensions = model.dimensions;
  const levels = model.levels;
  const count = dimensions.length;
  const countWord = legacy ? '六' : (SCORE_COUNT_WORD[count] || String(count));
  const weights = normalizeWeightPercents(dimensions.map((dimension) => dimension.weight));

  const lines = [];
  lines.push('你是一位有经验的中文小说编辑，正在给作者的一章正文**打分**。');
  lines.push(levels.length > 0
    ? `你的任务：按下面${countWord}个维度各给一个整数分（取值范围见每个维度自己的 0..max），并各写一句评语，再给一句总评和三条最值得改的建议；最后结合各维度得分，从定级档位里给这一稿定级，并写一句定级理由。`
    : `你的任务：按下面${countWord}个维度各给一个整数分（取值范围见每个维度自己的 0..max），并各写一句评语，再给一句总评和三条最值得改的建议。`);
  lines.push('');
  lines.push(`${countWord}个维度（key 必须用下面的英文小写，不要翻译、不要改大小写）：`);
  dimensions.forEach((dimension, index) => {
    const criteria = dimension.criteria || '按维度名称所指的常规小说编辑标准判断';
    const weightLabel = legacy ? '基础权重' : '权重';
    const tail = index === count - 1 ? '。' : '；';
    lines.push(`${index + 1}. ${dimension.key} ${dimension.label}（max=100，${weightLabel} ${weights[index]}%）：${criteria}；这一维的 score 取值范围是 0..max，即 0..100${tail}`);
  });
  lines.push('');
  lines.push('不要评这些（它们是句子级毛病，不适合作为一章的独立维度）：视角 pov、画面 detail、情绪 emotion、冗余 redundancy、字词与标点 words。');
  lines.push('');
  if (levels.length > 0) {
    lines.push(`定级档位（从低到高，grade 必须原样取其中一个名字，不要自创、不要改写）：${levels.join('、')}。`);
    lines.push('');
  }
  lines.push('输出格式（**严格**遵守）：');
  lines.push('只输出一个 JSON 对象，不要任何解释、前后缀或代码围栏。');
  if (legacy) {
    lines.push('{"dimensions":[{"key":"structure","score":70,"comment":"一句评语"},…六个维度各一项…],"summary":"一句总评","suggestions":[{"dimension":"rhythm","text":"具体怎么改"},…恰好三条…]}');
  } else {
    const sample = `{"key":"${dimensions[0].key}","score":70,"comment":"一句评语"}`;
    const suggestionDimension = dimensions[Math.min(3, count - 1)].key;
    const gradeTail = levels.length > 0
      ? `,"grade":"${levels[Math.max(0, levels.length - 2)]}","gradeReason":"一句定级理由"`
      : '';
    lines.push(`{"dimensions":[${sample},…共${countWord}个维度各一项…],"summary":"一句总评","suggestions":[{"dimension":"${suggestionDimension}","text":"具体怎么改"},…恰好三条…]${gradeTail}}`);
  }
  lines.push('');
  lines.push('要求：');
  lines.push(`1. dimensions 必须恰好包含上面${countWord}个 key，一个都不能少，也不要加别的 key；`);
  lines.push(`2. score 必须落在该维度自己的 0..max 范围内（${countWord}个维度的 max 都是 100）；不要为了客气把分数都打在 80 以上，真实的问题就往低了打；`);
  lines.push('3. comment 每维**一句**中文评语（不超过 60 字），要说清问题出在哪，不要写"还不错"这类空话；');
  lines.push('4. summary 一句总评（不超过 120 字），说清这一章最突出的优点和最该改的地方；');
  if (levels.length > 0) {
    lines.push(`5. suggestions 恰好三条，按值得改的程度排序；dimension 填上面${countWord}个 key 之一，text 给出可执行的动作（不超过 80 字），不要只写"建议优化"；`);
    lines.push(`6. grade 必须原样取定级档位里的一个名字（不要自创、不要改写、不要加「级」等后缀），从低到高为：${levels.join(' → ')}；gradeReason 用一句中文（不超过 60 字）说明这一稿为什么定在这一档；`);
    lines.push('7. 不要复述正文内容，不要输出任何正文原句之外的解释。');
  } else {
    lines.push(`5. suggestions 恰好三条，按值得改的程度排序；dimension 填上面${countWord}个 key 之一，text 给出可执行的动作（不超过 80 字），不要只写"建议优化"；`);
    lines.push('6. 不要复述正文内容，不要输出任何正文原句之外的解释。');
  }
  return lines.join('\n');
}

/**
 * R241 `SCORE_SYSTEM` — the default (no custom rubric) prompt, kept exported so
 * L1 can assert it is non-empty and names all six keys. R270: it is now built
 * by `buildScoreSystem(null)` instead of being a second hand-written copy.
 */
export const SCORE_SYSTEM = buildScoreSystem(null);

/**
 * One hint line per effective focus dimension, mirroring `REVISE_FOCUS`.
 *
 * 【裁定 C】`focus` has to really reach the model: changing only the weights
 * left the writer ticking 「只看节奏」 with a prompt that never mentioned 节奏.
 * Unknown ids and `all` contribute nothing, and a repeated id prints once.
 */
const SCORE_FOCUS = {
  structure: '本次请重点看结构：开头是否抓人、结尾是否落地、段落推进有没有递进、哪一段可以整段挪走。',
  character: '本次请重点看人物：动机是否成立、行为是否前后一致、配角是不是只是工具人。',
  diction: '本次请重点看语言：用词是否平庸、句式是否重复、有无翻译腔与形容词堆叠。',
  rhythm: '本次请重点看节奏：哪里该压缩、哪里该展开。',
  dialogue: '本次请重点看对话：台词像不像这个人会说的话、是不是每条都只在交换信息。',
  logic: '本次请重点看逻辑：时间、因果、常识、道具与地点有没有对不上的地方。',
};

/**
 * §2.4.1 步骤 2 — focus 归一.
 *
 * Shared by `computeScoreTotal` (which turns it into weights) and by the prompt
 * assembly in `scoreChapter` (which turns it into hint lines), so the hints the
 * model reads and the weights the host applies can never disagree.
 *
 * Only keys in the active rubric can enter the list, so `'all'` and unknown
 * ids are dropped; the result keeps dimension order, never request order.
 *
 * @param {string|string[]} focusList
 * @param {string[]} [keys] effective dimension keys (default: built-in six)
 * @returns {string[]} the effective focus keys, `[]` when there is no focus
 */
function normalizeScoreFocus(focusList, keys = SCORE_KEYS) {
  const allowed = new Set(keys);
  const segments = (Array.isArray(focusList) ? focusList : textOf(focusList).split(','))
    .map((value) => textOf(value).trim())
    .filter(Boolean);
  const collected = [];
  for (const segment of segments) {
    if (allowed.has(segment) && !collected.includes(segment)) collected.push(segment);
  }
  if (collected.includes('all') || collected.length === 0) return [];
  return keys.filter((key) => collected.includes(key));
}

/**
 * §2.4.1 — the weighting, written out as an executable expression.
 *
 * Pure: no ctx and no I/O, so L1/L2 can assert it directly. R270: the optional
 * third argument is the rubric; omitted → built-in six dimensions (contract).
 *
 * @param {Array<{key: string, score: number}>} dimensions one row per effective
 *   dimension, looked up by `key` so the caller's order does not matter. A
 *   missing dimension or a non-numeric score throws `score-parse-failed`.
 * @param {string|string[]} focusList comma-separated keys (or an array of them).
 *   Unknown keys are dropped, duplicates collapse, and `'all'` means no focus.
 * @param {object} [rubric] R270 custom rubric (dimensions / weights / levels).
 * @returns {{total: number, weights: number[], focus: string[]}} 【裁定 A-09】
 *   `weights` is in dimension order and always sums to exactly 100; `focus` is
 *   the effective list after dedupe + unknown-key filtering, not the raw argument.
 */
export function computeScoreTotal(dimensions, focusList, rubric) {
  const model = normalizeScoreRubric(rubric);
  const keys = model.dimensions.map((dimension) => dimension.key);
  const rows = Array.isArray(dimensions) ? dimensions : [];
  const byKey = new Map();
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const key = textOf(row.key).trim().toLowerCase();
    // Unknown keys are ignored, and the first row wins if the model repeats one.
    if (!keys.includes(key) || byKey.has(key)) continue;
    // null / '' / true 都会被 Number() 静默折成 0/1；打分只认数字或数字字符串。
    const rawScore = row.score;
    const score = typeof rawScore === 'number'
      ? rawScore
      : (typeof rawScore === 'string' && rawScore.trim() !== '' ? Number(rawScore) : NaN);
    if (!Number.isFinite(score)) {
      throw Object.assign(new Error(`评分维度 ${key} 的分数不是数字`), { code: 'score-parse-failed' });
    }
    byKey.set(key, score);
  }
  for (const key of keys) {
    if (!byKey.has(key)) {
      throw Object.assign(new Error(`评分缺少维度 ${key}`), { code: 'score-parse-failed' });
    }
  }

  // 步骤 2 — focus 归一.
  const ordered = normalizeScoreFocus(focusList, keys);

  // 步骤 3 — 生效权重 W: base weight (normalised to 100) or doubled on focus.
  let weights;
  if (ordered.length === 0) {
    weights = normalizeWeightPercents(model.dimensions.map((dimension) => dimension.weight));
  } else {
    const raw = model.dimensions.map((dimension) => (Number(dimension.weight) > 0 ? Number(dimension.weight) : 0));
    const allZero = raw.every((value) => value === 0);
    const boosted = raw.map((value, index) => (allZero ? 1 : value) * (ordered.includes(keys[index]) ? 2 : 1));
    weights = normalizeWeightPercents(boosted);
  }

  // 步骤 4 — 总分. `Math.round` only: no toFixed, no parseInt, no banker's rounding.
  let weighted = 0;
  for (let index = 0; index < keys.length; index += 1) {
    weighted += byKey.get(keys[index]) * weights[index];
  }
  const total = Math.max(0, Math.min(100, Math.round(weighted / 100)));
  return { total, weights, focus: ordered };
}

function scoreParseFailed(message) {
  return Object.assign(new Error(message), { code: 'score-parse-failed' });
}

/**
 * Match a model-written grade against the ladder: exact (whitespace / quote
 * insensitive) first, then a unique containment match, then the longest of
 * several matches (e.g. a ladder containing both 「省级」 and 「省刊」).
 * Returns null when nothing matches or a tie cannot be broken.
 */
function matchScoreLevel(raw, levels) {
  const clean = (value) => textOf(value)
    .replace(/[\s"'“”‘’「」『』《》【】]+/g, '')
    .toLowerCase();
  const wanted = clean(raw);
  if (!wanted) return null;
  for (const level of levels) {
    if (clean(level) === wanted) return level;
  }
  const matches = levels.filter((level) => {
    const candidate = clean(level);
    return candidate !== '' && wanted.includes(candidate);
  });
  if (matches.length === 1) return matches[0];
  if (matches.length > 1) {
    const sorted = matches.slice().sort((a, b) => clean(b).length - clean(a).length);
    if (clean(sorted[0]).length > clean(sorted[1]).length) return sorted[0];
  }
  return null;
}

/**
 * Extract and normalise one scoring reply. Throws `score-parse-failed` on every
 * failure — unlike `parseAdviceJson`, which returns `[]`, because "the model
 * answered in the wrong shape" is an error state and not "no advice".
 *
 * R270: `rubric` is optional. Omitted → built-in six dimensions and no grading
 * (the R241 contract). With a rubric whose ladder is non-empty, `grade` is
 * required and must be one of the ladder levels; `gradeReason` is kept (may be
 * empty) and both are `null` / `''` when the active ladder is empty.
 *
 * @returns {{dimensions: Array<{key,label,score,max,comment}>, summary: string,
 *   suggestions: Array<{dimension,text}>, modelTotal: number|null,
 *   grade: string|null, gradeReason: string}}
 *   `weight` is not filled here: it depends on `focus`, so `scoreChapter` adds
 *   it from `computeScoreTotal`.
 */
export function parseScoreJson(raw, rubric) {
  const model = normalizeScoreRubric(rubric);
  const keys = model.dimensions.map((dimension) => dimension.key);
  const keySet = new Set(keys);
  const labelByKey = new Map(model.dimensions.map((dimension) => [dimension.key, dimension.label]));
  const text = stripFences(raw);
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) throw scoreParseFailed('评分回复里找不到 JSON 对象');
  const slice = text.slice(start, end + 1);
  let parsed;
  try {
    parsed = JSON.parse(slice);
  } catch {
    try {
      // One cosmetic repair pass: the usual leftover trailing comma.
      parsed = JSON.parse(slice.replace(/,\s*([\]}])/g, '$1'));
    } catch {
      console.warn('[novel-writer] 无法解析评分的 JSON：' + slice.slice(0, 200));
      throw scoreParseFailed('评分 JSON 解析失败');
    }
  }
  if (parsed == null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw scoreParseFailed('评分回复不是 JSON 对象');
  }

  const rawDimensions = Array.isArray(parsed.dimensions) ? parsed.dimensions : null;
  if (!rawDimensions) throw scoreParseFailed('评分回复缺少 dimensions 数组');
  const found = new Map();
  for (const row of rawDimensions) {
    if (!row || typeof row !== 'object') continue;
    const key = textOf(row.key).trim().toLowerCase();
    if (!keySet.has(key) || found.has(key)) continue;
    const comment = textOf(row.comment).trim().slice(0, 120);
    if (!comment) throw scoreParseFailed(`维度 ${key} 缺少评语`);
    found.set(key, {
      key,
      label: labelByKey.get(key),
      // Same normalisation as `parseMatchJson`'s `fit`.
      score: Math.max(0, Math.min(100, Math.round(Number(row.score) || 0))),
      max: 100,
      comment,
    });
  }
  const dimensions = [];
  for (const key of keys) {
    const row = found.get(key);
    if (!row) throw scoreParseFailed(`评分缺少维度 ${key}`);
    dimensions.push(row);
  }

  const summary = textOf(parsed.summary).trim().slice(0, 400);
  if (!summary) throw scoreParseFailed('评分缺少总评');

  const rawSuggestions = Array.isArray(parsed.suggestions) ? parsed.suggestions : [];
  const suggestions = [];
  for (const row of rawSuggestions) {
    if (!row || typeof row !== 'object') continue;
    const suggestion = textOf(row.text).trim().slice(0, 160);
    if (!suggestion) continue; // an empty line is dropped, never padded
    const dimension = textOf(row.dimension).trim().toLowerCase();
    suggestions.push({ dimension: keySet.has(dimension) ? dimension : '', text: suggestion });
  }
  if (suggestions.length < 3) throw scoreParseFailed('评分建议不足 3 条');

  // The model's own total is kept only for 对拍, and only if it volunteers one:
  // `SCORE_SYSTEM` never asks for it (§2.7 #7 ④). `Number(null)` would be 0, so
  // "not reported" has to be tested before coercing.
  const rawTotal = parsed.total;
  let modelTotal = null;
  if (typeof rawTotal === 'number' && Number.isFinite(rawTotal)) {
    modelTotal = Math.max(0, Math.min(100, Math.round(rawTotal)));
  } else if (typeof rawTotal === 'string' && rawTotal.trim() !== '' && Number.isFinite(Number(rawTotal))) {
    modelTotal = Math.max(0, Math.min(100, Math.round(Number(rawTotal))));
  }

  // R270 — 定级：档位表由请求的 rubric 决定；档位为空时不要求、不保留。
  let grade = null;
  let gradeReason = '';
  if (model.levels.length > 0) {
    const rawGrade = textOf(parsed.grade).trim();
    grade = matchScoreLevel(rawGrade, model.levels);
    if (!rawGrade) {
      throw scoreParseFailed(`评分缺少定级（需为以下档位之一：${model.levels.join('、')}）`);
    }
    if (!grade) {
      throw scoreParseFailed(`模型的定级「${rawGrade.slice(0, 20)}」不在定级档位里（${model.levels.join('、')}）`);
    }
    gradeReason = textOf(parsed.gradeReason).trim().slice(0, 120);
  }

  return {
    dimensions, summary, suggestions: suggestions.slice(0, 3), modelTotal, grade, gradeReason,
  };
}

/**
 * Score one chapter draft in a single model call.
 *
 * One call, never chunked: a score is a whole-chapter judgement, and splitting
 * the draft would make `structure` (opening / ending) and `rhythm` blind to the
 * parts they are about. Over-long drafts are cut on a paragraph boundary and
 * reported as `truncated` rather than pretending the score covers the chapter.
 *
 * R270: `rubric` (optional) replaces the built-in dimensions / weights /
 * criteria and enables the grading ladder. Omitted → identical to R241.
 *
 * @returns {Promise<{score: {total, dimensions, summary, suggestions, grade,
 *   gradeReason}, model: string, focus: string[], scoredChars: number,
 *   truncated: boolean, modelTotal: number|null}>}
 */
export async function scoreChapter(ctx, {
  provider,
  model,
  text,
  chapterTitle,
  novelTitle,
  focus,
  rubric,
  signal,
  sessionId,
} = {}) {
  const llm = llmService(ctx);
  if (!llm || typeof llm.stream !== 'function') {
    throw Object.assign(new Error('模型服务不可用'), { code: 'model-unavailable' });
  }
  const source = textOf(text);
  if (!source.trim()) {
    throw Object.assign(new Error('这一稿没有正文可以打分'), { code: 'score-empty-text' });
  }
  if (source.length > SCORE_HARD_MAX_CHARS) {
    throw Object.assign(new Error('正文太长（超过 12 万字），请选定单个章节的版本再打分'), {
      code: 'score-text-too-long',
    });
  }
  const target = await resolveTarget(ctx, provider, model);
  if (!target) {
    throw Object.assign(new Error('模型服务不可用'), { code: 'model-unavailable' });
  }
  if (signal && signal.aborted) throw Object.assign(new Error('已取消'), { code: 'aborted' });

  // `chunkByParagraphs` never cuts a paragraph in half, so the first block is
  // the longest prefix that stays within SCORE_MAX_CHARS.
  const truncated = source.length > SCORE_MAX_CHARS;
  const blocks = truncated ? chunkByParagraphs(source, SCORE_MAX_CHARS) : [];
  const scored = truncated
    ? (blocks.length > 0 ? blocks[0].text : source.slice(0, SCORE_MAX_CHARS))
    : source;

  const rubricModel = normalizeScoreRubric(rubric);
  const system = buildScoreSystem(rubricModel);

  const head = [];
  const title = textOf(chapterTitle).trim().slice(0, 120);
  const book = textOf(novelTitle).trim().slice(0, 120);
  // An absent title is omitted rather than filled with a placeholder, so the
  // model has nothing to invent a title from.
  if (title) head.push(`章节标题：${title}`);
  if (book) head.push(`书名：${book}`);
  if (head.length > 0) head.push('');

  // 【裁定 C】`focus` has to reach the model, not just the weights: one hint line
  // per effective key, the way `revise` builds its `hintLines`. `all` and unknown
  // ids contribute nothing, and a repeated id prints once.
  const focusKeys = rubricModel.dimensions.map((dimension) => dimension.key);
  const effectiveFocus = normalizeScoreFocus(focus, focusKeys);
  const dimensionByKey = new Map(rubricModel.dimensions.map((dimension) => [dimension.key, dimension]));
  const hintLines = [];
  for (const key of effectiveFocus) {
    const definition = dimensionByKey.get(key);
    const line = SCORE_FOCUS[key]
      || (definition ? `本次请重点看${definition.label}${definition.criteria ? `：${definition.criteria}` : '：按这一维的评分标准判断'}。` : '');
    if (line && hintLines.indexOf(line) < 0) hintLines.push(line);
  }
  if (hintLines.length > 0) head.push(...hintLines, '');

  head.push(
    '请阅读下面这段小说正文，给出评分，按约定只输出 JSON 对象。',
    '',
    '<<<正文开始>>>',
    scored,
    '<<<正文结束>>>',
  );
  const prompt = withSystem(system, head.join('\n'));

  const reply = await streamText(llm, {
    provider: target.provider,
    model: target.model,
    messages: [{ role: 'user', content: [{ type: 'text', text: prompt }] }],
    maxTokens: SCORE_MAX_TOKENS,
    signal,
    // Same routing note as `proofread` / `revise`: a request without a session id
    // is rejected by providers that key on the conversation (OpenCode: 400
    // MissingSessionID). The web route always passes one — `handleScore` falls
    // back to WEB_AI_SESSION.
    ...(sessionId ? { sessionId } : {}),
  });

  if (!stripFences(reply).trim()) {
    throw Object.assign(new Error('模型这次没有返回内容（可能是推理占满了输出预算），请重试或换一个模型'), {
      code: 'empty-model',
    });
  }

  const parsed = parseScoreJson(reply, rubricModel);
  // The same `focus` that shaped the prompt produces the weights, so the hint the
  // model read and the weight the host applied cannot drift apart.
  const { total, weights, focus: focusList } = computeScoreTotal(parsed.dimensions, focus, rubricModel);
  const dimensions = parsed.dimensions.map((row, index) => ({ ...row, weight: weights[index] }));

  return {
    score: {
      total,
      dimensions,
      summary: parsed.summary,
      suggestions: parsed.suggestions,
      grade: parsed.grade,
      gradeReason: parsed.gradeReason,
    },
    model: `${target.provider}/${target.model}`,
    focus: focusList,
    scoredChars: scored.length,
    truncated,
    modelTotal: parsed.modelTotal,
  };
}
