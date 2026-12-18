;(() => {
  'use strict';

  // ============================================================ 大纲画布 CSS ====
  //
  // R241 · F1-a（契约 §3.10 / §8.2）。
  //
  // 与 45-dialogs-css.js 同构：只往 `NW.CSS_PARTS` 里追加一段字符串，样式在启动时
  // 统一注入。放在 45 之后、47（布局算法）之前，文件名顺序即拼装顺序。
  //
  // 画布的三条硬规矩（都写在下面各条注释里）：
  //   · 节点坐标全部由 `47-outline-layout.js` 给出，这里只负责 `left/top/width/height`，
  //     **不得**出现任何会改变节点几何的 `transform` / `margin`（否则拖拽命中的坐标
  //     和画出来的位置会错开）。
  //   · 视口缩放平移只作用在 `.nw-outline-plane` 上（一个 `transform`），节点自身不带变换。
  //   · `touch-action:none` —— 不加的话触屏上拖节点会先被浏览器当成滚动。
  // ===========================================================================

  NW.CSS_PARTS = NW.CSS_PARTS || [];
  NW.CSS_PARTS.push(`
/* ------------------------------------------------------ R241 书籍大纲 --- */
/* 右栏「节点详情」与既有 .nw-lore 同骨架（§3.10 U-10）：定宽 280px + 弹性主栏。 */
.nw-outline{display:grid;grid-template-columns:minmax(0,1fr) 280px;gap:14px;min-height:420px;height:min(64vh,640px);}
.nw-outline-stage{
  position:relative;overflow:hidden;min-width:0;min-height:0;
  border:1px solid var(--nw-line);border-radius:var(--nw-r-card);
  background:var(--nw-sunken);
  /* 触屏拖节点 / 拖空白平移都不能被浏览器当成滚动，否则 pointercancel 会立刻打断拖拽。 */
  touch-action:none;user-select:none;-webkit-user-select:none;
  cursor:grab;
}
.nw-outline-stage:active{cursor:grabbing;}
.nw-outline-plane{position:absolute;left:0;top:0;transform-origin:0 0;will-change:transform;}
.nw-outline-plane.is-animating{transition:transform .2s cubic-bezier(.2,.7,.3,1);}
.nw-outline-links{position:absolute;left:0;top:0;overflow:visible;pointer-events:none;}
.nw-outline-link{fill:none;stroke:var(--nw-line-strong);stroke-width:1.4;stroke-linecap:round;stroke-linejoin:round;opacity:.7;}

/* 中心主题节点：书名，虚拟的，不落盘（§3.3）。
   R247：做成一张真正的「全书卡」——书名 + 全书/章数小字，而不是一枚书签。 */
.nw-outline-root{
  position:absolute;display:flex;flex-direction:column;align-items:flex-start;justify-content:center;gap:2px;
  padding:0 12px 0 14px;border-radius:12px;
  border:1px solid var(--nw-line-strong);
  background:linear-gradient(180deg,color-mix(in srgb,var(--nw-brand) 4%,var(--nw-surface-1)),var(--nw-surface-1));
  color:var(--nw-fg);
  font-family:var(--nw-reading-font);
  white-space:nowrap;overflow:visible;
  box-shadow:var(--nw-shadow-1);
  border-left:3px solid color-mix(in srgb,var(--nw-brand) 62%,var(--nw-line-strong));
}
.nw-outline-root::before{
  content:'全书';font-family:var(--nw-ui-font);font-size:9.5px;line-height:1;
  letter-spacing:.14em;color:var(--nw-brand);opacity:.85;
}
.nw-outline-root::after{
  content:attr(data-meta);font-family:var(--nw-ui-font);font-size:10px;line-height:13px;
  color:var(--nw-fg-soft);font-variant-numeric:tabular-nums;
  max-width:100%;overflow:hidden;text-overflow:ellipsis;
}
.nw-outline-roottitle{
  width:100%;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;
  font-size:14px;font-weight:600;line-height:18px;
}

/* 节点卡片（R246）：固定两行。
   第一行 = 状态点 + 标题 + 章节/字数徽标；第二行 = 摘要（没有摘要时给一句弱提示）。
   高度恒定 48px，悬停/选中不改变几何，所以鼠标移过不会让整棵树跳。 */
.nw-outline-node{
  position:absolute;display:flex;flex-direction:column;justify-content:center;gap:3px;
  padding:0 10px;box-sizing:border-box;
  border:1px solid var(--nw-line);border-radius:10px;
  background:var(--nw-surface-1);color:var(--nw-fg);
  box-shadow:0 1px 1px color-mix(in srgb,var(--nw-fg) 4%,transparent);
  cursor:pointer;overflow:visible;
}
.nw-outline-node:hover{border-color:var(--nw-fg-soft);z-index:4;}
.nw-outline-node[data-selected="1"]{
  z-index:4;border-color:color-mix(in srgb,var(--nw-brand) 55%,var(--nw-line));
  background:color-mix(in srgb,var(--nw-brand) 3%,var(--nw-surface-1));
  box-shadow:0 0 0 1px color-mix(in srgb,var(--nw-brand) 30%,transparent),
    0 8px 20px color-mix(in srgb,var(--nw-fg) 9%,transparent);
}
.nw-outline-node[data-selected="1"]::after{
  content:'';position:absolute;left:-1px;top:8px;bottom:8px;width:3px;
  border-radius:0 3px 3px 0;background:var(--nw-brand);
}
.nw-outline-node[data-current="1"]{
  border-color:color-mix(in srgb,var(--nw-brand) 42%,var(--nw-line));
  box-shadow:0 0 0 1px color-mix(in srgb,var(--nw-brand) 18%,transparent),var(--nw-shadow-1);
}
.nw-outline-node[data-dragging="1"]{opacity:.35;}
.nw-outline-node[data-drop="child"]{border-color:var(--nw-brand);background:color-mix(in srgb, var(--nw-brand) 12%, var(--nw-surface-1));}
.nw-outline-node[data-drop="before"]{box-shadow:-3px 0 0 0 var(--nw-brand);}
.nw-outline-node[data-drop="after"]{box-shadow:3px 0 0 0 var(--nw-brand);}
/* R266：竖排树里「前 / 后」是上下关系，落点指示线跟着改成横线。 */
.nw-outline-stage[data-vertical="1"] .nw-outline-node[data-drop="before"]{box-shadow:0 -3px 0 0 var(--nw-brand);}
.nw-outline-stage[data-vertical="1"] .nw-outline-node[data-drop="after"]{box-shadow:0 3px 0 0 var(--nw-brand);}
/* R266：竖排树里操作条挂在卡片下沿，得给卡右下角的折叠钮让位（触屏下它 26px 宽，
   比桌面的 18px 更靠左；操作条 right:12 会压到它 5px）。全书卡没有折叠钮，照旧 12。 */
.nw-outline-stage[data-vertical="1"] .nw-outline-node .nw-outline-actions{right:24px;}
.nw-outline-stage[data-vertical="1"] .nw-outline-root .nw-outline-actions{right:12px;}
/* 卷：更像一枚分组条，底色更沉；设定/伏笔用虚线边，不抢正文节点的视觉。 */
.nw-outline-node[data-kind="volume"]{
  background:color-mix(in srgb,var(--nw-fg) 4%,var(--nw-surface-1));
  border-color:var(--nw-line-strong);
}
.nw-outline-node[data-kind="volume"] .nw-outline-title{font-weight:600;}
.nw-outline-node[data-kind="note"]:not(.nw-outline-note){border-style:dashed;}
.nw-outline-node[data-kind="scene"] .nw-outline-title{font-style:italic;}

.nw-outline-row{display:flex;align-items:center;gap:6px;min-width:0;width:100%;}
.nw-outline-dot{
  flex:0 0 auto;width:8px;height:8px;border-radius:50%;
  background:var(--nw-line-strong);
}
.nw-outline-dot[data-state="done"]{background:var(--nw-ok);}
.nw-outline-dot[data-state="writing"]{
  background:var(--nw-warn);
  box-shadow:0 0 0 2px color-mix(in srgb,var(--nw-warn) 22%,transparent);
}
.nw-outline-dot[data-state="todo"]{background:transparent;box-shadow:inset 0 0 0 1.5px var(--nw-fg-soft);}
.nw-outline-current{
  flex:0 0 auto;height:15px;padding:0 4px;border-radius:3px;
  display:inline-flex;align-items:center;
  font-family:var(--nw-ui-font);font-size:9px;line-height:1;letter-spacing:.04em;
  color:var(--nw-brand);background:color-mix(in srgb,var(--nw-brand) 10%,transparent);
}
.nw-outline-title{
  flex:1 1 auto;min-width:0;max-width:100%;
  font-size:13px;line-height:17px;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
}
.nw-outline-edit{flex:1 1 auto;height:20px;padding:0 3px;font-size:13px;min-width:0;}
.nw-outline-meta{
  flex:0 0 auto;max-width:150px;
  font-size:var(--nw-meta-size);line-height:var(--nw-meta-lh);
  letter-spacing:.01em;color:var(--nw-fg-soft);
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
  font-variant-numeric:tabular-nums;
}
.nw-outline-meta[data-kind="volume"]{color:var(--nw-fg-soft);}
.nw-outline-node[data-bind="bound"][data-written="1"] .nw-outline-meta{color:color-mix(in srgb,var(--nw-ok) 78%,var(--nw-fg-soft));}
.nw-outline-node[data-bind="bound"]:not([data-written="1"]) .nw-outline-meta{color:var(--nw-fg-soft);}
.nw-outline-node[data-bind="orphan"] .nw-outline-meta{color:var(--nw-danger);}
.nw-outline-sub{display:flex;align-items:center;gap:5px;min-width:0;width:100%;padding-left:14px;}
.nw-outline-state{
  flex:0 0 auto;font-family:var(--nw-ui-font);font-size:9.5px;line-height:1;letter-spacing:.02em;
  color:var(--nw-fg-soft);
}
.nw-outline-state[data-state="done"]{color:color-mix(in srgb,var(--nw-ok) 82%,var(--nw-fg-soft));}
.nw-outline-state[data-state="writing"]{color:color-mix(in srgb,var(--nw-warn) 82%,var(--nw-fg-soft));}
.nw-outline-summary{
  display:block;flex:1 1 auto;min-width:0;max-width:100%;
  font-size:11px;line-height:15px;color:var(--nw-fg-soft);
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
}
.nw-outline-summary[data-empty="1"]{opacity:.55;font-style:italic;}
.nw-outline-node[data-kind="volume"] .nw-outline-summary{padding-left:0;}
.nw-outline-node[data-match="0"]{opacity:.22;}
.nw-outline-node[data-emph="0"]{opacity:.2;filter:saturate(.4);}

/* 折叠 / 展开：按 hasChildren 渲染（U-7）。
   R247：从右缘正中挪到右下角，避开从右缘中点出去的连线。 */
.nw-outline-fold{
  position:absolute;right:-9px;bottom:-9px;transform:none;
  min-width:18px;height:18px;padding:0 3px;box-sizing:border-box;
  display:inline-flex;align-items:center;justify-content:center;
  border:1px solid var(--nw-line);border-radius:999px;
  background:var(--nw-surface-1);color:var(--nw-fg-soft);
  font-size:9px;line-height:1;cursor:pointer;
  box-shadow:0 1px 2px color-mix(in srgb,var(--nw-fg) 8%,transparent);
}
.nw-outline-fold:hover{color:var(--nw-brand);border-color:var(--nw-brand);}
.nw-outline-fold[data-collapsed="1"]{color:var(--nw-brand);border-color:var(--nw-brand);}

/* 节点操作条：贴在卡片上沿、靠右对齐，并且压进卡片 4px。
   R251: 原来是 bottom:calc(100% + 5px) 留了 5px 的缝，指针一跨缝就离开了
   .nw-outline-node，:hover 断掉，条子在还没点到按钮时就收回去。压进 4px
   之后条子本身就是卡片的一部分，条与卡片之间不存在空隙，从卡片移进条里
   hover 不会断。 */
.nw-outline-actions{
  position:absolute;right:-1px;bottom:calc(100% - 4px);z-index:6;
  display:flex;align-items:center;gap:1px;padding:2px;
  border:1px solid var(--nw-line);border-radius:8px;
  background:var(--nw-surface-1);box-shadow:var(--nw-shadow-2);
  opacity:0;pointer-events:none;transform:translateY(3px);
  transition:opacity .12s ease,transform .12s ease;
}
/* R254：贴着顶边的那一排（data-acts=below）条子挂在卡片下方，而折叠按钮
   正是右下角那颗 —— 条子如果照旧贴右缘，就直接压在折叠按钮上，鼠标点下去
   落在条子的空白里，按钮看着「按不动」。所以下面这一排的右端往里让 12px，
   正好把 18px 的折叠圆整个露出来（圆从右缘 -9px 一直到 +9px）。 */
.nw-outline-node[data-acts="below"] .nw-outline-actions{
  bottom:auto;top:calc(100% - 4px);right:12px;transform:translateY(-3px);
}
/* R266：竖排树（窄舞台）里全书卡占最上面一行，它的操作条也得挂到下方——
   上方是浮动工具条，挂上去会整个压在工具条底下，看不见也点不到。 */
.nw-outline-root[data-acts="below"] .nw-outline-actions{
  bottom:auto;top:calc(100% - 4px);right:12px;transform:translateY(-3px);
}
/* R255：只有「鼠标停在这张卡上」（或键盘 Tab 进到条子里）才展开。
   选中节点不再把条子钉住——点完一颗按钮，条子就收起，不再一直挂在那里。
   点完后的抑制由 data-acts-hidden 负责（卡片上挂标记，指针离开即复位）。 */
.nw-outline-node:hover .nw-outline-actions,
.nw-outline-root:hover .nw-outline-actions,
.nw-outline-actions:focus-within{
  opacity:1;pointer-events:auto;transform:translateY(0);
}
.nw-outline-node[data-acts-hidden="1"] .nw-outline-actions{
  opacity:0;pointer-events:none;transform:translateY(3px);
}
/* R264 · 全书卡的加号（卷不是必须的）：同样悬停 / 键盘聚焦才出来，点完即收。 */
.nw-outline-root:hover,
.nw-outline-root:focus-within{z-index:6;}
.nw-outline-root[data-acts-hidden="1"] .nw-outline-actions{
  opacity:0;pointer-events:none;transform:translateY(3px);
}
/* R256：只要符号。三颗都是 23×23 的方钮，汉字说明收进 title/aria-label，
   悬停时由浏览器给气泡。文字仍留在 DOM 里（隐藏），读屏和测试照旧读得到。 */
.nw-outline-act{
  position:relative;display:inline-flex;align-items:center;justify-content:center;
  width:23px;height:23px;padding:0;gap:0;border:0;border-radius:5px;
  background:transparent;color:var(--nw-fg-soft);cursor:pointer;font:inherit;
}
.nw-outline-act:hover{background:var(--nw-surface-2);color:var(--nw-brand);}
.nw-outline-act[data-act="delete"]:hover{color:var(--nw-danger);}
.nw-outline-act span{display:none;}
.nw-outline-act-bind{cursor:pointer;}
.nw-outline-bindselect{
  position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer;font:inherit;
}

/* 拖动把手：左侧细长一条，只有按住它才会改结构。常驻一点点微光。 */
.nw-outline-grip{
  position:absolute;left:-7px;top:50%;transform:translateY(-50%);
  width:12px;height:26px;
  display:inline-flex;align-items:center;justify-content:center;
  border-radius:5px;color:var(--nw-fg-soft);font-size:10px;line-height:1;
  cursor:grab;opacity:.18;transition:opacity .12s ease;user-select:none;
}
.nw-outline-node:hover .nw-outline-grip,
.nw-outline-node[data-selected="1"] .nw-outline-grip{opacity:.55;}
.nw-outline-grip:hover{opacity:1;background:var(--nw-surface-2);color:var(--nw-brand);}
.nw-outline-grip:active{cursor:grabbing;}

/* 拖动时指针旁边的落点说明；data-keep=1 表示松手会取消。 */
.nw-outline-drop{
  position:absolute;z-index:7;pointer-events:none;
  padding:4px 8px;border-radius:7px;
  background:var(--nw-fg);color:var(--nw-bg);
  font-size:11px;line-height:1.4;white-space:nowrap;
  box-shadow:var(--nw-shadow-2);
}
.nw-outline-drop[data-keep="1"]{
  background:var(--nw-surface-1);color:var(--nw-fg-soft);
  border:1px solid var(--nw-line);box-shadow:var(--nw-shadow-1);
}

/* 拖拽时跟着指针的那张「影子卡」——只是视觉反馈，拖拽期间不写盘（U-4）。 */
.nw-outline-ghost{
  position:absolute;pointer-events:none;z-index:3;
  padding:6px 10px;border-radius:var(--nw-r-control);
  border:1px solid var(--nw-brand);background:var(--nw-surface-1);color:var(--nw-fg);
  font-size:13px;line-height:16px;white-space:nowrap;max-width:260px;
  overflow:hidden;text-overflow:ellipsis;
  box-shadow:0 6px 18px rgba(0,0,0,.18);opacity:.92;
}

.nw-outline-empty{
  position:absolute;inset:0;display:flex;align-items:center;justify-content:center;
  padding:24px;color:var(--nw-fg-soft);font-size:13px;line-height:1.7;
  pointer-events:none;
}
/* 工具条：顶部居中一条，底部不再压东西。 */
.nw-outline-tools{
  position:absolute;left:50%;top:10px;transform:translateX(-50%);z-index:3;
  display:flex;align-items:center;gap:5px;
  padding:5px 7px;border-radius:10px;
  border:1px solid var(--nw-line);background:color-mix(in srgb,var(--nw-surface-1) 94%,transparent);
  backdrop-filter:blur(8px);
  box-shadow:0 4px 16px color-mix(in srgb,var(--nw-fg) 7%,transparent);
  white-space:nowrap;
}
.nw-outline-toolsep{width:1px;height:18px;background:var(--nw-line);margin:0 2px;}
.nw-outline-zoom{min-width:42px;text-align:center;font-size:11px;color:var(--nw-fg-soft);font-variant-numeric:tabular-nums;}
.nw-outline-help{
  display:inline-flex;align-items:center;justify-content:center;
  width:20px;height:20px;margin-left:1px;border-radius:50%;
  border:1px solid var(--nw-line);color:var(--nw-fg-soft);
  font-size:11px;line-height:1;cursor:help;
}
.nw-outline-help:hover{color:var(--nw-brand);border-color:var(--nw-brand);}
.nw-outline-search{
  width:148px;height:26px;padding:0 8px;font-size:11.5px;
  border-radius:7px;
}
.nw-outline-searchhit{font-size:10px;color:var(--nw-fg-soft);font-variant-numeric:tabular-nums;}
.nw-outline-searchhit[data-empty="1"]{color:var(--nw-danger);}
.nw-outline-legend{display:flex;align-items:center;gap:1px;padding:1px;border-radius:7px;background:var(--nw-surface-2);}
.nw-outline-legenditem{
  display:inline-flex;align-items:center;gap:4px;height:22px;padding:0 6px;
  border:0;border-radius:6px;background:transparent;color:var(--nw-fg-soft);
  font:inherit;font-size:10px;line-height:1;cursor:pointer;
}
.nw-outline-legenditem:hover{color:var(--nw-fg);background:var(--nw-surface-1);}
.nw-outline-legenditem[data-on="1"]{background:var(--nw-surface-1);color:var(--nw-fg);box-shadow:var(--nw-shadow-1);}
.nw-outline-legenditem .nw-outline-dot{width:7px;height:7px;}

/* 左上角「N 章未进大纲」：把章节树里漏掉的章摆到明面上。 */
.nw-outline-unbound{position:absolute;left:10px;top:10px;z-index:3;}
.nw-outline-unboundbtn{
  display:inline-flex;align-items:center;gap:5px;height:28px;padding:0 9px;
  border:1px solid var(--nw-line);border-radius:8px;
  background:color-mix(in srgb,var(--nw-surface-1) 94%,transparent);
  color:var(--nw-fg-soft);font:inherit;font-size:11px;cursor:pointer;
  backdrop-filter:blur(8px);box-shadow:var(--nw-shadow-1);
}
.nw-outline-unboundbtn:hover,.nw-outline-unboundbtn[data-open="1"]{color:var(--nw-fg);border-color:var(--nw-line-strong);}
.nw-outline-unboundpop{
  position:absolute;left:0;top:34px;width:262px;max-height:340px;
  display:flex;flex-direction:column;
  padding:8px;border:1px solid var(--nw-line);border-radius:10px;
  background:var(--nw-surface-1);box-shadow:var(--nw-shadow-3);
}
.nw-outline-unboundhead{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:2px 2px 7px;}
.nw-outline-unboundhead strong{font-size:11px;font-weight:600;letter-spacing:.02em;color:var(--nw-fg-soft);}
.nw-outline-unboundall{
  border:0;background:transparent;color:var(--nw-brand);font:inherit;font-size:11px;cursor:pointer;padding:2px 4px;
}
.nw-outline-unboundlist{overflow:auto;min-height:0;display:flex;flex-direction:column;gap:1px;}
.nw-outline-unboundrow{
  display:flex;align-items:center;justify-content:space-between;gap:10px;
  padding:6px 6px;border:0;border-radius:6px;background:transparent;
  color:var(--nw-fg);font:inherit;font-size:12px;text-align:left;cursor:pointer;
}
.nw-outline-unboundrow:hover{background:var(--nw-surface-2);}
.nw-outline-unboundrow span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.nw-outline-unboundrow em{flex:0 0 auto;font-style:normal;font-size:10px;color:var(--nw-brand);opacity:0;}
.nw-outline-unboundrow:hover em{opacity:1;}
.nw-outline-unboundmore{padding:6px 6px 2px;font-size:10px;color:var(--nw-fg-soft);}
.nw-outline-loading{
  position:absolute;left:0;right:0;top:50%;transform:translateY(-50%);
  display:flex;justify-content:center;
}

/* 右栏详情。 */
.nw-outline-detail{display:flex;flex-direction:column;gap:10px;min-height:0;overflow:auto;padding-left:12px;border-left:1px solid var(--nw-line);}
.nw-outline-detail-empty{justify-content:center;align-items:center;color:var(--nw-fg-soft);font-size:13px;text-align:center;}
.nw-outline-bind{display:flex;flex-direction:column;gap:6px;}
.nw-outline-bindstate{font-size:12px;color:var(--nw-fg-soft);}
.nw-outline-bindstate[data-state="bound"]{color:var(--nw-ok);}
.nw-outline-bindstate[data-state="orphan"]{color:var(--nw-danger);font-weight:600;}
.nw-outline-bindstate[data-state="note"]{color:var(--nw-fg-soft);line-height:1.7;}
.nw-outline-bindacts{display:flex;flex-wrap:wrap;gap:6px;}
.nw-outline-pick{display:flex;gap:6px;align-items:center;}
.nw-outline-pick .nw-select{flex:1 1 auto;min-width:0;}
.nw-outline-acts{display:flex;flex-wrap:wrap;gap:6px;margin-top:2px;}
/* 结构动作已经在卡片上；详情里的这一份只作为无障碍兜底，不重复占版面。 */
.nw-outline-acts-dup{display:none;}
.nw-outline-count{font-size:11px;color:var(--nw-fg-soft);font-variant-numeric:tabular-nums;}
.nw-outline-footnote{font-size:11px;color:var(--nw-fg-soft);line-height:1.6;}

/* --------------------------------------------------- R244 整屏大纲页 ---- */
/* 不是对话框：一张铺满面板的思维导图，编辑器留在下面。 */
.nw-omp{position:absolute;inset:0;z-index:30;display:flex;flex-direction:column;
  min-height:0;background:var(--nw-bg);color:var(--nw-fg);
  font-family:var(--nw-ui-font);font-size:var(--nw-fs-second);}
.nw-omp-bar{flex:0 0 auto;display:flex;align-items:center;gap:var(--nw-sp-3);
  min-height:54px;padding:8px clamp(14px,3vw,26px);
  border-bottom:1px solid var(--nw-line-soft);background:var(--nw-surface-1);}
.nw-omp-back{display:inline-flex;align-items:center;gap:4px;height:30px;padding:0 8px;
  border:1px solid transparent;border-radius:var(--nw-r-control);
  background:transparent;color:var(--nw-fg-soft);font:inherit;font-size:var(--nw-fs-tiny);cursor:pointer;}
.nw-omp-back:hover{background:var(--nw-surface-2);color:var(--nw-fg);}
.nw-omp-heading{display:flex;align-items:baseline;gap:8px;min-width:0;}
.nw-omp-heading span{font-size:10px;letter-spacing:.18em;text-transform:uppercase;color:var(--nw-fg-soft);}
.nw-omp-heading strong{font-family:var(--nw-reading-font);font-size:17px;font-weight:600;
  letter-spacing:.02em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:30vw;}
.nw-omp-heading em{font-style:normal;font-size:var(--nw-fs-tiny);color:var(--nw-fg-soft);
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:22vw;}
.nw-omp-stats{margin-left:auto;display:flex;align-items:center;gap:6px;font-size:var(--nw-fs-tiny);
  color:var(--nw-fg-soft);white-space:nowrap;font-variant-numeric:tabular-nums;}
.nw-omp-stats b{font-weight:600;color:var(--nw-fg);}
.nw-omp-target{color:var(--nw-fg-soft);font-variant-numeric:tabular-nums;}
.nw-omp-scope{display:inline-flex;align-items:center;gap:2px;padding:2px;border-radius:var(--nw-r-pill);
  background:var(--nw-surface-2);border:1px solid var(--nw-line-soft);}
.nw-omp-scopebtn{height:24px;padding:0 11px;border:0;border-radius:var(--nw-r-pill);
  background:transparent;color:var(--nw-fg-soft);font:inherit;font-size:var(--nw-fs-tiny);cursor:pointer;}
.nw-omp-scopebtn[data-on="1"]{background:var(--nw-bg);color:var(--nw-fg);font-weight:600;
  box-shadow:var(--nw-shadow-1);}
/* R248：大纲页顶上的「人物」。和「回到写作」同一套体重：30px 高、hairline、
   图标 13px。它挪到这里是因为人物不是正文的旁枝——它和大纲一样，是写这一章
   之前先摊在桌上的那张纸。 */
.nw-omp-chars{display:inline-flex;align-items:center;gap:5px;height:30px;padding:0 10px;
  border:1px solid var(--nw-line-soft);border-radius:var(--nw-r-control);
  background:transparent;color:var(--nw-fg-soft);font:inherit;font-size:var(--nw-fs-tiny);
  cursor:pointer;white-space:nowrap;
  transition:color var(--nw-t-fast) var(--nw-e-out),background var(--nw-t-fast) var(--nw-e-out),
    border-color var(--nw-t-fast) var(--nw-e-out);}
.nw-omp-chars:hover{background:var(--nw-surface-2);color:var(--nw-fg);
  border-color:var(--nw-hair-strong);}
.nw-omp-chars:focus-visible{outline:var(--nw-focus);outline-offset:1px;}
.nw-omp-chars > svg{display:block;flex:0 0 auto;}
.nw-omp-close{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;
  border:1px solid transparent;border-radius:var(--nw-r-control);background:transparent;
  color:var(--nw-fg-soft);cursor:pointer;}
.nw-omp-close:hover{background:var(--nw-surface-2);color:var(--nw-fg);}
.nw-omp-error{flex:0 0 auto;padding:8px 22px;color:var(--nw-danger);font-size:var(--nw-fs-tiny);
  border-bottom:1px solid var(--nw-line-soft);background:color-mix(in srgb, var(--nw-danger) 6%, transparent);}
.nw-omp-body{flex:1 1 auto;min-height:0;display:flex;padding:14px clamp(12px,2vw,22px) 16px;}
/* R245：大纲页的画布吃满整个宽度；详情不再常驻一列，只有选中节点时
   才以浮层出现。这样「打开大纲」看到的是一张完整导图，而不是半张纸
   加一块空白面板。 */
.nw-outline.nw-outline-page{
  position:relative;display:flex;flex-direction:column;flex:1 1 auto;height:100%;min-height:0;
}
.nw-omp-work{
  flex:1 1 auto;min-height:0;display:flex;gap:12px;
}
.nw-omp-stagewrap{
  position:relative;flex:1 1 auto;min-width:0;min-height:0;
}
.nw-outline-page .nw-outline-stage{
  position:absolute;inset:0;min-height:0;border-radius:var(--nw-r-card);
  background-color:var(--nw-bg);
  /* 一层几乎看不见的点阵：空白画布不再像「没加载出来」，也给了拖拽一个参照。 */
  background-image:radial-gradient(circle,
    color-mix(in srgb, var(--nw-fg) 9%, transparent) 0 0.7px, transparent 0.8px);
  background-size:18px 18px;background-position:-1px -1px;
}
/* 页里的「新建分支」不再用整块品牌色：画布上最响的应该是内容，而不是按钮。 */
.nw-outline-page .nw-outline-tools .nw-btn[data-kind="primary"]{
  background:var(--nw-surface-1);color:var(--nw-brand);border-color:var(--nw-line);
}
.nw-outline-page .nw-outline-tools .nw-btn[data-kind="primary"]:hover:not(:disabled){
  background:var(--nw-surface-2);border-color:var(--nw-brand);filter:none;
}
.nw-omp-inspector{
  position:relative;flex:0 0 340px;width:340px;height:100%;max-height:100%;
  display:flex;flex-direction:column;min-height:0;overflow:auto;
  padding:12px 14px 12px;
  border:1px solid var(--nw-line);border-radius:14px;
  background:var(--nw-surface-1);
  box-shadow:var(--nw-shadow-1);
  animation:nw-omp-in .18s ease-out;
}
@keyframes nw-omp-in{from{opacity:0;transform:translateX(8px);}to{opacity:1;transform:none;}}
.nw-omp-inspector-head{
  display:flex;align-items:center;justify-content:space-between;
  gap:8px;margin:0 0 8px;padding-bottom:8px;
  border-bottom:1px solid var(--nw-line-soft);
}
.nw-omp-inspector-head strong{font-size:12px;font-weight:600;letter-spacing:.04em;color:var(--nw-fg-soft);}
.nw-omp-inspector-close{
  display:inline-flex;align-items:center;justify-content:center;
  width:24px;height:24px;padding:0;border:1px solid transparent;border-radius:6px;
  background:transparent;color:var(--nw-fg-soft);cursor:pointer;
}
.nw-omp-inspector-close:hover{background:var(--nw-surface-2);color:var(--nw-fg);}
.nw-omp-inspector .nw-outline-detail{
  padding:0;border-left:0;overflow:visible;flex:1 1 auto;
}
.nw-omp-stage-empty{display:flex;align-items:center;justify-content:center;}
.nw-omp-empty{max-width:420px;display:flex;flex-direction:column;align-items:center;gap:10px;text-align:center;}
.nw-omp-empty strong{font-family:var(--nw-reading-font);font-size:20px;font-weight:600;}
.nw-omp-empty p{margin:0;color:var(--nw-fg-soft);font-size:var(--nw-fs-tiny);line-height:1.8;}
.nw-omp-empty .nw-omp-empty-quote{
  max-width:340px;margin:2px 0 4px;padding:7px 12px;text-align:left;
  border-left:2px solid var(--nw-line-strong);border-radius:0 6px 6px 0;
  background:color-mix(in srgb,var(--nw-fg) 3%,transparent);
  font-family:var(--nw-reading-font);font-size:13px;line-height:1.9;color:var(--nw-fg);
}
/* 只看本章、且这一章还没拆小节：不是「空页面」，而是一张放到左上的本章骨架卡。 */
.nw-omp-stage-empty[data-leaf="1"]{display:block;padding:56px 48px;overflow:auto;}
.nw-omp-stage-empty[data-leaf="1"] .nw-omp-empty{
  max-width:560px;align-items:flex-start;text-align:left;gap:12px;
  padding:26px 28px 24px;border:1px solid var(--nw-line);border-radius:14px;
  background:linear-gradient(180deg,color-mix(in srgb,var(--nw-fg) 2.4%,transparent),transparent 60%),var(--nw-bg);
  box-shadow:var(--nw-shadow-2);
}
.nw-omp-empty-kicker{
  font-size:10.5px;font-weight:600;letter-spacing:.16em;color:var(--nw-brand);
}
.nw-omp-stage-empty[data-leaf="1"] .nw-omp-empty strong{font-size:23px;line-height:1.45;}
.nw-omp-stage-empty[data-leaf="1"] .nw-omp-empty p{font-size:12.5px;}
.nw-omp-stage-empty[data-leaf="1"] .nw-omp-empty{max-width:720px;}
.nw-omp-leafgrid{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(180px,.65fr);gap:26px;width:100%;align-items:start;}
.nw-omp-leafmain{display:flex;flex-direction:column;align-items:flex-start;gap:10px;min-width:0;}
.nw-omp-leafhint{color:var(--nw-fg-soft);font-style:italic;}
.nw-omp-leafstats{
  display:flex;flex-direction:column;gap:7px;min-width:0;
  padding:10px 12px;border:1px solid var(--nw-line);border-radius:10px;
  background:color-mix(in srgb,var(--nw-fg) 2%,transparent);
}
.nw-omp-leafstat{display:flex;align-items:baseline;justify-content:space-between;gap:12px;font-size:11px;color:var(--nw-fg-soft);}
.nw-omp-leafstat strong{font-family:var(--nw-ui-font);font-size:12.5px;font-weight:600;color:var(--nw-fg);font-variant-numeric:tabular-nums;}
.nw-omp-leafstat strong[data-state="done"]{color:var(--nw-ok);}
.nw-omp-leafstat strong[data-state="writing"]{color:var(--nw-warn);}
.nw-omp-leafbar{height:4px;border-radius:2px;background:var(--nw-surface-2);overflow:hidden;}
.nw-omp-leafbar i{display:block;height:100%;background:color-mix(in srgb,var(--nw-brand) 72%,transparent);border-radius:2px;}
.nw-omp-empty-acts{display:flex;align-items:center;gap:8px;margin-top:6px;flex-wrap:wrap;}
@container nw (max-width: 700px){
  .nw-omp-leafgrid{grid-template-columns:minmax(0,1fr);gap:14px;}
}

@container nw (max-width: 820px){
  .nw-omp-work{flex-direction:column;gap:10px;}
  .nw-omp-stagewrap{min-height:260px;}
  .nw-omp-inspector{
    flex:0 0 auto;width:auto;height:auto;max-height:44%;
  }
  .nw-outline-unbound{top:48px;}
  .nw-outline-tools{max-width:calc(100% - 20px);overflow:auto;}
  .nw-outline-search,.nw-outline-searchhit,.nw-outline-legend,.nw-outline-legenditem{display:none;}
  .nw-omp-stats{display:none;}
  .nw-omp-scope{margin-left:auto;}
  .nw-omp-heading em{display:none;}
}

@container nw (max-width: 720px){
  .nw-outline{grid-template-columns:1fr;height:auto;}
  .nw-outline-stage{min-height:320px;}
  .nw-outline-detail{border-left:0;border-top:1px solid var(--nw-line);padding-left:0;padding-top:10px;max-height:40vh;}
}
`);
})();
