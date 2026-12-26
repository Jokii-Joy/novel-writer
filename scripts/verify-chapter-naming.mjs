#!/usr/bin/env node
// 新建章节的默认标题回归：手机端和桌面端都按当前书里的章节数顺延为「第N章」。
// 直接执行真实的 createChapter 实现，不另抄一份编号算法，避免测试和生产逻辑各自漂移。
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const mobileSource = fs.readFileSync(path.join(root, 'mobile', 'app.js'), 'utf8');
const desktopSource = fs.readFileSync(path.join(root, 'client', 'src', '90-app.js'), 'utf8');
const bundle = fs.readFileSync(path.join(root, 'client', 'client.js'), 'utf8');
let passed = 0;
function ok(cond, message) {
  assert.ok(cond, message);
  passed += 1;
  console.log('  ok  ' + message);
}

// ---------------------------------------------------------------------------
// 手机端：取出单文件里的 createChapter，用最小宿主跑真实创建流程。
// ---------------------------------------------------------------------------
const mobileStart = mobileSource.indexOf('  function createChapter() {');
const mobileEnd = mobileSource.indexOf('\n  // signed API client', mobileStart);
assert.ok(mobileStart >= 0 && mobileEnd > mobileStart, '找不到手机端 createChapter');
const mobileEffects = { renders: 0, scrolls: 0, persists: 0, sync: [], history: 0 };
let mobileBook = null;
const mobileState = { bookId: 'mobile-book', chapterId: null, view: 'book', pendingOps: [] };
const mobileContext = {
  state: mobileState,
  findBook(id) { return mobileBook && id === mobileBook.id ? mobileBook : null; },
  randomHex(length) { return 'ab'.repeat(length).slice(0, length); },
  newOpId() { return 'op-' + mobileState.pendingOps.length; },
  pushOrReplaceViewHistory() { mobileEffects.history += 1; },
  render() { mobileEffects.renders += 1; },
  persistNow() { mobileEffects.persists += 1; },
  syncNow(reason) { mobileEffects.sync.push(reason); },
  window: { scrollTo() { mobileEffects.scrolls += 1; } },
};
vm.createContext(mobileContext);
vm.runInContext(
  mobileSource.slice(mobileStart, mobileEnd) + '\nthis.createChapter = createChapter;',
  mobileContext,
);
const createMobileChapter = mobileContext.createChapter;
function resetMobile(chapters, title) {
  mobileBook = { id: 'mobile-book', title: title || '测试书', chapters: chapters || [], updatedAt: 1 };
  mobileState.chapterId = null;
  mobileState.view = 'book';
  mobileState.pendingOps = [];
  mobileEffects.renders = 0;
  mobileEffects.scrolls = 0;
  mobileEffects.persists = 0;
  mobileEffects.sync = [];
  mobileEffects.history = 0;
}

resetMobile([]);
createMobileChapter();
let created = mobileBook.chapters[0];
let op = mobileState.pendingOps[0];
ok(mobileBook.chapters.length === 1 && created.title === '第1章', '手机端空书新建 → 第1章');
ok(created.content === '' && created.order === 1 && created.id === mobileState.chapterId, '手机端新章仍为空正文、排在末尾并打开');
ok(op && op.type === 'createChapter' && op.chapterId === created.id && op.title === '第1章' && op.content === '', '手机端待同步操作携带相同的章节标题');
ok(mobileState.view === 'editor' && mobileEffects.history === 1 && mobileEffects.renders === 1 && mobileEffects.scrolls === 1 && mobileEffects.persists === 1 && mobileEffects.sync.join() === 'create-chapter', '手机端创建后的打开、滚动、落盘与同步流程保持不变');

createMobileChapter();
created = mobileBook.chapters[1];
op = mobileState.pendingOps[1];
ok(created.title === '第2章' && created.order === 2 && op.title === '第2章' && op.chapterId === created.id, '手机端连续新建 → 第2章且待同步标题跟随');
ok(mobileState.pendingOps.map((item) => item.opId).every(Boolean) && new Set(mobileState.pendingOps.map((item) => item.opId)).size === 2, '手机端每次创建仍生成独立的待同步操作');

