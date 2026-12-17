;(() => {
  'use strict';

  // ===========================================================================
  // 05-css.js — the shell's visual language (Claude edition).
  //
  // A warm, quiet writing tool: paper under paper, hairlines instead of boxes,
  // serif where a title should feel read and sans where a control must feel
  // pushed. Every colour is an alias token re-mapped per theme in
  // 98-shell-theme.js; the only literals here are neutral black alphas, which
  // have no token peer.
  //
  //   type     16px / 1.55 base · 14px secondary · 13px micro · 17px panel title
  //   corners  card 12 · control 10 · modal 16 · pill 999
  //   metrics  toolbar 52 · status 34 · button 36 · icon 34 · input 38
  //   rhythm   8 / 10 / 12 / 16
  //
  // The tokens below are the single source of truth for the whole plugin; later
  // parts consume and refine them instead of inventing their own numbers.
  // ===========================================================================
  NW.CSS_PARTS.push(`
/* ---------------------------------------------------------------- tokens -- */
.nw-root{
  --nw-ui-font:var(--nw-ui-font-override,-apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei",system-ui,sans-serif);
  --nw-reading-font:"Iowan Old Style","Palatino Linotype",Palatino,Georgia,"Songti SC","Noto Serif CJK SC",
    "Source Han Serif SC","Noto Serif SC",STSong,SimSun,serif;

  /* type
     Four sizes, and the smallest one is 12px. Anything below 12 stops being
     "secondary" and starts being unreadable on a 1x display, so 10.5/11/11.5
     were folded up into --nw-fs-tiny in the R19 pass. */
  --nw-fs-base:16px;
  --nw-fs-second:14px;
  --nw-fs-micro:13px;
  --nw-fs-tiny:12px;
  /* 11px is the floor. It exists for tabular badges and page-margin numbers
     (mark tags), which used to be 9px and unreadable at 1x. Anything smaller
     than this is a bug, not a size. */
  --nw-fs-2xs:11px;
  --nw-fs-title:17px;
  --nw-lh-base:1.55;

  /* radii */
  --nw-r-hair:2px;
  --nw-r-chip:6px;
  --nw-r-card:12px;
  --nw-r-control:10px;
  --nw-r-modal:16px;
  --nw-r-pill:999px;

  /* focus — one ring for every focusable thing (buttons, inputs, cards). */
  --nw-focus:2px solid color-mix(in srgb, var(--nw-brand) 70%, transparent);

  /* metrics */
  --nw-h-btn:36px;
  --nw-h-iconbtn:34px;
  --nw-h-input:38px;
  --nw-h-toolbar:52px;
  --nw-h-status:34px;

  /* rhythm — every gap/padding in the plugin resolves to one of these.
     Before R19 about 75% of them were hand-written (6/8/10/4/5/7px all lived
     side by side), which is why rows never quite lined up. */
  --nw-sp-0:4px;--nw-sp-1:8px;--nw-sp-2:10px;--nw-sp-3:12px;
  --nw-sp-4:16px;--nw-sp-5:20px;--nw-sp-6:24px;

  /* Layering. Fifteen ad-hoc z-index values used to be scattered across the
     parts (0/1/2/3/4/5/7/8/20/30/33/34/39/40/60), which meant the notes card
     could end up above a modal by accident. These five rungs are the only
     values the plugin is allowed to use now; each one has exactly one job. */
  --nw-z-base:0;      /* in-flow content */
  --nw-z-float:10;    /* things that float over the manuscript: home/lock, notes, dock */
  --nw-z-panel:20;    /* side panels and popovers that must beat the floats */
  --nw-z-modal:40;    /* modal mask + dialog */
  --nw-z-toast:60;    /* toasts are always last */

  /* Surfaces. The host's layer tokens are not reliably distinct from the page
     background (in the light theme layer-1/2/overlay are all plain white), so
     elevation is derived from the foreground instead: mixing a trace of ink into
     the paper darkens a light theme and lightens a dark one, which keeps the
     same "stacked page" reading in every palette. */
  --nw-bg:var(--dsw-alias-bg-base);
  --nw-panel:color-mix(in srgb, var(--dsw-alias-label-primary) 2.5%, var(--nw-bg));
  --nw-sunken:color-mix(in srgb, var(--dsw-alias-label-primary) 5%, var(--nw-bg));
  --nw-surface-1:var(--nw-panel);
  --nw-surface-2:color-mix(in srgb, var(--dsw-alias-label-primary) 7%, var(--nw-bg));
  --nw-surface-overlay:color-mix(in srgb, var(--dsw-alias-label-primary) 4%, var(--nw-bg));
  --nw-line:var(--dsw-alias-border-l2);
  --nw-line-soft:var(--dsw-alias-border-l1);
  --nw-line-strong:color-mix(in srgb, var(--dsw-alias-label-secondary) 32%, transparent);
  --nw-brand:var(--dsw-alias-brand-primary);
  /* R88: label colour for filled brand controls. Light palettes keep white;
     the host-dark palette sets a dark label because its accent is light blue. */
  --nw-on-brand:#fff;
  --nw-fg:var(--dsw-alias-label-primary);
  --nw-fg-soft:var(--dsw-alias-label-secondary);
  --nw-danger:var(--dsw-alias-state-error-primary);
  --nw-ok:var(--dsw-alias-state-success-primary);
  --nw-warn:var(--dsw-alias-state-warn-primary);
  --nw-idle:var(--dsw-alias-state-idle-primary);

  /* Neutrals used only for elevation — there is no shadow token in the host.
     R19: these are derived from the ink rather than from black, so a dark
     palette gets a shadow that reads as depth instead of a grey smudge. The
     paper lift is the one exception: a sheet on a desk is darker underneath. */
  --nw-shadow-1:0 1px 2px color-mix(in srgb, var(--nw-fg) 6%, transparent);
  --nw-shadow-2:0 8px 24px color-mix(in srgb, var(--nw-fg) 10%, transparent);
  --nw-shadow-3:0 2px 6px color-mix(in srgb, var(--nw-fg) 8%, transparent),
                0 24px 64px color-mix(in srgb, var(--nw-fg) 18%, transparent);
  /* The manuscript sheet itself: a hairline plus one soft drop, enough to read
     as paper on a desk without turning the writing surface into a card. */
  --nw-shadow-paper:0 1px 1px color-mix(in srgb, var(--nw-fg) 5%, transparent),
                    0 12px 32px color-mix(in srgb, var(--nw-fg) 8%, transparent);
  /* Shared card language: outline nodes, character cards and log cards all
     resolve to these three, so one pass on a token moves every card together. */
  --nw-card-r:var(--nw-r-card);
  --nw-card-line:1px solid var(--nw-line);
  --nw-card-shadow:var(--nw-shadow-1);
  --nw-card-pad:12px;
  --nw-meta-size:11px;--nw-meta-lh:15px;
  --nw-ring:0 0 0 2px var(--nw-bg), 0 0 0 4px color-mix(in srgb, var(--nw-brand) 55%, transparent);
  --nw-ring-soft:0 0 0 3px color-mix(in srgb, var(--nw-brand) 16%, transparent);

  position:relative;display:flex;flex-direction:column;height:100%;min-height:0;min-width:0;
  color:var(--nw-fg);background:var(--nw-bg);
  font-family:var(--nw-ui-font);
  font-size:var(--nw-fs-base);line-height:var(--nw-lh-base);
  -webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale;
  text-rendering:optimizeLegibility;overflow:hidden;
  /* R13: the panel is a resizable column inside the host shell, so its width has
     almost nothing to do with the window width. Everything below sizes itself
     against this container instead of the viewport; the @media tiers in
     97-theme.js only remain as a belt-and-braces fallback for old engines. */
  container-type:inline-size;
  container-name:nw;
  transition:background-color var(--nw-dur-theme,var(--nw-dur)) var(--nw-ease,ease),
    color var(--nw-dur-theme,var(--nw-dur)) var(--nw-ease,ease);
}
.nw-root *{box-sizing:border-box;}
.nw-root ::selection{background:color-mix(in srgb, var(--nw-brand) 22%, transparent);}

/* One focus treatment for everything interactive. :where() keeps the
   specificity at zero so controls that paint their own ring still win. */
.nw-root :where(button, a, input, select, textarea, [tabindex]):focus-visible{
  outline:2px solid var(--nw-brand);outline-offset:2px;
}

/* --------------------------------------------------------------- toolbar -- */
.nw-toolbar{
  display:flex;align-items:center;gap:var(--nw-sp-1);
  padding:0 var(--nw-sp-4);flex:0 0 auto;min-height:var(--nw-h-toolbar);
  border-bottom:1px solid var(--nw-line);
  background:
    linear-gradient(180deg, color-mix(in srgb, var(--nw-surface-overlay) 60%, transparent), transparent 82%),
    var(--nw-bg);
  position:relative;z-index:var(--nw-z-float);
}
/* a hairline of brand under the strip: the only colour in the chrome at rest */
.nw-toolbar::after{
  content:'';position:absolute;left:0;right:0;bottom:-1px;height:1px;pointer-events:none;
  background:linear-gradient(90deg, transparent,
    color-mix(in srgb, var(--nw-brand) 20%, transparent) 20%,
    color-mix(in srgb, var(--nw-brand) 20%, transparent) 80%, transparent);
}
.nw-toolbar .nw-spacer{flex:1 1 auto;min-width:var(--nw-sp-1);}
.nw-title{
  font-family:var(--nw-reading-font);
  font-weight:600;font-size:var(--nw-fs-base);letter-spacing:.02em;
  display:flex;align-items:baseline;gap:var(--nw-sp-1);color:var(--nw-fg);max-width:38%;min-width:0;
  padding-right:var(--nw-sp-2);
}
.nw-title small{
  font-family:var(--nw-ui-font);font-weight:400;color:var(--nw-fg-soft);
  font-size:var(--nw-fs-second);letter-spacing:0;
  overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0;
}
/* group divider: any 1px span the toolbar emits between button runs */
.nw-toolbar > span[style*="width: 1px"],
.nw-toolbar > span[style*="width:1px"]{
  width:1px !important;height:22px !important;margin:0 6px;
  background:var(--nw-line) !important;flex:0 0 auto;align-self:center;
}

/* ------------------------------------------------------------------ body -- */
.nw-body{display:flex;flex:1 1 auto;min-height:0;position:relative;}
.nw-splitter{
  flex:0 0 8px;cursor:col-resize;background:transparent;position:relative;z-index:var(--nw-z-float);
  border-left:1px solid var(--nw-line);
  transition:background var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease);
}
.nw-splitter::after{
  content:'';position:absolute;top:50%;left:3px;transform:translateY(-50%);
  width:2px;height:28px;border-radius:var(--nw-r-hair);background:var(--nw-line-strong);
  opacity:.5;
  transition:opacity var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease),
    background var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease),
    height var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease);
}
.nw-splitter:hover::after,.nw-splitter[data-drag="1"]::after{
  background:var(--nw-brand);opacity:1;height:48px;
}
.nw-splitter:hover,.nw-splitter[data-drag="1"]{
  background:color-mix(in srgb, var(--nw-brand) 6%, transparent);
}
.nw-splitter:focus-visible{outline:2px solid var(--nw-brand);outline-offset:-2px;}
.nw-main{
  display:flex;flex-direction:column;flex:1 1 auto;min-width:0;min-height:0;
  background:var(--nw-bg);position:relative;
}

/* ------------------------------------------------------------ status bar -- */
.nw-status{
  display:flex;align-items:center;gap:var(--nw-sp-4);padding:0 var(--nw-sp-4);flex:0 0 auto;
  min-height:var(--nw-h-status);
  border-top:1px solid var(--nw-line-soft);
  background:var(--nw-bg);
  /* Was --nw-fg-soft, which lands at ~3.1:1 on the cream paper — under the 4.5:1
     the rest of the chrome holds to, and this is the one strip the writer reads
     without aiming at it. Mixing toward the paper keeps the same "quiet" rank
     while clearing ~5:1, and inverts correctly on the dark palettes. */
  color:color-mix(in srgb, var(--nw-fg) 78%, var(--nw-bg));
  font-size:var(--nw-fs-micro);letter-spacing:.01em;
  font-variant-numeric:tabular-nums;
}
.nw-status > span{display:inline-flex;align-items:center;gap:var(--nw-sp-0);min-width:0;white-space:nowrap;}
.nw-status > .nw-status-main{flex:0 0 auto;max-width:56%;overflow:hidden;text-overflow:ellipsis;}
.nw-status > .nw-status-mid{gap:var(--nw-sp-4);overflow:hidden;text-overflow:ellipsis;}
.nw-status > .nw-status-sec{flex:0 1 auto;overflow:hidden;text-overflow:ellipsis;}
/* Phone width: one number of the three, then drop the rest. 本章 is the one the
   writer is looking at; 本书 / 全部 are a directory-level fact. */
@container nw (max-width: 720px){
  .nw-status{gap:var(--nw-sp-3);}
  .nw-status > .nw-status-sec{display:none;}
  .nw-status-mid{gap:var(--nw-sp-3);}
  .nw-status-mid [data-w]{display:none;}
}
.nw-status .nw-dot{
  width:8px;height:8px;border-radius:50%;display:inline-block;margin-right:2px;flex:0 0 auto;
  background:var(--nw-idle);
  box-shadow:0 0 0 3px color-mix(in srgb, var(--nw-idle) 16%, transparent);
  transition:background var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease),
    box-shadow var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease);
}
.nw-status .nw-dot[data-state="ok"]{
  background:var(--nw-ok);box-shadow:0 0 0 3px color-mix(in srgb, var(--nw-ok) 16%, transparent);
}
.nw-status .nw-dot[data-state="busy"]{
  background:var(--nw-warn);box-shadow:0 0 0 3px color-mix(in srgb, var(--nw-warn) 18%, transparent);
  animation:nw-pulse 1.1s ease-in-out infinite;
}
.nw-status .nw-dot[data-state="err"]{
  background:var(--nw-danger);box-shadow:0 0 0 3px color-mix(in srgb, var(--nw-danger) 18%, transparent);
}
@keyframes nw-pulse{0%,100%{opacity:1}50%{opacity:.35}}

/* --------------------------------------------------------------- utility -- */
.nw-scroll{overflow:auto;min-height:0;}
.nw-hidden{display:none !important;}
.nw-dim{color:var(--nw-fg-soft);}
.nw-nowrap{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.nw-rule{height:1px;border:0;margin:var(--nw-sp-3) 0;
  background:linear-gradient(90deg, var(--nw-line), transparent);}

/* Slim, quiet scrollbars for every chrome scroller. The editor's own
   .nw-scroll keeps its palette-aware pair — not listed here on purpose. */
.nw-root :where(.nw-modal-body,.nw-suggest-list,.nw-diff,.nw-version-list,
  .nw-preview-text,.nw-journal-list,.nw-journal-detail){
  scrollbar-width:thin;scrollbar-color:var(--nw-line-strong) transparent;
}
.nw-root :where(.nw-modal-body,.nw-suggest-list,.nw-diff,.nw-version-list,
  .nw-preview-text,.nw-journal-list,.nw-journal-detail)::-webkit-scrollbar{width:8px;height:8px;}
.nw-root :where(.nw-modal-body,.nw-suggest-list,.nw-diff,.nw-version-list,
  .nw-preview-text,.nw-journal-list,.nw-journal-detail)::-webkit-scrollbar-track{background:transparent;}
.nw-root :where(.nw-modal-body,.nw-suggest-list,.nw-diff,.nw-version-list,
  .nw-preview-text,.nw-journal-list,.nw-journal-detail)::-webkit-scrollbar-thumb{
  background:color-mix(in srgb, var(--nw-line-strong) 70%, transparent);
  border-radius:var(--nw-r-pill);
}
.nw-root :where(.nw-modal-body,.nw-suggest-list,.nw-diff,.nw-version-list,
  .nw-preview-text,.nw-journal-list,.nw-journal-detail)::-webkit-scrollbar-thumb:hover{
  background:var(--nw-fg-soft);
}

/* ---------------------------------------------------------- shared empty -- */
/* 空态只有一种排版：一句说明 + 一个主行动。大纲、人物、筛选结果共用。 */
.nw-emptycard{
  display:flex;flex-direction:column;align-items:flex-start;gap:10px;
  max-width:520px;padding:26px 28px;
  border:var(--nw-card-line);border-radius:var(--nw-card-r);
  background:linear-gradient(180deg,color-mix(in srgb,var(--nw-fg) 2.4%,transparent),transparent 62%),var(--nw-bg);
  box-shadow:var(--nw-card-shadow);
}
.nw-emptycard strong{font-family:var(--nw-reading-font);font-size:20px;font-weight:600;line-height:1.45;}
.nw-emptycard p{margin:0;color:var(--nw-fg-soft);font-size:var(--nw-fs-tiny);line-height:1.8;}
.nw-emptycard-acts{display:flex;align-items:center;gap:8px;margin-top:4px;}

@media (prefers-reduced-motion: reduce){
  /* 根节点自己的背景/墨色过渡不在这条 * 选择器的覆盖范围里，主题慢速过渡
     （data-theme-slow）因此会在减弱动效时仍然拖 1.2 秒。把根节点也列进来。 */
  .nw-root,
  .nw-root *,.nw-root *::before,.nw-root *::after{
    animation-duration:.001ms !important;animation-iteration-count:1 !important;
    transition-duration:.001ms !important;scroll-behavior:auto !important;
  }
}
`);

  // ------------------------------- shell frame -------------------------------
  NW.Shell = function Shell(props) {
    return h('div', { className: 'nw-root' }, props.children);
  };

  NW.StatusBar = function StatusBar(props) {
    const s = props || {};
    return h(
      'div',
      { className: 'nw-status', role: 'status', 'aria-live': 'polite' },
      h('span', { className: 'nw-status-main' }, h('i', { className: 'nw-dot', 'data-state': s.saveState || 'idle' }), s.saveText || ''),
      h('span', { className: 'nw-spacer', style: { flex: 1 } }),
      s.middle || null,
      // Priority order for the squeeze at the bottom of this comment: what the
      // writer needs most is 保存状态, then 字数. Sync and the character counter
      // are the first to go when the column is phone-wide — before R62 they all
      // stayed and simply printed over each other at 540px.
      h('span', { className: 'nw-status-sec', 'data-sec': 'sync' }, s.syncText || ''),
      h('span', { className: 'nw-status-sec' }, s.wordText || ''),
      h('span', { className: 'nw-status-sec', 'data-sec': 'chars' }, s.counterText || ''),
    );
  };

  /** Draggable vertical splitter between the shelf and the editor. */
  NW.Splitter = function Splitter(props) {
    const onWidth = props.onWidth || (() => {});
    const min = props.min ?? 180;
    const max = props.max ?? 720;
    const ref = React.useRef(null);
    const [dragging, setDragging] = React.useState(false);
    const container = () => (ref.current && ref.current.parentElement) || null;
    React.useEffect(() => {
      if (!dragging) return undefined;
      const move = (ev) => {
        const box = container();
        if (!box) return;
        const rect = box.getBoundingClientRect();
        const raw = ev.clientX - rect.left;
        const next = Math.max(min, Math.min(max, raw));
        onWidth(Math.round(next));
      };
      const up = () => setDragging(false);
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
      return () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
      };
    }, [dragging, min, max, onWidth]);
    return h('div', {
      ref,
      className: 'nw-splitter',
      role: 'separator',
      'aria-orientation': 'vertical',
      'aria-label': '调整目录宽度',
      // P2-6: 可聚焦的 separator 必须报出当前值，否则读屏只知道「分隔条」。
      // auto 模式（props.width 为空）报重置宽度，和第一次按方向键的起点一致。
      'aria-valuemin': min,
      'aria-valuemax': max,
      'aria-valuenow': Math.max(min, Math.min(max, Number(props.width) || props.resetWidth || 272)),
      'data-drag': dragging ? '1' : '0',
      tabIndex: 0,
      title: '拖拽调整目录宽度（双击重置）',
      onPointerDown: (ev) => {
        ev.preventDefault();
        setDragging(true);
      },
      onDoubleClick: () => onWidth(props.resetWidth ?? 272),
      onKeyDown: (ev) => {
        // P2-6: auto 模式没有 props.width，以前键盘起点和 aria-valuenow 不一致，
        // 第一次按方向键会跳一下；现在两边都从同一个数起算。
        const base = Math.max(min, Math.min(max, Number(props.width) || props.resetWidth || 272));
        if (ev.key === 'ArrowLeft') {
          ev.preventDefault();
          onWidth(Math.max(min, base - 16));
        }
        if (ev.key === 'ArrowRight') {
          ev.preventDefault();
          onWidth(Math.min(max, base + 16));
        }
      },
    });
  };
})();
