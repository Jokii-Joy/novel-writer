;(() => {
  'use strict';

  // ============================================================================
  // 精神空间 · 正文编辑器  (NW.Editor)
  //
  // DOM layering (all inside one scrolling column, page is centred):
  //
  //   .nw-surface[data-theme]                 reading palette + CSS vars
  //     .nw-scroll                            the ONLY vertical scroller
  //       .nw-page (max width = --nw-width)   padding top/bottom = 留白
  //         .nw-stack (position:relative)
  //           .nw-hl        z-index:var(--nw-z-base)  typography mirror, color:transparent,
  //                                     draws <mark> highlights (pointer-events:none)
  //           .nw-caret     z-index:var(--nw-z-base)  visibility:hidden measuring mirror used to
  //                                     locate the caret's *visual* line
  //           textarea      z-index:var(--nw-z-base)  transparent, uncontrolled, grown to the
  //                                     full content height (so it never scrolls
  //                                     internally and both mirrors stay aligned)
  //     .nw-findbar (absolute)                find & replace overlay
  //
  // Why the textarea is grown instead of scrolling: the typewriter target is
  // computed as
  //     scrollTop = textarea.offsetTop(in scroller)
  //               + caretLineTop(measured by the mirror)
  //               + lineHeight / 2 - viewportHeight / 2
  // which is exact only when the textarea's text starts at its own top edge and
  // the outer column is what moves. `lineHeight * newlineCount` is never used:
  // automatic wrapping makes that wrong.
  // ============================================================================

  const DEFAULT_FONT = '"Noto Serif SC","Source Han Serif SC","Songti SC","SimSun",serif';
  /** Dock clearance rule (CONTRACT-R3 section 7): blank right of the text. */
  const DOCK_CLEAR_PX = 88;
  const TYPEWRITER_RESUME_MS = 800; // manual scroll keeps typewriter off this long
  // R68/R70: whether the last caret movement came from the horizontal arrows.
  // While it is set the typewriter drops to 'nearest' and the lit band stops
  // pulling the viewport, so arrowing along a line — or over a line break —
  // never slides the page. Typing or clicking clears it and the full centred
  // typewriter comes back. A time window was tried first and was wrong: one
  // slow press every half second re-centred the page every time, which is
  // exactly the wobble this flag is here to remove.
  // How long after the last keystroke a peer's edit may still take the caret
  // with it. Long enough to cover a pause for thought in the middle of a
  // sentence, short enough that someone watching the screen (typing on the
  // phone instead) gets taken to the change instead of being left behind.
  const PEER_FOLLOW_IDLE_MS = 3000;
  const MEASURE_MS = 60; // caret measurement / autosize throttle
// R99: pushing the selection to the App re-renders the whole tree (status bar,
// shelf). Typing used to do that on every keystroke; 120ms is invisible to the
// writer but cuts the renders by an order of magnitude.
const SEL_EMIT_MS = 120;
  const TAB_TEXT = '\u3000\u3000'; // two full-width spaces
  const MAX_MATCHES = 5000;
  // R47: the annotation kinds the editor knows how to draw. Each one becomes a
  // `nw-mark-<kind>` class on the mirror `<mark>`, so the look of a mark lives
  // in CSS next to the highlight mirror rather than in this function.
  // R48 dropped 待改: a mark that is neither "this line is good" nor "this line
  // goes" is a note, and the note kind already carries a paragraph of text.
  const MARK_CLASS = { underline: 1, strike: 1, comment: 1 };
  // Reading palettes owned by the editor. The five ids are shared with the
  // shell (client/src/98-shell-theme.js) and with settings.theme. R19 dropped
  // harness / ink / card / guofeng — see the palette comment further down.
  const THEMES = { claude: 1, eye: 1, night: 1, newspaper: 1, magazine: 1 };
  // Values written by older settings rows keep working: the shell migrates
  // them in 90-app, but the editor has to tolerate a stale settings object too
  // (a document opened from an older backup, a settings write that raced).
  // Every retired id lands on its closest surviving neighbour so an old row
  // never falls through to an unstyled surface.
  const THEME_ALIAS = {
    light: 'claude',
    paper: 'claude',
    harness: 'claude',
    card: 'claude',
    dark: 'night',
    parchment: 'night',
    ink: 'night',
    guofeng: 'newspaper',
    eye: 'eye',
  };

  // ---------------------------------------------------------------- helpers --
  function nowMs() {
    return typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
  }

  function numOf(value, fallback) {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  }

  function clampNum(value, lo, hi) {
    return Math.min(hi, Math.max(lo, value));
  }

  /**
   * R203: the gap between a margin sign and the card that sign opens.
   *
   * Six pixels is what makes the card read as "attached to" the sign rather
   * than floating somewhere near it: wide enough to keep the two borders
   * apart, narrow enough that the eye joins them.
   */
  const MARK_CARD_GAP = 6;
  /**
   * R204: how long a card survives the pointer leaving its sign.
   *
   * The card sits MARK_CARD_GAP to the left of the sign, so moving from sign to
   * card *always* crosses a strip that belongs to neither of them; closing on
   * `pointerleave` without a grace period would make the buttons unreachable.
   * 150ms is long enough to cross 6px at any sane mouse speed and short enough
   * that a pointer leaving for good still feels like it collapsed at once.
   */
  const MARK_HOVER_GRACE = 150;

  /**
   * R209: how many accepted verdicts remember their before-image.
   *
   * Undo is per step, so the newest few are the only ones a Ctrl+Z can walk
   * back to. Four is more than anyone presses in a row, and each entry is just
   * one string reference — the chapter text itself is already live.
   */
  const ACCEPTED_UNDO_MAX = 4;

  /**
   * Titles the editor must not print above the text.
   *
   * Mirrors `isPlaceholderTitle()` in `lib/routes.js`: chapters created with
   * the toolbar are all called "新章节", so a short story written in one of
   * them would otherwise open with a machine-generated heading. A real title
   * ("第一章 起" / "雪夜") still shows.
   */
  const PLACEHOLDER_TITLES = {
    '新章节': true,
    '未命名': true,
    '未命名章节': true,
    '正文': true,
    '无题': true,
    '内容': true,
  };
  const PLACEHOLDER_RE = /^(?:新章节|未命名章节?)\s*\d*$|^第\s*[0-9０-９零〇一二三四五六七八九十百千万亿兆两壹贰叁肆伍陆柒捌玖拾佰仟萬億]+\s*[章节回卷幕]$/;

  function isPlaceholderTitle(title) {
    const text = String(title == null ? '' : title).trim();
    if (!text) return true;
    if (PLACEHOLDER_TITLES[text]) return true;
    return PLACEHOLDER_RE.test(text);
  }

  /**
   * The single region that differs between two versions of the buffer.
   *
   * Returns the common head, the common tail, and the two middle lengths, so
   * callers can either shift a caret through the edit (`shiftOffsetForEdit`)
   * or scroll to it (`adoptExternalText`). Both need the same answer, and
   * computing it twice would mean two full scans of a 200k-character chapter.
   */
  function diffEnds(before, after) {
    const a = typeof before === 'string' ? before : '';
    const b = typeof after === 'string' ? after : '';
    const max = Math.min(a.length, b.length);
    let head = 0;
    while (head < max && a.charCodeAt(head) === b.charCodeAt(head)) head += 1;
    const tailMax = max - head;
    let tail = 0;
    while (
      tail < tailMax &&
      a.charCodeAt(a.length - 1 - tail) === b.charCodeAt(b.length - 1 - tail)
    ) {
      tail += 1;
    }
    return { head, tail, oldMid: a.length - head - tail, newMid: b.length - head - tail };
  }

  /**
   * Maps a buffer offset through a wholesale text replacement.
   *
   * When a peer rewrites the chapter we still have to put the caret somewhere.
   * Dropping it at the end — the obvious choice — sends the writer to the last
   * line of a chapter they were reading in the middle: the phone's edit looked
   * like it "jumped to the end". Keeping the raw offset is also wrong whenever
   * the edit landed above the caret, because the caret would then point at a
   * different character. Shifting it by the size of the replaced middle region
   * keeps it on the character the writer was sitting on.
   */
  function shiftOffsetForEdit(before, after, offset) {    const a = typeof before === 'string' ? before : '';
    const b = typeof after === 'string' ? after : '';
    const at = clampNum(Math.round(numOf(offset, 0)), 0, a.length);
    if (a === b) return clampNum(at, 0, b.length);
    const d = diffEnds(a, b);
    if (at <= d.head) return at;
    if (at >= d.head + d.oldMid) return clampNum(at + (d.newMid - d.oldMid), 0, b.length);
    return clampNum(d.head + d.newMid, 0, b.length);
  }

  function fontStackOf(value) {
    const raw = typeof value === 'string' ? value.trim() : '';
    if (!raw) return DEFAULT_FONT;
    // Already a font stack / quoted name: respect it verbatim.
    if (/[,"']/.test(raw)) return raw;
    return '"' + raw.replace(/"/g, '') + '","Songti SC","SimSun",serif';
  }

  function themeOf(value) {
    const key = String(value || '').toLowerCase();
    if (THEMES[key]) return key;
    const alias = THEME_ALIAS[key];
    return alias || 'claude';
  }

  function countWordsOf(text) {
    const value = typeof text === 'string' ? text : '';
    const f = NW.format;
    if (f && typeof f.wordCount === 'function') {
      try {
        const n = f.wordCount(value);
        if (Number.isFinite(n)) return n;
      } catch (err) {
        /* fall through to the cheap counter */
      }
    }
    return value.length;
  }

  function lineColOf(text, offset) {
    const value = typeof text === 'string' ? text : '';
    const at = clampNum(Math.round(numOf(offset, 0)), 0, value.length);
    const upto = value.slice(0, at);
    const lastBreak = upto.lastIndexOf('\n');
    let line = 1;
    for (let i = 0; i < upto.length; i += 1) {
      if (upto.charCodeAt(i) === 10) line += 1;
    }
    return { line, col: lastBreak < 0 ? at + 1 : at - lastBreak };
  }

  function collectMatches(text, query) {
    const out = [];
    if (!text || !query) return out;
    const hay = String(text).toLowerCase();
    const needle = String(query).toLowerCase();
    if (!needle) return out;
    let from = 0;
    while (out.length < MAX_MATCHES) {
      const at = hay.indexOf(needle, from);
      if (at < 0) break;
      out.push({ start: at, end: at + needle.length });
      from = at + needle.length;
    }
    return out;
  }

  function clearNode(el) {
    while (el && el.firstChild) el.removeChild(el.firstChild);
  }

  // R99: a synchronous copy of the unsaved buffer. IndexedDB writes started from
  // `beforeunload` are aborted when the page goes away, so the last <autoSaveMs>
  // of typing used to vanish on a tab close. localStorage is synchronous and
  // survives the unload, which is what makes the recovery below possible.
  // Encrypted books never write one: a plaintext copy of a sealed manuscript in
  // localStorage would defeat the password.
  const DRAFT_PREFIX = 'nw.draft.';
  const DRAFT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

  function draftKeyOf(chapterId) {
    return chapterId == null ? '' : DRAFT_PREFIX + String(chapterId);
  }

  function readDraft(chapterId) {
    const key = draftKeyOf(chapterId);
    if (!key) return null;
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed.text !== 'string') return null;
      const at = Number(parsed.at) || 0;
      // G2: 草稿时间与 chapter.updatedAt 一样都是 Date.now() 的墙钟，
      // 这里不能再拿 performance.now()（页面刚开时只有几十毫秒）来比。
      if (!at || Date.now() - at > DRAFT_MAX_AGE_MS) {
        window.localStorage.removeItem(key);
        return null;
      }
      // R208: `base` may be absent on a draft written before the guard existed.
      return { text: parsed.text, at: at, base: typeof parsed.base === 'string' ? parsed.base : '' };
    } catch (err) {
      return null;
    }
  }

  /**
   * R208: a signature of the text a draft was written *on top of*.
   *
   * A draft used to be applied whenever it existed and was younger than seven
   * days, which made it a silent overwrite: 同步、恢复版本、另一个标签页都能把
   * the row rewrite while the draft still held the older prose, and the next
   * open replaced the newer text with it. Recording the length and a small hash
   * of the last saved buffer lets the open path tell 「草稿是这份正文的后代」from
   * 「草稿已经过期」without keeping a second copy of the manuscript around.
   */
  function textSig(text) {
    const s = typeof text === 'string' ? text : '';
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i += 1) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return s.length + ':' + h.toString(16);
  }

  /**
   * R208: what to do with a stored draft against the text that is on disk now.
   * - `none`    — nothing to recover (no draft, empty, or identical to disk)
   * - `recover` — the draft continues this exact text; open it
   * - `stale`   — the row changed after the draft was written; the disk wins
   *
   * Drafts written before R208 carry no `base`, so they fall back to the one
   * fact they do have: whether they are newer than the row's `updatedAt`.
   */
  function draftVerdict(draft, diskText, chapterUpdatedAt) {
    const text = typeof diskText === 'string' ? diskText : '';
    if (!draft || typeof draft.text !== 'string' || !draft.text) return 'none';
    if (draft.text === text) return 'none';
    if (draft.base) return draft.base === textSig(text) ? 'recover' : 'stale';
    const at = Number(draft.at) || 0;
    return at >= (Number(chapterUpdatedAt) || 0) ? 'recover' : 'stale';
  }

  function dropDraft(chapterId) {
    const key = draftKeyOf(chapterId);
    if (!key) return;
    try {
      window.localStorage.removeItem(key);
    } catch (err) {
      /* private mode / quota: nothing to clean up */
    }
  }

  /**
   * R100: where the caret was in each chapter. 「继续写」 is only frictionless if
   * it lands on the sentence the writer stopped at, so the offset is persisted
   * per chapter and restored when the chapter opens. Offsets are UTF-16 code
   * units, exactly what textarea.selectionStart reports — no conversion needed.
   */
  const CARET_PREFIX = 'nw.caret.';
  /** R100: typing moves the caret 8–10 times a second; localStorage is sync. */
  // R102: 400ms is short enough that stopping to think already persists the
  // caret, and a debounced localStorage write per burst is still free.
  const CARET_SAVE_MS = 400;

  function caretKeyOf(chapterId) {
    return chapterId == null ? '' : CARET_PREFIX + String(chapterId);
  }

  function readCaret(chapterId) {
    const key = caretKeyOf(chapterId);
    if (!key) return null;
    try {
      const raw = window.localStorage.getItem(key);
      if (raw == null) return null;
      const value = Number(raw);
      return Number.isFinite(value) && value >= 0 ? value : null;
    } catch (err) {
      return null;
    }
  }

  function writeCaret(chapterId, offset) {
    const key = caretKeyOf(chapterId);
    if (!key) return;
    const value = Number(offset);
    if (!Number.isFinite(value) || value < 0) return;
    try {
      window.localStorage.setItem(key, String(Math.round(value)));
    } catch (err) {
      /* best effort: losing a caret is not losing a chapter */
    }
  }

  /** Button that prefers `NW.ui.btn` but always renders something usable. */
  function mkBtn(opts) {
    const o = opts || {};
    const ui = NW.ui;
    // Ghost buttons are a look the host wrapper cannot produce, so they always
    // take the local path — otherwise 替换/全部替换 would come back with a
    // border while 上一个/下一个 stayed flat.
    if (!o.ghost && ui && typeof ui.btn === 'function') {
      try {
        return ui.btn({
          children: o.children,
          onClick: o.onClick,
          kind: o.kind,
          title: o.title,
          disabled: o.disabled,
          active: o.active,
        });
      } catch (err) {
        /* fall through to the local button */
      }
    }
    return h(
      'button',
      {
        type: 'button',
        className: 'nw-ebtn'
          + (o.kind === 'primary' ? ' is-primary' : '')
          + (o.ghost ? ' is-ghost' : ''),
        title: o.title,
        'aria-label': o.ariaLabel || o.title,
        disabled: !!o.disabled,
        onClick: o.onClick,
      },
      o.children,
    );
  }

  // -------------------------------------------------------------------- CSS --
  NW.CSS_PARTS.push(`
.nw-surface{
  position:relative;display:flex;flex-direction:column;flex:1 1 auto;
  height:100%;min-height:0;min-width:0;overflow:hidden;
  /* The writing column is squeezed by two different things — the shelf
     splitter and the notes lane / folio drawer — so "how wide is the paper"
     cannot be asked of the window (container "nw" on .nw-root). This local
     container answers it, which is what the findbar docking and the corner
     labels below key off. */
  container-type:inline-size;
  container-name:nws;
  background:var(--nw-bg);color:var(--nw-fg);
  /* R6: paper grain. A palette may set --nw-texture; every shipped palette
     leaves it unset (backgrounds are plain colour since R10 ⑧), so this
     resolves to none. The hook stays for user themes. */
  background-image:var(--nw-texture,none);
  font-family:var(--nw-ui-font,-apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei",system-ui,sans-serif);
  font-size:16px;line-height:1.6;
  transition:background-color var(--nw-dur) var(--nw-ease, cubic-bezier(.2,.7,.2,1)),
             color var(--nw-dur) var(--nw-ease, cubic-bezier(.2,.7,.2,1));
  /* Reading measure. --nw-pad-x is the fixed gutter of the writing column;
     --nw-gutter-x is the extra lane kept free for the floating dock pinned to
     the bottom-right of the pane (CONTRACT-R3 section 7: the text's right edge
     never comes within 88px of the pane's right edge).
     48 + 40 = 88 satisfies that at this baseline. The lane is symmetric so the
     text block stays optically centred on the page instead of leaning away
     from the dock; refresh() raises it only when the pane gets narrow enough
     that the page's own side margin stops providing the clearance. */
  --nw-pad-x:48px;--nw-pad-y:56px;--nw-gutter-x:40px;
  /* R3 asks for a noticeably thick, near-black caret: 3px reads as a bar at
     any zoom, and the RGB triplet is real ink rather than a grey. The palette
     blocks below still override the colour per theme (warm ink on paper,
     near-white on the night surface). */
  --nw-caret-width:3px;--nw-caret-color:#0f0f0e;
  /* R46: what the rest of the page fades towards while writing. Mixing the
     paper colour keeps every theme consistent — moon/night themes fade towards
     a dark ink instead of washing the text to white. R54: unchanged on purpose.
     The writer asked for "that kind of effect" in normal mode too, so the wash
     strength has to be the one they already liked in immersive mode.
     R62: 72% turned the rest of the sheet into a grey slab the moment a
     selection existed — it read as "the page is disabled", not "the eye is
     here". 58% still lifts the current paragraph by ~1.4:1 yet leaves the other
     paragraphs legible enough to re-read one while writing. */
  --nw-veil-ink:color-mix(in srgb, var(--nw-bg) 58%, transparent);
  /* R46: the feather softens the band edge so it does not read as a cut-out.
     R71d: it used to be a FULL line (size * line-height), which meant the fade
     bled one whole line above and one below — a one-line paragraph then looked
     like a three-line highlight, reported as「凸显的不是光标所在段落，而是上下
     几行」. A small feather keeps the edge at the line box and the paragraph is
     the only thing that stays at full strength. */
  --nw-focus-feather:calc(var(--nw-size) * 0.4);
}
/* Small panes: the gutter shrinks, the 88px rule does not (22 + 66 = 88).
   R13: keyed off the plugin's column (container "nw" in 05-css), not the
   window — a 700px-wide editor inside a 1440px window still wants the tight
   gutter. */
@container nw (max-width: 720px){.nw-surface{--nw-pad-x:22px;--nw-pad-y:36px;--nw-gutter-x:66px;}}

.nw-surface[data-theme="claude"]{
  --nw-bg:#faf4e9;--nw-fg:#1b1813;--nw-soft:#6d6558;--nw-rule:#e6dccb;
  --nw-caret-color:#1b1813;--nw-caret:#1b1813;--nw-sel:rgba(27,24,19,.14);
  --nw-accent:#c4532f;
  --nw-scroll-thumb:rgba(27,24,19,.18);--nw-scroll-thumb-hover:rgba(27,24,19,.32);
  --nw-panel:#fdf8ef;--nw-panel-border:#e6dccb;--nw-panel-shadow:0 8px 24px rgba(64,44,24,.09);
  --nw-btn-bg:#f3ecdf;--nw-btn-fg:#1b1813;--nw-btn-border:#e6dccb;--nw-btn-hover:#eae1d1;
  --nw-hl-bg:rgba(232,171,56,.38);--nw-hl-active:rgba(214,140,26,.55);
  --nw-mark-comment:#0f6b73;
  --nw-find-bg:rgba(196,83,47,.13);--nw-find-active:rgba(196,83,47,.28);--nw-find-ring:rgba(170,66,36,.82);
  --nw-empty-glyph:rgba(27,24,19,.16);
  /* A warm vertical wash: the page is lit from the top like a sheet on a desk. */
  --nw-texture:none;
  /* The floating dock sits over the bottom-right of .nw-main; keep the right
     gutter wide enough that no glyph can hide underneath it. */
  --nw-gutter-x:40px;
}
.nw-surface[data-theme="eye"]{
  --nw-bg:#cce8cf;--nw-fg:#1f2a20;--nw-soft:#55684f;--nw-rule:#b6d6ba;
  --nw-caret-color:#1f2a20;--nw-caret:#1f2a20;--nw-sel:rgba(31,42,32,.18);
  --nw-accent:#2f6b3c;
  --nw-scroll-thumb:rgba(31,42,32,.22);--nw-scroll-thumb-hover:rgba(31,42,32,.36);
  --nw-panel:#ddf1de;--nw-panel-border:#b6d6ba;--nw-panel-shadow:0 8px 24px rgba(31,42,32,.14);
  --nw-btn-bg:#c1e0c5;--nw-btn-fg:#1f2a20;--nw-btn-border:#a9cbaa;--nw-btn-hover:#b3d8b8;
  --nw-hl-bg:rgba(214,92,120,.32);--nw-hl-active:rgba(190,64,96,.48);
  --nw-mark-comment:#1f4f7a;
  --nw-find-bg:rgba(31,42,32,.12);--nw-find-active:rgba(31,42,32,.26);--nw-find-ring:rgba(31,42,32,.76);
  --nw-empty-glyph:rgba(31,42,32,.18);
  --nw-texture:none;
}
.nw-surface[data-theme="night"]{
  /* R88: same host-dark ground as the shell (neutral-950 paper, off-white ink,
     white-alpha rules) so the page and the chrome agree. R116: the accent,
     highlight and find colours are warm brass instead of the host's blue. */
  --nw-bg:#151517;--nw-fg:#f9fafb;--nw-soft:#adb2b8;--nw-rule:#2c2c2e;
  --nw-caret-color:#f9fafb;--nw-caret:#f9fafb;--nw-sel:rgba(249,250,251,.16);
  --nw-accent:#e0a46a;
  --nw-scroll-thumb:rgba(249,250,251,.18);--nw-scroll-thumb-hover:rgba(249,250,251,.32);
  --nw-panel:#232324;--nw-panel-border:#ffffff1f;--nw-panel-shadow:0 8px 24px rgba(0,0,0,.5);
  --nw-btn-bg:#2c2c2e;--nw-btn-fg:#f9fafb;--nw-btn-border:#ffffff1f;--nw-btn-hover:#353638;
  --nw-hl-bg:rgba(224,164,106,.28);--nw-hl-active:rgba(224,164,106,.46);
  --nw-mark-comment:#35c58a;
  --nw-find-bg:rgba(224,164,106,.16);--nw-find-active:rgba(224,164,106,.30);--nw-find-ring:rgba(224,164,106,.86);
  --nw-empty-glyph:rgba(249,250,251,.16);
  --nw-texture:none;
}
/* newspaper — 报纸：新闻纸米黄底、全衬线、细墨线，标题用报头红。 */
.nw-surface[data-theme="newspaper"]{
  --nw-bg:#ecdfbe;--nw-fg:#1a1913;--nw-soft:#5a5546;--nw-rule:#d3c8a9;
  --nw-caret-color:#1a1913;--nw-caret:#1a1913;--nw-sel:rgba(26,25,19,.16);
  --nw-accent:#8c2b22;
  --nw-scroll-thumb:rgba(26,25,19,.20);--nw-scroll-thumb-hover:rgba(26,25,19,.36);
  --nw-panel:#f4ecd6;--nw-panel-border:#d9cfae;--nw-panel-shadow:0 8px 22px rgba(80,64,32,.14);
  --nw-btn-bg:#e4d7b4;--nw-btn-fg:#2a271e;--nw-btn-border:#d3c8a9;--nw-btn-hover:#dbcca6;
  --nw-hl-bg:rgba(52,110,150,.30);--nw-hl-active:rgba(40,92,132,.46);
  --nw-mark-comment:#8a5206;
  --nw-find-bg:rgba(26,25,19,.10);--nw-find-active:rgba(26,25,19,.24);--nw-find-ring:rgba(26,25,19,.72);
  --nw-empty-glyph:rgba(26,25,19,.16);
  /* A newspaper has no rounded corners anywhere. */
  --nw-r-card:2px;--nw-r-control:2px;--nw-r-modal:3px;--nw-r-pill:2px;
  --nw-ui-font-override:Georgia,"Times New Roman","Songti SC","Noto Serif CJK SC",serif;
  --nw-reading-font:Georgia,"Times New Roman","Songti SC","Noto Serif CJK SC",serif;
  /* R10: solid paper. The old ruled newsprint used a repeating-linear-gradient
     per 3px, which users read as "background grid" — replaced by a flat tone. */
  --nw-texture:none;
}

/* magazine — 杂志 (R10): glossy white stock, sans-serif UI, a saturated
   editorial red for rules and highlights, generous leading. It is the only
   theme that is deliberately *not* bookish: a magazine page is a designed
   surface, so the accent colour carries more weight than the paper.
   The paper stays a flat colour — no gradient, no texture. */
.nw-surface[data-theme="magazine"]{
  --nw-bg:#ffffff;--nw-fg:#14171a;--nw-soft:#6a7078;--nw-rule:#e6e8eb;
  --nw-caret-color:#14171a;--nw-caret:#14171a;--nw-sel:rgba(20,23,26,.14);
  --nw-accent:#d0021b;
  --nw-scroll-thumb:rgba(20,23,26,.16);--nw-scroll-thumb-hover:rgba(20,23,26,.30);
  --nw-panel:#ffffff;--nw-panel-border:#e6e8eb;--nw-panel-shadow:0 10px 30px rgba(20,23,26,.08);
  --nw-btn-bg:#fafafa;--nw-btn-fg:#14171a;--nw-btn-border:#e6e8eb;--nw-btn-hover:#f1f2f3;
  --nw-hl-bg:rgba(255,206,0,.50);--nw-hl-active:rgba(255,188,0,.66);
  --nw-mark-comment:#00695c;
  --nw-find-bg:rgba(208,2,27,.12);--nw-find-active:rgba(208,2,27,.24);--nw-find-ring:rgba(208,2,27,.80);
  --nw-empty-glyph:rgba(20,23,26,.12);
  --nw-r-card:14px;--nw-r-control:10px;
  --nw-ui-font-override:-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui,sans-serif;
  --nw-reading-font:"Source Han Serif SC","Noto Serif SC","Songti SC","Times New Roman",serif;
  --nw-texture:none;
}

/* Immersive writing surface (prop "immersive"). The component raises --nw-width
   to at least 880px; its 96px gutters are generous enough on their own, and the
   dock is dimmed and deprioritised in immersive mode, so the extra lane is
   dropped. This block sits AFTER the theme palettes on purpose: the claude
   palette also declares --nw-gutter-x and both selectors have the same
   specificity, so source order is what decides the winner. */
.nw-surface[data-immersive="1"]{--nw-pad-x:96px;--nw-pad-y:96px;--nw-gutter-x:0px;}
@container nw (max-width: 720px){.nw-surface[data-immersive="1"]{--nw-pad-x:40px;--nw-pad-y:48px;--nw-gutter-x:48px;}}

/* ---- scroller + page ---- */
.nw-scroll{
  position:relative;flex:1 1 auto;min-height:0;
  overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;
  scrollbar-width:thin;scrollbar-color:var(--nw-scroll-thumb) transparent;
  /* R111: reserve the 8px scrollbar lane. Without it, the bar appearing on the
     frame a line wraps changes the textarea width, re-wraps the text and makes
     the viewport bounce during typing. */
  scrollbar-gutter:stable;overflow-anchor:none;
  /* R250: 原来这里留 24px「桌面」，纸于是从面板顶上 24px 处开始，纸顶边以上
     一条暖灰色带 + 纸的圆角描边，看上去就像纸背后还压着一张往上错开的稿纸。
     纸现在贴着面板顶（左右留白与浮影照旧），一张纸只有一条上边缘，不再有
     「第二张纸」的错觉。 */
  padding-top:0px;
}
/* R62: below ~1100px the paper grows to the full width of the column and the
   desk disappears on both sides — the sheet then reads as a full-bleed document
   rather than paper lying on something. 12px of side air keeps the edge visible
   at 900 and on a phone, and costs nothing on the wide layout where the paper is
   narrower than its column anyway.
   The right side also has to reserve the floating dock's lane: between 720 and
   1100px the dock is still a FAB in the corner, and with a full-width sheet it
   landed on the last two characters of every line. 68px puts the paper's text
   edge clear of it without turning the manuscript into a phone column. */
@container nws (max-width: 1100px){
  .nw-scroll{padding-left:12px;padding-right:12px;}
}
/* The dock is still a FAB in the corner between 720 and 1100px of *window*
   width — but this container measures the column, which with the shelf open is
   already ~620px there. So ask the DOM instead of a breakpoint: wherever the FAB
   is actually mounted, its lane is reserved. The bottom-bar layout has no
   .nw-dock-fab and therefore keeps its symmetric air. */
@container nws (max-width: 1100px){
  .nw-main:has(.nw-dock-fab) .nw-scroll{padding-right:68px;}
}
@container nws (max-width: 720px){.nw-scroll{padding-top:0px;}}
.nw-scroll::-webkit-scrollbar{width:8px;height:8px;}
.nw-scroll::-webkit-scrollbar-track{background:transparent;}
.nw-scroll::-webkit-scrollbar-thumb{
  background:var(--nw-scroll-thumb);border-radius:var(--nw-r-control);border:2px solid transparent;background-clip:padding-box;
}
.nw-scroll::-webkit-scrollbar-thumb:hover{background:var(--nw-scroll-thumb-hover);background-clip:padding-box;}
/* ---- the sheet ------------------------------------------------------------
   R19 B6: the manuscript used to be a bare rectangle of paper colour, which on
   a wide panel read as "a textarea", not "a page". A hairline plus one soft
   drop is enough to lift it off the desk; anything stronger turns the writing
   surface into a card and competes with the text. The shadow is only drawn
   when the sheet is actually narrower than the pane — at 100% width it would
   be clipped by .nw-scroll and leave a smudge on one edge only. */
.nw-page{
  width:min(var(--nw-width,760px),100%);margin:0 auto;padding:var(--nw-pad-y) 0;
  /* A sheet of paper has a hard corner. 12px made it read as a card floating on
     the pane; 6px keeps the edge crisp while still softening the two pixels of
     antialiasing at 1x. */
  border-radius:6px;
  transition:box-shadow var(--nw-dur) var(--nw-ease,ease);
}
@container nw (min-width: 780px){
  .nw-page{
    /* R21: the sheet needs its own fill, not just a border and a shadow. It was
       transparent, so the drop shadow had nothing to sit under and the "paper"
       read as a flat patch the same colour as the desk around it — the lift was
       invisible. --nw-panel is the palette's one step above the surface, which
       is exactly the difference a sheet of paper has against a desk. */
    background:var(--nw-panel);
    border:1px solid var(--nw-line-soft);
    /* R250: 纸贴着面板顶，上边缘落在视口外沿——所以上边不给描边、不留圆角，
       否则那 6px 的弧线会被切出一个豁口，看着又像「一张纸的角」。纸从上面
       延续下来，只有左右两条边是能看见的。 */
    border-top:0;
    border-radius:0 0 6px 6px;
    box-shadow:var(--nw-shadow-paper);
  }
}
/* Typewriter room. Centring the caret needs half a viewport of content above
   the first line and below the last one; without it the scrollTop gets clamped
   at 0/max near the document edges and the line never reaches the middle —
   which is exactly where people type most of the time. --nw-tw-room is set by
   the component to max(0, viewport/2 - lineHeight) while typewriter is on. */
.nw-surface[data-typewriter="1"] .nw-page{
  padding-top:calc(var(--nw-pad-y) + var(--nw-tw-room,0px));
  padding-bottom:calc(var(--nw-pad-y) + var(--nw-tw-room,0px));
}
.nw-stack{position:relative;width:100%;contain:layout style;}

/* ---- chapter heading (R17 ①, reworked R19, editable R41) -----------------
   The chapter name is printed as the first line of the manuscript, centred and
   larger than the body. It lives inside .nw-page above .nw-stack so it scrolls
   with the text, and it stays OUT of the textarea so that typing never risks
   eating the heading. Its height is measured by chapterTitleH() and subtracted
   from the typewriter room.

   R19: this used to be 700-weight, which read like a government notice. A book
   heading is quieter than the body, not louder: semibold, a hair of tracking,
   and a short centred rule that spans the title only. The rule is a pseudo
   element, not a border on the block, so it never stretches the full measure.

   R41: the heading is now the writer's own field (contenteditable, see
   handleTitleKeyDown) instead of a shelf-only label. Everything measurable --
   padding, margin, font-size, line-height -- must stay identical in every
   state, because chapterTitleH() feeds the typewriter room; the editable
   affordances below therefore use box-shadow (no layout cost), never borders
   or padding. */
.nw-chaptertitle{
  position:relative;
  display:block;
  /* R176：标题的上下留白必须对称。旧版把分隔线做成 ::after 的普通块，线占了
     下半截高度，字就贴在这一行的上沿；现在线绝对定位，不参与行盒，标题在
     自己的那条横带里真正上下居中。 */
  padding:calc(var(--nw-lh) * 0.18em) calc(var(--nw-pad-x) + var(--nw-gutter-x,0px));
  /* Two body lines of air under the heading (0.9em ≈ 1.1 line read as "the
     title is part of the first paragraph"). --nw-lh is the unitless leading,
     so 1.6 ✕ leading ≈ 2.0 body lines at every size. */
  margin:0 0 calc(var(--nw-lh) * 1.6em);
  font-family:var(--nw-font);
  font-size:calc(var(--nw-size) * 1.22);
  font-weight:600;
  line-height:1.5;
  letter-spacing:.02em;
  text-align:center;
  color:var(--nw-fg);
  overflow-wrap:break-word;word-break:break-word;
  cursor:text;
  transition:box-shadow var(--nw-dur) ease, background-color var(--nw-dur) ease;
}
/* Editable, but nothing said so: the heading looked exactly like a line of
   prose. A 4% wash on hover (no layout cost — it is a background, not a
   padding change, so chapterTitleH stays identical) is the whole affordance. */
.nw-chaptertitle:hover{
  box-shadow:inset 0 0 0 1px var(--nw-rule);
  background-color:color-mix(in srgb, var(--nw-fg) 4%, transparent);
  border-radius:var(--nw-r-chip);
}
.nw-chaptertitle:focus{outline:none;box-shadow:inset 0 0 0 1px var(--nw-rule);}
/* Keyboard users still get a visible ring; the mouse-only cue above is the
   hairline. */
.nw-chaptertitle:focus-visible{outline:var(--nw-focus);outline-offset:4px;}
.nw-chaptertitle[data-empty="1"]{color:var(--nw-soft);}
.nw-chaptertitle[data-empty="1"]:empty::before{
  content:attr(data-placeholder);
  color:var(--nw-soft);
  opacity:.7;
}
.nw-chaptertitle::after{
  content:'';
  position:absolute;left:50%;
  bottom:calc(var(--nw-lh) * 0.05em);
  width:36px;height:1px;
  margin:0;transform:translateX(-50%);
  background:var(--nw-rule);
  opacity:.8;
  pointer-events:none;
}
.nw-surface[data-immersive="1"] .nw-chaptertitle::after{opacity:.55;}

/* ---- shared typography for the textarea and BOTH mirrors -----------------
   Every wrapping-affecting property must be identical or the caret/highlight
   mirrors would disagree with the textarea. The extra right gutter keeps the
   last glyph of every line clear of the floating dock pinned to the bottom
   right of the writing pane (CONTRACT-R3 section 7).

   R69: 两端对齐. Justified text stretches every line except a paragraph's last
   one, and text-align-last:left is what keeps that last line honest — without
   it the final line of every paragraph would be stretched by its few trailing
   glyphs, which looks broken in CJK. All three layers must carry both
   declarations: the caret mirror measures glyph positions, so a textarea that
   justifies while the mirror does not would put the caret at the wrong x on
   every line (measured: 66 of 84 offsets off, drifting up to a full line
   width). */
.nw-ta,.nw-hl,.nw-caret{
  box-sizing:border-box;display:block;width:100%;margin:0;border:0;
  padding:0 calc(var(--nw-pad-x) + var(--nw-gutter-x,0px));
  font-family:var(--nw-font);font-size:var(--nw-size);font-weight:400;font-style:normal;
  line-height:var(--nw-lh);letter-spacing:0;word-spacing:0;
  text-align:justify;text-align-last:left;text-indent:0;
  text-transform:none;font-variant-ligatures:none;
  white-space:pre-wrap;overflow-wrap:break-word;word-break:normal;tab-size:4;
  direction:ltr;unicode-bidi:normal;
}

/* The native caret is 1px and nearly invisible on the warm paper themes, so it
   is hidden and replaced by .nw-cursor below, positioned from the very same
   mirror measurement the typewriter uses (no second geometry pipeline). */
.nw-ta{
  position:relative;z-index:var(--nw-z-base);
  background:transparent;color:var(--nw-fg);caret-color:transparent;
  overflow:hidden;resize:none;outline:none;-webkit-appearance:none;appearance:none;
  border-radius:0;
}
.nw-ta:focus{outline:none;}
/* The empty-chapter line. Sits one step under the body ink and never fights the
   title — this is the only non-authorial text allowed on the paper. */
.nw-ta::placeholder{
  color:color-mix(in srgb, var(--nw-fg) 34%, var(--nw-bg));
  opacity:1;
}
.nw-ta::selection{background:var(--nw-sel);color:var(--nw-fg);}
.nw-ta::-moz-selection{background:var(--nw-sel);color:var(--nw-fg);}
.nw-surface ::selection{background:var(--nw-sel);color:inherit;}

/* Thick caret. Absolutely positioned inside .nw-stack; its transform is written
   from measureCaret() so it tracks wrapped lines exactly. Two identical blink
   animations let the paint code restart the blink by swapping animation-name
   (a keystroke makes the caret solid again) without forcing a reflow. */
.nw-cursor{
  position:absolute;left:0;top:0;width:var(--nw-caret-width,2px);height:1.2em;
  background:var(--nw-caret-color,#141413);border-radius:1px;
  pointer-events:none;user-select:none;z-index:var(--nw-z-float);display:none;
  animation:nw-caret-blink 1.06s step-end infinite;
}
/* R11: "光标闪烁" is a setting. paintCaret swaps animation-name to restart the
   blink, which would silently switch it back on, so the off state is enforced
   with !important on the surface attribute rather than by an inline style. */
.nw-surface[data-caret-blink="0"] .nw-cursor{animation:none !important;}
.nw-cursor[data-visible="1"]{display:block;}
@keyframes nw-caret-blink{0%,49.99%{opacity:1;}50%,100%{opacity:0;}}
@keyframes nw-caret-blink-b{0%,49.99%{opacity:1;}50%,100%{opacity:0;}}
@media (prefers-reduced-motion: reduce){
  .nw-cursor{animation:none;}
}

/* highlight mirror: sits behind the transparent textarea, draws marks only */
.nw-hl{
  position:absolute;left:0;top:0;right:0;height:100%;overflow:hidden;
  color:transparent;pointer-events:none;user-select:none;z-index:var(--nw-z-base);
}
.nw-hl mark{color:transparent;background-color:transparent;}
/* R84: the sentence under discussion is a wash of colour, not a ruled line.
   The old inset bottom edge doubled as an underline, which the writer asked to
   remove: at this size it cut through descenders and read like a spell-check
   squiggle. The fill itself carries the emphasis; the active sentence only gets
   a stronger mix of the same paper-aware colour. */
.nw-hl .nw-hl-mark{
  background-color:var(--nw-hl-bg, rgba(232,171,56,.38));
  border-radius:var(--nw-r-hair);
}
.nw-hl .nw-hl-mark[data-active="1"]{
  background-color:var(--nw-hl-active, rgba(214,140,26,.55));
}
.nw-hl .nw-find-hit{background-color:var(--nw-find-bg);border-radius:var(--nw-r-hair);}
.nw-hl .nw-find-hit[data-active="1"]{background-color:var(--nw-find-active);box-shadow:inset 0 0 0 1px var(--nw-find-ring);}
/* R47: annotations. They are drawn by the same mirror as the advice highlight —
   the textarea above stays perfectly transparent, so a mark never changes the
   colour of the words or the flow of the line, only the paper under it. */
.nw-hl .nw-mark-underline{
  background-color:transparent;
  box-shadow:inset 0 -2px 0 var(--nw-mark-underline, var(--nw-brand));
}
.nw-hl .nw-mark-strike{
  background-color:transparent;
  /* R53d：这一行是「删除线底下多出一道下划线」的根因。镜像里的每个标注都带
     .nw-hl-mark，而 .nw-hl .nw-hl-mark 自带一条 inset 底边（那是给 AI 建议高亮
     用的）。下划线和批注各自重写了 box-shadow，删除线只清了底色、没清阴影，于是
     继承下来的底边就在中线之外又画了一道线。 */
  box-shadow:none;
  text-decoration:line-through;
  text-decoration-color:var(--nw-mark-strike, var(--nw-danger));
  text-decoration-thickness:2px;
  text-decoration-thickness:max(2px, .09em);
}
/* The words of a struck line are still the manuscript's words: they stay fully
   legible (no faded filler) until the writer actually deletes them. The mirror
   paints every glyph transparent, so the strike is drawn with text-decoration
   on the transparent run — which is why the mark keeps its own colour clear. */
/* R84: a 批注 is a colour wash too. The border-bottom that used to sit under it
   made the commented sentence look underlined — which is the underline mark's
   job, so the two kinds read as the same thing. The wash uses the theme's own
   comment ink, so it stays distinct from the paper and from the advice tint. */
.nw-hl .nw-mark-comment{
  position:relative;
  background-color:color-mix(in srgb, var(--nw-mark-comment, var(--nw-brand)) 28%, transparent);
  box-shadow:none;
}
/* R53：写作区不再在字里插角标。原先那个小方框（.nw-mark-dot）虽然零宽，但
   它画在字尾右上角，行距紧的时候仍然压住上一行的字脚；而且它跟着镜像走，一
   重排就得重画。改成页边批注签（.nw-mark-gutter / .nw-mark-side）：签挂在纸
   的右外侧，正文上只留下那条线本身，字一个也不动。 */
.nw-hl .nw-mark-underline[data-active="1"]{
  background-color:color-mix(in srgb, var(--nw-brand) 30%, transparent);
  box-shadow:inset 0 -1px 0 var(--nw-brand);
}
.nw-hl .nw-mark-comment[data-active="1"]{
  background-color:color-mix(in srgb, var(--nw-mark-comment, var(--nw-brand)) 46%, transparent);
  box-shadow:none;
}
/* 删除线的「点开」只加底色，不补底边——它身上已经有一条穿字而过的线，再加一道
   底边就又成了「删除线附带下划线」，和正常状态那个 bug 是同一个。 */
.nw-hl .nw-mark-strike[data-active="1"]{
  background-color:color-mix(in srgb, var(--nw-brand) 30%, transparent);
  box-shadow:none;
}
/* 页边批注签的容器：盖在纸面上、不接事件（只有签本身接），这样正文的点击、
   选区、拖拽全都不受影响。overflow:hidden 是为了签从纸边滑出去时被裁掉，
   而不是漂到纸外面挂着。 */
.nw-mark-gutter{
  position:absolute;left:0;top:0;right:0;bottom:0;
  z-index:var(--nw-z-float);
  /* R200：签放在纸右侧的留白里，必须允许溢出，否则会被裁成看不见。 */
  overflow:visible;pointer-events:none;
}
/* 一枚签 = 一条带批注的线。签上写**章内序号**（按 start 排序），同一行挂两条
   批注、两枚签上下错开之后，序号是唯一能分辨谁是谁的线索；鼠标停上去再点亮
   它指的那句，序号和句子就配上了。 */
.nw-mark-side{
  position:absolute;
  box-sizing:border-box;width:18px;height:18px;padding:0;
  display:flex;align-items:center;justify-content:center;
  border:0;border-radius:var(--nw-r-chip);cursor:pointer;pointer-events:auto;
  /* 9px 是为了塞进 16px 的方块，代价是数字糊成一片；18px + 11px（字号地板）
     才能一眼前分清第 1 条和第 7 条。 */
  font-family:var(--nw-ui-font);font-size:var(--nw-fs-2xs);font-weight:600;line-height:1;
  font-variant-numeric:tabular-nums;
  color:var(--nw-panel);
  background:var(--nw-mark-comment, var(--nw-brand));
  box-shadow:0 0 0 1px color-mix(in srgb, var(--nw-mark-comment, var(--nw-brand)) 28%, transparent);
  transition:transform var(--nw-dur), opacity var(--nw-dur);
  opacity:.9;
}
.nw-mark-side:hover{transform:scale(1.12);opacity:1;}
.nw-mark-side[data-active="1"]{opacity:1;box-shadow:0 0 0 2px color-mix(in srgb, var(--nw-brand) 40%, transparent);}
.nw-mark-side:focus-visible{outline:var(--nw-focus);outline-offset:1px;opacity:1;}
/* R191：删除线的签换成正文里那条删除线的颜色，批注仍用批注色——同一列签
   一眼能分出哪种要逐字判断、哪种只是读一句意见。 */
.nw-mark-side[data-kind="strike"]{
  background:var(--nw-mark-strike, var(--nw-danger));
  box-shadow:0 0 0 1px color-mix(in srgb, var(--nw-mark-strike, var(--nw-danger)) 30%, transparent);
}
.nw-mark-side[data-kind="strike"][data-active="1"]{
  box-shadow:0 0 0 2px color-mix(in srgb, var(--nw-mark-strike, var(--nw-danger)) 45%, transparent);
}
/* R53c：不再画引线。用户说那条细线在页边空白里看不出来，两条签错开时更像
   装饰。改成让**句子自己**回答：鼠标停在签上、或点开一条批注时，它指的那句
   明显变色（见下面的 [data-hover] 与 mark[data-active]）。 */
/* 悬停时点亮签所指的那条线。R53c：14% 太轻，提到 26% 再加一道 2px 底边，
   隔着一页也能一眼扫到是哪句。R84：批注不再补底边——它的身份由底色和页边
   签表示，补线就又变成下划线。 */
.nw-hl .nw-mark-underline[data-hover="1"]{
  background-color:color-mix(in srgb, var(--nw-brand) 26%, transparent);
  box-shadow:inset 0 -2px 0 var(--nw-brand);
}
.nw-hl .nw-mark-comment[data-hover="1"]{
  background-color:color-mix(in srgb, var(--nw-mark-comment, var(--nw-brand)) 38%, transparent);
  box-shadow:none;
}
/* R53d：删除线悬停时同样只加底色——补底边就又变成「删除线附带下划线」。 */
.nw-hl .nw-mark-strike[data-hover="1"]{
  background-color:color-mix(in srgb, var(--nw-brand) 26%, transparent);
  box-shadow:none;
}
/* R51：写作时点一条线，浮出这张小卡：引文、批注原文、一个删除。这里是**看**的地方，
   所以没有输入框——批注在写作区只读，要改它回「读一遍」里改。
   R203：卡片有两种落点——点页边签时按**签框**算（markCardSpotAt），卡右缘离签
   MARK_CARD_GAP，垂直以签为中心；点正文时仍按点击处算。两种都夹在纸面之内。
   R204：批注横过来排——正文在左、接受/拒绝在右；正文再长也不撑高卡片，超出
   70px（约四行）就在自己的框里滚，滚动条藏掉。
   R205：272px 摊在正文上还是太宽（一屏里它压掉近半行字），收到 240px；删除线/
   下划线的小卡也走同一条横排——左边是被划掉的那几个字，右边才是按钮。 */
.nw-mark-view{
  position:absolute;z-index:var(--nw-z-panel);
  width:min(240px,calc(100% - 24px));
  display:flex;flex-direction:row;align-items:flex-start;gap:8px;
  padding:7px 8px 7px 9px;border-radius:var(--nw-r-control);
  border:1px solid var(--nw-line);background:var(--nw-panel);box-shadow:var(--nw-shadow-2);
  font-family:var(--nw-ui-font);font-size:var(--nw-fs-tiny);line-height:1.5;
}
/* 卡片是谁开的，边就说是谁：左边 3px 取批注 / 下划线 / 删除线各自的颜色。
   以前三种线弹出的是同一张灰卡片，读的人得先读字才知道点在哪种线上。 */
/* 卡片浮在字上，没有来处就只是一块贴着字的板子。签永远在纸的右缘、卡永远在
   签的左边，所以右上角挑一支 8px 的小尖指向签——被它压住的那半行字，一看就
   知道是「这张卡在说它」。 */
.nw-mark-view::after{
  content:"";position:absolute;top:11px;right:-5px;width:8px;height:8px;
  background:var(--nw-panel);border-top:1px solid var(--nw-line);
  border-right:1px solid var(--nw-line);transform:rotate(45deg);
}
.nw-mark-view[data-kind="comment"]{border-left:3px solid var(--nw-mark-comment,var(--nw-brand));}
.nw-mark-view[data-kind="underline"]{border-left:3px solid var(--nw-mark-underline,var(--nw-brand));}
.nw-mark-view[data-kind="strike"]{border-left:3px solid var(--nw-mark-strike,var(--nw-danger));}
/* R53g：R53g 当时把引文从卡片上撤掉，理由是「那句字就在正文里亮着」；R205 起
   这个理由对删除线/下划线不再成立——被划掉的字在正文里只是一条横线，卡里得
   有那几个字，才知道按「接受」会删掉什么。所以这一段现在同时装着两种字：
   批注卡里是意见，线卡里是被划掉/被划的那一段。
   R204：这一段现在也兼着「可滚动但不许撑大卡片」——max-height 定死四行，
   滚轮在这里滚的是卡片自己的字，滚到底才轮到纸面。 */
.nw-mark-view-note{
  flex:1 1 auto;min-width:0;
  color:var(--nw-fg);white-space:pre-wrap;overflow-wrap:break-word;
  max-height:70px;overflow-y:auto;
  scrollbar-width:none;-ms-overflow-style:none;
}
/* R204：藏滚动条。Chromium 走 ::-webkit-scrollbar，其他引擎走上面那条
   scrollbar-width:none；两条都留着，免得在一种引擎上冒出灰色长条。
   （2024-11 实测过：98c-signature.js 那条全局「每个滚动容器都配细滚动条」
   的 .nw-root *:not(...) 特异性更高，会把它盖回去，所以那里也补了一条
   :not(.nw-mark-view-note)。两处必须同时存在。） */
.nw-mark-view-note::-webkit-scrollbar{width:0;height:0;display:none;}
.nw-mark-view-note[data-empty="1"]{color:var(--nw-soft);}
/* R53f：下划线 / 删除线点开只有「删除」，所以卡片不能再用 200px 的批注版宽度——
   一个 22px 高的按钮摊在 200px 里，右边空出一大片，看着像没加载完。收成贴着按钮
   的宽度，两个角跟按钮同圆角，像从那条线上长出来的一枚小标签。
   R205：卡里现在先摆被划掉的那几个字，所以宽度不再只由按钮决定——按内容收放，
   上限跟批注卡一样（240px），超了就在框里滚；gap 从 0 回到 8px，字和按钮之间
   需要一条呼吸的缝，不然 8px 的按钮描边会贴着引文。 */
.nw-mark-view[data-compact="1"]{
  width:auto;min-width:0;max-width:min(240px,calc(100% - 24px));padding:4px;gap:8px;
  border-radius:var(--nw-r-control);
}
.nw-mark-view[data-compact="1"] .nw-mark-view-acts{gap:4px;}
.nw-mark-view[data-compact="1"] .nw-mark-view-btn{flex:0 0 auto;padding:0 12px;}
/* R194：接受 / 拒绝上下排——并排两颗按钮横着占掉半行正文，竖排只占按钮宽。
   R203：再往上贴右。排成列以后按钮的交叉轴是**宽度**，默认 stretch 会把两颗都
   拉成整卡宽（实测 188px），读起来像两条通栏色块而不是「两个动作」；改成
   flex-end，按钮回到自身文字的宽度并靠右缘，右下的空白也跟着没了。
   R204：卡片改成横排后，这一列站在右边、不参与压缩，批注那一栏自己滚。 */
.nw-mark-view-acts{flex:0 0 auto;display:flex;flex-direction:column;align-items:flex-end;gap:4px;}
.nw-mark-view-btn{
  flex:0 0 auto;height:22px;padding:0 8px;
  border-radius:var(--nw-r-control);border:1px solid var(--nw-line-strong);
  background:var(--nw-btn-bg);color:var(--nw-fg);cursor:pointer;
  font-family:inherit;font-size:var(--nw-fs-tiny);white-space:nowrap;
}
.nw-mark-view-btn:hover{background:var(--nw-btn-hover);}
/* R176：接受/拒绝曾收成两个符号；R193 用户说「只有对号和叉号太单调」，
   改回带字的按钮（符号 + 动词），高度和圆角不变。 */
.nw-mark-view-btn[data-glyph="1"]{
  flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;
  gap:5px;min-width:0;padding:0 11px;
  font-size:var(--nw-fs-tiny);font-weight:600;line-height:1;letter-spacing:.02em;
  transition:background .12s,border-color .12s,transform .12s;
}
.nw-mark-view-btn[data-glyph="1"]:hover{transform:translateY(-1px);}
.nw-mark-view-btn[data-glyph="1"]:active{transform:translateY(0);}
/* R177: verdict buttons read at a glance: accept is green, reject is red. */
.nw-mark-view-btn[data-glyph="1"][data-primary="1"]{
  color:var(--nw-ok);
  border-color:color-mix(in srgb,var(--nw-ok) 45%,var(--nw-line-strong));
  background:color-mix(in srgb,var(--nw-ok) 8%,var(--nw-btn-bg));
}
.nw-mark-view-btn[data-glyph="1"]:not([data-primary]):not([data-danger]){
  color:var(--nw-danger);
  border-color:color-mix(in srgb,var(--nw-danger) 35%,var(--nw-line-strong));
  background:color-mix(in srgb,var(--nw-danger) 5%,var(--nw-btn-bg));
}
.nw-mark-view-btn[data-danger="1"]{color:var(--nw-danger);border-color:color-mix(in srgb, var(--nw-danger) 45%, var(--nw-line-strong));}
/* R134：这张卡上「接受」是主按钮——它是裁决里唯一样子会改正文的那一下。 */
.nw-mark-view-btn[data-primary="1"]{
  border-color:color-mix(in srgb, var(--nw-brand) 45%, var(--nw-line-strong));
  background:color-mix(in srgb, var(--nw-brand) 8%, var(--nw-btn-bg));
  color:var(--nw-brand);
  font-weight:600;
}
/* R53c：写作区不再有「标记」按钮。左上角那颗铅笔被用户点名去掉了——它常驻在
   纸面上方，占着一格视觉重量，而标注是低频动作。现在入口改成**右键**：选中一段
   字，按右键才弹出这张小菜单（浏览器原生菜单被拦下），没选中就还是原生菜单，
   复制粘贴照旧。看不见的入口，也就不会碍眼。 */
.nw-mark-menu{
  position:absolute;z-index:var(--nw-z-float);
  display:flex;flex-direction:column;gap:1px;
  width:146px;padding:3px;
  border-radius:var(--nw-r-control);
  border:1px solid var(--nw-line-strong);
  background:var(--nw-panel);box-shadow:var(--nw-shadow-2);
  font-family:var(--nw-ui-font);font-size:var(--nw-fs-tiny);
  animation:nw-fade-in .1s var(--nw-ease, ease) both;
}
/* 菜单顶上那行小字：有选区就显示要标的那几个字，没选区就说清楚为什么按不动。 */
.nw-mark-menu-quote{
  max-width:100%;padding:0 4px 3px;
  color:var(--nw-soft);
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
}
.nw-mark-menu-btn{
  display:flex;align-items:center;gap:7px;
  height:26px;padding:0 7px;border:0;border-radius:var(--nw-r-hair);
  background:transparent;color:var(--nw-fg);cursor:pointer;
  font-family:inherit;font-size:var(--nw-fs-tiny);text-align:left;white-space:nowrap;
}
.nw-mark-menu-btn:hover{background:var(--nw-btn-hover);}
.nw-mark-menu-btn:disabled{opacity:.42;cursor:default;background:transparent;}
/* 菜单里的样本：一段 20px 宽的假字，用真实的那种线画出来，选之前就能看见结果。 */
.nw-mark-menu-swatch{
  flex:0 0 auto;width:20px;height:14px;
  border-radius:2px;
  background:color-mix(in srgb, var(--nw-fg) 12%, transparent);
}
.nw-mark-menu-swatch[data-kind="underline"]{
  box-shadow:inset 0 -2px 0 var(--nw-mark-underline, var(--nw-brand));
}
.nw-mark-menu-swatch[data-kind="strike"]{
  background-image:linear-gradient(to bottom, transparent calc(50% - 1px), var(--nw-mark-strike, var(--nw-danger)) calc(50% - 1px), var(--nw-mark-strike, var(--nw-danger)) calc(50% + 1px), transparent calc(50% + 1px));
}
.nw-mark-menu-swatch[data-kind="comment"]{
  background:color-mix(in srgb, var(--nw-mark-comment, var(--nw-brand)) 28%, transparent);
  box-shadow:none;
}

/* R73：选中文字后浮出的小方钮。一个按钮、一句话，落在指针松开处的右下角。
   它不压在选中的字上（那正是 R53 撤掉选字弹条的原因），选中一消失就自己走。 */
.nw-selbtn{
  position:absolute;z-index:var(--nw-z-float);
  display:inline-flex;align-items:center;gap:5px;
  /* R62: 28px/8px 圆角是上一套皮肤的残留；这颗钮浮在正文上，形状越硬越像
     贴纸。收回 26px 高的胶囊，字号降到 11px，仍保留 12px 的点击热区靠 padding。 */
  height:26px;padding:0 11px;
  border-radius:var(--nw-r-pill);
  border:1px solid var(--nw-line-strong);
  background:var(--nw-panel);
  color:var(--nw-fg);
  box-shadow:var(--nw-shadow-2);
  font-family:var(--nw-ui-font);font-size:var(--nw-fs-2xs);font-weight:600;
  cursor:pointer;white-space:nowrap;
  animation:nw-fade-in .1s var(--nw-ease, ease) both;
  transition:border-color var(--nw-dur) ease, background var(--nw-dur) ease;
}
.nw-selbtn:hover{
  border-color:var(--nw-brand);
  background:color-mix(in srgb, var(--nw-brand) 8%, var(--nw-panel));
}
.nw-selbtn:focus-visible{outline:var(--nw-focus);outline-offset:2px;}
.nw-selbtn .nw-selbtn-txt{line-height:1;}

/* caret measuring mirror: same box, never painted */
.nw-caret{
  position:absolute;left:0;top:0;width:100%;height:auto;overflow:visible;
  visibility:hidden;pointer-events:none;user-select:none;z-index:var(--nw-z-base);
}
/* the tail of the manuscript that follows the caret; its first rect is the
   caret. It must stay a plain inline span — an inline-block would open a new
   break opportunity before the caret and change the line breaking. */
.nw-caret-rest{display:inline;}

/* ---- R46 line focus ----
   A textarea cannot fade a range of its own lines, so the fade is drawn as two
   veils laid over the text: one from the top of the page down to the line the
   writer is on, one from there to the bottom. Their geometry comes from the
   same caret measurement the typewriter already runs, which means the band
   tracks wrapped lines for free and costs no second geometry pipeline.
   The veils live in .nw-surface (which does not scroll), not in .nw-scroll, so
   their heights are viewport coordinates computed from the cached content-space
   line top minus scrollTop — scrolling therefore repaints the band without
   measuring anything.
   z-index 1 keeps them above the transparent textarea (base) and below the
   thick caret (float), so the caret never sits under a veil.

   R54: in normal mode the surface is wider than the paper (shelf + desk
   margins), so a full-bleed veil would dim the desk around the sheet too and
   the page would look like a hole cut in a grey card. R253: 这条 inset 现在只是
   「第一帧的兜底」——真正的左右边由 syncVeilX() 量着 .nw-page 写进 inline 样式，
   因为 --nw-width 是「面板正中」的假设，而窄面板里纸其实是偏左的。 */
.nw-veil{
  position:absolute;left:0;right:0;pointer-events:none;user-select:none;
  z-index:1;display:none;
}
.nw-surface[data-immersive="0"] .nw-veil{
  left:calc(50% - min(var(--nw-width,760px),100%) / 2);
  right:calc(50% - min(var(--nw-width,760px),100%) / 2);
}
.nw-surface[data-focus="1"] .nw-veil{display:block;}
.nw-veil-top{
  top:0;height:0;
  background:linear-gradient(to bottom,var(--nw-veil-ink) 0,var(--nw-veil-ink) calc(100% - var(--nw-focus-feather)),transparent 100%);
}
.nw-veil-bot{
  top:0;bottom:0;
  background:linear-gradient(to top,var(--nw-veil-ink) 0,var(--nw-veil-ink) calc(100% - var(--nw-focus-feather)),transparent 100%);
}
@media (prefers-reduced-motion: reduce){
  /* The band is geometry, not motion — it stays. Nothing animates here. */
  .nw-veil{transition:none;}
}

/* ---- empty state ---- */
.nw-empty{
  min-height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;
  gap:var(--nw-sp-2);padding:var(--nw-sp-6);text-align:center;color:var(--nw-soft);
}
.nw-empty .nw-empty-glyph{font-size:40px;line-height:1;color:var(--nw-empty-glyph);}
.nw-empty .nw-empty-main{font-size:14px;}
.nw-empty .nw-empty-sub{font-size:var(--nw-fs-tiny);opacity:.8;}

/* ---- find & replace overlay ---- */
.nw-findbar{
  position:absolute;top:10px;right:14px;z-index:var(--nw-z-float);
  width:min(320px,calc(100% - 28px));display:flex;flex-direction:column;gap:6px;
  padding:9px 10px 10px;border-radius:var(--nw-r-card);
  background:var(--nw-panel);border:1px solid var(--nw-panel-border);box-shadow:var(--nw-panel-shadow);
  color:var(--nw-btn-fg);font-size:12px;
}
/* Dismiss floats on the corner instead of taking a sixth button in the row:
   as one of six equally-weighted buttons 关闭 competed with 替换, which is the
   action the writer actually reaches for. */
.nw-find-x{
  position:absolute;top:-8px;right:-8px;width:22px;height:22px;padding:0;
  display:inline-flex;align-items:center;justify-content:center;
  /* R248: 原来里面是一个「×」字。字体自己带基线，13px 的字放进 22px 的圆里，
     上下各差 1–2px，看着就是「有点偏」。改成 svg 之后，圆和叉都由盒子居中，
     左右上下一样宽。 */
  border-radius:var(--nw-r-pill);border:1px solid var(--nw-panel-border);
  background:var(--nw-panel);color:var(--nw-soft);
  cursor:pointer;
  box-shadow:var(--nw-shadow-1);
  transition:color var(--nw-dur) ease,background-color var(--nw-dur) ease;
}
.nw-find-x > svg{display:block;}
.nw-find-x:hover{color:var(--nw-fg);background:var(--nw-btn-hover);}
.nw-find-x:focus-visible{outline:var(--nw-focus);outline-offset:1px;}
/* When the column is narrowed by the notes lane or the folio drawer the bar
   used to land on the chapter heading. Below 860px it docks to the bottom
   edge instead — over the tail of the text, never over the title — and stops
   76px short of the right edge so it clears the floating dock. */
@container nws (max-width: 860px){
  .nw-findbar{top:auto;bottom:12px;left:12px;right:76px;width:auto;}
}
/* 首页 / 目录 / 锁定 — the corner controls of the writing surface.
   R16: the home button lost its label and this row also hosts the shelf handle
   and the lock button, so the writer never has to reach into DSH chrome (in
   immersive mode there is no toolbar at all, and a collapsed shelf would
   otherwise be unrecoverable from this view). */
.nw-surface-acts{
  position:absolute;top:10px;left:14px;z-index:var(--nw-z-float);
  display:inline-flex;align-items:center;gap:0;
  /* R27 ①: the notes lane used to be a left padding on the writing column,
     which slid the whole surface (and this row, anchored to its left edge)
     348px to the right the moment the card opened — the buttons appeared to
     jump onto the paper. The lane is now an inset on the surface itself, so the
     surface keeps the column's real left edge and this row simply never moves.

     R30: three loose squares in a row read as three unrelated buttons, and the
     lock — a destructive action — sat one 4px gap away from the shelf toggle.
     They were merged into one segmented capsule.
     R33: the shelf toggle is gone (首页 restores the shelf), so the capsule now
     holds two things — navigation | a hairline | the lock.
     R248: 它是纸的一角，不是浮在上面的一枚胶囊。圆角、浮影、毛玻璃全撤掉，
     只留纸自己的颜色和纸自己的那道细边——远看是稿纸右上角多出的一小块空白，
     走近才看见字。
     R252: 细边必须是纸的那一圈（--nw-line-soft），不是信封式的无边框色块：
     没有这道边，色块在灰色桌面上就悬浮着、没有归属。 */
  padding:3px;border-radius:0;
  border:1px solid var(--nw-line);background:var(--nw-panel);
  box-shadow:none;
}
.nw-acts-div{
  width:1px;height:16px;margin:0 var(--nw-sp-0);
  background:var(--nw-btn-border);flex:0 0 auto;
}
.nw-homebtn,
.nw-actbtn{
  display:inline-flex;align-items:center;justify-content:center;
  width:26px;height:26px;padding:0;
  border-radius:0;border:1px solid transparent;
  background:transparent;color:var(--nw-btn-fg);
  font-family:inherit;font-size:12px;line-height:1;cursor:pointer;
  /* R21: 0.55 was meant as "quiet until hovered", but on the warm palettes it
     reads as disabled — the glyph sits at ~45% contrast against the paper and
     the writer has to hunt for it. 0.78 is still clearly secondary next to the
     body text while staying legible; hover takes it to 1.
     R30: the individual borders moved onto the enclosing capsule, so these are
     now just the glyph wells; the hover fill carries the affordance. */
  opacity:.78;transition:opacity var(--nw-dur) ease,background var(--nw-dur) ease,border-color var(--nw-dur) ease;
}
.nw-homebtn:hover,
.nw-actbtn:hover{opacity:1;background:var(--nw-btn-hover);border-color:transparent;}
.nw-homebtn:focus-visible,
.nw-actbtn:focus-visible{opacity:1;outline:2px solid var(--nw-find-ring);outline-offset:1px;}
/* The icon component owns its own size (42-icons snaps every request to one
   ladder), so the corner buttons must not re-scale the svg here — doing both
   was how neighbouring icons ended up 14/15/16px in the same row. */
.nw-homebtn > svg,
.nw-actbtn > svg{flex:0 0 auto;}
/* 大纲 / 人物 get a word next to the glyph. Two bare pictograms in a corner
   were readable only to whoever drew them: 分支 looked like 目录 and 人形
   looked like the account menu. The label is 11px, the smallest step on the
   scale, and disappears below 1080px where the column no longer has desk to
   spare — the tooltips and aria-labels stay either way. */
.nw-homebtn.has-lbl{width:auto;gap:5px;padding:0 8px 0 6px;}
.nw-act-lbl{
  font-size:var(--nw-fs-2xs);font-weight:500;line-height:1;letter-spacing:.02em;
  white-space:nowrap;
}
@container nws (max-width: 1080px){
  .nw-homebtn.has-lbl{width:26px;gap:0;padding:0;}
  .nw-act-lbl{display:none;}
}
.nw-surface[data-immersive="1"] .nw-homebtn,
.nw-surface[data-immersive="1"] .nw-actbtn{opacity:.28;}
.nw-surface[data-immersive="1"] .nw-homebtn:hover,
.nw-surface[data-immersive="1"] .nw-actbtn:hover{opacity:1;}
/* R248：回到本章开头 —— 坞那颗圆钮的正上方，同一条中线、同一套皮。
   数值是量出来的，不是推的：1440×900 下圆钮落在 [1370,752,46,46]，
   屏面底边 866，所以 34px 的这颗要 bottom:124 才能留出 10px 的缝，
   right:30 才和 46px 的圆钮同心。沉浸模式坞整体下移 38px、右移 4px，
   这两个数跟着让位。手机那种底部工具栏没有圆钮，也就不该有这一颗。 */
.nw-totop{
  position:absolute;right:30px;bottom:124px;z-index:var(--nw-z-float);
  width:34px;height:34px;padding:0;
  display:inline-flex;align-items:center;justify-content:center;
  border-radius:var(--nw-r-pill);border:1px solid var(--nw-btn-border);
  background:var(--nw-panel);color:var(--nw-btn-fg);
  box-shadow:var(--nw-shadow-1);cursor:pointer;opacity:.9;
  transition:opacity var(--nw-dur) ease,background var(--nw-dur) ease,
    transform var(--nw-dur) var(--nw-ease,ease);
}
.nw-totop > svg{display:block;}
.nw-totop:hover{opacity:1;background:var(--nw-btn-hover);transform:translateY(-1px);}
.nw-totop:active{transform:none;}
.nw-totop:focus-visible{outline:none;box-shadow:var(--nw-shadow-1),0 0 0 2px var(--nw-find-ring);}
.nw-main:has(.nw-dock[data-immersive="1"]) .nw-totop{bottom:86px;right:26px;}
.nw-main:has(.nw-dock-bar) .nw-totop{display:none;}
.nw-findbar .nw-find-row{display:flex;align-items:center;gap:var(--nw-sp-0);}
.nw-findbar .nw-find-input{
  flex:1 1 auto;min-width:0;height:27px;padding:0 8px;border-radius:var(--nw-r-control);
  border:1px solid var(--nw-btn-border);background:var(--nw-bg);color:var(--nw-fg);
  font-family:inherit;font-size:12px;line-height:25px;outline:none;
}
.nw-findbar .nw-find-input::placeholder{color:var(--nw-soft);}
.nw-findbar .nw-find-input:focus{border-color:var(--nw-find-ring);box-shadow:0 0 0 2px var(--nw-find-bg);}
.nw-findbar .nw-find-count{
  min-width:52px;text-align:right;color:var(--nw-soft);font-size:var(--nw-fs-tiny);
  font-variant-numeric:tabular-nums;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
}
.nw-findbar .nw-find-actions{display:flex;align-items:center;gap:var(--nw-sp-0);flex-wrap:wrap;}
.nw-findbar .nw-find-spacer{flex:1 1 auto;min-width:4px;}

.nw-ebtn{
  -webkit-appearance:none;appearance:none;display:inline-flex;align-items:center;justify-content:center;
  height:27px;padding:0 9px;border-radius:var(--nw-r-control);border:1px solid var(--nw-btn-border);
  background:var(--nw-btn-bg);color:var(--nw-btn-fg);
  font-family:inherit;font-size:12px;line-height:1;white-space:nowrap;cursor:pointer;
  transition:background-color var(--nw-dur) ease,border-color var(--nw-dur) ease,opacity var(--nw-dur) ease;
}
.nw-ebtn:hover:not([disabled]){background:var(--nw-btn-hover);}
.nw-ebtn:active:not([disabled]){transform:translateY(.5px);}
.nw-ebtn[disabled]{opacity:.45;cursor:default;}
/* Secondary actions stay flat so the two nav buttons keep the only borders in
   the row; weight, not colour, ranks them. */
.nw-ebtn.is-ghost{border-color:transparent;background:transparent;color:var(--nw-soft);}
.nw-ebtn.is-ghost:hover:not([disabled]){background:var(--nw-btn-hover);color:var(--nw-fg);}
`);

  // =========================================================== the component ==
  NW.Editor = function Editor(props) {
    const p = props || {};
    const settings = p.settings || {};

    const fontFamily = fontStackOf(settings.fontFamily);
    // Fallbacks mirror DEFAULT_SETTINGS in 10-db.js so a chapter rendered
    // before the settings row loads still gets the intended Claude typography
    // (20px / 2.0 / 760px measure).
    const fontSize = clampNum(numOf(settings.fontSize, 20), 11, 42);
    const lineHeight = clampNum(numOf(settings.lineHeight, 2), 1.1, 3.4);
    const pageWidth = clampNum(numOf(settings.pageWidth, 760), 360, 1400);
    const theme = themeOf(settings.theme);
    const autoSaveMs = clampNum(numOf(settings.autoSaveMs, 1200), 200, 60000);
    const typewriterOn = settings.typewriter !== false;
    // Immersive writing surface: explicit prop wins, settings.immersive is the
    // fallback (the app ships it in DEFAULT_SETTINGS but does not pass the prop).
    const immersive = p.immersive === true || (p.immersive !== false && settings.immersive === true);
    // R12 ①: the writing surface needs its own way home — the toolbar has no
    // back button, and in immersive mode there is no toolbar at all.
    // R33: 首页 also reopens the shelf, because the home screen is where you pick
    // a book — landing there with the目录 still hidden made the button feel broken.
    const onHome = typeof p.onHome === 'function' ? p.onHome : null;
    // R244: 大纲不藏在悬浮坞里。写作时它和首页同一枚角落按钮，就在纸面左上角，
    // 点开是这一章那一支的思维导图。
    const onOutline = typeof p.onOutline === 'function' ? p.onOutline : null;
    // R246 · C2：纸面左上角同一排的「人物」——整屏人物档案，默认筛本章出场。
    const onCharacters = typeof p.onCharacters === 'function' ? p.onCharacters : null;
    // R16 ③: the lock button lives next to the home button so the writing surface
    // keeps its own controls even when DSH chrome is hidden (immersive).
    const onLock = typeof p.onLock === 'function' ? p.onLock : null;
    // R22: keyboard shortcuts for the two most common structural actions. The
    // editor owns the keystrokes because it has focus; the app owns the actions.
    const onNewChapter = typeof p.onNewChapter === 'function' ? p.onNewChapter : null;
    const onToggleAdvice = typeof p.onToggleAdvice === 'function' ? p.onToggleAdvice : null;
    // R212: 全书搜索归 app 管（它才知道整本书与落库），编辑器只负责把「想要
    // 全书找这个词」这个意图连同当前的查找词递出去。
    const onBookSearch = typeof p.onBookSearch === 'function' ? p.onBookSearch : null;
    /** R212: 从全书搜索跳进来时的那一下（nonce 变一次执行一次）。 */
    const jumpTo = p.jumpTo && p.jumpTo.nonce != null ? p.jumpTo : null;
    // R41 ①: the heading is now the writer's own input. The app owns the row
    // (its list, its database write and the toast on failure); the editor only
    // parses the keystrokes and reports the new string back.
    const onRenameTitle = typeof p.onRenameTitle === 'function' ? p.onRenameTitle : null;
    /** Page width actually applied; immersive mode guarantees a wide canvas. */
    const effPageWidth = immersive ? Math.max(pageWidth, 880) : pageWidth;

    const chapter = p.chapter || null;
    const chapterId = chapter && chapter.id != null ? chapter.id : null;

    // R17 ①: the chapter name is printed as the first line of the manuscript,
    // centred and larger than the body. Declared here (not next to the JSX)
    // because the measuring effects below depend on it.
    //
    // R41 ①: the heading is no longer hidden for placeholder titles. It used to
    // disappear whenever the row said "新章节", which meant the auto-created
    // chapter had no rename entry point at all once you were inside it. Now the
    // block is always mounted and merely dims (data-empty) with a hint, so the
    // first thing a writer can do in a fresh chapter is click the title.
    const chapterTitle = chapter ? String(chapter.title || '').trim() : '';
    const titlePlaceholder = !chapterTitle || isPlaceholderTitle(chapterTitle);

    // ---- caret appearance (R11): width / colour / blink are user settings ----
    // The palette still owns `--nw-caret-color` per theme, so an empty
    // `settings.caretColor` means "follow the theme"; anything else overrides it.
    const caretWidth = clampNum(numOf(settings.caretWidth, 3), 1, 8);
    const caretColor = String(settings.caretColor == null ? '' : settings.caretColor).trim();
    const caretBlink = settings.caretBlink !== false;

    // ---- R46 line focus ------------------------------------------------------
    // Fading everything except the paragraph being written keeps the sentence
    // in front of the eye without touching the manuscript, the theme or the
    // flow of the text.
    //
    // R54: this used to be immersive-only, on the theory that with the shelf
    // and toolbar on screen a fade would "fight the chrome". The writer
    // disagrees — the fade is about the page, not about the chrome, and a
    // manuscript that dims itself around the caret is just as useful with the
    // shelf open. So it now follows the setting alone (`focusDim`, on by
    // default, switchable off in 设置 → 写作), in both modes.
    //
    // R54b: the band was anchored to the MIDDLE of the pane, because following
    // the caret meant a freshly opened chapter lit its first line and left the
    // rest of the page grey.
    //
    // R71 replaces that with the thing the writer actually asked for: "应该凸显
    // 光标所在的段落。光标没聚焦时，所有内容都凸显。" So the band is now the
    // caret's own paragraph, measured from the text (paragraphBoundsAt +
    // measureParagraphBand), and it is parked entirely while the editor is not
    // focused. `focusLines` is gone with the fixed-height band: the band's
    // height is the paragraph's, not a number of lines either side.
    const focusOn = settings.focusDim !== false;
    // Whether the caret has to be pushed into the band (see planBandScroll).
    // This is what typewriter mode has always done, so a writer who turned that
    // off has said "leave my viewport alone" — the fade then simply lights the
    // paragraph and the caret may sit anywhere.
    const focusFollows = focusOn && settings.typewriter !== false;

    const surfaceStyle = {
      '--nw-font': fontFamily,
      '--nw-size': fontSize + 'px',
      '--nw-lh': String(lineHeight),
      '--nw-width': effPageWidth + 'px',
      '--nw-caret-width': caretWidth + 'px',
    };
    if (caretColor) surfaceStyle['--nw-caret-color'] = caretColor;

    // ---- refs (native listeners + api read these, never stale closures) ----
    const taRef = React.useRef(null);
    const surfaceRef = React.useRef(null);
    const scrollRef = React.useRef(null);
    const pageRef = React.useRef(null);
    const titleRef = React.useRef(null);
    // R41 ①: the title last accepted by the app. Escape restores it, and it is
    // reset on every chapter switch so a stale string can never be restored
    // into a different chapter.
    const titleSavedRef = React.useRef('');
    const titleBusyRef = React.useRef(false);
    const stackRef = React.useRef(null);
    const hlRef = React.useRef(null);
    const caretRef = React.useRef(null);
    // The painted thick caret (positioned by paintCaret from measureCaret).
    const cursorRef = React.useRef(null);
    // R46: the two veils that fade everything but the line being written.
    const veilTopRef = React.useRef(null);
    const veilBotRef = React.useRef(null);
    // R253: 渐隐带左右两条边是量着「纸」来的（syncVeilX），不是拿 --nw-width
    // 去减半个面板宽。缓存键是面板宽度，滚动时不必再量。
    const veilXRef = React.useRef({ w: -1, l: '', r: '' });
    // Content-space top of the caret's line, written by every measure pass.
    // Scrolling does not change it, which is what lets a scroll event repaint
    // the fade without measuring anything. -1 means "not measured yet".
    const focusTopRef = React.useRef(-1);
    /**
     * R71: the caret's paragraph, in scroller content coordinates, cached by the
     * measure pass so paintFocus() can run from a scroll listener without
     * measuring anything (a Range per scroll event would force a reflow).
     */
    const paraBandRef = React.useRef(null);
    // Pending frame for that repaint (0 = none queued).
    const focusRafRef = React.useRef(0);
    const findInputRef = React.useRef(null);
    const replaceInputRef = React.useRef(null);

    const propsRef = React.useRef(p);
    propsRef.current = p;
    const cfgRef = React.useRef(null);
    cfgRef.current = { autoSaveMs, typewriterOn, fontSize, lineHeight, focusOn, focusFollows };

    const highlightsRef = React.useRef([]);
    // R47: persistent annotations, kept apart from `highlightsRef` on purpose —
    // the advice panel owns that one and clears it whenever the writer moves on,
    // and it must not be able to wipe the writer's own underlines.
    const marksRef = React.useRef([]);
    // R209: accepted verdicts, each with the chapter text as it was *before* the
    // verdict. Ctrl+Z puts the text back; matching that string is what tells us
    // the writer undid the acceptance and the annotation has to come back too.
    const acceptedUndoRef = React.useRef([]);
    const saveTimerRef = React.useRef(0);
    // rAF handle for the coalesced measure pass (0 = none queued).
    const measureRafRef = React.useRef(0);
    // Safety timer paired with the rAF handle: a throttled frame (hidden tab)
    // still measures within MEASURE_MS, and whichever fires first cancels the
    // other, so one burst of input produces exactly one pass.
    const measureTimerRef = React.useRef(0);
    const measureQueuedRef = React.useRef(false);
    const noticeTimerRef = React.useRef(0);
    const manualAtRef = React.useRef(-1e9);
    // R68/R70: true while the last caret movement came from ArrowLeft /
    // ArrowRight. Unlike manualAtRef it does not freeze the viewport forever —
    // it parks the typewriter and the band together, so arrowing along a line
    // never slides the page, and typing puts both back.
    const arrowNavRef = React.useRef(false);
    // Last time the caret moved because this writer typed here. Distinguishes
    // "someone is writing in this pane" from "this pane is just being watched".
    const typedAtRef = React.useRef(-1e9);
    const expectedScrollTopRef = React.useRef(-1);
    // R107: when two programmatic scrolls land in the same frame (a chapter
    // landing followed by typewriter centring), the browser still delivers a
    // scroll event for the superseded offset. Treating that as a manual scroll
    // parked the typewriter for 800ms, which read as the page jumping up and
    // down while typing. Remember when we last moved the viewport ourselves.
    const programmaticAtRef = React.useRef(-1e9);
    // Cached result of resolveScroller(): the element that really scrolls.
    const scrollerRef = React.useRef(null);
    const scrollerKindRef = React.useRef('self');
    // The element the native scroll/wheel listeners are currently bound to.
    const boundScrollRef = React.useRef(null);
    // Handlers currently bound (created once by the listener effect).
    const scrollHooksRef = React.useRef(null);
    // ResizeObserver watching whichever element currently scrolls.
    const scrollObserverRef = React.useRef(null);
    // Environment signature of the last exact autosize() (viewport, line
    // height, padding, width) plus the last text length: together they decide
    // whether the cheap grow-only path is valid or the full measure is needed.
    const autosizeEnvRef = React.useRef('');
    const autosizeLenRef = React.useRef(-1);
    // The painted caret hides when the whole window loses focus (Alt+Tab) even
    // though the textarea may still be document.activeElement.
    const winFocusedRef = React.useRef(true);
    // R71: whether the manuscript itself has the caret. Unlike winFocusedRef this
    // is about the editor, not the window: clicking a shelf row or the settings
    // dialog takes focus off the textarea and the paragraph fade lifts, so the
    // page reads as plain text again. Tracked as a ref (not state) because
    // paintFocus() runs from listeners that must not schedule a re-render.
    const editorFocusedRef = React.useRef(false);
    const chapterIdRef = React.useRef(null);
    const pendingCenterRef = React.useRef(false);
    const dirtyRef = React.useRef(false);
    const composingRef = React.useRef(false);
    const draggingRef = React.useRef(false);
    /** R52: where the current press started, so a click can be told from a drag. */
    const pointerDownRef = React.useRef(null);
    const valueRef = React.useRef(
      chapter && typeof chapter.content === 'string' ? chapter.content : '',
    );
    const lastSavedRef = React.useRef(valueRef.current);
    // G5: 标注位移已经按哪一份正文报给过 app。它跟着「发起」走，而
    // lastSavedRef 跟着「确认」走；保存失败后再存一次，不能把同一段位移算两遍。
    const marksTextRef = React.useRef(valueRef.current);
    // G1/G5: 保存拆成「已确认落盘」(lastSavedRef) 与「已发起、尚未落定」(saveFlightRef)。
    // 同一时刻只允许一趟在飞；在飞期间来的保存请求排进 saveQueueRef，等前一趟
    // 落定后按最新正文合并再发。在飞期间 dirtyRef 仍是 true，草稿的 base 也只写
    // lastSavedRef，所以关页/切后台照常留草稿，不会再出现「拿没确认的文本当基线」。
    const saveFlightRef = React.useRef(null);
    const saveQueueRef = React.useRef([]);
    const findRef = React.useRef({
      open: false,
      query: '',
      replace: '',
      matches: [],
      index: 0,
      notice: '',
    });
    const apiRef = React.useRef(null);
    /** Last selection payload pushed to the app (dedupe guard). */
    const lastSelRef = React.useRef({ start: -1, end: -1, value: null });
    /** R99: last emitted selection payload's timestamp (typing throttle). */
    const lastSelAtRef = React.useRef(0);
    /** R99: pending trailing selection emit. */
    const selTimerRef = React.useRef(0);
    /** R100: pending caret write (「继续写」 lands where the writer stopped). */
    const caretTimerRef = React.useRef(0);
    /** R103: caret offset still waiting to be brought into view after a chapter swap. */
    const landPendingRef = React.useRef(null);
    /** R103: when a pending landing should stop retrying. */
    const landDeadlineRef = React.useRef(0);
    /** R99: what the highlight mirror was last built from (skip no-op rebuilds). */
    const hlSigRef = React.useRef({ text: null, ranges: '' });
    const [, forceFind] = React.useState(0);
    // Which element class actually scrolls the surface: 'self' | 'ancestor' |
    // 'document'. Mirrored into `data-scroller` for diagnosis; only changes
    // when the host layout changes, so it never re-renders while typing.
    const [scrollerKind, setScrollerKind] = React.useState('self');
    // R248: 纸面滚下去多远。只为「回到开头」那颗按钮的存在与否服务：在章节开头
    // 它不该占地方，滚过一屏才浮出来。阈值按「一屏」算，短章永远不出现。
    const [showToTop, setShowToTop] = React.useState(false);
    // R51: the little card that shows what a line says when the writer clicks
    // it. Reading happens in the writing surface too — that is where the line
    // is, after all — but it is read-only here: 读一遍 is where a note is written.
    const [markView, setMarkView] = React.useState(null);
    const markViewRef = React.useRef(null);
    markViewRef.current = markView;
    /** R203: the card itself, so its real box can be measured after render. */
    const markCardRef = React.useRef(null);
    // R204：卡片从「点开」改成「鼠标聚焦展开、失焦收起」，于是「关」变成一次可以
    // 撤回的计划：指针离开签（或卡片）先记一个 MARK_HOVER_GRACE 的定时器，指针
    // 在这段时间里走进卡片就把定时器撤掉。定时器存在 ref 里，重渲染不丢，也攒不出
    // 第二个——撤掉旧的一定在安排新的之前发生。
    const markCloseTimerRef = React.useRef(0);

    /** R204: cancel a pending collapse (pointer came back, or the card was re-opened). */
    function cancelMarkClose() {
      const timer = markCloseTimerRef.current;
      if (!timer) return;
      markCloseTimerRef.current = 0;
      try {
        window.clearTimeout(timer);
      } catch (err) {
        /* a timer that already fired is not an error */
      }
    }

    /** R204: collapse the card unless the pointer comes back inside MARK_HOVER_GRACE. */
    function scheduleMarkClose(delay) {
      cancelMarkClose();
      const ms = typeof delay === 'number' ? delay : MARK_HOVER_GRACE;
      try {
        markCloseTimerRef.current = window.setTimeout(() => {
          markCloseTimerRef.current = 0;
          closeMarkView();
        }, ms);
      } catch (err) {
        markCloseTimerRef.current = 0;
      }
    }
    // R73：「选中文字 → 修改建议」的那颗小钮。R53 之所以把选字弹条撤掉，是因为
    // 一条三按钮的横条压在正在选的字上面；这一颗只有一个按钮，落在指针松开处的
    // 右下角，选中一消失它就自己走，所以不需要任何关闭动作。
    const [selBtn, setSelBtn] = React.useState(null);
    const selBtnRef = React.useRef(null);
    selBtnRef.current = selBtn;
    /** 页边批注签的容器（.nw-mark-gutter），由 paintGutter() 直接填 DOM。 */
    const gutterRef = React.useRef(null);
    /** R200: 页边签的重画合并到一帧里，避免滚动/测量时连续重建 DOM。 */
    const gutterRafRef = React.useRef(0);

    /** Right-hand blank currently reserved for the floating dock, in px. */
    const dockLaneRef = React.useRef(-1);

    function bumpFind() {
      forceFind((n) => n + 1);
    }

    // ------------------------------------------------------------- geometry --
    /**
     * Finds the element that *actually* scrolls the writing surface.
     *
     * In the shipped host the panel is a flex child with a fixed height, so in
     * theory `.nw-scroll` (overflow-y:auto, min-height:0) is the scroller and
     * this is a one-liner. In practice hosts embed the page in a slot whose
     * height is auto, which makes `.nw-scroll` grow instead of scroll — the
     * wheel then scrolls the nearest ancestor (a shell pane) or the document.
     * Typewriter mode silently did nothing there because all scroll math was
     * pinned to `.nw-scroll`, whose scrollHeight===clientHeight.
     *
     * Order: own scroller → nearest scrollable ancestor → document scroller.
     * The result is cached in scrollerRef and re-resolved by syncScroller()
     * whenever layout can change (ResizeObserver, window resize, chapter swap).
     *
     * @param {boolean} [remeasure] true forces a fresh DOM walk
     * @returns {{el:Element, kind:string}} kind: 'self'|'ancestor'|'document'
     */
    function resolveScroller(remeasure) {
      const cached = scrollerRef.current;
      if (!remeasure && cached && cached.isConnected) {
        return { el: cached, kind: scrollerKindRef.current };
      }
      let el = null;
      let kind = 'self';
      const own = scrollRef.current;
      if (own) {
        // +2 absorbs sub-pixel rounding (zoom, fractional DPR).
        if (own.scrollHeight > own.clientHeight + 2) {
          el = own;
        } else {
          // Walk every ancestor up to (but excluding) the root element. `body`
          // is included on purpose: a host that puts overflow:auto there makes
          // it the real port, and skipping it would waste the walk. The root
          // (html) is covered by the scrollingElement fallback below.
          const root = (own.ownerDocument || document).documentElement;
          let node = own.parentElement;
          while (node && node !== root) {
            const oy = window.getComputedStyle(node).overflowY;
            const scrollable = oy === 'auto' || oy === 'scroll' || oy === 'overlay';
            if (scrollable && node.scrollHeight > node.clientHeight + 2) {
              el = node;
              kind = 'ancestor';
              break;
            }
            node = node.parentElement;
          }
        }
      }
      if (!el) {
        el = document.scrollingElement || document.documentElement;
        kind = 'document';
      }
      scrollerRef.current = el;
      scrollerKindRef.current = kind;
      return { el, kind };
    }

    /** Re-resolves the scroller and rebinds native listeners when it changed. */
    function syncScroller() {
      const prev = scrollerRef.current;
      const next = resolveScroller(true).el;
      if (surfaceRef.current) {
        const kind = scrollerKindRef.current;
        if (surfaceRef.current.getAttribute('data-scroller') !== kind) {
          surfaceRef.current.setAttribute('data-scroller', kind);
        }
      }
      if (prev !== next) {
        if (scrollHooksRef.current) bindScrollHooks();
        const observer = scrollObserverRef.current;
        if (observer && next) {
          try {
            observer.disconnect();
            observer.observe(next);
          } catch (err) {
            /* detached node */
          }
        }
        // Re-render once so the `data-scroller` attribute is in React's tree
        // too (otherwise React could later clobber it). Layout-only event.
        if (scrollerKind !== scrollerKindRef.current) setScrollerKind(scrollerKindRef.current);
      }
      return next;
    }

    /**
     * Re-resolves the scroller and asks for a re-measure, requesting a re-centre
     * only when the scrolling element's identity changed.
     *
     * A layout flip (host panel gains/loses its fixed height, immersive mode
     * hides a column, the window crosses its breakpoint) moves scrolling to a
     * different element. The old scrollTop means nothing for the new port, so
     * in typewriter mode the caret line can land far away from the middle and
     * stay there until the next keystroke — the "typewriter does nothing"
     * report, again. Re-centring here is safe: planCaretScroll() still refuses
     * while the user is dragging a selection or inside the manual-scroll window.
     *
     * The very first resolution (prev == null, mount) never centres: opening a
     * chapter must show it from the top, not jump to the middle.
     */
    function syncScrollerAndMeasure() {
      const prev = scrollerRef.current;
      const first = prev == null;
      syncScroller();
      const moved = !first && scrollerRef.current !== prev;
      // The dock lane depends on the pane geometry, which just changed.
      invalidateAutosize();
      const laneChanged = applyDockLane();
      // A lane change rewraps the column, so the caret line moved: re-centre.
      // On the very first resolution the chapter must still open at the top.
      scheduleMeasure(!first && (moved || laneChanged));
    }

    /** (Re)binds wheel/touchmove/scroll to the element that really scrolls. */
    function bindScrollHooks() {
      const hooks = scrollHooksRef.current;
      if (!hooks) return;
      const prev = boundScrollRef.current;
      if (prev) {
        prev.removeEventListener('wheel', hooks.wheel, { passive: true });
        prev.removeEventListener('touchmove', hooks.touchmove, { passive: true });
        prev.removeEventListener('scroll', hooks.scroll, { passive: true });
      }
      const next = scrollerRef.current;
      if (next) {
        next.addEventListener('wheel', hooks.wheel, { passive: true });
        next.addEventListener('touchmove', hooks.touchmove, { passive: true });
        next.addEventListener('scroll', hooks.scroll, { passive: true });
      }
      boundScrollRef.current = next;
    }

    function lineHeightPx() {
      const ta = taRef.current;
      const cfg = cfgRef.current || {};
      if (ta) {
        const cs = window.getComputedStyle(ta);
        const lh = parseFloat(cs.lineHeight);
        if (Number.isFinite(lh) && lh > 0) return lh;
        const fs = parseFloat(cs.fontSize);
        if (Number.isFinite(fs) && fs > 0) {
          return fs * numOf(cfg.lineHeight, 2);
        }
      }
      return numOf(cfg.fontSize, 20) * numOf(cfg.lineHeight, 2);
    }

    /**
     * Baseline vertical page padding (2 x --nw-pad-y), excluding the typewriter
     * room. Used for the textarea's minimum height so the writing surface keeps
     * filling the screen while typewriter mode is on.
     */
    function pageBasePadY() {
      const s = surfaceRef.current;
      let one = 56;
      if (s) {
        const n = parseFloat(window.getComputedStyle(s).getPropertyValue('--nw-pad-y'));
        if (Number.isFinite(n) && n >= 0) one = n;
      }
      return one * 2;
    }

    /**
     * Space the chapter heading takes above the first text line, in px.
     *
     * Measured from the heading itself (height + its bottom margin) rather than
     * from the page's top edge: the page padding already contains the typewriter
     * room, so deriving it that way would be circular. It is real content, so
     * both the room and the textarea's minimum height have to discount it —
     * otherwise the first line can never reach the middle and a short chapter
     * grows a scrollbar it does not need.
     */
    function chapterTitleH() {
      const el = titleRef.current;
      if (!el) return 0;
      const rect = el.getBoundingClientRect();
      if (!rect || !Number.isFinite(rect.height) || rect.height <= 0) return 0;
      let marginBottom = 0;
      try {
        marginBottom = parseFloat(window.getComputedStyle(el).marginBottom) || 0;
      } catch (ignored) {
        marginBottom = 0;
      }
      return rect.height + marginBottom;
    }

    /**
     * Blank scroll room needed above the first line and below the last one so
     * the caret line can reach the vertical middle anywhere in the document.
     *
     * Without it scrollTop clamps at 0 / maxScrollTop near the document edges
     * and typewriter mode visibly does nothing — which is precisely where a
     * writer spends most of their time (end of the chapter).
     */
    function typewriterRoom(view) {
      const cfg = cfgRef.current || {};
      if (cfg.typewriterOn === false) return 0;
      const v = view || resolveScroller(false);
      const sc = v && v.el;
      const viewH = (sc && sc.clientHeight) || window.innerHeight || 0;
      if (!viewH) return 0;
      const lh = lineHeightPx();
      // padTop (= padY + room + heading) must be >= viewH/2 - lh/2 for the first
      // line to reach the middle; +2px absorbs rounding.
      const head = chapterTitleH();
      return Math.max(0, Math.ceil(viewH / 2 - lh / 2 - pageBasePadY() / 2 - head) + 2);
    }

    /**
     * Cheap promotion from a fallback scroller back to `.nw-scroll`.
     *
     * resolveScroller() caches its answer and the cache cannot notice that the
     * writing column just grew taller than the panel: at that moment the DOM
     * element for `.nw-scroll` did not resize (its *content* did), so the
     * ResizeObserver stays silent. Without this check a fresh, short chapter
     * resolves to the document scroller and keeps it after the first wrapped
     * line — which is exactly when typewriter mode appears to do nothing.
     *
     * Cost: one scrollHeight read that the frame needs anyway; the full walk
     * only runs on the transition.
     */
    function upgradeScrollerIfNeeded() {
      if (scrollerKindRef.current === 'self') return;
      const own = scrollRef.current;
      if (!own || !own.isConnected) return;
      if (own.scrollHeight > own.clientHeight + 2) syncScroller();
    }

    /**
     * Reserves just enough right-hand blank to satisfy the dock rule.
     *
     * The floating dock is pinned to the bottom-right of the writing pane and
     * hovers over the surface, so the last glyph of any line must stay
     * DOCK_CLEAR_PX clear of the pane's right edge (CONTRACT-R3 section 7).
     * A centred narrow page usually leaves that much blank on its own; only
     * when the pane comes close to the page width does the text column have to
     * give up part of its measure. Deriving the lane from measured geometry
     * (rather than a media query) keeps it correct when the sidebar opens,
     * immersive mode hides chrome, or pageWidth changes in settings.
     *
     * Cost: two rect reads, and only on layout events (resize, scroller
     * identity change, typography change) — never from the typing path.
     *
     * @returns {boolean} true when the lane changed (re-wrap + re-measure)
     */
    function applyDockLane() {
      const s = surfaceRef.current;
      const page = pageRef.current;
      if (!s) return false;
      // Read "immersive" off the rendered attribute rather than the closure:
      // this function is also called from callbacks created on the first render
      // (ResizeObserver, the periodic recheck), and those would keep a stale
      // value after the user toggles immersive mode.
      const imm = s.getAttribute('data-immersive') === '1';
      // R220: the only floating thing on that edge is the dock now, so the
      // clearance requirement is the dock rule itself.
      const clearPx = DOCK_CLEAR_PX;
      // R251: 窄面板上工具坞是底栏（没有 .nw-dock-fab），它不压在右侧，右侧就
      // 不需要让出 88px。原先不看 DOM 一律按 88px 算：390px 的手机上正文列只剩
      // 214px，一行十个字。把车道交回样式表（98h-mobile.js 在 ≤560px 容器里给 0px），
      // 桌面与平板仍然是 88px 的老规则。
      const hasFab = !!s.querySelector('.nw-dock-fab');
      if (!page || imm || !hasFab) {
        // -1 means "no inline lane": the stylesheet owns --nw-gutter-x (40px on
        // the baseline surface, 0px / 48px inside the immersive rules).
        if (dockLaneRef.current === -1) return false;
        dockLaneRef.current = -1;
        // Hand the lane back to the stylesheet instead of pinning it to 0: the
        // immersive paddings (96px on desktop, 40 + 48px on a small host) are
        // already sized to satisfy the same clearance rule, and an inline 0px
        // would override the small-screen rule and let the dock cover a line.
        s.style.removeProperty('--nw-gutter-x');
        return true;
      }
      const cs = window.getComputedStyle(s);
      const padX = parseFloat(cs.getPropertyValue('--nw-pad-x'));
      const base = Number.isFinite(padX) ? padX : 48;
      // The pane's usable right edge: .nw-scroll's client box excludes the
      // vertical scrollbar, which the dock itself floats over.
      let paneRight = s.getBoundingClientRect().right;
      const own = scrollRef.current;
      if (own && own.clientWidth) {
        const r = own.getBoundingClientRect();
        paneRight = r.left + (own.clientLeft || 0) + own.clientWidth;
      }
      const pageRight = page.getBoundingClientRect().right;
      const blank = Math.max(0, paneRight - pageRight);
      // Lane is the *extra* right padding the text needs beyond --nw-pad-x so
      // that blank + padX + lane >= 88. It is written inline even when it is 0:
      // a wider pane must give the text more room, and letting a wider pane
      // fall back to the stylesheet's default lane would instead narrow it.
      const need = Math.max(0, Math.ceil(clearPx - blank - base));
      if (need === dockLaneRef.current) return false;
      dockLaneRef.current = need;
      s.style.setProperty('--nw-gutter-x', need + 'px');
      // R253: the lane moves the sheet, so the fade band's edges are stale.
      veilXRef.current.w = -1;
      return true;
    }

    /**
     * Publishes the room as a CSS variable. Returns true when it changed, in
     * which case the caller must measure *after* this write so the caret math
     * sees the new page padding in the same frame.
     */
    function applyTypewriterRoom(view) {
      const s = surfaceRef.current;
      if (!s) return false;
      const next = typewriterRoom(view) + 'px';
      const prev = s.style.getPropertyValue('--nw-tw-room');
      if (prev === next) return false;
      s.style.setProperty('--nw-tw-room', next);
      return true;
    }

    /**
     * Grows the textarea to its full content height so the outer column rolls.
     *
     * Split into a read phase and a write phase (see refresh) so a frame never
     * interleaves measurements with style writes — each such write forces a
     * synchronous re-layout. Two fast paths keep typing cheap:
     *  - `overflow:hidden` means textarea.scrollHeight reports the *content*
     *    height even when the box is taller, so growing (the common case while
     *    typing: a new wrapped line every few dozen characters) needs one read
     *    and at most one rare style write;
     *  - the "measure with height:auto" dance (two forced reflows) only runs
     *    when the text got shorter or the layout environment changed, i.e. on
     *    deletion, undo, resize, font change or chapter switch.
     *
     * @returns {{h:number}|null} height to write in the write phase (null = none)
     */
    function autosizeRead(view) {
      const ta = taRef.current;
      const v = view || resolveScroller(false);
      const sc = v && v.el;
      if (!ta || !sc) return null;
      // The textarea's minimum height keeps it filling the viewport even when
      // the document is short; it must be based on the *base* page padding, not
      // on the typewriter room (which is blank space the caret can scroll into,
      // not part of the writing column).
      const padY = pageBasePadY();
      const lh = lineHeightPx();
      const viewH = sc.clientHeight || 0;
      // R17 ①: the heading above the first line is real content — the textarea
      // only has to fill what is left of the viewport after it, otherwise a
      // short chapter scrolls even though everything already fits.
      const head = chapterTitleH();
      const minH = Math.max(lh * 3, viewH - padY - head);
      const env = [viewH, lh, padY, head, ta.clientWidth, typewriterRoom(v)].join('|');
      const envChanged = env !== autosizeEnvRef.current;
      autosizeEnvRef.current = env;
      const len = ta.value.length;
      const prevLen = autosizeLenRef.current;
      autosizeLenRef.current = len;
      const curH = parseFloat(ta.style.height) || 0;

      if (!envChanged && curH > 0 && len >= prevLen) {
        // `overflow:hidden` makes the textarea report its real content height:
        // no scrollbar means the content still fits and nothing has to change.
        if (ta.scrollHeight <= ta.clientHeight + 1) return null;
        // R107: one line of slack. A caret on a freshly wrapped (or trailing
        // empty) line can sit a few pixels below scrollHeight's last line box;
        // the browser then scrolls the textarea itself to reveal it, and the
        // text visibly jumps up before the next pass resets it.
        return { h: Math.max(ta.scrollHeight + 2 + lh, minH) };
      }

      // The "height:auto" dance is what makes an exact measurement possible,
      // but it momentarily collapses the writing column to one line. If the
      // column was scrolled, the browser silently clamps scrollTop to 0 (no JS
      // write is involved, so no guard can predict it); every rect measured
      // afterwards would then belong to a viewport that is no longer where the
      // user is looking, and the resulting scroll event reads as "manual" and
      // parks typewriter mode for TYPEWRITER_RESUME_MS. Restore the offset —
      // and claim it, so the scroll event is not mistaken for a user scroll —
      // before the caret measurement of this very frame runs.
      const prevStyle = ta.style.height;
      const savedTop = sc.scrollTop || 0;
      ta.style.height = 'auto';
      const contentH = ta.scrollHeight;
      ta.style.height = prevStyle;
      if (savedTop > 0 && Math.abs((sc.scrollTop || 0) - savedTop) > 2) {
        sc.scrollTop = savedTop;
        expectedScrollTopRef.current = sc.scrollTop || 0;
      }
      return { h: Math.max(contentH + 2 + lh, minH) };
    }

    /** Write phase of the height fix (never mixed with reads). */
    function autosizeWrite(h) {
      const ta = taRef.current;
      if (!ta || !h) return;
      // R107: if the browser already scrolled the textarea internally to keep
      // the caret visible, the box is exactly that many pixels too short. Grow
      // it by that much; resetting the offset alone made the text snap back and
      // forth once per keystroke.
      const swallowed = ta.scrollTop || 0;
      const next = h.h + (swallowed > 0 ? swallowed : 0) + 'px';
      if (ta.style.height !== next) ta.style.height = next;
      if (ta.scrollTop !== 0) ta.scrollTop = 0;
    }

    /** Forces the next autosize to take the exact (two-reflow) path. */
    function invalidateAutosize() {
      autosizeEnvRef.current = '';
      autosizeLenRef.current = -1;
    }

    /** Full pass (read+write) kept for the imperative call sites. */
    function autosize() {
      autosizeWrite(autosizeRead());
    }

    /**
     * Locates the visual line of `offset` (0..value.length).
     *
     * The measuring mirror has exactly the textarea's font/size/line-height,
     * width, padding, white-space:pre-wrap and word-break, so it wraps at the
     * same points as the real text.
     *
     * R69: the mirror holds the prefix in a text node followed by a <span>
     * carrying the *rest* of the value, and the caret is the span's first client
     * rect. An earlier version put a zero-width inline-block marker after the
     * prefix, which was wrong at every soft wrap: a zero-width box can always
     * squeeze onto the previous line's leftover space, so at a wrap boundary the
     * marker reported the end of line N while the real caret sits at the start
     * of line N+1 — measured as exactly one line and one line's width of error
     * (+208px x, -28px y at a 13-glyph line). That is the "一格跨过标点和一个
     * 汉字" report. A span with real text cannot squeeze, so its first rect is
     * the caret. Verified against the browser's own selection highlight at 322
     * offsets across 8 cases (both alignments, blank lines, trailing newline):
     * 100% within 1px, max 0.3px horizontal, 0.5px vertical.
     *
     * The mirror is updated *incrementally*: typing appends to the previous
     * prefix, so we rewrite the prefix text node and the span's tail instead of
     * rebuilding nodes per keystroke (the dominant cost when typing fast).
     *
     * @param {number} offset caret offset in the buffer
     * @param {{el:Element, kind:string}} [view] resolved scroller (read phase)
     * @returns {{top:number, height:number, left:number, lineTop:number}|null}
     *   top: caret line box in scroller content coordinates (scroll math)
     *   left/lineTop: caret position inside .nw-stack (thick cursor math)
     */
    function measureCaret(offset, view) {
      const ta = taRef.current;
      const mir = caretRef.current;
      const v = view || resolveScroller(false);
      const sc = v && v.el;
      if (!ta || !mir || !sc) return null;
      const text = ta.value;
      const at = clampNum(Math.round(numOf(offset, ta.selectionStart || 0)), 0, text.length);
      const prefix = text.slice(0, at);
      // The tail must never be empty or the span would have no line box at all
      // (an empty inline has zero height and reports a 0-height rect).
      const rest = text.slice(at) || '\u200b';

      const prev = mir.__nwPrefix;
      let span = mir.__nwRest;
      const reusable =
        span && typeof prev === 'string' && (prev === prefix || prefix.indexOf(prev) === 0);
      if (reusable) {
        // Typing / one arrow key: only the two text runs change, the nodes stay.
        const first = mir.firstChild;
        if (first && first.nodeType === 3) first.nodeValue = prefix;
        else if (prefix) mir.insertBefore(document.createTextNode(prefix), span);
        span.textContent = rest;
      } else {
        clearNode(mir);
        if (prefix) mir.appendChild(document.createTextNode(prefix));
        span = document.createElement('span');
        span.className = 'nw-caret-rest';
        span.textContent = rest;
        mir.appendChild(span);
        mir.__nwRest = span;
      }
      mir.__nwPrefix = prefix;

      // The span begins exactly at the caret and carries the rest of the
      // manuscript, which is what keeps the mirror's line breaking (and, under
      // text-align:justify, its line stretching) identical to the textarea's.
      // Its first client rect is therefore the caret.
      const rects = span.getClientRects();
      const rect = rects.length ? rects[0] : span.getBoundingClientRect();
      const mirRect = mir.getBoundingClientRect();
      const height = lineHeightPx();
      // A rect on an inline span reports the content box, not the line box; the
      // caret is painted at full line-height, so lift the top by half-leading.
      const halfLead = Math.max(0, (height - rect.height) / 2);
      const left = rect.left - mirRect.left;
      const lineTop = rect.top - mirRect.top - halfLead;
      if (v.kind === 'document') {
        return { top: rect.top - halfLead + (sc.scrollTop || 0), height, left, lineTop };
      }
      const scRect = sc.getBoundingClientRect();
      return {
        top: rect.top - halfLead - scRect.top + (sc.scrollTop || 0),
        height,
        left,
        lineTop,
      };
    }

    // --------------------------------------------------------------- scroll --
    function maxScrollTopOf(el) {
      if (!el) return 0;
      const max = el.scrollHeight - el.clientHeight;
      // For the document element the visible height can be the viewport even
      // when clientHeight reports 0 in quirks-ish embedding contexts.
      if (max > 0) return max;
      return el === (document.scrollingElement || document.documentElement)
        ? Math.max(0, el.scrollHeight - (window.innerHeight || el.clientHeight || 0))
        : 0;
    }

    function maxScrollTop() {
      return maxScrollTopOf((resolveScroller(false) || {}).el);
    }

    /**
     * Computes the scrollTop a caret position needs (read phase, no writes).
     *
     * `getM` is an optional lazy accessor for a caret measurement shared with
     * the thick-cursor paint: one refresh pass must measure the mirror only
     * once, and only when either consumer actually needs it.
     */
    function caretScrollTop(mode, view, getM) {
      const v = view || resolveScroller(false);
      const sc = v && v.el;
      const ta = taRef.current;
      if (!sc || !ta) return null;
      const m = getM ? getM() : measureCaret(ta.selectionStart || 0, v);
      if (!m) return null;
      const viewH = sc.clientHeight || window.innerHeight || 0;
      if (mode === 'center') {
        const centered = m.top + m.height / 2 - viewH / 2;
        // Typewriter mode pads the page by half a viewport so *any* line —
        // including the first one — can be scrolled to the middle. Centring a
        // caret that sits on the first line therefore resolves to scrollTop 0,
        // which drops that line halfway down an otherwise blank pane: that is
        // the "打开小说，首行从中间开始" report. It kept coming back because
        // the chapter-switch effect scrolls to `room` and any later re-centre
        // (onSelect fires when the effect re-sets the selection, onFocus, the
        // 1.5 s scroller recheck) undid it.
        //
        // `room` is by definition the offset that puts line one back on its
        // normal page margin, so it is also the floor for centring: the head of
        // a chapter can never scroll above the head of the pane. Deeper carets
        // are unaffected (their centred offset is already larger than room),
        // and with typewriter off room is 0, so nothing changes there either.
        const floor = typewriterRoom(v);
        const target = centered < floor ? floor : centered;
        // R107: never re-scroll for a sub-line difference. Rect rounding and
        // the +2px room correction made every keystroke request a slightly
        // different offset; writing it each frame read as the text trembling
        // up and down. Half a line is invisible, so it is a safe dead zone.
        const current = sc.scrollTop || 0;
        if (Math.abs(target - current) < Math.max(1, lineHeightPx() * 0.5)) return null;
        return target;
      }
      const pad = Math.max(28, m.height);
      const viewTop = sc.scrollTop || 0;
      const viewBottom = viewTop + viewH;
      if (m.top - pad < viewTop) return m.top - pad;
      if (m.top + m.height + pad > viewBottom) return m.top + m.height + pad - viewH;
      return null; // already visible: do not touch the viewport at all
    }

    /** Sets scrollTop and marks it as script-driven (so it is not "manual"). */
    function setScrollTop(value, view) {
      const v = view || resolveScroller(false);
      const sc = v && v.el;
      if (!sc) return;
      const target = clampNum(numOf(value, 0), 0, maxScrollTopOf(sc));
      // Remember the exact offset we asked for; the scroll listener compares
      // against it instead of using a timing window, which is far more robust
      // than guessing how many milliseconds the async scroll event takes.
      expectedScrollTopRef.current = target;
      programmaticAtRef.current = nowMs();
      const prev = sc.scrollTop;
      sc.scrollTop = target;
      // Browsers clamp fractional scroll offsets; remember the real value so a
      // scroll event landing on it is never mistaken for manual scrolling.
      if (sc.scrollTop !== prev) expectedScrollTopRef.current = sc.scrollTop;
    }

    function centerCaret() {
      const target = caretScrollTop('center');
      if (target == null) return;
      setScrollTop(target);
    }

    function ensureCaretVisible() {
      const target = caretScrollTop('nearest');
      if (target == null) return;
      setScrollTop(target);
    }

    function scrollOffsetToCenter(offset) {
      const v = resolveScroller(false);
      const sc = v && v.el;
      if (!sc) return;
      // R103: a zero-height pane (still laying out, or hidden) would centre
      // against a viewport of 0 and park the caret on the top edge — the text
      // before it then sits above the fold and looks like it vanished. Wait
      // for a real viewport; the pending landing retries on the next pass.
      const viewH = sc.clientHeight || 0;
      if (viewH <= 0) return;
      const m = measureCaret(offset, v);
      if (!m) return;
      setScrollTop(m.top + m.height / 2 - viewH / 2, v);
    }

    /**
     * R103: finish a pending chapter landing inside the normal measure pass.
     * The pane can report a zero-height scroller on its first paint, so a
     * single scroll lands at 0 and the last line only appeared after a click.
     * While an offset is pending, every layout change re-fixes the height,
     * re-scrolls and checks the caret really is inside the viewport; the
     * moment the writer moves the caret themselves, we stop.
     */
    function settleLanding(view) {
      const target = landPendingRef.current;
      if (target == null) return;
      // Give up after a few seconds so a pane that never reports a real
      // viewport cannot keep the measure pass re-fixing itself forever.
      if (Date.now() > landDeadlineRef.current) {
        landPendingRef.current = null;
        return;
      }
      const ta = taRef.current;
      const v = view || resolveScroller(false);
      const sc = v && v.el;
      if (!ta || !sc) return;
      if ((sc.clientHeight || 0) <= 0) return;
      if ((ta.selectionStart || 0) !== target) {
        landPendingRef.current = null;
        return;
      }
      // R105: do not redo the autosize dance here. `refresh` already wrote the
      // height for this pass; measuring again with height:auto collapsed the
      // column for a frame on every retry, which read as the page shaking
      // while typing. With a real viewport, a gentle "nearest" scroll is
      // enough to bring the caret back on screen.
      ensureCaretVisible();
      const m = measureCaret(target, v);
      if (!m) return;
      const top = sc.scrollTop || 0;
      const bottom = top + (sc.clientHeight || 0);
      if (m.top >= top - 2 && m.top + m.height <= bottom + 2) {
        landPendingRef.current = null;
      }
    }

    // ------------------------------------------------------------ selection --
    function emitSelection() {
    const cb = propsRef.current.onSelectionChange;
    const ta = taRef.current;
    let value = '';
    let start = 0;
    let end = 0;
    if (ta) {
      value = ta.value;
      start = ta.selectionStart || 0;
      end = ta.selectionEnd || 0;
    }
    // Cheap dedupe: this fires on every throttled measurement during typing.
    // Re-emitting an identical payload would re-render the whole App tree
    // (shelf included) dozens of times per second for no visual change.
    if (
      start === lastSelRef.current.start &&
      end === lastSelRef.current.end &&
      value === lastSelRef.current.value
    ) {
      return;
    }
    // R99: typing changes both the caret and the text, so the dedupe above never
    // caught it and the App re-rendered on every keystroke. Cap the push rate;
    // a trailing timer makes sure the final state still lands.
    const now = Date.now();
    if (now - lastSelAtRef.current < SEL_EMIT_MS) {
      if (!selTimerRef.current) {
        selTimerRef.current = setTimeout(() => {
          selTimerRef.current = 0;
          if (taRef.current) emitSelection();
        }, SEL_EMIT_MS);
      }
      return;
    }
    if (selTimerRef.current) {
      clearTimeout(selTimerRef.current);
      selTimerRef.current = 0;
    }
    lastSelAtRef.current = now;
    lastSelRef.current = { start, end, value };
    if (typeof cb !== 'function') return;
    const words = countWordsOf(value);
    const lc = lineColOf(value, start);
    const info = {
      // CONTRACT §5 / lead addendum: { start, end, line, col, wordCount, selected }
      start,
      end,
      line: lc.line,
      col: lc.col,
      wordCount: words,
      selected: end - start,
      // Extra aliases kept for older call sites.
      words,
      chars: value.length,
      selStart: start,
      selEnd: end,
    };
    try {
      cb(info);
    } catch (err) {
      /* a parent-side bug must never break typing */
    }
    // R100: remember where the writer is, so 「继续写」 opens on this sentence.
    if (caretTimerRef.current) clearTimeout(caretTimerRef.current);
    caretTimerRef.current = setTimeout(() => {
      caretTimerRef.current = 0;
      const ta2 = taRef.current;
      if (ta2) writeCaret(chapterIdRef.current, ta2.selectionStart || 0);
    }, CARET_SAVE_MS);
  }

    /** R100: write the caret now (unload, hidden tab, chapter switch, save). */
    function flushCaretNow() {
      if (caretTimerRef.current) {
        clearTimeout(caretTimerRef.current);
        caretTimerRef.current = 0;
      }
      const ta = taRef.current;
      if (ta) writeCaret(chapterIdRef.current, ta.selectionStart || 0);
    }

    // ------------------------------------------------------------ highlight --
    function rebuildHighlights() {
      const hl = hlRef.current;
      const ta = taRef.current;
      if (!hl || !ta) return;
      const text = ta.value;
      const ranges = [];
      const ext = highlightsRef.current || [];
      for (let i = 0; i < ext.length; i += 1) {
        const r = ext[i];
        if (!r) continue;
        const s = clampNum(numOf(r.start, 0), 0, text.length);
        const e = clampNum(numOf(r.end, s), s, text.length);
        if (e > s) {
          ranges.push({
            start: s,
            end: e,
            id: r.id,
            active: !!r.active,
            kind: 'hl',
            // R47: the mark's type decides how it is drawn (underline / strike /
            // comment). Unknown or missing types fall back to the plain
            // highlight the advice panel has always used.
            mark: MARK_CLASS[r.mark] ? r.mark : '',
          });
        }
      }
      const f = findRef.current;
      if (f.open && f.matches && f.matches.length) {
        for (let i = 0; i < f.matches.length; i += 1) {
          const m = f.matches[i];
          if (m.end > m.start) {
            ranges.push({ start: m.start, end: m.end, active: i === f.index, kind: 'find' });
          }
        }
      }
      const own = marksRef.current || [];
      for (let i = 0; i < own.length; i += 1) {
        const r = own[i];
        if (!r) continue;
        const s = clampNum(numOf(r.start, 0), 0, text.length);
        const e = clampNum(numOf(r.end, s), s, text.length);
        if (e > s) {
          ranges.push({
            start: s,
            end: e,
            id: r.id,
            active: !!r.active,
            kind: 'hl',
            mark: MARK_CLASS[r.kind] ? r.kind : 'underline',
          });
        }
      }
      // R99: this runs in the write phase of every refresh — including scroll,
      // resize and plain caret moves, where neither the text nor the marks
      // changed. Rebuilding the whole mirror then threw away thousands of DOM
      // nodes per frame; compare what it would be built from first.
      const sig = ranges
        .map((r) => `${r.start}:${r.end}:${r.id == null ? '' : r.id}:${r.active ? 1 : 0}:${r.kind}:${r.mark || ''}`)
        .join('|');
      if (text === hlSigRef.current.text && sig === hlSigRef.current.ranges) return;
      hlSigRef.current = { text, ranges: sig };
      if (!ranges.length) {
        if (hl.firstChild) clearNode(hl);
        paintGutter();
        return;
      }
      ranges.sort((a, b) => a.start - b.start || a.end - b.end);
      // R105: the mirror is what keeps marks glued to the right glyphs, so its
      // text has to follow every keystroke. Rebuilding it (clear + thousands of
      // fresh nodes) let Chromium composite an empty layer for a frame now and
      // then — the page looked like it was blinking while typing. Describe the
      // next tree first; when the node structure is unchanged (the common case:
      // typing in a plain run of text) update the text in place instead.
      const parts = [];
      let pos = 0;
      for (let i = 0; i < ranges.length; i += 1) {
        const r = ranges[i];
        const s = Math.max(pos, r.start);
        if (r.end <= s) continue;
        if (s > pos) parts.push({ mark: false, text: text.slice(pos, s) });
        parts.push({
          mark: true,
          text: text.slice(s, r.end),
          cls: (r.kind === 'find' ? 'nw-find-hit' : 'nw-hl-mark') + (r.mark ? ' nw-mark-' + r.mark : ''),
          active: !!r.active,
          id: r.id === undefined || r.id === null ? null : String(r.id),
        });
        pos = r.end;
      }
      if (pos < text.length) parts.push({ mark: false, text: text.slice(pos) });
      const kids = hl.childNodes;
      let same = kids.length === parts.length;
      if (same) {
        for (let i = 0; i < parts.length; i += 1) {
          const node = kids[i];
          const part = parts[i];
          if (!part.mark) {
            if (node.nodeType !== 3) {
              same = false;
              break;
            }
            continue;
          }
          if (node.nodeType !== 1 || node.tagName !== 'MARK') {
            same = false;
            break;
          }
          if (node.className !== part.cls) {
            same = false;
            break;
          }
          if ((node.getAttribute('data-active') === '1') !== part.active) {
            same = false;
            break;
          }
          if (node.getAttribute('data-id') !== part.id) {
            same = false;
            break;
          }
        }
      }
      if (same) {
        for (let i = 0; i < parts.length; i += 1) {
          const node = kids[i];
          const part = parts[i];
          if (part.mark) {
            if (node.textContent !== part.text) node.textContent = part.text;
          } else if (node.nodeValue !== part.text) {
            node.nodeValue = part.text;
          }
        }
      } else {
        const frag = document.createDocumentFragment();
        for (let i = 0; i < parts.length; i += 1) {
          const part = parts[i];
          if (!part.mark) {
            frag.appendChild(document.createTextNode(part.text));
            continue;
          }
          const el = document.createElement('mark');
          el.className = part.cls;
          if (part.active) el.setAttribute('data-active', '1');
          if (part.id !== null) el.setAttribute('data-id', part.id);
          el.textContent = part.text;
          frag.appendChild(el);
        }
        clearNode(hl);
        hl.appendChild(frag);
      }
      // R53：正文重建完之后画页边签。签不挂在字上，所以正文怎么切分都不影响它。
      paintGutter();
    }

    // ------------------------------------------------------------- refresh --
    function isManuallyScrolling() {
      return nowMs() - manualAtRef.current < TYPEWRITER_RESUME_MS;
    }
    /**
     * R68/R70: true while the caret's most recent movement came from a
     * horizontal arrow. Sticky on purpose — no timer. A window-based flag made
     * the page re-centre once every timer expiry while the writer was reading
     * and arrowing slowly, which reads as the page breathing up and down.
     * Cleared by anything that is genuinely writing (handleInput) or by a
     * click that relocates the caret.
     */
    function isCaretNavEasing() {
      return arrowNavRef.current === true;
    }

    /**
     * Scroll policy.
     *
     * `wantCenter` means the caret actually moved or the text changed, so the
     * caret is what the writer is looking at right now. Layout-only refreshes
     * (resize, theme change, chapter load) pass false and never move the
     * viewport.
     *
     * While the user is moving the viewport by hand the typewriter is parked:
     * a layout refresh then does nothing at all (so it can never drag the view
     * back), and only a real caret/text change is allowed to pull the caret
     * into view — otherwise typing would insert text off-screen. After 800 ms
     * without further manual scrolling the next input centres the caret again.
     *
     * Read phase: returns the scrollTop the caret needs, or null to leave the
     * viewport completely alone. All writes happen later in the frame.
     */
    /**
     * R71: the paragraph that contains `at`.
     *
     * R71c: a paragraph is what the writer says it is — it **starts with two
     * spaces** (ASCII or full-width). Everything after that line belongs to it
     * until the next line that also starts with two spaces, so a paragraph that
     * was hard-wrapped across several lines is lit as one block, and the visual
     * extent still comes from a character Range (see measureParagraphBand), so
     * soft-wrapped lines are included too.
     *
     * Chapters written one-line-per-paragraph without indentation fall back to
     * one line = one paragraph, which is the same answer when every line is a
     * paragraph.
     *
     * R71b history: an earlier version grouped non-blank lines between blank
     * lines. That collapsed whole chapters — a title line followed by a blank
     * line made every body line one contiguous block — reported as「鼠标聚焦时，
     * 其他段落并没有变浅」.
     *
     * A blank line is its own paragraph, so the writer can see the gap they just
     * made, and a paragraph never reaches across one.
     *
     * @returns {{start:number, end:number}} character offsets, `end` exclusive
     */
    function paragraphBoundsAt(text, at) {
      const n = text.length;
      const pos = clampNum(Math.round(numOf(at, 0)), 0, n);
      const lines = [];
      let from = 0;
      for (;;) {
        const nl = text.indexOf('\n', from);
        const to = nl < 0 ? n : nl;
        lines.push([from, to]);
        if (nl < 0) break;
        from = nl + 1;
      }
      const slice = (i) => text.slice(lines[i][0], lines[i][1]);
      const blank = (i) => /^[ \t\u3000]*$/.test(slice(i));
      // R71c: two leading spaces mark the start of a paragraph.
      const starts = (i) => /^[ \t\u3000]{2}/.test(slice(i));
      const usesIndent = lines.some((_, i) => starts(i));
      // The line holding the caret. A caret immediately before a newline is
      // still on the line that newline ends, hence `<=`.
      let idx = 0;
      for (let i = 0; i < lines.length; i += 1) {
        idx = i;
        if (pos <= lines[i][1]) break;
      }
      if (!usesIndent || blank(idx)) return { start: lines[idx][0], end: lines[idx][1] };
      let lo = idx;
      while (lo > 0 && !starts(lo) && !blank(lo - 1)) lo -= 1;
      let hi = idx;
      while (hi + 1 < lines.length && !starts(hi + 1) && !blank(hi + 1)) hi += 1;
      return { start: lines[lo][0], end: lines[hi][1] };
    }

    /**
     * R71: the paragraph's line-box extent, in the same content coordinates
     * measureCaret() reports, so the veils and the caret cannot disagree.
     *
     * Uses a DOM Range over the caret mirror instead of a second mirror: the
     * mirror already holds the whole manuscript with the same typography and
     * the same wrapping, and a Range costs no DOM write at all. Writing the
     * paragraph into a third mirror would add one more forced reflow to every
     * keystroke — the exact cost the single-mirror design was built to avoid.
     */
    function measureParagraphBand(view, getM) {
      const cfg = cfgRef.current || {};
      const ta = taRef.current;
      const mir = caretRef.current;
      const v = view || resolveScroller(false);
      const sc = v && v.el;
      if (cfg.focusOn === false || !ta || !mir || !sc) return null;
      const text = ta.value;
      if (!text) return null;
      const span = paragraphBoundsAt(text, ta.selectionStart || 0);
      // A blank line is its own paragraph and has no characters to range over,
      // so the range would be collapsed and report no rects at all. Fall back to
      // the caret's own line box, which is exactly that blank line.
      if (span.end <= span.start) {
        const m = getM ? getM() : measureCaret(ta.selectionStart || 0, v);
        if (!m) return null;
        return { top: m.top, bottom: m.top + m.height, height: m.height };
      }
      const a = mirrorTextPoint(mir, span.start);
      const b = mirrorTextPoint(mir, span.end);
      if (!a || !b) return null;
      let rects = null;
      try {
        const r = document.createRange();
        r.setStart(a.node, a.offset);
        r.setEnd(b.node, b.offset);
        rects = r.getClientRects();
      } catch (err) {
        return null;
      }
      if (!rects || !rects.length) return null;
      const lh = lineHeightPx();
      const first = rects[0];
      const last = rects[rects.length - 1];
      // Same half-leading correction as measureCaret(): a rect on inline text
      // reports the content box, the veil edge has to land on the line box.
      const halfLead = Math.max(0, (lh - first.height) / 2);
      // R71e: the band must be reported in *scroller content* coordinates — the
      // space caretScrollTop()/planBandScroll()/paintFocus() already use — so it
      // has to be anchored to the scroller, not to the mirror.
      //
      // The previous version subtracted `mirRect.top` (a viewport number) from
      // viewport rects and then added scrollTop, which silently mixed the two
      // spaces. In the shipped host the manuscript starts ~165px below the
      // scroller's top (the chapter title row sits above the text), so the band
      // was drawn that much too high, and past the first screenful
      // `band.top - scrollTop` went negative for a paragraph that was plainly on
      // screen — paintFocus() then parked the veils and the page came back
      // uniform. That is exactly the "整页都很清楚，没有任何浓淡区别" report. The
      // mock probes could not see it: their mirror sat at the scroller's top,
      // where the two spaces coincide.
      const scrollTop = numOf(sc.scrollTop, 0);
      const mirRect = mir.getBoundingClientRect();
      // Content-space y of any viewport y, per scroller kind.
      const toContent = (viewportY) => (v.kind === 'document'
        ? viewportY + scrollTop
        : viewportY - sc.getBoundingClientRect().top + scrollTop);
      const mirTop = toContent(mirRect.top);
      const top = mirTop + (first.top - mirRect.top) - halfLead;
      const bottom = mirTop + (last.bottom - mirRect.top) + halfLead;
      return { top, bottom, height: bottom - top };
    }

    /**
     * R71: walks the caret mirror to the DOM point that holds character `offset`
     * of the manuscript.
     *
     * The mirror is laid out as [prefix text node][span.nw-caret-rest], so the
     * offset can land in either. Offsets inside the span are relative to it.
     * Returns null when the mirror has not been built yet.
     */
    function mirrorTextPoint(mir, offset) {
      if (!mir) return null;
      const span = mir.__nwRest;
      const prefixLen = mir.__nwPrefix == null ? 0 : String(mir.__nwPrefix).length;
      const inner = span && span.firstChild && span.firstChild.nodeType === 3 ? span.firstChild : null;
      if (offset <= prefixLen) {
        // `mir.firstChild` is the prefix text node — or, when the prefix is
        // empty (caret at offset 0), the rest span itself. In that second case
        // offset 0 is the start of the span's text, not a sibling of it.
        const first = mir.firstChild;
        if (first && first.nodeType === 3) return { node: first, offset };
        if (offset === 0 && inner) return { node: inner, offset: 0 };
        return null;
      }
      if (!inner) return null;
      return { node: inner, offset: Math.min(offset - prefixLen, inner.nodeValue.length) };
    }

    /**
     * R54b: the band the caret must stay inside, in *scroller content*
     * coordinates, or null when the band is off.
     *
     * R71: the band is no longer the middle of the pane — it is the paragraph
     * the caret is in, read back from the last measure pass. That is what makes
     * the fade say "this paragraph" instead of "whatever is halfway down the
     * screen". planBandScroll() still keeps the caret inside it, which now costs
     * nothing: the caret is in its own paragraph by construction, so the safety
     * net only fires when the cached band is stale.
     */
    function bandContentTop(view) {
      // Settings are read from cfgRef, not from the closure: this is called from
      // listeners created on the first render, and a writer who turns the fade
      // off must not have to reload the panel for it to stop chasing the caret.
      const cfg = cfgRef.current || {};
      const sc = view && view.el;
      if (cfg.focusOn === false || !sc) return null;
      const band = paraBandRef.current;
      if (!band) return null;
      const own = view.kind === 'self';
      const vzH = own
        ? (sc.clientHeight || window.innerHeight || 0)
        : (window.innerHeight || document.documentElement.clientHeight || 0);
      if (vzH <= 0) return null;
      return {
        top: band.top,
        bottom: band.bottom,
        height: band.height,
        origin: own ? 0 : band.top,
        viewH: vzH,
      };
    }

    /**
     * R54b: keeps the caret inside the lit band.
     *
     * This is the piece that makes "the middle of the screen stays bright"
     * safe. With the band anchored to the pane's middle, a caret that sits
     * near the top or bottom of the viewport would be *inside the dimmed
     * part* — you would be typing into grey. So whenever the caret leaves the
     * band the viewport is nudged by exactly the amount needed to put it back,
     * and nothing else: a caret already in the band costs no scroll at all.
     *
     * Deliberately not "always centre the caret": typewriter mode owns that
     * (and can be switched off), and a writer who turned it off asked for the
     * viewport to stay put. This only steps in when the band and the caret
     * would otherwise contradict each other.
     *
     * Returns the scrollTop to write, or null to leave the viewport alone.
     */
    function planBandScroll(view, getM) {
      const cfg = cfgRef.current || {};
      const sc = view && view.el;
      if (cfg.focusFollows === false || !sc) return null;
      const band = bandContentTop(view);
      if (!band) return null;
      // R71: `band.top`/`band.bottom` are content-space for BOTH scroller kinds
      // (measureParagraphBand() maps them through the same scrollTop the caret
      // uses), so the band's viewport rectangle is just a subtraction — no
      // per-kind branch, which is where R70's delta/absolute bug lived.
      const st = numOf(sc.scrollTop, 0);
      const topVp = band.top - st;
      const botVp = band.bottom - st;
      const lh = lineHeightPx();
      // R71: with the band being the caret's own paragraph the caret is inside
      // it by construction, so this only fires when the cached band is one pass
      // stale (a paragraph that just grew by a wrapped line). Then reveal it the
      // least amount that works rather than re-centring: the writer is reading
      // a paragraph, not following a caret.
      //
      // A paragraph taller than the pane can never be fully revealed, so it is
      // left alone entirely — otherwise every keystroke would scroll to chase an
      // edge it can never reach, which is the shake R70 just removed. The caret
      // itself was already revealed above, which is what actually matters.
      if (band.height >= band.viewH) return null;
      if (botVp <= band.viewH && topVp >= 0) return null;
      if (topVp < 0) return Math.max(0, band.top - lh);
      return Math.min(maxScrollTopOf(sc), band.bottom - band.viewH + lh);
    }

    function planCaretScroll(wantCenter, view, getM) {
      if (!taRef.current) return null;
      // Only a caret/text change may move the viewport; layout refreshes never do.
      if (!wantCenter) return null;
      // Never move the page mid drag-selection.
      if (draggingRef.current) return null;
      // Hard rule: while the manual-scroll window is open the script does not
      // touch scrollTop at all — the view can never be yanked back. It reopens
      // 800 ms after the last manual scroll, and the next input then re-centres.
      if (isManuallyScrolling()) return null;
      const cfg = cfgRef.current || {};
      // R68/R70: arrowing sideways is caret movement, not writing. Centring on
      // it made one press look like two at a line crossing — the caret's own
      // jump plus a whole line of page sliding under it. So while the last
      // caret movement was a horizontal arrow, the page holds still: the
      // typewriter drops to 'nearest' (which only reveals an off-screen caret)
      // and the lit band is not allowed to pull the viewport either — it used
      // to drag the page four lines whenever the caret slid out of the middle,
      // which is the "整个页面上下晃动" report. Typing or clicking clears the
      // flag and the full centred typewriter comes back.
      const arrowNav = isCaretNavEasing();
      const mode = cfg.typewriterOn !== false && !arrowNav ? 'center' : 'nearest';
      const typedScroll = caretScrollTop(mode, view, getM);
      if (typedScroll != null) return typedScroll;
      // R70: a sideways arrow must not be recovered by the band either. The
      // reveal above already guarantees the caret is on screen, which is the
      // only thing the band would have added here.
      if (arrowNav) return null;
      // R222: with the typewriter on, `caretScrollTop('center')` returns null in
      // its steady state — the caret line is *already* in the middle — and the
      // old fallthrough then let the paragraph band pull the view on the same
      // keystroke. The two rules enclose different targets by construction (one
      // centres the caret line, the other top-aligns the paragraph), so once a
      // paragraph is taller than half the pane they hand the viewport back and
      // forth: the band drags the column up by a line, the next centre pass
      // pulls it down again. That ping-pong is exactly "在非最后一行打字时页面
      // 上下抖动" — a real manuscript at 20px/56px in a 712px pane only needs
      // paragraphs of six or more lines to hit it, and the last paragraph never
      // does because nothing follows it to re-wrap. Only one scroll rule may own
      // a frame, so when centring is active the band stays out of it entirely.
      if (mode === 'center') return null;
      // R54b: typewriter off — the band still needs the caret inside it, or the
      // writer types into the dimmed part.
      return planBandScroll(view, getM);
    }

    /** One-shot policy application (imperative paths outside the frame loop). */
    function applyCaretScroll(wantCenter) {
      const view = resolveScroller(false);
      const target = planCaretScroll(wantCenter, view);
      if (target != null) setScrollTop(target, view);
    }

    /**
     * Read phase for the thick caret: where should .nw-cursor sit, and should
     * it be painted at all?
     *
     * Shares measureCaret() with the typewriter, so the cursor can never drift
     * from the line the viewport is centring. Hidden while there is a
     * selection (the native selection already marks the spot), during IME
     * composition (the platform draws its own candidate underline), and when
     * the textarea is not focused (a caret in an unfocused editor is noise).
     *
     * @returns {{left:number, top:number, visible:boolean}|null} write-phase plan
     */
    function planCaretPaint(view, getM) {
      const ta = taRef.current;
      if (!ta) return null;
      // A caret is only meaningful when the editor owns the focus. Tracking the
      // window's own focus in a ref is more reliable than document.hasFocus(),
      // which some embedding shells report optimistically.
      const visible =
        !composingRef.current &&
        winFocusedRef.current &&
        (ta.selectionStart || 0) === (ta.selectionEnd || 0) &&
        ta === (ta.ownerDocument || document).activeElement;
      if (!visible) return { left: 0, top: 0, height: 0, visible: false };
      const m = getM ? getM() : measureCaret(ta.selectionStart || 0, view);
      if (!m) return { left: 0, top: 0, height: 0, visible: false };
      return { left: m.left, top: m.lineTop, height: m.height, visible: true };
    }

    /**
     * Write phase for .nw-cursor. Never reads layout, never forces a reflow.
     *
     * The blink is restarted on every move by toggling between two identical
     * keyframes: assigning animation-name is a style-only change, whereas
     * reading/forcing an animation restart through getAnimations() would cost
     * a layout flush on every keystroke.
     */
    function paintCaret(plan) {
      const el = cursorRef.current;
      if (!el) return;
      if (!plan || !plan.visible) {
        if (el.getAttribute('data-visible') !== '0') {
          el.setAttribute('data-visible', '0');
        }
        return;
      }
      const tx = 'translate3d(' + Math.round(plan.left) + 'px,' + Math.round(plan.top) + 'px,0)';
      const hh = Math.max(8, Math.round(plan.height)) + 'px';
      if (el.__nwH !== hh) {
        el.style.height = hh;
        el.__nwH = hh;
      }
      if (el.__nwTx !== tx) {
        el.style.transform = tx;
        el.__nwTx = tx;
        // Only a real move restarts the blink, so holding a key still blinks
        // but a plain re-render does not.
        const alt = el.style.animationName === 'nw-caret-blink-b';
        el.style.animationName = alt ? 'nw-caret-blink' : 'nw-caret-blink-b';
      }
      if (el.getAttribute('data-visible') !== '1') el.setAttribute('data-visible', '1');
    }

    /**
     * R46/R54b: places the two veils so that the middle of the pane stays
     * unfaded and everything above and below it fades.
     *
     * R54b changed what this anchors to. It used to follow the caret line,
     * which is right while you are typing and wrong the rest of the time: open
     * a chapter and the caret sits on line one, so the light sat at the top of
     * the page and the writer looked at a pane of dimmed text until they
     * clicked. Anchoring to the middle is what makes it read as "the paragraph
     * I am on"; `focusCenter()` then keeps the caret inside the band, so the
     * two can never disagree. It also stops the band from moving on every
     * keystroke, so typing no longer repaints it.
     *
     * The veils are children of `.nw-surface`, which does not scroll, so their
     * heights are viewport pixels. `origin` is the scroller's top inside
     * `.nw-surface` (read in the measure pass, where a rect was already being
     * taken for the caret).
     */
    function paintFocus(view, origin) {
      const s = surfaceRef.current;
      const topEl = veilTopRef.current;
      const botEl = veilBotRef.current;
      if (!s || !topEl || !botEl) return;
      const sc = view && view.el;
      const cfg = cfgRef.current || {};
      // R71: the fade now has a third way to be parked — the editor is not
      // focused. "光标没聚焦时，所有内容都凸显" is the report: an unfocused page is
      // a page being *read*, and dimming the text you are reading is exactly
      // backwards. So blur lifts the veils entirely (the text becomes uniform
      // again) and focus brings the paragraph back. It is tracked with a ref
      // rather than React state so blur costs no re-render.
      const parked = cfg.focusOn === false || !sc || !editorFocusedRef.current;
      if (parked) {
        // Hidden veils must not claim a band: data-focus is owned here (not by
        // JSX) so an unrelated re-render cannot switch the fade back on.
        if (s.getAttribute('data-focus') !== '0') s.setAttribute('data-focus', '0');
        return;
      }
      const band = paraBandRef.current;
      if (!band) {
        if (s.getAttribute('data-focus') !== '0') s.setAttribute('data-focus', '0');
        return;
      }
      const own = view.kind === 'self';
      const viewH = own ? sc.clientHeight || window.innerHeight || 0 : Infinity;
      if (viewH <= 0) return;
      const vzH = own
        ? viewH
        : (window.innerHeight || document.documentElement.clientHeight || 0);
      if (vzH <= 0) return;
      // Two coordinate spaces, because `.nw-surface` is what the veils sit in:
      //  - own scroller (`.nw-scroll`): the surface stays put, so the band is a
      //    viewport rectangle and must be clamped to the pane;
      //  - ancestor/document scroller (host slot with auto height): the surface
      //    itself travels with the page, so the band is plain content geometry
      //    and must NOT be clamped to the pane — the scrollport crops it.
      //
      // R71: the band is the caret's paragraph, so it is content geometry in
      // both kinds and only the own-scroller case needs the scrollTop mapping.
      const shift = own ? -numOf(sc.scrollTop, 0) : 0;
      const topPx = band.top + shift;
      const botPx = band.bottom + shift;
      // R71: if the paragraph is entirely off-screen — the writer scrolled away
      // to reread something else — there is nothing to light, and painting both
      // veils shut would dim the whole pane. Park instead: the page is uniform
      // until the caret comes back into view (the scroll handler repaints).
      if (own && (botPx <= 0 || topPx >= vzH)) {
        if (s.getAttribute('data-focus') !== '0') s.setAttribute('data-focus', '0');
        return;
      }
      // A paragraph that runs past the pane is clamped to it: the visible part
      // of the paragraph stays bright and the veils keep off the rest.
      const topH = Math.round(own ? clampNum(topPx, 0, vzH) : topPx);
      const botY = Math.round(own ? clampNum(botPx, 0, vzH) : botPx);
      if (topEl.__nwH !== topH) {
        topEl.style.height = Math.max(0, topH) + 'px';
        topEl.__nwH = topH;
      }
      if (botEl.__nwY !== botY) {
        botEl.style.top = botY + 'px';
        botEl.__nwY = botY;
      }
      // R253：带子成为可见之前，先把左右边对齐到纸边上。
      syncVeilX();
      if (s.getAttribute('data-focus') !== '1') s.setAttribute('data-focus', '1');
    }

    /** Where the scrolling element starts inside `.nw-surface`, in px. */
    function surfaceOrigin(view) {
      const sc = view && view.el;
      const s = surfaceRef.current;
      if (!sc || !s) return 0;
      return sc.getBoundingClientRect().top - s.getBoundingClientRect().top;
    }

    /**
     * R253：渐隐带的左右边必须落在纸的两条边上。
     *
     * 原来是 CSS 用 `50% - min(--nw-width, 100%) / 2` 算的——那是把纸当成
     * 「面板正中、宽度 = --nw-width」。可窄一点的面板里 `.nw-scroll` 左右留白
     * 是不对称的（左边 12px 空气，右边 68px 给悬浮坞让路），还有 8px 的滚动条
     * 槽，纸其实整体偏左；于是这条带子一边压到桌面上（把稿纸外的灰色也涂暗
     * 了），另一边的纸边反而没被盖住。改成像稿纸一样去量：拿 `.nw-page` 的
     * 实际 rect 和面板 rect 对一次，写成 inline 的 left/right。
     *
     * 只在面板宽度变了才重新量（滚动、打字都不量），沉浸模式仍交给 CSS 全幅，
     * 那是用户已经认可的样子。
     */
    function syncVeilX() {
      const s = surfaceRef.current;
      const page = pageRef.current;
      const topEl = veilTopRef.current;
      const botEl = veilBotRef.current;
      if (!s || !topEl || !botEl) return;
      const cache = veilXRef.current;
      if (s.getAttribute('data-immersive') === '1' || !page) {
        cache.w = -1;
        if (topEl.style.left !== '' || botEl.style.left !== '') {
          topEl.style.left = ''; topEl.style.right = '';
          botEl.style.left = ''; botEl.style.right = '';
        }
        return;
      }
      const sw = s.clientWidth;
      if (cache.w === sw && cache.l && cache.r) return;
      const sr = s.getBoundingClientRect();
      const pr = page.getBoundingClientRect();
      const left = Math.max(0, Math.round(pr.left - sr.left)) + 'px';
      const right = Math.max(0, Math.round(sr.right - pr.right)) + 'px';
      cache.w = sw; cache.l = left; cache.r = right;
      if (topEl.style.left !== left) { topEl.style.left = left; botEl.style.left = left; }
      if (topEl.style.right !== right) { topEl.style.right = right; botEl.style.right = right; }
    }

    /**
     * Repaints the band after a scroll.
     *
     * R54b: still needed, but for a different reason than R46's. The band is
     * now a fixed viewport rectangle, so scrolling does not move it — what
     * scrolling does move is the caret relative to it, and a writer who scrolls
     * the page by hand needs the light to keep sitting where their eyes are,
     * which is the middle of the pane (where it already is). The one thing
     * that genuinely changes is the mapped band position for scrollers whose
     * origin moves (a host slot with auto height scrolls the surface itself),
     * so the repaint is kept, coalesced.
     */
    function repaintFocusSoon() {
      const cfg = cfgRef.current || {};
      if (cfg.focusOn === false) return;
      if (focusRafRef.current) return;
      const run = () => {
        focusRafRef.current = 0;
        const view = resolveScroller(false);
        paintFocus(view, surfaceOrigin(view));
      };
      if (typeof window.requestAnimationFrame === 'function') {
        focusRafRef.current = window.requestAnimationFrame(run);
      } else {
        run();
      }
    }

    /**
     * The single measure pass, split into a read phase and a write phase.
     *
     * Everything that needs layout geometry is read first (scroller, textarea
     * content height, caret rect). Only then are styles and scrollTop written.
     * Interleaving the two would force a synchronous re-layout per write, which
     * is what made fast typing feel sticky.
     */
    function refresh(wantCenter) {
      const ta = taRef.current;
      if (!ta) {
        emitSelection();
        return;
      }
      // ---------- read phase ----------
      let view = resolveScroller(false);
      // Turning typewriter on/off changes the page padding, and every caret
      // coordinate below is measured against that padding, so the room has to
      // be published before the caret is measured (one style write, only when
      // the value actually changed). The measurement that follows then flushes
      // layout once and reads the new geometry instead of the previous frame's.
      applyTypewriterRoom(view);
      // The area the caret can scroll into just changed (room added/removed, or
      // the text grew past the panel): a fallback scroller may now be wrong.
      upgradeScrollerIfNeeded();
      view = resolveScroller(false);
      const height = autosizeRead(view);
      // One mirror measurement per pass, shared by the typewriter scroll math
      // and the thick-caret paint. Both need the same rect of the same caret;
      // measuring twice would double the forced reflow cost on every keystroke.
      let caretMemo;
      let caretMemoSet = false;
      const getM = () => {
        if (!caretMemoSet) {
          caretMemoSet = true;
          caretMemo = measureCaret(ta.selectionStart || 0, view);
        }
        return caretMemo;
      };
      const scrollTarget = planCaretScroll(!!wantCenter, view, getM);
      const caretPlan = planCaretPaint(view, getM);
      const focusOrigin = focusOn ? surfaceOrigin(view) : 0;
      // R71: the band is the caret's paragraph. Measured in the read phase
      // (a Range over the caret mirror, no DOM writes) and cached, because
      // paintFocus() also runs from the scroll listener where a measurement
      // would force a reflow per scroll event.
      if (focusOn) {
        const fm = getM();
        focusTopRef.current = fm ? fm.top : -1;
        const band = measureParagraphBand(view, getM);
        if (band) paraBandRef.current = band;
      } else {
        focusTopRef.current = -1;
        paraBandRef.current = null;
      }
      // ---------- write phase ----------
      autosizeWrite(height);
      // R103: a chapter landing may still be pending (first paint had no real
      // viewport). Re-fix and verify here, where height and width are final.
      settleLanding(view);
      if (scrollTarget != null) setScrollTop(scrollTarget, view);
      paintCaret(caretPlan);
      paintFocus(view, focusOrigin);
      rebuildHighlights();
      emitSelection();
      // R73: the viewport may have just moved (typewriter centring after the
      // drag-release): keep the 修改建议 button glued to the selected words.
      reseatSelBtn();
    }

    /**
     * Coalesced measurement pass: one frame, one measurement.
     *
     * A burst of keystrokes previously scheduled one 60 ms timeout each and
     * every pass measured the caret (two forced reflows). Now all input inside
     * the same animation frame collapses into a single pass, and the frame
     * callback owns both phases. The paired timeout keeps the old MEASURE_MS
     * bound so a throttled/hidden tab (where rAF may not run) still measures.
     * Centre requests are sticky: they survive until a pass consumes them.
     */
    function scheduleMeasure(wantCenter) {
      if (wantCenter) pendingCenterRef.current = true;
      if (measureQueuedRef.current) return;
      measureQueuedRef.current = true;

      const run = () => {
        if (!measureQueuedRef.current) return;
        measureQueuedRef.current = false;
        const raf = measureRafRef.current;
        if (raf) {
          measureRafRef.current = 0;
          if (typeof window.cancelAnimationFrame === 'function') {
            window.cancelAnimationFrame(raf);
          }
        }
        if (measureTimerRef.current) {
          window.clearTimeout(measureTimerRef.current);
          measureTimerRef.current = 0;
        }
        const center = pendingCenterRef.current;
        pendingCenterRef.current = false;
        refresh(center);
      };

      if (typeof window.requestAnimationFrame === 'function') {
        measureRafRef.current = window.requestAnimationFrame(run);
        measureTimerRef.current = window.setTimeout(run, MEASURE_MS);
      } else {
        measureTimerRef.current = window.setTimeout(run, MEASURE_MS);
      }
    }

    // ----------------------------------------------------------- auto save --
    function cancelSave() {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = 0;
      }
    }

    function currentValue() {
      const ta = taRef.current;
      return ta ? ta.value : valueRef.current;
    }

    /** G5: 兑现一次保存请求的所有等待者：true=这份正文已在盘上，false=没写成。 */
    function settleSaveJob(job, ok) {
      const waiters = (job && job.waiters) || [];
      if (job) job.waiters = [];
      for (let i = 0; i < waiters.length; i += 1) {
        try {
          waiters[i](ok);
        } catch (err) {
          /* 等待者自己的异常不该打断保存队列 */
        }
      }
    }

    /** 缓冲回到已确认落盘的正文：清掉未保存标记与草稿，并告诉状态栏。 */
    function settleClean(id) {
      dirtyRef.current = false;
      dropDraft(id);
      const settled = propsRef.current.onDirty;
      if (typeof settled === 'function') {
        try {
          settled(false);
        } catch (err) {
          /* ignore */
        }
      }
    }

    /** G5: 依次发起队列里的保存；同一时刻只有一趟在飞。 */
    function drainSaveQueue() {
      while (!saveFlightRef.current && saveQueueRef.current.length) {
        startSaveJob(saveQueueRef.current.shift());
      }
    }

    /**
     * G1/G5: 一趟保存真正落定后的记账。只有它仍是当前在飞、且仍落在当前
     * 章节上时才推进 lastSavedRef（已确认落盘的正文）；失败则保留旧的已确认
     * 正文，草稿以它为 base。无论成败都不回写 textarea，用户更新的输入不会
     * 被较旧保存的回声回滚。
     */
    function finishSaveJob(flight, ok) {
      if (saveFlightRef.current !== flight) return;
      saveFlightRef.current = null;
      const chapterId = flight.chapterId;
      const text = flight.text;
      const live = String(chapterIdRef.current) === String(chapterId);
      if (ok) {
        if (live) {
          lastSavedRef.current = text;
          const ta = taRef.current;
          if (ta && ta.value === text) {
            // 这一趟之后没有新输入：没有未保存的东西，草稿可以删。
            settleClean(chapterId);
          } else {
            // 在飞期间又写了：基线前进到刚确认的 text，新输入仍是脏的；
            // 草稿的 base 用刚确认的 text（writeDraftNow 读 lastSavedRef）。
            dirtyRef.current = true;
            writeDraftNow();
          }
        } else {
          // 已经切走的章节：没有更新的输入会覆盖它，落盘即干净。
          dropDraft(chapterId);
        }
      } else if (live) {
        dirtyRef.current = true;
        // 失败：lastSavedRef 仍指向上一份已确认落盘的正文，草稿以它为 base；
        // 写当前缓冲（可能比这一趟交出去的 text 还新）。
        writeDraftFor(chapterId, currentValue(), lastSavedRef.current);
      } else {
        // 旧章失败且编辑器已切走：缓冲区已不是它的了，留一份发起时的正文；
        // base 取当时已确认落盘的那份（flight.base），不能借新章的账。
        writeDraftFor(chapterId, text, typeof flight.base === 'string' ? flight.base : null);
      }
      settleSaveJob(flight, ok);
      drainSaveQueue();
    }

    /** G5: 只由 drainSaveQueue 调用，此时 saveFlightRef 为空。 */
    function startSaveJob(job) {
      const fn = propsRef.current.onSave;
      const chapterId = job.chapterId;
      const text = job.text;
      const live = String(chapterIdRef.current) === String(chapterId);
      // 只有当前章的 lastSavedRef 才是这一章已确认落盘的正文；旧章的队列项
      // 不能拿新章的基线做判断。
      const baseline = live ? lastSavedRef.current : null;
      // Debounced writes are skipped when nothing changed since the last confirmed
      // write. Immediate writes (blur / Ctrl+S / api.flush / unmount / beforeunload)
      // are always emitted: the app keys its "已保存" state and its version
      // snapshots off them, and a same-text write is harmless. Cross-writing a
      // *different* chapter cannot happen: App keys the editor by chapter.id and
      // flushes before swapping chapterRef.
      if (!job.immediate && live && baseline !== null && text === baseline) {
        // R26: the buffer is back to what is already on disk (the author typed
        // and then undid it). No write happens, so the app has to be told the
        // text is clean again — unless a newer edit is already in the buffer.
        if (taRef.current && taRef.current.value === baseline) settleClean(chapterId);
        settleSaveJob(job, true);
        return;
      }
      if (typeof fn !== 'function') {
        // 没有落盘通道：正文仍然是未保存的，不能假装成功。
        if (live) dirtyRef.current = true;
        writeDraftFor(chapterId, text, baseline);
        settleSaveJob(job, false);
        return;
      }
      const flight = {
        chapterId: chapterId,
        text: text,
        base: baseline,
        waiters: job.waiters,
      };
      job.waiters = [];
      saveFlightRef.current = flight;
      // R47: annotations are pinned to characters, so a save is also the moment
      // to tell the app how the text moved. The base is the last text we already
      // announced (not necessarily confirmed on disk), so a failed write followed
      // by another save does not shift the same edit twice.
      if (
        live &&
        typeof marksTextRef.current === 'string' &&
        marksTextRef.current !== text &&
        typeof propsRef.current.onMarksShift === 'function'
      ) {
        const d = diffEnds(marksTextRef.current, text);
        if (d.oldMid || d.newMid) {
          try {
            // R81: the owning chapter travels with the diff. The old unmount-flush
            // path ran after chapterRef had already moved to the next chapter, so
            // the parent applied this chapter's shift to the wrong one.
            propsRef.current.onMarksShift(d, chapterId);
          } catch (err) {
            /* a broken listener must not lose the save */
          }
        }
      }
      if (live) marksTextRef.current = text;
      let result;
      try {
        result = fn(text, !!job.immediate);
      } catch (err) {
        finishSaveJob(flight, false);
        return;
      }
      if (result && typeof result.then === 'function') {
        // R99: the promise is awaited here so flush()/export can wait for the
        // write to actually land. Failure never rethrows to onSave's caller: most
        // flushes are fire-and-forget and the app has already shown the toast.
        result.then(
          () => {
            finishSaveJob(flight, true);
          },
          () => {
            finishSaveJob(flight, false);
          },
        );
        return;
      }
      // 非 Promise 的同步返回（旧接口）：按「发起即完成」处理。
      finishSaveJob(flight, true);
    }

    /**
     * G5: 保存请求入口。返回的 Promise 在「这份正文已确认落盘」时 resolve(true)，
     * 失败 resolve(false)，永不 reject。同一章的连续请求会合并，但每个等待者都会兑现。
     */
    function commitSave(immediate) {
      cancelSave();
      if (chapterIdRef.current == null) return Promise.resolve(true);
      const text = currentValue();
      const force = !!immediate;
      const flight = saveFlightRef.current;
      const chapterId = chapterIdRef.current;
      const queue = saveQueueRef.current;
      let pending = null;
      for (let i = 0; i < queue.length; i += 1) {
        if (String(queue[i].chapterId) === String(chapterId)) {
          pending = queue[i];
          break;
        }
      }
      if (pending) {
        // 队列里已有一份还没发出去的：用最新正文覆盖它，等它真正写完。
        pending.text = text;
        pending.immediate = pending.immediate || force;
        return new Promise((resolve) => {
          pending.waiters.push(resolve);
        });
      }
      if (flight && String(flight.chapterId) === String(chapterId) && flight.text === text) {
        // 这一趟交出去的正是当前缓冲：等它的结果，不重复写。
        return new Promise((resolve) => {
          flight.waiters.push(resolve);
        });
      }
      const job = { chapterId: chapterId, text: text, immediate: force, waiters: [] };
      queue.push(job);
      const waiting = new Promise((resolve) => {
        job.waiters.push(resolve);
      });
      drainSaveQueue();
      return waiting;
    }

    /**
     * R99: synchronous draft for the close-the-tab case. Called only when the
     * buffer is dirty; the caller then flushes as usual.
     */
    function writeDraftFor(id, text, baseText) {
      const settings = propsRef.current.settings || {};
      if (id == null || settings.encryption === true) return;
      try {
        // R208: `base` is the signature of the text this draft typed on top of,
        // so reopening can refuse a draft the row has since outgrown.
        // G2: 草稿时间用墙钟 Date.now()，与 chapter.updatedAt、readDraft 的
        // 7 天判断同一基准（performance.now() 是页面内的毫秒数，会被当成 1970）。
        const record = { text: String(text == null ? '' : text), at: Date.now() };
        if (typeof baseText === 'string') record.base = textSig(baseText);
        window.localStorage.setItem(draftKeyOf(id), JSON.stringify(record));
      } catch (err) {
        /* quota / private mode: the flush below is still the primary path */
      }
    }

    function writeDraftNow() {
      const id = chapterIdRef.current;
      const ta = taRef.current;
      if (id == null || !ta) return;
      if (lastSavedRef.current !== null && ta.value === lastSavedRef.current) {
        dropDraft(id);
        return;
      }
      writeDraftFor(id, ta.value, lastSavedRef.current);
    }

    function flushNow() {
      cancelSave();
      // R100: a flush is a good moment to remember the caret too — chapter
      // switches, exports and locking all pass through here.
      flushCaretNow();
      // R99: returns the write promise so callers that must see the text in the
      // database (export, lock, snapshot) can await it.
      return commitSave(true);
    }

    function scheduleSave() {
      cancelSave();
      const cfg = cfgRef.current || {};
      const ms = clampNum(numOf(cfg.autoSaveMs, 1200), 200, 60000);
      saveTimerRef.current = window.setTimeout(() => {
        saveTimerRef.current = 0;
        commitSave(false);
      }, ms);
    }

    // ---------------------------------------------------------- text edits --
    /** Marks the buffer dirty and schedules the debounced save + re-measure. */
    /**
     * R191: tell the shell what the buffer says *now*, so the 完稿 button can
     * compare it with the last sealed version without polling the textarea.
     */
    function notifyContent() {
      const ta = taRef.current;
      const fn = propsRef.current.onContent;
      if (!ta || typeof fn !== 'function') return;
      try {
        fn(ta.value);
      } catch (err) {
        /* a broken listener must not break typing */
      }
    }

    function afterEdit() {
      const ta = taRef.current;
      if (!ta) return;
      valueRef.current = ta.value;
      dirtyRef.current = true;
      typedAtRef.current = nowMs();
      // R26: tell the app the buffer is dirty *now*. The debounce is 1200ms and
      // without this the status bar keeps claiming 已保存 for the whole second
      // after a keystroke — the "dirty" branch in the app was unreachable.
      const notify = propsRef.current.onDirty;
      if (typeof notify === 'function') {
        try {
          notify(true);
        } catch (err) {
          /* a broken listener must not break typing */
        }
      }
      scheduleSave();
      if (findRef.current.open) refreshMatches();
      scheduleMeasure(true);
      notifyContent();
    }

    /**
     * Inserts `text` replacing the selection. Prefers execCommand so the
     * browser's native undo stack keeps working; falls back to a manual splice.
     */
    function insertText(text, selStartOffset, selEndOffset) {
      const ta = taRef.current;
      if (!ta) return;
      const value = typeof text === 'string' ? text : String(text == null ? '' : text);
      const s = ta.selectionStart || 0;
      const e = ta.selectionEnd || 0;
      const wantA = typeof selStartOffset === 'number' ? selStartOffset : value.length;
      const wantB = typeof selEndOffset === 'number' ? selEndOffset : value.length;
      let done = false;
      try {
        ta.focus();
        done = document.execCommand('insertText', false, value);
      } catch (err) {
        done = false;
      }
      if (!done) ta.value = ta.value.slice(0, s) + value + ta.value.slice(e);
      const a = clampNum(s + wantA, 0, ta.value.length);
      const b = clampNum(s + wantB, 0, ta.value.length);
      try {
        ta.setSelectionRange(a, Math.max(a, b));
      } catch (err) {
        /* ignore */
      }
      afterEdit();
    }

    function wrapSelection(token) {
      const ta = taRef.current;
      if (!ta) return;
      const s = ta.selectionStart || 0;
      const e = ta.selectionEnd || 0;
      const selected = ta.value.slice(s, e);
      const wrapped = token + selected + token;
      insertText(wrapped, token.length, token.length + selected.length);
    }

    /** Full content replacement (external API / replace-all / version restore). */
    function setEditorText(next, selStart, selEnd) {
      const ta = taRef.current;
      if (!ta) return;
      const text = typeof next === 'string' ? next : '';
      if (ta.value !== text) ta.value = text;
      settleFullReplace(ta, text, selStart, selEnd);
    }

    /**
     * R208: the bookkeeping half of a whole-buffer swap, shared by the plain
     * assignment above and the undoable `replaceWholeText` below.
     *
     * These two paths must never drift apart: the dirty flag drives the 「未保存」
     * state, `scheduleSave` is what puts the text on disk, and the highlight and
     * find rebuilds are the only thing keeping annotations and hits attached to
     * the new offsets.
     */
    function settleFullReplace(ta, text, selStart, selEnd) {
      valueRef.current = text;
      const a = clampNum(numOf(selStart, text.length), 0, text.length);
      const b = clampNum(numOf(selEnd, a), a, text.length);
      try {
        ta.setSelectionRange(a, b);
      } catch (err) {
        /* ignore */
      }
      dirtyRef.current = true;
      const notify = propsRef.current.onDirty;
      if (typeof notify === 'function') {
        try {
          notify(true);
        } catch (err) {
          /* ignore */
        }
      }
      scheduleSave();
      if (findRef.current.open) refreshMatches();
      scheduleMeasure(true);
      rebuildHighlights();
      notifyContent();
    }

    /**
     * R208: replaces the whole buffer as *one undoable edit*.
     *
     * `setEditorText` assigns `ta.value`, and the browser never records an
     * assignment on the undo stack — so 「全部替换」 was a one-way door: one
     * stray click rewrote the chapter, `flushNow` saved it, and Ctrl+Z could not
     * bring the text back. Doing the swap through `execCommand('insertText')` on
     * a select-all makes it look like a single keystroke, so the native stack
     * holds a before-image again.
     */
    function replaceWholeText(next, selStart, selEnd) {
      const ta = taRef.current;
      if (!ta) return;
      const text = typeof next === 'string' ? next : '';
      if (ta.value === text) {
        settleFullReplace(ta, text, selStart, selEnd);
        return;
      }
      let done = false;
      try {
        ta.focus();
        ta.setSelectionRange(0, ta.value.length);
        done = document.execCommand('insertText', false, text);
      } catch (err) {
        done = false;
      }
      // execCommand can be missing (some embedded webviews) or refuse a very
      // large insert; the chapter still has to be replaced then.
      if (!done || ta.value !== text) {
        setEditorText(text, selStart, selEnd);
        return;
      }
      settleFullReplace(ta, text, selStart, selEnd);
    }

    /**
     * R45: adopt text that arrived from a peer (LAN sync, another device).
     *
     * This is `setEditorText` minus the two things a *background* rewrite must
     * never do:
     * - It does not mark the buffer dirty. Nothing was typed here; the text
     *   arrived because the other device already saved it. Announcing a dirty
     *   buffer made the status bar claim 未保存 and armed a write-back that
     *   could ping-pong the same text between the two machines.
     * - It does not centre the caret. The old path passed `text.length` as the
     *   selection, so the caret landed on the very last character and
     *   typewriter mode dutifully scrolled there — which is exactly the
     *   reported 「手机编辑时，电脑同步后会跳到最后一行」. The caret now stays on
     *   the character the writer was sitting on, and the viewport is only
     *   nudged when that line actually left the screen.
     */
    /** G5: 缓冲里是否有尚未落盘的输入（在飞的那一趟不算数，它还没确认）。 */
    function hasUnsavedInput() {
      const ta = taRef.current;
      const cur = ta ? ta.value : valueRef.current;
      if (dirtyRef.current) return true;
      if (saveFlightRef.current) return true;
      if (saveQueueRef.current.length) return true;
      return lastSavedRef.current !== null && cur !== lastSavedRef.current;
    }

    function adoptExternalText(next) {
      const ta = taRef.current;
      if (!ta) return false;
      const text = typeof next === 'string' ? next : '';
      const before = ta.value;
      if (before === text) return true;
      // G5: 编辑器里还有没落盘的输入时，外部推来的正文（旧 chapter 快照、迟到的
      // 保存回声、另一个窗口的同步）不能静默盖上去：保留用户正在写的内容并提示。
      // 输入回到盘上那份后，app 下一次给到的正文才会被采纳。
      if (hasUnsavedInput()) {
        if (typeof NW !== 'undefined' && NW.ui && typeof NW.ui.toast === 'function') {
          NW.ui.toast(NW.t('正文有更新，但这一章还有未保存的修改，已保留你正在写的内容'), 'warn');
        }
        return false;
      }
      const d = diffEnds(before, text);
      const caret = shiftOffsetForEdit(before, text, ta.selectionStart || 0);
      // A save queued by earlier typing must not fire afterwards: the buffer no
      // longer holds that text, and writing it would undo the peer's edit.
      cancelSave();
      if (before !== text) ta.value = text;
      valueRef.current = text;
      // The adopted text *is* what is on disk, so the debounced save has
      // nothing to do; recording it also keeps an echo from counting as an edit.
      lastSavedRef.current = text;
      marksTextRef.current = text;
      dirtyRef.current = false;
      // A centre request queued before the pull must not fire after it.
      pendingCenterRef.current = false;
      const notify = propsRef.current.onDirty;
      if (typeof notify === 'function') {
        try {
          notify(false);
        } catch (err) {
          /* ignore */
        }
      }
      try {
        ta.setSelectionRange(caret, caret);
      } catch (err) {
        /* ignore */
      }
      invalidateAutosize();
      autosize();
      if (findRef.current.open) refreshMatches();
      // R47: the peer moved the text, so this chapter's annotations move with
      // it exactly as they would after local typing. `commitSave` cannot do it
      // here — adoption deliberately leaves the buffer clean, so no save ever
      // runs for this change and without this line every underline in the
      // chapter would slide onto whatever now sits at those offsets.
      if ((d.oldMid || d.newMid) && typeof propsRef.current.onMarksShift === 'function') {
        try {
          propsRef.current.onMarksShift(d);
        } catch (err) {
          /* an annotation must never break an incoming edit */
        }
      }
      rebuildHighlights();
      revealPeerEdit(d.head);
      scheduleMeasure(false);
      return true;
    }

    /**
     * Keeps the viewport on what matters after a peer's edit.
     *
     * The caret was shifted along with the text, so the line the writer was
     * reading is still the line they want: as long as that line left the screen
     * the viewport follows it and nothing else happens.
     *
     * When the caret is fine, the remaining question is whether to jump to the
     * actual change — which is what 「同步修改的位置」 asks for. Following the
     * change unconditionally is wrong in the other direction: it interrupts
     * whoever is writing in this pane. So the caret stays put while the
     * keyboard has been live in this pane recently (`PEER_FOLLOW_IDLE_MS`), and
     * otherwise the change is revealed.
     *
     * Membership is decided by recent typing rather than by `activeElement`:
     * clicking 「读一遍」 or the toolbar leaves focus elsewhere while the writer
     * is still sitting in this chapter, and none of those clicks mean "hand
     * the caret to the phone".
     */
    function revealPeerEdit(changedAt) {
      const v = resolveScroller(false);
      const sc = v && v.el;
      if (!sc) return;
      const target = caretScrollTop('nearest', v);
      if (target != null) {
        setScrollTop(target, v);
        return;
      }
      if (nowMs() - typedAtRef.current < PEER_FOLLOW_IDLE_MS) return;
      const viewH = sc.clientHeight || 0;
      const m = measureCaret(changedAt, v);
      if (!m) return;
      const scroll = sc.scrollTop || 0;
      if (m.top >= scroll - 8 && m.top + m.height <= scroll + viewH + 8) return;
      setScrollTop(m.top - Math.max(24, viewH * 0.25), v);
      // The line the caret sits on is now off-screen on purpose; a centred
      // typewriter pass would immediately drag it back and undo this.
      pendingCenterRef.current = false;
    }

    function replaceRange(start, end, text) {
      const ta = taRef.current;
      if (!ta) return;
      const s = clampNum(numOf(start, 0), 0, ta.value.length);
      const e = clampNum(numOf(end, s), s, ta.value.length);
      const insert = typeof text === 'string' ? text : String(text == null ? '' : text);
      // R191：接受批注 / 删除线也要能 Ctrl+Z 撤回。直接改 ta.value 会把这一段
      // 编辑从浏览器的撤销栈里切掉；走 execCommand 才是「像用户自己敲的」。
      let done = false;
      try {
        ta.focus();
        ta.setSelectionRange(s, e);
        done = insert
          ? document.execCommand('insertText', false, insert)
          : document.execCommand('delete', false, null);
      } catch (err) {
        done = false;
      }
      if (!done) {
        const next = ta.value.slice(0, s) + insert + ta.value.slice(e);
        const fallbackCaret = s + insert.length;
        setEditorText(next, fallbackCaret, fallbackCaret);
        flushNow(); // external edits are discrete: persist right away
        return;
      }
      // execCommand 已经把文本写进 textarea，但 valueRef / 脏标记 / 尺寸测量 /
      // 批注镜像都要按一次「编辑」重新走一遍。
      afterEdit();
      const caret = s + insert.length;
      try {
        ta.setSelectionRange(caret, caret);
      } catch (err) {
        /* ignore */
      }
      scheduleMeasure(true);
      flushNow();
    }

    function setHighlights(list) {
      highlightsRef.current = Array.isArray(list) ? list.slice() : [];
      rebuildHighlights();
    }

    /**
     * R47: the writer's own annotations.
     *
     * Kept separate from `setHighlights()` because that one is transient — the
     * advice panel uses it to point at a sentence and clears it as soon as the
     * writer moves on. Marks outlive all of that.
     */
    function setMarks(list) {
      marksRef.current = Array.isArray(list) ? list.slice() : [];
      rebuildHighlights();
      // R200：命中层在内容/区间签名没变时会提前返回，页边签不会跟着重画。
      scheduleGutter();
    }

    /**
     * Which mark sits under `offset`, if any — newest (longest) wins.
     *
     * R52: `opts.edge` also accepts a caret that landed exactly on a mark's end.
     * Clicking the right half of the last underlined character puts the caret
     * *after* it, so a strict `offset < end` test made the card feel like it
     * only opened on a lucky pixel — reported as "双击才可以".
     */
    function markAt(offset, opts) {
      const want = opts || {};
      const own = marksRef.current || [];
      const at = numOf(offset, -1);
      if (at < 0) return null;
      let best = null;
      let edge = null;
      for (let i = 0; i < own.length; i += 1) {
        const r = own[i];
        if (!r) continue;
        const start = Number(r.start) || 0;
        const end = Number(r.end) || 0;
        if (want.kind && r.kind !== want.kind) continue;
        const inside = at >= start && at < end;
        if (!inside) {
          if (want.edge && at === end && end > start) {
            // Only a fallback: a mark that really contains the caret wins.
            if (!edge) edge = r;
          }
          continue;
        }
        if (!best || (end - start) <= (Number(best.end) - Number(best.start))) {
          best = r;
        }
      }
      return best || edge;
    }

    /** Two rows mark the same words (the same chapter: marksRef is per chapter). */
    function sameSpan(a, b) {
      if (!a || !b) return false;
      return Math.round(Number(a.start) || 0) === Math.round(Number(b.start) || 0)
        && Math.round(Number(a.end) || 0) === Math.round(Number(b.end) || 0);
    }

    /**
     * R205: the words a mark card puts on its left side.
     *
     * A comment card shows the note. A strike / underline card has to show the
     * words being struck or underlined — otherwise 「✓ 接受」 deletes something
     * the writer cannot see from the sign. The live slice wins (it is what the
     * textarea holds right now); `quote` is the fallback for rows saved before
     * positions drifted, or for rows whose range no longer lines up.
     *
     * Pure: same inputs, same string — the verifier feeds it fake marks.
     */
    function markCardTextOf(mark, liveText) {
      if (!mark) return '';
      const kind = String(mark.kind || 'underline');
      if (kind === 'comment') return String(mark.note == null ? '' : mark.note).trim();
      const live = String(liveText == null ? '' : liveText).trim();
      if (live) return live;
      return String(mark.quote == null ? '' : mark.quote).trim();
    }

    /**
     * R203: paper-local box of a node inside `.nw-stack`, or null.
     *
     * Everything the card does with coordinates is relative to the paper, so
     * measure once, here, instead of subtracting `box.top` at each call site.
     */
    function markAnchorOf(node) {
      if (!node || typeof node.getBoundingClientRect !== 'function') return null;
      const stack = stackRef.current;
      if (!stack) return null;
      const box = stack.getBoundingClientRect();
      const rect = node.getBoundingClientRect();
      if (!rect || !rect.width || !rect.height) return null;
      return {
        left: rect.left - box.left,
        top: rect.top - box.top,
        width: rect.width,
        height: rect.height,
      };
    }

    /**
     * R203: where a card that points at a margin sign belongs.
     *
     * The sign is 16px tall and 16px wide, and the card used to be placed from
     * the click point (`ev.clientX/Y`) — so clicking the same sign twice could
     * put the card up to 16px apart, and it sat 16px away instead of beside it.
     * The sign's own box is fixed, so the card is placed from that: right edge
     * MARK_CARD_GAP to the left of the sign, centred on the sign's height, then
     * clamped inside the paper. Pure numbers in, pure numbers out — the caller
     * can call it twice (estimate, then measured) and both passes agree.
     */
    function markCardSpotAt(anchor, cardW, cardH) {
      const stack = stackRef.current;
      const box = stack ? stack.getBoundingClientRect() : null;
      const stackW = (box && box.width) || 0;
      const stackH = (stack && stack.scrollHeight) || (box && box.height) || 0;
      let left = anchor.left - MARK_CARD_GAP - cardW;
      let top = anchor.top + anchor.height / 2 - cardH / 2;
      left = clampNum(left, 8, Math.max(8, stackW - cardW - 8));
      top = clampNum(top, 8, Math.max(8, stackH - 8));
      return { left: Math.round(left), top: Math.round(top) };
    }

    /**
     * R53: put a read-only card next to the point that was clicked.
     *
     * It used to hang under the caret's line, which on a wide paper meant the
     * card could open a screen away from the line the writer was pointing at.
     * Now the card opens at the click: to the right of it when there is room,
     * flipped to the left when there is not, always inside the paper.
     *
     * R203: a click on a margin sign is not a click in the text. The sign *is*
     * the thing the card belongs to and its box never moves, so that path
     * anchors to the sign (see markCardSpotAt) instead of to the pixel that was
     * hit — which is what made the card shift a little on every click.
     */
    function openMarkView(mark, ev, anchorEl) {
      const stack = stackRef.current;
      if (!stack || !mark) return;
      // R53f：下划线 / 删除线的卡片只剩一个「删除」按钮，实测约 84×32，比批注卡小
      // 一大截。还按批注卡的尺寸去避让的话，卡片会在离点击处很远的地方落地，看着像
      // 点错了地方。两种尺寸分开算。
      // R204：批注卡横过来排（正文在左、按钮在右），宽 272、高最多 70+12；这里只用
      // 来先放个大概位置，真尺寸由 layout effect 量到后重算。
      // R205：批注卡收到 240；线卡里现在左边多了一段被划掉的引文（1~3 行），不再是
      // 只有按钮的 84×32，估值按「一短句引文 + 按钮列」给 170×58。
      const compact = String(mark.kind) !== 'comment';
      const cardW = compact ? 170 : 240;
      const cardH = compact ? 58 : 96;
      const box = stack.getBoundingClientRect();
      const stackW = box.width || 0;
      const vh = window.innerHeight || 768;
      const anchor = markAnchorOf(anchorEl);
      let spot = null;
      if (anchor) {
        // 估值只够先把卡放个大概位置；真尺寸由下面的 layout effect 量到后再算一次。
        spot = markCardSpotAt(anchor, cardW, cardH);
      } else {
        // R190: `Number(ev && ev.clientX)` is 0 for a null event (JavaScript
        // coerces null to 0, which is finite) — the programmatic path used to
        // pin the card at the paper's top-left corner. Only trust real numbers.
        const evx = ev && typeof ev.clientX === 'number' ? ev.clientX : NaN;
        const evy = ev && typeof ev.clientY === 'number' ? ev.clientY : NaN;
        let cx = evx;
        let cy = evy;
        if (!Number.isFinite(cx) || !Number.isFinite(cy)) {
          // Keyboard / programmatic open: fall back to the mark's own first line.
          const hl = hlRef.current;
          const node = hl && hl.querySelector('mark[data-id="' + String(mark.id) + '"]');
          const rects = node ? node.getClientRects() : [];
          const r0 = rects && rects.length ? rects[0] : null;
          cx = r0 ? r0.left + 2 : box.left + box.width / 2;
          cy = r0 ? r0.top + r0.height / 2 : box.top + 80;
        }
        // Paper-relative: the card lives inside `.nw-stack`, so it scrolls with
        // the words instead of hovering over the chrome.
        const localX = cx - box.left;
        let left = localX + 16;
        if (left + cardW > stackW - 8) left = localX - cardW - 16;
        left = clampNum(left, 8, Math.max(8, stackW - cardW - 8));
        // Prefer level with the click; when the card would run off the bottom of
        // the window, open it above the click instead of under it.
        let top = cy - 14;
        if (top + cardH > vh - 8) top = cy - cardH - 10;
        top = clampNum(top - box.top, 8, Math.max(8, (stack.scrollHeight || box.height) - 8));
        spot = { left: Math.round(left), top: Math.round(top) };
      }
      setMarkView({ mark: mark, left: spot.left, top: spot.top, anchor: anchor });
      // Light the line the card belongs to, so the paper answers the click.
      const hl = hlRef.current;
      const nodes = hl ? hl.querySelectorAll('mark[data-id]') : [];
      for (let i = 0; i < nodes.length; i += 1) {
        const on = String(nodes[i].getAttribute('data-id')) === String(mark.id);
        if (on) nodes[i].setAttribute('data-active', '1');
        else nodes[i].removeAttribute('data-active');
      }
      const signs = gutterRef.current ? gutterRef.current.querySelectorAll('.nw-mark-side') : [];
      for (let i = 0; i < signs.length; i += 1) {
        const on = String(signs[i].getAttribute('data-id')) === String(mark.id);
        if (on) signs[i].setAttribute('data-active', '1');
        else signs[i].removeAttribute('data-active');
      }
    }

    /**
     * R204: open the card for a margin sign, and do nothing if it is already open.
     *
     * Hover now opens the card (`pointerenter`), and the click handler still
     * fires on the same visit — without this guard the second call would replace
     * the state object, re-run the layout effect and hand React a new card node,
     * which reads as a flicker right under the pointer.
     */
    function openMarkViewForSign(mark, ev, sign) {
      cancelMarkClose();
      const cur = markViewRef.current;
      if (cur && cur.mark && mark && String(cur.mark.id) === String(mark.id)) return;
      openMarkView(mark, ev, sign);
    }

    function closeMarkView() {
      setMarkView((cur) => (cur ? null : cur));
      const hl = hlRef.current;
      const nodes = hl ? hl.querySelectorAll('mark[data-active]') : [];
      for (let i = 0; i < nodes.length; i += 1) nodes[i].removeAttribute('data-active');
      const signs = gutterRef.current ? gutterRef.current.querySelectorAll('.nw-mark-side[data-active]') : [];
      for (let i = 0; i < signs.length; i += 1) signs[i].removeAttribute('data-active');
    }

    // R203: settle the anchored card on its real box.
    //
    // openMarkView can only guess the size (200×150 for a comment card), but a
    // comment card is ~81px tall and a strike card ~32px — so the first pass is
    // centred on an imaginary card. Once the card is in the DOM its measured
    // size goes back through markCardSpotAt, which is a pure function of the
    // sign's box: the second pass lands on the same numbers every time the same
    // sign is opened, which is what makes the card stop shifting between clicks.
    // It runs before paint, so nobody sees the guess.
    React.useLayoutEffect(() => {
      const cur = markView;
      if (!cur || !cur.anchor) return;
      const node = markCardRef.current;
      if (!node) return;
      const w = node.offsetWidth;
      const hgt = node.offsetHeight;
      if (!w || !hgt) return;
      const spot = markCardSpotAt(cur.anchor, w, hgt);
      if (spot.left === cur.left && spot.top === cur.top) return;
      setMarkView({ mark: cur.mark, left: spot.left, top: spot.top, anchor: cur.anchor });
    }, [markView]);

    // R204: a collapse timer that fires after the editor unmounts would setState
    // on a dead component; drop it with the editor.
    React.useEffect(() => () => cancelMarkClose(), []);

    // ------------------------------------------------- 选中 → 修改建议 (R73) --
    /**
     * Where the button should sit for a given character offset: just under the
     * line that offset is on, inside `.nw-surface` coordinates.
     *
     * Measured from the mirror rather than from the pointer because the pointer
     * is not where the selection ends in a corner case that actually happens —
     * the typewriter re-centres the page the moment a drag ends, and a button
     * pinned to the old pointer position would hang over unrelated words.
     * Returns null when there is nothing to measure (no textarea/mirror).
     */
    function selBtnAnchor(offset) {
      const v = resolveScroller(false);
      const sc = v && v.el;
      const mir = caretRef.current;
      const surf = surfaceRef.current;
      if (!sc || !mir || !surf) return null;
      const m = measureCaret(offset, v);
      if (!m) return null;
      const mirRect = mir.getBoundingClientRect();
      const surfRect = surf.getBoundingClientRect();
      const scrollTop = sc.scrollTop || 0;
      const vx = mirRect.left + (Number(m.left) || 0);
      const vy = (v.kind === 'document'
        ? m.top - scrollTop
        : m.top - scrollTop + sc.getBoundingClientRect().top) + (Number(m.height) || 18);
      return { x: vx - surfRect.left + 6, y: vy - surfRect.top + 8, w: surfRect.width, h: surfRect.height };
    }

    /** Clamps an anchor into the paper and commits it to state. */
    function applySelBtnAnchor(start, end, anchor) {
      if (!anchor) return false;
      const btnW = 110;
      const btnH = 30;
      let x = anchor.x;
      let y = anchor.y;
      if (x + btnW > anchor.w - 8) x = Math.min(anchor.w - btnW - 8, x);
      if (y + btnH > anchor.h - 8) y = anchor.y - btnH - 30;
      x = Math.max(8, x);
      y = Math.max(8, y);
      setSelBtn({ start: start, end: end, x: Math.round(x), y: Math.round(y) });
      return true;
    }

    /**
     * Puts the little 「修改建议」 button at the end of the selection.
     *
     * Only mouse selections get it (`mouseup` is the trigger): the user asked
     * for "用鼠标选中一些文字", and a keyboard selection is usually mid-sentence
     * navigation rather than a request.
     */
    function showSelBtn(ev) {
      if (typeof propsRef.current.onAdviceSelection !== 'function') return;
      const ta = taRef.current;
      if (!ta || composingRef.current) return;
      const a = Number(ta.selectionStart) || 0;
      const b = Number(ta.selectionEnd) || 0;
      const start = Math.min(a, b);
      const end = Math.max(a, b);
      // Empty selection, whitespace only, or a whole chapter: nothing to ask
      // about (the chapter-wide read is what the dock's 修改建议 does).
      if (end <= start || end - start > 4000) {
        hideSelBtn();
        return;
      }
      if (!String(ta.value.slice(start, end)).trim()) {
        hideSelBtn();
        return;
      }
      if (applySelBtnAnchor(start, end, selBtnAnchor(end))) return;
      // Measurement failed (no mirror yet): fall back to the pointer, clamped.
      const surf = surfaceRef.current;
      const surfRect = surf ? surf.getBoundingClientRect() : null;
      if (!surfRect) return;
      const cx = ev ? Number(ev.clientX) : NaN;
      const cy = ev ? Number(ev.clientY) : NaN;
      if (!Number.isFinite(cx) || !Number.isFinite(cy)) return;
      applySelBtnAnchor(start, end, { x: cx - surfRect.left + 8, y: cy - surfRect.top + 14, w: surfRect.width, h: surfRect.height });
    }

    /**
     * Keeps the button on the same words after the page moves under it (the
     * typewriter re-centres on the release that ends a drag, and every later
     * write can re-run that centring). Cheap to no-op: it only measures while a
     * button is actually up.
     */
    function reseatSelBtn() {
      const cur = selBtnRef.current;
      if (!cur) return;
      const ta = taRef.current;
      if (!ta || document.activeElement !== ta) return;
      const a = Number(ta.selectionStart) || 0;
      const b = Number(ta.selectionEnd) || 0;
      if (Math.max(a, b) <= Math.min(a, b) || Math.min(a, b) !== cur.start || Math.max(a, b) !== cur.end) return;
      const anchor = selBtnAnchor(cur.end);
      if (!anchor) return;
      const btnW = 110;
      const btnH = 30;
      let x = anchor.x;
      let y = anchor.y;
      if (x + btnW > anchor.w - 8) x = anchor.w - btnW - 8;
      if (y + btnH > anchor.h - 8) y = anchor.y - btnH - 30;
      x = Math.max(8, Math.round(x));
      y = Math.max(8, Math.round(y));
      // Only commit a real move: setState inside the measure pass would
      // otherwise re-render the whole surface for a sub-pixel difference.
      if (Math.abs(x - cur.x) < 1 && Math.abs(y - cur.y) < 1) return;
      setSelBtn({ start: cur.start, end: cur.end, x: x, y: y });
    }

    function hideSelBtn() {
      setSelBtn((cur) => (cur ? null : cur));
    }

    /**
     * Re-checks the live selection: the button is only valid while the very
     * same range is still selected in a focused manuscript. Anything else (a
     * click elsewhere, an arrow key, a cut) means the writer moved on.
     */
    function syncSelBtn() {
      const cur = selBtnRef.current;
      if (!cur) return;
      const ta = taRef.current;
      if (!ta || document.activeElement !== ta) {
        hideSelBtn();
        return;
      }
      const a = Number(ta.selectionStart) || 0;
      const b = Number(ta.selectionEnd) || 0;
      if (Math.max(a, b) <= Math.min(a, b) || Math.min(a, b) !== cur.start || Math.max(a, b) !== cur.end) {
        hideSelBtn();
      }
    }

    /** Hands the frozen range to the app, which owns the suggestion window. */
    function openSelAdvice() {
      const cur = selBtnRef.current;
      if (!cur) return;
      const api = propsRef.current;
      const text = (taRef.current ? taRef.current.value : '').slice(cur.start, cur.end);
      hideSelBtn();
      if (typeof api.onAdviceSelection === 'function') {
        api.onAdviceSelection({ start: cur.start, end: cur.end, text: text });
      }
    }


    /** Delete a mark from the card, painting the change immediately. */
    /**
     * R134: 裁决一条标注——接受或拒绝。
     *
     * 批注：接受＝用批注写的那句话替换被标注的原文（作者在「读一遍」里写下的
     * 就是他想让这句话变成的样子）；拒绝＝原文一个字不动。
     * 删除线：接受＝把被划掉的几个字删掉；拒绝＝原文一个字不动。
     * 不论选哪个，这条标注都到此为止——裁决过的线不该继续挂在纸上。
     *
     * 改文本走 replaceRange，其它标注的位移由 commitSave 里的 save-diff 通道
     * 自动跟上（commitSave → onMarksShift），这边不手写位移。
     */
    function decideMarkOf(mark, accept) {
      if (!mark) return;
      const kind = String(mark.kind || 'underline');
      const id = mark.id;
      const ta = taRef.current;
      // R209: the text as it was _before_ the verdict. Only an acceptance that
      // rewrites the chapter needs one — 拒绝 touches no text, so nothing to
      // match an undo against.
      const before = ta && accept && kind !== 'underline' ? ta.value : '';
      const row = Object.assign({}, mark);
      if (kind !== 'underline') {
        if (ta) {
          const len = ta.value.length;
          const start = clampNum(numOf(mark.start, 0), 0, len);
          const end = clampNum(numOf(mark.end, start), start, len);
          if (accept) {
            if (kind === 'comment') {
              const note = String(mark.note || '').trim();
              // 没写字就没什么可替换的：这一条按「拒绝」处理，只把标注收掉。
              if (note) replaceRange(start, end, note);
            } else if (kind === 'strike' && end > start) {
              replaceRange(start, end, '');
            }
          }
        }
      }
      removeMarkOf(id);
      if (before && ta && ta.value !== before) rememberAccepted(row, before);
    }

    /**
     * R209: keep an accepted verdict's annotation and before-image around.
     *
     * Accepting a strike rewrites the text through `execCommand` (R191), so the
     * browser CAN undo the words — but the row was already deleted from the
     * store, and Ctrl+Z brought back a sentence nobody had marked any more.
     * Keeping the row plus the exact text that preceded the verdict lets the
     * open path put the annotation back when the undo lands.
     */
    function rememberAccepted(row, before) {
      const list = acceptedUndoRef.current;
      list.push({ row: row, before: before });
      while (list.length > ACCEPTED_UNDO_MAX) list.shift();
    }

    /**
     * R209: which remembered verdict (if any) the current chapter text undoes.
     *
     * The newest entry wins: accepting the same annotation twice (or two
     * annotations over identical text) leaves two entries with the same
     * before-image, and the innermost undo is the one that just happened.
     */
    function acceptedUndoIndex(list, text) {
      if (!list || !list.length) return -1;
      for (let i = list.length - 1; i >= 0; i -= 1) {
        const entry = list[i];
        if (entry && entry.before === text) return i;
      }
      return -1;
    }

    /**
     * R209: a Ctrl+Z that lands the chapter back on a remembered before-image
     * means the writer undid an acceptance — repaint its annotation and persist
     * it again with its original id (R52 keeps the id stable).
     */
    function restoreAcceptedMarks() {
      const ta = taRef.current;
      const list = acceptedUndoRef.current;
      if (!ta || !list.length) return;
      const text = ta.value;
      let restored = 0;
      let at = acceptedUndoIndex(list, text);
      while (at >= 0) {
        const row = list.splice(at, 1)[0].row;
        const rows = marksRef.current || [];
        if (!rows.some((r) => r && String(r.id) === String(row.id))) {
          marksRef.current = rows.concat([row]);
          restored += 1;
          const create = propsRef.current.onMarkCreate;
          if (typeof create === 'function') {
            try {
              const done = create(row);
              if (done && typeof done.catch === 'function') done.catch(() => {});
            } catch (err) {
              /* the line is already back on the paper; persistence can retry */
            }
          }
        }
        at = acceptedUndoIndex(list, text);
      }
      if (restored) {
        rebuildHighlights();
        scheduleGutter();
        scheduleMeasure(false);
      }
    }

    function removeMarkOf(id) {
      if (id == null) return;
      const rows = marksRef.current || [];
      const target = rows.find((r) => r && String(r.id) === String(id));
      // R53: one delete removes every row that marks these words. Before this,
      // a range marked twice needed two deletes — the second row was invisible
      // (it drew on top of the first) but kept coming back.
      marksRef.current = rows.filter((r) => {
        if (!r) return false;
        if (String(r.id) === String(id)) return false;
        if (target && sameSpan(r, target)) return false;
        return true;
      });
      rebuildHighlights();
      closeMarkView();
      if (typeof p.onMarkRemove === 'function') {
        const done = p.onMarkRemove(id);
        if (done && typeof done.catch === 'function') done.catch(() => {});
      }
    }

    /**
     * R53: paint the note signs in the page margin.
     *
     * The old badge was a 12×9 box drawn at the end of the marked words, with a
     * negative `top` — it sat on the line above whenever the leading was tight,
     * which is exactly the "遮住字" the writer kept reporting. A sign in the
     * margin cannot overlap a glyph, and it is a real button instead of a
     * zero-width anchor that had to be hit-tested through the mirror.
     */
    function scheduleGutter() {
      if (gutterRafRef.current) return;
      gutterRafRef.current = window.requestAnimationFrame(() => {
        gutterRafRef.current = 0;
        paintGutter();
      });
    }

    function paintGutter() {
      const box = gutterRef.current;
      if (!box) return;
      // 重画前把上一轮的悬停点亮擦掉：签会被重建，正文上的 data-hover 却会留在
      // 旧节点上——不扫一遍的话，字改完之后会有一句一直亮着，像被选中了。
      const hl0 = hlRef.current;
      if (hl0) {
        const stale0 = hl0.querySelectorAll('[data-hover]');
        for (let i = 0; i < stale0.length; i += 1) stale0[i].removeAttribute('data-hover');
      }
      // R53e：签只属于有字的批注——空批注不再在页边留一枚什么都不指的签。
      // R176：批注/删除线即使还没写字也保留签。用户先在正文里划线、再回头
      // 写意见是常见顺序；签消失会让人以为批注没存上。下划线只有删除动作，
      // 仍然不占页边。
      const rows = (marksRef.current || []).filter(
        (r) => r && (String(r.note || '').trim()
          || String(r.kind || '') === 'comment'
          || String(r.kind || '') === 'strike'),
      );
      // The common case is "no notes in this chapter": leave the (empty) layer
      // alone instead of rewriting it on every measured frame while typing.
      if (!rows.length) {
        if (box.firstChild) clearNode(box);
        return;
      }
      const hl = hlRef.current;
      const stack = stackRef.current;
      if (!hl || !stack) return;
      const stackRect = stack.getBoundingClientRect();
      const stackW = stack.clientWidth || stackRect.width || 0;
      // R200：阅读页盖住写作区时纸面量不到。旧顺序是先把签清空再看尺寸，于是
      // 从阅读页回来一片空白；量不到就原样留着，等纸面重新可见时再画。
      if (stackW < 40 || !stackRect.height) return;
      const want = {};
      for (let i = 0; i < rows.length; i += 1) want[String(rows[i].id)] = rows[i];
      // R53b：签上写序号（本章之内按 start 排），否则同一行两条批注错开一格之
      // 后就是两枚一模一样的点，谁也认不出哪枚对哪句。悬停再点亮它那句。
      const seq = {};
      const ordered = rows.slice().sort((a, b) => (Number(a.start) || 0) - (Number(b.start) || 0));
      for (let i = 0; i < ordered.length; i += 1) seq[String(ordered[i].id)] = i + 1;
      const nodes = hl.querySelectorAll('mark.nw-hl-mark[data-id]');
      const placed = [];
      const seen = {};
      for (let i = 0; i < nodes.length; i += 1) {
        const el = nodes[i];
        const id = String(el.getAttribute('data-id') || '');
        if (!id || !want[id] || seen[id]) continue;
        const rects = el.getClientRects ? el.getClientRects() : [];
        if (!rects.length) continue;
        seen[id] = 1;
        const r0 = rects[0];
        placed.push({
          id: id,
          y: r0.top - stackRect.top + Math.min(r0.height, 26) / 2,
        });
      }
      if (!placed.length) return;
      placed.sort((a, b) => a.y - b.y);
      // R200：只有确认这一轮真有签要画，才清掉上一轮；上面的提前返回都不清。
      clearNode(box);
      // Two signs on the same line would stack; push the later one down a row of
      // its own rather than letting them overlap into one indistinguishable blob.
      // R53c：错开之后不再画引线（用户说那条细线看不出来），改由「悬停/点开
      // 时句子明显变色」来指认——签上的序号说第几条，句子亮起来说哪一行。
      let last = -Infinity;
      // R200：签放到纸的右侧留白里，不再压住正文最后的一两个字；窗口窄到
      // 没有留白时退回纸内右缘。
      const sc = scrollerRef.current;
      const scRect = sc ? sc.getBoundingClientRect() : stackRect;
      /* R200b：标注签贴稿纸的inner edge，不再放到纸外。正文左右各有
         padding（--nw-pad-x），末字不会压到签上，所以固定收在纸右边 6px。 */
      const left = Math.round(Math.max(8, stackW - 22));
      const SIDE_H = 16;
      for (let i = 0; i < placed.length; i += 1) {
        const row = placed[i];
        let y = row.y - SIDE_H / 2;
        if (y - last < SIDE_H + 2) y = last + SIDE_H + 2;
        last = y;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'nw-mark-side';
        const markRow = want[row.id] || {};
        const markKind = String(markRow.kind || '');
        const markNo = seq[row.id] || '';
        const kindName = markKind === 'strike' ? NW.t('删除线') : markKind === 'underline' ? NW.t('下划线') : NW.t('批注');
        const markLabel = markKind === 'comment'
          ? NW.t('第') + markNo + NW.t('条批注')
          : NW.t('第') + markNo + NW.t('处') + kindName;
        const markHint = String(markRow.note || markRow.quote || kindName).slice(0, 80);
        btn.setAttribute('data-id', row.id);
        btn.setAttribute('data-kind', markKind);
        btn.setAttribute('aria-label', markLabel);
        btn.title = '#' + markNo + ' ' + markHint;
        btn.textContent = String(seq[row.id] || '');
        btn.style.left = left + 'px';
        btn.style.top = Math.round(y) + 'px';
        // 悬停点亮它指的那句：同一行两条批注时，这是唯一的「谁是谁」。
        btn.addEventListener('mouseenter', () => {
          const own = hl.querySelectorAll('mark[data-id="' + row.id + '"]');
          for (let k = 0; k < own.length; k += 1) own[k].setAttribute('data-hover', '1');
        });
        btn.addEventListener('mouseleave', () => {
          const own = hl.querySelectorAll('mark[data-id="' + row.id + '"]');
          for (let k = 0; k < own.length; k += 1) own[k].removeAttribute('data-hover');
        });
        // R192：签本身就是入口。删除线签和批注签同位置、同形状，只换颜色；
        // 在签旁边开那张接受/拒绝的小卡，不必先去纸上找那一行。
        // R204：入口从「点」改成「聚焦」——鼠标停上来（或键盘 Tab 到签上）就展开，
        // 移开/MARK_HOVER_GRACE 内没走进卡片就收起。click 留着：触摸屏没有悬停，
        // 而且摄像头/触控笔的「点」比「停」更确定。
        btn.addEventListener('pointerenter', (ev) => openMarkViewForSign(markRow, ev, btn));
        btn.addEventListener('pointerleave', () => scheduleMarkClose());
        btn.addEventListener('focus', (ev) => openMarkViewForSign(markRow, ev, btn));
        btn.addEventListener('blur', () => scheduleMarkClose());
        btn.addEventListener('click', (ev) => {
          if (ev && typeof ev.preventDefault === 'function') ev.preventDefault();
          if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation();
          // R203: the sign, not the pixel inside it, is the anchor.
          openMarkViewForSign(markRow, ev, btn);
        });
        box.appendChild(btn);
      }
    }

    /**
     * R51/R52: a click inside the textarea lands on a character, and that
     * character may be inside a mark. There is no DOM element per mark here —
     * the textarea is one big node — so the mark is found by hit-testing the
     * painted mirror, whose rects are the ground truth for wrapped lines.
     */
    function markAtPoint(ev) {
      const hl = hlRef.current;
      if (!hl || !ev) return null;
      const x = Number(ev.clientX);
      const y = Number(ev.clientY);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
      const nodes = hl.querySelectorAll('mark[data-id]');
      for (let i = 0; i < nodes.length; i += 1) {
        const node = nodes[i];
        const rects = node.getClientRects ? node.getClientRects() : [];
        for (let r = 0; r < rects.length; r += 1) {
          const box = rects[r];
          // One pixel of slack: sub-pixel layout means the exact edge is not
          // reproducible, and a click on the last pixel of the line is still a
          // click on that line.
          if (x >= box.left - 1 && x <= box.right + 1 && y >= box.top - 1 && y <= box.bottom + 1) {
            const id = node.getAttribute('data-id');
            const rows = marksRef.current || [];
            for (let k = 0; k < rows.length; k += 1) {
              if (rows[k] && String(rows[k].id) === String(id)) return rows[k];
            }
          }
        }
      }
      return null;
    }

    function handleMarkClick(ev) {
      const ta = taRef.current;
      if (!ta) return;
      // R52: a click that ended a drag is the writer selecting words, not
      // asking about a line — the selection is about to become a new mark.
      // Anything else (including the second click of a double-click, which
      // leaves a word selected) is a real click on a line.
      const down = pointerDownRef.current;
      const moved = down && ev
        ? Math.abs(Number(ev.clientX) - down.x) + Math.abs(Number(ev.clientY) - down.y)
        : 0;
      if (moved > 6) {
        closeMarkView();
        return;
      }
      const at = ta.selectionStart;
      // Point first (exact, independent of the caret), offset as a fallback for
      // keyboard-driven clicks and for the tail of the last character.
      const hit = markAtPoint(ev)
        || (typeof at === 'number' && ta.selectionEnd === at ? (markAt(at, { edge: true }) || markAt(at - 1, { edge: true })) : null);
      if (!hit) {
        closeMarkView();
        return;
      }
      openMarkView(hit, ev);
    }

    // -------------------------------------------------------- find & replace --
    function openFind(open) {
      const f = findRef.current;
      const next = !!open;
      if (f.open === next) {
        if (next) {
          window.setTimeout(() => {
            const el = findInputRef.current;
            if (el) {
              el.focus();
              el.select();
            }
          }, 0);
        }
        return;
      }
      f.open = next;
      f.notice = '';
      f.index = 0;
      f.matches = [];
      if (next) refreshMatches();
      bumpFind();
      scheduleMeasure(false);
      if (next) {
        window.setTimeout(() => {
          const el = findInputRef.current;
          if (el) {
            el.focus();
            el.select();
          }
        }, 0);
      }
    }

    function closeFind(refocus) {
      const wasOpen = findRef.current.open;
      openFind(false);
      if (wasOpen && refocus !== false) {
        const ta = taRef.current;
        if (ta) ta.focus();
      }
    }

    function refreshMatches() {
      const ta = taRef.current;
      const f = findRef.current;
      if (!ta || !f.open) {
        f.matches = [];
        f.index = 0;
        bumpFind();
        return;
      }
      const matches = collectMatches(ta.value, f.query);
      f.matches = matches;
      if (!matches.length) {
        f.index = 0;
      } else {
        const selStart = ta.selectionStart || 0;
        const selEnd = ta.selectionEnd || 0;
        let exact = -1;
        for (let i = 0; i < matches.length; i += 1) {
          if (matches[i].start === selStart && matches[i].end === selEnd) {
            exact = i;
            break;
          }
        }
        if (exact >= 0) f.index = exact;
        else {
          let idx = 0;
          for (let i = 0; i < matches.length; i += 1) {
            if (matches[i].start <= selStart) idx = i;
            else break;
          }
          f.index = idx;
        }
      }
      bumpFind();
    }

    function selectMatch(index) {
      const ta = taRef.current;
      const f = findRef.current;
      if (!ta || !f.matches.length) return;
      const i = clampNum(Math.round(numOf(index, 0)), 0, f.matches.length - 1);
      f.index = i;
      const m = f.matches[i];
      try {
        ta.setSelectionRange(m.start, m.end);
      } catch (err) {
        /* ignore */
      }
      scrollOffsetToCenter(m.start);
      bumpFind();
    }

    function stepMatch(dir) {
      const ta = taRef.current;
      const f = findRef.current;
      if (!ta) return;
      if (!f.matches.length) refreshMatches();
      const list = findRef.current.matches;
      if (!list.length) {
        bumpFind();
        return;
      }
      const selStart = ta.selectionStart || 0;
      const selEnd = ta.selectionEnd || 0;
      let idx = -1;
      if (dir >= 0) {
        for (let i = 0; i < list.length; i += 1) {
          if (list[i].start > selStart || (list[i].start === selStart && list[i].end > selEnd)) {
            idx = i;
            break;
          }
        }
        if (idx < 0) idx = 0;
      } else {
        for (let i = list.length - 1; i >= 0; i -= 1) {
          if (list[i].end < selEnd || (list[i].end === selEnd && list[i].start < selStart)) {
            idx = i;
            break;
          }
        }
        if (idx < 0) idx = list.length - 1;
      }
      selectMatch(idx);
    }

    function scheduleNoticeClear() {
      if (noticeTimerRef.current) window.clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = window.setTimeout(() => {
        noticeTimerRef.current = 0;
        findRef.current.notice = '';
        bumpFind();
      }, 1800);
    }

    function doReplace() {
      const ta = taRef.current;
      const f = findRef.current;
      if (!ta || !f.query) return;
      if (!f.matches.length) refreshMatches();
      const list = findRef.current.matches;
      if (!list.length) return;
      let target = list[f.index] || null;
      if (!target || ta.selectionStart !== target.start || ta.selectionEnd !== target.end) {
        for (let i = 0; i < list.length; i += 1) {
          if (list[i].start === (ta.selectionStart || 0)) {
            target = list[i];
            break;
          }
        }
      }
      if (!target) target = list[f.index] || list[0];
      const restore = document.activeElement;
      try {
        ta.focus();
        ta.setSelectionRange(target.start, target.end);
      } catch (err) {
        return;
      }
      insertText(f.replace);
      if (restore && restore !== ta && typeof restore.focus === 'function') {
        try {
          restore.focus();
        } catch (err) {
          /* ignore */
        }
      }
      const nextList = findRef.current.matches;
      if (!nextList.length) return;
      const from = target.start + f.replace.length;
      let next = -1;
      for (let i = 0; i < nextList.length; i += 1) {
        if (nextList[i].start >= from) {
          next = i;
          break;
        }
      }
      selectMatch(next < 0 ? 0 : next);
    }

    function replaceAll() {
      const ta = taRef.current;
      const f = findRef.current;
      if (!ta || !f.query) return;
      const list = collectMatches(ta.value, f.query);
      if (!list.length) {
        f.notice = NW.t('无匹配');
        bumpFind();
        scheduleNoticeClear();
        return;
      }
      // One-shot rebuild: offsets stay consistent and nothing is applied twice.
      let out = '';
      let pos = 0;
      for (let i = 0; i < list.length; i += 1) {
        out += ta.value.slice(pos, list[i].start) + f.replace;
        pos = list[i].end;
      }
      out += ta.value.slice(pos);
      const caret = clampNum(list[0].start, 0, out.length);
      // R208: through execCommand, so one Ctrl+Z puts the old chapter back.
      replaceWholeText(out, caret, caret);
      flushNow();
      f.notice = NW.t('已替换 {0} 处', list.length);
      refreshMatches();
      bumpFind();
      scheduleNoticeClear();
    }

    // -------------------------------------------------------------- handlers --
    function handleInput() {
      const ta = taRef.current;
      if (!ta) return;
      // R73: typing replaces the selection with a caret; the 修改建议 button
      // was about the words that no longer exist as a range.
      hideSelBtn();
      valueRef.current = ta.value;
      // R209: this is also where a native undo lands (`input` fires for it too),
      // so check for an acceptance the writer just walked back before anything
      // else treats the buffer as freshly typed prose.
      if (acceptedUndoRef.current.length) restoreAcceptedMarks();
      // R108: apply the new height in this same task, before the browser paints.
      // Waiting for the next frame painted the column once at its old height —
      // on a deletion that is a blank strip that then snapped up, which read as
      // the page flashing every time a character was removed (and the more was
      // removed, the bigger the snap). Reading scrollHeight here forces the very
      // layout the frame pass would force anyway, just earlier, so it is the
      // same cost; autosizeWrite also pins the textarea's internal offset back
      // to zero (R107). During IME composition the frame pass owns it instead.
      if (!composingRef.current) autosizeWrite(autosizeRead(resolveScroller(false)));
      dirtyRef.current = true;
      typedAtRef.current = nowMs();
      // R68/R70: typing ends the sideways-arrow parking — a keystroke is
      // writing, and writing still gets the full centred typewriter.
      arrowNavRef.current = false;
      // R26: same as afterEdit — the status bar must say 未保存 from the first
      // keystroke, not 1.2s later when the debounce finally fires.
      const notify = propsRef.current.onDirty;
      if (typeof notify === 'function') {
        try {
          notify(true);
        } catch (err) {
          /* ignore */
        }
      }
      if (composingRef.current) {
        // IME composition: never re-centre mid-composition, and never persist a
        // half-composed word. handleCompositionEnd() schedules the save once the
        // text is actually committed (R99).
        emitSelection();
        return;
      }
      scheduleSave();
      if (findRef.current.open) refreshMatches();
      scheduleMeasure(true);
      notifyContent();
    }

    function handleKeyDown(ev) {
      const ta = taRef.current;
      if (!ta) return;
      // R227: keyCode 229 is the other IME shape — a composition keystroke
      // reported without isComposing (older Chrome/Safari, some Windows IMEs).
      // Escape then closed the findbar instead of cancelling the candidate.
      // onFindKeyDown() has always tested both; this handler only tested one.
      if (ev.isComposing || ev.keyCode === 229 || composingRef.current) return;
      const meta = ev.ctrlKey || ev.metaKey;

      if (ev.key === 'Tab' && !meta && !ev.altKey && !ev.shiftKey) {
        ev.preventDefault();
        insertText(TAB_TEXT);
        return;
      }
      if (meta && (ev.key === 'b' || ev.key === 'B')) {
        ev.preventDefault();
        wrapSelection('**');
        return;
      }
      if (meta && (ev.key === 'i' || ev.key === 'I')) {
        ev.preventDefault();
        wrapSelection('*');
        return;
      }
      if (meta && (ev.key === 's' || ev.key === 'S')) {
        ev.preventDefault();
        flushNow();
        return;
      }
      if (meta && ev.shiftKey && (ev.key === 'f' || ev.key === 'F')) {
        // R212: Ctrl+Shift+F = 全书搜索。放在 Ctrl+F 前面判断，否则 Shift 会被
        // 外层那条吞掉，变成「本章查找」。
        ev.preventDefault();
        if (onBookSearch) onBookSearch(String(findRef.current.query || ''));
        return;
      }
      if (meta && (ev.key === 'f' || ev.key === 'F')) {
        ev.preventDefault();
        openFind(true);
        return;
      }
      // R22: Alt+N starts the next chapter without leaving the keyboard, and
      // Alt+A toggles the revision panel. Ctrl+N / Ctrl+Shift+A would collide
      // with the browser (new window) and with nothing at all respectively, so
      // Alt is the safe modifier here.
      if (ev.altKey && !meta && !ev.ctrlKey && (ev.key === 'n' || ev.key === 'N') && onNewChapter) {
        ev.preventDefault();
        flushNow();
        onNewChapter();
        return;
      }
      if (ev.altKey && !meta && !ev.ctrlKey && (ev.key === 'a' || ev.key === 'A') && onToggleAdvice) {
        ev.preventDefault();
        onToggleAdvice();
        return;
      }
      if (ev.key === 'Escape') {
        // R51: the card is the topmost thing on the paper, so Escape closes it
        // before it reaches the find bar or the immersive exit.
        if (markViewRef.current) {
          ev.preventDefault();
          closeMarkView();
          return;
        }
        if (findRef.current.open) {
          ev.preventDefault();
          closeFind();
        }
        return;
      }

      // R68/R70: the horizontal arrows are handled separately, below, and must
      // NOT land in this set. Parking the typewriter here would also trip
      // isManuallyScrolling(), which returns before the reveal branch, so a
      // held arrow key would walk the caret off screen with the view frozen.
      // Vertical and paging keys park because the handler moves the viewport
      // itself; the horizontal keys only move the caret, so they park the
      // typewriter *and* the band and leave the page where it is.
      const nav =
        ev.key === 'PageUp' ||
        ev.key === 'PageDown' ||
        ev.key === 'Home' ||
        ev.key === 'End' ||
        ev.key === 'ArrowUp' ||
        ev.key === 'ArrowDown';
      const caretNav = ev.key === 'ArrowLeft' || ev.key === 'ArrowRight';
      if (caretNav) {
        // One press, one move: the caret keeps its own step and the page keeps
        // still. At a line crossing the caret legitimately jumps from the end
        // of one line to the start of the next — that alone already reads as
        // "it passed the punctuation and the character" — and until now the
        // typewriter slid a whole line under it at the same moment, so a single
        // press looked like two.
        arrowNavRef.current = true;
      }
      if (nav) {
        // Keyboard navigation counts as manual viewport movement: park the
        // typewriter for a moment so it cannot yank the view back.
        manualAtRef.current = nowMs();
        if ((ev.key === 'PageUp' || ev.key === 'PageDown') && !meta && !ev.altKey) {
          // The textarea is grown to full height, so its native paging would
          // jump to the document edge; page the outer column instead.
          ev.preventDefault();
          const view = resolveScroller(false);
          const sc = view && view.el;
          if (sc) {
            const viewH = sc.clientHeight || window.innerHeight || 0;
            const step = Math.max(60, viewH - lineHeightPx());
            const dir = ev.key === 'PageDown' ? 1 : -1;
            setScrollTop((sc.scrollTop || 0) + dir * step * (ev.shiftKey ? 0.5 : 1), view);
          }
        }
      }
    }

    // ---- chapter heading editing (R41 ①) ----------------------------------
    // The heading is a contenteditable div rather than an <input>: it must keep
    // the centred, wrapping, multi-line rendering the manuscript needs, and an
    // input would reset the height that chapterTitleH() subtracts from the
    // typewriter room. React keeps ownership of the text while it is NOT being
    // edited; only an accepted rename writes textContent directly, so a caret
    // is never thrown back to column 0 by a re-render mid-edit.

    function titleText() {
      const el = titleRef.current;
      if (!el) return '';
      // textContent, never innerText: innerText collapses on a hidden element
      // and would silently return '' if the pane is display:none.
      return String(el.textContent || '');
    }

    /** Collapse runs of whitespace: a heading is one logical line. */
    function normaliseTitle(raw) {
      return String(raw == null ? '' : raw).replace(/\s+/g, ' ').trim().slice(0, 120);
    }

    function paintTitle(text) {
      const el = titleRef.current;
      if (!el) return;
      el.textContent = text;
      el.setAttribute('data-editing', '0');
    }

    function handleTitleFocus() {
      const el = titleRef.current;
      if (!el) return;
      titleSavedRef.current = normaliseTitle(chapterTitle);
      el.setAttribute('data-editing', '1');
    }

    function handleTitleInput() {
      const el = titleRef.current;
      if (!el) return;
      // Mark the block as editing so the paint pass knows a caret lives here.
      // Never rewrite the DOM while an IME is composing.
      if (composingRef.current) return;
      el.setAttribute('data-editing', '1');
    }

    async function commitTitle(discard) {
      const el = titleRef.current;
      if (!el || titleBusyRef.current) return;
      if (discard === true) {
        paintTitle(titleSavedRef.current || chapterTitle);
        return;
      }
      const next = normaliseTitle(titleText());
      const current = normaliseTitle(chapterTitle);
      // An empty heading is almost always a mis-click on the text: keep the
      // stored one instead of wiping the row (updateChapter would replace it
      // with a placeholder and lose the writer's name).
      if (!next || next === current) {
        paintTitle(current || titleSavedRef.current);
        return;
      }
      if (!onRenameTitle) {
        paintTitle(current);
        return;
      }
      titleBusyRef.current = true;
      el.setAttribute('data-editing', '0');
      let applied = null;
      try {
        applied = await onRenameTitle(chapterId, next);
      } catch (err) {
        applied = null;
      }
      titleBusyRef.current = false;
      // The app answers with the title the row actually holds (it trims and
      // substitutes a placeholder for an empty value). Falling back to the
      // previous string keeps a failed write visually neutral.
      const finalText = applied == null ? current : String(applied);
      titleSavedRef.current = finalText;
      paintTitle(finalText);
      remeasureAfterTitle();
    }

    /** Renaming changes the heading's height (one line -> two) and therefore
     *  the typewriter room; re-run the same pass the [chapterTitle] effect does. */
    function remeasureAfterTitle() {
      if (!surfaceRef.current || !taRef.current) return;
      const view = resolveScroller(false);
      if (view) applyTypewriterRoom(view);
      autosize();
      scheduleMeasure(false);
    }

    function handleTitleKeyDown(ev) {
      if (!ev) return;
      // IME: while a candidate window is open, Enter/Escape pick and cancel the
      // candidate — they are not "commit" and "revert" for the heading.
      if (ev.isComposing || composingRef.current) return;
      // Escape must be swallowed here: the app listens for it in the capture
      // phase to leave immersive mode, and defaultPrevented is its only test.
      const key = ev.key;
      if (key === 'Enter') {
        ev.preventDefault();
        ev.stopPropagation();
        const el = titleRef.current;
        if (el && typeof el.blur === 'function') el.blur();
        return;
      }
      if (key === 'Escape') {
        ev.preventDefault();
        ev.stopPropagation();
        const el = titleRef.current;
        commitTitle(true).then(() => {
          if (el && typeof el.blur === 'function') el.blur();
        });
        return;
      }
      // Every other key stays local: the global map owns Ctrl+S, Ctrl+F, Tab.
      ev.stopPropagation();
    }

    function handleTitleBlur() {
      commitTitle(false);
    }

    function handleTitlePaste(ev) {
      const clip = ev && ev.clipboardData;
      if (!clip || typeof clip.getData !== 'function') return;
      ev.preventDefault();
      const raw = clip.getData('text/plain') || clip.getData('text') || '';
      const text = normaliseTitle(raw);
      if (!text) return;
      // insertText keeps the browser's own undo stack alive, unlike writing
      // textContent, and it handles an existing selection correctly.
      let ok = false;
      try {
        ok = document.execCommand('insertText', false, text);
      } catch (err) {
        ok = false;
      }
      if (!ok) {
        const el = titleRef.current;
        if (el) el.textContent = normaliseTitle(titleText() + text);
      }
      handleTitleInput();
    }

    function handleTitleDrop(ev) {
      // Dropping prose into the heading would bring invisible formatting along;
      // the heading only ever accepts plain text, like the paste handler above.
      ev.preventDefault();
    }

    function handleBlur() {
      // R102: leaving the manuscript is the most common way to stop writing —
      // persist the caret here instead of waiting for the debounce to expire.
      flushCaretNow();
      flushNow();
      // Unfocused editor: the painted caret hides (the browser has no caret of
      // its own to show either). A measurement pass is all that is needed.
      // R71: and the paragraph fade lifts — an unfocused page is being read, so
      // every line comes back to full strength (paintFocus parks on this ref).
      editorFocusedRef.current = false;
      // R73: the 修改建议 button belongs to a selection the writer is holding;
      // leaving the manuscript is the end of that.
      hideSelBtn();
      scheduleMeasure(false);
      repaintFocusSoon();
    }

    function handleCompositionStart() {
      composingRef.current = true;
      // Hide the painted caret; the IME draws its own composition UI.
      scheduleMeasure(false);
    }

    function handleCompositionEnd() {
      composingRef.current = false;
      const ta = taRef.current;
      if (!ta) return;
      valueRef.current = ta.value;
      dirtyRef.current = true;
      // IME text commits the same way a keystroke does: the writer is here.
      typedAtRef.current = nowMs();
      scheduleSave();
      if (findRef.current.open) refreshMatches();
      scheduleMeasure(true);
      // R227: handleInput() stops short of notifyContent() while composing, so
      // half-composed pinyin never reaches the status line. The commit is real
      // text though; without this line the shell kept the pre-IME buffer (word
      // count, 完稿 signature) until the writer typed something else.
      notifyContent();
    }

    function onFindKeyDown(ev, role) {
      // Enter commits an IME candidate. Acting on that Enter moved the caret off
      // the hit, and in the replace box it wrote a half-composed word into the
      // manuscript — the same guard handleKeyDown has had since it was written.
      if (ev.isComposing || ev.keyCode === 229) return;
      if (ev.key === 'Escape') {
        ev.preventDefault();
        ev.stopPropagation();
        closeFind();
        return;
      }
      if (ev.key === 'Enter') {
        ev.preventDefault();
        ev.stopPropagation();
        if (role === 'replace') doReplace();
        else stepMatch(ev.shiftKey ? -1 : 1);
        return;
      }
      if (ev.key === 'F3') {
        ev.preventDefault();
        stepMatch(ev.shiftKey ? -1 : 1);
      }
    }

    // ------------------------------------------------------- external API ----
    if (!apiRef.current) {
      apiRef.current = {
        /**
         * Replace the whole buffer and persist it immediately.
         * G6: 返回的 Promise 在这份正文确认落盘时 resolve(true)，失败 resolve(false)，
         * 调用方（一键排版等）必须 await 它，才知道 flush 是否真的写成了。
         */
        setContent(next) {
          const ta = taRef.current;
          if (!ta) return Promise.resolve(false);
          const text = typeof next === 'string' ? next : '';
          setEditorText(text, text.length, text.length);
          return flushNow();
        },
        /**
         * R222: mirror a draft typed in the 摸鱼 strip without stealing the
         * view. The writer is looking at the strip, so the manuscript must
         * follow the text quietly: the caret keeps its offset (clamped into the
         * new length) and the frame is a *layout* pass only. Going through
         * setContent() here would park the caret at the end and re-centre the
         * column on it every mirrored keystroke — the mirrored text would
         * arrive by the page lurching to the bottom.
         */
        setContentLive(next) {
          const ta = taRef.current;
          if (!ta) return;
          const text = typeof next === 'string' ? next : '';
          if (ta.value === text) return;
          const caret = clampNum(numOf(ta.selectionStart, text.length), 0, text.length);
          ta.value = text;
          valueRef.current = text;
          try {
            ta.setSelectionRange(caret, caret);
          } catch (err) {
            /* ignore */
          }
          dirtyRef.current = true;
          const notifyDirty = propsRef.current.onDirty;
          if (typeof notifyDirty === 'function') {
            try {
              notifyDirty(true);
            } catch (err) {
              /* ignore */
            }
          }
          scheduleSave();
          if (findRef.current.open) refreshMatches();
          rebuildHighlights();
          notifyContent();
          scheduleMeasure(false);
        },
        getContent() {
          return currentValue();
        },
        flush() {
          return flushNow();
        },
        replaceRange(start, end, text) {
          replaceRange(start, end, text);
        },
        insertAtCursor(text) {
          insertText(typeof text === 'string' ? text : String(text == null ? '' : text));
        },
        focus() {
          const ta = taRef.current;
          if (ta) ta.focus();
        },
        /** R183: focus the manuscript heading and select it for replacement. */
        focusTitle() {
          const el = titleRef.current;
          if (!el) return;
          try {
            el.focus({ preventScroll: false });
            const range = document.createRange();
            range.selectNodeContents(el);
            const sel = window.getSelection();
            if (!sel) return;
            sel.removeAllRanges();
            sel.addRange(range);
          } catch (err) {
            try {
              el.focus();
            } catch (err2) {
              /* ignore */
            }
          }
        },
        /**
         * R103: put the caret where the writer stopped and make sure it is on
         * screen. "继续写" switches the view while the pane is still laying out,
         * so retry across a few frames; focusing also lets the browser scroll
         * the insertion point into view by itself.
         */
        revealCaret() {
          const ta = taRef.current;
          if (!ta) return;
          const id = chapterIdRef.current;
          const saved = id ? readCaret(id) : null;
          const at = saved == null ? ta.value.length : Math.min(saved, ta.value.length);
          try {
            // R105: keep the browser from doing its own jump-scroll to the
            // insertion point. Our landing pass decides the final position;
            // two competing scrolls read as the page shaking on open.
            ta.focus({ preventScroll: true });
          } catch (err) {
            try {
              ta.focus();
            } catch (err2) {
              /* ignore */
            }
          }
          try {
            ta.setSelectionRange(at, at);
          } catch (err) {
            /* ignore */
          }
          // Arm the same pending landing the chapter effect uses: the measure
          // pass re-fixes the height and verifies the caret is on screen.
          landPendingRef.current = at;
          landDeadlineRef.current = Date.now() + 4000;
          const land = () => {
            const ta2 = taRef.current;
            if (!ta2) return;
            if ((ta2.selectionStart || 0) !== at) return;
            scheduleMeasure(false);
          };
          land();
          if (typeof window.requestAnimationFrame === 'function') {
            window.requestAnimationFrame(land);
          }
          window.setTimeout(land, 60);
          window.setTimeout(land, 200);
        },
        getSelection() {
          const ta = taRef.current;
          if (!ta) return { start: 0, end: 0, text: '' };
          const start = ta.selectionStart || 0;
          const end = ta.selectionEnd || 0;
          return { start, end, text: ta.value.slice(start, end) };
        },
        /**
         * R223: where the 摸鱼 strip should drop its own caret — the offset the
         * writer left in the manuscript.
         *
         * `focused` is reported so a caller can tell the two states apart, but it
         * is deliberately not what decides the offset: the dock button that opens
         * the strip takes the focus off the textarea on its way in, so by the time
         * the caller runs, `document.activeElement` is the button. The writer still
         * expects the strip to open on the sentence they were last in. What decides
         * is whether the manuscript is on screen at all — a strip opened from the
         * shelf (no editor mounted, `caret: null`) has no caret to inherit and
         * starts at the end of the chapter instead.
         */
        caretSeed() {
          const ta = taRef.current;
          if (!ta) return { caret: null, focused: false };
          const len = ta.value.length;
          const caret = clampNum(numOf(ta.selectionStart, len), 0, len);
          return { caret, focused: document.activeElement === ta };
        },
        /**
         * Scroller used by the host: `.nw-scroll` normally, an ancestor shell
         * pane or the document when the panel is not height-constrained.
         * Exposed so a host/test can verify which element typewriter drives.
         */
        getScroller() {
          const v = resolveScroller(true);
          return { kind: v.kind, el: v.el || null };
        },
        getScrollRatio() {
          const sc = (resolveScroller(false) || {}).el;
          if (!sc) return 0;
          const max = maxScrollTopOf(sc);
          if (max <= 0) return 0;
          return clampNum((sc.scrollTop || 0) / max, 0, 1);
        },
        /**
         * R227/P2-17: pixels, unambiguously.
         *
         * The old signature guessed the unit — `|value| <= 1` meant a ratio and
         * anything else pixels — so 「滚 1px」 scrolled a whole page and a ratio
         * of exactly 1 could not be told from a 1px request. Pixels are now the
         * only thing scrollTo() accepts; ratios got their own method below.
         *
         * The narrow legacy window stays for the callers still written against
         * the ratio API: only a fractional value inside (0,1) is a ratio now,
         * because an integer — 0 or 1 — is exactly the pixel request that used
         * to be swallowed. New code should never rely on it.
         */
        scrollTo(px) {
          // A programmatic scroll is an explicit intent: drop any queued
          // caret-centring, otherwise the pending measure pass would
          // immediately yank the viewport back to the caret.
          pendingCenterRef.current = false;
          const raw = numOf(px, 0);
          // Integers — 0 and 1 included — are pixels now; only a genuine
          // fraction is the old ratio spelling.
          const legacyRatio = raw > 0 && raw < 1;
          if (legacyRatio) setScrollTop(raw * maxScrollTop());
          else setScrollTop(raw);
        },
        /** R227: 0..1 of the scrollable height. The unambiguous ratio API. */
        scrollToRatio(ratio) {
          pendingCenterRef.current = false;
          setScrollTop(clampNum(numOf(ratio, 0), 0, 1) * maxScrollTop());
        },
        setHighlights(list) {
          setHighlights(list);
        },
        /**
         * Scrolls an arbitrary character range to the vertical middle of the
         * viewport (R23). The advice panel used to approximate this with
         * getScrollRatio + scrollTo(start / textLength), which lands wherever
         * the ratio happens to point — often a screen away from the quoted
         * sentence. Measuring the offset is exact and costs one mirror pass.
         */
        centerRange(start, end) {
          // An explicit scroll is an intent: drop any queued caret centring so
          // the pending measure pass cannot yank the viewport back.
          pendingCenterRef.current = false;
          const v = resolveScroller(false);
          const sc = v && v.el;
          const ta = taRef.current;
          if (!sc || !ta) return false;
          const from = clampNum(numOf(start, 0), 0, ta.value.length);
          const m = measureCaret(from, v);
          if (!m) return false;
          const viewH = sc.clientHeight || window.innerHeight || 0;
          setScrollTop(m.top + m.height / 2 - viewH / 2, v);
          return true;
        },
        openFind() {
          openFind(true);
        },
      };
    }

    // -------------------------------------------------------------- effects --
    // Chapter switch: flush the outgoing buffer, then load the incoming one.
    // The app flushes through api.flush() before it switches (CONTRACT §6), so
    // this flush is a safety net for the buffer it still owns.
    React.useEffect(() => {
      const prevId = chapterIdRef.current;
      const nextId = chapterId;
      if (prevId === nextId) return;

      if (prevId != null && dirtyRef.current) flushNow();
      if (prevId != null) flushCaretNow();
      chapterIdRef.current = nextId;
      // R41 ①: a half-typed heading belongs to the chapter it was typed in.
      // Reset the restore point and repaint the incoming title explicitly,
      // because React may keep the same DOM node across the switch.
      titleSavedRef.current = chapter ? String(chapter.title || '').trim() : '';
      titleBusyRef.current = false;
      paintTitle(titleSavedRef.current);
      cancelSave();

      const ta = taRef.current;
      const text = chapter && typeof chapter.content === 'string' ? chapter.content : '';
      // R99: a draft left behind by a tab that closed mid-edit wins over the
      // disk copy. lastSavedRef keeps pointing at the disk text, so the first
      // autosave actually writes the recovered buffer instead of skipping it.
      const settings = propsRef.current.settings || {};
      const draft = nextId == null || settings.encryption === true ? null : readDraft(nextId);
      // R208: the draft only wins when it continues the text that is on disk.
      // A row rewritten elsewhere (同步、恢复版本、另一个标签页) leaves the old
      // draft describing prose nobody can see any more — applying it silently
      // replaced the newer text. `draftVerdict` decides once, and the app is
      // told either way so the restore (or the refusal) is never silent.
      const verdict = draftVerdict(draft, text, chapter && chapter.updatedAt);
      const body = verdict === 'recover' ? draft.text : text;
      if (draft && verdict === 'stale') dropDraft(nextId);
      if (draft && verdict !== 'none') {
        const notifyDraft = propsRef.current.onDraft;
        if (typeof notifyDraft === 'function') {
          try {
            notifyDraft({ status: verdict === 'recover' ? 'recovered' : 'stale', at: draft.at });
          } catch (err) {
            /* a broken listener must not stop the chapter from opening */
          }
        }
      }
      valueRef.current = body;
      lastSavedRef.current = nextId == null ? null : text;
      marksTextRef.current = nextId == null ? null : text;
      dirtyRef.current = body !== text;
      highlightsRef.current = [];
      // R209: an undo entry belongs to the chapter whose text it quotes.
      acceptedUndoRef.current = [];
      manualAtRef.current = -1e9;
      // Switching chapters is not typing here: the first peer edit in the new
      // chapter should still be able to show itself.
      typedAtRef.current = -1e9;
      // R46: the cached caret line belonged to the old chapter's text.
      focusTopRef.current = -1;
      // R71: so did the cached paragraph band.
      paraBandRef.current = null;
      // R51: so did the card's mark and its offsets.
      setMarkView(null);
      // R73: and so did the 修改建议 button — its offsets point into the old text.
      setSelBtn(null);
      composingRef.current = false;

      const f = findRef.current;
      f.open = false;
      f.query = '';
      f.replace = '';
      f.matches = [];
      f.index = 0;
      f.notice = '';
      bumpFind();

      if (ta) {
        ta.value = body;
        // R100: land on the sentence the writer stopped at. Clamp because a
        // recovered draft can be shorter than the text the offset came from.
        const savedCaret = readCaret(nextId);
        // R103: without a saved offset a plain chapter open starts at the top
        // (browsing an old chapter should not jump to its end); the "继续写"
        // path asks for the end explicitly via api.revealCaret().
        const caretAt = savedCaret == null ? 0 : Math.min(savedCaret, body.length);
        try {
          ta.setSelectionRange(caretAt, caretAt);
        } catch (err) {
          /* ignore */
        }
        // New chapter => new content height: force the exact autosize path.
        invalidateAutosize();
        const view = syncScroller();
        // The lane is chapter-independent but the pane may have just been laid
        // out for the first time; it is cheap and idempotent.
        applyDockLane();
        if (view) {
          // Publish the typewriter room before measuring so the padding is final.
          applyTypewriterRoom(view);
        }
        autosize();
        if (view) {
          // R16 ⑦: typewriter mode pads the page by half a viewport above the
          // first line, so scrolling to 0 lands the text halfway down the pane —
          // which is what "导入后第一行从中间开始" was. Scrolling past exactly
          // that padding leaves the normal page margin and starts at line one.
          const start = typewriterRoom(view);
          expectedScrollTopRef.current = start;
          view.scrollTop = start;
        }
        rebuildHighlights();
        scheduleMeasure(false);
        // R100: 「继续写」 restores the exact caret, then centers it. Done after
        // autosize so the measurement is final — the typewriter padding above
        // would otherwise leave the restored line below the fold.
        // R103: settle the landing through the measure pass, which re-fixes
        // the height and verifies the caret is on screen.
        if (savedCaret != null && caretAt > 0) {
          // R102: the first paint of a freshly mounted editor can still have a
          // zero-height scroller (the panel was just switched in). A scroll
          // target clamped to 0 leaves the writer at the top of the chapter and
          // their last sentence only appears after a click.
          // R103: the pending offset is settled by the normal measure pass,
          // which re-fixes the height and verifies the caret is on screen; the
          // retries below just give layout a few chances to become real.
          landPendingRef.current = caretAt;
          landDeadlineRef.current = Date.now() + 4000;
          const land = () => {
            const ta2 = taRef.current;
            if (!ta2 || chapterIdRef.current !== nextId) return;
            if ((ta2.selectionStart || 0) !== caretAt) return;
            scheduleMeasure(false);
          };
          land();
          if (typeof window.requestAnimationFrame === 'function') {
            window.requestAnimationFrame(land);
          }
          window.setTimeout(land, 60);
          window.setTimeout(land, 200);
        }
      }
      // R99: a recovered draft is unsaved work — tell the status bar and let the
      // normal debounce write it. lastSavedRef still holds the disk text, so
      // commitSave() sees a real change and does not skip the write.
      if (body !== text) {
        const notify = propsRef.current.onDirty;
        if (typeof notify === 'function') {
          try {
            notify(true);
          } catch (err) {
            /* ignore */
          }
        }
        scheduleSave();
      }
      emitSelection();
    }, [chapterId]);

    // R212: 从全书搜索跳进来的那一下。等上面那个开章 effect 把正文灌进来之后
    // 再执行（它声明在后面，所以先跑），落点是「章内第几个字」——和 R211 给
    // 阅读页用的坐标是同一套，章换了也不怕。
    React.useEffect(() => {
      if (!jumpTo || jumpTo.nonce == null) return;
      // R227: a jump belongs to one chapter. When the writer opens another
      // chapter the old request must not replay its offset and search query.
      if (
        jumpTo.chapterId != null &&
        chapterId != null &&
        String(jumpTo.chapterId) !== String(chapterId)
      ) {
        return;
      }
      const ta = taRef.current;
      if (!ta) return;
      const at = clampNum(numOf(jumpTo.offset, 0), 0, ta.value.length);
      try {
        ta.setSelectionRange(at, at);
      } catch (err) {
        /* ignore */
      }
      scrollOffsetToCenter(at);
      const q = String(jumpTo.query || '');
      if (q) {
        // 打开查找条但**不去抢焦点**：人是从结果列表点过来的，下一件事多半是
        // 读那一段，光标留在纸面上才对。
        const f = findRef.current;
        f.open = true;
        f.query = q;
        f.notice = '';
        f.index = 0;
        f.matches = [];
        refreshMatches();
        const list = findRef.current.matches;
        if (list.length) {
          let idx = 0;
          for (let i = 0; i < list.length; i += 1) {
            if (list[i].start <= at) idx = i;
            else break;
          }
          selectMatch(idx);
        }
        scheduleMeasure(false);
      }
      if (typeof ta.focus === 'function') ta.focus();
      // R227: consume the request so it can never be replayed on a later mount.
      const handled = propsRef.current.onJumpHandled;
      if (typeof handled === 'function') {
        try {
          handled(jumpTo.nonce);
        } catch (err) {
          /* a broken listener must not break the jump */
        }
      }
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [jumpTo && jumpTo.nonce, chapterId]);

    // Renaming a chapter changes the heading's height (one line -> two), which
    // changes both the typewriter room and the textarea's minimum height. The
    // chapter effect above only runs on id changes, so re-measure here.
    React.useEffect(() => {
      if (!surfaceRef.current || !taRef.current) return;
      const view = resolveScroller(false);
      if (view) applyTypewriterRoom(view);
      autosize();
      rebuildHighlights();
      scheduleMeasure(false);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [chapterTitle]);


    // R46: turning the fade on/off must publish the attribute and re-place the
    // band; the next measure pass alone would take a keystroke. R54: the veils
    // no longer depend on immersive mode, but they DO depend on the page width
    // (their inset is derived from it) and on `--nw-gutter-x`, which
    // applyDockLane() rewrites on layout changes — so the band is re-placed
    // whenever the column geometry can have moved. R71: `focusLines` is no
    // longer a dependency because the band height is the paragraph's.
    React.useEffect(() => {
      // R253: 纸宽变了，带子的左右边就得重量一次，不能吃上一份缓存。
      veilXRef.current.w = -1;
      const view = resolveScroller(false);
      paintFocus(view, surfaceOrigin(view));
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [focusOn, pageWidth, effPageWidth]);

    // Adopt content the app pushed for the SAME chapter (version restore, AI
    // rewrite, LAN sync). Skipped when it merely echoes what we just saved,
    // which is what keeps the textarea effectively uncontrolled — no caret
    // jumping on save.
    //
    // R45: `adoptExternalText` keeps the caret where it was and does not dirty
    // the buffer. The previous one-liner reset the selection to the end of the
    // text, so every background rewrite — most visibly a phone edit arriving
    // over LAN — yanked the writer to the last line of the chapter.
    const incomingContent =
      chapter && typeof chapter.content === 'string' ? chapter.content : null;
    React.useEffect(() => {
      if (incomingContent === null || chapterIdRef.current == null) return;
      const ta = taRef.current;
      if (!ta) return;
      if (incomingContent === ta.value) return;
      if (incomingContent === lastSavedRef.current) return;
      // G5: 在飞/排队那几份正文的回声（app 保存完成后回填 chapter 的那份）不是
      // 外部改写，不能当成外部正文采纳，也不能触发冲突提示；基线等保存落定后
      // 再推进。flight 已结算但 app 的回声晚到时，它要么等于 lastSavedRef、
      // 要么等于 ta.value，上面两行已拦下。
      const flight = saveFlightRef.current;
      if (flight && flight.text === incomingContent) return;
      const queue = saveQueueRef.current;
      for (let i = 0; i < queue.length; i += 1) {
        if (queue[i].text === incomingContent) return;
      }
      adoptExternalText(incomingContent);
    }, [incomingContent]);

    // R47: annotations for the open chapter. The app owns the whole book's list
    // (the reading view shows all of it); this instance only draws its own
    // chapter, because a mark's offsets mean nothing in another chapter's text.
    const marksIn = p.marks;
    const marksChapterId = chapter && chapter.id != null ? String(chapter.id) : '';
    React.useEffect(() => {
      if (!marksChapterId) return;
      const list = (Array.isArray(marksIn) ? marksIn : []).filter(
        (row) => row && String(row.chapterId) === marksChapterId,
      );
      setMarks(list);
      // R51: if the card was describing a mark that has just been deleted (here
      // or on the phone), it has nothing left to describe.
      const open = markViewRef.current;
      if (open && open.mark && !list.some((row) => String(row.id) === String(open.mark.id))) {
        setMarkView(null);
      }
    }, [marksIn, marksChapterId]);

    // Listeners are attached once; every callback reads refs for freshness.
    React.useEffect(() => {
      // Manual-viewport detection. Wheel/touch and keyboard paging are
      // unambiguous. A bare scroll event is only manual when it did not land on
      // the offset the script itself just requested, so the typewriter's own
      // centred scrollTop never counts as "the user took over".
      //
      // The handlers are stored in a ref so bindScrollHooks() can rebind them
      // when resolveScroller() picks a different element (e.g. the host's panel
      // turns out to be the real scroller instead of `.nw-scroll`).
      const markManual = () => {
        manualAtRef.current = nowMs();
      };
      const onWheel = markManual;
      const onTouchMove = markManual;
      const onScroll = () => {
        // R248：这条要在所有 early return 之前——上面那些「这次滚动是我们自己
        // 造的」判断会把事件丢掉，但用户看到的位移已经发生了，按钮该跟着变。
        const st = scrollerRef.current ? scrollerRef.current.scrollTop || 0 : 0;
        setShowToTop((prev) => (prev === st > 240 ? prev : st > 240));
        // R200：签挂在纸上，滚动后要跟着重排。
        scheduleGutter();
        // R46: the fade is positioned in viewport pixels, so it has to follow
        // the scroller even when the caret did not move. This uses the cached
        // line top only — no rect, no mirror, no reflow.
        repaintFocusSoon();
        // R107: a scroll we caused may still deliver its event after a second
        // programmatic scroll superseded it (chapter landing + centring). Those
        // are not the writer taking over; ignoring them keeps the typewriter
        // from parking and then snapping back a frame later.
        if (nowMs() - programmaticAtRef.current < 150) return;
        const sc = scrollerRef.current;
        const at = sc ? sc.scrollTop || 0 : 0;
        if (Math.abs(at - expectedScrollTopRef.current) <= 2) return;
        // R73: the 修改建议 button is anchored to viewport pixels, so a *manual*
        // scroll would leave it next to the wrong words. It is dropped rather
        // than re-measured; the programmatic scrolls above (typewriter centring
        // right after the drag ends) must not count, or the button would vanish
        // the moment it appears.
        hideSelBtn();
        // R53: the corner menu is anchored to the capsule, not to a line, so a
        // scroll can leave it alone — but the card points at words, so it goes.
        if (markViewRef.current) closeMarkView();
        markManual();
      };
      scrollHooksRef.current = { wheel: onWheel, touchmove: onTouchMove, scroll: onScroll };

      // Fallback for the case where the *real* scroller is not one we resolved
      // (or stops being it between two rechecks): a scroll that bubbles up to
      // the window still marks the viewport as user-controlled. Div scroll
      // events do not bubble, only the document's own scroll reaches window, so
      // when we already listen on document.scrollingElement this fires twice —
      // onScroll is idempotent (it either returns or re-stamps the same time).
      const onWindowScroll = () => onScroll();

      const onSelectionChange = () => {
        const ta = taRef.current;
        // R73: a selection change is also the only reliable signal that the
        // 修改建议 button must go — it fires when the range collapses, and
        // `syncSelBtn` re-checks the exact offsets so a new selection cannot
        // leave the old button pointing at the previous range.
        syncSelBtn();
        if (!ta || document.activeElement !== ta) return;
        scheduleMeasure(true);
      };
      // Window blur/focus also matter: the painted caret must disappear when
      // the whole app loses focus (Alt+Tab) even though the textarea keeps
      // document.activeElement, and reappear when the user comes back.
      const onWindowBlur = () => {
        winFocusedRef.current = false;
        hideSelBtn();
        scheduleMeasure(false);
      };
      const onWindowFocus = () => {
        winFocusedRef.current = true;
        scheduleMeasure(false);
      };
      const onMouseUp = () => {
        if (!draggingRef.current) return;
        draggingRef.current = false;
        // A drag-selection ended: re-centre once, now that it is safe to move.
        scheduleMeasure(true);
      };
      /**
       * R70: a plain click relocates the caret deliberately, so it ends the
       * sideways-arrow parking. Without this a writer who arrows along a line
       * and then clicks somewhere else would be left in "page never moves"
       * mode until they typed — the click is a statement of intent about where
       * they want to look, exactly like typing is.
       */
      const onPointerDown = (ev) => {
        const ta = taRef.current;
        if (!ta || ev.target !== ta) return;
        arrowNavRef.current = false;
      };
      const onBeforeUnload = (ev) => {
        // R99: write the synchronous draft *before* flushing — flushNow() clears
        // dirtyRef synchronously, and the IndexedDB write it starts is the one
        // the browser may abort as the page unloads.
        flushCaretNow();
        if (dirtyRef.current) {
          writeDraftNow();
          if (ev && typeof ev.preventDefault === 'function') {
            ev.preventDefault();
            ev.returnValue = '';
          }
        }
        flushNow();
      };
      const onVisibility = () => {
        if (document.visibilityState !== 'hidden') return;
        flushCaretNow();
        if (dirtyRef.current) writeDraftNow();
        flushNow();
      };
      // Resize can change which element scrolls: re-resolve before measuring.
      const onResize = () => {
        syncScrollerAndMeasure();
      };
      /**
       * R30: Ctrl/Cmd+F used to be caught only by the textarea's own onKeyDown,
       * so the shortcut died the moment focus left the manuscript — clicking the
       * shelf, the note card, or simply loading a chapter and typing nowhere.
       * The user reported it as "查找替换快捷键没反应", which was exactly that:
       * the handler existed, but only on one element.
       *
       * It is now a window capture listener, so it works whenever the writing
       * surface is mounted. Three guards keep it from stealing the key:
       *   - a dialog on top owns the keyboard (its own inputs must keep working);
       *   - the find bar's own inputs already handle it and must not re-enter;
       *   - the textarea path still handles it first (capture fires earlier, so
       *     opening twice is harmless — openFind() is idempotent).
       */
      // R227: the guards above promise "a dialog on top owns the keyboard", but
      // only `.nw-modal-mask` was recognised. 完稿预览 / 并排校样 are
      // role=dialog aria-modal=true overlays with no mask class, so Ctrl+F
      // opened a find bar hidden underneath the sheet and Ctrl+S saved for a
      // surface the writer is not looking at.
      const inDialogShell = (target) => !!(
        target
        && typeof target.closest === 'function'
        && target.closest('.nw-modal-mask, .nw-modal, [aria-modal="true"]')
      );
      const onFindShortcut = (ev) => {
        if (!(ev.ctrlKey || ev.metaKey) || ev.shiftKey || ev.altKey) return;
        if (String(ev.key || '').toLowerCase() !== 'f') return;
        const target = ev.target;
        if (inDialogShell(target)) return; // a dialog owns the key
        if (target && typeof target.closest === 'function' && target.closest('.nw-findbar')) return;
        ev.preventDefault();
        ev.stopPropagation();
        openFind(true);
      };
      // R73: Escape dismisses the 修改建议 button like any other transient popup.
      const onEscSelBtn = (ev) => {
        if (ev.key === 'Escape') hideSelBtn();
      };
      /**
       * R210: Ctrl/Cmd+S 以前只写在 textarea 的 onKeyDown 里，于是焦点一离开
       * 纸面（点了侧栏、点了页边签、刚打开一章还没点进去）就失灵——用户按下来
       * 只会看到浏览器自己的「另存为」。窗口级捕获监听补上，守卫与 Ctrl+F 相同：
       * 上面有对话框时不抢这个键，其余情况一律先存再让事件作废。
       */
      const onSaveShortcut = (ev) => {
        if (!(ev.ctrlKey || ev.metaKey) || ev.shiftKey || ev.altKey) return;
        if (String(ev.key || '').toLowerCase() !== 's') return;
        if (inDialogShell(ev.target)) return;
        ev.preventDefault();
        ev.stopPropagation();
        flushNow();
      };
      /**
       * G7: Ctrl/Cmd+Shift+F 是「全书搜索」。以前只有 textarea 的 onKeyDown
       * 认这个键，而 App 的 window capture（沉浸式开关）先一步 stopPropagation
       * 把它吞了，全书搜索永远收不到。App 已让出这个 chord；这里在编辑器自己的
       * capture 阶段直接接住它（不再依赖 textarea 焦点），并在对话框打开时放行。
       */
      const onBookSearchShortcut = (ev) => {
        if (!(ev.ctrlKey || ev.metaKey) || !ev.shiftKey || ev.altKey) return;
        if (String(ev.key || '').toLowerCase() !== 'f') return;
        if (inDialogShell(ev.target)) return;
        const openBook = propsRef.current.onBookSearch;
        if (typeof openBook !== 'function') return;
        ev.preventDefault();
        ev.stopPropagation();
        openBook(String(findRef.current.query || ''));
      };

      // Resolve against the live DOM (the refs are set by the time effects run)
      // and bind the scroll listeners to whatever actually scrolls.
      syncScroller();
      bindScrollHooks();
      document.addEventListener('selectionchange', onSelectionChange);
      window.addEventListener('beforeunload', onBeforeUnload);
      window.addEventListener('resize', onResize);
      window.addEventListener('scroll', onWindowScroll, { passive: true });
      // Capture phase on window: `blur` does not bubble, so only a capture
      // listener on window sees the textarea's own blur.
      window.addEventListener('blur', onWindowBlur, true);
      window.addEventListener('focus', onWindowFocus, true);
      document.addEventListener('visibilitychange', onVisibility);
      document.addEventListener('mouseup', onMouseUp);
      document.addEventListener('mousedown', onPointerDown);
      // R30: Ctrl/Cmd+F works from anywhere on the surface, not just the textarea.
      window.addEventListener('keydown', onFindShortcut, true);
      window.addEventListener('keydown', onSaveShortcut, true);
      window.addEventListener('keydown', onBookSearchShortcut, true);
      window.addEventListener('keydown', onEscSelBtn, true);

      let observer = null;
      const tryObserve = () => {
        if (typeof ResizeObserver !== 'function') return;
        const sc = scrollerRef.current;
        if (!sc) return;
        if (!observer) {
          observer = new ResizeObserver(() => {
            // The panel may just have been given a height (or lost one): the
            // scroller identity can change here, so re-resolve, rebind, measure.
            syncScrollerAndMeasure();
          });
          scrollObserverRef.current = observer;
        }
        try {
          observer.disconnect();
          observer.observe(sc);
        } catch (err) {
          /* observing a detached node throws in some engines */
        }
      };
      tryObserve();

      // The identity of the scroller is re-checked periodically and on every
      // layout-affecting event: host panels mount lazily, so a one-shot resolve
      // at mount time can see a still-collapsed panel.
      const recheckTimer = window.setInterval(() => {
        // R82: a hidden tab does not need to re-resolve the scroller every 1.5s
        // (the check walks the ancestor chain and reads computed styles).
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
        const prev = scrollerRef.current;
        syncScroller();
        if (scrollerRef.current !== prev) {
          tryObserve();
          // Identity changed without a resize event (lazy host mount): the
          // caret has to be re-centred for the new port.
          scheduleMeasure(true);
        }
      }, 1500);

      return () => {
        const hooks = scrollHooksRef.current;
        const bound = boundScrollRef.current;
        if (hooks && bound) {
          bound.removeEventListener('wheel', hooks.wheel);
          bound.removeEventListener('touchmove', hooks.touchmove);
          bound.removeEventListener('scroll', hooks.scroll);
        }
        boundScrollRef.current = null;
        scrollHooksRef.current = null;
        window.clearInterval(recheckTimer);
        document.removeEventListener('selectionchange', onSelectionChange);
        window.removeEventListener('beforeunload', onBeforeUnload);
        window.removeEventListener('resize', onResize);
        window.removeEventListener('scroll', onWindowScroll);
        window.removeEventListener('blur', onWindowBlur, true);
        window.removeEventListener('focus', onWindowFocus, true);
        document.removeEventListener('visibilitychange', onVisibility);
        document.removeEventListener('mouseup', onMouseUp);
        document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onFindShortcut, true);
      window.removeEventListener('keydown', onSaveShortcut, true);
      window.removeEventListener('keydown', onBookSearchShortcut, true);
      window.removeEventListener('keydown', onEscSelBtn, true);
        if (observer) observer.disconnect();
        if (measureRafRef.current) {
          if (typeof window.cancelAnimationFrame === 'function') {
            window.cancelAnimationFrame(measureRafRef.current);
          }
          measureRafRef.current = 0;
        }
        // R82: the focus repaint is also a rAF; left running it painted a caret
        // for a node that was already gone.
        if (focusRafRef.current) {
          if (typeof window.cancelAnimationFrame === 'function') {
            window.cancelAnimationFrame(focusRafRef.current);
          }
          focusRafRef.current = 0;
        }
        measureQueuedRef.current = false;
        if (measureTimerRef.current) {
          window.clearTimeout(measureTimerRef.current);
          measureTimerRef.current = 0;
        }
        if (noticeTimerRef.current) {
          window.clearTimeout(noticeTimerRef.current);
          noticeTimerRef.current = 0;
        }
        flushNow(); // last chance: never lose a debounce window
      };
    }, []);

    // Typography / theme / width changes: re-measure and re-fit after layout.
    React.useEffect(() => {
      if (!taRef.current) return;
      invalidateAutosize();
      // Font size, line height and (im)mersive width all change the column
      // geometry, which can move scrolling to a different element, and the
      // dock lane (it is derived from the page width).
      syncScrollerAndMeasure();
    }, [fontFamily, fontSize, lineHeight, pageWidth, theme, autoSaveMs, typewriterOn, immersive]);

    // Hand the imperative API to the app once.
    React.useEffect(() => {
      const fn = propsRef.current.registerApi;
      if (typeof fn === 'function') {
        try {
          fn(apiRef.current);
        } catch (err) {
          /* parent wiring bug: keep the editor alive */
        }
      }
    }, [p.registerApi]);

    // R193：这张卡是浮在纸上的，点到别处（书架、状态栏、正文空白）就该收起——
    // 以前只有 Escape、翻页和再点正文会关，点到旁边它会一直挂着。
    // 签本身不算「别处」：点另一枚签是换一条看，不是关掉不看了。
    React.useEffect(() => {
      if (!markView) return undefined;
      function onDocDown(ev) {
        const t = ev && ev.target;
        if (t && typeof t.closest === 'function'
          && (t.closest('.nw-mark-view') || t.closest('.nw-mark-side'))) return;
        closeMarkView();
      }
      document.addEventListener('pointerdown', onDocDown, true);
      return () => document.removeEventListener('pointerdown', onDocDown, true);
    }, [markView]);

    // R200：阅读页是盖在写作区上的浮层，关掉时编辑器不会重新挂载；纸面重新
    // 进入视野时补画一次页边签，否则要从书架上重开小说才看得到。
    React.useEffect(() => {
      const stack = stackRef.current;
      if (!stack || typeof IntersectionObserver !== 'function') return undefined;
      const io = new IntersectionObserver(() => scheduleGutter(), { threshold: 0.01 });
      try {
        io.observe(stack);
      } catch (err) {
        /* older engines */
      }
      return () => {
        try { io.disconnect(); } catch (err) { /* ignore */ }
      };
    }, []);

    // ---------------------------------------------------------------- render --
    const find = findRef.current;
    const matchTotal = find.matches.length;
    const matchPos = matchTotal ? Math.min(find.index + 1, matchTotal) : 0;
    const countText = find.notice || (find.query ? matchPos + '/' + matchTotal : '');

    // R51: the read-only mark card. Deliberately no <textarea> in it: the
    // writing surface is where the line is, so it is where you find out what the
    // line says; writing the note happens in 读一遍, where the whole page is
    // yours and there is room to think. 删除 is here because deleting is a
    // reading-time decision — you see the line is wrong and it is gone.
    //
    // R134：卡片从「删除」升级成裁决——批注与删除线给「接受 / 拒绝」，接受会真的
    // 改正文（见 decideMarkOf）；下划线没有「该改成什么」的语义，仍只有一个删除。
    const markKind = markView && markView.mark ? String(markView.mark.kind || 'underline') : '';
    const markIsLine = markKind === 'strike' || markKind === 'underline';
    // R205: 线卡要在自己框里写明「被划掉的是哪几个字」。优先取正文当下的字
    // （start/end 区间），取不到才退回建标注时存下的 quote。
    const markLiveText = (() => {
      const live = markView && markView.mark;
      const ta = taRef.current;
      if (!live || !ta) return '';
      const len = ta.value.length;
      const start = clampNum(numOf(live.start, 0), 0, len);
      const end = clampNum(numOf(live.end, start), start, len);
      return end > start ? String(ta.value.slice(start, end)) : '';
    })();
    const markCardText = markCardTextOf(markView && markView.mark, markLiveText);
    const markCard =
      markView && markView.mark
        ? h(
            'div',
            {
              className: 'nw-mark-view',
              'data-compact': markIsLine ? '1' : '0',
              'data-kind': markKind,
              role: 'dialog',
              'aria-label': NW.t('标注'),
              ref: markCardRef,
              style: { left: markView.left + 'px', top: markView.top + 'px' },
              // R204: 指针从签跨过 MARK_CARD_GAP 走进卡片时，「离开签」已经排了一个
              // 收起；进到这里就把它撤掉。离开卡片（或卡片里的焦点跑掉）再排一次。
              onPointerEnter: () => cancelMarkClose(),
              onPointerLeave: () => scheduleMarkClose(),
              onFocus: () => cancelMarkClose(),
              onBlur: (ev) => {
                const next = ev && ev.relatedTarget;
                const host = ev && ev.currentTarget;
                if (next && host && typeof host.contains === 'function' && host.contains(next)) return;
                // R204: 焦点回到页边签上时要留下这张卡——签自己的 focus 会重新开
                // 一次（同一个 id 是空操作），这里再排一个收起就会在 150ms 后把它关掉。
                if (next && typeof next.closest === 'function' && next.closest('.nw-mark-side')) return;
                scheduleMarkClose();
              },
              onMouseDown: (ev) => {
                // Do not let the card steal the caret from the textarea: that
                // would fire onSelect → scheduleMeasure and move the viewport.
                if (ev && typeof ev.preventDefault === 'function') ev.preventDefault();
              },
            },
            markKind === 'comment' || markCardText
              ? h(
                'div',
                {
                  className: 'nw-mark-view-note',
                  'data-empty': markCardText ? '0' : '1',
                },
                markCardText || NW.t('在「读一遍」里写这句话'),
              )
              : null,
            h(
              'div',
              { className: 'nw-mark-view-acts' },
              markKind === 'underline'
                ? h('button', {
                  type: 'button',
                  className: 'nw-mark-view-btn',
                  'data-danger': '1',
                  'data-glyph': '1',
                  title: NW.t('删除'),
                  'aria-label': NW.t('删除'),
                  onClick: () => {
                    // R52: go through removeMarkOf so the line disappears in this
                    // frame instead of waiting for the list to come back from
                    // IndexedDB — otherwise 删除 looks like it did nothing.
                    removeMarkOf(markView.mark.id);
                  },
                }, '✕ ' + NW.t('删除'))
                : h('button', {
                  type: 'button',
                  className: 'nw-mark-view-btn',
                  'data-primary': '1',
                  'data-glyph': '1',
                  title: markKind === 'comment'
                    ? NW.t('用批注里的话替换原文')
                    : NW.t('删掉被划掉的这几个字'),
                  'aria-label': NW.t('接受'),
                  onClick: () => decideMarkOf(markView.mark, true),
                }, '✓ ' + NW.t('接受')),
              markKind === 'underline'
                ? null
                : h('button', {
                  type: 'button',
                  className: 'nw-mark-view-btn',
                  'data-glyph': '1',
                  title: NW.t('拒绝'),
                  'aria-label': NW.t('拒绝'),
                  onClick: () => decideMarkOf(markView.mark, false),
                }, '✕ ' + NW.t('拒绝')),
            ),
          )
        : null;

    const findBar =
      chapter && find.open
        ? h(
            'div',
            {
              className: 'nw-findbar',
              role: 'search',
              'aria-label': NW.t('查找替换'),
            },
            h('button', {
              type: 'button',
              className: 'nw-find-x',
              title: NW.t('关闭') + ' (Esc)',
              'aria-label': NW.t('关闭'),
              onClick: () => closeFind(),
            }, NW.icon('x', { size: 11 })),
            h(
              'div',
              { className: 'nw-find-row' },
              h('input', {
                ref: findInputRef,
                className: 'nw-find-input',
                type: 'text',
                value: find.query,
                placeholder: NW.t('查找') + '…',
                spellCheck: false,
                autoComplete: 'off',
                'aria-label': NW.t('查找'),
                onChange: (ev) => {
                  findRef.current.query = ev.target.value;
                  refreshMatches();
                  scheduleMeasure(false);
                },
                onKeyDown: (ev) => onFindKeyDown(ev, 'find'),
              }),
              h('span', { className: 'nw-find-count', title: countText }, countText),
            ),
            h(
              'div',
              { className: 'nw-find-row' },
              h('input', {
                ref: replaceInputRef,
                className: 'nw-find-input',
                type: 'text',
                value: find.replace,
                placeholder: NW.t('替换为') + '…',
                spellCheck: false,
                autoComplete: 'off',
                'aria-label': NW.t('替换为'),
                onChange: (ev) => {
                  findRef.current.replace = ev.target.value;
                  bumpFind();
                },
                onKeyDown: (ev) => onFindKeyDown(ev, 'replace'),
              }),
            ),
            h(
              'div',
              { className: 'nw-find-actions' },
              mkBtn({
                children: NW.t('上一个'),
                title: NW.t('上一个') + ' (Shift+Enter)',
                onClick: () => stepMatch(-1),
                disabled: !matchTotal,
              }),
              mkBtn({
                children: NW.t('下一个'),
                title: NW.t('下一个') + ' (Enter)',
                onClick: () => stepMatch(1),
                disabled: !matchTotal,
              }),
              h('span', { className: 'nw-find-spacer' }),
              mkBtn({
                children: NW.t('替换'),
                title: NW.t('替换'),
                onClick: doReplace,
                disabled: !matchTotal,
                ghost: true,
              }),
              mkBtn({
                children: NW.t('全部替换'),
                title: NW.t('全部替换'),
                onClick: replaceAll,
                disabled: !find.query,
                ghost: true,
              }),
              // R212: 这一章找不到，多半是在别的章里——把词带过去全书找。
              onBookSearch
                ? mkBtn({
                    children: NW.t('全书'),
                    title: NW.t('在整本书里找') + ' (Ctrl+Shift+F)',
                    onClick: () => onBookSearch(String(findRef.current.query || '')),
                    ghost: true,
                  })
                : null,
            ),
          )
        : null;

    const body = chapter
      ? h(
          'div',
          { className: 'nw-page', ref: pageRef },
          // R41 ①: the heading is always mounted (a fresh chapter needs a place
          // to type its name) and is edited in place. Its text is written by the
          // ref callback / paintTitle instead of by React children: a re-render
          // mid-edit (save-state flips re-render the whole studio) would otherwise
          // reset the text to the stored title and yank the caret to column 0.
          h(
            'div',
            {
              className: 'nw-chaptertitle',
              ref: (el) => {
                titleRef.current = el;
                if (!el) return;
                if (el.getAttribute('data-editing') === '1') return;
                if (el.textContent !== chapterTitle) el.textContent = chapterTitle;
              },
              role: 'heading',
              'aria-level': 1,
              'aria-label': NW.t('章节标题'),
              contentEditable: onRenameTitle ? 'plaintext-only' : undefined,
              suppressContentEditableWarning: true,
              spellCheck: false,
              'data-empty': titlePlaceholder ? '1' : '0',
              'data-placeholder': NW.t('章节标题'),
              onKeyDown: onRenameTitle ? handleTitleKeyDown : undefined,
              onFocus: onRenameTitle ? handleTitleFocus : undefined,
              onBlur: onRenameTitle ? handleTitleBlur : undefined,
              onInput: onRenameTitle ? handleTitleInput : undefined,
              onPaste: onRenameTitle ? handleTitlePaste : undefined,
              onDrop: onRenameTitle ? handleTitleDrop : undefined,
            },
          ),
          h(
            'div',
            { className: 'nw-stack', ref: stackRef },
            h('div', { className: 'nw-hl', ref: hlRef, 'aria-hidden': 'true' }),
            h('div', { className: 'nw-caret', ref: caretRef, 'aria-hidden': 'true' }),
            // Thick caret: painted from the same mirror measurement the
            // typewriter uses, so its line always matches the centred one.
            // data-visible is owned imperatively by paintCaret() (it flips on
            // focus/selection/IME); it is deliberately NOT declared as a JSX
            // prop so React never resets the attribute on an unrelated render.
            h('div', { className: 'nw-cursor', ref: cursorRef, 'aria-hidden': 'true' }),
            h('textarea', {
              ref: taRef,
              className: 'nw-ta',
              rows: 1,
              wrap: 'soft',
              spellCheck: false,
              autoComplete: 'off',
              autoCorrect: 'off',
              autoCapitalize: 'off',
              // Grammarly (and similar extensions) inject overlays into the
              // textarea and re-scan on every keystroke; this opt-out is what
              // keeps typing smooth for users who have them installed.
              'data-gramm': 'false',
              'data-gramm_editor': 'false',
              'data-enable-grammarly': 'false',
              // Uncontrolled, but pre-filled so the first paint already has the
              // text (the mount effect then only re-affirms the same value).
              defaultValue: chapter && typeof chapter.content === 'string' ? chapter.content : '',
              // R62: an empty chapter was a title over a blank sheet with no
              // cursor visible on an idle page — it read as a failed render
              // rather than a new page. The placeholder is the only text on the
              // paper that is not the writer's.
              placeholder: NW.t('从这一句开始写…'),
              'aria-label': NW.t('正文'),
              onInput: handleInput,
              onKeyDown: handleKeyDown,
              onKeyUp: (ev) => {
                // R82: a bare Shift / Ctrl / Esc / Tab is not writing. Re-centring
                // on those pulled the page back while the writer was reading a
                // few lines further down.
                const key = ev && typeof ev.key === 'string' ? ev.key : '';
                if (key === 'Shift' || key === 'Control' || key === 'Alt' || key === 'Meta'
                  || key === 'CapsLock' || key === 'Escape' || key === 'Tab') return;
                scheduleMeasure(true);
              },
              onMouseDown: (ev) => {
                // R73: a new press starts a new selection; the previous
                // button described the old one.
                hideSelBtn();
                // Suppress re-centring until mouseup so a drag-selection is not
                // fought by the script while the pointer is still down.
                draggingRef.current = true;
                // R52: remember where the press started — a click and a drag
                // both end in `click`, and only one of them means "what is this
                // line?".
                pointerDownRef.current = ev
                  ? { x: Number(ev.clientX) || 0, y: Number(ev.clientY) || 0 }
                  : null;
              },
              // R73: the drag ended → offer 修改建议 for exactly what is selected.
              onMouseUp: (ev) => showSelBtn(ev),
              onBlur: handleBlur,
              onFocus: () => {
                // R71: focusing the manuscript lights its paragraph again.
                editorFocusedRef.current = true;
                scheduleMeasure(false);
                repaintFocusSoon();
              },
              onClick: (ev) => {
                scheduleMeasure(true);
                handleMarkClick(ev);
              },
              onCompositionStart: handleCompositionStart,
              onCompositionEnd: handleCompositionEnd,
              onSelect: () => {
                // R73: `select` fires on keyboard selections too, and it is the
                // earliest signal that the range the button described is gone.
                syncSelBtn();
                scheduleMeasure(true);
              },
              // R190：写作区不再造标注。右键落在一条已有标注上时把卡片叫出来，
              // 其它情况把菜单交还给浏览器（复制、粘贴照旧）。
              onContextMenu: (ev) => {
                const hit = markAtPoint(ev);
                if (!hit) return;
                if (ev && typeof ev.preventDefault === 'function') ev.preventDefault();
                openMarkView(hit, ev);
              },
            }),
            // R51: the read-only card. It sits inside `.nw-stack` so it scrolls
            // with the paper, and after the textarea so it is never buried under
            // the text it is describing.
            markCard,
            // R53: note signs live in the page margin, outside the words. Filled
            // imperatively by paintGutter() so a sign costs one absolutely
            // positioned button instead of an inline element in the mirror.
            h('div', {
              className: 'nw-mark-gutter',
              ref: gutterRef,
              onMouseDown: (ev) => {
                // A sign must not steal the caret from the textarea.
                if (ev && typeof ev.preventDefault === 'function') ev.preventDefault();
              },
              onClick: (ev) => {
                const node = ev && ev.target;
                if (!node || typeof node.closest !== 'function') return;
                const sign = node.closest('.nw-mark-side[data-id]');
                if (!sign) return;
                ev.preventDefault();
                ev.stopPropagation();
                const id = sign.getAttribute('data-id');
                const rows = marksRef.current || [];
                for (let i = 0; i < rows.length; i += 1) {
                  if (rows[i] && String(rows[i].id) === String(id)) {
                    // R203: same anchor rule as the sign's own handler.
                    // R204: and the same "already open" guard — a click on a sign
                    // whose card is already up must not rebuild it.
                    openMarkViewForSign(rows[i], ev, sign);
                    return;
                  }
                }
              },
            }),
          ),
        )
      : h(
          'div',
          { className: 'nw-empty' },
          h('div', { className: 'nw-empty-glyph' }, '\u270E'),
          h('div', { className: 'nw-empty-main' }, NW.t('未选择章节。')),
        );

    // R73: one small button under the selection, not a toolbar. `onMouseDown`
    // preventDefault keeps the manuscript focused (and the selection alive), so
    // the click does not collapse the very range it is about.
    const selBtnBar = selBtn
      ? h(
          'button',
          {
            type: 'button',
            className: 'nw-selbtn',
            style: { left: selBtn.x + 'px', top: selBtn.y + 'px' },
            'aria-label': NW.t('修改建议'),
            onMouseDown: (ev) => {
              if (ev && typeof ev.preventDefault === 'function') ev.preventDefault();
            },
            onClick: (ev) => {
              if (ev && typeof ev.preventDefault === 'function') ev.preventDefault();
              if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation();
              openSelAdvice();
            },
          },
          NW.icon('sparkle', { size: 13 }),
          h('span', { className: 'nw-selbtn-txt' }, NW.t('修改建议')),
        )
      : null;


    /**
     * R248：回到本章开头。
     *
     * 滚哪个元素由 syncScroller() 早就判过了（自己 / 祖先 / document），这里
     * 直接问 scrollerRef，不猜。平滑滚动，中途每一帧都会走 onScroll，所以那颗
     * 按钮会自己在越过阈值时消失——不需要另外收尾。
     */
    const scrollToTop = () => {
      const sc = scrollerRef.current || scrollRef.current;
      if (!sc) return;
      try {
        if (typeof sc.scrollTo === 'function') sc.scrollTo({ top: 0, behavior: 'smooth' });
        else sc.scrollTop = 0;
      } catch (err) {
        sc.scrollTop = 0;
      }
    };

    return h(
      'div',
      {
        className: 'nw-surface',
        ref: surfaceRef,
        'data-theme': theme,
        'data-typewriter': typewriterOn ? '1' : '0',
        'data-immersive': immersive ? '1' : '0',
        // R11: caret blink is a setting; the attribute is what the CSS rule reads
        // (paintCaret rewrites animation-name, so an inline style would be undone).
        'data-caret-blink': caretBlink ? '1' : '0',
        // Filled in by syncScroller(): 'self' | 'ancestor' | 'document'.
        // Diagnostics: tells you which element typewriter mode actually drives.
        'data-scroller': scrollerKind,
        style: surfaceStyle,
      },
      h('div', { className: 'nw-scroll', ref: scrollRef, tabIndex: -1 }, body),
      // R46: the fade that keeps the current line in front of the eye. They sit
      // outside .nw-scroll because a scrolling ancestor would drag them along;
      // paintFocus() keeps them in viewport coordinates instead.
      h('div', { className: 'nw-veil nw-veil-top', ref: veilTopRef, 'aria-hidden': 'true' }),
      h('div', { className: 'nw-veil nw-veil-bot', ref: veilBotRef, 'aria-hidden': 'true' }),
      findBar,
      // R248：回到本章开头。只在真滚下去了才出现，压在坞的上方——
      // 它是「往上」的动作，和坞那颗「展开工具」的向下动作不该挤在一格。
      showToTop && chapter
        ? h(
            'button',
            {
              type: 'button',
              className: 'nw-totop',
              title: NW.t('回到本章开头'),
              'aria-label': NW.t('回到本章开头'),
              onClick: (ev) => {
                if (ev && typeof ev.preventDefault === 'function') ev.preventDefault();
                scrollToTop();
              },
            },
            NW.icon('chevup', { size: 14 }),
          )
        : null,
      // R53c：角落胶囊里只剩「回到首页」和「锁定」。原来那颗标记铅笔被用户点名
      // 去掉了——标注是低频动作，不值得常驻一格视觉重量。入口改成选中字之后按
      // 右键（见 textarea 的 onContextMenu），菜单开在指针旁边。
      h(
            'div',
            { className: 'nw-surface-acts' },
            onOutline
              ? h(
                  'button',
                  {
                    type: 'button',
                    className: 'nw-homebtn has-lbl',
                    title: NW.t('本章大纲') + '（思维导图）',
                    'aria-label': NW.t('本章大纲'),
                    onClick: (ev) => {
                      if (ev && typeof ev.preventDefault === 'function') ev.preventDefault();
                      onOutline();
                    },
                  },
                  // 用「分支/子树」而不是「列表」：列表在坞里是「目录」，两个图标
                  // 撞脸会让左上角这颗看起来像另一个目录键。
                  NW.icon('child', { size: 16 }),
                  h('span', { className: 'nw-act-lbl' }, NW.t('大纲')),
                )
              : null,
            onHome
              ? h(
                  'button',
                  {
                    type: 'button',
                    className: 'nw-homebtn',
                    title: NW.t('回到首页'),
                    'aria-label': NW.t('回到首页'),
                    onClick: (ev) => {
                      // Blur first: leaving the textarea while a save is pending
                      // would otherwise re-enter this handler through the blur flush.
                      if (ev && typeof ev.preventDefault === 'function') ev.preventDefault();
                      onHome();
                    },
                  },
                  // `home` lives in 42-icons.js — reusing it keeps the stroke
                  // weight and optical size identical to the shelf icons.
                  // NOTE: NW.icon is a plain function (name, opts), not a
                  // component — h(NW.icon, {name}) would pass the props object
                  // as `name` and draw an empty svg (that is exactly the "three
                  // blank buttons" bug).
                  NW.icon('home', { size: 16 }),
                )
              : null,
            // R33: 首页 itself now brings the shelf back, so the dedicated
            // 目录 toggle is gone — one button, one meaning, and the corner
            // stops needing a hairline to separate three things.
            onLock ? h('span', { className: 'nw-acts-div', 'aria-hidden': 'true' }) : null,
            // R53c：这里原来有一颗铅笔按钮（R53 的入口），用户点名去掉了——它常驻
            // 在纸面上方，为一件事关标注的低频动作占一格视觉重量。入口改到右键
            // 菜单（见 textarea 的 onContextMenu），没有可见按钮，也就没有遮挡。
            onLock
              ? h(
                  'button',
                  {
                    type: 'button',
                    className: 'nw-actbtn',
                    title: NW.t('锁定'),
                    'aria-label': NW.t('锁定'),
                    onClick: (ev) => {
                      if (ev && typeof ev.preventDefault === 'function') ev.preventDefault();
                      onLock();
                    },
                  },
                  NW.icon('lock', { size: 16 }),
                )
              : null,
          ),
      selBtnBar,
    );
  };
})();
