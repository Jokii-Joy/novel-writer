// 精神空间 R272 · 手机网页版与局域网同步宿主 API 集成检查
// 运行：node scripts/verify-mobile-web.mjs（不依赖浏览器或第三方包，会被 verify-all 自动纳入）
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), 'nw-mobile-test-'));
const { setDataRoot } = await import('file:///' + path.join(root, 'lib', 'paths.js').replace(/\\/g, '/'));
const lanServer = await import('file:///' + path.join(root, 'lib', 'lansync-server.js').replace(/\\/g, '/'));
const lansync = await import('file:///' + path.join(root, 'lib', 'lansync.js').replace(/\\/g, '/'));
setDataRoot(tmp);

const port = 43871;
const base = `http://127.0.0.1:${port}`;
const sha = (t) => crypto.createHash('sha256').update(t, 'utf8').digest('hex');
let passed = 0;
function ok(cond, msg) { assert.ok(cond, msg); passed += 1; if (process.env.NW_TEST_TRACE) console.error('ok', passed, msg); }

async function postJson(url, body, rawHeaders) {
  const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...(rawHeaders || {}) }, body: JSON.stringify(body) });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* ignore */ }
  return { res, json, text };
}

const started = await lanServer.start({ port });
ok(started.ok === true && started.port === port, 'LAN listener starts on test port');
const offer = await lansync.startPairing({ port, address: '127.0.0.1' });
ok(offer.token && offer.payload.startsWith('nw1:'), 'pairing offer created');

// --- static assets
let r = await fetch(base + '/m');
let text = await r.text();
ok(r.status === 200 && /text\/html/.test(r.headers.get('content-type')), 'GET /m serves HTML');
ok(text.includes('精神空间 · 手机版') && /__ASSET_VERSION__/.test(text) === false, 'HTML has version placeholder replaced');
ok((r.headers.get('content-security-policy') || '').includes("script-src 'self'"), 'HTML has CSP');
ok(text.includes('data-theme="light"') && text.includes('interactive-widget=resizes-content'), 'R273 HTML carries theme attribute and keyboard-resize hint');
const etag = r.headers.get('etag');
r = await fetch(base + '/m/app.js');
ok(r.status === 200 && /application\/javascript/.test(r.headers.get('content-type')), 'GET /m/app.js serves JS');
const appJs = await r.text();
ok(appJs.includes('nw-mobile-v1'), 'app.js body served');
ok(appJs.includes('nw-mobile-theme') && appJs.includes('PUNCT_KEYS') && appJs.includes('visualViewport') && appJs.includes('insertPunctuation') && appJs.includes('toggleTheme'), 'R273 day/night theme, punctuation keyboard and visual viewport hooks served');
ok(appJs.includes('is-typing') && appJs.includes('setTyping') && appJs.includes('focusout'), 'R274 punct bar enters typing mode on manuscript focus and leaves on blur');
ok(!appJs.includes('editor-footbar'), 'R273 editor no longer renders the old footer bar');
r = await fetch(base + '/m/style.css', { headers: { 'if-none-match': etag } });
// style has a different etag than html, so this should be 200; now test 304 with its own etag
ok(r.status === 200, 'different ETag returns fresh stylesheet');
const styleText = await r.text();
ok(styleText.includes(':root[data-theme="dark"]') && styleText.includes('.punct-key') && styleText.includes('.shell.is-editor'), 'R273 night theme, full-screen editor and punctuation bar styles served');
ok(styleText.includes('html.is-typing .punct-bar') && styleText.includes('grid-template-columns: repeat(13') && styleText.includes('overflow: hidden'), 'R274 typing bar is a full-width 13-column row with no horizontal scrolling');
const styleTag = r.headers.get('etag');
r = await fetch(base + '/m/style.css', { headers: { 'if-none-match': styleTag } });
ok(r.status === 304, 'If-None-Match returns 304');
r = await fetch(base + '/m/does-not-exist');
ok(r.status === 404, 'unknown mobile asset returns 404');
r = await fetch(base + '/m/../lib/lansync.js');
ok(r.status === 404 || r.status === 400 || r.status === 405, 'path traversal-like request does not leak source');

// --- unauthenticated sync rejected
let p = await postJson(base + '/nw/v1/mobile/sync', { lastRev: '', ops: [] });
ok(p.res.status === 401 && p.json.ok === false, 'unsigned mobile sync rejected');

