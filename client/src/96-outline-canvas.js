;(() => {
  'use strict';

  // ========================================================= 大纲思维导图画布 ====
  //
  // R241 · F1-a（契约 §3）。只管「画」和「拖」：
  //   · 布局、贝塞尔连线、命中测试全部来自 47-outline-layout.js（自研，零第三方库）
  //   · 缩放 / 平移是纯 React state，**不落盘**（§3.11）
  //   · 拖拽期间**不写盘**（U-4）：只有 pointerup 才让上层调一次 `moveOutline`
  //   · 只渲染 `visible === true` 的节点（U-8）——布局层已经把它们筛掉了
  //
  // 坐标约定：`layout` 给的是「画布坐标」，原点是中心主题节点的左上角。
  // 屏幕坐标 = 画布坐标 × zoom + 平移。拖拽命中的点必须先反算回画布坐标，
  // 否则缩放之后落点判定会整体偏掉。
  // ===========================================================================

  const { useState, useEffect, useRef, useMemo, useCallback } = React;

  const ZOOM_MIN = 0.4;
  const ZOOM_MAX = 2.4;
  const ZOOM_STEP = 1.2;
  const FIT_PAD = 40;
  // 顶部工具条浮在画布上，底部不再压一条工具条。
  const FIT_PAD_TOP = 70;
  const FIT_PAD_BOTTOM = 24;
  /** 小于这个位移（屏幕像素，曼哈顿距离）算点击，不算拖拽 —— 否则点选节点会误触发移动。 */
  const DRAG_THRESHOLD = 8;

  /** 拖拽时指针旁边那行字：让人在松手前就知道会发生什么。 */
  function dropLabel(hit, nodeById) {
    if (!hit) return '';
    if (hit.parentId === '__self__') return '不能放进自己的分支';
    if (hit.parentId === '__keep__') return '松手取消';
    const target = hit.parentId && hit.parentId !== '__sibling__'
      ? nodeById.get(String(hit.parentId))
      : null;
    if (target) return '成为「' + String(target.title || '') + '」的子节点';
    if (hit.parentId === '__sibling__') {
      const sibling = nodeById.get(String(hit.siblingId));
      if (sibling) return '插到「' + String(sibling.title || '') + '」' + (hit.after ? '后面' : '前面');
    }
    return '松手不动';
  }

  function clampZoom(value) {
    const z = Number(value);
    if (!Number.isFinite(z)) return 1;
    return Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, z));
  }

  /** 全部后代 id（不含自己），给 hitTest 判「拖进自己的子树」用。 */
  function descendantIds(nodes, id) {
    const byParent = new Map();
    for (let i = 0; i < nodes.length; i += 1) {
      const node = nodes[i];
      if (!node || node.parentId == null) continue;
      const key = String(node.parentId);
      if (!byParent.has(key)) byParent.set(key, []);
      byParent.get(key).push(String(node.id));
    }
    const out = [];
    const seen = new Set();
    const stack = (byParent.get(String(id)) || []).slice();
    while (stack.length) {
      const cur = stack.pop();
      if (seen.has(cur)) continue;
      seen.add(cur);
      out.push(cur);
      const kids = byParent.get(cur) || [];
      for (let i = 0; i < kids.length; i += 1) stack.push(kids[i]);
    }
    return out;
  }

  /**
   * R261 · 大纲只分两级：只有「卷」能收子节点（章是叶子，场景 / 设定也不能再挂）。
   * 只算当前视图里看得到的卷；旧数据的 kind 由 enrich 补好，没有就按章处理。
   */
  function childHostIds(nodes) {
    const hosts = new Set();
    for (let i = 0; i < (nodes || []).length; i += 1) {
      const node = nodes[i];
      if (node && String(node.kind || '') === 'volume') hosts.add(String(node.id));
    }
    return hosts;
  }

  /**
   * R269 · 旁注：挂在「章」后面的无边框子节点（kind === 'note' 且有 parentId）。
   * 它跟顶层那种带边框的「伏笔 / 设定」note 卡片不是一回事：画面上只有一行
   * 小字（没有底、没有描边、没有阴影），点一下就能直接打字。
   */
  function isAsideNode(node) {
    return !!node && String(node.kind || '') === 'note' && node.parentId != null && node.parentId !== '';
  }
  const NOTE_TITLE_MAX = 200;

  NW.OutlineCanvas = function OutlineCanvas(props) {
    const p = props || {};
    const nodes = Array.isArray(p.nodes) ? p.nodes : [];

    const nodeById = useMemo(() => {
      const map = new Map();
      for (let i = 0; i < nodes.length; i += 1) {
        const node = nodes[i];
        if (node && node.id != null) map.set(String(node.id), node);
      }
      return map;
    }, [nodes]);

    /**
     * 布局只在**结构**变化时重算（§3.9 第 3 条）。
     *
     * 摘要、绑定状态、字数这些内容变化不进这个 key，所以改它们不会让整棵树重新
     * 布局——250 个节点时这是「点一下详情面板」和「卡一下」的区别。
     */
    const structureKey = useMemo(() => {
      let key = '';
      for (let i = 0; i < nodes.length; i += 1) {
        const node = nodes[i];
        if (!node) continue;
        key +=
          [
            node.id, node.parentId, node.order, node.collapsed ? 1 : 0, node.title,
            node.kind || '', node.displaySummary || '',
          ].join('\u0001')
          + '\u0002';
      }
      return key;
    }, [nodes]);

    const stageRef = useRef(null);
    // R266：舞台宽。窄舞台（<520px，手机 / 极窄面板）走竖排树 —— 布局几何跟宽度
    // 走，所以宽度得先量出来再算布局；ResizeObserver 只在宽真的变了才更新 state。
    const [stageW, setStageW] = useState(0);
    useEffect(() => {
      const el = stageRef.current;
      if (!el) return undefined;
      const read = () => {
        const w = Math.round(el.clientWidth || 0);
        setStageW((prev) => (Math.abs(prev - w) > 1 ? w : prev));
      };
      read();
      let ro = null;
      if (typeof ResizeObserver === 'function') {
        ro = new ResizeObserver(read);
        ro.observe(el);
      }
      window.addEventListener('resize', read);
      return () => {
        if (ro) ro.disconnect();
        window.removeEventListener('resize', read);
      };
    }, []);
    const narrow = stageW > 0 && stageW < 520;

    const layout = useMemo(
      () => NW.outlineLayout.layoutTree(nodes, p.rootTitle, {
        rootless: p.scoped === true,
        vertical: narrow,
        width: stageW,
      }),
      // 故意只认结构签名：内容 patch 不该重排整棵树。
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [structureKey, p.rootTitle, p.scoped, narrow, stageW],
    );

    const layoutRef = useRef(layout);
    layoutRef.current = layout;
    const nodesRef = useRef(nodes);
    nodesRef.current = nodes;
    const nodeByIdRef = useRef(nodeById);
    nodeByIdRef.current = nodeById;

    // ---- 视口（缩放 + 平移）：纯 state，不落盘，notify() 重读也不会重置（U-9）----
    const [view, setView] = useState({ zoom: 1, x: 0, y: 0 });
    const viewRef = useRef(view);
    viewRef.current = view;
    const fittedRef = useRef(0);

    /**
     * 把视口摆回「整棵树」或「树放不下时最该看见的那张卡」。
     *
     * mode:
     *   · 'current'  —— 初次打开 / 切范围 / 点「适应」：树放不下时滚到「当前这一章」。
     *   · 'selected' —— 内容栏开合后的重新适配：滚到刚点的那张卡，别把它挤出屏幕。
     *   · 其它       —— 贴左上（树的起点）。
     * 桌面放得下时三种 mode 结果相同（都是整棵树居中），只有手机上才分叉。
     */
    const fitView = useCallback((mode) => {
      const el = stageRef.current;
      if (!el) return false;
      const w = el.clientWidth || 0;
      const hgt = el.clientHeight || 0;
      if (!w || !hgt) return false;
      const lay = layoutRef.current;
      const b = lay.bounds;
      // R266 · 竖排树（窄舞台）：每行占满舞台宽、只往下排，不需要横向适配 ——
      // 缩放恒为 1（除非手动放大过），横向居中；顶部贴齐。比舞台高时整页顶端
      // 对齐，只把「当前这一章 / 刚点的卡」滚到画面四成高处，不居中（居中会把
      // 上面几行推到看不见的地方）。
      if (lay.vertical) {
        const availH0 = Math.max(1, hgt - FIT_PAD_TOP - FIT_PAD_BOTTOM);
        const zoom0 = clampZoom(Math.min(1, w / Math.max(1, b.w)));
        const x0 = Math.round((w - b.w * zoom0) / 2 - b.x * zoom0);
        const topY = FIT_PAD_TOP - b.y * zoom0;
        const lowY = FIT_PAD_TOP + availH0 - (b.y + b.h) * zoom0;
        let y0 = topY;
        if (b.h * zoom0 > availH0) {
          const wantV = String(
            mode === 'selected' ? (p.selectedId || '')
              : mode === 'current' ? (p.currentNodeId || '') : '',
          );
          let focusV = null;
          if (wantV) {
            const rowsV = nodesRef.current;
            for (let i = 0; i < rowsV.length; i += 1) {
              const row = rowsV[i];
              if (!row) continue;
              if (String(row.id) === wantV || (row.chapter && String(row.chapter.id) === wantV)) {
                focusV = lay.boxes.get(String(row.id)) || null;
                if (focusV) break;
              }
            }
          }
          if (focusV && (focusV.y + focusV.h) * zoom0 > availH0 - 4) {
            // 只在这张卡本来就露不出来时才滚：它已经在首屏里（比如当前章就在最上面
            // 几行）就保持顶端对齐，免得把全书卡和卷卡顶到浮动工具条底下去。
            const yc = FIT_PAD_TOP + availH0 * 0.4 - (focusV.y + focusV.h / 2) * zoom0;
            y0 = Math.min(topY, Math.max(lowY, yc));
          }
        }
        setView({ zoom: zoom0, x: x0, y: Math.round(y0) });
        return true;
      }
      const zx = (w - FIT_PAD * 2) / Math.max(1, b.w);
      const availH = Math.max(1, hgt - FIT_PAD_TOP - FIT_PAD_BOTTOM);
      const zy = availH / Math.max(1, b.h);
      // 只看本章：内容少，允许放到 2.1，不然一小簇卡片漂在大画布中间；
      // 全书仍然克制，避免整张图看起来像放大镜。
      const want = Math.min(p.scoped ? 2.1 : 1.35, zx, zy);
      // R251：窄舞台（手机）上「适应」会把整棵树压到 40%——节点卡只剩 19px 高、
      // 按钮 9px，等于不可用。窄舞台给一个可读下限 0.8：树比屏幕宽就靠拖拽平移
      // 看剩下的（画布本来就支持平移）；手动「缩小」仍然能到 40%。
      const isNarrow = w < 520;
      const zoom = isNarrow ? Math.max(0.8, Math.min(want, ZOOM_MAX)) : clampZoom(want);
      const fitsX = b.w * zoom <= w - FIT_PAD * 2;
      const fitsY = b.h * zoom <= availH;
      // 树放不下时不能居中——居中会把根节点推到屏幕外。
      const minX = FIT_PAD - b.x * zoom;
      const maxX = w - FIT_PAD - (b.x + b.w) * zoom;
      const minY = FIT_PAD_TOP - b.y * zoom;
      const maxY = FIT_PAD_TOP + availH - (b.y + b.h) * zoom;
      // 放不下时 minX > maxX，合法区间是 [maxX, minX]（右对齐 … 左对齐）。
      const loX = Math.min(minX, maxX);
      const hiX = Math.max(minX, maxX);
      const loY = Math.min(minY, maxY);
      const hiY = Math.max(minY, maxY);
      let x = fitsX ? (w - b.w * zoom) / 2 - b.x * zoom : minX;
      let y = fitsY ? FIT_PAD_TOP + (availH - b.h * zoom) / 2 - b.y * zoom : minY;
      if (!fitsX || !fitsY) {
        const wantId = String(
          mode === 'selected' ? (p.selectedId || '')
            : mode === 'current' ? (p.currentNodeId || '')
              : '',
        );
        let focus = null;
        if (wantId) {
          const rows = nodesRef.current;
          for (let i = 0; i < rows.length; i += 1) {
            const row = rows[i];
            if (!row) continue;
            if (String(row.id) === wantId || (row.chapter && String(row.chapter.id) === wantId)) {
              focus = layoutRef.current.boxes.get(String(row.id)) || null;
              if (focus) break;
            }
          }
        }
        if (focus) {
          if (!fitsX) {
            x = Math.min(hiX, Math.max(loX, w * 0.5 - (focus.x + focus.w / 2) * zoom));
          }
          if (!fitsY) {
            y = Math.min(hiY, Math.max(loY, FIT_PAD_TOP + availH * 0.4 - (focus.y + focus.h / 2) * zoom));
          }
        }
      }
      setView({ zoom: zoom, x: Math.round(x), y: Math.round(y) });
      return true;
    }, [p.scoped, p.selectedId, p.currentNodeId]);

    /** 搜索命中后把某个节点移到画布中央，缩放保持不变。 */
    const centerOn = useCallback((id) => {
      const el = stageRef.current;
      const box = layoutRef.current.boxes.get(String(id));
      if (!el || !box) return;
      const w = el.clientWidth || 0;
      const hgt = el.clientHeight || 0;
      const zoom = viewRef.current.zoom;
      setSmooth(true);
      setView({
        zoom: zoom,
        x: Math.round(w / 2 - (box.x + box.w / 2) * zoom),
        y: Math.round(hgt / 2 - (box.y + box.h / 2) * zoom),
      });
      window.setTimeout(() => setSmooth(false), 280);
    }, []);

    /**
     * R269：「旁注」挂出来的是新的一列（横排）或新的一行（竖排），很可能落在视口外。
     * 只平移、不改缩放，把这张卡挪进可视区；已经看得见就什么都不做。
     */
    const ensureVisible = useCallback((id) => {
      const el = stageRef.current;
      const box = layoutRef.current.boxes.get(String(id));
      if (!el || !box) return;
      const w = el.clientWidth || 0;
      const hgt = el.clientHeight || 0;
      if (!w || !hgt) return;
      const v = viewRef.current;
      const left = box.x * v.zoom + v.x;
      const top = box.y * v.zoom + v.y;
      const right = (box.x + box.w) * v.zoom + v.x;
      const bottom = (box.y + box.h) * v.zoom + v.y;
      const padL = 24;
      const padT = 64; // 顶部浮动工具条
      const padB = 24;
      let dx = 0;
      let dy = 0;
      if (left < padL) dx = padL - left;
      else if (right > w - padL) dx = (w - padL) - right;
      if (top < padT) dy = padT - top;
      else if (bottom > hgt - padB) dy = (hgt - padB) - bottom;
      if (!dx && !dy) return;
      setSmooth(true);
      setView({ zoom: v.zoom, x: Math.round(v.x + dx), y: Math.round(v.y + dy) });
      window.setTimeout(() => setSmooth(false), 280);
    }, []);

    /** 方向键在树里移动：→ 子、← 父、↑↓ 兄弟，Enter 改名，Delete 删除。 */
    const onCanvasKeyDown = (ev) => {
      const tag = ev.target && ev.target.tagName ? String(ev.target.tagName).toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      const id = String(p.selectedId || '');
      const node = id ? nodeByIdRef.current.get(id) : null;
      if (ev.key === 'Escape') {
        if (typeof p.onSelect === 'function') p.onSelect('');
        return;
      }
      if (!node) return;
      const siblings = nodesRef.current.filter(
        (row) => row && String(row.parentId == null ? '' : row.parentId) === String(node.parentId == null ? '' : node.parentId),
      );
      const at = siblings.findIndex((row) => String(row.id) === String(node.id));
      if (ev.key === 'ArrowRight' && node.children && node.children.length) {
        ev.preventDefault();
        p.onSelect(String(node.children[0].id));
      } else if (ev.key === 'ArrowLeft' && node.parentId != null) {
        ev.preventDefault();
        p.onSelect(String(node.parentId));
      } else if (ev.key === 'ArrowUp' && at > 0) {
        ev.preventDefault();
        p.onSelect(String(siblings[at - 1].id));
      } else if (ev.key === 'ArrowDown' && at >= 0 && at < siblings.length - 1) {
        ev.preventDefault();
        p.onSelect(String(siblings[at + 1].id));
      } else if (ev.key === 'Enter') {
        ev.preventDefault();
        beginEdit(node);
      } else if (ev.key === 'Delete' || ev.key === 'Backspace') {
        ev.preventDefault();
        if (typeof p.onDelete === 'function') p.onDelete(node);
      }
    };

    // 数据到位后做一次「初始自适应居中」；之后结构怎么变都不再自动重排视口（U-9）。
    // R266：等舞台宽量出来再 fit —— 竖排布局的几何依赖舞台宽，首帧 stageW=0 时
    // 算出来的还是横向布局。横竖排切换（窄舞台进 / 出）时再 fit 一次；其它尺寸
    // 变化（桌面拖宿主面板）不打扰用户已经摆好的视口。
    const fittedModeRef = useRef('');
    useEffect(() => {
      if (!p.ready) return undefined;
      const sig = (p.scoped ? 'c' : 'b') + (narrow ? 'v' : 'h');
      if (fittedModeRef.current === sig && fittedRef.current >= 3) return undefined;
      if (!stageW) {
        if (fittedRef.current >= 3) return undefined;
        const wait = setTimeout(() => {
          const el = stageRef.current;
          const w2 = el ? Math.round(el.clientWidth || 0) : 0;
          fittedRef.current += 1;
          if (w2 > 0) setStageW(w2);
        }, 80);
        return () => clearTimeout(wait);
      }
      if (fitView('current')) {
        fittedRef.current = 3;
        fittedModeRef.current = sig;
        return undefined;
      }
      // 对话框刚弹出来时容器可能还没有尺寸，隔一帧再试（最多 3 次）。
      const timer = setTimeout(() => {
        fittedRef.current += 1;
        if (fitView('current')) fittedModeRef.current = sig;
      }, 60);
      return () => clearTimeout(timer);
    }, [p.ready, fitView, layout, stageW, narrow]);

    // 内容栏展开/收起会改变画布可用宽度。R246：不做「硬平移」——那会把根节点
    // 推出左边，或者让右侧节点钻到面板底下。改为带过渡的重新适配：缩放平滑变化，
    // 整张图始终完整落在剩下的画布里。
    const [smooth, setSmooth] = useState(false);
    const panSeqRef = useRef(0);
    useEffect(() => {
      if (!p.ready || !p.panSignal) return undefined;
      const seq = Number(p.panSignal.seq) || 0;
      if (!seq || seq === panSeqRef.current) return undefined;
      panSeqRef.current = seq;
      setSmooth(true);
      const timer = setTimeout(() => fitView('selected'), 24);
      const clear = setTimeout(() => setSmooth(false), 280);
      return () => {
        clearTimeout(timer);
        clearTimeout(clear);
      };
    }, [p.panSignal, p.ready, fitView]);

    // 全书 ↔ 只看本章 切换后，上一视图的缩放/平移不再适用：重新居中一次。
    // R262：首次挂载 / 首帧就绪时上面那支「初始自适应」已经居中过，这里不再排一次
    // 30ms 的重复自适应 —— 否则它在慢机上可能恰好落在一次拖拽的 pointerdown 与
    // pointerup 之间，悄悄改掉视口，落点判定跟着漂移（verify-r241-outline 的 U-5
    // 因此偶发失败过）。
    const lastScopedRef = useRef(p.scoped === true);
    useEffect(() => {
      if (!p.ready) return undefined;
      const nextScoped = p.scoped === true;
      if (nextScoped === lastScopedRef.current) return undefined;
      lastScopedRef.current = nextScoped;
      const timer = setTimeout(() => fitView('current'), 30);
      return () => clearTimeout(timer);
    }, [p.scoped, p.ready, fitView]);

    const zoomBy = useCallback((factor) => {
      const el = stageRef.current;
      const w = el ? el.clientWidth || 0 : 0;
      const hgt = el ? el.clientHeight || 0 : 0;
      setView((prev) => {
        const zoom = clampZoom(prev.zoom * factor);
        const k = zoom / prev.zoom;
        const cx = w / 2;
        const cy = hgt / 2;
        return { zoom: zoom, x: cx - (cx - prev.x) * k, y: cy - (cy - prev.y) * k };
      });
    }, []);

    // 滚轮缩放：必须用非 passive 的原生监听，否则 preventDefault 会被浏览器忽略，
    // 鼠标停在画布上滚一下会把整个对话框滚走。
    useEffect(() => {
      const el = stageRef.current;
      if (!el || typeof el.addEventListener !== 'function') return undefined;
      const onWheel = (ev) => {
        ev.preventDefault();
        const rect = el.getBoundingClientRect();
        const px = ev.clientX - rect.left;
        const py = ev.clientY - rect.top;
        const factor = Math.exp(-Number(ev.deltaY || 0) * 0.0015);
        setView((prev) => {
          const zoom = clampZoom(prev.zoom * factor);
          const k = zoom / prev.zoom;
          // 缩放时指针下面那个点保持不动。
          return { zoom: zoom, x: px - (px - prev.x) * k, y: py - (py - prev.y) * k };
        });
      };
      el.addEventListener('wheel', onWheel, { passive: false });
      return () => el.removeEventListener('wheel', onWheel);
    }, []);

    // ---- 拖拽 ------------------------------------------------------------------
    const dragRef = useRef(null);
    const [drag, setDrag] = useState(null);
    // 拖完松手后浏览器还会补一次 click；这次 click 只用来选中，不能再当成点击操作。
    const suppressClickRef = useRef(false);

    const toCanvasPoint = (clientX, clientY) => {
      const el = stageRef.current;
      const rect = el ? el.getBoundingClientRect() : { left: 0, top: 0 };
      const v = viewRef.current;
      return { x: (clientX - rect.left - v.x) / v.zoom, y: (clientY - rect.top - v.y) / v.zoom };
    };

    const startPan = (ev) => {
      const el = stageRef.current;
      if (!el) return;
      try {
        el.setPointerCapture(ev.pointerId);
      } catch (err) {
        /* 合成事件没有活动指针，捕获失败不影响本次拖拽 */
      }
      dragRef.current = {
        kind: 'pan',
        pointerId: ev.pointerId,
        startX: ev.clientX,
        startY: ev.clientY,
        origin: Object.assign({}, viewRef.current),
      };
    };

    const startNodeDrag = (ev, node) => {
      // 「只看本章」是一张只读结构的局部图：结构属于全书，在这里拖动会把章节从
      // 原来的分支里拽出来。这个视图只负责看和改内容，结构回全书拖。
      if (p.scoped) return;
      // 只有左键移动节点；中键留给平移（契约 L3-A7）。
      if (ev.button !== 0) return;
      const el = stageRef.current;
      if (!el) return;
      suppressClickRef.current = false;
      if (ev.preventDefault) ev.preventDefault();
      if (ev.stopPropagation) ev.stopPropagation();
      try {
        el.setPointerCapture(ev.pointerId);
      } catch (err) {
        /* 同上 */
      }
      dragRef.current = {
        kind: 'node',
        pointerId: ev.pointerId,
        id: String(node.id),
        title: String(node.title || ''),
        startX: ev.clientX,
        startY: ev.clientY,
        moved: false,
        descendants: descendantIds(nodesRef.current, String(node.id)),
      };
    };

    const onPointerMove = (ev) => {
      const st = dragRef.current;
      if (!st || st.pointerId !== ev.pointerId) return;
      if (st.kind === 'pan') {
        setView({
          zoom: st.origin.zoom,
          x: st.origin.x + (ev.clientX - st.startX),
          y: st.origin.y + (ev.clientY - st.startY),
        });
        return;
      }
      if (!st.moved) {
        const dist = Math.abs(ev.clientX - st.startX) + Math.abs(ev.clientY - st.startY);
        if (dist < DRAG_THRESHOLD) return;
        st.moved = true;
      }
      const point = toCanvasPoint(ev.clientX, ev.clientY);
      const hit = NW.outlineLayout.hitTest(layoutRef.current, point, st.id, st.descendants, childHostIds(nodesRef.current));
      // 拖拽期间只改本地 state，不写盘（U-4）。
      setDrag({
        id: st.id,
        x: point.x,
        y: point.y,
        hit: hit,
        title: st.title,
        label: dropLabel(hit, nodeByIdRef.current),
      });
    };

    /**
     * 收尾。`pointerup` / `pointercancel` / `lostpointercapture` 三个事件都要走这里
     * （U-3），否则拖到画布外松手会留下一个「卡住的拖拽态」——下一次点空白处会意外
     * 把节点甩过去。
     */
    const finishDrag = useCallback(
      async (ev, cancelled) => {
        const st = dragRef.current;
        if (!st) return;
        dragRef.current = null;
        const el = stageRef.current;
        try {
          if (el && el.releasePointerCapture) el.releasePointerCapture(st.pointerId);
        } catch (err) {
          /* 已经放掉了 */
        }
        if (st.kind === 'pan') return;
        const wasMoved = st.moved;
        setDrag(null);
        if (wasMoved) {
          suppressClickRef.current = true;
          // 浏览器补的 click 紧跟在 pointerup 后面；下一轮事件循环就恢复，
          // 免得拖完之后第一次正常点击被吞掉。
          setTimeout(() => { suppressClickRef.current = false; }, 0);
        }
        if (!wasMoved) {
          // 没移动过 = 点击 = 选中节点，不是移动。
          if (!cancelled && typeof p.onSelect === 'function') p.onSelect(st.id);
          return;
        }
        if (cancelled) return;
        // 松手位置在画布外 = 取消，不写盘（节点留在原处）。
        const rect = el ? el.getBoundingClientRect() : null;
        if (
          rect
          && (ev.clientX < rect.left
            || ev.clientX > rect.right
            || ev.clientY < rect.top
            || ev.clientY > rect.bottom)
        ) {
          return;
        }
        const point = toCanvasPoint(ev.clientX, ev.clientY);
        const hit = NW.outlineLayout.hitTest(layoutRef.current, point, st.id, st.descendants, childHostIds(nodesRef.current));
        // 没对准明确的落点：松手 = 取消，结构保持原样。这是 R245 之前
        // 「轻轻一拖就整棵树重排」的修复点。
        if (!hit || hit.parentId === '__keep__') return;
        if (hit.parentId === '__self__') {
          if (typeof p.onToast === 'function') {
            p.onToast('不能把节点拖进它自己的分支里', 'warn');
          }
          return;
        }
        let parentId = hit.parentId;
        let orderIndex = hit.orderIndex;
        if (parentId === '__sibling__') {
          const insert = NW.outlineLayout.siblingInsert(
            nodesRef.current,
            hit.siblingId,
            hit.after,
          );
          parentId = insert.parentId;
          orderIndex = insert.orderIndex;
        }
        // R261：只有「卷」能收子节点，并且卷下面只能放「章」。提前拦下，
        // 别等写完盘被 db 拒绝才回弹。
        if (parentId != null) {
          const parentNode = nodeByIdRef.current.get(String(parentId));
          const movingNode = nodeByIdRef.current.get(st.id);
          const parentKind = parentNode ? String(parentNode.kind || '') : '';
          const movingKind = movingNode ? String(movingNode.kind || '') : '';
          if (parentKind !== 'volume' || movingKind !== 'chapter') {
            if (typeof p.onToast === 'function') {
              p.onToast('这个位置放不下，节点已回到原处', 'warn');
            }
            return;
          }
        }
        try {
          // 拖入折叠节点前先展开（U-6）——否则节点落进去就看不见了。
          if (hit.expandId) {
            const target = nodeByIdRef.current.get(String(hit.expandId));
            if (target && target.collapsed === true && typeof p.onExpand === 'function') {
              await p.onExpand(String(hit.expandId));
            }
          }
          if (typeof p.onMove !== 'function') return;
          const ok = await p.onMove(st.id, parentId, orderIndex);
          if (ok === false) {
            const intoSelf = parentId != null && st.descendants.indexOf(String(parentId)) >= 0;
            if (typeof p.onToast === 'function') {
              p.onToast(
                intoSelf ? '不能把节点拖进它自己的分支里' : '这个位置放不下，节点已回到原处',
                'warn',
              );
            }
          }
        } catch (err) {
          if (typeof p.onToast === 'function') p.onToast('移动大纲失败', 'error');
        }
      },
      [p],
    );

    const onStagePointerDown = (ev) => {
      const target = ev.target;
      if (
        target
        && target.closest
        && target.closest(
          '.nw-outline-node, .nw-outline-root, .nw-outline-tools, button, input, textarea, select, a',
        )
      ) {
        return;
      }
      // 左键拖空白 / 中键都是平移（L3-A7）；中键默认会开自动滚动，拦掉。
      if (ev.button === 0 || ev.button === 1) {
        ev.preventDefault();
        startPan(ev);
      }
    };

    const onStageDoubleClick = (ev) => {
      if (p.scoped) return;
      const target = ev.target;
      if (
        target
        && target.closest
        && target.closest(
          '.nw-outline-node, .nw-outline-root, .nw-outline-links, .nw-outline-tools, button, input, textarea, select',
        )
      ) {
        return;
      }
      if (typeof p.onCreateRoot === 'function') p.onCreateRoot();
    };

    // ---- 节点标题双击编辑 ------------------------------------------------------
    const [editingId, setEditingId] = useState('');
    const [editText, setEditText] = useState('');
    // R255：哪张卡的操作条刚被点过（点完就收，指针离开这张卡才复位）。
    const [actsHiddenFor, setActsHiddenFor] = useState('');
    // R247：搜索 / 状态图例 / 键盘导航。搜索只做「定位并压暗其它卡」，不改结构。
    const [query, setQuery] = useState('');
    const [legendState, setLegendState] = useState('');
    const currentId = String(p.currentNodeId || '');
    const queryNorm = String(query || '').trim().toLowerCase();
    const matchIds = useMemo(() => {
      if (!queryNorm) return null;
      const set = new Set();
      for (let i = 0; i < nodes.length; i += 1) {
        const node = nodes[i];
        if (!node) continue;
        const hay = (String(node.title || '') + ' ' + String(node.displaySummary || '')).toLowerCase();
        if (hay.indexOf(queryNorm) >= 0) set.add(String(node.id));
      }
      return set;
    }, [nodes, queryNorm]);
    const searchHit = matchIds ? matchIds.size : 0;

    // R269：旁注按 Esc 是「取消」而不是「提交」——blur 由浏览器同步触发，先记个标记。
    const cancelEditRef = useRef(false);

    /** R269：旁注清空了没有内容可留，直接删掉（新建后没打字就失焦 / 按 Esc）。 */
    const dropEmptyAside = (node) => {
      if (!node || !isAsideNode(node)) return;
      if (typeof p.onDeleteNote === 'function') p.onDeleteNote(node, { quiet: true });
    };

    const beginEdit = (node) => {
      cancelEditRef.current = false;
      setEditingId(String(node.id));
      setEditText(String(node.title || ''));
    };

    const commitEdit = () => {
      const id = editingId;
      if (!id) return;
      const cancelled = cancelEditRef.current;
      cancelEditRef.current = false;
      const text = String(editText || '').trim();
      setEditingId('');
      const node = nodeByIdRef.current.get(id);
      if (!node) return;
      // R269 · 旁注：Esc 取消（新建的空旁注直接丢弃）；清空 = 删除，不需要确认；
      // 其余情况跟卡片标题一样走 onRename。
      if (isAsideNode(node)) {
        if (cancelled) {
          if (!String(node.title || '').trim()) dropEmptyAside(node);
          return;
        }
        if (!text) {
          dropEmptyAside(node);
          return;
        }
        if (text === String(node.title || '').trim()) return;
        if (typeof p.onRename === 'function') p.onRename(id, text);
        return;
      }
      if (!text) {
        if (typeof p.onToast === 'function') p.onToast('标题不能为空', 'warn');
        return;
      }
      if (text === String(node.title || '')) return;
      if (typeof p.onRename === 'function') p.onRename(id, text);
    };

    // R269 · 从画布外面（「本章骨架」工作台 / 节点内容栏）新建旁注后，把输入框直接
    // 挂到新节点上：p.editSeq 每变一次就重新认一次节点（同一个节点也能再次聚焦）。
    useEffect(() => {
      const wantId = String(p.editId || '');
      if (!wantId) return;
      const node = nodeByIdRef.current.get(wantId);
      if (!node || !isAsideNode(node)) return;
      cancelEditRef.current = false;
      setEditingId(wantId);
      setEditText(String(node.title || ''));
    }, [p.editId, p.editSeq]);

    // ---- 渲染 ------------------------------------------------------------------
    const chapterOptions = (Array.isArray(p.chapters) ? p.chapters : [])
      .slice()
      .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0)
        || String(a.id).localeCompare(String(b.id)));
    const cards = [];
    layout.boxes.forEach((box, id) => {
      const key = String(id);
      const node = nodeById.get(key);
      if (!node) return;
      const isEditing = editingId === key;
      const aside = isAsideNode(node);
      // R269 · 旁注：无边框的一行小字。点一下直接进入输入（不选中、不开右侧面板），
      // 回车 / 失焦保存，Esc 取消，清空即删。悬停只露一颗「×」。
      if (aside) {
        const asideText = String(node.title || '');
        cards.push(
          h(
            'div',
            {
              key: key,
              className: 'nw-outline-node nw-outline-note',
              'data-depth': String(box.depth),
              'data-selected': p.selectedId === key ? '1' : '0',
              'data-kind': 'note',
              'data-match': !matchIds || matchIds.has(key) ? '1' : '0',
              'data-emph': '1',
              'data-editing': isEditing ? '1' : '0',
              'data-acts': 'side',
              'data-acts-hidden': actsHiddenFor === key ? '1' : '0',
              style: {
                left: box.x + 'px',
                top: box.y + 'px',
                width: box.w + 'px',
                height: box.h + 'px',
              },
              onClick: (ev) => {
                if (suppressClickRef.current) {
                  suppressClickRef.current = false;
                  return;
                }
                if (ev && ev.stopPropagation) ev.stopPropagation();
                if (editingId === key) return;
                beginEdit(node);
              },
              onDoubleClick: (ev) => {
                ev.stopPropagation();
                if (editingId !== key) beginEdit(node);
              },
              onPointerEnter: () => {
                if (actsHiddenFor) setActsHiddenFor('');
              },
            },
            isEditing
              ? h('input', {
                  className: 'nw-input nw-outline-edit nw-outline-note-edit',
                  value: editText,
                  maxLength: NOTE_TITLE_MAX,
                  autoFocus: true,
                  spellCheck: false,
                  placeholder: '写点什么，回车保存',
                  'aria-label': '旁注内容',
                  onChange: (ev) => setEditText(ev.target.value),
                  onClick: (ev) => ev.stopPropagation(),
                  onBlur: commitEdit,
                  onPointerDown: (ev) => ev.stopPropagation(),
                  onDoubleClick: (ev) => ev.stopPropagation(),
                  onKeyDown: (ev) => {
                    // 中文输入法选词时的回车不算「保存」。
                    if (ev.key === 'Enter' && !(ev.nativeEvent && ev.nativeEvent.isComposing) && ev.keyCode !== 229) {
                      ev.preventDefault();
                      commitEdit();
                    } else if (ev.key === 'Escape') {
                      ev.preventDefault();
                      cancelEditRef.current = true;
                      if (ev.currentTarget && ev.currentTarget.blur) ev.currentTarget.blur();
                    }
                  },
                })
              : asideText
                ? h('span', { className: 'nw-outline-note-text', title: asideText }, asideText)
                : h('span', { className: 'nw-outline-note-ph' }, '点这里写旁注…'),
            isEditing
              ? null
              : h(
                  'div',
                  {
                    className: 'nw-outline-actions nw-outline-note-actions',
                    onPointerDown: (ev) => ev.stopPropagation(),
                    onClick: (ev) => ev.stopPropagation(),
                  },
                  h(
                    'button',
                    {
                      type: 'button',
                      className: 'nw-outline-act',
                      'data-act': 'delete-note',
                      title: '删掉这条旁注',
                      'aria-label': '删掉这条旁注',
                      onClick: (ev) => {
                        if (ev && ev.stopPropagation) ev.stopPropagation();
                        setActsHiddenFor(key);
                        if (typeof p.onDeleteNote === 'function') p.onDeleteNote(node);
                      },
                    },
                    NW.icon('x', { size: 12 }),
                  ),
                ),
          ),
        );
        return;
      }
      let dropKind = '';
      if (drag && drag.hit) {
        if (drag.hit.parentId === key) dropKind = 'child';
        else if (drag.hit.siblingId === key) dropKind = drag.hit.after ? 'after' : 'before';
      }
      const chapter = node.chapter || null;
      const words = chapter ? Number(chapter.wordCount) || 0 : 0;
      const kind = String(node.kind || 'chapter');
      const canBind = kind === 'chapter' || kind === 'scene';
      const state = String(node.state || (words > 0 ? 'writing' : 'todo'));
      const stateText = state === 'done' ? '已写' : (state === 'writing' ? '在写' : '待写');
      const matched = !matchIds || matchIds.has(key);
      const legendMatched = !legendState || legendState === state;
      const chapterIndex = chapter
        ? chapterOptions.findIndex((row) => String(row.id) === String(chapter.id)) + 1
        : 0;
      const shortWords = words >= 10000
        ? (words / 10000).toFixed(1) + '万'
        : String(words);
      let metaText = '';
      if (kind === 'volume') {
        const ids = new Set([key].concat(descendantIds(nodes, key)));
        let sum = 0;
        nodes.forEach((row) => {
          if (!row || !row.chapter || !ids.has(String(row.id))) return;
          sum += Number(row.chapter.wordCount) || 0;
        });
        metaText = '卷 · ' + (Number(node.descendantCount) || 0) + ' 章'
          + (sum > 0 ? ' · ' + (NW.fmtWords ? NW.fmtWords(sum) : sum) + '字' : '');
      } else if (kind === 'note') {
        metaText = '设定';
      } else if (node.bindState === 'bound' && chapter) {
        metaText = (chapterIndex > 0 ? '第' + chapterIndex + '章 · ' : '')
          + (words > 0 ? shortWords + '字' : '正文待写');
      } else if (node.bindState === 'orphan') {
        metaText = '章节已删';
      } else if (kind === 'scene') {
        metaText = '场景 · 未绑定';
      } else {
        metaText = '未绑定';
      }
      const summaryText = String(node.displaySummary || '').trim()
        || (kind === 'volume'
          ? (Number(node.descendantCount) || 0) + ' 章'
          : node.bindState === 'orphan'
            ? '章节已删除'
            : node.bindState === 'bound'
              ? '章节还没有简介'
              : kind === 'note'
                ? '伏笔 / 设定，不绑章节'
                : '点开写摘要');
      cards.push(
        h(
          'div',
          {
            key: key,
            className: 'nw-outline-node',
            'data-depth': String(box.depth),
            'data-selected': p.selectedId === key ? '1' : '0',
            'data-bind': String(node.bindState || 'unbound'),
            'data-kind': kind,
            'data-state': state,
            'data-written': chapter ? (words > 0 ? '1' : '0') : '',
            'data-current': currentId && (String(node.id) === currentId || (chapter && String(chapter.id) === currentId)) ? '1' : '0',
            'data-match': matched ? '1' : '0',
            'data-emph': legendMatched ? '1' : '0',
            'data-drop': dropKind,
            'data-dragging': drag && drag.id === key ? '1' : '0',
            // R266：竖排树里所有操作条一律挂在卡片下方——挂在上方会撞上「全书卡」自己那条
        // 常显的操作条（它就在下一行的行距里），两条叠在同一块右对齐区域里分不清。
        'data-acts': (layout.vertical || (view.y + box.y * view.zoom) < 64) ? 'below' : 'above',
            // R255：三颗按钮点完就收。指针常常还停在条子上，光靠 :hover 会让它
            // 一直挂着，所以点完给这颗节点挂个标记，指针离开这张卡再撤销。
            'data-acts-hidden': actsHiddenFor === key ? '1' : '0',
            style: {
              left: box.x + 'px',
              top: box.y + 'px',
              width: box.w + 'px',
              height: box.h + 'px',
            },
            onClick: () => {
              // 拖完松手后浏览器补的那一次 click 只清标记，不再触发一次选中。
              if (suppressClickRef.current) {
                suppressClickRef.current = false;
                return;
              }
              if (typeof p.onSelect === 'function') p.onSelect(key);
            },
            onDoubleClick: (ev) => {
              ev.stopPropagation();
              beginEdit(node);
            },
            // R255: 复位的时机是「指针重新进到某张卡里」，不是「离开」——
            // 点完按钮那一刻布局常常会动（新节点插进来），指针可能被判成先
            // 离开再回来，条子就反弹。用 enter 复位，点完这一下一定收得掉，
            // 下次再移进来才重新展开。
            onPointerEnter: () => {
              if (actsHiddenFor) setActsHiddenFor('');
            },
          },
          h(
            'div',
            { className: 'nw-outline-row' },
            h('span', { className: 'nw-outline-dot', 'data-state': state, 'aria-hidden': 'true' }),
            currentId && (String(node.id) === currentId || (chapter && String(chapter.id) === currentId))
              ? h('span', { className: 'nw-outline-current' }, '当前')
              : null,
            isEditing
              ? h('input', {
                  className: 'nw-input nw-outline-edit',
                  value: editText,
                  maxLength: 80,
                  autoFocus: true,
                  spellCheck: false,
                  'aria-label': '节点标题',
                  onChange: (ev) => setEditText(ev.target.value),
                  onBlur: commitEdit,
                  onPointerDown: (ev) => ev.stopPropagation(),
                  onDoubleClick: (ev) => ev.stopPropagation(),
                  onKeyDown: (ev) => {
                    if (ev.key === 'Enter' && !(ev.nativeEvent && ev.nativeEvent.isComposing) && ev.keyCode !== 229) {
                      ev.preventDefault();
                      commitEdit();
                    } else if (ev.key === 'Escape') {
                      ev.preventDefault();
                      if (ev.currentTarget && ev.currentTarget.blur) ev.currentTarget.blur();
                    }
                  },
                })
              : h(
                  'span',
                  { className: 'nw-outline-title', title: String(node.title || '') },
                  String(node.title || ''),
                ),
            h(
              'span',
              {
                className: 'nw-outline-meta nw-outline-badge',
                'data-kind': kind,
                title: metaText,
              },
              metaText,
            ),
          ),
          h(
            'div',
            { className: 'nw-outline-sub' },
            h('span', { className: 'nw-outline-state', 'data-state': state }, stateText),
            h(
              'span',
              {
                className: 'nw-outline-summary',
                'data-empty': String(node.displaySummary || '').trim() ? '0' : '1',
                title: summaryText,
              },
              summaryText,
            ),
          ),
          // 【U-7】折叠按钮按 hasChildren 渲染，不看 collapsed —— 叶子节点上留一个
          // 点不动的「展开」是纯噪音。
          node.hasChildren === true && !p.scoped
            ? h(
                'button',
                {
                  type: 'button',
                  className: 'nw-outline-fold',
                  'data-collapsed': node.collapsed === true ? '1' : '0',
                  title: node.collapsed === true ? '展开这一支' : '折叠这一支',
                  'aria-label': node.collapsed === true ? '展开这一支' : '折叠这一支',
                  onPointerDown: (ev) => ev.stopPropagation(),
                  onClick: (ev) => {
                    ev.stopPropagation();
                    if (typeof p.onToggleCollapse === 'function') {
                      p.onToggleCollapse(key, node.collapsed !== true);
                    }
                  },
                },
                node.collapsed === true
                  ? '+' + (Number(node.descendantCount) || 0)
                  : '−',
              )
            : null,
          // 拖动把手：只有它能把节点拖去改层级。整张卡片按下只负责选中，
          // 避免「想点一下却把节点甩到别处」。
          p.scoped
            ? null
            : h(
                'span',
                {
                  className: 'nw-outline-grip',
                  role: 'button',
                  tabIndex: 0,
                  title: '拖动改层级',
                  'aria-label': '拖动改层级',
                  onPointerDown: (ev) => startNodeDrag(ev, node),
                  onClick: (ev) => ev.stopPropagation(),
                  onDoubleClick: (ev) => ev.stopPropagation(),
                },
                '⠿',
              ),
          h(
            'div',
            {
              className: 'nw-outline-actions',
              onPointerDown: (ev) => ev.stopPropagation(),
              onClick: (ev) => ev.stopPropagation(),
            },
            // R263 · 卡片上的加号只表示「加子节点」：只有能收子节点的「卷」才给加号
            // （点了在卷下新建一章）。「章」是叶子，不再挂加号；「在它后面接下一章」
            // 是同级的另一回事，走顶部工具条的「新建下一章」按钮。
            kind === 'volume'
              ? h(
                  'button',
                  {
                    type: 'button',
                    className: 'nw-outline-act',
                    'data-act': 'add',
                    title: '在卷下新建一章',
                    'aria-label': '在卷下新建一章',
                    onClick: async (ev) => {
                      if (ev && ev.stopPropagation) ev.stopPropagation();
                      setActsHiddenFor(key);
                      if (p.busy || typeof p.onAddChild !== 'function') return;
                      const created = await p.onAddChild(key);
                      if (created && created.id != null) {
                        setEditingId(String(created.id));
                        setEditText(String(created.title || ''));
                      }
                    },
                  },
                  NW.icon('plus', { size: 14 }),
                  h('span', null, '加章'),
                )
              : null,
            // R269 · 章后面可以挂「旁注」：一条无边框的小字，建好就直接进入输入状态。
            kind === 'chapter' && typeof p.onAddNote === 'function'
              ? h(
                  'button',
                  {
                    type: 'button',
                    className: 'nw-outline-act',
                    'data-act': 'add-note',
                    title: '在章后面加一条旁注（无边框，可直接输入）',
                    'aria-label': '加一条旁注',
                    onClick: async (ev) => {
                      if (ev && ev.stopPropagation) ev.stopPropagation();
                      setActsHiddenFor(key);
                      if (p.busy) return;
                      const created = await p.onAddNote(key);
                      if (created && created.id != null) {
                        cancelEditRef.current = false;
                        setEditingId(String(created.id));
                        setEditText(String(created.title || ''));
                        // 新旁注那一列 / 那一行可能落在视口外：等布局重算完把它挪进来。
                        const newId = String(created.id);
                        window.setTimeout(() => ensureVisible(newId), 90);
                        window.setTimeout(() => ensureVisible(newId), 360);
                      }
                    },
                  },
                  NW.icon('pencil', { size: 14 }),
                  h('span', null, '旁注'),
                )
              : null,
            h(
              'label',
              {
                className: 'nw-outline-act nw-outline-act-bind',
                title: canBind ? '关联章节' : '关联章节（会把这个节点改成「章」）',
                onPointerDown: (ev) => ev.stopPropagation(),
                onClick: (ev) => ev.stopPropagation(),
              },
              NW.icon('book', { size: 14 }),
              h('span', null, '关联'),
              h(
                'select',
                {
                  className: 'nw-outline-bindselect',
                  'aria-label': '关联章节',
                  value: chapter ? String(chapter.id) : '',
                  disabled: !!p.busy,
                  onChange: (ev) => {
                    ev.stopPropagation();
                    setActsHiddenFor(key);
                    if (typeof p.onBindChapter === 'function') {
                      p.onBindChapter(key, ev.target.value === '' ? null : ev.target.value);
                    }
                  },
                  onClick: (ev) => ev.stopPropagation(),
                },
                h('option', { value: '' }, '不关联章节'),
                chapterOptions.map((row, index) =>
                  h(
                    'option',
                    { key: String(row.id), value: String(row.id) },
                    NW.chapterLabel
                      ? NW.chapterLabel(row, index + 1)
                      : '第 ' + (index + 1) + ' 章 · ' + String(row.title || '未命名章节'),
                  ),
                ),
              ),
            ),
            h(
              'button',
              {
                type: 'button',
                className: 'nw-outline-act',
                'data-act': 'delete',
                title: '删除节点',
                'aria-label': '删除节点',
                onClick: (ev) => {
                  if (ev && ev.stopPropagation) ev.stopPropagation();
                  setActsHiddenFor(key);
                  if (typeof p.onDelete === 'function') p.onDelete(node);
                },
              },
              NW.icon('trash', { size: 14 }),
              h('span', null, '删除'),
            ),
          ),
        ),
      );
    });

    const linkPaths = layout.links.map((link) =>
      h('path', {
        key: String(link.id),
        // R269：通向旁注的连线挂 .nw-outline-link-note（更轻的一根线：旁注是批注，不是结构）。
        className: 'nw-outline-link' + (link.note ? ' nw-outline-link-note' : ''),
        'data-note': link.note ? '1' : '0',
        // 竖排树的连线是「竖轨」：路径在布局层就算好了（分段绘制，不叠色）。
        d: link.d || NW.outlineLayout.bezierPath(link.from, link.to),
      }),
    );

    const rootStats = useMemo(() => {
      const seen = new Set();
      let words = 0;
      for (let i = 0; i < nodes.length; i += 1) {
        const row = nodes[i];
        if (!row || !row.chapter) continue;
        const key = String(row.chapter.id);
        if (seen.has(key)) continue;
        seen.add(key);
        words += Number(row.chapter.wordCount) || 0;
      }
      return { chapters: seen.size, words: words };
    }, [nodes]);

    const plane = h(
      'div',
      {
        className: 'nw-outline-plane' + (smooth ? ' is-animating' : ''),
        style: {
          transform:
            'translate(' + view.x + 'px,' + view.y + 'px) scale(' + view.zoom + ')',
        },
      },
      h(
        'svg',
        {
          className: 'nw-outline-links',
          width: Math.max(1, layout.width),
          height: Math.max(1, layout.height),
          viewBox: '0 0 ' + Math.max(1, layout.width) + ' ' + Math.max(1, layout.height),
        },
        linkPaths,
      ),
      layout.root
        ? h(
            'div',
            {
              className: 'nw-outline-root',
              style: {
                left: layout.root.x + 'px',
                top: layout.root.y + 'px',
                width: layout.root.w + 'px',
                height: layout.root.h + 'px',
              },
              title: layout.root.title,
              'data-meta': rootStats.chapters + ' 章 · ' + (NW.fmtWords ? NW.fmtWords(rootStats.words) : rootStats.words) + '字',
              // R266：竖排树里全书卡在最上面一行，操作条挂在它下方（上方是工具条）。
              'data-acts': layout.vertical ? 'below' : '',
              'data-acts-hidden': actsHiddenFor === '__root__' ? '1' : '0',
              onPointerEnter: () => {
                if (actsHiddenFor) setActsHiddenFor('');
              },
            },
            h('span', { className: 'nw-outline-roottitle' }, layout.root.title),
            // R264 · 卷不是必须的：全书卡自己也是「父节点」，悬停露出加号，
            // 点了直接在根上新建一章（顶层章）；全书下可以同时有卷和章。
            p.scoped
              ? null
              : h(
                  'div',
                  {
                    className: 'nw-outline-actions nw-outline-root-actions',
                    onPointerDown: (ev) => ev.stopPropagation(),
                    onClick: (ev) => ev.stopPropagation(),
                  },
                  h(
                    'button',
                    {
                      type: 'button',
                      className: 'nw-outline-act',
                      'data-act': 'add-root',
                      title: '在全书下新建一章',
                      'aria-label': '在全书下新建一章',
                      onClick: async (ev) => {
                        if (ev && ev.stopPropagation) ev.stopPropagation();
                        setActsHiddenFor('__root__');
                        if (p.busy || typeof p.onCreateRoot !== 'function') return;
                        const created = await p.onCreateRoot();
                        if (created && created.id != null) {
                          setEditingId(String(created.id));
                          setEditText(String(created.title || ''));
                        }
                      },
                    },
                    NW.icon('plus', { size: 14 }),
                    h('span', null, '加章'),
                  ),
                ),
          )
        : null,
      cards,
      drag
        ? h(
            'div',
            {
              className: 'nw-outline-ghost',
              style: { left: Math.round(drag.x) + 'px', top: Math.round(drag.y - 17) + 'px' },
            },
            drag.title,
          )
        : null,
      drag && drag.label
        ? h(
            'div',
            {
              className: 'nw-outline-drop',
              'data-keep': drag.hit && drag.hit.parentId === '__keep__' ? '1' : '0',
              style: { left: Math.round(drag.x) + 14 + 'px', top: Math.round(drag.y) + 12 + 'px' },
            },
            drag.label,
          )
        : null,
    );

    const [unboundOpen, setUnboundOpen] = useState(false);
    const unboundChapters = Array.isArray(p.unboundChapters) ? p.unboundChapters : [];

    const selectedNode = p.selectedId ? nodeById.get(String(p.selectedId)) : null;
    const tools = h(
      'div',
      { className: 'nw-outline-tools' },
      p.scoped
        ? null
        : (() => {
            // R261 · 两级大纲：选中卷 → 在卷下新建章；选中章 → 在它后面接下一章；
            // 选中场景 / 设定（旧数据）或没选中 → 新建顶层节点。
            const selKind = selectedNode ? String(selectedNode.kind || 'chapter') : '';
            const underVolume = selKind === 'volume' && typeof p.onAddChild === 'function';
            const nextChapter = selKind === 'chapter' && typeof p.onAddNext === 'function';
            return NW.ui.btn({
              kind: 'primary',
              className: 'nw-omp-primary',
              disabled: !!p.busy,
              title: underVolume
                ? '在「' + String(selectedNode.title || '未命名') + '」下新建一章'
                : nextChapter
                  ? '在选中的章后面接一章（同级）'
                  : '新建一部顶层章（不用先建卷）',
              onClick: () => {
                if (underVolume) {
                  p.onAddChild(String(selectedNode.id));
                  return;
                }
                if (nextChapter) {
                  p.onAddNext(String(selectedNode.id));
                  return;
                }
                if (typeof p.onCreateRoot === 'function') p.onCreateRoot();
              },
              children: [
                NW.icon('plus', { size: 13 }),
                h('span', null, underVolume ? '在卷下加章' : nextChapter ? '新建下一章' : '新建顶层章'),
              ],
            });
          })(),
      p.scoped ? null : h('span', { className: 'nw-outline-toolsep' }),
      h('input', {
        className: 'nw-input nw-outline-search',
        value: query,
        placeholder: '搜索标题 / 摘要',
        'aria-label': '搜索大纲节点',
        spellCheck: false,
        onChange: (ev) => setQuery(ev.target.value),
        onKeyDown: (ev) => {
          if (ev.key !== 'Enter') return;
          ev.preventDefault();
          if (!matchIds || !matchIds.size) return;
          const first = Array.from(matchIds)[0];
          if (typeof p.onSelect === 'function') p.onSelect(first);
          // 选中会打开内容栏并触发一次重新适配；等它落定后再居中，避免被覆盖。
          setTimeout(() => centerOn(first), 80);
        },
      }),
      queryNorm
        ? h('span', { className: 'nw-outline-searchhit', 'data-empty': searchHit ? '0' : '1' }, searchHit ? searchHit + ' 个' : '无匹配')
        : null,
      h('span', { className: 'nw-outline-toolsep' }),
      NW.ui.btn({ onClick: () => zoomBy(1 / ZOOM_STEP), title: '缩小', children: '−' }),
      h('span', { className: 'nw-outline-zoom' }, Math.round(view.zoom * 100) + '%'),
      NW.ui.btn({ onClick: () => zoomBy(ZOOM_STEP), title: '放大', children: '+' }),
      NW.ui.btn({ onClick: () => fitView('current'), title: '让整棵树回到窗口里', children: '适应' }),
      h(
        'span',
        {
          className: 'nw-outline-help',
          role: 'img',
          'aria-label': '操作提示',
          title: p.scoped
            ? '点节点看内容 · 方向键换节点 · 拖空白平移 · 滚轮缩放'
            : '拖卡片左侧把手改层级 · 点节点打开内容 · 方向键换节点 · 拖空白平移 · 滚轮缩放',
        },
        '?',
      ),
    );

    // R265 · 图例从工具条里搬出来，单独停在画布左下角：工具条只留「新建 / 搜索 / 缩放」，
    // 三种状态点更像一张放在桌角的色标，不再和主按钮抢宽度。
    const legend = h(
      'div',
      { className: 'nw-outline-legend', role: 'group', 'aria-label': '按写作状态筛选' },
      h('span', { className: 'nw-outline-legendcap', 'aria-hidden': 'true' }, '状态'),
      [
        ['done', '已写'],
        ['writing', '在写'],
        ['todo', '待写'],
      ].map((pair) => h(
        'button',
        {
          key: pair[0],
          type: 'button',
          className: 'nw-outline-legenditem',
          'data-state': pair[0],
          'data-on': legendState === pair[0] ? '1' : '0',
          title: '只看' + pair[1] + '（再点一次取消）',
          onClick: () => setLegendState((prev) => (prev === pair[0] ? '' : pair[0])),
        },
        h('span', { className: 'nw-outline-dot', 'data-state': pair[0], 'aria-hidden': 'true' }),
        pair[1],
      )),
    );

    const unboundChip = unboundChapters.length
      ? h(
          'div',
          { className: 'nw-outline-unbound' },
          h(
            'button',
            {
              type: 'button',
              className: 'nw-outline-unboundbtn',
              'data-open': unboundOpen ? '1' : '0',
              onClick: (ev) => {
                ev.stopPropagation();
                setUnboundOpen((v) => !v);
              },
            },
            NW.icon('book', { size: 13 }),
            h('span', null, unboundChapters.length + ' 章未进大纲'),
            NW.icon('chevdown', { size: 12 }),
          ),
          unboundOpen
            ? h(
                'div',
                {
                  className: 'nw-outline-unboundpop',
                  onPointerDown: (ev) => ev.stopPropagation(),
                  onClick: (ev) => ev.stopPropagation(),
                },
                h(
                  'div',
                  { className: 'nw-outline-unboundhead' },
                  h('strong', null, '还没进大纲的章节'),
                  h(
                    'button',
                    {
                      type: 'button',
                      className: 'nw-outline-unboundall',
                      disabled: !!p.busy,
                      onClick: async () => {
                        if (typeof p.onImportChapters === 'function') await p.onImportChapters();
                        setUnboundOpen(false);
                      },
                    },
                    '全部导入',
                  ),
                ),
                h(
                  'div',
                  { className: 'nw-outline-unboundlist' },
                  unboundChapters.slice(0, 30).map((row) =>
                    h(
                      'button',
                      {
                        key: String(row.id),
                        type: 'button',
                        className: 'nw-outline-unboundrow',
                        disabled: !!p.busy,
                        onClick: async () => {
                          if (typeof p.onAttachChapter === 'function') await p.onAttachChapter(String(row.id));
                          setUnboundOpen(false);
                        },
                      },
                      h('span', null, String(row.title || '未命名章节')),
                      h('em', null, '补进'),
                    ),
                  ),
                ),
                unboundChapters.length > 30
                  ? h('div', { className: 'nw-outline-unboundmore' }, '还有 ' + (unboundChapters.length - 30) + ' 章，点「全部导入」')
                  : null,
              )
            : null,
        )
      : null;

    return h(
      'div',
      {
        ref: stageRef,
        className: 'nw-outline-stage',
        // R266：竖排树（窄舞台）标记，CSS 用它把拖拽落点的「前/后」指示线
        // 从竖条改成横线（竖排里「前一行 / 后一行」是上下关系）。
        'data-vertical': layout.vertical ? '1' : '0',
        tabIndex: 0,
        onKeyDown: onCanvasKeyDown,
        onPointerDown: onStagePointerDown,
        onPointerMove: onPointerMove,
        onPointerUp: (ev) => {
          finishDrag(ev, false);
        },
        onPointerCancel: (ev) => {
          finishDrag(ev, true);
        },
        onLostPointerCapture: (ev) => {
          finishDrag(ev, true);
        },
        onDoubleClick: onStageDoubleClick,
      },
      plane,
      !p.ready
        ? h('div', { className: 'nw-outline-loading' }, NW.ui.spinner('读取…'))
        : nodes.length === 0
          ? h(
              'div',
              { className: 'nw-outline-empty' },
              h(
                'div',
                { className: 'nw-emptycard' },
                h('strong', null, '还没有分支'),
                h('p', null, '双击空白处，或点顶部「新建顶层章」、全书卡上的「＋」开始搭这本书的骨架。'),
              ),
            )
          : null,
      tools,
      legend,
      unboundChip,
    );
  };
})();
