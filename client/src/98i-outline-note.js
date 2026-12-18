;(() => {
  'use strict';

  // ===========================================================================
  // 98i-outline-note.js — R269 大纲 · 章后面「无边框旁注」的一层样式。
  //
  // 旁注是挂在章节点后面的子节点（kind === 'note' 且有 parentId），数据、布局、
  // 交互在 10-db / 47-outline-layout / 96-outline-canvas / 95-dialogs 里；这里只管
  // 它「看起来是一句批注」：
  //   · 没有卡片底、没有描边、没有阴影、没有圆角 —— 和 98f-atelier 给卡片的那套
  //     「纸卡 + 阴影 + 悬停抬边」整体对消（同选择器多一层 .nw-outline-note，
  //     优先级高一级，且本文件排在最后，等优先级时也后赢）；
  //   · 打字时也不加边框：只多一条下划线，光标就落在字里（「无边框，但可以直接输入」）；
  //   · 悬停才露右端那颗「×」（位置在布局给的右侧 26px 内边距里，不压字）；
  //   · 连线细一点淡一点：旁注是批注，不是结构。
  // 不改几何：宽高仍由 47-outline-layout.js 写在内联 style 上。
  // ===========================================================================

  NW.CSS_PARTS = NW.CSS_PARTS || [];
  NW.CSS_PARTS.push(`
/* ============================================ R269 大纲 · 章后无边框旁注 ==== */
.nw-outline-node.nw-outline-note,
.nw-outline-node.nw-outline-note:hover,
.nw-outline-node.nw-outline-note[data-selected="1"],
.nw-outline-node.nw-outline-note[data-current="1"]{
  display:flex;flex-direction:row;align-items:center;justify-content:flex-start;
  gap:0;padding:0 26px 0 4px;
  border:0;border-radius:0;
  background:none;
  box-shadow:none;
  z-index:auto;
}
.nw-outline-node.nw-outline-note:hover{z-index:4;}
.nw-outline-node.nw-outline-note[data-selected="1"]{z-index:4;}
.nw-outline-node.nw-outline-note::after,
.nw-outline-node.nw-outline-note[data-selected="1"]::after{display:none;}

.nw-outline-note-text{
  display:block;flex:1 1 auto;min-width:0;max-width:100%;
  font-family:var(--nw-reading-font);
  font-size:13px;line-height:20px;letter-spacing:.01em;
  color:var(--nw-fg-soft);
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
  transition:color var(--nw-t-fast) var(--nw-e-out);
}
.nw-outline-node.nw-outline-note:hover .nw-outline-note-text,
.nw-outline-node.nw-outline-note[data-selected="1"] .nw-outline-note-text{color:var(--nw-fg);}
.nw-outline-note-ph{
  display:block;flex:1 1 auto;min-width:0;
  font-family:var(--nw-reading-font);font-size:12.5px;line-height:20px;
  color:var(--nw-fg-soft);opacity:.42;font-style:italic;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
}

/* 输入态：还是那一行字、那个位置，只多一条下划线。 */
.nw-outline-node.nw-outline-note[data-editing="1"]{padding-right:4px;cursor:text;}
.nw-outline-note-edit{
  flex:1 1 auto;width:100%;min-width:0;height:22px;padding:0 2px;
  border:0;border-bottom:1px solid var(--nw-line-strong);
  border-radius:0;background:transparent;box-shadow:none;
  font-family:var(--nw-reading-font);font-size:13px;line-height:22px;
  color:var(--nw-fg);
}
.nw-outline-note-edit:focus{outline:none;border-bottom-color:var(--nw-brand);background:transparent;}
.nw-outline-note-edit::placeholder{color:var(--nw-fg-soft);opacity:.45;font-style:italic;}

/* 悬停才露的「×」：贴着旁注右端，落在右侧内边距里，不压字、不带底。 */
.nw-outline-node.nw-outline-note .nw-outline-note-actions{
  left:auto;right:0;top:50%;bottom:auto;z-index:6;
  padding:0;border:0;border-radius:0;background:transparent;box-shadow:none;
  transform:translateY(-50%);
}
.nw-outline-node.nw-outline-note:hover:not([data-acts-hidden="1"]) .nw-outline-note-actions,
.nw-outline-node.nw-outline-note .nw-outline-note-actions:focus-within{
  opacity:1;pointer-events:auto;transform:translateY(-50%);
}
.nw-outline-node.nw-outline-note .nw-outline-act[data-act="delete-note"]{width:18px;height:18px;border-radius:4px;}
.nw-outline-node.nw-outline-note .nw-outline-act[data-act="delete-note"]:hover{
  background:color-mix(in srgb, var(--nw-danger) 12%, transparent);color:var(--nw-danger);
}
.nw-outline-node.nw-outline-note .nw-outline-act[data-act="delete-note"]:focus-visible{
  outline:2px solid var(--nw-find-ring, var(--nw-brand));outline-offset:-2px;
}

/* 连线：旁注的线细一点、淡一点。 */
.nw-outline-link.nw-outline-link-note{stroke-width:1;opacity:.5;}

/* 搜索压暗沿用卡片的 data-match；状态图例不影响旁注（它不参与写作状态）。 */
.nw-outline-node.nw-outline-note[data-match="0"]{opacity:.3;}

/* 内容栏里的旁注详情：只有标题 + 挂在哪章 + 删除，间距略收。 */
.nw-outline-detail.nw-outline-detail-aside{gap:12px;}

/* 触屏：没有 hover，「×」给到 30px 命中；选中态也不改它的定位。 */
@media (hover: none) and (pointer: coarse){
  .nw-outline-node.nw-outline-note{padding-right:32px;}
  .nw-outline-node.nw-outline-note .nw-outline-act[data-act="delete-note"]{width:30px;height:30px;}
  .nw-outline-node.nw-outline-note .nw-outline-note-actions,
  .nw-outline-node.nw-outline-note[data-selected="1"] .nw-outline-note-actions{transform:translateY(-50%);}
}
`);
})();