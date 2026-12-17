;(() => {
  'use strict';

  const EMPTY = [];
  const SEP = '\u0001';
  const INDENT_STEP = 14;
  const MAX_INDENT_DEPTH = 8;
  const SEARCH_DEBOUNCE_MS = 300;
  const SEARCH_RESULT_LIMIT = 240;
  const SNIPPET_RADIUS = 28;

  /** 所有可见文案都走 NW.t；字典缺项时中文 key 本身就是回退值。 */
  function tr(key) {
    const args = Array.prototype.slice.call(arguments, 1);
    if (typeof NW.t === 'function') return NW.t.apply(null, [key].concat(args));
    let out = String(key);
    for (let i = 0; i < args.length; i += 1) {
      out = out.replace(new RegExp('\\{' + i + '\\}', 'g'), String(args[i]));
    }
    return out;
  }

  function fmtDate(ms) {
    return typeof NW.fmtDate === 'function' ? NW.fmtDate(ms) : '';
  }

  function fmtWords(n) {
    if (typeof NW.fmtWords === 'function') return NW.fmtWords(n);
    return String(Number(n) || 0);
  }

  function sameId(a, b) {
    return a != null && b != null && String(a) === String(b);
  }

  /**
   * 搜索匹配（纯函数）：标题命中排前、正文命中排后。
   *
   * B37: 搜索框的 Enter 以前读的是防抖 300ms 后的 `term`，刚敲完就回车会跳到
   * 上一次的旧结果。抽成纯函数后，回车直接用 `rawQuery` 现算一遍。
   */
  function matchChapters(chapters, novels, query) {
    const q = String(query == null ? '' : query).trim();
    if (!q) return { lower: '', items: [], novelTitles: new Map() };
    const lower = q.toLowerCase();
    const titleHits = [];
    const contentHits = [];
    const novelTitles = new Map();
    const list = Array.isArray(chapters) ? chapters : EMPTY;
    const books = Array.isArray(novels) ? novels : EMPTY;
    for (let i = 0; i < books.length; i += 1) {
      if (books[i] && books[i].id != null) novelTitles.set(String(books[i].id), books[i].title || '');
    }
    for (let i = 0; i < list.length; i += 1) {
      if (titleHits.length + contentHits.length >= SEARCH_RESULT_LIMIT) break;
      const ch = list[i];
      if (!ch || ch.id == null) continue;
      const title = typeof ch.title === 'string' ? ch.title : '';
      if (title && title.toLowerCase().indexOf(lower) >= 0) {
        titleHits.push(ch);
        continue;
      }
      const content = typeof ch.content === 'string' ? ch.content : '';
      if (content && content.toLowerCase().indexOf(lower) >= 0) contentHits.push(ch);
    }
    return { lower, items: titleHits.concat(contentHits), novelTitles };
  }

  // ---------------------------------------------------------------- icons ---
  // R20: the private 16×16 copy of the icon table is gone. It was only ever a
  // fallback for a build without 42-icons.js (which the build order guarantees
  // never happens: 42- sorts before 50-), and keeping a second, older geometry
  // around is how the shelf ended up rendering thinner glyphs than the dock.
  // Everything goes through NW.icon now.
  function icon(name, size, weight) {
    if (typeof NW.icon === 'function') {
      // Do NOT pass a fixed weight: the shared module picks an optical stroke
      // per size, and pinning it made shelf glyphs look washed out next to the
      // same glyph in the dock.
      const opts = { size: size || 14 };
      if (Number(weight) > 0) opts.weight = Number(weight);
      return NW.icon(name, opts);
    }
    // Last-resort placeholder so a broken build still renders a box instead of
    // throwing inside the shelf.
    const px = size || 14;
    return h('span', {
      'aria-hidden': 'true',
      style: { display: 'block', width: px + 'px', height: px + 'px', flex: '0 0 auto' },
    });
  }

  // ------------------------------------------------------------ NW.ui glue --
  // 控件优先用 lead 的 NW.ui 原语；若 40-ui.js 尚未装载则退回朴素实现，
  // 保证本 part 单独构建也能渲染（正常运行路径始终是 NW.ui）。
  function uiImpl(name) {
    const ui = NW.ui;
    return ui && typeof ui[name] === 'function' ? ui[name] : null;
  }

  function makeBtn(cfg) {
    const c = cfg || {};
    const impl = uiImpl('btn');
    if (impl) return impl(c);
    return h(
      'button',
      {
        type: 'button',
        className: 'nw-shelf-btn-fallback' + (c.kind === 'primary' ? ' is-primary' : ''),
        title: c.title || undefined,
        'aria-label': c.title || undefined,
        disabled: !!c.disabled,
        onClick: c.onClick,
        style: c.style,
      },
      c.children,
    );
  }

  function makeIconBtn(label, title, onClick) {
    const impl = uiImpl('iconBtn');
    if (impl) return impl(label, title, onClick);
    return h(
      'button',
      { type: 'button', className: 'nw-shelf-iconbtn', title: title || undefined, 'aria-label': title || undefined, onClick },
      label,
    );
  }

  function makeInput(cfg) {
    const c = cfg || {};
    const impl = uiImpl('input');
    if (impl) return impl(c);
    return h('input', {
      className: 'nw-shelf-input',
      type: 'text',
      value: c.value == null ? '' : c.value,
      placeholder: c.placeholder,
      'aria-label': c['aria-label'],
      onChange: c.onChange,
      onKeyDown: c.onKeyDown,
      autoFocus: !!c.autoFocus,
    });
  }

  function makeEmpty(text) {
    const impl = uiImpl('empty');
    if (impl) return impl(text);
    return h('p', { className: 'nw-shelf-empty-text' }, text);
  }

  function toast(message) {
    const impl = uiImpl('toast');
    if (!impl) return;
    try {
      impl(message, 'info');
    } catch (err) {
      /* 提示失败不阻塞交互 */
    }
  }

  /** NW.ui.input 的 onChange 可能是事件也可能是字符串，统一取值。 */
  function readValue(ev) {
    if (typeof ev === 'string') return ev;
    if (ev && ev.target && typeof ev.target.value === 'string') return ev.target.value;
    return '';
  }

  function readDragSrc(ev, remembered) {
    if (remembered != null && remembered !== '') return remembered;
    try {
      const dt = ev && ev.dataTransfer;
      if (!dt) return null;
      return dt.getData('text/nw-chapter') || dt.getData('text/plain') || null;
    } catch (err) {
      return null;
    }
  }

  function bucketKey(novelId, parentId) {
    return String(novelId == null ? '' : novelId) + SEP + (parentId == null || parentId === '' ? '' : String(parentId));
  }

  function rectOf(el) {
    if (!el || typeof el.getBoundingClientRect !== 'function') return null;
    return el.getBoundingClientRect();
  }

  /** 上半部=插到之前，下半部=插到之后。 */
  function readSide(rect, clientY) {
    if (!rect) return true;
    return clientY < rect.top + rect.height / 2;
  }

  /** 把命中处高亮成 <mark>；未命中返回纯文本。 */
  function highlightText(text, lower) {
    const src = String(text == null ? '' : text);
    if (!lower) return src;
    const at = src.toLowerCase().indexOf(lower);
    if (at < 0) return src;
    return [
      src.slice(0, at),
      h('mark', { key: 'hit', className: 'nw-shelf-hit' }, src.slice(at, at + lower.length)),
      src.slice(at + lower.length),
    ];
  }

  /** 正文命中片段：命中词前后各取一小段，换行折叠为空格。 */
  function buildSnippet(text, lower) {
    const src = String(text == null ? '' : text);
    if (!src || !lower) return null;
    const at = src.toLowerCase().indexOf(lower);
    if (at < 0) return null;
    const start = Math.max(0, at - SNIPPET_RADIUS);
    const end = Math.min(src.length, at + lower.length + SNIPPET_RADIUS);
    const clean = (s) => s.replace(/[\r\n\t]+/g, ' ');
    return {
      prefix: (start > 0 ? '…' : '') + clean(src.slice(start, at)),
      hit: clean(src.slice(at, at + lower.length)),
      suffix: clean(src.slice(at + lower.length, end)) + (end < src.length ? '…' : ''),
    };
  }

  // ------------------------------------------------------ row detail (R109) --
  // 每章都在名字下方露出一行「首次编辑 · 最后编辑」和正文开头一两句。
  // 时间按侧栏宽度换精度：宽时 2026-11-08 21:04，窄时 11-08 21:04。
  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function fmtMoment(ms, full) {
    const n = Number(ms);
    if (!n || !Number.isFinite(n)) return '';
    const d = new Date(n);
    if (isNaN(d.getTime())) return '';
    const md = pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
    const hm = pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    if (full) return d.getFullYear() + '-' + md + ' ' + hm;
    // 跨年时保留年份，但缩成两位，给「月日 时:分」腾地方。
    if (d.getFullYear() !== new Date().getFullYear()) return String(d.getFullYear()).slice(-2) + '-' + md + ' ' + hm;
    return md + ' ' + hm;
  }

  const SENTENCE_END = '。！？!?…';
  const SENTENCE_CLOSERS = '”’"』」）)】》';

  /**
   * 取正文开头最多 maxSentences 句、最多 maxChars 字。
   * 只做文本，不碰 DOM：宽度变化时由调用方换 maxChars 重算。
   * 返回 {text, cut}，cut 表示后面还有没装下的内容（调用方补省略号）。
   */
  function firstSentences(text, maxChars, maxSentences) {
    const limitChars = Math.max(0, Number(maxChars) || 0);
    const limitSentences = Math.max(1, Number(maxSentences) || 1);
    let src = String(text == null ? '' : text).replace(/\r\n?/g, '\n');
    src = src.replace(/^[\s\u3000]+/, '');
    // 摘要最多一两句，没必要把整章正文都归一化一遍；只取开头一段，
    // 后面还有内容时依然让调用方补省略号。
    let more = false;
    if (src.length > 2400) {
      src = src.slice(0, 2400);
      more = true;
    }
    const flat = src.replace(/[\s\u3000]+/g, ' ');
    if (!flat.trim()) return { text: '', cut: false };

    let out = '';
    let sentences = 0;
    let i = 0;
    let cut = false;
    while (i < flat.length) {
      let j = i;
      while (j < flat.length) {
        const ch = flat.charAt(j);
        if (SENTENCE_END.indexOf(ch) >= 0) {
          j += 1;
          break;
        }
        // 英文句点只有在词尾（后接空格或结尾）才算句号，避开 3.14 / 文件名。
        if (ch === '.' && (j + 1 >= flat.length || flat.charAt(j + 1) === ' ')) {
          j += 1;
          break;
        }
        j += 1;
      }
      // 收尾的引号/括号仍属于这一句。
      while (j < flat.length && SENTENCE_CLOSERS.indexOf(flat.charAt(j)) >= 0) j += 1;
      const seg = flat.slice(i, j);
      if (seg) {
        const room = limitChars - out.length;
        if (seg.length > room) {
          if (room > 0) out += seg.slice(0, room);
          cut = true;
          break;
        }
        out += seg;
        sentences += 1;
      }
      i = j;
      let gap = false;
      while (i < flat.length && flat.charAt(i) === ' ') {
        i += 1;
        gap = true;
      }
      // 中文句间不留空格；英文句子之间补一个，否则会粘成 "world.Next"。
      if (gap && i < flat.length && /[A-Za-z0-9]/.test(flat.charAt(i)) && /[A-Za-z0-9.!?]$/.test(out)) {
        out += ' ';
      }
      if (sentences >= limitSentences) break;
      if (out.length >= limitChars) {
        cut = i < flat.length;
        break;
      }
    }
    if (i < flat.length) cut = true;
    return { text: out.replace(/\s+$/, ''), cut: cut || more };
  }

  // ------------------------------------------------------------ chapter row --
  // 行是 React.memo 组件：展开/折叠/拖拽都不会重渲无关行。
  // 操作按钮只在悬停或聚焦时挂载，2000 章时不会一次性生成上千个 SVG。
  const ShelfRow = React.memo(function ShelfRow(p) {
    const ch = p.ch;
    const api = p.api;
    const [hovered, setHovered] = React.useState(false);
    const title = p.titleText || ch.title || tr('未命名章节');
    const classes = ['nw-shelf-row'];
    if (p.active) classes.push('is-active');
    // 菜单打开期间即使鼠标移出也保持动作条可见，否则锚点按钮会被卸载。
    const showActions = hovered || !!p.menuOpen;
    const detail = p.detail || null;
    if (detail) classes.push('has-detail');
    return h(
      'div',
      {
        className: classes.join(' '),
        style: { paddingLeft: 6 + Math.min(p.depth, MAX_INDENT_DEPTH) * INDENT_STEP },
        role: 'treeitem',
        'aria-level': p.depth + 1,
        'data-id': String(ch.id),
        'aria-selected': p.active ? 'true' : undefined,
        'aria-expanded': p.hasKids ? (p.collapsed ? 'false' : 'true') : undefined,
        draggable: true,
        tabIndex: 0,
        title,
        onMouseEnter: () => setHovered(true),
        onMouseLeave: () => setHovered(false),
        onFocus: () => setHovered(true),
        onBlur: (ev) => {
          const next = ev.relatedTarget;
          if (next && ev.currentTarget && ev.currentTarget.contains(next)) return;
          setHovered(false);
        },
        onDragStart: (ev) => api.dragStart(ev, ch),
        onDragEnd: () => api.dragEnd(),
        onDragOver: (ev) => api.dragOver(ev, ch),
        onDrop: (ev) => api.drop(ev, ch),
        onClick: () => api.select(ch.id),
        onDoubleClick: () => api.rename(ch),
        onKeyDown: (ev) => api.keyDown(ev, ch, p.hasKids, p.collapsed),
      },
      // R109: 第一行仍是原来的整行内容；详情作为第二行挂在名字下方。
      // 动作条绝对定位在 .nw-shelf-row-main 内，所以行变高后仍贴第一行居中。
      h(
        'div',
        { className: 'nw-shelf-row-main' },
        p.hasKids
          ? h(
              'span',
              {
                className: 'nw-shelf-caret',
                'data-open': p.collapsed ? '0' : '1',
                role: 'button',
                tabIndex: -1,
                'aria-label': p.collapsed ? tr('展开') : tr('折叠'),
                onMouseDown: (ev) => ev.preventDefault(),
                onClick: (ev) => {
                  ev.stopPropagation();
                  api.toggle(ch.id);
                },
              },
              icon('caret'),
            )
          : h('span', { className: 'nw-shelf-caret is-empty', 'aria-hidden': 'true' }),
        // R77: 写作状态是一枚小圆点（草稿不画，省得整棵树都是灰点），
        // 有目标字数时把「已写/目标」并进右侧那行小字。
        String(ch.status || '')
          ? h('span', {
              className: 'nw-shelf-dot',
              'data-status': String(ch.status),
              'aria-label': ch.status === 'done' ? tr('已定稿') : tr('修改中'),
              title: ch.status === 'done' ? tr('已定稿') : tr('修改中'),
            })
          : null,
        h('span', { className: 'nw-shelf-row-title' }, title),
        !p.showWords
          ? null
          : Number(ch.targetWords) > 0
            ? h(
                'span',
                {
                  className: 'nw-shelf-row-meta',
                  'data-done': (Number(ch.wordCount) || 0) >= Number(ch.targetWords) ? '1' : '0',
                },
                fmtWords(ch.wordCount || 0) + '/' + fmtWords(ch.targetWords),
              )
            : h('span', { className: 'nw-shelf-row-meta' }, fmtWords(ch.wordCount || 0)),
        showActions
          ? h(
              'span',
              { className: 'nw-row-actions', onClick: (ev) => ev.stopPropagation() },
              // R129: 目录行的「读这一章」——不切编辑器的当前章，只是把阅读页
              // 开到这一章的那一页；退出阅读后光标仍在原来那一句上。
              // 行上仍然只放四枚按钮（原来是 新建子章节/重命名/删除/更多）：
              // 五枚时动作条会从行中间压到标题上，而「新建子章节」在「⋯」里
              // 一点就有，不该为它挤掉标题。
              makeIconBtn(icon('openbook'), tr('读这一章'), () => api.readChapter(ch)),
              makeIconBtn(icon('pencil'), tr('重命名'), () => api.rename(ch)),
              // 删除留在「⋯」里：它本来就在菜单里，行上少一枚按钮，标题就能多
              // 露出几个字（260px 宽的目录里这一段很值钱）。
              // R179: the «⋯» panel follows the pointer. Entering the 26px
              // anchor opens it; moving into the panel keeps it alive; leaving
              // both closes after a short grace period. Click still opens it for
              // touch/keyboard, where hover never fires.
              h(
                'span',
                {
                  className: 'nw-more-anchor',
                  onMouseEnter: (ev) => api.scheduleMenuOpen(ev.currentTarget, 'chapter', ch),
                  onMouseLeave: () => {
                    api.cancelMenuOpen();
                    api.scheduleMenuClose();
                  },
                  onBlur: (ev) => {
                    if (ev.currentTarget.contains(ev.relatedTarget)) return;
                    api.scheduleMenuClose();
                  },
                },
                makeIconBtn(icon('more', 15), tr('更多操作'), (ev) => {
                  // B36: onFocus 不再自动弹菜单（Tab 经过就展开太吵）；只有键盘
                  // 激活（Enter/Space 触发的 click detail 为 0）才把焦点送进菜单。
                  api.openMenu(ev, 'chapter', ch);
                }),
              ),
            )
          : null,
      ),
      detail
        ? h(
            'div',
            { className: 'nw-shelf-row-detail', 'data-wide': detail.wide ? '1' : '0' },
            h(
              'div',
              { className: 'nw-shelf-detail-times' },
              detail.first
                ? h(
                    'span',
                    { className: 'nw-shelf-detail-time', title: detail.firstTitle || undefined },
                    h('span', { className: 'nw-shelf-detail-label' }, detail.firstLabel),
                    detail.first,
                  )
                : null,
              detail.first && detail.last
                ? h('span', { className: 'nw-shelf-detail-sep', 'aria-hidden': 'true' }, '·')
                : null,
              detail.last
                ? h(
                    'span',
                    { className: 'nw-shelf-detail-time', title: detail.lastTitle || undefined },
                    h('span', { className: 'nw-shelf-detail-label' }, detail.lastLabel),
                    detail.last,
                  )
                : null,
            ),
            h(
              'div',
              { className: 'nw-shelf-detail-excerpt' + (detail.placeholder ? ' is-empty' : '') },
              detail.placeholder || detail.excerpt,
            ),
          )
        : null,
    );
  });

  // ---------------------------------------------------------------- Shelf ---
  // P2-11: 收起目录时 90-app 会把整列 Shelf 卸掉，搜索词、折叠分支和滚动位置
  // 都跟着组件一起消失，再打开就像第一次进。缓存在模块级对象里：只活在当前
  // 页面会话，不写盘，也不跨书串状态（id 变了自然不会命中）。
  const shelfUiCache = { rawQuery: '', term: '', collapsed: new Set(), scrollTop: 0 };
  NW.Shelf = function Shelf(props) {
    const P = props || {};
    const showWords = !(P.settings && P.settings.showWordCount === false);

    const [rawQuery, setRawQuery] = React.useState(() => shelfUiCache.rawQuery);
    const [term, setTerm] = React.useState(() => shelfUiCache.term);
    const [collapsedIds, setCollapsedIds] = React.useState(() => new Set(shelfUiCache.collapsed));
    // 行内「更多操作」菜单：{kind:'novel'|'chapter', id, entity, x, y} 或 null。
    const [menu, setMenu] = React.useState(null);
    // R177: low-frequency shelf actions live behind one «更多» menu per bar.
    const [toolMenu, setToolMenu] = React.useState(null);
    // R31 ④: the bookcase sheet. Closed by default — the sidebar is for the
    // book you are writing, not for browsing the library.
    const [libraryOpen, setLibraryOpen] = React.useState(false);

    const dragIdRef = React.useRef(null);
    const hintRef = React.useRef(null);
    const indicatorRef = React.useRef(null);
    const scrollRef = React.useRef(null);
    const shelfRef = React.useRef(null);
    // R110: 每章都显示详情后，摘要按「章节 → 已算好的对象」缓存。
    // 打字只会改当前章，其余行直接命中缓存，ShelfRow 的 memo 也不会被新对象打穿。
    const detailCacheRef = React.useRef(new Map());
    const menuRef = React.useRef(null);
    const toolMenuRef = React.useRef(null);
    // R179: row/book «⋯» menus open on hover/focus. The pointer has to cross a
    // small gap between the 26px anchor and the floating panel, so closing is
    // delayed; entering the menu cancels the pending close.
    const menuCloseTimerRef = React.useRef(null);
    // R183: hovering across a row should not fling menus open; a short opening
    // delay keeps the shelf quiet while the pointer travels to 重命名/删除.
    const menuOpenTimerRef = React.useRef(null);
    const sentTermRef = React.useRef('');
    const apiRef = React.useRef({});

    // R109: 选中章节的详情行按侧栏宽度换精度。ResizeObserver 只在宽度变化
    // ≥8px 时写入 state，拖拽调宽时不会每像素重渲整棵目录。
    const [detailWidth, setDetailWidth] = React.useState(0);
    React.useEffect(() => {
      const node = shelfRef.current;
      if (!node || typeof ResizeObserver !== 'function') return undefined;
      const measure = () => {
        const w = Math.round(node.clientWidth || 0);
        if (!w) return;
        setDetailWidth((prev) => (Math.abs(prev - w) >= 8 ? w : prev));
      };
      measure();
      const ro = new ResizeObserver(measure);
      ro.observe(node);
      return () => ro.disconnect();
    }, []);

    // ---------------------------------------------------- search (300ms) ----
    React.useEffect(() => {
      const timer = setTimeout(() => {
        setTerm(String(rawQuery == null ? '' : rawQuery).trim());
      }, SEARCH_DEBOUNCE_MS);
      return () => clearTimeout(timer);
    }, [rawQuery]);

    // P2-11: 把这三样留给下一次挂载。写回是同步的，不必等卸载。
    React.useEffect(() => {
      shelfUiCache.rawQuery = rawQuery;
    }, [rawQuery]);
    React.useEffect(() => {
      shelfUiCache.term = term;
    }, [term]);
    React.useEffect(() => {
      shelfUiCache.collapsed = new Set(collapsedIds);
    }, [collapsedIds]);
    React.useEffect(() => {
      const scroller = scrollRef.current;
      if (scroller && shelfUiCache.scrollTop) scroller.scrollTop = shelfUiCache.scrollTop;
    }, []);

    React.useEffect(
      () => () => {
        if (menuCloseTimerRef.current) {
          clearTimeout(menuCloseTimerRef.current);
          menuCloseTimerRef.current = null;
        }
        if (menuOpenTimerRef.current) {
          clearTimeout(menuOpenTimerRef.current);
          menuOpenTimerRef.current = null;
        }
      },
      [],
    );

    React.useEffect(() => {
      if (sentTermRef.current === term) return;
      sentTermRef.current = term;
      if (typeof P.onSearch === 'function') P.onSearch(term);
    }, [term, P.onSearch]);

    // ------------------------------------------------------- action menu ----
    // 「⋯」菜单打开期间在捕获阶段监听 Escape 与外部点击；菜单自身在
    // menuRef 内，点菜单项不会触发关闭（关闭由菜单项的 onClick 自己做）。
    React.useEffect(() => {
      if (!menu) return undefined;
      const onKeyDown = (ev) => {
        if (ev.key !== 'Escape' && ev.key !== 'Esc') return;
        ev.stopPropagation();
        const node = menuRef.current;
        // 捕获阶段的 Esc 会先于菜单自己的 onKeyDown 跑，所以焦点归还要在
        // 这里做；否则键盘用户按 Esc 后焦点掉回 <body>。
        const inside = !!(node && node.contains(document.activeElement));
        setMenu(null);
        if (inside) returnMenuFocus();
      };
      const onPointerDown = (ev) => {
        const node = menuRef.current;
        if (node && ev.target && node.contains(ev.target)) return;
        setMenu(null);
      };
      document.addEventListener('keydown', onKeyDown, true);
      document.addEventListener('mousedown', onPointerDown, true);
      return () => {
        document.removeEventListener('keydown', onKeyDown, true);
        document.removeEventListener('mousedown', onPointerDown, true);
      };
    }, [menu]);

    // R177: the «更多» popover closes on Escape or a click outside it.
    React.useEffect(() => {
      if (!toolMenu) return undefined;
      const onKeyDown = (ev) => {
        if (ev.key !== 'Escape' && ev.key !== 'Esc') return;
        ev.stopPropagation();
        const node = toolMenuRef.current;
        // P2-13: 键盘关菜单时焦点在菜单项上，卸掉后不能掉回 <body>。
        const inside = node && node.contains(document.activeElement);
        const wrap = node && node.parentElement;
        setToolMenu(null);
        if (inside && wrap) {
          const trigger = wrap.querySelector('button');
          if (trigger) {
            try {
              trigger.focus();
            } catch (err) {
              /* ignore */
            }
          }
        }
      };
      const onPointerDown = (ev) => {
        const node = toolMenuRef.current;
        if (node && ev.target && node.contains(ev.target)) return;
        // P2-13: 触发器自己也算「里面」，否则 mousedown 先关、click 又开，
        // 鼠标永远点不灭这扇菜单。
        if (ev.target && typeof ev.target.closest === 'function' && ev.target.closest('.nw-shelf-toolwrap')) return;
        setToolMenu(null);
      };
      document.addEventListener('keydown', onKeyDown, true);
      document.addEventListener('mousedown', onPointerDown, true);
      return () => {
        document.removeEventListener('keydown', onKeyDown, true);
        document.removeEventListener('mousedown', onPointerDown, true);
      };
    }, [toolMenu]);

    // 一次遍历构建 children map + 每部小说字数/章节数汇总；依赖 props.chapters 引用。
    const index = React.useMemo(() => {
      const list = Array.isArray(P.chapters) ? P.chapters : EMPTY;
      const byParent = new Map();
      const byId = new Map();
      const byNovel = new Map();
      const novelWords = new Map();
      const novelChapterCount = new Map();

      for (let i = 0; i < list.length; i += 1) {
        const ch = list[i];
        if (!ch || ch.id == null) continue;
        const nid = String(ch.novelId == null ? '' : ch.novelId);
        byId.set(ch.id, ch);
        let ofNovel = byNovel.get(nid);
        if (!ofNovel) {
          ofNovel = [];
          byNovel.set(nid, ofNovel);
        }
        ofNovel.push(ch);
        const key = bucketKey(nid, ch.parentId);
        let bucket = byParent.get(key);
        if (!bucket) {
          bucket = [];
          byParent.set(key, bucket);
        }
        bucket.push(ch);
        novelWords.set(nid, (novelWords.get(nid) || 0) + (Number(ch.wordCount) || 0));
        novelChapterCount.set(nid, (novelChapterCount.get(nid) || 0) + 1);
      }

      // 每个父级只排一次，总代价 O(n log n)，绝不逐行扫全表。
      const it = byParent.values();
      for (let step = it.next(); !step.done; step = it.next()) {
        step.value.sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));
      }

      // 每部小说从根可达的节点集合：只算一次（只依赖 chapters），与折叠状态无关。
      // 用于把 parentId 指向不存在节点的"孤儿"章节挑出来兜底显示。
      const reachable = new Map();
      const novelIt = byNovel.keys();
      for (let ns = novelIt.next(); !ns.done; ns = novelIt.next()) {
        const nid = ns.value;
        const seen = new Set();
        const queue = [null];
        while (queue.length > 0) {
          const parentId = queue.pop();
          const bucket = byParent.get(bucketKey(nid, parentId));
          if (!bucket) continue;
          for (let i = 0; i < bucket.length; i += 1) {
            const id = bucket[i].id;
            if (id == null) continue;
            const sk = String(id);
            if (seen.has(sk)) continue;
            seen.add(sk);
            queue.push(id);
          }
        }
        reachable.set(nid, seen);
      }

      return { byParent, byId, byNovel, reachable, novelWords, novelChapterCount };
    }, [P.chapters]);

    // 搜索：标题命中排前、正文命中排后，片段在渲染时截取。
    const search = React.useMemo(
      () => (term ? matchChapters(P.chapters, P.novels, term) : null),
      [P.chapters, P.novels, term],
    );

    const novels = Array.isArray(P.novels) ? P.novels : EMPTY;
    const activeNovelId = P.activeNovelId == null ? null : P.activeNovelId;
    const activeChapterId = P.activeChapterId;

    // 340px 以上放得下「首次编辑 2026-11-08 21:04」两段；再窄就缩成
    // 「首次 11-08 21:04」。摘要窄栏一句、宽栏两句，字数上限只防超长句，
    // 真正的换行/省略交给 -webkit-line-clamp；不按像素算字数，
    // 否则拖一次侧栏就会把整本书的摘要重算几十遍。
    const detailWide = detailWidth >= 340;
    const detailChars = detailWide ? 120 : 60;
    const detailSentences = detailWide ? 2 : 1;

    // ---------------------------------------------------- drag indicator ----
    const placeIndicator = (rect, before) => {
      const node = indicatorRef.current;
      const scroller = scrollRef.current;
      if (!node || !scroller || !rect) return;
      const cr = rectOf(scroller);
      if (!cr) return;
      const top = Math.round(rect.top - cr.top + scroller.scrollTop + (before ? 0 : rect.height) - 1);
      node.style.top = Math.max(0, top) + 'px';
      node.style.opacity = '1';
    };

    const hideIndicator = () => {
      hintRef.current = null;
      if (indicatorRef.current) indicatorRef.current.style.opacity = '0';
    };

    // ---------------------------------------------------- move helpers ------
    const isUnder = (nodeId, ancestorId) => {
      let cur = nodeId;
      let guard = 0;
      while (cur != null && guard < 20000) {
        if (String(cur) === String(ancestorId)) return true;
        const node = index.byId.get(cur);
        if (!node) return false;
        cur = node.parentId == null ? null : node.parentId;
        guard += 1;
      }
      return false;
    };

    /** index 语义：从源父级摘除之后，在目标父级中的插入下标。 */
    const applyMove = (srcId, target, before) => {
      if (srcId == null || !target || sameId(srcId, target.id)) return;
      const targetParent = target.parentId == null ? null : target.parentId;
      // 拖进自身子树会成环，直接丢弃。
      if (targetParent != null && isUnder(targetParent, srcId)) return;
      const novelId = target.novelId == null ? activeNovelId : target.novelId;
      const siblings = index.byParent.get(bucketKey(novelId, targetParent)) || EMPTY;
      const at = siblings.findIndex((x) => sameId(x.id, target.id));
      let pos = at < 0 ? siblings.length : before ? at : at + 1;
      const srcAt = siblings.findIndex((x) => sameId(x.id, srcId));
      if (srcAt >= 0 && srcAt < pos) pos -= 1;
      if (typeof P.onMove === 'function') P.onMove(srcId, targetParent, Math.max(0, pos));
    };

    const appendToRoot = (srcId) => {
      if (srcId == null || activeNovelId == null) return;
      const roots = index.byParent.get(bucketKey(activeNovelId, null)) || EMPTY;
      let pos = roots.length;
      const srcAt = roots.findIndex((x) => sameId(x.id, srcId));
      if (srcAt >= 0) pos -= 1;
      if (typeof P.onMove === 'function') P.onMove(srcId, null, Math.max(0, pos));
    };

    // ------------------------------------------- stable row api (memo) -----
    // 同一个对象引用 + 每次 render 就地更新方法，memo 行既能跳过重渲又能拿到最新 props。
    const api = apiRef.current;
    api.select = (id) => {
      if (typeof P.onSelectChapter === 'function') P.onSelectChapter(id);
    };
    api.toggle = (id) => {
      setCollapsedIds((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
    };
    api.createChild = (id) => {
      if (typeof P.onCreateChapter === 'function') P.onCreateChapter(id);
    };
    api.readChapter = (ch) => {
      if (!ch || ch.id == null) return;
      if (typeof P.onReadChapter === 'function') P.onReadChapter(ch.id);
    };
    api.rename = (ch) => {
      if (typeof P.onRename === 'function') P.onRename('chapter', ch.id, ch.title || '');
    };
    api.remove = (ch) => {
      if (typeof P.onDelete === 'function') P.onDelete('chapter', ch.id);
    };
    // 菜单锚点用触发按钮的矩形定位：菜单贴着「⋯」按钮右缘下方弹出。
    // 菜单是侧栏内的绝对定位元素（.nw-shelf 的 overflow:hidden 会裁切），
    // 所以坐标要换算成侧栏内坐标，并按侧栏尺寸夹取；下方放不下时向上翻。
    /**
     * R210: 菜单里的方向键步进。
     *
     * 菜单是 `role="menu"`，读屏器会宣称可以用方向键走——可它之前只是几颗
     * 按钮堆在绝对定位的盒子里，键盘只能靠 Tab 一个个摸，摸到最后一个也出
     * 不去（菜单靠 mouseleave 收起，键盘根本没有 leave）。这个函数就是上下
     * 循环的步进：`at` 为 -1（焦点还在触发按钮上）时，↓ 落第一项、↑ 落末项。
     */
    function menuStep(at, dir, count) {
      if (!count) return -1;
      if (at < 0) return dir > 0 ? 0 : count - 1;
      return (at + dir + count) % count;
    }

    const menuAnchorRef = React.useRef(null);
    const menuWasOpenRef = React.useRef(false);
    // P2-13: 键盘激活「更多操作」时，菜单展开后要把焦点送进第一项。
    const toolMenuKeyRef = React.useRef(false);

    /** R210: 把焦点还给打开菜单的那个「⋯」。 */
    const returnMenuFocus = () => {
      const at = menuAnchorRef.current;
      menuAnchorRef.current = null;
      if (at && at.isConnected && typeof at.focus === 'function') {
        try {
          at.focus();
        } catch (err) {
          /* 触发按钮可能已经随列表重排卸掉了 */
        }
      }
    };

    /**
     * R210: 两类浮层（章节菜单、侧栏「更多」）共用的键盘规则：
     * ↑/↓ 上下循环、Home/End 跳到首尾、Esc 收起、Tab 收起后继续往下走。
     */
    const menuKeyNav = (ev, node, close) => {
      const items = node ? Array.prototype.slice.call(node.querySelectorAll('[role="menuitem"]')) : [];
      if (!items.length) return;
      const at = items.indexOf(document.activeElement);
      const focusAt = (i) => {
        if (i < 0 || i >= items.length) return;
        try {
          items[i].focus();
        } catch (err) {
          /* ignore */
        }
      };
      const key = ev.key;
      if (key === 'ArrowDown' || key === 'ArrowUp') {
        ev.preventDefault();
        focusAt(menuStep(at, key === 'ArrowDown' ? 1 : -1, items.length));
        return;
      }
      if (key === 'Home' || key === 'End') {
        ev.preventDefault();
        focusAt(key === 'Home' ? 0 : items.length - 1);
        return;
      }
      if (key === 'Escape' || key === 'Esc') {
        ev.preventDefault();
        ev.stopPropagation();
        close();
        return;
      }
      if (key === 'Tab') {
        // 菜单不是 Tab 的落脚点：先收起，让这次 Tab 落到后面的控件上。
        close();
      }
    };

    const onMenuKeyDown = (ev) => {
      if (!menu) return;
      menuKeyNav(ev, menuRef.current, () => {
        api.closeMenu();
        returnMenuFocus();
      });
    };

    const onToolMenuKeyDown = (ev) => {
      menuKeyNav(ev, toolMenuRef.current, () => setToolMenu(null));
    };

    /** P2-13: 再点一次收起（以前只会 setToolMenu(where)，关不掉）；键盘激活时
     *  菜单展开后把焦点送到第一项，否则方向键落在「⋯」按钮上什么也不做。 */
    const toggleToolMenu = (where) => (ev) => {
      if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation();
      toolMenuKeyRef.current = !!(ev && ev.detail === 0);
      setToolMenu((cur) => (cur === where ? null : where));
    };

    React.useEffect(() => {
      if (!toolMenu || !toolMenuKeyRef.current) return;
      toolMenuKeyRef.current = false;
      const node = toolMenuRef.current;
      const first = node && node.querySelector('[role="menuitem"]');
      if (!first) return;
      try {
        first.focus();
      } catch (err) {
        /* 菜单可能已经卸掉 */
      }
    }, [toolMenu]);

    React.useEffect(() => {
      if (!menu) {
        menuWasOpenRef.current = false;
        return;
      }
      const opened = !menuWasOpenRef.current;
      menuWasOpenRef.current = true;
      // 只有键盘打开的菜单才搬焦点：鼠标悬停弹出的菜单去抢焦点，会让正在
      // 写字的人莫名其妙地丢掉光标。
      if (!opened || !menu.fromKey) return;
      const node = menuRef.current;
      const first = node && node.querySelector('[role="menuitem"]');
      if (first) {
        try {
          first.focus();
        } catch (err) {
          /* ignore */
        }
      }
    }, [menu]);

    const openMenuAt = (anchor, kind, entity, fromKey) => {
      if (!entity || entity.id == null) return;
      const hostRect = rectOf(shelfRef.current);
      const rect = anchor ? rectOf(anchor) : null;
      const menuW = 184;
      // B35: 高度以前写死 136px，可章节菜单最多会渲染 6 项（读这一章 / 新建子章节 /
      // 导出 / 重命名 / 章节信息 / 删除），实际约 236px，翻上去时被裁掉半截。
      // 菜单行高 36 + 间隔 2，加上 4px 内边距与 2px 边框 —— 按真实项数算。
      const childCount =
        kind === 'chapter'
          ? (index.byParent.get(bucketKey(entity.novelId, entity.id)) || EMPTY).length
          : 0;
      const itemCount = kind === 'chapter' ? (childCount > 0 ? 6 : 5) : 4;
      const menuH = 8 + 38 * itemCount;
      let x = 8;
      let y = 8;
      if (rect && hostRect) {
        x = Math.round(rect.right - hostRect.left);
        y = Math.round(rect.bottom - hostRect.top + 4);
        const maxX = Math.max(8, Math.round(hostRect.width) - menuW - 8);
        const maxY = Math.round(hostRect.height);
        if (maxY > 0 && y + menuH > maxY) {
          const flipped = Math.round(rect.top - hostRect.top) - menuH - 4;
          y = flipped >= 8 ? flipped : Math.max(8, maxY - menuH - 8);
        }
        x = Math.max(8, Math.min(x, maxX));
        if (maxY > 0) y = Math.max(8, Math.min(y, Math.max(8, maxY - menuH - 8)));
      }
      cancelMenuOpen();
      cancelMenuClose();
      menuAnchorRef.current = anchor || null;
      setMenu({ kind, id: entity.id, entity, x, y, fromKey: !!fromKey });
    };
    const cancelMenuOpen = () => {
      if (menuOpenTimerRef.current) {
        clearTimeout(menuOpenTimerRef.current);
        menuOpenTimerRef.current = null;
      }
    };
    const cancelMenuClose = () => {
      if (menuCloseTimerRef.current) {
        clearTimeout(menuCloseTimerRef.current);
        menuCloseTimerRef.current = null;
      }
    };
    const scheduleMenuOpen = (anchor, kind, entity) => {
      cancelMenuOpen();
      cancelMenuClose();
      menuOpenTimerRef.current = setTimeout(() => {
        menuOpenTimerRef.current = null;
        openMenuAt(anchor, kind, entity);
      }, 120);
    };
    const scheduleMenuClose = () => {
      cancelMenuClose();
      // Long enough to cross the gap between the 26px anchor and the floating
      // panel even at a slow pointer speed; short enough to feel like it closes.
      menuCloseTimerRef.current = setTimeout(() => {
        menuCloseTimerRef.current = null;
        setMenu(null);
      }, 260);
    };
    api.openMenuAt = openMenuAt;
    api.openMenu = (ev, kind, entity) => {
      if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation();
      // detail === 0 是键盘点出来的（Enter / 空格），只有这种开局才搬焦点。
      openMenuAt(ev && ev.currentTarget, kind, entity, !!(ev && ev.detail === 0));
    };
    api.cancelMenuClose = cancelMenuClose;
    api.cancelMenuOpen = cancelMenuOpen;
    api.scheduleMenuOpen = scheduleMenuOpen;
    api.scheduleMenuClose = scheduleMenuClose;
    api.closeMenu = () => {
      cancelMenuOpen();
      cancelMenuClose();
      setMenu(null);
    };
    api.dragStart = (ev, ch) => {
      dragIdRef.current = ch.id;
      try {
        if (ev.dataTransfer) {
          ev.dataTransfer.effectAllowed = 'move';
          ev.dataTransfer.setData('text/nw-chapter', String(ch.id));
          ev.dataTransfer.setData('text/plain', String(ch.id));
        }
      } catch (err) {
        /* 某些实现禁止写 dataTransfer，dragIdRef 仍然是可靠来源 */
      }
      hideIndicator();
    };
    api.dragEnd = () => {
      dragIdRef.current = null;
      hideIndicator();
    };
    api.dragOver = (ev, ch) => {
      if (dragIdRef.current == null || sameId(dragIdRef.current, ch.id)) return;
      ev.preventDefault();
      ev.stopPropagation();
      try {
        if (ev.dataTransfer) ev.dataTransfer.dropEffect = 'move';
      } catch (err) {
        /* 忽略 */
      }
      const rect = rectOf(ev.currentTarget);
      const before = readSide(rect, ev.clientY);
      hintRef.current = { id: ch.id, before };
      placeIndicator(rect, before);
    };
    api.drop = (ev, ch) => {
      const srcId = readDragSrc(ev, dragIdRef.current);
      if (srcId == null) return;
      ev.preventDefault();
      ev.stopPropagation();
      const rect = rectOf(ev.currentTarget);
      const hint = hintRef.current;
      const before = hint && sameId(hint.id, ch.id) ? hint.before : readSide(rect, ev.clientY);
      dragIdRef.current = null;
      hideIndicator();
      applyMove(srcId, ch, before);
    };
    // R22: the tree was reachable by Tab only — you could not walk it with the
    // arrow keys, and Delete/F2 did nothing. Keyboard users had to mouse-click
    // every chapter. This walks the *visible* rows (collapsed branches excluded)
    // by DOM order, which matches what the eye sees.
    api.focusRow = (ch, mode) => {
      const host = shelfRef.current;
      if (!host || !ch) return false;
      const rows = Array.prototype.slice.call(host.querySelectorAll('[role="treeitem"]'));
      if (rows.length === 0) return false;
      let at = -1;
      for (let i = 0; i < rows.length; i += 1) {
        if (rows[i].getAttribute('data-id') === String(ch.id)) {
          at = i;
          break;
        }
      }
      if (at < 0) return false;
      let target = -1;
      if (mode === 'next') target = Math.min(at + 1, rows.length - 1);
      else if (mode === 'prev') target = Math.max(at - 1, 0);
      else if (mode === 'first') target = 0;
      else if (mode === 'last') target = rows.length - 1;
      if (target < 0 || target === at) return false;
      rows[target].focus();
      return true;
    };
    api.keyDown = (ev, ch, hasKids, collapsed) => {
      // R99: the row hosts its own rename/delete/more buttons. Their keydowns
      // bubble here, and Enter/Space used to select the chapter *instead of*
      // pressing the focused button. Only the row itself owns these shortcuts.
      if (ev.target && ev.target !== ev.currentTarget) return;
      if (ev.key === 'Enter' || ev.key === ' ') {
        ev.preventDefault();
        api.select(ch.id);
        return;
      }
      if (ev.key === 'F2') {
        ev.preventDefault();
        api.rename(ch);
        return;
      }
      if (ev.key === 'Delete' || ev.key === 'Backspace') {
        ev.preventDefault();
        api.remove(ch);
        return;
      }
      if (ev.key === 'ArrowDown' && api.focusRow(ch, 'next')) {
        ev.preventDefault();
        return;
      }
      if (ev.key === 'ArrowUp' && api.focusRow(ch, 'prev')) {
        ev.preventDefault();
        return;
      }
      if (ev.key === 'Home' && api.focusRow(ch, 'first')) {
        ev.preventDefault();
        return;
      }
      if (ev.key === 'End' && api.focusRow(ch, 'last')) {
        ev.preventDefault();
        return;
      }
      if (!hasKids) return;
      if (ev.key === 'ArrowRight' && collapsed) {
        ev.preventDefault();
        api.toggle(ch.id);
      } else if (ev.key === 'ArrowLeft' && !collapsed) {
        ev.preventDefault();
        api.toggle(ch.id);
      }
    };

    // ------------------------------------------------------ row detail -----
    // R110: 每章都显示首末时间与开头两句。摘要只算一次：缓存键带上会影响
    // 结果的宽度档与正文/时间戳，其余行复用同一个对象，ShelfRow.memo 不失效。
    const makeDetail = (ch) => {
      const cache = detailCacheRef.current;
      const cacheKey = String(ch.id);
      const cached = cache.get(cacheKey);
      if (
        cached &&
        cached.chars === detailChars &&
        cached.wide === detailWide &&
        cached.content === ch.content &&
        cached.locked === !!ch.locked &&
        cached.updatedAt === ch.updatedAt &&
        cached.firstEditAt === ch.firstEditAt &&
        cached.createdAt === ch.createdAt
      ) {
        return cached.value;
      }
      const hasFirst = Number(ch.firstEditAt) > 0;
      // R112: 旧章没有记过首次编辑时间，按用户要求显示今年 1 月 1 日；
      // 不再拿 createdAt 顶替，否则「首次」和「最后」很容易显示成同一分钟。
      const firstAt = hasFirst
        ? Number(ch.firstEditAt)
        : new Date(new Date().getFullYear(), 0, 1).getTime();
      const lastAt = Number(ch.updatedAt) || 0;
      const first = fmtMoment(firstAt, detailWide);
      const last = fmtMoment(lastAt, detailWide);
      let excerpt = '';
      let placeholder = '';
      if (ch.locked) {
        placeholder = tr('正文已加密，解锁后显示');
      } else if (!String(ch.content == null ? '' : ch.content).replace(/\s+/g, '')) {
        placeholder = tr('还没有正文');
      } else {
        const got = firstSentences(ch.content, detailChars, detailSentences);
        excerpt = got.text + (got.cut ? '…' : '');
      }
      const value = {
        wide: detailWide,
        // R62: when both moments resolve to the same string (a chapter started
        // and saved in the same minute, or an old chapter whose 首次 falls back
        // to Jan 1 while 最后 is Jan 1 too) the row printed 「首次 12-10 22:40 ·
        // 最后 12-10 22:40」 — the same fact twice. Keep one.
        first: first && last && first === last ? '' : first,
        last: last,
        firstLabel: tr(detailWide ? '首次编辑' : '首次'),
        lastLabel: tr(detailWide ? '最后编辑' : '最后'),
        firstTitle: first
          ? hasFirst
            ? tr('第一次编辑：{0}', fmtMoment(firstAt, true))
            : tr('首次编辑时间未记录，按今年年初显示')
          : '',
        lastTitle: last ? tr('最后一次编辑：{0}', fmtMoment(lastAt, true)) : '',
        excerpt: excerpt,
        placeholder: placeholder,
      };
      cache.set(cacheKey, {
        chars: detailChars,
        wide: detailWide,
        content: ch.content,
        locked: !!ch.locked,
        updatedAt: ch.updatedAt,
        firstEditAt: ch.firstEditAt,
        createdAt: ch.createdAt,
        value: value,
      });
      return value;
    };

    // -------------------------------------------------------- tree rows ----
    const buildTreeRows = (novelId) => {
      const out = [];
      const seen = new Set();
      // R182: a newly created book's first chapter is named after the book.
      // Once a second chapter exists the row no longer has the single-book
      // 「正文」 override, which made the first chapter look like a duplicate of
      // the book title. Apply the same override in the full tree as well.
      const novelTitle =
        (novels.find((n) => n && sameId(n.id, novelId)) || {}).title || '';
      const walk = (parentId, depth) => {
        const bucket = index.byParent.get(bucketKey(novelId, parentId));
        if (!bucket) return;
        for (let i = 0; i < bucket.length; i += 1) {
          const ch = bucket[i];
          if (ch.id == null || seen.has(String(ch.id))) continue;
          seen.add(String(ch.id));
          const kids = index.byParent.get(bucketKey(novelId, ch.id));
          const hasKids = !!(kids && kids.length > 0);
          const collapsed = collapsedIds.has(ch.id);
          const isActive = sameId(activeChapterId, ch.id);
          out.push(
            h(ShelfRow, {
              key: String(ch.id),
              ch,
              depth,
              hasKids,
              collapsed,
              active: isActive,
              detail: makeDetail(ch),
              titleText: novelTitle && ch.title === novelTitle ? tr('正文') : null,
              menuOpen: !!(menu && menu.kind === 'chapter' && sameId(menu.id, ch.id)),
              showWords,
              api,
            }),
          );
          if (hasKids && !collapsed) walk(ch.id, depth + 1);
        }
      };
      walk(null, 0);

      // 兜底：parentId 指向不存在节点的章节（数据损坏 / 同步冲突）若不可达，
      // 挂到根级末尾显示，避免它们从目录里彻底消失且无法被删除。
      // 注意判断必须用 index.reachable（只依赖 chapters），不能用上面的 seen ——
      // seen 受折叠状态影响，折叠一个卷会把它的子章误判成孤儿并重新挂回根级。
      const novelKey = String(novelId == null ? '' : novelId);
      const ofNovel = index.byNovel.get(novelKey) || EMPTY;
      const reachableSet = index.reachable.get(novelKey);
      let stray = null;
      for (let i = 0; i < ofNovel.length; i += 1) {
        const ch = ofNovel[i];
        if (!ch || ch.id == null) continue;
        if (reachableSet && reachableSet.has(String(ch.id))) continue;
        if (seen.has(String(ch.id))) continue;
        if (stray == null) stray = [];
        stray.push(ch);
      }
      if (stray) {
        stray.sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));
        for (let i = 0; i < stray.length; i += 1) {
          const ch = stray[i];
          if (seen.has(String(ch.id))) continue;
          seen.add(String(ch.id));
          const isActive = sameId(activeChapterId, ch.id);
          out.push(
            h(ShelfRow, {
              key: String(ch.id),
              ch,
              depth: 0,
              hasKids: false,
              collapsed: false,
              active: isActive,
              detail: makeDetail(ch),
              menuOpen: !!(menu && menu.kind === 'chapter' && sameId(menu.id, ch.id)),
              showWords,
              api,
            }),
          );
        }
      }
      return out;
    };

    // -------------------------------------------------------- fragments ----
    const searchInput = makeInput({
      value: rawQuery,
      onChange: (ev) => setRawQuery(readValue(ev)),
      placeholder: tr('搜索章节…'),
      'aria-label': tr('搜索章节…'),
      onKeyDown: (ev) => {
        // Enter also commits an IME candidate: without this, picking a Chinese
        // word opened the first search hit and switched books under the user.
        if (ev.isComposing || ev.keyCode === 229) return;
        // R22: the results list is keyboard-navigable once you are in it, but
        // there was no way to get there from the box. Enter jumps to the first
        // hit, and Escape clears the filter without leaving the tree.
        if (ev.key === 'Escape' && String(rawQuery || '').length > 0) {
          ev.preventDefault();
          setRawQuery('');
          setTerm('');
          return;
        }
        if (ev.key !== 'Enter') return;
        // B37: `term` 是防抖 300ms 后的值。刚敲完就回车，命中的是上一次查询的
        // 旧结果（甚至把用户带到无关章节）。回车按输入框里的原文现算。
        const typed = String(rawQuery == null ? '' : rawQuery).trim();
        const hits = typed ? matchChapters(P.chapters, P.novels, typed).items : [];
        if (hits.length === 0) return;
        ev.preventDefault();
        openChapter(hits[0]);
      },
    });

    const openChapter = (ch) => {
      if (ch.novelId != null && !sameId(ch.novelId, activeNovelId) && typeof P.onSelectNovel === 'function') {
        P.onSelectNovel(ch.novelId);
      }
      if (typeof P.onSelectChapter === 'function') P.onSelectChapter(ch.id);
      // 从搜索结果跳转后回到目录树，否则用户会一直停在结果视图里看不到上下文。
      setRawQuery('');
      setTerm('');
    };

    // R178: the book card only showed the novel row's updatedAt, which says
    // when the book row last changed — not when the book was first and last
    // written. Derive both from the chapters when they are available.
    const novelTimes = (n) => {
      const nid = String(n.id);
      let firstAt = 0;
      let lastAt = Number(n.updatedAt) || 0;
      const rows = index.byNovel.get(nid) || EMPTY;
      for (let i = 0; i < rows.length; i += 1) {
        const ch = rows[i];
        if (!ch) continue;
        const created = Number(ch.createdAt) || 0;
        const t = Number(ch.firstEditAt) || created;
        if (t && (!firstAt || t < firstAt)) firstAt = t;
        const u = Number(ch.updatedAt) || 0;
        if (u > lastAt) lastAt = u;
      }
      if (!firstAt) firstAt = Number(n.createdAt) || 0;
      return { firstAt: firstAt, lastAt: lastAt };
    };

    const novelCard = (n) => {
      const nid = String(n.id);
      const isActive = sameId(activeNovelId, n.id);
      const meta = [];
      const times = novelTimes(n);
      if (times.firstAt) meta.push(tr('首次 {0}', fmtMoment(times.firstAt, false)));
      if (times.lastAt) meta.push(tr('最后 {0}', fmtMoment(times.lastAt, false)));
      if (showWords && index.novelWords.has(nid)) meta.push(fmtWords(index.novelWords.get(nid)) + ' ' + tr('字'));
      const count = index.novelChapterCount.get(nid);
      if (count != null && count !== 1) meta.push(tr('{0} 章', count));
      // R190: 点书 = 接着写。阅读页从「读一遍」或章节菜单进，书架不再把作者
      // 推进阅读器——用户说「从书架里点击书籍时不要进入阅读页」。
      const open = () => {
        if (typeof P.onSelectNovel === 'function') P.onSelectNovel(n.id);
        else if (typeof P.onReadBook === 'function') P.onReadBook(n.id);
      };
      return h(
        'div',
        {
          key: 'novel-' + nid,
          className: 'nw-shelf-novel' + (isActive ? ' is-active' : ''),
          'data-menu-open':
            menu && menu.kind === 'novel' && sameId(menu.id, n.id) ? '1' : '0',
          // P2-3: 这张卡里有 + / 重命名 / 删除 / ⋯ 四个真按钮，容器再声明
          // role="button" 会被读屏压平成一个按钮，还带一个假的 aria-pressed。
          // 改成带名字的可聚焦分组：回车/空格仍能打开，内部按钮语义保留。
          role: 'group',
          tabIndex: 0,
          'aria-current': isActive ? 'true' : undefined,
          'aria-label': n.title || tr('无标题'),
          title: n.title || tr('无标题'),
          onClick: open,
          onKeyDown: (ev) => {
            // R99: ignore Enter/Space bubbling up from the rename/delete/more
            // buttons inside this card — they must press themselves, not open
            // the novel.
            if (ev.target && ev.target !== ev.currentTarget) return;
            if (ev.key !== 'Enter' && ev.key !== ' ') return;
            ev.preventDefault();
            open();
          },
        },
        h('span', { className: 'nw-shelf-cover', 'aria-hidden': 'true' }),
        h('div', { className: 'nw-shelf-novel-title' }, n.title || tr('无标题')),
        meta.length > 0
          ? h('div', { className: 'nw-shelf-novel-meta' }, meta.map((m, i) => h('span', { key: i }, m)))
          : null,
        h(
          'div',
          { className: 'nw-row-actions', onClick: (ev) => ev.stopPropagation() },
          // R182: 新建章节 belongs to the book, not to a chapter's nested
          // menu. Keep the + outside the «⋯» so adding the next chapter is one
          // click from the book card; 「新建子章节」 has been removed.
          makeIconBtn(icon('plus'), tr('新建章节'), () => {
            if (typeof P.onCreateChapterForNovel === 'function') {
              P.onCreateChapterForNovel(n.id);
            } else if (typeof P.onCreateChapter === 'function') {
              P.onCreateChapter(null);
            }
          }),
          makeIconBtn(icon('pencil'), tr('重命名'), () => {
            if (typeof P.onRename === 'function') P.onRename('novel', n.id, n.title || '');
          }),
          makeIconBtn(icon('trash'), tr('删除'), () => {
            if (typeof P.onDelete === 'function') P.onDelete('novel', n.id);
          }),
          h(
            'span',
            {
              className: 'nw-more-anchor',
              onMouseEnter: (ev) => api.scheduleMenuOpen(ev.currentTarget, 'novel', n),
              onMouseLeave: () => {
                api.cancelMenuOpen();
                api.scheduleMenuClose();
              },
              onBlur: (ev) => {
                if (ev.currentTarget.contains(ev.relatedTarget)) return;
                api.scheduleMenuClose();
              },
            },
            makeIconBtn(icon('more', 15), tr('更多操作'), (ev) => {
              // B36: 同上，键盘激活才把焦点送进菜单。
              api.openMenu(ev, 'novel', n);
            }),
          ),
        ),
      );
    };

    const treeHead = (n, count, wordTotal) => {
      const bits = [tr('章节')];
      if (count != null) bits.push(tr('{0} 章', count));
      if (showWords && wordTotal != null) bits.push(fmtWords(wordTotal) + ' ' + tr('字'));
      return h('div', { key: 'treehead-' + String(n.id), className: 'nw-shelf-treehead' }, bits.join(' · '));
    };

    const rootDropEnd = (n) =>
      h('div', {
        key: 'dropend-' + String(n.id),
        className: 'nw-shelf-dropend',
        'aria-hidden': 'true',
        onDragOver: (ev) => {
          if (dragIdRef.current == null) return;
          ev.preventDefault();
          ev.stopPropagation();
          try {
            if (ev.dataTransfer) ev.dataTransfer.dropEffect = 'move';
          } catch (err) {
            /* 忽略 */
          }
          const rect = rectOf(ev.currentTarget);
          hintRef.current = { id: null, before: false };
          placeIndicator(rect, true);
        },
        onDrop: (ev) => {
          const srcId = readDragSrc(ev, dragIdRef.current);
          if (srcId == null) return;
          ev.preventDefault();
          ev.stopPropagation();
          dragIdRef.current = null;
          hideIndicator();
          appendToRoot(srcId);
        },
      });

    // ------------------------------------------------------------- body ----
    let body;

    if (novels.length === 0) {
      body = h(
        'div',
        { key: 'empty-shelf', className: 'nw-shelf-empty' },
        makeEmpty(tr('还没有小说')),
        makeBtn({
          kind: 'primary',
          title: tr('新建小说'),
          onClick: () => {
            if (typeof P.onCreateNovel === 'function') P.onCreateNovel();
          },
          children: tr('新建小说'),
        }),
      );
    } else if (search) {
      if (search.items.length === 0) {
        body = h(
          'div',
          { key: 'empty-search', className: 'nw-shelf-empty' },
          makeEmpty(tr('没有匹配的章节')),
        );
      } else {
        body = h(
          'div',
          { key: 'searchlist', className: 'nw-shelf-results', role: 'list', 'aria-label': tr('搜索结果') },
          search.items.map((ch) => {
            const snippet = buildSnippet(ch.content, search.lower);
            const novelName = search.novelTitles.get(String(ch.novelId == null ? '' : ch.novelId));
            return h(
              'div',
              {
                key: 'hit-' + String(ch.id),
                className: 'nw-shelf-result',
                role: 'listitem',
                tabIndex: 0,
                title: ch.title || tr('未命名章节'),
                onClick: () => openChapter(ch),
                onKeyDown: (ev) => {
                  if (ev.key !== 'Enter') return;
                  ev.preventDefault();
                  openChapter(ch);
                },
              },
              h('div', { className: 'nw-shelf-result-title' }, highlightText(ch.title || tr('未命名章节'), search.lower)),
              novelName ? h('div', { className: 'nw-shelf-result-sub' }, novelName) : null,
              snippet
                ? h(
                    'div',
                    { className: 'nw-shelf-result-snippet' },
                    snippet.prefix,
                    h('mark', { className: 'nw-shelf-hit' }, snippet.hit),
                    snippet.suffix,
                  )
                : null,
            );
          }),
        );
      }
    } else {
      // R31 ④: the sidebar is about the open book. One card, its chapter tree,
      // and a 「书架」 row for the rest of the library.
      const parts = [];
      const active = novels.find((n) => n && n.id != null && sameId(activeNovelId, n.id)) || null;

      if (active) {
        const nid = String(active.id);
        const count = index.novelChapterCount.get(nid);
        const only = count === 1 ? (index.byNovel.get(nid) || [])[0] || null : null;
        parts.push(novelCard(active));
        // R176: a book with exactly one chapter is a short story, not a
        // hierarchy. Keep the chapter row itself — writers still expect to see
        // and rename the chapter in the directory — but drop the 「章节 · 1 章」
        // heading and the tree indentation that would make one row look nested.
        if (only) {
          parts.push(
            h(
              'div',
              { key: 'singletree-' + nid, role: 'tree', 'aria-label': tr('章节'), className: 'nw-shelf-tree nw-shelf-tree-single' },
              h(ShelfRow, {
                key: String(only.id),
                ch: only,
                depth: 0,
                hasKids: false,
                collapsed: false,
                active: sameId(activeChapterId, only.id),
                detail: makeDetail(only),
                titleText: only.title === active.title ? tr('正文') : null,
                menuOpen: !!(menu && menu.kind === 'chapter' && sameId(menu.id, only.id)),
                showWords,
                api,
              }),
            ),
          );
        } else {
          parts.push(treeHead(active, count, index.novelWords.get(nid)));
          const rows = buildTreeRows(active.id);
          if (rows.length === 0) {
            parts.push(
              h('div', { key: 'emptytree-' + nid, className: 'nw-shelf-hint' }, tr('这部小说还没有章节。')),
            );
          } else {
            parts.push(
              h('div', { key: 'tree-' + nid, role: 'tree', 'aria-label': tr('章节'), className: 'nw-shelf-tree' }, rows),
            );
          }
          parts.push(rootDropEnd(active));
        }
      } else {
      }

      // R31 ④: 「书架」 — the counter where the other books wait. It renders
      // above the footer rather than as a modal so picking a book never loses
      // the sidebar, and it closes itself on pick.
      parts.push(
        h(
          'button',
          {
            key: 'library',
            type: 'button',
            className: 'nw-shelf-library' + (libraryOpen ? ' is-open' : ''),
            'aria-expanded': libraryOpen ? 'true' : 'false',
            'aria-controls': 'nw-shelf-bookcase',
            onClick: () => setLibraryOpen((v) => !v),
          },
          h('span', { className: 'nw-shelf-library-ico', 'aria-hidden': 'true' }, icon('book', 15)),
          h('span', { className: 'nw-shelf-library-label' }, tr('书架')),
          h('span', { className: 'nw-shelf-library-count' }, tr('{0} 本', novels.length)),
          h('span', { className: 'nw-shelf-library-caret', 'aria-hidden': 'true' }, icon(libraryOpen ? 'chevup' : 'chevdown', 14)),
        ),
      );

      if (libraryOpen) {
        const rows = novels
          .filter((n) => n && n.id != null)
          .map((n) =>
            h(
              'div',
              {
                key: 'shelf-' + String(n.id),
                className: 'nw-shelf-book-row' + (sameId(activeNovelId, n.id) ? ' is-active' : ''),
                role: 'button',
                tabIndex: 0,
                'aria-pressed': sameId(activeNovelId, n.id) ? 'true' : 'false',
                title: n.title || tr('无标题'),
                onClick: () => {
                  setLibraryOpen(false);
                  if (typeof P.onSelectNovel === 'function') P.onSelectNovel(n.id);
                  else if (typeof P.onReadBook === 'function') P.onReadBook(n.id);
                },
                onKeyDown: (ev) => {
                  if (ev.key !== 'Enter' && ev.key !== ' ') return;
                  ev.preventDefault();
                  setLibraryOpen(false);
                  if (typeof P.onSelectNovel === 'function') P.onSelectNovel(n.id);
                  else if (typeof P.onReadBook === 'function') P.onReadBook(n.id);
                },
              },
              h('span', { className: 'nw-shelf-cover', 'aria-hidden': 'true' }),
              h(
                'span',
                { className: 'nw-shelf-book-body' },
                h('span', { className: 'nw-shelf-book-title' }, n.title || tr('无标题')),
                h(
                  'span',
                  { className: 'nw-shelf-book-meta' },
                  (() => {
                    const times = novelTimes(n);
                    return [
                      times.firstAt ? tr('首次 {0}', fmtMoment(times.firstAt, false)) : '',
                      times.lastAt ? tr('最后 {0}', fmtMoment(times.lastAt, false)) : '',
                      showWords && index.novelWords.has(String(n.id))
                        ? fmtWords(index.novelWords.get(String(n.id))) + ' ' + tr('字')
                        : '',
                    ]
                      .filter(Boolean)
                      .join(' · ');
                  })(),
                ),
              ),
            ),
          );
        parts.push(
          h(
            'div',
            { key: 'bookcase', id: 'nw-shelf-bookcase', className: 'nw-shelf-bookcase', role: 'group', 'aria-label': tr('书架') },
            rows.length > 0 ? rows : null,
            h(
              'button',
              {
                type: 'button',
                className: 'nw-shelf-book-new',
                onClick: () => {
                  setLibraryOpen(false);
                  if (typeof P.onCreateNovel === 'function') P.onCreateNovel();
                },
              },
              icon('plus', 14),
              h('span', null, tr('新建小说')),
            ),
          ),
        );
      }

      body = parts;
    }

    const openTrash = () => {
      if (typeof P.onOpenTrash === 'function') {
        P.onOpenTrash();
        return;
      }
      toast(tr('回收站入口尚未接入'));
    };

    /** 新入口在 lead 的 90-app 里接入；缺失时给一条提示而不是静默无反应。 */
    const callOrHint = (fn, hint) => {
      if (typeof fn === 'function') {
        fn();
        return;
      }
      toast(hint);
    };
    const importNovel = () => callOrHint(P.onImport, tr('导入入口尚未接入'));
    const collapseShelf = () => callOrHint(P.onCollapse, tr('收起侧栏尚未接入'));

    // 「⋯」小菜单：导出 / 重命名 / 删除。role=menu + role=menuitem，
    // Escape 与外部点击由上面的 document 监听负责关闭。
    const menuItem = (name, label, onClick, danger) =>
      h(
        'button',
        {
          key: name,
          type: 'button',
          className: 'nw-shelf-menu-item' + (danger ? ' is-danger' : ''),
          role: 'menuitem',
          onClick: (ev) => {
            ev.stopPropagation();
            setMenu(null);
            onClick();
          },
        },
        icon(name, 15),
        h('span', { className: 'nw-shelf-menu-label' }, label),
      );

    const toolItem = (name, label, onClick, danger) =>
      h(
        'button',
        {
          key: name,
          type: 'button',
          className: 'nw-shelf-toolitem' + (danger ? ' is-danger' : ''),
          role: 'menuitem',
          onClick: (ev) => {
            ev.stopPropagation();
            setToolMenu(null);
            onClick();
          },
        },
        icon(name, 15),
        h('span', null, label),
      );

    const renderMenu = () => {
      if (!menu) return null;
      const entity = menu.entity || {};
      const title =
        entity.title || (menu.kind === 'novel' ? tr('无标题') : tr('未命名章节'));
      // R183: 「新建子章节」 only returns for a node that already acts as a
      // volume (has children). A flat chapter keeps the simplified menu; an
      // existing nested structure can still grow.
      const childCount =
        menu.kind === 'chapter' && menu.id != null
          ? (index.byParent.get(bucketKey(entity.novelId, menu.id)) || []).length
          : 0;
      return h(
        'div',
        {
          ref: menuRef,
          className: 'nw-shelf-menu nw-fade-up',
          role: 'menu',
          'aria-label': title,
          style: { left: menu.x + 'px', top: menu.y + 'px' },
          onClick: (ev) => ev.stopPropagation(),
          // R210: 方向键 / Home / End / Esc / Tab 都在这里收尾。
          onKeyDown: onMenuKeyDown,
          onMouseEnter: () => {
            api.cancelMenuOpen();
            api.cancelMenuClose();
          },
          onMouseLeave: () => api.scheduleMenuClose(),
          onFocus: () => api.cancelMenuClose(),
          onBlur: (ev) => {
            if (ev.currentTarget.contains(ev.relatedTarget)) return;
            api.scheduleMenuClose();
          },
        },
        // R182: the book card itself opens the reader, so its «⋯» no longer
        // carries a separate 「读整本」 item. A chapter can still be opened
        // directly from its own menu.
        menu.kind === 'chapter'
          ? menuItem(
              'openbook',
              tr('读这一章'),
              () => {
                if (typeof P.onReadChapter === 'function') P.onReadChapter(menu.id);
                else toast(tr('阅读入口尚未接入'));
              },
              false,
            )
          : null,
        // R183: a volume keeps its door. Flat chapters do not show this item;
        // adding one is still the book card's + (or the foot bar).
        childCount > 0
          ? menuItem(
              'plus',
              tr('新建子章节'),
              () => {
                if (typeof P.onCreateSubchapter === 'function') {
                  P.onCreateSubchapter(menu.id, entity.novelId);
                } else if (typeof P.onCreateChapter === 'function') {
                  P.onCreateChapter(menu.id);
                }
              },
              false,
            )
          : null,
        menuItem(
          'download',
          tr('导出'),
          () => {
            if (typeof P.onExport === 'function') P.onExport(menu.kind, menu.id);
            else toast(tr('导出入口尚未接入'));
          },
          false,
        ),
        menuItem(
          'pencil',
          tr('重命名'),
          () => {
            // P2-12: 以前预填的是占位文案「无标题」，用户不改名直接确认就真的
            // 把章节叫「无标题」。把真实标题（可能为空）交给对话框，占位交给它自己。
            if (typeof P.onRename === 'function') P.onRename(menu.kind, menu.id, entity.title || '');
          },
          false,
        ),
        // R77: 设定集（人物 / 地点 / 道具 / 设定），按书存。
        menu.kind === 'novel'
          ? menuItem(
              'book',
              tr('设定集'),
              () => {
                if (typeof P.onLore === 'function') P.onLore(menu.id, title);
                else toast(tr('设定集入口尚未接入'));
              },
              false,
            )
          : null,
        // R246 · C2：人物档案整屏页（列表 / 档案与关系 / 日志）。
        menu.kind === 'novel'
          ? menuItem(
              'person',
              tr('人物档案'),
              () => {
                if (typeof P.onCharacters === 'function') P.onCharacters(menu.id, title);
                else toast(tr('人物档案入口尚未接入'));
              },
              false,
            )
          : null,
        // R241 · F1-a: 书籍大纲（思维导图画布），与「设定集」同级、同样按书打开。
        menu.kind === 'novel'
          ? menuItem(
              'child',
              tr('书籍大纲'),
              () => {
                if (typeof P.onOutline === 'function') P.onOutline(menu.id, title);
                else toast(tr('大纲入口尚未接入'));
              },
              false,
            )
          : null,
        // R77: 状态 / 简介 / 目标字数——「这一章写到哪了」是长篇每天都要看一眼的东西。
        menu.kind === 'chapter'
          ? menuItem(
              'doc',
              tr('章节信息'),
              () => {
                if (typeof P.onChapterInfo === 'function') P.onChapterInfo(menu.id, title);
                else toast(tr('章节信息入口尚未接入'));
              },
              false,
            )
          : null,
        menuItem(
          'trash',
          tr('删除'),
          () => {
            if (typeof P.onDelete === 'function') P.onDelete(menu.kind, menu.id);
          },
          true,
        ),
      );
    };

    return h(
      'aside',
      {
        ref: shelfRef,
        className: 'nw-shelf',
        'aria-label': tr('小说目录'),
        'data-collapsed': P.collapsed ? '1' : '0',
      },
      h(
        'div',
        { className: 'nw-shelf-top' },
        h(
          'div',
          { className: 'nw-shelf-topbar' },
          h('span', { className: 'nw-shelf-toplabel' }, tr('书架')),
          // R5 moved the whole top strip in here: the plugin no longer renders
          // a toolbar above the writing column, so 首页 / 沉浸 / 宿主侧栏 / 锁定 /
          // 设置 all live one click away from the shelf header.
          h(
            'div',
            { className: 'nw-shelf-topacts', role: 'toolbar', 'aria-label': tr('侧栏操作') },
            makeIconBtn(icon('home', 15), tr('创作台首页'), () => {
              if (typeof P.onHome === 'function') P.onHome();
            }),
            // R176: one quiet switch for every live count. It lives in the shelf
            // header so it is reachable from both the directory and the writing
            // page; the label and pressed state explain which way it is set.
            h(
              'button',
              {
                type: 'button',
                className: 'nw-shelf-iconbtn nw-shelf-wordtoggle',
                'data-off': showWords ? '0' : '1',
                title: showWords ? tr('隐藏字数') : tr('显示字数'),
                'aria-label': showWords ? tr('隐藏字数') : tr('显示字数'),
                'aria-pressed': showWords ? 'true' : 'false',
                onClick: () => {
                  if (typeof P.onToggleWordCount === 'function') P.onToggleWordCount(!showWords);
                },
              },
              icon('eye', 15),
            ),
            // R14 ④: 设置 left the top strip — it already sits in the footer,
            // and two doors to the same dialog only made the header look busy.
            makeIconBtn(icon('chevleft', 15), tr('收起侧栏'), collapseShelf),
            h(
              'div',
              {
                className: 'nw-shelf-toolwrap',
                onMouseEnter: () => setToolMenu('top'),
                onMouseLeave: () => setToolMenu((cur) => (cur === 'top' ? null : cur)),
                onBlur: (ev) => {
                  if (ev.currentTarget.contains(ev.relatedTarget)) return;
                  setToolMenu((cur) => (cur === 'top' ? null : cur));
                },
              },
              h(
                'button',
                {
                  type: 'button',
                  className: 'nw-shelf-iconbtn',
                  title: tr('更多操作'),
                  'aria-label': tr('更多操作'),
                  'aria-haspopup': 'menu',
                  'aria-expanded': toolMenu === 'top' ? 'true' : 'false',
                  onClick: (ev) => toggleToolMenu('top')(ev),
                },
                icon('more', 15),
              ),
              toolMenu === 'top'
                ? h(
                    'div',
                    { ref: toolMenuRef, className: 'nw-shelf-toolmenu is-top', role: 'menu', 'aria-label': tr('更多操作'), onKeyDown: onToolMenuKeyDown },
                    toolItem('immersive', tr('沉浸模式'), () => {
                      if (typeof P.onImmersive === 'function') P.onImmersive();
                    }),
                    toolItem('panel', tr('收起/展开宿主侧栏'), () => {
                      if (typeof P.onToggleHostSidebar === 'function') P.onToggleHostSidebar();
                    }),
                    toolItem('lock', tr('锁定'), () => {
                      if (typeof P.onLock === 'function') P.onLock();
                    }),
                  )
                : null,
            ),
          ),
        ),
        h(
          'div',
          { className: 'nw-shelf-searchbar' },
          h('div', { className: 'nw-shelf-searchwrap' }, searchInput),
          rawQuery ? makeIconBtn(icon('x', 15), tr('清除'), () => setRawQuery('')) : null,
        ),
      ),
      h(
        'div',
        {
          ref: scrollRef,
          className: 'nw-shelf-scroll',
          onScroll: (ev) => {
            shelfUiCache.scrollTop = ev.currentTarget.scrollTop;
          },
          onDragLeave: (ev) => {
            const next = ev.relatedTarget;
            if (next && ev.currentTarget && ev.currentTarget.contains(next)) return;
            hideIndicator();
          },
          onDragEnd: () => hideIndicator(),
          onDrop: () => hideIndicator(),
        },
        body,
        h('div', { ref: indicatorRef, className: 'nw-shelf-indicator', 'aria-hidden': 'true' }),
      ),
      renderMenu(),
      h(
        'div',
        { className: 'nw-shelf-foot' },
        // R16 ⑨: the wide 「导入小说」 button below this bar did exactly what the
        // upload key does, so the bar keeps the key and the button is gone.
        h(
          'div',
          { className: 'nw-shelf-footbar', role: 'toolbar', 'aria-label': tr('目录操作') },
          makeIconBtn(icon('plus', 18), tr('新建章节'), () => {
            if (typeof P.onCreateChapter === 'function') P.onCreateChapter(null);
          }),
          makeIconBtn(icon('whale', 18), tr('摸鱼模式'), () => callOrHint(P.onMoyu, tr('摸鱼模式尚未接入'))),
          makeIconBtn(icon('gear', 18), tr('设置'), () => {
            if (typeof P.onOpenSettings === 'function') P.onOpenSettings();
          }),
          h(
            'div',
            {
              className: 'nw-shelf-toolwrap',
              onMouseEnter: () => setToolMenu('foot'),
              onMouseLeave: () => setToolMenu((cur) => (cur === 'foot' ? null : cur)),
              onBlur: (ev) => {
                if (ev.currentTarget.contains(ev.relatedTarget)) return;
                setToolMenu((cur) => (cur === 'foot' ? null : cur));
              },
            },
            h(
              'button',
              {
                type: 'button',
                className: 'nw-shelf-iconbtn',
                title: tr('更多操作'),
                'aria-label': tr('更多操作'),
                'aria-haspopup': 'menu',
                'aria-expanded': toolMenu === 'foot' ? 'true' : 'false',
                onClick: (ev) => toggleToolMenu('foot')(ev),
              },
              icon('more', 18),
            ),
            toolMenu === 'foot'
              ? h(
                  'div',
                  { ref: toolMenuRef, className: 'nw-shelf-toolmenu is-foot', role: 'menu', 'aria-label': tr('更多操作'), onKeyDown: onToolMenuKeyDown },
                  toolItem('book', tr('新建小说'), () => {
                    if (typeof P.onCreateNovel === 'function') P.onCreateNovel();
                  }),
                  toolItem('upload', tr('导入小说'), importNovel),
                  toolItem('trash', tr('回收站'), openTrash),
                )
              : null,
          ),
        ),
      ),
    );
  };

  // ------------------------------------------------------------------ css ---
  NW.CSS_PARTS.push(`
/* ============================================================ shelf root ==
   The shelf is host chrome, but R3 moved every shared scale into the tokens
   published by 05-css.js (which themselves resolve onto the --dsw-alias-*
   aliases), so this part only ever names a token — never a literal colour.
   Scale: 16px base / 14px secondary / 13px micro, radius 12 card / 10
   control, rhythm 8 / 10 / 12 / 16. */
.nw-shelf{
  position:relative;
  display:flex;flex-direction:column;height:100%;min-height:0;min-width:0;overflow:hidden;
  background:var(--dsw-specific-sidebar-fill, var(--nw-surface-1));
  color:var(--nw-fg);
  font-family:var(--nw-ui-font);
  font-size:var(--nw-fs-base);line-height:var(--nw-lh-base);
  -webkit-font-smoothing:antialiased;
  transition:opacity var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease),
    transform var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease);
}
.nw-shelf *{box-sizing:border-box;}
/* 90-app 收起侧栏时整列不渲染；data-collapsed 只负责离场姿态的过渡。 */
.nw-shelf[data-collapsed="1"]{opacity:0;transform:translateX(-12px);pointer-events:none;}

/* --------------------------------------------------- R31 ④ 书架 sheet ----
   The sidebar holds one book. Everything else lives behind this row, so the
   tree you are writing in never gets pushed off-screen by the library. */
.nw-shelf-library{
  display:flex;align-items:center;gap:var(--nw-sp-2);width:100%;
  height:36px;margin:var(--nw-sp-2) 0 0;padding:0 var(--nw-sp-2);
  border:1px solid var(--nw-line-soft);border-radius:var(--nw-r-control);
  background:var(--nw-panel);color:var(--nw-fg);
  font-family:inherit;font-size:var(--nw-fs-second);line-height:1;
  cursor:pointer;text-align:left;
  transition:background var(--nw-dur) var(--nw-ease),border-color var(--nw-dur) var(--nw-ease);
}
.nw-shelf-library:hover{background:var(--nw-surface-2);border-color:var(--nw-line-strong);}
.nw-shelf-library:focus-visible{outline:2px solid var(--nw-brand);outline-offset:1px;}
.nw-shelf-library.is-open{border-color:var(--nw-line-strong);background:var(--nw-surface-2);}
.nw-shelf-library-ico{display:inline-flex;flex:0 0 auto;color:var(--nw-fg-soft);}
.nw-shelf-library-label{flex:1 1 auto;min-width:0;font-weight:600;}
.nw-shelf-library-count{
  flex:0 0 auto;font-size:var(--nw-fs-micro);color:var(--nw-fg-soft);
  font-variant-numeric:tabular-nums;
}
.nw-shelf-library-caret{display:inline-flex;flex:0 0 auto;color:var(--nw-fg-soft);}
.nw-shelf-bookcase{
  display:flex;flex-direction:column;gap:2px;
  margin-top:var(--nw-sp-2);padding:var(--nw-sp-1);
  border:1px solid var(--nw-line-soft);border-radius:var(--nw-r-card);
  background:var(--nw-panel);
  animation:nw-shelf-case-in var(--nw-dur) var(--nw-ease);
}
@keyframes nw-shelf-case-in{from{opacity:0;transform:translateY(-4px);}to{opacity:1;transform:none;}}
@media (prefers-reduced-motion: reduce){.nw-shelf-bookcase{animation:none;}}
.nw-shelf-book-row{
  display:flex;align-items:center;gap:var(--nw-sp-2);
  padding:6px var(--nw-sp-2);border-radius:var(--nw-r-control);
  cursor:pointer;
}
.nw-shelf-book-row:hover{background:var(--nw-surface-2);}
.nw-shelf-book-row:focus-visible{outline:2px solid var(--nw-brand);outline-offset:-2px;}
.nw-shelf-book-row.is-active{background:color-mix(in srgb, var(--nw-brand) 9%, transparent);}
.nw-shelf-book-row .nw-shelf-cover{width:22px;height:22px;flex:0 0 auto;}
.nw-shelf-book-body{display:flex;flex-direction:column;gap:1px;min-width:0;flex:1 1 auto;}
.nw-shelf-book-title{
  font-size:var(--nw-fs-second);font-weight:600;
  overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
}
.nw-shelf-book-meta{font-size:var(--nw-fs-micro);color:var(--nw-fg-soft);}
.nw-shelf-book-new{
  display:flex;align-items:center;justify-content:center;gap:6px;
  height:32px;margin-top:var(--nw-sp-1);
  border:1px dashed var(--nw-line-strong);border-radius:var(--nw-r-control);
  background:transparent;color:var(--nw-fg-soft);
  font-family:inherit;font-size:var(--nw-fs-micro);cursor:pointer;
}
.nw-shelf-book-new:hover{color:var(--nw-fg);border-color:var(--nw-brand);}
.nw-shelf-book-new:focus-visible{outline:2px solid var(--nw-brand);outline-offset:1px;}

/* ------------------------------------------------------------ 顶部区 ---- */
.nw-shelf-top{
  flex:0 0 auto;display:flex;flex-direction:column;gap:var(--nw-sp-2);
  padding:var(--nw-sp-3) var(--nw-sp-3) var(--nw-sp-2);
}
.nw-shelf-topbar{
  display:flex;align-items:center;justify-content:space-between;gap:var(--nw-sp-1);
  min-height:32px;
}
.nw-shelf-toplabel{
  min-width:0;
  font-size:var(--nw-fs-micro);font-weight:600;line-height:1.2;
  letter-spacing:.06em;color:var(--nw-fg-soft);
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
}
.nw-shelf-topbar .nw-btn[data-kind="icon"],
.nw-shelf-topbar .nw-shelf-iconbtn{
  flex:0 0 auto;width:32px;height:32px;padding:0;
  border:1px solid transparent;border-radius:var(--nw-r-control);
  background:transparent;color:var(--nw-fg-soft);
  transition:background-color var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease),
    color var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease);
}
/* Six 32px buttons do not fit next to the label at the 220px minimum width, so
   the action cluster tightens to 24px targets and the label yields first. */
.nw-shelf-topacts{display:flex;align-items:center;gap:1px;flex:0 0 auto;min-width:0;}
/* R177: one compact «更多» menu instead of three low-frequency icons. */
.nw-shelf-toolwrap{position:relative;display:inline-flex;flex:0 0 auto;}
.nw-shelf-toolmenu{
  position:absolute;right:0;z-index:calc(var(--nw-z-panel,20) + 2);
  min-width:174px;padding:4px;
  border:1px solid var(--nw-line-strong);border-radius:10px;
  background:var(--nw-panel);box-shadow:var(--nw-shadow-2);
  animation:nw-fade-up .12s var(--nw-ease,ease) both;
}
.nw-shelf-toolmenu.is-top{top:calc(100% + 6px);}
.nw-shelf-toolmenu.is-foot{bottom:calc(100% + 6px);}
/* R237: the 6px gap between the trigger and the panel belongs to neither box.
   Moving the pointer from the button to an item crossed it, fired the wrap's
   mouseleave and unmounted the panel before it could be clicked. A transparent
   strip (part of the panel, so still inside the hover wrap) bridges the seam. */
.nw-shelf-toolmenu::before{content:'';position:absolute;left:0;right:0;height:7px;}
.nw-shelf-toolmenu.is-top::before{top:-7px;}
.nw-shelf-toolmenu.is-foot::before{bottom:-7px;}
.nw-shelf-toolitem{
  display:flex;align-items:center;gap:8px;width:100%;padding:7px 9px;
  border:0;border-radius:7px;background:transparent;color:var(--nw-fg);
  font:inherit;font-size:12px;line-height:1.3;text-align:left;cursor:pointer;
}
.nw-shelf-toolitem:hover,.nw-shelf-toolitem:focus-visible{background:var(--nw-sunken);outline:none;}
.nw-shelf-toolitem.is-danger{color:var(--nw-danger);}
.nw-shelf-toolitem svg{flex:0 0 auto;opacity:.8;}
.nw-shelf-topacts .nw-btn[data-kind="icon"],
.nw-shelf-topacts .nw-shelf-iconbtn{
  width:24px;height:24px;border-radius:var(--nw-r-control);
}
.nw-shelf-topacts .nw-shelf-iconbtn > svg,
.nw-shelf-topacts .nw-btn[data-kind="icon"] > span > svg{display:block;}

.nw-shelf-topbar .nw-btn[data-kind="icon"]:hover:not(:disabled),
.nw-shelf-topbar .nw-shelf-iconbtn:hover{
  background:var(--nw-surface-2);color:var(--nw-fg);
  transform:none;box-shadow:none;
}
.nw-shelf-wordtoggle{position:relative;}
.nw-shelf-wordtoggle[data-off="1"]{opacity:.55;}
.nw-shelf-wordtoggle[data-off="1"]:hover{opacity:.8;}
/* 关闭字数时给眼睛加一道斜杠：单靠变淡，看起来只是「按钮不可用」，
   而不是「字数被藏起来了」。 */
.nw-shelf-wordtoggle[data-off="1"]::after{
  content:"";
  position:absolute;
  left:50%;top:50%;
  width:15px;height:1px;
  border-radius:1px;
  background:currentColor;
  transform:translate(-50%,-50%) rotate(-45deg);
  pointer-events:none;
}

/* ---------------------------------------------------------- 搜索框 ---- */
.nw-shelf-searchbar{display:flex;align-items:center;gap:var(--nw-sp-1);}
.nw-shelf-searchwrap{flex:1 1 auto;min-width:0;display:flex;align-items:center;}
.nw-shelf-searchwrap > *{width:100%;min-width:0;}
.nw-shelf-searchbar > *:not(.nw-shelf-searchwrap){flex:0 0 auto;}
.nw-shelf .nw-input,
.nw-shelf-input{
  width:100%;min-width:0;height:var(--nw-h-input);padding:0 var(--nw-sp-3);
  border:1px solid var(--nw-line-soft);border-radius:var(--nw-r-control);
  background:var(--nw-bg);color:var(--nw-fg);
  font-family:inherit;font-size:var(--nw-fs-base);line-height:1.4;outline:none;
  transition:border-color var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease),
    box-shadow var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease);
}
.nw-shelf .nw-input::placeholder,
.nw-shelf-input::placeholder{color:var(--nw-fg-soft);opacity:.72;}
.nw-shelf .nw-input:hover:not(:disabled),
.nw-shelf-input:hover{border-color:var(--nw-line);}
.nw-shelf .nw-input:focus,
.nw-shelf-input:focus{border-color:var(--nw-brand);box-shadow:var(--nw-ring-soft);}
.nw-shelf-searchbar > .nw-btn[data-kind="icon"],
.nw-shelf-searchbar > .nw-shelf-iconbtn{
  flex:0 0 auto;width:32px;height:32px;padding:0;
  border:1px solid transparent;border-radius:var(--nw-r-control);
  background:transparent;color:var(--nw-fg-soft);
  transition:background-color var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease),
    color var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease);
}
.nw-shelf-searchbar > .nw-btn[data-kind="icon"]:hover:not(:disabled),
.nw-shelf-searchbar > .nw-shelf-iconbtn:hover{
  background:var(--nw-surface-2);color:var(--nw-fg);
  transform:none;box-shadow:none;
}

/* -------------------------------------------------------- 滚动区域 ---- */
.nw-shelf-scroll{
  position:relative;flex:1 1 auto;min-height:0;overflow-y:auto;overflow-x:hidden;
  padding:var(--nw-sp-1) 0 var(--nw-sp-3);scrollbar-width:thin;
  /* R111: 滚动条出现/消失不再挤窄内容，避免详情摘要重新换行。 */
  scrollbar-gutter:stable;
}
.nw-shelf-scroll::-webkit-scrollbar{width:10px;}
.nw-shelf-scroll::-webkit-scrollbar-thumb{
  background:var(--nw-line);background-clip:padding-box;
  border:2px solid transparent;border-radius:var(--nw-r-pill);
}
.nw-shelf-scroll::-webkit-scrollbar-track{background:transparent;}
/* 拖拽插入指示线：2px 品牌色 + 一点光晕，位置由 JS 写 inline top/opacity。 */
.nw-shelf-indicator{
  position:absolute;z-index:var(--nw-z-float);left:var(--nw-sp-2);right:var(--nw-sp-2);top:0;height:2px;
  border-radius:var(--nw-r-hair);opacity:0;pointer-events:none;
  background:var(--nw-brand);
  box-shadow:0 0 8px color-mix(in srgb, var(--nw-brand) 55%, transparent);
  transition:opacity var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease);
}

/* ------------------------------------------------------ 小说卡片 ---- */
.nw-shelf-novel{
  position:relative;display:grid;
  grid-template-columns:34px minmax(0,1fr);
  grid-template-rows:auto auto;
  column-gap:var(--nw-sp-3);row-gap:3px;align-items:center;
  margin:0 var(--nw-sp-2) 6px;padding:var(--nw-sp-3);
  border:1px solid transparent;border-radius:var(--nw-r-card);
  cursor:pointer;outline:none;
  transition:background-color var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease),
    border-color var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease);
}
.nw-shelf-novel:hover{background:var(--nw-surface-2);}
.nw-shelf-novel:focus-visible{outline:2px solid var(--nw-brand);outline-offset:-2px;}
/* 选中态：底色淡染 + 左侧 3px 品牌条。用绝对定位伪元素而不是 inset 阴影，
   因为圆角存在时 inset 阴影会沿圆角弯成括号形。 */
.nw-shelf-novel.is-active{
  background:var(--nw-surface-2);
  border-color:color-mix(in srgb, var(--nw-brand) 16%, transparent);
}
.nw-shelf-novel::after{
  content:'';position:absolute;left:0;top:var(--nw-sp-3);bottom:var(--nw-sp-3);width:3px;
  border-radius:var(--nw-r-hair);background:var(--nw-brand);opacity:0;pointer-events:none;
  transition:opacity var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease);
}
.nw-shelf-novel.is-active::after{opacity:1;}
/* 纯 CSS 封面，不用图片。
   R21: 两道横向书页线在 34px 下读作「减号 / 暂停键」，所以不再画横线 ——
   书靠**比例**认出来：略高于宽、左侧一道深书脊、右侧一道浅书口，
   圆角只给右半边（书脊一侧是方的）。缩到 28×34 也还是一本立着的书。 */
.nw-shelf-cover{
  position:relative;grid-column:1;grid-row:1 / span 2;
  justify-self:center;
  width:27px;height:34px;
  border-radius:var(--nw-r-hair) var(--nw-r-control) var(--nw-r-control) var(--nw-r-hair);
  overflow:hidden;
  background-image:
    linear-gradient(90deg,
      color-mix(in srgb, var(--nw-bg) 26%, transparent) 0%,
      transparent 34%),
    linear-gradient(160deg,
      var(--nw-brand) 0%,
      color-mix(in srgb, var(--nw-brand) 68%, var(--nw-bg)) 100%);
  box-shadow:inset 0 0 0 1px color-mix(in srgb, var(--nw-bg) 22%, transparent);
}
/* 书脊：整条左缘，比封面深一档 */
.nw-shelf-cover::before{
  content:'';position:absolute;left:0;top:0;bottom:0;width:5px;
  background:color-mix(in srgb, var(--nw-fg) 26%, transparent);
  box-shadow:inset -1px 0 0 color-mix(in srgb, var(--nw-bg) 30%, transparent);
}
/* 书口：右缘一道浅线，暗示纸页厚度 */
.nw-shelf-cover::after{
  content:'';position:absolute;right:0;top:2px;bottom:2px;width:2px;
  border-radius:var(--nw-r-hair);
  background:color-mix(in srgb, var(--nw-bg) 46%, transparent);
}
.nw-shelf-novel-title{
  grid-column:2;grid-row:1;min-width:0;
  font-size:var(--nw-fs-base);font-weight:600;line-height:1.35;letter-spacing:.01em;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
  transition:padding-right var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease);
}
.nw-shelf-novel-meta{
  grid-column:2;grid-row:2;min-width:0;
  display:flex;flex-wrap:wrap;align-items:center;gap:var(--nw-sp-1);
  font-size:var(--nw-fs-micro);line-height:1.4;color:var(--nw-fg-soft);
  font-variant-numeric:tabular-nums;
}

/* ------------------------------------------------------ 章节树 ---- */
.nw-shelf-tree-single{padding-top:2px;}
.nw-shelf-tree{padding:2px 0;}
.nw-shelf-treehead{
  display:flex;align-items:center;gap:var(--nw-sp-2);
  margin:var(--nw-sp-3) var(--nw-sp-3) 6px;padding:0;
  font-size:var(--nw-fs-second);line-height:1.5;font-weight:600;
  letter-spacing:.02em;color:var(--nw-fg-soft);font-variant-numeric:tabular-nums;
}
.nw-shelf-treehead::after{content:'';flex:1 1 auto;height:1px;background:var(--nw-line-soft);}
.nw-shelf-row{
  position:relative;display:flex;flex-direction:column;align-items:stretch;
  margin:1px var(--nw-sp-2);padding:0 var(--nw-sp-2) 0 6px;
  border-radius:var(--nw-r-control);
  font-size:var(--nw-fs-base);line-height:1.4;color:var(--nw-fg);
  cursor:pointer;outline:none;
  transition:background-color var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease),
    color var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease);
}
/* R109: 第一行单独成块，详情行挂在它下面；动作条仍以这一行为锚点。 */
.nw-shelf-row-main{
  position:relative;display:flex;align-items:center;gap:var(--nw-sp-1);
  min-width:0;min-height:36px;
}
.nw-shelf-row:hover{background:var(--nw-surface-2);}
.nw-shelf-row:focus-visible{outline:2px solid var(--nw-brand);outline-offset:-2px;}
.nw-shelf-row.is-active{
  /* R21: the book card and the chapter row used to share the exact same fill
     (--nw-surface-2), so at a glance the selected book and the selected
     chapter looked like one and the same thing. The card keeps the stronger
     tint and a brand hairline; the row drops to a lighter wash and leans on
     its 3px bar, which keeps the hierarchy readable when both are selected. */
  background:color-mix(in srgb, var(--nw-brand) 7%, transparent);
  color:var(--nw-fg);font-weight:500;
}
.nw-shelf-row.is-active::after{
  content:'';position:absolute;left:2px;top:7px;bottom:7px;width:3px;
  border-radius:var(--nw-r-hair);background:var(--nw-brand);
  transition:opacity var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease);
}
/* 层级连接线：行上 aria-level = 深度 + 1，每级缩进 14px，
   所以线要落在祖先 caret 的中线（行内 left 16px 起，每级 +14px）。 */
.nw-shelf-row::before{
  content:'';position:absolute;top:-1px;bottom:-1px;left:16px;width:1px;
  background:transparent;pointer-events:none;
}
.nw-shelf-row[aria-level="2"]::before{width:1px;background:var(--nw-line-soft);}
.nw-shelf-row[aria-level="3"]::before{width:15px;background:repeating-linear-gradient(90deg,var(--nw-line-soft) 0,var(--nw-line-soft) 1px,transparent 1px,transparent 14px);}
.nw-shelf-row[aria-level="4"]::before{width:29px;background:repeating-linear-gradient(90deg,var(--nw-line-soft) 0,var(--nw-line-soft) 1px,transparent 1px,transparent 14px);}
.nw-shelf-row[aria-level="5"]::before{width:43px;background:repeating-linear-gradient(90deg,var(--nw-line-soft) 0,var(--nw-line-soft) 1px,transparent 1px,transparent 14px);}
.nw-shelf-row[aria-level="6"]::before{width:57px;background:repeating-linear-gradient(90deg,var(--nw-line-soft) 0,var(--nw-line-soft) 1px,transparent 1px,transparent 14px);}
.nw-shelf-row[aria-level="7"]::before{width:71px;background:repeating-linear-gradient(90deg,var(--nw-line-soft) 0,var(--nw-line-soft) 1px,transparent 1px,transparent 14px);}
.nw-shelf-row[aria-level="8"]::before{width:85px;background:repeating-linear-gradient(90deg,var(--nw-line-soft) 0,var(--nw-line-soft) 1px,transparent 1px,transparent 14px);}
.nw-shelf-row[aria-level="9"]::before{width:99px;background:repeating-linear-gradient(90deg,var(--nw-line-soft) 0,var(--nw-line-soft) 1px,transparent 1px,transparent 14px);}
.nw-shelf-caret{
  flex:0 0 auto;display:flex;align-items:center;justify-content:center;
  width:20px;height:20px;border-radius:var(--nw-r-control);color:var(--nw-fg-soft);cursor:pointer;
  transition:background-color var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease),
    color var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease);
}
.nw-shelf-caret svg{
  /* size comes from the icon ladder in 42-icons; only the rotation is ours */
  transform:rotate(90deg);
  transition:transform var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease);
}
.nw-shelf-caret[data-open="0"] svg{transform:rotate(0deg);}
.nw-shelf-caret:hover{background:var(--nw-surface-2);color:var(--nw-fg);}
.nw-shelf-caret.is-empty{visibility:hidden;cursor:default;}
.nw-shelf-row-title{
  flex:1 1 auto;min-width:0;font-size:inherit;line-height:1.4;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
}
.nw-shelf-row-meta{
  flex:0 0 auto;font-size:var(--nw-fs-micro);line-height:1.4;color:var(--nw-fg-soft);
  font-variant-numeric:tabular-nums;
  transition:opacity var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease);
}
/* 悬停时动作条浮在行右侧，字数先淡出让位，避免被按钮压住。 */
.nw-shelf-row:hover .nw-shelf-row-meta{opacity:0;}
/* R77: 状态点 —— 修改中（琥珀）/ 已定稿（绿）。草稿不画点，免得整棵树都是灰的。 */
.nw-shelf-dot{
  flex:0 0 auto;width:6px;height:6px;border-radius:50%;
  margin-right:5px;background:var(--nw-fg-soft);opacity:.85;
}
.nw-shelf-dot[data-status="revising"]{background:var(--nw-warn);}
.nw-shelf-dot[data-status="done"]{background:var(--nw-ok);}
/* 到了目标字数，那一串「1200/3000」转成绿色。 */
.nw-shelf-row-meta[data-done="1"]{color:var(--nw-ok);}

/* ------------------------------------- 章节详情（R109/R110） ---- */
/* 不用点开：每章名字下方都有一行首末编辑时间 + 正文开头一两句。
   字号比正文小一档（11px）；窄栏摘要只留一行、宽栏两行，
   时间精度与摘要句数随栏宽换档（见 fmtMoment / firstSentences）。 */
.nw-shelf-row-detail{
  display:flex;flex-direction:column;gap:2px;
  /* caret 20px + 行内 gap 8px：与标题文字左对齐。 */
  padding:0 0 5px 28px;
  min-width:0;
  font-size:var(--nw-fs-2xs);line-height:1.45;color:var(--nw-fg-soft);
  cursor:default;
}
.nw-shelf-detail-times{
  display:flex;flex-wrap:wrap;align-items:baseline;
  gap:0 var(--nw-sp-2);min-width:0;
  /* R112: 时间行是元信息，比正文摘要再小一档、更淡，两行一眼分得开。
     R62: 10.5px 是字号地板以下的一档（浏览器已经不再可靠渲染），回到 11px，
     淡靠颜色和 letter-spacing 做，不靠缩字号。 */
  font-size:var(--nw-fs-2xs);color:var(--nw-fg-soft);opacity:.8;
}
.nw-shelf-detail-time{white-space:nowrap;font-variant-numeric:tabular-nums;letter-spacing:.02em;}
.nw-shelf-detail-label{margin-right:4px;opacity:.78;}
.nw-shelf-detail-sep{opacity:.45;}
.nw-shelf-detail-excerpt{
  display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;
  /* R111: 固定两行高度。短正文、空占位和打字过程中都不再改变行高，
     侧栏内容高度稳定，滚动条不会跟着一会出现一会消失。 */
  flex:0 0 auto;height:calc(2 * 1.45em);
  min-width:0;overflow:hidden;
  color:var(--nw-fg);overflow-wrap:anywhere;
}
/* 窄栏放不下两句，摘要收成一行，把高度让给下一章。 */
.nw-shelf-row-detail[data-wide="0"] .nw-shelf-detail-excerpt{
  -webkit-line-clamp:1;height:1.45em;
}
.nw-shelf-detail-excerpt.is-empty{color:var(--nw-fg-soft);}

/* --------------------------------------------- 行内动作按钮（悬停显示） ---- */
.nw-row-actions{
  position:absolute;z-index:var(--nw-z-base);top:50%;right:var(--nw-sp-1);transform:translateY(-50%);
  display:flex;align-items:center;gap:1px;padding:2px;
  border:1px solid var(--nw-line-soft);border-radius:var(--nw-r-control);
  background:var(--nw-surface-overlay);
  box-shadow:var(--nw-shadow-1);
}
/* 97-theme 给 .nw-row-actions .nw-btn 定的 32px 高在这里压回紧凑尺寸（0,4,0）。 */
.nw-shelf .nw-row-actions .nw-btn[data-kind="icon"]{
  width:26px;height:26px;padding:0;border:0;border-radius:var(--nw-r-control);
  background:transparent;color:var(--nw-fg-soft);
}
.nw-shelf .nw-row-actions .nw-btn[data-kind="icon"]:hover:not(:disabled){
  background:var(--nw-surface-2);color:var(--nw-fg);
  transform:none;box-shadow:none;
}
/* NW.ui 缺失时的回退按钮（.nw-shelf-iconbtn）同样压到 26×26。 */
.nw-shelf .nw-row-actions .nw-shelf-iconbtn{
  width:26px;height:26px;padding:0;border:0;border-radius:var(--nw-r-control);
  background:transparent;color:var(--nw-fg-soft);
}
.nw-shelf .nw-row-actions .nw-shelf-iconbtn:hover{
  background:var(--nw-surface-2);color:var(--nw-fg);
}
/* R179: hover bridge for the row/book «⋯» panel. Inline-flex keeps the 26px
   hit target inside the 26px action bar; the wrapper only exists to catch
   pointer/focus transitions around the icon. */
.nw-more-anchor{display:inline-flex;align-items:center;flex:0 0 auto;}
.nw-shelf-novel .nw-row-actions{
  top:var(--nw-sp-1);right:var(--nw-sp-1);transform:none;
  opacity:0;pointer-events:none;
  transition:opacity var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease);
}
/* 菜单打开时即使指针移开也要保住动作条，否则「⋯」锚点会被卸载。 */
.nw-shelf-novel:hover .nw-row-actions,
.nw-shelf-novel:focus-within .nw-row-actions,
.nw-shelf-novel[data-menu-open="1"] .nw-row-actions{opacity:1;pointer-events:auto;}
.nw-shelf-novel:hover .nw-shelf-novel-title,
.nw-shelf-novel:focus-within .nw-shelf-novel-title,
.nw-shelf-novel[data-menu-open="1"] .nw-shelf-novel-title{padding-right:var(--nw-sp-6);}
/* B39: 触屏没有 hover，靠 :hover 才出现的动作条等于永远不出现。触屏上直接
   常显，并把标题右内边距留足，避免书名被按钮压住。 */
@media (hover: none){
  .nw-shelf-novel .nw-row-actions{opacity:1;pointer-events:auto;}
  .nw-shelf-novel .nw-shelf-novel-title{padding-right:var(--nw-sp-6);}
}

/* --------------------------------------------------- 「⋯」动作菜单 ---- */
/* 绝对定位在 .nw-shelf 内（侧栏 overflow:hidden 会裁切，所以 JS 已把
   锚点换算成侧栏内坐标并按侧栏尺寸夹取/上翻）。 */
/* 宽度固定 184px（border-box），与 api.openMenu 里的夹取常量一致，
   保证贴着侧栏右缘时不会被 .nw-shelf 的 overflow:hidden 裁掉。 */
.nw-shelf-menu{
  position:absolute;z-index:var(--nw-z-panel);width:184px;padding:var(--nw-sp-0);
  display:flex;flex-direction:column;gap:2px;
  border:1px solid var(--nw-line);border-radius:var(--nw-r-card);
  background:var(--nw-surface-overlay);
  box-shadow:var(--nw-shadow-3);
  transform-origin:top right;
}
.nw-shelf-menu-item{
  display:flex;align-items:center;gap:var(--nw-sp-2);
  width:100%;height:36px;padding:0 var(--nw-sp-2);margin:0;
  border:0;border-radius:var(--nw-r-control);background:transparent;color:var(--nw-fg);
  font-family:var(--nw-ui-font);font-size:var(--nw-fs-second);font-weight:500;
  line-height:1;text-align:left;cursor:pointer;appearance:none;
  transition:background-color var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease),
    color var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease);
}
.nw-shelf-menu-item:hover{background:var(--nw-surface-2);}
.nw-shelf-menu-item:focus-visible{outline:2px solid var(--nw-brand);outline-offset:-2px;}
.nw-shelf-menu-item.is-danger{color:var(--nw-danger);}
.nw-shelf-menu-item.is-danger:hover{
  background:color-mix(in srgb, var(--nw-danger) 12%, transparent);
  color:var(--nw-danger);
}
.nw-shelf-menu-label{
  flex:1 1 auto;min-width:0;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
}

/* -------------------------------------------------------- 搜索结果 ---- */
.nw-shelf-results{display:flex;flex-direction:column;padding:2px 0;}
.nw-shelf-result{
  position:relative;margin:1px var(--nw-sp-2);padding:var(--nw-sp-2) var(--nw-sp-3);
  border-radius:var(--nw-r-control);cursor:pointer;outline:none;
  transition:background-color var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease);
}
.nw-shelf-result:hover{background:var(--nw-surface-2);}
.nw-shelf-result:focus-visible{outline:2px solid var(--nw-brand);outline-offset:-2px;}
.nw-shelf-result-title{
  font-size:var(--nw-fs-base);font-weight:600;line-height:1.4;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
}
.nw-shelf-result-sub{
  font-size:var(--nw-fs-micro);line-height:1.4;color:var(--nw-fg-soft);
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
}
.nw-shelf-result-snippet{
  margin-top:var(--nw-sp-0);font-size:var(--nw-fs-second);line-height:1.6;color:var(--nw-fg-soft);
  display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;
  word-break:break-word;
}
.nw-shelf-hit{
  border-radius:var(--nw-r-hair);padding:0 2px;font-weight:700;text-decoration:none;
  background:color-mix(in srgb, var(--nw-brand) 16%, transparent);
  color:var(--nw-brand);
}
.nw-shelf-dropend{position:relative;height:16px;margin:2px var(--nw-sp-2) var(--nw-sp-1);border-radius:var(--nw-r-control);}

/* -------------------------------------------------------- 页脚工具栏 ---- */
.nw-shelf-foot{
  flex:0 0 auto;display:flex;flex-direction:column;gap:var(--nw-sp-1);
  padding:var(--nw-sp-2) var(--nw-sp-3) var(--nw-sp-3);
  border-top:1px solid var(--nw-line-soft);
}
/* 五个功能键等宽铺满，≥40×40（契约 §5）。 */
.nw-shelf-footbar{display:flex;align-items:center;gap:4px;}
.nw-shelf-foot .nw-btn[data-kind="icon"],
.nw-shelf-foot .nw-shelf-iconbtn{
  flex:1 1 0;min-width:40px;width:auto;height:40px;padding:0;
  border:1px solid transparent;border-radius:var(--nw-r-control);
  background:transparent;color:var(--nw-fg-soft);
  transition:background-color var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease),
    color var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease),
    transform var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease),
    box-shadow var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease);
}
.nw-shelf-foot .nw-btn[data-kind="icon"]:hover:not(:disabled),
.nw-shelf-foot .nw-shelf-iconbtn:hover{
  background:var(--nw-surface-2);color:var(--nw-fg);
  transform:translateY(-1px);box-shadow:var(--nw-shadow-1);
}

/* ------------------------------------------------------------ 空态 ---- */
.nw-shelf-empty{
  display:flex;flex-direction:column;align-items:center;justify-content:center;
  gap:var(--nw-sp-3);padding:40px var(--nw-sp-5) var(--nw-sp-6);text-align:center;
}
/* 空态插图：纯 CSS 画的一排书脊 + 底板，不用图片，也不写 token 之外的颜色。 */
.nw-shelf-empty::before{
  content:'';flex:0 0 auto;width:64px;height:56px;background-repeat:no-repeat;
  background-image:
    linear-gradient(var(--nw-line-soft), var(--nw-line-soft)),
    linear-gradient(180deg,
      color-mix(in srgb, var(--nw-brand) 74%, var(--nw-bg)),
      color-mix(in srgb, var(--nw-brand) 46%, var(--nw-bg))),
    linear-gradient(180deg,
      color-mix(in srgb, var(--nw-brand) 34%, var(--nw-bg)),
      color-mix(in srgb, var(--nw-brand) 18%, var(--nw-bg))),
    linear-gradient(180deg,
      color-mix(in srgb, var(--nw-brand) 62%, var(--nw-bg)),
      color-mix(in srgb, var(--nw-brand) 30%, var(--nw-bg)));
  background-size:50px 2px,13px 31px,10px 23px,14px 37px;
  background-position:7px 46px,9px 15px,23px 23px,37px 9px;
}
/* NW.ui.empty 自带 34×34 的通用图标，这里换成上面的书脊插图。 */
.nw-shelf-empty .nw-empty{
  padding:0;height:auto;gap:0;
  font-size:var(--nw-fs-base);line-height:var(--nw-lh-base);color:var(--nw-fg-soft);
}
.nw-shelf-empty .nw-empty svg{display:none;}
.nw-shelf-empty-hint{
  margin:0;max-width:240px;
  font-size:var(--nw-fs-second);line-height:1.6;color:var(--nw-fg-soft);
}
.nw-shelf-empty-text{margin:0;font-size:var(--nw-fs-base);color:var(--nw-fg-soft);}
.nw-shelf-empty .nw-btn[data-kind="primary"]{
  height:var(--nw-h-btn);margin-top:2px;padding:0 var(--nw-sp-4);
  border-radius:var(--nw-r-control);font-size:var(--nw-fs-second);
}
.nw-shelf-hint{
  margin:var(--nw-sp-2) var(--nw-sp-3);
  font-size:var(--nw-fs-second);line-height:1.6;color:var(--nw-fg-soft);
}

/* ------------------------------------------- NW.ui 缺失时的回退控件 ---- */
.nw-shelf-btn-fallback{
  display:inline-flex;align-items:center;justify-content:center;gap:var(--nw-sp-1);
  height:var(--nw-h-btn);padding:0 var(--nw-sp-3);border-radius:var(--nw-r-control);
  border:1px solid var(--nw-line-soft);background:transparent;
  color:var(--nw-fg);font-family:var(--nw-ui-font);font-size:var(--nw-fs-second);
  cursor:pointer;
  transition:background-color var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease),
    border-color var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease);
}
.nw-shelf-btn-fallback:hover{background:var(--nw-surface-2);border-color:var(--nw-line);}
.nw-shelf-btn-fallback.is-primary{
  background:var(--nw-brand);border-color:var(--nw-brand);color:var(--nw-bg);
}
.nw-shelf-iconbtn{
  display:inline-flex;align-items:center;justify-content:center;
  width:var(--nw-h-iconbtn);height:var(--nw-h-iconbtn);padding:0;
  border:1px solid transparent;border-radius:var(--nw-r-control);
  background:transparent;color:var(--nw-fg-soft);cursor:pointer;
  transition:background-color var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease),
    color var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease);
}
.nw-shelf-iconbtn:hover{background:var(--nw-surface-2);color:var(--nw-fg);}

/* ------------------------------------------------------------ 动效 ---- */
@media (prefers-reduced-motion: reduce){
  .nw-shelf,
  .nw-shelf *,
  .nw-shelf *::before,
  .nw-shelf *::after{
    animation-duration:.001ms !important;
    animation-iteration-count:1 !important;
    transition-duration:.001ms !important;
  }
  .nw-shelf-foot .nw-btn[data-kind="icon"]:hover:not(:disabled){
    transform:none !important;
    box-shadow:none !important;
  }
}
`);
})();