// --- pairing
p = await postJson(base + '/nw/v1/pair/handshake', { token: offer.token });
ok(p.res.status === 200 && p.json.ok === true && p.json.signature, 'handshake succeeds');
const deviceId = 'mweb_test_' + crypto.randomBytes(4).toString('hex');
p = await postJson(base + '/nw/v1/pair/accept', { token: offer.token, deviceId, deviceName: '测试手机', publicKey: 'test-public', address: '127.0.0.1' });
ok(p.res.status === 200 && p.json.ok === true && typeof p.json.secret === 'string', 'pair accept returns secret');
ok(typeof p.json.rev === 'string' && p.json.rev.startsWith('r'), 'pair accept returns rev');
ok(typeof p.json.serverTime === 'number', 'pair accept returns serverTime');
ok(p.json.library && Array.isArray(p.json.library.books), 'pair accept returns library');
const secret = p.json.secret;
// token is single-use
p = await postJson(base + '/nw/v1/pair/accept', { token: offer.token, deviceId: 'x', deviceName: 'x', publicKey: 'x' });
ok(p.res.status === 410, 'pair token is single-use');

let nonceCounter = 0;
async function signed(payload) {
  const pathName = '/nw/v1/mobile/sync';
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const ts = Date.now();
  const nonce = 'nonce_' + (++nonceCounter) + '_' + crypto.randomBytes(4).toString('hex');
  const material = ['nw-lansync-request-v2', 'POST', pathName, deviceId, String(ts), nonce, body].join('\n');
  const signature = crypto.createHmac('sha256', Buffer.from(secret, 'base64url')).update(material).digest('base64url');
  return postJson(base + pathName, { deviceId, signature, body, ts, nonce, path: pathName, method: 'POST' });
}

// --- initial pull
let res = await signed({ lastRev: '', ops: [] });
ok(res.res.status === 200 && res.json.ok === true, 'signed pull succeeds');
ok(Array.isArray(res.json.library.books) && res.json.unchanged === false, 'initial pull includes library');
let rev = res.json.rev;
ok(rev === p.json.rev || typeof rev === 'string', 'rev present');

// --- create + save
const b1 = 'mbook_test1';
const c1 = 'mchap_test1';
res = await signed({ lastRev: rev, ops: [
  { opId: 'op1', type: 'createBook', bookId: b1, title: '测试书', author: '作者' },
  { opId: 'op2', type: 'createChapter', bookId: b1, bookTitle: '测试书', chapterId: c1, title: '第一章', content: '' },
  { opId: 'op3', type: 'saveChapter', bookId: b1, bookTitle: '测试书', chapterId: c1, chapterTitle: '第一章', baseHash: sha(''), content: '第一段\n第二段' },
] });
ok(res.res.status === 200 && res.json.ok === true, 'create book/chapter + save succeeds');
ok(res.json.results.length === 3 && res.json.results.every((x) => x.status === 'applied'), 'all three ops applied: ' + JSON.stringify(res.json.results));
let book = res.json.library.books.find((b) => b.id === b1);
ok(book && book.title === '测试书' && book.author === '作者' && book.chapters.length === 1, 'book created with one chapter');
ok(book.chapters[0].content === '第一段\n第二段', 'chapter content saved');
ok(res.json.changed === true && res.json.rev !== rev, 'rev changed after operations');
rev = res.json.rev;

// --- idempotent retry returns same
res = await signed({ lastRev: '', ops: [
  { opId: 'op3', type: 'saveChapter', bookId: b1, bookTitle: '测试书', chapterId: c1, chapterTitle: '第一章', baseHash: sha(''), content: '第一段\n第二段' },
] });
ok(res.json.results[0].status === 'same', 'retrying identical save returns same');
book = res.json.library.books.find((b) => b.id === b1);
ok(book.chapters.length === 1, 'idempotent retry creates no conflict copy');

// --- stale save becomes conflict copy
res = await signed({ lastRev: rev, ops: [
  { opId: 'op4', type: 'saveChapter', bookId: b1, bookTitle: '测试书', chapterId: c1, chapterTitle: '第一章', baseHash: sha('旧的版本'), content: '手机另一版本' },
] });
ok(res.json.results[0].status === 'conflict', 'stale save returns conflict');
const conflictId = res.json.results[0].conflictChapterId;
ok(conflictId && conflictId !== c1, 'conflict copy has fresh id');
book = res.json.library.books.find((b) => b.id === b1);
ok(book.chapters.find((c) => c.id === c1).content === '第一段\n第二段', 'original chapter preserved');
const copy = book.chapters.find((c) => c.id === conflictId);
ok(copy && copy.content === '手机另一版本' && copy.title.includes('手机冲突副本'), 'conflict copy holds phone text');
ok(book.chapters.length === 2, 'exactly one conflict copy added');
rev = res.json.rev;

// --- rename chapter & book
res = await signed({ lastRev: rev, ops: [
  { opId: 'op5', type: 'renameChapter', bookId: b1, chapterId: c1, title: '改名后的第一章' },
  { opId: 'op6', type: 'renameBook', bookId: b1, title: '测试书 · 改' },
] });
ok(res.json.results.every((x) => x.status === 'applied'), 'renames applied');
book = res.json.library.books.find((b) => b.id === b1);
ok(book.title === '测试书 · 改' && book.chapters.find((c) => c.id === c1).title === '改名后的第一章', 'renamed values stored');
rev = res.json.rev;

