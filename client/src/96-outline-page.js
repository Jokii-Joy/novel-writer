;(() => {
  'use strict';

  const { h } = NW;

  // 整屏层：root 平时是宿主给的那一列，挂上这个类才铺满面板；
  // 顶边从宿主自己的标题栏/菜单条下沿起算（--nw-chrome-top 由 90-app.js 写入）。
  NW.CSS_PARTS = NW.CSS_PARTS || [];
  NW.CSS_PARTS.push(`
.nw-root.nw-outlining{position:fixed;
  inset:max(var(--nw-chrome-top,0px),var(--dsh-frame-top-clearance,0px),var(--dsh-windows-titlebar-height,0px),var(--dsh-frame-chrome-top,0px)) 0 0 0;
  z-index:900;height:auto;}
`);

  /**
   * 大纲 = 一张铺满面板的思维导图（R244）。
   *
   * 工作台本体在 `NW.dialogs.Outline` 里——它保留对话框形态，也能用 `page`
   * 模式渲染成这一整页；这里只负责把页面铺满宿主工作区，不复制数据逻辑。
   * `page:true` 时只换外壳：没有遮罩、没有小窗，画布直接吃满面板，顶上一条
   * 「回到写作 / 书名 / 全书·只看本章 / 关闭」的栏。
   *
   * 所有数据读写（outlines 桶、章节绑定、拖拽改结构）都还在那个组件里，
   * 这里刻意不复制一份，避免两套状态各写各的盘。
   */
  NW.OutlinePage = function OutlinePage(props) {
    const p = props || {};
    if (!NW.dialogs || typeof NW.dialogs.Outline !== 'function') {
      return h('div', { className: 'nw-omp' }, '大纲组件没有加载');
    }
    return h(NW.dialogs.Outline, {
      page: true,
      novelId: p.novelId,
      // 从某一章的编辑页进来：默认「只看本章」，并选中这一章那个节点。
      focusChapterId: p.focusChapterId == null ? '' : String(p.focusChapterId),
      chapters: Array.isArray(p.chapters) ? p.chapters : [],
      onClose: p.onClose,
      onToast: p.onToast,
      onSelectChapter: p.onSelectChapter,
      // R248：大纲顶上那条「人物」——由 app 决定人物页开哪本书、筛哪一章。
      onCharacters: p.onOpenCharacters,
      // 生成章节 / 绑定会改章节表，通知外面刷新书架与当前章。
      onAfterReplace: p.onChanged,
      onChanged: p.onChanged,
    });
  };
})();
