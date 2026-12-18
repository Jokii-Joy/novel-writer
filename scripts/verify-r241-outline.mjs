// R241 · F1-a / F1-b 的真实渲染 + 交互验证。
//
// 构建门禁只证明「能加载」，不证明「点下去是对的」。这个脚本用一个小 React 桩把
// `NW.dialogs.Outline` / `NW.OutlineCanvas` / `NW.dialogs.Lore` 真渲染出来，再按契约
// §3 / §4 的阻断级条目逐条按按钮、拖节点、发 Esc —— 断言的是**写盘次数**和
// **确认框文案**，不是「看起来对」。
//
// 钉住的东西（括号里是契约条目）：
//   · 中心主题节点 = 书名（U-1）           · 空态文案（L3-A2）
//   · 折叠按钮按 hasChildren 渲染（U-7）   · 折叠后子节点与连线都不渲染（U-8）
//   · 拖拽期间不写盘、pointerup 只写一次（U-4）
//   · 拖进自己的子树 → 不写盘 + toast（U-5 / Q16）
//   · 拖入折叠节点先展开（U-6）
//   · pointercancel / 画布外松手 → 拖拽态收尾且不写盘（U-3）
//   · 删除确认框文案：有子节点 vs 叶子（U-14 / Q19），取消 = 零写盘（细则 5）
//   · 生成章节只带标题、绝不带摘要（Q6）
//   · Esc 落在输入框里只 blur、不关对话框（U-2）
//   · 人物日志只在 character 渲染、切换 kind 要先确认（§4.3 / §4.4）
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const read = (name) => readFileSync(join(here, '..', 'client', 'src', name), 'utf8');

// --------------------------------------------------------------- tiny React ---
let hookIdx = 0;
const hookStore = [];
const sameDeps = (a, b) => {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) if (!Object.is(a[i], b[i])) return false;
  return true;
};

const React = {
  createElement: (type, props, ...children) => {
    const merged = Object.assign({}, props || {});
    if (children.length) merged.children = children.length === 1 ? children[0] : children;
    return { $$el: true, type, props: merged };
  },
  Fragment: 'fragment',
  useState(init) {
    const i = hookIdx++;
    const slot = hookStore[i] || (hookStore[i] = { value: typeof init === 'function' ? init() : init });
    if (!slot.setter) {
      slot.setter = (v) => {
        slot.value = typeof v === 'function' ? v(slot.value) : v;
      };
    }
    return [slot.value, slot.setter];
  },
  useRef(init) {
    const i = hookIdx++;
    const slot = hookStore[i] || (hookStore[i] = { value: { current: init } });
    return slot.value;
  },
  useMemo(fn, deps) {
    const i = hookIdx++;
    const slot = hookStore[i];
    if (slot && sameDeps(slot.deps, deps)) return slot.value;
    const value = fn();
    hookStore[i] = { value, deps };
    return value;
  },
  useCallback(fn, deps) {
    const i = hookIdx++;
    const slot = hookStore[i];
    if (slot && sameDeps(slot.deps, deps)) return slot.value;
    hookStore[i] = { value: fn, deps };
    return fn;
  },
  useEffect(fn, deps) {
    const i = hookIdx++;
    const slot = hookStore[i];
    if (slot && sameDeps(slot.deps, deps)) return;
    if (slot && typeof slot.cleanup === 'function') slot.cleanup();
    const next = fn();
    hookStore[i] = { deps, cleanup: typeof next === 'function' ? next : undefined };
  },
  useLayoutEffect(fn, deps) {
    React.useEffect(fn, deps);
  },
  useImperativeHandle() {
    hookIdx++;
  },
  useContext() {
    return {};
  },
  createContext() {
    return { Provider: 'p', Consumer: 'c' };
  },
  memo: (c) => c,
  Children: {
    map: (c, f) => (Array.isArray(c) ? c.map(f) : c == null ? [] : [f(c)]),
    toArray: (c) => (Array.isArray(c) ? c : c == null ? [] : [c]),
    count: (c) => (Array.isArray(c) ? c.length : c == null ? 0 : 1),
  },
};

// ------------------------------------------------------------- DOM stubs ------
const noop = () => {};
const listeners = new Map();
const windowStub = {
  addEventListener(type, fn) {
    if (!listeners.has(type)) listeners.set(type, []);
    listeners.get(type).push(fn);
  },
  removeEventListener(type, fn) {
    const list = listeners.get(type) || [];
    const at = list.indexOf(fn);
    if (at >= 0) list.splice(at, 1);
  },
  matchMedia: () => ({ matches: false, addEventListener: noop, removeEventListener: noop }),
  setTimeout: (fn, ms) => setTimeout(fn, ms || 0),
  clearTimeout: (id) => clearTimeout(id),
  setInterval: () => 0,
  clearInterval: noop,
  requestAnimationFrame: (fn) => setTimeout(fn, 0),
  cancelAnimationFrame: noop,
  location: { href: '', origin: 'http://localhost' },
  navigator: { userAgent: 'node' },
  getComputedStyle: () => ({ getPropertyValue: () => '' }),
  confirm: () => false,
  prompt: () => null,
};

function makeEl(extra) {
  return Object.assign(
    {
      style: {},
      dataset: {},
      classList: { add: noop, remove: noop, toggle: noop, contains: () => false },
      clientWidth: 800,
      clientHeight: 600,
      getBoundingClientRect: () => ({ left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600 }),
      setPointerCapture: noop,
      releasePointerCapture: noop,
      addEventListener: noop,
      removeEventListener: noop,
      focus: noop,
      blur: noop,
      setAttribute: noop,
      removeAttribute: noop,
      querySelector: () => null,
      querySelectorAll: () => [],
      closest: () => null,
      isConnected: true,
    },
    extra || {},
  );
}

const documentStub = {
  documentElement: makeEl(),
  body: makeEl(),
  head: makeEl(),
  createElement: () => makeEl(),
  createTextNode: () => ({}),
  addEventListener: noop,
  removeEventListener: noop,
  querySelector: () => null,
  querySelectorAll: () => [],
  getElementById: () => null,
  activeElement: null,
};

function fireKey(key, extra) {
  const ev = Object.assign(
    {
      key,
      keyCode: key === 'Escape' ? 27 : 0,
      isComposing: false,
      preventDefault: noop,
      stopPropagation: noop,
    },
    extra || {},
  );
  (listeners.get('keydown') || []).slice().forEach((fn) => fn(ev));
  return ev;
}

// ----------------------------------------------------------------- fake NW ----
const real = {
  React,
  h: React.createElement,
  CSS_PARTS: [],
  t: (s, ...args) => String(s).replace(/\{(\d+)\}/g, (m, i) => (args[i] == null ? m : String(args[i]))),
  fmtWords: (n) => String(n),
  fmtDate: (ms) => String(ms),
  version: 'verify',
  ui: {},
  db: {},
};
const NW = new Proxy(real, {
  get(t, key) {
    if (key in t) return t[key];
    if (key === Symbol.toPrimitive) return () => '';
    if (key === 'then') return undefined;
    return undefined;
  },
  set(t, key, value) {
    t[key] = value;
    return true;
  },
});

function load(src) {
  return new Function('NW', 'React', 'h', 'window', 'document', src)(
    NW,
    React,
    React.createElement,
    windowStub,
    documentStub,
  );
}

load(read('40-ui.js'));
load(read('42-icons.js'));
load(read('47-outline-layout.js'));
load(read('95-dialogs.js'));
load(read('96-outline-canvas.js'));
load(read('96-outline-page.js'));

// ------------------------------------------------------------- fake NW.db -----
const clone = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));
let seq = 100;

function enrichOutlines(rows, chapters) {
  const byId = new Map(rows.map((r) => [String(r.id), r]));
  const chapterById = new Map(chapters.map((c) => [String(c.id), c]));
  const kidsOf = (id) =>
    rows
      .filter((r) => (r.parentId == null ? null : String(r.parentId)) === id)
      .sort((a, b) => Number(a.order) - Number(b.order) || Number(a.createdAt) - Number(b.createdAt));
  const countDesc = (id) => {
    let n = 0;
    for (const k of kidsOf(id)) n += 1 + countDesc(String(k.id));
    return n;
  };
  const out = [];
  const visit = (row, depth, visible) => {
    const id = String(row.id);
    const kids = kidsOf(id);
    const chapter = row.chapterId ? chapterById.get(String(row.chapterId)) : null;
    out.push(
      Object.assign({}, row, {
        depth,
        children: [],
        hasChildren: kids.length > 0,
        descendantCount: countDesc(id),
        visible,
        collapsed: row.collapsed === true,
        kind: ['volume', 'chapter', 'scene', 'note'].indexOf(String(row.kind || '')) >= 0
          ? String(row.kind)
          : footerKind(row, kids.length > 0),
        bindState: !row.chapterId ? 'unbound' : chapter ? 'bound' : 'orphan',
        chapter: chapter
          ? { id: chapter.id, title: chapter.title, wordCount: chapter.wordCount }
          : null,
      }),
    );
    for (const k of kids) visit(k, depth + 1, visible && row.collapsed !== true);
  };
  const roots = rows
    .filter((r) => r.parentId == null || !byId.has(String(r.parentId)))
    .sort((a, b) => Number(a.order) - Number(b.order) || Number(a.createdAt) - Number(b.createdAt));
  for (const r of roots) visit(r, 0, true);
  return out;
}

/** 假库的读时类型推断：旧行没 kind 时按标题粗分（测试里的新种子都显式带 kind）。 */
function footerKind(row, hasKids) {
  if (row.chapterId) return 'chapter';
  const text = String(row.title == null ? '' : row.title).trim();
  if (/^第[一二三四五六七八九十百千\d]+卷/.test(text) || /^卷[·\s]/.test(text)) return 'volume';
  if (/^第[一二三四五六七八九十百千\d]+章/.test(text)) return 'chapter';
  return hasKids ? 'volume' : 'chapter';
}

