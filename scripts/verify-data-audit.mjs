#!/usr/bin/env node
/**
 * verify-data-audit.mjs — regression checks for the data-layer audit (R228).
 *
 * Plain Node, no dependencies. The client half is a set of IIFE fragments that
 * expect the browser; every fragment is evaluated with a `new Function` whose
 * parameters stand in for the globals it touches (the same trick as
 * verify-restore.mjs / verify-crypto-recovery.mjs), plus a tiny in-memory
 * IndexedDB so the write/restore paths can be exercised for real.
 *
 * Covers:
 *   A7  GBK/GB18030 text import decodes correctly instead of becoming U+FFFD
 *   B1  dump() refuses to emit a snapshot when a store read failed
 *   B1  planRestore() treats `partial` snapshots as "not carried"
 *   B2  saving while locked throws instead of silently dropping the buffer
 *   B3  delete/restore report a failed writeBatch as a failure
 *   B4  setPassword() surfaces a failed host mirror but stays usable locally
 *   B5  encryption configured + cold key never persists plaintext
 *   A10 decryptAllStrict()/encryptAllStrict() report {done, failed, skipped}
 *   B21 unary api() accepts an AbortSignal and normalizes the abort error
 *   P2-14 streaming aborts normalize, cancel the reader and time out
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'client', 'src');
const readSrc = (name) => readFileSync(join(SRC, name), 'utf8');

const dbCode = readSrc('10-db.js');
const cryptoCode = readSrc('15-crypto.js');
const ioCode = readSrc('30-io.js');

let passed = 0;
let failed = 0;

function check(name, ok, detail) {
  if (ok) {
    passed += 1;
    console.log('ok   ' + name);
  } else {
    failed += 1;
    console.log('FAIL ' + name + (detail ? ' — ' + detail : ''));
  }
}

async function expectReject(name, promise, test, detail) {
  try {
    await promise;
    check(name, false, 'resolved, expected a rejection' + (detail ? ' (' + detail + ')' : ''));
    return null;
  } catch (err) {
    check(name, !test || test(err), (err && (err.message || err.name)) || String(err));
    return err;
  }
}

/* ------------------------------------------------------------------------- */
/* A tiny in-memory IndexedDB                                                 */
/* ------------------------------------------------------------------------- */

const DB_STORES = ['novels', 'chapters', 'versions', 'trash', 'settings', 'notes', 'marks', 'revisions', 'lore'];