// --- save to a missing chapter → conflict copy in same book
res = await signed({ lastRev: rev, ops: [
  { opId: 'op7', type: 'saveChapter', bookId: b1, bookTitle: '测试书 · 改', chapterId: 'missing_chapter', chapterTitle: '消失的章节', baseHash: sha('x'), content: '不该丢的内容' },
] });
ok(res.json.results[0].status === 'conflict' && res.json.results[0].conflictBookId === b1, 'save to missing chapter creates conflict copy');
book = res.json.library.books.find((b) => b.id === b1);
ok(book.chapters.some((c) => c.content === '不该丢的内容'), 'orphan text rescued in same book');
rev = res.json.rev;

// --- simulate desktop deleting the book, then phone saves → rescued into new book
await lansync.mutateLibrary((working) => {
  const target = working.books.find((b) => b.id === b1);
  target.deleted = true; target.updatedAt = Date.now();
  return { write: true };
});
res = await signed({ lastRev: rev, ops: [
  { opId: 'op8', type: 'saveChapter', bookId: b1, bookTitle: '被删的书', chapterId: c1, chapterTitle: '第一章', baseHash: sha('第一段\n第二段'), content: '删除后手机写的内容' },
] });
const rescue = res.json.results[0];
ok(rescue.status === 'conflict' && rescue.rescued === true && rescue.conflictBookId && rescue.conflictBookId !== b1, 'save to deleted book rescues text into new book');
const rescueBook = res.json.library.books.find((b) => b.id === rescue.conflictBookId);
ok(rescueBook && rescueBook.chapters.some((c) => c.content === '删除后手机写的内容'), 'rescued book contains phone content');
ok(res.json.library.books.find((b) => b.id === b1).deleted === true, 'deleted book stays tombstoned');
rev = res.json.rev;

// --- createChapter in deleted book redirects to rescue book
res = await signed({ lastRev: rev, ops: [
  { opId: 'op9', type: 'createChapter', bookId: b1, bookTitle: '被删的书', chapterId: 'mchap_new', title: '新章', content: '' },
] });
const cc = res.json.results[0];
ok(cc.status === 'applied' && cc.rescued === true && cc.redirectedBookId && cc.redirectedBookId !== b1, 'createChapter in missing book rescues');
rev = res.json.rev;

// --- unchanged pull returns unchanged
res = await signed({ lastRev: rev, ops: [] });
ok(res.json.ok === true && res.json.unchanged === true && !('library' in res.json), 'pull with current rev returns unchanged and no library');

// --- invalid ops produce per-op errors, not a failed batch
res = await signed({ lastRev: rev, ops: [
  { opId: 'bad1', type: 'nonsense' },
  { opId: 'bad2', type: 'saveChapter', bookId: rescue.conflictBookId, chapterId: 'x', content: 'x'.repeat(2000001) },
] });
ok(res.json.ok === true && res.json.results[0].status === 'error' && res.json.results[0].code === 'bad-op', 'unknown op returns error result');
ok(res.json.results[1].status === 'error' && res.json.results[1].code === 'content-too-large', 'oversized chapter rejected');
rev = res.json.rev || rev;

// --- backups written
const backups = await fsp.readdir(path.join(tmp, 'mobile-backups'));
ok(backups.some((n) => n.startsWith('mobile-safety-latest.')), 'safety backup exists: ' + backups.join(','));

// --- replay protection: resend same signed wrapper
const pathName = '/nw/v1/mobile/sync';
const body = Buffer.from(JSON.stringify({ lastRev: rev, ops: [] }), 'utf8').toString('base64url');
const ts = Date.now();
const nonce = 'replay_' + crypto.randomBytes(4).toString('hex');
const material = ['nw-lansync-request-v2', 'POST', pathName, deviceId, String(ts), nonce, body].join('\n');
const signature = crypto.createHmac('sha256', Buffer.from(secret, 'base64url')).update(material).digest('base64url');
const wrapper = { deviceId, signature, body, ts, nonce, path: pathName, method: 'POST' };
let rr = await postJson(base + pathName, wrapper);
ok(rr.res.status === 200 && rr.json.ok === true, 'fresh signed request accepted');
rr = await postJson(base + pathName, wrapper);
ok(rr.res.status === 401 && /replay|重放/.test(rr.json.message || ''), 'identical signed request is rejected as replay');

lanServer.stop();
await fsp.rm(tmp, { recursive: true, force: true });
console.log(`mobile API integration checks passed: ${passed}`);
