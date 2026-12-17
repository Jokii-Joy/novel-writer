;(() => {
  'use strict';

  // ===========================================================================
  // 98e-corners.js — R259 「页角双签」: the two corner clusters of the writing
  // surface, drawn as one matched pair.
  //
  // What was off:
  //   · Left (.nw-surface-acts) was a square paper block on the grey desk —
  //     a fragment of some other screen. Worse, its R248/R252 note had closed
  //     the CSS comment early, so the browser dropped `padding`, `border` and
  //     `box-shadow` from the base rule and pressed the glyphs flush against
  //     the hairline. The comment in 60-editor.js is repaired in the same
  //     change; the padding is re-declared on the capsule below.
  //   · Right (.nw-folio) was two unrelated pills: an outlined accent button
  //     and a floating white counter, with different heights, radii, shadows
  //     and type sizes. It read as "two controls", not as one folio tab.
  //   · The two corners started at 10px and 14px and were 34px and 27px tall,
  //     so the top edge of the page never lined up.
  //
  // What this pass does — CSS only, no markup, no class names changed:
  //   1. One material: a 32px slip of the page's own paper, hairline edge,
  //      pill corners (the newspaper theme's 2px radius still applies through
  //      --nw-r-pill), one soft shadow. Both sit 12px from the top and 14px
  //      from their sides — a mirrored pair.
  //   2. Left is one capsule of round wells. Hover/focus gives the well an
  //      accent wash and accent glyph; press settles by 6%. The 大纲 label is
  //      set in the UI face with a little tracking so it sits optically centred
  //      beside the 16px glyphs.
  //   3. Right is ONE folio slip: [✓ 完稿 | 0 稿]. A hairline separates the
  //      action from the counter and each half gets its own wash on hover.
  //      The capture text is the brand pulled 18% toward the ink so 11px type
  //      keeps AA contrast on cream paper (raw --nw-brand measured ~4.3:1).
  //   4. Quiet states: a zero count drops to ink-quiet; has-final keeps the
  //      accent wash on the counter half and tints the capsule's edge.
  //   5. Transitions are switched off under prefers-reduced-motion by
  //      96-motion.js. The 6% press stays: it is feedback, not travel.
  // ===========================================================================

  NW.CSS_PARTS.push(`
/* ============================================================= corners ==== */
.nw-surface-acts,
.nw-folio{
  box-sizing:border-box;height:32px;padding:2px;
  border:1px solid var(--nw-line);border-radius:var(--nw-r-pill);
  background:linear-gradient(180deg, color-mix(in srgb, #fff 6%, var(--nw-panel)), var(--nw-panel) 70%);
  box-shadow:var(--nw-shadow-1), var(--nw-lit-edge);
  backdrop-filter:none;
}
.nw-surface-acts{
  top:12px;left:14px;gap:2px;
}
.nw-folio{
  top:12px;right:14px;gap:0;align-items:stretch;
}

/* ---- left: the navigation slip ------------------------------------------- */
.nw-surface-acts .nw-homebtn,
.nw-surface-acts .nw-actbtn{
  width:26px;height:26px;padding:0;
  border:0;border-radius:calc(var(--nw-r-pill) - 2px);
  background:transparent;color:var(--nw-ink-quiet);opacity:1;
  transition:background var(--nw-t-fast) var(--nw-e-out),
    color var(--nw-t-fast) var(--nw-e-out),
    transform var(--nw-t-fast) var(--nw-e-out);
}
.nw-surface-acts .nw-homebtn.has-lbl{width:auto;gap:5px;padding:0 10px 0 8px;}
.nw-surface-acts .nw-act-lbl{
  font-family:var(--nw-ui-font, inherit);
  font-size:var(--nw-fs-2xs);font-weight:500;line-height:1;letter-spacing:.06em;
}
.nw-surface-acts .nw-acts-div{
  width:1px;height:14px;margin:0 2px;align-self:center;
  background:var(--nw-hair);
}
.nw-surface-acts .nw-homebtn:hover,
.nw-surface-acts .nw-actbtn:hover{
  background:var(--nw-accent-wash);color:var(--nw-accent);opacity:1;
}
.nw-surface-acts .nw-homebtn:active,
.nw-surface-acts .nw-actbtn:active{
  background:var(--nw-accent-wash-2);transform:scale(.94);
}
.nw-surface-acts .nw-homebtn:focus-visible,
.nw-surface-acts .nw-actbtn:focus-visible{
  outline:2px solid var(--nw-find-ring);outline-offset:-2px;opacity:1;
}
/* Below 1080px the word 大纲 folds away (60-editor.js). This file's open-state
   rule for .has-lbl is more specific than that fold, so restate it here. */
@container nws (max-width:1080px){
  .nw-surface-acts .nw-homebtn.has-lbl{width:26px;gap:0;padding:0;}
}

/* ---- right: the folio slip ----------------------------------------------- */
.nw-folio{
  --nw-folio-ink:color-mix(in srgb, var(--nw-brand) 82%, var(--nw-fg));
}
.nw-folio .nw-folio-capture,
.nw-folio .nw-folio-open{
  box-sizing:border-box;height:26px;min-width:0;margin:0;
  display:inline-flex;align-items:center;justify-content:center;gap:4px;
  border:0;border-radius:calc(var(--nw-r-pill) - 2px);
  background:transparent;box-shadow:none;
  font:inherit;font-size:var(--nw-fs-2xs);line-height:1;white-space:nowrap;
  cursor:pointer;
  transition:background var(--nw-t-fast) var(--nw-e-out),
    color var(--nw-t-fast) var(--nw-e-out);
}
.nw-folio .nw-folio-capture{
  max-width:none;overflow:visible;padding:0 10px 0 9px;
  color:var(--nw-folio-ink);font-weight:500;
}
.nw-folio .nw-folio-capture > svg{flex:0 0 auto;}
.nw-folio .nw-folio-open{
  padding:0 10px 0 11px;
  border-left:1px solid var(--nw-hair);
  border-radius:0 calc(var(--nw-r-pill) - 2px) calc(var(--nw-r-pill) - 2px) 0;
  color:var(--nw-ink-quiet);
}
/* The ancestor's hover/focus-within tint used to wash the capture half whenever
   the counter was hovered or focused. Inside one capsule each half answers for
   itself, so neutralise that inheritance first. */
.nw-folio:hover .nw-folio-capture,
.nw-folio:focus-within .nw-folio-capture{
  border-color:transparent;background:transparent;
}
.nw-folio .nw-folio-capture:hover:not(:disabled){background:var(--nw-accent-wash);color:var(--nw-accent);}
.nw-folio .nw-folio-open:hover{background:color-mix(in srgb, var(--nw-fg) 5%, transparent);color:var(--nw-fg);}
.nw-folio .nw-folio-capture:active:not(:disabled){background:var(--nw-accent-wash-2);}
.nw-folio .nw-folio-open:active{background:color-mix(in srgb, var(--nw-fg) 8%, transparent);}
.nw-folio .nw-folio-capture:focus-visible,
.nw-folio .nw-folio-open:focus-visible{
  outline:2px solid var(--nw-find-ring);outline-offset:-2px;
}
.nw-folio .nw-folio-capture:disabled{opacity:.42;background:transparent;cursor:default;}
.nw-folio .nw-folio-count{gap:3px;}
.nw-folio .nw-folio-open strong{color:var(--nw-fg);font-weight:600;font-variant-numeric:tabular-nums;}
.nw-folio .nw-folio-count.is-zero strong{color:var(--nw-ink-quiet);}
.nw-folio .nw-folio-k{letter-spacing:.04em;opacity:.75;}
.nw-folio.has-final{border-color:color-mix(in srgb, var(--nw-brand) 26%, var(--nw-line));}
.nw-folio.has-final .nw-folio-open{
  border-left-color:var(--nw-hair);
  border-radius:0 calc(var(--nw-r-pill) - 2px) calc(var(--nw-r-pill) - 2px) 0;
  background:var(--nw-accent-wash);
  color:var(--nw-folio-ink);
}
.nw-folio.has-final .nw-folio-final strong{color:var(--nw-folio-ink);}
.nw-folio.has-final .nw-folio-open:hover,
.nw-folio.has-final .nw-folio-open:focus-visible{
  background:var(--nw-accent-wash-2);
  border-color:var(--nw-hair);
  color:var(--nw-accent);
}
`);
})();