function createFakeIDB() {
  const rows = new Map();
  const created = new Set();
  const failReads = new Set();
  const failWrites = new Set();

  function ensure(name) {
    if (!rows.has(name)) rows.set(name, new Map());
  }

  function makeTx(scope) {
    const tx = { error: null, aborted: false, pending: 0, _done: false, _timer: null };
    function finish() {
      if (tx._done) return;
      tx._done = true;
      if (tx.oncomplete) tx.oncomplete();
    }
    tx._timer = setTimeout(function () {
      if (tx._done) return;
      if (tx.pending === 0) finish();
      else tx._timer = null;
    }, 0);
    tx.leave = function leave() {
      if (tx.pending > 0) tx.pending -= 1;
      if (tx.pending === 0 && !tx._done && tx._timer === null) setTimeout(finish, 0);
    };
    tx.objectStore = function (name) {
      if (scope.indexOf(name) < 0) throw new Error('store not in transaction scope: ' + name);
      return storeHandle(name, tx);
    };
    tx.abort = function abort() {
      if (tx._done) return;
      tx._done = true;
      clearTimeout(tx._timer);
      tx.error = new Error('写入中止');
      setTimeout(function () {
        if (tx.onabort) tx.onabort();
      }, 0);
    };
    return tx;
  }

  function readRequest(name, tx, produce) {
    if (tx) tx.pending += 1;
    const req = {};
    setTimeout(function () {
      try {
        if (failReads.has(name)) throw new Error('fake read failure: ' + name);
        ensure(name);
        req.result = produce();
        if (req.onsuccess) req.onsuccess();
      } catch (err) {
        req.error = err;
        if (req.onerror) req.onerror();
      } finally {
        if (tx) tx.leave();
      }
    }, 0);
    return req;
  }

  function storeHandle(name, tx) {
    return {
      get: (key) => readRequest(name, tx, () => rows.get(name).get(key)),
      getAll: () => readRequest(name, tx, () => Array.from(rows.get(name).values())),
      put(value) {
        if (failWrites.has(name)) {
          const err = new Error('QuotaExceededError: fake write failure');
          err.name = 'QuotaExceededError';
          throw err;
        }
        if (!value || typeof value !== 'object') throw new Error('put expects an object');
        ensure(name);
        rows.get(name).set(value.id !== undefined ? value.id : value.key, value);
      },
      delete(key) {
        if (failWrites.has(name)) throw new Error('fake write failure');
        ensure(name);
        rows.get(name).delete(key);
      },
      clear() {
        if (failWrites.has(name)) throw new Error('fake write failure');
        ensure(name);
        rows.get(name).clear();
      },
      createIndex() {},
      index(indexName) {
        return {
          getAll(key) {
            return readRequest(name, tx, () =>
              Array.from(rows.get(name).values()).filter((row) => row && row[indexName] === key),
            );
          },
        };
      },
    };
  }

  function dbHandle() {
    return {
      objectStoreNames: { contains: (name) => created.has(name) },
      createObjectStore(name) {
        created.add(name);
        ensure(name);
        return storeHandle(name, null);
      },
      transaction(names) {
        const scope = Array.isArray(names) ? names : [names];
        for (let i = 0; i < scope.length; i += 1) ensure(scope[i]);
        return makeTx(scope);
      },
      close() {},
    };
  }

  const indexedDB = {
    open() {
      const request = {};
      setTimeout(function () {
        request.result = dbHandle();
        request.transaction = { abort() {} };
        if (request.onupgradeneeded) request.onupgradeneeded();
        if (request.onsuccess) request.onsuccess();
      }, 0);
      return request;
    },
  };

  return {
    indexedDB,
    failReads,
    failWrites,
    seed(store, list) {
      ensure(store);
      for (let i = 0; i < list.length; i += 1) {
        const row = list[i];
        rows.get(store).set(row.id !== undefined ? row.id : row.key, row);
      }
    },
    get(store, key) {
      ensure(store);
      return rows.get(store).get(key);
    },
    all(store) {
      ensure(store);
      return Array.from(rows.get(store).values());
    },
  };
}

/* ------------------------------------------------------------------------- */
/* 10-db.js                                                                   */
/* ------------------------------------------------------------------------- */

function makeDbEnv(options) {
  const opts = options || {};
  const fake = createFakeIDB();
  const state = {
    unlocked: opts.unlocked === true,
    hasPassword: opts.hasPassword !== false,
  };
  const crypto = {
    isUnlocked: () => state.unlocked,
    hasPassword: async () => state.hasPassword,
    isEncrypted: (value) => typeof value === 'string' && value.indexOf('enc:v1:') === 0,
    encryptionOn: async () => state.unlocked,
    encryptText: async (text) => {
      if (!state.unlocked) {
        const err = new Error('已锁定，无法加密');
        err.code = 'locked';
        throw err;
      }
      if (String(text) === 'bad') throw new Error('无法加密这一行');
      return 'enc:v1:' + Buffer.from(String(text), 'utf8').toString('base64');
    },
    decryptText: async (value) => {
      if (!state.unlocked) {
        const err = new Error('已锁定，无法解密');
        err.code = 'locked';
        throw err;
      }
      const body = String(value).slice('enc:v1:'.length);
      if (body === 'BAD') throw new Error('认证失败');
      return Buffer.from(body, 'base64').toString('utf8');
    },
  };
  const NW = {
    crypto,
    format: { wordCount: (text) => String(text == null ? '' : text).replace(/\s+/g, '').length },
  };
  new Function('NW', 'window', 'indexedDB', dbCode)(NW, undefined, fake.indexedDB);
  if (opts.seed) opts.seed(fake, state);
  fake.seed('settings', [{ key: 'app', value: Object.assign({ encryption: true }, opts.settings || {}) }]);
  return { fake, state, NW, ready: NW.db.init() };
}

const cipher = (text) => 'enc:v1:' + Buffer.from(text, 'utf8').toString('base64');