function makeDb(seed) {
  const state = {
    novels: clone(seed.novels || []),
    chapters: clone(seed.chapters || []),
    outlines: clone(seed.outlines || []),
    lore: clone(seed.lore || []),
  };
  const calls = [];
  const log = (name, args) => {
    calls.push({ name, args: clone(args) });
  };
  const outline = (id) => state.outlines.find((r) => String(r.id) === String(id));
  const lore = (id) => state.lore.find((r) => String(r.id) === String(id));
  const descendantsOf = (id) => {
    const out = [];
    const stack = [String(id)];
    while (stack.length) {
      const cur = stack.pop();
      for (const r of state.outlines) {
        if (r.parentId != null && String(r.parentId) === cur) {
          out.push(String(r.id));
          stack.push(String(r.id));
        }
      }
    }
    return out;
  };
  const db = {
    calls,
    state,
    getNovel: async (id) => clone(state.novels.find((n) => String(n.id) === String(id))),
    listChapters: async () => clone(state.chapters),
    createChapter: async (novelId, input) => {
      log('createChapter', { novelId, input });
      const row = {
        id: 'ch' + (seq += 1),
        novelId,
        parentId: input && input.parentId != null ? input.parentId : null,
        title: String((input && input.title) || '未命名章节'),
        content: '',
        order: state.chapters.length,
        wordCount: 0,
        createdAt: 1,
        updatedAt: 1,
      };
      state.chapters.push(row);
      return clone(row);
    },
    listOutlines: async (novelId) => {
      log('listOutlines', { novelId });
      return enrichOutlines(
        state.outlines.filter((r) => String(r.novelId) === String(novelId)),
        state.chapters,
      );
    },
    createOutline: async (novelId, input) => {
      log('createOutline', { novelId, input });
      const siblings = state.outlines
        .filter(
          (r) =>
            String(r.novelId) === String(novelId)
            && (r.parentId == null ? null : String(r.parentId))
              === (input.parentId == null ? null : String(input.parentId)),
        )
        .sort((a, b) => Number(a.order) - Number(b.order) || Number(a.createdAt) - Number(b.createdAt));
      // R261：afterId → 插到该兄弟后面（「下一章」）；找不到就追加在末尾。
      let at = siblings.length;
      if (input.afterId != null) {
        const idx = siblings.findIndex((r) => String(r.id) === String(input.afterId));
        if (idx >= 0) at = idx + 1;
      }
      const row = {
        id: 'o' + (seq += 1),
        novelId,
        parentId: input.parentId == null ? null : String(input.parentId),
        chapterId: input.chapterId == null ? null : String(input.chapterId),
        kind: String(input.kind || 'scene'),
        // R269：章下面的旁注（note + parentId）允许空标题 —— 建好直接进入输入状态。
        title: String(input.title == null ? '' : input.title).trim()
          || (String(input.kind || '') === 'note' && input.parentId != null ? '' : '未命名大纲'),
        summary: String(input.summary || ''),
        order: at,
        collapsed: false,
        createdAt: 2,
        updatedAt: 2,
      };
      siblings.splice(at, 0, row);
      siblings.forEach((r, i) => {
        r.order = i;
      });
      state.outlines.push(row);
      return clone(row);
    },
    updateOutline: async (id, patch) => {
      log('updateOutline', { id, patch });
      const row = outline(id);
      if (!row) return undefined;
      if (Object.prototype.hasOwnProperty.call(patch, 'title')) row.title = String(patch.title);
      if (Object.prototype.hasOwnProperty.call(patch, 'summary')) row.summary = String(patch.summary);
      return clone(row);
    },
    setOutlineCollapsed: async (id, collapsed) => {
      log('setOutlineCollapsed', { id, collapsed });
      const row = outline(id);
      if (!row) return undefined;
      row.collapsed = collapsed === true;
      return clone(row);
    },
    bindOutlineChapter: async (id, chapterId) => {
      log('bindOutlineChapter', { id, chapterId });
      const row = outline(id);
      if (!row) return undefined;
      const nextChapterId = typeof chapterId === 'string' && chapterId ? chapterId : null;
      // R261：卷下面还挂着章时，不能直接把它变成章。
      if (String(row.kind || '') === 'volume' && nextChapterId
        && state.outlines.some((r) => r && String(r.parentId || '') === String(row.id))) {
        return undefined;
      }
      row.chapterId = typeof chapterId === 'string' && chapterId ? chapterId : null;
      if (nextChapterId && String(row.kind || '') === 'volume') row.kind = 'chapter';
      return clone(row);
    },
    // R246：L2 从大纲节点生成章节（页面不再直接调 createChapter + bind）。
    createChapterFromOutline: async (novelId, outlineId) => {
      log('createChapterFromOutline', { novelId, outlineId });
      const row = outline(outlineId);
      if (!row) throw new Error('大纲节点不存在');
      const created = await db.createChapter(novelId, {
        title: String(row.title || ''),
        parentId: null,
      });
      log('bindOutlineChapter', { id: String(row.id), chapterId: created.id });
      row.chapterId = created.id;
      return { chapter: created, created: true };
    },
    deleteOutline: async (id) => {
      log('deleteOutline', { id });
      const row = outline(id);
      if (!row) return false;
      const doomed = new Set([String(id)].concat(descendantsOf(String(id))));
      state.outlines = state.outlines.filter((r) => !doomed.has(String(r.id)));
      return true;
    },
    moveOutline: async (id, newParentId, orderIndex) => {
      log('moveOutline', { id, newParentId, orderIndex });
      const row = outline(id);
      if (!row) return false;
      const nextParent = newParentId == null || newParentId === '' ? null : String(newParentId);
      if (nextParent != null) {
        if (nextParent === String(id)) return false;
        if (descendantsOf(String(id)).indexOf(nextParent) >= 0) return false;
        // R261：只有「卷」能收子节点，并且只能收「章」；R269：章后面只能挂旁注（note）。
        const host = outline(nextParent);
        const hostKind = host ? String(host.kind || '') : '';
        const rowKind = String(row.kind || '');
        const hostOk = (hostKind === 'volume' && rowKind === 'chapter')
          || (hostKind === 'chapter' && rowKind === 'note');
        if (!host || !hostOk) return false;
      }
      row.parentId = nextParent;
      const siblings = state.outlines
        .filter(
          (r) =>
            String(r.novelId) === String(row.novelId)
            && String(r.id) !== String(row.id)
            && (r.parentId == null ? null : String(r.parentId)) === nextParent,
        )
        .sort((a, b) => Number(a.order) - Number(b.order) || Number(a.createdAt) - Number(b.createdAt));
      const at = Number.isFinite(Number(orderIndex))
        ? Math.max(0, Math.min(siblings.length, Math.floor(Number(orderIndex))))
        : siblings.length;
      siblings.splice(at, 0, row);
      siblings.forEach((r, i) => {
        r.order = i;
      });
      return true;
    },
    listLore: async (novelId) => clone(state.lore.filter((r) => String(r.novelId) === String(novelId))),
    createLore: async (input) => {
      log('createLore', { input });
      const row = {
        id: 'lore' + (seq += 1),
        novelId: String(input.novelId),
        name: String(input.name),
        kind: String(input.kind || 'character'),
        body: String(input.body || ''),
        createdAt: 1,
        updatedAt: 1,
      };
      state.lore.push(row);
      return clone(row);
    },
    updateLore: async (id, patch) => {
      log('updateLore', { id, patch });
      const row = lore(id);
      if (!row) return undefined;
      if (patch && Object.prototype.hasOwnProperty.call(patch, 'name')) row.name = String(patch.name);
      if (patch && Object.prototype.hasOwnProperty.call(patch, 'kind')) row.kind = String(patch.kind);
      if (patch && Object.prototype.hasOwnProperty.call(patch, 'body')) row.body = String(patch.body);
      if (patch && Object.prototype.hasOwnProperty.call(patch, 'journal')) {
        row.journal = clone(patch.journal);
      }
      if (row.kind !== 'character') delete row.journal;
      return clone(row);
    },
    deleteLore: async (id) => {
      log('deleteLore', { id });
      state.lore = state.lore.filter((r) => String(r.id) !== String(id));
      return true;
    },
    listJournals: async (loreId) => {
      const row = lore(loreId);
      if (!row || row.kind !== 'character' || !Array.isArray(row.journal)) return [];
      return clone(row.journal).sort((a, b) => Number(b.at) - Number(a.at));
    },
    addJournal: async (loreId, input) => {
      log('addJournal', { loreId, input });
      const row = lore(loreId);
      if (!row || row.kind !== 'character') return undefined;
      const text = String(input.text == null ? '' : input.text).trim();
      if (!text) throw new Error('日志内容不能为空');
      const list = Array.isArray(row.journal) ? row.journal : [];
      if (list.length >= 1000) throw new Error('日志已满 1000 条，请先删掉一些');
      const entry = {
        id: 'jrn' + (seq += 1),
        at: Number(input.at) > 0 ? Number(input.at) : Date.now(),
        chapterId: typeof input.chapterId === 'string' && input.chapterId ? input.chapterId : null,
        text,
        createdAt: 1,
        updatedAt: 1,
      };
      row.journal = list.concat([entry]);
      return clone(entry);
    },
    updateJournal: async (loreId, entryId, patch) => {
      log('updateJournal', { loreId, entryId, patch });
      const row = lore(loreId);
      if (!row || !Array.isArray(row.journal)) return undefined;
      const entry = row.journal.find((e) => String(e.id) === String(entryId));
      if (!entry) return undefined;
      if (Object.prototype.hasOwnProperty.call(patch, 'text')) entry.text = String(patch.text);
      if (Object.prototype.hasOwnProperty.call(patch, 'chapterId')) {
        entry.chapterId = patch.chapterId || null;
      }
      if (Object.prototype.hasOwnProperty.call(patch, 'at') && Number(patch.at) > 0) entry.at = Number(patch.at);
      entry.updatedAt = 2;
      return clone(entry);
    },
    deleteJournal: async (loreId, entryId) => {
      log('deleteJournal', { loreId, entryId });
      const row = lore(loreId);
      if (!row || !Array.isArray(row.journal)) return false;
      row.journal = row.journal.filter((e) => String(e.id) !== String(entryId));
      return true;
    },
  };
  return db;
}

// ------------------------------------------------------------- tree helpers ---
function walk(node, visit) {
  if (node == null || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    node.forEach((n) => walk(n, visit));
    return;
  }
  if (!node.$$el) return;
  visit(node);
  const kids = node.props ? node.props.children : undefined;
  if (kids != null) walk(kids, visit);
}

function expand(node) {
  if (node == null || typeof node !== 'object') return node;
  if (Array.isArray(node)) return node.map(expand);
  if (!node.$$el) return node;
  if (typeof node.type === 'function') return expand(node.type(node.props));
  const kids = node.props.children;
  if (kids != null) node.props.children = expand(kids);
  return node;
}

function attachRefs(tree) {
  walk(tree, (node) => {
    const ref = node.props && node.props.ref;
    if (ref && typeof ref === 'object' && 'current' in ref && !ref.current) ref.current = makeEl();
  });
}

function textOf(node) {
  if (node == null) return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  if (!node.$$el) return '';
  return textOf(node.props.children);
}