resetMobile([
  { id: 'c1', title: '第1章', content: '', order: 0 },
  { id: 'c3', title: '第3章', content: '', order: 2 },
]);
createMobileChapter();
created = mobileBook.chapters[2];
op = mobileState.pendingOps[0];
ok(created.title === '第3章' && created.order === 3 && op.title === '第3章', '手机端删除中间章后按当前章节总数命名，而不是沿用旧最大编号');
ok(mobileBook.chapters[0].title === '第1章' && mobileBook.chapters[1].title === '第3章', '手机端新建不改写已有章节标题');

resetMobile([
  { id: 'custom', title: '序章', content: '', order: 5 },
  { id: 'named', title: '远行', content: '', order: 9 },
], '自定义书名');
mobileBook.updatedAt = 10;
createMobileChapter();
created = mobileBook.chapters[2];
op = mobileState.pendingOps[0];
ok(created.title === '第3章' && created.order === 10 && mobileBook.updatedAt > 10, '手机端已有自定义标题时仍按位置顺延，并保留原 order 末尾追加');
ok(op.title === created.title && op.bookId === 'mobile-book' && op.bookTitle === '自定义书名', '手机端待同步操作的标题与书信息一致');

resetMobile([{ id: 'keep', title: '第1章', content: '', order: 0 }]);
mobileState.bookId = 'missing-book';
createMobileChapter();
ok(mobileBook.chapters.length === 1 && mobileState.pendingOps.length === 0 && mobileEffects.persists === 0, '手机端找不到书时不创建、不落盘');
mobileState.bookId = 'mobile-book';

// ---------------------------------------------------------------------------
// 桌面端：从源码取出真实的 createChapter 回调，用最小宿主跑真实创建流程。
// ---------------------------------------------------------------------------
const desktopStart = desktopSource.indexOf('    const createChapter = useCallback(');
const desktopMarker = '      [activeNovelId, chapter, chapters, flushEditor, focusChapterTitleSoon, refreshChapters, pushToast],\n    );';
const desktopEnd = desktopSource.indexOf(desktopMarker, desktopStart);
assert.ok(desktopStart >= 0 && desktopEnd > desktopStart, '找不到桌面端 createChapter');
const desktopEffects = { calls: [], toasts: [], translations: [], refreshed: 0, focused: 0, activeNovelId: null, activeChapterId: null, chapter: null, saveState: null, view: null };
let desktopChapters = [];
let desktopFlush = async () => true;
const desktopContext = {
  useCallback(fn) { return fn; },
  activeNovelId: 'book-a',
  chapter: { novelId: 'book-a' },
  get chapters() { return desktopChapters; },
  flushEditor() { return desktopFlush(); },
  pushToast(message, tone) { desktopEffects.toasts.push({ message, tone }); },
  NW: {
    t(text) { desktopEffects.translations.push(text); return 'translated:' + text; },
    db: {
      async createChapter(novelId, input) {
        desktopEffects.calls.push({ novelId, input: { ...input } });
        return { id: 'chapter-' + desktopEffects.calls.length, novelId, title: input.title, parentId: input.parentId == null ? null : input.parentId };
      },
    },
  },
  aliveRef: { current: true },
  setActiveNovelId(value) { desktopEffects.activeNovelId = value; },
  setActiveChapterId(value) { desktopEffects.activeChapterId = value; },
  setChapter(value) { desktopEffects.chapter = value; },
  setSaveState(value) { desktopEffects.saveState = value; },
  setView(value) { desktopEffects.view = value; },
  focusChapterTitleSoon() { desktopEffects.focused += 1; },
  async refreshChapters() { desktopEffects.refreshed += 1; },
  errText(err, fallback) { return (err && err.message) || fallback; },
};
const desktopSnippet = desktopSource.slice(desktopStart, desktopEnd + desktopMarker.length) + '\nthis.createChapter = createChapter;';
vm.createContext(desktopContext);
vm.runInContext(desktopSnippet, desktopContext);
const createDesktopChapter = desktopContext.createChapter;
function resetDesktop(chapters) {
  desktopChapters = chapters || [];
  desktopEffects.calls = [];
  desktopEffects.toasts = [];
  desktopEffects.translations = [];
  desktopEffects.refreshed = 0;
  desktopEffects.focused = 0;
  desktopEffects.activeNovelId = null;
  desktopEffects.activeChapterId = null;
  desktopEffects.chapter = null;
  desktopEffects.saveState = null;
  desktopEffects.view = null;
  desktopContext.activeNovelId = 'book-a';
  desktopContext.chapter = { novelId: 'book-a' };
  desktopFlush = async () => true;
  desktopContext.aliveRef.current = true;
}