async function testDump() {
  const env = await makeDbEnv({
    seed(fake) {
      fake.seed('novels', [{ id: 'n1', title: '书', updatedAt: 1 }]);
      fake.seed('chapters', [{ id: 'c1', novelId: 'n1', content: '正文', updatedAt: 1 }]);
    },
    ready: undefined,
  });
  await env.ready;
  const snap = await env.NW.db.dump();
  const keys = ['novels', 'chapters', 'versions', 'trash', 'settings', 'marks', 'revisions', 'lore'];
  check('B1 dump 返回完整的 8 个数据桶', keys.every((key) => key in snap), JSON.stringify(Object.keys(snap)));
  check('B1 dump 带上了小说与章节', snap.novels.length === 1 && snap.chapters.length === 1);

  env.fake.failReads.add('marks');
  await expectReject(
    'B1 读失败时 dump 拒绝导出（不再伪造空备份）',
    env.NW.db.dump(),
    (err) => /导出备份失败/.test(err.message),
  );
  env.fake.failReads.delete('marks');
}

async function testPlanRestore() {
  const env = await makeDbEnv();
  await env.ready;
  const allPartial = env.NW.db.planRestore(
    { partial: true, novels: [], chapters: [{ id: 'c' }] },
    DB_STORES,
    'app',
  );
  check(
    'B1 partial:true 的快照不清空任何 store',
    allPartial.length === DB_STORES.length && allPartial.every((row) => row.carried === false),
  );

  const onePartial = env.NW.db.planRestore(
    { partial: ['chapters'], novels: [{ id: 'n' }], chapters: [] },
    DB_STORES,
    'app',
  );
  const byStore = {};
  onePartial.forEach((row) => {
    byStore[row.store] = row;
  });
  check('B1 partial:[chapters] 只跳过该 store', byStore.novels.carried === true && byStore.chapters.carried === false);

  const missing = env.NW.db.planRestore({ novels: [] }, DB_STORES, 'app');
  check(
    'B1 缺失的 store 一律保留（不当作空）',
    missing.every((row) => (row.store === 'novels' ? row.carried === true : row.carried === false)),
  );
}

async function testDeletes() {
  const env = await makeDbEnv({
    seed(fake) {
      fake.seed('novels', [{ id: 'n1', title: '书', updatedAt: 1 }]);
      fake.seed('chapters', [{ id: 'c1', novelId: 'n1', title: '第一章', content: '正文', updatedAt: 1 }]);
    },
  });
  await env.ready;

  env.fake.failWrites.add('trash');
  await expectReject(
    'B3 deleteNovel 写入失败时抛错',
    env.NW.db.deleteNovel('n1'),
    (err) => /删除小说失败/.test(err.message),
  );
  check('B3 deleteNovel 失败后小说仍在', !!env.fake.get('novels', 'n1'));
  env.fake.failWrites.delete('trash');

  const trashId = await env.NW.db.deleteNovel('n1');
  check('B3 deleteNovel 成功返回回收站 id', typeof trashId === 'string' && trashId.indexOf('trash_') === 0);

  env.fake.failWrites.add('chapters');
  await expectReject(
    'B3 restoreTrash 写入失败时抛错',
    env.NW.db.restoreTrash(trashId),
    (err) => /恢复失败/.test(err.message),
  );
  env.fake.failWrites.delete('chapters');

  await env.NW.db.restoreTrash(trashId);
  check('B3 restoreTrash 成功后小说回来了', !!env.fake.get('novels', 'n1'));
  check('B3 restoreTrash 成功后回收站清掉该行', !env.fake.get('trash', trashId));

  env.fake.seed('trash', [{ id: 'trash_x', kind: 'novel', payload: {} }]);
  env.fake.failWrites.add('trash');
  await expectReject(
    'B3 emptyTrash 写入失败时抛错',
    env.NW.db.emptyTrash(),
    (err) => /清空回收站失败/.test(err.message),
  );
  env.fake.failWrites.delete('trash');
}

