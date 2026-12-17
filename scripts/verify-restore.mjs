#!/usr/bin/env node
// Restore-planning check for the client half.
//
// Why this script exists: `NW.db.replaceAll` is the one function where a wrong
// decision destroys data a writer cannot get back. Before R79 it cleared all
// nine object stores and then refilled whatever the snapshot happened to carry,
// so "restore from the folder" silently took annotations, version history,
// 设定集, accepted suggestions and the trash with it — the folder snapshot never
// carried those keys in the first place.
//
// `planRestore` is the pure decision table behind the fix, exported through
// `NW.db.planRestore`. Evaluating `10-db.js` needs no IndexedDB (every access is
// inside a function), so this runs in plain Node.
//
// Usage: node scripts/verify-restore.mjs      (exits 1 on any regression)

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const file = join(here, '..', 'client', 'src', '10-db.js');
const code = readFileSync(file, 'utf8');

/** The module only touches NW.crypto / NW.format inside functions. */
const NW = {
  crypto: {
    isUnlocked: () => false,
    encryptionOn: async () => false,
    isEncrypted: () => false,
  },
  format: { wordCount: (text) => String(text == null ? '' : text).length },
};

/**
 * R241: the second half of the 交接 assertion is `Object.keys(await NW.db.dump())`
 * must include `'outlines'`. That needs `dump()` to actually run, so a fake
 * IndexedDB just large enough for `openDb` + `readAllStrict` / `readOneStrict`.
 *
 * Deliberately minimal: `dump()` is the only caller exercised here, and it only
 * ever does `getAll()` / `get(key)` on a readonly transaction. A fake that
 * supported writes would let a real bug in a write path look green.
 */
const fakeRows = {
  novels: [{ id: 'n1' }],
  chapters: [{ id: 'c1' }],
  versions: [{ id: 'v1' }],
  trash: [{ id: 't1' }],
  settings: [{ key: 'app', value: { theme: 'claude' } }],
  notes: [],
  marks: [{ id: 'm1' }],
  revisions: [{ id: 'r1' }],
  lore: [{ id: 'l1' }],
  outlines: [{ id: 'o1', novelId: 'n1', title: '第一卷', collapsed: false }],
};
function fakeRequest(deliver) {
  const request = { result: undefined, error: null, onsuccess: null, onerror: null };
  setTimeout(() => {
    try {
      request.result = deliver();
      if (typeof request.onsuccess === 'function') request.onsuccess();
    } catch (err) {
      request.error = err;
      if (typeof request.onerror === 'function') request.onerror();
    }
  }, 0);
  return request;
}
const fakeIndexedDB = {
  open() {
    const request = {
      result: null,
      error: null,
      onsuccess: null,
      onerror: null,
      onupgradeneeded: null,
      onblocked: null,
    };
    const db = {
      objectStoreNames: { contains: () => true },
      onversionchange: null,
      close() {},
      transaction(storeName) {
        const names = Array.isArray(storeName) ? storeName : [storeName];
        const tx = { error: null, onabort: null, oncomplete: null };
        tx.objectStore = (name) => {
          if (names.indexOf(name) < 0) throw new Error('unexpected store ' + name);
          if (!Object.prototype.hasOwnProperty.call(fakeRows, name)) {
            throw new Error('fake IndexedDB does not know store ' + name);
          }
          return {
            getAll: () => fakeRequest(() => fakeRows[name].slice()),
            get: (key) => fakeRequest(() => fakeRows[name].find((row) => row.key === key)),
          };
        };
        return tx;
      },
    };
    request.result = db;
    setTimeout(() => {
      if (typeof request.onsuccess === 'function') request.onsuccess();
    }, 0);
    return request;
  },
};

try {
  // eslint-disable-next-line no-new-func
  new Function('NW', 'window', 'indexedDB', code)(NW, undefined, fakeIndexedDB);
} catch (error) {
  console.error('verify-restore: could not evaluate client/src/10-db.js');
  console.error(`  ${error && error.message}`);
  process.exit(1);
}

