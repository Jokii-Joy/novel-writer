;(() => {
  'use strict';

  // ===========================================================================
  // 98d-finish.js — R257 「晨光校样」final surface retouch.
  //
  // 98c laid down the material (paper, lamp, hairlines). This pass only polishes
  // the first impression and the small moments of contact, in four gestures:
  //
  //   1. Home gets its lamp back. .nw-welcome paints a flat --nw-bg over the
  //      desk, so the light the rest of the shell sits under stopped at the
  //      rail. One background-image hands it back; nothing moves.
  //   2. A colophon seal. The title 「精神空间」 signs itself with a small 稿
  //      stamp in the accent colour — a manuscript is signed, not just titled.
  //      Drawn by ::after, so the heading text stays exactly 「精神空间」.
  //   3. Cards lift. A card answers the pointer with 2px of travel and a lit
  //      edge on top of its shadow. No mount animation: the home subtree is
  //      re-rendered by the refresh poll and a re-mounted node would replay
  //      the entrance over and over.
  //   4. Contact detail: a primary button with a lit face, an input with a
  //      sunken edge, a modal with a wash at its crown, a chapter rule that
  //      fades at both ends instead of stopping dead.
  //
  // No markup, no class names, no geometry of anything measured by a verify
  // script. Colour lives in the 05-css / 98c tokens; the only literals are
  // white alphas (a highlight has no token peer). Motion is shorthand-only and
  // is switched off by the reduced-motion kill in 96-motion.js.
  // ===========================================================================

  // ------------------------------------------------------------- hero, home --
  NW.CSS_PARTS.push(`
/* ============================================================== stage ==== */
/* The desk under the home screen. Same light, same source as .nw-root. */
.nw-welcome{
  background-color:var(--nw-bg);
  background-image:var(--nw-lamp);
}

/* R257: no mount animation here. The welcome subtree re-renders on the home
   refresh, and a CSS animation restarts whenever a node is replaced — the
   cards would blink in again on every poll. Motion stays on hover, where the
   writer is the one causing it. */

/* The colophon seal: a square stamp with a double frame, tinted with the
   palette's own accent. In night it is brass, in magazine it is the red of an
   editor's chop — the same rule, no theme-specific drawing. The stamp keeps its
   square corners in newspaper because the wrapper radius collapses there. */
.nw-welcome-title::after{
  content:'稿';
  display:inline-block;
  width:1.62em;height:1.62em;margin-left:.5em;
  vertical-align:.1em;
  font-size:.44em;line-height:1.56em;font-weight:700;
  font-style:normal;text-align:center;letter-spacing:0;
  color:var(--nw-accent);
  background:var(--nw-accent-wash);
  border:1px solid var(--nw-accent-line);
  border-radius:calc(var(--nw-r-control) * .3);
  box-shadow:
    inset 0 0 0 2px var(--nw-bg),
    inset 0 0 0 3px var(--nw-accent-line);
  transform:rotate(-4deg);
}
.nw-welcome-lead{letter-spacing:.012em;}

/* Section kickers: the hairline dash becomes a small ink dot with an accent
   ring — colour enough to lead the eye, quiet enough to repeat four times. */
.nw-root .nw-welcome-cardtitle::before,
.nw-root[data-theme="newspaper"] .nw-welcome-cardtitle::before{
  width:5px;height:5px;border-radius:50%;
  margin-right:9px;vertical-align:.12em;
  background:var(--nw-accent);
  opacity:.82;
  box-shadow:0 0 0 3px var(--nw-accent-wash);
}

/* Cards: a lit top edge joins the shadow, and the hover now travels. */
.nw-welcome-card{
  box-shadow:var(--nw-rise-1), var(--nw-lit-edge);
  transition:box-shadow var(--nw-t-base) var(--nw-e-out),
    border-color var(--nw-t-base) var(--nw-e-out),
    transform var(--nw-t-base) var(--nw-e-out);
}
.nw-welcome-inner > .nw-welcome-cols > .nw-welcome-col > .nw-welcome-card:hover{
  transform:translateY(-2px);
  box-shadow:var(--nw-rise-2), var(--nw-lit-edge);
}
`);

  // --------------------------------------------------------------- rail -----
  NW.CSS_PARTS.push(`
/* =============================================================== rail ==== */
/* The open book and the open chapter are two shades of the same wash: the book
   is a panel (top-lit gradient), the chapter is a row (flat tint). Two flat
   blocks stacked in a rail read as a duplicate selection; one lit and one flat
   reads as "this book → this chapter". */
.nw-shelf-novel.is-active{
  background:
    linear-gradient(180deg, color-mix(in srgb, var(--nw-accent) 7%, transparent), transparent 70%),
    var(--nw-accent-wash);
}
.nw-shelf-row.is-active,
.nw-shelf-row[aria-selected="true"]{
  background:linear-gradient(90deg, var(--nw-accent-wash) 0%, color-mix(in srgb, var(--nw-accent) 3%, transparent) 78%, transparent 100%);
}
.nw-shelf-row:hover{box-shadow:inset 3px 0 0 color-mix(in srgb, var(--nw-accent) 26%, transparent);}
.nw-shelf-row.is-active:hover,
.nw-shelf-row[aria-selected="true"]:hover{box-shadow:inset 3px 0 0 var(--nw-accent);}
.nw-shelf-library:hover .nw-shelf-library-label{color:var(--nw-ink);}
.nw-shelf-library:hover .nw-shelf-library-count{color:var(--nw-accent);}
`);

  // --------------------------------------------------------------- paper ----
  NW.CSS_PARTS.push(`
/* =============================================================== paper ==== */
/* The chapter rule fades out at both ends — a pen stroke, not a border. Width
   grows by 12px inside the same centred strip; it is absolutely positioned and
   outside chapterTitleH(), so nothing measured changes. */
.nw-chaptertitle::after{
  width:44px;
  background:linear-gradient(90deg, transparent, var(--nw-accent) 22%, var(--nw-accent) 78%, transparent);
  opacity:.8;
}
.nw-surface-acts .nw-actbtn:hover,
.nw-surface-acts .nw-homebtn:hover{
  background:var(--nw-accent-wash);
}
`);

  // ------------------------------------------------------------- controls ---
  NW.CSS_PARTS.push(`
/* ============================================================ controls ==== */
/* Primary button: the brand block gets a lit face (a 16% white sheen fading by
   the midpoint) and one soft accent shadow under it. Hover raises the sheen and
   the shadow; the colour itself still comes from 97-theme so the contrast
   numbers in verify-theme-audit are unchanged. */
.nw-btn[data-kind="primary"]{
  background-image:linear-gradient(180deg, rgba(255,255,255,.17), rgba(255,255,255,.02) 56%);
  box-shadow:var(--nw-lit-edge),
    0 1px 2px color-mix(in srgb, var(--nw-brand) 28%, transparent),
    0 10px 22px -14px color-mix(in srgb, var(--nw-brand) 75%, transparent);
}
.nw-btn[data-kind="primary"]:hover:not(:disabled){
  background-image:linear-gradient(180deg, rgba(255,255,255,.24), rgba(255,255,255,.03) 56%);
  box-shadow:var(--nw-lit-edge),
    0 12px 26px -12px color-mix(in srgb, var(--nw-brand) 72%, transparent);
}
.nw-btn[data-kind="primary"]:active:not(:disabled){
  background-image:linear-gradient(180deg, rgba(0,0,0,.05), rgba(255,255,255,.02) 70%);
  box-shadow:var(--nw-lit-edge);
}
.nw-welcome-actions .nw-btn[data-kind="primary"]{
  box-shadow:var(--nw-lit-edge),
    0 1px 2px color-mix(in srgb, var(--nw-brand) 30%, transparent),
    0 12px 26px -12px color-mix(in srgb, var(--nw-brand) 65%, transparent);
}

/* Fields: a hair of inset shadow so an empty input reads as a well, not a box.
   The focus rule in 98c is more specific and still owns the ring. */
.nw-root .nw-input,
.nw-root .nw-select,
.nw-root .nw-textarea{
  box-shadow:inset 0 1px 2px color-mix(in srgb, var(--nw-fg) 5%, transparent);
}

/* Modals: a wash from the crown in the accent, so the sheet reads as lit from
   above like the desk and the page do. */
.nw-modal{
  background-image:radial-gradient(120% 70% at 50% -8%,
    color-mix(in srgb, var(--nw-accent) 5%, transparent), transparent 62%);
}
.nw-modal-head h3,
.nw-modal-head h2{letter-spacing:.004em;}

/* Night: white sheen on a saturated block is stronger than the same alpha on a
   light one, so the primary face keeps only a hint of it. */
.nw-root[data-theme="night"] .nw-btn[data-kind="primary"]{
  background-image:linear-gradient(180deg, rgba(255,255,255,.1), rgba(255,255,255,0) 60%);
}
.nw-root[data-theme="night"] .nw-btn[data-kind="primary"]:hover:not(:disabled){
  background-image:linear-gradient(180deg, rgba(255,255,255,.14), rgba(255,255,255,0) 60%);
}
.nw-root[data-theme="night"] .nw-welcome-title::after{opacity:.92;}

/* R257: in a narrow pane the goal ring shares a half-width stats cell, and
   "0 / 500 字" broke after the number on a 860px window. Keep the count on
   one line and let the padding give way instead of the text. */
@media (max-width: 980px){
  .nw-welcome-statgoal{padding-left:var(--nw-sp-2);padding-right:var(--nw-sp-2);}
  .nw-welcome-statgoal dd{gap:6px;}
  .nw-welcome-statgoal .nw-goal-text{font-size:14px;white-space:nowrap;}
}
`);
})();
