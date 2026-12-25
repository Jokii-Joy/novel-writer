;(() => {
  'use strict';

  const PANEL_ID = 'novel-writer';
  const LS_NOVEL = 'nw.activeNovel';
  const LS_CHAPTER = 'nw.activeChapter';
  const LS_WIDTH = 'nw.shelfWidth';
  const LS_TYPE_SCALE = 'nw.typeScale.v3';
  const LS_SIDEBAR_AUTO = 'nw.sidebarAutoCollapsed';
  const LS_SHELF_OPEN = 'nw.shelfOpen';
// 修改建议 column (R12 ②): the writer who opens the critique panel usually
// wants it back next session, so both the toggle and the drag width persist.
const LS_ADVICE_OPEN = 'nw.adviceOpen';
const LS_ADVICE_WIDTH = 'nw.adviceWidth';
const LS_VIEW = 'nw.view';
const LS_LAST_CHAPTER = 'nw.lastChapterByNovel';
  // R80: every localStorage key that is a preference (not the password verifier
  // and not the lock flag). These are mirrored to the host, because a host
  // reinstall can replace the whole WebView profile: the books come back from
  // the sync mirror, but the layout and the password used to be lost.
  const LS_PREF_KEYS = [
    LS_NOVEL, LS_CHAPTER, LS_WIDTH, LS_TYPE_SCALE, LS_SIDEBAR_AUTO, LS_SHELF_OPEN,
    LS_ADVICE_OPEN, LS_ADVICE_WIDTH, LS_VIEW, LS_LAST_CHAPTER,
  ];
  let prefsHydrated = false;
  let prefsPushTimer = 0;
  let settingsPushTimer = 0;

  /** Debounced: mirror the layout prefs to the host (best effort). */
  function pushPrefsSoon() {
    if (!prefsHydrated || typeof window === 'undefined') return;
    if (prefsPushTimer) window.clearTimeout(prefsPushTimer);
    prefsPushTimer = window.setTimeout(() => {
      prefsPushTimer = 0;
      const prefs = {};
      for (let i = 0; i < LS_PREF_KEYS.length; i += 1) {
        const value = lsGet(LS_PREF_KEYS[i]);
        if (value != null) prefs[LS_PREF_KEYS[i]] = value;
      }
      try {
        if (NW.io && NW.io.client && typeof NW.io.client.savePrefs === 'function') {
          NW.io.client.savePrefs(prefs).catch(() => {});
        }
      } catch (err) {
        /* preferences are a convenience, never a blocker */
      }
    }, 1500);
  }

  /** Debounced: mirror the IndexedDB settings row to the host (best effort). */
  function pushSettingsSoon() {
    if (typeof window === 'undefined') return;
    if (settingsPushTimer) window.clearTimeout(settingsPushTimer);
    settingsPushTimer = window.setTimeout(() => {
      settingsPushTimer = 0;
      try {
        if (!NW.io || !NW.io.client || typeof NW.io.client.saveSettings !== 'function') return;
        Promise.resolve(NW.db.getSettings())
          .then((settings) => NW.io.client.saveSettings(settings))
          .catch(() => {});
      } catch (err) {
        /* best effort */
      }
    }, 1500);
  }

  /**
   * R80: fill in the layout preferences a wiped WebView profile lost.
   *
   * Only missing keys are touched — whatever this profile already recorded stays
   * authoritative, so a stale host copy can never move the panel around under the
   * writer. Runs once per page load, before `pickInitial()` reads the last
   * chapter, hence before `prefsHydrated` opens the push gate.
   */
  async function hydratePrefs() {
    try {
      if (!NW.io || !NW.io.client || typeof NW.io.client.state !== 'function') return;
      const state = await NW.io.client.state();
      const prefs = state && state.prefs;
      if (!prefs || typeof prefs !== 'object') return;
      for (let i = 0; i < LS_PREF_KEYS.length; i += 1) {
        const key = LS_PREF_KEYS[i];
        if (prefs[key] == null) continue;
        if (lsGet(key) == null) lsSet(key, String(prefs[key]));
      }
    } catch (err) {
      /* best effort */
    } finally {
      prefsHydrated = true;
    }
  }
  const DEFAULT_WIDTH = 272;
  // Host layout: the shell renders `data-sidebar-collapsed` on its frame and
  // exposes no getter for the rail state, so the attribute is the only signal.
  const SIDEBAR_COLLAPSED_SELECTOR = '[data-sidebar-collapsed]';

  /**
   * R174: 宿主在视口顶上占掉的那一条（Windows 的标题栏/菜单栏、macOS 的
   * 交通灯行）。开卷时 `.nw-root` 被提到 `position:fixed;inset:0`，会盖到
   * 那一条上——宿主的标题栏和窗口按钮压在上面，书口连同阅读页自己的顶栏
   * 就都被遮住了。
   *
   * 这里不猜宿主的类名，只量几何：正常布局里 root 的 rect.top 就是宿主留给
   * 面板的位置；已经在读（root 已 fixed）时改量它的父容器；宿主还提供
   * `--dsh-frame-chrome-top` 的话再取一次。三者取最大，任何一条量不到也不会
   * 退化成 0。
   */
  const hostChromeTop = (el) => {
    if (!el) return 0;
    let own = 0;
    let parent = 0;
    let css = 0;
    let fixed = false;
    try {
      // 已经在读的时候 root 是 fixed，它的 rect.top 就是变量值本身——拿它当
      // 基准会把旧值锁死（宿主退出全屏后一直差那一条），这时只认父容器。
      fixed = getComputedStyle(el).position === 'fixed';
    } catch (err) {
      fixed = false;
    }
    try {
      own = fixed ? 0 : el.getBoundingClientRect().top || 0;
    } catch (err) {
      own = 0;
    }
    try {
      parent = (el.parentElement && el.parentElement.getBoundingClientRect().top) || 0;
    } catch (err) {
      parent = 0;
    }
    try {
      // R178: the host has moved its top chrome between several variables
      // (title bar, overlay toolbar, frame clearance). Read them all instead
      // of trusting one name; any value the host stopped publishing would
      // otherwise read as 0 and the fixed reading layer would slide back
      // under the menu bar.
      const cs = getComputedStyle(el);
      const names = [
        '--dsh-frame-chrome-top',
        '--dsh-frame-top-clearance',
        '--dsh-windows-titlebar-height',
      ];
      for (let i = 0; i < names.length; i += 1) {
        const n = parseFloat(cs.getPropertyValue(names[i]));
        if (Number.isFinite(n) && n > css) css = n;
      }
    } catch (err) {
      css = 0;
    }
    return Math.max(0, Math.round(Math.max(own, parent, css)));
  };

  // Chrome that belongs to the App shell rather than to the theme layer: the
  // floating action dock (bottom-right, never over the text) and the immersive
  // layout (which has no top bar at all — Esc is the only way out).
  NW.CSS_PARTS.push(`
.nw-main{position:relative;}
/* R12 ②: 修改建议 is a column beside the manuscript, not a modal. A dialog
   hides the text it is talking about; a column keeps the passage and the advice
   on screen at once, so 「这一段」 can actually be looked at while reading why. */
.nw-bench{
  display:flex;flex:1 1 auto;min-height:0;min-width:0;position:relative;
  container-type:inline-size;container-name:bench;
}
.nw-bench-paper{display:flex;flex-direction:column;flex:1 1 auto;min-width:0;min-height:0;position:relative;}

/* R25: with the advice column open the manuscript stops growing — it pins itself
   to the page measure — and the advice column takes the rest, up to a ceiling.
   The pair is then centred as a unit, so the text and the suggestions always meet
   with just the page gutter between them instead of a dead margin, and the extra
   space on a wide monitor is split evenly outside the pair rather than dumped
   between the two columns. */
.nw-bench[data-advice="1"]{justify-content:center;}
.nw-bench[data-advice="1"] .nw-bench-paper{flex:0 1 auto;width:calc(min(var(--nw-page,760px),100%) + 32px);}
/* R73: 选中改写窗口是同一套并排逻辑——窗口开着的时候正文钉在版面宽度上，
   剩下的宽度给窗口，两边始终看得见。 */
.nw-bench[data-selwin="1"]{justify-content:center;}
.nw-bench[data-selwin="1"] .nw-bench-paper{flex:0 1 auto;width:calc(min(var(--nw-page,760px),100%) + 32px);}
/* 窄面板上两个都开着就都挤没了：窗口优先，正文保住最小可读宽度。 */
@media (max-width:820px){
  .nw-selwin{flex-basis:300px;}
}
/* R77 (B1): 面板窄到放不下「正文 + 320px 窗口」时，窗口改成浮层盖在右边，
   而不是把稿纸压成一条。判据跟侧栏浮层一样是面板宽度（container query），
   不是窗口宽度。 */
@container nw (max-width: 900px){
  .nw-selwin{
    position:absolute;right:10px;top:10px;bottom:10px;z-index:var(--nw-z-float);
    margin:0;width:min(420px,92%);flex:0 0 auto;
    box-shadow:0 18px 48px rgba(0,0,0,.28);
  }
  .nw-bench[data-selwin="1"] .nw-bench-paper{width:auto;flex:1 1 auto;}
}
/* R77 (B4): 卡片进场跟着全站时长，不再「啪」地出现。key 是条目 id，所以重绘
   不会重播，只有真的新增一张卡时才播一次。 */
.nw-adv{animation:nw-fade-in var(--nw-dur) var(--nw-ease,ease) both;}
.nw-suggest{
  position:relative;
  flex:0 0 auto;display:flex;flex-direction:column;min-height:0;
  /* R21: this class name is shared with the proofread suggestion *card*
     (45-dialogs-css.js), which sets align-items:flex-start + gap:8px. On the
     panel that made every child shrink to its text width (the note box came out
     181px inside a 336px panel). Both are pinned back here. */
  align-items:stretch;gap:0;
  /* B25: .nw-suggest 这个名字同时属于 45-dialogs-css 的校对建议卡（padding 12、
     圆角、四边框），那套皮肤漏进了整列面板 —— 面板多出内缩和一圈边框，hover
     还会把四条边一起染色。这里把卡片皮肤清掉，只留分割用的左边线。 */
  padding:0;border-radius:0;border:0;
  /* R25: the column used to be a fixed 336px, which left a wide blank margin
     between the page and the panel — the page is capped at --nw-width and centred
     inside its column, so the leftover was split on both sides. Now the manuscript
     column is pinned to the page measure while the advice column is open (see
     .nw-bench[data-advice="1"] below) and this column simply grows into whatever
     is left, so it always sits flush against the text. The 300px floor is what
     the manuscript is never allowed to eat into. */
  /* R25: basis 300px, not auto — with an auto basis the max-width becomes the
     flex base, and the paper then had to shrink to make room for a column that
     was mostly empty. The column grows into the leftover instead. */
  /* B24: basis 必须是 auto 之外的「可被 inline width 覆盖」的值。1 1 300px 的
     flex-basis 固定成 300px，拖拽写入的 width 永远不参与布局，握把像坏了一样。
     手动模式改成 0 1 auto（auto 读 width），自动模式仍按 300px 起步。 */
  flex:1 1 300px;
  /* B23: 窄屏下面板被 42% 限宽时，300px 的 min-width 会赢过 width/max-width，
     把稿纸挤到约 90px。min(300px,42%) 让下限跟着容器走。 */
  min-width:min(300px,42%);max-width:560px;
  /* R25: the auto width stops at 560px so the column never eats the manuscript
     on a wide screen, but a hand-dragged width is an explicit request — the
     grip's own ceiling is 640px, so the cap has to move with it or dragging
     past 560px would silently do nothing. */
  /* R21: palette tokens, so the column follows the reading theme (it used to be
     a white strip beside a dark page). */
  border-left:1px solid var(--nw-line);
  background:var(--nw-panel);
  animation:nw-slide-in var(--nw-dur) var(--nw-ease,ease);
}
/* R25: once the writer drags the grip the column is no longer "auto", so the
   560px auto cap must not clamp it. The 640px grip ceiling still applies. */
.nw-suggest[data-manual="1"]{max-width:640px;flex:0 1 auto;}
/* R19 B2: adviceWidth and its localStorage key have existed since R12, but
   nothing ever called the setter — the column was 336px forever. This grip is
   the missing half: the same pointer-drag idiom as .nw-splitter, mirrored to
   the panel's left edge (dragging left makes the panel wider). */
.nw-suggest-grip{
  position:absolute;left:-3px;top:0;bottom:0;width:6px;z-index:var(--nw-z-float);
  cursor:col-resize;background:transparent;border:0;padding:0;
  transition:background var(--nw-dur) var(--nw-ease,ease);
}
.nw-suggest-grip:hover,.nw-suggest-grip:focus-visible,.nw-suggest-grip[data-drag="1"]{
  background:color-mix(in srgb, var(--nw-brand) 45%, transparent);
  outline:none;
}
@keyframes nw-slide-in{from{opacity:0;transform:translateX(14px);}to{opacity:1;transform:none;}}
.nw-suggest-head{
  display:flex;align-items:center;gap:var(--nw-sp-1);flex:0 0 auto;
  padding:10px 10px 8px 14px;border-bottom:1px solid var(--dsw-alias-border-l1);
}
.nw-suggest-title{font-size:14px;font-weight:600;color:var(--dsw-alias-label-primary);}
.nw-suggest-count{font-size:12px;color:var(--dsw-alias-label-secondary);}
.nw-suggest-body{flex:1 1 auto;min-height:0;overflow:auto;padding:var(--nw-sp-2);display:flex;flex-direction:column;gap:var(--nw-sp-1);}
/* R73: the column is now body + a pinned 已接收 section under it. The main
   wrapper owns the leftover height so the folded directory never floats. */
.nw-suggest-main{flex:1 1 auto;min-height:0;display:flex;flex-direction:column;}
.nw-suggest-acceptedwrap{flex:0 0 auto;padding:0 12px 10px;max-height:46%;overflow:auto;}
.nw-suggest-acceptedwrap:empty{display:none;}
.nw-advice{
  display:flex;flex-direction:column;gap:var(--nw-sp-0);padding:11px 12px;
  border-radius:var(--nw-r-card);border:1px solid var(--dsw-alias-border-l1);
  background:var(--dsw-alias-bg-base);cursor:pointer;text-align:left;
  font-family:inherit;
  transition:border-color var(--nw-dur) ease,box-shadow var(--nw-dur) ease,transform var(--nw-dur) ease;
}
.nw-advice:hover{border-color:var(--dsw-alias-border-l2);transform:translateY(-1px);}
.nw-advice[data-active="1"]{border-color:var(--dsw-alias-brand-primary);box-shadow:inset 0 0 0 1px var(--dsw-alias-brand-primary);}
.nw-advice-quote{
  font-family:var(--nw-reading-font,inherit);font-size:13px;line-height:1.7;
  color:var(--dsw-alias-label-secondary);
  /* R84: the quote used to wear an underline that matched the sentence in the
     manuscript. Both are gone now — the writer asked for highlight-only marks.
     The quote still reads as a quotation through the reading face and the
     secondary colour, and the paper wash is what links it to the sentence. */
  padding-bottom:2px;
  max-height:4.8em;overflow:hidden;
}
.nw-advice[data-active="1"] .nw-advice-quote{color:var(--dsw-alias-label-primary);}
.nw-advice-issue{font-size:var(--nw-fs-micro);font-weight:600;line-height:1.55;color:var(--dsw-alias-label-primary);}
/* R19 B3: eight cards × five lines was a wall of grey. The quote and the advice
   are what the writer reads; the reasoning collapses to a single clamped line
   and the rewrite example to two. Nothing is lost — hovering a card or opening
   it (data-active) unfolds the whole thing. */
.nw-advice-why{
  font-size:var(--nw-fs-tiny);line-height:1.65;color:var(--dsw-alias-label-secondary);
  display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:1;overflow:hidden;
}
.nw-advice:hover .nw-advice-why,.nw-advice[data-active="1"] .nw-advice-why{
  display:block;-webkit-line-clamp:unset;overflow:visible;
}
.nw-advice-do{
  font-size:var(--nw-fs-micro);line-height:1.65;color:var(--dsw-alias-label-primary);
  display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;
}
.nw-advice:hover .nw-advice-do,.nw-advice[data-active="1"] .nw-advice-do{
  display:block;-webkit-line-clamp:unset;overflow:visible;
}
/* The suggested rewrite is quoted prose, so it gets the reading face and a
   tinted block instead of another paragraph of grey — it is the one part of the
   card the writer may copy straight into the manuscript. */
.nw-advice-example{
  font-family:var(--nw-reading-font,inherit);font-size:var(--nw-fs-micro);line-height:1.75;
  padding:7px 10px;border-radius:var(--nw-r-control);
  background:color-mix(in srgb, var(--dsw-alias-brand-primary) 7%, var(--dsw-alias-bg-layer-1));
  border:1px dashed color-mix(in srgb, var(--dsw-alias-brand-primary) 26%, var(--dsw-alias-border-l1));
  color:var(--dsw-alias-label-primary);
  white-space:pre-wrap;word-break:break-word;
  display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;
}
.nw-advice:hover .nw-advice-example,.nw-advice[data-active="1"] .nw-advice-example{
  display:block;-webkit-line-clamp:unset;overflow:visible;
}
.nw-advice-kind{
  align-self:flex-start;font-size:var(--nw-fs-tiny);line-height:1;padding:3px 7px;border-radius:var(--nw-r-pill);
  background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);
}
.nw-advice-kind[data-sev="high"]{
  background:color-mix(in srgb, var(--dsw-alias-state-error-primary) 14%, transparent);
  color:var(--dsw-alias-state-error-primary);
}
.nw-advice-kind[data-sev="low"]{opacity:.72;}
.nw-advice-foot{display:flex;align-items:center;gap:var(--nw-sp-0);flex-wrap:wrap;}
/* Ten dimensions do not fit one segmented control, and a <select> would hide
   nine tenths of them behind a click. Chips wrap onto as many rows as needed.
   R62: at the default 300–560px column the eleventh chip sat alone on a second
   row, which reads as a broken layout rather than a wrap. Tightening the
   padding and the gap lets all eleven hold one line down to ~560px; below that
   they wrap in twos and threes, which still looks like a wrapped row. */
.nw-advice-focus{
  flex:0 0 auto;display:flex;flex-wrap:wrap;gap:5px;
  padding:8px 12px 9px;border-bottom:1px solid var(--dsw-alias-border-l1);
}
.nw-advice-chip{
  height:22px;padding:0 8px;border-radius:var(--nw-r-pill);
  border:1px solid var(--dsw-alias-border-l1);
  background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-secondary);
  font-family:inherit;font-size:var(--nw-fs-2xs);line-height:20px;cursor:pointer;
  white-space:nowrap;
  transition:background var(--nw-dur) ease,border-color var(--nw-dur) ease,color var(--nw-dur) ease;
}
.nw-advice-chip:hover:not(:disabled){border-color:var(--dsw-alias-border-l2);color:var(--dsw-alias-label-primary);}
.nw-advice-chip[data-on="1"]{
  background:color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, var(--dsw-alias-bg-base));
  border-color:color-mix(in srgb, var(--dsw-alias-brand-primary) 46%, var(--dsw-alias-border-l1));
  color:var(--dsw-alias-brand-primary);font-weight:600;
}
.nw-advice-chip:disabled{opacity:.5;cursor:default;}
.nw-advice-chip:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px;}
/* The writer's own instruction. It sits above the list, not in a dialog: the
   whole point of typing 「只看结尾」 is to re-run with it immediately. */
.nw-advice-note{flex:0 0 auto;padding:0 12px 9px;}
/* R21: min-height was 34px, i.e. one clipped line — the two-line placeholder was
   cut in half and the field read as a broken input. It now starts at two rows
   and grows with the text up to 96px. Colours also come from the reading palette
   instead of the host aliases, or the box stays white on the night theme. */
.nw-advice-note textarea{
  display:block;width:100%;box-sizing:border-box;
  min-height:52px;max-height:96px;resize:vertical;overflow:auto;
  padding:8px 10px;border-radius:var(--nw-r-control);
  border:1px solid var(--nw-line);
  background:var(--nw-sunken);color:var(--nw-fg);
  font-family:inherit;font-size:var(--nw-fs-tiny);line-height:1.65;
}
.nw-advice-note textarea:focus{
  outline:none;border-color:var(--nw-brand);
  box-shadow:0 0 0 2px color-mix(in srgb, var(--nw-brand) 18%, transparent);
}
.nw-advice-note textarea::placeholder{color:var(--nw-fg-soft);opacity:.85;}
.nw-advice-notebar{display:flex;align-items:center;gap:var(--nw-sp-0);margin-top:var(--nw-sp-0);}
.nw-advice-notehint{font-size:var(--nw-fs-tiny);color:var(--nw-fg-soft);opacity:.85;}
/* R85：粘贴其他 AI 建议的入口。做成文字按钮而不是第二个输入框，平时收起来，
   不跟「补充要求」抢视线。
   R62：虚线胶囊改成一行静字。虚线在全球范围内都是「拖到这里」的意思，而这里
   只是打开一块粘贴区；放在输入框右下角时，它还像是这个框自己的角标。 */
.nw-advice-paste-toggle{
  border:0;background:none;padding:1px 0;margin:0;cursor:pointer;
  color:var(--nw-fg-soft);font:inherit;font-size:var(--nw-fs-tiny);
  line-height:1.6;border-radius:0;
  transition:color var(--nw-dur) ease;
}
.nw-advice-paste-toggle:hover{color:var(--nw-fg);}
.nw-advice-paste-toggle:focus-visible{
  outline:var(--nw-focus);outline-offset:2px;border-radius:2px;color:var(--nw-fg);
}
/* R85/R87/R88：粘贴面板是一张独立的导入卡：标题 + 格式说明 + 一个复制入口 +
   输入框。等宽格式块限高，面板整体限高，避免把下面的建议卡片挤没。 */
.nw-advice-paste{
  flex:0 0 auto;display:flex;flex-direction:column;gap:9px;
  margin:2px 0 8px;padding:13px 13px 11px;
  border:1px solid var(--nw-line);border-radius:12px;
  background:var(--nw-bg,var(--nw-sunken));
  box-shadow:0 10px 30px -24px rgba(0,0,0,.55);
  max-height:52vh;overflow:auto;
}
.nw-advice-paste-head{
  display:flex;align-items:center;gap:7px;flex-wrap:wrap;
  padding-bottom:9px;border-bottom:1px solid var(--nw-line);
}
.nw-advice-paste-icon{display:inline-flex;color:var(--nw-brand);}
.nw-advice-paste-title{font-size:12.5px;font-weight:650;letter-spacing:.01em;color:var(--nw-fg);}
.nw-advice-paste-tag{
  font-size:9.5px;line-height:1.5;color:var(--nw-brand);
  border:1px solid color-mix(in srgb,var(--nw-brand) 28%,var(--nw-line));
  background:color-mix(in srgb,var(--nw-brand) 7%,transparent);
  border-radius:999px;padding:1px 7px;
}
.nw-advice-paste-close{
  margin-left:auto;width:22px;height:22px;border:0;border-radius:50%;
  background:none;color:var(--nw-fg-soft);font-size:16px;line-height:1;
  cursor:pointer;display:inline-flex;align-items:center;justify-content:center;
}
.nw-advice-paste-close:hover{background:var(--nw-hover,var(--nw-sunken));color:var(--nw-fg);}
.nw-advice-paste-close:focus-visible{outline:2px solid var(--nw-brand);outline-offset:1px;}
.nw-advice-paste-help{font-size:var(--nw-fs-tiny);line-height:1.7;color:var(--nw-fg-soft);}
.nw-advice-paste-fmtbox{
  display:flex;flex-direction:column;gap:7px;
  padding:9px 11px;border:1px solid var(--nw-line);border-radius:9px;
  background:var(--nw-sunken);
}
.nw-advice-paste-fmtlabel{
  display:flex;align-items:center;justify-content:space-between;gap:8px;
  font-size:10px;letter-spacing:.04em;color:var(--nw-fg-soft);
}
.nw-advice-paste-fmtnote{letter-spacing:0;opacity:.75;}
.nw-advice-paste-fmt{
  margin:0;max-height:104px;overflow:auto;
  padding:0;border:0;background:none;color:var(--nw-fg-soft);
  font-family:var(--nw-ui-font,ui-monospace,monospace);font-size:10.5px;line-height:1.75;
  white-space:pre-wrap;word-break:break-word;
}
.nw-advice-paste-tools{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}
.nw-advice-paste-copy{flex:0 0 auto;}
.nw-advice-paste-tip{font-size:10.5px;color:var(--nw-fg-soft);opacity:.85;}
.nw-advice-paste-input{
  display:block;width:100%;box-sizing:border-box;
  min-height:118px;max-height:220px;resize:vertical;overflow:auto;
  padding:10px 12px;border-radius:9px;
  border:1px solid var(--nw-line);
  background:var(--nw-bg,transparent);color:var(--nw-fg);
  font-family:var(--nw-ui-font,ui-monospace,monospace);font-size:11.5px;line-height:1.75;
}
.nw-advice-paste-input:focus{
  outline:none;border-color:var(--nw-brand);
  box-shadow:0 0 0 3px color-mix(in srgb, var(--nw-brand) 16%, transparent);
}
.nw-advice-paste-input::placeholder{color:var(--nw-fg-soft);opacity:.75;}
.nw-advice-paste-meta{
  display:flex;align-items:center;justify-content:space-between;gap:8px;
  font-size:10.5px;color:var(--nw-fg-soft);margin-top:-2px;
}
.nw-advice-paste-count{font-variant-numeric:tabular-nums;opacity:.85;}
.nw-advice-paste-error{
  padding:7px 9px;border-radius:7px;
  border-left:2px solid var(--dsw-alias-state-error-primary);
  background:color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, transparent);
  font-size:11.5px;line-height:1.55;color:var(--dsw-alias-state-error-primary);
}
.nw-advice-paste-actions{
  display:flex;align-items:center;gap:8px;flex-wrap:wrap;
  padding-top:1px;
}
.nw-advice-paste-actions-hint{margin-left:auto;font-size:10.5px;color:var(--nw-fg-soft);}
/* R73：角度是可选的。这行小字把「不选也行」说在明面上，否则十颗药丸默认全灭
   只会让人以为加载失败。 */
.nw-advice-focus-hint{
  flex:1 1 100%;font-size:10.5px;line-height:1.5;color:var(--nw-fg-soft);opacity:.75;
}
.nw-suggest-empty{
  display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;
  flex:1 1 auto;padding:32px 22px;text-align:center;
  color:var(--dsw-alias-label-secondary);font-size:13px;line-height:1.7;
}
/* The plate gives the empty state a centre of gravity; without it the icon and
   the button floated in the middle of a mostly blank column. */
.nw-suggest-empty-glyph{
  display:inline-flex;align-items:center;justify-content:center;
  width:44px;height:44px;border-radius:50%;
  background:color-mix(in srgb, var(--nw-brand) 8%, transparent);
  color:color-mix(in srgb, var(--nw-brand) 78%, var(--nw-fg));
  margin-bottom:2px;
}
.nw-suggest-empty-title{
  font-size:14px;font-weight:600;color:var(--nw-fg);letter-spacing:.01em;
}
.nw-suggest-empty-hint{
  max-width:24em;font-size:var(--nw-fs-2xs);line-height:1.7;
  color:color-mix(in srgb, var(--nw-fg) 62%, var(--nw-panel));
}
.nw-suggest-empty > .nw-inline,
.nw-suggest-empty > button{margin-top:4px;}
.nw-suggest-foot{
  flex:0 0 auto;display:flex;align-items:center;gap:var(--nw-sp-1);flex-wrap:wrap;
  padding:9px 12px;border-top:1px solid var(--dsw-alias-border-l1);
}
/* R91：流式时列表底部的小提示。它必须比卡片轻，否则会像「又出了一条建议」；
   圆点用 spinner，但放在一行里，不占一整屏。 */
.nw-suggest-reading{
  display:flex;align-items:center;gap:8px;justify-content:center;
  padding:10px 12px 14px;color:var(--nw-fg-soft);font-size:12px;
}
/* R97：思考过程。推理模型在出第一条建议前会想几十秒到几分钟，宿主现在把
   reasoning-delta 转成小事件，这里用一块可折叠的浅色区域显示最近的想法。
   高度封顶，滚动到底部（flex-end），最新的一行永远贴着下边缘。 */
.nw-think{
  flex:0 0 auto;margin:0 12px 8px;border:1px solid var(--nw-line-soft);
  border-radius:10px;background:color-mix(in srgb, var(--nw-fg) 3%, transparent);
  color:var(--nw-fg-soft);font-size:11.5px;line-height:1.65;
}
.nw-think>summary{
  cursor:pointer;padding:6px 10px;list-style:none;user-select:none;
  font-size:11px;letter-spacing:.02em;color:var(--nw-fg-soft);opacity:.75;
}
.nw-think>summary::-webkit-details-marker{display:none}
.nw-think-body{
  display:flex;flex-direction:column;justify-content:flex-end;
  max-height:148px;overflow:hidden;padding:0 10px 8px;
  white-space:pre-wrap;word-break:break-word;opacity:.85;
  -webkit-mask-image:linear-gradient(180deg, transparent 0, #000 22px);
  mask-image:linear-gradient(180deg, transparent 0, #000 22px);
}
/* ======================= R73：选中改写 / 接受 / 已接收 =======================

   选中一段字 → 纸面上浮出一个小方钮 → 在正文右侧开一扇并排的窗口。窗口是
   .nw-bench 的第三个 flex 子项（和 修改建议 栏同一个位置逻辑），所以它**把正文
   挤窄**而不是盖在正文上：要看懂一条修改，原文和改后必须同时在视野里。

   卡片三态靠边框颜色区分：待定 / 已接受（绿）/ 已拒绝（红）。颜色读的是主题
   变量，所以换阅读主题时这三种状态不会有一格对不上。 */
.nw-selwin{
  position:relative;
  display:flex;flex-direction:column;min-height:0;min-width:0;
  flex:0 0 clamp(330px,31vw,440px);
  margin:12px 12px 12px 0;
  border:1px solid var(--nw-line-strong);
  border-radius:16px;
  background:var(--nw-panel);
  box-shadow:var(--nw-shadow-2,0 18px 40px rgba(0,0,0,.18));
  overflow:hidden;
  animation:nw-slide-in var(--nw-dur) var(--nw-ease,ease);
}
.nw-selwin-head{
  display:flex;align-items:center;gap:var(--nw-sp-1);flex:0 0 auto;
  padding:11px 10px 9px 14px;border-bottom:1px solid var(--nw-line);
}
.nw-selwin-title{font-size:14px;font-weight:600;color:var(--nw-fg);}
.nw-selwin-count{font-size:12px;color:var(--nw-fg-soft);}
.nw-selwin-src{
  flex:0 0 auto;margin:0 12px;padding:8px 10px;
  border-radius:10px;border:1px dashed var(--nw-line);
  background:var(--nw-sunken);
  font-family:var(--nw-reading-font,inherit);font-size:12px;line-height:1.7;color:var(--nw-fg-soft);
  max-height:5.4em;overflow:auto;white-space:pre-wrap;
}
.nw-selwin-body{
  flex:1 1 auto;min-height:0;overflow:auto;
  display:flex;flex-direction:column;gap:var(--nw-sp-1);
  padding:12px;
}
.nw-selwin-empty{
  flex:1 1 auto;display:flex;flex-direction:column;align-items:center;justify-content:center;
  gap:10px;padding:24px 18px;text-align:center;
  color:var(--nw-fg-soft);font-size:13px;line-height:1.7;
}
.nw-selwin-foot{
  flex:0 0 auto;display:flex;align-items:center;gap:var(--nw-sp-1);
  padding:9px 12px;border-top:1px solid var(--nw-line);
  font-size:11px;color:var(--nw-fg-soft);
}
/* R73: 已接收 folded under the cards, capped so it can never eat the窗口. */
.nw-selwin-accepted{
  flex:0 0 auto;max-height:46%;overflow:auto;padding:0 12px 10px;
}
.nw-selwin-accepted:empty{display:none;}
/* R76 (C2): 流式读取时卡片已经在屏幕上，而请求还没完——这一行说明后面可能还有。 */
.nw-selwin-progress{
  display:flex;align-items:center;gap:6px;
  padding:2px 2px 4px;font-size:11px;color:var(--nw-fg-soft);
}
.nw-selwin-progress[data-kind="warn"]{color:var(--nw-warn);}
/* R76 (A3): 这些结果是缓存来的，没有花第二次钱。 */
.nw-selwin-cached,.nw-suggest-cached{
  font-size:10.5px;color:var(--nw-fg-soft);opacity:.85;
  padding:1px 7px;border-radius:999px;border:1px dashed var(--nw-line);
}

/* 一张建议卡。整卡可点：点哪一处都把正文里的对应句子滚到视线中线并高亮。 */
.nw-adv{
  display:flex;flex-direction:column;gap:7px;
  padding:11px 12px;border-radius:var(--nw-r-card);
  border:1px solid var(--nw-line);
  background:var(--dsw-alias-bg-base);
  cursor:pointer;text-align:left;
  transition:border-color var(--nw-dur) ease, box-shadow var(--nw-dur) ease, transform var(--nw-dur) ease;
}
.nw-adv:hover{border-color:var(--nw-line-strong);transform:translateY(-1px);}
.nw-adv:focus-visible{outline:2px solid var(--nw-brand);outline-offset:2px;}
/* 三态：接受=绿，拒绝=红。色块很淡，只做边缘提示，不抢正文。 */
/* R76 (B4): 状态不能只靠一层淡淡的底色——夜间主题里 6% 的绿几乎看不见。
   左边一条 3px 的实色竖条 + 稍重的描边 + 10% 的底，在白天和夜里都站得住；
   文字仍然走主题色，所以对比度跟着宿主走。 */
.nw-adv[data-state="accepted"]{
  border-color:color-mix(in srgb, var(--nw-ok) 70%, var(--nw-line));
  border-left:3px solid var(--nw-ok);
  box-shadow:inset 0 0 0 1px color-mix(in srgb, var(--nw-ok) 34%, transparent);
  background:color-mix(in srgb, var(--nw-ok) 10%, var(--dsw-alias-bg-base));
}
.nw-adv[data-state="rejected"]{
  border-color:color-mix(in srgb, var(--nw-danger) 65%, var(--nw-line));
  border-left:3px solid var(--nw-danger);
  background:color-mix(in srgb, var(--nw-danger) 8%, var(--dsw-alias-bg-base));
  opacity:.92;
}
/* R76 (A1): 这一条已经被替换进正文了——再淡一层底，并把状态写在左边。 */
.nw-adv[data-applied="1"]{
  border-left:3px solid var(--nw-brand);
  background:color-mix(in srgb, var(--nw-brand) 8%, var(--dsw-alias-bg-base));
}
.nw-adv[data-active="1"]{border-color:var(--nw-brand);box-shadow:inset 0 0 0 1px var(--nw-brand);}
.nw-adv-compare{
  display:grid;grid-template-columns:1fr 1fr;gap:8px;align-items:start;
}
.nw-adv-side{min-width:0;display:flex;flex-direction:column;gap:3px;}
.nw-adv-tag{
  font-size:10px;letter-spacing:.08em;color:var(--nw-fg-soft);text-transform:uppercase;
}
.nw-adv-txt{
  font-family:var(--nw-reading-font,inherit);font-size:12.5px;line-height:1.72;
  color:var(--nw-fg);white-space:pre-wrap;word-break:break-word;
  max-height:8.6em;overflow:auto;
}
.nw-adv-side[data-kind="old"] .nw-adv-txt{
  color:var(--nw-fg-soft);
  text-decoration:underline;text-decoration-color:color-mix(in srgb, var(--nw-danger) 55%, transparent);
  text-decoration-thickness:1px;text-underline-offset:3px;
}
.nw-adv-side[data-kind="new"] .nw-adv-txt{
  padding:6px 8px;border-radius:8px;
  background:color-mix(in srgb, var(--nw-ok) 8%, var(--nw-sunken));
  border:1px dashed color-mix(in srgb, var(--nw-ok) 38%, var(--nw-line));
}
/* R76 (A2): 字符级差异。删掉的字在原文一侧压一道浅红底 + 删除线，补上的字在
   改后一侧压一道浅绿底——字体颜色不动，所以夜间主题下也不会变成一片荧光。 */
.nw-diff-del{
  background:color-mix(in srgb, var(--nw-danger) 22%, transparent);
  color:inherit;border-radius:2px;
  text-decoration:line-through;
  text-decoration-color:color-mix(in srgb, var(--nw-danger) 70%, transparent);
  padding:0 .5px;
}
.nw-diff-add{
  background:color-mix(in srgb, var(--nw-ok) 26%, transparent);
  color:inherit;border-radius:2px;padding:0 .5px;
}
/* R76 (A1): 改后文字下面那一排动作：复制 / 替换 / 再改一版。 */
.nw-adv-acts{display:flex;align-items:center;gap:5px;flex-wrap:wrap;}
.nw-adv-mini{
  display:inline-flex;align-items:center;gap:4px;
  height:22px;padding:0 8px;border-radius:999px;
  border:1px solid var(--nw-line);background:transparent;color:var(--nw-fg-soft);
  font-family:inherit;font-size:10.5px;font-weight:600;cursor:pointer;
  transition:border-color var(--nw-dur) ease,color var(--nw-dur) ease,background var(--nw-dur) ease;
}
.nw-adv-mini:hover:not(:disabled){color:var(--nw-fg);border-color:var(--nw-line-strong);background:color-mix(in srgb, var(--nw-fg) 5%, transparent);}
.nw-adv-mini[data-kind="apply"]{color:var(--nw-brand);border-color:color-mix(in srgb, var(--nw-brand) 40%, var(--nw-line));}
.nw-adv-mini[data-kind="apply"]:hover:not(:disabled){background:color-mix(in srgb, var(--nw-brand) 10%, transparent);}
.nw-adv-mini[data-kind="undo"]{color:var(--nw-warn);border-color:color-mix(in srgb, var(--nw-warn) 40%, var(--nw-line));}
.nw-adv-mini:disabled{opacity:.45;cursor:default;}
.nw-adv-ver{
  font-size:10px;padding:1px 6px;border-radius:999px;
  border:1px dashed color-mix(in srgb, var(--nw-brand) 45%, var(--nw-line));
  color:var(--nw-brand);
}
.nw-adv-issue{font-size:var(--nw-fs-micro);font-weight:600;line-height:1.55;color:var(--nw-fg);}
.nw-adv-why{font-size:var(--nw-fs-tiny);line-height:1.65;color:var(--nw-fg-soft);}
.nw-adv-foot{display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:1px;}
.nw-adv-kind{
  font-size:10px;padding:1px 6px;border-radius:999px;
  border:1px solid var(--nw-line);color:var(--nw-fg-soft);
}
.nw-adv-btn{
  height:24px;padding:0 10px;border-radius:999px;
  border:1px solid var(--nw-line-strong);background:transparent;
  color:var(--nw-fg);cursor:pointer;
  font-family:inherit;font-size:var(--nw-fs-tiny);font-weight:600;
  transition:background var(--nw-dur) ease,color var(--nw-dur) ease,border-color var(--nw-dur) ease;
}
.nw-adv-btn:hover{background:var(--nw-btn-hover,color-mix(in srgb, var(--nw-fg) 6%, transparent));}
.nw-adv-btn[data-kind="accept"]{color:var(--nw-ok);border-color:color-mix(in srgb, var(--nw-ok) 45%, var(--nw-line-strong));}
.nw-adv-btn[data-kind="accept"]:hover{background:color-mix(in srgb, var(--nw-ok) 12%, transparent);}
.nw-adv-btn[data-kind="reject"]{color:var(--nw-danger);border-color:color-mix(in srgb, var(--nw-danger) 35%, var(--nw-line-strong));}
.nw-adv-btn[data-kind="reject"]:hover{background:color-mix(in srgb, var(--nw-danger) 10%, transparent);}
.nw-adv-btn:disabled{opacity:.45;cursor:default;background:transparent;}

/* 已接收：折叠起来的目录。一条区域改了两次以上时，记录按时间顺序排在一起，
   每条带 ①②③ 的顺序标记，左边一条竖线把它们括成一组。 */
.nw-accepted{flex:0 0 auto;display:flex;flex-direction:column;gap:0;margin-top:2px;}
.nw-accepted-head{
  display:flex;align-items:center;gap:6px;
  padding:8px 10px;border-radius:var(--nw-r-control);
  border:1px solid var(--nw-line);background:var(--nw-sunken);
  color:var(--nw-fg-soft);cursor:pointer;
  font-family:inherit;font-size:var(--nw-fs-tiny);font-weight:600;text-align:left;
}
.nw-accepted-head:hover{color:var(--nw-fg);border-color:var(--nw-line-strong);}
.nw-accepted-caret{display:inline-flex;transition:transform var(--nw-dur) ease;}
.nw-accepted[data-open="1"] .nw-accepted-caret{transform:rotate(90deg);}
.nw-accepted-body{display:none;flex-direction:column;gap:6px;padding:8px 0 2px 4px;}
.nw-accepted[data-open="1"] .nw-accepted-body{display:flex;}
.nw-acc-group{
  display:flex;flex-direction:column;gap:5px;
  padding-left:9px;border-left:2px solid color-mix(in srgb, var(--nw-ok) 40%, transparent);
}
.nw-acc-row{
  display:flex;align-items:flex-start;gap:7px;
  padding:7px 9px;border-radius:var(--nw-r-control);
  border:1px solid var(--nw-line);background:var(--dsw-alias-bg-base);
  cursor:pointer;text-align:left;font-family:inherit;
  transition:border-color var(--nw-dur) ease,background var(--nw-dur) ease;
}
.nw-acc-row:hover{border-color:var(--nw-line-strong);}
.nw-acc-row[data-active="1"]{border-color:var(--nw-brand);}
.nw-acc-ord{
  flex:0 0 auto;width:18px;height:18px;border-radius:50%;
  display:inline-flex;align-items:center;justify-content:center;
  font-size:10px;font-weight:700;color:var(--nw-ok);
  background:color-mix(in srgb, var(--nw-ok) 14%, transparent);
}
.nw-acc-main{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:2px;}
.nw-acc-quote{
  font-family:var(--nw-reading-font,inherit);font-size:12px;line-height:1.6;color:var(--nw-fg-soft);
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
}
.nw-acc-rev{
  font-family:var(--nw-reading-font,inherit);font-size:12px;line-height:1.6;color:var(--nw-fg);
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
}
.nw-acc-meta{flex:0 0 auto;font-size:10px;color:var(--nw-fg-soft);opacity:.8;}
.nw-acc-drop{
  flex:0 0 auto;width:20px;height:20px;border:0;border-radius:50%;
  background:transparent;color:var(--nw-fg-soft);cursor:pointer;line-height:1;
  font-size:13px;
}
.nw-acc-drop:hover{background:color-mix(in srgb, var(--nw-danger) 12%, transparent);color:var(--nw-danger);}
.nw-acc-undo{
  flex:0 0 auto;height:20px;padding:0 7px;border:1px solid var(--nw-line-soft);border-radius:999px;
  background:transparent;color:var(--nw-fg-soft);cursor:pointer;line-height:1;
  font-size:10px;font-family:var(--nw-ui-font);white-space:nowrap;
}
.nw-acc-undo:hover{background:color-mix(in srgb, var(--nw-brand) 10%, transparent);color:var(--nw-brand);border-color:var(--nw-brand);}
/* R6: 收起侧栏 曾是一扇单向门 —— 仓库头部的收起按钮随侧栏一起消失，回来只能靠
   浮动坞（先点圆钮再点「显示目录」）。这个把手常驻在写作列左缘，任何时刻一次点击
   就能把目录要回来。沉浸模式不渲染它（沉浸是纯画布，Esc 退出）。 */
.nw-shelfrestore{
  position:absolute;z-index:var(--nw-z-float);left:0;top:50%;transform:translateY(-50%);
  display:inline-flex;flex-direction:column;align-items:center;gap:var(--nw-sp-1);
  padding:9px 5px;border-radius:0 var(--nw-r-chip) var(--nw-r-chip) 0;
  border:1px solid var(--nw-line);border-left:none;
  /* R62: host aliases (bg-overlay / label-secondary) only resolve inside the
     host shell, so on the plugin's own palette this handle was a white tab with
     grey text lying on the paper's edge. It now speaks the same language as the
     paper: panel colour, hairline, quiet ink. */
  background:var(--nw-panel);
  color:var(--nw-fg-soft);
  cursor:pointer;opacity:.66;font-size:var(--nw-fs-tiny);line-height:1;
  box-shadow:var(--nw-shadow-1);
  transition:opacity var(--nw-dur) var(--nw-ease,ease),
             color var(--nw-dur) var(--nw-ease,ease),
             padding var(--nw-dur) var(--nw-ease,ease);
}
.nw-shelfrestore:hover,.nw-shelfrestore:focus-visible{
  opacity:1;color:var(--nw-fg);padding-left:var(--nw-sp-2);
}
.nw-shelfrestore-txt{writing-mode:vertical-rl;letter-spacing:.14em;max-height:72px;overflow:hidden;}
.nw-shelfrestore-ico{display:inline-flex;flex:0 0 auto;}
/* Phone width already has a 目录 key in the bottom bar; this tab would be a
   second door to the same room, standing on the paper. */
@container nw (max-width: 720px){
  .nw-shelfrestore{display:none;}
}
/* ---- 浮动坞（R61）--------------------------------------------------------
   R57 把它摊成五枚常驻单字，R58 给它一块玻璃板，R59 才发现「点了没反应」
   的病灶根本不在按钮上——是坞自己的 padding 在子元素之间留了一圈可命中的
   死区。用户看完这一圈折腾说「还是改回悬浮坞吧」，于是 R60 收回成圆钮。

   R61：用户在桌面同一位置点了一下，弹出的是**别的程序**的悬浮球菜单
   （打开桌面端 / 开始全部任务 / 查看传输列表 / 隐藏悬浮球 / 取消置顶）。
   也就是说五轮「上半部分是箭头 / 点了没反应」的真正原因是：那颗一直置顶的
   悬浮球压在应用窗口的右下角，指针和点击都被它接走了。插件这边的 CSS 从
   头到尾都是对的。

   位置曾因此上移到 bottom:104px 躲避那颗球；R62 用户关掉了球，位置撤回原位。
   留下的是那次排查真正属于本插件的那条结论，钉在这里别再丢：**坞的容器不许
   拥有可命中面积**——没有 padding、没有 gap、不画背景、不画边框，所有看得见
   的东西都由按钮或伪元素画。 */
/* R63：五行的度量收到容器上的三个变量里——图标格宽、行内间距、行首内边距
   都由它们算出来，窄屏断点只改这三个数，行的左边界就永远是一条线。
   R65：用户要「每一个都是独立的按钮，按钮间有点间隔」，于是整张卡片撤掉，五行
   自己就是五个按钮。间隔是用**每行自己的内缩**做出来的（上下各缩 4px，两行之间
   自然空出 8px），不是给容器加 gap——gap 属于容器，指针落进那条缝时命中的是一个
   不画东西的 div，正好是 R59 那个死区的另一副面孔。
   上面 R59 那三条硬规矩没有变：容器不 padding、不 gap、不画底不画框。 */
.nw-dock{
  position:absolute;z-index:var(--nw-z-panel);
  right:22px;bottom:60px;
  display:flex;flex-direction:column;align-items:flex-end;
  padding:0;gap:0;
  border:0;background:none;box-shadow:none;
  --nw-dock-pad-l:10px;
  --nw-dock-tile:26px;
  --nw-dock-gap:10px;
  /* R65：现在只剩按钮自己需要材料，所以只留一个值。
     浅色主题里它是「纸色 + 4% 墨」（比纸深一档）；夜盘反而要往上提——深色页面
     上的浮层靠更亮表示抬起，7% 那条覆盖写在 98-shell-theme.js 里。 */
  --nw-dock-card:color-mix(in srgb, var(--nw-fg) 4%, var(--nw-bg));
}
.nw-dock[data-immersive="1"]{bottom:22px;right:18px;}

/* 菜单：五行按钮的柱子。它自己不画任何东西——R65 之后这里既没有卡片也没有
   尖角，展开时看到的就是五个独立的按钮，收起来时它们一起消失，只剩圆钮。 */
.nw-dock-menu{
  position:relative;isolation:isolate;
  /* R66：不再给柱子定宽，也不再让按钮把它撑满。每枚按钮只长得像它自己的
     字——五个名字长短不同，宽度就该不同；右缘对齐圆钮，左缘随字走。
     stretch 会让五枚一样长，正是用户说的「为啥要一样长」。 */
  display:flex;flex-direction:column;align-items:flex-end;
  /* margin 不是死区：它不属于任何盒子，指针在那条缝里落到的是正文。 */
  margin:0 0 8px;
  padding:0;gap:0;
  transform-origin:100% 100%;
  animation:nw-dock-rise .22s var(--nw-ease-pop, cubic-bezier(.22,1.16,.36,1)) both;
}
.nw-dock-menu[data-open="0"]{display:none;}
@keyframes nw-dock-rise{
  from{opacity:0;transform:translateY(8px) scale(.95);}
  to{opacity:1;transform:none;}
}
/* 开放时五行依次浮起，每行晚 30ms——卡片先出来，字随后落定。
   只在展开态挂动画（收起时 display:none，再展开自然重播）。 */
@keyframes nw-dock-row-in{
  from{opacity:0;transform:translateY(4px);}
  to{opacity:1;transform:none;}
}
.nw-dock-menu[data-open="1"] .nw-dock-btn{
  animation:nw-dock-row-in .2s var(--nw-ease, ease) both;
}
.nw-dock-menu[data-open="1"] .nw-dock-btn:nth-child(2){animation-delay:.03s;}
.nw-dock-menu[data-open="1"] .nw-dock-btn:nth-child(3){animation-delay:.06s;}
.nw-dock-menu[data-open="1"] .nw-dock-btn:nth-child(4){animation-delay:.09s;}

/* 一行就是一个按钮：矩形盒子应答指针，形状由 ::before 画。
   盒子无圆角、无边框、无背景、无子元素应答指针——浏览器只有一个盒子要测。
   R63：行高 44 → 42，图标格 24 → 26 并加一圈发丝内描边（读起来像一枚
   压出来的工具格，而不是一块灰色补丁）；行首文字 13 → 14 并加 500 字重。
   R65：卡片撤掉之后，五个按钮各自长出自己的皮——纸色底、发丝边、一点浮影；
   上下各内缩 4px 让按钮之间空出 8px，而**行盒子仍是连续的**：指针落到那条
   视觉缝里时命中的是相邻按钮的盒子，不会掉进一个不画东西的空档。 */
.nw-dock-btn{
  position:relative;isolation:isolate;
  display:flex;align-items:center;gap:var(--nw-dock-gap);
  /* R67：宽度不进布局，进变量 —— 五枚按钮从下到上依次变长（阶梯），
     右缘对齐圆钮，左缘一级一级退出去。min-width:max-content 是保险：
     哪天某个名字长过它那一级，宁可破坏阶梯也不许把字裁掉。 */
  width:var(--nw-dock-w, auto);min-width:max-content;max-width:100%;
  /* R67：内容是两端对齐的 —— 图标贴着左端，名字贴着右端，多出来的宽度
     全部留在中间。这样按钮可以长短不一而两侧都不留白边。 */
  justify-content:space-between;
  height:var(--nw-dock-h, 42px);padding:0 13px 0 var(--nw-dock-pad-l);
  border-radius:0;border:0;background:transparent;
  color:color-mix(in srgb, var(--nw-fg) 82%, var(--nw-bg));
  font-size:var(--nw-fs-second);line-height:1;white-space:nowrap;
  text-align:left;
  cursor:pointer;
  /* R54c：没有 hover/active 位移。会变形的按钮会把自己的命中区从指针底下挪走。 */
  transition:color .16s var(--nw-ease, ease);
}
.nw-dock-btn:hover:not([data-blocked="1"]),
.nw-dock-btn:focus-visible{color:var(--nw-fg);}
/* R67：从下往上的一级级台阶 —— 越靠上越长，也略高一点点；右缘齐着圆钮，
   左缘一级一级退出去。宽度用 em，跟着字号一起缩；min-width:max-content
   是保险：哪天某个名字长过它那一级，宁可把台阶踩平，也不许把字裁掉。
   高度只给变量，窄屏那条 .nw-dock-btn{height:36px} 仍然能一把压平。
   R67b：宽度不是随手排的等差数列，而是「这一行自己起码要多宽 + 一样多的余量」。
   四字行 8.21em、三字行 7.21em、两字行 6.21em（14px 字号下量出来的），各加 0.5em
   余量就成了下面几个数。上一版顶层给到 10.4em 而那一行只有四字，左边空出一大块。
   R118：AI 校对并入 AI建议，菜单从五行变四行，「AI建议」是三字行，阶梯整体收紧。 */
/* R62（本轮）：阶梯撤掉。R67 给四行各配了一级宽度（8.7 / 8 / 7.7 / 6.7em），
   结果每行的左缘都多出一段与字无关的空白，四个按钮看着像一块歪掉的积木；
   R66 当时用户说的是「每个按钮只长得像它自己的字，右缘对齐圆钮」。现在宽度
   回到内容本身，高度统一 40px，右缘仍然齐着圆钮，左缘随字走——长短不一，
   但每一级的差别都是字给的，不是尺子给的。 */
.nw-dock-menu .nw-dock-btn{--nw-dock-h:40px;}
.nw-dock-btn::before{
  content:'';position:absolute;inset:4px 0;z-index:-1;
  border-radius:calc(var(--nw-r-control) + 2px);
  pointer-events:none;
  /* R65：这张皮就是按钮的「实体」。纸色 + 4% 墨、一条 55% 的发丝边、贴地一点
     浮影——三个信号刚好够说「我是一个按钮」，又不至于在纸面上立成一排色块。 */
  background:var(--nw-dock-card);
  border:1px solid color-mix(in srgb, var(--nw-line-soft) 55%, transparent);
  box-shadow:0 1px 2px color-mix(in srgb, var(--nw-fg) 6%, transparent);
  transition:background .16s var(--nw-ease, ease),
    border-color .16s var(--nw-ease, ease),
    box-shadow .16s var(--nw-ease, ease);
}
/* 悬停：皮上铺一层品牌色薄雾，边界加深一点，浮影抬起来。
   不再画分隔线——按钮是分开的，线是同一块板上的东西。 */
.nw-dock-btn:hover:not([data-blocked="1"])::before,
.nw-dock-btn:focus-visible::before{
  background:linear-gradient(100deg,
    color-mix(in srgb, var(--nw-brand) 12%, var(--nw-dock-card)),
    color-mix(in srgb, var(--nw-brand) 5%, var(--nw-dock-card)));
  border-color:color-mix(in srgb, var(--nw-brand) 22%, transparent);
  box-shadow:0 2px 6px -1px color-mix(in srgb, var(--nw-brand) 18%, transparent);
}
.nw-dock-btn:active:not([data-blocked="1"])::before{filter:brightness(.97);}
.nw-dock-btn > *{pointer-events:none;}
/* 焦点环画在 ::before 上：按钮盒子是直角矩形，原生 outline 会在圆角高亮
   外面画出一个方框，看着像另一个控件。 */
.nw-dock-btn:focus-visible{outline:none;}
.nw-dock-btn:focus-visible::before{
  box-shadow:0 0 0 2px color-mix(in srgb, var(--nw-brand) 45%, transparent);
}
/* R58：没开章时不再是 disabled。禁用按钮一声不响，那和坏掉长得一样。 */
.nw-dock-btn[data-blocked="1"]{color:var(--nw-fg-soft);}
.nw-dock-btn[data-blocked="1"] .nw-dock-icon{opacity:.5;}
.nw-dock-btn[disabled]{cursor:default;}

/* 图标格：五个动作各有一枚自己的印记。静止时是浅墨底 + 发丝内描边，
   悬停时底换成品牌色渐变、描边加深、图标本身转成品牌色——变的是光，
   不是位置。尺寸由 --nw-dock-tile 给，窄屏跟着行高一起缩。 */
.nw-dock-icon{
  display:inline-flex;align-items:center;justify-content:center;
  width:var(--nw-dock-tile);height:var(--nw-dock-tile);flex:0 0 auto;
  border-radius:8px;
  background:color-mix(in srgb, var(--nw-fg) 5%, transparent);
  box-shadow:inset 0 0 0 1px color-mix(in srgb, var(--nw-fg) 4%, transparent);
  color:color-mix(in srgb, var(--nw-fg-soft) 88%, var(--nw-fg));
  transition:background .16s var(--nw-ease, ease),
    color .16s var(--nw-ease, ease),
    box-shadow .16s var(--nw-ease, ease);
}
.nw-dock-btn:hover:not([data-blocked="1"]) .nw-dock-icon{
  background:linear-gradient(160deg,
    color-mix(in srgb, var(--nw-brand) 24%, transparent),
    color-mix(in srgb, var(--nw-brand) 11%, transparent));
  box-shadow:inset 0 0 0 1px color-mix(in srgb, var(--nw-brand) 32%, transparent),
    0 1px 3px color-mix(in srgb, var(--nw-brand) 20%, transparent);
  color:var(--nw-brand);
}
.nw-dock-name{letter-spacing:.01em;font-weight:500;}

/* 圆钮（FAB）：盒子是方形、透明、无圆角；形状由 ::before 画。
   R65：用户要「单红色圆形」——于是这枚钮从印泥方钮退回成一枚**纯色正圆**：
   一种红（--nw-brand 原色，不掺墨也不做径向渐变）、一条 50% 的圆边、一条
   中性浮影。上一版的墨色、内圈发丝环、品牌色染影全部去掉，只留「一个圆」。
   盒子仍 52×52、border-radius:0、形状由 ::before 画——R56 起的不变式，碰
   外观不碰命中区。静止 .9，悬停与展开到 1。 */
.nw-dock-fab{
  position:relative;isolation:isolate;
  display:flex;align-items:center;justify-content:center;
  /* 52px 实心品牌圆压在纸角，是屏幕上第二重的物体（仅次于标题），而它只是
     一个工具栏的把手。46px 仍然好点，但不再抢正文。 */
  width:46px;height:46px;padding:0;flex:0 0 auto;
  border-radius:0;border:0;background:transparent;
  color:var(--nw-on-brand,#fff);
  cursor:pointer;
}
.nw-dock-fab::before{
  content:'';position:absolute;inset:0;z-index:-1;
  border-radius:50%;
  pointer-events:none;
  background:var(--nw-brand);
  box-shadow:
    0 6px 16px -8px color-mix(in srgb, var(--nw-brand) 52%, transparent),
    0 1px 4px -1px color-mix(in srgb, var(--nw-fg) 14%, transparent);
  opacity:.86;
  transition:opacity .2s var(--nw-ease, ease),
    box-shadow .2s var(--nw-ease, ease),
    filter .2s var(--nw-ease, ease);
}
.nw-dock-fab:hover::before,
.nw-dock-fab:focus-visible::before,
.nw-dock-fab[aria-expanded="true"]::before{opacity:1;}
.nw-dock-fab:active::before{filter:brightness(.95);}
.nw-dock-fab:focus-visible{outline:none;}
.nw-dock-fab:focus-visible::before{
  box-shadow:
    0 6px 16px -8px color-mix(in srgb, var(--nw-brand) 52%, transparent),
    0 1px 4px -1px color-mix(in srgb, var(--nw-fg) 14%, transparent),
    0 0 0 3px color-mix(in srgb, var(--nw-brand) 38%, transparent);
}
.nw-dock-fab > *{pointer-events:none;}
.nw-dock-fabicon{
  display:inline-flex;align-items:center;justify-content:center;
  width:20px;height:20px;
  transition:transform .22s var(--nw-ease-pop, ease);
}
.nw-dock-fab[aria-expanded="true"] .nw-dock-fabicon{transform:rotate(90deg);}

/* ---- R117: phone bottom bar ----------------------------------------------
   The floating dock reserves a lane on the right of every line (88px total on
   a phone) so its FAB never sits on a character. That is the wrong trade on a
   390px screen: the lane is always there, the dock is only needed sometimes,
   and the manuscript lost a third of its width for it.

   So at phone width the same five actions become a real bottom bar inside
   .nw-main's flex column. It owns its height, the editor gets the rest, and
   nothing floats over the text. The FAB and its ladder of rows do not render
   at all in this mode (see Dock's compact branch); these selectors only paint
   the bar and its 「更多」 sheet. */
.nw-dock.nw-dock-bar{
  position:relative;left:auto;right:auto;top:auto;bottom:auto;
  flex:0 0 auto;width:100%;
  flex-direction:row;align-items:stretch;justify-content:space-between;
  gap:2px;
  padding:5px 6px calc(5px + env(safe-area-inset-bottom, 0px));
  background:var(--nw-panel);
  border:0;
  border-top:1px solid var(--nw-line-soft);
  box-shadow:0 -1px 0 color-mix(in srgb, var(--nw-fg) 3%, transparent);
  z-index:var(--nw-z-float);
  /* The sheet's backdrop is fixed and z-index:0; isolate the bar so it cannot
     compete with anything outside it, and lift the items above that backdrop
     (negative z-index would paint them under the bar's own background). */
  isolation:isolate;
}
/* Immersive keeps the bar out of the picture: the App only passes compact for
   non-immersive, so this is a safety net for a mid-session immersive toggle. */
.nw-dock.nw-dock-bar[data-immersive="1"]{
  background:transparent;border-top-color:transparent;box-shadow:none;
}
.nw-dock-baritem{
  position:relative;z-index:1;
  flex:1 1 0;min-width:0;height:48px;
  display:flex;flex-direction:column;align-items:center;justify-content:center;
  gap:2px;padding:0 1px;border:0;border-radius:var(--nw-r-control);
  background:transparent;color:var(--nw-fg-soft);
  font-family:var(--nw-ui-font);font-size:11px;line-height:1;letter-spacing:.01em;
  cursor:pointer;-webkit-tap-highlight-color:transparent;
}
.nw-dock-baritem[data-active="1"]{
  color:var(--nw-brand);
  background:color-mix(in srgb, var(--nw-brand) 9%, transparent);
}
.nw-dock-baritem[data-blocked="1"]{opacity:.45;}
.nw-dock-baritem:active{filter:brightness(.97);}
.nw-dock-baricon{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;}
.nw-dock-barname{white-space:nowrap;font-weight:500;}
/* The sheet floats above the bar, not over the status bar, and only exists as
   long as its own state. The backdrop is a button so a tap anywhere closes it
   — the same behaviour as the desktop dock's outside-click, but one layer. */
.nw-dock-sheetback{
  position:fixed;inset:0;z-index:0;
  margin:0;padding:0;border:0;border-radius:0;
  background:rgba(10, 8, 6, .18);
  cursor:default;
}
.nw-dock-sheet{
  position:absolute;left:8px;right:8px;bottom:calc(100% + 8px);z-index:2;
  display:grid;grid-template-columns:repeat(3, minmax(0, 1fr));gap:6px;
  padding:10px;border-radius:14px;
  border:1px solid var(--nw-line);
  background:var(--nw-panel);
  box-shadow:0 -12px 32px -14px color-mix(in srgb, var(--nw-fg) 22%, transparent),
    var(--nw-shadow-3);
  animation:nw-dock-rise .18s var(--nw-ease-pop, cubic-bezier(.22,1.16,.36,1)) both;
}
.nw-dock-sheetitem{
  display:flex;flex-direction:column;align-items:center;justify-content:center;
  gap:6px;height:58px;padding:0 2px;
  border:1px solid var(--nw-line-soft);border-radius:var(--nw-r-control);
  background:color-mix(in srgb, var(--nw-fg) 4%, var(--nw-panel));
  color:var(--nw-fg);
  font-family:var(--nw-ui-font);font-size:11px;line-height:1;
  cursor:pointer;-webkit-tap-highlight-color:transparent;
}
.nw-dock-sheetitem[data-blocked="1"]{opacity:.5;}
.nw-dock-sheetitem:active{filter:brightness(.97);}
.nw-dock-sheeticon{display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;color:var(--nw-fg-soft);}
.nw-dock-sheetname{white-space:nowrap;font-weight:500;}

@media (prefers-reduced-motion: reduce){
  .nw-dock-menu,
  .nw-dock-menu[data-open="1"] .nw-dock-btn{animation:none;}
  .nw-dock-fab::before,.nw-dock-fab::after{transition:none;}
  .nw-dock-fabicon{transition:none;}
}

.nw-root.nw-immersive{background:var(--dsw-alias-bg-base);}
.nw-root.nw-immersive .nw-main{flex:1 1 auto;}
`);

  const { useState, useEffect, useRef, useCallback, useMemo } = React;

  function lsGet(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (err) {
      return null;
    }
  }

  function lsSet(key, value) {
    try {
      if (value == null) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, String(value));
    } catch (err) {
      /* private mode / quota — non fatal */
    }
    if (LS_PREF_KEYS.indexOf(key) >= 0) pushPrefsSoon();
  }

  function toast(message, kind) {
    if (NW.ui && NW.ui.toast) NW.ui.toast(message, kind);
  }

  function errText(err, fallback) {
    if (!err) return fallback || '操作失败';
    const msg = err && err.message ? String(err.message) : String(err);
    return msg || fallback || '操作失败';
  }

  // R191: cheap text signature (length + FNV-1a). Only used to decide whether
  // the live buffer still equals the chapter's newest 完稿 version.
  function textSig(text) {
    const s = String(text == null ? '' : text);
    let h = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i += 1) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return s.length + ':' + (h >>> 0).toString(36);
  }

  // R183: remember where a book was last read. One small map in
  // localStorage is enough: losing it only means the next open starts at the
  // first chapter again, and it never blocks the reader.
  const READ_POS_KEY = 'nw-read-last-v1';
  const READ_PAGE_KEY = 'nw-read-page-v1';
  // R211：位置记「章 + 章内第几个字」。页号只在当时的字号与栏宽下成立，读者下次
  // 打开时只要字号变过，那个页号就指向别的段落。旧的两个键留着当后备（升级前的
  // 记录还在，读到就接着用），新记录一律写这个。
  const READ_AT_KEY = 'nw-read-at-v1';
  function readLastChapterOf(novelId) {
    if (novelId == null) return null;
    try {
      const raw = window.localStorage.getItem(READ_POS_KEY);
      if (!raw) return null;
      const map = JSON.parse(raw);
      return map && map[String(novelId)] != null ? map[String(novelId)] : null;
    } catch (err) {
      return null;
    }
  }
  function rememberReadChapter(novelId, chapterId) {
    if (novelId == null || chapterId == null) return;
    try {
      const raw = window.localStorage.getItem(READ_POS_KEY);
      const map = raw ? JSON.parse(raw) : {};
      if (!map || typeof map !== 'object') return;
      map[String(novelId)] = String(chapterId);
      window.localStorage.setItem(READ_POS_KEY, JSON.stringify(map));
    } catch (err) {
      /* storage may be unavailable; reading still works */
    }
  }
  function readLastPageOf(novelId) {
    if (novelId == null) return null;
    try {
      const raw = window.localStorage.getItem(READ_PAGE_KEY);
      if (!raw) return null;
      const map = JSON.parse(raw);
      const page = map && map[String(novelId)];
      return page == null || !Number.isFinite(Number(page)) ? null : Number(page);
    } catch (err) {
      return null;
    }
  }
  function rememberReadPage(novelId, page) {
    if (novelId == null || !Number.isFinite(Number(page))) return;
    try {
      const raw = window.localStorage.getItem(READ_PAGE_KEY);
      const map = raw ? JSON.parse(raw) : {};
      if (!map || typeof map !== 'object') return;
      map[String(novelId)] = Math.max(0, Math.round(Number(page)));
      window.localStorage.setItem(READ_PAGE_KEY, JSON.stringify(map));
    } catch (err) {
      /* storage may be unavailable; reading still works */
    }
  }
  function readLastAtOf(novelId) {
    if (novelId == null) return null;
    try {
      const raw = window.localStorage.getItem(READ_AT_KEY);
      if (!raw) return null;
      const map = JSON.parse(raw);
      const row = map && map[String(novelId)];
      if (!row || row.chapterId == null || !Number.isFinite(Number(row.at))) return null;
      return { chapterId: String(row.chapterId), at: Math.max(0, Math.round(Number(row.at))) };
    } catch (err) {
      return null;
    }
  }
  function rememberReadAt(novelId, pos) {
    if (novelId == null || !pos || pos.chapterId == null) return;
    const at = Number(pos.at);
    if (!Number.isFinite(at)) return;
    try {
      const raw = window.localStorage.getItem(READ_AT_KEY);
      const map = raw ? JSON.parse(raw) : {};
      if (!map || typeof map !== 'object') return;
      map[String(novelId)] = { chapterId: String(pos.chapterId), at: Math.max(0, Math.round(at)) };
      window.localStorage.setItem(READ_AT_KEY, JSON.stringify(map));
    } catch (err) {
      /* storage may be unavailable; reading still works */
    }
  }

  // ------------------------------------------------------------ sidebar icon ---
  NW.SidebarIcon = function SidebarIcon(props) {
    const size = Number((props && props.size) || 16) || 16;
    return h(
      'svg',
      {
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        role: 'img',
        'aria-hidden': 'true',
        focusable: 'false',
      },
      h('path', {
        d: 'M4 4.6A1.6 1.6 0 0 1 5.6 3H12v17.4H5.6A1.6 1.6 0 0 1 4 18.8V4.6Z',
        stroke: 'currentColor',
        strokeWidth: 1.4,
        strokeLinejoin: 'round',
      }),
      h('path', {
        d: 'M12 3h6.4A1.6 1.6 0 0 1 20 4.6v14.2a1.6 1.6 0 0 1-1.6 1.6H12',
        stroke: 'currentColor',
        strokeWidth: 1.4,
        strokeLinejoin: 'round',
      }),
      h('path', {
        d: 'M14.6 8.4c1.5-.5 2.7.6 2.2 2.1l-2.6 3.6-2.1.6.6-2.1 1.9-4.2Z',
        fill: 'currentColor',
        opacity: 0.85,
      }),
    );
  };

  // ------------------------------------------------------------------- App ----
  /**
   * One-shot typography migration.
   *
   * The editor used to ship 17px/1.9/720 as its defaults — too small to read
   * comfortably, which is exactly what users complained about. The defaults in
   * `NW.db.DEFAULT_SETTINGS` are now 19/2.0/760, but a stored settings row wins
   * over the defaults (`Object.assign` in loadAll), so every existing install
   * would keep the old cramped values forever. Bump the *old defaults* once per
   * browser and leave any other value untouched: if a user actually typed 17px
   * on purpose after the migration they keep it.
   *
   * @param {object} next  merged settings (mutated in place)
   * @param {object} stored raw row read from IndexedDB
   * @returns {object|null} patch to persist, or null when nothing changed
   */
  function migrateTypeScale(next, stored) {
    let marked = false;
    try {
      marked = lsGet(LS_TYPE_SCALE) === '1';
    } catch (err) {
      marked = true; // storage unavailable → never run, never thrash
    }
    if (marked) return null;
    const raw = stored && typeof stored === 'object' ? stored : {};
    const patch = {};
    // R3 defaults live in 10-db.js DEFAULT_SETTINGS: keep these targets equal to
    // it, otherwise an upgraded install would land on 19px while a fresh one
    // gets 20px for the same "default" setting. 19 is included because that was
    // the R2 default: users who already migrated once would otherwise stay there.
    if (Number(raw.fontSize) === 17 || Number(raw.fontSize) === 19) patch.fontSize = next.fontSize = 20;
    if (Number(raw.lineHeight) === 1.9 || Number(raw.lineHeight) === 190) patch.lineHeight = next.lineHeight = 2;
    if (Number(raw.pageWidth) === 720) patch.pageWidth = next.pageWidth = 760;
    try {
      lsSet(LS_TYPE_SCALE, '1');
    } catch (err) {
      /* ignore */
    }
    return Object.keys(patch).length ? patch : null;
  }

  /**
   * The reading themes were renamed in R3 (see docs/CONTRACT-R3.md §2):
   * light→claude, dark→night, parchment→ink, eye stays. Old installs carry the
   * legacy ids in settings, which no `[data-theme="…"]` block matches any more,
   * so the whole shell would fall back to unstyled tokens. This runs on every
   * load and is idempotent (new ids map to themselves).
   *
   * @param {object} next merged settings (mutated in place)
   * @returns {object|null} patch to persist, or null when nothing changed
   */
  function migrateTheme(next) {
    // R19 dropped four palettes. Anything stored under an id that no longer
    // exists has to land on a survivor, otherwise 60-editor.js falls back to
    // claude on its own while the swatch row shows nothing selected.
    const map = {
      light: 'claude',
      harness: 'claude',
      card: 'claude',
      dark: 'night',
      ink: 'night',
      parchment: 'night',
      guofeng: 'newspaper',
      paper: 'newspaper',
    };
    const current = String((next && next.theme) || '');
    const mapped = map[current];
    if (!mapped) return null;
    next.theme = mapped;
    return { theme: mapped };
  }

  /**
   * 收件箱读失败时的中文说法。这里的失败来自宿主取信（IMAP / fetch），
   * 和模型服务无关，所以不能直接套 NW.errText（那会把「连不上模型服务」
   * 指到错的地方）；又不能把 err.message 原样糊上去——浏览器给的是
   * "Failed to fetch"，Node 给的是 "ECONNREFUSED 127.0.0.1:993"。
   */
  function inboxErrorText(err) {
    const raw = err && err.message ? String(err.message) : '';
    const low = raw.trim().toLowerCase();
    if (!low) return '收件箱暂时读不出来，稍后再试一次。';
    if (/failed to fetch|networkerror|network error|load failed|econnrefused|enotfound|econnreset|etimedout|timed? ?out|socket/.test(low)) {
      return '连不上邮件服务器：检查设置里的服务器地址、端口和网络。';
    }
    if (/auth|401|403|login|password|credential|invalid user|授权/.test(low)) {
      return '邮箱登录被拒：检查账号和授权码是否还有效。';
    }
    return '收件箱读取失败，稍后再试一次。';
  }

  NW.App = function App() {
    const [ready, setReady] = useState(false);
    const [bootError, setBootError] = useState('');
    const [novels, setNovels] = useState([]);
    const [chapters, setChapters] = useState([]);
    // R47: the writer's annotations for the whole library. Marks belong to a
    // chapter, and the reading view shows a whole book at a time, so the shell
    // keeps them all and lets the view pick the ones it needs — one store read
    // instead of one per chapter.
    const [marks, setMarks] = useState([]);
    const [settings, setSettings] = useState(() => NW.db.DEFAULT_SETTINGS || {});
    // F8：applySettings 失败回滚要拿到「这次保存前」的值，并判断某个键之后
    // 有没有被更新的保存接管——用镜像 ref（同步读最新值）+ 每键递增序号。
    const settingsRef = useRef(settings);
    settingsRef.current = settings;
    const settingsSeqRef = useRef({});
    const [activeNovelId, setActiveNovelId] = useState(null);
    const [activeChapterId, setActiveChapterId] = useState(null);
    const [chapter, setChapter] = useState(null);
    // 完稿版本：the timeline is metadata-only (no decrypted bodies) and drives
    // the folio tab count. The drawer and the proofing desk read the same list.
    const [finalRows, setFinalRows] = useState([]);

    // R191：「完稿」只在正文和最新一版完稿不同时可用。比较的是文本签名，
    // 只留在内存里，不落库。
    const liveSigRef = useRef('');
    const finalSigRef = useRef('');
    const [sealedSame, setSealedSame] = useState(false);
    const onEditorContent = useCallback((text) => {
      const sig = textSig(text);
      liveSigRef.current = sig;
      const base = finalSigRef.current;
      const same = !!base && sig === base;
      setSealedSame((prev) => (prev === same ? prev : same));
    }, []);
    // R175: 完稿 lives on the paper now. `folioOpen` owns the right-hand slip,
    // `folioPreview` holds one decrypted version while it is open in place, and
    // `proofPair` holds the two ids the proofing desk is comparing (`__live__`
    // means the editor's current buffer).
    const [folioOpen, setFolioOpen] = useState(false);
    const [folioPreview, setFolioPreview] = useState(null);
    const [proofPair, setProofPair] = useState(null);
    const [saveState, setSaveState] = useState('saved');
    const [savedAt, setSavedAt] = useState(0);
    /**
     * Set when the editor reports an edit while a write is in flight.
     *
     * The write only knows about the text it was handed; anything typed after
     * that is still in the textarea. Without this flag the completion handler
     * announced "已保存" and the status line claimed the cursor was persisted
     * while the last sentence was not.
     */
    const dirtyDuringSaveRef = useRef(false);
    const [selection, setSelection] = useState(null);
    const [shelfWidth, setShelfWidth] = useState(() => {
      const raw = Number(lsGet(LS_WIDTH));
      return Number.isFinite(raw) && raw >= 220 && raw <= 720 ? raw : DEFAULT_WIDTH;
    });
    const [dialog, setDialog] = useState(null);
    // R212: 全书搜索点了结果之后，要把编辑器送到「第几章、第几个字」。
    // nonce 每跳一次换一个，编辑器靠它分辨「这是新的一次」。
    const [jumpTo, setJumpTo] = useState(null);
    const [modalReq, setModalReq] = useState(null);
    const [modelPicker, setModelPicker] = useState(null);
    // R99: the hosts below hold one request at a time. Remembering the live one
    // lets a second request resolve the first instead of orphaning its promise.
    const modalReqRef = useRef(null);
    const modelPickerRef = useRef(null);
    const [toasts, setToasts] = useState([]);
    const [locked, setLocked] = useState(false);
    // F1：锁屏必须知道「到底有没有设置过密码」。无密码时进入的是设置密码
    // 的引导态，可以返回书房；只有真正有 verifier 时才显示密码解锁表单。
    const [lockHasPassword, setLockHasPassword] = useState(true);
    // R238: sealing a library takes I/O (flush + snapshot + encryptAll). The
    // lock screen used to wait for that whole chain, so on wake the writer saw
    // the manuscript for a second or two before it appeared. A curtain paints
    // the moment auto-lock fires; the real lock screen replaces it when the
    // seal finishes.
    const [locking, setLocking] = useState(false);
    const [busy, setBusy] = useState('');
    /**
     * R207: progress for the long jobs (导出单本 / 导出全部 / 导入多文件).
     *
     * `{label, done, total}`. `total === 0` means "we do not know how many steps
     * there are" — the strip then slides instead of drawing a bar that would be
     * a lie. `done` is only ever advanced after a step actually finished.
     */
    const [prog, setProg] = useState(null);
    /** Sets the strip. `setProg` is stable, so callbacks may call this freely. */
    const reportProgress = useCallback((label, done, total) => {
      setProg({
        label: String(label == null ? '' : label),
        done: Math.max(0, Number(done) || 0),
        total: Math.max(0, Number(total) || 0),
      });
    }, []);
    const clearProgress = useCallback(() => setProg(null), []);
    /**
     * R207: a macrotask yield between two steps, so the strip actually paints.
     *
     * React 18 batches state updates made inside an await chain and flushes them
     * at the end of the task — without this the author sees nothing until the
     * loop is already over, which is exactly the "卡死" feeling this round is
     * supposed to remove.
     */
    const yieldFrame = useCallback(() => new Promise((done) => window.setTimeout(done, 0)), []);
    const [caps, setCaps] = useState({ docx: true, epub: true, pdf: true, txt: true });
    const [immersive, setImmersive] = useState(false);
    const [library, setLibrary] = useState({ dir: '', mirror: false, encrypt: false, lastMirrorAt: 0, dirExists: false });
    /**
     * LAN sync (R34). `books` is what the host mirror currently holds and
     * `lastPushAt` when this browser last handed its library over — shown in the
     * pairing dialog so "is it actually syncing?" has an answer visible on screen.
     */
    const [lanSync, setLanSync] = useState({ books: 0, lastPushAt: 0, pulledAt: 0, pulled: 0, peers: 0, lastSyncAt: 0, lan: null, stats: null });
    /** Studio's own sidebar (the chapter tree) can be hidden independently of the host rail. */
    const [shelfOpen, setShelfOpen] = useState(() => {
      const raw = lsGet(LS_SHELF_OPEN);
      if (raw != null) return raw !== '0';
      // R117: on a phone the shelf is a drawer over the manuscript, so opening
      // to a drawer that hides the page is not a useful first screen. Desktop
      // keeps the old open-by-default behaviour.
      return !(typeof window !== 'undefined' && window.innerWidth <= 560);
    });
    /**
     * 修改建议 column (R12 ②). Off by default: it costs a model call and most
     * sessions are spent writing, not reviewing.
     */
    const [adviceOpen, setAdviceOpen] = useState(() => lsGet(LS_ADVICE_OPEN) === '1');
    /**
     * R60: the dock is collapsed by default. R57 had no such state because the
     * five rows were always laid out; now that the shape is a FAB again, this is
     * what the button toggles. Not persisted on disk on purpose — a dock that
     * reopens itself on restart would cover the last paragraphs of the chapter.
     *
     * R85: clicking anywhere outside the expanded dock collapses it, and Esc
     * does the same. The root node is kept in a ref so "outside" means "not one
     * of these five rows or the FAB", not "the host re-rendered the slot".
     *
     * R92: the writer asked for the dock to open on hover and close when the
     * pointer leaves. Only a real mouse drives that, so a touch tap still goes
     * through the FAB's click toggle. The small close delay covers the 8px gap
     * between the FAB and the menu: without it, crossing that gap would fire
     * pointerleave and snap the menu shut before the pointer reaches a row.
     */
    const [dockOpen, setDockOpen] = useState(false);
    const dockRef = useRef(null);
    const dockHoverTimerRef = useRef(null);
    const cancelDockHoverClose = useCallback(() => {
      if (dockHoverTimerRef.current) {
        clearTimeout(dockHoverTimerRef.current);
        dockHoverTimerRef.current = null;
      }
    }, []);
    const enterDock = useCallback((event) => {
      if (event.pointerType && event.pointerType !== 'mouse') return;
      cancelDockHoverClose();
      setDockOpen(true);
    }, [cancelDockHoverClose]);
    const leaveDock = useCallback((event) => {
      if (event.pointerType && event.pointerType !== 'mouse') return;
      cancelDockHoverClose();
      dockHoverTimerRef.current = setTimeout(() => {
        dockHoverTimerRef.current = null;
        setDockOpen(false);
      }, 160);
    }, [cancelDockHoverClose]);
    useEffect(() => () => cancelDockHoverClose(), [cancelDockHoverClose]);
    /**
     * R25: null = auto. The column measures itself from the bench (see
     * .nw-suggest in the CSS above) so it always hugs the page instead of
     * leaving a dead margin. A drag stores an explicit pixel width and from then
     * on that wins, until the writer resets it.
     */
    const [adviceWidth, setAdviceWidth] = useState(() => {
      const raw = Number(lsGet(LS_ADVICE_WIDTH));
      return Number.isFinite(raw) && raw >= 260 && raw <= 640 ? raw : null;
    });
    /**
     * R73: 选中改写 — the window opened by the little button that appears when
     * words are selected. Holds `{start, end, text}` frozen at the click, so the
     * window keeps describing the same passage even after the selection itself
     * is gone.
     */
    const [selAdvice, setSelAdvice] = useState(null);
    /**
     * R73: 已接收的修改建议 for the whole library (rows are per chapter; the open
     * chapter's slice is derived below). Loaded once on boot and refreshed
     * whenever a decision is made — the same list feeds the dock's column and the
     * selection window, so accepting in one place shows up in the other.
     */
    const [revisions, setRevisions] = useState([]);
    const revisionsRef = useRef(revisions);
    revisionsRef.current = revisions;
    /**
     * R77: 「今天写了多少」 —— 按天的净字数，落在 settings.dailyStats 里
     * （`{ 'YYYY-MM-DD': number }`）。不算别的：切换章节时编辑器会 flush，
     * 一次 flush 的字数差就是这一笔。
     */
    const [dailyStats, setDailyStats] = useState({});
    const dailyStatsRef = useRef(dailyStats);
    dailyStatsRef.current = dailyStats;
    const dailyWordsRef = useRef({});
    // R95: which counting rule the baselines above were taken under. Toggling
    // 字数含标点 rescales every count, so the baselines have to be dropped.
    const dailyWordsRuleRef = useRef(settings.countPunctuation !== false);
    const dailyTimerRef = useRef(0);
    /**
     * R78: 增量保存的状态。`mirrorSeenRef` 记「上次成功写盘时每本书长什么样」，
     * 每次自动保存只把变过的那几本报给宿主；空 Map（本会话第一次）或加密开关
     * 变化时退回整库重写。
     */
    const mirrorSeenRef = useRef(new Map());
    const mirrorEncryptRef = useRef(null);
    /** R81: last mirrored note/submission signatures (they are snapshot-only). */
    const mirrorMetaRef = useRef({ note: '', submission: '' });
    /**
     * R241: 任何一次写库都要能叫醒自动保存。
     *
     * 大纲和人物日志不在 `novels` / `chapters` 里，只靠那两份签名，它们改完目录里
     * 还是旧的。这里让 `NW.db` 的通知把一次渲染叫起来；「到底要不要写盘」由下面
     * 那个 effect 用 `NW.db.folderMetaRevision()` 做最终判断——版本历史、回收站
     * 这类不在快照里的桶即使响了钟，也不会真去重写快照。
     */
    const [dbTick, setDbTick] = useState(0);
    useEffect(() => {
      if (!NW.db || typeof NW.db.subscribe !== 'function') return undefined;
      return NW.db.subscribe(() => setDbTick((tick) => tick + 1));
    }, []);
    /**
     * R77 (B2): 跟随系统深浅色。`prefers-color-scheme` 是唯一可靠的信号；
     * 老浏览器没有 matchMedia 时永远算「亮」，行为退回手动主题。
     */
    const [systemDark, setSystemDark] = useState(() => {
      try {
        return !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
      } catch (err) {
        return false;
      }
    });
    // R269: 自动换主题的渐变器在下面才定义（它要用 rootRef）；matchMedia 监听
    // 挂得早，用这两个 ref 把「当前是不是自动模式」和淡入函数递过去。
    const themeAutoRef = useRef(false);
    const themeFadeRef = useRef(null);
    useEffect(() => {
      if (typeof window.matchMedia !== 'function') return undefined;
      let mq = null;
      try {
        mq = window.matchMedia('(prefers-color-scheme: dark)');
      } catch (err) {
        return undefined;
      }
      const onChange = (ev) => {
        const next = !!(ev && ev.matches);
        // R269: 跟随系统时，系统深浅切换也走同一段淡入，不再是硬切。
        if (themeAutoRef.current && themeFadeRef.current) themeFadeRef.current(() => setSystemDark(next));
        else setSystemDark(next);
      };
      if (mq.addEventListener) mq.addEventListener('change', onChange);
      else if (mq.addListener) mq.addListener(onChange);
      return () => {
        if (mq.removeEventListener) mq.removeEventListener('change', onChange);
        else if (mq.removeListener) mq.removeListener(onChange);
      };
    }, []);
    /**
     * R44: 读一遍 — the whole book laid out as pages, over the writing surface.
     * It is an overlay rather than a route on purpose: the editor stays mounted
     * underneath, so the caret, the scroll position and any unsaved buffer are
     * exactly where the writer left them when they close it.
     */
    const [readOpen, setReadOpen] = useState(false);
    // R243：方案 A 的大纲工作台（目录树 + 大纲卡）。和阅读页一样是一层覆盖，
    // 不改路由，关掉之后写作面原样还在。
    const [outlineOpen, setOutlineOpen] = useState(false);
    const [outlineAt, setOutlineAt] = useState(null);
    // R246 · C2：人物档案整屏页。和阅读页 / 大纲页一样是一层覆盖，不改路由。
    const [charactersOpen, setCharactersOpen] = useState(false);
    const [charactersAt, setCharactersAt] = useState(null);
    // R137：从目录点进来的那一章（「读这一章」）。null = 接着编辑器当前章。
    const [readAt, setReadAt] = useState(null);
    const [readPageAt, setReadPageAt] = useState(null);
    // R129：从目录点另一本书的「读整本」时，得等那本书的章节加载完再开卷。
    const readPendingRef = useRef(null);
    // R173：这一次开卷是不是我们替用户打开的沉浸态——关卷时要还回去，
    // 本来就在沉浸写作里的人不该被这一下赶出沉浸。
    const readImmersiveRef = useRef(false);
    /**
     * Which screen the main column shows. R5 opens on the welcome screen —
     * picking a chapter (or 继续写作) switches to the editor. The editor stays
     * mounted only while `view === 'write'`, so returning home flushes the buffer
     * through the editor's own unmount save path.
     */
    const [view, setView] = useState('home');
    /** Feed for the welcome screen's 投稿记录 card (loaded best-effort on boot). */
    const [submissions, setSubmissions] = useState([]);
    const [journalCount, setJournalCount] = useState(0);
    /**
     * Inbox (编辑部回信). Kept separate from `submissions` because it is a live
     * network read: `status:'idle'|'loading'|'ok'|'error'`, and a failure must
     * never look like "没有回信".
     */
    const [inbox, setInbox] = useState({
      status: 'idle',
      messages: [],
      total: 0,
      unseen: 0,
      configured: false,
      error: '',
      hint: '',
      at: 0,
    });

    const editorRef = useRef(null);
    // R102: the last chapter write, kept so flushEditor() can wait for a save
    // whose editor has already unmounted (the 首页 → 继续写 race).
    const pendingSaveRef = useRef(null);
    // R227: the chapter whose last write failed, so a chapter switch can stop
    // instead of replacing a buffer that never reached IndexedDB.
    const saveErrorRef = useRef(null);
    // G5：每章一个递增的保存序号。每次保存（含 no-op）都推进它；保存完成
    // 时只有仍是最新的那一次才允许把结果写回 App 状态，过期完成一律丢弃。
    const saveSeqRef = useRef({});
    // R184: native document strip. `armed` stays true while the Electron window
    // is open; `revision` is the last poll result the client has applied.
    const moyuRef = useRef({ armed: false, revision: 0, chapterId: null, novelId: null });
    // R236: serialize polls so a slow save cannot let a newer revision be
    // overwritten by an older one; only advance `revision` after the draft has
    // actually reached the manuscript.
    const moyuPollingRef = useRef(false);
    const moyuRecoveredRef = useRef(false);
    // R187: the browser fallback strip (Document Picture-in-Picture).
    const pipRef = useRef(null);
    const rootRef = useRef(null);
    // R135: 自动换主题时给根节点挂一小段 data-theme-slow，让纸/墨色一起慢慢
    // 过渡；手动点主题不走这条路。计时器只负责摘属性，卸载后空转也安全。
    const themeSlowTimerRef = useRef(0);
    /**
     * R117: whether the studio is in phone layout. The CSS breakpoint alone is
     * not enough here: the dock changes *shape* on a phone (five floating rows +
     * FAB become a five-slot bottom bar with its own sheet), which is a DOM
     * decision, not a style one. Measured from `.nw-root` — the host rail may
     * leave the panel much narrower than the phone viewport, and the container
     * queries in 98b-responsive.js are keyed to this same box.
     */
    const [narrow, setNarrow] = useState(() => (typeof window !== 'undefined' ? window.innerWidth <= 560 : false));
    useEffect(() => {
      const read = () => {
        const node = rootRef.current;
        const w = node && node.clientWidth ? node.clientWidth : window.innerWidth;
        setNarrow(w <= 560);
      };
      read();
      const node = rootRef.current;
      let ro = null;
      if (node && typeof ResizeObserver === 'function') {
        ro = new ResizeObserver(read);
        try {
          ro.observe(node);
        } catch (err) {
          /* very old engine: fall back to the resize listener below */
        }
      }
      window.addEventListener('resize', read);
      return () => {
        if (ro) {
          try {
            ro.disconnect();
          } catch (err) {
            /* ignore */
          }
        }
        window.removeEventListener('resize', read);
      };
      // The root node is replaced by the lock screen / boot error screens, so
      // re-measure when one of those hands the panel back.
    }, [ready, bootError, locked]);

    // R239: declared before the drawer effect below, which reads it. Leave it
    // here — a later `const` would put the effect in the temporal dead zone when
    // a test runner (or a reused renderer) runs effects synchronously.
    const showShelf = !immersive && shelfOpen;

    /**
     * B34: 窄屏目录是浮层，必须能像浮层一样关掉。
     *
     * 以前只有一块没有样式的遮罩按钮：抽屉仍按普通列参与布局（没有浮起来），
     * 点纸面关不掉，Esc 也没人管。这里补三件事——Esc 收起（对话框、菜单和
     * 搜索框里的 Esc 各自有主，先让它们处理）、打开时焦点进抽屉、关闭还回去。
     * 视觉上的浮层与遮罩由 98b-responsive.js 的 [data-drawer] / .nw-side-scrim 负责。
     */
    useEffect(() => {
      if (!narrow || !showShelf) return undefined;
      const side = rootRef.current && rootRef.current.querySelector('.nw-side');
      if (!side) return undefined;
      const opener = document.activeElement;
      if (!side.contains(opener)) {
        const list = side.querySelectorAll(
          'button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),' +
            'textarea:not([disabled]),[tabindex]:not([tabindex="-1"])',
        );
        if (list.length) {
          try {
            list[0].focus();
          } catch (err) {
            /* 焦点拿不到也不能让抽屉开不出来 */
          }
        }
      }
      const onKey = (ev) => {
        if (ev.defaultPrevented) return;
        if (ev.key !== 'Escape' && ev.key !== 'Esc') return;
        if (document.querySelector('.nw-modal-mask')) return;
        // 书架菜单/工具菜单开着时，Esc 先让给菜单自己的关闭监听：抽屉的
        // window 捕获监听比菜单的 document 捕获监听先跑，这里不放手的话
        // 菜单会被留在原地，只关了抽屉。
        if (document.querySelector('.nw-shelf-menu, .nw-shelf-toolmenu')) return;
        const t = ev.target;
        if (t && typeof t.closest === 'function' && t.closest('.nw-shelf-menu,[role="menu"],input,textarea,[contenteditable="true"]')) {
          return;
        }
        ev.preventDefault();
        ev.stopPropagation();
        setShelfOpen(false);
      };
      window.addEventListener('keydown', onKey, true);
      return () => {
        window.removeEventListener('keydown', onKey, true);
        // 抽屉关掉时 React 已经把它从 DOM 上摘下来了，focus 也随之掉回
        // <body>；所以「还在抽屉里」既要认 contains，也要认「抽屉已经不在
        // 文档里」——这两种情况都应该把焦点还给打开它的按钮。
        if (
          (!side.isConnected || side.contains(document.activeElement)) &&
          !document.querySelector('.nw-modal-mask') &&
          opener &&
          opener.isConnected &&
          typeof opener.focus === 'function'
        ) {
          try {
            opener.focus();
          } catch (err) {
            /* 打开它的控件可能已经卸掉 */
          }
        }
      };
    }, [narrow, showShelf]);
    const aliveRef = useRef(true);
    /** R82: last chapter-open request; a slower earlier open must not win. */
    const chapterOpenSeqRef = useRef(0);
    // R34: the latest inbox page, read by `refreshHomeFeed` to reconcile the
    // submission log without taking `inbox` into its dependency list.
    const inboxRef = useRef(inbox);
    inboxRef.current = inbox;
    // Set once a silent (autosave) mirror fails, so the user sees the error
    // once instead of on every keystroke-triggered retry.
    const mirrorFailedRef = useRef(false);
    const lastTouchRef = useRef(0);
    const versionRef = useRef({ chapterId: null, at: 0 });
    const chapterRef = useRef(null);
    chapterRef.current = chapter;
    // R112: an editor that is being unmounted flushes its old chapter after the
    // app already switched to the next one, so compare against the whole list.
    const chaptersRef = useRef(chapters);
    chaptersRef.current = chapters;
    // R95: seed the per-chapter baseline the moment a chapter opens. Without it
    // the first autosave of a session only recorded the baseline, so everything
    // typed in that first 1.2s window never reached 今日字数.
    useEffect(() => {
      const rule = settings.countPunctuation !== false;
      if (dailyWordsRuleRef.current !== rule) {
        dailyWordsRuleRef.current = rule;
        dailyWordsRef.current = {};
      }
      const row = chapter;
      if (!row || row.id == null) return;
      const key = String(row.id);
      if (typeof dailyWordsRef.current[key] === 'number') return;
      dailyWordsRef.current[key] =
        NW.format && typeof NW.format.chapterWordCount === 'function'
          ? NW.format.chapterWordCount(row, { includePunctuation: settings.countPunctuation !== false })
          : Number(row.wordCount) || 0;
      // Only the identity of the open chapter and the counting rule matter: a save
      // replaces the row object with the post-save count, which must not become
      // the baseline. Toggling 字数含标点 rescales the counts, so the baseline has
      // to be taken again — otherwise the next save reports a punctuation-sized
      // delta as if words had been typed.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [chapter && chapter.id, settings.countPunctuation]);
    const immersiveRef = useRef(false);
    immersiveRef.current = immersive;
    // R43 ④: `pullSync` must not close over `novels`. Every keystroke that lands
    // in the library calls setNovels, which used to invalidate the callback and
    // rebuild the 6s interval — the timer restarted before it ever fired, so a
    // phone edit could sit in the mirror for as long as the user kept typing.
    // Read the list through a ref instead and keep the dependency list empty.
    const novelsRef = useRef([]);
    novelsRef.current = novels;
    // Same reason: adopting a remote chapter is only safe when the buffer has
    // nothing unsaved in it.
    const saveStateRef = useRef('saved');
    saveStateRef.current = saveState;
    // F3：编辑器自己报告的「有未保存输入」。状态栏的 saveState 在保存中会停在
    // 'saving'，而用户在这期间敲的字只会体现在 Editor 的 onDirty(true) 上；
    // 单独镜像一份，adoptRemoteChapter 在 await 之后用它判断缓冲区是否还干净。
    const editorDirtyRef = useRef(false);

    // ------------------------------------------------------------- toasts ----
    /**
     * R22: toasts can carry one action (撤销). Returns the toast id so callers
     * can dismiss it early, and action toasts live longer — 2.8s is not enough
     * time to notice and hit undo.
     */
    const pushToast = useCallback((message, kind, action) => {
      const id = 't' + Date.now() + Math.random().toString(36).slice(2, 6);
      const row = { id: id, message: String(message), kind: kind || 'info' };
      if (action && typeof action.onClick === 'function') {
        row.actionLabel = String(action.label || '撤销');
        row.onClick = action.onClick;
      }
      setToasts((list) => list.concat([row]));
      const ttl = row.actionLabel ? 6000 : 2800;
      setTimeout(() => {
        if (!aliveRef.current) return;
        setToasts((list) => list.filter((item) => item.id !== id));
      }, ttl);
      return id;
    }, []);

    useEffect(() => {
      NW.uiToastBus.push = pushToast;
      return () => {
        if (NW.uiToastBus.push === pushToast) NW.uiToastBus.push = null;
      };
    }, [pushToast]);

    const dismissToast = useCallback((id) => {
      setToasts((list) => list.filter((row) => row.id !== id));
    }, []);

    useEffect(() => {
      NW.uiModalHost.request = (req) => {
        // R99: one dialog slot. Two confirms at once (a double-clicked delete,
        // a delete racing a rename) used to overwrite each other and leave the
        // first `await NW.ui.confirm(...)` pending forever — no toast, no error.
        const prev = modalReqRef.current;
        if (prev && prev !== req) {
          try {
            prev.resolve(prev.kind === 'prompt' ? null : false);
          } catch (err) {
            /* a listener that already settled is harmless */
          }
        }
        modalReqRef.current = req;
        setModalReq(req);
      };
      return () => {
        NW.uiModalHost.request = null;
        modalReqRef.current = null;
      };
    }, []);

    /*
     * R34: `NW.ai.*Safe` needs a place to ask "which model instead?" when every
     * configured provider failed. It cannot render a dialog itself (it lives in
     * 30-io, which has no React), so the shell installs this hook and the
     * dialog below collects the answer.
     *
     * Resolving `null` means "cancel": the caller then rethrows the original
     * error, so a writer who dismisses the picker still sees why it failed.
     */
    useEffect(() => {
      NW.askModel = (input) =>
        new Promise((resolve) => {
          // R99: same single-slot guard as the confirm host. Overwriting the
          // picker left withModelFallback awaiting a promise nobody could settle.
          const prev = modelPickerRef.current;
          if (prev) {
            try {
              prev.resolve(null);
            } catch (err) {
              /* ignore */
            }
          }
          const next = { req: input || {}, resolve: resolve };
          modelPickerRef.current = next;
          setModelPicker(next);
        });
      return () => {
        NW.askModel = null;
      };
    }, []);

    useEffect(() => {
      aliveRef.current = true;
      return () => {
        aliveRef.current = false;
      };
    }, []);

    // ------------------------------------------------------- data loading ----
    const loadAll = useCallback(async () => {
      await NW.db.init();
      const [novelRows, chapterRows, storedRaw, markRows, revisionRows] = await Promise.all([
        NW.db.listNovels(),
        NW.db.listChapters(),
        NW.db.getSettings(),
        NW.db.listMarks ? NW.db.listMarks() : [],
        NW.db.listRevisions ? NW.db.listRevisions() : [],
      ]);
      if (!aliveRef.current) return null;
      // R80: a wiped WebView profile leaves IndexedDB empty, so `getSettings()`
      // silently answers with the defaults. The host keeps a copy under DSH_HOME;
      // adopt it only when this profile has no settings row at all, so a live
      // profile's own choices always win.
      let stored = storedRaw;
      try {
        const hasLocal = typeof NW.db.hasSettings === 'function' ? await NW.db.hasSettings() : true;
        if (!hasLocal && NW.io && NW.io.client && typeof NW.io.client.state === 'function') {
          const host = await NW.io.client.state();
          if (host && host.settings && typeof host.settings === 'object') {
            stored = Object.assign({}, host.settings);
            await NW.db.saveSettings(stored);
          }
        }
      } catch (err) {
        /* a missing host copy must never block opening the studio */
      }
      const nextSettings = Object.assign({}, NW.db.DEFAULT_SETTINGS || {}, stored || {});
      const migrated = migrateTypeScale(nextSettings, stored);
      const themePatch = migrateTheme(nextSettings);
      const persistence = Object.assign({}, migrated || {}, themePatch || {});
      if (Object.keys(persistence).length) {
        // Persist in the background: the in-memory values are already correct,
        // and a failed write must never block opening the studio.
        NW.db.saveSettings(persistence).catch(() => {});
      }
      setNovels(Array.isArray(novelRows) ? novelRows : []);
      setChapters(Array.isArray(chapterRows) ? chapterRows : []);
      setMarks(Array.isArray(markRows) ? markRows : []);
      setRevisions(Array.isArray(revisionRows) ? revisionRows : []);
      setSettings(nextSettings);
      // R77: 今日字数 / 连续天数从这里起步；老库没有这个键就是一本空账。
      setDailyStats(nextSettings.dailyStats && typeof nextSettings.dailyStats === 'object' ? nextSettings.dailyStats : {});
      // R80: seed / refresh the host copy so a later reinstall can restore it.
      pushSettingsSoon();
      return { novels: novelRows || [], chapters: chapterRows || [], settings: nextSettings };
    }, []);

    const pickInitial = useCallback((data) => {
      const list = Array.isArray(data.chapters) ? data.chapters : [];
      const novelRows = Array.isArray(data.novels) ? data.novels : [];
      const wantChapter = lsGet(LS_CHAPTER);
      const wantNovel = lsGet(LS_NOVEL);
      let nextChapter = null;
      if (wantChapter) {
        for (let i = 0; i < list.length; i += 1) {
          if (list[i] && String(list[i].id) === String(wantChapter)) {
            nextChapter = list[i];
            break;
          }
        }
      }
      if (!nextChapter && list.length) nextChapter = list[0];
      let nextNovelId = null;
      if (nextChapter) nextNovelId = nextChapter.novelId;
      else if (wantNovel) {
        for (let i = 0; i < novelRows.length; i += 1) {
          if (novelRows[i] && String(novelRows[i].id) === String(wantNovel)) {
            nextNovelId = novelRows[i].id;
            break;
          }
        }
      }
      if (nextNovelId == null && novelRows.length) nextNovelId = novelRows[0].id;
      return { chapter: nextChapter, novelId: nextNovelId };
    }, []);

    const boot = useCallback(async () => {
      try {
        // R80: a host reinstall can replace the WebView profile, which is where
        // localStorage (password verifier + layout prefs) and IndexedDB (books,
        // settings) live. The host keeps a copy of the small pieces under
        // DSH_HOME; pull them back before deciding anything about locking.
        if (NW.crypto && typeof NW.crypto.hydrate === 'function') await NW.crypto.hydrate();
        await hydratePrefs();
        // Whether the studio starts locked is decided by the key, not by the
        // persisted flag: the derived key only ever lives in memory, so any
        // reload/restart loses it. Trusting `nw.locked` here would boot the
        // editor with an empty buffer (ciphertext cannot be opened), and the
        // next autosave would overwrite the book with ''. So: a password plus
        // a cold key always means "locked".
        const hasPw = NW.crypto && NW.crypto.hasPassword ? await NW.crypto.hasPassword() : false;
        const isLocked = hasPw && !(NW.crypto.isUnlocked && NW.crypto.isUnlocked());
        if (isLocked) {
          if (NW.crypto.lock) NW.crypto.lock();
          // R94: the lock screen must wear the studio's theme, not the default
          // palette. `loadAll()` is skipped while locked because chapter bodies
          // are ciphertext, but the settings row is plaintext — read just that
          // so `themeSettings` below resolves to the writer's real choice.
          try {
            await NW.db.init();
            let stored = await NW.db.getSettings();
            // R80's host-copy adoption lives in loadAll(), which is skipped
            // while locked. Without it a wiped profile would still paint the
            // default theme on the lock screen, so mirror that one step here.
            const hasLocal = typeof NW.db.hasSettings === 'function' ? await NW.db.hasSettings() : true;
            if (!hasLocal && NW.io && NW.io.client && typeof NW.io.client.state === 'function') {
              const host = await NW.io.client.state();
              if (host && host.settings && typeof host.settings === 'object') {
                stored = Object.assign({}, host.settings);
                NW.db.saveSettings(stored).catch(() => {});
              }
            }
            const lockSettings = Object.assign({}, NW.db.DEFAULT_SETTINGS || {}, stored || {});
            migrateTheme(lockSettings);
            setSettings(lockSettings);
          } catch (err) {
            /* a missing settings row must never block the lock screen */
          }
          setLockHasPassword(true);
          setLocked(true);
          setReady(true);
          return;
        }
        const data = await loadAll();
        if (!data) return;
        const initial = pickInitial(data);
        setActiveNovelId(initial.novelId == null ? null : initial.novelId);
        setActiveChapterId(initial.chapter ? initial.chapter.id : null);
        setChapter(initial.chapter || null);
        // R22: land back on the screen the writer left (only if it still makes
        // sense — 写作 needs a chapter, so an empty library stays on 首页).
        if (lsGet(LS_VIEW) === 'write' && initial.chapter) setView('write');
        setSaveState('saved');
        setReady(true);
      } catch (err) {
        setBootError(errText(err, '初始化失败'));
        setReady(true);
      }
    }, [loadAll, pickInitial]);

    useEffect(() => {
      boot();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    /**
     * R16 ⑥: push the 标点 setting into NW.format before anything counts words.
     * wordCount() reads it as its default, so this one effect keeps the status
     * bar, the book totals and every recomputed chapter count in agreement.
     */
    useEffect(() => {
      if (NW.format && typeof NW.format.setCountPunctuation === 'function') {
        NW.format.setCountPunctuation(settings.countPunctuation !== false);
      }
    }, [settings.countPunctuation]);

    // Reflect active ids to localStorage — but never before boot() has restored
    // them, and never while locked. On the very first render both ids are null,
    // and an unguarded write erased `nw.activeChapter` before pickInitial() could
    // read it, so every reload/restart (and every unlock) jumped back to chapter 1.
    useEffect(() => {
      if (!ready || locked) return;
      lsSet(LS_NOVEL, activeNovelId == null ? null : activeNovelId);
    }, [activeNovelId, ready, locked]);
    useEffect(() => {
      if (!ready || locked) return;
      lsSet(LS_CHAPTER, activeChapterId == null ? null : activeChapterId);
    }, [activeChapterId, ready, locked]);
    /**
     * R22: per-book "last chapter" memory. `nw.activeChapter` only covers the
     * book that happens to be open, so switching to another book and back used
     * to lose your place. One small JSON map is enough.
     */
    useEffect(() => {
      if (!ready || locked) return;
      if (activeNovelId == null || activeChapterId == null) return;
      let map = {};
      try {
        map = JSON.parse(lsGet(LS_LAST_CHAPTER) || '{}') || {};
      } catch (err) {
        map = {};
      }
      if (map[String(activeNovelId)] === String(activeChapterId)) return;
      map[String(activeNovelId)] = String(activeChapterId);
      lsSet(LS_LAST_CHAPTER, JSON.stringify(map));
    }, [activeNovelId, activeChapterId, ready, locked]);
    useEffect(() => {
      // B40: 窄屏的目录是抽屉，宽度由 CSS 决定，分隔条根本不渲染。若这时还把
      // shelfWidth 写进 localStorage，之后回到宽屏就会「跳」到一个用户没拖过
      // 的宽度。窄屏不持久化。
      if (narrow) return;
      lsSet(LS_WIDTH, shelfWidth);
    }, [shelfWidth, narrow]);
    useEffect(() => {
      lsSet(LS_SHELF_OPEN, shelfOpen ? '1' : '0');
    }, [shelfOpen]);
    useEffect(() => {
      lsSet(LS_ADVICE_OPEN, adviceOpen ? '1' : '0');
      // R83: the column owns the right lane; a floating dock on top of it both
      // covers suggestions and steals the close click. Whatever opened the
      // column (dock row, shortcut, restored session), collapse the dock.
      if (adviceOpen) setDockOpen(false);
    }, [adviceOpen, setDockOpen]);
    /**
     * R85: an expanded dock is a popover — the next click that misses it puts
     * it away. Capture phase on purpose: the click that opens a dialog or
     * switches screens should close the menu *before* that screen arrives, so
     * the menu never floats over the thing the writer just asked for. A click
     * on one of the five rows is a hit and keeps its own handler in charge.
     */
    useEffect(() => {
      if (!dockOpen) return undefined;
      const onPointerDown = (event) => {
        const node = dockRef.current;
        if (node && event.target && node.contains(event.target)) return;
        setDockOpen(false);
      };
      const onKeyDown = (event) => {
        if (event.key === 'Escape' && !event.defaultPrevented) setDockOpen(false);
      };
      document.addEventListener('pointerdown', onPointerDown, true);
      document.addEventListener('keydown', onKeyDown, true);
      return () => {
        document.removeEventListener('pointerdown', onPointerDown, true);
        document.removeEventListener('keydown', onKeyDown, true);
      };
    }, [dockOpen]);
    useEffect(() => {
      /* null means auto — clear the key so a fresh session keeps measuring. */
      lsSet(LS_ADVICE_WIDTH, adviceWidth == null ? null : adviceWidth);
    }, [adviceWidth]);
    /**
     * R23: opening the advice column takes the 目录 down with it.
     *
     * The bench is a three-way split (shelf | paper | advice) and the paper is
     * what the comparison is about — a 272px tree plus a 336px column on a
     * ~1200px panel leaves the manuscript about 550px, at which point the
     * suggestion and the sentence it quotes are no longer side by side but one
     * above the other. The shelf is collapsed for as long as the column is
     * open, and put back afterwards only if the writer had it open to begin
     * with (closing the column must not resurrect a shelf they had hidden).
     */
    const shelfBeforeAdvice = useRef(null);
    useEffect(() => {
      if (adviceOpen) {
        if (shelfBeforeAdvice.current == null) shelfBeforeAdvice.current = shelfOpen;
        if (shelfOpen) setShelfOpen(false);
        return;
      }
      if (shelfBeforeAdvice.current === true) setShelfOpen(true);
      shelfBeforeAdvice.current = null;
      // `shelfOpen` is read once on the open edge on purpose: depending on it
      // would re-collapse the shelf the moment the writer reopens it by hand
      // while the column is up.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [adviceOpen]);
    /**
     * R73: the selection window is about one passage of one chapter. Switching
     * chapters (or leaving the writing screen) must not leave it open quoting
     * text that is no longer on the paper.
     */
    useEffect(() => {
      setSelAdvice(null);
    }, [chapter && chapter.id, view]);
    /**
     * R22: remember which screen you were on. Booting straight into 首页 every
     * time meant a writer who had been in the editor all afternoon reopened the
     * studio and had to click their chapter again. Only restored once the boot
     * has picked a chapter, so 写作 is never shown with an empty canvas.
     */
    useEffect(() => {
      if (!ready || locked) return;
      if (view === 'write' && !chapter) return;
      lsSet(LS_VIEW, view);
    }, [view, ready, locked, chapter]);

    /**
     * Home-screen data: the submission log and the journal count. Both are
     * host-side reads that may simply not exist on an older host half, so every
     * failure is swallowed — the welcome screen just shows empty states.
     */
    const refreshHomeFeed = useCallback(async () => {
      try {
        // R34: hand the host whatever the inbox last delivered so it can derive
        // 「等待回复」 from a real reply instead of guessing. The state is a
        // closure read, so this stays out of the dependency list — a new inbox
        // page does not need to rebuild refreshHomeFeed.
        const known = inboxRef.current && Array.isArray(inboxRef.current.messages) ? inboxRef.current.messages : [];
        const data = await NW.io.submit.record({ replies: known.length ? known : undefined });
        if (!aliveRef.current) return;
        setSubmissions(Array.isArray(data && data.records) ? data.records : []);
      } catch (err) {
        /* older host half: no submit.record */
      }
      try {
        const data = await NW.io.journals.list();
        if (!aliveRef.current) return;
        setJournalCount(Array.isArray(data && data.journals) ? data.journals.length : 0);
      } catch (err) {
        /* older host half: no journals.list */
      }
    }, []);

    /**
     * Read the newsgroup inbox. An IMAP round trip takes seconds, so this is
     * never awaited by the UI: the card renders `status` while it runs. The host
     * answers `configured:false` (not an error) when no mailbox is set up, which
     * keeps "还没配置" apart from "连不上".
     */
    const refreshInbox = useCallback(async () => {
      if (!(NW.io && NW.io.inbox && NW.io.inbox.list)) return;
      setInbox((prev) => Object.assign({}, prev, { status: 'loading' }));
      try {
        const data = await NW.io.inbox.list({ limit: 12 });
        if (!aliveRef.current) return;
        setInbox({
          status: 'ok',
          messages: Array.isArray(data && data.messages) ? data.messages : [],
          total: Number(data && data.total) || 0,
          unseen: Number(data && data.unseen) || 0,
          configured: !!(data && data.configured),
          enabled: !!(data && data.enabled),
          error: String((data && data.error) || ''),
          hint: String((data && data.hint) || ''),
          at: Date.now(),
        });
        // R34: the submission card derives 「等待回复」 from this very page, so a
        // fresh inbox means the log's statuses are now stale. `refreshHomeFeed`
        // reads `inboxRef`, which is assigned during render — one tick later.
        const page = Array.isArray(data && data.messages) ? data.messages : [];
        if (page.length) {
          try {
            const logged = await NW.io.submit.record({ replies: page });
            if (aliveRef.current && Array.isArray(logged && logged.records)) {
              setSubmissions(logged.records);
            }
          } catch (ignored) {
            /* older host half: no submit.record */
          }
        }
      } catch (err) {
        if (!aliveRef.current) return;
        setInbox((prev) =>
          Object.assign({}, prev, {
            status: 'error',
            // R62: err.message here is a fetch/IMAP failure — "Failed to fetch"
            // on a blocked host, "ECONNREFUSED" on a wrong port. Neither is a
            // sentence, and NW.errText's model-service wording ("连不上模型服务")
            // would point at the wrong thing. The mailbox gets its own words.
            error: inboxErrorText(err),
            hint: '',
            at: Date.now(),
          }),
        );
      }
    }, []);

    useEffect(() => {
      if (!ready || locked) return;
      refreshHomeFeed();
      refreshInbox();
    }, [ready, locked, refreshHomeFeed, refreshInbox]);

    /**
     * R16 ⑤: drop one mail from the mailbox, then re-read the box so the unread
     * badge and the row count come from the server instead of being guessed.
     */
    const deleteMail = useCallback(
      async (row) => {
        const uid = Number(row && row.uid) || 0;
        if (!uid) {
          pushToast('这封邮件没有编号，无法删除', 'error');
          return;
        }
        const ok = await NW.ui.confirm('删除这封邮件？删除后需要到你自己的邮箱里才能找回。', {
          title: '删除邮件',
          danger: true,
          okText: '删除',
        });
        if (!ok) return;
        try {
          const data = await NW.io.inbox.remove(uid);
          if (data && data.deleted === false) {
            pushToast(String(data.error || '删除这封邮件失败'), 'error');
            return;
          }
          if (data && data.hint) pushToast(String(data.hint), 'info');
          else pushToast('已删除这封邮件', 'ok');
        } catch (err) {
          pushToast(errText(err, '删除这封邮件失败'), 'error');
          return;
        }
        await refreshInbox();
      },
      [pushToast, refreshInbox],
    );

    // Library folder (host-side on-disk mirror). Best effort: an older host
    // half without lib/library.js answers `unknown-method`, which must not
    // surface as a startup error.
    const refreshLibrary = useCallback(async () => {
      try {
        const data = await NW.io.library.get();
        if (!aliveRef.current || !data) return;
        setLibrary({
          dir: String(data.dir || ''),
          mirror: data.mirror === true,
          encrypt: data.encrypt === true,
          lastMirrorAt: Number(data.lastMirrorAt) || 0,
          dirExists: data.dirExists !== false,
        });
      } catch (err) {
        /* host half may not support library.* — stay quiet */
      }
    }, []);

    useEffect(() => {
      if (!ready || locked) return;
      refreshLibrary();
    }, [ready, locked, refreshLibrary]);


    /**
     * Write the whole library into the chosen folder. The host writes
     * `<dir>/<book>.docx` (or `.docx.nwe` when encryption is on) plus a
     * `library.json[.nwe]` snapshot that now carries chapters and settings too,
     * so the folder alone can restore everything.
     *
     * `{ silent: true }` is the autosave path: no toast on success, and a
     * failure is reported at most once per session so a broken folder never
     * spams the user while they are typing.
     */
    /**
     * R34 ④: the browser's library, in the shape the sync engine merges.
     *
     * Why the browser pushes at all: IndexedDB is the only place the real text
     * lives, and the host cannot read it. `sync.push` hands the host a full copy
     * on every library change, which is what lets a phone that comes online later
     * pull a complete, current library without the desktop having been idle.
     *
     * The unit is a *book* — `{id,title,author,updatedAt,deleted,chapters}` — and
     * `deleted` is only ever true for a book still sitting in the trash: that is
     * the tombstone, and without it a book deleted on the phone would reappear on
     * the next pull because the desktop simply had a copy of it.
     */
    const syncLibrary = useCallback(async () => {
      try {
        // Refuse to push while a password exists but the studio is locked: the
        // rows would be `enc:v1:` ciphertext, and the phone cannot read them. The
        // push effect already skips this state; the guard keeps a future caller
        // from reintroducing the bug the decryption below exists to fix.
        //
        // `hasPassword()` is async (15-crypto.js): reading it without `await`
        // used to make this guard true for everyone, because a Promise is always
        // truthy and `isUnlocked()` is false on an install that never set a
        // password. The result was no `sync.push` at all — the phone only ever
        // received what the phone itself had pushed.
        const hasPw = NW.crypto && typeof NW.crypto.hasPassword === 'function'
          ? await NW.crypto.hasPassword()
          : false;
        if (hasPw && !NW.crypto.isUnlocked()) return null;
        const snapshot = await NW.db.dump();
        const grouped = new Map();
        for (const row of snapshot.chapters || []) {
          if (!row || row.novelId == null) continue;
          if (!grouped.has(row.novelId)) grouped.set(row.novelId, []);
          grouped.get(row.novelId).push(row);
        }
        const books = (snapshot.novels || []).map((novel) => {
          const rows = (grouped.get(novel.id) || [])
            .slice()
            .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0) || String(a.id).localeCompare(String(b.id)));
          return {
            id: String(novel.id),
            title: String(novel.title || ''),
            author: String(novel.author || ''),
            updatedAt: Number(novel.updatedAt) || Number(novel.createdAt) || 0,
            deleted: novel.deleted === true,
            chapters: rows.map((row) => ({
              id: String(row.id),
              title: String(row.title || ''),
              content: String(row.content || ''),
              order: Number(row.order) || 0,
              finalVersionId: String(row.finalVersionId || ''),
            })),
          };
        });
        // A book deleted here has to leave a tombstone, or a phone that was
        // offline during the deletion still holds a copy and hands it straight
        // back on its next push. The trash store already records every deleted
        // book (kind 'novel' plus the whole payload), so the tombstone is
        // derived from it rather than kept in a second bookkeeping store that
        // could drift out of step with the trash screen.
        const live = new Set(books.map((book) => book.id));
        for (const item of snapshot.trash || []) {
          if (!item || item.kind !== 'novel') continue;
          const gone = item.payload && item.payload.novel;
          if (!gone || gone.id == null) continue;
          const id = String(gone.id);
          if (live.has(id)) continue;
          books.push({
            id,
            title: String(gone.title || ''),
            author: String(gone.author || ''),
            // The deletion timestamp, not the book's: that is the moment the
            // merge has to compare against a peer's copy of the same book.
            updatedAt: Number(item.deletedAt) || 0,
            deleted: true,
            chapters: [],
          });
        }
        // R36: with 正文加密 on, IndexedDB stores `enc:v1:` bodies. Pushing them
        // raw is what made the phone show ciphertext: it holds no key and the
        // host only relays. This is the one place that can decrypt, so it does —
        // but only when the studio is unlocked, which `encryptionOn()` implies.
        // A body that fails to decrypt is left sealed rather than blanked:
        // showing a garbled chapter beats silently deleting it everywhere.
        const decryptBodies = await NW.crypto.encryptionOn();
        if (decryptBodies) {
          for (const book of books) {
            for (const chapter of book.chapters) {
              if (!chapter.content || !NW.crypto.isEncrypted(chapter.content)) continue;
              try {
                chapter.content = await NW.crypto.decryptText(chapter.content);
              } catch (err) {
                /* keep the ciphertext */
              }
            }
          }
        }
        // R294: only deliberate finals ("完稿") travel with the library. Automatic
        // snapshots stay on the desktop and never reach the phone or the mirror.
        // Only listing/reading fields are sent; encrypted final bodies are
        // decrypted here when possible (same lock guard as chapters).
        const versions = [];
        for (const row of snapshot.versions || []) {
          if (!row || row.kind !== 'final' || row.id == null || row.chapterId == null) continue;
          let content = String(row.content == null ? '' : row.content);
          if (decryptBodies && content && NW.crypto.isEncrypted(content)) {
            try {
              content = await NW.crypto.decryptText(content);
            } catch (err) {
              /* keep the ciphertext */
            }
          }
          const version = {
            id: String(row.id),
            chapterId: String(row.chapterId),
            kind: 'final',
            content,
            words: Number.isFinite(Number(row.words)) ? Math.max(0, Math.floor(Number(row.words))) : 0,
            createdAt: Number(row.createdAt) || 0,
          };
          if (row.label != null && String(row.label).trim()) version.label = String(row.label).trim().slice(0, 80);
          if (row.note != null && String(row.note).trim()) version.note = String(row.note).trim().slice(0, 400);
          versions.push(version);
        }
        // R295: 手机也能产出完稿并在手机上定付印稿。桌面删除的 final 由
        // tombstones 通知宿主机；成功送达后本地墓碑即可清掉（权威墓碑留在
        // 镜像里，供下一次 pull 和手机端过滤）。
        const deletedVersionIds = typeof NW.db.listVersionTombstones === 'function'
          ? NW.db.listVersionTombstones()
          : [];
        const data = await NW.io.sync.push({ books, versions, deletedVersionIds });
        if (deletedVersionIds.length && typeof NW.db.clearVersionTombstones === 'function') {
          NW.db.clearVersionTombstones(deletedVersionIds);
        }
        if (!aliveRef.current) return data;
        setLanSync((prev) =>
          Object.assign({}, prev, {
            books: Number(data && data.books) || books.length,
            lastPushAt: Date.now(),
            stats: (data && data.stats) || prev.stats,
          })
        );
        return data;
      } catch (err) {
        // Sync is a background convenience: a failure must never surface as a
        // toast on every keystroke. The pairing dialog reports it on demand.
        return null;
      }
    }, [pushToast]);

    const mirrorLibrary = useCallback(async (options) => {
      const silent = !!(options && options.silent === true);
      // `override` lets the caller pass the settings it just persisted: the
      // state update that follows is asynchronous, so the closure still holds
      // the previous folder on the very first save after picking one.
      const cfg = (options && options.override) || library;
      if (!cfg.dir || cfg.mirror !== true) return null;
      try {
        const snapshot = await NW.db.dump();
        // R34: read the submission log from the host, not from React state — a
        // status changed in 投稿管理 may still be in flight when an autosave
        // fires, and the snapshot has to hold whatever is authoritative.
        let log = [];
        try {
          const logged = await NW.io.submit.record();
          log = Array.isArray(logged && logged.records) ? logged.records : [];
        } catch (err) {
          log = [];
        }
        const grouped = new Map();
        for (const row of snapshot.chapters || []) {
          if (!row || row.novelId == null) continue;
          if (!grouped.has(row.novelId)) grouped.set(row.novelId, []);
          grouped.get(row.novelId).push(row);
        }
        const payload = (snapshot.novels || []).map((novel, index) => {
          const rows = (grouped.get(novel.id) || [])
            .slice()
            .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0) || String(a.id).localeCompare(String(b.id)));
          return {
            // R78: the id is what makes an incremental save possible — the host
            // matches these against the books it must rewrite.
            id: novel.id != null ? String(novel.id) : '',
            title: novel.title || '未命名小说 ' + (index + 1),
            author: novel.author || '',
            chapters: rows.map((row, position) => ({
              title: row.title || '章节 ' + (position + 1),
              content: String(row.content || ''),
            })),
          };
        });
        const data = await NW.io.library.mirror({
          novels: payload,
          chapters: snapshot.chapters || [],
          settings: snapshot.settings || {},
          // R34: 投稿记录 travel with the book too. Statuses live on the host in
          // submissions.json, so they are read fresh here rather than trusted
          // from React state (a status changed in 投稿管理 may not have landed in
          // `submissions` yet).
          submissions: log,
          // R79: 标注 / 设定集 / 已接收建议 have to ride in the snapshot too. They
          // are small (a few rows per chapter), and without them "restore from
          // this folder" either dropped them (before R79 the restore cleared every
          // store) or could not bring them to a new machine. Version history and
          // the trash stay out on purpose: both can hold whole manuscripts, and a
          // snapshot is rewritten on every autosave. `replaceAll` now preserves
          // any store the snapshot does not mention, so leaving them out is safe.
          marks: snapshot.marks || [],
          lore: snapshot.lore || [],
          revisions: snapshot.revisions || [],
          // R241: 书籍大纲同理论证——它不属于任何一本书，漏了就是「目录里的备份
          // 没有大纲」，换机器恢复时大纲整棵消失。
          outlines: snapshot.outlines || [],
          encrypt: cfg.encrypt === true || settings.libraryEncrypt === true,
          // R78: undefined = 「整库重写」(first save of the session, encryption
          // toggled, or an old caller); an array = only these books changed.
          ...(Array.isArray(options && options.changed) ? { changed: options.changed } : {}),
        });
        if (!aliveRef.current) return data;
        setLibrary((prev) =>
          Object.assign({}, prev, {
            lastMirrorAt: Number(data && data.lastMirrorAt) || Date.now(),
            dirExists: true,
          })
        );
        mirrorFailedRef.current = false;
        if (!silent) {
          pushToast('已保存 ' + ((data && data.count) || 0) + ' 部小说到本地目录', 'ok');
        }
        return data;
      } catch (err) {
        if (silent) {
          if (!mirrorFailedRef.current) {
            mirrorFailedRef.current = true;
            pushToast(errText(err, '自动保存到本地目录失败'), 'error');
          }
          return null;
        }
        pushToast(errText(err, '保存到本地目录失败'), 'error');
        return null;
      }
    }, [pushToast, settings.libraryEncrypt, library.encrypt, library.dir, library.mirror]);

    /**
     * Autosave: every change to the library data (or the editor's live content)
     * re-writes the folder after a short idle window, so the on-disk file is
     * never more than a couple of seconds behind. Overwrites in place — there is
     * no growing list of dated backups.
     */
    const autosaveSignature = useMemo(() => {
      if (!library.dir || library.mirror !== true) return '';
      const novelPart = novels.map((row) => [row && row.id, row && row.updatedAt].join(':')).join(',');
      const chapterPart = chapters
        .map((row) => [row && row.id, row && row.updatedAt, row && row.wordCount].join(':'))
        .join(',');
      // R81/R220: the submission log rides in the same snapshot (R78/R79), and the
      // signature has to include it or a status-only change never rings the bell
      // and the folder keeps an older copy.
      const submissionPart = submissions
        .map((row) => [row && row.id, row && (row.status || row.updatedAt || row.at)].join(':'))
        .join(',');
      return (
        novelPart + '|' + chapterPart + '|' + submissionPart
        + '|' + String(settings.libraryEncrypt === true)
        // R241: 大纲 / 人物日志（以及任何一次写库）都要能响钟，否则只改它们时
        // 目录里永远是旧的那份。
        + '|' + String(dbTick)
      );
    }, [novels, chapters, submissions, settings.libraryEncrypt, library.dir, library.mirror, dbTick]);

    useEffect(() => {
      if (!ready || locked || !autosaveSignature) return undefined;
      const timer = window.setTimeout(() => {
        // R78: which books actually changed since the last successful mirror.
        const next = new Map();
        for (const row of novels) {
          if (row && row.id != null) next.set(String(row.id), 'n' + String(row.updatedAt || ''));
        }
        for (const row of chapters) {
          if (!row || row.novelId == null) continue;
          const key = String(row.novelId);
          next.set(
            key,
            (next.get(key) || '') + '|' + String(row.id) + ':' + String(row.updatedAt || '') + ':' + String(row.wordCount || 0),
          );
        }
        const seen = mirrorSeenRef.current;
        const encryptNow = settings.libraryEncrypt === true;
        const encryptChanged = mirrorEncryptRef.current !== encryptNow;
        // R81: the submission log is part of the snapshot but not of any book, so
        // it needs its own signal. When only it moves, `changed` is an empty array
        // and the host rewrites the snapshot without touching a docx.
        const submissionSig = submissions
          .map((row) => [row && row.id, row && (row.status || row.updatedAt || row.at)].join(':'))
          .join(',');
        const metaRef = mirrorMetaRef.current;
        // R241: 大纲 / 人物日志的写盘计数同理——它们变了就重写快照（`changed` 为
        // 空数组时宿主只重写快照，不碰任何 .docx）。
        const metaTick = NW.db && typeof NW.db.folderMetaRevision === 'function'
          ? NW.db.folderMetaRevision()
          : 0;
        const metaChanged = metaRef.submission !== submissionSig || metaRef.metaTick !== metaTick;
        let changed = null;
        if (seen.size > 0 && !encryptChanged) {
          // R82: do not fall back to "rewrite every book" when the count changes.
          // An added book is simply in `changed`; a deleted one is handled by the
          // host's stale-name pass (it compares the previous snapshot with this
          // one on every call), which only needs a mirror call with an empty list.
          const bookCountChanged = next.size !== seen.size;
          changed = [];
          for (const [id, sig] of next) {
            if (seen.get(id) !== sig) changed.push(id);
          }
          // Nothing about any book, note or submission moved and no book appeared
          // or disappeared: the folder already holds exactly this library.
          if (changed.length === 0 && !metaChanged && !bookCountChanged) return;
        }
        const run = mirrorLibrary({ silent: true, changed: changed });
        if (run && typeof run.then === 'function') {
          run.then((ok) => {
            // Only a successful write may advance the baseline; a failed one
            // must leave every book "changed" so the next tick retries it.
            if (!ok) return;
            mirrorSeenRef.current = next;
            mirrorEncryptRef.current = encryptNow;
            mirrorMetaRef.current = { submission: submissionSig, metaTick: metaTick };
          });
        }
      }, 1200);
      return () => window.clearTimeout(timer);
    }, [ready, locked, autosaveSignature, mirrorLibrary, novels, chapters, submissions, settings.libraryEncrypt]);

    /**
     * R34 ④: hand the library to the host's sync mirror.
     *
     * Separate from `autosaveSignature` on purpose — the mirror is only active
     * when a folder has been chosen, while LAN sync should work for anyone who
     * paired a phone. It is debounced a little longer than the folder save
     * because the payload is the whole library and a phone pull is the only
     * consumer, so a 2s lag is invisible.
     */
    // R293/R294: finals live outside `novels`/`chapters` (saving, deleting or
    // labelling a final does not always touch the book row), so fold the DB
    // notification counter in as well. Otherwise the phone's 完稿 list could
    // stay stale until the next chapter edit.
    const syncSignature = useMemo(() => {
      const novelPart = novels.map((row) => [row && row.id, row && row.updatedAt].join(':')).join(',');
      const chapterPart = chapters
        .map((row) => [row && row.id, row && row.updatedAt, row && row.wordCount].join(':'))
        .join(',');
      return novelPart + '|' + chapterPart + '|db' + dbTick;
    }, [novels, chapters, dbTick]);

    useEffect(() => {
      if (!ready || locked || !syncSignature) return undefined;
      const timer = window.setTimeout(() => {
        syncLibrary();
      }, 2000);
      return () => window.clearTimeout(timer);
    }, [ready, locked, syncSignature, syncLibrary]);

    /**
     * Poll for the phone's side.
     *
     * Lives next to `pullSync` at the bottom of the CRUD block, because the
     * dependency array is evaluated during render — naming `pullSync` up here
     * would read a `const` before it is initialised and take the whole panel down
     * with a ReferenceError.
     */
    // Host capabilities (drives which export formats the UI offers). Best effort:
    // when the host half is missing the defaults above keep every format listed and
    // the export itself surfaces the real error.
    useEffect(() => {
      if (!ready || locked) return;
      let alive = true;
      Promise.resolve()
        .then(() => NW.io.ping())
        .then((data) => {
          if (!alive || !data || !data.capabilities) return;
          setCaps((prev) => Object.assign({}, prev, data.capabilities));
        })
        .catch(() => {});
      return () => {
        alive = false;
      };
    }, [ready, locked]);

    // Which LAN addresses the phone can call. Read once per mount and after a
    // pairing code is generated; the listener itself is started host-side, so a
    // failure here just means the settings page shows "未启动".
    useEffect(() => {
      if (!ready || locked) return undefined;
      let alive = true;
      Promise.resolve()
        .then(() => NW.io.pair.info())
        .then((data) => {
          if (!alive || !data) return;
          // R38: keep the peers themselves, not just their count. The settings
          // page now shows "最近一次同步" for the phone, and only the host knows
          // when a phone last merged — this is the field that was always 0.
          setLanSync((prev) =>
            Object.assign({}, prev, {
              peers: Array.isArray(data.peers) ? data.peers.length : prev.peers,
              lastSyncAt: Array.isArray(data.peers) && data.peers.length ? data.peers.reduce((at, row) => Math.max(at, Number(row && row.lastSyncAt) || 0), 0) || prev.lastSyncAt : prev.lastSyncAt,
              lan: { running: data.running === true, port: Number(data.port) || 0, addresses: Array.isArray(data.addresses) ? data.addresses : [] },
            })
          );
        })
        .catch(() => {});
      return () => {
        alive = false;
      };
    }, [ready, locked]);

    const patchChapterInList = useCallback((id, patch) => {
      setChapters((list) => {
        let hit = false;
        const next = list.map((row) => {
          if (!row || String(row.id) !== String(id)) return row;
          hit = true;
          const extra = typeof patch === 'function' ? patch(row) : patch;
          return extra ? Object.assign({}, row, extra) : row;
        });
        return hit ? next : list;
      });
    }, []);

    // ---- R77: 按天的字数账 ----------------------------------------------------
    // A local-date key. `toISOString()` would flip days at 08:00 Beijing time.
    const dayKeyOf = (ms) => {
      const d = new Date(ms);
      const pad = (n) => String(n).padStart(2, '0');
      return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    };

    /** R208: 时:分 — 「已恢复 21:03 的草稿」 needs the clock, not the date. */
    const clockOf = (ms) => {
      const d = new Date(Number(ms) || Date.now());
      const pad = (n) => String(n).padStart(2, '0');
      return pad(d.getHours()) + ':' + pad(d.getMinutes());
    };

    /** Write the ledger at most every couple of seconds — a save is every 1.2s. */
    const persistDailyStats = () => {
      // R96: write on every bump instead of waiting out a 2s debounce. Autosave
      // fires every 1.2s, and each save used to reset the timer, so a long
      // typing run could end without the ledger ever reaching IndexedDB — the
      // home screen then had no record for today and fell back to its estimate.
      // `saveSettings` is serialised in 10-db.js, so back-to-back writes are safe.
      if (dailyTimerRef.current) {
        clearTimeout(dailyTimerRef.current);
        dailyTimerRef.current = 0;
      }
      NW.db.saveSettings({ dailyStats: dailyStatsRef.current }).catch(() => {});
    };

    const bumpDailyWords = (delta) => {
      const value = Math.round(Number(delta) || 0);
      if (!value) return;
      const key = dayKeyOf(Date.now());
      const next = Object.assign({}, dailyStatsRef.current);
      next[key] = (Number(next[key]) || 0) + value;
      dailyStatsRef.current = next;
      setDailyStats(next);
      persistDailyStats();
    };

    const saveChapter = useCallback(
      async (content, chapterId) => {
        const current = chapterRef.current;
        // The text comes from an Editor that may already have been unmounted (its
        // flush runs while the next chapter is being opened), so the owning chapter
        // must travel with the call instead of being read from the current state.
        const targetId = chapterId != null ? chapterId : current && current.id;
        if (targetId == null) return;
        const text = content == null ? '' : String(content);
        // G5：先发本次保存的序号。后面所有「保存完成」的采纳（清错误、刷新
        // 最后保存时间/字数、patchChapterInList、setChapter）都先验这张票；
        // 较旧的保存在较新的保存发起之后才回来时，不能拿旧文本盖掉新状态。
        const seqKey = String(targetId);
        const seq = (saveSeqRef.current[seqKey] || 0) + 1;
        saveSeqRef.current[seqKey] = seq;
        const isLatestSave = () => saveSeqRef.current[seqKey] === seq;
        const known =
          current && String(current.id) === String(targetId)
            ? current
            : (chaptersRef.current || []).find(
                (row) => row && String(row.id) === String(targetId),
              ) || null;
        // R112: merely opening or switching a chapter flushes the editor even when
        // nothing changed. Writing that back would refresh updatedAt, so the shelf
        // would claim the chapter was edited. Skip the no-op write entirely.
        if (
          known &&
          !known.locked &&
          text === String(known.content == null ? '' : known.content)
        ) {
          if (saveErrorRef.current && String(saveErrorRef.current.id) === String(targetId)) {
            saveErrorRef.current = null;
          }
          if (aliveRef.current) setSaveState(dirtyDuringSaveRef.current ? 'dirty' : 'saved');
          return;
        }
        setSaveState('saving');
        // Anything the editor reports from now on happened after this snapshot.
        dirtyDuringSaveRef.current = false;
        try {
          await NW.db.saveChapterContent(targetId, text);
          // G5：过期完成直接丢弃——不 setChapter、不 patchChapterInList、
          // 不刷新 savedAt/saveState，也不动 saveErrorRef。
          if (!isLatestSave()) return;
          if (saveErrorRef.current && String(saveErrorRef.current.id) === String(targetId)) {
            saveErrorRef.current = null;
          }
          if (!aliveRef.current) return;
          const words = NW.format.wordCount(text, {
            includePunctuation: settings.countPunctuation !== false,
          });
          // R77/R95: 今日字数 = this save's word delta. The baseline is seeded when
          // the chapter opens (the effect above), so words typed before the first
          // autosave still count, while merely opening a book never does. Swings
          // above 30k are restores or imports, not typing — counting them would
          // fake a heroic day.
          const prevWords = dailyWordsRef.current[String(targetId)];
          if (typeof prevWords === 'number') {
            const delta = words - prevWords;
            if (Math.abs(delta) <= 30000) bumpDailyWords(delta);
          }
          dailyWordsRef.current[String(targetId)] = words;
          setSaveState(dirtyDuringSaveRef.current ? 'dirty' : 'saved');
          const savedAt = Date.now();
          setSavedAt(savedAt);
          // R109: 目录里当前章要立刻显示新的「最后编辑」和首次正文时间。
          // firstEditAt 只在第一次真正保存正文时写，之后不再覆盖。
          patchChapterInList(targetId, (row) =>
            Object.assign(
              { content: text, wordCount: words, updatedAt: savedAt },
              row.firstEditAt ? null : { firstEditAt: savedAt },
            ),
          );
          // The write above is awaited, so the user may have switched chapters in the
          // meantime. Merge only if that chapter is still the one on screen, otherwise
          // the old chapter's text would be injected into the newly opened chapter.
          setChapter((prev) =>
            prev && String(prev.id) === String(targetId)
              ? Object.assign({}, prev, {
                  content: text,
                  wordCount: words,
                  updatedAt: savedAt,
                  firstEditAt: prev.firstEditAt || savedAt,
                })
              : prev,
          );
          const novelId = current && String(current.id) === String(targetId) ? current.novelId : null;
          if (novelId != null) {
            setNovels((list) =>
              list.map((n) => (n && String(n.id) === String(novelId) ? Object.assign({}, n, { updatedAt: Date.now() }) : n)),
            );
          }
        } catch (err) {
          // G5：过期失败的完成同样不能覆盖更新的保存状态（错误标记、状态栏、
          // toast 都只属于最新那次）；但仍把失败回给调用方，让 Editor 的保存
          // 队列知道这一趟没写成。
          if (!isLatestSave()) throw err;
          saveErrorRef.current = { id: targetId, err: err };
          if (aliveRef.current) {
            setSaveState('error');
            const message = err && err.message ? String(err.message) : '';
            // R105: name the actionable cause instead of a generic failure.
            // A full quota never clears on retry, so tell the writer what to do.
            if (/quota|storage|空间/i.test(message)) {
              pushToast('存储空间不足，正文没有写进去。请先导出备份，再清理旧版本快照。', 'error');
            } else {
              pushToast(errText(err, '保存失败'), 'error');
            }
          }
          // R99: the editor keys its "clean" state and the localStorage draft
          // off this promise. Swallowing the error here told it the write had
          // landed, so the draft was dropped and the last keystrokes vanished.
          throw err;
        }
      },
      [patchChapterInList, pushToast, settings.countPunctuation],
    );

    const flushEditor = useCallback(async () => {
      const api = editorRef.current;
      // R102: an unmounted editor's flush is a promise we can no longer call
      // into, so remember the last save and wait for it too. Without this a
      // fast 首页 → 继续写 reopened the chapter before the unmount write landed
      // and the final sentence was missing until something forced a repaint.
      const pending = pendingSaveRef.current;
      // R247: api.flush() now resolves to true/false (G6). A bare `false` must
      // count as a failed write even when saveErrorRef was never set.
      let ok = true;
      try {
        if (api && typeof api.flush === 'function') {
          const flushed = await api.flush();
          if (flushed === false) ok = false;
        }
      } catch (err) {
        ok = false;
      }
      if (pending) {
        try {
          await pending;
        } catch (err) {
          /* same: the editor owns the dirty state and the toast */
        }
      }
      // R227: a failed write must be visible to the callers that are about to
      // replace the buffer (chapter switch / new chapter / delete).
      const failed = saveErrorRef.current;
      const active = chapterRef.current;
      if (!failed || !active) return ok;
      return ok && String(failed.id) !== String(active.id);
    }, []);

    // R184: apply a committed draft from the native document strip. The window
    // may have been opened for a different chapter; never overwrite the current
    // editor with the wrong book's text. If the chapter is no longer on screen,
    // save the draft back to its original row and let the shelf refresh.
    const applyMoyuDraft = useCallback(
      async (state, opts) => {
        if (!state || state.chapterId == null) return;
        const live = !!(opts && opts.live);
        const targetId = state.chapterId;
        const text = String(state.text == null ? '' : state.text);
        const current = chapterRef.current;
        const editor = editorRef.current;
        if (current && String(current.id) === String(targetId)) {
          const shown =
            editor && typeof editor.getContent === 'function'
              ? String(editor.getContent())
              : String(current.content == null ? '' : current.content);
          if (text !== shown && editor) {
            // R222: a live mirror updates the buffer quietly (caret kept, no
            // re-centre); the final write on close takes the loud path because
            // it is the one that must also survive the editor unmounting.
            if (live && typeof editor.setContentLive === 'function') editor.setContentLive(text);
            else if (typeof editor.setContent === 'function') editor.setContent(text);
          }
          await saveChapter(text, targetId);
          return;
        }
        // The strip outlived the chapter it was opened for. Mirroring into the
        // chapter that happens to be on screen would corrupt it, so a live pass
        // simply waits; the closing pass writes the draft back to its own row.
        if (live) return;
        await saveChapter(text, targetId);
        pushToast('摸鱼窗口的草稿已写回原章节', 'ok');
      },
      [saveChapter, pushToast],
    );

    const pollMoyu = useCallback(async () => {
      if (!moyuRef.current.armed) return;
      if (moyuPollingRef.current) return;
      moyuPollingRef.current = true;
      try {
        let state;
        try {
          state = await NW.io.moyu.poll(moyuRef.current.revision);
        } catch (err) {
          return;
        }
        if (!state || state.session === false) return;
        const revision = Number(state.revision) || 0;
        if (revision <= moyuRef.current.revision) return;
        const closed = !!state.closed;
        // R236: apply first, then remember the revision. If the write throws,
        // the next tick retries the same text instead of skipping it for ever.
        await applyMoyuDraft(state, { live: !closed });
        moyuRef.current.revision = revision;
        if (closed) {
          moyuRef.current.armed = false;
          // R236: only clear the host's copy after the manuscript accepted it.
          try {
            await NW.io.moyu.ack(revision);
          } catch (err) {
            /* the pending file stays for the next page load */
          }
        }
      } finally {
        moyuPollingRef.current = false;
      }
    }, [applyMoyuDraft]);

    // R236: the strip can outlive the page that opened it (reload, DSH restart,
    // a hidden window whose timers were throttled). The host keeps the last
    // committed draft until acked; recover it once on start instead of letting
    // the writer believe those paragraphs were saved.
    React.useEffect(() => {
      if (moyuRecoveredRef.current) return undefined;
      moyuRecoveredRef.current = true;
      let alive = true;
      (async () => {
        let state;
        try {
          state = await NW.io.moyu.poll(0);
        } catch (err) {
          return;
        }
        if (!alive || !state) return;
        const hasText = state.text != null && String(state.text).length > 0;
        if (!hasText || state.chapterId == null) return;
        if (state.session !== false && !state.closed) {
          // The strip is still open (page reloaded underneath it): adopt it.
          moyuRef.current = {
            armed: true,
            revision: Number(state.revision) || 0,
            chapterId: state.chapterId,
            novelId: state.novelId,
          };
          try {
            await applyMoyuDraft(state, { live: true });
          } catch (err) {
            /* a later tick retries */
          }
          return;
        }
        // A stale pending draft can be older than a save made after the strip
        // closed; never clobber a chapter that has moved on.
        const row = (chaptersRef.current || []).find(
          (item) => item && String(item.id) === String(state.chapterId),
        );
        if (row && row.updatedAt && state.at && Number(row.updatedAt) > Number(state.at) + 2000) {
          try {
            await NW.io.moyu.ack(state.revision);
          } catch (err) {
            /* retry next start */
          }
          return;
        }
        try {
          await applyMoyuDraft(state, { live: false });
          await NW.io.moyu.ack(state.revision);
        } catch (err) {
          /* keep the pending draft; the next start retries */
        }
      })();
      return () => {
        alive = false;
      };
    }, [applyMoyuDraft]);

    // R187: the native strip needs an Electron main process, and the packaged
    // DSH host runs as a Node-mode child, so `require('electron')` is not the
    // window API there either. Document Picture-in-Picture gives the same
    // always-on-top strip in Chromium; closing it writes the draft back through
    // the normal save path.
    const openMoyuPip = useCallback(
      async ({ text, caret, chapterId, title, fontFamily, fontSize }) => {
        const pip = typeof window === 'undefined' ? null : window.documentPictureInPicture;
        if (!pip || typeof pip.requestWindow !== 'function') return false;
        // R231: the strip must speak in the manuscript's own typeface. The writer
        // sets fontFamily / fontSize / lineHeight on the writing page; the three
        // strip surfaces (PiP, Electron page, PowerShell WPF) all take these.
        const cssFamily = String(fontFamily || '"Noto Serif SC","Songti SC",serif').replace(/[;{}]/g, '');
        const cssSize = Math.max(11, Math.min(42, Number(fontSize) || 20));
        // R232: two lines at the page's 1.9 leading, plus the textarea's 14+14
        // padding. The old fixed 188px showed five lines at 11px and clipped at 42.
        const pipHeight = Math.ceil(cssSize * 1.9 * 2 + 28);
        let win;
        try {
          win = await pip.requestWindow({ width: 900, height: pipHeight });
        } catch (err) {
          return false;
        }
        const doc = win.document;
        doc.title = title || '摸鱼';
        doc.body.textContent = '';
        const style = doc.createElement('style');
        style.textContent = [
          'html,body{margin:0;height:100%;overflow:hidden;background:#17171a;color:#e6e2da}',
          'body{font-family:' + cssFamily + '}',
          'textarea{box-sizing:border-box;width:100%;height:100%;padding:14px 22px;border:0;outline:0;resize:none;background:transparent;color:inherit;font:inherit;font-size:' + cssSize + 'px;line-height:1.9;scrollbar-width:none}',
          'textarea::-webkit-scrollbar{width:0;height:0}',
        ].join('');
        const area = doc.createElement('textarea');
        area.value = text;
        area.spellcheck = false;
        area.setAttribute('aria-label', title || '摸鱼');
        doc.body.append(style, area);
        /**
         * R223: continue where the writer was, not at the top of the chapter.
         * The strip is only two lines tall, so with a long chapter the
         * inherited caret is usually many screens down. Focusing the textarea
         * does make Chromium reveal the caret, but only after the box has already
         * scrolled somewhere; measuring the caret line first and scrolling there
         * ourselves is what makes the opening frame land on the right sentence.
         * (The same measurement lives in `lib/moyu.html` and `lib/moyu.ps1` for the
         * other two render surfaces — keep all three in step.)
         */
        const caretTopOf = (at) => {
          const view = doc.defaultView;
          if (!view) return null;
          const cs = view.getComputedStyle(area);
          const mirror = doc.createElement('div');
          mirror.style.cssText = [
            'position:absolute', 'left:0', 'top:0', 'visibility:hidden',
            'pointer-events:none', 'margin:0', 'border:0', 'padding:0',
            'white-space:pre-wrap', 'word-break:break-word', 'overflow:hidden',
          ].join(';');
          mirror.style.width = Math.max(
            0,
            area.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0),
          ) + 'px';
          mirror.style.fontFamily = cs.fontFamily;
          mirror.style.fontSize = cs.fontSize;
          mirror.style.fontWeight = cs.fontWeight;
          mirror.style.lineHeight = cs.lineHeight;
          mirror.style.letterSpacing = cs.letterSpacing;
          mirror.textContent = area.value.slice(0, at);
          const pen = doc.createElement('span');
          pen.textContent = '\u200b';
          mirror.append(pen);
          doc.body.append(mirror);
          const top = pen.offsetTop;
          mirror.remove();
          return Number.isFinite(top) ? top : null;
        };
        const placeCaret = () => {
          const len = area.value.length;
          // R230b: trailing newlines are paragraph separators, not a line the
          // writer wants the caret on. Treat the last visible character as "end".
          const lastText = area.value.replace(/\s+$/, '').length;
          const at = Math.max(0, Math.min(len, Math.round(typeof caret === 'number' ? caret : len)));
          try {
            area.setSelectionRange(at, at);
          } catch (err) {
            /* the box refused the range; the caret stays at the start */
          }
          try {
            area.focus();
          } catch (err) {
            /* ignore */
          }
          // R230: the app seeds the end of the chapter, so show the last line at
          // the bottom edge instead of centering it (which left blank paper below).
          if (at >= lastText) {
            area.scrollTop = area.scrollHeight;
          } else {
            const top = caretTopOf(at);
            if (top != null) area.scrollTop = Math.max(0, top - area.clientHeight / 2);
          }
        };
        doc.addEventListener('keydown', (event) => {
          // R233: Tab indents. Without this the browser moves focus out of the
          // only text box and the strip stops accepting typing.
          if (event.key === 'Tab' && !event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey) {
            event.preventDefault();
            const start = area.selectionStart;
            area.setRangeText('\u3000\u3000', start, area.selectionEnd, 'end');
            area.dispatchEvent(new win.Event('input', { bubbles: true }));
            return;
          }
          if (event.key === 'Escape') win.close();
        });
        let committed = false;
        // R222: mirror the strip into the manuscript while it is being typed,
        // not only at pagehide. Esc/pagehide still sends the final text (a
        // debounce can be pending when the window closes), and because the
        // mirror is debounced a burst of keys is one write, not one per key.
        let mirrorTimer = 0;
        const flushDraft = (live) => {
          const next = area.value;
          if (next === text) return;
          applyMoyuDraft({ chapterId, text: next }, { live }).catch(() => {});
        };
        area.addEventListener('input', () => {
          if (mirrorTimer) win.clearTimeout(mirrorTimer);
          mirrorTimer = win.setTimeout(() => {
            mirrorTimer = 0;
            flushDraft(true);
          }, 260);
        });
        win.addEventListener('pagehide', () => {
          if (committed) return;
          committed = true;
          if (mirrorTimer) win.clearTimeout(mirrorTimer);
          mirrorTimer = 0;
          if (pipRef.current === win) pipRef.current = null;
          flushDraft(false);
        });
        pipRef.current = win;
        placeCaret();
        return true;
      },
      [applyMoyuDraft],
    );

    const openMoyu = useCallback(async () => {
      const current = chapterRef.current;
      if (!current) {
        pushToast('先打开一章，再开始摸鱼', 'warn');
        return;
      }
      if (moyuRef.current.armed && String(moyuRef.current.chapterId) === String(current.id)) {
        pushToast('摸鱼窗口已经开着', 'warn');
        return;
      }
      if (pipRef.current) {
        pushToast('摸鱼窗口已经开着', 'warn');
        return;
      }
      if (moyuRef.current.armed) {
        // The writer switched chapters while the strip was open. Commit the
        // old draft to its own chapter first, then open the new one.
        try {
          await NW.io.moyu.close();
          await pollMoyu();
        } catch (err) {
          moyuRef.current.armed = false;
        }
      }
      await flushEditor();
      // R231b: the strip may be spawned by a host process that predates the font
      // payload. Its PowerShell side then reads the host-side settings copy, so
      // flush the mirror now instead of waiting for the 1.5s debounce — otherwise
      // opening the strip right after changing the font reads the previous value.
      try {
        if (NW.io && NW.io.client && typeof NW.io.client.saveSettings === 'function') {
          await NW.io.client.saveSettings(await NW.db.getSettings());
        }
      } catch (err) {
        /* best effort: the strip falls back to its own defaults */
      }
      // R231: carry the writing page's typeface and size into the strip, so the
      // window that is supposed to feel like "the same page" does not switch to
      // 仿宋. Line spacing stays the strip's compact 1.9 — the bar is only a few
      // lines tall, and the editor's 2.8 leading would leave ~1.5 lines visible.
      const font = {
        fontFamily: String(settings.fontFamily == null ? '' : settings.fontFamily),
        fontSize: clampNum(Number(settings.fontSize) || 20, 11, 42),
      };
      const text =
        editorRef.current && typeof editorRef.current.getContent === 'function'
          ? String(editorRef.current.getContent())
          : String(current.content == null ? '' : current.content);
      // R230: 摸鱼模式是「接着写」的窗口，插入点必须在全章最后一个字（或标点）
      // 之后。R223 会继承编辑页的 selectionStart；章节刚切过来、或光标停在旧位置
      // 时，纸条就开在中间甚至开头。这里不再继承。
      // R230b: 正文末尾常带一个（或几个）换行，它们只是段落分隔；把光标放在
      // text.length 会落到下一张空行上，看起来「不是末尾」。先去掉尾部的换行，
      // 再把光标放在最后一个可见字符之后。
      const caret = text.replace(/\s+$/, '').length;
      try {
        const result = await NW.io.moyu.open({
          text,
          caret,
          chapterId: current.id,
          novelId: current.novelId,
          title: current.title,
          ...font,
        });
        if (result && result.ok !== false) {
          moyuRef.current = {
            armed: true,
            revision: 0,
            chapterId: current.id,
            novelId: current.novelId,
          };
          return;
        }
        // R187: no Electron main process here — fall back to the in-browser
        // always-on-top strip instead of leaving the feature dead.
        if (await openMoyuPip({ text, caret, chapterId: current.id, title: current.title, ...font })) return;
        if (result && result.reason === 'electron-unavailable') {
          pushToast('摸鱼模式需要 Chrome / Edge 浏览器（画中画窗口）', 'warn');
        } else {
          pushToast('摸鱼窗口没有打开', 'error');
        }
      } catch (err) {
        if (await openMoyuPip({ text, caret, chapterId: current.id, title: current.title, ...font })) return;
        pushToast(errText(err, '摸鱼模式打开失败'), 'error');
      }
    }, [flushEditor, openMoyuPip, pollMoyu, pushToast, settings.fontFamily, settings.fontSize]);

    // If the writer moves to another chapter while the strip is open, close
    // and commit it immediately. The draft is written back to its original
    // chapter, never into the chapter that just came on screen.
    useEffect(() => {
      if (pipRef.current) {
        try {
          pipRef.current.close();
        } catch (err) {
          pipRef.current = null;
        }
        return undefined;
      }
      const session = moyuRef.current;
      if (!session.armed || session.chapterId == null) return undefined;
      if (String(session.chapterId) === String(activeChapterId)) return undefined;
      let cancelled = false;
      (async () => {
        try {
          await NW.io.moyu.close();
          if (!cancelled) await pollMoyu();
        } catch (err) {
          session.armed = false;
        }
      })();
      return () => { cancelled = true; };
    }, [activeChapterId, pollMoyu]);

    useEffect(() => () => {
      if (pipRef.current) {
        try {
          pipRef.current.close();
        } catch (err) {
          /* the window may already be gone */
        }
        pipRef.current = null;
      }
    }, []);

    useEffect(() => {
      if (typeof window === 'undefined' || typeof document === 'undefined') return undefined;
      const tick = () => {
        if (!moyuRef.current.armed) return;
        pollMoyu().catch(() => {});
      };
      // R222: 280ms, not 1100ms — the strip mirrors live now, so this interval
      // is the mirror's latency for the native strip (the picture-in-picture
      // path pushes from its own input event and does not wait for it).
      const timer = window.setInterval(tick, 280);
      const onFocus = () => tick();
      const onVisible = () => {
        if (document.visibilityState === 'visible') tick();
      };
      window.addEventListener('focus', onFocus);
      document.addEventListener('visibilitychange', onVisible);
      return () => {
        window.clearInterval(timer);
        window.removeEventListener('focus', onFocus);
        document.removeEventListener('visibilitychange', onVisible);
      };
    }, [pollMoyu]);

    /**
     * Saves the current chapter as a version. Returns whether a snapshot was
     * actually written. Normal chapter switches are throttled to one per minute
     * so browsing does not flood the version list — but an explicit "restore
     * this version" or "create a snapshot" must force one, otherwise the text
     * being replaced can disappear without ever being recorded.
     */
    const snapshotVersion = useCallback(async (force) => {
      const current = chapterRef.current;
      if (!current || current.id == null) return false;
      let text = '';
      const api = editorRef.current;
      try {
        text = api && typeof api.getContent === 'function' ? String(api.getContent() || '') : String(current.content || '');
      } catch (err) {
        text = '';
      }
      const prev = versionRef.current;
      const sameChapter = prev.chapterId != null && String(prev.chapterId) === String(current.id);
      if (!force && sameChapter && Date.now() - prev.at < 60000) return false;
      if (!text.trim()) return false;
      try {
        await NW.db.saveVersion(current.id, text);
        versionRef.current = { chapterId: current.id, at: Date.now() };
        return true;
      } catch (err) {
        /* versions are best effort */
        return false;
      }
    }, []);

    // -------------------------------------------------- chapter selection ----
    const selectChapter = useCallback(
      async (id) => {
        // R247: callers (人物页 jumpChapter) rely on true/false to know whether
        // the switch really happened and only close their overlay on success.
        if (id == null) return false;
        if (activeChapterId != null && String(id) === String(activeChapterId)) {
          // B38: 点的是当前章。以前这里直接 return，于是从首页目录点回来时
          // 页面停在首页 —— 内容早就在，用户却以为按钮坏了。同章也回到写作面。
          if (view !== 'write') setView('write');
          return true;
        }
        // R82: two opens can be in flight (shelf search calls "select novel" and
        // "select chapter" back to back). The later request wins; an earlier one
        // that resolves afterwards must not steal the view.
        chapterOpenSeqRef.current += 1;
        const seq = chapterOpenSeqRef.current;
        // R102: the write must land before getChapter() reads, otherwise a quick
        // "go home → 继续写" reopens the chapter without its last sentence.
        // R227: if the write failed, stay where the unsaved text still is.
        const flushed = await flushEditor();
        if (!flushed) {
          if (aliveRef.current) {
            pushToast('正文还没有保存成功，已留在当前章。请检查存储空间后重试。', 'error');
          }
          return false;
        }
        await snapshotVersion();
        try {
          const record = await NW.db.getChapter(id);
          if (!aliveRef.current || chapterOpenSeqRef.current !== seq) return false;
          if (!record) {
            pushToast('章节不存在或已被删除', 'error');
            return false;
          }
          setActiveChapterId(record.id);
          setActiveNovelId(record.novelId == null ? null : record.novelId);
          setChapter(record);
          setSaveState('saved');
          setSelection(null);
          // Opening a chapter is the "continue writing" gesture: leave home.
          setView('write');
          return true;
        } catch (err) {
          pushToast(errText(err, '打开章节失败'), 'error');
          return false;
        }
      },
      [activeChapterId, flushEditor, snapshotVersion, pushToast, view],
    );

    // R212: 全书搜索与「跳到命中处」。跳转要跨章，所以走和开章一样的顺序：
    // 先把当前章的缓冲存盘，再换章，最后把「章内偏移 + 查找词」交给编辑器落
    // 光标。搜索框开着的时候编辑器还在原点，所以这边先 flush 一次——否则刚
    // 敲的字还没进库，搜出来的是旧文本。
    const openBookSearch = useCallback(
      (query) => {
        const pending = flushEditor();
        Promise.resolve(pending).catch(() => {});
        setDialog({ kind: 'bookSearch', query: String(query == null ? '' : query) });
      },
      [flushEditor],
    );

    const revealBookHit = useCallback(
      async (chapterId, offset, query) => {
        setDialog(null);
        await selectChapter(chapterId);
        if (!aliveRef.current) return;
        setJumpTo({
          nonce: Date.now(),
          chapterId: chapterId,
          offset: Math.max(0, Math.round(Number(offset) || 0)),
          query: String(query || ''),
        });
      },
      [selectChapter],
    );

    // 全书替换会写到别的章；只有「正好是打开着的这一章」需要把纸面同步成新
    // 文本，否则编辑器下一次自动保存会用旧缓冲把它盖回去。
    const bookChapterRewritten = useCallback(async (chapterId, text) => {
      const current = chapterRef.current;
      if (!current || current.id == null || String(current.id) !== String(chapterId)) return;
      const api = editorRef.current;
      if (api && typeof api.setContent === 'function') {
        // R247: the rewrite is already in the DB; if syncing the live editor fails
        // say so instead of leaving the old buffer to be autosaved back.
        const applied = await api.setContent(String(text == null ? '' : text));
        if (applied === false) pushToast('全书替换已写入，但当前编辑器没能同步保存，请刷新后重试', 'error');
      }
    }, [pushToast]);

    // R103: "继续写" flips the pane back while the editor is still mounting.
    // Ask it to reveal the caret across the next frames — it focuses the
    // textarea and scrolls the insertion point into view once layout is real.
    const revealEditorCaretSoon = useCallback(() => {
      let tries = 0;
      const run = () => {
        const api = editorRef.current;
        if (api && typeof api.revealCaret === 'function') {
          api.revealCaret();
          return;
        }
        tries += 1;
        if (tries < 8 && typeof window.requestAnimationFrame === 'function') {
          window.requestAnimationFrame(run);
        }
      };
      if (typeof window.requestAnimationFrame === 'function') {
        window.requestAnimationFrame(run);
      } else {
        run();
      }
    }, []);

    // R183: a freshly created chapter should be ready to name. The editor is
    // remounted for the new key, so wait for its API, then focus the heading
    // with the existing title selected — typing replaces the placeholder.
    const focusChapterTitleSoon = useCallback(() => {
      let tries = 0;
      const run = () => {
        const api = editorRef.current;
        if (api && typeof api.focusTitle === 'function') {
          api.focusTitle();
          return;
        }
        tries += 1;
        if (tries < 10 && typeof window.requestAnimationFrame === 'function') {
          window.requestAnimationFrame(run);
        }
      };
      if (typeof window.requestAnimationFrame === 'function') {
        window.requestAnimationFrame(run);
      } else {
        run();
      }
    }, []);

    const selectNovel = useCallback(
      async (id) => {
        setActiveNovelId(id == null ? null : id);
        if (id == null) return;
        const rows = chapters.filter((row) => row && String(row.novelId) === String(id));
        if (rows.length > 0) {
          // Switching books must move the editor too: the shelf already shows the new
          // book's tree, so leaving the previous book's chapter open would let the user
          // type into a chapter that is no longer listed (and no row would be selected).
          if (chapter && String(chapter.novelId) === String(id)) {
            // The book is already open: this call came from the home screen (or a
            // shelf click), so the only missing step is leaving home. Without this
            // the 正在创作 card looked dead whenever its book was the active one.
            setView('write');
            return;
          }
          // R22: reopening a book lands on the chapter you were last in, not on
          // its first chapter. Keeping the place is the difference between "my
          // book" and "a list of files".
          let resume = null;
          try {
            const map = JSON.parse(lsGet(LS_LAST_CHAPTER) || '{}') || {};
            const want = map[String(id)];
            if (want) resume = rows.find((row) => String(row.id) === String(want)) || null;
          } catch (err) {
            resume = null;
          }
          await selectChapter((resume || rows[0]).id);
          return;
        }
        // No chapters yet → create the first one so the editor is usable.
        if (String(chapter && chapter.novelId) === String(id)) {
          setView('write');
          return;
        }
        // R227: the branch below replaces the buffer with a brand-new chapter, so
        // it must not run over a buffer whose last write failed.
        const flushed = await flushEditor();
        if (!flushed) {
          pushToast('正文还没有保存成功，已留在当前章。请检查存储空间后重试。', 'error');
          return;
        }
        try {
          const created = await NW.db.createChapter(id, { title: NW.t('新章节') });
          if (!aliveRef.current || !created) return;
          const list = await NW.db.listChapters();
          if (!aliveRef.current) return;
          setChapters(list);
          setActiveChapterId(created.id);
          setChapter(created);
          setView('write');
        } catch (err) {
          pushToast(errText(err, '新建章节失败'), 'error');
        }
      },
      [chapters, chapter, flushEditor, selectChapter, pushToast],
    );

    // ------------------------------------------------- novel / chapter CRUD --
    const refreshChapters = useCallback(async () => {
      const list = await NW.db.listChapters();
      if (!aliveRef.current) return;
      setChapters(list);
      return list;
    }, []);

    /**
     * 完稿 versions of the open chapter, metadata only. The editor is
     * uncontrolled, so this is also the only place the shell keeps the count
     * shown in the status bar; the dialog refreshes it through the same helper.
     */
    const refreshFinalRows = useCallback(async (chapterId) => {
      const id = chapterId != null ? chapterId : chapterRef.current && chapterRef.current.id;
      if (id == null) {
        setFinalRows([]);
        return [];
      }
      try {
        const list = await NW.db.listVersions(id, { meta: true });
        const finals = (Array.isArray(list) ? list : []).filter((row) => row && row.kind === 'final');
        if (aliveRef.current) setFinalRows(finals);
        return finals;
      } catch (err) {
        if (aliveRef.current) setFinalRows([]);
        return [];
      }
    }, []);

    useEffect(() => {
      refreshFinalRows();
    }, [activeChapterId, refreshFinalRows]);

    // R191: 章节一换，先按已保存的正文取签名；「完稿」的可点状态由最新一稿
    // 决定，见下面那个 effect。
    useEffect(() => {
      const chapter = chapterRef.current;
      liveSigRef.current = textSig(chapter && chapter.content);
      const base = finalSigRef.current;
      setSealedSame(!!base && liveSigRef.current === base);
    }, [activeChapterId, chapter && chapter.id, chapter && chapter.content]);

    useEffect(() => {
      let alive = true;
      const newest = finalRows.length ? finalRows[0] : null;
      if (!newest || !newest.id) {
        finalSigRef.current = '';
        setSealedSame(false);
        return () => {
          alive = false;
        };
      }
      (async () => {
        let text = '';
        try {
          const full = await NW.db.getVersion(newest.id);
          text = full && full.content != null ? full.content : '';
        } catch (err) {
          text = '';
        }
        if (!alive) return;
        finalSigRef.current = textSig(text);
        setSealedSame(!!finalSigRef.current && liveSigRef.current === finalSigRef.current);
      })();
      return () => {
        alive = false;
      };
    }, [activeChapterId, finalRows]);

    /**
     * 「完稿」: seal the live buffer as a version. It does *not* silently move
     * the 付印稿 unless this is the chapter's first final, or the writer ticked
     * 「同时设为付印稿」 in the drawer. The first shape made every capture the
     * new final, which meant a quick save could change what an export would
     * produce without the writer saying so.
     */
    const saveFinalVersion = useCallback(
      async (meta) => {
        const current = chapterRef.current;
        if (!current || current.id == null) {
          pushToast('先打开一章再保存完稿', 'warn');
          return null;
        }
        const text = (() => {
          const api = editorRef.current;
          try {
            if (api && typeof api.getContent === 'function') return String(api.getContent() || '');
          } catch (err) {
            /* fall through to the stored row */
          }
          return String(current.content || '');
        })();
        if (!String(text).trim()) {
          pushToast('本章还没有正文，无法保存完稿', 'warn');
          return null;
        }
        const hadFinal = !!current.finalVersionId;
        const setFinal = meta && typeof meta.setFinal === 'boolean' ? meta.setFinal : !hadFinal;
        const options = { kind: 'final' };
        if (meta && meta.note) options.note = String(meta.note).slice(0, 200);
        const version = await NW.db.saveVersion(current.id, text, options);
        if (!version) throw new Error('完稿保存失败');
        if (setFinal) {
          await NW.db.setFinalVersion(current.id, version.id);
          setChapter((prev) =>
            prev && String(prev.id) === String(current.id)
              ? Object.assign({}, prev, { finalVersionId: version.id, finalVersionAt: Date.now() })
              : prev,
          );
          patchChapterInList(current.id, { finalVersionId: version.id });
        }
        await refreshFinalRows(current.id);
        const words = version.words != null ? version.words : NW.format.wordCount(text);
        const suffix = setFinal ? ' · 已设为付印稿' : hadFinal ? ' · 付印稿未变' : ' · 尚未设置付印稿';
        pushToast('已保存' + (version.label || '完稿') + ' · ' + NW.fmtWords(words) + ' 字' + suffix, 'ok', {
          label: '查看',
          onClick: () => setFolioOpen(true),
        });
        return version;
      },
      [patchChapterInList, pushToast, refreshFinalRows],
    );

    const openFolio = useCallback(() => {
      const current = chapterRef.current;
      if (!current || current.id == null) {
        pushToast('先打开一章再管理完稿', 'warn');
        return;
      }
      setFolioOpen(true);
    }, [pushToast]);

    const closeFolio = useCallback(() => setFolioOpen(false), []);

    // R241 · F2：AI 打分。面板本身在 `NW.FolioScorePanel` 里；这里只管
    // 「点版本行的『AI 打分』→ 打开预览并展开面板」。
    const [folioScoreOpen, setFolioScoreOpen] = useState(false);
    const openFolioScore = useCallback(
      async (row) => {
        if (!row || row.id == null) return;
        try {
          const full = await NW.db.getVersion(row.id);
          if (!full) throw new Error('这一版已经不存在');
          setFolioPreview(Object.assign({}, row, full));
          setFolioOpen(false);
          setFolioScoreOpen(true);
        } catch (err) {
          pushToast(errText(err, '读取完稿失败'), 'error');
        }
      },
      [pushToast],
    );

    /** Read one archived version in place. The body is decrypted only now. */
    const openFolioPreview = useCallback(
      async (row) => {
        if (!row || row.id == null) return;
        try {
          const full = await NW.db.getVersion(row.id);
          if (!full) throw new Error('这一版已经不存在');
          setFolioPreview(Object.assign({}, row, full));
          setFolioOpen(false);
        } catch (err) {
          pushToast(errText(err, '读取完稿失败'), 'error');
        }
      },
      [pushToast],
    );

    const setFolioFinal = useCallback(
      async (row) => {
        const current = chapterRef.current;
        if (!current || current.id == null || !row || row.id == null) return;
        try {
          await NW.db.setFinalVersion(current.id, row.id);
          setChapter((prev) =>
            prev && String(prev.id) === String(current.id)
              ? Object.assign({}, prev, { finalVersionId: row.id, finalVersionAt: Date.now() })
              : prev,
          );
          patchChapterInList(current.id, { finalVersionId: row.id });
          await refreshFinalRows(current.id);
          pushToast('已设为付印稿 · ' + (row.label || '完稿'), 'ok');
        } catch (err) {
          pushToast(errText(err, '设置付印稿失败'), 'error');
        }
      },
      [patchChapterInList, pushToast, refreshFinalRows],
    );

    /**
     * Put an archived version back into the editor. The live buffer is sealed
     * first, so restoring is itself undoable through the normal history.
     */
    const restoreFolioVersion = useCallback(
      async (row) => {
        const current = chapterRef.current;
        const chapterId = current && current.id;
        if (chapterId == null || !row || row.id == null) return;
        // G3：发起时捕获章节 id，每个 await 之后都确认还停在同一章。以前只看
        // 开头那一眼：确认框/快照/读版本期间切了章，旧完稿会被 setContent
        // 灌进新章并被自动保存覆盖掉。
        const stillSameChapter = () => {
          const live = chapterRef.current;
          return !!(live && live.id != null && String(live.id) === String(chapterId));
        };
        try {
          const ok = await NW.ui.confirm(
            '编辑器里的当前正文会先自动留作历史版本，再把「' + (row.label || '这一稿') + '」放回正文。',
            { title: '恢复这版完稿？', okText: '恢复' },
          );
          if (!ok || !stillSameChapter()) return;
          await snapshotVersion(true);
          if (!stillSameChapter()) return;
          // The drawer only holds metadata (`content: ''`), so always ask the
          // store for the sealed body instead of trusting the row's shape.
          const full = await NW.db.getVersion(row.id);
          if (!stillSameChapter()) return;
          if (!full || typeof full.content !== 'string') throw new Error('这一版已经不存在');
          const api = editorRef.current;
          if (!api || typeof api.setContent !== 'function') throw new Error('编辑器还没有准备好');
          // R247: wait for the save and never claim success when the write failed.
          const applied = await api.setContent(full.content);
          if (!stillSameChapter()) return;
          if (applied === false) {
            pushToast('这一稿已放进编辑器，但没能保存成功，请重试', 'error');
            return;
          }
          setFolioPreview(null);
          setProofPair(null);
          setFolioOpen(false);
          pushToast('已把' + (row.label || '这一稿') + '放回正文', 'ok');
        } catch (err) {
          pushToast(errText(err, '恢复完稿失败'), 'error');
        }
      },
      [pushToast, snapshotVersion],
    );

    const deleteFolioVersion = useCallback(
      async (row) => {
        const current = chapterRef.current;
        if (!current || current.id == null || !row || row.id == null) return;
        try {
          const ok = await NW.ui.confirm(
            '删除后无法恢复；若删的是付印稿，付印标记会一并清除，当前正文不受影响。',
            { title: '删除这版完稿？', okText: '删除', danger: true },
          );
          if (!ok) return;
          await NW.db.deleteVersion(row.id);
          if (folioPreview && String(folioPreview.id) === String(row.id)) setFolioPreview(null);
          if (proofPair && (String(proofPair.left) === String(row.id) || String(proofPair.right) === String(row.id))) {
            setProofPair(null);
          }
          const wasFinal = String(current.finalVersionId || '') === String(row.id);
          if (wasFinal) {
            setChapter((prev) =>
              prev && String(prev.finalVersionId) === String(row.id)
                ? Object.assign({}, prev, { finalVersionId: null, finalVersionAt: null })
                : prev,
            );
            patchChapterInList(current.id, { finalVersionId: null });
          }
          await refreshFinalRows(current.id);
          pushToast('已删除 ' + (row.label || '这一稿'), 'ok');
        } catch (err) {
          pushToast(errText(err, '删除完稿失败'), 'error');
        }
      },
      [folioPreview, patchChapterInList, proofPair, pushToast, refreshFinalRows],
    );

    const openProof = useCallback(
      (pair) => {
        const left = Array.isArray(pair) ? pair[0] : pair && pair.left;
        const right = Array.isArray(pair) ? pair[1] : pair && pair.right;
        const a = left == null ? '' : String(left);
        const b = right == null ? '' : String(right);
        if (!a || !b || a === b) {
          pushToast('请选择两个不同的版本', 'warn');
          return;
        }
        setProofPair({ left: a, right: b });
        setFolioOpen(false);
        setFolioPreview(null);
      },
      [pushToast],
    );

    const closeProof = useCallback(() => setProofPair(null), []);

    useEffect(() => {
      setFolioOpen(false);
      setFolioPreview(null);
      setProofPair(null);
    }, [activeChapterId]);

    const refreshNovels = useCallback(async () => {
      const list = await NW.db.listNovels();
      if (!aliveRef.current) return;
      setNovels(list);
      return list;
    }, []);

    const refreshMarks = useCallback(async () => {
      if (typeof NW.db.listMarks !== 'function') return [];
      const list = await NW.db.listMarks();
      if (!aliveRef.current) return [];
      setMarks(Array.isArray(list) ? list : []);
      return list;
    }, []);

    /** R73: re-read every accepted suggestion (the store is the source of truth). */
    const refreshRevisions = useCallback(async () => {
      if (typeof NW.db.listRevisions !== 'function') return [];
      const list = await NW.db.listRevisions();
      if (!aliveRef.current) return [];
      setRevisions(Array.isArray(list) ? list : []);
      return list;
    }, []);

    /**
     * R73: 接受一条修改建议.
     *
     * Writes ONE row and nothing else — the manuscript is the writer's, and
     * "accept" means "this edit is right, I will make it", not "apply it for me".
     * The offsets are located against the live buffer so the record points at
     * the words the card was quoting, even if the buffer is ahead of the save.
     */
    const acceptRevision = useCallback(
      async (draft) => {
        if (!draft || typeof NW.db.createRevision !== 'function') return null;
        const current = chapterRef.current;
        if (!current || current.id == null) return null;
        const api = editorRef.current;
        const text = api && typeof api.getContent === 'function' ? String(api.getContent() || '') : '';
        const quote = String(draft.quote || '');
        let start = Math.round(Number(draft.start));
        let end = Math.round(Number(draft.end));
        if (!(start >= 0 && end > start && text.slice(start, end) === quote) && quote) {
          const at = text.indexOf(quote);
          if (at >= 0) {
            start = at;
            end = at + quote.length;
          }
        }
        try {
          const row = await NW.db.createRevision(
            Object.assign({}, draft, {
              chapterId: current.id,
              novelId: current.novelId || '',
              start: Number.isFinite(start) ? Math.max(0, start) : 0,
              end: Number.isFinite(end) ? Math.max(0, end) : 0,
            }),
          );
          if (!aliveRef.current) return null;
          await refreshRevisions();
          return row || null;
        } catch (err) {
          pushToast(errText(err, '保存修改建议失败'), 'error');
          return null;
        }
      },
      [pushToast, refreshRevisions],
    );

    const removeRevision = useCallback(
      async (row) => {
        if (!row || row.id == null || typeof NW.db.deleteRevision !== 'function') return;
        try {
          await NW.db.deleteRevision(row.id);
          if (!aliveRef.current) return;
          await refreshRevisions();
        } catch (err) {
          pushToast(errText(err, '删除修改建议失败'), 'error');
        }
      },
      [pushToast, refreshRevisions],
    );

    // ---- 标注：新增 / 删除 / 改批注 -----------------------------------------
    const addMark = useCallback(
      async (draft) => {
        if (!draft || typeof NW.db.createMark !== 'function') return null;
        const current = chapterRef.current;
        const novelId = current && String(current.id) === String(draft.chapterId)
          ? current.novelId
          : (chapters.filter((row) => row && String(row.id) === String(draft.chapterId))[0] || {}).novelId;
        try {
          const created = await NW.db.createMark(Object.assign({}, draft, { novelId: novelId || '' }));
          if (!aliveRef.current) return null;
          await refreshMarks();
          return created || null;
        } catch (err) {
          pushToast(errText(err, '保存标注失败'), 'error');
          return null;
        }
      },
      [chapters, refreshMarks, pushToast],
    );

    const removeMark = useCallback(
      async (id) => {
        if (!id || typeof NW.db.deleteMark !== 'function') return;
        try {
          await NW.db.deleteMark(id);
          if (!aliveRef.current) return;
          await refreshMarks();
        } catch (err) {
          pushToast(errText(err, '删除标注失败'), 'error');
        }
      },
      [refreshMarks, pushToast],
    );

    const noteMark = useCallback(
      async (id, note) => {
        if (!id || typeof NW.db.updateMark !== 'function') return;
        try {
          await NW.db.updateMark(id, { note: note });
          if (!aliveRef.current) return;
          await refreshMarks();
        } catch (err) {
          pushToast(errText(err, '保存批注失败'), 'error');
        }
      },
      [refreshMarks, pushToast],
    );

    /**
     * R47: the buffer was saved and its text moved — drag this chapter's
     * annotations along with it, so an underline stays under the words it was
     * drawn on instead of under whatever happens to sit at those offsets now.
     */
    const shiftMarks = useCallback(
      async (diff, chapterId) => {
        // R81: prefer the id the editor handed over. The editor's unmount flush
        // runs after React has already swapped `chapterRef` to the next chapter,
        // so reading it here could shift the wrong chapter's marks.
        const current = chapterId != null ? { id: chapterId } : chapterRef.current;
        if (!current || current.id == null) return;
        if (!diff) return;
        // R73: accepted suggestions are pinned to their words by the same diff —
        // editing the paragraph around them must not leave 「已接收」 pointing at
        // the neighbours of the sentence it was about.
        // R77: but only when this chapter actually has accepted rows. Reading the
        // index on every save for a chapter that never had one is a wasted IDB
        // round trip on the typing path.
        const hasRevisionsHere = revisionsRef.current.some(
          (row) => row && String(row.chapterId) === String(current.id),
        );
        if (hasRevisionsHere && typeof NW.db.shiftRevisionsForEdit === 'function') {
          try {
            const moved = await NW.db.shiftRevisionsForEdit(current.id, diff);
            if (aliveRef.current && moved) await refreshRevisions();
          } catch (err) {
            /* an accepted suggestion must never break a save */
          }
        }
        if (typeof NW.db.shiftMarksForEdit !== 'function') return;
        try {
          const changed = await NW.db.shiftMarksForEdit(current.id, diff);
          if (!aliveRef.current || !changed) return;
          await refreshMarks();
        } catch (err) {
          /* annotations are a convenience; never let one break a save */
        }
      },
      [refreshMarks, refreshRevisions],
    );

    /**
     * R43 ④: after a pull, bring the *open* chapter up to date as well.
     *
     * `NW.db.applyBooks` only rewrites IndexedDB. The chapter being edited lives
     * in React state, and the editor adopts new text only when its `chapter`
     * prop changes (`60-editor.js` keys that effect on `chapter.content`), so an
     * edit the phone made to the chapter you are staring at was written to the
     * database and nowhere else — it only appeared after switching chapters or
     * reloading. That read as "手机上的改动同步不到电脑".
     *
     * Two guards, both deliberate:
     * - unsaved keystrokes win; adopting over them would throw them away;
     * - the text is compared before `setChapter`, because re-rendering the
     *   editor on every tick would move the caret while the author types.
     */
    const adoptRemoteChapter = useCallback(async (books) => {
      const current = chapterRef.current;
      if (!current || current.id == null) return false;
      const targetId = current.id;
      if (!Array.isArray(books) || !books.length) return false;
      const mine = books.find(
        (book) => book && book.id != null && String(book.id) === String(current.novelId),
      );
      // A deleted book is the shelf's business, not the editor's.
      if (!mine || mine.deleted === true) return false;
      if (saveStateRef.current === 'dirty' || saveStateRef.current === 'saving') return false;
      if (editorDirtyRef.current) return false;
      // F3：记下 await 之前编辑器里的实时文本。getChapter 期间用户只要敲了字，
      // 返回后读到的实时文本就会和这里不同（或 onDirty 已经把它标脏）。
      const readLive = () => {
        try {
          const api = editorRef.current;
          return api && typeof api.getContent === 'function' ? String(api.getContent() || '') : '';
        } catch (err) {
          return '';
        }
      };
      const beforeText = readLive();
      let record = null;
      try {
        record = await NW.db.getChapter(targetId);
      } catch (err) {
        return false;
      }
      if (!record || record.id == null) return false;
      // F3：getChapter 是 await——期间可能切了章、又开始了新一次保存、或者
      // 用户只是敲了一两个字。返回后必须重新核对：还活着、仍是发起时那一章、
      // 状态栏与 Editor 脏标记都干净、实时文本自 await 前起没有变过。任何
      // 一项不一致都放弃这次 adopt，保留用户输入，不把旧快照灌进编辑器。
      if (!aliveRef.current) return false;
      const live = chapterRef.current;
      if (!live || live.id == null || String(live.id) !== String(targetId)) return false;
      if (saveStateRef.current !== 'saved' || editorDirtyRef.current) return false;
      const afterText = readLive();
      if (afterText !== beforeText) return false;
      const next = typeof record.content === 'string' ? record.content : '';
      let shown = afterText;
      if (!shown) shown = String(live.content || '');
      if (next === shown) return false;
      if (String(record.id) !== String(targetId)) return false;
      setChapter(record);
      return true;
    }, []);

    /**
     * R34 ④: pull the host mirror and apply whatever actually moved.
     *
     * Declared after refreshNovels/refreshChapters on purpose — a useCallback that
     * captures them earlier would close over the temporal dead zone and the whole
     * panel would fail to mount (the build gate catches it, but only after a full
     * bundle pass).
     *
     * The diff matters more than the pull: the mirror holds the *merged* result,
     * so applying it wholesale every few seconds would rewrite every chapter row
     * on every tick and make the editor think the text changed underneath the
     * caret. Only books whose remote `updatedAt` is strictly newer than the local
     * row — or that the remote calls deleted while we still have them — reach
     * `applyBooks`.
     *
     * No toast on success: this runs on a timer while the user is writing, and a
     * book that arrived from the phone announces itself through the shelf.
     */
    const pullSync = useCallback(async () => {
      try {
        const data = await NW.io.sync.pull();
        // R38: the pull doubles as the heartbeat for "did a phone sync recently".
        // `lastSyncAt` is written host-side by markPeerSync(); before this the
        // settings page could only report the browser's own counters, which a
        // phone sync never touches — hence 「还没有同步过」 on a phone that had
        // just synced. Fold it in before the early return so a quiet tick still
        // refreshes the timestamp.
        if (aliveRef.current) {
          const hostSync = Number(data && data.lastSyncAt) || 0;
          const peerCount = Number(data && data.peers) || 0;
          setLanSync((prev) => {
            if (hostSync <= Number(prev.lastSyncAt || 0) && peerCount === Number(prev.peers || 0)) return prev;
            return Object.assign({}, prev, {
              lastSyncAt: Math.max(Number(prev.lastSyncAt || 0), hostSync),
              peers: peerCount || prev.peers,
            });
          });
        }
        // R295: 手机端现在也会新建完稿、改付印稿。镜像里的 finals 必须先补进
        // IndexedDB；pin 是否变化仍随 book 的 LWW 时间戳走，所以这一小步放在
        // “有没有 wanted books”的提前返回之前。
        const remoteVersions = data && data.library && Array.isArray(data.library.versions)
          ? data.library.versions
          : null;
        const remote = data && data.library && Array.isArray(data.library.books) ? data.library.books : [];
        const liveRemoteChapters = new Set();
        for (const book of remote) {
          if (!book || book.deleted === true) continue;
          for (const chapter of Array.isArray(book.chapters) ? book.chapters : []) {
            if (chapter && chapter.id != null) liveRemoteChapters.add(String(chapter.id));
          }
        }
        const deletedRemoteVersionIds = data && data.library && Array.isArray(data.library.deletedVersionIds)
          ? data.library.deletedVersionIds
          : [];
        const addedFinals = (remoteVersions || deletedRemoteVersionIds.length) && typeof NW.db.applyFinals === 'function'
          ? await NW.db.applyFinals(remoteVersions || [], liveRemoteChapters, deletedRemoteVersionIds)
          : 0;
        if (!remote.length) {
          if (addedFinals) await refreshFinalRows();
          return addedFinals;
        }
        const local = new Map();
        for (const row of novelsRef.current) if (row && row.id != null) local.set(String(row.id), row);
        const wanted = [];
        for (const book of remote) {
          if (!book || book.id == null) continue;
          const mine = local.get(String(book.id));
          const theirs = Number(book.updatedAt) || 0;
          if (!mine) {
            // Unknown book: only take it if it is alive. A tombstone for a book we
            // never had is noise from an earlier install.
            if (book.deleted !== true) wanted.push(book);
            continue;
          }
          if (book.deleted === true) {
            wanted.push(book);
            continue;
          }
          const ours = Number(mine.updatedAt) || 0;
          if (theirs > ours) wanted.push(book);
        }
        if (!wanted.length) {
          if (addedFinals) await refreshFinalRows();
          return addedFinals;
        }
        const touched = await NW.db.applyBooks(wanted);
        if (!touched) {
          if (addedFinals) await refreshFinalRows();
          return addedFinals;
        }
        // applyBooks 已经写入了新的 finalVersionId；正在打开的章节若只有 pin
        // 变了（正文没变），adoptRemoteChapter 会 deliberately 不重复 setChapter，
        // 这里单独把付印稿指针同步到 React state，避免 UI 还指着旧版。
        const openNow = chapterRef.current;
        if (openNow && openNow.id != null) {
          let pinnedNow = '';
          let foundOpen = false;
          for (const book of wanted) {
            for (const ch of Array.isArray(book && book.chapters) ? book.chapters : []) {
              if (ch && String(ch.id) === String(openNow.id)) {
                pinnedNow = String(ch.finalVersionId || '');
                foundOpen = true;
                break;
              }
            }
            if (foundOpen) break;
          }
          const wasPinned = String(openNow.finalVersionId || '');
          if (foundOpen && wasPinned !== pinnedNow) {
            setChapter((prev) =>
              prev && prev.id != null && String(prev.id) === String(openNow.id)
                ? Object.assign({}, prev, {
                    finalVersionId: pinnedNow || null,
                    finalVersionAt: pinnedNow ? Date.now() : null,
                  })
                : prev
            );
          }
        }
        await refreshNovels();
        await refreshChapters();
        if (addedFinals || wanted.length) await refreshFinalRows();
        // R47: a pull can also remove chapters, and their annotations go with
        // them. Without this the underlines of a chapter the phone deleted would
        // keep being drawn until the panel was reloaded.
        await refreshMarks();
        // R43 ④: applyBooks only rewrites IndexedDB. The open chapter lives in
        // React state, and the editor adopts new text only when its `chapter`
        // prop changes — so a phone edit to the chapter you are *looking at*
        // landed in the database and nowhere else until you switched chapters.
        // Re-read the buffer below, but never over unsaved keystrokes.
        await adoptRemoteChapter(wanted);
        if (!aliveRef.current) return touched + addedFinals;
        setLanSync((prev) => Object.assign({}, prev, { pulledAt: Date.now(), pulled: touched }));
        return touched + addedFinals;
      } catch (err) {
        return 0;
      }
    }, [refreshNovels, refreshChapters, adoptRemoteChapter, refreshMarks, refreshFinalRows]);

    /**
     * Poll for the phone's side.
     *
     * There is no server push into the browser: the LAN listener writes to the
     * host mirror, and the only way the page learns about it is by asking. Six
     * seconds is a compromise — faster makes a 30-book library do needless work
     * every tick, slower makes an edit on the phone feel like it did not arrive.
     * `pullSync` short-circuits before touching IndexedDB when nothing changed.
     */
    useEffect(() => {
      if (!ready || locked) return undefined;
      const timer = window.setInterval(() => {
        // R81: a hidden tab decrypts and merges the whole mirror every 6s for
        // nothing. Skip the tick; the next visible one catches up.
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
        pullSync();
      }, 6000);
      return () => window.clearInterval(timer);
    }, [ready, locked, pullSync]);

    const createNovel = useCallback(() => {
      setDialog({ kind: 'NewNovel' });
    }, []);

    const createNovelSubmit = useCallback(
      async (input) => {
        const bookTitle = String((input && input.title) || '').trim() || '未命名小说';
        const novel = await NW.db.createNovel({ title: bookTitle });
        await refreshNovels();
        // R182: creating a book no longer asks for a first-chapter title. The
        // book gets a single chapter named after itself, so the writer can start
        // typing immediately; more chapters are added from the book card.
        const created = await NW.db.createChapter(novel.id, { title: bookTitle });
        await refreshChapters();
        if (!aliveRef.current) return;
        setActiveNovelId(novel.id);
        setActiveChapterId(created.id);
        setChapter(created);
        // Creating from the home screen has to land in the editor: the book and
        // its first chapter exist, so staying on the overview would look like
        // the click did nothing.
        setView('write');
        pushToast('小说已创建', 'ok');
      },
      [refreshNovels, refreshChapters, pushToast],
    );

    const createChapter = useCallback(
      async (parentId, novelIdArg) => {
        // R182: the book card's + creates a chapter for that book directly,
        // even when it is not the active one. The old signature only knew the
        // active novel, which made a per-book action impossible.
        const novelId =
          novelIdArg != null
            ? novelIdArg
            : activeNovelId != null
              ? activeNovelId
              : chapter && chapter.novelId;
        if (novelId == null) {
          pushToast('请先新建或选择一部小说', 'error');
          return;
        }
        try {
          // R227: never create-and-switch away from a buffer that failed to save.
          const flushed = await flushEditor();
          if (!flushed) {
            pushToast('正文还没有保存成功，先不新建章节。请检查存储空间后重试。', 'error');
            return;
          }
          // R22: number the default title. Every chapter used to be called
          // 新章节, so a book of ten chapters showed ten identical rows.
          // R183: number from the largest existing 「新章节 N」 rather than
          // the sibling count. Deleting 2 of 3 chapters used to hand the next
          // one a title already in the book (3), which made two rows collide.
          const bookRows = (Array.isArray(chapters) ? chapters : []).filter(
            (row) => row && String(row.novelId) === String(novelId),
          );
          let highest = 0;
          for (let i = 0; i < bookRows.length; i += 1) {
            const match = /^新章节(?:\s*(\d+))?$/.exec(String(bookRows[i].title || '').trim());
            if (!match) continue;
            const n = match[1] ? Number(match[1]) : 1;
            if (n > highest) highest = n;
          }
          const title = NW.t('新章节') + (highest > 0 ? ' ' + (highest + 1) : '');
          const created = await NW.db.createChapter(novelId, { parentId: parentId == null ? null : parentId, title: title });
          await refreshChapters();
          if (!aliveRef.current) return;
          setActiveNovelId(novelId);
          setActiveChapterId(created.id);
          setChapter(created);
          setSaveState('saved');
          // R22: a new chapter is meant to be written in, so open the editor.
          setView('write');
          // R183: land in the title so the placeholder can be replaced in one
          // gesture, instead of asking the writer to aim at the heading.
          focusChapterTitleSoon();
        } catch (err) {
          pushToast(errText(err, '新建章节失败'), 'error');
        }
      },
      [activeNovelId, chapter, chapters, flushEditor, focusChapterTitleSoon, refreshChapters, pushToast],
    );

    const renameNode = useCallback(
      async (kind, id, current) => {
        try {
          const next = await NW.ui.prompt({ title: NW.t('重命名'), label: kind === 'novel' ? '小说标题' : '章节标题', value: current || '' });
          if (next == null) return;
          const value = String(next).trim();
          if (!value) return;
          if (kind === 'novel') await NW.db.updateNovel(id, { title: value });
          else {
            await NW.db.updateChapter(id, { title: value });
            if (activeChapterId != null && String(id) === String(activeChapterId)) {
              setChapter((prev) => (prev ? Object.assign({}, prev, { title: value }) : prev));
            }
          }
          await refreshChapters();
          await refreshNovels();
        } catch (err) {
          pushToast(errText(err, '重命名失败'), 'error');
        }
      },
      [activeChapterId, refreshChapters, refreshNovels, pushToast],
    );

    // R41 ①: renaming straight from the manuscript heading. Deliberately NOT a
    // call to renameNode(): that one asks through a dialog and then reloads every
    // chapter (including all their content) just to repaint a label. Here the
    // list and the open chapter are patched first — the caret is already in the
    // heading, so the change must land instantly — and only then written to the
    // database, whose row is the authority for the final string.
    const renameChapterTitle = useCallback(
      async (id, nextTitle) => {
        if (id == null) return null;
        const value = String(nextTitle == null ? '' : nextTitle).replace(/\s+/g, ' ').trim().slice(0, 120);
        if (!value) return null;
        patchChapterInList(id, { title: value });
        if (activeChapterId != null && String(id) === String(activeChapterId)) {
          setChapter((prev) => (prev ? Object.assign({}, prev, { title: value }) : prev));
        }
        try {
          const record = await NW.db.updateChapter(id, { title: value });
          const applied = record && record.title != null ? String(record.title) : value;
          if (applied !== value) {
            patchChapterInList(id, { title: applied });
            if (activeChapterId != null && String(id) === String(activeChapterId)) {
              setChapter((prev) => (prev ? Object.assign({}, prev, { title: applied }) : prev));
            }
          }
          return applied;
        } catch (err) {
          // The optimistic edit stays on screen (the row is still the old one in
          // the database, so a reload shows the truth) but the writer is told.
          pushToast(errText(err, '重命名失败'), 'error');
          return null;
        }
      },
      [activeChapterId, patchChapterInList, pushToast],
    );

    const deleteNode = useCallback(
      async (kind, id) => {
        const before = Array.isArray(chapters) ? chapters : [];
        const gone = before.find((row) => row && String(row.id) === String(id)) || null;
        // R183: a book with no chapters is a dead end — the card opens an empty
        // reader and there is no chapter row left to click. Keep the last one.
        if (kind === 'chapter' && gone) {
          // deleteChapter removes the whole subtree, so count descendants too:
          // deleting a volume whose children are the rest of the book would
          // otherwise slip past a simple row count.
          const doomedIds = new Set([String(id)]);
          let grew = true;
          while (grew) {
            grew = false;
            for (let i = 0; i < before.length; i += 1) {
              const row = before[i];
              if (!row || row.parentId == null) continue;
              if (!doomedIds.has(String(row.parentId))) continue;
              const key = String(row.id);
              if (!doomedIds.has(key)) {
                doomedIds.add(key);
                grew = true;
              }
            }
          }
          const remaining = before.filter(
            (row) => row && String(row.novelId) === String(gone.novelId) && !doomedIds.has(String(row.id)),
          );
          if (remaining.length === 0) {
            pushToast('每本书至少保留一章；先新建一章，再删除这一章。', 'warn');
            return;
          }
        }
        const ok = await NW.ui.confirm(
          kind === 'novel' ? '删除这部小说及其全部章节？删除后可在回收站恢复。' : '删除这个章节？删除后可在回收站恢复。',
          { danger: true, title: NW.t('确认删除') },
        );
        if (!ok) return;
        let trashId = null;
        try {
          // R227: deleting the chapter that is open would discard a buffer whose
          // last write failed; keep the text on screen and ask for a retry.
          const flushed = await flushEditor();
          if (
            !flushed &&
            String(kind === 'novel' ? activeNovelId : activeChapterId) === String(id)
          ) {
            pushToast('正文还没有保存成功，先不删除。请检查存储空间后重试。', 'error');
            return;
          }
          // R22: remember where the doomed chapter sat before the delete, so the
          // cursor can fall through to its neighbour instead of the library head.
          const novelOf = (gone && gone.novelId) || activeNovelId;
          // The index has to be counted inside the doomed chapter's own book.
          // `chapters` holds every book, so an index taken from it pointed at a
          // neighbour in another novel — or past the end — and deleting a chapter
          // jumped to an unrelated one.
          const siblingBefore = before.filter(
            (row) =>
              row &&
              novelOf != null &&
              String(row.novelId) === String(novelOf) &&
              // P2-10: 「下一章」必须是同一个父节点下的兄弟。只按 novelId 过滤时，
              // 删掉卷首会落到另一卷的章节上，层级语义直接错位。
              String(row.parentId == null ? '' : row.parentId) ===
                String(gone && gone.parentId == null ? '' : gone.parentId),
          );
          const goneIndex = siblingBefore.findIndex((row) => row && String(row.id) === String(id));
          if (kind === 'novel') trashId = await NW.db.deleteNovel(id);
          else trashId = await NW.db.deleteChapter(id);
          const novelRows = await refreshNovels();
          const chapterRows = await refreshChapters();
          if (!aliveRef.current) return;
          if (kind === 'novel' && String(activeNovelId) === String(id)) {
            const first = (novelRows || [])[0];
            setActiveNovelId(first ? first.id : null);
            setActiveChapterId(null);
            setChapter(null);
          } else if (kind === 'chapter' && String(activeChapterId) === String(id)) {
            // Fall through to the chapter that took its place (the next sibling,
            // else the previous one) — never jump to another book.
            const siblings = (chapterRows || []).filter(
              (row) =>
                row &&
                novelOf != null &&
                String(row.novelId) === String(novelOf) &&
                String(row.parentId == null ? '' : row.parentId) ===
                  String(gone && gone.parentId == null ? '' : gone.parentId),
            );
            let next = null;
            if (goneIndex >= 0 && siblings.length > 0) {
              next = siblings[Math.min(goneIndex, siblings.length - 1)] || null;
            }
            if (!next) {
              // 同父兄弟没了（删掉的是独生子或整卷），退到本书里第一个还有的
              // 章节，而不是任取全局第一行（那可能是别的书）。
              const bookRows = (chapterRows || []).filter(
                (row) => row && novelOf != null && String(row.novelId) === String(novelOf),
              );
              next = siblings[0] || bookRows[0] || null;
            }
            setActiveChapterId(next ? next.id : null);
            setChapter(next || null);
            if (next) setActiveNovelId(next.novelId);
          }
          if (trashId) {
            pushToast('已移入回收站', 'ok', {
              label: '撤销',
              onClick: () => {
                NW.db
                  .restoreTrash(trashId)
                  .then(() => Promise.all([refreshNovels(), refreshChapters()]))
                  .then(([novelRows, chapterRows]) => {
                    if (!aliveRef.current) return;
                    if (kind === 'chapter') {
                      const back = (chapterRows || []).find((row) => String(row.id) === String(id));
                      if (back) {
                        setActiveChapterId(back.id);
                        setActiveNovelId(back.novelId);
                        setChapter(back);
                        setView('write');
                      }
                    } else if (novelRows && novelRows.length) {
                      const back = novelRows.find((row) => String(row.id) === String(id));
                      if (back) setActiveNovelId(back.id);
                    }
                    pushToast('已恢复', 'ok');
                  })
                  .catch((err) => pushToast(errText(err, '恢复失败'), 'error'));
              },
            });
          } else {
            pushToast('已移入回收站', 'ok');
          }
        } catch (err) {
          pushToast(errText(err, '删除失败'), 'error');
        }
      },
      [activeNovelId, activeChapterId, chapters, flushEditor, refreshNovels, refreshChapters, pushToast],
    );

    const moveNode = useCallback(
      async (id, parentId, index) => {
        try {
          await NW.db.moveChapter(id, parentId, index);
          await refreshChapters();
        } catch (err) {
          pushToast(errText(err, '移动失败'), 'error');
        }
      },
      [refreshChapters, pushToast],
    );

    // --------------------------------------------------------- settings -----
    const applySettings = useCallback(
      async (patch) => {
        const asked = patch || {};
        const keys = Object.keys(asked);
        // F8：乐观更新之前先记下每个键的原值，并给每个键发一个递增序号。
        // 失败时只回滚「本次写入、且之后没有被更新的保存接管」的键，避免
        // 并发保存（例如主题轮换与字号滑块）互相把对方的修改回滚掉。
        const before = {};
        const tokens = {};
        const prevSettings = settingsRef.current || {};
        keys.forEach((key) => {
          before[key] = {
            has: Object.prototype.hasOwnProperty.call(prevSettings, key),
            value: prevSettings[key],
          };
          const seq = (settingsSeqRef.current[key] || 0) + 1;
          settingsSeqRef.current[key] = seq;
          tokens[key] = seq;
        });
        const optimistic = Object.assign({}, prevSettings, asked);
        settingsRef.current = optimistic;
        setSettings(optimistic);
        try {
          const saved = await NW.db.saveSettings(asked);
          // R228: merge back only the keys this call owns. The old code replaced
          // the whole settings object with the server snapshot, so two overlapping
          // writes (e.g. a half-hour theme rotation and a font-size slider) could
          // let the slower answer rewind the other one.
          if (aliveRef.current && saved) {
            const next = Object.assign({}, settingsRef.current || optimistic);
            Object.keys(asked).forEach((key) => {
              // 这个键已被更晚的保存接管：旧响应不能把它倒回去。
              if (settingsSeqRef.current[key] !== tokens[key]) return;
              if (Object.prototype.hasOwnProperty.call(saved, key)) next[key] = saved[key];
            });
            settingsRef.current = next;
            setSettings(next);
          }
          // R80: keep the host copy current; a host reinstall replaces the WebView
          // profile, not DSH_HOME, so this is the copy that brings settings back.
          pushSettingsSoon();
        } catch (err) {
          // F8：保存失败不能只 toast——乐观更新要按 asked 回滚到保存前的值。
          // 序号已被更新保存接管的键不动，交给那一次保存自己收尾。
          if (aliveRef.current) {
            const cur = settingsRef.current || optimistic;
            let next = cur;
            keys.forEach((key) => {
              if (settingsSeqRef.current[key] !== tokens[key]) return;
              if (next === cur) next = Object.assign({}, cur);
              if (before[key].has) next[key] = before[key].value;
              else delete next[key];
            });
            if (next !== cur) {
              settingsRef.current = next;
              setSettings(next);
            }
            pushToast(errText(err, '保存设置失败'), 'error');
          }
        }
      },
      [pushToast],
    );

    // ----------------------------------------------------------- locking ----
    const doLock = useCallback(async () => {
      // F1：先确认是否真的设置过密码，再决定要不要布防看门狗、进入哪一种
      // 锁定态。没有任何 verifier 时 Lock 的 unlock 恒为 false、onClose 又是
      // null，一旦被看门狗 setLocked(true) 就是永久锁死只能刷新。密码探测
      // 本身只是本地读取，所以放在 flush/snapshot 这些可挂起的 I/O 之前。
      let hasPassword = false;
      try {
        hasPassword = !!(NW.crypto && NW.crypto.hasPassword && (await NW.crypto.hasPassword()));
      } catch (err) {
        hasPassword = false;
      }
      if (!hasPassword) {
        setLockHasPassword(false);
        setDialog({ kind: 'lockSetup' });
        return;
      }
      setLockHasPassword(true);
      // Order matters: flush (writes plaintext), snapshot (needs plaintext),
      // encrypt every stored body while the key is still in hand, THEN drop the
      // key. Calling lock() first would leave plaintext on disk for good.
      // R99: the flush is awaited — encryptAll reads the rows next, and starting
      // it while the flush was still in flight could seal (and then restore) the
      // pre-flush body.
      //
      // R206: the pass above is I/O, and any of it can hang (a stalled db write,
      // a lock held by another tab). Locking is a promise to the user — "paused
      // for five minutes, then it is shut" — so a watchdog drops the key and
      // shows the lock screen even if the sealing never comes back. Without it a
      // hung flush means the studio silently stays open, which is the worst
      // failure mode a password feature has.
      let done = false;
      const dropKey = () => {
        if (done) return;
        done = true;
        clearTimeout(bail);
        // 走到这里时上面的 hasPassword 必为真；这里再守一道，任何调用方都
        // 不该在无密码时落进只认密码的 Lock（无密码时改为设置密码对话框）。
        if (!hasPassword) {
          setDialog({ kind: 'lockSetup' });
          return;
        }
        try {
          if (NW.crypto && NW.crypto.lock) NW.crypto.lock();
        } catch (err) {
          /* a broken crypto module must not keep the studio open */
        }
        setLocked(true);
        setImmersive(false);
        setChapters((list) => list.map((row) => (row ? Object.assign({}, row, { content: '' }) : row)));
        setChapter(null);
        setDialog(null);
      };
      // Sealing has its own deadline: a 30 MB library on a slow disk may take a
      // while, but it may not hold the lock screen back for ever.
      // Returns {done,failed}, or -1 when the deadline fired. A10: a plain
      // count could not tell a completed seal from a partial one.
      const sealWithDeadline = (ms) => new Promise((resolve) => {
        let settled = false;
        const finish = (value) => {
          if (settled) return;
          settled = true;
          resolve(value);
        };
        const timer = setTimeout(() => finish(-1), ms);
        Promise.resolve(NW.db.encryptAllStrict()).then(
          (report) => {
            clearTimeout(timer);
            finish(report && typeof report === 'object'
              ? { done: Number(report.done) || 0, failed: Number(report.failed) || 0 }
              : { done: Number(report) || 0, failed: 0 });
          },
          () => {
            clearTimeout(timer);
            finish(-1);
          },
        );
      });
      const bail = setTimeout(dropKey, 6000);
      try {
        await flushEditor();
        await snapshotVersion();
        let sealed = 0;
        let sealFailed = 0;
        if (settings.encryption && NW.crypto.isUnlocked && NW.crypto.isUnlocked()) {
          const report = await sealWithDeadline(4000);
          if (report === -1) {
            sealFailed = -1;
          } else {
            sealed = report.done;
            sealFailed = report.failed;
          }
        }
        dropKey();
        if (sealFailed === -1) {
          pushToast('加密正文超时，已先上锁；解锁后请再次上锁以完成加密', 'warn');
        } else if (sealFailed > 0) {
          pushToast('有 ' + sealFailed + ' 段正文未能加密，已上锁；解锁后请重试', 'error');
        } else if (sealed > 0) {
          pushToast('已加密 ' + sealed + ' 段正文并上锁', 'ok');
        }
      } catch (err) {
        // Even a failing flush ends in the locked state: the key outlives no error.
        dropKey();
        pushToast(errText(err, '锁定失败'), 'error');
      }
    }, [flushEditor, snapshotVersion, pushToast, settings.encryption]);

    /**
     * Password just configured (from the lock dialog or Settings). Turn on
     * at-rest encryption, seal everything currently stored, then immediately
     * enter the locked state — otherwise "set a password" leaves the studio
     * wide open, which is exactly what users do not expect.
     */
    const lockAfterSetup = useCallback(
      async (password) => {
        // Persist the buffered body *before* the key goes away; afterwards the
        // editor's unmount flush is plaintext and db refuses it on purpose.
        // R99: awaited so encryptAll cannot read the row before this write lands.
        await flushEditor();
        await snapshotVersion();
        if (password != null) await NW.crypto.setPassword(password);
        await applySettings({ lockEnabled: true, encryption: true });
        let sealed = 0;
        try {
          const report = await NW.db.encryptAllStrict();
          sealed = report.done;
          if (report.failed > 0) {
            // A10: the key is about to drop, so a partial seal must be surfaced
            // now — reporting a clean count would hide plaintext on disk.
            pushToast('有 ' + report.failed + ' 段正文未能加密，解锁后请重新上锁', 'error');
          }
        } catch (err) {
          pushToast(errText(err, '正文加密失败'), 'error');
        }
        setChapters((list) => list.map((row) => (row ? Object.assign({}, row, { content: '' }) : row)));
        setChapter(null);
        NW.crypto.lock();
        setLockHasPassword(true);
        setLocked(true);
        setDialog(null);
        return sealed;
      },
      [applySettings, flushEditor, snapshotVersion, pushToast],
    );

    /** Turns at-rest encryption on/off for existing rows (requires unlocked). */
    const toggleEncryption = useCallback(
      async (on) => {
        if (!NW.crypto || !NW.crypto.hasPassword || !(await NW.crypto.hasPassword())) {
          pushToast('请先设置密码', 'warn');
          return false;
        }
        if (!NW.crypto.isUnlocked || !NW.crypto.isUnlocked()) {
          pushToast('已锁定，请先解锁', 'warn');
          return false;
        }
        await applySettings({ encryption: !!on });
        let report;
        try {
          report = on ? await NW.db.encryptAllStrict() : await NW.db.decryptAllStrict();
        } catch (err) {
          // The flag was set optimistically above; a failed rewrite must not
          // leave the settings claiming a state the rows are not in (A10).
          await applySettings({ encryption: !on });
          pushToast(errText(err, on ? '加密正文失败' : '还原正文失败'), 'error');
          return false;
        }
        await refreshChapters();
        if (report.failed > 0) {
          if (!on) {
            // Rows that cannot be opened must stay sealed: a later plaintext save
            // would overwrite the only readable copy.
            await applySettings({ encryption: true });
            pushToast('有 ' + report.failed + ' 段正文无法解密，已保持加密开启', 'error');
            return false;
          }
          pushToast('有 ' + report.failed + ' 段正文未能加密；下次上锁时会重试', 'error');
          return true;
        }
        pushToast(on ? '已加密 ' + report.done + ' 段正文' : '已还原 ' + report.done + ' 段正文为明文', 'ok');
        return true;
      },
      [applySettings, refreshChapters, pushToast],
    );

    const unlock = useCallback(
      async (password) => {
        try {
          const ok = await NW.crypto.unlock(password);
          if (!ok) return false;
          const data = await loadAll();
          if (data) {
            const initial = pickInitial(data);
            setActiveNovelId(initial.novelId == null ? null : initial.novelId);
            setActiveChapterId(initial.chapter ? initial.chapter.id : null);
            setChapter(initial.chapter || null);
          }
          setLocked(false);
          setSaveState('saved');
          return true;
        } catch (err) {
          pushToast(errText(err, '解锁失败'), 'error');
          return false;
        }
      },
      [loadAll, pickInitial, pushToast],
    );

    // F1：无密码时的锁屏引导态用到的出口。doLock 正常情况下已经在前面
    // 分流到「设置密码」对话框，这里兜底：返回书房（重新载入正文），或者
    // 先离开引导态再打开设置密码对话框。
    const leavePasswordlessLock = useCallback(async () => {
      setLockHasPassword(true);
      try {
        const data = await loadAll();
        if (data) {
          const initial = pickInitial(data);
          setActiveNovelId(initial.novelId == null ? null : initial.novelId);
          setActiveChapterId(initial.chapter ? initial.chapter.id : null);
          setChapter(initial.chapter || null);
          setSaveState('saved');
        }
      } catch (err) {
        pushToast(errText(err, '重新载入失败'), 'error');
      }
      setLocked(false);
      setImmersive(false);
    }, [loadAll, pickInitial, pushToast]);

    const setupPasswordFromLock = useCallback(async () => {
      await leavePasswordlessLock();
      setDialog({ kind: 'lockSetup' });
    }, [leavePasswordlessLock]);

    // R206: the idle scheduler reads settings through a ref and the lock routine
    // through another one, so the timer is built once per unlocked session. The
    // old effect listed every setting in its dependency array, which tore the
    // timer down and built a fresh one on each settings write — the countdown
    // looked alive while never reaching zero.
    const lockSettingsRef = useRef(settings);
    const doLockRef = useRef(doLock);
    const lockAgeRef = useRef(0);
    // R238: sealing takes a while; without this a second wake/tick 1.1s later
    // could start a parallel doLock and double-seal the same rows.
    const lockingRef = useRef(false);

    useEffect(() => {
      lockSettingsRef.current = settings;
    }, [settings]);

    useEffect(() => {
      doLockRef.current = doLock;
    }, [doLock]);

    const wantAutoLock = useCallback(() => {
      try {
        const live = lockSettingsRef.current || {};
        const minutes = Number(live.autoLockMinutes) || 0;
        if (!live.lockEnabled || minutes <= 0) return false;
        if (!NW.crypto || !NW.crypto.autoLocked) return false;
        return !!NW.crypto.autoLocked(minutes);
      } catch (err) {
        return false;
      }
    }, []);

    // Deduped lock request: a wake event, an idle tick and the first keystroke
    // after a sleep can all fire within the same second, and running the flush +
    // seal three times at once is how a library gets double-sealed.
    const requestLock = useCallback(() => {
      const now = Date.now();
      if (lockingRef.current) return;
      if (now - lockAgeRef.current < 1000) return;
      lockAgeRef.current = now;
      lockingRef.current = true;
      setLocking(true);
      Promise.resolve(doLockRef.current && doLockRef.current())
        .catch(() => {})
        .finally(() => {
          lockingRef.current = false;
          setLocking(false);
        });
    }, []);

    const touchActivity = useCallback(() => {
      const now = Date.now();
      if (now - lastTouchRef.current < 4000) return;
      lastTouchRef.current = now;
      // R118/R206: check the clock BEFORE refreshing it. Otherwise the first
      // mouse move after a long sleep forgives the expired session, and the
      // studio (which is exactly where the user just came back to) never locks.
      if (wantAutoLock()) {
        requestLock();
        return;
      }
      if (NW.crypto && NW.crypto.touch) NW.crypto.touch();
    }, [wantAutoLock, requestLock]);

    useEffect(() => {
      if (!ready || locked) return undefined;
      const check = () => {
        if (wantAutoLock()) requestLock();
      };
      // Chromium freezes or aggressively throttles timers in a minimised window,
      // so the tick alone is not enough: waking the window re-checks immediately.
      const onWake = () => {
        check();
      };
      // R238: one second, not five. The old tick could be up to five seconds
      // late, which is long enough to read a paragraph before the lock lands.
      const timer = setInterval(check, 1000);
      document.addEventListener('visibilitychange', onWake);
      window.addEventListener('focus', onWake);
      window.addEventListener('pageshow', onWake);
      return () => {
        clearInterval(timer);
        document.removeEventListener('visibilitychange', onWake);
        window.removeEventListener('focus', onWake);
        window.removeEventListener('pageshow', onWake);
      };
    }, [ready, locked, wantAutoLock, requestLock]);

    // Global shortcut: Ctrl/Cmd+Shift+L locks the studio.
    useEffect(() => {
      const onKey = (ev) => {
        if (!(ev.ctrlKey || ev.metaKey) || !ev.shiftKey) return;
        if (String(ev.key || '').toLowerCase() !== 'l') return;
        ev.preventDefault();
        ev.stopPropagation();
        if (locked) return;
        doLock();
      };
      window.addEventListener('keydown', onKey, true);
      return () => window.removeEventListener('keydown', onKey, true);
    }, [locked, doLock]);

    // Global shortcut: Ctrl/Cmd+\ shows or hides the chapter shelf. It is the
    // keyboard twin of the restore handle, so a collapsed shelf can never trap
    // the panel in a state without a way back.
    useEffect(() => {
      const onKey = (ev) => {
        if (!(ev.ctrlKey || ev.metaKey) || ev.shiftKey || ev.altKey) return;
        if (ev.key !== '\\' && ev.code !== 'Backslash') return;
        ev.preventDefault();
        ev.stopPropagation();
        if (locked) return;
        setShelfOpen((open) => !open);
      };
      window.addEventListener('keydown', onKey, true);
      return () => window.removeEventListener('keydown', onKey, true);
    }, [locked]);

    // Warn before closing the page with unsaved text.
    useEffect(() => {
      const onBeforeUnload = (ev) => {
        if (saveState !== 'saved' && saveState !== 'error') {
          ev.preventDefault();
          ev.returnValue = '';
        }
      };
      window.addEventListener('beforeunload', onBeforeUnload);
      return () => window.removeEventListener('beforeunload', onBeforeUnload);
    }, [saveState]);

    // ---------------------------------------------------------- immersive ----
    /**
     * Ask the browser for real fullscreen. Must be called straight from a user
     * gesture (the toolbar click), otherwise Chromium rejects the request.
     * Every failure path is swallowed: fullscreen is a bonus, the immersive
     * layout works without it.
     */
    const enterFullscreen = useCallback(() => {
      try {
        const el = rootRef.current || document.documentElement;
        const fn = el && (el.requestFullscreen || el.webkitRequestFullscreen);
        if (typeof fn === 'function') {
          const ret = fn.call(el);
          if (ret && typeof ret.catch === 'function') ret.catch(() => {});
        }
      } catch (err) {
        /* fullscreen denied — immersive layout alone is enough */
      }
    }, []);

    const exitFullscreen = useCallback(() => {
      try {
        if (document.fullscreenElement || document.webkitFullscreenElement) {
          const fn = document.exitFullscreen || document.webkitExitFullscreen;
          if (typeof fn === 'function') {
            const ret = fn.call(document);
            if (ret && typeof ret.catch === 'function') ret.catch(() => {});
          }
        }
      } catch (err) {
        /* ignore */
      }
    }, []);

    /**
     * Immersive mode = fullscreen + typewriter, per the product requirement.
     * The writing surface keeps the user's own typewriter preference if it is
     * already on; turning immersive on always switches typewriter on, and
     * leaving immersive does not switch it back off (the user may want it).
     */
    const enterImmersive = useCallback(() => {
      if (chapterRef.current == null) return;
      setImmersive(true);
      // Immersive is a writing surface: coming from the home screen has to land
      // in the editor, otherwise the fullscreen canvas would be blank.
      setView('write');
      enterFullscreen();
      if (!settings.typewriter) applySettings({ typewriter: true });
      // Immersive has no visible chrome by design, so the way out is announced
      // once through the existing toast channel instead of a permanent bar.
      // R43 ②: name the new chord too — Esc was the only way out before.
      pushToast('已进入沉浸模式 · Esc 或 Ctrl+Shift+M 退出', 'info');
    }, [applySettings, enterFullscreen, pushToast, settings.typewriter]);

    const exitImmersive = useCallback(() => {
      setImmersive(false);
      exitFullscreen();
    }, [exitFullscreen]);

    const toggleImmersive = useCallback(() => {
      if (immersiveRef.current) exitImmersive();
      else enterImmersive();
    }, [enterImmersive, exitImmersive]);

    /**
     * R137: 开卷。
     *
     * 阅读页要的是整扇窗的宽度——两页并排、每页两栏，窄一点就掉成单栏。
     * `.nw-root` 在容器查询里带 `container-type`，`position:fixed` 会以它
     * 为包含块（见 62-read.js 顶部注释），所以开卷时给它挂 `nw-reading`
     * （`.nw-root.nw-reading{position:fixed;inset:0}`），整块面板提到视口上；
     * 关卷摘掉，写作面原样落回去。
     *
     * `startId` 是从目录点进来的那一章：不动编辑器的当前章，只决定翻开的
     * 是书里的哪一页（R129）。
     */
    const openRead = useCallback((startId, startPage) => {
      setDockOpen(false);
      // 大纲页和阅读页互斥：两套整屏覆盖叠在一起，Esc 归属和滚动都会被抢。
      setOutlineOpen(false);
      setOutlineAt(null);
      setCharactersOpen(false);
      setCharactersAt(null);
      // R174：先把宿主顶上那一条量下来写进 CSS 变量——此刻 root 还在正常
      // 布局里，rect.top 就是宿主给面板留的位置；等类加上再量就只剩 0 了。
      const rootEl = rootRef.current;
      if (rootEl) {
        try {
          rootEl.style.setProperty('--nw-chrome-top', hostChromeTop(rootEl) + 'px');
        } catch (err) {
          /* 量不到就不设，CSS 回落 0，与 R173 的表现一致 */
        }
      }
      setReadAt(startId == null ? null : startId);
      setReadPageAt(startPage == null ? null : startPage);
      setReadOpen(true);
      // R173：开卷就是进「沉浸」——书架与状态栏不渲染、坞淡下去，整块面板
      // 只剩书。但**不**向浏览器要全屏：沉浸与全屏是两件事，这里只要前者。
      // 记账用 readImmersiveRef：本来就在沉浸写作里的人，关卷时不该被赶出去。
      if (!immersiveRef.current) {
        readImmersiveRef.current = true;
        setImmersive(true);
      }
    }, []);

    /** R173：关卷，并把我替用户打开的那层沉浸还回去。 */
    const closeRead = useCallback(() => {
      setReadOpen(false);
      setReadAt(null);
      setReadPageAt(null);
      if (readImmersiveRef.current) {
        readImmersiveRef.current = false;
        setImmersive(false);
      }
    }, []);

    /**
     * R243：开大纲工作台（方案 A）。
     *
     * `novelId` 缺省 = 当前打开的书；`chapterId` 缺省 = 不定位，给了就把那一条
     * 大纲选中、祖先全展开——「从正文进大纲」要落在正在写的这一章上，否则
     * 「大纲」和「正文」还是两套互不相干的目录。
     *
     * 和开卷一样先量宿主顶上那一条再挂类：`.nw-root` 平时是宿主塞给它的那一列，
     * 直接 fixed inset:0 会钻到宿主菜单栏底下。
     */
    const openOutline = useCallback((novelId, chapterId) => {
      setDockOpen(false);
      setOutlineOpen(false); // 先落一次，避免同一帧里带着旧 key 重挂
      setCharactersOpen(false);
      setCharactersAt(null);
      const rootEl = rootRef.current;
      if (rootEl) {
        try {
          rootEl.style.setProperty('--nw-chrome-top', hostChromeTop(rootEl) + 'px');
        } catch (err) {
          /* 量不到就不设，CSS 回落 0 */
        }
      }
      const target = novelId == null ? activeNovelId : novelId;
      // 大纲是「一本书的」，书都没有就没有可画的树；比起开一张空页面，
      // 直接说清楚缺什么。
      if (target == null) {
        pushToast('先打开一本书，再看它的大纲', 'warn');
        return;
      }
      setOutlineAt({
        novelId: String(target),
        chapterId: chapterId == null ? null : String(chapterId),
      });
      setOutlineOpen(true);
    }, [activeNovelId, pushToast]);

    const closeOutline = useCallback(() => {
      setOutlineOpen(false);
      setOutlineAt(null);
    }, []);

    /**
     * R246 · C2：开人物档案整屏页。
     *
     * `chapterId` 是从某一章的编辑页进来时带的那一章：列表可以筛「本章出场」，
     * 新日志默认记在这一章上。和别的整屏层互斥，理由同 openRead。
     */
    const openCharacters = useCallback((novelId, chapterId, novelTitle) => {
      setDockOpen(false);
      const target = novelId == null ? activeNovelId : novelId;
      if (target == null) {
        pushToast('先打开一本书，再看它的人物', 'warn');
        return;
      }
      setReadOpen(false);
      setReadAt(null);
      setReadPageAt(null);
      setOutlineOpen(false);
      setOutlineAt(null);
      // 和开大纲一样：挂 fixed 之前先量宿主顶上那一条，否则会钻到菜单栏底下。
      const rootEl = rootRef.current;
      if (rootEl) {
        try {
          rootEl.style.setProperty('--nw-chrome-top', hostChromeTop(rootEl) + 'px');
        } catch (err) {
          /* 量不到就不设，CSS 回落 0 */
        }
      }
      setCharactersAt({
        novelId: String(target),
        chapterId: chapterId == null ? null : String(chapterId),
        title: novelTitle == null ? '' : String(novelTitle),
      });
      setCharactersOpen(true);
    }, [activeNovelId, pushToast]);

    const closeCharacters = useCallback(() => {
      setCharactersOpen(false);
      setCharactersAt(null);
    }, []);

    /**
     * R243：把「宿主顶上那一条」常驻写进 `--nw-chrome-top`。
     *
     * 以前只有开卷那一刻量一次，于是任何别的整屏层（并排校样）都拿不到这个值，
     * 只能写 inset:0，结果盖住宿主的顶栏。这里在挂载、窗口尺寸变化、以及宿主
     * 外壳晚一帧落位之后各量一次；root 自己已经是 fixed（正在读 / 正在看大纲）
     * 时不回写——那一刻 rect.top 就是变量本身，再量会把旧值锁死。
     */
    useEffect(() => {
      const apply = () => {
        const el = rootRef.current;
        if (!el) return;
        try {
          if (getComputedStyle(el).position === 'fixed') return;
        } catch (err) {
          /* 读不到样式就照常量，反正 hostChromeTop 自己会兜底 */
        }
        try {
          el.style.setProperty('--nw-chrome-top', hostChromeTop(el) + 'px');
        } catch (err) {
          /* 量不到就不设，CSS 回落 0 */
        }
      };
      apply();
      const timer = window.setTimeout(apply, 400);
      window.addEventListener('resize', apply);
      return () => {
        window.removeEventListener('resize', apply);
        window.clearTimeout(timer);
      };
    }, []);

    // Escape leaves immersive mode (and the browser's own fullscreen Esc works
    // too — listen to fullscreenchange so the two stay in sync).
    useEffect(() => {
      if (!immersive) return undefined;
      // R44: the reading view is stacked above the writing surface and owns
      // Escape while it is open — Esc should close the pages, not the room.
      if (readOpen) return undefined;
      const onKey = (ev) => {
        if (ev.key !== 'Escape' || ev.defaultPrevented) return;
        // A dialog on top owns Escape; only leave immersive when nothing is
        // stacked above the writing surface.
        if (dialog || modalReq) return;
        // R41 ①: this listener runs in the capture phase, i.e. BEFORE React's
        // own onKeyDown reaches the chapter heading, so preventedDefault cannot
        // be the test there. Escape inside the heading means "cancel the
        // rename", never "leave the room".
        const t = ev.target;
        if (t && typeof t.closest === 'function' && t.closest('.nw-chaptertitle')) return;
        exitImmersive();
      };
      const onFsChange = () => {
        try {
          if (!document.fullscreenElement && !document.webkitFullscreenElement) {
            // The user pressed the browser's Escape: drop immersive layout too.
            if (immersiveRef.current) setImmersive(false);
          }
        } catch (err) {
          /* ignore */
        }
      };
      window.addEventListener('keydown', onKey, true);
      document.addEventListener('fullscreenchange', onFsChange);
      document.addEventListener('webkitfullscreenchange', onFsChange);
      return () => {
        window.removeEventListener('keydown', onKey, true);
        document.removeEventListener('fullscreenchange', onFsChange);
        document.removeEventListener('webkitfullscreenchange', onFsChange);
      };
    }, [immersive, dialog, modalReq, exitImmersive, readOpen]);

    // R44: the pages only make sense for a book. If the active book goes away
    // (deleted, restored snapshot), drop the overlay instead of leaving it up
    // over an empty workspace.
    useEffect(() => {
      if (!activeNovelId && readOpen) {
        closeRead();
      }
    }, [activeNovelId, readOpen, closeRead]);

    // R174: 窗口缩放、宿主在普通/全屏之间切换，都会改顶上那一条的高度——
    // 阅读期间跟着重量一次。量父容器而不是 root 自己：此刻 root 已经 fixed，
    // 它的 rect.top 就是变量值本身，量不出新东西。
    useEffect(() => {
      if (!readOpen) return undefined;
      const el = rootRef.current;
      if (!el) return undefined;
      const sync = () => {
        try {
          el.style.setProperty('--nw-chrome-top', hostChromeTop(el) + 'px');
        } catch (err) {
          /* ignore */
        }
      };
      sync();
      window.addEventListener('resize', sync);
      return () => window.removeEventListener('resize', sync);
    }, [readOpen]);

    // R43 ②: a keyboard way into and out of immersive mode.
    //
    // Two spellings on purpose. F11 is what every fullscreen thing uses, but a
    // browser owns that key and never lets a page cancel it, so it only works
    // when the host swallows the press first; Ctrl/Cmd+Shift+M sits next to the
    // existing Ctrl+Shift+L (lock) and Ctrl+\ (shelf) and is the one that is
    // guaranteed to arrive. G7：这里以前是 Ctrl/Cmd+Shift+F，但那是编辑器
    // 「全书搜索」的快捷键（60-editor 的 onKeyDown）；window 捕获阶段先
    // preventDefault+stopPropagation 会把它整个吞掉，所以沉浸模式改用 M，
    // 把 Ctrl/Cmd+Shift+F 完整留给全书搜索。Leaving is never blocked on a
    // chapter being open — otherwise a closed chapter would strand the user in
    // a chrome-less room.
    useEffect(() => {
      const onKey = (ev) => {
        const chord = (ev.ctrlKey || ev.metaKey) && ev.shiftKey && !ev.altKey
          && String(ev.key || '').toLowerCase() === 'm';
        const plain = ev.key === 'F11' && !ev.ctrlKey && !ev.metaKey && !ev.shiftKey && !ev.altKey;
        if (!chord && !plain) return;
        // P2-9: 先判断能不能进 / 退，再吞键。以前先 preventDefault 再在锁屏或
        // 无章节时 return —— 浏览器里 F11 就这样被这次按键吃掉，却什么都没发生。
        if (locked) return;
        if (!immersiveRef.current && chapterRef.current == null) return;
        ev.preventDefault();
        ev.stopPropagation();
        toggleImmersive();
      };
      window.addEventListener('keydown', onKey, true);
      return () => window.removeEventListener('keydown', onKey, true);
    }, [locked, toggleImmersive]);

    // ------------------------------------------------- host sidebar auto-hide --
    /**
     * Entering the studio should give the writing surface the whole window, so
     * the host's own left sidebar is collapsed once per session.
     *
     * The layout service exposes `toggleSidebar()` but *no* getter — sidebar
     * width lives in an unexported root store. The only readable signal is the
     * frame's `data-sidebar-collapsed` attribute (rendered by the layout
     * package's AppFrame), so we read the DOM to avoid toggling a sidebar that
     * is already closed and re-opening it by accident.
     *
     * Guarded by sessionStorage so it happens once per session instead of on
     * every panel switch — re-collapsing on each entry would be hostile to
     * anyone who deliberately opened it again.
     */
    const collapseHostSidebar = useCallback(() => {
      let seen = false;
      try {
        seen = sessionStorage.getItem(LS_SIDEBAR_AUTO) === '1';
      } catch (err) {
        /* private mode: fall through and try once per mount */
      }
      if (seen) return;
      // R40: resolve the service *before* burning the once-per-session flag.
      // The old order marked the session as handled even when `layout` was not
      // there yet, so a boot that lost the race never auto-collapsed at all.
      const layout = NW.layoutService();
      if (!layout || typeof layout.toggleSidebar !== 'function') return;
      try {
        sessionStorage.setItem(LS_SIDEBAR_AUTO, '1');
      } catch (err) {
        /* ignore */
      }
      let collapsed = false;
      try {
        collapsed = !!document.querySelector(SIDEBAR_COLLAPSED_SELECTOR);
      } catch (err) {
        collapsed = false;
      }
      if (collapsed) return;
      try {
        layout.toggleSidebar();
      } catch (err) {
        /* ignore — layout unavailable */
      }
    }, []);

    /**
     * Manual toggle for the host sidebar. Collapsing removes the rail entirely
     * on Windows (the shell renders a zero-width track when the window carries
     * a native titlebar), which would strand the user without a visible way
     * back to the other panels — so this button lives in our own toolbar and
     * is always reachable while the studio is open.
     */
    const toggleHostSidebar = useCallback(() => {
      const layout = NW.layoutService();
      if (!layout || typeof layout.toggleSidebar !== 'function') {
        // R40: say so. A button that swallows the failure is indistinguishable
        // from a broken button, which is exactly how this one got reported.
        pushToast('宿主侧边栏服务暂不可用，请稍后再试', 'error');
        return;
      }
      try {
        layout.toggleSidebar();
        // The frame attribute is rendered synchronously by React, so a rAF is
        // enough to read the post-toggle state for the toast text.
        const done = () => {
          let nowCollapsed = false;
          try {
            nowCollapsed = !!document.querySelector(SIDEBAR_COLLAPSED_SELECTOR);
          } catch (err) {
            nowCollapsed = false;
          }
          pushToast(nowCollapsed ? '已收起宿主左侧栏' : '已展开宿主左侧栏', 'info');
        };
        if (typeof requestAnimationFrame === 'function') requestAnimationFrame(done);
        else setTimeout(done, 16);
      } catch (err) {
        pushToast('宿主侧边栏切换失败', 'error');
      }
    }, [pushToast]);

    useEffect(() => {
      if (!ready || locked) return;
      collapseHostSidebar();
    }, [ready, locked, collapseHostSidebar]);


    // ------------------------------------------------------------- export ---
    /**
     * Builds the payload the host's `export.build` expects. `options.target`
     * narrows the export to one chapter (`{kind:'chapter'}`, used by the
     * per-chapter "⋯" menu); otherwise the whole active novel is exported.
     *
     * The closing signature (`options.appendText`) is passed through as
     * `options.appendText` on the host side, which knows how to append it to
     * docx/epub/txt respectively — see docs/CONTRACT-R3.md §10.
     */
    const exportNow = useCallback(
      async (options) => {
        const opts = options || {};
        const target = opts.target && (opts.target.kind === 'chapter' || opts.target.kind === 'novel') ? opts.target : null;
        const chapterTarget = target && target.kind === 'chapter' ? target : null;
        const targetNovel =
          target && target.kind === 'novel'
            ? novels.filter((n) => n && String(n.id) === String(target.id))[0] || null
            : chapterTarget && chapterTarget.novelId != null
              ? novels.filter((n) => n && String(n.id) === String(chapterTarget.novelId))[0] || null
              : null;
        // A2: 书卡/章节菜单的「导出」带的是被点的那一部书，而不是当前打开的
        // 那一部。以前这里无条件用 activeNovelId 和它的整本章节，于是点 A 书
        // 的导出会得到 B 书。
        const novelId0 = targetNovel ? targetNovel.id : activeNovelId;
        let novelId = novelId0;
        let novel = targetNovel || novels.filter((n) => n && String(n.id) === String(activeNovelId))[0] || {};
        if (novelId == null) {
          pushToast('请先选择一部小说', 'error');
          return;
        }
        if (target && target.kind === 'novel' && !targetNovel) {
          pushToast('找不到要导出的作品', 'error');
          return;
        }
        const format = String(opts.format || settings.exportFormat || 'docx');
        setBusy('正在导出…');
        // R207: two honest states — no total is known while the host builds the
        // document, so the strip slides instead of inventing a percentage.
        reportProgress('正在整理章节…', 0, 0);
        try {
          // R99: the autosave debounce means the chapter row can lag the buffer
          // by a second; exporting without this produced files missing the last
          // sentence the author typed.
          // F7：flushEditor 返回 false 表示当前章的保存失败，库里还是旧内容；
          // 这时必须中止导出并说明原因，不能继续导出旧文再提示「导出完成」。
          const flushed = await flushEditor();
          if (!flushed) {
            pushToast('正文还没有保存成功，已停止导出，请稍后重试', 'error');
            return;
          }
          // A2: 章节目标可能来自另一本书，而导出对话框只回传 {kind,id,title}。
          // 用它自己的行把 novelId 纠正回来，否则会拿当前书去查、查不到就报
          // 「找不到要导出的章节」。
          if (chapterTarget && chapterTarget.id != null) {
            const own = await NW.db.getChapter(chapterTarget.id).catch(() => null);
            if (own && own.novelId != null && String(own.novelId) !== String(novelId)) {
              const ownBook = novels.filter((n) => n && String(n.id) === String(own.novelId))[0];
              if (ownBook) {
                novelId = ownBook.id;
                novel = ownBook;
              }
            }
          }
          // 定稿 wins: the row carries the chosen version's text when one is
          // selected, and the live buffer only for chapters without one.
          const rows = await NW.db.listChaptersForOutput(novelId);
          let chapters = (rows || [])
            .filter((row) => row && row.id)
            .map((row, index) => ({
              title: row.title || NW.t('章节') + ' ' + (index + 1),
              content: String(row.content || ''),
            }));
          if (chapterTarget && chapterTarget.id != null) {
            const hit = (rows || []).filter((row) => row && String(row.id) === String(target.id))[0];
            if (!hit) {
              pushToast('找不到要导出的章节', 'error');
              return;
            }
            chapters = [{ title: hit.title || NW.t('章节'), content: String(hit.content || '') }];
          }
          const payload = {
            title: chapterTarget ? chapterTarget.title || novel.title || '未命名小说' : novel.title || '未命名小说',
            author: opts.includeMeta === false ? '' : novel.author || '',
            chapters: chapters,
          };
          const hostOptions = Object.assign({}, opts.options || {});
          if (opts.appendOn !== false && opts.appendText) {
            hostOptions.appendText = String(opts.appendText).slice(0, 8000);
          }
          await NW.io.exportProject(payload, format, hostOptions);
          clearProgress();
          pushToast('导出完成', 'ok');
          setDialog(null);
        } catch (err) {
          clearProgress();
          pushToast(errText(err, '导出失败'), 'error');
        } finally {
          // R207: also covers the early returns (missing chapter, missing novel)
          // — the strip must never outlive the job it describes.
          clearProgress();
          if (aliveRef.current) setBusy('');
        }
      },
      [novels, activeNovelId, settings.exportFormat, pushToast, flushEditor, reportProgress, clearProgress],
    );

    /**
     * R35 ②: 一键导出所有书籍. The in-memory chapter list only covers the active
     * novel, so every other book is read chapter by chapter here; the host then
     * builds all the documents and hands back one zip.
     */
    const exportAllNow = useCallback(
      async (options) => {
        const opts = options || {};
        const books = novels.filter(Boolean);
        if (books.length === 0) {
          pushToast('还没有作品可导出', 'error');
          return;
        }
        const format = String(opts.format || settings.exportFormat || 'docx');
        setBusy('正在导出全部作品…');
        // R207: this one has a real total — every book is read chapter by
        // chapter here, and that is where the wait actually is.
        reportProgress('正在读取 0 / ' + books.length + ' 部', 0, books.length);
        try {
          // F7：同上，当前章没保存成功时不能拿旧文导出全部作品。
          const flushed = await flushEditor();
          if (!flushed) {
            pushToast('正文还没有保存成功，已停止导出，请稍后重试', 'error');
            return;
          }
          const payloads = [];
          for (const novel of books) {
            const rows = await NW.db.listChaptersForOutput(novel.id);
            payloads.push({
              title: novel.title || '未命名小说',
              author: opts.includeMeta === false ? '' : novel.author || '',
              chapters: (rows || [])
                .filter((row) => row && row.id)
                .map((row, index) => ({
                  title: row.title || NW.t('章节') + ' ' + (index + 1),
                  content: String(row.content || ''),
                })),
            });
            // Paint between books: a 40-book library used to sit on one frozen
            // frame until every chapter had been read.
            reportProgress('正在读取 ' + payloads.length + ' / ' + books.length + ' 部', payloads.length, books.length);
            await yieldFrame();
          }
          const hostOptions = Object.assign({}, opts.options || {});
          if (opts.appendOn !== false && opts.appendText) {
            hostOptions.appendText = String(opts.appendText).slice(0, 8000);
          }
          // R207: the host builds + zips every document here; no total to show.
          reportProgress('正在生成并打包 ' + payloads.length + ' 部…', 0, 0);
          const result = await NW.io.exportAll(payloads, format, hostOptions);
          clearProgress();
          const failed = result && Array.isArray(result.failed) ? result.failed : [];
          if (failed.length) {
            pushToast('已导出 ' + result.count + ' 部，' + failed.length + ' 部失败', 'error');
          } else {
            pushToast('已导出 ' + result.count + ' 部作品', 'ok');
          }
        } catch (err) {
          pushToast(errText(err, '导出失败'), 'error');
        } finally {
          clearProgress();
          if (aliveRef.current) setBusy('');
        }
      },
      [novels, settings.exportFormat, pushToast, flushEditor, reportProgress, clearProgress, yieldFrame],
    );

    // -------------------------------------------------------------- import --
    const importNow = useCallback(async () => {
      try {
        const files = await NW.io.pickFiles('.txt,.md,.markdown,.docx,.epub');
        if (!files || files.length === 0) return;
        setBusy('正在导入…');
        // R207: one file at a time, with its name on screen — parsing a docx and
        // writing a 300-chapter book is the slowest thing this app ever does.
        reportProgress('正在导入 0 / ' + files.length + ' 个文件', 0, files.length);
        let lastNovel = null;
        for (let i = 0; i < files.length; i += 1) {
          const name = (files[i] && (files[i].name || files[i].path)) || '';
          reportProgress('正在解析 ' + (name || '第 ' + (i + 1) + ' 个文件'), i, files.length);
          await yieldFrame();
          const parsed = await NW.io.importFile(files[i]);
          const novel = await NW.db.createNovel({ title: parsed.title || '导入的书', author: parsed.author || '' });
          const list = Array.isArray(parsed.chapters) && parsed.chapters.length
            ? parsed.chapters
            : [{ title: '正文', content: '' }];
          // R81: one transaction for the whole book. Per-chapter creation read the
          // whole chapters table every time, so a long novel made the import screen
          // freeze (O(n²)).
          if (typeof NW.db.createChapters === 'function') {
            await NW.db.createChapters(novel.id, list.map((row, j) => ({
              title: (row && row.title) || '第' + (j + 1) + '章',
              content: String((row && row.content) || ''),
            })));
          } else {
            for (let j = 0; j < list.length; j += 1) {
              const row = list[j] || {};
              const created = await NW.db.createChapter(novel.id, { title: row.title || '第' + (j + 1) + '章' });
              await NW.db.saveChapterContent(created.id, String(row.content || ''));
            }
          }
          lastNovel = novel;
          reportProgress('已导入 ' + (i + 1) + ' / ' + files.length + ' 个文件', i + 1, files.length);
          pushToast('已导入《' + (novel.title || '') + '》', 'ok');
        }
        const novelRows = await refreshNovels();
        const chapterRows = await refreshChapters();
        if (lastNovel && aliveRef.current) {
          const first = (chapterRows || []).filter((row) => row && String(row.novelId) === String(lastNovel.id))[0];
          setActiveNovelId(lastNovel.id);
          setActiveChapterId(first ? first.id : null);
          setChapter(first || null);
          if (!novelRows || novelRows.length === 0) setNovels([]);
        }
      } catch (err) {
        pushToast(errText(err, '导入失败'), 'error');
      } finally {
        clearProgress();
        if (aliveRef.current) setBusy('');
      }
    }, [refreshNovels, refreshChapters, pushToast, reportProgress, clearProgress, yieldFrame]);

    // ----------------------------------------------------------- callbacks --
    const getEditorText = useCallback(() => {
      const api = editorRef.current;
      if (api && typeof api.getContent === 'function') {
        try {
          const value = api.getContent();
          if (value != null) return String(value);
        } catch (err) {
          /* fall through to the stored copy */
        }
      }
      return String((chapterRef.current && chapterRef.current.content) || '');
    }, []);

    const registerEditor = useCallback((api) => {
      editorRef.current = api || null;
    }, []);

    const onSelectionChange = useCallback((sel) => {
      setSelection(sel || null);
    }, []);

    // Chapters of the active novel (memoised: shelf receives a stable array).
    const activeNovel = useMemo(
      () => novels.filter((n) => n && String(n.id) === String(activeNovelId))[0] || null,
      [novels, activeNovelId],
    );

    // R44: the reading view takes the whole book, and its body is memoised on
    // this array — a fresh `filter()` on every App render would defeat that and
    // re-split every paragraph of the manuscript on every keystroke.
    const readChapters = useMemo(
      () => chapters.filter((row) => row && String(row.novelId) === String(activeNovelId)),
      [chapters, activeNovelId],
    );

    // R129：另一本书的「读整本」——章节到位后再开卷，否则会读到上一本书。
    // 这个 effect 必须排在 readChapters 之后：依赖数组在 render 时就求值。
    useEffect(() => {
      const pending = readPendingRef.current;
      if (!pending) return;
      if (String(pending.novelId) !== String(activeNovelId)) return;
      if (!readChapters.length) {
        readPendingRef.current = null;
        pushToast('这本书还没有章节，先新建一章。', 'warn');
        return;
      }
      readPendingRef.current = null;
      // R183: reopening a book lands on the chapter where it was left, not
      // always at page one.
      const remembered = readLastChapterOf(pending.novelId);
      const first =
        readChapters.find((row) => row && String(row.id) === String(remembered)) ||
        readChapters[0];
      const rememberedPage =
        remembered && first && String(first.id) === String(remembered)
          ? readLastPageOf(pending.novelId)
          : null;
      openRead(first ? first.id : null, rememberedPage);
    }, [activeNovelId, readChapters, openRead, pushToast]);

    // R47: annotations of the open book. Books are the unit here because the
    // reading view shows a whole book and the editor only the open chapter —
    // one array serves both, and it stays stable across App renders so the
    // reading view's paragraph memo does not thrash.
    const readMarks = useMemo(
      () => marks.filter((row) => {
        if (!row) return false;
        if (!activeNovelId) return false;
        if (row.novelId) return String(row.novelId) === String(activeNovelId);
        // Rows written before the novel id was recorded fall back to "is this
        // chapter one of ours", which is exact and needs no migration.
        const owner = chapters.filter((c) => c && String(c.id) === String(row.chapterId))[0];
        return !!owner && String(owner.novelId) === String(activeNovelId);
      }),
      [marks, chapters, activeNovelId],
    );

    // R73: the accepted suggestions of the open chapter. Keyed on the chapter,
    // because offsets only mean something inside the text they were taken from;
    // both the dock's column and the selection window read this one slice.
    const chapterRevisions = useMemo(
      () => revisions.filter((row) => row && String(row.chapterId) === String(chapter && chapter.id)),
      [revisions, chapter],
    );

    const wordCounts = useMemo(() => {
      let book = 0;
      let novelWords = 0;
      // R95: count the live text, not the stored number. The stored count is
      // only rewritten on save, so toggling 字数含标点 (or an old import that
      // used a different algorithm) left 本书/全部 on a stale total. The flag is
      // passed explicitly because NW.format's mirror is updated by an effect
      // that runs after this render.
      const options = { includePunctuation: settings.countPunctuation !== false };
      for (let i = 0; i < chapters.length; i += 1) {
        const row = chapters[i];
        if (!row) continue;
        const words =
          NW.format && typeof NW.format.chapterWordCount === 'function'
            ? NW.format.chapterWordCount(row, options)
            : Number(row.wordCount) || 0;
        book += words;
        if (activeNovelId != null && String(row.novelId) === String(activeNovelId)) novelWords += words;
      }
      return { book: book, novel: novelWords };
    }, [chapters, activeNovelId, settings.countPunctuation]);

    const chapterWords =
      chapter && NW.format && typeof NW.format.chapterWordCount === 'function'
        ? NW.format.chapterWordCount(chapter, { includePunctuation: settings.countPunctuation !== false })
        : chapter
          ? Number(chapter.wordCount) || 0
          : 0;
    // R77 (B2): 主题最终落到哪一套。手动时就是 settings.theme，自动时按系统亮暗取。
    const autoTheme = settings.themeAuto === true;
    themeAutoRef.current = autoTheme;
    const themeLight = String(settings.themeLight || '');
    // Keep the freshest light theme in a ref so the rotate closure never reads a
    // stale render value; the effect is rebuilt after a rotation, and the ref
    // makes that rebuild harmless even before settings land.
    const themeLightRef = useRef(themeLight);
    themeLightRef.current = themeLight;
    const themeRotatedAt = Number(settings.themeRotatedAt) || 0;
    const effectiveTheme = autoTheme
      ? String(settings[systemDark ? 'themeDark' : 'themeLight'] || (systemDark ? 'night' : 'claude'))
      : String(settings.theme || 'claude');
    // R269: 自动换主题（系统深浅变化 / 半小时轮换）时的「渐变」过程。
    // 支持 View Transitions 的 Chromium 走一次真正的交叉淡入：旧画面快照与
    // 新画面快照用 0.9s 溶开（时长见 96-motion.js 的 ::view-transition-* 规则），
    // 整块面板一起过渡，不会出现「壳先变色、纸后变色」的接缝。旧引擎退回
    // R135 的 CSS 慢过渡（data-theme-slow）。手动点主题不经过这里，仍然即时。
    const startThemeSlow = useCallback(() => {
      const node = rootRef.current;
      if (!node) return;
      node.setAttribute('data-theme-slow', '1');
      clearTimeout(themeSlowTimerRef.current);
      themeSlowTimerRef.current = window.setTimeout(() => {
        themeSlowTimerRef.current = 0;
        if (rootRef.current) rootRef.current.removeAttribute('data-theme-slow');
      }, 1500);
    }, []);
    const runThemeFade = useCallback(
      (mutate) => {
        let reduced = false;
        try {
          reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
        } catch (err) {
          reduced = false;
        }
        const doc = typeof document !== 'undefined' ? document : null;
        if (reduced || !doc) {
          mutate();
          return;
        }
        const node = rootRef.current;
        if (!node || typeof doc.startViewTransition !== 'function') {
          // 旧引擎：挂 1.2s 的颜色慢过渡，再换主题。
          startThemeSlow();
          mutate();
          return;
        }
        const mark = () => {
          try {
            doc.documentElement.setAttribute('data-nw-theme-vt', '1');
            return true;
          } catch (err) {
            return false;
          }
        };
        const unmark = () => {
          try {
            doc.documentElement.removeAttribute('data-nw-theme-vt');
          } catch (err) {
            /* ignore */
          }
        };
        try {
          mark();
          const transition = doc.startViewTransition(() => {
            mutate();
            // React 的乐观更新在微任务里提交，纸面/墨色的 CSS 过渡还有 120~240ms。
            // 等它们落定再让浏览器抓「新」画面：这期间页面显示的是冻结的旧快照，
            // 不会闪；随后才是 0.9s 的交叉淡入。不要用 rAF 等——更新回调挂起时
            // 渲染被浏览器抑制，rAF 不保证会来，会触发 DOM update 超时。
            return new Promise((resolve) => {
              window.setTimeout(resolve, 320);
            });
          });
          if (transition && transition.finished && typeof transition.finished.then === 'function') {
            transition.finished.then(unmark, unmark);
          } else unmark();
        } catch (err) {
          unmark();
          // 浏览器可能因文档隐藏等原因拒绝；退回 CSS 慢过渡，不能让换主题失败。
          startThemeSlow();
          mutate();
        }
      },
      [startThemeSlow],
    );
    themeFadeRef.current = runThemeFade;
    // Hand the editor/read view a settings object whose `theme` is the resolved
    // one. Identity is stable while nothing changes, so panels do not re-render
    // on every tick.
    // R196: 跟随系统 + 系统浅色时，主题在非深色主题里随机抽一套，每半小时换一次。
    // R224: 「每半小时」按墙上时钟的 :00 / :30 算，不是从面板打开那一刻起的 30 分钟
    // 倒计时。旧实现是裸 setInterval(30 * 60 * 1000)：桌面版每次重启都从零计时，而
    // 用户一天里重启好几次，于是几乎永远撞不上那个点 —— 看起来就是「根本不会换」。
    // R225: 记下「上一次换主题的时刻」，重启后若已过半小时先补换一次。
    // R228: 时间戳同时写进 settings（themeRotatedAt），不再只靠 localStorage；rotate
    // 也做了去重，避免 visibilitychange + focus 连着换两套。
    // R229: 用户要求「以本地时间为准，每到 00 或 30 就换」。上一版用 epoch 半小时边界
    // （(floor(now/H)+1)*H）——对 +08:00 恰好是整/半点，但对 +05:30 或夏令时并不是真正
    // 的本地 :00/:30；而且长 setTimeout 在窗口隐藏时会被节流，睡眠/改系统时间后还会
    // 漂。现在改成 15 秒看一次本地钟：用 Date 的本地年月日时分拼出「半小时槽」，
    // 槽一变就换一次；定时器只负责看表，不攒时间，所以睡眠、改时区、手动改表之后都
    // 能在下一跳自己纠正。切回前台 / 窗口聚焦时立即补看一次。
    const THEME_WATCH_MS = 15 * 1000;
    useEffect(() => {
      if (!autoTheme || systemDark) return undefined;
      const pool = ['claude', 'eye', 'newspaper', 'magazine'];
      const pickOne = (avoid) => {
        const rest = pool.filter((v) => v !== avoid);
        return rest[Math.floor(Math.random() * rest.length)] || pool[0];
      };
      // A missing themeLight (fresh install, or a value that is not in the pool)
      // must seed a pool colour; otherwise effectiveTheme falls back to claude and
      // the rotation never starts.
      const readLocalRotatedAt = () => {
        try {
          return Number(window.localStorage.getItem('nw.themeRotatedAt')) || 0;
        } catch (err) {
          return 0;
        }
      };
      const rememberRotated = (at) => {
        try {
          window.localStorage.setItem('nw.themeRotatedAt', String(at));
        } catch (err) {
          /* 存储不可用就当没记过；settings 里那份仍是主记录 */
        }
      };
      // Local wall-clock slot: YYYY-M-D-H:00 / :30. Using the local Date parts
      // (not epoch division) keeps :00/:30 right in +05:30 zones and across DST.
      const slotOf = (at) => {
        const d = new Date(at);
        return (
          d.getFullYear() +
          '-' +
          (d.getMonth() + 1) +
          '-' +
          d.getDate() +
          '-' +
          d.getHours() +
          (d.getMinutes() < 30 ? ':00' : ':30')
        );
      };
      let lastRotatedAt = Math.max(themeRotatedAt, readLocalRotatedAt());
      let lastSlot = lastRotatedAt ? slotOf(lastRotatedAt) : '';
      const rotate = (force) => {
        const now = Date.now();
        const slot = slotOf(now);
        // One change per local half-hour. This also collapses the duplicate
        // visibilitychange + focus callbacks that fire for the same boundary.
        if (!force && slot === lastSlot) return false;
        lastSlot = slot;
        lastRotatedAt = now;
        rememberRotated(now);
        const next = pickOne(String(themeLightRef.current || ''));
        // R135/R269: 半小时自动轮换是「换一屋子的光」，走交叉淡入而不是硬切。
        runThemeFade(() => applySettings({ themeLight: next, themeRotatedAt: now }));
        return true;
      };
      const currentLight = themeLightRef.current;
      if (!pool.includes(currentLight)) {
        // The seed colour is not a pool colour: change it now even if this slot
        // already has a timestamp, otherwise the writer sits on claude until the
        // next half-hour.
        rotate(true);
      } else if (!lastRotatedAt) {
        // A valid pool colour with no clock record: the timestamp was lost (an
        // upgrade from R225, or cleared site data), not "never rotated". Adopt
        // now instead of painting a different theme on every launch.
        lastRotatedAt = Date.now();
        lastSlot = slotOf(lastRotatedAt);
        rememberRotated(lastRotatedAt);
        applySettings({ themeRotatedAt: lastRotatedAt });
      } else if (lastSlot !== slotOf(Date.now())) {
        // Opened after a :00/:30 boundary: catch up once, then wait for the next.
        rotate();
      }
      const tick = () => {
        if (slotOf(Date.now()) !== lastSlot) rotate();
      };
      const wake = () => {
        if (document.visibilityState === 'visible') tick();
      };
      // The watcher only reads the local clock; it never accumulates time, so a
      // sleeping machine or a clock change cannot leave it waiting for the wrong
      // wall time. 15s means the change lands within a few seconds of :00/:30.
      const timer = window.setInterval(tick, THEME_WATCH_MS);
      document.addEventListener('visibilitychange', wake);
      window.addEventListener('focus', wake);
      return () => {
        window.clearInterval(timer);
        document.removeEventListener('visibilitychange', wake);
        window.removeEventListener('focus', wake);
      };
    }, [autoTheme, systemDark, themeLight, themeRotatedAt, applySettings, runThemeFade]);
    const themeSettings = useMemo(
      () => (settings.theme === effectiveTheme ? settings : Object.assign({}, settings, { theme: effectiveTheme })),
      [settings, effectiveTheme],
    );
    // R77: 今日进度。一条记录都没有时显示「今日 0 字」，不编数字。
    const todayWords = Number(dailyStats[dayKeyOf(Date.now())]) || 0;
    // R100: 目标环从同一本账推导，绝不另算一套字数。
    const dailyGoal = Math.max(0, Math.round(Number(settings.dailyGoal) || 0));

    // ------------------------------------------------------ R100 goals ------
    // Declared after `dailyGoal`: these closures read it in
    // their dependency arrays, and reading a `const` before its declaration
    // would throw on the first render.
    const editDailyGoal = useCallback(async () => {
      const answer = await NW.ui.prompt({
        title: '每日字数目标',
        label: '每天想写多少字？',
        value: String(dailyGoal || 0),
      });
      if (answer == null) return;
      const next = Math.max(0, Math.min(20000, Math.round(Number(String(answer).replace(/[^\d]/g, '')) || 0)));
      await applySettings({ dailyGoal: next });
      pushToast(next > 0 ? `每日目标：${next} 字` : '已关闭每日目标', 'ok');
    }, [applySettings, dailyGoal, pushToast]);

    const streakDays = (() => {
      const DAY = 86400000;
      const keyOf = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      let probe = new Date();
      probe = new Date(probe.getFullYear(), probe.getMonth(), probe.getDate());
      if (!(Number(dailyStats[keyOf(probe)]) > 0)) probe = new Date(probe.getTime() - DAY);
      let days = 0;
      for (let i = 0; i < 400; i += 1) {
        if (!(Number(dailyStats[keyOf(probe)]) > 0)) break;
        days += 1;
        probe = new Date(probe.getTime() - DAY);
      }
      return days;
    })();

    const openDialog = useCallback(
      (kind, extra) => {
        setDialog(Object.assign({ kind: kind }, extra || {}));
      },
      [],
    );

    /** Opens the export dialog for a whole book (`'novel'`) or one chapter. */
    const exportTarget = useCallback(
      (kind, id) => {
        let title = '';
        let novelId = null;
        if (kind === 'chapter') {
          const row = chapters.filter((c) => c && String(c.id) === String(id))[0];
          title = row ? row.title || '' : '';
          // A2: 章节可能不在当前打开的书里，导出必须带上它自己的书号。
          novelId = row && row.novelId != null ? row.novelId : activeNovelId;
        } else {
          const row = novels.filter((n) => n && String(n.id) === String(id))[0];
          title = row ? row.title || '' : '';
          novelId = id;
        }
        openDialog('export', { target: { kind: kind, id: id, title: title, novelId: novelId } });
      },
      [chapters, novels, activeNovelId, openDialog],
    );

    /** Collapses/expands the studio's own chapter tree (persisted per browser). */
    const toggleShelf = useCallback(() => {
      setShelfOpen((open) => !open);
    }, []);

    // Immersive has no chrome at all (see below), so the only affordance is a
    // transient toast when it opens — the exit itself is Esc.
    const onRootPointerMove = useCallback(
      (ev) => {
        if (typeof touchActivity === 'function') touchActivity(ev);
      },
      [touchActivity],
    );

    // ------------------------------------------------------------- render ---
    if (!ready) {
      return h('div', { className: 'nw-root' }, h('div', { className: 'nw-center' }, NW.ui.spinner('正在打开书房…')));
    }

    if (bootError) {
      return h(
        'div',
        { className: 'nw-root' },
        h(
          'div',
          { className: 'nw-center' },
          h('p', { style: { marginBottom: '10px' } }, bootError),
          NW.ui.btn({ kind: 'primary', onClick: () => window.location.reload(), children: '重新加载' }),
        ),
      );
    }

    if (locked) {
      // R113: the lock screen is the same room as the studio. Light themes get
      // the day shelf; night (or an explicit 「始终深色」) gets the lamp room.
      const lockNight = settings.lockDark === true || String(themeSettings.theme || '') === 'night';
      return h(
        'div',
        {
          className: 'nw-root',
          ref: rootRef,
          // R93: the lock screen must wear the same theme as the app behind
          // it — without data-theme it fell back to the host palette.
          // R113: 「始终深色」 pins it to night even on a paper theme.
          'data-theme': lockNight ? 'night' : themeSettings.theme || 'claude',
        },
        h(NW.dialogs.Lock, {
          // F1：无密码时 Lock 显示「设置密码/返回书房」的引导态，而不是
          // 一个永远解不开的密码表单。
          hasPassword: lockHasPassword !== false,
          onLockSetup: lockHasPassword === false ? setupPasswordFromLock : undefined,
          onUnlock: unlock,
          onClose: lockHasPassword === false ? leavePasswordlessLock : null,
          night: lockNight,
        }),
        h(Toasts, { toasts: toasts, onDismiss: dismissToast }),
      );
    }

    const statusText =
      saveState === 'saving' ? NW.t('保存中…') : saveState === 'error' ? '保存失败' : saveState === 'dirty' ? NW.t('未保存') : NW.t('已保存');
    const saveDot = saveState === 'saving' ? 'busy' : saveState === 'error' ? 'err' : saveState === 'dirty' ? 'busy' : 'ok';
    // R9: the status bar reports the local save folder, not a cloud account.
    // 「自动保存」 is the honest word here — every edit rewrites the encrypted
    // file in place, so there is no pending sync state to report.
    // R251: 右侧原来挂「自动保存（加密）」和镜像时间。加密只是保存方式，不是
    // 写作者要盯的状态；开没开镜像左边那颗点已经答了。栏位留白即可。
    const syncText = '';
    const counterText = selection && (selection.selected || selection.selectionLength)
      ? '选中 ' + (selection.selected || selection.selectionLength) + ' 字'
      : '';

    const DialogHost = NW.dialogs[cap(dialog && dialog.kind)] || null;

    // R5 removed the top toolbar entirely. Every action it carried now lives in
    // the shelf header or the dock's 「更多」 group, so the writing column starts
    // at the very top of the panel and the only chrome left is the shelf and the
    // status bar. Immersive still removes those two as well.
    // (showShelf is declared early, before the narrow-drawer effect that reads it.)

    // Floating action dock: bottom-right, collapsed to one round button so it
    // never covers the writing column (the editor reserves right padding).
    //
    // R47: it stays in immersive mode too. Immersive used to drop every piece of
    // chrome including this one, which left the writer with no way back to the
    // tools short of pressing Esc — the one button that should always be there
    // was the one that vanished. It is dimmed down to a hint instead.
    const dock = h(Dock, {
          immersive: immersive,
          // R117: on a phone the dock is a real bottom bar in the flex column,
          // not a floating menu over the last line of the page. Immersive keeps
          // the floating FAB: a permanent strip would defeat "pure canvas".
          compact: narrow && !immersive,
          shelfOpen: shelfOpen,
          // P2-8: 底部目录键要能开也能关（和 Ctrl+\ 一致），以前只会打开。
          onShelf: () => setShelfOpen((v) => !v),
          onHome: () => setView('home'),
          onLock: doLock,
          chapter: chapter,
          dockRef: dockRef,
          // R92: mouse in opens, mouse out closes (touch keeps the click toggle).
          onHoverStart: enterDock,
          onHoverEnd: leaveDock,
          // R60: the FAB shape is back, so the dock needs the open flag again.
          open: dockOpen,
          onToggle: () => setDockOpen((v) => !v),
          // R58: a blocked row used to be a silently disabled button; now it
          // stays clickable and explains itself through the same toast channel
          // the rest of the shell uses.
          onBlocked: (name) => {
            pushToast('先打开一章，再' + name, 'warn');
          },
          onTypeset: () => {
            setDockOpen(false);
            openDialog('typeset');
          },
          onAdvice: () => {
            // The column sits beside the paper, so it must be closable again by
            // the same row — the toggle is the only affordance that survives
            // after the panel takes a third of the width.
            setDockOpen(false);
            // R73: the selection window and this column are two views of the same
            // right-hand lane; opening one closes the other rather than fighting
            // for the width.
            setSelAdvice(null);
            setAdviceOpen((v) => !v);
          },
          onSubmit: () => {
            // R28 ②: AI 投稿 is a one-click path. Standing in a book means the
            // manuscript is already decided, so the wizard opens straight on the
            // preview and picks the model's top journal for the writer; from the
            // home screen there is no manuscript yet, so it opens on step 1.
            setDockOpen(false);
            openDialog(
              'submit',
              view === 'write' && activeNovelId
                ? { step: 3, novelId: activeNovelId }
                : { step: 1 },
            );
          },
          // R44: 读一遍 — the same manuscript, at arm's length.
          onRead: () => openRead(null),
        });

    // R181: the paper's folio tab names the pinned version, not just a tiny
    // seal. The list rows are the only place the label exists, so resolve it
    // once here and hand it to the presentational tab.
    const finalRow = chapter && chapter.finalVersionId != null
      ? finalRows.find((row) => row && String(row.id) === String(chapter.finalVersionId))
      : null;

    return h(
      'div',
      {
        className: 'nw-root'
          + (immersive ? ' nw-immersive' : '')
          // R137：开卷时整块面板提到视口上，阅读页才有整扇窗那么宽。
          + (readOpen && activeNovelId ? ' nw-reading' : '')
          // R243：大纲工作台是第二块整屏面板，理由同上。
          + (outlineOpen && outlineAt && outlineAt.novelId ? ' nw-outlining' : '')
          // R246：人物档案是第三块整屏面板。
          + (charactersOpen && charactersAt && charactersAt.novelId ? ' nw-charactering' : ''),
        ref: rootRef,
        'data-immersive': immersive ? '1' : undefined,
        // The shell follows the reading theme (see 98-shell-theme.js) so the
        // sidebar and toolbar never frame a page in a contradicting palette.
        'data-theme': themeSettings.theme || 'claude',
        onPointerMove: onRootPointerMove,
        onKeyDown: touchActivity,
        onWheel: touchActivity,
      },
      h(
        'div',
        { className: 'nw-body' },
        // R117: on a phone the shelf is a drawer over the page, so tapping
        // anywhere outside it must close it. The scrim is a real element (the
        // drawer's spread shadow paints but cannot receive a tap), and it sits
        // just below the drawer so its own buttons stay live.
        narrow && showShelf
          ? h('button', {
              type: 'button',
              className: 'nw-side-scrim',
              tabIndex: -1,
              'aria-label': NW.t('收起目录'),
              onClick: () => setShelfOpen(false),
            })
          : null,
        showShelf
          ? h(
              'div',
              {
                className: 'nw-side',
                // B34: 窄屏时它是浮在纸面上的抽屉，宽度交给 98b 的 CSS，
                // 不能再被 inline 的 shelfWidth 撑开（见 data-drawer 规则）。
                'data-drawer': narrow ? '1' : undefined,
                style: { width: shelfWidth + 'px', flexBasis: shelfWidth + 'px' },
              },
              h(NW.Shelf, {
                novels: novels,
                chapters: chapters,
                activeNovelId: activeNovelId,
                activeChapterId: activeChapterId,
                settings: settings,
                collapsed: false,
                view: view,
                onSelectNovel: selectNovel,
                onSelectChapter: selectChapter,
                onCreateNovel: createNovel,
                onCreateChapter: createChapter,
                onCreateChapterForNovel: (novelId) => createChapter(null, novelId),
                onCreateSubchapter: (parentId, novelId) => createChapter(parentId, novelId),
                onToggleWordCount: (next) => applySettings({ showWordCount: next !== false }),
                onMoyu: openMoyu,
                onRename: renameNode,
                onDelete: deleteNode,
                onMove: moveNode,
                // R129：目录里直接读——「读这一章」把阅读页开到那一章的那一页，
                // 「读整本」从第一章读起。两者都不动编辑器当前章。
                onReadChapter: (id) => {
                  if (id == null) return;
                  rememberReadChapter(activeNovelId, id);
                  openRead(id);
                },
                onReadBook: (novelId) => {
                  const target = novelId == null ? activeNovelId : novelId;
                  if (target == null) return;
                  if (String(target) !== String(activeNovelId)) {
                    // 换到那本书再读：等它的章节加载完，effect 会把阅读页打开。
                    readPendingRef.current = { novelId: target };
                    selectNovel(target);
                    return;
                  }
                  if (readChapters.length === 0) {
                    pushToast('这本书还没有章节，先新建一章。', 'warn');
                    return;
                  }
                  const remembered = readLastChapterOf(target);
                  const start =
                    readChapters.find((row) => row && String(row.id) === String(remembered)) ||
                    readChapters[0];
                  const rememberedPage =
                    remembered && start && String(start.id) === String(remembered)
                      ? readLastPageOf(target)
                      : null;
                  if (start) openRead(start.id, rememberedPage);
                },
                // R77: 章节信息（状态 / 简介 / 目标字数）。
                onChapterInfo: (id, title) => openDialog('chapterInfo', { chapterId: id, title: title }),
                // R77: 设定集（人物 / 地点 / 道具 / 设定），按书打开。
                onLore: (id) => openDialog('lore', { novelId: id }),
                onCharacters: (id, title) => openCharacters(id, null, title),
                // R243：书架行「书籍大纲」→ 大纲工作台（方案 A 的目录树 + 大纲卡）。
                // 思维导图仍从这一页右上角的「导图」进。
                onOutline: (id) => openOutline(id, null),
                onSearch: () => {},
                onImport: importNow,
                onExport: exportTarget,
                onCollapse: toggleShelf,
                onOpenTrash: () => openDialog('trash'),
                onOpenSettings: () => openDialog('settings'),
                // Former toolbar actions — the shelf header is the only strip
                // left above the writing column, so they live here now.
                onHome: () => setView('home'),
                onImmersive: toggleImmersive,
                onToggleHostSidebar: toggleHostSidebar,
                onLock: doLock,
              }),
            )
          : null,
        showShelf && !narrow
          ? h(NW.Splitter, { width: shelfWidth, onWidth: setShelfWidth, min: 220, max: 640, resetWidth: DEFAULT_WIDTH })
          : null,
        h(
          'div',
          { className: 'nw-main' + (folioOpen ? ' has-folio' : '') },
          // R6 fix: the only 收起 button lives in the shelf header, so hiding the
          // shelf used to remove every in-panel route back (dock needs two clicks
          // and reads as a writing tool, not a layout control). This handle stays
          // pinned to the left edge for as long as the shelf is hidden.
          // R16 ③ briefly let the editor's own 目录 button replace this handle on
          // the writing screen; R33 removed that button (首页 restores the shelf),
          // so the edge handle is back everywhere except immersive.
          !showShelf && !immersive
            ? h(
                'button',
                {
                  type: 'button',
                  className: 'nw-shelfrestore',
                  'aria-label': NW.t('显示目录'),
                  title: NW.t('显示目录') + '（Ctrl/Cmd + \\）',
                  onClick: () => setShelfOpen(true),
                },
                h(
                  'span',
                  { className: 'nw-shelfrestore-ico', 'aria-hidden': 'true' },
                  NW.icon('chevright', { size: 14 }),
                ),
                h('span', { className: 'nw-shelfrestore-txt' }, NW.t('目录')),
              )
            : null,
          // Home is the default screen; the editor only mounts once a chapter is
          // actually open. Immersive always means "writing", so it skips home.
          !immersive && view === 'home'
            ? h(NW.Welcome, {
                novels: novels,
                chapters: chapters,
                activeNovelId: activeNovelId,
                // R95: 今天 / 近 7 天 read the per-day ledger instead of guessing
                // from updatedAt; countPunctuation is part of the recount key.
                dailyStats: dailyStats,
                countPunctuation: settings.countPunctuation !== false,
                // R177: home honours the same word-count switch as the shelf
                // and status bar — turning counts off must quiet every screen,
                // not only the directory.
                showWordCount: settings.showWordCount !== false,
                // R100: 今天 becomes a clickable goal ring.
                dailyGoal: dailyGoal,
                onSetDailyGoal: editDailyGoal,
                hasChapter: !!chapter,
                journalCount: journalCount,
                submissions: submissions,
                inbox: inbox,
                onRefreshInbox: refreshInbox,
                // R12 ④: the rows are clickable now; the reader is a dialog so
                // the writing surface keeps its scroll position.
                onOpenMail: (row) =>
                  setDialog({ kind: 'mail', uid: Number(row && row.uid) || 0, message: row || null }),
                onDeleteMail: deleteMail,
                onOpenNovel: (id) => {
                  selectNovel(id);
                },
                // R41 ③: 正在创作 names the exact chapter now, so a click must
                // land on it. selectChapter() bails out when the requested id is
                // already the open one (it only guards against re-loading), and
                // from the home screen that guard would swallow the click — the
                // chapter is still "open" behind the welcome page. Handle that
                // case by simply going back to the manuscript.
                onResumeChapter: (novelId, chapterId) => {
                  const open = chapterRef.current;
                  if (open && chapterId != null && String(open.id) === String(chapterId)) {
                    setView('write');
                    revealEditorCaretSoon();
                    return;
                  }
                  if (chapterId != null) selectChapter(chapterId).then(revealEditorCaretSoon);
                  else selectNovel(novelId);
                },
                onResume: () => {
                  if (chapter) {
                    setView('write');
                    revealEditorCaretSoon();
                  } else if (novels.length > 0) selectNovel(novels[0].id);
                },
                onNewNovel: createNovel,
                onImport: importNow,
                onOpenSubmit: () => openDialog('submit'),
                onOpenSubmitManager: () => openDialog('submitManager'),
                onOpenJournals: () => openDialog('journals'),
                onOpenSettings: () => openDialog('settings'),
              })
            : chapter
              ? h(
                  'div',
                  {
                    className: 'nw-bench',
                    // R25: the bench owns the page measure so its CSS can decide
                    // how much of the leftover width the advice column may take.
                    // --nw-width is set on .nw-surface (inside the paper), so it
                    // cannot be read from here.
                    // R114: 沉浸模式也可以打开建议栏；data-advice 只由栏开关决定。
                    'data-advice': adviceOpen ? '1' : '0',
                    // R73: the selection window pins the paper the same way the
                    // advice column does — 并排 means two columns, not one on top
                    // of the other.
                    // R114: 选中改写窗口同理，沉浸模式里也要能并排看原文。
                    'data-selwin': selAdvice ? '1' : '0',
                    'data-immersive': immersive ? '1' : '0',
                    style: {
                      '--nw-page': Math.max(
                        clampNum(Number(settings.pageWidth) || 760, 360, 1400),
                        immersive ? 880 : 0
                      ) + 'px',
                    },
                  },
                  h(
                    'div',
                    {
                      className: 'nw-bench-paper',
                    },
                    h(NW.Editor, {
                      key: String(chapter.id),
                      chapter: chapter,
                      // R77: the editor follows the resolved theme, not the raw
                      // setting — that is what makes 跟随系统 actually switch.
                      settings: themeSettings,
                      immersive: immersive,
                      // R12 ①: the paper owns its own 首页 button; the shelf
                      // header is gone in immersive mode.
                      // R33: going home also reopens the shelf — that is where
                      // you pick the next book, and a hidden shelf turned this
                      // into a button that looked like it did nothing.
                      // R40: immersive mode short-circuits the home branch
                      // (`!immersive && view === 'home'`), so pressing 首页 while
                      // the canvas was open only flipped a flag nobody could see
                      // — the button looked dead. Leave immersive first, then
                      // navigate; `exitImmersive` also restores fullscreen.
                      onHome: () => {
                        if (immersiveRef.current) exitImmersive();
                        setView('home');
                        setShelfOpen(true);
                      },
                      // R244: 纸面左上角那颗「大纲」——只看这一章，开的是整屏思维导图。
                      onOutline: () => openOutline(activeNovelId, chapter.id),
                      // R246 · C2：同一排的「人物」，开整屏人物档案，并默认筛本章。
                      onCharacters: () => openCharacters(
                        activeNovelId,
                        chapter.id,
                        activeNovel && activeNovel.title,
                      ),
                      // R33: the 目录 toggle is gone (首页 now restores the
                      // shelf). Lock stays so the writing surface keeps its own
                      // controls even when DSH chrome is hidden.
                      onLock: doLock,
                      // R22: Alt+N / Alt+A from inside the textarea.
                      onNewChapter: () => createChapter(null),
                      onToggleAdvice: () => setAdviceOpen((v) => !v),
                      // R212: Ctrl+Shift+F 与查找条上的「全书」都走这里。
                      onBookSearch: openBookSearch,
                      // R227: a jump is a one-shot request for one chapter. Do not
                      // hand a stale target to a freshly mounted editor.
                      jumpTo:
                        jumpTo && chapter && String(jumpTo.chapterId) === String(chapter.id)
                          ? jumpTo
                          : null,
                      onJumpHandled: (nonce) =>
                        setJumpTo((prev) => (prev && prev.nonce === nonce ? null : prev)),
                      onSave: (content) => {
                        const pending = saveChapter(content, chapter.id);
                        pendingSaveRef.current = pending;
                        pending.catch(() => {}).then(() => {
                          if (pendingSaveRef.current === pending) pendingSaveRef.current = null;
                        });
                        return pending;
                      },
                      // R41 ①: the manuscript heading is editable in place; the
                      // studio owns the row and answers with the stored title.
                      // The editor calls this as `(chapterId, nextTitle)` — keep the
                      // arity in sync, otherwise the id itself lands in the title.
                      onRenameTitle: (id, next) =>
                        renameChapterTitle(id != null ? id : chapter.id, next),
                      onDirty: (dirty) => {
                        editorDirtyRef.current = !!dirty;
                        if (dirty) dirtyDuringSaveRef.current = true;
                        setSaveState((prev) => {
                          if (prev === 'saving') return prev;
                          return dirty ? 'dirty' : 'saved';
                        });
                      },
                      onContent: onEditorContent,
                      onSelectionChange: onSelectionChange,
                      // R208: opening a chapter with a leftover draft must never
                      // be silent — that was the bug: an older draft replaced
                      // newer prose with nobody the wiser. Say which happened.
                      onDraft: (info) => {
                        const when = info && info.at ? clockOf(info.at) : '';
                        if (info && info.status === 'stale') {
                          pushToast(
                            when
                              ? NW.t('磁盘上的正文比草稿新，已按磁盘内容打开（草稿写于 {0}）', when)
                              : NW.t('磁盘上的正文比草稿新，已按磁盘内容打开'),
                            'ok',
                          );
                          return;
                        }
                        pushToast(when ? NW.t('已恢复未保存的草稿（{0}）', when) : NW.t('已恢复未保存的草稿'), 'ok');
                      },
                      // R73: 选中文字后浮出的小方钮点下去就是这里。开这扇窗口意味着
                      // 要并排看原文和改写，所以整章的修改建议栏先让位。
                      onAdviceSelection: (sel) => {
                        if (!sel || !String(sel.text || '').trim()) return;
                        setSelAdvice(sel);
                        setAdviceOpen(false);
                      },
                      // R47: annotations on the open chapter, and the hook that
                      // keeps them pinned while the writer edits the text.
                      marks: readMarks,
                      onMarksShift: shiftMarks,
                      // R51: the card that opens when a line is clicked can
                      // delete the mark — deleting is a reading-time decision.
                      onMarkRemove: removeMark,
                      // R52: and a selection in the paper can create one, so the
                      // writing surface is not the one place where you can see
                      // your marks but never make one.
                      onMarkCreate: addMark,
                      registerApi: registerEditor,
                    }),
                    // R180: the folio tab (and its in-place preview) belongs to
                    // the paper, not to the whole bench. As a bench sibling its
                    // `right:12px` landed on top of the advice column whenever
                    // 「AI建议」 was open.
                    h(NW.FolioTab, {
                      noChanges: sealedSame,
                      count: finalRows.length,
                      finalId: chapter.finalVersionId,
                      finalLabel: finalRow ? finalRow.label : '',
                      busy: busy,
                      onCapture: () => {
                        saveFinalVersion().catch((err) => pushToast(errText(err, '保存完稿失败'), 'error'));
                      },
                      onOpen: openFolio,
                    }),
                    folioPreview
                      ? h(NW.FolioPreview, {
                          row: folioPreview,
                          chapterTitle: chapter.title,
                          finalId: chapter.finalVersionId,
                          settings: themeSettings,
                          onClose: () => {
                            setFolioPreview(null);
                            setFolioScoreOpen(false);
                          },
                          onSetFinal: setFolioFinal,
                          onCompare: openProof,
                          onRestore: restoreFolioVersion,
                          // R241 · F2：AI 打分
                          onScore: () => setFolioScoreOpen((v) => !v),
                          scoreOpen: folioScoreOpen,
                          novelTitle: activeNovel ? activeNovel.title : '',
                          scoreProvider: settings.submitProvider || '',
                          scoreModel: settings.submitModel || '',
                          // R270：打分标准与定级档位都来自设置（未自定义 → 内置六维）。
                          scoreRubric: NW.scoreRubricFor(settings),
                        })
                      : null,
                  ),
                  adviceOpen
                    ? h(NW.Advice, {
                        key: 'advice-' + String(chapter.id),
                        chapter: chapter,
                        editorApi: editorRef,
                        settings: settings,
                        width: adviceWidth,
                        onResize: setAdviceWidth,
                        onClose: () => setAdviceOpen(false),
                        // R34: only used to announce a silent model failover.
                        onToast: pushToast,
                        // R73: 接受/拒绝 and the folded 已接收 directory. Both
                        // surfaces share one store, so a decision made here is
                        // already there when the selection window opens.
                        accepted: chapterRevisions,
                        onAccept: acceptRevision,
                        onRemoveAccepted: removeRevision,
                      })
                    : null,
                  // R73: the selection window. Keyed on the range so asking again
                  // about different words starts a fresh read instead of showing
                  // the previous selection's cards.
                  selAdvice
                    ? h(NW.SelectionAdvice, {
                        key: 'seladvice-' + String(chapter.id) + '-' + String(selAdvice.start) + '-' + String(selAdvice.end),
                        chapter: chapter,
                        editorApi: editorRef,
                        selection: selAdvice,
                        accepted: chapterRevisions,
                        onAccept: acceptRevision,
                        onRemoveAccepted: removeRevision,
                        // R76: 复制 / 替换 / 撤销替换 report through the same toast bus.
                        onToast: pushToast,
                        onClose: () => setSelAdvice(null),
                      })
                    : null,
                )
              : h(
                  'div',
                  { className: 'nw-center' },
                  NW.ui.empty(
                    novels.length === 0 ? NW.t('还没有小说') : '左侧选择一个章节开始写作',
                    novels.length === 0
                      ? NW.ui.btn({ kind: 'primary', onClick: createNovel, children: NW.t('新建小说') })
                      : NW.ui.btn({ onClick: () => setView('home'), children: '返回首页' }),
                  ),
                ),
          // R54e: 浮动坞只在写作页出现。它原本无条件挂在 `.nw-main` 里，而首页
          // 也渲染在 `.nw-main` 中，于是「AI 校对 / 一键排版 / 读一遍 / 投稿」
          // 这几个按钮浮在了首页右下角 —— 那些动作在首页没有一个可用（`chapter`
          // 为空时全部 disabled），只剩下一枚关不掉的圆按钮压在快捷入口上。
          // 首页有自己的卡片和操作行，不需要这块坞。
          //
          // R83: 修改建议栏展开时整块坞不渲染。栏占着右侧车道，圆钮正好压在
          // 建议卡片的下沿；收起状态下它也没有一个动作可点（修改建议正是打开
          // 这一栏的入口），先让位，关掉栏再回来。R114: 沉浸模式里栏也能打开，
          // 坞同样让位，不让圆钮压在建议卡片下沿。
          // R98: 选中改写窗口是同一个车道的另一种形态，同样让位——否则圆钮浮在
          // 窗口的卡片上面，看起来像窗口里多出来一个按钮。
          view === 'write' || immersive
            ? adviceOpen || selAdvice
              ? null
              : dock
            : null,
          (view === 'write' || immersive) && folioOpen && chapter
            ? h(NW.FolioDrawer, {
                open: true,
                chapterId: String(chapter.id),
                chapterTitle: chapter.title,
                rows: finalRows,
                finalId: chapter.finalVersionId,
                busy: busy,
                onClose: closeFolio,
                onCapture: saveFinalVersion,
                onPreview: openFolioPreview,
                onSetFinal: setFolioFinal,
                onCompare: openProof,
                onRestore: restoreFolioVersion,
                onDelete: deleteFolioVersion,
                // R241 · F2：版本行「AI 打分」→ 打开预览并展开打分面板。
                onScore: openFolioScore,
              })
            : null,
        ),
      ),
      // R243：大纲工作台 — 方案 A。整屏覆盖，和阅读页同一层；编辑器留在下面，
      // 关掉就回到原来的光标位置。key 用书名，换书时不会带着上一本的选中项。
      outlineOpen && outlineAt && outlineAt.novelId
        ? h(NW.OutlinePage, {
            key: String(outlineAt.novelId),
            novelId: outlineAt.novelId,
            focusChapterId: outlineAt.chapterId,
            chapters: chapters,
            onClose: closeOutline,
            onToast: pushToast,
            onSelectChapter: selectChapter,
            // R248：大纲页顶上的「人物」→ 同一本书、同一章的人物档案。
            // openCharacters 自己会关掉大纲层，不需要这里先 closeOutline。
            onOpenCharacters: () => openCharacters(outlineAt.novelId, outlineAt.chapterId),
            onChanged: () => {
              refreshNovels();
              refreshChapters();
            },
          })
        : null,
      // R246 · C2：人物档案 — 整屏覆盖，三栏（列表 / 档案与关系 / 日志）。
      // 同样不改路由；关掉回到写作，光标与未保存的缓冲都还在下面。
      charactersOpen && charactersAt && charactersAt.novelId
        ? h(NW.CharactersPage, {
            key: String(charactersAt.novelId),
            novelId: charactersAt.novelId,
            novelTitle: String(charactersAt.title || (activeNovel && activeNovel.title) || ''),
            focusChapterId: charactersAt.chapterId,
            chapters: chapters,
            onClose: closeCharacters,
            onToast: pushToast,
            onSelectChapter: selectChapter,
          })
        : null,
      // R44: 读一遍 — the book laid out as pages, covering the whole panel.
      //
      // It is an overlay, not a route: the editor stays mounted underneath, so
      // the caret, the scroll position and any unsaved buffer are exactly where
      // the writer left them when the pages close. Nothing of the workspace
      // shows through — a book has no file tree and no save indicator.
      readOpen && activeNovelId
        ? h(NW.ReadView, {
            // R239: a new book means a new reading session. Without a key the
            // same component instance kept its jumped-to chapter, layout cache
            // and segment queue from the previous novel when the active book
            // changed underneath an open reader.
            key: String(activeNovelId),
            novel: activeNovel,
            chapters: readChapters,
            currentId: chapter ? chapter.id : null,
            // R129：目录里点的章节优先于「编辑器当前章」。
            startId: readAt,
            startPage: readPageAt,
            // R211：本书记下来的字符位置只在本章对上时才用——从目录点「读这一章」
            // 时不该把上次停的那一章的偏移硬塞进来。
            startAt: (() => {
              const pos = readLastAtOf(activeNovelId);
              if (!pos) return null;
              const want = readAt == null ? (chapter ? String(chapter.id) : '') : String(readAt);
              return want && pos.chapterId === want ? pos.at : null;
            })(),
            onPageChange: (page) => rememberReadPage(activeNovelId, page),
            // R211：新记录走字符偏移。页号也继续写，旧版本回退时还能用。
            onProgress: (pos) => rememberReadAt(activeNovelId, pos),
            // The editor buffer can be ahead of the last autosave, so the open
            // chapter is read from the live text, not from the stored row.
            currentText: getEditorText(),
            settings: themeSettings,
            // R131：朗读引擎里的「声音」下拉要能改设置（在线音色存进 settings），
            // 阅读页本身不持有设置，只把改动交回来。
            onReadSetting: (patch) => applySettings(patch),
            // R183: remember the chapter under the current page, so closing the
            // reader and re-opening the book resumes where the writer stopped.
            onChapterChange: (chapterId) => rememberReadChapter(activeNovelId, chapterId),
            // R47: reading is also when a writer notices — so this is where an
            // annotation can be drawn. The marks are the shell's, not the view's:
            // the same array feeds the editor underneath, so a line underlined
            // while reading is still underlined when writing resumes.
            marks: readMarks,
            onMark: addMark,
            onUnmark: removeMark,
            onNote: noteMark,
            // Closing puts the writer back in the sentence they were in: the
            // textarea never unmounted, so focusing it restores the very caret
            // they left, with the scroll position the pages covered up.
            onClose: () => {
              closeRead();
              window.requestAnimationFrame(() => {
                const api = editorRef.current;
                if (api && typeof api.focus === 'function') {
                  try {
                    api.focus();
                  } catch (err) {
                    /* the editor may be gone; nothing to restore */
                  }
                }
              });
            },
          })
        : null,
      // 校样台：把两个版本并成一张双页校样。它是覆盖层，编辑器仍挂在下面，
      // 关闭后光标、滚动和未保存的正文都还在原处。
      proofPair && chapter
        ? h(NW.ProofDesk, {
            chapterTitle: chapter.title,
            versions: finalRows,
            finalId: chapter.finalVersionId,
            liveText: getEditorText(),
            pair: proofPair,
            onClose: closeProof,
            onSetFinal: setFolioFinal,
            onRestore: restoreFolioVersion,
          })
        : null,
      // Immersive is a pure canvas: no toolbar, no shelf, no status bar. The only
      // exit is Esc (registered below), so nothing steals vertical space.
      immersive
        ? null
        : h(NW.StatusBar, {
            saveState: saveDot,
            saveText: statusText + (savedAt ? ' · ' + NW.fmtDate(savedAt) : ''),
            middle: settings.showWordCount === false ? null : h(
              'span',
              { className: 'nw-status-mid' },
              // R251: 状态栏只留此刻真要看的两件事 —— 这一章多少字、今天写了多少。
              // 「本书」和「全部」是同一堆字的另外两种算法，读起来要换算，
              // 已经挪到书架/目录里按书看；这里删掉，栏位重新变干净。
              h('span', { className: 'nw-status-w' }, '本章 ' + NW.fmtWords(chapterWords) + ' 字'),
              // R77: 今日 + 连续。负数也照实说（改稿删字也是当天的账）。
              h(
                'span',
                { className: 'nw-status-today', 'data-sign': todayWords < 0 ? 'down' : 'up' },
                '今日 ' + (todayWords > 0 ? '+' : '') + NW.fmtWords(todayWords)
                  + (dailyGoal > 0 ? ' / ' + NW.fmtWords(dailyGoal) : '') + ' 字'
                  + (streakDays > 1 ? ' · 连续 ' + streakDays + ' 天' : ''),
              ),
            ),
            syncText: syncText,
            wordText: '',
            counterText: counterText,
          }),
      DialogHost
        ? h(DialogHost, {
            dialog: dialog,
            chapter: chapter,
            novel: activeNovel,
            settings: settings,
            novels: novels,
            chapters: chapters,
            capabilities: caps,
            editorApi: editorRef,
            onClose: () => setDialog(null),
            onCreateNovel: createNovelSubmit,
            getText: getEditorText,
            onSettings: applySettings,
            onToast: pushToast,
            onExport: exportNow,
            onSaveFinal: saveFinalVersion,
            onRefreshFinals: refreshFinalRows,
            onSelectChapter: selectChapter,
            // R212: 全书搜索的四根线——跳转、把改过的当前章同步进纸面、进度条
            // （复用 R207 那一条）、以及替换完刷新侧栏的字数。
            onReveal: revealBookHit,
            onChapterRewritten: bookChapterRewritten,
            onProgress: reportProgress,
            onProgressDone: clearProgress,
            onAfterReplace: async () => {
              await refreshNovels();
              await refreshChapters();
            },
            onRefreshData: async () => {
              await refreshNovels();
              await refreshChapters();
              // R34: the submission log lives on the host and a restore may have
              // merged statuses into it, so the home screen has to re-read it.
              await refreshHomeFeed();
              const data = await loadAll();
              if (!aliveRef.current) return;
              // A restored snapshot carries the ids of the session that produced
              // it, so the chapter the editor is
              // showing may not exist any more. Resolve a chapter that really is
              // in the new data — otherwise the buffer would keep describing a
              // deleted row and the next autosave would recreate it as a stray
              // chapter with stale text.
              const rows = (data && Array.isArray(data.chapters) ? data.chapters : []).filter(Boolean);
              const activeId = chapterRef.current ? chapterRef.current.id : null;
              let fresh = null;
              if (activeId != null) fresh = rows.filter((row) => String(row.id) === String(activeId))[0] || null;
              if (!fresh) fresh = rows[0] || null;
              if (!fresh) {
                setChapter(null);
                setActiveChapterId(null);
                return;
              }
              if (String(fresh.id) !== String(activeId)) {
                // Different chapter: changing the id remounts NW.Editor, which
                // loads the restored text through its normal chapter effect.
                setActiveNovelId(fresh.novelId == null ? null : fresh.novelId);
                setActiveChapterId(fresh.id);
                setChapter(fresh);
                setSaveState('saved');
                return;
              }
              const loaded = (await NW.db.getChapter(fresh.id)) || fresh;
              if (!aliveRef.current) return;
              setChapter(loaded);
              setSaveState('saved');
              // Same chapter id: NW.Editor is uncontrolled and only resets on an
              // id change, so push the restored text into the live buffer.
              const api = editorRef.current;
              if (api && typeof api.setContent === 'function' && typeof loaded.content === 'string') {
                // R247: setContent resolves true/false; say so when the restored
                // text could not be written back.
                const applied = await api.setContent(loaded.content);
                if (applied === false && aliveRef.current) {
                  pushToast('恢复的内容已经载入编辑器，但保存没有成功', 'error');
                }
              }
            },
            onSetBusy: setBusy,
            onFlush: flushEditor,
            onSnapshotVersion: snapshotVersion,
            onLock: doLock,
            onLockSetup: lockAfterSetup,
            onToggleEncryption: toggleEncryption,
            // R35 ②: the settings page's 「一键导出全部书籍」 row.
            onExportAll: exportAllNow,
            onOpenBackup: () => setDialog({ kind: 'backup' }),
            // Settings hosts the entry points that used to live in the toolbar
            // (backup, version history, submission, export defaults), so it needs
            // a way to open another dialog on top of itself.
            onOpenDialog: (kind, extra) => openDialog(kind, extra),
            // R206: the pairing QR (the old `pair` dialog kind) and the two sync
            // props used to be handed to the Settings dialog. R196 rewrote that page
            // and dropped all three, which left this file asking for a dialog kind
            // that no NW.dialogs entry could render — `verify-dialog-kinds` caught
            // it, because that kind would have resolved to nothing and the row would
            // have been a silent no-op. The sync engine itself still runs (wired up
            // around line 2381); only its settings surface is gone, so the props go
            // with it.
            // Defaults the Export dialog seeds itself with (closing signature).
            exportDefaults: {
              appendText: String(settings.exportSignature || ''),
              appendOn: settings.exportSignatureOn === true,
            },
            onSubmitSent: () => {
              setDialog(null);
              pushToast('投稿已发送', 'ok');
              // Keep the home screen's 投稿记录 card honest without a reload.
              refreshHomeFeed();
            },
            // R34 a: 投稿管理 owns the same log as the home screen's 投稿记录
            // card. Marking a row 已撤回 there rewrote submissions.json but the
            // card kept its boot-time copy, so the badge never moved until the
            // next launch. Every writer of the log calls this afterwards.
            onSubmissionChanged: refreshHomeFeed,
            // R14 ②: opening a mail marks it \Seen on the server, so the card
            // has to re-read the mailbox or it keeps showing the old 未读 count.
            // Refreshed in the background — the reader is already open.
            onMailRead: () => {
              refreshInbox();
              refreshHomeFeed();
            },
            // R17 ②: the reader's 「去投稿」 button used to call `p.onReply`,
            // which DialogHost never passed — so the button was inert. Route it
            // into the submit wizard the same way 「重新投稿」 does; the wizard
            // defaults to the open novel and the mail's journal when known.
            onReply: (mail) => {
              setDialog({
                kind: 'submit',
                step: 1,
                journalId: String((mail && mail.journalId) || ''),
              });
            },
            // 投稿管理 → 「重新投稿」 reopens the wizard on step 1 with that
            // journal already selected. R42: carry the book too — the record now
            // knows which novel it belongs to, and the wizard would otherwise
            // fall back to whatever book happens to be first in the shelf, which
            // is how a resubmission ended up logged under the wrong work.
            onResubmit: (row) => {
              setDialog({
                kind: 'submit',
                step: 1,
                journalId: String((row && row.journalId) || ''),
                novelId: String((row && row.novelId) || ''),
              });
            },
            library: library,
            onLibrary: async (patch) => {
              // Persist on the host half first, then mirror the current library
              // when the user asked for it. `library.set` also stores `mirror`,
              // so a failed mirror still leaves the preference saved.
              const next = await NW.io.library.set(patch);
              if (!aliveRef.current) return next;
              const resolved = {
                dir: String((next && next.dir) || ''),
                mirror: next && next.mirror === true,
                encrypt: next && next.encrypt === true,
                lastMirrorAt: Number(next && next.lastMirrorAt) || 0,
                dirExists: true,
              };
              setLibrary(resolved);
              // Mirror with the *new* configuration: `setLibrary` has not landed
              // yet, so the hook closure still holds the previous folder.
              if (resolved.mirror && resolved.dir) {
                const data = await mirrorLibrary({ override: resolved });
                if (data && Number(data.lastMirrorAt)) resolved.lastMirrorAt = Number(data.lastMirrorAt);
              }
              return Object.assign({}, resolved);
            },
            onLibraryMirror: mirrorLibrary,
          })
        : null,
      modalReq
        ? h(ModalRequest, {
            req: modalReq,
            onDone: () => {
              modalReqRef.current = null;
              setModalReq(null);
            },
          })
        : null,
      modelPicker
        ? h(ModelPicker, {
            req: modelPicker.req,
            onDone: (picked) => {
              const resolve = modelPicker.resolve;
              modelPickerRef.current = null;
              setModelPicker(null);
              // Resolve after the state flip so the dialog is gone before the
              // retried request starts painting a spinner somewhere else.
              if (typeof resolve === 'function') resolve(picked || null);
            },
          })
        : null,
      // R238: cover the manuscript the instant auto-lock fires. doLock still has
      // to flush and seal the library before the real lock screen can show; the
      // curtain keeps that window from exposing what was on screen.
      locking && !locked
        ? h(
            'div',
            { className: 'nw-lock-curtain', role: 'presentation' },
            h('div', { className: 'nw-center' }, NW.ui.spinner(NW.t('正在锁定…'))),
          )
        : null,
      h(Toasts, { toasts: toasts, onDismiss: dismissToast }),
      h(ProgressStrip, { prog: prog }),
    );
  };

  function cap(value) {
    const text = String(value || '');
    return text ? text.charAt(0).toUpperCase() + text.slice(1) : '';
  }

  // ---------------------------------------------------------------- dock -----
  // R60: back to a collapsed FAB that opens a menu of five rows. R57 spread the
  // five actions out as permanent single characters because the writer asked for
  // that; after living with it for a few rounds the answer was "还是改回悬浮坞
  // 吧". So the shape returns, but the *structure* keeps R59's finding: the dock
  // div itself owns no hit-testable area. No padding, no gap, no background on
  // the container — every visible surface is painted by a button or its ::before.
  // That is what made "上半部分是箭头 / 点了没反应" possible in the first place:
  // the rail used to be 144px tall with a 5px padding band that belonged to a
  // plain div with cursor:auto. A collapsed FAB has the same failure mode if the
  // menu rows are spaced apart inside a container that paints nothing.
  //
  // The round shape is painted, not owned: `.nw-dock-fab` is a square transparent
  // box and the circle is its ::before. R54d/R54f/R54g/R56 spent four rounds
  // teaching that a rounded control asks the browser to hit-test a shape it will
  // not reliably answer; a square box with a painted circle asks nothing.
  function Dock(props) {
    const p = props || {};
    const open = !!p.open;
    /**
     * R117: the phone bar's 「更多」 sheet. It is local to the bar because the
     * bar itself has no collapsed state — the five primary entries are always
     * on screen, and only the secondary tools need a popover.
     */
    const [moreOpen, setMoreOpen] = useState(false);
    useEffect(() => {
      if (!p.compact) setMoreOpen(false);
    }, [p.compact]);
    useEffect(() => {
      if (!moreOpen) return undefined;
      const onPointerDown = (event) => {
        const node = p.dockRef && p.dockRef.current;
        if (node && event.target && node.contains(event.target)) return;
        setMoreOpen(false);
      };
      const onKeyDown = (event) => {
        if (event.key === 'Escape' && !event.defaultPrevented) setMoreOpen(false);
      };
      document.addEventListener('pointerdown', onPointerDown, true);
      document.addEventListener('keydown', onKeyDown, true);
      return () => {
        document.removeEventListener('pointerdown', onPointerDown, true);
        document.removeEventListener('keydown', onKeyDown, true);
      };
    }, [moreOpen, p.dockRef]);

    if (p.compact) {
      const blockedToast = (name) => {
        if (typeof p.onBlocked === 'function') p.onBlocked(name);
      };
      /**
       * One slot in the bottom bar. The 44px box is the hit target; the icon
       * and the 11px label are painted inside it, so the bar stays one row
       * tall and every label remains readable at 390px.
       */
      const barItem = (iconName, name, onClick, opts) => {
        const o = opts || {};
        const blocked = !!o.needsChapter && !p.chapter;
        return h(
          'button',
          {
            type: 'button',
            className: 'nw-dock-baritem',
            'data-active': o.active ? '1' : '0',
            'data-blocked': blocked ? '1' : '0',
            'aria-disabled': blocked ? 'true' : undefined,
            'aria-label': name,
            title: blocked ? name + '（先打开一章）' : name,
            onClick: () => {
              if (blocked) {
                blockedToast(name);
                return;
              }
              if (typeof onClick === 'function') onClick();
            },
          },
          h('span', { className: 'nw-dock-baricon', 'aria-hidden': 'true' }, NW.icon(iconName, { size: 20 })),
          h('span', { className: 'nw-dock-barname' }, name),
        );
      };
      const sheetItem = (iconName, name, onClick, needsChapter) => {
        const blocked = !!needsChapter && !p.chapter;
        return h(
          'button',
          {
            type: 'button',
            className: 'nw-dock-sheetitem',
            role: 'menuitem',
            'data-blocked': blocked ? '1' : '0',
            'aria-disabled': blocked ? 'true' : undefined,
            'aria-label': name,
            title: blocked ? name + '（先打开一章）' : name,
            onClick: () => {
              if (blocked) {
                blockedToast(name);
                return;
              }
              setMoreOpen(false);
              if (typeof onClick === 'function') onClick();
            },
          },
          h('span', { className: 'nw-dock-sheeticon', 'aria-hidden': 'true' }, NW.icon(iconName, { size: 20 })),
          h('span', { className: 'nw-dock-sheetname' }, name),
        );
      };
      return h(
        'div',
        {
          className: 'nw-dock nw-dock-bar',
          ref: p.dockRef,
          'data-immersive': p.immersive ? '1' : '0',
          'data-open': moreOpen ? '1' : '0',
          role: 'toolbar',
          'aria-label': NW.t('写作工具'),
        },
        moreOpen
          ? h('button', {
              type: 'button',
              className: 'nw-dock-sheetback',
              tabIndex: -1,
              'aria-label': NW.t('关闭更多工具'),
              onClick: () => setMoreOpen(false),
            })
          : null,
        moreOpen
          ? h(
              'div',
              { className: 'nw-dock-sheet', role: 'menu', 'aria-label': NW.t('更多工具') },
              // 二次动作：和桌面坞同一组，只是收进「更多」。
              sheetItem('typeset', NW.t('一键排版'), p.onTypeset, true),
              sheetItem('send', NW.t('投稿'), p.onSubmit, true),
              sheetItem('home', NW.t('首页'), p.onHome, false),
              sheetItem('lock', NW.t('锁定'), p.onLock, false),
            )
          : null,
        barItem('list', NW.t('目录'), p.onShelf, { active: p.shelfOpen }),
        barItem('sparkle', NW.t('建议'), p.onAdvice, { needsChapter: true }),
        barItem('book', NW.t('读一遍'), p.onRead, { needsChapter: true }),
        barItem('more', NW.t('更多'), () => setMoreOpen((v) => !v), { active: moreOpen }),
      );
    }

    /**
     * One action row. `disabled` is still gone (R58): a disabled button fires
     * nothing at all, and "the screen did not change" is indistinguishable from
     * a bug. The row stays clickable and says why it cannot act.
     */
    const item = (iconName, name, onClick, needsChapter) => {
      const blocked = needsChapter && !p.chapter;
      return h(
        'button',
        {
          type: 'button',
          className: 'nw-dock-btn',
          role: 'menuitem',
          'data-blocked': blocked ? '1' : '0',
          'aria-disabled': blocked ? 'true' : undefined,
          onClick: () => {
            if (blocked) {
              if (typeof p.onBlocked === 'function') p.onBlocked(name);
              return;
            }
            if (typeof onClick === 'function') onClick();
          },
          title: blocked ? name + '（先打开一章）' : name,
          'aria-label': name,
        },
        h('span', { className: 'nw-dock-icon', 'aria-hidden': 'true' }, NW.icon(iconName, { size: 16 })),
        h('span', { className: 'nw-dock-name' }, name),
      );
    };

    return h(
      'div',
      {
        className: 'nw-dock',
        ref: p.dockRef,
        onPointerEnter: p.onHoverStart,
        onPointerLeave: p.onHoverEnd,
        'data-immersive': p.immersive ? '1' : '0',
        'data-open': open ? '1' : '0',
      },
      h(
        'div',
        { className: 'nw-dock-menu', 'data-open': open ? '1' : '0', role: 'menu', 'aria-hidden': open ? 'false' : 'true' },
        // R67b：顺序是按**名字的长短**排的，不是按重要性 —— 阶梯要从长到短，
        // 名字也要从长到短，两个方向一致才不会出现「最上面那级最长、字却最短，
        // 中间空出一大块」。
        // R118：AI 校对并入 AI建议 之后，菜单只剩四行；阶梯宽度也随之重排
        // （见 .nw-dock-menu .nw-dock-btn 的 nth-child）。
        // AI建议 toggles the advice column beside the paper, so its row stays
        // lit while that column is open.
        item('typeset', NW.t('一键排版'), p.onTypeset, true),
        // R114: 沉浸模式也保留「AI建议」入口；栏和选区窗口都能并排显示。
        item('sparkle', NW.t('AI建议'), p.onAdvice, true),
        item('book', NW.t('读一遍'), p.onRead, true),
        item('send', NW.t('投稿'), p.onSubmit, true),
      ),
      h(
        'button',
        {
          type: 'button',
          className: 'nw-dock-fab',
          'aria-expanded': open ? 'true' : 'false',
          'aria-haspopup': 'menu',
          'aria-label': open ? NW.t('收起写作工具') : NW.t('展开写作工具'),
          title: open ? NW.t('收起写作工具') : NW.t('展开写作工具'),
          onClick: p.onToggle,
        },
        h(
          'span',
          { className: 'nw-dock-fabicon', 'aria-hidden': 'true' },
          NW.icon(open ? 'x' : 'pencil', { size: 20 }),
        ),
      ),
    );
  }


  /* 修改建议 / 选中改写 (R73–R76) 已搬到 92-advice.js —— 它只通过
     props 与工作室说话，放在这里只是让 90-app 重新长出三千行。 */

/** Clamp a number into [lo, hi]; non-finite input falls back to `lo`. */
  function clampNum(value, lo, hi) {
    const n = Number(value);
    if (!Number.isFinite(n)) return lo;
    if (n < lo) return lo;
    if (n > hi) return hi;
    return n;
  }

  /** Keep a 0..1 scroll ratio inside its bounds (scrollTo multiplies it). */
  function clampRatio(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return 0;
    if (n < 0) return 0;
    if (n > 1) return 1;
    return n;
  }

  /**
   * R207: the one surface that reports how far a long job has got.
   *
   * Three shapes only: a known total (bar + "3 / 12"), an unknown total (bar
   * slides, no numbers) and nothing at all. No invented percentages — a bar
   * that jumps to 90% and sits there is worse than no bar at all.
   */
  function ProgressStrip(props) {
    const p = props && props.prog;
    if (!p) return null;
    const total = Math.max(0, Number(p.total) || 0);
    const indet = total <= 0;
    const done = indet ? 0 : Math.max(0, Math.min(Number(p.done) || 0, total));
    const pct = indet ? 0 : Math.round((done / total) * 100);
    return h(
      'div',
      {
        className: 'nw-prog-wrap',
        role: 'progressbar',
        'aria-live': 'polite',
        'aria-label': p.label || '正在处理',
        'aria-valuemin': 0,
        'aria-valuemax': 100,
        'aria-valuenow': indet ? undefined : pct,
      },
      h(
        'div',
        { className: 'nw-prog' },
        h(
          'div',
          { className: 'nw-prog-head' },
          h('span', { className: 'nw-prog-label' }, p.label || '正在处理…'),
          indet ? null : h('span', { className: 'nw-prog-num' }, done + ' / ' + total),
        ),
        h(
          'div',
          { className: 'nw-prog-track' },
          h('span', {
            className: 'nw-prog-fill',
            'data-indet': indet ? '1' : '0',
            style: indet ? null : { width: pct + '%' },
          }),
        ),
      ),
    );
  }

  function Toasts(props) {
    const list = (props && props.toasts) || [];
    const dismiss = typeof props.onDismiss === 'function' ? props.onDismiss : null;
    if (list.length === 0) return null;
    return h(
      'div',
      { className: 'nw-toast-wrap', role: 'status', 'aria-live': 'polite' },
      list.map((row) =>
        h(
          'div',
          { key: row.id, className: 'nw-toast', 'data-kind': row.kind },
          h('span', { className: 'nw-toast-text' }, row.message),
          row.actionLabel
            ? h(
                'button',
                {
                  className: 'nw-toast-act',
                  type: 'button',
                  onClick: () => {
                    if (dismiss) dismiss(row.id);
                    try {
                      row.onClick();
                    } catch (err) {
                      /* the action owns its own error reporting */
                    }
                  },
                },
                row.actionLabel,
              )
            : null,
        ),
      ),
    );
  }

  function ModalRequest(props) {
    const req = (props && props.req) || {};
    const isPrompt = req.kind === 'prompt';
    const [value, setValue] = useState(isPrompt ? String(req.value || '') : '');
    const inputRef = useRef(null);
    // R210: 和普通对话框同一套键盘规则（自动聚焦 / Tab 不出口 / 关掉还焦点）。
    const boxRef = NW.useDialogFocus();

    useEffect(() => {
      if (isPrompt && inputRef.current) {
        try {
          inputRef.current.focus();
          inputRef.current.select();
        } catch (err) {
          /* ignore */
        }
      }
    }, [isPrompt]);

    const done = (result) => {
      if (typeof req.resolve === 'function') req.resolve(result);
      if (props.onDone) props.onDone();
    };

    const submit = () => done(isPrompt ? value : true);
    const cancel = () => done(isPrompt ? null : false);

    // Escape answers the request with "no". It has to be registered here: the
    // dialog underneath already owns a window listener, and before the escape
    // stack existed Escape closed that dialog instead, leaving this prompt
    // stranded while its guarded action went on to run.
    NW.useModalEscape(true, cancel);

    return h(
      'div',
      { className: 'nw-modal-mask', role: 'presentation' },
      h(
        'div',
        { ref: boxRef, className: 'nw-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': req.title || '' },
        h('div', { className: 'nw-modal-head' }, h('h2', null, req.title || NW.t('确定'))),
        h(
          'div',
          { className: 'nw-modal-body' },
          req.text ? h('p', { style: { margin: '0 0 10px', fontSize: '12.5px', lineHeight: 1.7 } }, req.text) : null,
          isPrompt
            ? (req.multiline
                ? NW.ui.textarea({
                    value: value,
                    onChange: setValue,
                    rows: 6,
                    placeholder: req.placeholder || '',
                    ariaLabel: req.label || req.title || '',
                  })
                : NW.ui.input({
                    value: value,
                    onChange: setValue,
                    placeholder: req.placeholder || '',
                    ariaLabel: req.label || req.title || '',
                    autoFocus: true,
                  }))
            : null,
        ),
        h(
          'div',
          { className: 'nw-modal-foot' },
          NW.ui.btn({ onClick: cancel, children: NW.t('取消') }),
          NW.ui.btn({ kind: req.danger ? 'danger' : 'primary', onClick: submit, children: req.okText || NW.t('确定') }),
        ),
      ),
    );
  }

  // --------------------------------------------------------- model picker ----
  /**
   * R34: 「模型连不上时，弹出选择其他模型的窗口」.
   *
   * Shown only after every configured model has failed, so the writer never sees
   * it during normal operation. It lists what was tried (with the host's own
   * message for each) and every other pair the host knows about, so picking one
   * is a single click instead of a trip through Settings.
   */
  function ModelPicker(props) {
    const p = props || {};
    const req = p.req || {};
    const list = req.models || null;
    const picked = req.preferred || {};
    // F2：换模型面板也是独立遮罩，和普通对话框共用同一套键盘规则（打开时聚焦
    // 第一个可操作控件、Tab 锁在面板内、关闭后把焦点还给触发它的控件）。
    const boxRef = NW.useDialogFocus();
    const options = useMemo(() => {
      const seen = new Set();
      const rows = [];
      for (const row of (list && list.models) || []) {
        if (!row) continue;
        const key = String(row.provider) + '\u0000' + String(row.id);
        if (seen.has(key)) continue;
        seen.add(key);
        rows.push({
          value: key,
          label: (row.name || row.id) + ' · ' + row.provider,
        });
      }
      const current = (list && list.current) || {};
      const currentKey = current.provider && current.model ? String(current.provider) + '\u0000' + String(current.model) : '';
      if (currentKey && !seen.has(currentKey)) {
        rows.unshift({ value: currentKey, label: String(current.model) + ' · ' + String(current.provider) + '（当前默认）' });
      }
      return rows;
    }, [list]);

    const [value, setValue] = useState(() => {
      const first = options[0];
      return first ? first.value : '';
    });
    // R82: this picker is a second modal mask. Without registering here Escape
    // closed the dialog underneath and left the picker stranded.
    NW.useModalEscape(true, () => {
      if (typeof p.onDone === 'function') p.onDone(null);
    });
    const tried = Array.isArray(req.tried) ? req.tried : [];
    // R34: the caller passes a Chinese label ('AI 校对' / 'AI 投稿' / '修改建议');
    // translate it here so the picker reads as one sentence in either language.
    const label = NW.t(String(req.label || '本次请求'));
    const failedLine =
      picked.provider && picked.model
        ? NW.t('{0}用 {1} · {2} 没有成功，换一个模型再试一次？', label, String(picked.model), String(picked.provider))
        : NW.t('{0}没有可用的模型，换一个模型再试一次？', label);

    const confirm = () => {
      if (!value) return;
      const parts = value.split('\u0000');
      p.onDone({ provider: parts[0], model: parts.slice(1).join('\u0000') });
    };

    return h(
      'div',
      { className: 'nw-modal-mask', role: 'presentation' },
      h(
        'div',
        { ref: boxRef, className: 'nw-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': NW.t('换个模型重试') },
        h('div', { className: 'nw-modal-head' }, h('h2', null, NW.t('换个模型重试'))),
        h(
          'div',
          { className: 'nw-modal-body' },
          h(
            'p',
            { className: 'nw-hint-block' },
            failedLine,
          ),
          tried.length
            ? h(
                'ul',
                { className: 'nw-picker-tried' },
                tried.slice(0, 6).map((row, index) =>
                  h('li', { key: 't' + index }, h('span', { className: 'nw-picker-triedname' }, row.label), h('span', { className: 'nw-picker-triedmsg' }, row.message)),
                ),
              )
            : null,
          h(
            'div',
            { className: 'nw-field' },
            h('label', null, NW.t('改用这个模型')),
            options.length
              ? NW.ui.select({ value: value, options: options, onChange: setValue, ariaLabel: NW.t('改用这个模型') })
              : h('div', { className: 'nw-lock-error' }, NW.t('没有可用的模型，请先在 Harness 里登录一个模型提供方。')),
          ),
        ),
        h(
          'div',
          { className: 'nw-modal-foot' },
          NW.ui.btn({ onClick: () => p.onDone(null), children: NW.t('取消') }),
          NW.ui.btn({ kind: 'primary', onClick: confirm, disabled: !value, children: NW.t('重试') }),
        ),
      ),
    );
  }

  // ----------------------------------------------------------------- services --
  /**
   * R40: the host's `layout` service, fetched on every use.
   *
   * The service is provided by the shell's own client plugin, and `ctx.get()`
   * only answers once that plugin's fiber is active — the apply order between
   * two plugins is not something a third one can rely on. Reading it a single
   * time during apply therefore cached `null` on any boot where the shell came
   * up second, which turned 「收起宿主侧栏」 into a button that did nothing at all
   * (no error, no toast, no clue). Re-reading here is cheap: it is a map lookup
   * on the host store, and it means a late provider heals itself on first click.
   */
  NW.layoutService = function layoutService() {
    const ctx = NW._ctx;
    if (ctx && typeof ctx.get === 'function') {
      try {
        const live = ctx.get('layout') || null;
        if (live) {
          NW._layout = live;
          return live;
        }
      } catch (err) {
        /* fall through to the cached handle */
      }
    }
    return NW._layout || null;
  };

  // --------------------------------------------------------------- apply -----
  NW.apply = function apply(ctx) {
    if (NW._applied) return;
    NW._applied = true;
    const disposers = [];
    const push = (fn) => {
      if (typeof fn === 'function') disposers.push(fn);
    };

    try {
      push(NW.bindLocale(ctx));
    } catch (err) {
      console.error('[novel-writer] locale registration failed', err);
    }

    // Stylesheet: prefer the package-owned `styles` builtin, fall back to a
    // <style> node in <head> (never document.body).
    try {
      const css = NW.CSS_PARTS.join('\n');
      if (typeof styles !== 'undefined' && styles && typeof styles.insert === 'function') {
        push(styles.insert(css));
      } else if (typeof document !== 'undefined') {
        const el = document.createElement('style');
        el.setAttribute('data-novel-writer', '1');
        el.textContent = css;
        (document.head || document.documentElement).appendChild(el);
        push(() => {
          if (el.parentNode) el.parentNode.removeChild(el);
        });
      }
    } catch (err) {
      console.error('[novel-writer] stylesheet injection failed', err);
    }

    // R40: the host provides `layout` from its own client plugin, and plugin
    // apply order is not ours to decide — reading it once here could cache null
    // forever and leave 「收起宿主侧栏」 a dead button with no error. Keep the handle
    // we get now for the unload hook, but let every *use* re-read the service
    // through `NW.layoutService()`, which retries on the injected context and
    // only then falls back to the stale handle.
    try {
      NW._ctx = ctx;
    } catch (err) {
      NW._ctx = null;
    }
    const layout = NW.layoutService();
    // Service handles the dialogs need (uiWorkspace for the native folder
    // picker). Stored on NW so any part can reach them without threading props
    // through every component.
    try {
      NW._workspace = ctx.get('uiWorkspace') || null;
    } catch (err) {
      NW._workspace = null;
    }

    const registerPanels = () => {
      const offMain = ctx.slots.register({ name: 'main', key: PANEL_ID, locale: 'novel-writer' }, () => h(NW.App));
      const offRow = ctx.slots.register(
        { name: 'sidebar.panellist', id: PANEL_ID, order: 5, label: () => NW.t('精神空间'), locale: 'novel-writer' },
        (owner) => h(NW.SidebarIcon, { size: (owner && owner.size) || 16 }),
      );
      return () => {
        try {
          if (layout && layout.panelInfo && layout.panelInfo.getSnapshot().activePanelId === PANEL_ID) layout.selectPanel(null);
        } catch (err) {
          /* ignore */
        }
        if (typeof offRow === 'function') offRow();
        if (typeof offMain === 'function') offMain();
      };
    };

    try {
      if (typeof ctx.slots.inject === 'function') {
        push(ctx.slots.inject('sidebar.panellist', registerPanels));
      } else {
        push(registerPanels());
      }
    } catch (err) {
      console.error('[novel-writer] slot registration failed', err);
      try {
        push(registerPanels());
      } catch (err2) {
        console.error('[novel-writer] slot registration fallback failed', err2);
      }
    }

    if (typeof ctx.effect === 'function') {
      try {
        ctx.effect(() => () => {
          for (let i = disposers.length - 1; i >= 0; i -= 1) {
            try {
              disposers[i]();
            } catch (err) {
              /* ignore */
            }
          }
          NW._applied = false;
        }, 'novel-writer:client');
      } catch (err) {
        /* ignore */
      }
    }
  };
})();
