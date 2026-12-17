#!/usr/bin/env node
// R246: the client's LAN sync / pairing wrappers (NW.io.sync.push / pull, NW.io.pair.info).
//
// Why this exists: those three wrappers were lost in a refactor while 90-app.js
// kept calling them every six seconds — each call threw TypeError inside a catch
// and the pairing page never left 「未启动」. Restoring a wrapper is not enough:
// the request has to match the host contract. 90-app passes an *array* of books
// to sync.push, but the host's normalizeLibrary() only reads `raw.books`, so an
// unwrapped array was silently treated as an empty library (the phone received
// nothing). This script loads 30-io.js with a fake fetch, calls the wrappers,
// checks the method name + JSON body they send, and feeds that body through the
// real host normalizeLibrary() to prove the two halves agree.
//
// Usage: node scripts/verify-io-sync.mjs        (exits 1 on any mismatch)
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const src = readFileSync(join(root, 'client', 'src', '30-io.js'), 'utf8');
const { normalizeLibrary } = await import(pathToFileURL(join(root, 'lib', 'lansync.js')).href);

const requests = [];
const document = { baseURI: 'http://127.0.0.1:64344/', createElement() { throw new Error('not used'); }, body: null };
function fakeFetch(url, init) {
  let body = null;
  try { body = JSON.parse(init && init.body != null ? init.body : 'null'); } catch (err) { body = Symbol('unparsable'); }
  requests.push({ url: String(url), method: init && init.method, body });
  return Promise.resolve({ ok: true, status: 200, text: async () => JSON.stringify({ ok: true, data: { echo: requests.length } }) });
}
const NW = { format: {}, db: {}, version: 'test', t: (s) => s };
const factory = new Function(
  'NW', 'window', 'document', 'location', 'fetch', 'URL', 'AbortController', 'setTimeout', 'clearTimeout', 'navigator', 'localStorage',
  src + '\nreturn NW;',
);
const loaded = factory(NW, {}, document, { href: document.baseURI }, fakeFetch, URL, AbortController, setTimeout, clearTimeout, { userAgent: 'test' }, { getItem() { return null; }, setItem() {} });

const problems = [];
let passed = 0;
function check(name, ok, detail) {
  if (ok) { passed += 1; return; }
  problems.push(detail ? `${name} — ${detail}` : name);
}
function lastRequest() { return requests[requests.length - 1]; }

check('30-io 暴露 NW.io.sync.push', loaded && loaded.io && loaded.io.sync && typeof loaded.io.sync.push === 'function');
check('30-io 暴露 NW.io.sync.pull', loaded && loaded.io && loaded.io.sync && typeof loaded.io.sync.pull === 'function');
check('30-io 暴露 NW.io.pair.info', loaded && loaded.io && loaded.io.pair && typeof loaded.io.pair.info === 'function');

const sample = [{ id: 'b1', title: '长夜将尽', author: '', updatedAt: 1700000000000, deleted: false, chapters: [{ id: 'c1', title: '第一章', content: '雪是后半夜落下来的。', order: 0 }] }];

// 1) sync.push must take the caller's array (90-app.js:2454) and wrap it as { books }.
const pushResult = await loaded.io.sync.push(sample);
let req = lastRequest();
check('sync.push 方法名', req && req.url.endsWith('/novel-writer/api/sync.push'), req && req.url);
check('sync.push 为 POST', req && req.method === 'POST', req && req.method);
check('sync.push 数组入参被包成 { books }', req && req.body && Array.isArray(req.body.books) && req.body.books.length === 1, JSON.stringify(req && req.body).slice(0, 160));
check('宿主 normalizeLibrary 能接受该请求体', req && normalizeLibrary(req.body).books.length === 1, req && JSON.stringify(normalizeLibrary(req.body)));
check('sync.push 返回解析后的 data', pushResult && pushResult.echo === 1, JSON.stringify(pushResult));

// 2) An already-wrapped payload is passed through unchanged (no double wrapping).
await loaded.io.sync.push({ books: sample, note: 'x' });
req = lastRequest();
check('sync.push 对象入参透传', req && req.body && Array.isArray(req.body.books) && req.body.note === 'x' && !req.body.books[0].books, JSON.stringify(req && req.body).slice(0, 160));

// 3) sync.pull: no arguments, empty object body.
const pullResult = await loaded.io.sync.pull();
req = lastRequest();
check('sync.pull 方法名', req && req.url.endsWith('/novel-writer/api/sync.pull'), req && req.url);
check('sync.pull 请求体为 {}', req && req.body && typeof req.body === 'object' && !Array.isArray(req.body) && Object.keys(req.body).length === 0, JSON.stringify(req && req.body));
check('sync.pull 返回解析后的 data', pullResult && pullResult.echo === 3, JSON.stringify(pullResult));

// 4) pair.info: no arguments, empty object body.
const infoResult = await loaded.io.pair.info();
req = lastRequest();
check('pair.info 方法名', req && req.url.endsWith('/novel-writer/api/pair.info'), req && req.url);
check('pair.info 请求体为 {}', req && req.body && typeof req.body === 'object' && !Array.isArray(req.body) && Object.keys(req.body).length === 0, JSON.stringify(req && req.body));
check('pair.info 返回解析后的 data', infoResult && infoResult.echo === 4, JSON.stringify(infoResult));

if (problems.length > 0) {
  console.error(`verify-io-sync: FAILED — ${problems.length} problem(s)`);
  for (const line of problems) console.error('  ✗ ' + line);
  process.exit(1);
}
console.log(`verify-io-sync: ok (${passed} checks passed)`);