if (!NW.db || typeof NW.db.planRestore !== 'function') {
  console.error('verify-restore: NW.db.planRestore is not exposed');
  process.exit(1);
}
// R241: this used to pin `STORES.length !== 9`. Pinning a total is the wrong
// shape — every new store has to edit this number, so the gate keeps failing
// for a reason that has nothing to do with restore safety, and the day someone
// adds a store without editing it the gate silently stops covering it. Pin the
// *set* instead: an array, no duplicates, and every store the restore planner
// was written for still present.
const LEGACY_STORES = [
  'novels', 'chapters', 'versions', 'trash', 'settings',
  'notes', 'marks', 'revisions', 'lore',
];
if (!Array.isArray(NW.db.STORES)
  || new Set(NW.db.STORES).size !== NW.db.STORES.length
  || !LEGACY_STORES.every((store) => NW.db.STORES.includes(store))) {
  console.error('verify-restore: NW.db.STORES must be an array of unique names containing every legacy store');
  console.error(`  expected to contain ${JSON.stringify(LEGACY_STORES)}`);
  console.error(`  got ${JSON.stringify(NW.db.STORES)}`);
  process.exit(1);
}

const STORES = NW.db.STORES;
const SETTINGS_KEY = 'app';

// ╔══════════════════════════════════════════════════════════════════════════╗
// ║  R241 · 前端 Phase 2 落地：TODO 已转成真断言（联调 Phase 3 复验 · 阻断级）  ║
// ║                                                                          ║
// ║  联调留的 TODO 要求：把 `outlines` 加进 NW.db.STORES 的**同一笔提交**里，  ║
// ║  必须把下面两条从 TODO 变成真断言 —— 否则 `planRestore` 拿不到 outlines   ║
// ║  那一行，备份里的大纲永远恢复不回来，且**静默无感**（不丢数据、不报错）。   ║
// ║    1. NW.db.STORES.includes('outlines') === true                         ║
// ║    2. Object.keys(await NW.db.dump()).includes('outlines') === true      ║
// ╚══════════════════════════════════════════════════════════════════════════╝
if (!STORES.includes('outlines')) {
  console.error('verify-restore: NW.db.STORES must include outlines — without it a backup can never restore 书籍大纲');
  process.exit(1);
}
if (typeof NW.db.dump !== 'function') {
  console.error('verify-restore: NW.db.dump is not exposed — cannot prove a backup carries outlines');
  process.exit(1);
}
// The literal assertion the 交接 asked for: a real dump must carry `outlines`.
// Runs against the fake IndexedDB above, so it fails if `dump()` ever stops
// reading the store — not merely if a line of source text disappears.
let dumpedKeys = [];
try {
  dumpedKeys = Object.keys(await NW.db.dump());
} catch (error) {
  console.error('verify-restore: NW.db.dump() threw against the fake IndexedDB');
  console.error(`  ${error && error.message}`);
  process.exit(1);
}
if (!dumpedKeys.includes('outlines')) {
  console.error('verify-restore: NW.db.dump() must export outlines — without it a backup can never restore 书籍大纲');
  console.error(`  got ${JSON.stringify(dumpedKeys)}`);
  process.exit(1);
}

// R241: `planRestore` only emits a row per store it is handed, so a data-loss
// gate for 书籍大纲 cannot be written against `STORES` while that list does not
// yet name `outlines` — the row simply would not exist and `.carried` would be
// `undefined`, which reads as a pass for the wrong reason. Plan against a list
// that always names it. `outlines` is now in `STORES`, so this union is a no-op
// today; it stays because it keeps the assertion below meaningful even if a
// future refactor ever drops the store from the list.
const PLANNED = STORES.includes('outlines') ? STORES : STORES.concat(['outlines']);

let passed = 0;
let failed = 0;

function check(name, ok, detail) {
  if (ok) {
    passed += 1;
    console.log(`  ok   ${name}`);
  } else {
    failed += 1;
    console.log(`  FAIL ${name}${detail ? `  [${detail}]` : ''}`);
  }
}

function plan(snapshot) {
  return NW.db.planRestore(snapshot, PLANNED, SETTINGS_KEY);
}
function entry(snapshot, store) {
  return plan(snapshot).find((row) => row.store === store) || {};
}

