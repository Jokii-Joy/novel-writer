;(() => {
  'use strict';

  // ===========================================================================
  // 98g-desk.js — R265 「灯下书案」: the outline page's second paint pass.
  //
  // 98f painted the desk; this pass tidies the two places the eye actually
  // stops on — the top bar (where am I, how far along is the book) and the
  // 「节点内容」 sheet on the right, which used to be one long column of
  // identical labels and inputs with a paragraph of developer notes.
  //
  //  1. Top bar. The kicker becomes a small accent pill with a lit dot, the
  //     title and breadcrumb become the loudest ink on the bar, and the
  //     numbers live in one quiet capsule of chips. Back / 人物 / close are
  //     round ghosts that warm up in accent on hover. A hairline of accent
  //     runs under the bar and fades at both ends.
  //  2. Stage. A softer dot grid on a slightly larger radius, with a lamp
  //     pool from above and a faint vignette at the edges. The toolbar is a
  //     floating capsule; the status legend has left it and now rests in the
  //     bottom-left corner as its own little colour key. The primary action
  //     is the one solid accent on the page (white/ink text via --nw-on-brand,
  //     so the night theme stays readable).
  //  3. The sheet. Every field is a titled block: label + counter above the
  //     control. The panel opens with a sticky letterhead (kicker, node name
  //     in the reading face, kind/state/word-count tags), the two enum
  //     choices are full-width pill segments, the binding state is its own
  //     tinted card (quiet when free, green when bound, red when orphaned),
  //     and the long how-to paragraph folds into a <details> help box.
  //
  // No markup is invented here and no geometry the outline layout measures
  // (card boxes, links, plane) is touched. New class names are all nw-omp-*
  // so verify-r241-outline's nw-outline-* node census is unaffected, and
  // every button text the tests click is rendered by 95-dialogs.js, not here.
  // ===========================================================================

  NW.CSS_PARTS.push(`

/* ================================================================ desk ==== */

@keyframes nw-omp-sheet-in{
  from{opacity:0;transform:translateX(14px);}
  to{opacity:1;transform:none;}
}

/* ---- 1. the top bar ------------------------------------------------------ */
.nw-omp{
  background:
    radial-gradient(90% 52% at 12% -12%, color-mix(in srgb, var(--nw-accent) 6%, transparent), transparent 62%),
    linear-gradient(180deg, color-mix(in srgb, var(--nw-bg) 90%, var(--nw-surface-1)) 0, var(--nw-bg) 240px);
}
.nw-omp-bar{
  position:relative;
  min-height:60px;
  padding:10px clamp(16px,3vw,30px);
  gap:12px;
  background:linear-gradient(180deg, color-mix(in srgb, var(--nw-surface-1) 98%, transparent) 0%, color-mix(in srgb, var(--nw-surface-1) 86%, var(--nw-bg)) 100%);
  border-bottom:1px solid var(--nw-hair);
  box-shadow:var(--nw-lit-edge), 0 16px 34px -30px color-mix(in srgb, var(--nw-fg) 42%, transparent);
  backdrop-filter:blur(14px) saturate(1.06);
}
.nw-omp-bar::after{
  content:'';position:absolute;left:0;right:0;bottom:-1px;height:1px;pointer-events:none;
  background:linear-gradient(90deg, transparent 2%, var(--nw-accent-line) 30%, var(--nw-accent-line) 70%, transparent 98%);
  opacity:.55;
}
.nw-omp-heading{gap:9px;align-items:center;}
.nw-omp-heading span{
  display:inline-flex;align-items:center;gap:7px;
  padding:3px 10px 3px 9px;border-radius:999px;
  border:1px solid var(--nw-accent-line);
  background:var(--nw-accent-wash);
  color:var(--nw-accent);
  font-size:10px;font-weight:650;line-height:1.5;letter-spacing:.22em;
}
.nw-omp-heading span::before{
  content:'';width:4px;height:4px;border-radius:50%;background:currentColor;
  box-shadow:0 0 0 2px color-mix(in srgb, var(--nw-accent) 22%, transparent);
}
.nw-omp-heading strong{font-size:19px;letter-spacing:.04em;color:var(--nw-ink);}
.nw-omp-heading em{
  max-width:26vw;padding:3px 10px;border-radius:999px;
  border:1px solid var(--nw-hair);background:color-mix(in srgb, var(--nw-fg) 4%, transparent);
  color:var(--nw-ink-quiet);font-size:11px;line-height:1.5;
  text-overflow:ellipsis;
}

.nw-omp-stats{
  gap:2px;padding:4px 5px;border-radius:999px;
  border:1px solid var(--nw-hair);background:color-mix(in srgb, var(--nw-fg) 3.2%, transparent);
  font-size:11px;line-height:1;
}
.nw-omp-stat{
  display:inline-flex;align-items:baseline;gap:3px;
  padding:4px 9px;border-radius:999px;color:var(--nw-ink-quiet);white-space:nowrap;
}
.nw-omp-stat b{color:var(--nw-ink);font-weight:650;}
.nw-omp-statsep{display:inline-block;width:1px;height:11px;border-radius:1px;background:var(--nw-hair-strong);}
.nw-omp-target{
  padding:4px 10px;border-radius:999px;
  border:1px solid var(--nw-accent-line);background:var(--nw-accent-wash);
  color:var(--nw-accent);font-weight:600;font-size:11px;
}

.nw-omp-scope{padding:3px;gap:2px;border-color:var(--nw-hair);background:color-mix(in srgb, var(--nw-fg) 5%, transparent);}
.nw-omp-scopebtn{height:26px;padding:0 13px;letter-spacing:.02em;}
.nw-omp-scopebtn[data-on="1"]{
  background:var(--nw-surface-1);color:var(--nw-ink);font-weight:650;
  box-shadow:var(--nw-rise-1), var(--nw-lit-edge);
}

.nw-omp-back,.nw-omp-chars{
  height:32px;border-radius:999px;
  border:1px solid var(--nw-hair);
  background:color-mix(in srgb, var(--nw-surface-1) 72%, transparent);
  color:var(--nw-ink-quiet);
}
.nw-omp-back{padding:0 12px 0 9px;gap:5px;}
.nw-omp-chars{padding:0 12px;gap:6px;}
.nw-omp-back:hover,.nw-omp-chars:hover{
  background:var(--nw-accent-wash);border-color:var(--nw-accent-line);color:var(--nw-accent);
}
.nw-omp-close{width:32px;height:32px;border-radius:999px;}
.nw-omp-close:hover{background:color-mix(in srgb, var(--nw-danger) 11%, transparent);color:var(--nw-danger);}
.nw-omp-back:focus-visible,.nw-omp-chars:focus-visible,.nw-omp-close:focus-visible,
.nw-omp-scopebtn:focus-visible,.nw-omp-inspector-close:focus-visible{outline:2px solid var(--nw-find-ring);outline-offset:1px;}

/* ---- 2. the stage and its desk furniture --------------------------------- */
.nw-omp-body{padding:16px clamp(14px,2vw,24px) 18px;}
.nw-outline-page .nw-outline-stage{
  border-radius:22px;border-color:var(--nw-hair);
  background-image:
    radial-gradient(76% 56% at 50% -6%, color-mix(in srgb, var(--nw-accent) 7.5%, transparent), transparent 70%),
    radial-gradient(120% 96% at 50% 46%, transparent 58%, color-mix(in srgb, var(--nw-fg) 5%, transparent) 100%),
    radial-gradient(circle, color-mix(in srgb, var(--nw-fg) 9%, transparent) 0 0.7px, transparent 0.8px);
  background-size:auto, auto, 20px 20px;
  background-position:0 0, 0 0, -1px -1px;
  box-shadow:inset 0 1px 0 color-mix(in srgb, #fff 42%, transparent),
    inset 0 0 0 1px color-mix(in srgb, var(--nw-hair) 26%, transparent),
    inset 0 36px 60px -50px color-mix(in srgb, var(--nw-fg) 24%, transparent);
}

.nw-omp .nw-emptycard{
  align-items:center;text-align:center;gap:8px;max-width:400px;
  padding:26px 30px 24px;border:1px dashed var(--nw-hair-strong);border-radius:20px;
  background:linear-gradient(180deg, color-mix(in srgb, var(--nw-surface-1) 82%, transparent), color-mix(in srgb, var(--nw-surface-1) 58%, transparent));
  box-shadow:var(--nw-rise-2), var(--nw-lit-edge);
  backdrop-filter:blur(6px);
}
.nw-omp .nw-emptycard strong{letter-spacing:.04em;color:var(--nw-ink);}
.nw-omp .nw-emptycard p{max-width:300px;color:var(--nw-ink-quiet);}

.nw-omp .nw-outline-tools{
  top:16px;gap:4px;padding:6px 8px;border-radius:999px;
  border-color:var(--nw-hair);
  background:color-mix(in srgb, var(--nw-surface-1) 86%, transparent);
  backdrop-filter:blur(16px) saturate(1.12);
  box-shadow:var(--nw-rise-2), var(--nw-lit-edge);
}
.nw-omp .nw-outline-tools .nw-btn{
  height:30px;min-width:30px;padding:0 9px;border-radius:999px;border-color:transparent;
  background:transparent;color:var(--nw-ink-quiet);font-size:11.5px;line-height:1;
}
.nw-omp .nw-outline-tools .nw-btn:hover:not(:disabled){
  background:color-mix(in srgb, var(--nw-fg) 6.5%, transparent);border-color:transparent;color:var(--nw-ink);
}
.nw-omp .nw-outline-tools .nw-btn.nw-omp-primary[data-kind="primary"]{
  gap:5px;padding:0 14px 0 11px;height:32px;
  border-color:transparent;
  background:linear-gradient(180deg, color-mix(in srgb, var(--nw-accent) 90%, #fff) 0%, var(--nw-accent) 100%);
  color:var(--nw-on-brand, #fff);font-weight:650;font-size:12px;letter-spacing:.02em;
  box-shadow:var(--nw-lit-edge), 0 1px 2px color-mix(in srgb, var(--nw-accent) 30%, transparent),
    0 8px 18px -10px color-mix(in srgb, var(--nw-accent) 70%, transparent);
}
.nw-omp .nw-outline-tools .nw-btn.nw-omp-primary[data-kind="primary"]:hover:not(:disabled){
  background:linear-gradient(180deg, color-mix(in srgb, var(--nw-accent) 84%, #fff) 0%, color-mix(in srgb, var(--nw-accent) 92%, #000) 100%);
  border-color:transparent;filter:none;
  box-shadow:var(--nw-lit-edge), 0 10px 22px -10px color-mix(in srgb, var(--nw-accent) 72%, transparent);
}
.nw-omp .nw-outline-tools .nw-btn.nw-omp-primary[data-kind="primary"]:active:not(:disabled){box-shadow:var(--nw-lit-edge);}
.nw-omp .nw-outline-tools .nw-btn.nw-omp-primary[data-kind="primary"]:disabled{opacity:.5;}
.nw-omp-primary svg{display:block;flex:0 0 auto;}
.nw-outline-toolsep{width:1px;height:16px;border-radius:1px;background:var(--nw-hair-strong);margin:0 3px;}
.nw-outline-zoom{min-width:38px;font-size:11px;color:var(--nw-ink-quiet);letter-spacing:.02em;}
.nw-omp .nw-outline-search{
  width:160px;height:30px;padding:0 12px;border-radius:999px;font-size:12px;
  border-color:transparent;background:color-mix(in srgb, var(--nw-fg) 4.5%, transparent);
  color:var(--nw-ink);box-shadow:none;
}
.nw-omp .nw-outline-search:hover{border-color:var(--nw-hair);}
.nw-omp .nw-outline-search:focus{background:var(--nw-surface-1);border-color:var(--nw-accent-line);box-shadow:var(--nw-ring-soft);}
.nw-outline-searchhit{font-size:10.5px;color:var(--nw-ink-quiet);}

/* The legend rests in the bottom-left corner as its own key. (No display
   property here on purpose: the 820px container query in 46-outline-css turns
   the legend/search off for narrow pages, and this sheet must not undo that.) */
.nw-omp .nw-outline-legend{
  position:absolute;left:18px;bottom:18px;z-index:3;
  align-items:center;gap:2px;height:34px;padding:0 6px 0 4px;
  border:1px solid var(--nw-hair);border-radius:999px;
  background:color-mix(in srgb, var(--nw-surface-1) 86%, transparent);
  backdrop-filter:blur(14px);
  box-shadow:var(--nw-rise-1), var(--nw-lit-edge);
}
.nw-outline-legendcap{font-size:9.5px;letter-spacing:.18em;color:var(--nw-ink-faint);padding:0 6px 0 7px;font-weight:650;}
.nw-omp .nw-outline-legenditem{
  height:26px;padding:0 9px;border-radius:999px;gap:5px;font-size:10.5px;color:var(--nw-ink-quiet);
}
.nw-omp .nw-outline-legenditem:hover{background:color-mix(in srgb, var(--nw-fg) 5%, transparent);color:var(--nw-ink);}
.nw-omp .nw-outline-legenditem[data-on="1"]{background:var(--nw-surface-1);color:var(--nw-ink);box-shadow:var(--nw-rise-1), var(--nw-lit-edge);}

.nw-omp .nw-outline-unboundbtn{height:30px;padding:0 11px;border-radius:999px;border-color:var(--nw-hair);font-size:11px;}
.nw-omp .nw-outline-unboundbtn:hover,.nw-omp .nw-outline-unboundbtn[data-open="1"]{
  border-color:var(--nw-accent-line);background:var(--nw-accent-wash);color:var(--nw-accent);
}
.nw-omp .nw-outline-unboundpop{border-radius:16px;border-color:var(--nw-hair-strong);box-shadow:var(--nw-rise-3), var(--nw-lit-edge);}
.nw-omp .nw-outline-unboundrow{border-radius:9px;}

/* Cards keep their measured 48px box; only the ink inside gets a little more
   hierarchy. */
.nw-omp .nw-outline-current{height:16px;padding:0 6px;border-radius:999px;font-weight:650;letter-spacing:.04em;}
.nw-omp .nw-outline-node[data-current="1"]{box-shadow:0 0 0 1px color-mix(in srgb, var(--nw-accent) 22%, transparent), 0 10px 24px -14px color-mix(in srgb, var(--nw-accent) 38%, transparent), var(--nw-lit-edge);}

/* ---- 3. the 「节点内容」 sheet --------------------------------------------- */
.nw-omp-inspector{
  flex:0 0 348px;width:348px;
  padding:0;
  border:1px solid var(--nw-hair-strong);
  border-radius:20px;
  background:
    radial-gradient(130% 44% at 100% 0%, color-mix(in srgb, var(--nw-accent) 10%, transparent), transparent 72%),
    linear-gradient(180deg, var(--nw-surface-1) 0%, color-mix(in srgb, var(--nw-surface-1) 94%, var(--nw-bg)) 100%);
  box-shadow:var(--nw-rise-2), var(--nw-lit-edge);
  animation:nw-omp-sheet-in var(--nw-t-slow) var(--nw-e-out);
  scrollbar-gutter:stable;
}
.nw-omp-inspector .nw-omp-inspector-head{
  position:sticky;top:0;z-index:2;
  align-items:flex-start;gap:8px;margin:0;padding:16px 16px 14px 20px;
  border-bottom:1px solid var(--nw-hair);
  background:color-mix(in srgb, var(--nw-surface-1) 90%, transparent);
  backdrop-filter:blur(12px) saturate(1.06);
}
.nw-omp-insp-headtext{display:flex;flex-direction:column;gap:3px;min-width:0;flex:1 1 auto;}
.nw-omp-insp-kicker{display:inline-flex;align-items:center;gap:7px;font-size:10px;font-weight:650;letter-spacing:.24em;line-height:1.5;color:var(--nw-accent);}
.nw-omp-insp-kicker::before{content:'';width:12px;height:1px;background:currentColor;opacity:.75;}
.nw-omp-inspector .nw-omp-insp-name{
  font-family:var(--nw-reading-font);font-size:19px;font-weight:600;line-height:1.32;letter-spacing:.02em;
  color:var(--nw-ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;
}
.nw-omp-insp-tags{display:flex;flex-wrap:wrap;align-items:center;gap:5px;margin-top:5px;}
.nw-omp-tag{
  display:inline-flex;align-items:center;height:20px;padding:0 8px;border-radius:999px;
  border:1px solid var(--nw-hair);background:color-mix(in srgb, var(--nw-fg) 4%, transparent);
  color:var(--nw-ink-quiet);font-size:10.5px;line-height:1;letter-spacing:.02em;white-space:nowrap;
}
.nw-omp-tag[data-kind="volume"]{background:var(--nw-accent-wash);border-color:var(--nw-accent-line);color:var(--nw-accent);font-weight:650;}
.nw-omp-tag[data-state="done"]{background:color-mix(in srgb, var(--nw-ok) 9%, transparent);border-color:color-mix(in srgb, var(--nw-ok) 34%, transparent);color:var(--nw-ok);}
.nw-omp-tag[data-state="writing"]{background:var(--nw-accent-wash);border-color:var(--nw-accent-line);color:var(--nw-accent);}
.nw-omp-tag-words{font-variant-numeric:tabular-nums;color:var(--nw-ink-quiet);}
.nw-omp-inspector .nw-omp-inspector-close{
  flex:0 0 auto;width:28px;height:28px;margin:-2px -2px 0 0;border-radius:999px;border-color:transparent;
  color:var(--nw-ink-faint);
  transition:background var(--nw-t-fast) var(--nw-e-out), color var(--nw-t-fast) var(--nw-e-out), border-color var(--nw-t-fast) var(--nw-e-out);
}
.nw-omp-inspector .nw-omp-inspector-close:hover{background:color-mix(in srgb, var(--nw-fg) 7%, transparent);border-color:var(--nw-hair);color:var(--nw-ink);}

.nw-omp-inspector .nw-outline-detail{
  padding:16px 18px 20px;gap:16px;border-left:0;overflow:visible;flex:1 1 auto;min-height:0;
}
.nw-omp-field{display:flex;flex-direction:column;gap:7px;min-width:0;}
.nw-omp-field-head{display:flex;align-items:baseline;justify-content:space-between;gap:8px;}
.nw-omp-field-label{font-size:10.5px;font-weight:650;letter-spacing:.18em;line-height:1.5;color:var(--nw-ink-faint);}
.nw-omp-field-count{font-size:10.5px;line-height:1.5;color:var(--nw-ink-faint);font-variant-numeric:tabular-nums;letter-spacing:.02em;white-space:nowrap;}
.nw-omp-field-title .nw-omp-field-label{color:var(--nw-accent);}

.nw-omp-inspector .nw-input{
  height:40px;min-height:40px;padding:0 12px;border-radius:11px;
  border-color:var(--nw-hair);background:color-mix(in srgb, var(--nw-surface-1) 64%, var(--nw-bg));
  font-size:13px;color:var(--nw-ink);
}
.nw-omp-inspector .nw-omp-field-title .nw-input{
  height:44px;min-height:44px;font-family:var(--nw-reading-font);font-size:16px;font-weight:600;letter-spacing:.02em;
}
.nw-omp-inspector .nw-input:hover{border-color:var(--nw-hair-strong);}
.nw-omp-inspector .nw-input:focus{border-color:var(--nw-accent-line);box-shadow:var(--nw-ring-soft);background:var(--nw-surface-1);}
.nw-omp-inspector .nw-textarea{
  min-height:132px;height:auto;padding:12px 13px;border-radius:12px;resize:vertical;
  border-color:var(--nw-hair);background:color-mix(in srgb, var(--nw-surface-1) 64%, var(--nw-bg));
  font-family:var(--nw-reading-font);font-size:13.5px;line-height:1.9;color:var(--nw-ink);
}
.nw-omp-inspector .nw-textarea:hover{border-color:var(--nw-hair-strong);}
.nw-omp-inspector .nw-textarea:focus{border-color:var(--nw-accent-line);box-shadow:var(--nw-ring-soft);background:var(--nw-surface-1);}
.nw-omp-inspector .nw-input::placeholder,.nw-omp-inspector .nw-textarea::placeholder{color:var(--nw-ink-faint);}

.nw-omp-inspector .nw-seg{
  display:flex;flex-wrap:nowrap;width:100%;box-sizing:border-box;gap:2px;padding:3px;
  border:1px solid var(--nw-hair);border-radius:12px;background:color-mix(in srgb, var(--nw-fg) 4.5%, transparent);
}
.nw-omp-inspector .nw-seg > .nw-btn{
  flex:1 1 0;min-width:0;height:30px;padding:0 6px;border:0;border-radius:9px;
  background:transparent;box-shadow:none;color:var(--nw-ink-quiet);font-size:12px;font-weight:500;transform:none;
}
.nw-omp-inspector .nw-seg > .nw-btn:hover:not(:disabled){
  background:color-mix(in srgb, var(--nw-fg) 5%, transparent);color:var(--nw-ink);
  box-shadow:none;transform:none;border-color:transparent;
}
.nw-omp-inspector .nw-seg > .nw-btn[data-active="1"],.nw-omp-inspector .nw-seg > .nw-btn[data-kind="primary"]{
  background:var(--nw-surface-1);color:var(--nw-ink);font-weight:650;border-color:transparent;
  box-shadow:var(--nw-rise-1), var(--nw-lit-edge);
}

.nw-omp-inspector .nw-outline-bind{
  position:relative;display:flex;flex-direction:column;gap:9px;padding:13px 14px 14px;
  border:1px solid var(--nw-hair);border-radius:14px;
  background:linear-gradient(180deg, color-mix(in srgb, var(--nw-fg) 2.6%, transparent), transparent 72%), color-mix(in srgb, var(--nw-surface-1) 78%, var(--nw-bg));
}
.nw-omp-inspector .nw-outline-bind[data-state="bound"]{
  border-color:color-mix(in srgb, var(--nw-ok) 30%, var(--nw-hair));
  background:linear-gradient(180deg, color-mix(in srgb, var(--nw-ok) 6%, transparent), transparent 72%), color-mix(in srgb, var(--nw-surface-1) 78%, var(--nw-bg));
}
.nw-omp-inspector .nw-outline-bind[data-state="orphan"]{
  border-color:color-mix(in srgb, var(--nw-danger) 32%, var(--nw-hair));
  background:linear-gradient(180deg, color-mix(in srgb, var(--nw-danger) 6%, transparent), transparent 72%), color-mix(in srgb, var(--nw-surface-1) 78%, var(--nw-bg));
}
.nw-omp-bindhead{display:flex;align-items:center;justify-content:space-between;gap:8px;}
.nw-omp-bindchip{
  display:inline-flex;align-items:center;height:19px;padding:0 8px;border-radius:999px;
  border:1px solid var(--nw-hair);background:color-mix(in srgb, var(--nw-fg) 3.5%, transparent);
  color:var(--nw-ink-faint);font-size:10px;font-weight:650;line-height:1;letter-spacing:.04em;white-space:nowrap;
}
.nw-omp-bindchip[data-state="bound"]{color:var(--nw-ok);border-color:color-mix(in srgb, var(--nw-ok) 32%, transparent);background:color-mix(in srgb, var(--nw-ok) 9%, transparent);}
.nw-omp-bindchip[data-state="orphan"]{color:var(--nw-danger);border-color:color-mix(in srgb, var(--nw-danger) 34%, transparent);background:color-mix(in srgb, var(--nw-danger) 8%, transparent);}
.nw-omp-inspector .nw-outline-bindstate{font-size:12px;line-height:1.75;color:var(--nw-ink-quiet);word-break:break-word;}
.nw-omp-inspector .nw-outline-bindstate[data-state="bound"]{color:var(--nw-ink);}
.nw-omp-inspector .nw-outline-bindstate[data-state="orphan"]{color:var(--nw-danger);font-weight:500;}
.nw-omp-inspector .nw-outline-bindstate[data-state="note"]{color:var(--nw-ink-quiet);font-size:12px;}
.nw-omp-inspector .nw-outline-bindacts{display:flex;flex-wrap:wrap;gap:6px;}
.nw-omp-inspector .nw-outline-bindacts .nw-btn{
  height:28px;padding:0 11px;border-radius:999px;font-size:11.5px;
  border-color:var(--nw-hair);background:color-mix(in srgb, var(--nw-surface-1) 72%, transparent);color:var(--nw-ink-quiet);
}
.nw-omp-inspector .nw-outline-bindacts .nw-btn:hover:not(:disabled){border-color:var(--nw-accent-line);background:var(--nw-accent-wash);color:var(--nw-accent);}
.nw-omp-inspector .nw-outline-pick{display:flex;align-items:center;gap:6px;}
.nw-omp-inspector .nw-outline-pick .nw-select{height:32px;min-height:32px;border-radius:10px;font-size:12px;}
.nw-omp-inspector .nw-outline-pick .nw-btn{height:32px;border-radius:999px;font-size:11.5px;}

.nw-omp-inspector .nw-omp-helpbox{border-top:1px dashed var(--nw-hair-strong);padding-top:12px;}
.nw-omp-inspector .nw-omp-helpbox summary{
  cursor:pointer;list-style:none;display:inline-flex;align-items:center;gap:7px;
  font-size:11px;font-weight:600;letter-spacing:.14em;color:var(--nw-ink-faint);
  transition:color var(--nw-t-fast) var(--nw-e-out);
}
.nw-omp-inspector .nw-omp-helpbox summary::-webkit-details-marker{display:none;}
.nw-omp-inspector .nw-omp-helpbox summary::before{
  content:'+';display:inline-flex;width:14px;height:14px;align-items:center;justify-content:center;
  border:1px solid var(--nw-hair-strong);border-radius:50%;font-size:10px;line-height:1;letter-spacing:0;
}
.nw-omp-inspector .nw-omp-helpbox[open] summary::before{content:'−';}
.nw-omp-inspector .nw-omp-helpbox summary:hover{color:var(--nw-accent);}
.nw-omp-inspector .nw-omp-helpbox summary:focus-visible{outline:2px solid var(--nw-find-ring);outline-offset:2px;border-radius:4px;}
.nw-omp-inspector .nw-omp-helpbox .nw-outline-footnote{margin:8px 0 0;font-size:11px;line-height:1.8;color:var(--nw-ink-quiet);}

.nw-omp-inspector .nw-outline-detail-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;min-height:180px;padding:24px 16px;text-align:center;}

/* ---- 4. night: keep the sheet deep, let only the accent glow ------------- */
.nw-root[data-theme="night"] .nw-omp-bar{
  background:linear-gradient(180deg, color-mix(in srgb, var(--nw-surface-1) 96%, transparent) 0%, color-mix(in srgb, var(--nw-surface-1) 84%, var(--nw-bg)) 100%);
  box-shadow:var(--nw-lit-edge), 0 16px 34px -28px rgba(0,0,0,.6);
}
.nw-root[data-theme="night"] .nw-omp-inspector{
  background:
    radial-gradient(130% 44% at 100% 0%, color-mix(in srgb, var(--nw-accent) 13%, transparent), transparent 72%),
    linear-gradient(180deg, var(--nw-surface-1) 0%, color-mix(in srgb, var(--nw-surface-1) 92%, var(--nw-bg)) 100%);
  box-shadow:var(--nw-rise-2), var(--nw-lit-edge), 0 30px 60px -40px rgba(0,0,0,.7);
}
.nw-root[data-theme="night"] .nw-omp-inspector .nw-omp-inspector-head{
  background:color-mix(in srgb, var(--nw-surface-1) 88%, transparent);
}
.nw-root[data-theme="night"] .nw-outline-page .nw-outline-stage{
  box-shadow:inset 0 1px 0 color-mix(in srgb, #fff 5%, transparent), inset 0 0 48px rgba(0,0,0,.4);
}
.nw-root[data-theme="night"] .nw-omp .nw-outline-tools,
.nw-root[data-theme="night"] .nw-omp .nw-outline-legend{
  background:color-mix(in srgb, var(--nw-surface-1) 84%, transparent);
  box-shadow:var(--nw-rise-2), var(--nw-lit-edge), 0 16px 30px -18px rgba(0,0,0,.7);
}
.nw-root[data-theme="night"] .nw-omp-inspector .nw-input,
.nw-root[data-theme="night"] .nw-omp-inspector .nw-textarea{
  background:color-mix(in srgb, var(--nw-bg) 52%, var(--nw-surface-1));
  border-color:var(--nw-hair-strong);
}

/* ---- 5. narrow pages: the sheet falls under the canvas ------------------- */
@container nw (max-width: 820px){
  .nw-omp-inspector{flex:0 0 auto;width:auto;height:auto;max-height:44%;}
  .nw-omp .nw-outline-legend{left:12px;bottom:12px;}
  .nw-omp-body{padding:12px 12px 14px;}
  .nw-omp .nw-outline-tools{top:12px;}
}

`);
})();
