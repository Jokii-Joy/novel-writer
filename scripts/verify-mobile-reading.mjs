import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = fs.readFileSync(path.join(root, 'mobile', 'app.js'), 'utf8');
const start = source.indexOf('(function () {');
const stop = source.indexOf('\n  initTheme();');
if (start < 0 || stop < 0) throw new Error('找不到手机端纯函数区段');
// 只执行声明区，不启动 DOM/同步；直接验证真实界面的渲染与导出函数。
const sandbox = { window: { addEventListener() {} }, document: { addEventListener() {} }, console, setTimeout, clearTimeout, setInterval, clearInterval };
vm.createContext(sandbox);
vm.runInContext(source.slice(start, stop) + '\nwindow.__readingTest = { state, renderShelf, renderBookView, bookStats, latestChapter, exportSnapshot, buildTxtText, buildDocxDocumentXml }; }());', sandbox);
const app = sandbox.window.__readingTest;
let passed = 0;
const failures = [];
function check(name, condition, detail) {
  if (condition) passed += 1;
  else failures.push(name + (detail ? '：' + detail : ''));
}
const chapter = (id, title, content, order) => ({ id, title, content, order });
const seeded = (chapters) => {
  app.state.library = { version: 1, updatedAt: 1, versions: [], books: [{ id: 'b1', title: '长夜', author: '', updatedAt: 1, chapters }] };
  app.state.drafts = {};
  app.state.conflicts = [];
  return app.state.library.books[0];
};
const draft = (bookId, chapterId, content) => ({ bookId, chapterId, chapterTitle: '', content, dirty: true, updatedAt: 2 });

const book = seeded([chapter('c1', '第一章 雪夜', '', 0)]);
app.state.library.versions = [{ id: 'v1', bookId: 'b1', chapterId: 'c1', content: '', kind: 'final' }];
app.state.drafts.c1 = draft('b1', 'c1', '雪停了。');
check('只有一句未同步草稿也计入字数', app.bookStats(book).words === 4, JSON.stringify(app.bookStats(book)));
check('最近正文取未同步草稿', app.latestChapter(book) && app.latestChapter(book).id === 'c1');
const shelf = app.renderShelf();
check('书架简介与总字数显示当前草稿', shelf.includes('雪停了。') && shelf.includes('4 字'), shelf.slice(0, 500));
check('书架不再误报没有正文', !shelf.includes('还没有正文'));
const detail = app.renderBookView(book);
check('章节目录显示当前草稿摘要与字数', detail.includes('4 字 · 雪停了。'));
check('章节目录不再误报没有正文', !detail.includes('还没有正文'));

const snapshot = app.exportSnapshot('b1');
check('导出快照保留真实章节数据', snapshot.chapters.length === 1 && snapshot.chapters[0].title === '第一章 雪夜' && snapshot.chapters[0].content === '雪停了。');
const txt = app.buildTxtText(snapshot);
check('TXT 单章只留书名和正文，不输出章节名', txt.includes('长夜') && txt.includes('雪停了。') && !txt.includes('第一章 雪夜'), txt);
const xml = app.buildDocxDocumentXml(snapshot);
check('DOCX 单章不输出章节标题，书名和正文仍在', xml.includes('长夜') && xml.includes('雪停了。') && !xml.includes('第一章 雪夜'));
check('DOCX 单章不设章节标题样式', !xml.includes('Heading1') && !xml.includes('Heading2') && !xml.includes('Heading3'));

const otherBookDraft = seeded([chapter('c1', '第一章 归途', '', 0)]);
app.state.drafts.c1 = draft('b2', 'c1', '另一本书的草稿');
check('别书的草稿不会串到当前书', !app.renderShelf().includes('另一本书的草稿') && !app.renderBookView(otherBookDraft).includes('另一本书的草稿'));

seeded([chapter('c1', '第一章 雪夜', '第一声钟。', 0), chapter('c2', '第二章 归途', '灯还亮着。', 1)]);
const many = app.exportSnapshot('b1');
const manyTxt = app.buildTxtText(many);
const manyXml = app.buildDocxDocumentXml(many);
check('多章 TXT 仍保留各章标题', manyTxt.includes('第一章 雪夜') && manyTxt.includes('第二章 归途'));
check('多章 DOCX 仍保留各章标题', manyXml.includes('第一章 雪夜') && manyXml.includes('第二章 归途') && manyXml.includes('Heading1'));

if (failures.length) { console.error('正文预览与单章导出失败：\n - ' + failures.join('\n - ')); process.exit(1); }
console.log('  ✓ 正文预览与单章导出：' + passed + ' 项检查通过');