resetDesktop([
  { id: 'a1', novelId: 'book-a', title: '第1章' },
  { id: 'av', novelId: 'book-a', title: '第一卷' },
  { id: 'a2', novelId: 'book-a', title: '旧标题' },
  { id: 'b1', novelId: 'book-b', title: '第9章' },
  { id: 'orphan', novelId: null, title: '没有书' },
]);
await createDesktopChapter(null, 'book-a');
let desktopCall = desktopEffects.calls[0];
ok(desktopEffects.calls.length === 1 && desktopCall.novelId === 'book-a' && desktopCall.input.parentId === null, '桌面端按目标书创建顶层章节');
ok(desktopCall.input.title === '第4章' && desktopEffects.translations.length === 0, '桌面端只数当前书的章节并命名第4章，不受其他书和本地化旧文案影响');
ok(desktopEffects.refreshed === 1 && desktopEffects.activeChapterId === 'chapter-1' && desktopEffects.chapter && desktopEffects.chapter.title === '第4章', '桌面端创建后刷新列表并打开新章节');
ok(desktopEffects.activeNovelId === 'book-a' && desktopEffects.saveState === 'saved' && desktopEffects.view === 'write' && desktopEffects.focused === 1, '桌面端创建后的激活、保存态、编辑视图与标题聚焦保持不变');

resetDesktop([
  { id: 'b1', novelId: 'book-b', title: '序章' },
  { id: 'b2', novelId: 'book-b', title: '尾声' },
  { id: 'a1', novelId: 'book-a', title: '第1章' },
  { id: 'a2', novelId: 'book-a', title: '第2章' },
]);
await createDesktopChapter(null, 'book-b');
desktopCall = desktopEffects.calls[0];
ok(desktopCall.novelId === 'book-b' && desktopCall.input.title === '第3章' && desktopEffects.activeNovelId === 'book-b', '桌面端从书卡为另一本书新建 → 第3章，只按那一本书计数');

resetDesktop([
  { id: 'x2', novelId: 'book-a', title: '现存的第2章' },
]);
desktopContext.activeNovelId = null;
desktopContext.chapter = { id: 'x2', novelId: 'book-a' };
await createDesktopChapter(undefined);
desktopCall = desktopEffects.calls[0];
ok(desktopCall.novelId === 'book-a' && desktopCall.input.title === '第2章' && desktopCall.input.parentId === null, '桌面端未传书号时沿用当前章所属书并顺延为第2章');

resetDesktop([
  { id: 'p', novelId: 'book-a', title: '第一卷' },
  { id: 'a1', novelId: 'book-a', parentId: 'p', title: '第1章' },
]);
await createDesktopChapter('p', 'book-a');
desktopCall = desktopEffects.calls[0];
ok(desktopCall.novelId === 'book-a' && desktopCall.input.parentId === 'p' && desktopCall.input.title === '第3章', '桌面端子章节仍把 parentId 交给数据库，标题按全书当前总数顺延');

resetDesktop([{ id: 'a1', novelId: 'book-a', title: '第1章' }]);
desktopFlush = async () => false;
await createDesktopChapter(null, 'book-a');
ok(desktopEffects.calls.length === 0 && desktopEffects.toasts.length === 1 && desktopEffects.toasts[0].tone === 'error', '桌面端正文落盘失败时仍不新建章节');

resetDesktop([]);
desktopContext.aliveRef.current = false;
await createDesktopChapter(null, 'book-a');
ok(desktopEffects.activeChapterId === null && desktopEffects.view === null, '桌面端组件卸载后不继续切换界面');

// 无章节书自动补第一章也是用户可见的新章节入口。
ok(desktopSource.includes("const created = await NW.db.createChapter(id, { title: '第1章' });"), '桌面端打开空书自动建章使用第1章');
ok(!desktopSource.includes('highest > 0') && !desktopSource.includes('新章节 2'), '桌面端不再保留旧的「新章节 N」编号逻辑');

// 桌面的构建产物随仓库发布，必须和源码一起更新。
ok(bundle.includes("const title = '第' + (bookRows.length + 1) + '章';") && bundle.includes("createChapter(id, { title: '第1章' })"), '桌面端 bundle 已包含新标题逻辑');
ok(!bundle.includes("NW.t('新章节') + (highest > 0"), '桌面端 bundle 不再保留旧的自动编号代码');

console.log('\n新建章节命名：' + passed + ' 项全通过');