console.log('verify-restore: planRestore 决策表');

// 1. A folder snapshot written by R79: five keys, none of versions/trash.
const folder = {
  novels: [{ id: 'n1' }],
  chapters: [{ id: 'c1' }],
  settings: { theme: 'claude' },
  notes: [{ id: 'note1' }],
  marks: [{ id: 'm1' }],
  lore: [{ id: 'l1' }],
  revisions: [{ id: 'r1' }],
};
check('小说 / 章节 / 设置 / 便签 / 标注 / 设定 / 已接收都被承载',
  ['novels', 'chapters', 'settings', 'notes', 'marks', 'lore', 'revisions']
    .every((store) => entry(folder, store).carried === true));
check('版本历史不被承载（保留，不清空）', entry(folder, 'versions').carried === false);
check('回收站不被承载（保留，不清空）', entry(folder, 'trash').carried === false);

// 2. An older folder snapshot: no marks/lore/revisions → preserved, not wiped.
const oldFolder = { novels: [{ id: 'n1' }], chapters: [], settings: {}, notes: [] };
check('旧快照缺标注 → 保留', entry(oldFolder, 'marks').carried === false);
check('旧快照缺设定集 → 保留', entry(oldFolder, 'lore').carried === false);
check('旧快照缺已接收 → 保留', entry(oldFolder, 'revisions').carried === false);
// R241: a snapshot taken before 书籍大纲 existed carries no `outlines` key. The
// planner must read that as "keep what is on this machine", never as "clear it"
// — otherwise restoring from a folder silently deletes the writer's outline.
check('旧快照缺大纲 → 保留', entry(oldFolder, 'outlines').carried === false);

// 3. A full JSON backup (db.dump) carries every key → whole-database replace.
const full = {
  novels: [{ id: 'n1' }],
  chapters: [{ id: 'c1' }],
  versions: [{ id: 'v1' }],
  trash: [{ id: 't1' }],
  settings: { theme: 'night' },
  notes: [{ id: 'note1' }],
  marks: [{ id: 'm1' }],
  revisions: [{ id: 'r1' }],
  lore: [{ id: 'l1' }],
  outlines: [],
};
check('完整备份全部 store 都被承载', STORES.every((store) => entry(full, store).carried === true));
check('完整备份仍能清空版本/回收站（恢复语义不变）',
  entry(full, 'versions').carried === true && entry(full, 'trash').carried === true);

// 4. An explicit empty array means "make it empty" and must still clear.
const emptied = Object.assign({}, full, { marks: [], versions: [] });
check('显式空数组会清空（不是保留）', entry(emptied, 'marks').carried === true && entry(emptied, 'marks').rows.length === 0);
check('显式空数组对版本同样成立', entry(emptied, 'versions').carried === true && entry(emptied, 'versions').rows.length === 0);

// 5. settings accepts both an object (the dump shape) and a row array.
const settingsObject = entry(folder, 'settings');
check('settings 对象被包成单行设置', settingsObject.carried === true
  && settingsObject.rows.length === 1
  && settingsObject.rows[0].key === SETTINGS_KEY
  && settingsObject.rows[0].value === folder.settings);
const settingsRows = entry({ settings: [{ key: 'app', value: { a: 1 } }] }, 'settings');
check('settings 数组原样通过', settingsRows.carried === true && settingsRows.rows.length === 1);

// 6. Malformed values are treated like missing ones — preserve, never wipe.
check('marks: null 不触发清空', entry({ marks: null }, 'marks').carried === false);
check('versions: "x" 不触发清空', entry({ versions: 'x' }, 'versions').carried === false);
check('settings: null 不触发清空', entry({ settings: null }, 'settings').carried === false);

// 7. Nothing to restore at all → nothing is cleared (replaceAll becomes a no-op).
check('空快照不产生任何写入计划',
  plan(null).every((row) => row.carried === false)
  && plan({}).every((row) => row.carried === false));

console.log(`\n结果: ${passed} 通过, ${failed} 失败`);
process.exit(failed > 0 ? 1 : 0);
