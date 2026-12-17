;(() => {
  'use strict';

  // ===========================================================================
  // 98h-mobile.js — 手机端的一层补充样式（触屏命中面积 + 窄容器排版）。
  //
  // 为什么单独一个文件：CSS_PARTS 是按文件名顺序拼的，98h 排在最后，等优先级时
  // 后写的赢——这一层要压过 60-editor / 62-read / 46-* / 97-theme 里同优先级的
  // 规则，就不能塞进 98b-responsive（它排在 98c…98g 前面，会被后面的规则盖掉）。
  //
  // 两条独立的轴，不要混：
  //   · 触屏（(hover:none) and (pointer:coarse)）——只管「点得准不准」，不管宽度。
  //     桌面上的触摸本、窄窗口里的鼠标都不该被误伤，所以用媒体查询而不是容器查询。
  //   · 窄容器（@container nw ≤560px）——只管「排得下排不下」。nw 是 .nw-root，
  //     插件在宿主里是面板，窗口宽不代表面板宽，所以一律用容器查询，不用 vw。
  //
  // 只改样式与命中面积，不动任何功能逻辑、不改 DOM、不改类名、不用 !important。
  // 桌面（>560px 容器 + 鼠标）逐像素不变。
  // ===========================================================================

  NW.CSS_PARTS.push(`
/* ================================================ 触屏：命中面积 ==== */
@media (hover: none) and (pointer: coarse){
  /* 页角双签：26px 的圆井在手指下太小，整条胶囊长到 38px（32px 的井）。 */
  .nw-surface-acts,.nw-folio{height:38px;padding:3px;}
  .nw-surface-acts{top:8px;left:8px;}
  .nw-folio{top:8px;right:8px;}
  .nw-surface-acts .nw-homebtn,
  .nw-surface-acts .nw-actbtn{width:32px;height:32px;}
  .nw-surface-acts .nw-homebtn.has-lbl{width:auto;gap:5px;padding:0 12px 0 10px;}
  .nw-surface-acts .nw-acts-div{height:18px;}
  .nw-folio .nw-folio-capture,
  .nw-folio .nw-folio-open{height:32px;padding:0 12px;}

  /* 页边批注签 18px：left 是 JS 按纸面几何算的，加宽会把它挤出纸外。
     所以不动盒子，只在外围套一圈透明命中区（点击面积 38px）。 */
  .nw-mark-side::after{content:'';position:absolute;inset:-10px;}

  /* 目录抽屉：顶上的图标钮 24px、章节行上的动作 26px。
     注意这里必须照抄原选择器——图标钮是 .nw-btn[data-kind="icon"]（40-ui.js 24px），
     抽屉顶栏那几颗还被 .nw-shelf-topacts 压到 24px，章节行那几颗是 (0,4,0) 的 26px。
     同选择器、写在后面，等优先级才压得过。 */
  .nw-shelf-topacts .nw-btn[data-kind="icon"],
  .nw-shelf-topacts .nw-shelf-iconbtn{width:36px;height:36px;}
  .nw-shelf .nw-row-actions .nw-btn[data-kind="icon"],
  .nw-shelf .nw-row-actions .nw-shelf-iconbtn{width:32px;height:32px;}

  /* 阅读页顶栏：窄钮（A−/A+/设置）只有 22px 宽，其余 34px。 */
  .nw-read-bar-btn,.nw-read-bar-close{width:38px;height:38px;}
  .nw-read-bar-btn[data-narrow="1"]{width:30px;}

  /* 大纲：工具条、节点操作条、折叠钮、拖动把手。
     这些都在画布里，跟着 zoom 一起缩放——窄屏最小缩放是 0.8（96-outline-canvas.js），
     所以按 0.8 反推：36px 的钮落到屏幕上约 29px，仍然点得准。 */
  .nw-omp .nw-outline-tools .nw-btn{height:36px;min-width:36px;}
  .nw-outline-actions{gap:2px;padding:3px;}
  .nw-outline-act{width:36px;height:36px;}
  .nw-outline-fold{width:26px;height:26px;}
  .nw-outline-grip{width:16px;height:34px;opacity:.5;}
  /* 触屏没有 hover：选中即展开操作条（加章 / 关联 / 删除）。
     :not([data-acts-hidden]) 保留 R255 的「点完就收」——点完一颗按钮条子仍会收起，
     再点一次这张卡（pointerenter 会复位标记）就又出来。 */
  .nw-outline-node[data-selected="1"]:not([data-acts-hidden="1"]) .nw-outline-actions,
  .nw-outline-root:not([data-acts-hidden="1"]) .nw-outline-actions{
    opacity:1;pointer-events:auto;transform:translateY(0);
  }
  .nw-outline-root:not([data-acts-hidden="1"]){z-index:6;}
  .nw-outline-node[data-selected="1"] .nw-outline-grip{opacity:.8;}

  /* 大纲顶栏 */
  .nw-omp-back,.nw-omp-chars{height:38px;}
  .nw-omp-scopebtn{height:32px;padding:0 13px;}
  .nw-omp-close{width:38px;height:38px;}

  /* 人物页：筛选胶囊 26px、「记一条」27px、关系里的文字链 19px、删除钮 22px。 */
  .nw-chr-back{min-height:38px;}
  .nw-chr-close{width:38px;height:38px;}
  .nw-chr-filter{height:34px;}
  .nw-chr-input,.nw-chr-searchinput{height:36px;}
  .nw-chr-addlog{height:36px;padding:0 12px;}
  .nw-chr-textbtn{min-height:32px;padding:6px 9px;}
  .nw-chr-iconbtn{width:34px;height:34px;}
  .nw-chr-chipbtn{min-height:32px;}
  .nw-chr-linkbtn{min-height:30px;display:inline-flex;align-items:center;}

  /* 首页那类文字链（「刷新」「去设置 →」）只有 21px 高。
     只动 button.nw-link（55-welcome.js 里独立成行的动作钮），不动正文里的
     <a class="nw-link">——把行内链接改成 inline-flex 会让它不再随行折行。 */
  button.nw-link{min-height:32px;padding:6px 8px;display:inline-flex;align-items:center;}

  /* 设置对话框的页签与页脚按钮 */
  .nw-settings-navbtn{height:40px;}
  .nw-modal-foot .nw-btn{min-height:42px;}

  /* iOS / 部分安卓 WebView：聚焦时字号小于 16px 的输入框会把整页顶大一圈，
     打完字还得手动缩回去。把界面类输入框统一抬到 16px。
     正文那个 textarea 不在其列——它由 --nw-size 决定（20px），不能被这条压掉。 */
  .nw-input,.nw-select,.nw-textarea,
  .nw-chr-input,.nw-chr-textarea,.nw-chr-searchinput,
  .nw-outline-edit,.nw-find-input,
  .nw-shelf-searchbar input{font-size:16px;}
}

/* ============================================== 窄容器：手机竖屏 ==== */
@container nw (max-width: 560px){
  /* ---- 编辑页：390px 的屏上正文只剩 214px（一行十个字）----
     根因是桌面坞的避让规则：末字离面板右缘 88px（60-editor.js 的 DOCK_CLEAR_PX）。
     手机上工具坞是底栏、没有 .nw-dock-fab，JS 已经不再写这条车道（同一个改动），
     这里把纸面自己的侧距收窄：24px 一侧，纸宽 374px，一行十六个字。
     24px 是批注签定的：签的 left = 纸宽 - 22（60-editor.js:4394），18px 的签要
     完全落在正文右侧留白里，侧距就不能小于 22px。
     顶距不动（56px）——页角胶囊就压在上面，第一行字必须让开它。 */
  .nw-root .nw-surface{--nw-pad-x:24px;--nw-pad-y:56px;--nw-gutter-x:0px;}
  .nw-scroll{padding-left:8px;padding-right:8px;}

  /* ---- 大纲页顶栏：五个元素把书名挤成 13px 宽 ----
     统计与面包屑在 820px 断点已经隐藏；剩下「回到写作 / 人物 / 范围 / 关闭」四个控件
     加起来 351px，书名只能分到 13px。改成两行：书名独占第一行（省略号截断），
     控件排第二行，关闭钮靠右。 */
  .nw-omp-bar{flex-wrap:wrap;gap:6px;row-gap:6px;padding:8px 10px;}
  .nw-omp-heading{order:-1;flex:1 1 100%;min-width:0;gap:6px;}
  .nw-omp-heading span{display:none;}
  .nw-omp-heading em{display:none;}
  .nw-omp-heading strong{max-width:none;font-size:16px;}
  .nw-omp-stats{display:none;}
  .nw-omp-back,.nw-omp-chars,.nw-omp-scope,.nw-omp-close{flex:0 0 auto;}
  .nw-omp-close{margin-left:auto;}
  .nw-omp-body{padding:10px 10px 12px;}

  /* ---- 阅读页：手机上不要桌面，纸铺满左右两边 ----
     纸宽 = --nw-read-box（正文栏宽）+ --nw-read-sheet-pad × 2，而正文栏宽 = 舞台宽 −
     舞台左右 padding。所以「舞台 padding == sheet-pad」时，纸宽正好等于舞台宽，
     两边一点桌面都不露（多 1px 纸就被裁，少 1px 就露出桌面色）。
     批注签也靠这个 20px 的页边距：签 17px 宽，落在正文右缘 +3 起，右缘 2px 收在纸内
     （签的 left 是 JS 按几何算的，这里用 translateX(−2px) 把它往回收，不动脚本）。
     硬壳板（书口）比纸宽 62px，手机上收起；上下仍留 8px 桌面当「纸的上下沿」。 */
  .nw-read{
    --nw-read-sheet-pad:20px;
    --nw-read-air:8px;
    --nw-read-band-top:36px;
    --nw-read-band-bottom:36px;
  }
  .nw-read-boards{display:none;}
  .nw-read-stage{padding-left:20px;padding-right:20px;}
  .nw-read .nw-mark-side:not([data-side="left"]){transform:translateX(-2px);}
  .nw-read-bar{padding:10px 12px 0;gap:8px;}

  /* ---- 人物页：顶栏别把书名压没 ---- */
  .nw-chr-top{gap:6px;padding:0 10px;}
  .nw-chr-book{max-width:40vw;}
  .nw-chr-brand em{display:none;}
}

/* ============================================== 人物页（R266）====
   列表被筛空（或还没选人）时，右栏的空白态已经讲清楚了原因；手机单列布局里
   再整列铺一块「人物日志 · 先选一个人物」的空面板只是重复一句废话、把页面
   拖长一屏。和 46-characters-css 的 720px 单列断点对齐；桌面三栏里日志栏
   仍占第三列不动（那里是「还在，只是没人可记」的布局约定）。 */
@media (max-width: 720px){
  .nw-chr-logs[data-empty="1"]{display:none;}
}

/* ==================================================== 安全区（刘海 / 底条） ==== */
/* 只在 viewport-fit=cover 的容器里 env() 才非 0；宿主已经内缩时它就是 0，不会重复留白。 */
@supports (padding: env(safe-area-inset-top)){
  @container nw (max-width: 560px){
    .nw-status{padding-bottom:env(safe-area-inset-bottom,0px);}
    .nw-read-bar{padding-top:calc(10px + env(safe-area-inset-top,0px));}
    .nw-omp-bar{padding-top:calc(8px + env(safe-area-inset-top,0px));}
    .nw-chr-top{height:calc(56px + env(safe-area-inset-top,0px));padding-top:env(safe-area-inset-top,0px);}
  }
}
`);
})();