function findAll(tree, pred) {
  const out = [];
  walk(tree, (node) => {
    if (pred(node)) out.push(node);
  });
  return out;
}

const byClass = (tree, cls) =>
  findAll(tree, (n) => typeof n.type === 'string' && String(n.props.className || '').split(/\s+/).includes(cls));

function findButton(tree, label) {
  return findAll(
    tree,
    (n) => typeof n.props.onClick === 'function' && textOf(n).trim() === label,
  )[0];
}

function render(Comp, props) {
  hookIdx = 0;
  let tree = Comp(props);
  tree = expand(tree);
  attachRefs(tree);
  return tree;
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

// ------------------------------------------------------------------ asserts ---
let passed = 0;
const failures = [];
function check(name, cond, detail) {
  if (cond) {
    passed += 1;
    console.log('  ok   ' + name);
  } else {
    failures.push(name);
    console.log('  FAIL ' + name + (detail ? '  → ' + detail : ''));
  }
}

function fresh() {
  hookStore.length = 0;
  hookIdx = 0;
  listeners.clear();
}

// ============================================================== 大纲画布 ======
//
// 每个场景独立挂载（fresh + 自己的假库），互不污染 —— 上一段的拖拽会把节点挂到别的
// 节点下面，后一段再数「几个子节点」就对不上了。

// R261 · 大纲只分两级：卷下面放章，章是叶子。
//   卷一（空卷）、卷二（卷）→ 第二章（挂第一章正文）、第三章（章根，未绑定）。
const SEED = () => ({
  novels: [{ id: 'n1', title: '测试书' }],
  chapters: [{ id: 'c1', novelId: 'n1', title: '第一章', order: 0, wordCount: 1200 }],
  outlines: [
    { id: 'A', novelId: 'n1', parentId: null, chapterId: null, kind: 'volume', title: '卷一', summary: '', order: 0, collapsed: false, createdAt: 1, updatedAt: 1 },
    { id: 'B', novelId: 'n1', parentId: null, chapterId: null, kind: 'volume', title: '卷二', summary: '', order: 1, collapsed: false, createdAt: 2, updatedAt: 2 },
    { id: 'C', novelId: 'n1', parentId: 'B', chapterId: 'c1', kind: 'chapter', title: '第二章', summary: '', order: 0, collapsed: false, createdAt: 3, updatedAt: 3 },
    { id: 'D', novelId: 'n1', parentId: null, chapterId: null, kind: 'chapter', title: '第三章', summary: '', order: 2, collapsed: false, createdAt: 4, updatedAt: 4 },
  ],
});

/** 只在某个节点的子树里找 class（fold 按钮挂在卡片里面，不能全树找）。 */
function within(node, cls) {
  const out = [];
  const kids = node && node.props ? node.props.children : null;
  walk(kids, (n) => {
    if (typeof n.type === 'string' && String(n.props.className || '').split(/\s+/).includes(cls)) {
      out.push(n);
    }
  });
  return out;
}

function cardOf(tree, title) {
  return byClass(tree, 'nw-outline-node').find((c) => {
    const span = within(c, 'nw-outline-title')[0];
    return span && textOf(span) === title;
  });
}

/** 画布坐标（卡片上的某个点）→ 屏幕坐标：必须乘上当前视口的缩放平移。 */
function pointOn(tree, card, fx) {
  const plane = byClass(tree, 'nw-outline-plane')[0];
  const tf = /translate\(([-\d.]+)px,([-\d.]+)px\)\s*scale\(([-\d.]+)\)/.exec(
    String((plane && plane.props.style && plane.props.style.transform) || ''),
  );
  const vx = tf ? Number(tf[1]) : 0;
  const vy = tf ? Number(tf[2]) : 0;
  const vz = tf ? Number(tf[3]) : 1;
  const s = card.props.style;
  const cx = Number(String(s.left).replace('px', '')) + Number(String(s.width).replace('px', '')) * fx;
  const cy = Number(String(s.top).replace('px', '')) + Number(String(s.height).replace('px', '')) / 2;
  return { clientX: cx * vz + vx, clientY: cy * vz + vy };
}

let pidSeq = 900;

async function mountOutline(seed) {
  fresh();
  const db = makeDb(seed);
  NW.db = db;
  const toasts = [];
  const confirms = [];
  let confirmResult = true;
  NW.ui.confirm = (text, opts) => {
    confirms.push({ text: String(text), opts: opts || {} });
    return Promise.resolve(confirmResult);
  };
  let closed = 0;
  let jumped = '';
  const props = {
    dialog: { novelId: (seed.novels[0] || {}).id || 'n1' },
    chapters: db.state.chapters,
    onClose: () => {
      closed += 1;
    },
    onToast: (msg, kind) => toasts.push({ msg: String(msg), kind }),
    onAfterReplace: async () => {},
    onSelectChapter: (id) => {
      jumped = String(id);
    },
  };
  let tree = render(NW.dialogs.Outline, props);
  await settle();
  tree = render(NW.dialogs.Outline, props);
  const api = {
    db,
    props,
    toasts,
    confirms,
    get tree() {
      return tree;
    },
    get closed() {
      return closed;
    },
    get jumped() {
      return jumped;
    },
    setConfirm(value) {
      confirmResult = value;
    },
    async rerender() {
      await settle();
      tree = render(NW.dialogs.Outline, props);
      return tree;
    },
    writesSince(n) {
      return db.calls.slice(n);
    },
    card(title) {
      return cardOf(tree, title);
    },
    /** R245：改结构只能从卡片右上角的把手拖，卡片本身只负责选中。 */
    grip(title) {
      return within(cardOf(tree, title), 'nw-outline-grip')[0];
    },
    stage() {
      return byClass(tree, 'nw-outline-stage')[0];
    },
    pointOn(card, fx) {
      return pointOn(tree, card, fx);
    },
    /** 点卡片 = 选中（R245 起卡片按下不再启动拖拽）。 */
    async click(card) {
      card.props.onClick({ stopPropagation: noop });
      await api.rerender();
    },
  };
  return api;
}

async function outlineTests() {
  console.log('\n§3 · 大纲画布（L3-A / L3-B）');

  // ---- 场景 1：首屏 ----------------------------------------------------------
  {
    const m = await mountOutline(SEED());
    const root = byClass(m.tree, 'nw-outline-root')[0];
  check('L3-A1 中心主题节点文字 === 书名（虚拟根，不落盘）', !!root && textOf(within(root, 'nw-outline-roottitle')[0]) === '测试书', root ? textOf(root) : 'no root');
    check('L3-A1 四个节点全部渲染', byClass(m.tree, 'nw-outline-node').length === 4, 'cards=' + byClass(m.tree, 'nw-outline-node').length);
    check('L3-A1 每个非根节点一条连线', byClass(m.tree, 'nw-outline-link').length === 4, 'links=' + byClass(m.tree, 'nw-outline-link').length);
    check('U-7 折叠按钮只给有子节点的卷（卷二），叶子 卷一 / 第二章 / 第三章 不渲染', byClass(m.tree, 'nw-outline-fold').length === 1, 'folds=' + byClass(m.tree, 'nw-outline-fold').length);
    check('L3-A2 有数据时不显示空态文案', byClass(m.tree, 'nw-outline-empty').length === 0);
    check('未选中时右栏给提示，不报错', textOf(m.tree).includes('点一个节点'));
    check('U-1 书名没有落进 outlines 桶', m.db.state.outlines.every((r) => r.title !== '测试书'));
  }

  // ---- 场景 2：折叠 / 展开 --------------------------------------------------
  {
    const m = await mountOutline(SEED());
    const fold = within(m.card('卷二'), 'nw-outline-fold')[0];
    check('U-7 父节点带折叠按钮', !!fold);
    const w = m.db.calls.length;
    fold.props.onClick({ stopPropagation: noop });
    await m.rerender();
    const call = m.db.calls.slice(w).find((c) => c.name === 'setOutlineCollapsed');
    check('L3-A12 折叠写一次 setOutlineCollapsed(B, true)', !!call && call.args.id === 'B' && call.args.collapsed === true, JSON.stringify(call));
    check(
      'U-8 折叠后子节点与连线都不渲染',
      byClass(m.tree, 'nw-outline-node').length === 3 && byClass(m.tree, 'nw-outline-link').length === 3,
      'cards=' + byClass(m.tree, 'nw-outline-node').length + ' links=' + byClass(m.tree, 'nw-outline-link').length,
    );
    const fold2 = within(m.card('卷二'), 'nw-outline-fold')[0];
    check('L3-A12 折叠后显示 +N，N === descendantCount', !!fold2 && textOf(fold2) === '+1', fold2 ? textOf(fold2) : 'none');
  }

  // ---- 场景 3：拖拽 ----------------------------------------------------------
  {
    const m = await mountOutline(SEED());
    // 先把 B 折叠，验证「拖入折叠节点先展开」（U-6）
    within(m.card('卷二'), 'nw-outline-fold')[0].props.onClick({ stopPropagation: noop });
    await m.rerender();

    // R261：卷下面放章、章是叶子。跨层拖拽用「根上的章 第三章 → 卷 卷二」。
    let w = m.db.calls.length;
    m.grip('第三章').props.onPointerDown({
      button: 0,
      pointerId: 7,
      clientX: 10,
      clientY: 10,
      target: { closest: () => null },
    });
    const drop = m.pointOn(m.card('卷二'), 0.85);
    m.stage().props.onPointerMove({ pointerId: 7, clientX: drop.clientX, clientY: drop.clientY });
    check('U-4 拖拽期间不写盘', m.db.calls.length === w, 'writes=' + (m.db.calls.length - w));
    m.stage().props.onPointerUp({ pointerId: 7, clientX: drop.clientX, clientY: drop.clientY });
    await m.rerender();
    const after = m.db.calls.slice(w);
    const exp = after.find((c) => c.name === 'setOutlineCollapsed');
    const moves = after.filter((c) => c.name === 'moveOutline');
    check('U-6 拖入折叠节点先展开', !!exp && exp.args.id === 'B' && exp.args.collapsed === false, JSON.stringify(exp));
    check('U-4 pointerup 只调一次 moveOutline', moves.length === 1, 'moves=' + moves.length);
    check('R261 章可以拖进卷：moveOutline 的新父是 B', moves.length === 1 && moves[0].args.newParentId === 'B', JSON.stringify(moves[0]));
    check('L3-A6 落入后节点可见', byClass(m.tree, 'nw-outline-node').length === 4, 'cards=' + byClass(m.tree, 'nw-outline-node').length);

    // R261 · 卷下面只能放章：把卷 卷一 拖到 卷二 上必须被拦下（不写盘 + 提示）。
    w = m.db.calls.length;
    let toastsBefore = m.toasts.length;
    m.grip('卷一').props.onPointerDown({ button: 0, pointerId: 21, clientX: 10, clientY: 10, target: { closest: () => null } });
    const dropVol = m.pointOn(m.card('卷二'), 0.85);
    m.stage().props.onPointerMove({ pointerId: 21, clientX: dropVol.clientX, clientY: dropVol.clientY });
    m.stage().props.onPointerUp({ pointerId: 21, clientX: dropVol.clientX, clientY: dropVol.clientY });
    await m.rerender();
    check('R261 卷拖进卷：不写 moveOutline', m.db.calls.slice(w).every((c) => c.name !== 'moveOutline'), JSON.stringify(m.db.calls.slice(w)));
    check(
      'R261 卷拖进卷：提示放不下',
      m.toasts.slice(toastsBefore).some((t) => t.msg === '这个位置放不下，节点已回到原处'),
      JSON.stringify(m.toasts.slice(toastsBefore)),
    );

    // R261 · 章是叶子：把章 第三章 拖到 章 第二章 的右半边必须取消（不写盘）。
    w = m.db.calls.length;
    m.grip('第三章').props.onPointerDown({ button: 0, pointerId: 22, clientX: 10, clientY: 10, target: { closest: () => null } });
    const dropChapter = m.pointOn(m.card('第二章'), 0.85);
    m.stage().props.onPointerMove({ pointerId: 22, clientX: dropChapter.clientX, clientY: dropChapter.clientY });
    m.stage().props.onPointerUp({ pointerId: 22, clientX: dropChapter.clientX, clientY: dropChapter.clientY });
    await m.rerender();
    check('R261 章拖到章上：不写盘（章不能再收子节点）', m.db.calls.slice(w).every((c) => c.name !== 'moveOutline'), JSON.stringify(m.db.calls.slice(w)));

    // R261 · 根上的章 第三章 拖到空卷 卷一 → 允许（章挂到卷下面）。
    w = m.db.calls.length;
    m.grip('第三章').props.onPointerDown({ button: 0, pointerId: 23, clientX: 10, clientY: 10, target: { closest: () => null } });
    const dropA = m.pointOn(m.card('卷一'), 0.85);
    m.stage().props.onPointerMove({ pointerId: 23, clientX: dropA.clientX, clientY: dropA.clientY });
    m.stage().props.onPointerUp({ pointerId: 23, clientX: dropA.clientX, clientY: dropA.clientY });
    await m.rerender();
    const movesA = m.db.calls.slice(w).filter((c) => c.name === 'moveOutline');
    check('R261 章拖进另一个卷：写一次 moveOutline 且新父是 A', movesA.length === 1 && movesA[0].args.newParentId === 'A', JSON.stringify(movesA));

    // 拖进自己的子树（U-5 / L3-A5）
    w = m.db.calls.length;
    toastsBefore = m.toasts.length;
    m.grip('卷二').props.onPointerDown({
      button: 0,
      pointerId: 8,
      clientX: 20,
      clientY: 20,
      target: { closest: () => null },
    });
    const dropC = m.pointOn(m.card('第二章'), 0.85);
    m.stage().props.onPointerMove({ pointerId: 8, clientX: dropC.clientX, clientY: dropC.clientY });
    m.stage().props.onPointerUp({ pointerId: 8, clientX: dropC.clientX, clientY: dropC.clientY });
    await m.rerender();
    check('U-5 拖进自己的子树不写盘', m.db.calls.length === w, 'writes=' + (m.db.calls.length - w));
    check(
      'U-5 给出「不能把节点拖进它自己的分支里」',
      m.toasts.slice(toastsBefore).some((t) => t.msg === '不能把节点拖进它自己的分支里'),
      JSON.stringify(m.toasts.slice(toastsBefore)),
    );

    // 拖出画布外松手（L3-A4）
    w = m.db.calls.length;
    m.grip('卷一').props.onPointerDown({
      button: 0,
      pointerId: 9,
      clientX: 30,
      clientY: 30,
      target: { closest: () => null },
    });
    m.stage().props.onPointerMove({ pointerId: 9, clientX: 400, clientY: 400 });
    m.stage().props.onPointerUp({ pointerId: 9, clientX: -60, clientY: 400 });
    await m.rerender();
    check('L3-A4 拖出画布外松手不写盘', m.db.calls.length === w, 'writes=' + (m.db.calls.length - w));

    // pointercancel（U-3）
    w = m.db.calls.length;
    m.grip('卷一').props.onPointerDown({
      button: 0,
      pointerId: 10,
      clientX: 30,
      clientY: 30,
      target: { closest: () => null },
    });
    m.stage().props.onPointerMove({ pointerId: 10, clientX: 300, clientY: 300 });
    m.stage().props.onPointerCancel({ pointerId: 10, clientX: 300, clientY: 300 });
    await m.rerender();
    check('U-3 pointercancel 收尾且不写盘', m.db.calls.length === w, 'writes=' + (m.db.calls.length - w));

    // lostpointercapture（U-3）
    w = m.db.calls.length;
    m.grip('卷一').props.onPointerDown({
      button: 0,
      pointerId: 14,
      clientX: 30,
      clientY: 30,
      target: { closest: () => null },
    });
    m.stage().props.onPointerMove({ pointerId: 14, clientX: 300, clientY: 300 });
    m.stage().props.onLostPointerCapture({ pointerId: 14, clientX: 300, clientY: 300 });
    await m.rerender();
    check('U-3 lostpointercapture 收尾且不写盘', m.db.calls.length === w, 'writes=' + (m.db.calls.length - w));

    // 收尾之后点一下：只能选中，不能意外移动节点
    w = m.db.calls.length;
    await m.click(m.card('卷一'));
    check('L3-A4 下一次点击不意外移动节点', m.db.calls.slice(w).every((c) => c.name !== 'moveOutline'), JSON.stringify(m.db.calls.slice(w)));
    check(
      '点击节点 = 选中（详情面板出现标题输入框）',
      findAll(m.tree, (n) => n.type === 'input' && n.props['aria-label'] === '节点标题').length === 1,
    );
  }

  // ---- 场景 3b：拖拽的「取消」语义（R245）-----------------------------------
  {
    const m = await mountOutline(SEED());
    // 指针还在自己身上：不能因为松手位置落在自己身上就当成「空白 → 一级分支」。
    let w = m.db.calls.length;
    const g = m.grip('卷一');
    g.props.onPointerDown({ button: 0, pointerId: 41, clientX: 10, clientY: 10, target: { closest: () => null } });
    const selfPoint = m.pointOn(m.card('卷一'), 0.5);
    m.stage().props.onPointerMove({ pointerId: 41, clientX: selfPoint.clientX, clientY: selfPoint.clientY });
    m.stage().props.onPointerUp({ pointerId: 41, clientX: selfPoint.clientX, clientY: selfPoint.clientY });
    await m.rerender();
    check('R245 原地松手不写盘、不改结构', m.db.calls.slice(w).every((c) => c.name !== 'moveOutline'), JSON.stringify(m.db.calls.slice(w)));

    // 拖到空白处：也是取消，不能把节点甩成一级分支。
    w = m.db.calls.length;
    m.grip('卷一').props.onPointerDown({ button: 0, pointerId: 42, clientX: 10, clientY: 10, target: { closest: () => null } });
    m.stage().props.onPointerMove({ pointerId: 42, clientX: 6, clientY: 6 });
    m.stage().props.onPointerUp({ pointerId: 42, clientX: 6, clientY: 6 });
    await m.rerender();
    check('R245 空白处松手 = 取消，不写 moveOutline', m.db.calls.slice(w).every((c) => c.name !== 'moveOutline'), JSON.stringify(m.db.calls.slice(w)));
  }

  // ---- 场景 4：删除确认框（U-14 / Q19，阻断级）------------------------------
  {
    const m = await mountOutline(SEED());
    await m.click(m.card('卷二'));
    // 折叠它 —— 画布上肉眼可见的子节点变成 0
    within(m.card('卷二'), 'nw-outline-fold')[0].props.onClick({ stopPropagation: noop });
    await m.rerender();
    check('折叠后画布上只剩 3 张卡（子节点不可见）', byClass(m.tree, 'nw-outline-node').length === 3, 'cards=' + byClass(m.tree, 'nw-outline-node').length);

    let w = m.db.calls.length;
    m.setConfirm(false);
    m.confirms.length = 0;
    const delBtn = findButton(m.tree, '删除节点');
    check('删除节点按钮存在', !!delBtn);
    await delBtn.props.onClick();
    await m.rerender();
    const c = m.confirms[0];
    check('L3-B1 有子节点：文案含「子节点」', !!c && c.text.includes('子节点'), c && c.text);
    check('L3-B1 有子节点：文案含「一起删除」', !!c && c.text.includes('一起删除'), c && c.text);
    check('L3-B1 N 取派生 descendantCount（折叠态下也是 1）', !!c && / 1 个子节点/.test(c.text), c && c.text);
    check('L3-B1 文案含「删除后无法恢复」', !!c && c.text.includes('删除后无法恢复'), c && c.text);
    check('L3-B5 走 NW.ui.confirm 且 danger:true', !!c && c.opts.danger === true, c && JSON.stringify(c.opts));
    check('L3-B3 取消 → 零写盘', m.db.calls.slice(w).every((x) => x.name !== 'deleteOutline'), JSON.stringify(m.db.calls.slice(w)));
    check('L3-B3 取消 → 节点仍在画布上（未乐观移除）', !!m.card('卷二'));

    m.setConfirm(true);
    w = m.db.calls.length;
    await findButton(m.tree, '删除节点').props.onClick();
    await m.rerender();
    check('L3-B4 确认删除 → 只写一次 deleteOutline', m.db.calls.slice(w).filter((x) => x.name === 'deleteOutline').length === 1);
    check('L3-B4 子树一起消失', !m.card('卷二') && !m.card('第二章') && !!m.card('第三章'), 'cards=' + byClass(m.tree, 'nw-outline-node').length);

    await m.click(m.card('卷一'));
    m.confirms.length = 0;
    m.setConfirm(false);
    await findButton(m.tree, '删除节点').props.onClick();
    await m.rerender();
    const leaf = m.confirms[0];
    check('L3-B2 叶子节点：文案不得出现「子节点」', !!leaf && !leaf.text.includes('子节点'), leaf && leaf.text);
    check(
      'L3-B2 叶子节点：仍必须 danger + 「删除后无法恢复」',
      !!leaf && leaf.opts.danger === true && leaf.text.includes('删除后无法恢复'),
      leaf && leaf.text,
    );
  }

  // ---- 场景 5：生成章节 / 绑定 / 解绑（Q6）----------------------------------
  {
    const m = await mountOutline(SEED());
    await m.click(m.card('第三章'));
    const w = m.db.calls.length;
    const gen = findButton(m.tree, '生成章节');
    check('未绑定时「生成章节」可点', !!gen);
    await gen.props.onClick();
    await m.rerender();
    const calls = m.db.calls.slice(w);
    const create = calls.find((x) => x.name === 'createChapter');
    check(
      'Q6 生成章节只带标题（不带 content / summary）',
      !!create && Object.keys(create.args.input).join(',') === 'title,parentId',
      JSON.stringify(create && create.args.input),
    );
    check('Q6 生成后自动绑定', calls.some((x) => x.name === 'bindOutlineChapter'));
    check('Q6 空正文显式标注「正文待写」', textOf(m.tree).includes('正文待写'));

    const jump = findButton(m.tree, '跳到该章');
    check('已绑定时给出「跳到该章」', !!jump);
    const closedBefore = m.closed;
    jump.props.onClick();
    await m.rerender();
    check('「跳到该章」通知上层换章并关掉对话框', m.jumped !== '' && m.closed === closedBefore + 1, 'jumped=' + m.jumped + ' closed=' + m.closed);

    const w2 = m.db.calls.length;
    const unbind = findButton(m.tree, '解绑');
    check('已绑定时给出「解绑」', !!unbind);
    await unbind.props.onClick();
    await m.rerender();
    check(
      '解绑写一次 bindOutlineChapter(id, null)',
      m.db.calls.slice(w2).some((x) => x.name === 'bindOutlineChapter' && x.args.chapterId === null),
    );
  }

  // ---- 场景 6：标题编辑 + Esc（U-2 / L3-A10 / L3-A11）-----------------------
  {
    const m = await mountOutline(SEED());
    const editInput = () =>
      findAll(m.tree, (n) => n.type === 'input' && String(n.props.className || '').includes('nw-outline-edit'))[0];
    m.card('卷一').props.onDoubleClick({ stopPropagation: noop });
    await m.rerender();
    check('L3-A10 双击节点出现标题输入框', !!editInput());
    let w = m.db.calls.length;
    editInput().props.onChange({ target: { value: '卷一（改）' } });
    await m.rerender();
    editInput().props.onBlur();
    await m.rerender();
    const rename = m.db.calls.slice(w).find((x) => x.name === 'updateOutline');
    check('L3-A10 失焦保存标题', !!rename && rename.args.patch.title === '卷一（改）', JSON.stringify(rename));
    check('L3-A10 画布上的标题跟着变', !!m.card('卷一（改）'));

    // 空标题 → 不写盘 + 提示
    m.card('卷一（改）').props.onDoubleClick({ stopPropagation: noop });
    await m.rerender();
    w = m.db.calls.length;
    const toastsBefore = m.toasts.length;
    editInput().props.onChange({ target: { value: '   ' } });
    await m.rerender();
    editInput().props.onBlur();
    await m.rerender();
    check('空标题不写盘', m.db.calls.slice(w).every((x) => x.name !== 'updateOutline'));
    check('空标题给提示', m.toasts.slice(toastsBefore).some((t) => t.msg.includes('标题不能为空')));

    // Esc：焦点在输入框里 → 只 blur，不关对话框
    let blurred = 0;
    documentStub.activeElement = {
      closest: (sel) => (String(sel).includes('.nw-input') ? {} : null),
      blur: () => {
        blurred += 1;
      },
    };
    const closedBefore = m.closed;
    fireKey('Escape');
    check('U-2 Esc 落在输入框里只 blur、不关对话框', blurred === 1 && m.closed === closedBefore, 'blurred=' + blurred + ' closed=' + m.closed);
    documentStub.activeElement = null;
    fireKey('Escape');
    check('U-2 Esc 不在输入框里 → 关对话框', m.closed === closedBefore + 1, 'closed=' + m.closed);
  }

  // ---- 场景 7：新建分支 ------------------------------------------------------
  {
    const m = await mountOutline(SEED());
    let w = m.db.calls.length;
    m.stage().props.onDoubleClick({ target: { closest: () => null } });
    await m.rerender();
    const created = m.db.calls.slice(w).find((x) => x.name === 'createOutline');
    check('双击空白处 → 新建一级分支（parentId = null）', !!created && created.args.input.parentId === null, JSON.stringify(created));

    w = m.db.calls.length;
    m.card('卷一').props.onDoubleClick({ stopPropagation: noop });
    await m.rerender();
    check('双击节点本身不新建分支', m.db.calls.slice(w).every((x) => x.name !== 'createOutline'));

    await m.click(m.card('卷二'));
    w = m.db.calls.length;
    const addChapter = findButton(m.tree, '在卷下新建一章');
    check('选中卷 → 给出「在卷下新建一章」', !!addChapter);
    await addChapter.props.onClick();
    await m.rerender();
    const child = m.db.calls.slice(w).find((x) => x.name === 'createOutline');
    check(
      'R261「在卷下新建一章」→ parentId = 选中的卷、kind = chapter',
      !!child && child.args.input.parentId === 'B' && child.args.input.kind === 'chapter',
      JSON.stringify(child),
    );

    // R261 · 章是叶子：选中章只能「新建下一章」（同级、排在它后面）。
    await m.click(m.card('第三章'));
    w = m.db.calls.length;
    const nextBtn = findButton(m.tree, '新建下一章');
    check('选中章 → 给出「新建下一章」，没有「在卷下新建一章」', !!nextBtn && !findButton(m.tree, '在卷下新建一章'));
    await nextBtn.props.onClick();
    await m.rerender();
    const next = m.db.calls.slice(w).find((x) => x.name === 'createOutline');
    check(
      'R261「新建下一章」（根上的章）→ parentId 为 null、afterId 指向该章',
      !!next && next.args.input.parentId === null && next.args.input.afterId === 'D' && next.args.input.kind === 'chapter',
      JSON.stringify(next),
    );

    // 卷下的章（第二章，父级是卷二）→ 下一章仍留在卷二里，排在第二章后面。
    await m.click(m.card('第二章'));
    w = m.db.calls.length;
    await findButton(m.tree, '新建下一章').props.onClick();
    await m.rerender();
    const nextInVol = m.db.calls.slice(w).find((x) => x.name === 'createOutline');
    check(
      'R261「新建下一章」（卷下的章）→ parentId 跟这一章相同（B）、afterId 为第二章',
      !!nextInVol && nextInVol.args.input.parentId === 'B' && nextInVol.args.input.afterId === 'C',
      JSON.stringify(nextInVol),
    );

    // R264 · 卷不是必须的：全书卡（虚拟根）自己也有加号，点了直接在根上新建顶层章。
    w = m.db.calls.length;
    const rootEl = byClass(m.tree, 'nw-outline-root')[0];
    const rootPlus = rootEl ? within(rootEl, 'nw-outline-act').find((n) => n.props['data-act'] === 'add-root') : null;
    check(
      'R264 全书卡有加号「在全书下新建一章」',
      !!rootPlus && rootPlus.props['aria-label'] === '在全书下新建一章',
    );
    if (rootPlus) await rootPlus.props.onClick({ stopPropagation: noop });
    await m.rerender();
    const rootChild = m.db.calls.slice(w).find((x) => x.name === 'createOutline');
    check(
      'R264 全书卡加号 → parentId 为 null、kind = chapter 的顶层章（不需要卷）',
      !!rootChild && rootChild.args.input.parentId === null && rootChild.args.input.kind === 'chapter',
      JSON.stringify(rootChild),
    );
  }

  // ---- 场景 8：空态（L3-A2）-------------------------------------------------
  {
    const m = await mountOutline({ novels: [{ id: 'n2', title: '空书' }], chapters: [], outlines: [], lore: [] });
    check('L3-A2 空态：不渲染任何节点卡片', byClass(m.tree, 'nw-outline-node').length === 0);
    const root = byClass(m.tree, 'nw-outline-root')[0];
    check('L3-A2 空态：只有中心主题节点', !!root && textOf(within(root, 'nw-outline-roottitle')[0]) === '空书');
    const empty = byClass(m.tree, 'nw-outline-empty')[0];
    check('L3-A2 空态：给出空态文案', !!empty && textOf(empty).includes('还没有分支'));
  }

  // ---- 场景 9：书不存在 → 不开画布 -----------------------------------------
  {
    const m = await mountOutline({ novels: [], chapters: [], outlines: [], lore: [] });
    check('书不存在 → 不渲染任何节点，只给错误', byClass(m.tree, 'nw-outline-node').length === 0 && textOf(m.tree).includes('不存在'));
  }
}


// ================================================================ 人物日志 ====
async function journalTests() {
  console.log('\n§4 · 人物日志（F1-b）');

  const journal = (n) =>
    Array.from({ length: n }, (_, i) => ({
      id: 'j' + (i + 1),
      at: 1700000000000 + i * 1000,
      chapterId: i === 0 ? 'c1' : null,
      text: '日志 ' + (i + 1),
      createdAt: 1,
      updatedAt: 1,
    }));

  fresh();
  const db = makeDb({
    novels: [{ id: 'n1', title: '测试书' }],
    chapters: [{ id: 'c1', novelId: 'n1', title: '第一章', order: 0, wordCount: 10 }],
    lore: [
      { id: 'L1', novelId: 'n1', name: '主角', kind: 'character', body: '', journal: journal(2), createdAt: 1, updatedAt: 1 },
      { id: 'L2', novelId: 'n1', name: '车站', kind: 'place', body: '', createdAt: 1, updatedAt: 1 },
    ],
  });
  NW.db = db;
  const toasts = [];
  const confirms = [];
  let confirmResult = true;
  NW.ui.confirm = (text, opts) => {
    confirms.push({ text: String(text), opts: opts || {} });
    return Promise.resolve(confirmResult);
  };
  const props = {
    dialog: { novelId: 'n1' },
    chapters: db.state.chapters,
    onClose: noop,
    onToast: (msg, kind) => toasts.push({ msg: String(msg), kind }),
    onSelectChapter: noop,
  };

  let tree = render(NW.dialogs.Lore, props);
  await settle();
  tree = render(NW.dialogs.Lore, props);

  // 点开人物卡
  const row = findAll(tree, (n) => typeof n.props.onClick === 'function' && textOf(n).includes('主角'))[0];
  check('人物卡片可点开', !!row);
  row.props.onClick();
  await settle();
  tree = render(NW.dialogs.Lore, props);

  const area = byClass(tree, 'nw-journal')[0];
  check('§4.4 人物卡渲染日志区', !!area);
  check('§4.4 日志计数显示 N / 1000', textOf(area || {}).includes('2 / 1000'));
  check('§4.4 列表按时间倒序（不重排）', textOf(byClass(tree, 'nw-journal-items')[0] || {}).indexOf('日志 2') < textOf(byClass(tree, 'nw-journal-items')[0] || {}).indexOf('日志 1'));
  check('已关联章节的条目显示章节标题', textOf(area || {}).includes('第一章'));
  check('未关联章节的条目显示「未关联章节」', textOf(area || {}).includes('未关联章节'));

  // 新增一条
  const writes = db.calls.length;
  findButton(tree, '记一条').props.onClick();
  await settle();
  tree = render(NW.dialogs.Lore, props);
  const textarea = findAll(tree, (n) => n.type === 'textarea' && n.props['aria-label'] === '日志内容')[0];
  check('点「记一条」出现日志表单', !!textarea);
  textarea.props.onChange({ target: { value: '他在第三章救了一个人' } });
  tree = render(NW.dialogs.Lore, props);
  const textarea2 = findAll(tree, (n) => n.type === 'textarea' && n.props['aria-label'] === '日志内容')[0];
  check('日志内容输入框限 1000 字', textarea2 && textarea2.props.maxLength === 1000);
  await findButton(tree, '保存日志').props.onClick();
  await settle();
  tree = render(NW.dialogs.Lore, props);
  const addCall = db.calls.slice(writes).find((c) => c.name === 'addJournal');
  check('保存日志 → addJournal 一次', !!addCall, JSON.stringify(db.calls.slice(writes)));
  check('addJournal 带上正文', !!addCall && addCall.args.input.text === '他在第三章救了一个人');
  check('保存后计数变成 3 / 1000', textOf(byClass(tree, 'nw-journal')[0] || {}).includes('3 / 1000'));

  // 空内容 → 不写盘，给错误
  const writes2 = db.calls.length;
  findButton(tree, '记一条').props.onClick();
  await settle();
  tree = render(NW.dialogs.Lore, props);
  await findButton(tree, '保存日志').props.onClick();
  await settle();
  tree = render(NW.dialogs.Lore, props);
  check('空内容不写盘', db.calls.slice(writes2).every((c) => c.name !== 'addJournal'));
  check('空内容给错误行', textOf(tree).includes('日志内容不能为空'));

  // 切换 kind（§4.3）
  confirms.length = 0;
  confirmResult = false;
  const seg = byClass(tree, 'nw-seg')[0];
  const placeBtn = findAll(seg || tree, (n) => typeof n.props.onClick === 'function' && textOf(n).trim() === '地点')[0];
  check('类型切换按钮存在', !!placeBtn);
  await placeBtn.props.onClick();
  await settle();
  tree = render(NW.dialogs.Lore, props);
  check('§4.3 改成「地点」前先弹确认', confirms.length === 1 && confirms[0].text.includes('日志会一并删除'), JSON.stringify(confirms));
  check('§4.3 确认框是 danger', confirms.length === 1 && confirms[0].opts.danger === true);
  check('§4.3 取消 → 仍是人物、日志区还在', !!byClass(tree, 'nw-journal')[0]);

  // 删除一条日志
  confirms.length = 0;
  confirmResult = true;
  const writes3 = db.calls.length;
  const delEntry = findAll(tree, (n) => typeof n.props.onClick === 'function' && textOf(n).trim() === '删除')[0];
  check('日志条目有删除按钮', !!delEntry);
  await delEntry.props.onClick();
  await settle();
  tree = render(NW.dialogs.Lore, props);
  check('删除日志走确认框', confirms.length === 1 && confirms[0].text.includes('删掉这条日志'));
  check('确认后 deleteJournal 一次', db.calls.slice(writes3).filter((c) => c.name === 'deleteJournal').length === 1);

  // 地点卡 → 整区不渲染
  const placeRow = findAll(tree, (n) => typeof n.props.onClick === 'function' && textOf(n).includes('车站'))[0];
  placeRow.props.onClick();
  await settle();
  tree = render(NW.dialogs.Lore, props);
  check('§4.4 地点卡不渲染日志区', byClass(tree, 'nw-journal').length === 0);
}

// ============================================================ 整屏大纲页 ======
//
// R244：大纲不再是「目录树 + 小窗」，而是一张铺满面板的思维导图。这里钉住
// 页面壳、本章视图的裁剪、节点状态标记和「这一章还没挂」的一键建节点。

const PAGE_SEED = () => ({
  novels: [{ id: 'n1', title: '测试书' }],
  chapters: [
    { id: 'c1', novelId: 'n1', title: '第一章', order: 0, wordCount: 1200 },
    { id: 'c2', novelId: 'n1', title: '第二章', order: 1, wordCount: 0 },
    { id: 'c3', novelId: 'n1', title: '第三章', order: 2, wordCount: 0 },
  ],
  // R261 · 两级：卷 A / V 是容器（V 下挂章 E），B / C / E 是章（叶子）。
  outlines: [
    { id: 'A', novelId: 'n1', parentId: null, chapterId: null, kind: 'volume', title: '卷一', summary: '', order: 0, collapsed: false, createdAt: 1, updatedAt: 1 },
    { id: 'B', novelId: 'n1', parentId: null, chapterId: 'c1', kind: 'chapter', title: '第一章节点', summary: '开篇', order: 1, collapsed: false, createdAt: 2, updatedAt: 2 },
    { id: 'C', novelId: 'n1', parentId: null, chapterId: 'c2', kind: 'chapter', title: '第二章节点', summary: '', order: 2, collapsed: false, createdAt: 3, updatedAt: 3 },
    { id: 'V', novelId: 'n1', parentId: null, chapterId: null, kind: 'volume', title: '卷二', summary: '', order: 3, collapsed: false, createdAt: 4, updatedAt: 4 },
    { id: 'E', novelId: 'n1', parentId: 'V', chapterId: null, kind: 'chapter', title: '卷二第一章', summary: '', order: 0, collapsed: false, createdAt: 5, updatedAt: 5 },
  ],
});

async function mountPage(seed, focusChapterId) {
  fresh();
  const db = makeDb(seed);
  NW.db = db;
  const toasts = [];
  const confirms = [];
  let closed = 0;
  let confirmResult = true;
  NW.ui.confirm = (text, opts) => {
    confirms.push({ text: String(text), opts: opts || {} });
    return Promise.resolve(confirmResult);
  };
  const props = {
    page: true,
    novelId: 'n1',
    focusChapterId: focusChapterId || '',
    chapters: db.state.chapters,
    onClose: () => {
      closed += 1;
    },
    onToast: (msg, kind) => toasts.push({ msg: String(msg), kind }),
    onAfterReplace: async () => {},
    onSelectChapter: () => {},
  };
  let tree = render(NW.OutlinePage, props);
  await settle();
  tree = render(NW.OutlinePage, props);
  await settle();
  tree = render(NW.OutlinePage, props);
  return {
    db,
    toasts,
    confirms,
    props,
    get tree() {
      return tree;
    },
    get closed() {
      return closed;
    },
    setConfirm(value) {
      confirmResult = value;
    },
    async rerender() {
      await settle();
      tree = render(NW.OutlinePage, props);
      await settle();
      tree = render(NW.OutlinePage, props);
      return tree;
    },
  };
}

const cardTitles = (tree) => byClass(tree, 'nw-outline-node').map((c) => {
  const t = within(c, 'nw-outline-title')[0];
  return t ? textOf(t) : '';
});

async function pageTests() {
  console.log('\n§5 · 整屏思维导图大纲（R244）');

  // --- 5.1 本章视图：只画这一章那一支 ---
  let m = await mountPage(PAGE_SEED(), 'c1');
  let tree = m.tree;
  check('§5.1 是整屏页面而不是小窗', byClass(tree, 'nw-omp').length === 1 && byClass(tree, 'nw-modal-mask').length === 0);
  check('§5.1 顶栏有书名和「大纲」', textOf(tree).includes('测试书') && textOf(tree).includes('大纲'));
  const scopeBtn = findButton(tree, '只看本章');
  check('§5.1 有「全书 / 只看本章」开关', !!scopeBtn && !!findButton(tree, '全书'));
  check('§5.1 从本章进来默认只看本章', !!scopeBtn && scopeBtn.props['data-on'] === '1');
  // R261 · 章是叶子：只看本章不再画「书名 → 一串子节点」，而是这一章的工作台。
  check(
    'R261 §5.1 本章视图给出本章工作台（章是叶子，不再拆小节）',
    textOf(tree).includes('「第一章节点」就是这一章的大纲') && byClass(tree, 'nw-outline-node').length === 0,
    '节点数=' + byClass(tree, 'nw-outline-node').length,
  );
  check('§5.1 工作台写明关联的章节', textOf(tree).includes('这张卡已关联「第一章」'));
  check('§5.1 工作台显示本章字数', textOf(tree).includes('1,200'));
  check(
    '§5.1 工作台给出「去全书画布编辑」与「回正文写这一章」',
    !!findButton(tree, '去全书画布编辑') && !!findButton(tree, '回正文写这一章'),
  );

  // --- 5.2 全书：另一支回来，未写章节是空心点 ---
  const allBtn = findButton(tree, '全书');
  allBtn.props.onClick();
  tree = await m.rerender();
  check('§5.2 切到全书后整棵都在', cardTitles(tree).join(',') === '卷一,第一章节点,第二章节点,卷二,卷二第一章', cardTitles(tree).join(','));
  const unwritten = cardOf(tree, '第二章节点');
  check('§5.2 绑定了但 0 字 = 待写标记', !!unwritten && unwritten.props['data-written'] === '0');
  const unwrittenBadge = unwritten ? within(unwritten, 'nw-outline-badge')[0] : null;
  check('§5.2 待写节点的徽标写明「正文待写」', !!unwrittenBadge && textOf(unwrittenBadge).includes('正文待写'));

  // --- 5.3 点节点 = 打开它的内容与操作 ---
  check('§5.3 默认只显示导图，不常驻空白详情栏', byClass(tree, 'nw-omp-inspector').length === 0);
  const cardC = cardOf(tree, '第二章节点');
  check('§5.3 点节点先选中', !!cardC);
  // 卡片自带操作条：添加 / 关联 / 删除，不用先开详情面板。
  // R263 · 卡片上的加号只表示「加子节点」：只有卷卡片给「加章」（add）；
  // 章是叶子，不再挂加号（add / add-next 都不给）——点加号不会再长出同级节点。
  check(
    'R263 §5.3 章卡片（叶子）没有加号：既无 add 也无 add-next',
    !within(cardC, 'nw-outline-act').find((n) => n.props['data-act'] === 'add' || n.props['data-act'] === 'add-next'),
  );
  check(
    'R263 §5.3 卷卡片有「加章」加号（加子节点）',
    !!within(cardOf(tree, '卷二'), 'nw-outline-act').find((n) => n.props['data-act'] === 'add'),
  );
  check('§5.3 卡片上有「删除节点」', !!within(cardC, 'nw-outline-act').find((n) => n.props['data-act'] === 'delete'));
  check('§5.3 卡片上有「关联章节」下拉', !!within(cardC, 'nw-outline-bindselect')[0]);
  cardC.props.onClick();
  tree = await m.rerender();
  check('§5.3 点节点后浮出内容面板', byClass(tree, 'nw-omp-inspector').length === 1);
  check(
    '§5.3 内容栏与画布并排，不浮在节点上',
    byClass(tree, 'nw-omp-work').length === 1 && byClass(tree, 'nw-omp-stagewrap').length === 1,
  );
  const titleInput = findAll(tree, (n) => n.props && n.props['aria-label'] === '节点标题')[0];
  check('§5.3 详情里能改标题', !!titleInput && titleInput.props.value === '第二章节点');
  check(
    'R261 §5.3 选中章：详情里是「新建下一章」+「删除节点」，没有「在卷下新建一章」',
    !!findButton(tree, '新建下一章') && !!findButton(tree, '删除节点') && !findButton(tree, '在卷下新建一章'),
  );
  check(
    '§5.3 详情里能绑定章节',
    textOf(tree).includes('解绑') || textOf(tree).includes('绑定已有章节') || textOf(tree).includes('生成章节'),
  );

  // 选中卷 → 详情里换成「在卷下新建一章」，不再给「新建下一章」。
  cardOf(tree, '卷二').props.onClick();
  tree = await m.rerender();
  check(
    'R261 §5.3 选中卷：详情里给「在卷下新建一章」、没有「新建下一章」',
    !!findButton(tree, '在卷下新建一章') && !findButton(tree, '新建下一章'),
  );

  // --- 5.3b 卡片操作条直接写盘：加子节点 / 关联章节 / 删除 ---
  {
    let w = m.db.calls.length;
    const add = within(cardOf(tree, '卷二'), 'nw-outline-act').find((n) => n.props['data-act'] === 'add');
    check('§5.3b 卷卡片操作条有「加章」', !!add);
    await add.props.onClick({ stopPropagation: noop });
    tree = await m.rerender();
    const created = m.db.calls.slice(w).find((c) => c.name === 'createOutline');
    check(
      '§5.3b 卷卡片加章 → parentId = 该卷、kind = chapter',
      !!created && created.args.input.parentId === 'V' && created.args.input.kind === 'chapter',
      JSON.stringify(created),
    );
    check('§5.3b 新节点直接进入起标题状态', byClass(tree, 'nw-outline-edit').length === 1);

    // R263 · 章卡片上不再有加号：「下一章」（同级）走顶部「新建下一章」，不在卡片上出加号。
    check(
      'R263 §5.3b 章卡片操作条没有加号（add / add-next）',
      !within(cardOf(tree, '第二章节点'), 'nw-outline-act').find((n) => n.props['data-act'] === 'add' || n.props['data-act'] === 'add-next'),
    );

    w = m.db.calls.length;
    const picker = within(cardOf(tree, '第二章节点'), 'nw-outline-bindselect')[0];
    check('§5.3b 卡片上有关联章节下拉', !!picker);
    await picker.props.onChange({ target: { value: 'c1' }, stopPropagation: noop });
    tree = await m.rerender();
    check(
      '§5.3b 卡片上直接绑定章节',
      m.db.calls.slice(w).some((c) => c.name === 'bindOutlineChapter' && c.args.id === 'C' && c.args.chapterId === 'c1'),
      JSON.stringify(m.db.calls.slice(w)),
    );

    w = m.db.calls.length;
    m.setConfirm(true);
    const del = within(cardOf(tree, '第二章节点'), 'nw-outline-act').find((n) => n.props['data-act'] === 'delete');
    check('§5.3b 卡片操作条有「删除」', !!del);
    await del.props.onClick({ stopPropagation: noop });
    tree = await m.rerender();
    check(
      '§5.3b 卡片上直接删除节点',
      m.db.calls.slice(w).some((c) => c.name === 'deleteOutline' && c.args.id === 'C'),
      JSON.stringify(m.db.calls.slice(w)),
    );
  }

  // --- 5.4 本章没有节点：一键建一个并绑上 ---
  m = await mountPage(PAGE_SEED(), 'c3');
  tree = m.tree;
  check('§5.4 本章没挂节点时给空状态', textOf(tree).includes('这一章还没有大纲'));
  const makeBtn = findButton(tree, '建一个本章节点');
  check('§5.4 空状态有「建一个本章节点」', !!makeBtn);
  makeBtn.props.onClick();
  tree = await m.rerender();
  const created = m.db.calls.filter((c) => c.name === 'createOutline');
  const bound = m.db.calls.filter((c) => c.name === 'bindOutlineChapter');
  check('§5.4 建的节点按章名命名', created.length === 1 && created[0].args.input.title === '第三章');
  check('§5.4 建完立刻绑定这一章', bound.length === 1 && bound[0].args.chapterId === 'c3');
  check('§5.4 建完进入本章工作台（不画一张孤零零的卡）', textOf(tree).includes('「第三章」就是这一章的大纲'));
  // R261 · 章是叶子：工作台不再提供「加第一个小节」，改为去全书画布编辑 / 回正文写这一章。
  check('R261 §5.4 工作台没有「加第一个小节」', !findButton(tree, '加第一个小节'));
  const toBook = findButton(tree, '去全书画布编辑');
  check('§5.4 工作台有「去全书画布编辑」', !!toBook);
  await toBook.props.onClick();
  tree = await m.rerender();
  check('§5.4 去全书画布后能看见新章节节点', cardTitles(tree).includes('第三章'), cardTitles(tree).join(','));
  check('§5.4 进全书后节点内容展开', byClass(tree, 'nw-omp-inspector').length === 1);

  // --- 5.5 Esc：先收内容栏，再关整屏页（页面不是死路） ---
  fireKey('Escape');
  tree = await m.rerender();
  check('§5.5 Esc 先收起内容栏', byClass(tree, 'nw-omp-inspector').length === 0 && m.closed === 0);
  fireKey('Escape');
  check('§5.5 再按一次 Esc 关闭整屏大纲', m.closed === 1);

  // --- 5.6 上级卷折叠时，本章仍能拿到自己的节点（R261：章是叶子） -----------
  {
    const seed = PAGE_SEED();
    seed.outlines[0].collapsed = true; // 卷一 折叠
    seed.outlines[1].parentId = 'A'; // 本章节点挂到折叠的卷一底下（章挂在卷下，合法）
    const rows2 = enrichOutlines(seed.outlines, seed.chapters);
    const sub2 = NW.outlineLayout.subtree(rows2, 'B').map((r) => String(r.id)).join(',');
    check('R261 §5.6 章是叶子：子树只有自己', sub2 === 'B', sub2);
    const m2 = await mountPage(seed, 'c1');
    check('§5.6 上级卷折叠，本章视图仍是这一章的工作台', textOf(m2.tree).includes('「第一章节点」就是这一章的大纲'));
  }

  // --- 5.7 纯函数：子树裁剪 ---
  const rows = enrichOutlines(PAGE_SEED().outlines, PAGE_SEED().chapters);
  const sub = NW.outlineLayout.subtree(rows, 'V').map((r) => String(r.id)).join(',');
  check('§5.6 子树 = 卷 + 它下面的章', sub === 'V,E', sub);
  const leaf = NW.outlineLayout.subtree(rows, 'B').map((r) => String(r.id)).join(',');
  check('R261 §5.6 章节点的子树只有自己（叶子）', leaf === 'B', leaf);
  check('§5.6 找不到根时返回空数组', NW.outlineLayout.subtree(rows, 'nope').length === 0);

  // --- 5.8 R269：章后面的无边框旁注 -------------------------------------------
  // 章卡片操作条上的「旁注」→ 在章下面建一条 kind=note 的子节点 → 画成没有边框的
  // 一行字 → 点它直接进入输入（回车 / 失焦保存，Esc 取消，清空 = 删掉，不弹确认）。
  {
    const m5 = await mountPage(PAGE_SEED(), '');
    let t5 = m5.tree;
    const chCard = cardOf(t5, '第一章节点');
    const addNoteBtn = chCard ? within(chCard, 'nw-outline-act').find((n) => n.props['data-act'] === 'add-note') : null;
    check('R269 §5.8 章卡片操作条有「旁注」（add-note）', !!addNoteBtn);
    const volActs = within(cardOf(t5, '卷二'), 'nw-outline-act').map((n) => n.props['data-act']);
    check('R269 §5.8 卷卡片没有「旁注」', volActs.indexOf('add-note') < 0, volActs.join(','));

    let w = m5.db.calls.length;
    await addNoteBtn.props.onClick({ stopPropagation: noop });
    t5 = await m5.rerender();
    t5 = await m5.rerender();
    const noteCreate = m5.db.calls.slice(w).find((c) => c.name === 'createOutline');
    check(
      'R269 §5.8 点旁注 → 在章下面建 kind=note 的子节点（空标题）',
      !!noteCreate && noteCreate.args.input.parentId === 'B'
        && noteCreate.args.input.kind === 'note' && noteCreate.args.input.title === '',
      JSON.stringify(noteCreate),
    );
    const noteRow = m5.db.state.outlines.find((r) => r.parentId === 'B' && r.kind === 'note');
    const noteId = noteRow ? String(noteRow.id) : '';
    const noteEl = byClass(t5, 'nw-outline-note')[0];
    check(
      'R269 §5.8 旁注画成无边框节点（nw-outline-note，没有行 / 摘要 / 把手 / 折叠钮）',
      !!noteEl && String(noteEl.props.className || '').includes('nw-outline-note')
        && within(noteEl, 'nw-outline-row').length === 0
        && within(noteEl, 'nw-outline-sub').length === 0
        && within(noteEl, 'nw-outline-grip').length === 0
        && within(noteEl, 'nw-outline-fold').length === 0,
    );
    const edit0 = within(noteEl, 'nw-outline-note-edit')[0];
    check('R269 §5.8 新建旁注直接进入输入状态（空值，上限 200 字）', !!edit0 && edit0.props.value === '' && edit0.props.maxLength === 200);
    check('R269 §5.8 旁注不选中、不弹内容栏', byClass(t5, 'nw-omp-inspector').length === 0);

    // 直接打字 → 回车保存
    w = m5.db.calls.length;
    edit0.props.onChange({ target: { value: '这里埋一封信的伏笔' } });
    t5 = await m5.rerender();
    within(byClass(t5, 'nw-outline-note')[0], 'nw-outline-note-edit')[0]
      .props.onKeyDown({ key: 'Enter', preventDefault: noop, nativeEvent: { isComposing: false } });
    t5 = await m5.rerender();
    t5 = await m5.rerender();
    const ren = m5.db.calls.slice(w).find((c) => c.name === 'updateOutline');
    check('R269 §5.8 回车把旁注文字写盘（updateOutline.title）', !!ren && ren.args.patch.title === '这里埋一封信的伏笔', JSON.stringify(ren));
    check(
      'R269 §5.8 保存后退出输入、显示那一行字',
      byClass(t5, 'nw-outline-note-edit').length === 0
        && textOf(byClass(t5, 'nw-outline-note-text')[0]) === '这里埋一封信的伏笔',
    );
    const noteLink = byClass(t5, 'nw-outline-link-note')[0];
    check('R269 §5.8 通向旁注的连线带 .nw-outline-link-note', !!noteLink && noteLink.props['data-note'] === '1');

    // 布局：旁注是章的子节点（横排：排在章卡右边的一列，高 = NOTE_H）
    const noteCardEl = byClass(t5, 'nw-outline-note')[0];
    const chapCardEl = cardOf(t5, '第一章节点');
    const leftOf = (el) => Number(String(el.props.style.left).replace('px', ''));
    const heightOf = (el) => Number(String(el.props.style.height).replace('px', ''));
    check(
      'R269 §5.8 旁注排在章节点右侧那一列、比卡片矮（NOTE_H）',
      leftOf(noteCardEl) > leftOf(chapCardEl) && heightOf(noteCardEl) === NW.outlineLayout.NOTE_H
        && heightOf(chapCardEl) === NW.outlineLayout.NODE_H,
      'note.left=' + leftOf(noteCardEl) + ' chap.left=' + leftOf(chapCardEl) + ' note.h=' + heightOf(noteCardEl),
    );

    // 点旁注（单击）直接进入输入，不再弹内容栏
    noteCardEl.props.onClick({ stopPropagation: noop });
    t5 = await m5.rerender();
    const edit2 = within(byClass(t5, 'nw-outline-note')[0], 'nw-outline-note-edit')[0];
    check('R269 §5.8 单击旁注直接进入输入（带出原文）', !!edit2 && edit2.props.value === '这里埋一封信的伏笔' && byClass(t5, 'nw-omp-inspector').length === 0);

    // 输入法选词时的回车不算保存
    w = m5.db.calls.length;
    edit2.props.onChange({ target: { value: '这里埋一封信的伏笔，后面再收' } });
    t5 = await m5.rerender();
    within(byClass(t5, 'nw-outline-note')[0], 'nw-outline-note-edit')[0]
      .props.onKeyDown({ key: 'Enter', preventDefault: noop, nativeEvent: { isComposing: true } });
    t5 = await m5.rerender();
    check(
      'R269 §5.8 输入法选词的回车不触发保存',
      m5.db.calls.slice(w).every((c) => c.name !== 'updateOutline') && byClass(t5, 'nw-outline-note-edit').length === 1,
    );
    // 失焦保存
    within(byClass(t5, 'nw-outline-note')[0], 'nw-outline-note-edit')[0].props.onBlur();
    t5 = await m5.rerender();
    t5 = await m5.rerender();
    check(
      'R269 §5.8 失焦也保存',
      m5.db.calls.slice(w).some((c) => c.name === 'updateOutline' && c.args.patch.title === '这里埋一封信的伏笔，后面再收'),
    );

    // 顶栏「N 章」不把旁注算成章（B / C / E = 3 章）
    const statsEl = byClass(t5, 'nw-omp-stats')[0];
    const statsText = statsEl ? textOf(statsEl) : '';
    check('R269 §5.8 顶栏「N 章」不算旁注（3 章不是 4 章）', statsText.includes('3 章') && !statsText.includes('4 章'), statsText);

    // Esc 取消：正在打的字不写盘；原本是空旁注 → 直接丢弃
    w = m5.db.calls.length;
    const add2 = within(cardOf(t5, '第二章节点'), 'nw-outline-act').find((n) => n.props['data-act'] === 'add-note');
    await add2.props.onClick({ stopPropagation: noop });
    t5 = await m5.rerender();
    t5 = await m5.rerender();
    const blankNote = byClass(t5, 'nw-outline-note-edit')[0];
    blankNote.props.onChange({ target: { value: '打了一半不要了' } });
    t5 = await m5.rerender();
    const escInput = byClass(t5, 'nw-outline-note-edit')[0];
    escInput.props.onKeyDown({ key: 'Escape', preventDefault: noop, currentTarget: { blur: noop } });
    escInput.props.onBlur();
    t5 = await m5.rerender();
    t5 = await m5.rerender();
    check(
      'R269 §5.8 Esc 取消：不打字上盘，空旁注直接丢弃（不弹确认）',
      m5.db.calls.slice(w).every((c) => c.name !== 'updateOutline')
        && m5.db.calls.slice(w).some((c) => c.name === 'deleteOutline')
        && m5.confirms.length === 0,
      JSON.stringify(m5.db.calls.slice(w).map((c) => c.name)),
    );

    // 清空 = 删除：把已有旁注的文字删光 → 直接删掉
    const w3 = m5.db.calls.length;
    byClass(t5, 'nw-outline-note')[0].props.onClick({ stopPropagation: noop });
    t5 = await m5.rerender();
    within(byClass(t5, 'nw-outline-note')[0], 'nw-outline-note-edit')[0].props.onChange({ target: { value: '' } });
    t5 = await m5.rerender();
    within(byClass(t5, 'nw-outline-note')[0], 'nw-outline-note-edit')[0].props.onBlur();
    t5 = await m5.rerender();
    t5 = await m5.rerender();
    check(
      'R269 §5.8 清空文字 = 删掉这条旁注（deleteOutline，不弹确认）',
      m5.db.calls.slice(w3).some((c) => c.name === 'deleteOutline' && c.args.id === noteId)
        && m5.confirms.length === 0 && byClass(t5, 'nw-outline-note').length === 0,
      JSON.stringify(m5.db.calls.slice(w3).map((c) => c.name)),
    );

    // 悬停条上的「×」：编辑态不出现；退出输入后只有这一颗；一点就删
    const w4 = m5.db.calls.length;
    const add3 = within(cardOf(t5, '第一章节点'), 'nw-outline-act').find((n) => n.props['data-act'] === 'add-note');
    await add3.props.onClick({ stopPropagation: noop });
    t5 = await m5.rerender();
    t5 = await m5.rerender();
    check('R269 §5.8 正在输入时不显示「×」', within(byClass(t5, 'nw-outline-note')[0], 'nw-outline-act').length === 0);
    within(byClass(t5, 'nw-outline-note')[0], 'nw-outline-note-edit')[0].props.onChange({ target: { value: '又一条旁注' } });
    t5 = await m5.rerender();
    within(byClass(t5, 'nw-outline-note')[0], 'nw-outline-note-edit')[0].props.onBlur();
    t5 = await m5.rerender();
    t5 = await m5.rerender();
    const acts3 = within(byClass(t5, 'nw-outline-note')[0], 'nw-outline-act');
    const delNote2 = acts3.find((n) => n.props['data-act'] === 'delete-note');
    check('R269 §5.8 旁注悬停条只有一颗「×」', acts3.length === 1 && !!delNote2);
    if (delNote2) {
      await delNote2.props.onClick({ stopPropagation: noop });
      t5 = await m5.rerender();
      t5 = await m5.rerender();
      check(
        'R269 §5.8 点「×」删掉这条旁注（不弹确认）',
        m5.db.calls.slice(w4).some((c) => c.name === 'deleteOutline') && m5.confirms.length === 0,
      );
    }

    // 只看本章：章下面有旁注时，本章视图画「章 + 旁注」，不再退回单卡工作台
    const seedN = PAGE_SEED();
    seedN.outlines.push({
      id: 'NB', novelId: 'n1', parentId: 'B', chapterId: null, kind: 'note',
      title: '本章要点：灯要亮着', summary: '', order: 0, collapsed: false, createdAt: 9, updatedAt: 9,
    });
    const m6 = await mountPage(seedN, 'c1');
    const t6 = m6.tree;
    check(
      'R269 §5.8 只看本章：章 + 旁注一起画（章节点的子树不再只有自己）',
      byClass(t6, 'nw-outline-note').length === 1 && !!cardOf(t6, '第一章节点')
        && textOf(byClass(t6, 'nw-outline-note-text')[0]) === '本章要点：灯要亮着',
    );
    const subN = NW.outlineLayout.subtree(enrichOutlines(seedN.outlines, seedN.chapters), 'B').map((r) => String(r.id)).join(',');
    check('R269 §5.8 subtree(章) = 章 + 它的旁注', subN === 'B,NB', subN);

    // 本章工作台（章下还没旁注）：给一颗「加一条旁注」，建好直接进输入
    const m7 = await mountPage(PAGE_SEED(), 'c2');
    const addFromLeaf = findButton(m7.tree, '加一条旁注');
    check('R269 §5.8 本章工作台有「加一条旁注」', !!addFromLeaf);
    const w7 = m7.db.calls.length;
    await addFromLeaf.props.onClick();
    let t7 = await m7.rerender();
    t7 = await m7.rerender();
    t7 = await m7.rerender();
    const create7 = m7.db.calls.slice(w7).find((c) => c.name === 'createOutline');
    check(
      'R269 §5.8 工作台加旁注 → 挂在本章节点下、建好直接进入输入',
      !!create7 && create7.args.input.parentId === 'C' && create7.args.input.kind === 'note'
        && byClass(t7, 'nw-outline-note-edit').length === 1,
      JSON.stringify(create7),
    );
  }
}

await outlineTests();
await pageTests();
await journalTests();

console.log('\n结果: ' + passed + ' 通过, ' + failures.length + ' 失败');
if (failures.length) {
  console.log('失败项：\n  - ' + failures.join('\n  - '));
  process.exit(1);
}
console.log('ALL PASS');
