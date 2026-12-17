;(() => {
  'use strict';

  // ============================================================ Welcome ======
  //
  // The plugin's default screen. Before R5 the main area opened straight into
  // the last chapter, which meant the first thing a new user saw was either an
  // empty editor or somebody else's half-written paragraph. The home screen
  // answers the four questions a writer actually has on open:
  //
  //   1. what am I working on      → 正在创作 (novel cards, newest first)
  //   2. how much have I written   → 创作统计 (book / novel / 7-day / today)
  //   3. where did I submit        → 投稿记录 (status badge + days since)
  //   4. what do I want to do now  → the header actions (new / import / submit
  //                                  / 期刊库 / 投稿管理); R35 ③ dropped the
  //                                  快捷入口 card and promoted the last two.
  //
  // Props are all optional — a missing list renders an empty state rather than
  // throwing, because this component also runs during the very first boot when
  // IndexedDB has nothing in it yet.
  // ===========================================================================

  const STATUS_META = {
    sent: { label: '已投稿', tone: 'idle' },
    pending: { label: '等待回复', tone: 'info' },
    overdue: { label: '已超期', tone: 'warn' },
    accepted: { label: '已过稿', tone: 'ok' },
    rejected: { label: '已退稿', tone: 'danger' },
    published: { label: '已发表', tone: 'brand' },
    withdrawn: { label: '已撤回', tone: 'idle' },
  };

  function tr(key) {
    return typeof NW.t === 'function' ? NW.t(key) : key;
  }

  function fmtWords(value) {
    const n = Number(value) || 0;
    if (typeof NW.fmtWords === 'function') return NW.fmtWords(n);
    if (n >= 10000) return (n / 10000).toFixed(n >= 100000 ? 0 : 1) + ' 万';
    return String(n);
  }

  function dayStamp(value) {
    const n = Number(value) || 0;
    if (!n) return '';
    try {
      return NW.fmtDate ? NW.fmtDate(n) : new Date(n).toLocaleDateString('zh-CN');
    } catch (err) {
      return '';
    }
  }

  function shortDate(value) {
    const n = Number(value) || 0;
    if (!n) return '—';
    const d = new Date(n);
    if (Number.isNaN(d.getTime())) return '—';
    return `${d.getMonth() + 1}月${d.getDate()}日`;
  }

  function statusOf(row) {
    const key = String((row && row.status) || 'sent');
    return STATUS_META[key] || STATUS_META.sent;
  }

  function startOfToday() {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d.getTime();
  }

  /** Local-date key, matching the ledger 90-app.js writes (settings.dailyStats). */
  function dayKeyOf(ms) {
    const d = new Date(ms);
    const pad = (n) => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function chapterWordsOf(row, options) {
    if (!row) return 0;
    if (NW.format && typeof NW.format.chapterWordCount === 'function') return NW.format.chapterWordCount(row, options);
    return Number(row.wordCount) || 0;
  }

  /**
   * R95/R96: 今天 / 近 7 天 come from the per-day ledger, not from "which chapter
   * was touched today". The old heuristic counted a whole chapter's wordCount as
   * today's work, so re-opening an old chapter (or a sync that restamped every
   * chapter) made the day look enormous — opening two chapters literally added
   * both chapters' lengths. The ledger records the actual delta of each save.
   *
   * R96: an empty ledger now means "nothing recorded", i.e. zero — not a licence
   * to fall back to the heuristic, which is exactly the wrong number the writer
   * complained about. The estimate survives only for callers that pass no ledger
   * at all (the app always passes one).
   */
  function ledgerWindow(dailyStats, today) {
    const ledger = dailyStats && typeof dailyStats === 'object' ? dailyStats : null;
    if (!ledger) return null;
    let todayWords = 0;
    let weekWords = 0;
    const DAY = 24 * 60 * 60 * 1000;
    for (let i = 0; i < 7; i += 1) {
      const words = Number(ledger[dayKeyOf(today - i * DAY)]) || 0;
      weekWords += words;
      if (i === 0) todayWords = words;
    }
    return { todayWords: todayWords, weekWords: weekWords };
  }

  /** Aggregate the numbers the stats card shows from the live chapter list. */
  function computeStats(chapters, activeNovelId, dailyStats, countPunctuation) {
    const rows = Array.isArray(chapters) ? chapters : [];
    // Pass the flag explicitly: the module-level mirror in NW.format is updated
    // by an effect *after* the render that saw the new setting, so relying on it
    // here would leave the card one render behind.
    const options = { includePunctuation: countPunctuation !== false };
    const today = startOfToday();
    const weekAgo = today - 6 * 24 * 60 * 60 * 1000;
    let total = 0;
    let novel = 0;
    let estimateToday = 0;
    let estimateWeek = 0;
    let count = 0;
    let touched = 0;

    for (const row of rows) {
      if (!row) continue;
      count += 1;
      const words = chapterWordsOf(row, options);
      total += words;
      if (activeNovelId != null && String(row.novelId) === String(activeNovelId)) novel += words;
      const at = Number(row.updatedAt) || 0;
      if (at >= today) estimateToday += words;
      else if (at >= weekAgo) estimateWeek += words;
      if (at > touched) touched = at;
    }

    const ledger = ledgerWindow(dailyStats, today);
    const todayWords = ledger ? ledger.todayWords : estimateToday;
    const weekWords = ledger ? ledger.weekWords : estimateWeek;
    return { total, novel, todayWords, weekWords, count, touched };
  }

  /**
   * R41 ③: which chapter is the writer actually in? The home screen used to
   * list books only, so "正在创作" named a book but never the chapter — the one
   * thing a returning writer needs in order to resume. The app remembers the
   * last chapter per novel in localStorage (`nw.lastChapterByNovel`, see
   * LS_LAST_CHAPTER in 90-app.js); when that entry is missing or points at a
   * chapter that has since been deleted, fall back to the freshest chapter of
   * that book, then to nothing.
   */
  function pickResume(rows, lastMap, novelId) {
    if (!rows.length) return null;
    const wanted = lastMap ? lastMap[String(novelId)] : null;
    if (wanted != null) {
      const hit = rows.find((row) => String(row.id) === String(wanted));
      if (hit) return hit;
    }
    let best = rows[0];
    let bestAt = -1;
    for (const row of rows) {
      const at = Number(row.updatedAt) || 0;
      if (at > bestAt) { bestAt = at; best = row; }
    }
    return best || null;
  }

  /** Per-novel rollup so each card can show chapters + words + last touched. */
  function rollupNovels(novels, chapters, lastMap, countPunctuation) {
    const list = Array.isArray(novels) ? novels.filter(Boolean) : [];
    const rows = Array.isArray(chapters) ? chapters : [];
    const options = { includePunctuation: countPunctuation !== false };
    const byNovel = new Map();
    for (const row of rows) {
      if (!row) continue;
      const key = String(row.novelId);
      const cell = byNovel.get(key) || { chapters: 0, words: 0, touched: 0, rows: [] };
      cell.chapters += 1;
      cell.words += chapterWordsOf(row, options);
      cell.rows.push(row);
      const at = Number(row.updatedAt) || 0;
      if (at > cell.touched) cell.touched = at;
      byNovel.set(key, cell);
    }
    return list
      .map((novel) => {
        const cell = byNovel.get(String(novel.id)) || { chapters: 0, words: 0, touched: 0, rows: [] };
        return {
          novel,
          chapters: cell.chapters,
          words: cell.words,
          touched: cell.touched || Number(novel.updatedAt) || 0,
          resume: pickResume(cell.rows, lastMap, novel.id),
        };
      })
      .sort((a, b) => b.touched - a.touched);
  }

  /**
   * `extra` renders on the same baseline as the title, right-aligned. The inbox
   * refresh link used to be its own row above the list, which cost a line of
   * height and read as a stray button rather than a property of the card.
   */
  function card(titleText, children, tone, extra) {
    const title = NW.h('h2', { className: 'nw-welcome-cardtitle' }, titleText);
    return NW.h(
      'section',
      { className: 'nw-welcome-card' + (tone ? ' nw-welcome-card-' + tone : '') },
      extra
        ? NW.h('div', { className: 'nw-welcome-cardhead' }, title, NW.h('div', { className: 'nw-welcome-cardact' }, extra))
        : title,
      children,
    );
  }

  function emptyLine(text) {
    return NW.h('p', { className: 'nw-welcome-empty' }, text);
  }

  /**
   * R16 ⑤: every home card shows at most three rows. The rest stay one click
   * away instead of pushing the page down — a writer opening the plugin wants
   * "what was I doing", not a scrollable archive.
   */
  const HOME_LIMIT = 3;

  function foldRows(items, expanded) {
    const all = Array.isArray(items) ? items : [];
    if (expanded || all.length <= HOME_LIMIT) return { visible: all, hidden: 0 };
    return { visible: all.slice(0, HOME_LIMIT), hidden: all.length - HOME_LIMIT };
  }

  function moreRow(hidden, expanded, onToggle) {
    if (hidden <= 0 && !expanded) return null;
    return NW.h(
      'button',
      {
        type: 'button',
        className: 'nw-welcome-more',
        onClick: onToggle,
        'aria-expanded': expanded ? 'true' : 'false',
      },
      expanded ? '收起' : `展开全部 ${hidden} 条`,
      NW.h(
        'span',
        { className: 'nw-welcome-moreico', 'aria-hidden': 'true' },
        NW.icon(expanded ? 'chevup' : 'chevdown', { size: 14 }),
      ),
    );
  }

  /**
   * The studio persists "which chapter was I in" per novel under
   * `nw.lastChapterByNovel` (LS_LAST_CHAPTER in 90-app.js). It is read on every
   * render instead of memoised: the app writes it in an effect right after a
   * chapter switch, so a cached copy would routinely be one chapter behind.
   */
  function readLastChapterMap() {
    try {
      const raw = window.localStorage.getItem('nw.lastChapterByNovel');
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (err) {
      return {};
    }
  }

  function Welcome(props) {
    const p = props || {};
    const showWords = p.showWordCount !== false;
    const novels = Array.isArray(p.novels) ? p.novels.filter(Boolean) : [];
    const chapters = Array.isArray(p.chapters) ? p.chapters : [];
    const submissions = Array.isArray(p.submissions) ? p.submissions : [];
    // R95: the word totals are recounted from the live text (so the 标点 switch
    // applies immediately) — memoised because that walk touches every character
    // of every chapter. The last-chapter map is read on each render but only its
    // serialised value takes part in the memo key, so switching chapters still
    // updates 正在写 without recounting the library.
    const lastMap = readLastChapterMap();
    const lastKey = JSON.stringify(lastMap);
    const stats = NW.React.useMemo(
      () => computeStats(chapters, p.activeNovelId, p.dailyStats, p.countPunctuation),
      [chapters, p.activeNovelId, p.dailyStats, p.countPunctuation],
    );
    const rollups = NW.React.useMemo(
      () => rollupNovels(novels, chapters, lastMap, p.countPunctuation),
      [novels, chapters, lastKey, p.countPunctuation],
    );
    const journalCount = Number(p.journalCount) || 0;
    // R41 ③: a 投稿记录 row stores the title *as mailed*, so a renamed book kept
    // showing its old name on the home screen. The record now carries the book
    // id, which is stable across renames — the row follows it and says what the
    // editor was sent whenever the two differ.
    const liveTitles = new Map();
    for (const novel of novels) {
      if (novel && novel.id != null) liveTitles.set(String(novel.id), String(novel.title || '').trim());
    }
    const submissionTitle = (row) => {
      const stored = String((row && row.title) || '').trim();
      const fallback = stored || String((row && row.subject) || '') || '未命名稿件';
      const id = row && row.novelId != null ? String(row.novelId) : '';
      const live = id ? liveTitles.get(id) || '' : '';
      if (!live || live === stored) return fallback;
      return live + '（投稿时：' + (stored || '未命名稿件') + '）';
    };
    // R16 ⑤: each card folds to three rows and remembers its own state.
    // R226: 正在创作不再折叠 —— 它只报「最近三本」，多余的书在书架上，不在这里。
    const [subsOpen, setSubsOpen] = NW.React.useState(false);
    const [inboxOpen, setInboxOpen] = NW.React.useState(false);

    // NW.ui.btn renders `children` verbatim, so the icon is prepended as a
    // keyed sibling span rather than passed as a separate prop.
    const btn = (label, onClick, kind, iconName, disabled) =>
      NW.ui.btn({
        kind: kind || 'ghost',
        onClick: onClick,
        disabled: !!disabled,
        children: iconName
          ? [
              NW.h('span', { key: 'i', className: 'nw-btn-icon', 'aria-hidden': 'true' }, NW.icon(iconName, { size: 16 })),
              NW.h('span', { key: 't' }, label),
            ]
          : label,
      });

    // R100: the newest book with a remembered chapter is what 「继续写」 means.
    const resumeRow = rollups.find((row) => row && row.resume) || null;
    const resumeTarget =
      resumeRow && typeof p.onResumeChapter === 'function' ? resumeRow : null;

    const header = NW.h(
      'header',
      { className: 'nw-welcome-head' },
      NW.h(
        'div',
        { className: 'nw-welcome-headtext' },
        NW.h('h1', { className: 'nw-welcome-title' }, tr('精神空间')),
        NW.h(
          'p',
          { className: 'nw-welcome-lead' },
          novels.length === 0
            ? ''
            : `共 ${novels.length} 部作品、${stats.count} 个章节${showWords ? `、${fmtWords(stats.total)} 字` : ''}。`,
          // R108: the build the browser actually loaded. When a fix "does not
          // take", the first question is whether the page is still running the
          // previous bundle — this answers it without opening devtools.
          NW.h('span', { className: 'nw-welcome-build' }, ' · v' + (NW.version || '?')),
        ),
      ),
      NW.h(
        'div',
        { className: 'nw-welcome-actions' },
        // R100: 「继续写」 is the one button the home screen exists for — it lands
        // on the chapter the writer left, not merely on the shelf.
        // R118: 「只写 100 字」 is gone; the home screen keeps the 今日目标 ring as
        // its only goal affordance.
        resumeTarget
          ? btn(tr('继续写'), () => p.onResumeChapter(resumeTarget.novel.id, resumeTarget.resume.id), 'primary', 'pencil')
          : null,
        btn(tr('新建小说'), () => typeof p.onNewNovel === 'function' && p.onNewNovel(), resumeTarget ? 'ghost' : 'primary', 'plus'),
        btn(tr('导入'), () => typeof p.onImport === 'function' && p.onImport(), 'ghost', 'upload'),
        btn(
          '投稿',
          () => typeof p.onOpenSubmit === 'function' && p.onOpenSubmit(),
          'ghost',
          'send',
          novels.length === 0,
        ),
        // R35 ③: 期刊库 and 投稿管理 used to live in a 快捷入口 card below the
        // fold — two tools a writer reaches for constantly, one scroll away.
        // They now sit with the other three actions, where the eye already is.
        btn('期刊库', () => typeof p.onOpenJournals === 'function' && p.onOpenJournals(), 'ghost', 'journal'),
        btn('投稿管理', () => typeof p.onOpenSubmitManager === 'function' && p.onOpenSubmitManager(), 'ghost', 'mail'),
      ),
    );

    // ---- 正在创作 ---------------------------------------------------------
    // R16 ⑤: three rows, newest first (rollupNovels already sorts by touched).
    // R226: 只要最近三本，不再有「展开全部」。这一块的用途是「我昨天写到哪了」，
    // 不是书库；多出来的书从书架进，所以这里连展开按钮一起删掉 —— 一个永远只
    // 报三行的列表，长出一个「展开全部」反而让人以为这里就是全部作品。
    const novelRows = (Array.isArray(rollups) ? rollups : []).slice(0, HOME_LIMIT);
    const novelCard = card(
      '正在创作',
      rollups.length === 0
        ? emptyLine('还没有小说。')
        : NW.h(
            'div',
            null,
            NW.h(
              'ul',
              { className: 'nw-welcome-novels' },
              novelRows.map((row) => {
                // R41 ③: resume goes straight to the chapter the writer left,
                // not merely to the book — landing on whatever chapter happens
                // to be first is how a writer loses their place.
                const resume = row.resume || null;
                const resumeTitle = resume ? String(resume.title || '').trim() : '';
                const openRow = () => {
                  if (resume && typeof p.onResumeChapter === 'function') {
                    p.onResumeChapter(row.novel.id, resume.id);
                    return;
                  }
                  if (typeof p.onOpenNovel === 'function') p.onOpenNovel(row.novel.id);
                };
                return NW.h(
                  'li',
                  { key: String(row.novel.id) },
                  NW.h(
                    'button',
                    {
                      type: 'button',
                      className: 'nw-welcome-novel',
                      onClick: openRow,
                    },
                    NW.h('span', { className: 'nw-welcome-novelmark', 'aria-hidden': 'true' }, NW.icon('book', { size: 16 })),
                    NW.h(
                      'span',
                      { className: 'nw-welcome-novelmain' },
                      NW.h('span', { className: 'nw-welcome-novelname' }, row.novel.title || '未命名作品'),
                      resume
                        ? NW.h(
                            'span',
                            { className: 'nw-welcome-novelcurrent' },
                            NW.h('span', { className: 'nw-welcome-novelcurrenttag' }, '正在写'),
                            NW.h('span', { className: 'nw-welcome-novelcurrentname' }, resumeTitle || '未命名章节'),
                          )
                        : null,
                      NW.h(
                        'span',
                        { className: 'nw-welcome-novelmeta' },
                        [
                          `${row.chapters} 章`,
                          showWords ? `${fmtWords(row.words)} 字` : '',
                          shortDate(row.touched),
                        ]
                          .filter(Boolean)
                          .join(' · '),
                      ),
                    ),
                    NW.h('span', { className: 'nw-welcome-novelgo', 'aria-hidden': 'true' }, NW.icon('chevright', { size: 14 })),
                  ),
                );
              }),
            ),
          ),
      'wide',
    );

    // ---- 创作统计 ---------------------------------------------------------
    // R183: hiding counts must not hide the daily goal. Keep the card and the
    // ring, drop only the three number cells (and the numbers in today's text).
    const statCells = showWords
      ? [
          // stats.total 是「所有书」的章节字数之和，stats.novel 只是当前这本书。
          // 原来这里写「全书」，可「全书」在插件里一直指的是「这一本书」（全书搜索、
          // 全书字数），摆在这里会被读成「这本书的合计」，数字却比「本书」还大。
          // 改成「全部作品」，并用 title 把口径写明。
          { k: '全部作品', t: '所有书加起来的总字数', v: fmtWords(stats.total) + ' 字' },
          { k: '本书', t: '当前这本书的总字数', v: fmtWords(stats.novel) + ' 字' },
          { k: '近 7 天', t: '最近 7 天写的字数', v: fmtWords(stats.weekWords) + ' 字' },
        ]
      : [];
    // R100: 今天 shows progress toward the daily goal instead of a bare number.
    // The ring is the whole cell: clicking it asks for a new goal, which is how
    // the number stays honest — a goal you cannot change is a rule, not a goal.
    const dailyGoal = Math.max(0, Math.round(Number(p.dailyGoal) || 0));
    const todayWords = Math.max(0, Number(stats.todayWords) || 0);
    const goalRatio = dailyGoal > 0 ? Math.min(1, todayWords / dailyGoal) : 0;
    const ringR = 15;
    const ringLen = 2 * Math.PI * ringR;
    const todayCell = NW.h(
      'button',
      {
        type: 'button',
        className: 'nw-welcome-stat nw-welcome-statgoal',
        'data-done': goalRatio >= 1 ? '1' : '0',
        onClick: () => typeof p.onSetDailyGoal === 'function' && p.onSetDailyGoal(),
      },
      NW.h('dt', null, '今天'),
      NW.h(
        'dd',
        null,
        dailyGoal > 0
          ? NW.h(
              'svg',
              { className: 'nw-goal-ring', viewBox: '0 0 36 36', width: 30, height: 30, 'aria-hidden': 'true' },
              NW.h('circle', { className: 'nw-goal-track', cx: 18, cy: 18, r: ringR }),
              NW.h('circle', {
                className: 'nw-goal-fill',
                cx: 18,
                cy: 18,
                r: ringR,
                transform: 'rotate(-90 18 18)',
                strokeDasharray: ringLen,
                strokeDashoffset: ringLen * (1 - goalRatio),
              }),
            )
          : null,
        NW.h(
          'span',
          { className: 'nw-goal-text' },
          showWords
            ? dailyGoal > 0
              ? `${fmtWords(todayWords)} / ${fmtWords(dailyGoal)} 字`
              : `${fmtWords(todayWords)} 字`
            : dailyGoal > 0
              ? goalRatio >= 1
                ? '已达成'
                : '进行中'
              : '设置目标',
        ),
      ),
    );
    const statsCard = card(
      showWords ? '创作统计' : '今日目标',
      NW.h(
        'dl',
        { className: 'nw-welcome-stats' + (showWords ? '' : ' is-goalonly') },
        statCells.map((cell) =>
          NW.h(
            'div',
            { key: cell.k, className: 'nw-welcome-stat', title: cell.t || undefined },
            NW.h('dt', null, cell.k),
            NW.h('dd', null, cell.v),
          ),
        ),
        todayCell,
      ),
    );

    // ---- 投稿记录 ---------------------------------------------------------
    // R16 ⑤: same three-row fold as the other cards.
    const subsFold = foldRows(submissions, subsOpen);
    const subsCard = card(
      '投稿记录',
      submissions.length === 0
        ? emptyLine('还没有投稿记录。')
        : NW.h(
            'div',
            null,
            NW.h(
              'ul',
              { className: 'nw-welcome-subs' },
              subsFold.visible.map((row) => {
                const meta = statusOf(row);
                const days = Number(row.daysAgo);
                const open = typeof p.onOpenSubmitManager === 'function';
                return NW.h(
                  'li',
                  { key: String(row.id), className: 'nw-welcome-subrow' },
                  // R34 a: a submission row is a door into 投稿管理, not a label.
                  // The whole row is the hit target; the badge rides outside the
                  // button so a status change never sits under the cursor.
                  NW.h(
                    'button',
                    {
                      type: 'button',
                      className: 'nw-welcome-sub nw-welcome-subbtn',
                      title: `${submissionTitle(row)} — 打开投稿管理`,
                      disabled: !open,
                      onClick: () => open && p.onOpenSubmitManager(),
                    },
                    NW.h(
                      'span',
                      { className: 'nw-welcome-submain' },
                      NW.h('span', { className: 'nw-welcome-subtitle' }, submissionTitle(row)),
                      NW.h(
                        'span',
                        { className: 'nw-welcome-submeta' },
                        `${row.journalName || '未指定期刊'} · ${dayStamp(row.at)}` +
                          (Number.isFinite(days) && days > 0 ? ` · ${days} 天前` : ''),
                      ),
                    ),
                    open
                      ? NW.h(
                          'span',
                          { className: 'nw-welcome-subarrow', 'aria-hidden': 'true' },
                          NW.icon('caret', { size: 13 }),
                        )
                      : null,
                  ),
                  NW.h('span', { className: 'nw-badge', 'data-tone': meta.tone }, meta.label),
                );
              }),
            ),
            moreRow(subsFold.hidden, subsOpen, () => setSubsOpen((v) => !v)),
          ),
      'subs',
    );

    // ---- 收件箱 -----------------------------------------------------------
    // R8 ⑦: the journals answer by mail, so the home screen has to show the
    // mailbox — otherwise a reply only exists inside some web mail tab. The IMAP
    // read takes seconds, which is why this is a card state and not a modal: the
    // rest of the home screen renders immediately.
    const inboxProp = p.inbox && typeof p.inbox === 'object' ? p.inbox : {};
    const inboxMessages = Array.isArray(inboxProp.messages) ? inboxProp.messages : [];
    const inboxUnseen = Number(inboxProp.unseen) || 0;
    const inboxStatus = String(inboxProp.status || 'idle');

    /** RFC 2822 header → `MM-DD` / `HH:MM`, falling back to the raw header. */
    const mailStamp = (value) => {
      const text = String(value || '').trim();
      if (!text) return '';
      const at = Date.parse(text);
      if (!Number.isFinite(at)) return text.slice(0, 24);
      return dayStamp(at);
    };

    let inboxBody;
    if (inboxStatus === 'loading' && inboxMessages.length === 0) {
      // R19 C2: a spinner alone left the card at one line of height and the
      // page jumped when the mail arrived. Three skeleton rows hold the space
      // the real rows will take, so nothing moves.
      inboxBody = NW.h(
        'div',
        { className: 'nw-skel', 'aria-hidden': 'true' },
        NW.h('span', { className: 'nw-skel-row' }),
        NW.h('span', { className: 'nw-skel-row' }),
        NW.h('span', { className: 'nw-skel-row' }),
      );
    } else if (inboxProp.error) {
      inboxBody = NW.h(
        'div',
        null,
        // R62: the prefix 「读取收件箱失败：」 was glued onto whatever the host
        // threw, producing 「读取收件箱失败：Failed to fetch」. The error arriving
        // here is already a full Chinese sentence (see inboxErrorText), so this
        // only adds one when a raw host string slipped past it.
        NW.h(
          'p',
          { className: 'nw-welcome-empty nw-welcome-inboxerr' },
          /[\u4e00-\u9fa5]/.test(String(inboxProp.error))
            ? String(inboxProp.error)
            : '读取收件箱失败：' + String(inboxProp.error),
        ),
        inboxProp.hint ? NW.h('p', { className: 'nw-welcome-empty' }, inboxProp.hint) : null,
        NW.h(
          'div',
          { className: 'nw-inline', style: { marginTop: '8px' } },
          NW.h(
            'button',
            {
              type: 'button',
              className: 'nw-link',
              onClick: () => typeof p.onRefreshInbox === 'function' && p.onRefreshInbox(),
            },
            tr('刷新'),
          ),
        ),
      );
    } else if (inboxProp.enabled === false) {
      // Configured but switched off: the host deliberately skips the IMAP
      // round trip, so show the switch rather than pretending the box is empty.
      inboxBody = NW.h(
        'div',
        null,
        NW.h('p', { className: 'nw-welcome-empty' }, '收件箱已关闭。'),
        NW.h(
          'div',
          { className: 'nw-inline', style: { marginTop: '8px' } },
          NW.h(
            'button',
            {
              type: 'button',
              className: 'nw-link',
              onClick: () => typeof p.onOpenSettings === 'function' && p.onOpenSettings(),
            },
            '去打开 →',
          ),
        ),
      );
    } else if (!inboxProp.configured) {
      inboxBody = NW.h(
        'div',
        null,
        NW.h(
          'p',
          { className: 'nw-welcome-empty' },
          '还没有配置收件邮箱。',
        ),
        NW.h(
          'div',
          { className: 'nw-inline', style: { marginTop: '8px' } },
          NW.h(
            'button',
            {
              type: 'button',
              className: 'nw-link',
              onClick: () => typeof p.onOpenSettings === 'function' && p.onOpenSettings(),
            },
            '去设置 →',
          ),
        ),
      );
    } else if (inboxMessages.length === 0) {
      inboxBody = emptyLine('收件箱是空的。');
    } else {
      // R16 ⑤: newest first (the host already sorts by UID descending), three
      // rows, and a per-row delete button.
      const inboxFold = foldRows(inboxMessages, inboxOpen);
      inboxBody = NW.h(
        'div',
        null,
        NW.h(
          'ul',
          { className: 'nw-welcome-subs' },
          inboxFold.visible.map((row, index) =>
            // R12 ④: these rows used to be plain <li> text — the list looked
            // clickable and did nothing. Each one is now a button that opens the
            // mail in a reader dialog (headers + decoded body).
            NW.h(
              'li',
              { key: String(row.uid || row.messageId || index), className: 'nw-welcome-subrow' },
              NW.h(
                'button',
                {
                  type: 'button',
                  className: 'nw-welcome-sub nw-welcome-subbtn' + (row.unseen ? ' nw-welcome-sub-unread' : ''),
                  title: `${String(row.subject || '（无主题）')} — 点击阅读`,
                  onClick: () => {
                    if (typeof p.onOpenMail === 'function') p.onOpenMail(row);
                  },
                },
                NW.h(
                  'span',
                  { className: 'nw-welcome-submain' },
                  NW.h('span', { className: 'nw-welcome-subtitle' }, String(row.subject || '（无主题）')),
                  NW.h(
                    'span',
                    { className: 'nw-welcome-submeta' },
                    `${String(row.from || row.address || '未知发件人')} · ${mailStamp(row.date)}`,
                  ),
                ),
                row.unseen ? NW.h('span', { className: 'nw-badge', 'data-tone': 'brand' }, tr('未读')) : null,
                NW.h('span', { className: 'nw-welcome-subarrow', 'aria-hidden': 'true' }, NW.icon('caret', { size: 14 })),
              ),
              NW.h(
                'button',
                {
                  type: 'button',
                  className: 'nw-welcome-subdel',
                  title: tr('删除这封邮件'),
                  'aria-label': tr('删除这封邮件'),
                  onClick: () => {
                    if (typeof p.onDeleteMail === 'function') p.onDeleteMail(row);
                  },
                },
                NW.icon('trash', { size: 14 }),
              ),
            ),
          ),
        ),
        moreRow(inboxFold.hidden, inboxOpen, () => setInboxOpen((v) => !v)),
      );
    }

    const inboxCard = card(
      '收件箱' + (inboxUnseen > 0 ? ` · ${inboxUnseen} 未读` : ''),
      NW.h('div', null, inboxBody),
      'inbox',
      // R17: the refresh control sits on the title row instead of owning a row
      // of its own above the list.
      inboxProp.configured
        ? NW.h(
            'button',
            {
              type: 'button',
              className: 'nw-welcome-refresh',
              title: tr('刷新收件箱'),
              'aria-label': tr('刷新收件箱'),
              disabled: inboxStatus === 'loading',
              onClick: () => typeof p.onRefreshInbox === 'function' && p.onRefreshInbox(),
            },
            NW.icon('refresh', { size: 14, className: 'nw-welcome-refreshicon' }),
          )
        : null,
    );

    // R35 ③: 快捷入口 is gone. 期刊库 / 投稿管理 moved up into the header, and
    // 设置 already has a permanent home in the sidebar — a card whose only job
    // was to repeat two links one scroll below their real home was pure height.

    // R54e: 四张卡按「列」排，不再按「两行」排。
    //
    // 原来是两个独立的 .nw-welcome-grid，每行两张：第一行 正在创作 + 创作统计，
    // 第二行 收件箱 + 投稿记录。问题出在 `align-items:start` —— 卡片各自按内容
    // 高度落座，而「创作统计」只有 2×2 的数字、比「正在创作」矮得多，于是第一行
    // 右侧在统计卡下面空出一大块，接着才是第二行的投稿记录。用户看到的就是
    // 「创作统计与投稿记录之间有一大段空白」。
    //
    // 现在改成一列两卡的结构：左列 正在创作 → 收件箱，右列 创作统计 → 投稿记录。
    // 同一列里的两张卡紧挨着（列内 flex，间距就是原本的 --nw-sp-4），空白消失，
    // 而且信息分组也顺了：左列是「我的书和来信」，右列是「数字和投出去的稿」。
    return NW.h(
      'div',
      { className: 'nw-welcome' },
      NW.h(
        'div',
        { className: 'nw-welcome-inner' },
        header,
        NW.h(
          'div',
          { className: 'nw-welcome-cols' },
          NW.h('div', { className: 'nw-welcome-col' }, novelCard, inboxCard),
          NW.h('div', { className: 'nw-welcome-col' }, statsCard, subsCard),
        ),
      ),
    );
  }

  NW.Welcome = Welcome;

  // ------------------------------------------------------------------ css ---
  NW.CSS_PARTS.push(`
/* ============================================================== welcome ==
   A reading column, not a dashboard: one max-width container, card surfaces
   derived from the same --nw-* tokens the editor uses, so every theme
   (including 报纸 / 杂志) restyles the home screen for free. */
.nw-welcome{
  height:100%;min-height:0;overflow:auto;
  /* R13: cqw, not vw — the home screen is a column inside the host shell, so a
     1400px window with a 360px host sidebar still gets a ~480px panel. Vertical
     padding stays in vh: an inline-size container has no height axis. */
  padding:clamp(20px,4vh,48px) clamp(16px,4cqw,40px);
  background:var(--nw-bg);color:var(--nw-fg);
  font-family:var(--nw-ui-font);
  -webkit-font-smoothing:antialiased;
}
.nw-welcome-inner{max-width:940px;margin:0 auto;display:flex;flex-direction:column;gap:var(--nw-sp-5);}
.nw-btn-icon{display:inline-flex;align-items:center;flex:0 0 auto;}

.nw-welcome-head{
  position:relative;
  display:flex;align-items:flex-end;justify-content:space-between;gap:var(--nw-sp-4);flex-wrap:wrap;
  padding-bottom:var(--nw-sp-5);
}
/* R19 B4: the home screen had no focal point — a title, a sentence, three
   buttons, then four identical cards. The hero rule gives the eye a place to
   land and separates "what this is" from "what you do next". It fades out to
   the right so it reads as a gesture, not as a table border. */
.nw-welcome-head::after{
  content:'';position:absolute;left:0;right:0;bottom:0;height:1px;
  background:linear-gradient(90deg, var(--nw-line-strong), var(--nw-line-soft) 42%, transparent 88%);
}
.nw-welcome-headtext{min-width:0;flex:1 1 320px;}
.nw-welcome-title{
  margin:0 0 var(--nw-sp-0);font-family:var(--nw-reading-font);font-weight:600;
  font-size:clamp(24px,2.9cqw,31px);line-height:1.2;letter-spacing:.005em;color:var(--nw-fg);
}
/* R21: this rule used to live on .nw-welcome-sub, which is ALSO the class of a
   submission / mail row (flex, 8px padding, --nw-sunken fill). The header line
   therefore rendered as a grey capsule with the summary text floating inside
   it. The header keeps its own name now. */
.nw-welcome-lead{margin:0;font-size:var(--nw-fs-second);line-height:1.6;color:var(--nw-fg-soft);}
/* R108: the loaded build, so "the fix did not take" can be told apart from
   "the page is still running yesterday's bundle" without devtools. */
.nw-welcome-build{font-variant-numeric:tabular-nums;opacity:.62;white-space:nowrap;}
.nw-welcome-actions{display:flex;align-items:center;gap:var(--nw-sp-2);flex-wrap:wrap;}

/* min(280px,100%) — a plain minmax(280px,1fr) overflows as soon as the panel
   itself is narrower than 280px, which happens the moment the host sidebar is
   open on a laptop. */
/* R21: cards hug their own content (align-items:start). Stretching them made a
   one-row card (正在创作 with a single novel) into a half-empty panel, which read
   worse than a shorter card. */
.nw-welcome-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(280px,100%),1fr));gap:var(--nw-sp-4);align-items:start;}
/* R54e: two columns of cards, each column a plain stack. The old layout paired
   cards across two grids, so a short card (创作统计) left a hole beside a tall
   one and the next row started below the hole — the blank stretch the writer
   reported between 创作统计 and 投稿记录. A column is a flex stack: its cards
   simply follow one another, so there is nothing to leave a hole with.
   Collapsed below 620px by the container tier at the end of this file (the
   plugin is a column inside the host shell, so window width is the wrong axis
   — .nw-welcome is measured against @container nw). */
.nw-welcome-cols{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--nw-sp-4);align-items:start;}
.nw-welcome-col{display:flex;flex-direction:column;gap:var(--nw-sp-4);min-width:0;}
.nw-welcome-card{
  min-width:0;padding:var(--nw-sp-4);
  border:1px solid var(--nw-line-soft);
  border-radius:var(--nw-r-card);
  background:var(--nw-surface-overlay);
  box-shadow:var(--nw-shadow-1);
}
.nw-welcome-cardtitle{
  margin:0 0 var(--nw-sp-3);
  font-size:var(--nw-fs-micro);font-weight:600;letter-spacing:.06em;text-transform:none;
  color:var(--nw-fg-soft);
}
/* R19 C2: skeleton placeholders. The sweep is one gradient travelling across a
   muted bar; it stops entirely under prefers-reduced-motion. */
.nw-skel{display:flex;flex-direction:column;gap:var(--nw-sp-1);padding:var(--nw-sp-0) 0;}
.nw-skel-row{
  display:block;height:34px;border-radius:var(--nw-r-control);
  background:linear-gradient(90deg,
    color-mix(in srgb, var(--nw-fg) 6%, transparent) 0%,
    color-mix(in srgb, var(--nw-fg) 12%, transparent) 42%,
    color-mix(in srgb, var(--nw-fg) 6%, transparent) 84%);
  background-size:220% 100%;
  animation:nw-skel 1.25s ease-in-out infinite;
}
@keyframes nw-skel{from{background-position:120% 0;}to{background-position:-20% 0;}}
.nw-welcome-empty{margin:0;font-size:var(--nw-fs-second);line-height:1.7;color:var(--nw-fg-soft);}

/* -------------------------------------------------------- 正在创作 ----- */
.nw-welcome-novels{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:2px;}
.nw-welcome-novel{
  display:flex;align-items:center;gap:var(--nw-sp-3);width:100%;
  padding:9px 8px;border:0;border-radius:var(--nw-r-control);
  background:transparent;color:inherit;text-align:left;cursor:pointer;
  font-family:inherit;font-size:var(--nw-fs-second);
  transition:background-color var(--nw-dur,var(--nw-dur)) var(--nw-ease,ease);
}
.nw-welcome-novel:hover{background:var(--nw-sunken);}
.nw-welcome-novel:focus-visible{outline:2px solid var(--nw-brand);outline-offset:2px;}
.nw-welcome-novelmark{color:var(--nw-fg-soft);display:flex;flex:0 0 auto;}
.nw-welcome-novelmain{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1 1 auto;}
.nw-welcome-novelname{font-weight:500;color:var(--nw-fg);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
/* R41 ③: the chapter the writer left off in — the one line that makes
   「正在创作」 actionable rather than a mere book shelf. Kept quieter than the
   title so a list of books still scans as a list of books. */
.nw-welcome-novelcurrent{display:flex;align-items:baseline;gap:6px;min-width:0;font-size:var(--nw-fs-micro);color:var(--nw-fg-soft);}
.nw-welcome-novelcurrenttag{flex:0 0 auto;opacity:.75;}
.nw-welcome-novelcurrentname{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--nw-brand);}
.nw-welcome-novelmeta{font-size:var(--nw-fs-micro);color:var(--nw-fg-soft);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.nw-welcome-novelgo{color:var(--nw-idle);display:flex;flex:0 0 auto;}

/* -------------------------------------------------------- 创作统计 ----- */
/* R21: auto-fit gave three columns inside the card, so the fourth cell (今天)
   dropped alone onto a second row and the block looked broken. Four cells want
   a deliberate 2x2, not whatever the width happens to allow. */
.nw-welcome-stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--nw-sp-2);margin:0;}
.nw-welcome-stats.is-goalonly{grid-template-columns:minmax(0,1fr);}
.nw-welcome-stat{
  padding:var(--nw-sp-2) var(--nw-sp-3);border-radius:var(--nw-r-control);
  background:var(--nw-sunken);
}
.nw-welcome-stat dt{font-size:var(--nw-fs-micro);color:var(--nw-fg-soft);}
.nw-welcome-stat dd{
  margin:2px 0 0;font-family:var(--nw-reading-font);font-weight:600;
  font-size:16px;line-height:1.3;color:var(--nw-fg);font-variant-numeric:tabular-nums;
}
/* R100: 今天 is a goal ring, and the whole cell is the way to change the goal.
   It is a button that looks like the other cells until hovered — the number is
   the point, not the affordance. */
.nw-welcome-statgoal{
  display:block;width:100%;text-align:left;border:1px solid transparent;
  font:inherit;color:inherit;cursor:pointer;transition:border-color .15s ease,background .15s ease;
}
.nw-welcome-statgoal:hover{border-color:var(--nw-line-soft);}
.nw-welcome-statgoal:focus-visible{outline:2px solid var(--nw-brand);outline-offset:1px;}
.nw-welcome-statgoal dd{display:flex;align-items:center;gap:8px;}
.nw-goal-ring{flex:0 0 auto;transform:rotate(0deg);}
.nw-goal-track{fill:none;stroke:color-mix(in srgb,var(--nw-line) 55%,transparent);stroke-width:3;}
.nw-goal-fill{
  fill:none;stroke:var(--nw-brand);stroke-width:3;stroke-linecap:round;
  transition:stroke-dashoffset .4s ease;
}
.nw-welcome-statgoal[data-done="1"] .nw-goal-fill{stroke:var(--nw-success,var(--nw-brand));}
.nw-goal-text{font-variant-numeric:tabular-nums;}

/* -------------------------------------------------------- 投稿记录 ----- */
.nw-welcome-subs{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:var(--nw-sp-0);}
.nw-welcome-sub{
  display:flex;align-items:center;justify-content:space-between;gap:var(--nw-sp-3);
  padding:8px 10px;border-radius:var(--nw-r-control);background:var(--nw-sunken);
}
.nw-welcome-submain{display:flex;flex-direction:column;gap:2px;min-width:0;}
.nw-welcome-subtitle{font-size:var(--nw-fs-second);font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.nw-welcome-submeta{font-size:var(--nw-fs-micro);color:var(--nw-fg-soft);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}

/* -------------------------------------------------------- 收件箱 ------- */
/* Unread is a left rule rather than a bolder title: the card is narrow and the
   subject line is already truncated, so weight alone disappears. */
.nw-welcome-sub-unread{
  background:color-mix(in srgb, var(--nw-brand) 8%, var(--nw-sunken));
  box-shadow:inset 2px 0 0 var(--nw-brand);
}

/* R12 ④: the row is a real button now, so it needs the button resets that the
   generic .nw-welcome-sub never had (it started life as a static li). */
.nw-welcome-subbtn{
  width:100%;border:1px solid transparent;font-family:inherit;text-align:left;
  color:var(--nw-fg);cursor:pointer;
  transition:background var(--nw-dur) ease,border-color var(--nw-dur) ease,transform var(--nw-dur) ease;
}
.nw-welcome-subbtn:hover{
  border-color:var(--nw-line-strong);
  background:color-mix(in srgb, var(--nw-fg) 6%, var(--nw-sunken));
}
.nw-welcome-subbtn:hover .nw-welcome-subarrow{opacity:1;transform:none;}
.nw-welcome-subbtn:focus-visible{outline:2px solid var(--nw-brand);outline-offset:2px;}
.nw-welcome-subarrow{
  display:inline-flex;flex:0 0 auto;color:var(--nw-fg-soft);
  opacity:0;transform:translateX(-3px);
  transition:opacity var(--nw-dur) ease,transform var(--nw-dur) ease;
}
.nw-welcome-sub-unread .nw-welcome-subtitle{font-weight:600;}

/* R16 ⑤: an inbox row is now button + delete button side by side. The delete
   sits outside the reading button so a mis-click never opens the mail, and it
   only becomes visible on hover/focus — the list stays quiet until you aim. */
.nw-welcome-subrow{display:flex;align-items:stretch;gap:4px;}
.nw-welcome-subrow > .nw-welcome-subbtn{flex:1 1 auto;min-width:0;}
/* R34 a: the status badge sits beside the row button, so it must not stretch. */
.nw-welcome-subrow > .nw-badge{flex:0 0 auto;align-self:center;}
.nw-welcome-subdel{
  flex:0 0 auto;display:inline-flex;align-items:center;justify-content:center;
  width:30px;padding:0;border-radius:var(--nw-r-control);
  border:1px solid transparent;background:transparent;
  color:var(--nw-fg-soft);font-family:inherit;cursor:pointer;
  opacity:0;pointer-events:none;
  transition:opacity var(--nw-dur) ease,color var(--nw-dur) ease,background var(--nw-dur) ease,border-color var(--nw-dur) ease;
}
.nw-welcome-subrow:hover .nw-welcome-subdel,
.nw-welcome-subdel:focus-visible{opacity:1;pointer-events:auto;}
.nw-welcome-subdel:hover{
  color:var(--nw-danger);
  border-color:color-mix(in srgb, var(--nw-danger) 34%, transparent);
  background:color-mix(in srgb, var(--nw-danger) 10%, transparent);
}
.nw-welcome-subdel:focus-visible{outline:2px solid var(--nw-brand);outline-offset:2px;}
/* B39: 触屏没有 hover。收件箱的删除按钮靠 :hover 显形，在手机上就永远点不到；
   只看得到、点不到比没有还糟。触屏一律常显。 */
@media (hover: none){
  .nw-welcome-subdel{opacity:1;pointer-events:auto;}
  .nw-welcome-subarrow{opacity:1;transform:none;}
}

/* R16 ⑤: the fold footer shared by all three cards. */
.nw-welcome-more{
  display:flex;align-items:center;justify-content:center;gap:var(--nw-sp-0);
  width:100%;margin-top:var(--nw-sp-1);padding:6px 10px;
  border-radius:var(--nw-r-control);border:1px solid var(--nw-line);
  background:transparent;color:var(--nw-fg-soft);
  font-family:inherit;font-size:var(--nw-fs-micro);cursor:pointer;
  transition:color var(--nw-dur) ease,border-color var(--nw-dur) ease,background var(--nw-dur) ease;
}
.nw-welcome-more:hover{
  color:var(--nw-fg);
  border-color:var(--nw-line-strong);
  background:color-mix(in srgb, var(--nw-fg) 5%, transparent);
}
.nw-welcome-more:focus-visible{outline:2px solid var(--nw-brand);outline-offset:2px;}
.nw-welcome-moreico{display:inline-flex;flex:0 0 auto;}
.nw-welcome-inboxbusy{padding:4px 0;}
.nw-welcome-inboxerr{color:var(--nw-danger);}
/* .nw-link is written for anchors; on a <button> the UA background/border/padding
   have to be cleared or the refresh link renders as a grey pill.
   No underline here: on the home screen these are inline actions sitting inside
   a text line, and a rule under them reads as a broken border rather than as a
   link. Colour + hover is enough. */
.nw-welcome .nw-link{border-bottom:0;text-decoration:none;color:var(--nw-brand);}
.nw-welcome button.nw-link{
  padding:0;background:none;border:0;cursor:pointer;font-family:inherit;
  border-bottom:0;text-decoration:none;color:var(--nw-brand);
}
.nw-welcome button.nw-link:hover{text-decoration:underline;text-underline-offset:2px;}
.nw-welcome button.nw-link:focus-visible{outline:2px solid var(--nw-brand);outline-offset:2px;}

/* Status badge — one shape, five tones; the tones ride the alias state tokens
   so a dark theme flips them without a second rule. */
.nw-badge{
  flex:0 0 auto;display:inline-flex;align-items:center;
  height:20px;padding:0 8px;border-radius:var(--nw-r-pill);
  font-size:var(--nw-fs-tiny);line-height:1;white-space:nowrap;
  background:color-mix(in srgb, var(--nw-fg-soft) 12%, transparent);
  color:var(--nw-fg-soft);
}
.nw-badge[data-tone="info"]{background:color-mix(in srgb, var(--nw-brand) 16%, transparent);color:var(--nw-brand);}
.nw-badge[data-tone="ok"]{background:color-mix(in srgb, var(--nw-ok) 18%, transparent);color:var(--nw-ok);}
.nw-badge[data-tone="danger"]{background:color-mix(in srgb, var(--nw-danger) 16%, transparent);color:var(--nw-danger);}
.nw-badge[data-tone="brand"]{background:color-mix(in srgb, var(--nw-brand) 22%, transparent);color:var(--nw-brand);}
.nw-badge[data-tone="idle"]{background:color-mix(in srgb, var(--nw-fg-soft) 10%, transparent);color:var(--nw-fg-soft);}



/* R17: card header row — title on the left, one inline action on the right. */
.nw-welcome-cardhead{display:flex;align-items:center;justify-content:space-between;gap:var(--nw-sp-2);margin:0 0 var(--nw-sp-3);}
.nw-welcome-cardhead .nw-welcome-cardtitle{margin:0;}
.nw-welcome-cardact{display:inline-flex;align-items:center;gap:4px;flex:0 0 auto;}
.nw-welcome-refresh{
  display:inline-flex;align-items:center;justify-content:center;
  width:26px;height:26px;padding:0;
  border:1px solid transparent;border-radius:var(--nw-r-control);
  background:transparent;color:var(--nw-fg-soft);cursor:pointer;
  transition:background-color var(--nw-dur) ease,color var(--nw-dur) ease,border-color var(--nw-dur) ease;
}
.nw-welcome-refresh:hover:not(:disabled){background:var(--nw-sunken);border-color:var(--nw-line);color:var(--nw-fg);}
.nw-welcome-refresh:disabled{opacity:.5;cursor:default;}
.nw-welcome-refresh:focus-visible{outline:2px solid var(--nw-brand);outline-offset:2px;}
.nw-welcome-refresh:disabled .nw-welcome-refreshicon{animation:nw-refresh-spin 1s linear infinite;}
@keyframes nw-refresh-spin{from{transform:rotate(0deg);}to{transform:rotate(360deg);}}
@media (prefers-reduced-motion: reduce){
  .nw-welcome-refresh:disabled .nw-welcome-refreshicon{animation:none;}
  .nw-skel-row{animation:none;background:color-mix(in srgb, var(--nw-fg) 8%, transparent);}
}

/* R13: container tiers, not window tiers — the home screen is a column. */
@container nw (max-width: 620px){
  .nw-welcome{padding:20px 14px;}
  .nw-welcome-stats{grid-template-columns:minmax(0,1fr);}
  /* R54e: one column of cards. The reading order stays my books → mail →
     numbers → submissions, which is what the two-column layout already reads
     as when you scan top-to-bottom in each column. */
  .nw-welcome-cols{grid-template-columns:minmax(0,1fr);}
}
`);
})();
