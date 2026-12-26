// Offline verification for the novel-writer Host service layer.
//
// Run: node scripts/verify-host.mjs
//
// No real network is used. A fake Cordis context, fake IncomingMessage /
// ServerResponse and a fake LLM stream exercise the full HTTP path; the two
// remote backends are covered by pure URL/XML assembly assertions.

import { Readable } from 'node:stream';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');

/** 递归拷贝目录：绕开 fs.cpSync 在中文路径上的原生崩溃。 */
function copyDirDeep(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const src = path.join(from, entry.name);
    const dst = path.join(to, entry.name);
    if (entry.isDirectory()) copyDirDeep(src, dst);
    else fs.copyFileSync(src, dst);
  }
}

// Never touch the developer's real secret store during tests.
// Each run uses its own per-pid directory so a parallel verify-docs.mjs run
// cannot delete scripts/.tmp out from under us (and vice versa).
const tmpRoot = path.join(here, '.tmp');
const tmpRun = path.join(tmpRoot, `verify-host-${process.pid}`);
const tmpHome = path.join(tmpRun, 'dsh-home');
fs.rmSync(tmpRun, { recursive: true, force: true });
fs.mkdirSync(tmpHome, { recursive: true });
process.env.DSH_HOME = tmpHome;

const { registerRoutes, createHandler, methodFromPath, parseJsonBody, readBody, ROUTE_PREFIX } = await import(
  new URL('../lib/routes.js', import.meta.url).href
);
const secrets = await import(new URL('../lib/secrets.js', import.meta.url).href);
const ai = await import(new URL('../lib/ai.js', import.meta.url).href);
const library = await import(new URL('../lib/library.js', import.meta.url).href);
const { unzipSync } = await import(new URL('../lib/zip.js', import.meta.url).href);
const clientState = await import(new URL('../lib/client-state.js', import.meta.url).href);
const smtp = await import(new URL('../lib/smtp.js', import.meta.url).href);
const imap = await import(new URL('../lib/imap.js', import.meta.url).href);

let passed = 0;
let failed = 0;
const failures = [];