async function testLockedSave() {
  const env = await makeDbEnv({
    unlocked: false,
    seed(fake) {
      fake.seed('novels', [{ id: 'n1', title: '书', updatedAt: 1 }]);
      fake.seed('chapters', [
        { id: 'c2', novelId: 'n1', content: cipher('旧密文'), wordCount: 3, updatedAt: 1 },
      ]);
    },
  });
  await env.ready;

  await expectReject(
    'B2 锁定状态保存密文章节会抛错（不再假装已保存）',
    env.NW.db.saveChapterContent('c2', '新文本'),
    (err) => err.code === 'locked',
  );
  check('B2 锁定保存未覆盖密文', env.fake.get('chapters', 'c2').content === cipher('旧密文'));
}

async function testColdKeyPlaintext() {
  const env = await makeDbEnv({
    unlocked: false,
    seed(fake) {
      fake.seed('novels', [{ id: 'n1', title: '书', updatedAt: 1 }]);
      fake.seed('chapters', [{ id: 'c3', novelId: 'n1', content: '明文旧稿', wordCount: 4, updatedAt: 1 }]);
    },
  });
  await env.ready;

  const err = await expectReject(
    'B5 加密已配置但密钥冷时拒绝明文落盘',
    env.NW.db.saveChapterContent('c3', '新明文'),
    (e) => e.code === 'encrypt-unavailable',
  );
  check('B5 拒绝后磁盘上仍是原明文（没有被替换/抹空）', env.fake.get('chapters', 'c3').content === '明文旧稿', err && err.message);

  env.state.unlocked = true;
  await env.NW.db.saveChapterContent('c3', '新明文');
  const stored = env.fake.get('chapters', 'c3').content;
  check('B5 解锁后写入是密文', String(stored).indexOf('enc:v1:') === 0, String(stored));
}

async function testDecryptReports() {
  const seed = (fake) => {
    fake.seed('novels', [{ id: 'n1', title: '书', updatedAt: 1 }]);
    fake.seed('chapters', [
      { id: 'c4', novelId: 'n1', content: cipher('第一段'), updatedAt: 1 },
      { id: 'c5', novelId: 'n1', content: 'enc:v1:BAD', updatedAt: 1 },
      { id: 'c6', novelId: 'n1', content: '本来就是明文', updatedAt: 1 },
    ]);
  };

  const cold = await makeDbEnv({ unlocked: false, seed });
  await cold.ready;
  check('A10 旧 decryptAll() 锁定时仍返回 0', (await cold.NW.db.decryptAll()) === 0);
  await expectReject(
    'A10 decryptAllStrict() 锁定时明确拒绝',
    cold.NW.db.decryptAllStrict(),
    (err) => err.code === 'locked',
  );

  const warm = await makeDbEnv({ unlocked: true, seed });
  await warm.ready;
  const report = await warm.NW.db.decryptAllStrict();
  check(
    'A10 decryptAllStrict() 报告 {done:1, failed:1, skipped:1}',
    report.done === 1 && report.failed === 1 && report.skipped === 1,
    JSON.stringify(report),
  );
  check('A10 成功行还原为明文', warm.fake.get('chapters', 'c4').content === '第一段');
  check('A10 失败行保留密文（不抹掉）', warm.fake.get('chapters', 'c5').content === 'enc:v1:BAD');
  check('A10 明文行原样跳过', warm.fake.get('chapters', 'c6').content === '本来就是明文');

  const legacy = await makeDbEnv({ unlocked: true, seed });
  await legacy.ready;
  check('A10 旧 decryptAll() 仍返回成功条数', (await legacy.NW.db.decryptAll()) === 1);
}

async function testEncryptReports() {
  const seed = (fake) => {
    fake.seed('novels', [{ id: 'n1', title: '书', updatedAt: 1 }]);
    fake.seed('chapters', [
      { id: 'p1', novelId: 'n1', content: '第一段', updatedAt: 1 },
      { id: 'p2', novelId: 'n1', content: 'bad', updatedAt: 1 },
      { id: 'p3', novelId: 'n1', content: '', updatedAt: 1 },
      { id: 'p4', novelId: 'n1', content: cipher('早已加密'), updatedAt: 1 },
    ]);
  };

  const env = await makeDbEnv({ unlocked: true, seed });
  await env.ready;
  const report = await env.NW.db.encryptAllStrict();
  check(
    'A10 encryptAllStrict() 报告 {done:1, failed:1, skipped:2}',
    report.done === 1 && report.failed === 1 && report.skipped === 2,
    JSON.stringify(report),
  );
  check('A10 加密成功行变成密文', String(env.fake.get('chapters', 'p1').content).indexOf('enc:v1:') === 0);
  check('A10 加密失败行保持明文（交给调用方决策）', env.fake.get('chapters', 'p2').content === 'bad');

  const legacy = await makeDbEnv({ unlocked: true, seed });
  await legacy.ready;
  check('A10 旧 encryptAll() 仍返回成功条数', (await legacy.NW.db.encryptAll()) === 1);
}

