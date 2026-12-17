;(() => {
  'use strict';

  // ===========================================================================
  // 98f-atelier.js — R260 「灯下工坊」: the outline page finally gets the lamp.
  //
  // 98c laid the material down for the shelf, the manuscript and the reader;
  // the outline page (46-outline-css.js, R241–R248) was left on flat fills.
  // This pass only paints — it never moves a node:
  //
  //   1. The page: one warm radial pool in the canvas, a paper bar with a lit
  //      top edge, lit tabs in the scope switch, a quieter toolbar shadow.
  //   2. The cards: a faint paper gradient, a hairline that answers the
  //      pointer in ink, the accent ring on the selected card. Titles are set
  //      in the reading face (the same serif as the manuscript headings).
  //      Volumes get a 3px accent band down the left padding, drawn with a
  //      background layer — no border-width change, so the card box measured
  //      by 47-outline-layout.js is exactly the same 48px it always was.
  //   3. The two-level outline (R261): a chapter that is the whole plan of
  //      the current chapter now reads as a manuscript leaf — the workbench
  //      card gets a corner seal 「纲」 (drawn by ::after, so the heading text
  //      stays exactly what the component renders), the stats plate gets a
  //      tabular face, the progress bar a brand gradient.
  //   4. The home screen signs off with a colophon rule: one hairline that
  //      fades at both ends with a small accent diamond in the middle. It is
  //      drawn by .nw-welcome-inner::after so no markup changes.
  //
  // No layout values (width / height / position / margin / transform) are
  // touched on anything measured by verify-r241-outline. Colour lives in the
  // 98c tokens; the only literals are white/black alphas for light and shade.
  // Transitions are short paint-only fades, switched off under reduced motion
  // by the kill rule in 96-motion.js.
  // ===========================================================================

  NW.CSS_PARTS.push(`

/* ============================================================= atelier ==== */

/* ---- 1. the outline page: one lamp over the canvas ----------------------- */
.nw-omp{
  background:linear-gradient(180deg, color-mix(in srgb, var(--nw-bg) 90%, var(--nw-surface-1)) 0, var(--nw-bg) 220px);
}
.nw-omp-bar{
  background:linear-gradient(180deg, var(--nw-surface-1) 0%, color-mix(in srgb, var(--nw-surface-1) 86%, var(--nw-bg)) 100%);
  border-bottom-color:var(--nw-hair);
  box-shadow:var(--nw-lit-edge);
}
.nw-omp-heading span{
  color:var(--nw-accent);
  letter-spacing:.2em;
}
.nw-omp-heading strong{letter-spacing:.03em;}
.nw-omp-back,.nw-omp-close{
  transition:background var(--nw-t-fast) var(--nw-e-out),
    color var(--nw-t-fast) var(--nw-e-out),
    border-color var(--nw-t-fast) var(--nw-e-out);
}
.nw-omp-back:hover{border-color:var(--nw-hair);}
.nw-omp-back:focus-visible,.nw-omp-close:focus-visible{
  outline:2px solid var(--nw-find-ring);outline-offset:1px;
}
.nw-omp-scope{background:var(--nw-surface-2);border-color:var(--nw-hair);}
.nw-omp-scopebtn{
  transition:color var(--nw-t-fast) var(--nw-e-out),background var(--nw-t-fast) var(--nw-e-out);
}
.nw-omp-scopebtn:hover{color:var(--nw-fg);}
.nw-omp-scopebtn[data-on="1"]{
  background:var(--nw-surface-1);color:var(--nw-fg);box-shadow:var(--nw-shadow-1),var(--nw-lit-edge);
}
.nw-omp-scopebtn:focus-visible{outline:2px solid var(--nw-find-ring);outline-offset:1px;}
.nw-omp-stats b{font-variant-numeric:tabular-nums;}

/* The stage under the graph: the dot grid stays, with one warm pool behind
   the root card and a hairline that reads as the edge of a desk blotter. */
.nw-outline-page .nw-outline-stage{
  border-color:var(--nw-hair-strong);
  background-image:
    radial-gradient(90% 72% at 46% 40%, color-mix(in srgb, var(--nw-accent) 4.6%, transparent) 0%, transparent 70%),
    radial-gradient(circle, color-mix(in srgb, var(--nw-fg) 8.5%, transparent) 0 0.7px, transparent 0.8px);
  background-size:auto, 18px 18px;
  background-position:0 0, -1px -1px;
  box-shadow:inset 0 1px 0 var(--nw-surface-1), inset 0 0 48px color-mix(in srgb, var(--nw-fg) 4.5%, transparent);
}
/* Empty stage (no focus node yet): a soft accent halo instead of a bare grid. */
.nw-outline-page .nw-omp-stage-empty{
  background-image:
    radial-gradient(52% 48% at 50% 46%, color-mix(in srgb, var(--nw-accent) 7.5%, transparent), transparent 72%),
    radial-gradient(circle, color-mix(in srgb, var(--nw-fg) 9%, transparent) 0 0.7px, transparent 0.8px);
  background-size:auto, 18px 18px;
  background-position:0 0, -1px -1px;
}
.nw-outline-tools{
  border-color:var(--nw-hair-strong);
  background:color-mix(in srgb, var(--nw-surface-1) 92%, transparent);
  box-shadow:var(--nw-rise-2), var(--nw-lit-edge);
}
.nw-outline-legend{background:color-mix(in srgb, var(--nw-fg) 5%, transparent);}
.nw-outline-legenditem{
  transition:color var(--nw-t-fast) var(--nw-e-out),background var(--nw-t-fast) var(--nw-e-out);
}
.nw-outline-unboundbtn{box-shadow:var(--nw-rise-1), var(--nw-lit-edge);}
.nw-outline-unboundbtn:hover,.nw-outline-unboundbtn[data-open="1"]{
  background:var(--nw-surface-1);border-color:var(--nw-accent-line);
}

/* ---- 2. the cards -------------------------------------------------------- */
.nw-outline-root{
  background:linear-gradient(180deg, color-mix(in srgb, var(--nw-accent) 6%, var(--nw-surface-1)), var(--nw-surface-1));
  box-shadow:var(--nw-rise-2), var(--nw-lit-edge);
}

.nw-outline-node{
  border-color:var(--nw-hair-strong);
  background:linear-gradient(180deg, var(--nw-surface-1) 0%, color-mix(in srgb, var(--nw-surface-1) 93%, var(--nw-bg)) 100%);
  box-shadow:0 1px 2px color-mix(in srgb, var(--nw-fg) 5%, transparent), var(--nw-lit-edge);
  transition:border-color var(--nw-t-fast) var(--nw-e-out),
    box-shadow var(--nw-t-fast) var(--nw-e-out);
}
.nw-outline-title{
  font-family:var(--nw-reading-font);
  letter-spacing:.01em;
}
.nw-outline-node:hover{
  border-color:color-mix(in srgb, var(--nw-accent) 46%, var(--nw-hair-strong));
  box-shadow:var(--nw-rise-1), var(--nw-lit-edge);
}
.nw-outline-node[data-selected="1"]{
  border-color:color-mix(in srgb, var(--nw-accent) 58%, var(--nw-line));
  background:linear-gradient(180deg, color-mix(in srgb, var(--nw-accent) 7%, var(--nw-surface-1)), color-mix(in srgb, var(--nw-accent) 3%, var(--nw-surface-1)));
  box-shadow:0 0 0 1px color-mix(in srgb, var(--nw-accent) 34%, transparent),
    0 10px 24px color-mix(in srgb, var(--nw-fg) 10%, transparent);
}
.nw-outline-node[data-selected="1"]::after{
  background:linear-gradient(180deg, var(--nw-accent), color-mix(in srgb, var(--nw-accent) 60%, var(--nw-fg)));
}
.nw-outline-node[data-current="1"]{
  border-color:color-mix(in srgb, var(--nw-accent) 42%, var(--nw-line));
  box-shadow:0 0 0 1px color-mix(in srgb, var(--nw-accent) 18%, transparent), var(--nw-rise-1);
}
/* Volume: a 3px accent band in the left padding, a touch more depth. Painted
   with background layers only — border widths (and so the measured box) stay
   exactly as 47-outline-layout.js expects. Selected state above wins by
   specificity, so the ring stays clean. */
.nw-outline-node[data-kind="volume"]{
  background:
    linear-gradient(90deg, color-mix(in srgb, var(--nw-accent) 62%, transparent) 0 3px, transparent 3px),
    linear-gradient(180deg, color-mix(in srgb, var(--nw-surface-2) 62%, var(--nw-surface-1)), var(--nw-surface-1));
  border-color:var(--nw-hair-strong);
}
.nw-outline-node[data-kind="volume"]:hover{
  border-color:color-mix(in srgb, var(--nw-accent) 46%, var(--nw-hair-strong));
}

.nw-outline-fold{
  border-color:var(--nw-hair-strong);
  background:var(--nw-surface-1);
  box-shadow:var(--nw-rise-1);
  transition:color var(--nw-t-fast) var(--nw-e-out),
    border-color var(--nw-t-fast) var(--nw-e-out),
    background var(--nw-t-fast) var(--nw-e-out);
}
.nw-outline-fold:hover{background:var(--nw-accent-wash);border-color:var(--nw-accent);}
.nw-outline-fold[data-collapsed="1"]{
  background:var(--nw-accent-wash);
  border-color:color-mix(in srgb, var(--nw-accent) 55%, var(--nw-line));
}
.nw-outline-fold:focus-visible{outline:2px solid var(--nw-find-ring);outline-offset:1px;}

.nw-outline-actions{border-color:var(--nw-hair-strong);box-shadow:var(--nw-rise-2);}
.nw-outline-act{
  transition:background var(--nw-t-fast) var(--nw-e-out),color var(--nw-t-fast) var(--nw-e-out);
}
.nw-outline-act:hover{background:var(--nw-accent-wash);color:var(--nw-accent);}
.nw-outline-act[data-act="delete"]:hover{
  background:color-mix(in srgb, var(--nw-danger) 12%, transparent);color:var(--nw-danger);
}
.nw-outline-act:focus-visible{outline:2px solid var(--nw-find-ring);outline-offset:-2px;}
.nw-outline-grip:hover{background:var(--nw-accent-wash);}

/* ---- inspector ----------------------------------------------------------- */
.nw-omp-inspector{
  border-color:var(--nw-hair-strong);
  background:linear-gradient(180deg, var(--nw-surface-1), color-mix(in srgb, var(--nw-surface-1) 94%, var(--nw-bg)));
  box-shadow:var(--nw-rise-2), var(--nw-lit-edge);
}
.nw-omp-inspector-head{border-bottom-color:var(--nw-hair);}
.nw-omp-inspector-head strong{color:var(--nw-accent);letter-spacing:.08em;}

/* ---- 3. the leaf workbench: a manuscript card with a corner seal --------- */
.nw-omp-stage-empty[data-leaf="1"] .nw-omp-empty{
  position:relative;overflow:hidden;
  border-color:color-mix(in srgb, var(--nw-accent) 22%, var(--nw-line));
  background:
    radial-gradient(120% 90% at 0% 0%, color-mix(in srgb, var(--nw-accent) 6%, transparent), transparent 58%),
    linear-gradient(180deg, var(--nw-surface-1), var(--nw-bg));
  box-shadow:var(--nw-rise-3), var(--nw-lit-edge);
}
.nw-omp-stage-empty[data-leaf="1"] .nw-omp-empty::after{
  content:'纲';
  position:absolute;right:22px;bottom:20px;
  width:36px;height:36px;box-sizing:border-box;
  display:flex;align-items:center;justify-content:center;
  font-family:var(--nw-reading-font);
  font-size:20px;line-height:1;font-weight:700;
  color:var(--nw-accent);
  background:var(--nw-accent-wash);
  border:1px solid var(--nw-accent-line);
  border-radius:6px;
  transform:rotate(-4deg);
  opacity:.55;pointer-events:none;
}
.nw-omp-empty-kicker{letter-spacing:.2em;}
.nw-omp-leafstats{
  border-color:var(--nw-hair-strong);
  background:linear-gradient(180deg, color-mix(in srgb, var(--nw-surface-1) 92%, transparent), color-mix(in srgb, var(--nw-fg) 2%, transparent));
  box-shadow:var(--nw-lit-edge);
}
.nw-omp-leafstat strong{font-variant-numeric:tabular-nums;}
.nw-omp-leafbar{background:color-mix(in srgb, var(--nw-fg) 8%, transparent);}
.nw-omp-leafbar i{background:linear-gradient(90deg, color-mix(in srgb, var(--nw-accent) 78%, var(--nw-surface-1)), var(--nw-accent));}
.nw-omp-stage-empty:not([data-leaf="1"]) .nw-omp-empty strong{letter-spacing:.04em;}

/* ---- 4. home: the colophon rule ------------------------------------------ */
.nw-welcome-inner::after{
  content:'';display:block;align-self:center;
  width:min(360px, 62%);height:13px;margin:2px 0 4px;
  background:
    radial-gradient(circle at 50% 50%, var(--nw-accent) 0 2.2px, transparent 2.9px) center / 100% 100% no-repeat,
    linear-gradient(90deg, transparent, var(--nw-hair) 18%, var(--nw-hair) 42%, transparent 42% 58%, var(--nw-hair) 58% 82%, transparent) center / 100% 1px no-repeat;
  opacity:.85;pointer-events:none;
}

/* ---- night: keep the pool, lose the glare -------------------------------- */
.nw-root[data-theme="night"] .nw-outline-page .nw-outline-stage{
  box-shadow:inset 0 1px 0 color-mix(in srgb, #fff 5%, transparent), inset 0 0 48px rgba(0,0,0,.38);
}
.nw-root[data-theme="night"] .nw-omp-stage-empty[data-leaf="1"] .nw-omp-empty{
  box-shadow:var(--nw-rise-3), var(--nw-lit-edge);
}
`);
})();
