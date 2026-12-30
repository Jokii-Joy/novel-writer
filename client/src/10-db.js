;(() => {
  'use strict';

  // ---------------------------------------------------------------------------
  // NW.db — IndexedDB persistence for novels, chapters, history, trash, settings.
  // Database: `novel-writer` v1.
  //   novels   keyPath id
  //   chapters keyPath id
  //   versions keyPath id, index byChapterId
  //   trash    keyPath id
  //   settings keyPath key (single row `app`)
  //
  // Rules: no method may reject because of a missing record; failures resolve to
  // undefined / no-op. Every mutation notifies NW.db.subscribe() listeners.
  // Chapter/version content may be stored ciphertext (`enc:v1:`) and is decrypted
  // transparently on read when a password is unlocked.
  // ---------------------------------------------------------------------------

  const DB_NAME = 'novel-writer';
  // R73: 4 adds `revisions` — the 修改建议 the writer accepted. It is a sibling
  // of `marks` (a record *about* a range of words, never an edit to the text),
  // so an old database upgrades in place without touching existing rows.
  // R77: 5 adds `lore` — 设定集（人物 / 地点 / 道具 / 随手设定），按书存。
  // R241: 6 adds `outlines` — 书籍大纲（思维导图），任意深度 n 叉树，按书存。
  const DB_VERSION = 6;
  const STORES = ['novels', 'chapters', 'versions', 'trash', 'settings', 'notes', 'marks', 'revisions', 'lore', 'outlines'];
  const VERSION_LIMIT = 50;
  const SETTINGS_KEY = 'app';
  const ENC_PREFIX = 'enc:v1:';

  const DEFAULT_SETTINGS = {
    fontFamily: '"Noto Serif SC","Source Han Serif SC","Songti SC",serif',
    fontSize: 20,
    lineHeight: 2,
    pageWidth: 760,
    /**
     * R100: the daily word goal drives the home-screen ring and the status bar.
     * Kept small on purpose — a goal you can hit on a bad day is what makes the
     * next session start; a number that only works on a good day becomes guilt.
     * 0 disables the ring (the plain 「今天 N 字」 stays).
     */
    dailyGoal: 500,
    /* 'claude' | 'eye' | 'night' | 'newspaper' | 'magazine' — five themes since
       R19; retired ids (light/harness/card/ink/dark/parchment/guofeng) are
       migrated on load by 90-app.js migrateTheme() and aliased by 60-editor.js. */
    theme: 'claude',
    typewriter: false,
    immersive: false,
    /**
     * Caret appearance (R11). The editor paints its own caret (.nw-cursor) on top
     * of a transparent native one, so width/colour/blink are plain settings rather
     * than theme internals. `caretColor: ''` means "follow the theme", which is
     * what every reading palette wants; a non-empty value is an explicit override.
     */
    caretWidth: 3,
    caretColor: '',
    caretBlink: true,
    /**
     * R46/R54: fade every line except the one being written. `focusDim` is the
     * switch. On by default because it is the whole point of a writing
     * surface — the paragraph under the caret in front, the rest of the page
     * quiet behind it. R54: it used to be immersive-only; it now applies in
     * both modes, so the setting is the single way out and the value was
     * already right for the writer who asked.
     *
     * R71: `focusLines` was removed with the fixed-height band. The lit region
     * is now the caret's own paragraph, so there is no "lines either side" left
     * to configure. The key is simply absent; an old stored value is ignored
     * (mergeSettings keeps unknown keys but nothing reads this one).
     */
    focusDim: true,
    autoSaveMs: 1200,
    /**
     * R16 ⑥: whether 字数 counts punctuation marks. Chinese word processors count
     * them, so this ships on; turning it off drops the marks from the status bar,
     * the book totals and the submission preview alike (the host reads the same
     * setting, so the two halves cannot disagree).
     */
    countPunctuation: true,
    /* R176: hide every live word count (status bar, shelf rows, book tree head)
       without touching goals or saved data. Writers asked for a quiet writing
       mode that does not constantly put a number in front of them. */
    showWordCount: true,
    /**
     * R29: one model per AI job. Each of the three is an independent
     * `provider` + `model` pair so the writer can run proofreading on a cheap
     * model and the editorial advice on a strong one; `null` means "follow the
     * harness default", which is what a fresh library gets.
     */
    proofreadProvider: null,
    proofreadModel: null,
    /** R29: the writer's own proofreading brief; '' = use the shipped default. */
    proofreadRules: '',
    submitProvider: null,
    submitModel: null,
    adviceProvider: null,
    adviceModel: null,
    /**
     * R270: 稿件打分的「标准」与「定级档位」。打分不再是写死的六维：
     * - scoreRubric: null = 用内置六维标准（NW.SCORE_RUBRIC_DEFAULT）；非 null
     *   时是 `[{key,label,weight,criteria}]`，随每次 `score` 请求发给宿主。
     * - scoreLevels: 从低到高的定级档位（顿号/逗号/分号/换行分隔）；'' = 不定级。
     */
    scoreRubric: null,
    scoreLevels: '小学生、中学生、大学生、市刊、省刊、名刊',
    autoLockMinutes: 15,
    lockEnabled: false,
    /** R113: lock screen look — false = follow the current theme, true = always the night room. */
    lockDark: false,
    encryption: false,
    exportFormat: 'docx',
    /** Fixed text appended to the end of every exported document. */
    exportSignature: '',
    /** Whether exportSignature is appended by default. */
    exportSignatureOn: false,
    /** Include the title/author header in exported documents. */
    exportIncludeMeta: true,
    /** Absolute path of the user's on-disk library directory ('' = not set). */
    libraryDir: '',
    /** Mirror the whole library into libraryDir on every save. */
    libraryMirror: false,
    /** Encrypt mirrored files as .nwe (AES-256-GCM, key derived from the host key). */
    libraryEncrypt: false,
    /** Submission defaults (populated by the 投稿 dialog, kept for convenience). */
    penName: '',
    contactEmail: '',
    contactInfo: '',
    backup: { kind: 'none', autoSync: false, lastSync: 0 },
    shortcuts: {},
  };

  /**
   * R270 — 内置的稿件打分标准（六维，与 host `lib/ai.js` 的默认 prompt 一致）。
   * 设置里 `scoreRubric: null` 表示使用它；「恢复默认」即把它清回 null。
   */
  NW.SCORE_RUBRIC_DEFAULT = [
    { key: 'structure', label: '结构', weight: 20, criteria: '开头是否抓人、结尾是否落地、段落推进有没有递进、有没有可以整段挪走的部分' },
    { key: 'character', label: '人物', weight: 20, criteria: '动机是否成立、行为是否前后一致、配角是不是只是工具人' },
    { key: 'diction', label: '语言', weight: 20, criteria: '用词是否平庸、句式是否重复、有无翻译腔与形容词堆叠' },
    { key: 'rhythm', label: '节奏', weight: 15, criteria: '该紧的地方拖沓、该慢的地方一笔带过' },
    { key: 'dialogue', label: '对话', weight: 15, criteria: '台词像不像这个人会说的话、是不是每条都只在交换信息' },
    { key: 'logic', label: '逻辑', weight: 10, criteria: '时间、因果、常识、道具与地点是否自洽' },
  ];

  /** R270 — 定级档位字符串/数组 → 去重后的有序数组（设置页与请求共用）。 */
  NW.parseScoreLevels = function (value) {
    const raw = Array.isArray(value)
      ? value
      : String(value == null ? '' : value).split(/[、,，;；\n]+/);
    const levels = [];
    for (const item of raw) {
      const name = String(item == null ? '' : item).replace(/\s+/g, ' ').trim().slice(0, 16);
      if (!name || levels.includes(name)) continue;
      levels.push(name);
      if (levels.length >= 12) break;
    }
    return levels;
  };

  /**
   * R270 — 设置 → 发给 `score` 路由的 rubric（维度 + 定级档位）。
   * scoreRubric 为空/无效时回退内置六维；此时仍带上用户设置的档位。
   */
  NW.scoreRubricFor = function (settings) {
    const source = settings && typeof settings === 'object' ? settings : {};
    const custom = Array.isArray(source.scoreRubric)
      ? source.scoreRubric
          .filter((row) => row && typeof row === 'object' && String(row.label == null ? '' : row.label).trim())
          .map((row) => ({
            key: typeof row.key === 'string' ? row.key : '',
            label: String(row.label).replace(/\s+/g, ' ').trim().slice(0, 24),
            weight: Number(row.weight) > 0 ? Number(row.weight) : 0,
            criteria: String(row.criteria == null ? '' : row.criteria).trim().slice(0, 800),
          }))
          .slice(0, 12)
      : [];
    const dimensions = custom.length > 0
      ? custom
      : NW.SCORE_RUBRIC_DEFAULT.map((row) => Object.assign({}, row));
    return {
      dimensions,
      levels: NW.parseScoreLevels(
        source.scoreLevels === undefined ? '小学生、中学生、大学生、市刊、省刊、名刊' : source.scoreLevels,
      ),
    };
  };

  let dbPromise = null;
  /** R105: the error behind the last failed batch, for a useful toast. */
  let lastWriteError = null;
  let subscribers = [];
  /**
   * R241: 大纲与人物日志也要「像小说一样」自动保存到小说文件目录。
   *
   * 它们已经在文件夹快照里（`lore` 随设定集一起走），但自动保存的签名只看
   * `novels` / `chapters` / 投稿记录 —— 只改了一笔大纲或一条人物日志时，那口钟
   * 根本不响，目录里就一直是旧的那份。这里只记一个单调递增的计数：任何一次
   * `writeBatch` 碰了这两桶就 +1，调用方拿它和「上次成功写盘时的值」比对即可，
   * 不必为了判断「变没变」再把整库读一遍。
   *
   * 故意只收 `lore` / `outlines` 两桶：标注、便签、已接收建议、设置虽然也在快照里，
   * 但它们的触发时机不在本轮范围内，动了就等于改了别的功能的行为。
   */
  const FOLDER_META_STORES = ['lore', 'outlines'];
  let folderMetaTick = 0;

  function bumpFolderMetaTick(ops) {
    for (let i = 0; i < ops.length; i += 1) {
      if (FOLDER_META_STORES.indexOf(ops[i].store) >= 0) {
        folderMetaTick += 1;
        return;
      }
    }
  }

  /** R241: 见 `folderMetaTick` —— 读到的是「上次成功写盘之后又变过几次」。 */
  function folderMetaRevision() {
    return folderMetaTick;
  }
  /** Keeps version timestamps strictly increasing even inside one millisecond. */
  let lastVersionStamp = 0;
  /**
   * Read-modify-write serialisation. Two saves issued in the same tick would
   * otherwise both read the same snapshot and the later write would drop the
   * earlier patch (settings silently reverting, sibling chapters sharing an
   * `order`). Every stored mutation that depends on a prior read goes through
   * one of these chains, so callers can stay fire-and-forget.
   */
  let settingsChain = Promise.resolve();
  let chapterCreateChain = Promise.resolve();

  function serialise(chainKey, task) {
    const previous = chainKey === 'settings' ? settingsChain : chapterCreateChain;
    const next = previous.then(task, task);
    // Keep the chain alive even if this task threw: the next caller still runs.
    const settle = () => undefined;
    if (chainKey === 'settings') settingsChain = next.then(settle, settle);
    else chapterCreateChain = next.then(settle, settle);
    return next;
  }

  // ------------------------------- helpers ----------------------------------

  function uid(prefix) {
    try {
      if (typeof crypto !== 'undefined' && crypto && typeof crypto.randomUUID === 'function') {
        return prefix + '_' + crypto.randomUUID();
      }
    } catch (err) {
      /* fall through */
    }
    return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  }

  function now() {
    return Date.now();
  }

  function nextVersionStamp() {
    const stamp = Math.max(Date.now(), lastVersionStamp + 1);
    lastVersionStamp = stamp;
    return stamp;
  }

  function notify() {
    const list = subscribers.slice();
    for (let i = 0; i < list.length; i += 1) {
      try {
        list[i]();
      } catch (err) {
        /* a broken subscriber must not break persistence */
      }
    }
  }

  function indexDb() {
    try {
      if (typeof indexedDB !== 'undefined' && indexedDB) return indexedDB;
    } catch (err) {
      /* ignore */
    }
    try {
      if (typeof window !== 'undefined' && window.indexedDB) return window.indexedDB;
    } catch (err) {
      /* ignore */
    }
    return null;
  }

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const idb = indexDb();
      if (!idb) {
        reject(new Error('IndexedDB 不可用'));
        return;
      }
      let request;
      try {
        request = idb.open(DB_NAME, DB_VERSION);
      } catch (err) {
        reject(err instanceof Error ? err : new Error('无法打开数据库'));
        return;
      }
      request.onupgradeneeded = () => {
        try {
          const db = request.result;
          if (!db.objectStoreNames.contains('novels')) db.createObjectStore('novels', { keyPath: 'id' });
          if (!db.objectStoreNames.contains('chapters')) db.createObjectStore('chapters', { keyPath: 'id' });
          if (!db.objectStoreNames.contains('versions')) {
            const store = db.createObjectStore('versions', { keyPath: 'id' });
            store.createIndex('byChapterId', 'chapterId', { unique: false });
          }
          if (!db.objectStoreNames.contains('trash')) db.createObjectStore('trash', { keyPath: 'id' });
          if (!db.objectStoreNames.contains('settings')) db.createObjectStore('settings', { keyPath: 'key' });
          // R10 built a note store here for 灵感便签; R220 removed the feature.
          // The definition stays so a database made by an older build still
          // upgrades cleanly — nothing reads or writes this store any more.
          if (!db.objectStoreNames.contains('notes')) {
            const store = db.createObjectStore('notes', { keyPath: 'id' });
            store.createIndex('byNovelId', 'novelId', { unique: false });
          }
          // R47: annotations (下划线 / 删除线 / 批注) are marks over a chapter's
          // text, not edits to it — the manuscript itself must stay byte for
          // byte what the writer typed. So they get their own store keyed by
          // chapter, and an old database upgrades
          // in place without touching existing rows.
          if (!db.objectStoreNames.contains('marks')) {
            const store = db.createObjectStore('marks', { keyPath: 'id' });
            store.createIndex('byChapterId', 'chapterId', { unique: false });
            store.createIndex('byNovelId', 'novelId', { unique: false });
          }
          // R73: 已接收的修改建议. Same shape of record as a mark — it points at a
          // range of the chapter — but it is the *history of advice the writer
          // said yes to*, so it needs its own store: deleting a mark must not
          // delete an accepted suggestion, and vice versa.
          if (!db.objectStoreNames.contains('revisions')) {
            const store = db.createObjectStore('revisions', { keyPath: 'id' });
            store.createIndex('byChapterId', 'chapterId', { unique: false });
            store.createIndex('byNovelId', 'novelId', { unique: false });
          }
          // R77: 设定集. One row per card, scoped to a book (not a chapter) —
          // a character exists across the whole novel, not inside one scene.
          if (!db.objectStoreNames.contains('lore')) {
            const store = db.createObjectStore('lore', { keyPath: 'id' });
            store.createIndex('byNovelId', 'novelId', { unique: false });
          }
          // R241: 书籍大纲（思维导图）。任意深度 n 叉树，按书存；与章节是
          // 「一对多可选关联」，所以 chapterId 可空，且章节被删时保留为孤儿
          // （不自动清空）。中心主题节点（书名）是虚拟的，不落盘——见契约 §3.3。
          // 只用 contains / createObjectStore / createIndex 三个已在别处用过的 API。
          if (!db.objectStoreNames.contains('outlines')) {
            const store = db.createObjectStore('outlines', { keyPath: 'id' });
            store.createIndex('byNovelId', 'novelId', { unique: false });
          }
        } catch (err) {
          try {
            request.transaction.abort();
          } catch (e) {
            /* ignore */
          }
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        try {
          db.onversionchange = () => {
            try {
              db.close();
            } catch (err) {
              /* ignore */
            }
            dbPromise = null;
          };
        } catch (err) {
          /* ignore */
        }
        resolve(db);
      };
      request.onerror = () => {
        reject(request.error instanceof Error ? request.error : new Error('打开数据库失败'));
      };
      request.onblocked = () => {
        /* another tab holds an older version — keep waiting */
      };
    });
    dbPromise.catch(() => {
      dbPromise = null;
    });
    return dbPromise;
  }

  /** Reads one record; rejects on failure and resolves undefined only when truly absent. */
  function readOneStrict(storeName, key) {
    return openDb().then(
      (db) =>
        new Promise((resolve, reject) => {
          const tx = db.transaction(storeName, 'readonly');
          const request = tx.objectStore(storeName).get(key);
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error);
          tx.onabort = () => reject(tx.error || new Error('读取中止'));
        }),
    );
  }

  /** Reads one record. Resolves undefined when absent or on any failure. */
  function readOne(storeName, key) {
    return readOneStrict(storeName, key).catch(() => undefined);
  }

  /** Reads every record of a store; rejects on failure instead of looking empty. */
  function readAllStrict(storeName) {
    return openDb().then(
      (db) =>
        new Promise((resolve, reject) => {
          const tx = db.transaction(storeName, 'readonly');
          const request = tx.objectStore(storeName).getAll();
          request.onsuccess = () => resolve(request.result || []);
          request.onerror = () => reject(request.error);
          tx.onabort = () => reject(tx.error || new Error('读取中止'));
        }),
    );
  }

  /** Reads every record of a store. Resolves [] on failure. */
  function readAll(storeName) {
    return readAllStrict(storeName).catch(() => []);
  }

  function readIndex(storeName, indexName, key) {
    return openDb()
      .then(
        (db) =>
          new Promise((resolve, reject) => {
            const tx = db.transaction(storeName, 'readonly');
            const request = tx.objectStore(storeName).index(indexName).getAll(key);
            request.onsuccess = () => resolve(request.result || []);
            request.onerror = () => reject(request.error);
            tx.onabort = () => reject(tx.error || new Error('读取中止'));
          }),
      )
      .catch(() => []);
  }

  /**
   * Runs a batch of synchronous operations inside one transaction.
   * ops: [{store, type:'put'|'delete'|'clear', value?, key?}]
   */
  function writeBatch(ops, retried) {
    if (!ops || ops.length === 0) return Promise.resolve(true);
    return openDb()
      .then(
        (db) =>
          new Promise((resolve, reject) => {
            const names = [];
            for (let i = 0; i < ops.length; i += 1) {
              if (names.indexOf(ops[i].store) < 0) names.push(ops[i].store);
            }
            let tx;
            try {
              tx = db.transaction(names, 'readwrite');
            } catch (err) {
              reject(err);
              return;
            }
            let failed = null;
            tx.oncomplete = () => resolve(true);
            tx.onerror = () => reject(failed || tx.error || new Error('写入失败'));
            tx.onabort = () => reject(failed || tx.error || new Error('写入中止'));
            try {
              for (let i = 0; i < ops.length; i += 1) {
                const op = ops[i];
                const store = tx.objectStore(op.store);
                if (op.type === 'put') store.put(op.value);
                else if (op.type === 'delete') store.delete(op.key);
                else if (op.type === 'clear') store.clear();
                else throw new Error('未知操作 ' + String(op.type));
              }
            } catch (err) {
              failed = err;
              try {
                tx.abort();
              } catch (e) {
                /* ignore */
              }
            }
          }),
      )
      .then((ok) => {
        // R241: 只有真正落盘成功的写才计一次数（失败会在下面重试一次）。
        bumpFolderMetaTick(ops);
        return ok;
      })
      .catch((err) => {
        // R105: a closed or blocked connection (browser eviction, another
        // window upgrading the schema, an aborted transaction) makes every
        // later write fail with the same error, which used to surface as a
        // permanent 「保存失败」 until the panel was reloaded. Drop the cached
        // connection and retry exactly once; a real quota error fails again
        // and is reported with its message.
        if (retried) {
          lastWriteError = err;
          return false;
        }
        dbPromise = null;
        return writeBatch(ops, true);
      });
  }

  /**
   * True when at-rest encryption is *configured*: a password exists and the
   * `encryption` setting is on. Deliberately independent of the in-memory key,
   * because a cold key means "locked", not "encryption off" (B5).
   */
  async function encryptionConfigured() {
    if (!NW.crypto || typeof NW.crypto.hasPassword !== 'function') return false;
    let hasPassword = false;
    try {
      hasPassword = !!(await NW.crypto.hasPassword());
    } catch (err) {
      throw new Error('无法确认加密状态：密码状态读取失败');
    }
    if (!hasPassword) return false;
    const row = await readOneStrict('settings', SETTINGS_KEY);
    const stored = row && row.value && typeof row.value === 'object' ? row.value : {};
    return stored.encryption === true;
  }

  function isCipher(value) {
    return typeof value === 'string' && value.slice(0, ENC_PREFIX.length) === ENC_PREFIX;
  }

  /**
   * Encrypts when encryption is configured; returns the value to persist.
   * B5: never silently downgrade to plaintext — when encryption is on but the
   * key is cold the write is refused instead of persisting readable text.
   */
  async function sealContent(content) {
    const text = content == null ? '' : String(content);
    if (!text) return '';
    if (isCipher(text)) return text;
    let configured = false;
    try {
      configured = await encryptionConfigured();
    } catch (err) {
      const error = new Error('加密已开启，但无法读取加密设置，本次写入已拒绝，以免明文落盘');
      error.code = 'encrypt-unavailable';
      error.cause = err;
      throw error;
    }
    if (!configured) return text;
    try {
      if (!NW.crypto || typeof NW.crypto.encryptText !== 'function') throw new Error('加密模块不可用');
      const sealed = await NW.crypto.encryptText(text);
      if (!isCipher(sealed)) throw new Error('加密结果无效');
      return sealed;
    } catch (err) {
      const error = new Error('正文加密已开启，但当前无法加密（可能已锁定），本次写入已拒绝，以免明文落盘');
      error.code = 'encrypt-unavailable';
      error.cause = err;
      throw error;
    }
  }

  function writeFailure(action) {
    const detail = lastWriteError && lastWriteError.message ? '（' + lastWriteError.message + '）' : '';
    return new Error(action + '：IndexedDB 写入未完成' + detail);
  }

  /**
   * Rewrites every stored chapter/version body as ciphertext. Used when a
   * password is set, when the studio locks, or when "正文加密存储" is turned on.
   * Rows that are already ciphertext (or empty) are left untouched, so this is
   * idempotent. Requires an unlocked crypto session; returns the rows rewritten.
   */
  async function encryptAll() {
    // R99: share the chapter write chain. This read-all → encrypt-all →
    // write-all sequence used to run beside a flush that was still in flight,
    // and the whole-row put could restore the pre-flush body over the text the
    // editor had just saved.
    try {
      const report = await encryptAllStrict();
      return report.done;
    } catch (err) {
      // Legacy contract: a count, 0 when nothing could be sealed.
      return 0;
    }
  }

  /** Like encryptAll(), but reports per-row failures instead of collapsing them. */
  async function encryptAllStrict() {
    return serialise('chapter', encryptAllUnlocked);
  }

  async function encryptAllUnlocked() {
    const report = { done: 0, failed: 0, skipped: 0 };
    if (!NW.crypto || typeof NW.crypto.encryptText !== 'function') {
      const err = new Error('加密模块不可用，无法加密正文');
      err.code = 'encrypt-unavailable';
      throw err;
    }
    if (typeof NW.crypto.isUnlocked === 'function' && !NW.crypto.isUnlocked()) {
      const err = new Error('已锁定，无法加密正文');
      err.code = 'locked';
      throw err;
    }
    const stores = ['chapters', 'versions'];
    const ops = [];
    for (let s = 0; s < stores.length; s += 1) {
      const rows = await readAllStrict(stores[s]);
      for (let i = 0; i < rows.length; i += 1) {
        const row = rows[i];
        const text = row && row.content;
        if (typeof text !== 'string' || !text || isCipher(text)) {
          report.skipped += 1;
          continue;
        }
        let sealed = '';
        try {
          sealed = await NW.crypto.encryptText(text);
        } catch (err) {
          // Count it: a plaintext row left behind with encryption on is exactly
          // the state the caller must be able to detect (A10).
          report.failed += 1;
          continue;
        }
        if (!isCipher(sealed)) {
          report.failed += 1;
          continue;
        }
        ops.push({ store: stores[s], type: 'put', value: Object.assign({}, row, { content: sealed }) });
        report.done += 1;
      }
    }
    if (ops.length) {
      const ok = await writeBatch(ops);
      if (!ok) throw writeFailure('加密正文失败');
    }
    if (report.done > 0) notify();
    return report;
  }

  /**
   * Rewrites every stored body back to plaintext. Must run while the crypto
   * session is still unlocked (i.e. BEFORE the password is cleared) — after
   * that the key is gone and ciphertext can never be opened again. Rows whose
   * ciphertext does not decrypt are left as they are rather than blanked.
   */
  async function decryptAll() {
    // R99: see encryptAll — same chain, same reason.
    try {
      const report = await decryptAllStrict();
      return report.done;
    } catch (err) {
      return 0;
    }
  }

  /** Like decryptAll(), but reports undecryptable rows instead of collapsing to 0. */
  async function decryptAllStrict() {
    return serialise('chapter', decryptAllUnlocked);
  }

  async function decryptAllUnlocked() {
    const report = { done: 0, failed: 0, skipped: 0 };
    if (!NW.crypto || typeof NW.crypto.decryptText !== 'function') {
      const err = new Error('加密模块不可用，无法还原正文');
      err.code = 'locked';
      throw err;
    }
    if (typeof NW.crypto.isUnlocked === 'function' && !NW.crypto.isUnlocked()) {
      const err = new Error('已锁定，无法还原正文');
      err.code = 'locked';
      throw err;
    }
    const stores = ['chapters', 'versions'];
    const ops = [];
    for (let s = 0; s < stores.length; s += 1) {
      const rows = await readAllStrict(stores[s]);
      for (let i = 0; i < rows.length; i += 1) {
        const row = rows[i];
        const text = row && row.content;
        if (!isCipher(text)) {
          report.skipped += 1;
          continue;
        }
        let plain = null;
        try {
          plain = await NW.crypto.decryptText(text);
        } catch (err) {
          // Keep the ciphertext: better unreadable than lost — but tell the
          // caller, or password rotation would believe every row was restored.
          report.failed += 1;
          continue;
        }
        if (typeof plain !== 'string') {
          report.failed += 1;
          continue;
        }
        ops.push({ store: stores[s], type: 'put', value: Object.assign({}, row, { content: plain }) });
        report.done += 1;
      }
    }
    if (ops.length) {
      const ok = await writeBatch(ops);
      if (!ok) throw writeFailure('还原正文失败');
    }
    if (report.done > 0) notify();
    return report;
  }

  /** Decrypts ciphertext; returns '' when locked/corrupt so plaintext never leaks. */
  async function openContent(value, flagBucket, label) {
    if (typeof value !== 'string' || !isCipher(value)) return value == null ? '' : value;
    try {
      if (!NW.crypto || typeof NW.crypto.decryptText !== 'function') throw new Error('crypto 不可用');
      return await NW.crypto.decryptText(value);
    } catch (err) {
      if (flagBucket) flagBucket.locked = true;
      try {
        if (typeof console !== 'undefined' && console && typeof console.warn === 'function') {
          console.warn('[novel-writer] 解密失败，内容按空串处理：' + String(label || 'unknown'));
        }
      } catch (e) {
        /* ignore */
      }
      return '';
    }
  }

  function countWords(text) {
    try {
      if (NW.format && typeof NW.format.wordCount === 'function') return NW.format.wordCount(text);
    } catch (err) {
      /* fall through */
    }
    return String(text == null ? '' : text).replace(/\s+/g, '').length;
  }

  async function hydrateChapter(record) {
    if (!record) return record;
    const flag = {};
    const content = await openContent(record.content, flag, record.id);
    const out = Object.assign({}, record, { content: content });
    // wordCount always present: stored value when known, otherwise recomputed
    // from the plaintext (older records and locked chapters).
    const stored = Number(out.wordCount);
    out.wordCount = Number.isFinite(stored) && stored >= 0 ? stored : countWords(content);
    if (flag.locked) out.locked = true;
    return out;
  }

  async function hydrateVersion(record) {
    if (!record) return record;
    const flag = {};
    const content = await openContent(record.content, flag, record.id);
    const out = Object.assign({}, record, { content: content });
    const stored = Number(out.words);
    out.words = Number.isFinite(stored) && stored >= 0 ? stored : countWords(content);
    if (flag.locked) out.locked = true;
    return out;
  }

  /** Chapter metadata without the (possibly huge, possibly encrypted) body. */
  function stripContent(record) {
    const out = Object.assign({}, record);
    out.content = '';
    const stored = Number(out.wordCount);
    out.wordCount = Number.isFinite(stored) && stored >= 0 ? stored : 0;
    return out;
  }

  // -------------------------------- novels ----------------------------------

  async function listNovels() {
    const rows = await readAll('novels');
    return rows
      .filter(function (row) {
        return row && row.id;
      })
      .sort(function (a, b) {
        return (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0);
      });
  }

  async function getNovel(id) {
    if (!id) return undefined;
    return readOne('novels', id);
  }

  async function createNovel(input) {
    const data = input || {};
    const title = String(data.title == null ? '' : data.title).trim() || '未命名小说';
    const stamp = now();
    const novel = {
      id: uid('novel'),
      title: title,
      author: String(data.author == null ? '' : data.author).trim(),
      description: String(data.description == null ? '' : data.description),
      cover: data.cover == null ? null : data.cover,
      createdAt: stamp,
      updatedAt: stamp,
    };
    const ok = await writeBatch([{ store: 'novels', type: 'put', value: novel }]);
    if (!ok) throw new Error('创建小说失败');
    notify();
    return novel;
  }

  async function updateNovel(id, patch) {
    if (!id || !patch) return undefined;
    const current = await readOne('novels', id);
    if (!current) return undefined;
    const next = Object.assign({}, current);
    const fields = ['title', 'author', 'description', 'cover'];
    for (let i = 0; i < fields.length; i += 1) {
      const key = fields[i];
      if (Object.prototype.hasOwnProperty.call(patch, key)) next[key] = patch[key];
    }
    next.updatedAt = now();
    const ok = await writeBatch([{ store: 'novels', type: 'put', value: next }]);
    if (!ok) return undefined;
    notify();
    return next;
  }

  async function deleteNovel(id) {
    if (!id) return;
    const novel = await readOne('novels', id);
    if (!novel) return;
    // Strict reads: a failed read used to look like "no chapters" and the book
    // was deleted while its chapters/annotations stayed orphaned, outside the
    // trash payload. Abort the delete instead of losing them.
    const allChapters = await readAllStrict('chapters');
    const chapters = allChapters.filter(function (row) {
      return row && row.novelId === id;
    });
    const allVersions = await readAllStrict('versions');
    const chapterIds = {};
    for (let i = 0; i < chapters.length; i += 1) chapterIds[chapters[i].id] = true;
    const versions = allVersions.filter(function (row) {
      return row && chapterIds[row.chapterId];
    });

    const trashItem = {
      id: uid('trash'),
      kind: 'novel',
      title: novel.title || '未命名小说',
      deletedAt: now(),
      payload: { novel: novel, chapters: chapters, versions: versions },
    };

    const ops = [{ store: 'trash', type: 'put', value: trashItem }, { store: 'novels', type: 'delete', key: id }];
    for (let i = 0; i < chapters.length; i += 1) {
      ops.push({ store: 'chapters', type: 'delete', key: chapters[i].id });
    }
    for (let i = 0; i < versions.length; i += 1) {
      ops.push({ store: 'versions', type: 'delete', key: versions[i].id });
    }
    // R47: same contract as deleteChapter — the book's annotations travel with
    // it into the trash payload so restoring brings them back.
    const allMarks = await readAllStrict('marks');
    const marks = allMarks.filter(function (row) {
      return row && chapterIds[row.chapterId];
    });
    if (marks.length) {
      trashItem.payload.marks = marks;
      for (let i = 0; i < marks.length; i += 1) {
        ops.push({ store: 'marks', type: 'delete', key: marks[i].id });
      }
    }
    const allLore = await readAllStrict('lore');
    const lore = allLore.filter(function (row) {
      return row && row.novelId === id;
    });
    if (lore.length) {
      trashItem.payload.lore = lore;
      for (let i = 0; i < lore.length; i += 1) {
        ops.push({ store: 'lore', type: 'delete', key: lore[i].id });
      }
    }
    // R241: 书籍大纲随书进回收站（节点级删除不进回收站，但删书时整棵树必须
    // 跟着走，否则撤销回来时大纲已经没了）。必须在 writeBatch 之前 push。
    const allOutlines = await readAllStrict('outlines');
    const outlines = allOutlines.filter(function (row) {
      return row && row.novelId === id;
    });
    if (outlines.length) {
      trashItem.payload.outlines = outlines;
      for (let i = 0; i < outlines.length; i += 1) {
        ops.push({ store: 'outlines', type: 'delete', key: outlines[i].id });
      }
    }
    const allRevisions = await readAllStrict('revisions');
    const revisions = allRevisions.filter(function (row) {
      return row && chapterIds[row.chapterId];
    });
    if (revisions.length) {
      trashItem.payload.revisions = revisions;
      for (let i = 0; i < revisions.length; i += 1) {
        ops.push({ store: 'revisions', type: 'delete', key: revisions[i].id });
      }
    }
    const ok = await writeBatch(ops);
    // B3: a failed batch leaves the book half-deleted; reporting the trash id
    // made the UI offer 撤销 for a delete that never happened. Fail loudly.
    if (!ok) {
      const detail = lastWriteError && lastWriteError.message ? '（' + lastWriteError.message + '）' : '';
      throw new Error('删除小说失败：IndexedDB 写入未完成' + detail);
    }
    notify();
    // R22: same contract as deleteChapter — the id lets the caller offer 撤销.
    return trashItem.id;
  }

  // -------------------------------- chapters --------------------------------

  function chapterSort(a, b) {
    const oa = Number(a.order) || 0;
    const ob = Number(b.order) || 0;
    if (oa !== ob) return oa - ob;
    return (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0);
  }

  /** Depth-first document order: roots by `order`, then each node's children. */
  function orderChapters(rows) {
    const roots = [];
    const children = {};
    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i];
      const parent = row.parentId == null ? null : String(row.parentId);
      if (parent == null) roots.push(row);
      else {
        if (!children[parent]) children[parent] = [];
        children[parent].push(row);
      }
    }
    roots.sort(chapterSort);
    const keyList = Object.keys(children);
    for (let i = 0; i < keyList.length; i += 1) children[keyList[i]].sort(chapterSort);

    const out = [];
    const seen = {};
    const walk = (row) => {
      if (!row || seen[row.id]) return; // guards corrupt/cyclic parent chains
      seen[row.id] = true;
      out.push(row);
      const kids = children[String(row.id)] || [];
      for (let i = 0; i < kids.length; i += 1) walk(kids[i]);
    };
    for (let i = 0; i < roots.length; i += 1) walk(roots[i]);
    // orphans whose parent no longer exists, then any cycle leftovers
    const leftovers = [];
    for (let i = 0; i < rows.length; i += 1) if (!seen[rows[i].id]) leftovers.push(rows[i]);
    leftovers.sort(chapterSort);
    for (let i = 0; i < leftovers.length; i += 1) walk(leftovers[i]);
    return out;
  }

  async function listChapters(novelId) {
    const rows = await readAll('chapters');
    const filtered = rows.filter(function (row) {
      if (!row || !row.id) return false;
      if (novelId == null) return true;
      return row.novelId === novelId;
    });
    const ordered = orderChapters(filtered);
    const out = [];
    for (let i = 0; i < ordered.length; i += 1) {
      out.push(await hydrateChapter(ordered[i]));
    }
    return out;
  }

  async function getChapter(id) {
    if (!id) return undefined;
    const record = await readOne('chapters', id);
    if (!record) return undefined;
    return hydrateChapter(record);
  }

  /** Every chapter of every novel, metadata only (no content) — for backup/search. */
  async function listAllChapters() {
    const rows = await readAll('chapters');
    const ordered = orderChapters(
      rows.filter(function (row) {
        return row && row.id;
      }),
    );
    return ordered.map(stripContent);
  }

  async function createChapter(novelId, input) {
    const data = input || {};
    if (!novelId) throw new Error('缺少小说 ID');
    // Serialised: creating chapters back-to-back used to read the same sibling
    // list twice and hand out identical `order` values, which later made
    // moveChapter() reorder the wrong rows.
    return serialise('chapter', async function () {
      const siblings = (await readAll('chapters')).filter(function (row) {
        return row && row.novelId === novelId && (row.parentId == null ? null : row.parentId) === (data.parentId == null ? null : data.parentId);
      });
      let maxOrder = -1;
      for (let i = 0; i < siblings.length; i += 1) {
        const value = Number(siblings[i].order);
        if (Number.isFinite(value) && value > maxOrder) maxOrder = value;
      }
      const stamp = now();
      const chapter = {
        id: uid('chapter'),
        novelId: novelId,
        parentId: data.parentId == null ? null : data.parentId,
        title: String(data.title == null ? '' : data.title).trim() || '未命名章节',
        content: '',
        order: maxOrder + 1,
        createdAt: stamp,
        updatedAt: stamp,
        wordCount: 0,
      };
      const ok = await writeBatch([{ store: 'chapters', type: 'put', value: chapter }]);
      if (!ok) throw new Error('创建章节失败');
      await touchNovel(novelId);
      notify();
      return chapter;
    });
  }

  async function touchNovel(novelId) {
    if (!novelId) return;
    const novel = await readOne('novels', novelId);
    if (!novel) return;
    const next = Object.assign({}, novel, { updatedAt: now() });
    await writeBatch([{ store: 'novels', type: 'put', value: next }]);
  }

  /**
   * R81: create many chapters (with their text) in ONE transaction.
   *
   * `importNow` used to call `createChapter` per row, and that function reads the
   * whole `chapters` table to find the next `order` — a 1000-chapter epub meant
   * half a million row decodes and a freeze on the import screen. This reads the
   * table once, seals each body, and writes everything in a single batch.
   */
  async function createChapters(novelId, entries) {
    if (!novelId) throw new Error('缺少小说 ID');
    const list = Array.isArray(entries) ? entries.filter(Boolean) : [];
    if (!list.length) return [];
    return serialise('chapter', async function () {
      const siblings = (await readAll('chapters')).filter(function (row) {
        return row && row.novelId === novelId;
      });
      let maxOrder = -1;
      for (let i = 0; i < siblings.length; i += 1) {
        const value = Number(siblings[i].order);
        if (Number.isFinite(value) && value > maxOrder) maxOrder = value;
      }
      const stamp = now();
      const created = [];
      const ops = [];
      for (let i = 0; i < list.length; i += 1) {
        const data = list[i] || {};
        const text = String(data.content == null ? '' : data.content);
        const words =
          NW.format && typeof NW.format.wordCount === 'function'
            ? NW.format.wordCount(text)
            : text.replace(/\s+/g, '').length;
        const chapter = {
          id: uid('chapter'),
          novelId: novelId,
          parentId: data.parentId == null ? null : data.parentId,
          title: String(data.title == null ? '' : data.title).trim() || '未命名章节',
          content: await sealContent(text),
          order: maxOrder + 1 + i,
          createdAt: stamp,
          updatedAt: stamp,
          wordCount: words,
        };
        // R109: 导入时带正文的章节，首次编辑就从导入这一刻算起。
        if (text) chapter.firstEditAt = stamp;
        created.push(chapter);
        ops.push({ store: 'chapters', type: 'put', value: chapter });
      }
      const ok = await writeBatch(ops);
      if (!ok) throw new Error('创建章节失败');
      await touchNovel(novelId);
      notify();
      return created;
    });
  }

  async function updateChapter(id, patch) {
    // R81: this and `saveChapterContent` both rewrite the whole row, and the
    // edit→save path runs on a 1.2s debounce. Without the same queue the chapter
    // creator uses, a rename that read the row before a save could write its old
    // `content` back afterwards (the audit's 「改名把正文写回旧版本」).
    return serialise('chapter', function () {
      return updateChapterUnlocked(id, patch);
    });
  }

  async function updateChapterUnlocked(id, patch) {
    if (!id || !patch) return undefined;
    const current = await readOne('chapters', id);
    if (!current) return undefined;
    const next = Object.assign({}, current);
    if (Object.prototype.hasOwnProperty.call(patch, 'title')) {
      next.title = String(patch.title == null ? '' : patch.title).trim() || '未命名章节';
    }
    if (Object.prototype.hasOwnProperty.call(patch, 'parentId')) {
      next.parentId = patch.parentId == null ? null : patch.parentId;
    }
    if (Object.prototype.hasOwnProperty.call(patch, 'order')) {
      const order = Number(patch.order);
      if (Number.isFinite(order)) next.order = order;
    }
    // R77: 写作状态 / 一句话简介 / 本章目标. All three are optional and unknown
    // values are ignored rather than stored, so an older row keeps behaving.
    if (Object.prototype.hasOwnProperty.call(patch, 'status')) {
      const status = String(patch.status || '');
      if (status === 'draft' || status === 'revising' || status === 'done') next.status = status;
      else delete next.status;
    }
    if (Object.prototype.hasOwnProperty.call(patch, 'summary')) {
      const summary = String(patch.summary == null ? '' : patch.summary).trim().slice(0, 200);
      if (summary) next.summary = summary;
      else delete next.summary;
    }
    if (Object.prototype.hasOwnProperty.call(patch, 'targetWords')) {
      const target = Math.round(Number(patch.targetWords) || 0);
      if (target > 0) next.targetWords = Math.min(target, 1000000);
      else delete next.targetWords;
    }
    next.updatedAt = now();
    const ok = await writeBatch([{ store: 'chapters', type: 'put', value: next }]);
    if (!ok) return undefined;
    if (next.novelId) await touchNovel(next.novelId);
    notify();
    return hydrateChapter(next);
  }

  /** Moves a chapter under `parentId` at `orderIndex`, renumbering its new siblings. */
  async function moveChapter(id, parentId, orderIndex) {
    if (!id) return;
    // Two quick drags used to read the same sibling list and renumber every row
    // from it, leaving duplicate `order` values behind; the same queue that
    // guards createChapter keeps the second drag working from the first result.
    return serialise('chapter', async function () {
      await moveChapterUnlocked(id, parentId, orderIndex);
    });
  }

  async function moveChapterUnlocked(id, parentId, orderIndex) {
    const current = await readOne('chapters', id);
    if (!current) return;
    const targetParent = parentId == null ? null : parentId;
    if (targetParent === id) return; // never parent a chapter to itself

    const all = await readAll('chapters');
    const novelId = current.novelId;
    // refuse to re-parent a chapter under one of its own descendants
    const descendants = collectDescendants(all, id);
    if (descendants.indexOf(targetParent) >= 0) return;

    const siblings = all.filter(function (row) {
      return (
        row &&
        row.id &&
        row.novelId === novelId &&
        row.id !== id &&
        (row.parentId == null ? null : row.parentId) === targetParent
      );
    });
    siblings.sort(chapterSort);

    const requested = Number(orderIndex);
    const insertAt = Number.isFinite(requested)
      ? Math.max(0, Math.min(siblings.length, Math.floor(requested)))
      : siblings.length;

    const ordered = siblings.slice();
    ordered.splice(insertAt, 0, Object.assign({}, current, { parentId: targetParent, updatedAt: now() }));

    const ops = [];
    for (let i = 0; i < ordered.length; i += 1) {
      const row = ordered[i];
      if (Number(row.order) !== i || row.id === id) {
        ops.push({ store: 'chapters', type: 'put', value: Object.assign({}, row, { order: i }) });
      }
    }
    await writeBatch(ops);
    if (novelId) await touchNovel(novelId);
    notify();
  }

  /** Ids of every descendant of `rootId` (never includes rootId), cycle-safe. */
  function collectDescendants(rows, rootId) {
    const byParent = {};
    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i];
      if (!row || !row.id) continue;
      const key = row.parentId == null ? '\u0000root' : String(row.parentId);
      if (!byParent[key]) byParent[key] = [];
      byParent[key].push(row);
    }
    const out = [];
    const seen = {};
    seen[rootId] = true;
    const queue = [rootId];
    while (queue.length) {
      const parent = queue.shift();
      const kids = byParent[String(parent)] || [];
      for (let i = 0; i < kids.length; i += 1) {
        const kid = kids[i];
        if (!kid || seen[kid.id]) continue;
        seen[kid.id] = true;
        out.push(kid.id);
        queue.push(kid.id);
      }
    }
    return out;
  }

  async function deleteChapter(id) {
    if (!id) return;
    // Strict read: with the swallowing readAll, a failed read looked like a
    // missing chapter and the delete reported success while doing nothing (or,
    // worse, deleted a chapter without capturing its subtree into the trash).
    const all = await readAllStrict('chapters');
    const root = all.filter(function (row) {
      return row && row.id === id;
    })[0];
    if (!root) return;

    const sameNovel = all.filter(function (row) {
      return row && row.id && row.novelId === root.novelId;
    });
    const doomedIds = [id].concat(collectDescendants(sameNovel, id));
    const idSet = {};
    for (let i = 0; i < doomedIds.length; i += 1) idSet[doomedIds[i]] = true;
    const doomed = sameNovel.filter(function (row) {
      return idSet[row.id];
    });

    const allVersions = await readAllStrict('versions');
    const versions = allVersions.filter(function (row) {
      return row && idSet[row.chapterId];
    });

    const trashItem = {
      id: uid('trash'),
      kind: 'chapter',
      title: root.title || '未命名章节',
      deletedAt: now(),
      payload: { chapter: root, chapters: doomed, versions: versions, novelId: root.novelId },
    };

    const ops = [{ store: 'trash', type: 'put', value: trashItem }];
    for (let i = 0; i < doomed.length; i += 1) {
      ops.push({ store: 'chapters', type: 'delete', key: doomed[i].id });
    }
    for (let i = 0; i < versions.length; i += 1) {
      ops.push({ store: 'versions', type: 'delete', key: versions[i].id });
    }
    // R47: annotations live on character offsets inside these chapters, so they
    // go with them. Parked in the trash payload rather than deleted outright:
    // 撤销 puts the text back, and an underline that reappears with it costs
    // nothing while a silently lost one is a small betrayal of the writer.
    const allMarks = await readAllStrict('marks');
    const marks = allMarks.filter(function (row) {
      return row && idSet[row.chapterId];
    });
    if (marks.length) {
      trashItem.payload.marks = marks;
      for (let i = 0; i < marks.length; i += 1) {
        ops.push({ store: 'marks', type: 'delete', key: marks[i].id });
      }
    }
    const allRevisions = await readAllStrict('revisions');
    const revisions = allRevisions.filter(function (row) {
      return row && idSet[row.chapterId];
    });
    if (revisions.length) {
      trashItem.payload.revisions = revisions;
      for (let i = 0; i < revisions.length; i += 1) {
        ops.push({ store: 'revisions', type: 'delete', key: revisions[i].id });
      }
    }
    const ok = await writeBatch(ops);
    // B3: a half-done delete must not return a trash id as if it succeeded.
    if (!ok) {
      const detail = lastWriteError && lastWriteError.message ? '（' + lastWriteError.message + '）' : '';
      throw new Error('删除章节失败：IndexedDB 写入未完成' + detail);
    }
    if (root.novelId) await touchNovel(root.novelId);
    notify();
    // R22: hand the trash id back so the UI can offer 撤销 on the toast. The
    // row already sits in 回收站, but nobody wants to open a dialog to undo a
    // mis-click.
    return trashItem.id;
  }

  function saveChapterContent(id, content) {
    // R81: serialised with chapter creation / renames / moves (see updateChapter).
    return serialise('chapter', function () {
      return saveChapterContentUnlocked(id, content);
    });
  }

  async function saveChapterContentUnlocked(id, content) {
    if (!id) return;
    const current = await readOne('chapters', id);
    if (!current) return;
    const text = content == null ? '' : String(content);
    // Data-loss guard. While the key is cold the stored ciphertext cannot be
    // opened by anyone, so *any* write is either a downgrade of that ciphertext
    // to plaintext (the exact bug seen when the editor unmounts right after
    // lock() and flushes its plaintext buffer) or an erase when the reader saw
    // ''. Both are refused; the row keeps its ciphertext and the next unlock
    // shows the real text. With the key present an empty buffer is a legitimate
    // "clear the chapter" action and must go through.
    const keyCold = !(NW.crypto && typeof NW.crypto.isUnlocked === 'function' && NW.crypto.isUnlocked());
    if (keyCold && isCipher(current.content)) {
      try {
        if (typeof console !== 'undefined' && console && console.warn) {
          console.warn('[novel-writer] 已锁定，拒绝用明文/空内容覆盖密文：' + String(id));
        }
      } catch (e) {
        /* ignore */
      }
      // B2: this used to return quietly, so the caller rendered 「已保存」 while
      // the buffer was dropped. A refused write is a failed save and must throw.
      const error = new Error('正文已加密且当前处于锁定状态，本次保存已取消（内容未写入）');
      error.code = 'locked';
      throw error;
    }
    const stored = await sealContent(text);
    // The guard above reads the key once; the lock can land before this write
    // lands. sealContent refuses to persist plaintext while encryption is
    // configured, but a stale reader could still see a non-encrypted result;
    // shape beats intent, so a ciphertext row stays one.
    if (isCipher(current.content) && !isCipher(stored)) {
      try {
        if (typeof console !== 'undefined' && console && console.warn) {
          console.warn('[novel-writer] 加密状态在保存过程中变化，已放弃这次写入以保住密文：' + String(id));
        }
      } catch (e) {
        /* ignore */
      }
      const error = new Error('加密状态在保存过程中变化，本次保存已取消（内容未写入）');
      error.code = 'locked';
      throw error;
    }
    const words =
      NW.format && typeof NW.format.wordCount === 'function'
        ? NW.format.wordCount(text)
        : text.replace(/\s+/g, '').length;
    const stamp = now();
    const next = Object.assign({}, current, {
      content: stored,
      wordCount: words,
      updatedAt: stamp,
    });
    // R109: 第一次真正保存正文的时间。createdAt 是建章时间，可能早于动笔，
    // 目录里的「首次编辑」用它；老数据没有这个字段时回退到 createdAt。
    if (!next.firstEditAt) next.firstEditAt = stamp;
    const ok = await writeBatch([{ store: 'chapters', type: 'put', value: next }]);
    // A failed write must not look like a save. The editor and the status bar key
    // 「已保存」 off this call resolving, and `writeBatch` turns every IndexedDB
    // failure (quota, a closed connection after `onversionchange`, an aborted
    // transaction) into `false`. Returning quietly here left the new text in
    // memory only: switching chapters or reloading lost it while the UI still
    // said 已保存. Throwing lands in `saveChapter`'s catch, which sets 'error'.
    if (!ok) {
      const detail = lastWriteError && lastWriteError.message ? '（' + lastWriteError.message + '）' : '';
      throw new Error('保存正文失败：IndexedDB 写入未完成' + detail);
    }
    if (next.novelId) await touchNovel(next.novelId);
    notify();
  }

  // -------------------------------- history ----------------------------------

  /**
   * Saves a version snapshot. `options.kind === 'final'` marks a deliberate
   * 完稿 version (see NW.FolioTab / NW.FolioDrawer); everything else is the automatic
   * browsing snapshot and keeps the old 50-entry cap. Final versions are kept
   * until the user deletes them, so a manuscript's finished drafts never expire.
   */
  async function saveVersion(chapterId, content, options) {
    if (!chapterId) return undefined;
    const opts = options || {};
    const kind = opts.kind === 'final' ? 'final' : '';
    const text = content == null ? '' : String(content);
    if (kind === 'final' && !text.trim()) return undefined;
    const stored = await sealContent(text);
    const words = countWords(text);
    const version = {
      id: uid('ver'),
      chapterId: chapterId,
      content: stored,
      words: words,
      createdAt: nextVersionStamp(),
    };
    if (kind === 'final') {
      version.kind = 'final';
      let label = String(opts.label == null ? '' : opts.label).trim().slice(0, 40);
      if (!label) {
        const siblings = await readIndex('versions', 'byChapterId', chapterId);
        let finals = 0;
        let highest = 0;
        for (let i = 0; i < siblings.length; i += 1) {
          const sibling = siblings[i];
          if (!sibling || sibling.kind !== 'final') continue;
          finals += 1;
          const match = /^第\s*(\d+)\s*稿$/.exec(String(sibling.label || '').trim());
          if (match) highest = Math.max(highest, Number(match[1]) || 0);
        }
        // A deleted middle draft must not make the next save reuse its number.
        label = '第' + (Math.max(finals, highest) + 1) + '稿';
      }
      version.label = label;
      const note = String(opts.note == null ? '' : opts.note).trim().slice(0, 200);
      if (note) version.note = note;
    }
    const ok = await writeBatch([{ store: 'versions', type: 'put', value: version }]);
    if (!ok) return undefined;

    // Only automatic history is capped. A selected 定稿 is never pruned even if
    // it happens to be an old auto snapshot (defensive: older builds could have
    // set finalVersionId before `kind` existed).
    let protectedId = '';
    try {
      const chapter = await readOne('chapters', chapterId);
      if (chapter && chapter.finalVersionId) protectedId = String(chapter.finalVersionId);
    } catch (err) {
      /* a missing chapter must not block saving the snapshot */
    }
    const existing = await readIndex('versions', 'byChapterId', chapterId);
    const autos = existing.filter(function (row) {
      return row && row.kind !== 'final' && row.id !== protectedId;
    });
    if (autos.length > VERSION_LIMIT) {
      autos.sort(function (a, b) {
        return (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0);
      });
      const ops = [];
      for (let i = VERSION_LIMIT; i < autos.length; i += 1) {
        ops.push({ store: 'versions', type: 'delete', key: autos[i].id });
      }
      if (ops.length) await writeBatch(ops);
    }
    notify();
    return Object.assign({}, version, { content: text });
  }

  /**
   * Lists a chapter's versions newest-first. `{meta:true}` skips decryption and
   * returns empty `content`, for the version timeline which only needs labels,
   * timestamps and word counts.
   */
  async function listVersions(chapterId, options) {
    if (!chapterId) return [];
    const meta = !!(options && options.meta);
    const rows = await readIndex('versions', 'byChapterId', chapterId);
    rows.sort(function (a, b) {
      return (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0);
    });
    const out = [];
    for (let i = 0; i < rows.length; i += 1) {
      if (meta) {
        const row = Object.assign({}, rows[i], { content: '' });
        const stored = Number(row.words);
        row.words = Number.isFinite(stored) && stored >= 0 ? stored : 0;
        out.push(row);
        continue;
      }
      out.push(await hydrateVersion(rows[i]));
    }
    return out;
  }

  /** Marks one version as the chapter's 定稿 (null clears the selection). */
  async function setFinalVersion(chapterId, versionId) {
    if (!chapterId) return undefined;
    return serialise('chapter', async function () {
      const chapter = await readOne('chapters', chapterId);
      if (!chapter) return undefined;
      const next = Object.assign({}, chapter);
      if (versionId) {
        const version = await readOne('versions', versionId);
        if (!version || version.chapterId !== chapterId) throw new Error('该版本不属于当前章节');
        next.finalVersionId = version.id;
        next.finalVersionAt = now();
      } else {
        delete next.finalVersionId;
        delete next.finalVersionAt;
      }
      next.updatedAt = now();
      const ok = await writeBatch([{ store: 'chapters', type: 'put', value: next }]);
      if (!ok) throw new Error('设定定稿失败');
      if (next.novelId) await touchNovel(next.novelId);
      notify();
      return hydrateChapter(next);
    });
  }

  /** Deletes one version; if it was the chapter's 定稿, that marker is cleared. */
  async function deleteVersion(id) {
    if (!id) return false;
    return serialise('chapter', async function () {
      const version = await readOne('versions', id);
      if (!version) return false;
      const chapter = version.chapterId ? await readOne('chapters', version.chapterId) : undefined;
      const ops = [{ store: 'versions', type: 'delete', key: id }];
      let nextChapter;
      if (chapter) {
        nextChapter = Object.assign({}, chapter);
        if (nextChapter.finalVersionId === id) {
          delete nextChapter.finalVersionId;
          delete nextChapter.finalVersionAt;
        }
        nextChapter.updatedAt = now();
        ops.push({ store: 'chapters', type: 'put', value: nextChapter });
      }
      const ok = await writeBatch(ops);
      if (!ok) throw new Error('删除版本失败');
      if (nextChapter && nextChapter.novelId) await touchNovel(nextChapter.novelId);
      // R295: 手机生成的完稿在镜像里没有删除 op，本地记住墓碑，由下一次
      // sync.push（deletedVersionIds）告诉宿主机；推送成功前 pull 也不能把它
      // 重新写回来。
      if (version.kind === 'final') noteVersionTombstone(String(id));
      notify();
      return true;
    });
  }

  // R295: 同步墓碑只记被删除的 final id，放在 localStorage 里足以跨刷新存续；
  // 真正权威的墓碑保存在宿主机镜像，推送成功返回后这里就可以清掉。
  const VERSION_TOMBSTONES_KEY = 'nw-version-tombstones-v1';

  function readVersionTombstones() {
    try {
      if (typeof localStorage === 'undefined') return [];
      const parsed = JSON.parse(localStorage.getItem(VERSION_TOMBSTONES_KEY) || '[]');
      return Array.isArray(parsed) ? parsed.map((v) => String(v || '').trim()).filter(Boolean).slice(-400) : [];
    } catch (err) {
      return [];
    }
  }

  function writeVersionTombstones(ids) {
    try {
      if (typeof localStorage === 'undefined') return;
      const unique = Array.from(new Set(ids.map((v) => String(v || '').trim()).filter(Boolean))).slice(-400);
      if (unique.length) localStorage.setItem(VERSION_TOMBSTONES_KEY, JSON.stringify(unique));
      else localStorage.removeItem(VERSION_TOMBSTONES_KEY);
    } catch (err) {
      /* ignore private-mode quota */
    }
  }

  function noteVersionTombstone(id) {
    if (!id) return;
    const list = readVersionTombstones();
    if (!list.includes(String(id))) {
      list.push(String(id));
      writeVersionTombstones(list);
    }
  }

  function listVersionTombstones() {
    return readVersionTombstones();
  }

  function clearVersionTombstones(ids) {
    if (!Array.isArray(ids) || !ids.length) return;
    const drop = new Set(ids.map((v) => String(v || '')));
    writeVersionTombstones(readVersionTombstones().filter((id) => !drop.has(id)));
  }

  /**
   * R295: 把镜像里手机（或另一台桌面）留下的 final 写进本机 IndexedDB。
   * 完稿不可变，只补缺、不覆盖本机已有的同名版本，避免旧镜像回滚后来编辑过的
   * 元数据；正文照常过 sealContent，让「正文加密」打开时库里不出现明文完稿。
   * 本机待推送的删除墓碑优先于镜像，避免删完下一秒又被轮询拉回来。
   */
  async function applyFinals(versions, allowedChapterIds, deletedVersionIds) {
    const list = Array.isArray(versions) ? versions : [];
    const deleted = new Set(
      (Array.isArray(deletedVersionIds) ? deletedVersionIds : [])
        .map((value) => String(value == null ? '' : value))
        .filter(Boolean)
    );
    if (!list.length && !deleted.size) return 0;
    const allowed = allowedChapterIds instanceof Set
      ? allowedChapterIds
      : (Array.isArray(allowedChapterIds) ? new Set(allowedChapterIds.map(String)) : null);
    const existing = (await readAll('versions')) || [];
    const have = new Set(existing.map((row) => String(row && row.id)).filter(Boolean));
    const dead = new Set(readVersionTombstones());
    const ops = [];
    // R307: a final deleted on the phone is reported through deletedVersionIds.
    // Remove the local row too, otherwise the 6-second pull would keep showing
    // a final that no longer exists in the mirror or on the phone.
    for (const row of existing) {
      if (!row || row.id == null) continue;
      const id = String(row.id);
      if (!deleted.has(id) || dead.has(id)) continue;
      ops.push({ store: 'versions', type: 'delete', key: id });
      have.delete(id);
      dead.add(id);
    }
    for (const row of list) {
      if (!row || typeof row !== 'object' || row.kind !== 'final' || row.id == null || row.chapterId == null) continue;
      const id = String(row.id);
      // R295: 旧镜像或并发推送可能还带着已删章节的完稿；不能把它作为孤儿写回本机。
      if (allowed && !allowed.has(String(row.chapterId))) continue;
      if (have.has(id) || dead.has(id)) continue;
      const body = typeof row.content === 'string' ? row.content : '';
      if (!body.trim()) continue;
      const sealedBody = await sealContent(body);
      const value = {
        id,
        chapterId: String(row.chapterId),
        kind: 'final',
        content: sealedBody,
        words: countWords(body),
        createdAt: Number(row.createdAt) || now(),
        enc: null,
      };
      const label = String(row.label == null ? '' : row.label).trim().slice(0, 80);
      if (label) value.label = label;
      const note = String(row.note == null ? '' : row.note).trim().slice(0, 400);
      if (note) value.note = note;
      ops.push({ store: 'versions', type: 'put', value });
      have.add(id);
    }
    if (!ops.length) return 0;
    const ok = await writeBatch(ops);
    if (!ok) throw new Error('写入手机完稿失败');
    notify();
    return ops.length;
  }

  /**
   * Chapter rows for export / submission. Chapters with a valid 定稿 version
   * expose that version's text instead of the live buffer; chapters without
   * one are returned unchanged. This is the ONE place both paths resolve the
   * manuscript, so a chosen 定稿 means the same thing everywhere.
   */
  async function listChaptersForOutput(novelId) {
    const rows = await listChapters(novelId);
    const out = [];
    for (let i = 0; i < rows.length; i += 1) {
      const chapter = rows[i];
      if (!chapter || !chapter.finalVersionId) {
        out.push(chapter);
        continue;
      }
      let final;
      try {
        final = await getVersion(chapter.finalVersionId);
      } catch (err) {
        final = undefined;
      }
      if (!final || final.chapterId !== chapter.id || final.locked) {
        out.push(Object.assign({}, chapter, { finalMissing: true }));
        continue;
      }
      const content = String(final.content == null ? '' : final.content);
      out.push(
        Object.assign({}, chapter, {
          content: content,
          wordCount: Number.isFinite(Number(final.words)) ? Number(final.words) : countWords(content),
          finalVersionId: final.id,
          finalLabel: final.label || '',
          finalCreatedAt: final.createdAt || 0,
          contentSource: 'final',
        }),
      );
    }
    return out;
  }

  async function getVersion(id) {
    if (!id) return undefined;
    const record = await readOne('versions', id);
    if (!record) return undefined;
    return hydrateVersion(record);
  }

  /**
   * R241 · F2：把 AI 打分结果挂在版本行上（【裁定 Q-05】，明文元数据，与加密的
   * `content` 并存）。
   *
   * 【硬约束 H-13】必须用 `readOne`（原始行）而不是 `getVersion`（已解密）——
   * 否则会把明文写回 `content`，破坏 `enc:v1:` 密文形态（既有
   * `saveChapterContentUnlocked` 的数据丢失守卫就是防这个）。
   *
   * `score === null` 清除分数；同 versionId 反复打分只保留最后一次（覆盖写）。
   * 返回值**不解密**（`content: ''`），避免在锁屏态抛错。
   */
  async function setVersionScore(versionId, score) {
    if (!versionId) return undefined;
    return serialise('chapter', async function () {
      const raw = await readOne('versions', String(versionId));
      if (!raw) return undefined;
      const next = Object.assign({}, raw);
      if (score === null || score === undefined) delete next.score;
      else next.score = score;
      const ok = await writeBatch([{ store: 'versions', type: 'put', value: next }]);
      if (!ok) throw new Error('保存评分失败');
      notify();
      return Object.assign({}, next, { content: '' });
    });
  }

  // --------------------------------- trash -----------------------------------

  async function listTrash() {
    const rows = await readAll('trash');
    return rows
      .filter(function (row) {
        return row && row.id;
      })
      .sort(function (a, b) {
        return (Number(b.deletedAt) || 0) - (Number(a.deletedAt) || 0);
      });
  }

  async function restoreTrash(id) {
    if (!id) return;
    const item = await readOne('trash', id);
    if (!item) return;
    const payload = item.payload || {};
    const ops = [];

    if (item.kind === 'novel') {
      // Restoring must be a deliberate resurrection, not just a re-insert of the
      // old row: the sync engine decides tombstone-vs-live by timestamp, and the
      // peer still carries the tombstone stamped at deletion time. Re-using the
      // book's original `updatedAt` would therefore lose the merge and delete
      // the book again on the next sync tick.
      if (payload.novel) {
        ops.push({ store: 'novels', type: 'put', value: Object.assign({}, payload.novel, { updatedAt: now() }) });
      }
      const chapters = Array.isArray(payload.chapters) ? payload.chapters : [];
      for (let i = 0; i < chapters.length; i += 1) {
        ops.push({ store: 'chapters', type: 'put', value: chapters[i] });
      }
      const versions = Array.isArray(payload.versions) ? payload.versions : [];
      for (let i = 0; i < versions.length; i += 1) {
        ops.push({ store: 'versions', type: 'put', value: versions[i] });
      }
    } else {
      const chapters = Array.isArray(payload.chapters)
        ? payload.chapters
        : payload.chapter
          ? [payload.chapter]
          : [];
      for (let i = 0; i < chapters.length; i += 1) {
        ops.push({ store: 'chapters', type: 'put', value: chapters[i] });
      }
      const versions = Array.isArray(payload.versions) ? payload.versions : [];
      for (let i = 0; i < versions.length; i += 1) {
        ops.push({ store: 'versions', type: 'put', value: versions[i] });
      }
    }

    ops.push({ store: 'trash', type: 'delete', key: id });
    // R47: annotations ride along with the text they were drawn on. Older trash
    // rows simply have no `marks` array, which restores exactly as before.
    const restoredMarks = Array.isArray(payload.marks) ? payload.marks : [];
    for (let i = 0; i < restoredMarks.length; i += 1) {
      const row = restoredMarks[i];
      if (!row || !row.id) continue;
      ops.push({ store: 'marks', type: 'put', value: row });
    }
    // R82: 设定集 / 已接收建议 travel with the trash payload too, so deleting a
    // book and undoing it no longer leaves those rows orphaned (or loses them
    // when the trash is emptied).
    for (const key of ['lore', 'revisions']) {
      const rows = Array.isArray(payload[key]) ? payload[key] : [];
      for (let i = 0; i < rows.length; i += 1) {
        const row = rows[i];
        if (!row || !row.id) continue;
        ops.push({ store: key, type: 'put', value: row });
      }
    }
    // R241: 书籍大纲随书还原。这是**独立循环**——上面的 ['lore', 'revisions']
    // 字面量被 scripts/verify-no-notes.mjs 当构建门禁断言（必须恰好出现一次），
    // 改它会让 npm run build 必然 FAIL，所以绝对不能往那个数组里加键。
    for (const key of ['outlines']) {
      const rows = Array.isArray(payload[key]) ? payload[key] : [];
      for (let i = 0; i < rows.length; i += 1) {
        const row = rows[i];
        if (!row || !row.id) continue;
        ops.push({ store: key, type: 'put', value: row });
      }
    }
    const ok = await writeBatch(ops);
    // B3: the trash row was going to be deleted in the same batch; reporting
    // success on a failed write showed a restored manuscript that was not there.
    if (!ok) {
      const detail = lastWriteError && lastWriteError.message ? '（' + lastWriteError.message + '）' : '';
      throw new Error('恢复失败：IndexedDB 写入未完成' + detail);
    }
    notify();
  }

  async function emptyTrash() {
    const ok = await writeBatch([{ store: 'trash', type: 'clear' }]);
    if (!ok) {
      const detail = lastWriteError && lastWriteError.message ? '（' + lastWriteError.message + '）' : '';
      throw new Error('清空回收站失败：IndexedDB 写入未完成' + detail);
    }
    notify();
  }

  // -------------------------------- settings ---------------------------------

  function mergeSettings(base, patch) {
    const out = Object.assign({}, base);
    if (!patch || typeof patch !== 'object') return out;
    const keys = Object.keys(patch);
    for (let i = 0; i < keys.length; i += 1) {
      const key = keys[i];
      const value = patch[key];
      if (key === 'backup' && value && typeof value === 'object' && !Array.isArray(value)) {
        out.backup = Object.assign({}, base.backup || {}, value);
      } else if (key === 'shortcuts' && value && typeof value === 'object' && !Array.isArray(value)) {
        out.shortcuts = Object.assign({}, base.shortcuts || {}, value);
      } else if (value !== undefined) {
        out[key] = value;
      }
    }
    return out;
  }

  async function getSettings() {
    const row = await readOne('settings', SETTINGS_KEY);
    const stored = row && row.value && typeof row.value === 'object' ? row.value : {};
    return mergeSettings(DEFAULT_SETTINGS, stored);
  }

  /**
   * R80: did this profile ever save settings?
   *
   * `getSettings()` merges the defaults, so it cannot tell "the writer chose
   * these" from "the profile was wiped". The boot sequence uses this to decide
   * whether the host-side copy (`client.state`) should be adopted — losing a
   * theme or a font size to a host reinstall is exactly the complaint this
   * answers.
   */
  async function hasSettings() {
    const row = await readOne('settings', SETTINGS_KEY);
    return Boolean(row && row.value && typeof row.value === 'object');
  }

  async function saveSettings(patch) {
    // Serialised: concurrent patches must both land. Previously two calls in the
    // same tick read the same row, so the second write dropped the first change
    // (e.g. picking a theme and a font size together reverted the theme).
    return serialise('settings', async function () {
      const current = await getSettings();
      const next = mergeSettings(current, patch);
      const ok = await writeBatch([{ store: 'settings', type: 'put', value: { key: SETTINGS_KEY, value: next } }]);
      if (!ok) return current;
      notify();
      return next;
    });
  }


  /**
   * R47: annotations.
   *
   * A mark is a range inside one chapter's text — `{start, end}` measured in
   * characters of `chapter.content` — plus a `kind` and, for 批注, a `note`.
   * Marks are deliberately *not* edits: the manuscript keeps the words the
   * writer typed, and a mark is only an overlay drawn behind them. That way
   * annotating can never reflow the sentence, and deleting a mark always
   * restores the page exactly.
   *
   *   kind: 'underline' | 'strike' | 'comment'
   *
   * `strike` is 删除线 — "this paragraph goes" — and is the reason the mark has
   * to be drawn by the editor rather than carried in the text: a struck line
   * still has to count for the word total until the writer deletes it.
   *
   * R48 dropped the fourth kind (待改). Three marks are enough to say what a
   * writer actually says to themselves — "this line is good", "this line goes",
   * "here is why" — and the extra kind only made the toolbar one button longer.
   * Rows written by R47 keep working: `todo` is normalised to `underline`
   * rather than rejected, so no annotation disappears from an older shelf.
   *
   * R53e: 文字只属于批注. `note` is not a free-floating extra that any kind may
   * carry — it *is* what makes a mark a comment. A row with words in `note` is
   * stored as `comment` whatever kind was asked for, so a range can no longer
   * be an underline and a comment at the same time (that double identity is
   * what made 下划线 and 批注 look like two names for one thing). Rows written
   * before this keep their note and simply read back as comments.
   */
  const MARK_KINDS = { underline: 1, strike: 1, comment: 1 };

  function cleanMark(input) {
    const data = input || {};
    const chapterId = String(data.chapterId || '');
    if (!chapterId) return null;
    const raw = String(data.kind || '');
    const start = Math.max(0, Math.round(Number(data.start) || 0));
    const end = Math.max(start, Math.round(Number(data.end) || 0));
    if (end <= start) return null;
    const note = String(data.note == null ? '' : data.note).slice(0, 400);
    // R53e：文字只属于批注。下划线是「这句好」、删除线是「这句要删」，两者都是
    // 指一下就走；批注是「这里有话」。一条线一旦带了文字，它就已经是批注了，
    // kind 只决定它画成什么样子。把这条不变式钉在写入端，就不会再出现「一条
    // 下划线底下带一条批注」那种两个身份叠在同一句话上的状态——用户说的「重复」
    // 指的就是它。反过来，comment 允许暂时没有文字（刚建出来还没写的那一下）。
    const kind = note.trim()
      ? 'comment'
      : (raw === 'todo' ? 'underline' : (MARK_KINDS[raw] ? raw : 'underline'));
    return {
      chapterId: chapterId,
      novelId: data.novelId ? String(data.novelId) : '',
      kind: kind,
      start: start,
      end: end,
      // The quoted words are stored alongside the offsets so a mark still says
      // something useful after the paragraph around it is rewritten — the
      // offsets drift, the quote does not.
      quote: String(data.quote == null ? '' : data.quote).slice(0, 240),
      note: note,
    };
  }

  async function listMarks(novelId, chapterId) {
    let rows;
    if (chapterId != null && String(chapterId)) {
      rows = await readIndex('marks', 'byChapterId', String(chapterId));
    } else if (novelId != null && String(novelId)) {
      rows = await readIndex('marks', 'byNovelId', String(novelId));
    } else {
      rows = await readAll('marks');
    }
    return (rows || [])
      .filter(function (row) {
        return row && row.id;
      })
      .map(function (row) {
        // R47 rows may carry the retired `todo` kind. Rewrite it on the way out
        // rather than rewriting the database: an older backup restored later
        // must not bring the kind back either.
        if (String(row.kind) === 'todo') {
          return Object.assign({}, row, { kind: 'underline' });
        }
        // R53e: a row written before 文字只属于批注 could be an underline that
        // also carried words. It is a comment — it always was, the kind just
        // did not say so. Normalising on read keeps the old shelf intact and
        // makes the rule true for everything the UI ever sees.
        if (String(row.note || '').trim() && String(row.kind) !== 'comment') {
          return Object.assign({}, row, { kind: 'comment' });
        }
        return row;
      })
      .sort(function (a, b) {
        return (Number(a.start) || 0) - (Number(b.start) || 0) || (Number(a.end) || 0) - (Number(b.end) || 0);
      });
  }

  /**
   * R53: one range of words carries at most one annotation.
   *
   * Re-selecting the same sentence and drawing another line used to insert a
   * second row: the two lines painted on top of each other, and deleting the
   * visible one left the other behind — so the writer had to press 删除 once per
   * accidental duplicate. A range is now the identity of a mark: re-drawing it
   * rewrites the existing row (kind / note) instead of adding a sibling, and
   * deleting it removes every duplicate that an older build left in the store.
   */
  function sameRange(a, b) {
    if (!a || !b) return false;
    if (String(a.chapterId || '') !== String(b.chapterId || '')) return false;
    return (Math.round(Number(a.start) || 0) === Math.round(Number(b.start) || 0))
      && (Math.round(Number(a.end) || 0) === Math.round(Number(b.end) || 0));
  }

  async function sameRangeRows(clean) {
    const rows = await listMarks(null, clean.chapterId);
    return (rows || []).filter(function (row) {
      return sameRange(row, clean);
    });
  }

  async function createMark(input) {
    const clean = cleanMark(input);
    if (!clean) return undefined;
    const stamp = now();
    // R52: honour an id the caller already painted with. The editor draws the
    // line the instant it is asked for and then tells the app to persist it; if
    // the row came back under a different id, the card that was just opened
    // would point at a mark that does not exist and 删除 would do nothing.
    const wanted = input && input.id ? String(input.id) : '';
    const siblings = await sameRangeRows(clean);
    if (siblings.length) {
      // Keep the oldest row as the one the UI has been pointing at; clean up any
      // duplicates an older build wrote for the same range.
      const keep = siblings[0];
      const mergedNote = clean.note ? clean.note : String(keep.note || '');
      const merged = Object.assign({}, keep, {
        // R53e：文字说了算。合并后只要还有字，它就必须是批注——否则会出现
        // 「kind=strike 但身上带 note」的行，刷新之后又变回一条批注，看着像
        // 改了没生效。
        kind: mergedNote.trim() ? 'comment' : clean.kind,
        // An empty note on a re-draw must not wipe a note the writer already
        // wrote — switching an underline to a strike should keep its comment.
        note: mergedNote,
        quote: clean.quote || String(keep.quote || ''),
        novelId: clean.novelId || String(keep.novelId || ''),
        updatedAt: stamp,
      });
      const ops = [{ store: 'marks', type: 'put', value: merged }];
      for (let i = 1; i < siblings.length; i += 1) {
        ops.push({ store: 'marks', type: 'delete', key: siblings[i].id });
      }
      if (wanted && siblings.every(function (row) { return String(row.id) !== wanted; })) {
        // The caller painted with a fresh id; it never reached the store, but
        // drop it anyway so a retry can not resurrect it.
        ops.push({ store: 'marks', type: 'delete', key: wanted });
      }
      const ok = await writeBatch(ops);
      if (!ok) throw new Error('保存标注失败');
      notify();
      return merged;
    }
    const row = Object.assign({ id: wanted || uid('mark'), createdAt: stamp, updatedAt: stamp }, clean);
    const ok = await writeBatch([{ store: 'marks', type: 'put', value: row }]);
    if (!ok) throw new Error('保存标注失败');
    notify();
    return row;
  }

  async function updateMark(id, patch) {
    if (!id || !patch) return undefined;
    const current = await readOne('marks', id);
    if (!current) return undefined;
    const next = Object.assign({}, current);
    if (Object.prototype.hasOwnProperty.call(patch, 'note')) {
      next.note = String(patch.note == null ? '' : patch.note).slice(0, 400);
    }
    if (Object.prototype.hasOwnProperty.call(patch, 'kind') && MARK_KINDS[String(patch.kind)]) {
      next.kind = String(patch.kind);
    }
    // R53e：写完这一句它是不是批注，由文字说了算——两个方向都成立。写着字的线
    // 一律是批注（把一条下划线写成批注，就是「批注」这个动作本身）；把批注的文字
    // 清空，它就退回一条下划线（否则会留下一条「没有话的批注」：占着批注的底色，
    // 页边却没有签，是三种状态里最说不清的一种）。显式指定 kind 的重画走 createMark，
    // 不经过这里。
    const patchTouchesNote = Object.prototype.hasOwnProperty.call(patch, 'note');
    const patchSetsKind = Object.prototype.hasOwnProperty.call(patch, 'kind')
      && MARK_KINDS[String(patch.kind)];
    if (String(next.note || '').trim()) next.kind = 'comment';
    else if (patchTouchesNote && !patchSetsKind) next.kind = 'underline';
    next.updatedAt = now();
    const ops = [{ store: 'marks', type: 'put', value: next }];
    // Duplicates an older build left on this range must not keep a stale note:
    // after a refresh the copy without the new note could win the paint.
    const siblings = await sameRangeRows(current);
    for (let i = 0; i < siblings.length; i += 1) {
      const row = siblings[i];
      if (String(row.id) === String(next.id)) continue;
      ops.push({
        store: 'marks',
        type: 'put',
        value: Object.assign({}, row, { kind: next.kind, note: next.note, updatedAt: next.updatedAt }),
      });
    }
    const ok = await writeBatch(ops);
    if (!ok) return undefined;
    notify();
    return next;
  }

  async function deleteMark(id) {
    if (!id) return false;
    const current = await readOne('marks', id);
    if (!current) return false;
    // R53: a range is one annotation, so 删除 clears every duplicate that sits on
    // the same words — one press, no matter how many times it was drawn before.
    const ops = [{ store: 'marks', type: 'delete', key: current.id }];
    const siblings = await sameRangeRows(current);
    for (let i = 0; i < siblings.length; i += 1) {
      if (String(siblings[i].id) === String(current.id)) continue;
      ops.push({ store: 'marks', type: 'delete', key: siblings[i].id });
    }
    const ok = await writeBatch(ops);
    if (!ok) return false;
    notify();
    return true;
  }

  /**
   * Keeps marks pinned to the words they were drawn on across an edit.
   *
   * `diff` is `{head, oldMid, newMid}`: everything before `head` is untouched,
   * the middle was replaced, everything after it moved by `newMid - oldMid`.
   *
   * A mark that lay wholly inside the replaced middle is deleted — the words it
   * pointed at are gone, and leaving it behind would underline whatever happens
   * to occupy those offsets now.
   */
  async function shiftMarksForEdit(chapterId, diff) {
    const id = String(chapterId || '');
    const d = diff || {};
    if (!id) return 0;
    const head = Math.max(0, Number(d.head) || 0);
    const oldMid = Math.max(0, Number(d.oldMid) || 0);
    const newMid = Math.max(0, Number(d.newMid) || 0);
    if (!oldMid && !newMid) return 0;
    const delta = newMid - oldMid;
    const rows = await listMarks(null, id);
    const ops = [];
    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i];
      const start = Number(row.start) || 0;
      const end = Number(row.end) || 0;
      if (end <= head) continue; // wholly before the edit
      if (start >= head + oldMid) {
        if (delta) {
          ops.push({
            store: 'marks',
            type: 'put',
            value: Object.assign({}, row, { start: start + delta, end: end + delta, updatedAt: now() }),
          });
        }
        continue;
      }
      // Overlaps the replaced middle: keep whatever survived on the edges.
      const nextStart = start <= head ? start : head + newMid;
      const nextEnd = end >= head + oldMid ? end + delta : head + newMid;
      if (nextEnd <= nextStart) {
        ops.push({ store: 'marks', type: 'delete', key: row.id });
      } else {
        ops.push({
          store: 'marks',
          type: 'put',
          value: Object.assign({}, row, { start: nextStart, end: nextEnd, updatedAt: now() }),
        });
      }
    }
    if (!ops.length) return 0;
    await writeBatch(ops);
    notify();
    return ops.length;
  }

  // ---------------------------------------------------------------------------
  // 已接收的修改建议 (R73)
  //
  // The advice column and the selection window both end with a decision: 接受 or
  // 拒绝. Only the accepted half is worth a row — a rejected suggestion has
  // served its purpose the moment the writer says no, and keeping it would turn
  // the store into a log of everything an editor ever said.
  //
  // A row is *not* a replacement: accepting means "this edit is right, I will
  // make it", so the manuscript is never rewritten behind the writer's back.
  // The row records the words it talked about, the rewritten text the model
  // offered, and the advice itself — enough to reopen the case weeks later.
  // ---------------------------------------------------------------------------

  function cleanRevision(input) {
    const data = input || {};
    const chapterId = String(data.chapterId || '');
    if (!chapterId) return null;
    const quote = String(data.quote == null ? '' : data.quote).slice(0, 600);
    if (!quote.trim()) return null;
    const start = Math.max(0, Math.round(Number(data.start) || 0));
    const end = Math.max(start, Math.round(Number(data.end) || 0));
    return {
      chapterId: chapterId,
      novelId: data.novelId ? String(data.novelId) : '',
      start: start,
      end: end,
      quote: quote,
      // 改后的文字. Empty when the model only advised instead of rewriting
      // ("这一段节奏拖着" has no drop-in replacement); the card renders what it has.
      revised: String(data.revised == null ? '' : data.revised).slice(0, 600),
      issue: String(data.issue == null ? '' : data.issue).slice(0, 200),
      why: String(data.why == null ? '' : data.why).slice(0, 200),
      advice: String(data.advice == null ? '' : data.advice).slice(0, 400),
      kind: String(data.kind == null ? '' : data.kind).slice(0, 24),
      severity: String(data.severity == null ? '' : data.severity).slice(0, 12),
      // 'selection' = asked for by selecting words, 'chapter' = the dock's
      // whole-chapter read. Kept because the two read differently in the list.
      source: String(data.source || 'chapter').slice(0, 16),
      createdAt: Number(data.createdAt) || now(),
    };
  }

  async function listRevisions(chapterId) {
    let rows;
    if (chapterId != null && String(chapterId)) {
      rows = await readIndex('revisions', 'byChapterId', String(chapterId));
    } else {
      rows = await readAll('revisions');
    }
    return (rows || [])
      .filter(function (row) {
        return row && row.id;
      })
      .sort(function (a, b) {
        return (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0);
      });
  }

  async function createRevision(input) {
    const clean = cleanRevision(input);
    if (!clean) return undefined;
    const stamp = now();
    const wanted = input && input.id ? String(input.id) : '';
    const row = Object.assign({ id: wanted || uid('rev'), updatedAt: stamp }, clean);
    if (!row.createdAt) row.createdAt = stamp;
    const ok = await writeBatch([{ store: 'revisions', type: 'put', value: row }]);
    if (!ok) throw new Error('保存修改建议失败');
    notify();
    return row;
  }

  async function deleteRevision(id) {
    if (!id) return false;
    const ok = await writeBatch([{ store: 'revisions', type: 'delete', key: String(id) }]);
    if (!ok) return false;
    notify();
    return true;
  }

  /**
   * Keeps accepted suggestions pinned to the words they were accepted on.
   *
   * Same contract as `shiftMarksForEdit`: a row wholly inside the replaced
   * middle is dropped (the sentence it described is gone), a row that merely
   * moved is shifted, and a row that overlaps an edge keeps whatever survived.
   */
  async function shiftRevisionsForEdit(chapterId, diff) {
    const id = String(chapterId || '');
    const d = diff || {};
    if (!id) return 0;
    const head = Math.max(0, Number(d.head) || 0);
    const oldMid = Math.max(0, Number(d.oldMid) || 0);
    const newMid = Math.max(0, Number(d.newMid) || 0);
    if (!oldMid && !newMid) return 0;
    const delta = newMid - oldMid;
    const rows = await listRevisions(id);
    const ops = [];
    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i];
      const start = Number(row.start) || 0;
      const end = Number(row.end) || 0;
      if (end <= head) continue; // wholly before the edit
      if (start >= head + oldMid) {
        if (delta) {
          ops.push({
            store: 'revisions',
            type: 'put',
            value: Object.assign({}, row, { start: start + delta, end: end + delta, updatedAt: now() }),
          });
        }
        continue;
      }
      const nextStart = start <= head ? start : head + newMid;
      const nextEnd = end >= head + oldMid ? end + delta : head + newMid;
      if (nextEnd <= nextStart) {
        ops.push({ store: 'revisions', type: 'delete', key: row.id });
      } else {
        ops.push({
          store: 'revisions',
          type: 'put',
          value: Object.assign({}, row, { start: nextStart, end: nextEnd, updatedAt: now() }),
        });
      }
    }
    if (!ops.length) return 0;
    await writeBatch(ops);
    notify();
    return ops.length;
  }

  // ---------------------------------------------------------------------------
  // 设定集 (R77)
  //
  // 人物 / 地点 / 道具 / 随手设定，按**书**存：一个角色活在整本书里，不属于某一章。
  // 它是写作时的备忘，不进正文、不进导出，删掉也不影响稿子。
  // ---------------------------------------------------------------------------
  const LORE_KINDS = { character: 1, place: 1, item: 1, note: 1 };

  /**
   * R246 · C2：人物日志从 200 提到 1000。长篇主角写到后期，200 条一定不够；
   * 旧上限会让「记一条」直接抛错。仍然有硬上限，仍然不静默丢最旧。
   */
  const JOURNAL_LIMIT = 1000;
  const JOURNAL_TEXT_MAX = 1000;
  /** 日志类型：事件 / 心理 / 关系 / 伏笔 / 道具 / 伤病 / 其它。 */
  const JOURNAL_KINDS = {
    event: 1, psych: 1, relation: 1, foreshadow: 1, item: 1, injury: 1, other: 1,
  };

  /**
   * R241: 人物日志条目的归一。`cleanJournal` 是**读时防御**：
   *   - 非数组 → []
   *   - 非对象 / text 空 / 无 id → 丢弃（不代生成 id，避免掩盖上游 bug）
   *   - id 重复 → 保留第一条
   *   - 排序：at 降序 → createdAt 降序 → id 字典序（稳定）
   *   - 超过 JOURNAL_LIMIT → 保留前 JOURNAL_LIMIT 条（只在读取 / 迁移路径出现；
   *     addJournal 走抛错路径）
   */
  /** 字符串数组清洗：去空、去重、限长、限条数。 */
  function cleanStrList(input, maxItems, maxLen) {
    if (!Array.isArray(input)) return [];
    const out = [];
    const seen = {};
    for (let i = 0; i < input.length && out.length < maxItems; i += 1) {
      const value = String(input[i] == null ? '' : input[i]).trim().slice(0, maxLen);
      if (!value || seen[value]) continue;
      seen[value] = true;
      out.push(value);
    }
    return out;
  }

  function cleanJournal(input) {
    if (!Array.isArray(input)) return [];
    const out = [];
    const seen = {};
    for (let i = 0; i < input.length; i += 1) {
      const entry = input[i];
      if (!entry || typeof entry !== 'object') continue;
      if (entry.id == null || entry.id === '') continue;
      const id = String(entry.id);
      if (seen[id]) continue;
      const text = String(entry.text == null ? '' : entry.text).trim().slice(0, JOURNAL_TEXT_MAX);
      if (!text) continue;
      seen[id] = true;
      const createdAt = Number(entry.createdAt) || 0;
      const rawAt = Number(entry.at);
      const kind = JOURNAL_KINDS[String(entry.kind || '')] ? String(entry.kind) : 'event';
      out.push({
        id: id,
        // 0 = 作者明确「不记故事内时间」，不能再回填成现实时间。
        at: rawAt === 0 ? 0 : (Number.isFinite(rawAt) && rawAt > 0 ? rawAt : createdAt),
        chapterId: typeof entry.chapterId === 'string' && entry.chapterId ? entry.chapterId : null,
        // C2：日志不只发生在「某一章」，也可能是伏笔 / 关系变化 / 伤病；
        // 这三项都可空，旧条目读出来是 event + 空数组，形态不变。
        kind: kind,
        people: cleanStrList(entry.people, 12, 40),
        tags: cleanStrList(entry.tags, 8, 20),
        outlineId: typeof entry.outlineId === 'string' && entry.outlineId ? entry.outlineId : null,
        text: text,
        createdAt: createdAt,
        updatedAt: Number(entry.updatedAt) || createdAt,
      });
    }
    out.sort(function (a, b) {
      if (a.at !== b.at) return b.at - a.at;
      if (a.createdAt !== b.createdAt) return b.createdAt - a.createdAt;
      return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
    });
    return out.length > JOURNAL_LIMIT ? out.slice(0, JOURNAL_LIMIT) : out;
  }

  /** 人物档案的附加字段。只收已知键，未知键丢弃；全空返回 null（不落空壳）。 */
  function cleanProfile(input) {
    const data = input && typeof input === 'object' ? input : {};
    const profile = {
      role: String(data.role == null ? '' : data.role).trim().slice(0, 40),
      faction: String(data.faction == null ? '' : data.faction).trim().slice(0, 40),
      aliases: cleanStrList(data.aliases, 8, 20),
      tags: cleanStrList(data.tags, 10, 16),
      firstChapterId: typeof data.firstChapterId === 'string' && data.firstChapterId ? data.firstChapterId : null,
    };
    if (!profile.role && !profile.faction && !profile.aliases.length
      && !profile.tags.length && !profile.firstChapterId) return null;
    return profile;
  }

  /** 人物关系：目标人物 + 关系词 + 起始章节 + 备注。 */
  function cleanRelations(input) {
    if (!Array.isArray(input)) return [];
    const out = [];
    const seen = {};
    for (let i = 0; i < input.length && out.length < 60; i += 1) {
      const row = input[i];
      if (!row || typeof row !== 'object') continue;
      if (row.id == null || row.id === '') continue;
      const targetId = String(row.targetId == null ? '' : row.targetId);
      if (!targetId) continue;
      const id = String(row.id);
      if (seen[id]) continue;
      seen[id] = true;
      out.push({
        id: id,
        targetId: targetId,
        label: String(row.label == null ? '' : row.label).trim().slice(0, 24) || '关系',
        note: String(row.note == null ? '' : row.note).trim().slice(0, 200),
        sinceChapterId: typeof row.sinceChapterId === 'string' && row.sinceChapterId
          ? row.sinceChapterId : null,
      });
    }
    return out;
  }

  function cleanLore(input) {
    const data = input || {};
    const novelId = String(data.novelId || '');
    const name = String(data.name == null ? '' : data.name).trim().slice(0, 80);
    if (!novelId || !name) return null;
    const kind = LORE_KINDS[String(data.kind || '')] ? String(data.kind) : 'character';
    const out = {
      novelId: novelId,
      kind: kind,
      name: name,
      body: String(data.body == null ? '' : data.body).slice(0, 4000),
    };
    // R241: 人物日志。只在 kind === 'character' 且清洗后非空时才写这个键 ——
    // 既有 place / item / note 三类卡的落盘形态逐字节不变。
    if (kind === 'character') {
      const journal = cleanJournal(data.journal);
      if (journal.length) out.journal = journal;
      // C2：人物档案与关系。仍然是可选键，旧行读出来没有它们。
      const profile = cleanProfile(data.profile);
      if (profile) out.profile = profile;
      const relations = cleanRelations(data.relations);
      if (relations.length) out.relations = relations;
    }
    return out;
  }

  async function listLore(novelId) {
    const rows = novelId != null && String(novelId)
      ? await readIndex('lore', 'byNovelId', String(novelId))
      : await readAll('lore');
    return (rows || [])
      .filter(function (row) {
        return row && row.id && row.name;
      })
      .sort(function (a, b) {
        const ka = String(a.kind || '');
        const kb = String(b.kind || '');
        if (ka !== kb) return ka < kb ? -1 : 1;
        return String(a.name).localeCompare(String(b.name), 'zh-Hans-CN');
      });
  }

  async function createLore(input) {
    const clean = cleanLore(input);
    if (!clean) return undefined;
    const stamp = now();
    const row = Object.assign({ id: uid('lore'), createdAt: stamp, updatedAt: stamp }, clean);
    const ok = await writeBatch([{ store: 'lore', type: 'put', value: row }]);
    if (!ok) throw new Error('保存设定失败');
    notify();
    return row;
  }

  async function updateLore(id, patch) {
    if (!id) return undefined;
    const current = await readOne('lore', id);
    if (!current) return undefined;
    const merged = cleanLore(Object.assign({}, current, patch || {}));
    if (!merged) return undefined;
    const next = Object.assign({}, current, merged, { updatedAt: now() });
    // R241: cleanLore 在 kind !== 'character' 时**不返回** journal 键，而 next 以
    // current 为底 → Object.assign 不会删掉 current.journal。把人物改成「地点」
    // 后日志会残留在盘上（改回人物时复活，与 UI 的确认语义矛盾）。必须显式删。
    // 既有 lore 行根本没有 journal 键 → delete 对它们是 no-op，零回归。
    if (!Object.prototype.hasOwnProperty.call(merged, 'journal')) delete next.journal;
    if (!Object.prototype.hasOwnProperty.call(merged, 'profile')) delete next.profile;
    if (!Object.prototype.hasOwnProperty.call(merged, 'relations')) delete next.relations;
    const ok = await writeBatch([{ store: 'lore', type: 'put', value: next }]);
    if (!ok) throw new Error('保存设定失败');
    notify();
    return next;
  }

  // ---------------------------------------------------------------------------
  // 人物日志（R241 · F1-b）
  //
  // 挂在既有 lore 行上（kind === 'character'），全部经 updateLore 落盘，
  // 不新写写入路径。按时间倒序；可关联章节（章节被删 → 保留 chapterId 原值）。
  // ---------------------------------------------------------------------------

  /** 读出某个人物的日志（时间倒序）。读失败 / 无 journal 键 → []。 */
  async function listJournals(loreId) {
    if (!loreId) return [];
    const row = await readOne('lore', String(loreId));
    if (!row || !Array.isArray(row.journal)) return [];
    return cleanJournal(row.journal);
  }

  async function addJournal(loreId, input) {
    if (!loreId) return undefined;
    const data = input || {};
    const text = String(data.text == null ? '' : data.text).trim();
    if (!text) throw new Error('日志内容不能为空');
    return serialise('chapter', async function () {
      const current = await readOne('lore', String(loreId));
      // 只有 character 有日志；其它 kind 的行没有日志区，落到这里一律 no-op。
      if (!current || current.kind !== 'character') return undefined;
      const existing = Array.isArray(current.journal) ? cleanJournal(current.journal) : [];
      // 【裁定 Q11】超限必须抛错，不得静默丢最旧 —— 静默丢数据用户无法察觉。
      if (existing.length >= JOURNAL_LIMIT) throw new Error('日志已满 ' + JOURNAL_LIMIT + ' 条，请先删掉一些');
      const stamp = now();
      const rawAt = Number(data.at);
      const entry = {
        id: uid('jrn'),
        at: rawAt === 0 ? 0 : (Number.isFinite(rawAt) && rawAt > 0 ? rawAt : stamp),
        chapterId: typeof data.chapterId === 'string' && data.chapterId ? data.chapterId : null,
        kind: JOURNAL_KINDS[String(data.kind || '')] ? String(data.kind) : 'event',
        people: cleanStrList(data.people, 12, 40),
        tags: cleanStrList(data.tags, 8, 20),
        outlineId: typeof data.outlineId === 'string' && data.outlineId ? data.outlineId : null,
        text: text.slice(0, JOURNAL_TEXT_MAX),
        createdAt: stamp,
        updatedAt: stamp,
      };
      const nextList = cleanJournal(existing.concat([entry]));
      // 全部经 updateLore 落盘（契约 §4.5），不新写写入路径。
      const row = await updateLore(loreId, { journal: nextList });
      if (!row) return undefined;
      return entry;
    });
  }

  async function updateJournal(loreId, entryId, patch) {
    if (!loreId || !entryId) return undefined;
    const data = patch || {};
    return serialise('chapter', async function () {
      const current = await readOne('lore', String(loreId));
      if (!current || current.kind !== 'character') return undefined;
      const existing = Array.isArray(current.journal) ? cleanJournal(current.journal) : [];
      let target = null;
      for (let i = 0; i < existing.length; i += 1) {
        if (existing[i].id === String(entryId)) target = existing[i];
      }
      if (!target) return undefined;
      const next = Object.assign({}, target);
      // patch 只接受 { at?, chapterId?, text? }；createdAt 不变。
      if (Object.prototype.hasOwnProperty.call(data, 'at')) {
        const rawAt = Number(data.at);
        if (rawAt === 0) next.at = 0;
        else if (Number.isFinite(rawAt) && rawAt > 0) next.at = rawAt;
      }
      if (Object.prototype.hasOwnProperty.call(data, 'chapterId')) {
        next.chapterId = typeof data.chapterId === 'string' && data.chapterId ? data.chapterId : null;
      }
      if (Object.prototype.hasOwnProperty.call(data, 'text')) {
        const text = String(data.text == null ? '' : data.text).trim();
        if (!text) throw new Error('日志内容不能为空');
        next.text = text.slice(0, JOURNAL_TEXT_MAX);
      }
      if (Object.prototype.hasOwnProperty.call(data, 'kind')) {
        next.kind = JOURNAL_KINDS[String(data.kind || '')] ? String(data.kind) : 'event';
      }
      if (Object.prototype.hasOwnProperty.call(data, 'people')) {
        next.people = cleanStrList(data.people, 12, 40);
      }
      if (Object.prototype.hasOwnProperty.call(data, 'tags')) {
        next.tags = cleanStrList(data.tags, 8, 20);
      }
      if (Object.prototype.hasOwnProperty.call(data, 'outlineId')) {
        next.outlineId = typeof data.outlineId === 'string' && data.outlineId ? data.outlineId : null;
      }
      next.updatedAt = now();
      const nextList = cleanJournal(
        existing.map(function (row) {
          return row.id === target.id ? next : row;
        }),
      );
      const row = await updateLore(loreId, { journal: nextList });
      if (!row) return undefined;
      return next;
    });
  }

  async function deleteJournal(loreId, entryId) {
    if (!loreId || !entryId) return false;
    return serialise('chapter', async function () {
      const current = await readOne('lore', String(loreId));
      if (!current || current.kind !== 'character') return false;
      const existing = Array.isArray(current.journal) ? cleanJournal(current.journal) : [];
      let found = false;
      const nextList = [];
      for (let i = 0; i < existing.length; i += 1) {
        if (existing[i].id === String(entryId)) {
          found = true;
          continue;
        }
        nextList.push(existing[i]);
      }
      if (!found) return false;
      const row = await updateLore(loreId, { journal: nextList });
      return !!row;
    });
  }

  /** C2：新增一条人物关系。关系 id 由 DB 生成，UI 不负责造 id。 */
  async function addCharacterRelation(loreId, input) {
    if (!loreId) return undefined;
    const data = input || {};
    const targetId = String(data.targetId == null ? '' : data.targetId);
    if (!targetId) throw new Error('先选一个人物');
    return serialise('chapter', async function () {
      const current = await readOne('lore', String(loreId));
      if (!current || current.kind !== 'character') return undefined;
      const existing = Array.isArray(current.relations) ? cleanRelations(current.relations) : [];
      if (existing.length >= 60) throw new Error('关系最多 60 条');
      const entry = {
        id: uid('rel'),
        targetId: targetId,
        label: String(data.label == null ? '' : data.label).trim().slice(0, 24) || '关系',
        note: String(data.note == null ? '' : data.note).trim().slice(0, 200),
        sinceChapterId: typeof data.sinceChapterId === 'string' && data.sinceChapterId
          ? data.sinceChapterId : null,
      };
      const row = await updateLore(loreId, { relations: existing.concat([entry]) });
      return row ? entry : undefined;
    });
  }

  async function deleteCharacterRelation(loreId, relationId) {
    if (!loreId || !relationId) return false;
    return serialise('chapter', async function () {
      const current = await readOne('lore', String(loreId));
      if (!current || current.kind !== 'character') return false;
      const existing = Array.isArray(current.relations) ? cleanRelations(current.relations) : [];
      const next = existing.filter(function (row) { return row.id !== String(relationId); });
      if (next.length === existing.length) return false;
      const row = await updateLore(loreId, { relations: next });
      return !!row;
    });
  }

  async function deleteLore(id) {    if (!id) return false;
    const ok = await writeBatch([{ store: 'lore', type: 'delete', key: String(id) }]);
    if (!ok) return false;
    notify();
    return true;
  }

  // ---------------------------------------------------------------------------
  // 书籍大纲 · 思维导图（R241 · F1-a）
  //
  // 任意深度 n 叉树，按书存；与章节是「一对多可选关联」（chapterId 可空，章节被
  // 删时保留为孤儿，不自动清空）。中心主题节点（书名）是**虚拟的，不落盘** ——
  // `parentId === null` 的行是一级分支，不是「根」。
  //
  // 落盘形状（契约 §3.2，完整）：id / novelId / parentId / chapterId / title /
  // summary / order / collapsed / createdAt / updatedAt。**不得**写视口、坐标、
  // 派生字段（cleanOutline 会丢弃）。
  //
  // 三条不变量（§3.4，违反即**显式拒绝**，禁止静默降级）：
  //   O-1 无环  O-2 父存在且同书  O-3 非自父
  // ---------------------------------------------------------------------------

  /** 【裁定 Q9】复制既有 chapterSort，不重构 orderChapters（2000+ 章节热路径）。 */
  function outlineSort(a, b) {
    const oa = Number(a.order) || 0;
    const ob = Number(b.order) || 0;
    if (oa !== ob) return oa - ob;
    return (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0);
  }

  /** 【裁定 Q9】复制既有 orderChapters（walk 本来就是递归的，天然支持任意深度）。 */
  function orderOutlines(rows) {
    const roots = [];
    const children = {};
    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i];
      const parent = row.parentId == null ? null : String(row.parentId);
      if (parent == null) roots.push(row);
      else {
        if (!children[parent]) children[parent] = [];
        children[parent].push(row);
      }
    }
    roots.sort(outlineSort);
    const keyList = Object.keys(children);
    for (let i = 0; i < keyList.length; i += 1) children[keyList[i]].sort(outlineSort);

    const out = [];
    const seen = {};
    const walk = (row) => {
      if (!row || seen[row.id]) return; // seen 防环（O-1 的读时防御）
      seen[row.id] = true;
      out.push(row);
      const kids = children[String(row.id)] || [];
      for (let i = 0; i < kids.length; i += 1) walk(kids[i]);
    };
    for (let i = 0; i < roots.length; i += 1) walk(roots[i]);
    // 父不存在的行（O-2 读时防御）与环残留节点，按 outlineSort 追加在末尾。
    const leftovers = [];
    for (let i = 0; i < rows.length; i += 1) if (!seen[rows[i].id]) leftovers.push(rows[i]);
    leftovers.sort(outlineSort);
    for (let i = 0; i < leftovers.length; i += 1) walk(leftovers[i]);
    return out;
  }

  /**
   * 归一为 §3.2 的持久化形状。`novelId` 空 → null（调用方据此返回 undefined）。
   * 不裁剪 id / createdAt / updatedAt —— 那三个由 createOutline / updateOutline 负责。
   */
  const OUTLINE_KINDS = { volume: 1, chapter: 1, scene: 1, note: 1 };
  const OUTLINE_STATES = { todo: 1, writing: 1, done: 1 };

  /**
   * R246 · L2：旧大纲行没有 kind。按标题推断一次，只在读时用，不写盘；
   * 用户一编辑就会被显式 kind 覆盖。这样旧数据不会突然全部变成「设定」。
   */
  function inferOutlineKind(title, chapterId) {
    if (chapterId) return 'chapter';
    const text = String(title == null ? '' : title).trim();
    if (/^第[一二三四五六七八九十百千\d]+卷/.test(text) || /^卷[·\s]/.test(text)) return 'volume';
    if (/^第[一二三四五六七八九十百千\d]+章/.test(text)) return 'chapter';
    // 旧数据里绝大多数节点都是「还没写的章」。默认成章，至少还能绑定/生成；
    // 想标成伏笔的用户可以显式改 kind。
    return 'chapter';
  }

  /** 读时的口径：显式 kind 优先，旧行（没有 kind）按标题推断。 */
  function outlineKindOf(row) {
    const value = row || {};
    const kind = String(value.kind || '');
    return OUTLINE_KINDS[kind] ? kind : inferOutlineKind(value.title, value.chapterId);
  }

  function cleanOutline(input) {
    const data = input || {};
    const novelId = String(data.novelId || '');
    if (!novelId) return null;
    const parentId = data.parentId == null || data.parentId === '' ? null : String(data.parentId);
    const kindRaw = String(data.kind || '');
    const rawTitle = String(data.title == null ? '' : data.title).trim();
    const kind = OUTLINE_KINDS[kindRaw] ? kindRaw : inferOutlineKind(rawTitle, data.chapterId);
    // R269 · 旁注（挂在章节点后面的无边框子节点）：文字存在 title 里，上限放到 200 字，
    // 允许先空着 —— 画布上新建旁注即进入输入状态，什么都没写就删掉这条空记录。
    const isAside = kind === 'note' && parentId !== null;
    const title = isAside ? rawTitle.slice(0, 200) : (rawTitle.slice(0, 80) || '未命名大纲');
    // 只有「章 / 场景」能绑章节。卷节点、伏笔/设定节点即使旧数据里有 chapterId，
    // 读出来也不再当成绑定 —— 这是 L2 修掉的逻辑漏洞。
    const canBind = kind === 'chapter' || kind === 'scene';
    const out = {
      novelId: novelId,
      parentId: parentId,
      chapterId: canBind && typeof data.chapterId === 'string' && data.chapterId ? data.chapterId : null,
      kind: kind,
      title: title,
      // 不 trim：保留用户换行。
      summary: String(data.summary == null ? '' : data.summary).slice(0, 2000),
      order: Number.isFinite(Number(data.order)) && Number(data.order) >= 0 ? Math.floor(Number(data.order)) : 0,
      // 恒写键，严格布尔比较（不用 !! 兜底，避免字符串 'false' 被当真）。
      collapsed: data.collapsed === true,
    };
    // 手动状态只对「章 / 场景」有意义；卷和伏笔的状态是派生值，不落盘。
    if (canBind && OUTLINE_STATES[String(data.status || '')]) out.status = String(data.status);
    return out;
  }

  /**
   * O-2 / O-3 / O-1 的写前校验。违反 → false（调用方据此拒绝）。
   *
   * R261 · 大纲只分两级：只有「卷」能收子节点，并且卷下面只能挂「章」。
   *   · 新建 / 换父 / 改类型：严格按两级大纲校验；
   *   · 旧数据（没有 kind，或章下面曾经挂过场景）：父子关系没变、只是在同一个
   *     父下面挪顺序时放行（oldParentId 传进来），不把用户的历史数据锁死。
   */
  function outlineParentOk(all, row, parentId, oldParentId) {
    if (parentId === null) return true;
    if (parentId === row.id) return false; // O-3 自父
    let found = null;
    for (let i = 0; i < all.length; i += 1) {
      if (all[i] && all[i].id === parentId) {
        found = all[i];
        break;
      }
    }
    if (!found) return false; // O-2 父不存在
    if (String(found.novelId) !== String(row.novelId)) return false; // O-2 跨书
    // O-1 成环：把节点拖进自己的子树。复用既有 collectDescendants（store 无关、
    // 自带 seen 防环、返回所有后代 id 且不含 rootId）。
    if (collectDescendants(all, row.id).indexOf(parentId) >= 0) return false;
    // R269 · 两级大纲 + 章后的无边框旁注：卷下面只能放章；章后面只能放旁注（note，
    // 且旁注不能再往下挂）；别的组合一律拒绝。
    //   · 旧数据里的「章 → 场景 / 章」不自动迁移；同一个旧父下面挪顺序仍然可以。
    const parentKind = outlineKindOf(found);
    const rowKind = outlineKindOf(row);
    const sameParent = oldParentId != null && String(oldParentId) === String(parentId);
    if (parentKind === 'volume') return rowKind === 'chapter';
    if (parentKind === 'chapter') return rowKind === 'note' || sameParent;
    return sameParent;
  }

  /**
   * 一次 O(n) 建树 + 派生字段（契约 §3.9）。全部不落盘、不进备份。
   * `Map<id, node>` 索引父节点 —— 禁止 findIndex 找父（O(n²)）。
   */
  function enrichOutlines(rows) {
    const ordered = orderOutlines(rows);
    const byId = new Map();
    for (let i = 0; i < ordered.length; i += 1) {
      const row = ordered[i];
      byId.set(String(row.id), Object.assign({}, row, {
        children: [],
        depth: 0,
        hasChildren: false,
        descendantCount: 0,
        visible: true,
        bindState: 'unbound',
        chapter: null,
        // L2：旧行没有 kind / status，读时补一次推断，不写盘。
        kind: OUTLINE_KINDS[String(row.kind || '')]
          ? String(row.kind)
          : inferOutlineKind(row.title, row.chapterId),
        state: 'todo',
        stateAuto: true,
        displaySummary: '',
      }));
    }
    // 建 children / depth（一次遍历，父已在 Map 里）。
    for (let i = 0; i < ordered.length; i += 1) {
      const row = ordered[i];
      const node = byId.get(String(row.id));
      const parentId = row.parentId == null ? null : String(row.parentId);
      if (parentId === null) continue;
      const parent = byId.get(parentId);
      if (!parent) continue; // 父不存在 → 读时归入 leftovers（顶层）
      parent.children.push(node);
      node.depth = parent.depth + 1;
    }
    // 一次遍历算 visible / hasChildren / descendantCount。
    for (let i = 0; i < ordered.length; i += 1) {
      const node = byId.get(String(ordered[i].id));
      node.hasChildren = node.children.length > 0;
      // 自身没有任何祖先 collapsed === true 时为 true；parentId === null 恒为 true。
      let visible = true;
      let cursor = node;
      let guard = 0;
      while (cursor && cursor.parentId != null && guard < ordered.length + 2) {
        const parent = byId.get(String(cursor.parentId));
        if (!parent) break;
        if (parent.collapsed === true) {
          visible = false;
          break;
        }
        cursor = parent;
        guard += 1;
      }
      node.visible = visible;
    }
    // descendantCount = 子树节点数（不含自身）。自底向上累计。
    const out = [];
    for (let i = 0; i < ordered.length; i += 1) out.push(byId.get(String(ordered[i].id)));
    for (let i = out.length - 1; i >= 0; i -= 1) {
      const node = out[i];
      let count = 0;
      const stack = node.children.slice();
      const seen = {};
      while (stack.length) {
        const kid = stack.pop();
        if (!kid || seen[kid.id]) continue;
        seen[kid.id] = true;
        count += 1;
        for (let k = 0; k < kid.children.length; k += 1) stack.push(kid.children[k]);
      }
      node.descendantCount = count;
    }
    // L2：写作状态。章/场景优先手动状态，否则从绑定章节派生；卷/伏笔从子树汇总。
    for (let i = out.length - 1; i >= 0; i -= 1) {
      const node = out[i];
      const manual = OUTLINE_STATES[String(node.status || '')] ? String(node.status) : '';
      const canBind = node.kind === 'chapter' || node.kind === 'scene';
      if (canBind) {
        if (manual) {
          node.state = manual;
          node.stateAuto = false;
        } else if (node.chapter) {
          node.state = node.chapter.status === 'done'
            ? 'done'
            : (Number(node.chapter.wordCount) > 0 ? 'writing' : 'todo');
          node.stateAuto = true;
        } else {
          node.state = 'todo';
          node.stateAuto = true;
        }
        continue;
      }
      if (!node.children.length) {
        node.state = 'todo';
        node.stateAuto = true;
        continue;
      }
      let allDone = true;
      let anyProgress = false;
      for (let k = 0; k < node.children.length; k += 1) {
        const childState = node.children[k].state;
        if (childState !== 'done') allDone = false;
        if (childState === 'writing' || childState === 'done') anyProgress = true;
      }
      node.state = allDone ? 'done' : (anyProgress ? 'writing' : 'todo');
      node.stateAuto = true;
    }
    return out;
  }

  /** 绑定的章节是否还在（chapters 主键点查）。 */
  async function outlineChapterOf(chapterId) {
    if (!chapterId) return null;
    const chapter = await readOne('chapters', chapterId);
    if (!chapter) return null;
    const stored = Number(chapter.wordCount);
    return {
      id: chapter.id,
      title: String(chapter.title == null ? '' : chapter.title) || '未命名章节',
      wordCount: Number.isFinite(stored) && stored >= 0 ? stored : 0,
      // L2：绑定节点默认复用章节自己的简介与状态，作者不用写两遍。
      summary: String(chapter.summary == null ? '' : chapter.summary),
      status: String(chapter.status || ''),
      targetWords: Number(chapter.targetWords) || 0,
    };
  }

  /** §3.10 的三种绑定状态（计算态，不落盘）。 */
  async function applyBindState(nodes) {
    for (let i = 0; i < nodes.length; i += 1) {
      const node = nodes[i];
      if (!node.chapterId) {
        node.bindState = 'unbound';
        node.chapter = null;
        continue;
      }
      const chapter = await outlineChapterOf(node.chapterId);
      if (chapter) {
        node.bindState = 'bound';
        node.chapter = chapter;
      } else {
        // 孤儿：chapterId 保留原值（章节从回收站恢复后绑定自动复活）。
        node.bindState = 'orphan';
        node.chapter = null;
      }
    }
    // L2：节点自己的摘要优先；没写就借章节的一句话简介，避免「大纲和正文脱节」。
    for (let j = 0; j < nodes.length; j += 1) {
      const node = nodes[j];
      const own = String(node.summary == null ? '' : node.summary).trim();
      const borrowed = node.chapter ? String(node.chapter.summary || '').trim() : '';
      node.displaySummary = own || borrowed;
      node.summarySource = own ? 'own' : (borrowed ? 'chapter' : '');
    }
    return nodes;
  }

  /**
   * 读整本书的大纲。`options.enrich === true` → 追加 §3.9 的派生字段组。
   * 返回顺序 = orderOutlines（深度优先），前端据此一次 O(n) 建树。
   * 读失败 → []（用 readIndex，吞错），与 listLore 一致。
   */
  async function listOutlines(novelId, options) {
    if (novelId == null || !String(novelId)) return [];
    const rows = await readIndex('outlines', 'byNovelId', String(novelId));
    const filtered = (rows || []).filter(function (row) {
      return row && row.id && String(row.novelId) === String(novelId);
    });
    if (!(options && options.enrich)) return orderOutlines(filtered);
    return applyBindState(enrichOutlines(filtered));
  }

  /** 单点读（供右侧详情面板刷新）。enrich → 追加 bindState / chapter（不建树）。 */
  async function getOutline(id, options) {
    if (!id) return undefined;
    const row = await readOne('outlines', String(id));
    if (!row) return undefined;
    const out = Object.assign({}, row, {
      collapsed: row.collapsed === true,
      children: [],
      depth: 0,
      hasChildren: false,
      descendantCount: 0,
      visible: true,
      bindState: 'unbound',
      chapter: null,
      kind: OUTLINE_KINDS[String(row.kind || '')]
        ? String(row.kind)
        : inferOutlineKind(row.title, row.chapterId),
      state: 'todo',
      stateAuto: true,
      displaySummary: '',
    });
    if (options && options.enrich) await applyBindState([out]);
    if (out.kind === 'chapter' || out.kind === 'scene') {
      if (OUTLINE_STATES[String(out.status || '')]) {
        out.state = String(out.status);
        out.stateAuto = false;
      } else if (out.chapter) {
        out.state = out.chapter.status === 'done'
          ? 'done'
          : (Number(out.chapter.wordCount) > 0 ? 'writing' : 'todo');
      }
    }
    return out;
  }

  async function createOutline(novelId, input) {
    if (!novelId) return undefined;
    const data = input || {};
    return serialise('chapter', async function () {
      const all = await readAll('outlines');
      const siblings = all.filter(function (row) {
        return (
          row &&
          row.novelId === String(novelId) &&
          (row.parentId == null ? null : String(row.parentId)) ===
            (data.parentId == null || data.parentId === '' ? null : String(data.parentId))
        );
      });
      let maxOrder = -1;
      for (let i = 0; i < siblings.length; i += 1) {
        const value = Number(siblings[i].order);
        if (Number.isFinite(value) && value > maxOrder) maxOrder = value;
      }
      const stamp = now();
      const row = Object.assign(
        { id: uid('outline'), createdAt: stamp, updatedAt: stamp },
        cleanOutline({
          novelId: novelId,
          parentId: data.parentId,
          chapterId: data.chapterId,
          kind: data.kind,
          status: data.status,
          title: data.title,
          summary: data.summary,
          order: maxOrder + 1,
          // collapsed 恒 false（不接受入参：新建节点一律展开）。
          collapsed: false,
        }),
      );
      if (!row.novelId) return undefined;
      // O-1 / O-2 / O-3 违反 → undefined（不抛）。
      if (!outlineParentOk(all, row, row.parentId)) return undefined;
      // R261：afterId = 插到这位兄弟后面（章卡片上的「下一章」）。只在同一个
      // 父子组里生效；找不到就照旧追加在末尾。
      const afterId = data.afterId == null ? '' : String(data.afterId);
      const ordered = siblings.slice().sort(function (a, b) {
        return (Number(a.order) || 0) - (Number(b.order) || 0) || (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0);
      });
      const at = afterId
        ? ordered.findIndex(function (item) { return String(item.id) === afterId; })
        : -1;
      const ops = [];
      if (at >= 0) {
        ordered.splice(at + 1, 0, row);
        row.order = at + 1;
        for (let i = at + 1; i < ordered.length; i += 1) {
          if (ordered[i] === row) continue;
          ops.push({
            store: 'outlines',
            type: 'put',
            value: Object.assign({}, ordered[i], { order: i, updatedAt: stamp }),
          });
        }
      }
      ops.push({ store: 'outlines', type: 'put', value: row });
      const ok = await writeBatch(ops);
      // 【硬约束 H-9 / D-14】写失败必须抛错，不能静默返回 undefined ——
      // 那会让 UI 以为创建成功。
      if (!ok) throw new Error('创建大纲失败');
      notify();
      return row;
    });
  }

  /**
   * patch 只接受 { title?, summary?, parentId?, chapterId? }。
   * order 只能经 moveOutline 改；collapsed 只能经 setOutlineCollapsed 改
   * （把这两个从通用 patch 里摘出来，防止「改标题顺手把 order 写坏」）。
   * 收到 order / collapsed 键时静默忽略（不抛）。
   */
  async function updateOutline(id, patch) {
    if (!id) return undefined;
    const data = patch || {};
    return serialise('chapter', async function () {
      const current = await readOne('outlines', String(id));
      if (!current) return undefined;
      const all = await readAll('outlines');
      const merged = Object.assign({}, current);
      if (Object.prototype.hasOwnProperty.call(data, 'title')) merged.title = data.title;
      if (Object.prototype.hasOwnProperty.call(data, 'summary')) merged.summary = data.summary;
      if (Object.prototype.hasOwnProperty.call(data, 'parentId')) merged.parentId = data.parentId;
      if (Object.prototype.hasOwnProperty.call(data, 'chapterId')) merged.chapterId = data.chapterId;
      if (Object.prototype.hasOwnProperty.call(data, 'kind')) merged.kind = data.kind;
      if (Object.prototype.hasOwnProperty.call(data, 'status')) merged.status = data.status;
      // R261：旧行没有 kind。没改 kind 时按当前读时口径把它钉住——否则改个标题
      // 就会按新标题重新推断类型（比如把「卷二」改名后突然变成「章」）。
      const currentKind = outlineKindOf(current);
      if (!Object.prototype.hasOwnProperty.call(data, 'kind')) merged.kind = currentKind;
      const clean = cleanOutline(merged);
      if (!clean) return undefined;
      // R261：只有结构真的变了（换父 / 改类型）才按两级大纲校验；
      // 旧数据改名、改摘要不受影响。
      const oldParentId = current.parentId == null ? null : String(current.parentId);
      if (clean.parentId !== oldParentId || clean.kind !== currentKind) {
        if (!outlineParentOk(all, Object.assign({}, clean, { id: current.id }), clean.parentId, current.parentId)) return undefined;
      }
      // R269 · 改类型时，下面挂着的东西必须仍然放得下：卷只收章；章只收旁注
      // （note）；场景 / 伏笔不配子节点。换成卷时还要逐个确认子节点都是章。
      if (clean.kind !== currentKind) {
        const kids = [];
        for (let i = 0; i < all.length; i += 1) {
          if (all[i] && String(all[i].parentId || '') === String(current.id)) kids.push(all[i]);
        }
        if (kids.length) {
          if (clean.kind !== 'volume') return undefined;
          for (let i = 0; i < kids.length; i += 1) {
            if (outlineKindOf(kids[i]) !== 'chapter') return undefined;
          }
        }
      }
      const next = Object.assign({}, current, clean, { updatedAt: now() });
      // 手动状态被清掉 / 类型变成卷时，不能把旧 status 留在盘上。
      if (!clean.status) delete next.status;
      const ok = await writeBatch([{ store: 'outlines', type: 'put', value: next }]);
      if (!ok) throw new Error('保存大纲失败');
      notify();
      return next;
    });
  }

  /** 专用轻量写：只改 collapsed + updatedAt，单行 put。不批量、不 debounce。 */
  async function setOutlineCollapsed(id, collapsed) {
    if (!id) return undefined;
    return serialise('chapter', async function () {
      const current = await readOne('outlines', String(id));
      if (!current) return undefined;
      const next = Object.assign({}, current, {
        collapsed: collapsed === true,
        updatedAt: now(),
      });
      const ok = await writeBatch([{ store: 'outlines', type: 'put', value: next }]);
      if (!ok) throw new Error('保存折叠状态失败');
      notify();
      return next;
    });
  }

  /** 只改 chapterId；不校验章节存在性（允许孤儿）。 */
  async function bindOutlineChapter(id, chapterId) {
    if (!id) return undefined;
    return serialise('chapter', async function () {
      const current = await readOne('outlines', String(id));
      if (!current) return undefined;
      const nextChapterId = typeof chapterId === 'string' && chapterId ? chapterId : null;
      const currentKind = outlineKindOf(current);
      // R269：旁注是挂在章后面的无边框子节点，不绑章节 —— 绑了会变成「章挂在章下」。
      if (currentKind === 'note' && current.parentId != null) return undefined;
      // 卷 / 伏笔本来不能绑章节；用户明确绑了，就把它当成一章（显式动作优先）。
      const nextKind = nextChapterId && (currentKind === 'volume' || currentKind === 'note')
        ? 'chapter'
        : currentKind;
      // R261：卷下面还挂着章时，不能把它直接变成章（那会凭空多出一层）。
      if (currentKind === 'volume' && nextKind === 'chapter') {
        const all = await readAll('outlines');
        for (let i = 0; i < all.length; i += 1) {
          if (all[i] && String(all[i].parentId || '') === String(current.id)) return undefined;
        }
      }
      const next = Object.assign({}, current, {
        chapterId: nextChapterId,
        kind: nextKind,
        updatedAt: now(),
      });
      if (!nextChapterId) delete next.status;
      const ok = await writeBatch([{ store: 'outlines', type: 'put', value: next }]);
      if (!ok) throw new Error('保存大纲失败');
      notify();
      return next;
    });
  }

  /**
   * R246 · L2：把现有章节树一次性灌进大纲。
   *
   * 只补「还没被任何大纲节点绑定的章节」，已绑的保持原位置，不重复建。
   * R261：大纲只分两级（卷 → 章）。导入一律平铺到根上，每一条都是 chapter；
   * 正文里的子章关系留在正文里，不再搬进大纲。卷是作者手动建的结构容器。
   * 卷/章节点的摘要先留空，读时自动借章节的「一句话简介」。
   */
  async function importChaptersToOutline(novelId) {
    const id = String(novelId || '');
    if (!id) return { created: 0 };
    const chapters = await listChapters(id);
    if (!chapters.length) return { created: 0 };
    return serialise('chapter', async function () {
      const all = await readAll('outlines');
      const mine = all.filter(function (row) {
        return row && String(row.novelId) === id;
      });
      const outlineByChapter = new Map();
      for (let i = 0; i < mine.length; i += 1) {
        if (mine[i].chapterId) outlineByChapter.set(String(mine[i].chapterId), mine[i]);
      }
      // 每个父节点下的下一个 order：在已有兄弟的最大值之后追加，不覆盖。
      const nextOrder = {};
      for (let i = 0; i < mine.length; i += 1) {
        const key = mine[i].parentId == null ? '' : String(mine[i].parentId);
        const value = Number(mine[i].order) || 0;
        nextOrder[key] = Math.max(nextOrder[key] == null ? -1 : nextOrder[key], value);
      }
      const stamp = now();
      const ops = [];
      for (let i = 0; i < chapters.length; i += 1) {
        const chapter = chapters[i];
        if (!chapter || chapter.id == null) continue;
        const cid = String(chapter.id);
        if (outlineByChapter.has(cid)) continue;
        const parentKey = '';
        const order = (nextOrder[parentKey] == null ? -1 : nextOrder[parentKey]) + 1;
        nextOrder[parentKey] = order;
        const row = {
          id: uid('outline'),
          novelId: id,
          parentId: null,
          chapterId: cid,
          kind: 'chapter',
          title: String(chapter.title == null ? '' : chapter.title).trim() || '未命名章节',
          summary: '',
          order: order,
          collapsed: false,
          createdAt: stamp,
          updatedAt: stamp,
        };
        ops.push({ store: 'outlines', type: 'put', value: row });
        outlineByChapter.set(cid, row);
      }
      if (!ops.length) return { created: 0 };
      const ok = await writeBatch(ops);
      if (!ok) throw new Error('导入章节大纲失败');
      notify();
      return { created: ops.length };
    });
  }

  /**
   * R246 · L2：从一个大纲节点生成章节并绑定。
   * 父节点已经绑了章节 → 新章挂到那个父章下面，而不是又平铺到根上。
   * 已有绑定 → 直接把现有章节返回，不重复建。
   */
  async function createChapterFromOutline(novelId, outlineId) {
    const id = String(outlineId || '');
    if (!id || !novelId) throw new Error('缺少大纲节点');
    const node = await readOne('outlines', id);
    if (!node) throw new Error('大纲节点不存在');
    if (node.chapterId) {
      const existing = await getChapter(node.chapterId);
      if (existing) return { chapter: existing, created: false };
    }
    let parentChapterId = null;
    if (node.parentId != null) {
      const parent = await readOne('outlines', String(node.parentId));
      if (parent && parent.chapterId) parentChapterId = parent.chapterId;
    }
    const chapter = await createChapter(novelId, {
      title: String(node.title || ''),
      parentId: parentChapterId,
    });
    if (!chapter || !chapter.id) throw new Error('生成章节失败');
    if (String(node.summary || '').trim()) {
      await updateChapter(chapter.id, { summary: node.summary });
    }
    await bindOutlineChapter(id, chapter.id);
    return { chapter: chapter, created: true };
  }

  /**
   * 连同全部子孙一起删（【裁定 Q19】本轮只有这一种语义）。不删章节。
   * 【裁定 Q5】不进回收站。删后重排父兄弟组的 order 为 0..n-1（避免留下空洞）。
   */
  async function deleteOutline(id) {
    if (!id) return false;
    return serialise('chapter', async function () {
      const all = await readAllStrict('outlines');
      let current = null;
      for (let i = 0; i < all.length; i += 1) {
        if (all[i] && all[i].id === String(id)) current = all[i];
      }
      if (!current) return false;
      const doomedIds = [String(id)].concat(collectDescendants(all, String(id)));
      const doomed = {};
      for (let i = 0; i < doomedIds.length; i += 1) doomed[doomedIds[i]] = true;
      const ops = [];
      for (let i = 0; i < all.length; i += 1) {
        if (all[i] && doomed[all[i].id]) ops.push({ store: 'outlines', type: 'delete', key: all[i].id });
      }
      // 重排父兄弟组（parentId === null 的行自成一级分支组）。
      const parentId = current.parentId == null ? null : String(current.parentId);
      const siblings = all
        .filter(function (row) {
          return row && !doomed[row.id] && String(row.novelId) === String(current.novelId)
            && (row.parentId == null ? null : String(row.parentId)) === parentId;
        })
        .sort(outlineSort);
      for (let i = 0; i < siblings.length; i += 1) {
        if (Number(siblings[i].order) !== i) {
          ops.push({ store: 'outlines', type: 'put', value: Object.assign({}, siblings[i], { order: i }) });
        }
      }
      const ok = await writeBatch(ops);
      if (!ok) throw new Error('删除大纲失败');
      notify();
      return true;
    });
  }

  /**
   * 拖拽落定：改 parentId + 同级顺序。13 步算法照契约 §3.6。
   * 被拒（不变量违反）→ false（前端回弹 + toast）；写失败 → throw。
   * 两组都重排（与既有 moveChapterUnlocked 的有意差异：checkOutlines 的
   * order-gap 能直接查出空洞）。
   */
  async function moveOutline(id, newParentId, orderIndex) {
    if (!id) return false;
    return serialise('chapter', async function () {
      // 1. 严格读：拖拽落盘失败必须让 UI 回弹，不能静默。
      const all = await readAllStrict('outlines');
      // 2.
      let current = null;
      for (let i = 0; i < all.length; i += 1) {
        if (all[i] && all[i].id === String(id)) current = all[i];
      }
      if (!current) return false;
      // 3. newParentId 归一
      const nextParent = newParentId == null || newParentId === '' ? null : String(newParentId);
      // 4. 不变量检查（§3.4）→ 显式拒绝，禁止静默降级为 parentId = null
      // R261：同一旧父下挪顺序放行（旧数据），换父 / 新挂入按两级大纲校验。
      if (!outlineParentOk(all, current, nextParent, current.parentId)) return false;
      // 5.
      const oldParent = current.parentId == null ? null : String(current.parentId);
      const norm = (row) => (row.parentId == null ? null : String(row.parentId));
      // 6.
      const newSiblings = all
        .filter(function (row) {
          return row && row.id !== current.id && String(row.novelId) === String(current.novelId)
            && norm(row) === nextParent;
        })
        .sort(outlineSort);
      // 7.
      const requested = Number(orderIndex);
      const insertAt = Number.isFinite(requested)
        ? Math.max(0, Math.min(newSiblings.length, Math.floor(requested)))
        : newSiblings.length;
      // 8.
      const ordered = newSiblings.slice();
      ordered.splice(insertAt, 0, Object.assign({}, current, { parentId: nextParent, updatedAt: now() }));
      // 9.
      const ops = [];
      for (let i = 0; i < ordered.length; i += 1) {
        const row = ordered[i];
        // 【硬约束 H-8】必须带 `|| row.id === id`。缺了它：被拖节点若旧 order 恰好
        // 等于新下标，该行不进 ops → parentId 变更被静默丢弃（节点「跳回去」且
        // 用户看不出来）。既有 moveChapterUnlocked 的判据也是这个。
        if (Number(row.order) !== i || row.id === current.id) {
          ops.push({ store: 'outlines', type: 'put', value: Object.assign({}, row, { order: i }) });
        }
      }
      // 10. 跨父：旧父组也重排（不留空洞）。
      if (nextParent !== oldParent) {
        const oldSiblings = all
          .filter(function (row) {
            return row && row.id !== current.id && String(row.novelId) === String(current.novelId)
              && norm(row) === oldParent;
          })
          .sort(outlineSort);
        for (let i = 0; i < oldSiblings.length; i += 1) {
          if (Number(oldSiblings[i].order) !== i) {
            ops.push({ store: 'outlines', type: 'put', value: Object.assign({}, oldSiblings[i], { order: i }) });
          }
        }
      }
      // 11. 位置没变，不写盘。
      if (!ops.length) return true;
      // 12.
      const ok = await writeBatch(ops);
      if (!ok) throw new Error('移动大纲失败：IndexedDB 写入未完成');
      // 13.
      notify();
      return true;
    });
  }

  /**
   * 只读诊断（【裁定 Q21】只报告不修复 —— 自动修复是写操作，会掩盖 bug）。
   * 纯读：不开 readwrite 事务、不调 put / delete。
   */
  async function checkOutlines(novelId) {
    const problems = [];
    if (novelId == null || !String(novelId)) {
      return { ok: true, problems: problems };
    }
    let rows;
    try {
      rows = await readAllStrict('outlines');
    } catch (err) {
      return { ok: false, problems: [{ code: 'read-failed', id: '', detail: String((err && err.message) || err || '读取失败') }] };
    }
    const mine = (rows || []).filter(function (row) {
      return row && String(row.novelId) === String(novelId);
    });
    const byId = {};
    for (let i = 0; i < mine.length; i += 1) byId[String(mine[i].id)] = mine[i];

    for (let i = 0; i < mine.length; i += 1) {
      const row = mine[i];
      const id = String(row.id);
      if (row.collapsed !== true && row.collapsed !== false) {
        problems.push({ code: 'bad-collapsed', id: id, detail: 'collapsed 必须是严格布尔' });
      }
      const parentId = row.parentId == null ? null : String(row.parentId);
      if (parentId === null) continue;
      if (parentId === id) {
        problems.push({ code: 'self-parent', id: id, detail: 'parentId 指向自己（O-3）' });
        continue;
      }
      const parent = byId[parentId];
      if (!parent) {
        // 父可能在别的书里（跨书）或根本不存在。
        let crossBook = null;
        for (let k = 0; k < (rows || []).length; k += 1) {
          if (rows[k] && String(rows[k].id) === parentId) crossBook = rows[k];
        }
        problems.push({
          code: crossBook ? 'cross-novel-parent' : 'missing-parent',
          id: id,
          detail: crossBook ? '父节点属于另一本书（O-2）' : '父节点不存在（O-2）',
        });
        continue;
      }
      // O-1：沿 parentId 向上走必须到达 null。
      let cursor = parent;
      const seen = {};
      let guard = 0;
      let cycle = false;
      while (cursor && cursor.parentId != null && guard < mine.length + 2) {
        const pid = String(cursor.parentId);
        if (pid === id) {
          cycle = true;
          break;
        }
        if (seen[pid]) {
          cycle = true;
          break;
        }
        seen[pid] = true;
        cursor = byId[pid];
        guard += 1;
      }
      if (cycle) problems.push({ code: 'cycle', id: id, detail: '沿 parentId 向上走回到了自己（O-1）' });
    }

    // order-gap：同兄弟组内 order 必须连续 0..n-1。
    const groups = {};
    for (let i = 0; i < mine.length; i += 1) {
      const row = mine[i];
      const key = row.parentId == null ? '\u0000root' : String(row.parentId);
      if (!groups[key]) groups[key] = [];
      groups[key].push(row);
    }
    const groupKeys = Object.keys(groups);
    for (let g = 0; g < groupKeys.length; g += 1) {
      const list = groups[groupKeys[g]].slice().sort(outlineSort);
      for (let i = 0; i < list.length; i += 1) {
        if (Number(list[i].order) !== i) {
          problems.push({
            code: 'order-gap',
            id: String(list[i].id),
            detail: '同兄弟组 order 不连续（期望 ' + i + '，实际 ' + String(list[i].order) + '）',
          });
        }
      }
    }
    return { ok: problems.length === 0, problems: problems };
  }

  function subscribe(fn) {
    if (typeof fn !== 'function') return function () {};
    subscribers = subscribers.concat([fn]);
    let active = true;
    return function unsubscribe() {
      if (!active) return;
      active = false;
      subscribers = subscribers.filter(function (item) {
        return item !== fn;
      });
    };
  }

  /**
   * Opens the database. Idempotent: repeat calls reuse the same connection.
   * Throws an Error with a user-facing Chinese message when IndexedDB is
   * unavailable (private mode / disabled storage) so the App can show it.
   */
  async function init() {
    try {
      await openDb();
      return true;
    } catch (err) {
      const reason = err && err.message ? err.message : String(err || '未知错误');
      throw new Error('无法初始化本地数据库（IndexedDB）：' + reason + '。请退出隐私模式或允许本站保存数据后重试。');
    }
  }

  async function close() {
    try {
      const db = dbPromise ? await dbPromise : null;
      if (db) db.close();
    } catch (err) {
      /* ignore */
    }
    dbPromise = null;
  }

  /** Full snapshot of every store, as plain JSON-serialisable records. */
  async function dump() {
    // B1: strict reads. `readAll` turned a failed store read into [], and the
    // backup then claimed the store was empty — restoring it cleared real data
    // as if that had been intentional. Refuse to emit a snapshot at all.
    try {
      const novels = await readAllStrict('novels');
      const chapters = await readAllStrict('chapters');
      const versions = await readAllStrict('versions');
      const trash = await readAllStrict('trash');
      const settingsRow = await readOneStrict('settings', SETTINGS_KEY);
      const settings =
        settingsRow && settingsRow.value && typeof settingsRow.value === 'object'
          ? settingsRow.value
          : mergeSettings(DEFAULT_SETTINGS, {});
      const marks = await readAllStrict('marks');
      // R73: accepted advice travels with the backup — it is part of the writer's
      // thinking about the book, not a transient UI state.
      const revisions = await readAllStrict('revisions');
      const lore = await readAllStrict('lore');
      // R241: 书籍大纲进 JSON 全量备份。用 readAllStrict（不吞错），与既有 8 个桶
      // 一致——B1 约定：读失败必须让整个导出失败。派生字段不在 dump() 里
      // （readAllStrict 拿到的是纯持久化行）。
      const outlines = await readAllStrict('outlines');
      return {
        novels: novels || [],
        chapters: chapters || [],
        versions: versions || [],
        trash: trash || [],
        settings: settings || {},
        marks: marks || [],
        revisions: revisions || [],
        lore: lore || [],
        outlines: outlines || [],
      };
    } catch (err) {
      const detail = err && err.message ? '：' + err.message : '';
      throw new Error('导出备份失败：无法完整读取本地数据' + detail + '。为避免用不完整的备份覆盖书架，本次导出已取消。');
    }
  }

  /**
   * Decide what a restore touches.
   *
   * A folder snapshot carries novels / chapters / settings and — since
   * R79 — marks / lore / revisions. It deliberately does *not* carry versions or
   * the trash (they would multiply every autosave), and a backup written by an
   * older release carries even fewer keys.
   *
   * The rule that matters: **a store is cleared only when the snapshot actually
   * carries a well-formed value for it.** A missing or malformed key means "this
   * backup says nothing trustworthy about it", so the store is left alone; an
   * empty array is a deliberate "make this empty" and still clears. Before R79
   * every restore cleared all nine stores, which is how restoring from a folder
   * silently erased annotations, version history, 设定集, accepted suggestions
   * and the trash.
   *
   * Pure — no IndexedDB here, so `scripts/verify-restore.mjs` can exercise it
   * without a browser.
   */
  function planRestore(snapshot, stores, settingsKey) {
    const data = snapshot && typeof snapshot === 'object' ? snapshot : {};
    // B1: a backup that knows it is incomplete (e.g. a dump whose store read
    // failed before dump() started throwing) must never be read as "these
    // stores are empty". `partial:true` means every store, an array names them.
    const partial = data.partial;
    const allPartial = partial === true;
    const partialStores = Array.isArray(partial) ? partial.map(String) : [];
    const plan = [];
    for (let s = 0; s < stores.length; s += 1) {
      const store = stores[s];
      const raw = Object.prototype.hasOwnProperty.call(data, store) ? data[store] : undefined;
      const storePartial = allPartial || partialStores.indexOf(store) >= 0;
      // Only a well-formed value counts as "the backup speaks about this store".
      // A malformed one (`marks: null`, `versions: "x"`) must preserve, not wipe.
      const carried = !storePartial && (store === 'settings'
        ? Array.isArray(raw) || (raw != null && typeof raw === 'object')
        : Array.isArray(raw));
      if (!carried) {
        plan.push({ store: store, carried: false, rows: [] });
        continue;
      }
      let rows;
      if (store === 'settings') {
        if (Array.isArray(raw)) rows = raw;
        else rows = [{ key: settingsKey, value: raw }];
      } else {
        rows = raw;
      }
      plan.push({ store: store, carried: true, rows: rows });
    }
    return plan;
  }

  /**
   * Replaces the database with a backup snapshot in ONE transaction.
   *
   * Stores the snapshot does not mention are left untouched (see `planRestore`),
   * so a folder snapshot — which has no `versions` / `trash` — can no longer wipe
   * them. A full JSON backup (`dump()`) carries all nine keys and therefore still
   * behaves as a whole-database replace. A failed transaction rolls everything
   * back, leaving the previous data intact.
   */
  async function replaceAll(snapshot) {
    const data = snapshot || {};
    const plan = planRestore(data, STORES, SETTINGS_KEY);
    const ops = [];
    for (let p = 0; p < plan.length; p += 1) {
      const entry = plan[p];
      if (!entry.carried) continue;
      const store = entry.store;
      const rows = entry.rows;
      ops.push({ store: store, type: 'clear' });
      for (let i = 0; i < rows.length; i += 1) {
        let value = rows[i];
        if (store === 'settings') {
          if (!value || typeof value !== 'object') continue;
          if (!value.key) value = { key: SETTINGS_KEY, value: value };
        }
        if (!value || typeof value !== 'object') continue;
        ops.push({ store: store, type: 'put', value: value });
      }
    }
    if (!ops.length) return;
    const ok = await writeBatch(ops);
    if (!ok) throw writeFailure('恢复备份失败');
    notify();
  }

  /**
   * R34: apply books that arrived over the LAN sync mirror.
   *
   * Runs in ONE transaction so a phone push can never leave half a book behind.
   * Deliberately *not* `replaceAll`: the merge already decided per book, and
   * replaceAll clears the stores — that would drop settings, versions and
   * the trash for every book the phone does not know about.
   *
   * Rules, mirroring the host's merge contract:
   *   - a tombstone (`deleted: true`) removes the book and its chapters, and
   *     parks them in `trash` so 撤销 still works;
   *   - a live book is stamped with the phone's `updatedAt`, not with `now()`:
   *     keeping the peer's clock is what makes the next merge a no-op instead of
   *     ping-ponging "mine is newer" forever on two devices with skewed clocks;
   *   - chapters are replaced whole (book-level LWW — the product spec says the
   *     newer book wins, not newer chapters).
   */
  async function applyBooks(books) {
    const list = Array.isArray(books) ? books.filter(function (row) { return row && row.id; }) : [];
    if (!list.length) return 0;
    const existingNovels = (await readAll('novels')) || [];
    const existingChapters = (await readAll('chapters')) || [];
    const existingVersions = (await readAll('versions')) || [];
    // R47: annotations are chapter-scoped character offsets, so when the peer
    // removes a chapter they cannot survive. Read once and drop with the text
    // they were pinned to — an annotation on a chapter nobody has is unreachable
    // and would be restored into a hole, exactly like orphaned versions below.
    const existingMarks = (await readAll('marks')) || [];
    const byNovel = new Map();
    const localById = new Map();
    for (let i = 0; i < existingChapters.length; i += 1) {
      const row = existingChapters[i];
      if (!row || row.id == null) continue;
      localById.set(String(row.id), row);
      if (row.novelId == null) continue;
      const key = String(row.novelId);
      if (!byNovel.has(key)) byNovel.set(key, []);
      byNovel.get(key).push(row);
    }
    // The phone has no idea a chapter can sit inside a 卷, and normalizeBook()
    // on the host only carries {id,title,content,order}. Keep the local parent
    // when the incoming row is silent, otherwise one sync flattened the tree.
    const versionsByChapter = new Map();
    for (let i = 0; i < existingVersions.length; i += 1) {
      const row = existingVersions[i];
      if (!row || row.chapterId == null) continue;
      const key = String(row.chapterId);
      if (!versionsByChapter.has(key)) versionsByChapter.set(key, []);
      versionsByChapter.get(key).push(row);
    }
    const marksByChapter = new Map();
    for (let i = 0; i < existingMarks.length; i += 1) {
      const row = existingMarks[i];
      if (!row || !row.id || row.chapterId == null) continue;
      const key = String(row.chapterId);
      if (!marksByChapter.has(key)) marksByChapter.set(key, []);
      marksByChapter.get(key).push(row);
    }
    // Annotations of one chapter, as delete ops — shared by the two places a
    // chapter can disappear (a tombstone for the whole book, or a chapter the
    // peer no longer has).
    const markOpsOf = function (chapterId) {
      const rows = marksByChapter.get(String(chapterId)) || [];
      const out = [];
      for (let i = 0; i < rows.length; i += 1) out.push({ store: 'marks', type: 'delete', key: rows[i].id });
      return out;
    };

    const ops = [];
    let touched = 0;
    for (let i = 0; i < list.length; i += 1) {
      const incoming = list[i];
      const id = String(incoming.id);
      const existing = existingNovels.find(function (row) { return row && String(row.id) === id; }) || null;
      const currentChapters = byNovel.get(id) || [];
      const stamp = Number(incoming.updatedAt) || now();

      if (incoming.deleted === true) {
        if (!existing) continue;
        const doomedMarks = [];
        for (let c = 0; c < currentChapters.length; c += 1) {
          const rows = marksByChapter.get(String(currentChapters[c].id)) || [];
          for (let mi = 0; mi < rows.length; mi += 1) doomedMarks.push(rows[mi]);
        }
        ops.push({
          store: 'trash',
          type: 'put',
          value: {
            id: uid('trash'),
            kind: 'novel',
            title: existing.title || '未命名小说',
            deletedAt: now(),
            payload: { novel: existing, chapters: currentChapters, versions: [], marks: doomedMarks },
          },
        });
        ops.push({ store: 'novels', type: 'delete', key: id });
        for (let c = 0; c < currentChapters.length; c += 1) {
          ops.push({ store: 'chapters', type: 'delete', key: currentChapters[c].id });
          const mops = markOpsOf(currentChapters[c].id);
          for (let mo = 0; mo < mops.length; mo += 1) ops.push(mops[mo]);
        }
        touched += 1;
        continue;
      }

      const novelRow = {
        id: id,
        title: String(incoming.title || '') || (existing && existing.title) || '未命名小说',
        // R393：归一化后的同步书始终带 author；显式空串代表手机清掉了署名，
        // 不能再用桌面旧值把它补回来。缺少该键的旧数据才沿用本机作者。
        author: Object.prototype.hasOwnProperty.call(incoming, 'author')
          ? String(incoming.author || '')
          : ((existing && existing.author) || ''),
        description: (existing && existing.description) || '',
        cover: (existing && existing.cover) || null,
        createdAt: Number(existing && existing.createdAt) || stamp,
        updatedAt: stamp,
      };
      // R393：文末日期是可选书籍元数据，清除后整库回传里不再带这个键，
      // 这里也不把本机旧值留下，否则下一次整库推送会把已经清除的日期带回来。
      if (incoming.colophon && typeof incoming.colophon === 'object' && typeof incoming.colophon.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(incoming.colophon.date)) {
        novelRow.colophon = { date: incoming.colophon.date };
      }
      ops.push({ store: 'novels', type: 'put', value: novelRow });

      const incomingChapters = Array.isArray(incoming.chapters) ? incoming.chapters : [];
      const keep = {};
      for (let c = 0; c < incomingChapters.length; c += 1) {
        const row = incomingChapters[c];
        if (!row || !row.id) continue;
        keep[String(row.id)] = true;
        const body = String(row.content == null ? '' : row.content);
        // R36: a peer sends plaintext, but this device may have 正文加密 on. Sealing
        // here keeps a synced chapter from becoming the one plaintext row in an
        // otherwise encrypted store; the word count stays measured on plaintext.
        const sealedBody = await sealContent(body);
        const localRow = localById.get(String(row.id)) || null;
        const localPin = localRow && localRow.finalVersionId != null ? String(localRow.finalVersionId) : '';
        const hasIncomingPin = Object.prototype.hasOwnProperty.call(row, 'finalVersionId');
        const incomingPin = hasIncomingPin ? String(row.finalVersionId == null ? '' : row.finalVersionId) : localPin;
        ops.push({
          store: 'chapters',
          type: 'put',
          value: {
            id: String(row.id),
            novelId: id,
            parentId: row.parentId != null ? String(row.parentId) : (localRow ? localRow.parentId : null) || null,
            title: String(row.title || ''),
            content: sealedBody,
            order: Number(row.order) || 0,
            wordCount: countWords(body),
            // Both peers stamp createdAt on first sight; without the local value a
            // chapter synced twice dates itself to the second sync.
            createdAt: Number(row.createdAt) || Number(localRow && localRow.createdAt) || stamp,
            updatedAt: stamp,
            finalVersionId: incomingPin || null,
            finalVersionAt: incomingPin
              ? (incomingPin === localPin && localRow && localRow.finalVersionAt ? localRow.finalVersionAt : now())
              : null,
            enc: null,
          },
        });
      }
      // Chapters the phone does not have were deleted there; drop them locally
      // too, otherwise the next push would send them straight back.
      for (let c = 0; c < currentChapters.length; c += 1) {
        const row = currentChapters[c];
        if (!row || keep[String(row.id)]) continue;
        ops.push({ store: 'chapters', type: 'delete', key: row.id });
        // Version history of a chapter nobody has is unreachable from the UI and
        // would be restored into a hole by 回收站; drop it with the chapter.
        const orphans = versionsByChapter.get(String(row.id)) || [];
        for (let v = 0; v < orphans.length; v += 1) {
          ops.push({ store: 'versions', type: 'delete', key: orphans[v].id });
        }
        // R47: same reasoning for annotations — the offsets they point at are
        // gone, so the marks under them are not worth keeping.
        const orphanMarks = markOpsOf(row.id);
        for (let mo = 0; mo < orphanMarks.length; mo += 1) ops.push(orphanMarks[mo]);
      }
      touched += 1;
    }

    if (!ops.length) return 0;
    const ok = await writeBatch(ops);
    if (!ok) throw new Error('应用同步数据失败');
    notify();
    return touched;
  }

  NW.db = {
    DB_NAME: DB_NAME,
    DB_VERSION: DB_VERSION,
    STORES: STORES.slice(),
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    applyBooks: applyBooks,
    applyFinals: applyFinals,
    listVersionTombstones: listVersionTombstones,
    clearVersionTombstones: clearVersionTombstones,
    init: init,
    close: close,
    subscribe: subscribe,
    folderMetaRevision: folderMetaRevision,
    listNovels: listNovels,
    getNovel: getNovel,
    createNovel: createNovel,
    updateNovel: updateNovel,
    deleteNovel: deleteNovel,
    listChapters: listChapters,
    listAllChapters: listAllChapters,
    getChapter: getChapter,
    createChapter: createChapter,
    createChapters: createChapters,
    updateChapter: updateChapter,
    deleteChapter: deleteChapter,
    saveChapterContent: saveChapterContent,
    moveChapter: moveChapter,
    saveVersion: saveVersion,
    listVersions: listVersions,
    getVersion: getVersion,
    setFinalVersion: setFinalVersion,
    deleteVersion: deleteVersion,
    listChaptersForOutput: listChaptersForOutput,
    listTrash: listTrash,
    restoreTrash: restoreTrash,
    emptyTrash: emptyTrash,
    getSettings: getSettings,
    hasSettings: hasSettings,
    saveSettings: saveSettings,
    listMarks: listMarks,
    createMark: createMark,
    updateMark: updateMark,
    deleteMark: deleteMark,
    shiftMarksForEdit: shiftMarksForEdit,
    listRevisions: listRevisions,
    createRevision: createRevision,
    deleteRevision: deleteRevision,
    shiftRevisionsForEdit: shiftRevisionsForEdit,
    listLore: listLore,
    createLore: createLore,
    updateLore: updateLore,
    deleteLore: deleteLore,
    // R241 · F1-b 人物日志（挂在既有 lore 行上，全部经 updateLore 落盘）
    listJournals: listJournals,
    addJournal: addJournal,
    updateJournal: updateJournal,
    deleteJournal: deleteJournal,
    addCharacterRelation: addCharacterRelation,
    deleteCharacterRelation: deleteCharacterRelation,
    JOURNAL_LIMIT: JOURNAL_LIMIT,
    JOURNAL_TEXT_MAX: JOURNAL_TEXT_MAX,
    JOURNAL_KINDS: JOURNAL_KINDS,
    // R241 · F1-a 书籍大纲（思维导图）
    listOutlines: listOutlines,
    getOutline: getOutline,
    createOutline: createOutline,
    updateOutline: updateOutline,
    setOutlineCollapsed: setOutlineCollapsed,
    bindOutlineChapter: bindOutlineChapter,
    importChaptersToOutline: importChaptersToOutline,
    createChapterFromOutline: createChapterFromOutline,
    deleteOutline: deleteOutline,
    moveOutline: moveOutline,
    checkOutlines: checkOutlines,
    // R241 · F2 版本打分落盘
    setVersionScore: setVersionScore,
    dump: dump,
    replaceAll: replaceAll,
    /** Exposed for `scripts/verify-restore.mjs`: pure, no IndexedDB involved. */
    planRestore: planRestore,
    encryptAll: encryptAll,
    encryptAllStrict: encryptAllStrict,
    decryptAll: decryptAll,
    decryptAllStrict: decryptAllStrict,
  };
})();