/* ------------------------------------------------------------------------- */
/* 15-crypto.js                                                               */
/* ------------------------------------------------------------------------- */

function createLocalStorage() {
  const data = new Map();
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
    clear: () => data.clear(),
    _data: data,
  };
}

function makeCryptoEnv(hostSave) {
  const storage = createLocalStorage();
  const save = hostSave || (async () => {});
  const NW = {
    io: {
      crypto: {
        save: (...args) => save(...args),
        state: async () => null,
        clear: async () => {},
      },
    },
  };
  new Function('NW', 'localStorage', 'crypto', 'TextEncoder', 'TextDecoder', 'btoa', 'atob', cryptoCode)(
    NW,
    storage,
    globalThis.crypto,
    TextEncoder,
    TextDecoder,
    btoa,
    atob,
  );
  return { NW, storage };
}

async function testSetPasswordMirror() {
  const failing = makeCryptoEnv(async () => {
    throw new Error('宿主写入失败');
  });
  const err = await expectReject(
    'B4 setPassword 宿主镜像失败时抛错（不冒充成功）',
    failing.NW.crypto.setPassword('pw-123456'),
    (e) => e.code === 'host-mirror' && e.localOnly === true,
  );
  check('B4 失败后密码仍在本机可用（可锁定）', failing.NW.crypto.isUnlocked() === true);
  check('B4 失败后本地 salt/verifier 已写入', !!failing.storage.getItem('nw.pwd.salt') && !!failing.storage.getItem('nw.pwd.verifier'));
  const sealed = await failing.NW.crypto.encryptText('内容');
  check('B4 失败后仍能用本地密钥加密', typeof sealed === 'string' && sealed.indexOf('enc:v1:') === 0, err && err.message);

  let saves = 0;
  const ok = makeCryptoEnv(async () => {
    saves += 1;
  });
  await ok.NW.crypto.setPassword('pw-123456');
  check('B4 宿主可写时 setPassword 成功并只镜像一次', saves === 1, String(saves));

  const absent = makeCryptoEnv(null);
  absent.NW.io = {};
  await absent.NW.crypto.setPassword('pw-123456');
  check('B4 无宿主 crypto 接口时 setPassword 不受影响', absent.NW.crypto.isUnlocked() === true);

  const rotating = makeCryptoEnv(async () => {});
  await rotating.NW.crypto.setPassword('old-pass');
  rotating.NW.io.crypto.save = async () => {
    throw new Error('宿主写入失败');
  };
  await expectReject(
    'B4 changePassword 传播 host-mirror 而不是报「旧密码错误」',
    rotating.NW.crypto.changePassword('old-pass', 'new-pass'),
    (e) => e.code === 'host-mirror',
  );
  check('B4 轮换失败后新密码已在本机生效', (await rotating.NW.crypto.verifyPassword('new-pass')) === true);
  check('B4 轮换失败后旧密码已失效', (await rotating.NW.crypto.verifyPassword('old-pass')) === false);
}

/* ------------------------------------------------------------------------- */
/* 30-io.js                                                                   */
/* ------------------------------------------------------------------------- */

function makeIoEnv(options) {
  const opts = options || {};
  const NW = {
    t: (text) => text,
    io: {},
    db: {},
    format: {
      autoChapterSplit: (text, stem) => [{ title: stem || '正文', content: text }],
      markdownToPlain: (text) => text,
      wordCount: (text) => String(text == null ? '' : text).length,
    },
  };
  const fetcher = opts.fetch || (() => Promise.reject(new Error('unexpected fetch')));
  const timer = opts.setTimeout || setTimeout;
  new Function(
    'NW',
    'window',
    'document',
    'localStorage',
    'indexedDB',
    'fetch',
    'FileReader',
    'Blob',
    'URL',
    'location',
    'navigator',
    'setTimeout',
    'clearTimeout',
    'AbortController',
    'TextDecoder',
    'TextEncoder',
    'btoa',
    'atob',
    'crypto',
    ioCode,
  )(
    NW,
    undefined,
    undefined,
    undefined,
    undefined,
    fetcher,
    undefined,
    Blob,
    URL,
    { href: 'http://localhost/' },
    undefined,
    timer,
    clearTimeout,
    AbortController,
    TextDecoder,
    TextEncoder,
    btoa,
    atob,
    globalThis.crypto,
  );
  return { NW };
}