function check(name, condition, detail = '') {
  if (condition) {
    passed += 1;
    console.log(`  ✓ ${name}${detail ? ` — ${detail}` : ''}`);
  } else {
    failed += 1;
    failures.push(name);
    console.log(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

// ---------------------------------------------------------------------------
// Fakes
// ---------------------------------------------------------------------------

const proofreadText = [
  '　　他走进屋子，看见桌子上放这一本书。',
  '　　这本书的封面上写着「山海经」三个字，他心里想：这真是一本奇怪的书阿。',
  '　　窗外的风停了，屋内的灯还亮着，他却已经睡着在了椅子上。',
].join('\n');

/** Extract the text of a wire message whose content may be a string or text blocks. */
function messageText(message) {
  if (!message) return '';
  const content = message.content;
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content
    .filter((block) => block && block.type === 'text' && typeof block.text === 'string')
    .map((block) => block.text)
    .join('');
}

// The model "replies" with a JSON array; each original really occurs in the text.
const fakeReply = JSON.stringify([
  { original: '放这一本书', replacement: '放着一本书', reason: '「着」误写为「这」', type: 'typo' },
  { original: '奇怪的书阿', replacement: '奇怪的书啊', reason: '句末语气词应为「啊」', type: 'typo' },
]);

// R73: the selection rewrite answers with a replacement instead of a diff.
// R76: the streaming route asks for JSONL, one object per line.
const jsonlReply = [
  JSON.stringify({ quote: '屋子里很安静', revised: '屋里静得能听见自己的心跳', issue: '交代代替画面', why: '声音更近', kind: 'detail', severity: 'high' }),
  JSON.stringify({ quote: '像在等他回来', revised: '像是他没走时留在那儿的', issue: '比喻顺拐', why: '换成属于屋子的细节', kind: 'diction', severity: 'medium' }),
].join('\n');

// R73: the unary rewrite route answers with a JSON array.
const rewriteReply = JSON.stringify([
  { quote: '屋子里很安静', revised: '屋里静得能听见自己的心跳', issue: '交代代替画面', why: '声音更近', kind: 'detail', severity: 'high' },
  { quote: '像在等他回来', revised: '像是他没走时留在那儿的', issue: '比喻顺拐', why: '换成属于屋子的细节', kind: 'diction', severity: 'medium' },
]);

// R91: chapter advice answers with advice entries (not rewrites). The stream
// test's text contains both quotes, so start/end can be checked as slices.
const adviceReply = JSON.stringify([
  { quote: '屋子里很安静', issue: '交代代替画面', advice: '写一点声音', why: '让读者听见', example: '屋里静得能听见心跳', kind: 'detail', severity: 'high' },
  { quote: '像在等他回来', issue: '比喻顺拐', advice: '换成屋里的细节', kind: 'diction', severity: 'medium' },
]);

/** Last request the stub model saw — lets a test read the prompt we built. */
let lastRequest = null;

const fakeLlm = {
  async listProviders() {
    return [{ id: 'stub-provider', name: 'Stub Provider' }];
  },
  async listConfigurableProviders() {
    return [{ provider: 'dormant-provider', displayName: 'Dormant Provider' }];
  },
  async listModels(providerId) {
    if (providerId === 'stub-provider') {
      return [{ provider: 'stub-provider', id: 'stub-large', name: 'Stub Large' }];
    }
    if (providerId === 'dormant-provider') {
      return [{ provider: 'dormant-provider', id: 'dormant-1', name: 'Dormant One' }];
    }
    throw new Error('provider not found');
  },
  async *stream(request) {
    lastRequest = request;
    // Real Host messages carry content as [{type:'text',text}]; accept both shapes
    // so this fake also guards the wire-shape normalization.
    const content = messageText(request.messages && request.messages[0]);
    // R73: the rewrite prompt frames the selection between 选中开始/选中结束,
    // so the same stub can answer both routes. R76: the streaming prompt asks
    // for JSONL instead of an array.
    const reply = content.includes('每行一个 JSON 对象')
      ? jsonlReply
      : content.includes('选中开始')
        ? rewriteReply
        : content.includes('给出修改建议')
          ? adviceReply
          : fakeReply;
    // R97: reasoning models stream their thinking before the JSON. The host
    // must forward it as `reasoning` events instead of dropping it.
    yield { type: 'reasoning-delta', text: '先通读这一段，' };
    yield { type: 'reasoning-delta', text: '再对照关注点。' };
    // Two text deltas to prove the collector concatenates them.
    yield { type: 'text-delta', text: '```json\n' };
    yield { type: 'text-delta', text: reply.slice(0, 17) };
    yield { type: 'text-delta', text: reply.slice(17) + '\n```\n以上。' };
    yield { type: 'finish', reason: { kind: 'stop' } };
    void content;
  },
};

const registered = [];
const fakeWebServer = {
  register(route) {
    registered.push(route);
    return () => {
      registered.length = 0;
    };
  },
};

const services = new Map([
  ['webServer', fakeWebServer],
  ['llm', fakeLlm],
  [
    'agentDefaultModel',
    { currentSelection: () => ({ provider: 'stub-provider', model: 'stub-large', reasoningEffort: 'high' }) },
  ],
]);

const ctx = {
  get(name) {
    return services.get(name);
  },
  effect(fn) {
    const dispose = fn();
    return () => dispose();
  },
};

/** Build a fake IncomingMessage that streams `body`. */
function makeReq({ method = 'POST', url = ROUTE_PREFIX, body = '', headers } = {}) {
  const buffer = Buffer.isBuffer(body) ? body : Buffer.from(body, 'utf8');
  const stream = Readable.from(buffer.length > 0 ? [buffer] : []);
  stream.method = method;
  stream.url = url;
  stream.headers = Object.assign({ 'content-type': 'application/json' }, headers || {});
  return stream;
}

/** Build a fake ServerResponse that records what the handler wrote. */
function makeRes() {
  const chunks = [];
  return {
    statusCode: null,
    headers: null,
    chunks,
    writeHead(status, headers) {
      this.statusCode = status;
      this.headers = headers;
    },
    write(chunk) {
      chunks.push(Buffer.from(chunk));
    },
    end(chunk) {
      if (chunk !== undefined && chunk !== null) chunks.push(Buffer.from(chunk));
      this.ended = true;
    },
    get body() {
      return Buffer.concat(chunks).toString('utf8');
    },
    get json() {
      try {
        return JSON.parse(Buffer.concat(chunks).toString('utf8'));
      } catch {
        return null;
      }
    },
  };
}

/** Call the registered handler exactly as webServer would. */
async function call(method, payload, { verb = 'POST', raw } = {}) {
  if (!handler) throw new Error('handler not built');
  const url = method ? `${ROUTE_PREFIX}/${method}` : ROUTE_PREFIX;
  const body = raw !== undefined ? raw : payload === undefined ? '' : JSON.stringify(payload);
  const req = makeReq({ method: verb, url, body });
  const res = makeRes();
  await handler(req, res);
  return res;
}

// ---------------------------------------------------------------------------
// 0. Registration
// ---------------------------------------------------------------------------
console.log('\n[0] registerRoutes / webServer wiring');
const dispose = registerRoutes(ctx, { options: {} });
check('registerRoutes 返回 disposer', typeof dispose === 'function');
check('注册了一条 prefix 路由', registered.length === 1, JSON.stringify(registered.map((r) => ({ kind: r.kind, path: r.path }))));
check('route.kind === "prefix"', registered[0] && registered[0].kind === 'prefix');
check(`route.path === "${ROUTE_PREFIX}"`, registered[0] && registered[0].path === ROUTE_PREFIX);
check('route.handler 是函数', registered[0] && typeof registered[0].handler === 'function');

const handler = registered[0] && registered[0].handler;
const noServerDispose = registerRoutes({ get: () => undefined }, {});
check('缺少 webServer 时返回 no-op disposer', typeof noServerDispose === 'function' && noServerDispose() === undefined);

// path parsing
check('methodFromPath 解析 ping', methodFromPath('/novel-writer/api/ping') === 'ping');
check('methodFromPath 解析带查询串', methodFromPath('/novel-writer/api/library.get?x=1') === 'library.get');
check('parseJsonBody 空 body → {}', JSON.stringify(parseJsonBody(Buffer.alloc(0))) === '{}');
check(
  'readBody 累计分片',
  (await readBody(makeReq({ body: JSON.stringify({ a: 1 }) }))).toString('utf8') === '{"a":1}',
);

// ---------------------------------------------------------------------------
// 1. ping
// ---------------------------------------------------------------------------
console.log('\n[1] GET ping');
const ping = await call('ping', undefined, { verb: 'GET' });
check('HTTP 200', ping.statusCode === 200);
check('content-type 是 JSON', ping.headers && String(ping.headers['content-type']).includes('application/json'));
check('cache-control: no-store', ping.headers && ping.headers['cache-control'] === 'no-store');
check('ok === true', ping.json && ping.json.ok === true);
check('data.name === "novel-writer"', ping.json && ping.json.data && ping.json.data.name === 'novel-writer');
check('data.version 是非空字符串', ping.json && typeof ping.json.data.version === 'string' && ping.json.data.version.length > 0);
check(
  'data.capabilities.pdf 是布尔值',
  ping.json && ping.json.data && ping.json.data.capabilities && typeof ping.json.data.capabilities.pdf === 'boolean',
);
console.log('    →', JSON.stringify(ping.json));

// ---------------------------------------------------------------------------
// 2. models
// ---------------------------------------------------------------------------
console.log('\n[2] POST models');
const models = await call('models', {});
check('ok === true', models.json && models.json.ok === true);
const md = models.json && models.json.data;
check('providers 含 stub-provider', Array.isArray(md.providers) && md.providers.some((p) => p.id === 'stub-provider'));
check('providers 含 dormant-provider', Array.isArray(md.providers) && md.providers.some((p) => p.id === 'dormant-provider'));
check('models 含 stub-large', Array.isArray(md.models) && md.models.some((m) => m.id === 'stub-large'));
check('models 每项都有 provider/id/name', Array.isArray(md.models) && md.models.every((m) => m.provider && m.id && m.name));
check('current.provider === "stub-provider"', md.current && md.current.provider === 'stub-provider');
check('current.model === "stub-large"', md.current && md.current.model === 'stub-large');
console.log('    →', JSON.stringify(md));

// ---------------------------------------------------------------------------
// 3. proofread
// ---------------------------------------------------------------------------
console.log('\n[3] POST proofread');
const proof = await call('proofread', { provider: 'stub-provider', model: 'stub-large', text: proofreadText, mode: 'normal' });
check('ok === true', proof.json && proof.json.ok === true);
const suggestions = (proof.json && proof.json.data && proof.json.data.suggestions) || [];
check('解析出 2 条建议', suggestions.length === 2, `实际 ${suggestions.length}`);
check(
  '每条都满足 text.slice(start,end) === original',
  suggestions.every((s) => proofreadText.slice(s.start, s.end) === s.original),
);
check('每条都有 id/reason/type 字段', suggestions.every((s) => s.id && typeof s.reason === 'string' && ['typo', 'wording', 'punct'].includes(s.type)));
check('按 start 升序', suggestions.every((s, i) => i === 0 || suggestions[i - 1].start <= s.start));
console.log('    →', JSON.stringify(suggestions, null, 0));
for (const s of suggestions) {
  console.log(`       [${s.start},${s.end}) "${s.original}" → "${s.replacement}" (${s.type})`);
}
check('第 1 条原文是「放这一本书」', suggestions[0] && suggestions[0].original === '放这一本书');
check('第 2 条原文是「奇怪的书阿」', suggestions[1] && suggestions[1].original === '奇怪的书阿');

// chunking keeps offsets exact
const longText = Array.from({ length: 60 }, (_, i) => `　　这是第${i + 1}段，用于验证分块偏移。`).join('\n');
const blocks = ai.chunkByParagraphs(longText, 200);
check('长文被分成多块', blocks.length > 1, `${blocks.length} 块`);
check(
  '分块不切断段落（每块都以 \\n 结尾或为末尾）',
  blocks.every((b) => b.text.endsWith('\n') || b.offset + b.text.length === longText.length),
);
check(
  '分块拼接可还原原文',
  blocks.map((b) => b.text).join('') === longText,
);
check(
  '每块 offset 都指向原文起点',
  blocks.every((b) => longText.startsWith(b.text, b.offset)),
);

// R90 regression: advice used to inherit the 4,000-character proofreading chunks
// and await them one by one, so a 5k chapter made two model calls. A chapter that
// fits the advice limit must now travel as one request, like a web-chat paste.
{
  const advicePara = '　　他沿着河岸慢慢走着，水面反着天光，风从背后推着他往前。\n';
  const adviceShort = advicePara.repeat(180); // ≈ 5.4k chars, above the old 4k boundary
  const shortPlan = ai.reviseBlocks(adviceShort);
  check('建议整章：5k 字不再按 4k 切块', adviceShort.length > 4000 && shortPlan.length === 1, `${adviceShort.length} 字 / ${shortPlan.length} 块`);
  const adviceLong = advicePara.repeat(600); // ≈ 18k chars
  const longPlan = ai.reviseBlocks(adviceLong);
  check('建议整章：超长章节按 16k 切块', longPlan.length >= 2 && longPlan.every((b) => b.text.length <= 16000), `${adviceLong.length} 字 / ${longPlan.length} 块`);
  check('建议整章：切块拼接仍是原文', longPlan.map((b) => b.text).join('') === adviceLong);
  check('建议整章：空文本没有块', ai.reviseBlocks('   ').length === 0);
}

// A second fake provider path: multi-block proofreading. The reply depends on
// which marker paragraph is inside the block, so block-2/block-3 offsets get
// exercised (a regression here silently corrupts every suggestion past block 1).
const multiBlockLlm = {
  async listProviders() {
    return [{ id: 'multi-provider', name: 'Multi Provider' }];
  },
  async listModels() {
    return [{ provider: 'multi-provider', id: 'multi-model', name: 'Multi Model' }];
  },
  async *stream(request) {
    const content = messageText(request.messages && request.messages[0]);
    const found = [];
    if (content.includes('错别字甲')) found.push({ original: '错别字甲', replacement: '正确字甲', reason: '块二', type: 'typo' });
    if (content.includes('错别字乙')) found.push({ original: '错别字乙', replacement: '正确字乙', reason: '块三', type: 'typo' });
    yield { type: 'text-delta', text: JSON.stringify(found) };
    yield { type: 'finish', reason: { kind: 'stop' } };
  },
};
const multiCtx = {
  get(name) {
    if (name === 'llm') return multiBlockLlm;
    if (name === 'agentDefaultModel') return null;
    return services.get(name);
  },
  effect(fn) {
    return () => fn()();
  },
};

const filler = '　　他沿着河岸慢慢走着，水面反着天光，风从背后推着他往前。';
// Must exceed BLOCK_CHARS (4000) so blockOffset is non-zero for the later hit.
const multiParagraphs = Array.from({ length: 140 }, (_, i) => {
  if (i === 60) return `　　${filler}这里有个错别字甲需要改。`;
  if (i === 135) return `　　${filler}这里还有个错别字乙需要改。`;
  return `　　第${i + 1}段：${filler}`;
});
const multiText = multiParagraphs.join('\n');
const multiBlocksAll = ai.chunkByParagraphs(multiText);
check('多块测试文本确实跨块', multiBlocksAll.length >= 2, `${multiText.length} 字 / ${multiBlocksAll.length} 块`);
const multiResult = await ai.proofread(multiCtx, { provider: 'multi-provider', model: 'multi-model', text: multiText });
const multiSuggestions = multiResult.suggestions || [];
check('多块校对解析出 2 条建议', multiSuggestions.length === 2, `实际 ${multiSuggestions.length}`);
check(
  '跨块建议的 start/end 仍与全文对齐',
  multiSuggestions.every((s) => multiText.slice(s.start, s.end) === s.original),
  multiSuggestions.map((s) => `[${s.start},${s.end})="${multiText.slice(s.start, s.end)}"`).join(' '),
);
check(
  '第二条建议落在第一块之外（块偏移计算正确）',
  multiSuggestions.length === 2 && multiSuggestions[1].start > multiBlocksAll[0].text.length,
  multiSuggestions.length === 2
    ? `start=${multiSuggestions[1].start} > 首块长度 ${multiBlocksAll[0].text.length}`
    : '',
);

// the Host wire shape: content must be a text-block array, not a bare string
const wireMessage = ai.toWireMessage({ role: 'user', content: '你好' });
check('toWireMessage 把字符串包成 text block', Array.isArray(wireMessage.content) && wireMessage.content[0].type === 'text', JSON.stringify(wireMessage));
const wireBlockList = ai.toWireMessage({ role: 'user', content: [{ type: 'text', text: 'a' }] });
check('toWireMessage 原样保留 block 数组', wireBlockList.content.length === 1 && wireBlockList.content[0].text === 'a');
check('toWireMessage 丢弃无 role 的消息', ai.toWireMessage({ content: 'x' }) === null);
{
  // Capture the real request the proofread call hands to llm.stream.
  let captured = null;
  const captureCtx = {
    get: (name) => (name === 'llm' ? {
      async listProviders() { return [{ id: 'p', name: 'P' }]; },
      async listModels() { return [{ provider: 'p', id: 'm', name: 'M' }]; },
      async *stream(request) {
        captured = request;
        yield { type: 'text-delta', text: '[]' };
        yield { type: 'finish', reason: { kind: 'stop' } };
      },
    } : null),
    effect: (fn) => () => fn()(),
  };
  await ai.proofread(captureCtx, { provider: 'p', model: 'm', text: '　　一段正文。' });
  const msg = captured && captured.messages && captured.messages[0];
  check('proofread 发出的 messages[0].content 是 block 数组', Boolean(msg && Array.isArray(msg.content) && msg.content[0].type === 'text'));
  // Regression guard (2026-10-19, live host): a top-level `system` option is
  // unshifted by the xdpool channel-pack adapter as a STRING content, and the
  // pi adapter then calls content.some(...) → "content.some is not a function".
  // The system prompt must therefore be folded into the user message.
  check('proofread 不发送顶层 system 字段', Boolean(captured) && !('system' in captured), JSON.stringify(captured && Object.keys(captured)));
  check('proofread 的系统提示词折进 user 文本', Boolean(msg && Array.isArray(msg.content) && msg.content[0].text.includes('校对')));
  check('proofread 的 maxTokens 为 2000', captured && captured.maxTokens === 2000, String(captured && captured.maxTokens));
  check('proofread 请求体不含多余额外字段', Boolean(captured && captured.provider === 'p' && captured.model === 'm'));
}

// chatOnce keeps the same invariant for its optional system prompt
{
  let captured = null;
  const captureCtx = {
    get: (name) => (name === 'llm' ? {
      async listProviders() { return [{ id: 'p', name: 'P' }]; },
      async listModels() { return [{ provider: 'p', id: 'm', name: 'M' }]; },
      async *stream(request) {
        captured = request;
        yield { type: 'text-delta', text: '好的' };
        yield { type: 'finish', reason: { kind: 'stop' } };
      },
    } : null),
    effect: (fn) => () => fn()(),
  };
  await ai.chatOnce(captureCtx, { provider: 'p', model: 'm', messages: [{ role: 'user', content: '你好' }], system: '你是助手' });
  const rows = (captured && captured.messages) || [];
  check('chatOnce 不发送顶层 system 字段', !('system' in captured), JSON.stringify(Object.keys(captured)));
  check('chatOnce 的 system 折进首条 user block 数组', Boolean(rows[0] && Array.isArray(rows[0].content) && rows[0].content[0].text.includes('你是助手')));
}

// tolerant JSON parsing
check('解析裸 JSON 数组', ai.parseSuggestionJson('[{"original":"甲","replacement":"乙","reason":"r","type":"typo"}]').length === 1);
check(
  '解析带 ```json 围栏与前后废话',
  ai.parseSuggestionJson('好的，结果如下：\n```json\n[{"original":"甲","replacement":"乙","reason":"r","type":"typo"}]\n```\n以上。').length === 1,
);
check('解析 [] → 0 条', ai.parseSuggestionJson('[]').length === 0);
check('解析垃圾文本 → 0 条而不抛错', ai.parseSuggestionJson('模型拒绝回答').length === 0);
check(
  '逐对象兜底解析（数组括号被截断）',
  ai.parseSuggestionJson('{"original":"甲","replacement":"乙","reason":"r","type":"punct"}').length === 1,
);

// ---------------------------------------------------------------------------
// 3b. revise.selection (R73 选中改写)
// ---------------------------------------------------------------------------
console.log('\n[3b] POST revise.selection');
const selText = '他把门推开，屋子里很安静。桌上那本书还摊着，像在等他回来。';
const selRes = await call('revise.selection', {
  text: selText,
  before: '天已经黑了。',
  after: '后来他再没提起过那天。',
});
check('ok === true', selRes.json && selRes.json.ok === true, JSON.stringify(selRes.json).slice(0, 160));
const selData = (selRes.json && selRes.json.data) || {};
check('解析出 2 条改写', Array.isArray(selData.suggestions) && selData.suggestions.length === 2, `实际 ${(selData.suggestions || []).length}`);
check(
  '每条都带 revise 成品',
  (selData.suggestions || []).every((s) => typeof s.revised === 'string' && s.revised.length > 0),
);
check(
  'start/end 落在选中文字的真实位置',
  (selData.suggestions || []).every((s) => selText.slice(s.start, s.end) === s.quote),
);
check('按重要度排序（high 在前）', (selData.suggestions || [])[0] && (selData.suggestions || [])[0].severity === 'high');
check('回填 model', selData.model === 'stub-provider/stub-large', selData.model);
check('id 前缀是 s', (selData.suggestions || []).every((s) => /^s\d+$/.test(s.id)));
const selEmpty = await call('revise.selection', { text: '   ' });
check(
  '空选区 → ok:false / bad-request',
  selEmpty.json && selEmpty.json.ok === false && selEmpty.json.error && selEmpty.json.error.code === 'bad-request',
  JSON.stringify(selEmpty.json),
);

// ---------------------------------------------------------------------------
// 3c. revise 多角度 (R74)
// ---------------------------------------------------------------------------
console.log('\n[3c] POST revise {focus:"rhythm,diction"}');
const multi = await call('revise', { text: proofreadText, focus: 'rhythm,diction' });
check('ok === true', multi.json && multi.json.ok === true, JSON.stringify(multi.json).slice(0, 160));
const multiPrompt = messageText(lastRequest && lastRequest.messages && lastRequest.messages[0]);
check('「节奏」的提示进了 prompt', multiPrompt.includes('本次只看节奏'));
check('「语言」的提示进了 prompt', multiPrompt.includes('本次只看语言'));
const single = await call('revise', { text: proofreadText, focus: 'rhythm' });
void single;
const singlePrompt = messageText(lastRequest && lastRequest.messages && lastRequest.messages[0]);
check('单选时只有那一条提示', singlePrompt.includes('本次只看节奏') && !singlePrompt.includes('本次只看语言'));
const none = await call('revise', { text: proofreadText, focus: '' });
void none;
const nonePrompt = messageText(lastRequest && lastRequest.messages && lastRequest.messages[0]);
check('不选角度时不带任何角度提示', !nonePrompt.includes('本次只看'));

// ---------------------------------------------------------------------------
// 3d. revise.selection.stream (R76 流式)
// ---------------------------------------------------------------------------
console.log('\n[3d] POST revise.selection.stream');
const streamRes = await call('revise.selection.stream', {
  text: '他把门推开，屋子里很安静。桌上那本书还摊着，像在等他回来。',
  before: '天已经黑了。',
  after: '',
});
const streamLines = String(streamRes.body || '')
  .split('\n')
  .map((line) => line.trim())
  .filter(Boolean)
  .map((line) => {
    try {
      return JSON.parse(line);
    } catch (err) {
      return null;
    }
  });
check('200 + NDJSON content-type', streamRes.statusCode === 200 && String(streamRes.headers && streamRes.headers['content-type']).includes('application/x-ndjson'));
check('每行都是合法 JSON', streamLines.every((row) => row && typeof row === 'object'), streamLines.length + ' 行');
const streamSuggestions = streamLines.filter((row) => row && row.type === 'suggestion');
const streamDone = streamLines.filter((row) => row && row.type === 'done');
check('收到 2 条 suggestion 事件', streamSuggestions.length === 2, `${streamSuggestions.length} 条`);
check('最后有 done 事件并带 model', streamDone.length === 1 && streamDone[0].model === 'stub-provider/stub-large', JSON.stringify(streamDone));
check('suggestion 在 done 之前', streamLines.findIndex((row) => row && row.type === 'done') > streamLines.map((row) => row && row.type).lastIndexOf('suggestion'));
const streamText = '他把门推开，屋子里很安静。桌上那本书还摊着，像在等他回来。';
check(
  '流式条目的 start/end 落在选中文字里',
  streamSuggestions.every((row) => row.item && streamText.slice(row.item.start, row.item.end) === row.item.quote),
);
check('流式条目带 revised', streamSuggestions.every((row) => typeof row.item.revised === 'string' && row.item.revised.length > 0));

// ---------------------------------------------------------------------------
// 3e. 再改一版：previous 进了 prompt
// ---------------------------------------------------------------------------
console.log('\n[3e] POST revise.selection {previous}');
await call('revise.selection', {
  text: streamText,
  previous: '屋里静得能听见自己的心跳',
});
const prevPrompt = messageText(lastRequest && lastRequest.messages && lastRequest.messages[0]);
check('prompt 里带上了上一版', prevPrompt.includes('屋里静得能听见自己的心跳'));
check('并且明确不要重复它', prevPrompt.includes('不要重复它'));

// ---------------------------------------------------------------------------
// 3f. revise.stream (R91 整章建议流式)
// ---------------------------------------------------------------------------
console.log('\n[3f] POST revise.stream');
const adviceStreamText = '他把门推开，屋子里很安静。桌上那本书还摊着，像在等他回来。';
const adviceStreamRes = await call('revise.stream', { text: adviceStreamText, focus: 'detail' });
const adviceStreamLines = String(adviceStreamRes.body || '')
  .split('\n')
  .map((line) => line.trim())
  .filter(Boolean)
  .map((line) => {
    try {
      return JSON.parse(line);
    } catch (err) {
      return null;
    }
  });
check('200 + NDJSON content-type', adviceStreamRes.statusCode === 200 && String(adviceStreamRes.headers && adviceStreamRes.headers['content-type']).includes('application/x-ndjson'));
check('每行都是合法 JSON', adviceStreamLines.every((row) => row && typeof row === 'object'), adviceStreamLines.length + ' 行');
const adviceStreamItems = adviceStreamLines.filter((row) => row && row.type === 'suggestion');
const adviceStreamDone = adviceStreamLines.filter((row) => row && row.type === 'done');
check('收到 2 条 suggestion 事件', adviceStreamItems.length === 2, `${adviceStreamItems.length} 条`);
check('最后有 done 事件并带 model', adviceStreamDone.length === 1 && adviceStreamDone[0].model === 'stub-provider/stub-large', JSON.stringify(adviceStreamDone));
check(
  'suggestion 在 done 之前',
  adviceStreamLines.findIndex((row) => row && row.type === 'done') > adviceStreamLines.map((row) => row && row.type).lastIndexOf('suggestion'),
);
check(
  '流式建议的 start/end 落在正文里',
  adviceStreamItems.every((row) => row.item && adviceStreamText.slice(row.item.start, row.item.end) === row.item.quote),
);
check(
  '流式建议带 advice/issue 与 id',
  adviceStreamItems.every((row) => row.item && row.item.advice && row.item.issue && /^r\d+$/.test(row.item.id)),
);
const adviceStreamPrompt = messageText(lastRequest && lastRequest.messages && lastRequest.messages[0]);
check('流式提示词带上了关注点', adviceStreamPrompt.includes('本次只看画面'));
// R97: the panel shows the model thinking; that only works if the host turns
// `reasoning-delta` chunks into NDJSON `reasoning` events.
const adviceStreamReasoning = adviceStreamLines.filter((row) => row && row.type === 'reasoning');
check(
  '思考过程以 reasoning 事件转发',
  adviceStreamReasoning.length > 0 && adviceStreamReasoning.map((row) => row.text).join('').includes('先通读'),
  JSON.stringify(adviceStreamReasoning).slice(0, 100),
);
check(
  '思考过程在建议之前',
  adviceStreamLines.findIndex((row) => row && row.type === 'reasoning') <
    adviceStreamLines.findIndex((row) => row && row.type === 'suggestion'),
);
// R94: OpenCode-backed models reject a request without x-opencode-session.
check(
  '流式请求带合成 session id',
  lastRequest && lastRequest.sessionId === 'nw-web',
  String(lastRequest && lastRequest.sessionId),
);
const adviceStreamEmpty = await call('revise.stream', { text: '   ' });
check('空正文返回错误信封', adviceStreamEmpty.json && adviceStreamEmpty.json.ok === false);

// R98: the selection window is the other streaming surface — it must relay the
// model's reasoning too, or it sits silent while the model thinks.
const selStreamRes = await call('revise.selection.stream', {
  text: '屋子里很安静。',
  before: '他把门推开，',
  after: '桌上那本书还摊着。',
});
const selStreamLines = String(selStreamRes.body || '')
  .split('\n')
  .map((line) => line.trim())
  .filter(Boolean)
  .map((line) => {
    try {
      return JSON.parse(line);
    } catch (err) {
      return null;
    }
  });
const selStreamReasoning = selStreamLines.filter((row) => row && row.type === 'reasoning');
const selStreamItems = selStreamLines.filter((row) => row && row.type === 'suggestion');
check(
  '选中改写流也转发思考过程',
  selStreamReasoning.length > 0 && selStreamReasoning.map((row) => row.text).join('').includes('先通读'),
  JSON.stringify(selStreamReasoning).slice(0, 100),
);
check(
  '选中改写流的思考在建议之前',
  selStreamReasoning.length > 0 &&
    selStreamItems.length > 0 &&
    selStreamLines.findIndex((row) => row && row.type === 'reasoning') <
      selStreamLines.findIndex((row) => row && row.type === 'suggestion'),
);

// R93: a model that returns nothing must not look like a clean chapter. The
// streamed route emits `error` (so the client falls back to unary failover) and
// the unary route throws `empty-model` (so reviseSafe tries the next model).
const silentLlm = {
  async listProviders() {
    return [{ id: 'stub-provider', name: 'Stub Provider' }];
  },
  async listModels() {
    return [{ provider: 'stub-provider', id: 'stub-large', name: 'Stub Large' }];
  },
  async *stream() {
    yield { type: 'text-delta', text: '   ' };
    yield { type: 'finish', reason: { kind: 'stop' } };
  },
};
services.set('llm', silentLlm);
const silentStreamRes = await call('revise.stream', {
  text: adviceStreamText,
  provider: 'stub-provider',
  model: 'stub-large',
  focus: 'detail',
});
const silentStreamLines = String(silentStreamRes.body || '')
  .split('\n')
  .map((line) => line.trim())
  .filter(Boolean)
  .map((line) => JSON.parse(line));
const silentStreamError = silentStreamLines.filter((row) => row && row.type === 'error');
check('空回复发 error 事件，不发空 done', silentStreamError.length === 1, JSON.stringify(silentStreamLines));
check(
  '空回复的错误码是 empty-model',
  silentStreamError[0] && silentStreamError[0].code === 'empty-model',
  JSON.stringify(silentStreamError),
);
const silentUnary = await call('revise', {
  text: adviceStreamText,
  provider: 'stub-provider',
  model: 'stub-large',
  focus: 'detail',
});
check(
  'unary 空回复返回 empty-model 错误信封',
  silentUnary.json && silentUnary.json.ok === false && silentUnary.json.error && silentUnary.json.error.code === 'empty-model',
  JSON.stringify(silentUnary.json),
);
services.set('llm', fakeLlm);

// ---------------------------------------------------------------------------
// 4. export.build docx
// ---------------------------------------------------------------------------
console.log('\n[4] POST export.build {format:"docx"}');
const exportRes = await call('export.build', {
  format: 'docx',
  novel: {
    title: '验证样章',
    author: '自检',
    chapters: [
      { title: '第一章 起点', content: '　　他在雨里站了很久。\n　　雨停的时候，天已经黑了。' },
      { title: '第二章 归途', content: '　　回家的路上没有灯。' },
    ],
  },
  options: { pageBreak: true },
});
check('ok === true', exportRes.json && exportRes.json.ok === true, exportRes.json && exportRes.json.ok === false ? JSON.stringify(exportRes.json.error) : '');
const built = exportRes.json && exportRes.json.data;
check('filename 以 .docx 结尾', Boolean(built && built.filename && built.filename.endsWith('.docx')), built && built.filename);
check(
  'mime 是 docx 的类型',
  Boolean(built && built.mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'),
);
check('base64 非空', Boolean(built && typeof built.base64 === 'string' && built.base64.length > 0), built && `${built.base64.length} 字符`);

if (built && typeof built.base64 === 'string') {
  const docxBytes = Buffer.from(built.base64, 'base64');
  check('base64 解回字节非空', docxBytes.length > 0, `${docxBytes.length} 字节`);
  check('是 ZIP 魔数 PK', docxBytes[0] === 0x50 && docxBytes[1] === 0x4b);

  const entries = unzipSync(docxBytes);
  const documentXml = entries.get('word/document.xml');
  check('unzipSync 解出 word/document.xml', Boolean(documentXml), documentXml ? `${documentXml.length} 字节` : '缺失');
  if (documentXml) {
    const xml = documentXml.toString('utf8');
    check('document.xml 含章节标题「第一章 起点」', xml.includes('第一章 起点'));
    check('document.xml 含正文内容', xml.includes('他在雨里站了很久'));
    check('document.xml 含「第二章 归途」', xml.includes('第二章 归途'));
  }
  check('包含 [Content_Types].xml', entries.has('[Content_Types].xml'));
  check('包含 word/styles.xml', entries.has('word/styles.xml'));
  console.log(`    → ${built.filename} ${built.mime} ${docxBytes.length} 字节, entries=${entries.size}`);
} else {
  console.log('    → docx 构建失败，跳过 ZIP 断言');
}

// txt export
const txtRes = await call('export.build', { format: 'txt', novel: { title: '验证样章', chapters: [{ title: '第一章', content: '正文' }] } });
check('txt 导出 ok', txtRes.json && txtRes.json.ok === true);
const txtData = txtRes.json && txtRes.json.data;
check('txt filename 以 .txt 结尾', txtData && txtData.filename.endsWith('.txt'));
check('txt 内容含正文', txtData && Buffer.from(txtData.base64, 'base64').toString('utf8').includes('正文'));

// pdf export: either a real PDF (engine present) or the contract's exact
// pdf-unavailable envelope — never an uncaught exception.
const pdfRes = await call('export.build', { format: 'pdf', novel: { title: '验证样章', chapters: [{ title: '第一章', content: '正文' }] } });
check('pdf 导出总是 HTTP 200 且带 ok 字段', pdfRes.statusCode === 200 && pdfRes.json && typeof pdfRes.json.ok === 'boolean');
if (pdfRes.json && pdfRes.json.ok === true) {
  const pdfBytes = Buffer.from(pdfRes.json.data.base64, 'base64');
  check('pdf 导出成功且是 PDF 魔数 %PDF', pdfBytes.subarray(0, 4).toString('latin1') === '%PDF', `${pdfBytes.length} 字节`);
} else {
  check(
    'pdf 不可用时错误码为 pdf-unavailable 且消息友好',
    pdfRes.json && pdfRes.json.error && pdfRes.json.error.code === 'pdf-unavailable'
      && pdfRes.json.error.message === 'PDF 引擎不可用，请改用 DOCX 导出',
    JSON.stringify(pdfRes.json && pdfRes.json.error),
  );
}

// unknown method / bad json
const unknown = await call('nope.nothing', {});
check('未知方法 → ok:false, unknown-method', unknown.json && unknown.json.ok === false && unknown.json.error.code === 'unknown-method');
const badJson = await call('models', undefined, { raw: '{oops' });
check('坏 JSON → ok:false, bad-json', badJson.json && badJson.json.ok === false && badJson.json.error.code === 'bad-json');
check('错误也是 HTTP 200', badJson.statusCode === 200);

// ---------------------------------------------------------------------------
// 5. R40: a chapter heading that only repeats the book title
// ---------------------------------------------------------------------------
// A one-piece story opened in a chapter named after the story, or a multi-part
// work whose first part restates the book name, used to print the same words
// twice — once in the title block, once as the chapter heading. The comparison
// must be whole-title only: 「第一章 秋水」 is a real numbered chapter and has to
// survive verbatim.
console.log('\n[5] 书名与章节名重复时只出现一次');
const countOf = (text, needle) => String(text).split(needle).length - 1;

const dupTxt = await call('export.build', {
  format: 'txt',
  novel: {
    title: '秋水',
    chapters: [
      { title: '秋水', content: '　　他站在雨里。' },
      { title: '归途', content: '　　回家的路上没有灯。' },
    ],
  },
});
const dupTxtBody = dupTxt.json && dupTxt.json.ok ? Buffer.from(dupTxt.json.data.base64, 'base64').toString('utf8') : '';
check('txt 导出成功（章节名=书名）', dupTxt.json && dupTxt.json.ok === true);
check('txt：与书名相同的章节标题被去掉，书名只出现一次', countOf(dupTxtBody, '秋水') === 1, `出现 ${countOf(dupTxtBody, '秋水')} 次：${JSON.stringify(dupTxtBody.slice(0, 60))}`);
check('txt：不重复的章节标题照常保留', dupTxtBody.includes('归途'));

const wrappedTxt = await call('export.build', {
  format: 'txt',
  novel: { title: '秋水', chapters: [{ title: '《秋水》', content: '　　正文一。' }] },
});
const wrappedBody = wrappedTxt.json && wrappedTxt.json.ok ? Buffer.from(wrappedTxt.json.data.base64, 'base64').toString('utf8') : '';
check('txt：书名号包裹的章节名同样算重复', countOf(wrappedBody, '秋水') === 1, JSON.stringify(wrappedBody.slice(0, 60)));

const numberedTxt = await call('export.build', {
  format: 'txt',
  novel: { title: '秋水', chapters: [{ title: '第一章 秋水', content: '　　正文一。' }] },
});
const numberedBody = numberedTxt.json && numberedTxt.json.ok ? Buffer.from(numberedTxt.json.data.base64, 'base64').toString('utf8') : '';
check('txt：单章书不输出真实章节名，正文照常保留', !numberedBody.includes('第一章 秋水') && numberedBody.includes('正文一'), JSON.stringify(numberedBody.slice(0, 60)));

const dupDocx = await call('export.build', {
  format: 'docx',
  novel: {
    title: '秋水',
    chapters: [
      { title: '秋水', content: '　　他站在雨里。' },
      { title: '第二章 归途', content: '　　回家的路上没有灯。' },
    ],
  },
});
if (dupDocx.json && dupDocx.json.ok) {
  const zip = unzipSync(Buffer.from(dupDocx.json.data.base64, 'base64'));
  const documentPart = zip.get('word/document.xml');
  const documentXml = documentPart ? documentPart.toString('utf8') : '';
  check('docx：书名只出现一次（标题块一次，章节标题不再重复）', countOf(documentXml, '秋水') === 1, `出现 ${countOf(documentXml, '秋水')} 次`);
  check('docx：正文与其它章节标题不受影响', documentXml.includes('他站在雨里') && documentXml.includes('第二章 归途'));
} else {
  check('docx 导出成功（章节名=书名）', false, JSON.stringify(dupDocx.json && dupDocx.json.error));
}

// EPUB navigates by the entry title, and a blank one falls back to 「第N章」 —
// so the same de-duplication shows up as a changed table of contents.
const dupEpub = await call('export.build', {
  format: 'epub',
  novel: {
    title: '秋水',
    chapters: [
      { title: '秋水', content: '　　他站在雨里。' },
      { title: '归途', content: '　　回家的路上没有灯。' },
    ],
  },
});
if (dupEpub.json && dupEpub.json.ok) {
  const epubZip = unzipSync(Buffer.from(dupEpub.json.data.base64, 'base64'));
  const navPart = epubZip.get('OEBPS/nav.xhtml');
  const navXml = navPart ? navPart.toString('utf8') : '';
  const labels = [...navXml.matchAll(/<a [^>]*>([^<]*)<\/a>/g)].map((m) => m[1].trim());
  check('epub：目录里不再用书名当章名', labels.includes('第1章') && !labels.includes('秋水'), JSON.stringify(labels));
  const pagePart = epubZip.get('OEBPS/text/chapter-1.xhtml');
  const pageXml = pagePart ? pagePart.toString('utf8') : '';
  check('epub：第一章页不重复书名', !pageXml.includes('秋水'), '首章页应只剩正文');
} else {
  check('epub 导出成功（章节名=书名）', false, JSON.stringify(dupEpub.json && dupEpub.json.error));
}

// The submission path builds the pasted body and the attachments from one
// object, so a single assertion on the prepared mail covers both.
const dupSubmit = await call('submit.prepare', {
  journal: { id: 'r40-duplicate', name: '某某文学', email: 'editor@example.com', requirements: ['请在邮件正文粘贴全文'] },
  genre: '短篇小说',
  profile: { penName: '林某', contact: '138', email: 'lin@example.com' },
  work: {
    title: '秋水',
    author: '林某',
    chapters: [
      { title: '秋水', content: '　　他站在雨里。' },
      { title: '第二章 归途', content: '　　回家的路上没有灯。' },
    ],
  },
});
check('投稿预排版 ok', dupSubmit.json && dupSubmit.json.ok === true, JSON.stringify(dupSubmit.json && dupSubmit.json.error));
const dupMail = (dupSubmit.json && dupSubmit.json.data) || {};
const formattedChapters = (dupMail.formatted && dupMail.formatted.chapters) || [];
check('投稿：与书名相同的章节标题被置空', formattedChapters[0] && formattedChapters[0].title === '', JSON.stringify(formattedChapters.map((c) => c.title)));
check('投稿：邮件正文里书名只在信头出现一次', countOf(dupMail.body || '', '秋水') === 1, `出现 ${countOf(dupMail.body || '', '秋水')} 次`);
check('投稿：其它章节保留「二、归途」编号', formattedChapters[1] && formattedChapters[1].title === '二、归途', JSON.stringify(formattedChapters[1] && formattedChapters[1].title));
const dupAttach = (dupMail.attachments && dupMail.attachments[0]) || null;
if (dupAttach && dupAttach.base64) {
  const attachZip = unzipSync(Buffer.from(dupAttach.base64, 'base64'));
  const attachPart = attachZip.get('word/document.xml');
  const attachXml = attachPart ? attachPart.toString('utf8') : '';
  check('投稿附件：书名也只出现一次', countOf(attachXml, '秋水') === 1, `出现 ${countOf(attachXml, '秋水')} 次`);
} else {
  check('投稿附件已生成', false, JSON.stringify((dupMail.attachments || []).map((a) => a.filename)));
}

// ---------------------------------------------------------------------------
// 5b. 投稿记录（submissions.json）：novelId 落在记录里，且可事后补
// ---------------------------------------------------------------------------
console.log('\n[5b] 投稿记录与 novelId');
const submissionsFile = path.join(tmpHome, 'novel-writer', 'submissions.json');
const seedSubmissions = (rows) => {
  fs.mkdirSync(path.dirname(submissionsFile), { recursive: true });
  fs.writeFileSync(submissionsFile, JSON.stringify(rows, null, 2), 'utf8');
};
const readLog = () => JSON.parse(fs.readFileSync(submissionsFile, 'utf8'));

// A record written by an older build has no novelId at all; reading it back must
// not invent one (an invented id would make the log claim a book it never had).
seedSubmissions([
  { id: 's-old', journalId: 'j1', journalName: '某某文学', title: '暴雨附身', at: 1700000000000, status: 'sent', to: ['e@example.com'] },
  { id: 's-new', journalId: 'j1', journalName: '某某文学', novelId: 'novel_a', title: '初醒', at: 1700000000001, status: 'sent', to: ['e@example.com'] },
]);
const logRead = await call('submit.record', {});
const logRows = (logRead.json && logRead.json.data && logRead.json.data.records) || [];
check('submit.record 读回两条', logRows.length === 2, String(logRows.length));
const oldRow = logRows.find((r) => r.id === 's-old') || {};
const newRow = logRows.find((r) => r.id === 's-new') || {};
check('老记录仍没有 novelId', !oldRow.novelId, JSON.stringify(oldRow.novelId));
check('新记录的 novelId 原样返回', newRow.novelId === 'novel_a', JSON.stringify(newRow.novelId));

// R42: the one repair available to an already-written record — point it at its
// book by hand. Everything else on the row must survive.
const linked = await call('submit.update', { id: 's-old', novelId: 'novel_a' });
check('submit.update 可以补 novelId', linked.json && linked.json.ok === true, JSON.stringify(linked.json && linked.json.error));
check('补上后落盘', readLog().find((r) => r.id === 's-old').novelId === 'novel_a');
const linkedRow = readLog().find((r) => r.id === 's-old');
check('补 id 不动标题快照', linkedRow.title === '暴雨附身', linkedRow.title);
check('补 id 不动状态', linkedRow.status === 'sent', linkedRow.status);
check('补 id 记了 updatedAt', Number(linkedRow.updatedAt) > 0, String(linkedRow.updatedAt));

// Absent novelId must leave the stored one alone — a status change from the
// manager dialog sends only `{id, status}`.
const statusOnly = await call('submit.update', { id: 's-old', status: 'accepted' });
check('只改状态时 novelId 保留', readLog().find((r) => r.id === 's-old').novelId === 'novel_a', JSON.stringify(statusOnly.json && statusOnly.json.error));
check('状态确实改成 accepted', readLog().find((r) => r.id === 's-old').status === 'accepted');
// An empty string is an explicit unlink, distinct from "not mentioned".
await call('submit.update', { id: 's-old', novelId: '' });
check('空串 = 主动解除关联', !readLog().find((r) => r.id === 's-old').novelId);
check('解除关联不动状态', readLog().find((r) => r.id === 's-old').status === 'accepted');

// Validation stays as strict as it was.
const badStatus = await call('submit.update', { id: 's-new', status: 'nonsense' });
check('未知状态被拒绝', badStatus.json && badStatus.json.ok === false, JSON.stringify(badStatus.json && badStatus.json.error));
const missingId = await call('submit.update', { id: 'no-such-record', status: 'accepted' });
check('未知记录被拒绝', missingId.json && missingId.json.ok === false, JSON.stringify(missingId.json && missingId.json.error));
check('被拒绝的写入没有改到文件', readLog().find((r) => r.id === 's-new').status === 'sent');
fs.rmSync(submissionsFile, { force: true });


await secrets.clearSecrets();

// First-run race: patchSecrets() on a pristine DSH_HOME must mint exactly ONE
// key and the very next read must succeed (regression: two concurrent key
// creations left key.bin desynced from store.enc ~50% of the time).
for (let round = 1; round <= 5; round += 1) {
  fs.rmSync(path.join(tmpHome, 'novel-writer', 'secrets'), { recursive: true, force: true });
  const wrote = await secrets.patchSecrets({ round });
  const back = await secrets.loadSecrets();
  check(`首次写入后立刻读回一致（第 ${round} 轮）`, wrote.round === round && back.round === round, JSON.stringify(back));
}
const keyBytes = fs.statSync(path.join(tmpHome, 'novel-writer', 'secrets', 'key.bin')).size;
check('key.bin 恰好 32 字节', keyBytes === 32, String(keyBytes));

await secrets.clearSecrets();
check('clearSecrets 后 loadSecrets 为 {}', JSON.stringify(await secrets.loadSecrets()) === '{}');
await secrets.patchSecrets({ webdav: { baseUrl: 'https://dav.example.com/novel', username: 'u', password: 'p' } });
const loaded = await secrets.loadSecrets();
check('patchSecrets 深合并生效', loaded.webdav && loaded.webdav.baseUrl === 'https://dav.example.com/novel');
check('保存后能读回密码', loaded.webdav.password === 'p');

const keyFile = path.join(tmpHome, 'novel-writer', 'secrets', 'key.bin');
const storeFile = path.join(tmpHome, 'novel-writer', 'secrets', 'store.enc');
check('key.bin 已创建', fs.existsSync(keyFile));
check('key.bin 是 32 字节', fs.statSync(keyFile).size === 32, `${fs.statSync(keyFile).size} 字节`);
check('store.enc 已创建', fs.existsSync(storeFile));
const rawStore = fs.readFileSync(storeFile, 'utf8');
check('store.enc 不包含明文密码', !rawStore.includes('"p"') && !rawStore.includes('dav.example.com'));
check('store.enc 是加密信封 v1', JSON.parse(rawStore).v === 1 && typeof JSON.parse(rawStore).iv === 'string');


await secrets.clearSecrets();
check('clearSecrets 后 loadSecrets 回到 {}', JSON.stringify(await secrets.loadSecrets()) === '{}');
const probe = await secrets.probeSecrets();
check('probeSecrets 通过', probe.ok === true, probe.detail);

// ---------------------------------------------------------------------------
console.log('\n[7d] library 落盘（设置 / 目录 / 镜像 / 列表）');

// --- pure naming helpers -------------------------------------------------
const nameCases = [
  ['我的/小说:测试*?', '我的_小说_测试__'],
  ['  多余   空白  ', '多余 空白'],
  ['结尾点...', '结尾点'],
  ['CON', '_CON'],
  ['a\u0000b\tc', 'a_b_c'],
  ['', '未命名作品'],
  ['   ', '未命名作品'],
];
for (const [input, expected] of nameCases) {
  const actual = library.safeTitle(input);
  check(`safeTitle(${JSON.stringify(input)}) → ${expected}`, actual === expected, actual);
}
check('safeTitle 截断到 80 字', Array.from(library.safeTitle('长'.repeat(200))).length === 80, String(Array.from(library.safeTitle('长'.repeat(200))).length));

// --- settings round trip via the module ----------------------------------
check('settingsPath 位于 DSH_HOME 下', library.settingsPath() === path.join(tmpHome, 'novel-writer', 'settings.json'), library.settingsPath());
const blank = await library.readSettings();
check('首次读取返回默认设置', blank.dir === '' && blank.mirror === false && blank.lastMirrorAt === 0, JSON.stringify(blank));
const savedSettings = await library.writeSettings({ mirror: true, extra: 'keep-me' });
check('writeSettings 返回合并结果', savedSettings.mirror === true && savedSettings.extra === 'keep-me', JSON.stringify(savedSettings));
const reread = await library.readSettings();
check('settings.json 落盘可读回', reread.mirror === true && reread.extra === 'keep-me', JSON.stringify(reread));

// corrupt file → defaults + console.warn, never throws
fs.writeFileSync(library.settingsPath(), '{ this is not json', 'utf8');
const warn = console.warn;
let warned = '';
console.warn = (msg) => {
  warned += String(msg);
};
const corrupt = await library.readSettings();
console.warn = warn;
check('settings.json 损坏时回落默认值', corrupt.dir === '' && corrupt.mirror === false, JSON.stringify(corrupt));
check('损坏时 console.warn 有提示', warned.includes('settings.json'), warned.trim().slice(0, 60));
await library.writeSettings({ mirror: false });

// --- ensureDir ------------------------------------------------------------
const badDirs = [
  ['', 'dir-invalid'],
  ['   ', 'dir-invalid'],
  ['relative/path', 'dir-invalid'],
];
for (const [input, code] of badDirs) {
  const res = await library.ensureDir(input);
  check(`ensureDir(${JSON.stringify(input)}) → ${code}`, res.ok === false && res.code === code, JSON.stringify(res));
}
const libDir = path.join(tmpRun, 'library', '小说库');
const ensured = await library.ensureDir(libDir);
check('ensureDir 创建绝对路径目录', ensured.ok === true && ensured.dir === libDir, JSON.stringify(ensured));
check('目录确实存在', fs.existsSync(libDir));
check('探测文件已清理', fs.readdirSync(libDir).length === 0, fs.readdirSync(libDir).join(','));
// A path whose parent is a *file* cannot become a directory.
fs.writeFileSync(path.join(tmpRun, 'library', 'occupied'), 'x', 'utf8');
const blocked = await library.ensureDir(path.join(tmpRun, 'library', 'occupied', 'sub'));
check('ensureDir 遇到不可写路径 → dir-unwritable', blocked.ok === false && blocked.code === 'dir-unwritable', JSON.stringify(blocked));

// --- mirrorLibrary --------------------------------------------------------
const novels = [
  {
    title: '斗破/苍穹',
    author: '天蚕土豆',
    chapters: [
      { title: '第一章 陨落的天才', content: '　　“斗之力，三段！”\n\n望着测验魔石碑上面闪亮得甚至有些刺眼的五个大字。' },
      { title: '第二章 斗气大陆', content: '　　这里是斗气大陆。' },
    ],
  },
  { title: '斗破/苍穹', author: '重复书名', chapters: [{ title: '第一章', content: '同名书应另存一份。' }] },
  { title: '', chapters: [{ title: '', content: '' }] },
];
const mirrored = await library.mirrorLibrary(libDir, novels);
check('mirrorLibrary 成功', mirrored.ok === undefined || mirrored.ok !== false, JSON.stringify(mirrored).slice(0, 160));
check('mirror 返回 dir', mirrored.dir === libDir);
check('mirror count 等于书本数', mirrored.count === 3, String(mirrored.count));
check('每本一个 .docx + library.json', mirrored.files.length === 4, mirrored.files.map((f) => f.name).join(','));
check('同名书自动去重', new Set(mirrored.files.map((f) => f.name)).size === 4, mirrored.files.map((f) => f.name).join(','));
check('非法标题字符被替换', mirrored.files.some((f) => f.name === '斗破_苍穹.docx'), mirrored.files.map((f) => f.name).join(','));
check('空标题回落未命名作品', mirrored.files.some((f) => f.name === '未命名作品.docx'));

// R16 起落盘格式只有 .docx（加密时 .docx.nwe），不再有 Markdown 预览。
const bookXml = unzipSync(fs.readFileSync(path.join(libDir, '斗破_苍穹.docx'))).get('word/document.xml').toString('utf8');
check('docx 含书名', bookXml.includes('斗破/苍穹'));
check('docx 含作者行', bookXml.includes('天蚕土豆'));
check('docx 含章标题', bookXml.includes('第一章 陨落的天才') && bookXml.includes('第二章 斗气大陆'));
check('docx 正文保留全角缩进', bookXml.includes('“斗之力，三段！”'));
check('docx 正文首行缩进 560 twips', bookXml.includes('w:firstLine="560"'));
const snapshot = JSON.parse(fs.readFileSync(path.join(libDir, 'library.json'), 'utf8'));
check('library.json version === 1', snapshot.version === 1);
check('library.json 含 exportedAt', typeof snapshot.exportedAt === 'string' && snapshot.exportedAt.length > 0);
check('library.json novels 数量一致', Array.isArray(snapshot.novels) && snapshot.novels.length === 3, String(snapshot.novels && snapshot.novels.length));
check('library.json 保留原始章节内容', snapshot.novels[0].chapters[1].content.includes('斗气大陆'));

// unrelated files are left alone
fs.writeFileSync(path.join(libDir, '我的笔记.txt'), 'keep', 'utf8');
const mirroredAgain = await library.mirrorLibrary(libDir, [novels[0]]);
check('重复镜像不报错', mirroredAgain.ok !== false);
check('无关文件未被删除', fs.existsSync(path.join(libDir, '我的笔记.txt')));
const stale = await library.mirrorLibrary(libDir, novels);
check('重跑镜像覆盖旧快照', stale.files.length === 4);

// R41 ②: renaming a book must overwrite, not leave the old title on disk.
const renamed = await library.mirrorLibrary(libDir, [Object.assign({}, novels[0], { title: '改名之后' })]);
check('改名后仍只写一本书', renamed.files.length === 2, renamed.files.map((f) => f.name).join(','));
check('改名后新文件名生效', renamed.files.some((f) => f.name === '改名之后.docx'), renamed.files.map((f) => f.name).join(','));
check('改名后旧文件被删除', !fs.existsSync(path.join(libDir, '斗破_苍穹.docx')));
check('改名后同名副本也被删除', !fs.existsSync(path.join(libDir, '斗破_苍穹 (2).docx')));
check('改名不影响备份文件', fs.existsSync(path.join(libDir, 'library.json')));
check('改名不动无关文件', fs.existsSync(path.join(libDir, '我的笔记.txt')));
const readme = fs.readdirSync(libDir).filter((name) => /\.docx$/i.test(name));
check('目录里只剩当前书名一份', readme.length === 1 && readme[0] === '改名之后.docx', readme.join(','));
const restored = await library.mirrorLibrary(libDir, novels);
check('改回原名也能覆盖', restored.ok !== false && fs.existsSync(path.join(libDir, '斗破_苍穹.docx')));
check('改回原名后临时名被删除', !fs.existsSync(path.join(libDir, '改名之后.docx')));

// R41 ②: toggling 正文加密 must swap the extension, not duplicate the book.
const encDir = path.join(tmpRun, 'mirror-enc');
// 不用 fs.cpSync：本机这套 Node 运行时在递归拷贝含中文（书名/目录名）的路径时
// 会直接原生崩掉（exit 0xC0000005），逐文件拷一份效果一样且稳定。
copyDirDeep(libDir, encDir);
const encFirst = await library.mirrorLibrary(encDir, [novels[0]], { encrypt: true });
check('开启加密写出 .docx.nwe', encFirst.ok !== false && fs.existsSync(path.join(encDir, '斗破_苍穹.docx.nwe')));
check('开启加密删掉明文正文', !fs.existsSync(path.join(encDir, '斗破_苍穹.docx')));
check('开启加密删掉明文快照', !fs.existsSync(path.join(encDir, 'library.json')));
const encOff = await library.mirrorLibrary(encDir, [novels[0]]);
check('关闭加密写回 .docx', encOff.ok !== false && fs.existsSync(path.join(encDir, '斗破_苍穹.docx')));
check('关闭加密删掉密文正文', !fs.existsSync(path.join(encDir, '斗破_苍穹.docx.nwe')));
check('关闭加密删掉密文快照', !fs.existsSync(path.join(encDir, 'library.json.nwe')));
check('关闭加密后目录只剩一份正文', fs.readdirSync(encDir).filter((name) => /斗破/.test(name)).length === 1);

// --- listLibrary ----------------------------------------------------------
const listed = await library.listLibrary(libDir);
check('listLibrary 成功', listed.ok !== false, JSON.stringify(listed).slice(0, 120));
check('listLibrary 只列 docx 与 library.json', listed.files.every((f) => f.name.endsWith('.docx') || f.name === 'library.json'), listed.files.map((f) => f.name).join(','));
check('listLibrary 排除无关 txt', !listed.files.some((f) => f.name === '我的笔记.txt'));
check('listLibrary 带 bytes', listed.files.every((f) => typeof f.bytes === 'number' && f.bytes > 0));
check('listLibrary 带 modified', listed.files.every((f) => typeof f.modified === 'number' && f.modified > 0));
const missing = await library.listLibrary(path.join(tmpRun, 'library', '不存在的目录'));
check('listLibrary 目录缺失 → dir-missing', missing.ok === false && missing.code === 'dir-missing', JSON.stringify(missing));
const relList = await library.listLibrary('relative/dir');
check('listLibrary 相对路径 → dir-invalid', relList.ok === false && relList.code === 'dir-invalid');

// --- HTTP routes ----------------------------------------------------------
const libGet0 = await call('library.get', {});
check('library.get 首次返回空目录', libGet0.json && libGet0.json.ok === true && libGet0.json.data.dir === '' && libGet0.json.data.dirExists === false, JSON.stringify(libGet0.json));

const setRelative = await call('library.set', { dir: 'relative/folder', mirror: false });
check('library.set 相对路径 → dir-invalid', setRelative.json && setRelative.json.ok === false && setRelative.json.error.code === 'dir-invalid', JSON.stringify(setRelative.json));

// 清空目录是「拆掉目标」的动作：此时仍开着的同步勾选不算错误，两个开关一起关掉。
const setMirrorNoDir = await call('library.set', { dir: '', mirror: true });
check('library.set 清空目录同时关镜像', setMirrorNoDir.json && setMirrorNoDir.json.ok === true && setMirrorNoDir.json.data.mirror === false, JSON.stringify(setMirrorNoDir.json));
// 但「本来就没有目录、只想开同步」必须明确报错。
const mirrorWithoutDir = await call('library.set', { mirror: true });
check('library.set 无目录却开镜像 → dir-invalid', mirrorWithoutDir.json && mirrorWithoutDir.json.ok === false && mirrorWithoutDir.json.error.code === 'dir-invalid', JSON.stringify(mirrorWithoutDir.json));

const setOk = await call('library.set', { dir: libDir, mirror: true });
check('library.set 成功', setOk.json && setOk.json.ok === true, JSON.stringify(setOk.json));
check('library.set 回显 dir', setOk.json && setOk.json.data.dir === libDir);
check('library.set 回显 mirror', setOk.json && setOk.json.data.mirror === true);
check('settings.json 已写入 dir', JSON.parse(fs.readFileSync(library.settingsPath(), 'utf8')).dir === libDir);

const libGet1 = await call('library.get', {});
check('library.get 读回目录', libGet1.json.data.dir === libDir && libGet1.json.data.mirror === true, JSON.stringify(libGet1.json.data));
check('library.get dirExists === true', libGet1.json.data.dirExists === true);

const libMirror = await call('library.mirror', { novels: [novels[0], novels[2]] });
check('library.mirror 成功', libMirror.json && libMirror.json.ok === true, JSON.stringify(libMirror.json).slice(0, 160));
check('library.mirror count 正确', libMirror.json.data.count === 2, String(libMirror.json.data.count));
check('library.mirror 返回 lastMirrorAt', libMirror.json.data.lastMirrorAt > 0);
check('lastMirrorAt 写进 settings.json', JSON.parse(fs.readFileSync(library.settingsPath(), 'utf8')).lastMirrorAt > 0);

// R99: library.list / decryptTo 不再接受任意 dir，解密输出只能落在保存目录里。
const listOther = await call('library.list', { dir: path.join(tmpRun, 'library') });
check('library.list: 目录与设置不一致 → dir-invalid',
  listOther.json && listOther.json.ok === false && listOther.json.error.code === 'dir-invalid',
  JSON.stringify(listOther.json).slice(0, 120));
const listDefault = await call('library.list', {});
check('library.list: 缺省用设置目录', listDefault.json && listDefault.json.ok === true, JSON.stringify(listDefault.json).slice(0, 120));
const decryptOutside = await call('library.decryptTo', { outDir: path.join(tmpRun, 'elsewhere') });
check('library.decryptTo: 输出目录越界 → dir-invalid',
  decryptOutside.json && decryptOutside.json.ok === false && decryptOutside.json.error.code === 'dir-invalid',
  JSON.stringify(decryptOutside.json).slice(0, 120));

// R79: 标注 / 设定集 / 已接收建议 must ride in the folder snapshot. This goes
// through the real route so the `extra` whitelist in routes.js is covered too.
const libMirrorExtras = await call('library.mirror', {
  novels: [novels[0], novels[2]],
  marks: [{ id: 'm1', chapterId: 'ch1', kind: 'underline', start: 0, end: 2 }],
  lore: [{ id: 'l1', novelId: 'n1', name: '甲', kind: 'character' }],
  revisions: [{ id: 'r1', chapterId: 'ch1', quote: '甲', revised: '甲甲' }],
});
check('library.mirror 回显三类计数', libMirrorExtras.json && libMirrorExtras.json.ok === true
  && libMirrorExtras.json.data.marks === 1
  && libMirrorExtras.json.data.lore === 1
  && libMirrorExtras.json.data.revisions === 1, JSON.stringify(libMirrorExtras.json && libMirrorExtras.json.data).slice(0, 200));
const snapshotOnDisk = JSON.parse(fs.readFileSync(path.join(libDir, 'library.json'), 'utf8'));
check('快照写入标注', Array.isArray(snapshotOnDisk.marks) && snapshotOnDisk.marks.length === 1);
check('快照写入设定集', Array.isArray(snapshotOnDisk.lore) && snapshotOnDisk.lore.length === 1);
check('快照写入已接收建议', Array.isArray(snapshotOnDisk.revisions) && snapshotOnDisk.revisions.length === 1);
check('快照仍不写版本 / 回收站（体积取舍）', snapshotOnDisk.versions === undefined && snapshotOnDisk.trash === undefined);

const libList = await call('library.list', {});
check('library.list 成功', libList.json && libList.json.ok === true, JSON.stringify(libList.json).slice(0, 160));
check('library.list 至少含 library.json', libList.json.data.files.some((f) => f.name === 'library.json'));

const libMirrorEmpty = await call('library.mirror', { novels: [] });
check('library.mirror 空书单仍写快照', libMirrorEmpty.json.ok === true && libMirrorEmpty.json.data.count === 0, JSON.stringify(libMirrorEmpty.json).slice(0, 120));

// clearing the folder turns mirroring off too
const cleared = await call('library.set', { dir: '', mirror: false });
check('library.set 清空目录', cleared.json.ok === true && cleared.json.data.dir === '');
const afterClear = JSON.parse(fs.readFileSync(library.settingsPath(), 'utf8'));
check('清空目录后 mirror 关闭', afterClear.mirror === false);
check('清空目录后 lastMirrorAt 仍在', afterClear.lastMirrorAt > 0);

// ---------------------------------------------------------------------------
// 8. selftest
// ---------------------------------------------------------------------------
console.log('\n[8] POST selftest');
const selftest = await call('selftest', {});
check('ok === true', selftest.json && selftest.json.ok === true);
const results = (selftest.json && selftest.json.data && selftest.json.data.results) || [];
check('results 是非空数组', Array.isArray(results) && results.length > 0, `${results.length} 项`);
check('每项都有 {name, ok, detail}', results.every((r) => typeof r.name === 'string' && typeof r.ok === 'boolean' && typeof r.detail === 'string'));
const names = results.map((r) => r.name);
for (const expected of ['webServer', 'docx', 'epub', 'secrets', 'ai']) {
  check(`自检包含 ${expected}`, names.includes(expected), names.join(','));
}
for (const r of results) console.log(`    ${r.ok ? '✓' : '✗'} ${r.name.padEnd(10)} ${r.detail}`);

// ---------------------------------------------------------------------------
// 8b. library.mirrorLibrary 增量 (R78)
// ---------------------------------------------------------------------------
console.log('\n[8b] library.mirrorLibrary {changed}');
{
  const mirrorDir = path.join(tmpHome, 'mirror-incremental');
  const twoBooks = [
    { id: 'n1', title: '甲', author: '', chapters: [{ title: '一', content: '甲的内容' }] },
    { id: 'n2', title: '乙', author: '', chapters: [{ title: '一', content: '乙的内容' }] },
  ];
  const fullWrite = await library.mirrorLibrary(mirrorDir, twoBooks, { extra: { chapters: [] } });
  check('首次是整库写', fullWrite.ok !== false && fullWrite.reused === 0 && fullWrite.files.length === 3, JSON.stringify({ reused: fullWrite.reused, files: (fullWrite.files || []).length }));
  const otherPath = path.join(mirrorDir, '乙.docx');
  const before = fs.statSync(otherPath).mtimeMs;
  await new Promise((resolve) => setTimeout(resolve, 40));
  const partial = await library.mirrorLibrary(mirrorDir, twoBooks, { extra: { chapters: [] }, changed: ['n1'] });
  check('增量只重写变了的书', partial.ok !== false && partial.reused === 1 && partial.files.length === 2, JSON.stringify({ reused: partial.reused, files: (partial.files || []).length }));
  check('没变的书文件还在', fs.existsSync(otherPath));
  check('没变的书没有被重写（mtime 不变）', fs.statSync(otherPath).mtimeMs === before);
  const listed = fs.readdirSync(mirrorDir).filter((name) => name.endsWith('.docx')).sort();
  check('两本书的 docx 都在', listed.length === 2, listed.join(','));
}

// ---------------------------------------------------------------------------
// 8c. library.mirrorLibrary 快照扩展 (R79)
// ---------------------------------------------------------------------------
console.log('\n[8c] library.mirrorLibrary 快照带上标注 / 设定集 / 已接收');
{
  const dir = path.join(tmpHome, 'mirror-extras');
  const books = [{ id: 'n1', title: '丙', author: '', chapters: [{ title: '一', content: '丙的内容' }] }];
  const extra = {
    chapters: [],
    settings: { theme: 'claude' },
    notes: [],
    marks: [{ id: 'm1', chapterId: 'c1', kind: 'comment', start: 0, end: 1, note: '好' }],
    lore: [{ id: 'l1', novelId: 'n1', name: '阿丙' }],
    revisions: [{ id: 'r1', chapterId: 'c1', quote: '丙' }],
    submissions: [],
  };
  const written = await library.mirrorLibrary(dir, books, { extra });
  check('写入成功并报告三类计数', written.ok !== false
    && written.marks === 1 && written.lore === 1 && written.revisions === 1,
    JSON.stringify({ marks: written.marks, lore: written.lore, revisions: written.revisions }));
  const read = await library.readSnapshot(dir);
  check('readSnapshot 读回成功', read.ok !== false, String(read && (read.code || read.message || 'ok')).slice(0, 80));
  check('快照读回 1 条标注', read.ok !== false && Array.isArray(read.snapshot.marks) && read.snapshot.marks.length === 1);
  check('快照读回 1 条设定', read.ok !== false && Array.isArray(read.snapshot.lore) && read.snapshot.lore.length === 1);
  check('快照读回 1 条已接收', read.ok !== false && Array.isArray(read.snapshot.revisions) && read.snapshot.revisions.length === 1);

  // A client from before R79 does not send these fields. The snapshot must then
  // have no key at all — an empty array would read as 「make this store empty」 and
  // wipe the writer's rows on the next restore.
  const legacyWrite = await library.mirrorLibrary(dir, books, { extra: { chapters: [] } });
  const legacyRead = await library.readSnapshot(dir);
  check('旧客户端不传标注时快照不写 marks 键（不会被当成清空）', legacyWrite.ok !== false && legacyRead.ok !== false
    && !Object.prototype.hasOwnProperty.call(legacyRead.snapshot, 'marks'));
  check('同一快照也不写 lore / revisions 键', legacyRead.ok !== false
    && !Object.prototype.hasOwnProperty.call(legacyRead.snapshot, 'lore')
    && !Object.prototype.hasOwnProperty.call(legacyRead.snapshot, 'revisions'));
}

// ---------------------------------------------------------------------------
// 8d. client.state / crypto.* — 重装宿主后恢复密码与设置 (R80)
// ---------------------------------------------------------------------------
console.log('\n[8d] client.state / crypto.*（重装宿主后恢复密码与设置）');
{
  const initial = await call('client.state', {});
  check('初始状态为空', initial.json && initial.json.ok === true
    && !initial.json.data.crypto && !initial.json.data.settings && !initial.json.data.prefs,
    JSON.stringify(initial.json && initial.json.data).slice(0, 120));

  const salt = 'c2FsdC0xMjM0NTY3ODkw';
  const verifier = 'aXYtYmFzZTY0LWN0LWN0LWN0LWN0';
  const savedCrypto = await call('crypto.save', { salt, iterations: 210000, verifier });
  check('crypto.save 接受合法值', savedCrypto.json && savedCrypto.json.ok === true
    && savedCrypto.json.data.crypto.salt === salt, JSON.stringify(savedCrypto.json).slice(0, 140));

  const cryptoState = await call('crypto.state', {});
  check('crypto.state 读回盐 / 迭代 / 校验值', cryptoState.json && cryptoState.json.ok === true
    && cryptoState.json.data.salt === salt
    && cryptoState.json.data.verifier === verifier
    && cryptoState.json.data.iterations === 210000, JSON.stringify(cryptoState.json && cryptoState.json.data).slice(0, 140));

  const badCrypto = await call('crypto.save', { salt: 'x', iterations: 1, verifier: 'y' });
  check('非法密码元数据被拒', badCrypto.json && badCrypto.json.ok === false
    && badCrypto.json.error.code === 'crypto-invalid', JSON.stringify(badCrypto.json).slice(0, 120));

  const savedSettings = await call('client.saveSettings', { settings: { theme: 'night', fontSize: 23 } });
  check('client.saveSettings 成功', savedSettings.json && savedSettings.json.ok === true, JSON.stringify(savedSettings.json).slice(0, 100));

  const savedPrefs = await call('client.savePrefs', { prefs: { 'nw.view': 'write', 'nw.shelfWidth': '272' } });
  check('client.savePrefs 成功', savedPrefs.json && savedPrefs.json.ok === true && savedPrefs.json.data.prefs === 2,
    JSON.stringify(savedPrefs.json).slice(0, 100));

  const full = await call('client.state', {});
  check('三部分在同一份状态里', full.json && full.json.ok === true
    && full.json.data.crypto.salt === salt
    && full.json.data.settings.theme === 'night'
    && full.json.data.prefs['nw.view'] === 'write', JSON.stringify(full.json && full.json.data).slice(0, 160));

  const stateFile = clientState.clientStatePath();
  check('状态文件落在 DSH_HOME 里（重装宿主不会删）', stateFile.startsWith(tmpHome) && fs.existsSync(stateFile), stateFile);

  const badPrefs = {};
  for (let i = 0; i < 201; i += 1) badPrefs['k' + i] = 'v';
  const tooManyPrefs = await call('client.savePrefs', { prefs: badPrefs });
  check('偏好条目超过上限被拒', tooManyPrefs.json && tooManyPrefs.json.ok === false
    && tooManyPrefs.json.error.code === 'prefs-too-large', JSON.stringify(tooManyPrefs.json).slice(0, 120));

  const tooBigSettings = await call('client.saveSettings', { settings: { big: 'x'.repeat(140 * 1024) } });
  check('设置超过 128KB 被拒', tooBigSettings.json && tooBigSettings.json.ok === false
    && tooBigSettings.json.error.code === 'settings-too-large', JSON.stringify(tooBigSettings.json).slice(0, 120));

  const clearedCrypto = await call('crypto.clear', {});
  check('crypto.clear 清掉密码校验值', clearedCrypto.json && clearedCrypto.json.ok === true);
  const afterClear = await call('client.state', {});
  check('清掉密码后设置与偏好仍在', afterClear.json && afterClear.json.ok === true
    && !afterClear.json.data.crypto
    && afterClear.json.data.settings.theme === 'night'
    && afterClear.json.data.prefs['nw.view'] === 'write', JSON.stringify(afterClear.json && afterClear.json.data).slice(0, 160));
}

// ---------------------------------------------------------------------------
// 8e. 邮件 TLS 策略 (R80) — 明文连接不再发送授权码
// ---------------------------------------------------------------------------
console.log('\n[8e] SMTP / IMAP TLS 策略');
{
  const smtpPlain = smtp.requiresTls({ tls: false, user: 'a@b.com', pass: 'secret' });
  check('SMTP: 明文连接且带凭据 → 中止', smtpPlain instanceof Error
    && smtpPlain.code === 'smtp-tls-required', smtpPlain && smtpPlain.code);
  check('SMTP: TLS 连接放行', smtp.requiresTls({ tls: true, user: 'a@b.com', pass: 'secret' }) === null);
  check('SMTP: 无凭据的明文连接放行', smtp.requiresTls({ tls: false, user: '', pass: '' }) === null);
  check('SMTP: 显式允许明文才放行', smtp.requiresTls({ tls: false, user: 'a@b.com', pass: 'secret', allowPlaintextAuth: true }) === null);

  const imapPlain = imap.requiresTls({ tls: false, user: 'a@b.com', pass: 'secret', host: 'imap.example.com', port: 143 });
  check('IMAP: 明文连接且带凭据 → 中止', imapPlain instanceof Error
    && imapPlain.code === 'imap-tls-required', imapPlain && imapPlain.code);
  check('IMAP: TLS 连接放行', imap.requiresTls({ tls: true, user: 'a@b.com', pass: 'secret' }) === null);
  check('IMAP: 无凭据的明文连接放行', imap.requiresTls({ tls: false, user: '', pass: '' }) === null);
  check('IMAP: 显式允许明文才放行', imap.requiresTls({ tls: false, user: 'a@b.com', pass: 'secret', allowPlaintextAuth: true }) === null);
  check('IMAP: 错误信息带主机与端口', String(imapPlain && imapPlain.message).includes('imap.example.com:143'));

  // R99: 期刊地址可能来自粘贴/模型，裸 CRLF 会注入 Bcc。
  const good = smtp.buildMessage({ from: '张三 <a@b.com>', to: ['x@y.com'], subject: 'hi', text: '正文' });
  check('SMTP: 正常地址构建成功', typeof good.raw === 'string' && good.raw.includes('To: x@y.com'), String(good.raw).slice(0, 60));
  check('SMTP: 显示名加引号且不含尖括号残留', good.raw.includes('From: "张三" <a@b.com>'));
  let injected = null;
  try {
    smtp.buildMessage({ from: 'a@b.com', to: ['x@y.com\r\nBcc: evil@example.com'], subject: 's', text: 't' });
  } catch (error) {
    injected = error;
  }
  check('SMTP: 收件人 CRLF 注入被拒', Boolean(injected) && injected.code === 'smtp-invalid-address', injected && injected.code);
  let fromInjected = null;
  try {
    smtp.buildMessage({ from: 'a@b.com\r\nBcc: evil@example.com', to: ['x@y.com'], subject: 's', text: 't' });
  } catch (error) {
    fromInjected = error;
  }
  check('SMTP: 发件人 CRLF 注入被拒', Boolean(fromInjected) && fromInjected.code === 'smtp-invalid-address', fromInjected && fromInjected.code);
  const partial = await smtp.send({ from: 'a@b.com', to: ['x@y.com', 'not-an-address'], subject: 's', text: 't' });
  check('SMTP: 收件人部分非法 → 整封拒发', partial.ok === false && partial.code === 'smtp-invalid-address', partial && partial.code);
}

// ---------------------------------------------------------------------------
// 8f. 跨站请求守卫 (R81)
// ---------------------------------------------------------------------------
console.log('\n[8f] 跨站请求守卫');
{
  const post = async (headers, body = '{}') => {
    const res = makeRes();
    await handler(makeReq({ url: `${ROUTE_PREFIX}/models`, body, headers }), res);
    return res.json;
  };
  const evil = await post({ origin: 'https://evil.example', host: '127.0.0.1:1234' });
  check('跨站 Origin → forbidden-origin', evil && evil.ok === false
    && evil.error.code === 'forbidden-origin', JSON.stringify(evil).slice(0, 120));
  const plain = await post({ 'content-type': 'text/plain' });
  check('text/plain 简单请求 → unsupported-media-type', plain && plain.ok === false
    && plain.error.code === 'unsupported-media-type', JSON.stringify(plain).slice(0, 120));
  const same = await post({ origin: 'http://127.0.0.1:1234', host: '127.0.0.1:1234' });
  check('同源 Origin + JSON → 放行', same && same.ok === true, JSON.stringify(same).slice(0, 120));
  const bare = await post({});
  check('无 Origin 的 JSON 请求（非浏览器客户端）→ 放行', bare && bare.ok === true, JSON.stringify(bare).slice(0, 120));
}

// ---------------------------------------------------------------------------
// R131: 朗读（tts）—— 自定义接口那条路是真的走 HTTP，所以用本地假接口跑一遍
// ---------------------------------------------------------------------------
console.log('\n[R131] 朗读：edge / baidu / 自定义 API');
{
  const http = await import('node:http');
  // 一个假的 OpenAI /v1/audio/speech：回 8 个字节的 MP3 头，记下它收到的请求。
  const mp3 = Buffer.from([0xff, 0xf3, 0x48, 0xc4, 0x00, 0x00, 0x00, 0x00]);
  let seen = null;
  const server = http.createServer((req, res) => {
    const parts = [];
    req.on('data', (chunk) => parts.push(chunk));
    req.on('end', () => {
      let body = {};
      try {
        body = JSON.parse(Buffer.concat(parts).toString('utf8'));
      } catch (error) {
        body = {};
      }
      seen = { url: req.url, auth: req.headers.authorization, body };
      res.writeHead(200, { 'content-type': 'audio/mpeg' });
      res.end(mp3);
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;

  const ok = await call('tts', {
    engine: 'api',
    text: '窑上的雪还没化。',
    rate: 1.2,
    api: { url: `http://127.0.0.1:${port}/v1`, key: 'sk-test', model: 'tts-1', voice: 'alloy' },
  });
  const payload = ok.json && ok.json.data ? ok.json.data : {};
  const audio = payload.audio ? Buffer.from(payload.audio, 'base64') : Buffer.alloc(0);
  check(
    'tts：自定义引擎回 base64 音频与 mime',
    !!(ok.json && ok.json.ok === true && payload.engine === 'api' && payload.mime === 'audio/mpeg' && audio.equals(mp3)),
    JSON.stringify({ ok: ok.json && ok.json.ok, engine: payload.engine, mime: payload.mime, bytes: audio.length }),
  );
  check(
    'tts：填到 /v1 会自动补 /audio/speech',
    !!(seen && seen.url === '/v1/audio/speech'),
    seen ? seen.url : '(没有请求)',
  );
  check(
    'tts：密钥走 Bearer，返回格式 mp3，速度被夹在 0.5–2',
    !!(seen && seen.auth === 'Bearer sk-test' && seen.body.response_format === 'mp3'
      && Math.abs(Number(seen.body.speed) - 1.2) < 1e-9 && seen.body.input === '窑上的雪还没化。'),
    JSON.stringify(seen && { auth: seen.auth, speed: seen.body.speed, format: seen.body.response_format }),
  );

  const noUrl = await call('tts', { engine: 'api', text: 'x', api: {} });
  check('tts：没填接口地址 → tts-no-url', !!(noUrl.json && noUrl.json.ok === false && noUrl.json.error.code === 'tts-no-url'));
  const wrong = await call('tts', { engine: 'system', text: 'x' });
  check('tts：系统语音不走宿主 → tts-wrong-engine', !!(wrong.json && wrong.json.ok === false && wrong.json.error.code === 'tts-wrong-engine'));
  const blank = await call('tts', { engine: 'api', text: '   ' });
  check('tts：空文本 → tts-empty', !!(blank.json && blank.json.ok === false && blank.json.error.code === 'tts-empty'));

  const dead = await call('tts', { engine: 'api', text: 'x', api: { url: `http://127.0.0.1:${port + 1}/v1` } });
  check('tts：接口连不上 → tts-offline', !!(dead.json && dead.json.ok === false && dead.json.error.code === 'tts-offline'));

  await new Promise((resolve) => server.close(resolve));
}

// ---------------------------------------------------------------------------
// Summary
// ---------------------------------------------------------------------------
console.log('\n' + '='.repeat(66));
console.log(`通过 ${passed} 项，失败 ${failed} 项`);
if (failed > 0) {
  console.log('失败项：' + failures.join(' / '));
} else {
  console.log('全部通过 ✅');
}
console.log('='.repeat(66));

// Cleanup our own run directory only, then drop scripts/.tmp if nothing else
// (e.g. a concurrent verify-docs.mjs) still lives there.
fs.rmSync(tmpRun, { recursive: true, force: true });
try {
  if (fs.readdirSync(tmpRoot).length === 0) fs.rmdirSync(tmpRoot);
} catch {
  /* another run still owns .tmp, leave it */
}

process.exit(failed > 0 ? 1 : 0);
