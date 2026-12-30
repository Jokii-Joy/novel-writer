;(() => {
  'use strict';

  // ===========================================================================
  // 45-dialogs-css.js — the dialog / side-panel layer.
  //
  // Owns: .nw-center (first-run + no-chapter stage), .nw-side (shelf column
  //        frame), segmented controls, the lock screen, the settings panel, the
  //        keybinding list, the AI suggestion list, the typeset diff, the cloud
  //        login box, version history, and the R3 panels the submission flow
  //        introduced (journal list/detail, genre segments, mail preview,
  //        change list, signature, fold, badge, theme swatches).
  //
  // Consumes the tokens published by 05-css.js (--nw-fs-*, --nw-r-*, --nw-sp-*,
  // --nw-shadow-*, --nw-line*, --nw-surface-*, --nw-brand, …) so a single scale
  // governs the whole shell. 96-motion.js runs just before 97-theme.js; the
  // final polish pass lives there.
  //
  // One deliberate exception to "tokens only": the theme swatches in the
  // appearance panel are palette *samples* — their whole job is to show the
  // paper, ink and accent of a theme that is not the one currently active, so
  // they carry those three literals (the same values 98-shell-theme.js maps
  // into the shell) and nothing else.
  // ===========================================================================
  NW.CSS_PARTS.push(`
/* ---------------------------------------------------------- centre stage -- */
.nw-center{
  display:flex;flex-direction:column;align-items:center;justify-content:center;
  gap:var(--nw-sp-3);
  height:100%;width:100%;padding:var(--nw-sp-6);color:var(--nw-fg-soft);
  font-size:var(--nw-fs-base);line-height:var(--nw-lh-base);text-align:center;
  background:
    radial-gradient(760px 340px at 50% 38%, color-mix(in srgb, var(--nw-brand) 4%, transparent), transparent 72%),
    var(--nw-bg);
}
.nw-center > p{margin:0;max-width:46ch;}

/* --------------------------------------------------------- shelf column --- */
.nw-side{
  flex:0 0 auto;min-width:0;display:flex;flex-direction:column;height:100%;overflow:hidden;
  background:var(--dsw-specific-sidebar-fill, var(--nw-surface-1));
  border-right:1px solid var(--nw-line-soft);
}

/* ------------------------------------------------------------- controls --- */
/* One segmented-control skin serves both .nw-seg (generic) and .nw-genre-seg
   (the genre picker in the submission dialog). */
.nw-seg,
.nw-genre-seg{
  display:inline-flex;gap:3px;flex-wrap:wrap;padding:3px;border-radius:var(--nw-r-control);
  background:var(--nw-surface-2);border:1px solid var(--nw-line);
}
.nw-seg > .nw-btn,
.nw-genre-seg > .nw-btn{
  height:32px;padding:0 14px;border-color:transparent;background:transparent;
  box-shadow:none;font-size:var(--nw-fs-second);font-weight:500;color:var(--nw-fg-soft);
}
.nw-seg > .nw-btn:hover:not(:disabled),
.nw-genre-seg > .nw-btn:hover:not(:disabled){
  background:color-mix(in srgb, var(--nw-surface-overlay) 80%, transparent);
  color:var(--nw-fg);transform:none;
}
.nw-seg > .nw-btn[data-active="1"],
.nw-seg > .nw-btn[data-kind="primary"],
.nw-genre-seg > .nw-btn[data-active="1"],
.nw-genre-seg > .nw-btn[data-kind="primary"]{
  background:var(--nw-surface-overlay);color:var(--nw-fg);font-weight:600;
  border-color:var(--nw-line);box-shadow:var(--nw-shadow-1);
}
.nw-seg > .nw-btn[data-kind="primary"]:hover:not(:disabled),
.nw-genre-seg > .nw-btn[data-kind="primary"]:hover:not(:disabled){
  background:var(--nw-surface-overlay);color:var(--nw-fg);
}
.nw-grid2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:var(--nw-sp-3);}
.nw-hint-block{
  margin:var(--nw-sp-1) 0 0;font-size:var(--nw-fs-second);line-height:1.7;color:var(--nw-fg-soft);
}
.nw-link{
  color:var(--nw-brand);word-break:break-all;font-size:inherit;text-decoration:none;
  border-bottom:1px solid color-mix(in srgb, var(--nw-brand) 30%, transparent);
  transition:border-color var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease);
}
.nw-link:hover{border-bottom-color:var(--nw-brand);}

/* ---------------------------------------------------------------- badge --- */
/* Tiny status pill: "待核对" on a journal without a verified address, counts,
   format tags. Tone is opt-in; the neutral tone is the default. */
.nw-badge{
  display:inline-flex;align-items:center;gap:4px;
  padding:1px 9px;border-radius:var(--nw-r-pill);
  border:1px solid var(--nw-line);background:var(--nw-surface-2);
  font-size:var(--nw-fs-micro);font-weight:500;line-height:1.65;letter-spacing:.02em;
  color:var(--nw-fg-soft);white-space:nowrap;vertical-align:1px;
}
.nw-badge[data-tone="warn"],.nw-badge[data-kind="warn"]{
  color:var(--nw-warn);border-color:color-mix(in srgb, var(--nw-warn) 30%, transparent);
  background:color-mix(in srgb, var(--nw-warn) 10%, transparent);
}
.nw-badge[data-tone="ok"],.nw-badge[data-kind="ok"]{
  color:var(--nw-ok);border-color:color-mix(in srgb, var(--nw-ok) 30%, transparent);
  background:color-mix(in srgb, var(--nw-ok) 10%, transparent);
}
.nw-badge[data-tone="danger"],.nw-badge[data-kind="danger"]{
  color:var(--nw-danger);border-color:color-mix(in srgb, var(--nw-danger) 30%, transparent);
  background:color-mix(in srgb, var(--nw-danger) 9%, transparent);
}
.nw-badge[data-tone="brand"],.nw-badge[data-kind="brand"]{
  color:var(--nw-brand);border-color:color-mix(in srgb, var(--nw-brand) 28%, transparent);
  background:color-mix(in srgb, var(--nw-brand) 8%, transparent);
}

/* ----------------------------------------------------------------- fold --- */
/* Progressively disclosed block (cloud "advanced" settings, journal details).
   Works on <details class="nw-fold"> and on a div+summary pair alike. */
.nw-fold{
  margin-top:var(--nw-sp-2);border-top:1px solid var(--nw-line-soft);
  font-size:var(--nw-fs-second);color:var(--nw-fg-soft);
}
.nw-fold > summary,
.nw-fold > .nw-fold-head{
  display:flex;align-items:center;gap:var(--nw-sp-1);
  padding:var(--nw-sp-2) 0;cursor:pointer;list-style:none;
  font-size:var(--nw-fs-second);font-weight:500;color:var(--nw-fg);
  user-select:none;
}
.nw-fold > summary::-webkit-details-marker{display:none;}
.nw-fold > summary::before{
  content:'';flex:0 0 auto;width:6px;height:6px;margin-left:2px;
  border-right:1.5px solid currentColor;border-bottom:1.5px solid currentColor;
  transform:rotate(-45deg);opacity:.6;
  transition:transform var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease);
}
.nw-fold[open] > summary::before{transform:rotate(45deg);}
.nw-fold > summary:hover{color:var(--nw-brand);}
.nw-fold > summary:focus-visible{outline:2px solid var(--nw-brand);outline-offset:2px;border-radius:var(--nw-r-hair);}
.nw-fold > *:not(summary):not(.nw-fold-head){margin-top:2px;}
/* dialog3's foldBox() is a div pair rather than <details>: .nw-fold-open marks
   the expanded state and .nw-fold-body holds the revealed content. The head is
   a wrapper around a ghost button, so the "open" cue has to be re-stated on the
   button or it would keep the muted ghost colour. */
.nw-fold-open > .nw-fold-head{color:var(--nw-fg);}
.nw-fold-open > .nw-fold-head .nw-btn{color:var(--nw-fg);font-weight:600;}
.nw-fold-body{
  display:flex;flex-direction:column;gap:var(--nw-sp-2);
  padding:0 0 var(--nw-sp-2);
  animation:nw-fade-up var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease) both;
}

/* ----------------------------------------------------------- lock screen -- */
/*
 * R113: the lock screen is a room, not a login card.
 *
 * One layout — name, clock, password, brass lamp and a shelf of books — and the
 * theme supplies everything else. The five palettes below are the only place
 * that knows what a book spine looks like on paper / green / newsprint / night;
 * the structure and the lamp are shared. 「lockDark」 pins data-theme to night,
 * which is also why no separate “dark mode” block exists.
 */
/* R238: opaque cover shown from the instant auto-lock fires until doLock has
   flushed and sealed the library and the real lock screen can replace it. */
.nw-lock-curtain{
  position:fixed;inset:0;z-index:calc(var(--nw-z-toast) + 1);
  background:var(--nw-bg);
}
.nw-lock{
  position:relative;height:100%;width:100%;overflow:hidden;
  background:
    radial-gradient(900px 620px at 14% 58%,var(--nw-lock-warm),transparent 62%),
    radial-gradient(760px 420px at 78% 92%,var(--nw-lock-shelfglow),transparent 72%),
    radial-gradient(1100px 500px at 50% -10%,color-mix(in srgb,var(--nw-brand) 6%,transparent),transparent 70%),
    linear-gradient(180deg,var(--nw-bg),color-mix(in srgb,var(--nw-bg) 88%,var(--nw-fg)));
  color:var(--nw-fg);font-family:var(--nw-ui-font);
}
.nw-lock *{box-sizing:border-box;}

/* ------------------------------------------------------------- palettes -- */
.nw-root[data-theme="claude"] .nw-lock{
  --nw-lock-warm:rgba(196,83,47,.07);--nw-lock-shelfglow:rgba(196,83,47,.05);
  --nw-lock-board:#d9c7a8;--nw-lock-board-edge:#c3af8b;--nw-lock-shadow:rgba(27,24,19,.20);
  --nw-lock-b1:#9c3a28;--nw-lock-b2:#34424c;--nw-lock-b3:#6d6a45;--nw-lock-b4:#b08a55;
  --nw-lock-b5:#e9ddc7;--nw-lock-b6:#7b3a2c;--nw-lock-b7:#41665a;--nw-lock-b8:#8a4a38;
  --nw-lock-b9:#4a463d;--nw-lock-b10:#b7a071;--nw-lock-b11:#6b3d2e;--nw-lock-b12:#5b6b61;
  --nw-lock-lamp-filter:drop-shadow(0 10px 16px rgba(27,24,19,.18));
}
.nw-root[data-theme="eye"] .nw-lock{
  --nw-lock-warm:rgba(47,107,60,.06);--nw-lock-shelfglow:rgba(47,107,60,.05);
  --nw-lock-board:#b3cfb5;--nw-lock-board-edge:#96b899;--nw-lock-shadow:rgba(31,42,32,.20);
  --nw-lock-b1:#8a3a2c;--nw-lock-b2:#344a4d;--nw-lock-b3:#5d6b45;--nw-lock-b4:#a38653;
  --nw-lock-b5:#e6e4cf;--nw-lock-b6:#6d3038;--nw-lock-b7:#3d6257;--nw-lock-b8:#7c4a38;
  --nw-lock-b9:#41483f;--nw-lock-b10:#a99a6f;--nw-lock-b11:#5c4030;--nw-lock-b12:#4f6258;
  --nw-lock-lamp-filter:drop-shadow(0 10px 16px rgba(31,42,32,.18));
}
.nw-root[data-theme="newspaper"] .nw-lock{
  --nw-lock-warm:rgba(140,43,34,.055);--nw-lock-shelfglow:rgba(140,43,34,.05);
  --nw-lock-board:#bfa87d;--nw-lock-board-edge:#a68d60;--nw-lock-shadow:rgba(28,27,23,.22);
  --nw-lock-b1:#7d2b22;--nw-lock-b2:#3b3a32;--nw-lock-b3:#6b6143;--nw-lock-b4:#9a7a4a;
  --nw-lock-b5:#e5d7b2;--nw-lock-b6:#5e2c25;--nw-lock-b7:#46564a;--nw-lock-b8:#77513a;
  --nw-lock-b9:#3f3c33;--nw-lock-b10:#a68c5d;--nw-lock-b11:#5a4330;--nw-lock-b12:#4f5a4c;
  --nw-lock-go-radius:2px;--nw-lock-lamp-filter:drop-shadow(0 10px 16px rgba(28,27,23,.22));
}
.nw-root[data-theme="magazine"] .nw-lock{
  --nw-lock-warm:rgba(208,2,27,.045);--nw-lock-shelfglow:rgba(208,2,27,.04);
  --nw-lock-board:#dfe2e6;--nw-lock-board-edge:#c6cbd2;--nw-lock-shadow:rgba(20,23,26,.18);
  --nw-lock-b1:#a33a2f;--nw-lock-b2:#3c4a5a;--nw-lock-b3:#6b6a4a;--nw-lock-b4:#b08a55;
  --nw-lock-b5:#e8dcc8;--nw-lock-b6:#7a3038;--nw-lock-b7:#3f6b5f;--nw-lock-b8:#8c4a3f;
  --nw-lock-b9:#4a4a52;--nw-lock-b10:#b7a47a;--nw-lock-b11:#6b4a3a;--nw-lock-b12:#506058;
  --nw-lock-lamp-filter:drop-shadow(0 10px 16px rgba(20,23,26,.16));
}
.nw-root[data-theme="night"] .nw-lock{
  --nw-lock-warm:rgba(227,163,151,.10);--nw-lock-shelfglow:rgba(227,163,151,.075);
  --nw-lock-board:#464644;--nw-lock-board-edge:#2f2f2f;--nw-lock-shadow:rgba(0,0,0,.55);
  --nw-lock-b1:#7b4c47;--nw-lock-b2:#454f58;--nw-lock-b3:#595e52;--nw-lock-b4:#877860;
  --nw-lock-b5:#b7b3aa;--nw-lock-b6:#69454b;--nw-lock-b7:#526457;--nw-lock-b8:#774f46;
  --nw-lock-b9:#363837;--nw-lock-b10:#92836a;--nw-lock-b11:#5a4941;--nw-lock-b12:#6d574e;
  --nw-lock-lamp-filter:drop-shadow(0 0 26px rgba(227,163,151,.24)) drop-shadow(0 12px 18px rgba(0,0,0,.50));
}

/* ---------------------------------------------------------------- head --- */
.nw-lock-head{
  position:absolute;left:clamp(28px,4.6cqw,72px);right:clamp(28px,4.6cqw,72px);
  top:clamp(24px,4.2cqw,46px);display:flex;align-items:flex-start;justify-content:space-between;z-index:3;
}
.nw-lock-brand{
  display:flex;align-items:center;gap:10px;
  font-size:11px;font-weight:600;letter-spacing:.22em;color:var(--nw-fg-soft);
}
.nw-lock-brand svg{color:var(--nw-brand);flex:0 0 auto;}
.nw-lock-mark{width:18px;height:18px;display:block;}
.nw-lock-clock{text-align:right;font-variant-numeric:tabular-nums;flex:0 0 auto;}
.nw-lock-clock b{display:block;font-size:22px;font-weight:200;letter-spacing:.08em;color:var(--nw-fg);}
.nw-lock-clock small{display:block;margin-top:7px;font-size:9.5px;font-weight:500;letter-spacing:.2em;color:var(--nw-fg-soft);}

/* ---------------------------------------------------------------- main --- */
.nw-lock-main{
  position:absolute;left:clamp(32px,7.8cqw,112px);top:50%;transform:translateY(-46%);
  width:min(560px,46cqw);z-index:3;
}
.nw-lock-eyebrow{
  display:flex;align-items:center;gap:12px;
  font-size:9.5px;font-weight:600;letter-spacing:.32em;color:var(--nw-brand);
}
.nw-lock-eyebrow::before{content:"";width:30px;height:1px;background:color-mix(in srgb,var(--nw-brand) 70%,transparent);}
.nw-lock-title{
  margin:22px 0 0;font-family:var(--nw-reading-font);
  font-size:clamp(38px,4.1cqw,58px);font-weight:600;letter-spacing:.06em;line-height:1.15;color:var(--nw-fg);
}
.nw-lock-rule{width:58px;height:2px;margin:24px 0 20px;background:var(--nw-brand);}
.nw-lock-hint{margin:0;font-size:13px;line-height:1.9;letter-spacing:.03em;color:var(--nw-fg-soft);}
.nw-lock-form{display:flex;align-items:flex-end;gap:16px;margin-top:36px;width:min(446px,100%);}
.nw-lock-field{flex:1 1 auto;min-width:0;}
.nw-lock-label{display:block;font-size:9.5px;letter-spacing:.24em;color:var(--nw-fg-soft);margin-bottom:7px;}
.nw-lock-input{
  width:100%;height:40px;padding:0 2px;border:0;
  border-bottom:1px solid color-mix(in srgb,var(--nw-fg) 26%,transparent);
  background:transparent;color:var(--nw-fg);
  font-family:var(--nw-ui-font);font-size:15px;letter-spacing:.24em;outline:none;
  transition:border-color var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease);
}
.nw-lock-input::placeholder{letter-spacing:.08em;color:color-mix(in srgb,var(--nw-fg) 38%,var(--nw-fg-soft));opacity:1;}
/* R240: 不再给聚焦画外框——那圈 2px outline 在浅色主题里像贴了张便签。
   焦点只靠下划线变品牌色提示，鼠标点进来和键盘 Tab 进来看到同一种安静样式。 */
.nw-lock-input:focus{outline:none;border-bottom-color:var(--nw-brand);}
.nw-lock-input:focus-visible{outline:none;border-bottom-color:var(--nw-brand);}
.nw-lock-input.is-error{border-bottom-color:var(--nw-danger);}
.nw-lock-input:disabled{opacity:.6;}
.nw-lock-go{
  flex:0 0 auto;width:46px;height:46px;border:0;
  border-radius:var(--nw-lock-go-radius,50%);
  background:var(--nw-brand);color:var(--nw-on-brand);
  display:grid;place-items:center;cursor:pointer;
  box-shadow:0 8px 22px color-mix(in srgb,var(--nw-brand) 30%,transparent);
  transition:filter var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease),
    opacity var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease);
}
.nw-lock-go:hover:not(:disabled){filter:brightness(1.06);}
.nw-lock-go:disabled{cursor:default;opacity:.72;}
.nw-lock-go svg{display:block;}
.nw-lock-go-spinner{
  width:15px;height:15px;border-radius:50%;
  border:1.5px solid color-mix(in srgb,currentColor 32%,transparent);
  border-top-color:currentColor;
  animation:nw-lock-spin .8s linear infinite;
}
@keyframes nw-lock-spin{to{transform:rotate(360deg);}}
@media (prefers-reduced-motion: reduce){
  .nw-lock-go-spinner{animation-duration:2.4s;}
}
/* Shared by every password/error dialog, so keep its generic box intact. */
.nw-lock-error{
  width:100%;margin-top:var(--nw-sp-1);padding:8px 12px;border-radius:var(--nw-r-control);
  font-size:var(--nw-fs-micro);line-height:1.6;color:var(--nw-danger);
  background:color-mix(in srgb,var(--nw-danger) 10%,transparent);
  border:1px solid color-mix(in srgb,var(--nw-danger) 30%,transparent);
}
.nw-lock .nw-lock-error{margin-top:14px;}
.nw-lock-keys{margin-top:13px;font-size:10px;letter-spacing:.06em;color:var(--nw-fg-soft);}
.nw-lock-keys kbd{
  display:inline-block;padding:1px 5px;border:1px solid var(--nw-line-soft);border-radius:3px;
  font-family:var(--nw-ui-font);font-size:9px;color:var(--nw-fg-soft);background:transparent;
}
.nw-lock-cancel{
  display:block;margin-top:12px;padding:0;border:0;background:transparent;
  color:var(--nw-fg-soft);font-family:var(--nw-ui-font);font-size:11px;letter-spacing:.12em;cursor:pointer;
}
.nw-lock-cancel:hover{color:var(--nw-fg);}

.nw-lock-meta{
  position:absolute;left:clamp(32px,7.8cqw,112px);bottom:clamp(22px,3.2cqw,34px);z-index:4;
  display:flex;align-items:center;flex-wrap:wrap;gap:8px 26px;
  font-size:9.5px;letter-spacing:.1em;color:var(--nw-fg-soft);
}
.nw-lock-meta-item{display:flex;align-items:center;gap:7px;}
.nw-lock-meta-item svg{opacity:.8;flex:0 0 auto;}
.nw-lock-padlock{display:block;}

/* --------------------------------------------------------------- shelf --- */
.nw-lock-shelf{
  position:absolute;left:44%;right:0;bottom:0;height:340px;z-index:1;overflow:hidden;pointer-events:none;
}
.nw-lock-board{
  position:absolute;left:0;right:56px;bottom:54px;height:11px;
  background:linear-gradient(180deg,var(--nw-lock-board),var(--nw-lock-board-edge) 70%,
    color-mix(in srgb,var(--nw-lock-board-edge) 60%,#000));
  box-shadow:0 22px 40px var(--nw-lock-shadow);
}
.nw-lock-board::after{
  content:"";position:absolute;left:2%;right:2%;top:-2px;height:1px;
  background:color-mix(in srgb,var(--nw-fg) 12%,transparent);
}
.nw-lock-spines{
  position:absolute;left:132px;right:58px;bottom:65px;height:238px;
  display:flex;align-items:flex-end;justify-content:center;gap:5px;
  filter:drop-shadow(0 -14px 22px var(--nw-lock-shadow));
}
.nw-lock-volumes{display:flex;align-items:flex-end;gap:5px;}
.nw-lock-bookend{
  flex:0 0 auto;width:15px;height:128px;align-self:flex-end;border-radius:2px;
  background:linear-gradient(180deg,color-mix(in srgb,var(--nw-fg) 38%,var(--nw-lock-board)),
    color-mix(in srgb,var(--nw-fg) 18%,var(--nw-lock-board)));
  box-shadow:inset 1px 0 0 color-mix(in srgb,var(--nw-fg) 14%,transparent),0 10px 18px var(--nw-lock-shadow);
}
.nw-lock-spine{
  position:relative;flex:0 0 auto;border-radius:2px 2px 0 0;
  background:var(--nw-lock-book);
  box-shadow:
    inset -3px 0 0 color-mix(in srgb,var(--nw-fg) 22%,transparent),
    inset 1px 0 0 color-mix(in srgb,var(--nw-fg) 8%,transparent),
    inset 0 2px 0 rgba(230,205,160,.20),
    inset 0 -2px 0 color-mix(in srgb,#000 22%,transparent),
    inset 0 -60px 80px color-mix(in srgb,#000 16%,transparent);
}
.nw-lock-spine-label{
  position:absolute;left:4px;right:4px;top:34%;height:22px;border-radius:1px;
  background:linear-gradient(180deg,
    color-mix(in srgb,var(--nw-lock-book) 58%,#f4e6c9),
    color-mix(in srgb,var(--nw-lock-book) 74%,#d8c29a));
  box-shadow:inset 0 0 0 1px rgba(255,242,214,.18);
  opacity:.55;pointer-events:none;
}
.nw-lock-spine::before{
  content:"";position:absolute;left:5px;right:5px;top:20px;height:1px;
  background:rgba(230,205,160,.38);
  box-shadow:0 7px rgba(230,205,160,.24),0 -7px rgba(230,205,160,.16);
}
.nw-lock-spine::after{
  content:"";position:absolute;left:5px;right:5px;bottom:18px;height:1px;
  background:rgba(230,205,160,.20);
}
.nw-lock-spine.is-lean{transform:rotate(7deg);transform-origin:bottom left;margin-left:6px;}

/* brass reading lamp: glows on night, plain brass on paper */
.nw-lock-lamp{
  position:absolute;left:26px;bottom:65px;width:100px;height:216px;z-index:2;
  filter:var(--nw-lock-lamp-filter);
}
.nw-lock-lamp-base{
  position:absolute;left:30px;bottom:0;width:34px;height:7px;border-radius:50%;
  background:linear-gradient(180deg,#6d4d29,#2c1c0e);
  box-shadow:0 6px 12px var(--nw-lock-shadow);
}
.nw-lock-lamp-stem{
  position:absolute;left:46px;bottom:6px;width:3px;height:86px;border-radius:2px;
  background:linear-gradient(180deg,#a97f45,#513515);
}
.nw-lock-lamp-shade{
  position:absolute;left:8px;bottom:88px;width:78px;height:34px;border-radius:3px;
  background:linear-gradient(180deg,#d3ab6a,#8a5c28 70%,#5f3d1a);
  clip-path:polygon(18% 0,82% 0,100% 100%,0 100%);
  box-shadow:0 10px 22px var(--nw-lock-shadow),inset 0 -4px 8px rgba(255,220,160,.25);
}
.nw-lock-lamp-shade::after{
  content:"";position:absolute;left:12px;right:12px;bottom:4px;height:3px;border-radius:50%;
  background:rgba(255,226,170,.55);filter:blur(1px);
}

/* ---------------------------------------------------------- responsive --- */
/* The shelf loses its lamp first (a brass lamp on the desk is the first thing
   to go when the room narrows), then half the books; only when the password
   would collide with the bookends is the room dropped entirely. */
@container nw (max-width: 1240px){
  .nw-lock-lamp{display:none;}
}
@container nw (max-width: 1100px){
  .nw-lock-volumes .nw-lock-spine:nth-child(n+8){display:none;}
}
@container nw (max-width: 980px){
  .nw-lock-shelf{display:none;}
  .nw-lock-main{left:64px;width:min(560px,calc(100% - 128px));transform:translateY(-44%);}
  .nw-lock-meta{left:64px;}
}
@container nw (max-width: 720px){
  .nw-lock-head{left:28px;right:28px;top:24px;}
  .nw-lock-main{left:28px;width:calc(100% - 56px);transform:translateY(-50%);}
  .nw-lock-title{font-size:36px;}
  .nw-lock-form{width:100%;}
  .nw-lock-keys{font-size:9.5px;}
  .nw-lock-meta{left:28px;bottom:20px;}
  .nw-lock-clock b{font-size:19px;}
}
@media (max-height: 620px){
  .nw-lock-shelf{display:none;}
  .nw-lock-main{top:48%;transform:translateY(-50%);}
}

/* ------------------------------------------------------------- settings --- */
/* Two columns (R5): tab rail on the left, one section's form on the right. The
   pane is the only scroll container, so switching tabs never moves the rail. */
.nw-settings{
  display:grid;grid-template-columns:150px minmax(0,1fr);
  gap:var(--nw-sp-4);align-items:start;min-height:0;
}
.nw-settings-nav{
  display:flex;flex-direction:column;gap:2px;
  position:sticky;top:0;
}
.nw-settings-navbtn{
  display:flex;align-items:center;gap:var(--nw-sp-1);width:100%;
  height:34px;padding:0 10px;border:1px solid transparent;border-radius:var(--nw-r-control);
  background:transparent;color:var(--nw-fg-soft);cursor:pointer;
  font-family:inherit;font-size:var(--nw-fs-second);line-height:1;text-align:left;
  transition:background-color var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease),
    color var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease);
}
.nw-settings-navbtn:hover{background:var(--nw-sunken);color:var(--nw-fg);}
.nw-settings-navbtn[data-active="1"]{
  background:color-mix(in srgb, var(--nw-brand) 12%, transparent);
  color:var(--nw-brand);font-weight:600;border-color:transparent;
}
.nw-settings-navbtn:focus-visible{outline:2px solid var(--nw-brand);outline-offset:2px;}
.nw-settings-navbtn > svg{flex:0 0 auto;}

.nw-settings-pane{min-width:0;max-height:min(62vh,560px);overflow:auto;padding-right:2px;}
/* Only the selected section is laid out; the rest stay mounted (so their async
   loaders do not re-run on every tab switch) but cost no vertical space. */
.nw-settings-pane > .nw-settings-section{display:none;}
.nw-settings-pane > .nw-settings-section[data-on="1"]{display:block;}

/* R13: measured against the plugin's own column, not the window (see 05-css
   container-type / the tiers in 98b-responsive.js). */
@container nw (max-width: 780px){
  .nw-settings{grid-template-columns:minmax(0,1fr);}
  .nw-settings-nav{flex-direction:row;flex-wrap:wrap;position:static;}
  .nw-settings-navbtn{width:auto;padding:0 12px;}
  .nw-settings-pane{max-height:none;}
}

.nw-settings-section{
  margin-bottom:var(--nw-sp-4);padding:var(--nw-sp-4) var(--nw-sp-4) 8px;
  border-radius:var(--nw-r-card);border:1px solid var(--nw-line-soft);
  background:var(--nw-surface-1);
}
.nw-settings-section:last-child{margin-bottom:4px;}
.nw-settings-section > h3{
  margin:0 0 var(--nw-sp-2);padding-bottom:var(--nw-sp-1);font-size:var(--nw-fs-base);font-weight:600;
  letter-spacing:.02em;color:var(--nw-fg);
  border-bottom:1px solid var(--nw-line-soft);
}
/* rows now live inside the card, so they shed the doubled outer rule */
.nw-settings-section .nw-row{padding:12px 0;border-bottom-color:var(--nw-line-soft);}
.nw-settings-section .nw-row:last-child{border-bottom:none;padding-bottom:var(--nw-sp-0);}
/* R16 ⑥: a row may carry an explanation under its label. */
.nw-rowlabel{display:flex;flex-direction:column;gap:2px;min-width:0;}
.nw-rowhint{font-size:var(--nw-fs-micro);line-height:1.45;max-width:52ch;}

/* 手机同步（设置 → 手机）：二维码 + 一次性地址，不装 App。 */
.nw-phone-lead{margin:0 0 10px;font-size:var(--nw-fs-second);line-height:1.75;color:var(--nw-fg-soft);max-width:62ch;}
.nw-phone-pair{display:flex;gap:20px;align-items:flex-start;flex-wrap:wrap;padding:8px 0 6px;}
.nw-phone-qr{flex:none;width:208px;height:208px;padding:8px;background:#fff;border:1px solid var(--nw-line-soft);border-radius:16px;box-shadow:0 2px 10px rgba(0,0,0,.07);}
.nw-phone-qr img{display:block;width:100%;height:100%;object-fit:contain;}
.nw-phone-copy{flex:1 1 260px;min-width:0;display:flex;flex-direction:column;gap:10px;}
.nw-phone-title{font-size:var(--nw-fs-base);font-weight:600;color:var(--nw-fg);line-height:1.5;}
.nw-phone-steps{margin:0;padding-left:20px;font-size:var(--nw-fs-second);line-height:1.8;color:var(--nw-fg-soft);}
.nw-phone-url{font-family:var(--nw-mono, ui-monospace, Menlo, Consolas, monospace);font-size:var(--nw-fs-micro);line-height:1.6;word-break:break-all;padding:8px 10px;border-radius:8px;background:var(--nw-sunken);color:var(--nw-fg);user-select:all;}
.nw-phone-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center;}
.nw-phone-meta{font-size:var(--nw-fs-micro);color:var(--nw-fg-soft);line-height:1.65;}
.nw-phone-ok{color:var(--nw-brand);font-size:var(--nw-fs-second);line-height:1.6;font-weight:600;}
.nw-phone-error{color:var(--nw-danger);font-size:var(--nw-fs-second);line-height:1.6;}
.nw-phone-service{display:flex;align-items:center;gap:8px;font-size:var(--nw-fs-micro);color:var(--nw-fg-soft);line-height:1.6;padding:4px 0 8px;}
.nw-phone-dot{width:7px;height:7px;border-radius:50%;background:var(--nw-fg-soft);flex:none;opacity:.55;}
.nw-phone-dot[data-on="1"]{background:var(--nw-brand);opacity:1;}
.nw-phone-alts{display:flex;flex-direction:column;gap:4px;font-size:var(--nw-fs-micro);line-height:1.65;color:var(--nw-fg-soft);}
.nw-phone-alts code{font-family:var(--nw-mono, ui-monospace, Menlo, Consolas, monospace);word-break:break-all;user-select:all;}
.nw-phone-peers{padding-top:10px;margin-top:2px;border-top:1px solid var(--nw-line-soft);display:flex;flex-direction:column;gap:9px;}
.nw-phone-peers-title{font-size:var(--nw-fs-micro);font-weight:600;letter-spacing:.04em;color:var(--nw-fg-soft);}
.nw-phone-peer{display:flex;align-items:center;justify-content:space-between;gap:10px;}
.nw-phone-peer-name{font-size:var(--nw-fs-second);color:var(--nw-fg);font-weight:600;line-height:1.5;}

/* SMTP provider presets — small pill buttons, one per mail service. */
.nw-preset-wrap{display:flex;flex-wrap:wrap;gap:var(--nw-sp-0);}
.nw-preset{
  height:30px;padding:0 12px;border-radius:var(--nw-r-pill);
  border:1px solid var(--nw-line-soft);background:var(--nw-surface-overlay);
  color:var(--nw-fg);cursor:pointer;font-family:inherit;font-size:var(--nw-fs-micro);line-height:1;
  transition:background-color var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease),
    border-color var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease);
}
.nw-preset:hover{background:var(--nw-surface-2);border-color:var(--nw-line);}
.nw-preset:focus-visible{outline:2px solid var(--nw-brand);outline-offset:2px;}

.nw-kbd-list{display:flex;flex-direction:column;gap:2px;}.nw-kbd-row{
  display:flex;align-items:center;justify-content:space-between;gap:var(--nw-sp-3);
  font-size:var(--nw-fs-second);color:var(--nw-fg-soft);padding:6px 0;
}
.nw-kbd-row kbd{
  font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:var(--nw-fs-micro);
  padding:2px 8px;border-radius:var(--nw-r-control);border:1px solid var(--nw-line);border-bottom-width:2px;
  background:var(--nw-surface-2);color:var(--nw-fg);white-space:nowrap;
}

/* ------------------------------------------------------ theme choices ---- */
/* dialog3 renders   button.nw-choice > span.nw-theme-swatch + span.nw-choice-label.
   The BUTTON is the card (border, padding, hover lift, active ring); the swatch
   is only the colour block inside it. Written the other way round — a card
   inside a button — the appearance panel showed a card nested in a card. */
.nw-choice{
  display:flex;flex-direction:column;align-items:stretch;gap:var(--nw-sp-0);
  padding:var(--nw-sp-0);border-radius:var(--nw-r-card);min-width:0;
  border:1px solid var(--nw-line);background:var(--nw-surface-1);
  font:inherit;font-size:var(--nw-fs-micro);font-weight:500;
  color:var(--nw-fg-soft);cursor:pointer;text-align:center;
  transition:border-color var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease),
    box-shadow var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease),
    transform var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease);
}
.nw-choice:hover{transform:translateY(-1px);border-color:var(--nw-line-strong);box-shadow:var(--nw-shadow-1);}
.nw-choice:active{transform:translateY(0);}
.nw-choice:focus-visible{outline:2px solid var(--nw-brand);outline-offset:2px;}
/* .nw-choice-on is a class, not an attribute; the aria/data spellings are kept
   because the swatch mirrors the state as data-active / aria-checked. */
.nw-choice.nw-choice-on,
.nw-choice[aria-pressed="true"],
.nw-choice[data-active="1"]{
  border-color:color-mix(in srgb, var(--nw-brand) 48%, var(--nw-line));
  box-shadow:0 0 0 3px color-mix(in srgb, var(--nw-brand) 12%, transparent);
  color:var(--nw-fg);font-weight:600;
}
.nw-choice-label{
  display:block;min-width:0;
  font-size:var(--nw-fs-micro);font-weight:inherit;color:inherit;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
}
/* the swatch is a paint chip and nothing else — no border-radius-card, no
   padding, no surface; the frame belongs to the button around it */
.nw-theme-swatch{
  display:block;width:100%;height:34px;padding:0;overflow:hidden;
  border-radius:var(--nw-r-control);border:1px solid rgba(0,0,0,.10);
  background:transparent;pointer-events:none;
}
.nw-theme-swatch::before{
  content:'';display:block;width:100%;height:100%;
  background:
    radial-gradient(120% 140% at 18% 0%, rgba(255,255,255,.55), transparent 62%),
    linear-gradient(160deg, #faf9f5, #f3f0e7);
}
/* palette samples - keep in sync with 98-shell-theme.js (five themes since R19) */
.nw-theme-swatch[data-theme="claude"]::before,
.nw-theme-swatch[data-theme-id="claude"]::before,
.nw-theme-swatch[data-value="claude"]::before{
  background:
    radial-gradient(120% 140% at 18% 0%, rgba(255,255,255,.5), transparent 62%),
    linear-gradient(160deg,#fdf7ec,#ecdcc0);
  box-shadow:inset 0 -12px 20px -14px rgba(196,83,47,.75);
}
.nw-theme-swatch[data-theme="eye"]::before,
.nw-theme-swatch[data-theme-id="eye"]::before,
.nw-theme-swatch[data-value="eye"]::before{
  background:
    radial-gradient(120% 140% at 18% 0%, rgba(255,255,255,.5), transparent 62%),
    linear-gradient(160deg,#cce8cf,#b9dcbd);
}
.nw-theme-swatch[data-theme="night"]::before,
.nw-theme-swatch[data-theme-id="night"]::before,
.nw-theme-swatch[data-value="night"]::before{
  background:
    radial-gradient(120% 140% at 18% 0%, rgba(217,217,217,.10), transparent 62%),
    linear-gradient(160deg,#292929,#1f1f1f);
  box-shadow:inset 0 -12px 20px -14px rgba(227,163,151,.7);
}
/* on a dark chip the default black hairline disappears, so the frame of the
   swatch itself lightens for that palette */
.nw-theme-swatch[data-theme="night"],
.nw-theme-swatch[data-theme-id="night"],
.nw-theme-swatch[data-value="night"]{border-color:rgba(217,217,217,.20);}
.nw-theme-swatch[data-theme="newspaper"]::before,
.nw-theme-swatch[data-theme-id="newspaper"]::before,
.nw-theme-swatch[data-value="newspaper"]::before{
  background:
    radial-gradient(120% 140% at 18% 0%, rgba(255,255,255,.38), transparent 62%),
    linear-gradient(160deg,#f4ead0,#d8c69c);
  box-shadow:inset 0 -12px 20px -14px rgba(140,43,34,.62);
}
.nw-theme-swatch[data-theme="magazine"]::before,
.nw-theme-swatch[data-theme-id="magazine"]::before,
.nw-theme-swatch[data-value="magazine"]::before{
  background:
    radial-gradient(120% 140% at 18% 0%, rgba(255,255,255,.95), transparent 62%),
    linear-gradient(160deg,#ffffff,#eef0f2);
  box-shadow:inset 0 -12px 20px -14px rgba(208,2,27,.78);
}
/* ------------------------------------------------------- AI suggestions --- */
.nw-suggest-list{
  display:flex;flex-direction:column;gap:var(--nw-sp-2);max-height:52vh;overflow:auto;padding-right:2px;
}
.nw-suggest{
  display:flex;align-items:flex-start;gap:var(--nw-sp-3);
  padding:var(--nw-sp-3);border-radius:var(--nw-r-card);
  border:1px solid var(--nw-line-soft);background:var(--nw-surface-1);
  transition:border-color var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease),
    box-shadow var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease);
}
.nw-suggest:hover{border-color:var(--nw-line);box-shadow:var(--nw-shadow-1);}
.nw-suggest[data-on="1"]{
  border-color:color-mix(in srgb, var(--nw-brand) 46%, var(--nw-line));
  background:color-mix(in srgb, var(--nw-brand) 6%, var(--nw-surface-1));
  box-shadow:inset 3px 0 0 var(--nw-brand);
}
.nw-suggest > input{
  margin:4px 0 0;flex:0 0 auto;cursor:pointer;width:17px;height:17px;accent-color:var(--nw-brand);
}
.nw-suggest-body{flex:1 1 auto;min-width:0;}
.nw-suggest-diff{font-size:var(--nw-fs-second);line-height:1.75;word-break:break-word;}
.nw-suggest-diff del{color:var(--nw-danger);text-decoration:line-through;opacity:.9;}
.nw-suggest-diff ins{color:var(--nw-ok);text-decoration:none;font-weight:600;}
.nw-suggest-arrow{color:var(--nw-fg-soft);opacity:.65;margin:0 2px;}
.nw-suggest-reason{margin-top:4px;font-size:var(--nw-fs-micro);line-height:1.6;color:var(--nw-fg-soft);}
.nw-suggest-type{
  display:inline-block;margin-top:var(--nw-sp-0);padding:2px 9px;border-radius:var(--nw-r-pill);
  font-size:var(--nw-fs-micro);letter-spacing:.02em;color:var(--nw-warn);
  background:color-mix(in srgb, var(--nw-warn) 11%, transparent);
  border:1px solid color-mix(in srgb, var(--nw-warn) 26%, transparent);
}
.nw-suggest-actions{display:flex;flex-direction:column;gap:var(--nw-sp-0);flex:0 0 auto;}

/* ---------------------------------------------------------- typeset diff -- */
.nw-diff{
  max-height:52vh;overflow:auto;border-radius:var(--nw-r-card);
  border:1px solid var(--nw-line-soft);background:var(--nw-surface-1);padding:var(--nw-sp-2);
  font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;
  font-size:var(--nw-fs-micro);line-height:1.75;
}
.nw-diff-row{
  display:flex;gap:var(--nw-sp-1);padding:3px 8px;border-radius:var(--nw-r-control);
  white-space:pre-wrap;word-break:break-word;
}
.nw-diff-row[data-type="add"]{background:color-mix(in srgb, var(--nw-ok) 13%, transparent);}
.nw-diff-row[data-type="del"]{background:color-mix(in srgb, var(--nw-danger) 12%, transparent);}
.nw-diff-mark{flex:0 0 auto;width:12px;opacity:.7;text-align:center;}
.nw-diff-text{min-width:0;}
/* R77: 版本对比用同一个 diff 渲染，但要能滚——一章几百行，弹窗不能无限长。 */
.nw-diff-list{max-height:52vh;overflow:auto;padding:4px;border-radius:var(--nw-r-control);background:var(--nw-sunken);}
/* R77: 设定集 — 左列表右编辑，窄屏堆成一列。 */
.nw-lore{display:grid;grid-template-columns:280px 1fr;gap:14px;min-height:380px;max-height:62vh;}
.nw-lore-list{display:flex;flex-direction:column;gap:8px;min-height:0;padding-right:12px;border-right:1px solid var(--nw-line);}
.nw-lore-listhead{display:flex;align-items:center;gap:6px;}
.nw-lore-listhead .nw-input{flex:1 1 auto;min-width:0;}
.nw-lore-items{flex:1 1 auto;min-height:0;overflow:auto;display:flex;flex-direction:column;gap:2px;}
.nw-lore-item{
  display:flex;align-items:center;gap:6px;width:100%;padding:7px 8px;
  border:0;border-radius:8px;background:transparent;color:var(--nw-fg);
  cursor:pointer;text-align:left;font-family:inherit;font-size:13px;
}
.nw-lore-item:hover{background:var(--nw-surface-2);}
.nw-lore-item.is-active{background:color-mix(in srgb, var(--nw-brand) 12%, transparent);color:var(--nw-brand);}
.nw-lore-itemname{flex:1 1 auto;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.nw-lore-kind{flex:0 0 auto;font-size:10px;padding:1px 6px;border-radius:999px;border:1px solid var(--nw-line);opacity:.85;}
.nw-lore-kind[data-kind="character"]{color:var(--nw-brand);}
.nw-lore-kind[data-kind="place"]{color:var(--nw-ok);}
.nw-lore-kind[data-kind="item"]{color:var(--nw-warn);}
.nw-lore-editor{display:flex;flex-direction:column;gap:10px;min-height:0;overflow:auto;}
.nw-lore-editor .nw-textarea{min-height:200px;}
.nw-lore-empty{
  display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;
  color:var(--nw-fg-soft);font-size:13px;text-align:center;
}
@container nw (max-width: 720px){
  .nw-lore{grid-template-columns:1fr;}
  .nw-lore-list{border-right:0;border-bottom:1px solid var(--nw-line);padding-right:0;padding-bottom:10px;max-height:200px;}
}

/* ----------------------------------------------------------- cloud login -- */
.nw-login-box{
  margin-top:var(--nw-sp-2);padding:var(--nw-sp-3);border-radius:var(--nw-r-card);
  border:1px dashed var(--nw-line-strong);background:var(--nw-surface-1);
  font-size:var(--nw-fs-second);line-height:1.75;
  display:flex;flex-direction:column;gap:var(--nw-sp-1);
}

/* -------------------------------------------------------------- versions -- */
/* 读信 (R12 ④). The body is a <pre> because a submission reply quotes the
   manuscript verbatim — reflowing it would destroy the line breaks the editor
   is referring to. */
.nw-mail{display:flex;flex-direction:column;gap:var(--nw-sp-3);min-height:0;}
.nw-mail-meta{
  display:flex;flex-direction:column;gap:4px;
  padding-bottom:var(--nw-sp-3);border-bottom:1px solid var(--nw-line-soft);
}
.nw-mail-subject{font-size:var(--nw-fs-base);font-weight:600;line-height:1.5;color:var(--nw-fg);word-break:break-word;}
.nw-mail-from{font-size:var(--nw-fs-second);color:var(--nw-fg-soft);}
.nw-mail-date{font-size:var(--nw-fs-micro);color:var(--nw-fg-soft);}
.nw-mail-body{
  margin:0;max-height:52vh;overflow:auto;
  font-family:var(--nw-reading-font,inherit);font-size:var(--nw-fs-second);line-height:1.85;
  white-space:pre-wrap;word-break:break-word;color:var(--nw-fg);
}
.nw-mail-loading{
  display:flex;flex-direction:column;align-items:center;justify-content:center;gap:var(--nw-sp-2);
  min-height:180px;text-align:center;font-size:var(--nw-fs-second);color:var(--nw-fg-soft);
}
.nw-version-list{
  display:flex;flex-direction:column;max-height:46vh;overflow:auto;border-radius:var(--nw-r-card);
}
.nw-preview-box{
  margin-top:var(--nw-sp-2);padding:var(--nw-sp-3);border-radius:var(--nw-r-card);
  border:1px solid var(--nw-line-soft);background:var(--nw-surface-1);
}
.nw-preview-text{
  margin:0;max-height:30vh;overflow:auto;font-size:var(--nw-fs-second);line-height:1.8;
  white-space:pre-wrap;word-break:break-word;color:var(--nw-fg);
  font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;
}

/* ==================================================== 付印 marks (R175) == */
/* The export/submit hint reuses the seal badge; the full version panel now
   lives on the writing page (89-folio.js), not in a modal. */
.nw-export-finalhint{display:flex;align-items:center;gap:6px;flex-wrap:wrap;}
.nw-final-badge{
  display:inline-flex;align-items:center;height:18px;padding:0 6px;border-radius:999px;
  background:var(--nw-soft);color:var(--nw-fg-soft);
  font-size:10px;line-height:1;white-space:nowrap;
}
.nw-final-badge.is-final{
  color:var(--nw-brand);
  background:color-mix(in srgb, var(--nw-brand) 11%, transparent);
  box-shadow:inset 0 0 0 1px color-mix(in srgb, var(--nw-brand) 24%, transparent);
}

/* =================================================== submission (R3 new) == */
/* Three steps: journal picker, manuscript picker, mail preview. */
/* minmax(min(200px,100%),…) — a hard 200px floor overflows the moment the
   dialog is wider than the panel it lives in. */
.nw-submit-grid{
  display:grid;grid-template-columns:minmax(min(200px,100%),.92fr) minmax(0,1.08fr);
  gap:var(--nw-sp-4);align-items:start;min-height:260px;
}
.nw-submit-grid > *{min-width:0;}
@container nw (max-width: 780px){
  .nw-submit-grid{grid-template-columns:minmax(0,1fr);min-height:0;gap:var(--nw-sp-3);}
}

.nw-journal-list{
  display:flex;flex-direction:column;gap:2px;max-height:46vh;overflow:auto;
  padding-right:2px;margin:0;list-style:none;
}
.nw-journal-item{
  display:flex;align-items:center;justify-content:space-between;gap:var(--nw-sp-2);
  padding:9px 10px;border-radius:var(--nw-r-control);
  border:1px solid transparent;background:transparent;
  font-size:var(--nw-fs-second);color:var(--nw-fg);cursor:pointer;text-align:left;min-width:0;
  transition:background var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease),
    border-color var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease);
}
.nw-journal-item:hover{background:var(--nw-surface-2);}
.nw-journal-item[data-active="1"]{
  background:color-mix(in srgb, var(--nw-brand) 7%, var(--nw-surface-1));
  border-color:color-mix(in srgb, var(--nw-brand) 26%, transparent);
  box-shadow:inset 3px 0 0 var(--nw-brand);
  font-weight:600;
}
.nw-journal-item > span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
/* R16 ⑩: name keeps its room; the tier chip never truncates. */
.nw-journal-item > .nw-journal-name{flex:1 1 auto;}
.nw-journal-item > .nw-journal-tags{
  display:inline-flex;flex:0 0 auto;align-items:center;gap:4px;
  overflow:visible;white-space:nowrap;
}

.nw-journal-detail{
  padding:var(--nw-sp-3) var(--nw-sp-4);border-radius:var(--nw-r-card);
  border:1px solid var(--nw-line-soft);background:var(--nw-surface-1);
  font-size:var(--nw-fs-second);line-height:1.75;color:var(--nw-fg-soft);
  max-height:46vh;overflow:auto;
}
.nw-journal-detail > h4,
.nw-journal-detail > strong:first-child{
  display:block;margin:0 0 6px;
  font-family:var(--nw-reading-font);font-size:var(--nw-fs-title);font-weight:600;
  letter-spacing:.01em;color:var(--nw-fg);
}
.nw-journal-detail dl{display:grid;grid-template-columns:auto 1fr;gap:4px var(--nw-sp-2);margin:var(--nw-sp-2) 0 0;}
.nw-journal-detail dt{color:var(--nw-fg-soft);font-size:var(--nw-fs-micro);}
.nw-journal-detail dd{margin:0;color:var(--nw-fg);font-size:var(--nw-fs-second);word-break:break-word;}
.nw-journal-detail ul{margin:var(--nw-sp-1) 0 0;padding-left:1.1em;}
.nw-journal-detail li{margin:2px 0;}

.nw-submit-mail{
  display:flex;flex-direction:column;gap:var(--nw-sp-2);
  padding:var(--nw-sp-3);border-radius:var(--nw-r-card);
  border:1px solid var(--nw-line-soft);background:var(--nw-surface-1);
}
.nw-submit-mail > label,
.nw-submit-mail .nw-row{font-size:var(--nw-fs-micro);color:var(--nw-fg-soft);}
.nw-submit-mail .nw-textarea{min-height:180px;font-family:var(--nw-reading-font);font-size:var(--nw-fs-second);}

.nw-submit-changes{
  display:flex;flex-direction:column;gap:4px;
  margin:var(--nw-sp-2) 0 0;padding:0;list-style:none;
  font-size:var(--nw-fs-micro);color:var(--nw-fg-soft);
  max-height:22vh;overflow:auto;
}
.nw-submit-changes > li,
.nw-submit-changes > div{
  display:flex;align-items:baseline;gap:var(--nw-sp-1);
  padding:4px 8px;border-radius:var(--nw-r-control);background:var(--nw-surface-2);
  line-height:1.6;word-break:break-word;
}
.nw-submit-changes del{color:var(--nw-danger);text-decoration:line-through;}
.nw-submit-changes ins{color:var(--nw-ok);text-decoration:none;}

/* The closing signature line: the one place the UI is allowed to be literary. */
.nw-signature{
  display:block;margin-top:var(--nw-sp-3);padding-top:var(--nw-sp-2);
  border-top:1px dashed var(--nw-line);
  font-family:var(--nw-reading-font);font-size:var(--nw-fs-second);line-height:1.8;
  color:var(--nw-fg-soft);text-align:right;white-space:pre-wrap;word-break:break-word;
}

/* decorative hairline, available to any panel that wants one */
.nw-rule{height:1px;border:0;margin:var(--nw-sp-3) 0;background:linear-gradient(90deg, var(--nw-line), transparent);}
/* ------------------------------------------------- submission preview ---- */
/* Journal recommendation strip on step 1: a compact row of ranked chips with the
   reason that earned the rank, so the score is auditable rather than magic. */
.nw-reco{
  margin-bottom:var(--nw-sp-3);padding:10px 12px;
  border-radius:var(--nw-r-card);border:1px solid var(--nw-line-soft);
  background:color-mix(in srgb, var(--nw-brand) 5%, var(--nw-surface-1));
}
.nw-reco-head{
  display:flex;align-items:center;gap:var(--nw-sp-0);margin-bottom:var(--nw-sp-1);
  font-size:var(--nw-fs-micro);font-weight:600;color:var(--nw-brand);
}
.nw-reco-list{display:flex;flex-wrap:wrap;gap:var(--nw-sp-0);}
.nw-reco-item{
  display:flex;flex-direction:column;align-items:flex-start;gap:1px;
  padding:6px 10px;border-radius:var(--nw-r-control);
  border:1px solid var(--nw-line-soft);background:var(--nw-surface-overlay);
  color:var(--nw-fg);cursor:pointer;font-family:inherit;text-align:left;
  transition:border-color var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease),
    background-color var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease);
}
.nw-reco-item:hover{background:var(--nw-surface-2);border-color:var(--nw-line);}
.nw-reco-item:focus-visible{outline:2px solid var(--nw-brand);outline-offset:2px;}
/* R27 ③: the model reports a quality verdict per journal, so the row is now
   name + verdict badge on one line and the reason underneath. The badge is a
   chip, not a score: a number here would read as a promise the editor cannot
   make. */
.nw-reco-line{display:flex;align-items:center;gap:6px;min-width:0;}
.nw-reco-fit{
  flex:0 0 auto;padding:0 5px;border-radius:var(--nw-r-pill);
  font-size:var(--nw-fs-tiny);line-height:1.6;font-weight:500;
  color:var(--nw-fg-soft);background:var(--nw-sunken);
  border:1px solid var(--nw-line-soft);
}
.nw-reco-note{
  margin:0 0 var(--nw-sp-1);font-size:var(--nw-fs-tiny);line-height:1.45;
  color:var(--nw-fg-soft);
}
.nw-reco-name{font-size:var(--nw-fs-second);font-weight:500;}
.nw-reco-why{font-size:var(--nw-fs-tiny);line-height:1.3;color:var(--nw-fg-soft);}

/* ------------------------------------------------------- submission log --- */
.nw-submit-filters{display:flex;flex-wrap:wrap;gap:var(--nw-sp-0);margin-bottom:var(--nw-sp-2);}
.nw-chip{
  height:28px;padding:0 12px;border-radius:var(--nw-r-pill);
  border:1px solid var(--nw-line-soft);background:transparent;color:var(--nw-fg-soft);
  cursor:pointer;font-family:inherit;font-size:var(--nw-fs-micro);line-height:1;
  transition:background-color var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease),color var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease);
}
.nw-chip:hover{background:var(--nw-sunken);color:var(--nw-fg);}
.nw-chip[data-active="1"]{
  background:color-mix(in srgb, var(--nw-brand) 14%, transparent);
  border-color:transparent;color:var(--nw-brand);font-weight:600;
}
.nw-chip:focus-visible{outline:2px solid var(--nw-brand);outline-offset:2px;}

/* ----------------------------------------------------------- font picker --- */
/* R161：字体选择不再是下拉框——每个笔迹用自身字体画一个 chip，下面一行正文范例。
   两个尺寸都比 .nw-chip 大一号，因为要看清字形，而不是看清控件。 */
.nw-font-pick{display:flex;flex-wrap:wrap;gap:8px;}
.nw-font-chip{
  height:34px;padding:0 14px;font-size:15px;letter-spacing:.02em;
}
.nw-font-preview{
  margin-top:10px;padding:10px 12px;border-radius:var(--nw-r-control);
  background:var(--nw-sunken);color:var(--nw-fg);
  font-size:16px;line-height:1.7;letter-spacing:.01em;
  border:1px solid transparent;
}

.nw-submit-table{display:flex;flex-direction:column;gap:var(--nw-sp-0);}
.nw-submit-line{
  display:flex;align-items:center;gap:var(--nw-sp-3);
  padding:8px 10px;border-radius:var(--nw-r-control);
  border:1px solid var(--nw-line-soft);background:var(--nw-surface-1);
}
.nw-submit-line-main{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1 1 auto;}
.nw-submit-line-title{font-size:var(--nw-fs-second);font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.nw-submit-line-meta{font-size:var(--nw-fs-micro);color:var(--nw-fg-soft);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.nw-submit-line-actions{display:flex;align-items:center;gap:var(--nw-sp-0);flex:0 0 auto;}
/* R42: 「关联稿件…」 only appears on rows whose book link is missing or stale. */
.nw-submit-line-link{display:inline-flex;align-items:center;}
.nw-submit-line-link select{color:var(--nw-accent);}

/* -------------------------------------------------------- journal table --- */
.nw-journal-toolbar{display:flex;gap:var(--nw-sp-0);margin-bottom:var(--nw-sp-1);}
.nw-journal-toolbar > :first-child{flex:1 1 auto;min-width:0;}
.nw-journal-table{
  display:flex;flex-direction:column;gap:2px;
  max-height:min(46vh,420px);overflow:auto;padding-right:2px;
}
.nw-journal-row{
  display:flex;align-items:center;gap:var(--nw-sp-2);
  padding:7px 9px;border-radius:var(--nw-r-control);
  border:1px solid transparent;
}
.nw-journal-row:hover{background:var(--nw-sunken);}
.nw-journal-row-main{display:flex;flex-direction:column;gap:1px;min-width:0;flex:1 1 auto;}
.nw-journal-row-name{font-size:var(--nw-fs-second);font-weight:500;}
.nw-journal-row-meta{font-size:var(--nw-fs-tiny);color:var(--nw-fg-soft);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.nw-journal-edit{
  margin-top:var(--nw-sp-3);padding:var(--nw-sp-3);
  border-radius:var(--nw-r-card);border:1px solid var(--nw-line-soft);
  background:var(--nw-surface-1);
}
.nw-journal-edit h4{margin:0 0 10px;}

/* ③ 邮件预览 —— 附件不再只列文件名，每个附件都能打开看正文 */
.nw-attach-list{display:flex;flex-wrap:wrap;gap:var(--nw-sp-0);align-items:center;}
.nw-attach-chip{
  display:inline-flex;align-items:center;gap:var(--nw-sp-0);
  max-width:100%;padding:2px 4px 2px 8px;
  border-radius:var(--nw-r-pill);border:1px solid var(--nw-line-soft);
  background:var(--nw-surface-1);
}
.nw-attach-name{
  font-size:var(--nw-fs-tiny);color:var(--nw-fg-soft);
  overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:15em;
}
.nw-attach-open{
  flex:0 0 auto;padding:2px 8px;
  font:inherit;font-size:var(--nw-fs-tiny);line-height:1.6;
  color:var(--nw-brand);background:color-mix(in srgb, var(--nw-brand) 12%, transparent);
  border:none;border-radius:var(--nw-r-pill);cursor:pointer;
}
.nw-attach-open:hover{filter:brightness(.96);}
.nw-attach-open:disabled{opacity:.55;cursor:default;}
.nw-attach-open:focus-visible{outline:2px solid var(--nw-brand);outline-offset:2px;}
.nw-attach-text{
  margin:0;padding:var(--nw-sp-3);
  max-height:52vh;overflow:auto;
  white-space:pre-wrap;word-break:break-word;
  font-family:var(--nw-reading-font);font-size:var(--nw-fs-second);line-height:1.9;
  color:var(--nw-fg);background:var(--nw-surface-1);
  border-radius:var(--nw-r-card);border:1px solid var(--nw-line-soft);
}
.nw-attach-hint{
  display:block;margin-top:2px;
  font-size:var(--nw-fs-micro);line-height:1.6;color:var(--nw-fg-soft);
}
/* R10 ⑥: the list of every inbox a journal registers. The row that will receive
   this manuscript is the only one that carries the brand tint, so "which
   address am I actually sending to" is answerable at a glance. */
.nw-variant-list{
  list-style:none;margin:4px 0 0;padding:0;
  display:flex;flex-direction:column;gap:4px;
}
.nw-variant-row{
  display:flex;flex-wrap:wrap;align-items:baseline;gap:var(--nw-sp-0);
  padding:4px 8px;border-radius:var(--nw-r-control);
  border:1px solid transparent;
  font-size:var(--nw-fs-second);line-height:1.6;
}
.nw-variant-row[data-on="1"]{
  background:var(--nw-surface-2);border-color:var(--nw-line);
}
.nw-variant-mail{
  font-family:var(--nw-mono-font,ui-monospace,SFMono-Regular,Menlo,Consolas,monospace);
  font-size:var(--nw-fs-micro);word-break:break-all;color:var(--nw-fg);
}
.nw-variant-row[data-on="1"] .nw-variant-mail{font-weight:600;}
.nw-variant-row .nw-attach-hint{margin-top:0;}
.nw-variant-pick{
  font-size:var(--nw-fs-micro);font-weight:600;
  color:var(--nw-brand);white-space:nowrap;
}

/* ---------------------------------------------------- R32 ② 逐条邮箱编辑 ---
   One bordered block per inbox. The address gets the full width so it is never
   truncated; the 体裁 chips sit directly under it and the 字数区间 + delete share a
   row, because those two are what the author changes least often. */
.nw-emailrows{display:flex;flex-direction:column;gap:8px;margin-top:8px;}
.nw-emailrow{
  display:flex;flex-direction:column;gap:6px;
  padding:10px;border:1px solid var(--nw-line-soft);border-radius:var(--nw-r-control);
  background:var(--nw-sunken);
}
.nw-emailrow-tags{display:flex;flex-wrap:wrap;gap:5px;}
.nw-emailrow-chip{
  height:24px;padding:0 9px;border-radius:999px;
  border:1px solid var(--nw-line-strong);background:transparent;
  color:var(--nw-fg-soft);font-family:inherit;font-size:var(--nw-fs-micro);
  line-height:1;cursor:pointer;
  transition:background var(--nw-dur) var(--nw-ease),color var(--nw-dur) var(--nw-ease),border-color var(--nw-dur) var(--nw-ease);
}
.nw-emailrow-chip:hover{border-color:var(--nw-brand);color:var(--nw-brand);}
.nw-emailrow-chip[data-on="1"]{
  background:color-mix(in srgb, var(--nw-brand) 12%, transparent);
  border-color:color-mix(in srgb, var(--nw-brand) 55%, transparent);
  color:var(--nw-brand);font-weight:600;
}
.nw-emailrow-side{display:flex;gap:6px;align-items:center;}
.nw-emailrow-side > *:first-child{flex:1 1 auto;}

/* R32: the library list shows every stored inbox, one per line. */
.nw-journal-mails{display:flex;flex-direction:column;gap:2px;margin-top:2px;}
.nw-journal-mail{display:flex;flex-wrap:wrap;align-items:baseline;gap:6px;line-height:1.5;}
.nw-journal-mailaddr{
  font-family:var(--nw-mono, ui-monospace, monospace);
  font-size:var(--nw-fs-micro);color:var(--nw-fg-soft);
  word-break:break-all;
}
.nw-journal-mail[data-main="1"] .nw-journal-mailaddr{color:var(--nw-fg);}
.nw-journal-mailtags{font-size:var(--nw-fs-tiny);color:var(--nw-fg-soft);}

/* ------------------------------------------------- R32 ① 投稿准备进度页 ---
   Step 3 opens here and stays here until the host answers. The five rows are
   the work the host actually does, so the wait reads as "it is doing the right
   things" instead of "it froze". */
.nw-prep{
  display:flex;flex-direction:column;align-items:center;gap:var(--nw-sp-3);
  padding:var(--nw-sp-5) var(--nw-sp-3) var(--nw-sp-4);
  border:1px solid var(--nw-line-soft);border-radius:var(--nw-r-card);
  background:var(--nw-panel);
}
.nw-prep-head{display:flex;align-items:center;gap:10px;}
.nw-prep-orb{
  width:14px;height:14px;flex:0 0 auto;border-radius:50%;
  background:var(--nw-brand);
  box-shadow:0 0 0 0 color-mix(in srgb, var(--nw-brand) 55%, transparent);
  animation:nw-prep-pulse 1.5s var(--nw-ease) infinite;
}
@keyframes nw-prep-pulse{
  0%{box-shadow:0 0 0 0 color-mix(in srgb, var(--nw-brand) 45%, transparent);}
  70%{box-shadow:0 0 0 12px color-mix(in srgb, var(--nw-brand) 0%, transparent);}
  100%{box-shadow:0 0 0 0 color-mix(in srgb, var(--nw-brand) 0%, transparent);}
}
.nw-prep-title{font-size:var(--nw-fs-base);font-weight:600;color:var(--nw-fg);}
.nw-prep-steps{
  display:flex;flex-direction:column;gap:2px;width:100%;max-width:420px;
  margin:0;padding:0;list-style:none;
}
.nw-prep-step{
  display:flex;align-items:center;gap:9px;height:26px;
  font-size:var(--nw-fs-second);color:var(--nw-fg-soft);
  transition:color var(--nw-dur) var(--nw-ease),opacity var(--nw-dur) var(--nw-ease);
  opacity:.55;
}
.nw-prep-step[data-on="1"]{opacity:.9;color:var(--nw-fg);}
.nw-prep-step[data-now="1"]{opacity:1;color:var(--nw-brand);font-weight:600;}
.nw-prep-dot{
  width:6px;height:6px;flex:0 0 auto;border-radius:50%;
  background:currentColor;opacity:.45;
}
.nw-prep-step[data-on="1"] .nw-prep-dot{
  opacity:1;background:var(--nw-brand);
}
.nw-prep-step[data-now="1"] .nw-prep-dot{animation:nw-prep-blink 1s var(--nw-ease) infinite;}
@keyframes nw-prep-blink{0%,100%{opacity:1}50%{opacity:.25}}
.nw-prep-bar{
  position:relative;width:100%;max-width:420px;height:3px;overflow:hidden;
  border-radius:999px;background:color-mix(in srgb, var(--nw-fg) 9%, transparent);
}
.nw-prep-bar > i{
  position:absolute;top:0;left:0;height:100%;width:38%;
  border-radius:999px;background:var(--nw-brand);
  animation:nw-prep-sweep 1.6s var(--nw-ease) infinite;
}
@keyframes nw-prep-sweep{
  0%{transform:translateX(-100%);}
  100%{transform:translateX(320%);}
}
.nw-prep-hint{
  max-width:420px;text-align:center;
  font-size:var(--nw-fs-micro);line-height:1.65;color:var(--nw-fg-soft);
}
@media (prefers-reduced-motion: reduce){
  .nw-prep-orb{animation:none;box-shadow:none;}
  .nw-prep-bar > i{animation:none;width:100%;opacity:.4;}
  .nw-prep-step[data-now="1"] .nw-prep-dot{animation:none;}
}

/* ----------------------------------------------------------- model picker -- */
/* R34: model picker shown when every configured model failed. The tried list is
   the useful half — it turns 「打不开」 into 「这三个都不通，各自的原因如下」. */
.nw-picker-tried{
  display:flex;flex-direction:column;gap:4px;
  margin:0 0 var(--nw-sp-3);padding:var(--nw-sp-2) var(--nw-sp-3);
  border:1px solid var(--nw-line-soft);border-radius:var(--nw-r-control);
  background:var(--nw-sunken);list-style:none;
}
.nw-picker-tried > li{display:flex;gap:var(--nw-sp-2);align-items:baseline;font-size:var(--nw-fs-micro);line-height:1.6;}
.nw-picker-triedname{flex:0 0 auto;color:var(--nw-fg);font-weight:600;}
.nw-picker-triedmsg{flex:1 1 auto;min-width:0;color:var(--nw-fg-soft);overflow-wrap:anywhere;}

/* ------------------------------------------------------ R241 人物日志 --- */
/* 设定集右栏里新增的一段，只有 kind === 'character' 才渲染。刻意不做成卡片墙：
   日志是「按时间倒着读」的一列流水，卡片墙会把先后顺序读没了。 */
.nw-journal{
  display:flex;flex-direction:column;gap:var(--nw-sp-2);
  margin:var(--nw-sp-3) 0 var(--nw-sp-2);padding-top:var(--nw-sp-3);
  border-top:1px solid var(--nw-line-soft);
}
.nw-journal-head{display:flex;align-items:center;gap:var(--nw-sp-2);}
.nw-journal-title{font-size:var(--nw-fs-second);font-weight:600;color:var(--nw-fg);}
.nw-journal-count{font-size:var(--nw-fs-micro);color:var(--nw-fg-soft);font-variant-numeric:tabular-nums;}
.nw-journal-count[data-full="1"]{color:var(--nw-danger);font-weight:600;}
.nw-journal-head > .nw-btn{margin-left:auto;}
/* 满了不许静默 disabled：按钮仍然可点，只是把「为什么不行」写在脸上。 */
.nw-btn[data-blocked="1"]{opacity:.6;}
.nw-journal-hint{font-size:var(--nw-fs-micro);color:var(--nw-fg-soft);padding:6px 2px;line-height:1.6;}
.nw-journal-items{display:flex;flex-direction:column;gap:6px;max-height:min(40vh,320px);overflow-y:auto;}
.nw-journal-item{
  display:flex;flex-direction:column;gap:4px;padding:8px 10px;
  border:1px solid var(--nw-line-soft);border-radius:var(--nw-r-control);background:var(--nw-sunken);
}
.nw-journal-item[data-editing="1"]{border-color:var(--nw-brand);}
.nw-journal-meta{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:var(--nw-fs-micro);}
.nw-journal-at{color:var(--nw-fg);font-weight:600;font-variant-numeric:tabular-nums;}
.nw-journal-chapter{color:var(--nw-fg-soft);overflow-wrap:anywhere;}
.nw-journal-chapter[data-state="gone"]{color:var(--nw-danger);}
.nw-journal-text{font-size:var(--nw-fs-base);line-height:1.7;color:var(--nw-fg);white-space:pre-wrap;overflow-wrap:anywhere;}
.nw-journal-acts{display:flex;gap:4px;justify-content:flex-end;}
.nw-journal-form{
  display:flex;flex-direction:column;gap:var(--nw-sp-1);padding:10px;
  border:1px dashed var(--nw-line);border-radius:var(--nw-r-control);
}
.nw-journal-formacts{display:flex;gap:6px;justify-content:flex-end;}
/* R270 —— 设置 · AI 打分标准与定级档位编辑器 */
.nw-scorecfg{
  display:flex;flex-direction:column;gap:10px;min-width:0;
  margin-top:18px;padding-top:14px;border-top:1px solid var(--nw-panel-border);
}
.nw-scorecfg .nw-field{margin-bottom:0;}
.nw-scorecfg-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;}
.nw-scorecfg-title{font-size:13px;font-weight:600;color:var(--nw-fg);}
.nw-scorecfg-reset{height:26px;padding:0 8px;font-size:var(--nw-fs-2xs);border-radius:var(--nw-r-pill);}
.nw-scorecfg-note{margin:0;font-size:var(--nw-fs-2xs);line-height:1.6;color:var(--nw-fg-soft);}
.nw-scorecfg-rows{display:flex;flex-direction:column;gap:8px;}
.nw-scorecfg-row{
  display:flex;flex-direction:column;gap:6px;min-width:0;padding:9px 10px 10px;
  border:1px solid var(--nw-line-soft);border-radius:var(--nw-r-control);background:var(--nw-sunken);
  transition:border-color var(--nw-t-fast,160ms) var(--nw-e-out,ease);
}
.nw-scorecfg-row:focus-within{border-color:color-mix(in srgb,var(--nw-brand) 45%,var(--nw-line-soft));}
.nw-scorecfg-rowhead{display:flex;align-items:center;gap:6px;min-width:0;}
.nw-scorecfg-index{font-size:9.5px;letter-spacing:.14em;color:var(--nw-fg-soft);}
.nw-scorecfg-key{
  padding:1px 6px;border-radius:var(--nw-r-chip);background:var(--nw-surface-2);
  font-family:ui-monospace,SFMono-Regular,Consolas,monospace;font-size:9px;letter-spacing:.02em;color:var(--nw-fg-soft);
}
.nw-scorecfg-del{
  margin-left:auto;display:inline-flex;align-items:center;justify-content:center;
  width:22px;height:22px;padding:0;border-radius:50%;border:1px solid transparent;background:transparent;
  color:var(--nw-fg-soft);font-size:15px;line-height:1;cursor:pointer;
  transition:color var(--nw-t-fast,160ms) ease,background var(--nw-t-fast,160ms) ease,border-color var(--nw-t-fast,160ms) ease;
}
.nw-scorecfg-del:hover:not(:disabled){color:var(--nw-danger);border-color:var(--nw-line-soft);background:var(--nw-surface-2);}
.nw-scorecfg-del:disabled{opacity:.35;cursor:default;}
.nw-scorecfg-del:focus-visible{outline:2px solid var(--nw-brand);outline-offset:1px;}
.nw-scorecfg-fields{display:grid;grid-template-columns:minmax(0,1fr) 92px;gap:8px;align-items:end;}
.nw-scorecfg-criteria{resize:vertical;min-height:54px;line-height:1.6;font-size:12px;}
.nw-scorecfg-actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap;}
.nw-scorecfg-count{font-size:var(--nw-fs-2xs);color:var(--nw-fg-soft);}
.nw-scorecfg-ladder{display:flex;align-items:center;gap:4px;flex-wrap:wrap;}
.nw-scorecfg-lv{
  display:inline-flex;align-items:center;padding:1px 8px;border-radius:var(--nw-r-pill);
  border:1px solid var(--nw-line-soft);font-size:var(--nw-fs-2xs);color:var(--nw-fg-soft);
}
.nw-scorecfg-lv + .nw-scorecfg-lv::before{content:'›';margin-right:4px;margin-left:-2px;color:var(--nw-fg-faint,var(--nw-fg-soft));opacity:.7;}
@media (max-width:520px){
  .nw-scorecfg-fields{grid-template-columns:minmax(0,1fr) 78px;}
}
@media (prefers-reduced-motion:reduce){
  .nw-scorecfg-row,.nw-scorecfg-del{transition:none;}
}
`);
})();