function bytesOf(text) {
  return new TextEncoder().encode(text);
}

function fileWith(name, bytes) {
  return {
    name,
    arrayBuffer: async () =>
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  };
}

async function testImportEncoding() {
  const env = makeIoEnv({});
  const gbkBytes = Uint8Array.from([0xd6, 0xd0, 0xce, 0xc4, 0xb2, 0xe2, 0xca, 0xd4]); // 中文测试
  const gbk = await env.NW.io.importFile(fileWith('gbk.txt', gbkBytes));
  check('A7 GBK 文本按 GB18030 解码', gbk.chapters[0].content.indexOf('中文测试') >= 0, gbk.chapters[0].content);

  const utf8Text = '第一章 中文测试';
  const utf8 = await env.NW.io.importFile(fileWith('utf8.txt', bytesOf(utf8Text)));
  check('A7 UTF-8 文本仍原样导入（不被误判）', utf8.chapters[0].content === utf8Text, utf8.chapters[0].content);

  const md = await env.NW.io.importFile(fileWith('novel.md', bytesOf('# 标题\n正文')));
  check('A7 markdown 走同一解码路径', md.chapters[0].content === '# 标题\n正文');

  let bad = null;
  try {
    await env.NW.io.importFile({ name: 'bad.txt', arrayBuffer: async () => Uint8Array.from([0xff, 0xfe, 0x00]).buffer });
  } catch (err) {
    bad = err;
  }
  check('A7 无法解码的字节会被拒绝而不是导入乱码', !!bad, bad && bad.message);
}

function abortableFetch() {
  return (url, init) => {
    const signal = init && init.signal;
    return new Promise((resolve, reject) => {
      if (!signal) return; // a request without a signal never settles in these tests
      const fail = () => {
        const err = new Error('The operation was aborted');
        err.name = 'AbortError';
        reject(err);
      };
      if (signal.aborted) fail();
      else signal.addEventListener('abort', fail, { once: true });
    });
  };
}

function modelsResponse() {
  return new Response(
    JSON.stringify({
      ok: true,
      data: { models: [], current: { provider: 'prov', model: 'mod' } },
    }),
    { status: 200, headers: { 'content-type': 'application/json' } },
  );
}

async function testUnaryAbort() {
  const env = makeIoEnv({ fetch: abortableFetch() });

  const controller = new AbortController();
  const pending = env.NW.api('revise', { text: 'x' }, { signal: controller.signal, timeoutMs: 5000 });
  setTimeout(() => controller.abort(), 10);
  await expectReject('B21 api() 外部 AbortSignal 中止后 code:aborted', pending, (err) => err.code === 'aborted');

  const early = new AbortController();
  early.abort();
  await expectReject(
    'B21 传入已中止的 signal 立即拒绝',
    env.NW.api('revise', {}, { signal: early.signal, timeoutMs: 5000 }),
    (err) => err.code === 'aborted',
  );

  const viaRevise = new AbortController();
  const reviseCall = env.NW.ai.revise({ text: 'x', signal: viaRevise.signal });
  setTimeout(() => viaRevise.abort(), 10);
  await expectReject('B21 revise(input.signal) 透传并归一化中止', reviseCall, (err) => err.code === 'aborted');
}

async function testReviseSafeAbortSkipsPicker() {
  let asked = 0;
  const env = makeIoEnv({
    fetch: (url, init) => {
      if (String(url).indexOf('models') >= 0) return Promise.resolve(modelsResponse());
      return abortableFetch()(url, init);
    },
  });
  env.NW.askModel = async () => {
    asked += 1;
    return { provider: 'other', model: 'other-model' };
  };

  const controller = new AbortController();
  const call = env.NW.ai.reviseSafe({ text: 'x', provider: 'prov', model: 'mod', signal: controller.signal });
  setTimeout(() => controller.abort(), 25);
  await expectReject('B21 reviseSafe 取消后直接拒绝', call, (err) => err.code === 'aborted');
  check('B21 取消不会弹出换模型重试（askModel 未被调用）', asked === 0, String(asked));
}

