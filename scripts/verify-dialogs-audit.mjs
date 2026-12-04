#!/usr/bin/env node
/**
 * R101：文件/投稿/修改建议这一轮的回归检查。
 *
 * 纯 Node，无依赖。能直接跑的纯逻辑就跑真的：
 *   - 91-advice-paste.js 的解析器（JSON 字符串里的括号、`[1]` 脚注、坏块回退）；
 *   - 92-advice.js 暴露的 NW.adviceAnchor（左右文定位，B22）。
 * 其余是对话框接线（95-dialogs.js / 45-dialogs-css.js）的静态断言——
 * 这些交互要真 DOM 才能跑，这里只守住“别再退回旧接线”的那几行。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

let passed = 0;
let failed = 0;
const failures = [];

function ok(cond, name, detail) {
  if (cond) {
    passed += 1;
    console.log('  ok   ' + name);
  } else {
    failed += 1;
    failures.push(name + (detail ? ' — ' + detail : ''));
    console.error('  FAIL ' + name + (detail ? ' — ' + detail : ''));
  }
}

function must(text, needle, name) {
  ok(String(text).indexOf(needle) >= 0, name, 'missing: ' + JSON.stringify(needle));
}

function mustNot(text, needle, name) {
  ok(String(text).indexOf(needle) < 0, name, 'unexpected: ' + JSON.stringify(needle));
}

function between(text, start, end) {
  const at = String(text).indexOf(start);
  if (at < 0) return '';
  const to = end ? String(text).indexOf(end, at + start.length) : -1;
  return String(text).slice(at, to < 0 ? undefined : to);
}

// ---------------------------------------------------------------- 91 parser --
function loadPaste() {
  const win = {};
  new Function('window', read('client/src/91-advice-paste.js'))(win);
  if (!win.NW || !win.NW.advicePaste) throw new Error('91-advice-paste.js did not publish NW.advicePaste');
  return win.NW.advicePaste;
}

const paste = loadPaste();
const SOURCE = '雨落在青石板上，他没有回头。她把伞收了，站在门口看了很久。';

function parseJsonCase(name, raw, source, expectCount) {
  const out = paste.parse(raw, source);
  ok(out.ok && out.items.length === expectCount, name, JSON.stringify(out));
  return out;
}

// B26: 最后还有一个 `[1]` 脚注时，旧的 lastIndexOf(']') 会把整段 JSON 切坏。
{
  const quote = '他说：「走。」[1]';
  const source = '开头。' + quote + '结尾。';
  const raw = JSON.stringify([{ quote, issue: '标点', advice: '把引号收进来' }]) + '\n[1]';
  const out = parseJsonCase('B26 JSON 数组后面的 [1] 脚注不影响解析', raw, source, 1);
  ok(out.items[0].quote === quote, 'B26 引文里的 ] 原样保留');
  ok(out.items[0].start === source.indexOf(quote), 'B26 引文起点仍按原文定位');
}

// JSON 字符串里的 } / ] 不能参与括号配对。
{
  const quote = '他写：「关上门 } 再说 ]。」';
  const source = '前文。' + quote;
  const raw = JSON.stringify([{ quote, issue: '括号', advice: '保留' }]) + '\n注[2]';
  const out = parseJsonCase('B26 JSON 字符串里的括号被忽略', raw, source, 1);
  ok(out.items[0].quote === quote, 'B26 带括号的引文完整');
}

// 一块坏 JSON 不该拖垮后面的好块（per-block fallback）。
{
  const raw = '[{这不是 JSON}]\n' + JSON.stringify([{ quote: '雨落在青石板上', issue: '意象', advice: '保留' }]);
  const out = parseJsonCase('B26 坏块之后的好块仍能解析', raw, SOURCE, 1);
  ok(out.items[0].quote === '雨落在青石板上', 'B26 好块内容正确');
}

// 同一个数组里一条坏对象时，至少保住前面的好对象。
{
  const raw = '[{"quote":"雨落在青石板上","issue":"意象"},{"oops":}]';
  const out = parseJsonCase('B26 数组内坏对象按块回退', raw, SOURCE, 1);
  ok(out.items[0].issue === '意象', 'B26 回退保住对象字段');
}

// {suggestions:[…]} 也要认。
{
  const raw = JSON.stringify({ suggestions: [{ quote: '她把伞收了', issue: '动作', advice: '加停顿' }] });
  const out = parseJsonCase('B26 对象 suggestions 形式', raw, SOURCE, 1);
  ok(out.items[0].quote === '她把伞收了', 'B26 suggestions 条目正确');
}

// 纯文本标签仍然能走 labelled 回退。
{
  const raw = '原文：她把伞收了\n问题：动作太快\n建议：加一句停顿';
  const out = parseJsonCase('B26 标签格式回退', raw, SOURCE, 1);
  ok(out.items[0].issue === '动作太快', 'B26 标签格式字段正确');
}

// 完全认不出时要明确失败，不能抛异常。
{
  const out = paste.parse('这不是建议，也没有标签。', SOURCE);
  ok(out.ok === false && out.items.length === 0 && !!out.error, 'B26 无法识别时返回错误而不抛');
}

// ------------------------------------------------------------- 92 anchors --
function loadAdvice() {
  const React = {
    useState: (init) => [typeof init === 'function' ? init() : init, () => {}],
    useEffect: () => {},
    useRef: (init) => ({ current: init === undefined ? null : init }),
    useCallback: (fn) => fn,
    useMemo: (fn) => (typeof fn === 'function' ? fn() : undefined),
  };
  const NW = {
    t: (text, ...args) =>
      String(text).replace(/\{(\d+)\}/g, (match, index) => (args[index] == null ? '' : String(args[index]))),
    icon: () => null,
  };
  const h = () => null;
  new Function('window', 'React', 'h', 'NW', read('client/src/92-advice.js'))({}, React, h, NW);
  if (!NW.adviceAnchor) throw new Error('92-advice.js did not publish NW.adviceAnchor');
  return NW.adviceAnchor;
}

const anchor = loadAdvice();
ok(anchor.ANCHOR_CTX === 24, 'B22 上下文窗口为 24 字');

{
  const quote = '他说好。';
  const text = '前言。' + quote + '中间一句。' + quote + '结尾。';
  const first = text.indexOf(quote);
  const second = text.indexOf(quote, first + 1);
  const anchored = anchor.anchorQuote(text, second, second + quote.length, quote);
  ok(anchored.start === second && anchored.ctxBefore.length > 0 && anchored.ctxAfter.length > 0, 'B22 anchorQuote 存下左右文');

  const drifted = anchor.locateQuote(
    { quote, start: first, end: first + quote.length, ctxBefore: anchored.ctxBefore, ctxAfter: anchored.ctxAfter },
    text,
  );
  ok(drifted.found && drifted.start === second, 'B22 偏移指向第一次出现时按上下文选回第二次', JSON.stringify(drifted));
}

{
  const quote = '她没有回头。';
  const text = '旧开头。' + quote + '后面的正文。';
  const anchored = anchor.anchorQuote(text, text.indexOf(quote), text.indexOf(quote) + quote.length, quote);
  const shifted = '作者后来加的一整段。'.repeat(3) + text;
  const located = anchor.locateQuote(anchored, shifted);
  ok(located.found && located.start === shifted.indexOf(quote), 'B22 插入新段后仍按引文找对位置');
  ok(located.start !== anchored.start, 'B22 偏移确实变了却仍能命中');
}

{
  const quote = '同一句话。';
  const text = quote + quote;
  const anchored = anchor.anchorQuote(text, quote.length, quote.length * 2, quote);
  const located = anchor.locateQuote(
    { quote, start: 0, end: quote.length, ctxBefore: anchored.ctxBefore, ctxAfter: anchored.ctxAfter },
    text,
  );
  ok(located.found && located.start === quote.length, 'B22 同一句话重复时上下文优先于第一次出现');
}

{
  const located = anchor.locateQuote({ quote: '不存在的一句', start: 0, end: 6, ctxBefore: '', ctxAfter: '' }, '正文里没有。');
  ok(!located.found && located.start === -1, 'B22 找不到时返回 found=false');
  const anchored = anchor.anchorQuote('正文里没有。', 0, 3, '不存在的一句');
  ok(anchored.start === -1 && anchored.ctxBefore === '', 'B22 anchorQuote 找不到时给空锚点');
}

{
  const quote = '他把门关上。';
  const text = 'A' + quote + 'B';
  const base = { id: 'r1', quote, start: 1, end: 1 + quote.length };
  const anchored = anchor.anchorItem(base, text);
  ok(anchored.ctxBefore === 'A' && anchored.ctxAfter === 'B', 'B22 anchorItem 保留原有字段并补上下文');
  const list = anchor.anchorItems([base], text);
  ok(list.length === 1 && list[0].ctxBefore === 'A', 'B22 anchorItems 批量锚定');
}

// ------------------------------------------------------- 95 submission wiring --
const dialogs = read('client/src/95-dialogs.js');

{
  // A3：作废旧信时主题/正文/收件人/附件一起清掉。
  const discard = between(dialogs, 'const discardPrepared = useCallback', 'useEffect(() => {');
  must(discard, "setSubject('')", 'A3 discardPrepared 清空主题');
  must(discard, "setBody('')", 'A3 discardPrepared 清空正文');
  must(discard, "setToDraft('')", 'A3 discardPrepared 清空收件人');
  must(discard, 'setAttachRows([])', 'A3 discardPrepared 清空附件');
}

{
  // A3/B12/B15：发送按钮和 doSend 都要拦住未准备/失败/读附件/空正文。
  const sendButton = between(dialogs, "children: sending ? '发送中…' : '确认投稿'", '}),');
  const footer = dialogs.slice(Math.max(0, dialogs.indexOf("children: sending ? '发送中…' : '确认投稿'") - 700), dialogs.indexOf("children: sending ? '发送中…' : '确认投稿'"));
  must(footer, '!!attachBusy', 'B15 发送按钮在读取附件时禁用');
  must(footer, '!prepared', 'A3 发送按钮要求已准备');
  must(footer, '!!prepareError', 'A3 发送按钮在生成失败时禁用');
  must(footer, "!String(body || '').trim()", 'B12 发送按钮在空正文时禁用');
  must(sendButton, '确认投稿', 'A3 发送按钮仍在');

  const doSend = between(dialogs, 'const doSend = async', '// -------------------------------------------------------- journal edit --');
  must(doSend, 'if (attachBusy)', 'B15 doSend 拦住读取中的附件');
  must(doSend, 'if (!prepared)', 'A3 doSend 要求 prepared');
  must(doSend, 'if (prepareError)', 'A3 doSend 拦住生成失败');
  must(doSend, "if (!String(body || '').trim())", 'B12 doSend 拦住空正文');
}

{
  // A3：prepareError 面板同时显示 sendError；footer 不再给确认投稿。
  const errBranch = between(dialogs, '} else if (prepareError) {', '} else {');
  must(errBranch, 'sendError ? h(', 'A3 prepareError 分支显示 sendError');
  must(dialogs, '} else if (preparing || (step >= 3 && (!prepared || prepareError))) {', 'A3 未准备/失败时 footer 不渲染确认投稿');
}

{
  // B11：换书清 workRows，并在统计完成前拦住下一步与生成。
  must(dialogs, 'const workRowsReady = !!workRows && workKeyRef.current === workKey', 'B11 记录 workRows 属于哪本书');
  must(dialogs, 'if (workKeyRef.current !== workKey) setWorkRows(null)', 'B11 换书先清旧 hand稿');
  must(dialogs, 'if (workBusy || !workRowsReady) return undefined;', 'B11 生成前等字数统计完成');
  must(dialogs, 'if (workBusy) throw new Error', 'B11 runPrepare 统计中拒绝生成');
  must(dialogs, 'workRowsReady && workRows ? workRows : await collectWork()', 'B11 未就绪时重新收集当前书稿');
  const canNext = between(dialogs, 'const canNext =', 'const next =');
  must(canNext, 'workRowsReady', 'B11 canNext 等待当前书稿就绪');
  must(canNext, '!workBusy', 'B11 canNext 等待统计结束');
  must(between(dialogs, 'const next = () => {', 'const back ='), 'workBusy || !workRowsReady', 'B11 next 拦住统计中的切换');
}

{
  // B16：推荐请求使用第一步的体裁，并随 genre 重跑。
  must(dialogs, 'const queryGenre = genre || suggestGenreOf(count);', 'B16 推荐请求带用户选的体裁');
  must(dialogs, 'genre: queryGenre', 'B16 推荐请求体使用 queryGenre');
  must(dialogs, '}, [workRows, workRowsReady, genre]);', 'B16 推荐 effect 依赖 genre');
}

{
  // B13：只自动挑一次期刊。
  const auto = between(dialogs, 'if (step !== 3) return undefined;', '}, [step, recos, selectedId]);');
  must(auto, 'autoPickedRef.current', 'B13 自动选刊有 ref 守卫');
  ok(
    auto.indexOf('autoPickedRef.current = true;') >= 0 &&
      auto.indexOf('autoPickedRef.current = true;') < auto.indexOf('setSelectedId(String(first.id));'),
    'B13 先落守卫再选期刊',
  );
}

{
  // B14/B15：附件数量/大小/类型限制与跳过提示。
  const add = between(dialogs, 'const addAttachmentFiles = async', '// ------------------------------------------------------------- journals --');
  must(add, 'ATTACH_LIMIT_COUNT', 'B14 附件数量上限');
  must(add, 'ATTACH_LIMIT_BYTES', 'B14 单文件大小上限');
  must(add, 'ATTACH_TOTAL_BYTES', 'B14 附件总大小上限');
  must(add, 'ATTACH_EXTS', 'B14 附件类型白名单');
  must(add, 'skipped.push(', 'B15 跳过的文件逐条记下');
  must(add, "p.onToast(", 'B15 跳过的文件给出提示');
  must(add, '文件：', 'B15 提示里列出文件名');
  must(dialogs, "NW.io.pickFiles(ATTACH_EXTS.map((ext) => '.' + ext).join(','))", 'B14 选择文件时带 accept');
}

{
  // B17：宿主分支也要合并 draft。
  const apply = between(dialogs, 'const applySettings = async', 'const notify =');
  const mergeAt = apply.indexOf('setDraft((prev) => Object.assign({}, prev, patch || {}));');
  const hostAt = apply.indexOf('p.onSettings(patch)');
  ok(mergeAt >= 0 && hostAt > mergeAt, 'B17 applySettings 先合并 draft 再叫宿主');
}

{
  // B19：滑杆拖动只预览，松手/键盘/失焦才落盘。
  const range = between(dialogs, 'function rangeInput(props)', 'function segControl');
  must(range, 'onPointerUp: commit', 'B19 滑杆松手提交');
  must(range, 'onKeyUp: commit', 'B19 滑杆键盘提交');
  must(range, 'onBlur: commit', 'B19 滑杆失焦提交');
  must(dialogs, "onChange: (v) => setLive('fontSize', v), onCommit: (v) => set('fontSize', v)", 'B19 字号滑杆分离预览与落盘');
  must(dialogs, 'const setLive = ', 'B19 存在只改本地 draft 的 setLive');
}

{
  // A2：从书架打开时保留 requested 的 novel id/title。
  must(dialogs, 'const requestedNovel =', 'A2 保留请求里的另一本书');
  must(dialogs, 'title: String(targetTitle)', 'A2 导出请求使用目标书名');
  must(dialogs, "String(requestedNovel.id || novel.id || '')", 'A2 目标 id 不被当前书覆盖');
}

// ------------------------------------------------------ 92 advice wiring --
const advice = read('client/src/92-advice.js');
must(advice, 'NW.adviceAnchor = { ANCHOR_CTX, anchorQuote, anchorItem, anchorItems, locateQuote };', 'B22 锚点函数可测试');
must(advice, 'const at = locateQuote(item, text);', 'B22 定位回退按上下文');
must(advice, "if (at.found && typeof api.setHighlights === 'function')", 'B22 reveal 校验定位结果');
must(advice, 'api.scrollToRatio(ratio);', 'P2-17 回退使用 scrollToRatio');
mustNot(advice, 'api.getScrollRatio', 'P2-17 不再读 getScrollRatio');

{
  // A4：接受建议失败时回滚并提示；主面板和选择窗口两条路径都要有。
  ok((advice.match(/const acceptingRef = useRef\(\{\}\);/g) || []).length === 2, 'A4 主面板与选择窗口都有接受守卫');
  ok((advice.match(/保存失败：这条建议没有写进数据库，请重试/g) || []).length === 2, 'A4 两处都在没有 DB 行时明确提示');
}

{
  // B20：替换后卡片被接受/拒绝撤走，正文替换仍留一条撤销栏。
  must(advice, 'const orphanApplied = useMemo', 'B20 计算已离场但仍生效的替换');
  must(advice, '已替换正文的撤销', 'B20 撤销栏有可读名称');
  must(advice, 'undoApply({ id: id })', 'B20 撤销栏调用 undoApply');
  const clearAll = between(advice, 'const clearAll = useCallback', 'const foot =');
  mustNot(clearAll, 'setApplied({})', 'B20 清空建议时不丢正文替换的撤销');
}

{
  // P2-1/P2-2：卡片/已接收行不再用 role=button 包真实按钮。
  const panel = between(advice, 'function AcceptedPanel', 'function Advice');
  must(panel, "'aria-label': NW.t('定位到这一处')", 'P2-1 已接收行有真实定位按钮');
  mustNot(panel, "role: 'button'", 'P2-1 已接收行不再声明 role=button');
  mustNot(panel, 'onKeyDown', 'P2-1 已接收行不再自己接键盘');
  const card = between(advice, 'function AdviceCard', 'function AcceptedPanel');
  mustNot(card, 'tabIndex: 0', 'P2-2 可点击卡片不再自行进入 tab 顺序');
  must(card, "'data-kind': 'locate'", 'P2-2 卡片有真实定位按钮');
}

// -------------------------------------------------------------- CSS --
const css = read('client/src/45-dialogs-css.js');
mustNot(css, '.nw-lock-input:focus-visible{outline:2px solid', 'R240 锁屏输入框不再画聚焦外框');
must(css, '.nw-lock-input:focus{outline:none;border-bottom-color:var(--nw-brand);}', 'R240 焦点只保留下划线提示');

// ------------------------------------------------------- 收尾硬化（复审） --
{
  // B26：一个没闭合的坏 `[` 不能把后面的合法块一起吞掉。
  const raw = '[{"quote":"坏块"\n' + JSON.stringify([{ quote: '雨落在青石板上', issue: '意象', advice: '保留' }]);
  const out = parseJsonCase('B26 未闭合的坏块不吞掉后面的合法数组', raw, SOURCE, 1);
  ok(out.items[0].quote === '雨落在青石板上', 'B26 坏块之后的数组仍能生效');
}

{
  // B22：编辑器还没 hydrate、getContent 为空，或老数据没有引文时，按 item 自己的章节偏移高亮。
  ok((advice.split('!at.found && Number(item.start) >= 0').length - 1) === 2, 'B22 编辑器未就绪/无引文时两处都回退到原偏移');
}

{
  // A3/B15：附件读取带失效令牌；换刊/换书后迟到的文件不能写回新信。
  must(dialogs, 'const attachRunRef = useRef(0);', 'B15 附件读取有失效令牌');
  must(dialogs, 'run !== attachRunRef.current', 'B15 换刊后丢弃迟到的附件');
  must(dialogs, 'attachRunRef.current += 1;', 'A3 作废旧信时让附件读取失效');
  must(dialogs, 'preparing || (step >= 3 && (!prepared || prepareError))', 'A3 生成失败时 footer 不渲染确认投稿');
}

// ---------------------------------------------------------------- summary --
console.log('\n' + passed + ' passed, ' + failed + ' failed');
if (failed) {
  console.error('\nFailures:\n- ' + failures.join('\n- '));
  process.exit(1);
}
