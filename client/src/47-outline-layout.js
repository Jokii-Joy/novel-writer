;(() => {
  'use strict';

  // ====================================================== 大纲思维导图布局 ====
  //
  // R241 · F1-a（【裁定 Q-09 / Q-10】）。
  //
  // 布局算法、贝塞尔连线、缩放平移、命中测试**全部自研，零第三方库**
  // （Q-10 明确禁止 d3 / cytoscape / js-mind / antv-xmind）。
  //
  // 坐标**不落盘**（契约 §3.11）：每次由本文件从树结构重算。
  //
  // 布局模型（经典 tidy tree 的一个自研变体）：
  //   · 中心主题节点（书名）固定在原点，是**虚拟的**，不落盘（契约 §3.3）
  //   · 一级分支（parentId === null）从中心向**右**展开
  //   · 每一层的 x = 父层 x + 该层最大节点宽 + 水平间距 → 同层按 depth 对齐
  //   · 子树高度自底向上累加（叶子的高度 = 节点高 + 垂直间距），父节点在
  //     自己子树的包围盒里垂直居中 → 兄弟之间不重叠
  //   · 节点宽度按**文本自适应**（用 canvas measureText 量真实字宽），
  //     并夹在 [MIN_W, MAX_W] 之间；超长标题省略号截断（完整标题在 title 里）
  //
  // 性能（契约 §3.9）：整棵树的布局是一次 O(n)。只对 `visible === true` 的
  // 节点布局 —— 折叠掉的子树根本不参与计算，这是 200+ 节点不卡的关键。
  // ===========================================================================

  const NODE_H = 48;
  // R246：行距放宽到 44px。卡片上的操作条（子节点/关联/删除）浮在卡片上沿，
  // 要落在两张卡之间，不能压住上一张。
  const V_GAP = 44;
  const H_GAP = 54;
  // R247：meta/摘要字号上调后，卡片要给文字留出真实空间；下限 190 保证
  // 「第12章 · 3204字」和四字标题能同排住下。
  const MIN_W = 190;
  const MAX_W = 340;
  const ROOT_W = 172;
  const PADDING_X = 14;
  const TITLE_FONT = '13px "Noto Serif SC","Source Han Serif SC","Songti SC",serif';

  // R266 · 竖排树（窄舞台 / 手机）的几何常量。
  // 横向导图三级并排：书名 172 + 卷 190 + 章 190 + 两道 54 间距 ≈ 660px，窄屏舞台
  // 只有 370px，缩到 0.8 也只能看到左边一截、必须左右拖。竖排树把「卷 → 章」从上
  // 往下排：每行占满舞台宽、按深度缩进，用一根竖轨把父子串起来，一屏从上往下读。
  const TREE_PAD = 10;     // 舞台左右内边距
  const TREE_INDENT = 20;  // 每深一级往右缩进
  // 行距：操作条挂在卡片下沿（top: 100% - 4px），触屏下按钮 36px → 整条 44px 高，
  // 探针实测条底在卡底下方 39px；44 的行距刚好让条完整落进两张卡之间（余 ~5px），
  // 不压住下一张卡、也不挡卡右下角的折叠钮。桌面按钮 23px 时余得更多。
  const TREE_GAP = 44;
  const TREE_RAIL = 10;    // 竖轨距父卡左缘的距离（从父卡底缘往下引）

  // R269 · 旁注：挂在「章」节点后面的子节点（kind === 'note' 且 parentId !== null）。
  // 画面上是一条无边框的小字（没有卡片底、没有描边、没有阴影），点一下就能直接打字。
  // 它比卡片矮一截、宽度按字数收紧，行距也收紧 —— 读起来像是章节点后面跟了一句批注。
  const NOTE_H = 30;        // 旁注行高（卡片是 48）
  const NOTE_MIN_W = 120;
  const NOTE_MAX_W = MAX_W;
  const NOTE_PAD_X = 32;    // 左 4px 文字内边距 + 右 26px 给悬停出现的删除钮留位 + 2px 余量
  const NOTE_V_GAP = 18;    // 横排：同一章下面相邻两条旁注之间的行距（卡片之间是 V_GAP）
  const NOTE_TREE_GAP = 20; // 竖排：旁注行之后的行距（卡片之后是 TREE_GAP，要给卡下操作条让位）

  /** 是不是「章后面的无边框旁注」——区别于顶层的「伏笔 / 设定」note 节点。 */
  function isNoteChild(node) {
    return !!node && String(node.kind || '') === 'note' && node.parentId != null && node.parentId !== '';
  }

  /** 旁注宽度：只量标题（旁注不显示摘要），左右留出内边距，夹在 [NOTE_MIN_W, NOTE_MAX_W]。 */
  function noteWidth(title) {
    const raw = measureTextWidth(title) + NOTE_PAD_X;
    return Math.max(NOTE_MIN_W, Math.min(NOTE_MAX_W, Math.ceil(raw)));
  }

  /** 节点高度：旁注比卡片矮一截，其余一律 NODE_H。 */
  function nodeBoxHeight(node) {
    return isNoteChild(node) ? NOTE_H : NODE_H;
  }

  /** 该节点之后要留的行距：旁注收紧，卡片用标准间距。 */
  function gapAfterNode(node) {
    return isNoteChild(node) ? NOTE_V_GAP : V_GAP;
  }

  function nodeHeight() {
    // 固定两行（标题 + 摘要/章节），高度恒定：悬停、选中都不改变几何，
    // 否则鼠标一移整棵树就会跳。
    return NODE_H;
  }

  /** 复用同一个 2D context 量字宽：每次新建 canvas 会拖慢 200+ 节点的布局。 */
  let measureCtx = null;
  function measureTextWidth(text) {
    const value = String(text == null ? '' : text);
    if (!value) return 0;
    try {
      if (!measureCtx && typeof document !== 'undefined' && document && typeof document.createElement === 'function') {
        const canvas = document.createElement('canvas');
        measureCtx = canvas.getContext ? canvas.getContext('2d') : null;
        if (measureCtx) measureCtx.font = TITLE_FONT;
      }
      if (measureCtx && typeof measureCtx.measureText === 'function') {
        const width = measureCtx.measureText(value).width;
        if (Number.isFinite(width) && width > 0) return width;
      }
    } catch (err) {
      /* 量不到就退到估算 */
    }
    // 估算：CJK 约 1em，ASCII 约 0.55em。13px 字号下够用（只在量不到时走这里）。
    let units = 0;
    for (let i = 0; i < value.length; i += 1) {
      units += value.charCodeAt(i) > 0x2e80 ? 1 : 0.55;
    }
    return units * 13;
  }

  /**
   * 节点卡片宽度：标题和摘要各量一次，取更宽的那个，夹在 [MIN_W, MAX_W]。
   *
   * 标题行右侧还要放「第 3 章 · 3204 字」这枚小徽标（约 92px）和拖动把手，
   * 所以标题的可用宽要额外留出这部分；否则一个正常的四字标题就会提前省略。
   */
  function nodeWidth(title, summary) {
    const titleRaw = measureTextWidth(title) + PADDING_X * 2 + 106;
    const summaryRaw = measureTextWidth(summary) + PADDING_X * 2 + 8;
    const raw = Math.max(titleRaw, summaryRaw);
    return Math.max(MIN_W, Math.min(MAX_W, Math.ceil(raw)));
  }

  /**
   * 一次 O(n) 布局。
   *
   * `nodes` 是 `NW.db.listOutlines(novelId, {enrich:true})` 的结果（已按
   * orderOutlines 深度优先排好序，带 children / depth / hasChildren / visible）。
   * `rootTitle` 是中心主题节点的文字（书名）。
   *
   * 返回 `{ boxes: Map<id, {x,y,w,h,depth}>, links: [{from,to}], root: {...},
   *          width, height, bounds }`。坐标原点在中心主题节点左上角。
   */
  function layoutTree(nodes, rootTitle, options) {
    const opts = options || {};
    const rootless = opts.rootless === true;
    const list = Array.isArray(nodes) ? nodes : [];
    // 只对可见节点布局（U-8）。折叠掉的子树不参与计算。
    const visible = [];
    const byId = new Map();
    for (let i = 0; i < list.length; i += 1) {
      const node = list[i];
      if (!node || !node.id) continue;
      if (node.visible !== true) continue;
      const copy = Object.assign({}, node, { _kids: [] });
      byId.set(String(node.id), copy);
      visible.push(copy);
    }
    // 重建可见范围内的父子关系（父被折叠 → 子本来就不在 visible 里）。
    const roots = [];
    for (let i = 0; i < visible.length; i += 1) {
      const node = visible[i];
      const parentId = node.parentId == null ? null : String(node.parentId);
      const parent = parentId === null ? null : byId.get(parentId);
      if (parent) parent._kids.push(node);
      else roots.push(node);
    }

    const boxes = new Map();
    const links = [];

    // R266：窄舞台走竖排树。几何仍然出自这里，画布 / 连线 / 命中测试 / 拖拽落点
    // 读的都是同一份 boxes，所以竖排下拖拽语义照旧成立（右半 → 收为子节点、
    // 上下边缘 8px → 前后兄弟）。
    if (opts.vertical === true) {
      return layoutVertical(visible, roots, rootTitle, opts.width, rootless);
    }

    // 每层的最大宽度 → 同层按 depth 对齐（Q-09）。
    const depthWidth = new Map();
    const rootBox = { x: 0, y: 0, w: ROOT_W, h: NODE_H + 6, depth: -1, id: '__root__' };
    depthWidth.set(-1, ROOT_W);
    // 先量每个节点的宽度（一次遍历），并按 depth 累计该层最大宽度。
    for (let i = 0; i < visible.length; i += 1) {
      const node = visible[i];
      const noteChild = isNoteChild(node);
      const summary = String(
        node.displaySummary != null ? node.displaySummary : node.summary,
      );
      // R269：旁注只显示标题，宽度也只按标题量；卡片按标题 + 摘要量。
      const w = noteChild ? noteWidth(String(node.title || '')) : nodeWidth(node.title, summary);
      node._w = w;
      node._h = noteChild ? NOTE_H : NODE_H;
      const depth = Number(node.depth) || 0;
      const prev = depthWidth.get(depth);
      if (prev == null || w > prev) depthWidth.set(depth, w);
    }

    // 每层的 x 起点：父层 x + 父层宽 + H_GAP。
    // rootless（只看本章）：本章节点就是最左那棵树，不再额外画一个「书名」。
    const depthX = new Map();
    depthX.set(-1, 0);
    const maxDepth = (() => {
      let max = -1;
      for (let i = 0; i < visible.length; i += 1) {
        const depth = Number(visible[i].depth) || 0;
        if (depth > max) max = depth;
      }
      return max;
    })();
    if (rootless) depthX.set(0, 0);
    for (let d = 0; d <= maxDepth; d += 1) {
      if (rootless && d === 0) continue;
      const prevX = depthX.get(d - 1) || 0;
      const prevW = depthWidth.get(d - 1) || MIN_W;
      depthX.set(d, prevX + prevW + H_GAP);
    }

    // 子树高度自底向上（一次后序遍历，深度优先序已保证子节点在父节点之后，
    // 所以倒序遍历就是「先子后父」）。
    for (let i = visible.length - 1; i >= 0; i -= 1) {
      const node = visible[i];
      if (!node._kids.length) {
        node._subH = node._h;
        continue;
      }
      let sum = 0;
      for (let k = 0; k < node._kids.length; k += 1) {
        // R269：上一颗是旁注时行距收紧（gapAfterNode），卡片之间仍是 V_GAP。
        if (k > 0) sum += gapAfterNode(node._kids[k - 1]);
        sum += node._kids[k]._subH;
      }
      // 子树至少要有自己那么高（父节点不能被子树压扁）。
      node._subH = Math.max(node._h, sum);
    }

    // 自顶向下摆位置：父节点在子树包围盒里垂直居中。
    const place = (node, top, parentBox) => {
      const depth = Number(node.depth) || 0;
      const x = depthX.get(depth) || 0;
      const h = node._h || NODE_H;
      const box = { x: x, y: top + (node._subH - h) / 2, w: node._w, h: h, depth: depth, id: String(node.id) };
      boxes.set(String(node.id), box);
      if (parentBox) {
        // R269：note:true → 画布给这条连线用更轻的样式（旁注是批注，不是结构）。
        links.push({ from: parentBox, to: box, id: String(node.id), note: isNoteChild(node) });
      }
      let cursor = top;
      for (let k = 0; k < node._kids.length; k += 1) {
        const kid = node._kids[k];
        place(kid, cursor, box);
        cursor += kid._subH + gapAfterNode(kid);
      }
    };

    // 一级分支（parentId === null）挂在中心主题右侧。
    let totalH = 0;
    for (let i = 0; i < roots.length; i += 1) {
      if (i > 0) totalH += gapAfterNode(roots[i - 1]);
      totalH += roots[i]._subH;
    }
    rootBox.h = NODE_H + 6;
    rootBox.y = rootless ? 0 : Math.max(0, (totalH - rootBox.h) / 2);
    rootBox.x = 0;

    let cursor = 0;
    for (let i = 0; i < roots.length; i += 1) {
      // rootless：一级分支从 x=0 开始，自己就是最左的卡，不连虚拟书名。
      place(roots[i], cursor, rootless ? null : rootBox);
      cursor += roots[i]._subH + gapAfterNode(roots[i]);
    }

    // 包围盒：给「初始自适应居中」用。
    let minX = rootless ? Infinity : rootBox.x;
    let minY = rootless ? Infinity : rootBox.y;
    let maxX = rootless ? -Infinity : rootBox.x + rootBox.w;
    let maxY = rootless ? -Infinity : rootBox.y + rootBox.h;
    boxes.forEach((box) => {
      if (box.x < minX) minX = box.x;
      if (box.y < minY) minY = box.y;
      if (box.x + box.w > maxX) maxX = box.x + box.w;
      if (box.y + box.h > maxY) maxY = box.y + box.h;
    });
    if (!Number.isFinite(minX)) {
      minX = 0; minY = 0; maxX = 1; maxY = 1;
    }

    return {
      boxes: boxes,
      links: links,
      root: rootless ? null : Object.assign({}, rootBox, { title: String(rootTitle == null ? '' : rootTitle) }),
      bounds: { x: minX, y: minY, w: Math.max(1, maxX - minX), h: Math.max(1, maxY - minY) },
      width: Math.max(1, maxX - minX),
      height: Math.max(1, maxY - minY),
      vertical: false,
    };
  }

  /**
   * R266 · 竖排树：书架式缩进列表。
   *
   * 输入与横向导图完全一样（visible 已经只含可见节点，roots 是一级分支），输出
   * 同一套 `{boxes, links, root, bounds, width, height, vertical:true}`：
   *   · 全书卡（虚拟根）占最上面一整行；rootless（只看本章）没有它
   *   · 节点按「深度优先先序」一行一张往下排，父在子前、兄弟按 order
   *   · 每行 x = TREE_PAD + 层级 × TREE_INDENT，宽 = 舞台宽 − x − TREE_PAD（占满剩下的宽度）
   *   · 父子连线不是「右出左进」的折线，而是一根竖轨：从父卡底缘下来，到子卡
   *     左边中点拐进卡里。同一父节点的兄弟共用一根轨，但分段绘制（下一段从上一
   *     颗兄弟的中点起），半透明描边不会在同一段上叠两次而变深。
   *
   * 行距 TREE_GAP=44 就是给操作条留的落位：竖排树里操作条一律挂在卡片下沿（挂上沿
   * 会撞上「全书卡」那条常显的「加章」条），触屏下整条 44px 高、探针实测条底在卡底
   * 下方 39px，44 的行距刚好容下它（余 ~5px），不压住下一张卡。
   */
  function layoutVertical(visible, roots, rootTitle, width, rootless) {
    const boxes = new Map();
    const links = [];
    const stageW = Math.max(220, Math.round(Number(width) || 360));
    const rootBox = rootless
      ? null
      : { x: TREE_PAD, y: 0, w: stageW - TREE_PAD * 2, h: NODE_H + 6, depth: -1, id: '__root__' };
    let cursorY = rootBox ? rootBox.h + TREE_GAP : 0;
    let lastGap = TREE_GAP;

    const railPath = (parentBox, box, segStart) => {
      const railX = parentBox.x + TREE_RAIL;
      const y2 = box.y + box.h / 2;
      const r = Math.min(5, Math.max(2, box.x - railX - 1));
      const y1 = Math.min(segStart, y2 - r);
      return (
        'M' + railX + ' ' + y1
        + 'V' + (y2 - r)
        + 'Q' + railX + ' ' + y2 + ' ' + (railX + r) + ' ' + y2
        + 'H' + box.x
      );
    };

    // 返回这张卡的中点 y，给下一颗兄弟当竖轨的起点。
    const placeRow = (node, level, parentBox, segStart) => {
      const x = TREE_PAD + (rootless ? level : level + 1) * TREE_INDENT;
      const noteChild = isNoteChild(node);
      const box = {
        x: x,
        y: cursorY,
        w: Math.max(160, stageW - x - TREE_PAD),
        // R269：旁注一行小字，比卡片矮；它没有挂在卡下的操作条，行距也收紧。
        h: noteChild ? NOTE_H : NODE_H,
        depth: Number(node.depth) || 0,
        id: String(node.id),
      };
      boxes.set(box.id, box);
      if (parentBox) {
        links.push({ id: box.id, d: railPath(parentBox, box, segStart), vertical: true, note: noteChild });
      }
      lastGap = noteChild ? NOTE_TREE_GAP : TREE_GAP;
      cursorY += box.h + lastGap;
      const midY = box.y + box.h / 2;
      let start = box.y + box.h; // 子节点共用的竖轨从这张卡的底缘起
      for (let k = 0; k < node._kids.length; k += 1) {
        start = placeRow(node._kids[k], level + 1, box, start);
      }
      return midY;
    };

    let start = rootBox ? rootBox.y + rootBox.h : 0;
    for (let i = 0; i < roots.length; i += 1) {
      start = placeRow(roots[i], 0, rootBox, start);
    }

    // 底部多留 16px：最后一行的操作条挂在卡片下沿时也不被舞台裁掉。
    const totalH = Math.max(1, cursorY - lastGap + 16);
    return {
      boxes: boxes,
      links: links,
      root: rootBox ? Object.assign({}, rootBox, { title: String(rootTitle == null ? '' : rootTitle) }) : null,
      bounds: { x: 0, y: 0, w: stageW, h: totalH },
      width: stageW,
      height: totalH,
      vertical: true,
    };
  }

  /**
   * 父子之间的连线：圆角折线（直角 + 小圆角），不是软塌塌的贝塞尔。
   * 右侧出、左侧入，先水平走，再垂直拐，最后水平接入子卡 —— 层级一眼能读。
   */
  function elbowPath(from, to) {
    const x1 = from.x + from.w;
    const y1 = from.y + from.h / 2;
    const x2 = to.x;
    const y2 = to.y + to.h / 2;
    if (Math.abs(y2 - y1) < 0.5) return 'M' + x1 + ' ' + y1 + 'H' + x2;
    const mid = x1 + Math.max(16, (x2 - x1) * 0.45);
    const dir = y2 > y1 ? 1 : -1;
    const r = Math.min(10, Math.abs(y2 - y1) / 2, Math.max(4, (x2 - x1) / 2));
    return (
      'M' + x1 + ' ' + y1
      + 'H' + (mid - r)
      + 'Q' + mid + ' ' + y1 + ' ' + mid + ' ' + (y1 + dir * r)
      + 'V' + (y2 - dir * r)
      + 'Q' + mid + ' ' + y2 + ' ' + (mid + r) + ' ' + y2
      + 'H' + x2
    );
  }

  /** 兼容旧调用名：仍然导出 bezierPath，但画的是折线。 */
  function bezierPath(from, to) {
    return elbowPath(from, to);
  }

  /**
   * 拖拽落点判定（命中测试，全部自研）。
   *
   * `point` 是画布坐标（已把缩放平移反算掉）；`draggingId` 是被拖的节点。
   *
   * R245 起改成「只认明确的落点」：
   *   · 落在别的节点右侧 38% → 成为它的子节点
   *   · 落在别的节点上/下边缘 6px → 成为它的兄弟（前/后）
   *   · 落在节点中间、自己身上、空白处 → `__keep__`（松手 = 取消，不改结构）
   *
   * 旧的实现在空白处返回「一级分支」，而拖起节点后指针本来就压在自己身上——
   * 于是任何一次没瞄准的拖动都会把节点甩到根上，整棵树瞬间重排。这是用户报的
   * 「一拖动就乱了」的根因。现在「没瞄准」和「空白」都不写盘。
   */
  function hitTest(layout, point, draggingId, descendantIds, childHostIds) {
    const boxes = layout.boxes;
    const selfBox = boxes.get(String(draggingId));
    // 指针还在被拖的卡片上：这是拖动过程中的常态，不是落点。
    if (selfBox
      && point.x >= selfBox.x && point.x <= selfBox.x + selfBox.w
      && point.y >= selfBox.y && point.y <= selfBox.y + selfBox.h) {
      return { parentId: '__keep__', orderIndex: 0, expandId: '' };
    }

    let best = null;
    let bestDist = Infinity;
    boxes.forEach((box, id) => {
      if (id === draggingId) return;
      const pad = 4;
      if (point.x < box.x - pad || point.x > box.x + box.w + pad) return;
      if (point.y < box.y - pad || point.y > box.y + box.h + pad) return;
      const cx = box.x + box.w / 2;
      const cy = box.y + box.h / 2;
      const dist = Math.abs(point.x - cx) + Math.abs(point.y - cy);
      if (dist < bestDist) {
        bestDist = dist;
        best = { box: box, id: id };
      }
    });

    // 没有对准任何卡片：取消，不把节点变成一级分支。
    if (!best) return { parentId: '__keep__', orderIndex: 0, expandId: '' };

    // 拖进自己的子树 → 会被 moveOutline 拒绝（O-1）；这里先标出来让 UI 直接回弹。
    if (descendantIds && descendantIds.indexOf(best.id) >= 0) {
      return { parentId: '__self__', orderIndex: 0, expandId: '' };
    }

    const box = best.box;
    const relX = (point.x - box.x) / Math.max(1, box.w);
    const nearTop = point.y - box.y <= 8;
    const nearBottom = box.y + box.h - point.y <= 8;
    if (nearTop || nearBottom) {
      return {
        parentId: '__sibling__',
        siblingId: best.id,
        after: nearBottom && !nearTop,
        orderIndex: 0,
        expandId: '',
      };
    }
    if (relX >= 0.6) {
      // 右侧 → 成为子节点。折叠的父必须先展开（U-6）。
      // R261：只有「卷」能收子节点（章是叶子）。childHostIds 是当前可收子节点的
      // id 集合；没传（旧调用）时保持旧行为。落到不能收子节点的卡片右半边 → 取消。
      if (childHostIds && typeof childHostIds.has === 'function' && !childHostIds.has(String(best.id))) {
        return { parentId: '__keep__', orderIndex: 0, expandId: '' };
      }
      return { parentId: best.id, orderIndex: Infinity, expandId: best.id };
    }
    // 卡片中/左部没有明确语义：取消，避免「往上一放就插到前面」。
    return { parentId: '__keep__', orderIndex: 0, expandId: '' };
  }

  /** 把「插到某兄弟前/后」翻译成 `moveOutline` 的 (parentId, orderIndex)。 */
  function siblingInsert(nodes, siblingId, after) {
    const list = Array.isArray(nodes) ? nodes : [];
    let target = null;
    for (let i = 0; i < list.length; i += 1) {
      if (list[i] && String(list[i].id) === String(siblingId)) {
        target = list[i];
        break;
      }
    }
    if (!target) return { parentId: null, orderIndex: Infinity };
    const parentId = target.parentId == null ? null : String(target.parentId);
    // 兄弟组 = 同 novelId + 同 parentId，按 order 排（与 DB 层的 outlineSort 一致）。
    const siblings = list
      .filter((row) => row && String(row.novelId) === String(target.novelId)
        && (row.parentId == null ? null : String(row.parentId)) === parentId)
      .slice()
      .sort((a, b) => {
        const oa = Number(a.order) || 0;
        const ob = Number(b.order) || 0;
        if (oa !== ob) return oa - ob;
        return (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0);
      });
    let index = 0;
    for (let i = 0; i < siblings.length; i += 1) {
      if (String(siblings[i].id) === String(siblingId)) {
        index = i;
        break;
      }
    }
    return { parentId: parentId, orderIndex: after ? index + 1 : index };
  }

  /**
   * 一棵子树（含根节点自己）。「只看本章」用它把整本书裁成这一章那一支：
   * 传入的 rows 是 enrich 过的全量，按 parentId 建索引后 BFS，不依赖 order。
   */
  function subtree(nodes, rootId) {
    const list = Array.isArray(nodes) ? nodes : [];
    if (rootId == null || rootId === '') return [];
    const byId = new Map();
    const kids = new Map();
    for (let i = 0; i < list.length; i += 1) {
      const node = list[i];
      if (!node || node.id == null) continue;
      const id = String(node.id);
      byId.set(id, node);
      const pid = node.parentId == null ? '' : String(node.parentId);
      if (!kids.has(pid)) kids.set(pid, []);
      kids.get(pid).push(node);
    }
    const out = [];
    const seen = new Set();
    const queue = [String(rootId)];
    while (queue.length) {
      const id = queue.shift();
      if (seen.has(id)) continue;
      seen.add(id);
      const node = byId.get(id);
      if (!node) continue;
      out.push(node);
      const children = kids.get(id) || [];
      for (let i = 0; i < children.length; i += 1) queue.push(String(children[i].id));
    }
    return out;
  }

  NW.outlineLayout = {
    NODE_H: NODE_H,
    NOTE_H: NOTE_H,
    V_GAP: V_GAP,
    H_GAP: H_GAP,
    MIN_W: MIN_W,
    MAX_W: MAX_W,
    ROOT_W: ROOT_W,
    isNoteChild: isNoteChild,
    nodeWidth: nodeWidth,
    layoutTree: layoutTree,
    subtree: subtree,
    bezierPath: bezierPath,
    elbowPath: elbowPath,
    hitTest: hitTest,
    siblingInsert: siblingInsert,
  };
})();