function streamingFetch(controllerSetup) {
  return (url, init) => {
    const signal = init && init.signal;
    const encoder = new TextEncoder();
    let source = null;
    const stream = new ReadableStream({
      start(c) {
        source = c;
        c.enqueue(encoder.encode('{"type":"progress"}\n'));
      },
      cancel() {
        if (controllerSetup && controllerSetup.onCancel) controllerSetup.onCancel();
      },
    });
    if (signal && controllerSetup && controllerSetup.abort) {
      signal.addEventListener(
        'abort',
        () => {
          const err = new Error('The operation was aborted');
          err.name = 'AbortError';
          try {
            source.error(err);
          } catch (e) {
            /* already closed */
          }
        },
        { once: true },
      );
    }
    return Promise.resolve(
      new Response(stream, { status: 200, headers: { 'content-type': 'application/x-ndjson' } }),
    );
  };
}

function fakeReaderFetch(reader) {
  return () =>
    Promise.resolve({
      ok: true,
      status: 200,
      headers: { get: () => 'application/x-ndjson' },
      body: { getReader: () => reader },
      text: async () => '',
    });
}

async function testStreamAbort() {
  const events = [];
  const env = makeIoEnv({ fetch: streamingFetch({ abort: true }) });
  const controller = new AbortController();
  const call = env.NW.ai.reviseSelectionStream(
    { text: '一段选中文本' },
    { signal: controller.signal, onEvent: (event) => events.push(event) },
  );
  setTimeout(() => controller.abort(), 25);
  await expectReject('P2-14 流式中止归一化为 code:aborted', call, (err) => err.code === 'aborted');
  check('P2-14 中止前已送达 progress 事件', events.length >= 1, JSON.stringify(events));

  let abortedCancels = 0;
  const abortedReader = {
    read() {
      const err = new Error('The operation was aborted');
      err.name = 'AbortError';
      return Promise.reject(err);
    },
    cancel() {
      abortedCancels += 1;
      return Promise.resolve();
    },
  };
  const abortedEnv = makeIoEnv({ fetch: fakeReaderFetch(abortedReader) });
  await expectReject(
    'P2-14 读取中途 AbortError 归一化',
    abortedEnv.NW.ai.reviseStream({ text: 'x' }, {}),
    (err) => err.code === 'aborted',
  );
  check('P2-14 中止后 finally 里 cancel 了 reader', abortedCancels === 1, String(abortedCancels));

  let idleCancels = 0;
  const idleReader = {
    read() {
      return new Promise(() => {});
    },
    cancel() {
      idleCancels += 1;
      return Promise.resolve();
    },
  };
  const idleEnv = makeIoEnv({
    fetch: fakeReaderFetch(idleReader),
    setTimeout: (fn, ms) => setTimeout(fn, ms > 1000 ? 30 : ms),
  });
  await expectReject(
    'P2-14 流式读取空闲超时会报 stream-timeout',
    idleEnv.NW.ai.reviseStream({ text: 'x' }, {}),
    (err) => err.code === 'stream-timeout',
  );
  check('P2-14 空闲超时后 finally 里 cancel 了 reader', idleCancels === 1, String(idleCancels));
}

/* ------------------------------------------------------------------------- */

async function main() {
  console.log('verify-data-audit: 客户端数据层审计回归');
  await testDump();
  await testPlanRestore();
  await testDeletes();
  await testLockedSave();
  await testColdKeyPlaintext();
  await testDecryptReports();
  await testEncryptReports();
  await testSetPasswordMirror();
  await testImportEncoding();
  await testUnaryAbort();
  await testReviseSafeAbortSkipsPicker();
  await testStreamAbort();
  console.log('');
  console.log('passed: ' + passed + '  failed: ' + failed);
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error('verify-data-audit crashed:', err && err.stack ? err.stack : err);
  process.exit(1);
});
