;(() => {
  'use strict';

  // ============================================================ Shell theme ==
  //
  // The plugin ships five themes (R19: harness / ink / card / guofeng removed).
  // The writing surface owns the paper and the ink per theme inside
  // 60-editor.js; this file carries the *shell* - toolbar, sidebar, status bar,
  // dialogs, dock - into the same palette.
  //
  // Mechanism: re-map the host --dsw-alias-* vocabulary inside .nw-root only.
  // Every rule in the plugin colours itself from those aliases (directly, or
  // through the --nw-* derivation in 05-css.js), so one scoped remap moves the
  // whole chrome without touching a single component rule. Nothing outside
  // .nw-root is affected - the host UI keeps its own theme.
  //
  // Values (docs/CONTRACT-R5.md section 2):
  //   claude     paper #faf4e9 ink #1b1813 terracotta #c4532f rule #e6dccb
  //   eye        paper #cce8cf ink #1f2a20 accent #2f6b3c
  //   night      paper #151517 ink #f9fafb accent #e0a46a (warm brass, R116)
  //   newspaper  paper #ecdfbe ink #1a1913 accent #8c2b22 serif, r2
  //   magazine   paper #ffffff ink #14171a accent #d0021b sans, r14
  // ===========================================================================
  NW.CSS_PARTS.push(`
/* ============================================================ claude ====== */
.nw-root[data-theme="claude"]{
  --dsw-alias-bg-base:#faf4e9;
  --dsw-alias-bg-layer-1:#f2ebdc;
  --dsw-alias-bg-layer-2:#e7ddca;
  --dsw-alias-bg-overlay:#fdf9f0;
  --dsw-alias-border-l1:#ece4d4;
  --dsw-alias-border-l2:#e2d7c3;
  --dsw-alias-brand-primary:#c4532f;
  --dsw-alias-label-primary:#1b1813;
  --dsw-alias-label-secondary:#6d6558;
  --dsw-alias-state-error-primary:#b8463c;
  --dsw-alias-state-idle-primary:#a8a49a;
  --dsw-alias-state-success-primary:#3f7d5a;
  --dsw-alias-state-warn-primary:#a9761d;
  --dsw-specific-sidebar-fill:#f3ecdd;
  color-scheme:light;
}

/* =============================================================== eye ====== */
.nw-root[data-theme="eye"]{
  --dsw-alias-bg-base:#cce8cf;
  --dsw-alias-bg-layer-1:#c5e3c8;
  --dsw-alias-bg-layer-2:#b9dcbd;
  --dsw-alias-bg-overlay:#d8eeda;
  --dsw-alias-border-l1:#c0dfc4;
  --dsw-alias-border-l2:#b6d6ba;
  --dsw-alias-brand-primary:#2f6b3c;
  --dsw-alias-label-primary:#1f2a20;
  /* 原来的 #55684f 在纸面上已只有 4.60:1，压在 input 的 overlay 上跌到 4.27；
     加深到 #4d6048 后 bg/panel/surface-2/overlay 四层全部 ≥4.59，占位符与
     次要标签才稳过 4.5。 */
  --dsw-alias-label-secondary:#4d6048;
  --dsw-alias-state-error-primary:#9c332e;
  --dsw-alias-state-idle-primary:#6d7d6b;
  --dsw-alias-state-success-primary:#2f7a42;
  --dsw-alias-state-warn-primary:#8a6410;
  --dsw-specific-sidebar-fill:#c3dfc6;
  color-scheme:light;
}

/* ============================================================= night ====== */
.nw-root[data-theme="night"]{
  /* R88: the dark palette follows the host's dark theme so the plugin reads as
     a panel of the host: base neutral-950, raised layers 875/850/800,
     white-alpha borders and off-white text. R116 replaced the host's blue
     accent with a warm brass one — the blue fought the lock-screen lamp and
     the paper tones, and the brass sits between them without going sepia. */
  --dsw-alias-bg-base:#151517;
  --dsw-alias-bg-layer-1:#232324;
  --dsw-alias-bg-layer-2:#2c2c2e;
  --dsw-alias-bg-overlay:#232324;
  --dsw-alias-border-l1:#ffffff0f;
  --dsw-alias-border-l2:#ffffff1f;
  --dsw-alias-brand-primary:#e0a46a;
  --dsw-alias-label-primary:#f9fafb;
  --dsw-alias-label-secondary:#cfd3d6;
  --dsw-alias-state-error-primary:#f25a5a;
  --dsw-alias-state-idle-primary:#81858c;
  --dsw-alias-state-success-primary:#22c55e;
  --dsw-alias-state-warn-primary:#f59e0b;
  --dsw-specific-sidebar-fill:#1b1b1c;
  /* The brass accent is light enough that it keeps the dark label the host
     pairs with its own blue: #fff would drop to ~2:1. */
  --nw-on-brand:#0f1115;
  /* On a dark ground the paper-on-paper shadows vanish unless they deepen. */
  --nw-shadow-1:0 1px 2px rgba(0,0,0,.42);
  --nw-shadow-2:0 8px 26px rgba(0,0,0,.48);
  --nw-shadow-3:0 2px 8px rgba(0,0,0,.46), 0 26px 68px rgba(0,0,0,.62);
  color-scheme:dark;
}
/* The modal is "paper": at night that means slightly *lighter* than the page,
   otherwise the sheet would read as a hole rather than a page. */
.nw-root[data-theme="night"] .nw-modal{background:#232324;}
.nw-root[data-theme="night"] .nw-toast{background:#2c2c2e;}
/* R21/R63/R64/R65: the rows are transparent boxes and each one paints its own
   paper chip through ::before, so at night the chip has to be *lighter* than the
   page to look raised — hence the 7% override instead of the daylight 4%.
   R132: the FAB now wears the same chip as the rows (it used to be one flat
   brand-red circle), so this override covers it too — the disc gets the same
   night lift, and only its hover/expand tint goes red. */
.nw-root[data-theme="night"] .nw-dock{
  --nw-dock-card:color-mix(in srgb, var(--nw-fg) 7%, var(--nw-bg));
}

/* ============================================================== card ====== */
/* ========================================================= newspaper ====== */
/* 报纸：新闻纸底、全衬线、直角。Serif UI + square corners are the whole point,
   so both are set here rather than left to the component defaults. */
.nw-root[data-theme="newspaper"]{
  --dsw-alias-bg-base:#ecdfbe;
  --dsw-alias-bg-layer-1:#e5d7b2;
  --dsw-alias-bg-layer-2:#dbcaa0;
  --dsw-alias-bg-overlay:#f5edd7;
  --dsw-alias-border-l1:#d9cfae;
  --dsw-alias-border-l2:#cfc399;
  --dsw-alias-brand-primary:#8c2b22;
  --dsw-alias-label-primary:#1c1b17;
  --dsw-alias-label-secondary:#5f5b4e;
  --dsw-alias-state-error-primary:#a33124;
  --dsw-alias-state-idle-primary:#a09a88;
  --dsw-alias-state-success-primary:#4a6b3d;
  --dsw-alias-state-warn-primary:#8a6410;
  --dsw-specific-sidebar-fill:#e8dbb8;
  --nw-r-card:2px;
  --nw-r-control:2px;
  --nw-r-modal:3px;
  --nw-r-pill:2px;
  --nw-shadow-1:0 1px 2px rgba(28,27,23,.10);
  --nw-shadow-2:0 6px 20px rgba(28,27,23,.14);
  --nw-shadow-3:0 2px 8px rgba(28,27,23,.14), 0 22px 56px rgba(28,27,23,.20);
  --nw-ui-font-override:Georgia,"Times New Roman","Songti SC","Noto Serif CJK SC",serif;
  color-scheme:light;
}

/* ========================================================== magazine ====== */
/* 杂志 (R10)：亮白铜版纸、无衬线界面、编辑红做规则线与强调色。It is the one
   theme that is deliberately not bookish — a magazine page is a designed
   surface, so the accent carries more weight than the paper. Paper stays a
   flat colour (no gradient, no texture). */
.nw-root[data-theme="magazine"]{
  --dsw-alias-bg-base:#ffffff;
  --dsw-alias-bg-layer-1:#f7f8f9;
  --dsw-alias-bg-layer-2:#eef0f2;
  --dsw-alias-bg-overlay:#ffffff;
  --dsw-alias-border-l1:#e6e8eb;
  --dsw-alias-border-l2:#d8dbdf;
  --dsw-alias-brand-primary:#d0021b;
  --dsw-alias-label-primary:#14171a;
  --dsw-alias-label-secondary:#6a7078;
  --dsw-alias-state-error-primary:#c0392b;
  --dsw-alias-state-idle-primary:#a3a8b0;
  --dsw-alias-state-success-primary:#1f7a4d;
  --dsw-alias-state-warn-primary:#b07514;
  --dsw-specific-sidebar-fill:#fafbfc;
  --nw-r-card:14px;
  --nw-r-control:10px;
  --nw-r-modal:16px;
  --nw-shadow-1:0 1px 3px rgba(20,23,26,.06);
  --nw-shadow-2:0 12px 30px rgba(20,23,26,.08);
  --nw-shadow-3:0 4px 12px rgba(20,23,26,.06), 0 28px 64px rgba(20,23,26,.12);
  --nw-ui-font-override:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui,sans-serif;
  color-scheme:light;
}

/* ========================================================== magazine rules */
/* The editorial accent is a rule, not a wash: a 2px red bar under the section
   headings and a red left edge on the active journal row is what makes a
   magazine page read as designed rather than merely white. */
.nw-root[data-theme="magazine"] .nw-settings-section > h3,
.nw-root[data-theme="magazine"] .nw-settings-section > h4{
  position:relative;
}
.nw-root[data-theme="magazine"] .nw-settings-section > h3::after{
  content:"";
  position:absolute;left:0;bottom:-6px;
  width:22px;height:2px;border-radius:1px;
  background:var(--dsw-alias-brand-primary);
}
.nw-root[data-theme="magazine"] .nw-journal-item[data-active="1"],
.nw-root[data-theme="magazine"] .nw-shelf-novel.is-active,
.nw-root[data-theme="magazine"] .nw-shelf-row[aria-selected="true"]{
  box-shadow:inset 3px 0 0 var(--dsw-alias-brand-primary);
}
.nw-root[data-theme="magazine"] .nw-btn[data-kind="primary"]{
  font-weight:600;
  letter-spacing:.01em;
}

/* ---------------------------------------------------------------------------
   Shared theme polish. These are shell-level adjustments that are true for every
   theme that is not "follow the host": the toolbar carries no separate fill (the
   page colour runs through it) and the status bar keeps only its hairline.
   ------------------------------------------------------------------------- */
.nw-root[data-theme="claude"] .nw-toolbar,
.nw-root[data-theme="eye"] .nw-toolbar,
.nw-root[data-theme="newspaper"] .nw-toolbar,
.nw-root[data-theme="magazine"] .nw-toolbar{
  background:
    linear-gradient(180deg, color-mix(in srgb, var(--nw-surface-overlay) 55%, transparent), transparent 84%),
    var(--nw-bg);
}
.nw-root[data-theme="night"] .nw-toolbar{
  background:
    linear-gradient(180deg, rgba(255,255,255,.03), transparent 84%),
    var(--nw-bg);
}

/* ---------------------------------------------------------------------------
   Per-theme control shapes. The aliases above only move colour; a theme that
   changes its *form language* (square newspaper, pill-shaped cards) has to say
   so explicitly, otherwise every theme keeps the Claude control geometry.
   ------------------------------------------------------------------------- */
.nw-root[data-theme="newspaper"] .nw-btn,
.nw-root[data-theme="newspaper"] .nw-iconbtn,
.nw-root[data-theme="newspaper"] .nw-input,
.nw-root[data-theme="newspaper"] .nw-select,
.nw-root[data-theme="newspaper"] .nw-chip,
.nw-root[data-theme="newspaper"] .nw-modal,
.nw-root[data-theme="newspaper"] .nw-card,
.nw-root[data-theme="newspaper"] .nw-journal-item,
.nw-root[data-theme="newspaper"] .nw-choice{
  border-radius:var(--nw-r-hair);
}
.nw-root[data-theme="newspaper"] .nw-toolbar,
.nw-root[data-theme="newspaper"] .nw-statusbar{
  border-bottom-width:2px;
}
.nw-root[data-theme="newspaper"] .nw-toolbar-label,
.nw-root[data-theme="newspaper"] .nw-title{
  font-family:Georgia,"Times New Roman","Songti SC",serif;
  letter-spacing:.01em;
}
.nw-root[data-theme="newspaper"] .nw-dialog-title,
.nw-root[data-theme="newspaper"] .nw-section-title{
  font-variant:small-caps;
  letter-spacing:.06em;
}

`);
})();
