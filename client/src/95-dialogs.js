;(() => {
  'use strict';

  const { useState, useEffect, useRef, useCallback, useMemo } = React;

  NW.dialogs = {};

  function errText(err, fallback) {
    if (!err) return fallback || '操作失败';
    const base = NW.errText ? NW.errText(err, fallback) : (err && err.message ? String(err.message) : String(err));
    // R34: when every model was tried, the host's message for the last one is
    // rarely the whole story — name the models so 「失败了」 becomes actionable.
    const tried = err && Array.isArray(err.tried) ? err.tried : null;
    if (!tried || !tried.length) return base;
    const names = tried
      .slice(0, 3)
      .map((row) => String((row && row.label) || '').trim())
      .filter(Boolean);
    if (!names.length) return base;
    return base + '（已尝试：' + names.join('、') + (tried.length > 3 ? ' 等 ' + tried.length + ' 个模型' : '') + '）';
  }

  /** Current editor text (falls back to the stored chapter body). */
  function textOf(props) {
    const p = props || {};
    if (typeof p.getText === 'function') {
      try {
        const value = p.getText();
        if (value != null) return String(value);
      } catch (err) {
        /* fall through */
      }
    }
    return String((p.chapter && p.chapter.content) || '');
  }

  function fmtSize(bytes) {
    const n = Number(bytes) || 0;
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    return (n / 1024 / 1024).toFixed(1) + ' MB';
  }

  /**
   * Shared dialog chrome. Owns the two dismissal affordances every modal needs:
   * Escape, and a click on the mask outside the panel. Without these a dialog
   * can only be closed via its own button, which strands the user when that
   * button scrolls out of view and leaves every control underneath blocked.
   */
  function ModalShell(props) {
    const { title, children, footer, width, onClose } = props;
    NW.useModalEscape(typeof onClose === 'function', onClose);
    // F2：所有走 modal()/ModalShell 的对话框共用同一套焦点规则——打开时把焦点
    // 送进正文，Tab 不许跑出 .nw-modal，关闭时（仍在最上层才）把焦点还给打开它
    // 的控件。useDialogFocus() 返回一个 ref，挂到 .nw-modal 根节点上即可。
    const boxRef = NW.useDialogFocus();
    const onPointerDown = (ev) => {
      if (ev.target === ev.currentTarget && typeof onClose === 'function') onClose();
    };
    return h(
      'div',
      { className: 'nw-modal-mask', role: 'presentation', onPointerDown: onPointerDown },
      h(
        'div',
        { ref: boxRef, className: 'nw-modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': title, style: width ? { maxWidth: width } : undefined },
        h('div', { className: 'nw-modal-head' }, h('h2', null, title)),
        h('div', { className: 'nw-modal-body' }, children),
        footer ? h('div', { className: 'nw-modal-foot' }, footer) : null,
      ),
    );
  }

  function modal(title, children, footer, width, onClose) {
    return h(ModalShell, { title: title, children: children, footer: footer, width: width, onClose: onClose });
  }

  function closeBtn(props) {
    return NW.ui.btn({ onClick: props.onClose, children: NW.t('关闭') });
  }

  // ================================================== shared dialog atoms ====
  // NW.ui deliberately stays small; these cover the controls the newer panels
  // need and it does not expose: a real range slider (NW.ui.input drops
  // min/max/step), a collapsed fold, a badge, and a theme chip with a swatch.

  function rangeInput(props) {
    const p = props || {};
    const valueOf = (ev) => {
      const raw = ev && ev.target ? ev.target.value : 0;
      return Number(raw);
    };
    // B19: 拖动时只改本地预览，松手 / 键盘调整结束 / 失焦才落盘。
    const commit = (ev) => {
      if (typeof p.onCommit === 'function') p.onCommit(valueOf(ev));
    };
    return h('input', {
      type: 'range',
      className: 'nw-input nw-range',
      value: p.value == null ? 0 : p.value,
      min: p.min == null ? 0 : p.min,
      max: p.max == null ? 100 : p.max,
      step: p.step == null ? 1 : p.step,
      style: p.style || { padding: 0, width: '100%' },
      'aria-label': p.ariaLabel || p.label || undefined,
      onChange: (ev) => {
        if (typeof p.onChange === 'function') p.onChange(valueOf(ev));
      },
      onPointerUp: commit,
      onKeyUp: commit,
      onBlur: commit,
    });
  }

  /**
   * Segmented control. Prefers the shared NW.ui.seg atom and degrades to the
   * same markup hand-built, so this file keeps working even if the atom is
   * missing from an older build of the host bundle.
   */
  function segControl(props) {
    const p = props || {};
    if (NW.ui && typeof NW.ui.seg === 'function') return NW.ui.seg(p);
    return h(
      'div',
      { className: 'nw-seg', role: 'group', 'aria-label': p.ariaLabel || undefined },
      (p.options || []).map((opt) =>
        NW.ui.btn({
          key: String(opt.value),
          kind: p.value === opt.value ? 'primary' : 'default',
          onClick: () => {
            if (typeof p.onChange === 'function') p.onChange(opt.value);
          },
          children: opt.label,
        }),
      ),
    );
  }

  function foldBox(props) {
    const p = props || {};
    const open = !!p.open;
    return h(
      'div',
      { className: 'nw-fold' + (open ? ' nw-fold-open' : '') },
      h(
        'div',
        { className: 'nw-fold-head' },
        NW.ui.btn({
          kind: 'ghost',
          onClick: () => {
            if (typeof p.onToggle === 'function') p.onToggle(!open);
          },
          children: (open ? '\u25be ' : '\u25b8 ') + String(p.title || ''),
        }),
        p.extra || null,
      ),
      open ? h('div', { className: 'nw-fold-body' }, p.children) : null,
    );
  }

  function badge(text, kind) {
    return h('span', { className: 'nw-badge', 'data-kind': kind || 'info' }, String(text));
  }

  /**
   * R16 ⑩: 期刊水平等级 chip. The code comes from the host (`tierOfTags`), the
   * label is localised here so the same code can render in either language.
   */
  const TIER_TEXT = {
    national: '国家级',
    provincial: '省级',
    municipal: '市级',
    other: '其他',
  };

  const TIER_KIND = {
    national: 'brand',
    provincial: 'ok',
    municipal: 'info',
    other: 'info',
  };

  function tierBadge(tier) {
    const code = String(tier || 'other');
    return badge(NW.t(TIER_TEXT[code] || TIER_TEXT.other), TIER_KIND[code] || 'info');
  }

  /**
   * Theme chip: a colour swatch plus its label. The actual colours live in the
   * stylesheet (data-theme-swatch attributes), so this stays theme-agnostic.
   */
  function themeChoice(entry, active, onPick, disabled) {
    return h(
      'button',
      {
        key: entry.value,
        type: 'button',
        className: 'nw-choice' + (active ? ' nw-choice-on' : ''),
        // R133：跟随系统开着时，手动色块不参与决定主题——留着能看见调色板，
        // 但按下去不会生效，所以直接禁用，避免「点了没反应」。
        disabled: !!disabled,
        style: disabled ? { opacity: 0.45, cursor: 'default' } : undefined,
        onClick: () => {
          if (disabled) return;
          if (typeof onPick === 'function') onPick(entry.value);
        },
        'aria-pressed': active ? 'true' : 'false',
        title: entry.label,
      },
      h('span', {
        className: 'nw-theme-swatch',
        'data-theme-swatch': entry.value,
        'data-theme': entry.value,
        'data-value': entry.value,
        // The stylesheet keys the active ring off the swatch itself, not the
        // surrounding chip, so mirror the state here too.
        'data-active': active ? '1' : '0',
        'aria-checked': active ? 'true' : 'false',
      }),
      h('span', { className: 'nw-choice-label' }, entry.label),
    );
  }

  /** Open a sibling dialog when the host wires it, else report honestly. */
  function openSibling(props, kind, extra) {
    const p = props || {};
    if (typeof p.onOpenDialog === 'function') {
      p.onOpenDialog(kind, extra || {});
      return true;
    }
    if (kind === 'backup' && typeof p.onOpenBackup === 'function') {
      if (typeof p.onClose === 'function') p.onClose();
      p.onOpenBackup();
      return true;
    }
    if (typeof p.onToast === 'function') p.onToast('当前版本还不支持从设置里打开这个面板', 'info');
    return false;
  }

  /**
   * One-line description of the autosave state, shown in Settings so the row
   * still answers "is my work being written to disk?" without duplicating the
   * controls that live in the Backup dialog.
   */
  function summaryOf(lib) {
    const state = lib || {};
    if (!state.dir) return lib && lib.busy ? String(lib.busy) : '未选择保存文件夹';
    const parts = [state.mirror === true ? '自动保存开' : '自动保存关', state.encrypt === true ? '加密 .nwe' : '明文'];
    return parts.join(' · ');
  }

  // ---------------------------------------------------------- shared data ----

  // Five themes (R19). Order is deliberate: the two neutral papers first, then
  // the one dark palette, then the two that carry a strong editorial voice.
  const THEME_OPTIONS = [
    { value: 'claude', label: '浅色' },
    { value: 'eye', label: '护眼' },
    { value: 'night', label: '深色' },
    { value: 'newspaper', label: '报纸' },
    { value: 'magazine', label: '杂志' },
  ];

  /**
   * R161：可选的笔迹。存的是一整条字体栈（`settings.fontFamily` 给写作页，
   * `settings.readFontFamily` 给阅读页；后者为空时回落前者）。编辑器那边由
   * `60-editor.js` 的 `fontStackOf` 原样交给 CSS，阅读页由 `62-read.js` 写到
   * `--nw-read-serif`。
   *
   * 每条前面的名字是这台机器上真正会命中的那个面——Chrome 报回来的平台字体：
   * Windows 的 KaiTi / FangSong / STSong（华文宋体）都在，所以楷体、仿宋、书宋
   * 放前面就不会被系统替代成黑体；「书宋」这个名字只有装了方正书宋的机器才有，
   * 所以它后面接着 STSong 兜底，没装也还是宋体。
   */
  // R219：清单挪到了 client/src/40-ui.js 的 NW.FONT_PRESETS——阅读页上方的
  // 设置面板也要给人挑字，两处共用一份，改字号命中顺序只改那一个地方。
  const FONT_PRESETS = NW.FONT_PRESETS;

  /**
   * R218：字体选择器。原来这段是内联在「字体」那一栏里的，R218 要给阅读页
   * 再来一份（读者挑字和作者挑字是两件事：写稿久了眼睛熟一种字形，读书时
   * 想换回舒服的宋体），所以抽成函数——两份的标记、aria、预览都一样，只有
   * 读写的键不同。
   *
   * allowSame 为真时在最前面多一枚「跟写作一样」，选中即把值清空，让
   * 62-read.js 回落到 settings.fontFamily。
   */
  function fontPicker(props) {
    const cur = String(props.value || '');
    const chips = FONT_PRESETS.map((preset) =>
      h(
        'button',
        {
          key: preset.value,
          type: 'button',
          className: 'nw-chip nw-font-chip',
          'data-active': cur === preset.value ? '1' : '0',
          'aria-pressed': cur === preset.value ? 'true' : 'false',
          style: { fontFamily: preset.value },
          title: preset.value,
          onClick: () => props.onPick(preset.value),
        },
        preset.label,
      ),
    );
    if (props.allowSame) {
      chips.unshift(
        h(
          'button',
          {
            key: '__same',
            type: 'button',
            className: 'nw-chip nw-font-chip',
            'data-active': cur === '' ? '1' : '0',
            'aria-pressed': cur === '' ? 'true' : 'false',
            title: NW.t('跟写作页用同一个字形'),
            onClick: () => props.onPick(''),
          },
          NW.t('跟写作一样'),
        ),
      );
    }
    return [
      h('div', { className: 'nw-font-pick', role: 'group', 'aria-label': props.label }, chips),
      h(
        'div',
        {
          className: 'nw-font-preview',
          style: { fontFamily: cur || props.fallback },
          'aria-hidden': 'true',
        },
        props.sample,
      ),
    ];
  }

  /**
   * Settings sections, in render order. The order here IS the order of the
   * `section(...)` calls in NW.dialogs.Settings — the helper assigns `data-tab`
   * by call index, which is what keeps a 2000-line single-file dialog from
   * needing six duplicated wrappers.
   */
  const SETTINGS_TABS = [
    { id: 'appearance', label: '外观', icon: 'sun' },
    { id: 'writing', label: '写作', icon: 'typewriter' },
    { id: 'export', label: '导出与文件', icon: 'download' },
    { id: 'privacy', label: '隐私与锁定', icon: 'lock' },
    { id: 'ai', label: 'AI', icon: 'sparkle' },
    { id: 'submit', label: '投稿', icon: 'mail' },
    { id: 'mobile', label: '手机', icon: 'phone' },
    { id: 'keys', label: '快捷键', icon: 'keyboard' },
  ];

  /** Contract §11: 微小说 / 短篇 / 中篇 / 长篇 with the same cut points as the host. */
  const GENRE_OPTIONS = [
    { value: 'weixiaoshuo', label: '微小说', min: 0, max: 2000 },
    { value: 'duanpian', label: '短篇小说', min: 2000, max: 20000 },
    { value: 'zhongpian', label: '中篇小说', min: 20000, max: 100000 },
    { value: 'changpian', label: '长篇小说', min: 100000, max: -1 },
  ];

  function genreLabelOf(value) {
    for (let i = 0; i < GENRE_OPTIONS.length; i += 1) {
      if (GENRE_OPTIONS[i].value === value) return GENRE_OPTIONS[i].label;
    }
    return '小说';
  }

  function suggestGenreOf(count) {
    const n = Number(count) || 0;
    if (n < 2000) return 'weixiaoshuo';
    if (n < 20000) return 'duanpian';
    if (n < 100000) return 'zhongpian';
    return 'changpian';
  }

  /**
   * Character count matching the host's countChars().
   *
   * R16 ⑥: both halves honour the 标点 setting now. This used to strip
   * whitespace only while NW.format.wordCount also skipped punctuation, which is
   * why the same manuscript read as two different lengths on the home screen and
   * in the submission preview.
   */
  function countCharsOf(text) {
    try {
      const body = String(text == null ? '' : text).replace(/\s/g, '');
      const withPunctuation =
        NW.format && typeof NW.format.includePunctuation === 'function'
          ? NW.format.includePunctuation()
          : true;
      if (!withPunctuation) return Array.from(body.replace(/[\p{P}\p{S}]/gu, '')).length;
      return Array.from(body).length;
    } catch (err) {
      return 0;
    }
  }

  // ---- R6 ④: per-genre / per-length inboxes ---------------------------------
  // One journal can list several addresses ("短篇投 a@x.com，长篇投 b@x.com").
  // The editor exposes them as one line each so nothing needs a nested form:
  //   收件邮箱 | 体裁(逗号分隔) | 字数范围 或 short/medium/long | 备注
  // Everything except the address is optional; an empty filter means "any".
  const EMAIL_GENRE_KEYS = {
    微小说: 'weixiaoshuo',
    短篇: 'duanpian',
    短篇小说: 'duanpian',
    中篇: 'zhongpian',
    中篇小说: 'zhongpian',
    长篇: 'changpian',
    长篇小说: 'changpian',
    weixiaoshuo: 'weixiaoshuo',
    duanpian: 'duanpian',
    zhongpian: 'zhongpian',
    changpian: 'changpian',
  };
  const EMAIL_GENRE_LABELS = {
    weixiaoshuo: '微小说',
    duanpian: '短篇',
    zhongpian: '中篇',
    changpian: '长篇',
  };
  // R10 ⑥: the host keeps four length bands (weixiaoshuo / duanpian / zhongpian
  // / changpian). The old three-band spellings are still accepted so a line
  // typed before this change keeps matching, but they are mapped onto the four
  // canonical slugs — writing band:'short' would never match again.
  const EMAIL_BAND_KEYS = {
    weixiaoshuo: 'weixiaoshuo',
    微小说: 'weixiaoshuo',
    duanpian: 'duanpian',
    短篇: 'duanpian',
    短篇小说: 'duanpian',
    zhongpian: 'zhongpian',
    中篇: 'zhongpian',
    中篇小说: 'zhongpian',
    changpian: 'changpian',
    长篇: 'changpian',
    长篇小说: 'changpian',
    short: 'duanpian',
    medium: 'zhongpian',
    long: 'changpian',
  };
  const EMAIL_BAND_LABELS = { weixiaoshuo: '微小说', duanpian: '短篇', zhongpian: '中篇', changpian: '长篇' };

  /**
   * R32 ②: one editable row per inbox. Kept deliberately close to the shape the
   * host stores so variantFromRow() is a straight read, not a re-parse.
   */
  function variantRowsOf(rows) {
    return (Array.isArray(rows) ? rows : [])
      .filter((row) => row && String(row.email || '').indexOf('@') > 0)
      .map((row) => ({
        email: String(row.email || ''),
        genres: Object.keys(row.genres || {}).filter((key) => row.genres[key]),
        range: (() => {
          // R82: `maxWords === 0` means "no upper bound" (「80000 字以上」), not
          // 0. The old format printed 「80000-0」.
          const min = Number(row.minWords) || 0;
          const max = Number(row.maxWords) || 0;
          if (min > 0 && max === 0) return String(min) + ' 字以上';
          if (min === 0 && max > 0) return String(max) + ' 字以内';
          if (min > 0 || max > 0) return String(min) + '-' + String(max);
          return '';
        })(),
        note: String(row.note || ''),
      }));
  }

  function variantFromRow(row) {
    if (!row) return null;
    const email = String(row.email || '').trim();
    if (email.indexOf('@') <= 0) return null;
    const genres = {};
    (Array.isArray(row.genres) ? row.genres : []).forEach((key) => {
      if (EMAIL_GENRE_KEYS[key]) genres[EMAIL_GENRE_KEYS[key]] = true;
    });
    const nums = String(row.range || '').replace(/字|words?/gi, '').match(/\d+/g) || [];
    let minWords = 0;
    let maxWords = 0;
    if (nums.length >= 2) {
      minWords = Number(nums[0]) || 0;
      maxWords = Number(nums[1]) || 0;
      // R82: 0 means "no bound"; only swap two real bounds. Swapping 「80000-0」
      // used to turn an open-ended range into 「0-80000」.
      if (maxWords > 0 && minWords > 0 && minWords > maxWords) {
        const swap = minWords;
        minWords = maxWords;
        maxWords = swap;
      }
    } else if (nums.length === 1) {
      minWords = Number(nums[0]) || 0;
    }
    return {
      email: email,
      genres: genres,
      band: '',
      minWords: minWords,
      maxWords: maxWords,
      note: String(row.note || '').trim(),
    };
  }

  /**
   * R32 ②: one bordered block per inbox, shared by 期刊库 and the wizard's inline
   * 编辑期刊信息 form. Keeping a single implementation matters — the two places
   * drifted apart before, and only one of them learned about multiple addresses.
   *
   * handlers: { setRow(index, patch), addRow(), removeRow(index), toggleGenre(list, value) }
   */
  function emailRowEditor(rows, handlers) {
    const list = Array.isArray(rows) ? rows : [];
    const addRow = handlers && handlers.addRow;
    return NW.React.createElement(
      'div',
      { className: 'nw-field' },
      NW.React.createElement('label', null, '按体裁 / 篇幅分列的收稿邮箱'),
      list.length === 0
        ? NW.React.createElement('div', { className: 'nw-dim', style: { padding: '6px 0' } }, '还没有分列邮箱。')
        : NW.React.createElement(
            'div',
            { className: 'nw-emailrows' },
            list.map((row, index) =>
              NW.React.createElement(
                'div',
                { key: 'emailrow-' + String(index), className: 'nw-emailrow' },
                NW.ui.input({
                  value: row.email,
                  placeholder: '收稿邮箱',
                  ariaLabel: '第 ' + String(index + 1) + ' 个收稿邮箱',
                  onChange: (v) => handlers.setRow(index, { email: v }),
                }),
                NW.React.createElement(
                  'div',
                  { className: 'nw-emailrow-tags' },
                  GENRE_OPTIONS.map((option) =>
                    NW.React.createElement(
                      'button',
                      {
                        key: 'g-' + String(index) + '-' + option.value,
                        type: 'button',
                        className: 'nw-emailrow-chip',
                        'data-on': row.genres.indexOf(option.value) >= 0 ? '1' : '0',
                        'aria-pressed': row.genres.indexOf(option.value) >= 0 ? 'true' : 'false',
                        onClick: () => handlers.setRow(index, { genres: handlers.toggleGenre(row.genres, option.value) }),
                      },
                      option.label,
                    ),
                  ),
                ),
                NW.React.createElement(
                  'div',
                  { className: 'nw-emailrow-side' },
                  NW.ui.input({
                    value: row.range,
                    placeholder: '字数 如 5000-30000',
                    ariaLabel: '第 ' + String(index + 1) + ' 个邮箱的字数范围',
                    onChange: (v) => handlers.setRow(index, { range: v }),
                  }),
                  NW.ui.btn({
                    kind: 'ghost',
                    onClick: () => handlers.removeRow(index),
                    title: '删除这个邮箱',
                    ariaLabel: '删除第 ' + String(index + 1) + ' 个收稿邮箱',
                    children: '删除',
                  }),
                ),
                NW.ui.input({
                  value: row.note,
                  placeholder: '备注（例如：只收中长篇；请在邮件主题注明篇幅）',
                  ariaLabel: '第 ' + String(index + 1) + ' 个邮箱的备注',
                  onChange: (v) => handlers.setRow(index, { note: v }),
                }),
              ),
            ),
          ),
      addRow
        ? NW.React.createElement(
            'div',
            { className: 'nw-inline', style: { gap: '6px', marginTop: '8px', flexWrap: 'wrap' } },
            NW.ui.btn({ onClick: addRow, children: '＋ 添加一个收稿邮箱' }),
          )
        : null,
    );
  }

  /**
   * R32: flatten one journal into display lines — the default inbox first, then
   * each per-体裁 address with its own filter summary.
   */
  function journalMailLines(entry) {
    const safe = entry || {};
    const lines = [];
    const main = String(safe.email || '').trim();
    if (main) lines.push({ email: main, tags: '', main: true });
    const variants = Array.isArray(safe.emails) ? safe.emails : [];
    variants.forEach((row) => {
      const email = String((row && row.email) || '').trim();
      if (!email) return;
      const tags = [];
      const genres = Object.keys((row && row.genres) || {})
        .filter((key) => row.genres[key])
        .map((key) => EMAIL_GENRE_LABELS[key] || key);
      if (genres.length) tags.push(genres.join('/'));
      if (Number(row.minWords) || Number(row.maxWords)) {
        tags.push(String(Number(row.minWords) || 0) + '-' + String(Number(row.maxWords) || 0) + ' 字');
      } else if (row.band) {
        tags.push(EMAIL_BAND_LABELS[row.band] || String(row.band));
      }
      if (row.note) tags.push(String(row.note));
      lines.push({ email: email, tags: tags.join(' · '), main: false });
    });
    if (lines.length === 0) lines.push({ email: '未收录邮箱', tags: '', main: true });
    return lines;
  }

  /**
   * R6 ⑤: many journals dictate the mail subject ("投稿类型+题目+字数").
   * We cannot know every rule, but when the journal's own submission
   * requirements mention the subject/heading we echo that line verbatim
   * under the subject box instead of silently guessing.
   */
  function subjectRuleOf(prepared) {
    if (!prepared) return '';
    const journal = prepared.journal || {};
    const lines = []
      .concat(Array.isArray(journal.requirements) ? journal.requirements : [])
      .concat(Array.isArray(prepared.requirements) ? prepared.requirements : []);
    for (let i = 0; i < lines.length; i += 1) {
      const line = String(lines[i] == null ? '' : lines[i]).trim();
      if (!line) continue;
      if (/主题|标题|邮件题|题名/.test(line) && /格式|写明|注明|请|须|需|要求|：|:/.test(line)) return '该刊要求：' + line;
    }
    return '';
  }

  function textOfChapter(chapter) {
    if (!chapter) return '';
    return String(chapter.content == null ? '' : chapter.content);
  }

  /** Human label for an export format code (settings rows read this back). */
  function formatLabelOf(value) {
    const code = String(value || 'docx');
    if (code === 'pdf') return 'PDF';
    if (code === 'epub') return 'EPUB';
    if (code === 'txt') return '纯文本 (.txt)';
    return 'Word (.docx)';
  }

  // =========================================================== Lock screen ===
  // R113: the lock screen is a room, not a login card. The layout stays the same
  // in every theme; the CSS only swaps paper, ink, book spines and the lamp's
  // glow. `night` is set by the app for the night theme or 「始终深色」.
  const LOCK_BOOKS = [
    { w: 30, h: 196, n: 1 },
    { w: 20, h: 170, n: 2 },
    { w: 34, h: 212, n: 3 },
    { w: 18, h: 150, n: 4 },
    { w: 26, h: 184, n: 5 },
    { w: 22, h: 162, n: 6 },
    { w: 32, h: 204, n: 7 },
    { w: 16, h: 142, n: 8 },
    { w: 28, h: 190, n: 9 },
    { w: 24, h: 176, n: 10, lean: true },
    { w: 30, h: 200, n: 11 },
    { w: 20, h: 158, n: 12 },
    { w: 26, h: 186, n: 3 },
    { w: 18, h: 146, n: 7 },
  ];

  // R115: marks drawn for this one surface. The shared SidebarIcon is tuned for
  // 16px list rows; at the top of the lock screen its quill collapses into a
  // block, so the lock keeps its own thinner strokes and a bookmark that still
  // reads at 18px.
  function LockMark() {
    return h(
      'svg',
      {
        className: 'nw-lock-mark',
        viewBox: '0 0 24 24',
        width: 18,
        height: 18,
        fill: 'none',
        'aria-hidden': 'true',
        focusable: 'false',
      },
      h('path', {
        d: 'M3.4 6.4c2.7-1.2 5.4-1.2 8.1 0v11.5c-2.7-1.1-5.4-1.1-8.1 0V6.4Z',
        stroke: 'currentColor',
        strokeWidth: 1.35,
        strokeLinejoin: 'round',
      }),
      h('path', {
        d: 'M11.9 6.4c2.6-1.2 5.3-1.2 8 0v11.5c-2.7-1.1-5.4-1.1-8 0V6.4Z',
        stroke: 'currentColor',
        strokeWidth: 1.35,
        strokeLinejoin: 'round',
      }),
      h('path', {
        d: 'M14.6 5.1h3.1v4.6l-1.55-1.15L14.6 9.7V5.1Z',
        fill: 'currentColor',
      }),
    );
  }

  function LockPadlock() {
    return h(
      'svg',
      {
        className: 'nw-lock-padlock',
        viewBox: '0 0 20 20',
        width: 12,
        height: 12,
        fill: 'none',
        'aria-hidden': 'true',
        focusable: 'false',
      },
      h('rect', {
        x: 4.6,
        y: 8.8,
        width: 10.8,
        height: 7.4,
        rx: 1.7,
        stroke: 'currentColor',
        strokeWidth: 1.25,
      }),
      h('path', {
        d: 'M7.2 8.8V6.9a2.8 2.8 0 0 1 5.6 0v1.9',
        stroke: 'currentColor',
        strokeWidth: 1.25,
        strokeLinecap: 'round',
      }),
      h('circle', { cx: 10, cy: 12, r: 0.95, fill: 'currentColor' }),
      h('path', {
        d: 'M10 12.7v1.4',
        stroke: 'currentColor',
        strokeWidth: 1.3,
        strokeLinecap: 'round',
      }),
    );
  }

  function LockArrow() {
    return h(
      'svg',
      {
        className: 'nw-lock-arrow',
        viewBox: '0 0 20 20',
        width: 18,
        height: 18,
        fill: 'none',
        'aria-hidden': 'true',
        focusable: 'false',
      },
      h('path', {
        d: 'M4 10h11.2M10.6 5.5 15.2 10l-4.6 4.5',
        stroke: 'currentColor',
        strokeWidth: 1.75,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
      }),
    );
  }

  NW.dialogs.Lock = function Lock(props) {
    const p = props || {};
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [now, setNow] = useState(() => new Date());
    const night = p.night === true;
    // F1：App 传入 hasPassword 真相。只有明确为 false 时才切到「还没设置
    // 密码」的引导态；未传（旧调用/单独预览）保持原来的密码表单。
    const noPassword = p.hasPassword === false;
    const inputRef = React.useRef(null);

    // R202: after a refused attempt focus must come back to the password box,
    // otherwise the user is left staring at the button and typing does nothing.
    const focusInput = () => {
      window.setTimeout(() => {
        const el = inputRef.current;
        if (!el) return;
        el.focus();
        try { el.select(); } catch (err) { /* read-only or disabled */ }
      }, 0);
    };

    // The clock is the only live piece on the lock screen. Thirty seconds is
    // enough to keep the minute honest without a render every second.
    useEffect(() => {
      const timer = window.setInterval(() => setNow(new Date()), 30000);
      return () => window.clearInterval(timer);
    }, []);

    const submit = async () => {
      if (busy) return;
      if (!password) {
        setError(NW.t('输入密码'));
        focusInput();
        return;
      }
      setBusy(true);
      setError('');
      try {
        const ok = await p.onUnlock(password);
        if (!ok) {
          setError(NW.t('密码错误'));
          setPassword('');
          focusInput();
        }
      } catch (err) {
        setError(errText(err, '解锁失败'));
        focusInput();
      } finally {
        setBusy(false);
      }
    };

    const pad2 = (value) => String(value).padStart(2, '0');
    const clock = pad2(now.getHours()) + ':' + pad2(now.getMinutes());
    const week = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][now.getDay()];
    const date = (now.getMonth() + 1) + ' 月 ' + now.getDate() + ' 日 · ' + week;

    return h(
      'div',
      {
        className: 'nw-lock' + (night ? ' is-night' : ''),
        role: 'dialog',
        'aria-modal': 'true',
        'aria-label': NW.t('锁定'),
        'aria-busy': busy ? 'true' : undefined,
      },
      h(
        'header',
        { className: 'nw-lock-head' },
        h(
          'div',
          { className: 'nw-lock-brand' },
          h(LockMark),
          h('span', null, night ? NW.t('精神空间 · 深夜书房') : NW.t('精神空间 · 书房')),
        ),
        h(
          'div',
          { className: 'nw-lock-clock' },
          h('b', null, clock),
          h('small', null, date),
        ),
      ),
      h(
        'main',
        { className: 'nw-lock-main' },
        h('div', { className: 'nw-lock-eyebrow' }, night ? 'NIGHT STUDY · ' + NW.t('私密书房') : 'PRIVATE STUDY · ' + NW.t('私密书房')),
        h('h2', { className: 'nw-lock-title' }, noPassword ? NW.t('书房还没有设置密码') : NW.t('书房已上锁')),
        h('div', { className: 'nw-lock-rule', 'aria-hidden': 'true' }),
        noPassword
          ? h(
              'div',
              { className: 'nw-lock-form' },
              h(
                'div',
                { className: 'nw-lock-error', role: 'status' },
                NW.t('书房还没有设置密码，输入密码无法解锁。请先设置密码，或返回书房。'),
              ),
              h(
                'div',
                { style: { display: 'flex', gap: '8px', justifyContent: 'center', marginTop: '12px', flexWrap: 'wrap' } },
                typeof p.onLockSetup === 'function'
                  ? NW.ui.btn({ kind: 'primary', disabled: busy, children: NW.t('设置密码'), onClick: async () => {
                      if (busy) return;
                      setBusy(true);
                      setError('');
                      try {
                        await p.onLockSetup();
                      } catch (err) {
                        setError(errText(err, '设置密码失败'));
                      } finally {
                        setBusy(false);
                      }
                    } })
                  : null,
                typeof p.onClose === 'function'
                  ? NW.ui.btn({ disabled: busy, children: NW.t('返回书房'), onClick: () => { p.onClose(); } })
                  : null,
              ),
            )
          : h(
          'div',
          { className: 'nw-lock-form' },
          h(
            'div',
            { className: 'nw-lock-field' },
            h('label', { className: 'nw-lock-label', htmlFor: 'nw-lock-password' }, NW.t('密码')),
            h('input', {
              ref: inputRef,
              id: 'nw-lock-password',
              className: 'nw-lock-input' + (error ? ' is-error' : ''),
              type: 'password',
              value: password,
              autoFocus: true,
              'aria-label': NW.t('密码'),
              disabled: busy,
              onChange: (ev) => setPassword(ev.target.value),
              onKeyDown: (ev) => {
                if (ev.key === 'Enter' && !ev.isComposing) {
                  ev.preventDefault();
                  submit();
                }
              },
            }),
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'nw-lock-go',
              onClick: submit,
              disabled: busy,
              'aria-label': NW.t('解锁'),
            },
            busy ? h('span', { className: 'nw-lock-go-spinner', 'aria-hidden': 'true' }) : h(LockArrow),
          ),
        ),
        error ? h('div', { className: 'nw-lock-error', role: 'alert' }, error) : null,
        !noPassword && p.onClose
          ? h(
              'button',
              { type: 'button', className: 'nw-lock-cancel', onClick: p.onClose, disabled: busy },
              NW.t('取消'),
            )
          : null,
      ),
      h(
        'div',
        { className: 'nw-lock-shelf', 'aria-hidden': 'true' },
        h(
          'div',
          { className: 'nw-lock-lamp' },
          h('i', { className: 'nw-lock-lamp-base' }),
          h('i', { className: 'nw-lock-lamp-stem' }),
          h('i', { className: 'nw-lock-lamp-shade' }),
        ),
        h('div', { className: 'nw-lock-board' }),
        h(
          'div',
          { className: 'nw-lock-spines' },
          h('span', { className: 'nw-lock-bookend' }),
          h(
            'div',
            { className: 'nw-lock-volumes' },
            LOCK_BOOKS.map((book, index) =>
              h('span', {
                key: 'lock-book-' + index,
                className: 'nw-lock-spine' + (book.lean ? ' is-lean' : ''),
                style: {
                  width: book.w + 'px',
                  height: book.h + 'px',
                  '--nw-lock-book': 'var(--nw-lock-b' + book.n + ')',
                },
              }, h('i', { className: 'nw-lock-spine-label' })),
            ),
          ),
          h('span', { className: 'nw-lock-bookend' }),
        ),
      ),
    );
  };

  // ========================================================== Lock setup ====
  NW.dialogs.LockSetup = function LockSetup(props) {
    const p = props || {};
    const [pw1, setPw1] = useState('');
    const [pw2, setPw2] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    const submit = async () => {
      if (!pw1 || pw1.length < 4) {
        setError('密码至少 4 位');
        return;
      }
      if (pw1 !== pw2) {
        setError('两次输入的密码不一致');
        return;
      }
      setBusy(true);
      setError('');
      try {
        // Route through the app so it can turn encryption on, seal what is
        // already stored, and enter the locked state right away. Setting the
        // password alone used to leave the studio wide open and plaintext on
        // disk — see NW.App lockAfterSetup().
        if (typeof p.onLockSetup === 'function') {
          const sealed = await p.onLockSetup(pw1);
          if (typeof p.onToast === 'function') p.onToast(
            sealed > 0 ? '密码已设置，' + sealed + ' 段正文已加密，书房已上锁' : '密码已设置，书房已上锁',
            'ok',
          );
        } else {
          await NW.crypto.setPassword(pw1);
          if (typeof p.onSettings === 'function') await p.onSettings({ lockEnabled: true, encryption: true });
          // R239: report partial seals instead of collapsing to a count (A10).
          // Locking still happens: the key must not outlive a failed seal, and
          // the rows that did seal are the important ones.
          let report = { done: 0, failed: 0 };
          try {
            report = await NW.db.encryptAllStrict();
          } finally {
            NW.crypto.lock();
          }
          if (typeof p.onToast === 'function') {
            if (report.failed > 0) {
              p.onToast('密码已设置，但有 ' + report.failed + ' 段正文未能加密，解锁后请重试', 'error');
            } else {
              p.onToast('密码已设置，书房已加密保护', 'ok');
            }
          }
        }
        if (typeof p.onClose === 'function') p.onClose();
      } catch (err) {
        setError(errText(err, '设置密码失败'));
      } finally {
        setBusy(false);
      }
    };

    return modal(
      NW.t('设置密码'),
      h(
        'div',
        null,
        NW.ui.field({ label: NW.t('密码'), children: NW.ui.input({ type: 'password', value: pw1, onChange: setPw1, autoFocus: true }) }),
        NW.ui.field({ label: '确认密码', children: NW.ui.input({ type: 'password', value: pw2, onChange: setPw2 }) }),
        error ? h('div', { className: 'nw-lock-error', role: 'alert' }, error) : null,
      ),
      h(
        'div',
        { style: { display: 'flex', gap: '8px' } },
        closeBtn(p),
        NW.ui.btn({ kind: 'primary', onClick: submit, disabled: busy, children: NW.t('设置密码') }),
      ),
      '360px',
      p.onClose,
    );
  };

  // ============================================================== Export ====
  NW.dialogs.Export = function Export(props) {
    const p = props || {};
    const settings = p.settings || {};
    const caps = p.capabilities || {};
    const defaults = p.exportDefaults || {};
    const available = ['docx', 'pdf', 'epub', 'txt'].filter((value) => caps[value] !== false);
    const initialFormat = (() => {
      const want = settings.exportFormat || 'docx';
      return available.indexOf(want) >= 0 ? want : available[0] || 'docx';
    })();

    // The chip that opened this dialog carries what to export; falling back to
    // the whole novel keeps the old toolbar entry working unchanged.
    const requested = (p.dialog && p.dialog.target) || p.target || null;
    const novel = p.novel || {};
    const chapter = p.chapter || null;
    const novelTitle = String(novel.title || '未命名小说');
    const defaultTarget =
      requested && (requested.kind === 'chapter' || requested.kind === 'novel')
        ? { kind: requested.kind, id: String(requested.id || ''), title: String(requested.title || '') }
        : chapter
          ? { kind: 'chapter', id: String(chapter.id || ''), title: String(chapter.title || '') }
          : { kind: 'novel', id: String(novel.id || ''), title: novelTitle };

    const [format, setFormat] = useState(initialFormat);
    const [cover, setCover] = useState('');
    const [pageBreaks, setPageBreaks] = useState(true);
    const [includeToc, setIncludeToc] = useState(false);
    // Settings owns the default ("导出包含书名与作者"); an explicit prop wins so
    // the toolbar chip can still force the choice for one export.
    const [includeMeta, setIncludeMeta] = useState(
      typeof defaults.includeMeta === 'boolean'
        ? defaults.includeMeta
        : typeof settings.exportIncludeMeta === 'boolean'
          ? settings.exportIncludeMeta
          : true,
    );
    const [appendOn, setAppendOn] = useState(
      typeof defaults.appendOn === 'boolean' ? defaults.appendOn : !!settings.exportSignatureOn,
    );
    const [appendText, setAppendText] = useState(
      typeof defaults.appendText === 'string'
        ? defaults.appendText
        : String(settings.exportSignature || ''),
    );
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    // The target decides everything below: the chapter tree can ask to export a
    // chapter other than the one currently open, and silently exporting the open
    // chapter instead is exactly the bug this branch used to have.
    // R101 (A2): 从书架打开「导出」时带走的是那一本，不是当前打开的书。
    const requestedNovel =
      defaultTarget.kind === 'novel' && (defaultTarget.id || defaultTarget.title)
        ? defaultTarget
        : null;
    const hasChapter = !!(defaultTarget.kind === 'chapter' && defaultTarget.id);
    const target = hasChapter
      ? defaultTarget
      : requestedNovel
        ? {
            kind: 'novel',
            id: String(requestedNovel.id || novel.id || ''),
            title: String(
              requestedNovel.title ||
                (String(requestedNovel.id || '') === String(novel.id || '') ? novelTitle : '所选作品'),
            ),
          }
        : { kind: 'novel', id: String(novel.id || ''), title: novelTitle };
    const [scope, setScope] = useState(target.kind === 'chapter' ? 'chapter' : 'novel');
    const [finalHint, setFinalHint] = useState('');

    const APPEND_LIMIT = 8000;
    const trimmedAppend = String(appendText || '').replace(/\r\n|\r/g, '\n');
    const appendTooLong = trimmedAppend.length > APPEND_LIMIT;

    // R14 ①: a short story is one continuous text, so its "chapters" are
    // scaffolding, not structure. Default to continuous when the book has a
    // single chapter — the user can still force chapter headings back on.
    const chapterCount = Array.isArray(p.chapters)
      ? p.chapters.filter((row) => row && String(row.novelId || '') === String(target.kind === 'novel' ? target.id || novel.id : novel.id || '')).length
      : 0;
    const [continuous, setContinuous] = useState(chapterCount <= 1);

    // Chapter titles already read like "第一章 归途", so never wrap them in
    // another "第 … 章" here or the sentence stutters.
    const chapterLabel = String((target.kind === 'chapter' && target.title) || (chapter && chapter.title) || '当前章');
    // A2: 导出的是 request 指定的书时，提示语必须写那一本的书名。
    const targetTitle = target.kind === 'novel' ? String(target.title || novelTitle) : novelTitle;
    const headline =
      scope === 'chapter'
        ? '将导出《' + novelTitle + '》的「' + chapterLabel + '」。'
        : '将导出《' + targetTitle + '》的全部章节。';

    // Tell the writer which body will actually leave the app: a chapter with a
    // 定稿 exports that version, not the unsaved buffer behind the modal.
    useEffect(() => {
      let alive = true;
      const load = async () => {
        if (!NW.db) return;
        if (scope === 'chapter' && hasChapter) {
          const fresh = await NW.db.getChapter(target.id).catch(() => null);
          if (!fresh || fresh.finalVersionId == null) {
            if (alive) setFinalHint('本章未设付印稿。');
            return;
          }
          let label = '';
          try {
            const list = await NW.db.listVersions(target.id, { meta: true });
            const picked = (list || []).filter((row) => String(row.id) === String(fresh.finalVersionId))[0];
            if (picked && picked.label) label = String(picked.label);
          } catch (err) {
            /* the label is a nicety; the export still uses the version */
          }
          if (alive) setFinalHint('本章使用付印稿' + (label ? '「' + label + '」' : '') + '。');
          return;
        }
        const rows = await NW.db.listChapters(target.id || novel.id);
        const count = (rows || []).filter((row) => row && row.finalVersionId != null).length;
        if (alive) {
          setFinalHint(count
            ? count + ' 章设有付印稿。'
            : '未设置付印稿。');
        }
      };
      load().catch(() => {
        if (alive) setFinalHint('');
      });
      return () => {
        alive = false;
      };
    }, [scope, hasChapter, target.id, novel.id]);

    const run = async () => {
      setBusy(true);
      setError('');
      try {
        if (typeof p.onExport !== 'function') throw new Error('当前版本还不支持导出');
        const payload = {
          format: format,
          target:
            scope === 'chapter' && hasChapter
              ? { kind: 'chapter', id: String(target.id), title: String(target.title || chapterLabel) }
              : { kind: 'novel', id: String(target.id || novel.id || ''), title: String(targetTitle) },
          includeMeta: !!includeMeta,
          appendOn: !!appendOn,
          appendText: appendOn ? trimmedAppend.slice(0, APPEND_LIMIT) : '',
          options: {
            coverBase64: cover || undefined,
            pageBreaks: !!pageBreaks,
            toc: !!includeToc,
            // Legacy spellings the host builders still read directly.
            pageBreak: !!pageBreaks,
            includeToc: !!includeToc,
            includeMeta: !!includeMeta,
            // R14 ①: drop the chapter headings entirely for a single-piece
            // story; `noPlaceholders` keeps real titles but strips 「新章节」.
            continuous: !!continuous,
            noPlaceholders: true,
          },
        };
        await p.onExport(payload);
      } catch (err) {
        setError(errText(err, '导出失败'));
      } finally {
        setBusy(false);
      }
    };

    const pickCover = async () => {
      try {
        // R247: only these three are sniffed by the export pipeline (JPEG/PNG/GIF).
        const files = await NW.io.pickFiles('image/jpeg,image/png,image/gif');
        const file = files && files[0];
        if (!file) return;
        const buffer = await file.arrayBuffer();
        setCover(NW.io.toBase64(new Uint8Array(buffer)));
      } catch (err) {
        setError(errText(err, '读取封面失败'));
      }
    };

    return modal(
      NW.t('导出'),
      h(
        'div',
        null,
        NW.ui.field({
          label: '导出格式',
          children: segControl({
            ariaLabel: '导出格式',
            value: format,
            onChange: setFormat,
            options: ['docx', 'pdf', 'epub', 'txt']
              .filter((value) => available.indexOf(value) >= 0)
              .map((value) => ({ value: value, label: formatLabelOf(value).replace(/ \(.+\)$/, '') })),
          }),
        }),
        hasChapter
          ? NW.ui.field({
              label: '导出范围',
              children: segControl({
                ariaLabel: '导出范围',
                value: scope,
                onChange: setScope,
                options: [
                  { value: 'novel', label: '整本书' },
                  { value: 'chapter', label: '仅当前章' },
                ],
              }),
            })
          : null,
        h(
          'div',
          { className: 'nw-row' },
          h('span', null, '封面图片'),
          h(
            'span',
            { style: { display: 'inline-flex', gap: '6px', alignItems: 'center' } },
            cover ? h('span', { className: 'nw-dim' }, '已选择') : h('span', { className: 'nw-dim' }, '可选 JPG / PNG / GIF'),
            NW.ui.btn({ onClick: pickCover, disabled: busy, children: '选择…' }),
            cover ? NW.ui.btn({ kind: 'ghost', onClick: () => setCover(''), children: '清除' }) : null,
          ),
        ),
        h(
          'div',
          { className: 'nw-row' },
          h('span', null, '不分章节'),
          NW.ui.toggle({ checked: continuous, onChange: setContinuous, label: '不分章节' }),
        ),
        h(
          'div',
          { className: 'nw-row' },
          h('span', null, '章节间分页'),
          NW.ui.toggle({ checked: pageBreaks, onChange: setPageBreaks, label: '章节间分页' }),
        ),
        h(
          'div',
          { className: 'nw-row' },
          h('span', null, '生成目录'),
          NW.ui.toggle({ checked: includeToc, onChange: setIncludeToc, label: '生成目录' }),
        ),
        h(
          'div',
          { className: 'nw-row' },
          h('span', null, '包含书名与作者'),
          NW.ui.toggle({ checked: includeMeta, onChange: setIncludeMeta, label: '包含书名与作者' }),
        ),
        h(
          'div',
          { className: 'nw-row' },
          h('span', null, '文末追加内容'),
          NW.ui.toggle({ checked: appendOn, onChange: setAppendOn, label: '文末追加内容' }),
        ),
        appendOn
          ? h(
              'div',
              { className: 'nw-signature' },
              NW.ui.textarea({
                value: appendText,
                rows: 4,
                onChange: (v) => setAppendText(v),
                ariaLabel: '文末追加内容',
              }),
              h(
                'div',
                { className: 'nw-dim' },
                (appendTooLong ? '已超出上限，将截断为 ' : '') + '最多 ' + APPEND_LIMIT + ' 字 · 当前 ' + trimmedAppend.length + ' 字',
              ),
            )
          : null,
        h('p', { className: 'nw-hint-block' }, headline),
        finalHint
          ? h(
              'p',
              { className: 'nw-hint-block nw-export-finalhint' },
              h('span', { className: 'nw-final-badge is-final' }, '付印稿'),
              h('span', null, finalHint),
            )
          : null,
        error ? h('div', { className: 'nw-lock-error', role: 'alert' }, error) : null,
      ),
      h(
        'div',
        { style: { display: 'flex', gap: '8px' } },
        closeBtn(p),
        NW.ui.btn({ kind: 'primary', onClick: run, disabled: busy, children: busy ? NW.t('导出') + '…' : NW.t('导出') }),
      ),
      '440px',
      p.onClose,
    );
  };


  // ============================================================ New novel ====
  /**
   * R176: create the book and its first chapter in one calm step.
   *
   * The old prompt only asked for a book title and then created a second thing
   * called 「新章节」 that the writer had to rename immediately. For a short
   * story that is a chapter tree with one leaf — pure ceremony. Asking for the
   * first chapter here (optional, falling back to the book title) means the
   * writer lands in a page that already says what the piece is called, and the
   * shelf can hide a tree that only holds one row.
   */
  NW.dialogs.NewNovel = function NewNovel(props) {
    const p = props || {};
    const [title, setTitle] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const submit = async () => {
      if (busy) return;
      setBusy(true);
      setError('');
      try {
        await p.onCreateNovel({
          title: String(title || '').trim(),
        });
        if (typeof p.onClose === 'function') p.onClose();
      } catch (err) {
        setBusy(false);
        setError(errText(err, '新建小说失败'));
      }
    };

    const onEnter = (ev) => {
      if (ev.key === 'Enter' && !ev.isComposing) {
        ev.preventDefault();
        submit();
      }
    };

    return modal(
      NW.t('新建小说'),
      h(
        'div',
        { className: 'nw-newnovel' },
        NW.ui.field({
          label: '小说标题',
          children: NW.ui.input({
            value: title,
            autoFocus: true,
            placeholder: '未命名小说',
            onChange: setTitle,
            onKeyDown: onEnter,
            ariaLabel: '小说标题',
          }),
        }),
        error ? h('div', { className: 'nw-lock-error', role: 'alert' }, error) : null,
      ),
      h(
        'div',
        { style: { display: 'flex', gap: '8px' } },
        NW.ui.btn({ onClick: p.onClose, children: NW.t('取消') }),
        NW.ui.btn({
          kind: 'primary',
          onClick: submit,
          disabled: busy,
          children: busy ? '创建中…' : '创建并开始写',
        }),
      ),
      '440px',
      p.onClose,
    );
  };

  // ============================================================= Typeset ====
  NW.dialogs.Typeset = function Typeset(props) {
    const p = props || {};
    const [original] = useState(() => textOf(p));
    const result = useMemo(() => {
      try {
        return NW.format.typeset(original, {});
      } catch (err) {
        return { text: original, edits: [] };
      }
    }, [original]);
    const [busy, setBusy] = useState(false);
    const diff = useMemo(() => {
      try {
        return NW.format.diffPreview(original, result.text);
      } catch (err) {
        return [];
      }
    }, [original, result.text]);

    const apply = async () => {
      // The preview is a snapshot of the chapter taken when the dialog opened.
      // Applying it after the writer typed would silently drop that typing.
      if (textOf(p) !== original) {
        const message = '正文在预览之后改过，请重新打开一次排版预览再应用。';
        if (typeof p.onToast === 'function') p.onToast(message, 'error');
        return;
      }
      setBusy(true);
      try {
        const api = p.editorApi && p.editorApi.current;
        if (!api || typeof api.setContent !== 'function') {
          if (typeof p.onToast === 'function') p.onToast('排版无法应用：编辑器尚未准备好。', 'error');
          return;
        }
        // G6：setContent 的 Promise 在这份正文确认落盘时才 resolve(true)，写盘失败
        // 会 resolve(false)。必须等它完成再刷新数据——否则 onRefreshData 读库可能
        // 抢在写盘前，把旧文回灌进编辑器。落盘失败也绝不提示「已应用」。
        const applied = await api.setContent(result.text);
        if (applied === false) {
          if (typeof p.onToast === 'function') p.onToast('排版没有保存成功，正文保持原样，请重试。', 'error');
          return;
        }
        if (typeof p.onRefreshData === 'function') await p.onRefreshData();
        if (typeof p.onToast === 'function') p.onToast('排版已应用到当前章节', 'ok');
        if (typeof p.onClose === 'function') p.onClose();
      } catch (err) {
        if (typeof p.onToast === 'function') p.onToast(errText(err, '应用失败'), 'error');
      } finally {
        setBusy(false);
      }
    };

    const changed = diff.filter((row) => row.type !== 'same').length;

    return modal(
      NW.t('一键排版'),
      h(
        'div',
        null,
        h(
          'div',
          { className: 'nw-inline', style: { justifyContent: 'space-between', marginBottom: '8px' } },
          h('span', { className: 'nw-dim' }, '规则命中 ' + (result.edits || []).length + ' 处 · 变更行 ' + changed),
          h('span', { className: 'nw-dim' }, '原文 ' + NW.fmtWords(NW.format.wordCount(original)) + ' 字 → 排版后 ' + NW.fmtWords(NW.format.wordCount(result.text)) + ' 字'),
        ),
        h(
          'div',
          { className: 'nw-diff', role: 'region', 'aria-label': '排版预览' },
          diff.map((row, index) => {
            if (row.type === 'same') return null;
            return h(
              'div',
              { key: 'd' + index, className: 'nw-diff-row', 'data-type': row.type },
              h('span', { className: 'nw-diff-mark', 'aria-hidden': 'true' }, row.type === 'add' ? '+' : '−'),
              h('span', { className: 'nw-diff-text' }, row.text || ' '),
            );
          }),
          changed === 0 ? h('div', { className: 'nw-dim', style: { padding: '10px' } }, '当前章节已经符合排版规范。') : null,
        ),
      ),
      h(
        'div',
        { style: { display: 'flex', gap: '8px' } },
        closeBtn(p),
        NW.ui.btn({ kind: 'primary', onClick: apply, disabled: busy || changed === 0, children: NW.t('应用') }),
      ),
      '720px',
      p.onClose,
    );
  };

  // ============================================================== Backup ====
  /**
   * 自动保存与恢复 (R9).
   *
   * Cloud backup is gone. What is left needs no server at all: pick a folder, and
   * every edit re-writes the whole library into it as an AES-256-GCM envelope
   * (`.nwe`), overwriting in place. The same panel reads that envelope back and
   * replaces the local database with it, so a fresh install can be brought back
   * from nothing but the encrypted file.
   *
   * Two restore sources, because they answer different questions:
   * - the configured folder (`library.restore` opens it on the host);
   * - a single file the user drags in through the browser picker. The page never
   *   learns a filesystem path, so the bytes travel to the host, which decrypts
   *   them there and answers with the same snapshot envelope.
   */
  NW.dialogs.Backup = function Backup(props) {
    const p = props || {};
    const seed = p.library || {};
    const [busy, setBusy] = useState('');
    const [error, setError] = useState('');
    const [hint, setHint] = useState('');
    const [dir, setDir] = useState(() => String(seed.dir || ''));
    const [auto, setAuto] = useState(() => seed.mirror === true);
    const [encrypt, setEncrypt] = useState(() => seed.encrypt !== false);
    const [lastAt, setLastAt] = useState(() => Number(seed.lastMirrorAt) || 0);
    const [files, setFiles] = useState([]);

    const refreshFiles = useCallback(async () => {
      try {
        const data = await NW.io.library.list();
        if (data && Array.isArray(data.files)) setFiles(data.files);
      } catch (err) {
        /* the listing is cosmetic; a host half without library.* must not break */
      }
    }, []);

    useEffect(() => {
      refreshFiles();
    }, [refreshFiles]);

    const run = async (label, fn) => {
      setBusy(label);
      setError('');
      setHint('');
      try {
        return await fn();
      } catch (err) {
        setError(errText(err, '操作失败'));
        return null;
      } finally {
        setBusy('');
      }
    };

    /** Persists the folder / auto-save / encrypt trio, then mirrors once. */
    const persist = async (patch) => {
      const next = await p.onLibrary(patch);
      // F5：宿主没回配置就算失败——以前这里静默 return null，调用方的
      // run() 当成功结束，开关停在用户拨到的位置却什么都没存。
      if (!next) throw new Error('保存备份设置失败');
      setDir(String(next.dir || ''));
      setAuto(next.mirror === true);
      setEncrypt(next.encrypt === true);
      setLastAt(Number(next.lastMirrorAt) || 0);
      refreshFiles();
      return next;
    };

    /** Replaces the local database with a snapshot the host handed back. */
    const restoreSnapshot = async (res) => {
      const snapshot = res && res.snapshot;
      if (!snapshot) throw new Error('备份文件里没有可恢复的内容');
      const countOf = (key) => (Array.isArray(snapshot[key]) ? snapshot[key].length : 0);
      const novels = countOf('novels');
      const chapters = countOf('chapters');
      // R79: annotations / 设定集 / accepted advice now ride in the snapshot too.
      // Report them the way a restore has to: a summary that quietly drops them
      // reads as data loss to the writer.
      const marks = countOf('marks');
      const lore = countOf('lore');
      const revisions = countOf('revisions');
      // R241: 书籍大纲也在快照里，恢复摘要少报它，读起来就像大纲被丢了。
      const outlines = countOf('outlines');
      // R34: statuses live on the host, so the merge result — not the snapshot —
      // is what actually happened. Report it instead of implying a full restore.
      const merged = res && res.submissions && Number(res.submissions.imported) > 0
        ? Number(res.submissions.imported)
        : 0;
      await NW.db.replaceAll(snapshot);
      if (typeof p.onRefreshData === 'function') await p.onRefreshData();
      const bits = [
        '已恢复 ' + novels + ' 部小说',
        chapters + ' 章',
        marks > 0 ? marks + ' 处标注' : '',
        lore > 0 ? lore + ' 条设定' : '',
        outlines > 0 ? outlines + ' 个大纲节点' : '',
        revisions > 0 ? revisions + ' 条已接收建议' : '',
        merged > 0 ? merged + ' 条投稿状态' : '',
      ].filter(Boolean);
      if (!snapshot.novels || !snapshot.novels.length) {
        setHint('备份文件是空的，本地数据已被清空。');
      } else {
        setHint(bits.join('、') + '。');
      }
      NW.ui.toast('已恢复 ' + novels + ' 部小说', 'ok');
      return res;
    };

    // R79: the wording now matches what actually happens. A store the snapshot
    // does not mention is preserved (10-db.js `planRestore`), so 「覆盖全部」 was
    // both scary and inaccurate; and the things that *are* replaced deserve to be
    // named instead of hidden behind 「小说与章节」.
    const confirmRestore = () =>
      NW.ui.confirm(
        '恢复会用备份里的内容覆盖小说、章节、便签、标注、设定、人物日志、大纲与已接收建议；备份里没有的部分会保留，不会清空。确定继续？',
        {
          title: '确认恢复',
          danger: true,
          okText: '覆盖恢复',
        },
      );

    // ---- actions -------------------------------------------------------
    const chooseDir = () =>
      run('打开文件夹选择器…', async () => {
        const picked = await NW.io.library.pick();
        const folder = String((picked && picked.dir) || '');
        if (!folder) return null;
        await persist({ dir: folder, mirror: true, encrypt: encrypt });
        setHint('已选择保存位置。');
        return picked;
      });

    const saveNow = () =>
      run('正在保存…', async () => {
        if (!dir) throw new Error('请先选择保存文件夹');
        const data = await p.onLibraryMirror();
        if (!data) throw new Error('保存失败，请检查文件夹是否可写');
        setLastAt(Number(data.lastMirrorAt) || Date.now());
        setHint('已保存 ' + (Number(data.count) || 0) + ' 部小说到该文件夹。');
        refreshFiles();
        return data;
      });

    const restoreFromFolder = () =>
      run('正在读取文件夹…', async () => {
        if (!dir) throw new Error('请先选择保存文件夹');
        const res = await NW.io.library.restore({ dir: dir });
        if (!(await confirmRestore())) return null;
        return await restoreSnapshot(res);
      });

    const restoreFromFile = () =>
      run('正在读取文件…', async () => {
        const picked = await NW.io.pickFiles('.json,.nwe');
        const file = picked && picked[0];
        if (!file) return null;
        // R82: `file.text()` loads the whole snapshot into one JS string and then
        // sends it as a JSON field — two copies in memory. A folder restore has no
        // such doubling, so point large files there instead of freezing the tab.
        if (Number(file.size) > 32 * 1024 * 1024) {
          throw new Error('备份文件超过 32MB，请用「从文件夹恢复」而不是选文件');
        }
        const text =
          typeof file.text === 'function' ? await file.text() : await readAsTextFallback(file);
        if (!String(text || '').trim()) throw new Error('选中的文件是空的');
        const res = await NW.io.library.restore({ text: String(text), name: String(file.name || '') });
        if (!(await confirmRestore())) return null;
        return await restoreSnapshot(res);
      });

    // ---- render --------------------------------------------------------
    const body = [];

    body.push(
      NW.ui.field({
        label: '保存文件夹',
        children: h(
          'div',
          { className: 'nw-inline', style: { gap: '6px' } },
          NW.ui.input({
            value: dir,
            placeholder: '例如 D:\\我的小说备份',
            onChange: (v) => setDir(v),
            ariaLabel: '保存文件夹',
          }),
          NW.ui.btn({
            onClick: chooseDir,
            disabled: !!busy,
            children: NW.t('选择…'),
          }),
          NW.ui.btn({
            onClick: () =>
              run('正在保存设置…', async () => {
                if (!String(dir || '').trim()) throw new Error('请填写或选择一个文件夹');
                await persist({ dir: String(dir).trim(), mirror: auto, encrypt: encrypt });
              }),
            disabled: !!busy,
            children: NW.t('保存'),
          }),
        ),
      }),
    );

    body.push(
      h(
        'div',
        { className: 'nw-row' },
        h('span', null, '修改后自动保存（覆盖）'),
        NW.ui.toggle({
          checked: auto,
          onChange: (v) => {
            run('正在保存设置…', async () => {
              if (v && !String(dir || '').trim()) throw new Error('请先选择保存文件夹');
              await persist({ dir: String(dir || '').trim(), mirror: v, encrypt: encrypt });
            });
            // F5：不先 setAuto(v)。只有 persist 成功（宿主确实存下了新配置）后，
            // 上面的 setAuto(next.mirror === true) 才更新控件；失败时开关保持原样，
            // 错误由 run() 的 catch 显示出来。
          },
          label: '修改后自动保存',
        }),
      ),
    );

    body.push(
      h(
        'div',
        { className: 'nw-row' },
        h('span', null, '加密（AES-256-GCM）'),
        NW.ui.toggle({
          checked: encrypt,
          onChange: (v) => {
            run('正在保存设置…', async () => {
              // F5：没有目录时以前静默 return；现在明确报错，开关也不动。
              if (!String(dir || '').trim()) throw new Error('请先选择保存文件夹');
              await persist({ dir: String(dir || '').trim(), mirror: auto, encrypt: v });
            });
            // F5：同上，不乐观更新 setEncrypt(v)，仅成功后由 persist 同步控件。
          },
          label: '加密保存',
        }),
      ),
    );


    body.push(
      h(
        'div',
        { className: 'nw-row' },
        h('span', null, '立即保存一份'),
        h(
          'span',
          { className: 'nw-inline', style: { gap: '6px' } },
          NW.ui.btn({ onClick: saveNow, disabled: !!busy || !dir, children: '立即保存' }),
        ),
      ),
    );

    body.push(
      h(
        'div',
        { className: 'nw-row' },
        h('span', null, '从上面这个文件夹恢复'),
        NW.ui.btn({ onClick: restoreFromFolder, disabled: !!busy || !dir, children: '恢复…' }),
      ),
    );

    body.push(
      h(
        'div',
        { className: 'nw-row' },
        h('span', null, '从备份文件恢复（.nwe / .json）'),
        NW.ui.btn({ onClick: restoreFromFile, disabled: !!busy, children: '选择文件…' }),
      ),
    );

    const statusLine = [];
    if (!dir) statusLine.push('还没有选择保存文件夹，当前只写在浏览器本地。');
    else {
      statusLine.push(
        auto ? '自动保存已开启' : '自动保存已关闭（只能手动保存）',
        encrypt ? '加密存储 .docx.nwe' : '明文存储 .docx',
      );
      if (lastAt) statusLine.push('上次保存 ' + NW.fmtDate(lastAt));
    }
    body.push(h('p', { className: 'nw-hint-block' }, statusLine.join(' · ')));

    if (files && files.length) {
      body.push(
        h(
          'div',
          { className: 'nw-hint-block' },
          files
            .slice(0, 8)
            .map((row) =>
              h(
                'div',
                { key: String(row.name) },
                String(row.name) + ' · ' + fmtSize(row.bytes) + (row.encrypted ? ' · 加密' : ''),
              ),
            ),
        ),
      );
    }

    if (busy) body.push(h('div', { className: 'nw-inline', style: { marginTop: '10px' } }, NW.ui.spinner(busy)));
    if (error) body.push(h('div', { className: 'nw-lock-error', role: 'alert' }, error));
    if (hint) body.push(h('p', { className: 'nw-hint-block' }, hint));

    return modal(
      '自动保存与恢复',
      h('div', null, body),
      h('div', { style: { display: 'flex', gap: '8px' } }, closeBtn(p)),
      '600px',
      p.onClose,
    );
  };

  /** `file.text()` is universal in the browsers we support; this is the fallback. */
  function readAsTextFallback(file) {
    return new Promise((resolve, reject) => {
      try {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(reader.error || new Error('读取文件失败'));
        reader.readAsText(file, 'utf-8');
      } catch (err) {
        reject(err instanceof Error ? err : new Error('读取文件失败'));
      }
    });
  }

  // ============================================================ Settings ====
  /**
   * Six sections, in the order the contract fixes (docs/CONTRACT-R3.md §9):
   * appearance, writing, export & files, privacy & lock, submission, shortcuts.
   * Everything that used to be a toolbar button (backup, version history,
   * theme, typewriter) now has an entry here as well, so the toolbar can stay
   * as small as the contract asks.
   */
  NW.dialogs.Settings = function Settings(props) {
    const p = props || {};
    const settings = p.settings || {};
    const [draft, setDraft] = useState(() => Object.assign({}, settings));
    const set = (key, value) => {
      setDraft((prev) => Object.assign({}, prev, { [key]: value }));
      if (typeof p.onSettings === 'function') p.onSettings({ [key]: value });
    };
    // B19: 滑杆拖动期间只更新预览，不写设置；松手时再走 set 落盘。
    const setLive = (key, value) => {
      setDraft((prev) => Object.assign({}, prev, { [key]: value }));
    };
    const [models, setModels] = useState(null);
    const [pwState, setPwState] = useState({ has: false, value: '', oldValue: '', nextValue: '', error: '' });
    const [libState, setLibState] = useState({
      dir: (p.library && p.library.dir) || '',
      mirror: !!(p.library && p.library.mirror),
      encrypt: !!(p.library && p.library.encrypt),
      busy: '',
      error: '',
      files: null,
    });
    const [smtp, setSmtp] = useState({
      host: '',
      port: '465',
      secure: true,
      user: '',
      password: '',
      // R80: unsafe opt-ins, off by default. Only surfaced for the rare corporate
      // proxy / plaintext relay; every other send stays certificate-verified.
      allowInsecureTls: false,
      allowPlaintextAuth: false,
      configured: false,
      hasPassword: false,
      busy: '',
      error: '',
      hint: '',
    });
    const [journalCount, setJournalCount] = useState(null);
    const [busy, setBusy] = useState('');
    /** Provider presets for the SMTP form (host / port / secure / note). */
    const [presets, setPresets] = useState([]);
    /**
     * IMAP half of the same mailbox: the author sends with SMTP and reads the
     * journal's reply with IMAP, so 收件箱 lives right under 发信设置 rather
     * than in a separate account manager.
     */
    const [imap, setImap] = useState({
      enabled: true,
      host: '',
      port: '993',
      secure: true,
      user: '',
      password: '',
      useSmtp: true,
      // R80: same two opt-ins as SMTP, default off.
      allowInsecureTls: false,
      allowPlaintextAuth: false,
      configured: false,
      hasPassword: false,
      busy: '',
      error: '',
      hint: '',
    });
    const [imapPresets, setImapPresets] = useState([]);
    // 设置 → 手机：一次性二维码配对（手机浏览器直接打开，不装 App）。
    const [mobile, setMobile] = useState({
      loading: false,
      busy: '',
      error: '',
      info: null,
      offer: null,
      copiedUrl: '',
      pairedNotice: '',
    });

    // The host passes these callbacks in, but a dialog can be rendered in a
    // harness build that omits one of them; degrade instead of throwing.
    const applySettings = async (patch) => {
      // B17: 无论宿主接不接 onSettings，本地 draft 都要合并这次改动，否则
      // 设完/清掉密码后，自动锁与加密开关仍显示旧状态。
      setDraft((prev) => Object.assign({}, prev, patch || {}));
      if (typeof p.onSettings === 'function') return p.onSettings(patch);
      return null;
    };
    const notify = (message, kind) => {
      if (typeof p.onToast === 'function') p.onToast(String(message || ''), kind || 'info');
    };

    useEffect(() => {
      let alive = true;
      NW.ai
        .models()
        .then((data) => {
          if (alive) setModels(data);
        })
        .catch(() => {
          if (alive) setModels(null);
        });
      NW.crypto
        .hasPassword()
        .then((has) => {
          if (alive) setPwState((prev) => Object.assign({}, prev, { has: !!has }));
        })
        .catch(() => {});
      return () => {
        alive = false;
      };
    }, []);

    // The host half owns the SMTP secrets, so the panel reads them back once
    // instead of trusting a prop that may predate another window's edit.
    useEffect(() => {
      let alive = true;
      if (!(NW.io && NW.io.submit && NW.io.submit.smtpStatus)) return undefined;
      NW.io.submit
        .smtpStatus()
        .then((data) => {
          if (!alive || !data) return;
          setSmtp((prev) =>
            Object.assign({}, prev, {
              host: String(data.host || prev.host || ''),
              port: String(data.port || prev.port || '465'),
              secure: data.secure !== false,
              user: String(data.user || prev.user || ''),
              configured: data.configured === true,
              hasPassword: data.hasPassword === true,
              allowInsecureTls: data.allowInsecureTls === true,
              allowPlaintextAuth: data.allowPlaintextAuth === true,
            }),
          );
        })
        .catch(() => {});
      return () => {
        alive = false;
      };
    }, []);

    // The host half keeps the library folder in settings.json; a stale value
    // passed through props would win over a folder chosen in another tab, so
    // pull it once when the panel opens.
    useEffect(() => {
      let alive = true;
      if (!NW.io.library) return undefined;
      NW.io.library
        .get()
        .then((data) => {
          if (!alive || !data) return;
          setLibState((prev) =>
            Object.assign({}, prev, {
              dir: String(data.dir || ''),
              mirror: data.mirror === true,
              encrypt: data.encrypt === true,
            }),
          );
        })
        .catch(() => {});
      return () => {
        alive = false;
      };
    }, []);

    useEffect(() => {
      let alive = true;
      if (!(NW.io && NW.io.journals && NW.io.journals.list)) return undefined;
      NW.io.journals
        .list()
        .then((data) => {
          if (!alive) return;
          const rows = data && Array.isArray(data.journals) ? data.journals : [];
          setJournalCount(rows.length);
        })
        .catch(() => {});
      return () => {
        alive = false;
      };
    }, []);

    // Provider presets come from the host half (lib/smtp.js PRESETS) so the host
    // names and the client buttons can never disagree.
    useEffect(() => {
      let alive = true;
      if (!(NW.io && NW.io.submit && NW.io.submit.smtpPresets)) return undefined;
      NW.io.submit
        .smtpPresets()
        .then((data) => {
          if (!alive || !data) return;
          setPresets(Array.isArray(data.presets) ? data.presets : []);
        })
        .catch(() => {});
      return () => {
        alive = false;
      };
    }, []);

    // IMAP settings + presets. Both are host reads: a mailbox configured in
    // another window must win over this panel's initial state.
    useEffect(() => {
      let alive = true;
      if (!(NW.io && NW.io.inbox)) return undefined;
      NW.io.inbox
        .status()
        .then((data) => {
          if (!alive || !data) return;
          setImap((prev) =>
            Object.assign({}, prev, {
              enabled: data.enabled !== false,
              host: String(data.host || prev.host || ''),
              port: String(data.port || prev.port || '993'),
              secure: data.secure !== false,
              user: String(data.user || prev.user || ''),
              useSmtp: data.useSmtp !== false,
              configured: data.configured === true,
              hasPassword: data.hasPassword === true,
              allowInsecureTls: data.allowInsecureTls === true,
              allowPlaintextAuth: data.allowPlaintextAuth === true,
            }),
          );
          setImapPresets(Array.isArray(data.presets) ? data.presets : []);
        })
        .catch(() => {});
      return () => {
        alive = false;
      };
    }, []);

    const modelOptions = useMemo(() => {
      const list = (models && models.models) || [];
      const current = (models && models.current) || {};
      const options = list.map((row) => ({
        value: row.provider + '\u0000' + row.id,
        label: (row.name || row.id) + ' · ' + row.provider,
      }));
      // R29: the harness default is a valid target even when discovery returns
      // nothing for that provider (some expose no model list at all). Without
      // this row the picker would offer only "跟随默认模型" and look broken.
      if (current.provider && current.model) {
        const value = current.provider + '\u0000' + current.model;
        if (!options.some((opt) => opt.value === value)) {
          options.unshift({ value: value, label: current.model + ' · ' + current.provider + '（当前默认）' });
        }
      }
      return [{ value: '', label: '跟随默认模型' }].concat(options);
    }, [models]);

    /**
     * R29: one picker per AI job. A job's model is a provider+model pair, so the
     * select has to write two settings at once — `set()` only owns one key.
     * An empty value means "follow the harness default", which is the shipped
     * state; that is why every pair starts as `null` rather than a guessed id.
     */
    const modelPicker = (label, provKey, modKey) =>
      NW.ui.field({
        label: label,
        children: NW.ui.select({
          value: draft[provKey] && draft[modKey] ? draft[provKey] + '\u0000' + draft[modKey] : '',
          onChange: (value) => {
            const parts = String(value || '').split('\u0000');
            const patch = {};
            patch[provKey] = parts[0] || null;
            patch[modKey] = parts[1] || null;
            setDraft((prev) => Object.assign({}, prev, patch));
            if (typeof p.onSettings === 'function') p.onSettings(patch);
          },
          options: modelOptions,
          ariaLabel: label,
        }),
      });

    /**
     * Set or change the password.
     *
     * Changing must verify the current password first: the key is derived from
     * it, so accepting a new one without proof would let anyone holding an
     * unlocked session silently lock the real owner out of their own library.
     * `NW.crypto.changePassword` verifies against the stored verifier and only
     * then replaces it — the local helper here owns the DB re-sealing around it.
     */
    // F4：改密/清密中途放弃时，刚被 decryptAllStrict 还原成明文的正文不能就
    // 这么留在 IndexedDB 里——settings 仍显示「加密开启」，实际却是明文。
    // 统一用当前可用的密钥（旧密码，或已在本机生效的新密码）尽力
    // encryptAllStrict 封回去，并把结果明确告诉用户；加密本身也失败时只能
    // 提示风险，至少不静默。
    const resealAfterAbort = async (what) => {
      try {
        const report = await NW.db.encryptAllStrict();
        const left = report && typeof report.failed === 'number' ? report.failed : 0;
        if (left > 0) {
          notify(what + '，但有 ' + left + ' 段正文未能重新加密，当前可能仍以明文保存，请解锁后重试', 'error');
        } else {
          notify(what + '，正文已恢复加密存储', 'info');
        }
      } catch (sealErr) {
        notify(
          what + '，且正文未能重新加密（' + errText(sealErr, '加密失败') + '），当前可能仍以明文保存，请解锁后重试',
          'error',
        );
      }
    };

    const setPassword = async () => {
      const changing = !!pwState.has;
      const nextValue = changing ? pwState.nextValue : pwState.value;
      const oldValue = pwState.oldValue;
      if (!nextValue || nextValue.length < 4) {
        setPwState((prev) => Object.assign({}, prev, { error: '密码至少 4 位' }));
        return;
      }
      if (changing && nextValue === oldValue) {
        setPwState((prev) => Object.assign({}, prev, { error: '新密码不能与当前密码相同' }));
        return;
      }
      if (changing && !oldValue) {
        setPwState((prev) => Object.assign({}, prev, { error: '请输入当前密码' }));
        return;
      }
      setBusy('设置密码…');
      let restored = 0;
      // F4：decryptAllStrict 成功之后库里已经有明文；直到本次改密完成、
      // 最终重新加密之前，任何中止/异常路径都必须先把它们封回去。
      let decrypted = false;
      try {
        if (changing) {
          // Verify the old password without touching the key, then open every
          // sealed row while the current key is still usable. Both steps have
          // to happen before setPassword() swaps the key, otherwise the library
          // becomes ciphertext that nothing can read.
          // R239/A10: verifyPassword is a pure check and leaves the key cold;
          // decryptAll() would then report 0 while every row is still sealed by
          // the old key, and the rotation would lose the library. Unlock first.
          const opened = await NW.crypto.unlock(oldValue);
          if (!opened) {
            setPwState((prev) => Object.assign({}, prev, { error: NW.t('密码错误') }));
            return;
          }
          const openedReport = await NW.db.decryptAllStrict();
          decrypted = true;
          restored = openedReport.done;
          if (openedReport.failed > 0) {
            // F4：解密有残留时旧密码仍然有效，先 best-effort 把已解开的正文加密
            // 回去，再报告「已取消修改密码」——不能一走了之留下明文。
            await resealAfterAbort('改密已取消');
            setPwState((prev) => Object.assign({}, prev, {
              error: '有 ' + openedReport.failed + ' 段正文无法解密，已取消修改密码',
            }));
            return;
          }
          let changed = false;
          try {
            changed = await NW.crypto.changePassword(oldValue, nextValue);
          } catch (err) {
            // F4：host-mirror 时新密码已在本机生效；其它异常时旧密钥仍可用。
            // 无论哪一种都走下面 catch 里的统一兜底（resealAfterAbort），把刚
            // 解开的正文重新加密后再把原错误抛给用户。
            throw err;
          }
          if (!changed) {
            // F4：changePassword 返回 false 时本机仍是旧密码/旧密钥，同样要先把
            // 明文加密封回去，再提示「密码错误」。
            await resealAfterAbort('改密未生效');
            setPwState((prev) => Object.assign({}, prev, { error: NW.t('密码错误') }));
            return;
          }
        } else {
          await NW.crypto.setPassword(nextValue);
        }
        await applySettings({ lockEnabled: true, encryption: true });
        const sealReport = await NW.db.encryptAllStrict();
        const sealed = sealReport.done;
        setPwState({ has: true, value: '', oldValue: '', nextValue: '', error: '' });
        if (sealReport.failed > 0) {
          notify('有 ' + sealReport.failed + ' 段正文未能加密，请解锁后重试', 'error');
        } else {
          notify(changing ? '密码已更新，正文已重新加密' : '密码已设置，正文已加密', 'ok');
        }
        if (changing && sealed !== restored) {
          notify('已加密 ' + sealed + ' 段正文', 'info');
        }
      } catch (err) {
        // F4：任何让改密中途失败的异常（changePassword 的 host-mirror、后续
        // 刷新/设置抛错等）都在这里统一 best-effort 重新加密，再报原错误。
        if (changing && decrypted) await resealAfterAbort('改密失败');
        setPwState((prev) => Object.assign({}, prev, { error: errText(err, '设置密码失败') }));
      } finally {
        setBusy('');
      }
    };

    const clearPassword = async () => {
      if (!pwState.value) {
        setPwState((prev) => Object.assign({}, prev, { error: '请输入当前密码' }));
        return;
      }
      setBusy('清除密码…');
      // F4：与改密同理——decryptAllStrict 之后若中止（有残留/clearPassword
      // 返回 false），必须先把明文封回去，settings 仍显示加密开启时尤其如此。
      let decrypted = false;
      try {
        // Verify against the stored verifier without dropping the key yet: the
        // ciphertext must be opened up BEFORE the password (and key) go away,
        // otherwise the whole library is lost.
        const probe = await NW.crypto.unlock(pwState.value);
        if (!probe) {
          setPwState((prev) => Object.assign({}, prev, { error: NW.t('密码错误') }));
          return;
        }
        // R239/A10: never clear the password when a row failed to open —
        // clearing drops the key and leaves that ciphertext unreadable forever.
        const openReport = await NW.db.decryptAllStrict();
        decrypted = true;
        const restored = openReport.done;
        if (openReport.failed > 0) {
          await resealAfterAbort('清除密码已取消');
          setPwState((prev) => Object.assign({}, prev, {
            error: '有 ' + openReport.failed + ' 段正文无法解密，已取消清除密码',
          }));
          return;
        }
        const ok = await NW.crypto.clearPassword(pwState.value);
        if (!ok) {
          await resealAfterAbort('清除密码未生效');
          setPwState((prev) => Object.assign({}, prev, { error: NW.t('密码错误') }));
          return;
        }
        await applySettings({ lockEnabled: false, encryption: false });
        setPwState({ has: false, value: '', oldValue: '', nextValue: '', error: '' });
        if (typeof p.onRefreshData === 'function') await p.onRefreshData();
        notify('密码已清除' + (restored > 0 ? '，' + restored + ' 段正文已还原为明文' : ''), 'ok');
      } catch (err) {
        setPwState((prev) => Object.assign({}, prev, { error: errText(err, '清除密码失败') }));
      } finally {
        setBusy('');
      }
    };

    // ------------------------------------------------------------ SMTP ------
    const saveSmtp = async () => {
      // R82: validate before round-tripping. Empty host used to be "saved ok"
      // while the connection test then reported a generic failure; a bogus port
      // was silently clamped to 465 by the host.
      if (!String(smtp.host || '').trim()) {
        setSmtp((prev) => Object.assign({}, prev, { error: '请填写 SMTP 主机（例如 smtp.qq.com）' }));
        return;
      }
      const port = Number(smtp.port);
      if (!(port > 0 && port < 65536)) {
        setSmtp((prev) => Object.assign({}, prev, { error: '端口必须是 1 – 65535' }));
        return;
      }
      setSmtp((prev) => Object.assign({}, prev, { busy: '正在保存邮箱设置…', error: '', hint: '' }));
      try {
        if (!(NW.io && NW.io.submit && NW.io.submit.smtpConfigure)) throw new Error('当前版本不支持邮箱设置');
        const data = await NW.io.submit.smtpConfigure({
          host: smtp.host,
          port: Number(smtp.port) || 465,
          secure: smtp.secure,
          user: smtp.user,
          password: smtp.password,
          allowInsecureTls: smtp.allowInsecureTls === true,
          allowPlaintextAuth: smtp.allowPlaintextAuth === true,
        });
        setSmtp((prev) =>
          Object.assign({}, prev, {
            configured: !!(data && (data.configured || data.host)) || !!String(prev.host || '').trim(),
            hasPassword: data ? data.hasPassword !== false : prev.hasPassword,
            password: '',
            error: '',
            hint: '邮箱设置已保存。',
          }),
        );
        notify('投稿邮箱已保存', 'ok');
      } catch (err) {
        setSmtp((prev) =>
          Object.assign({}, prev, {
            error: errText(err, '保存邮箱设置失败'),
            hint: '常见原因：主机名写错（如 smtp.qq.com）、端口与 TLS 不匹配（465 用 SSL，587 用 STARTTLS）、或用了登录密码而不是授权码。',
          }),
        );
      } finally {
        setSmtp((prev) => Object.assign({}, prev, { busy: '' }));
      }
    };

    // R7: the host now reports *why* each port failed instead of one blanket
    // message; translate the codes so the probe reads like a diagnosis.
    const ATTEMPT_REASON = {
      'smtp-auth-failed': '端口通，账号或授权码被拒',
      'smtp-auth-unsupported': '端口通，不支持该登录方式',
      'smtp-tls-failed': 'TLS 握手失败',
      'smtp-cert-failed': '证书校验失败',
      'smtp-port-closed': '端口未开放',
      'smtp-dns-failed': '域名解析失败',
      'smtp-unreachable': '网络不可达',
      'smtp-timeout': '连接超时',
      'smtp-greeting-failed': '服务器未正确响应',
      'smtp-connection-closed': '连接被关闭',
      'smtp-rejected': '被服务器拒绝',
      'smtp-connect-failed': '连接失败',
    };
    const reasonOf = (code) => ATTEMPT_REASON[String(code || '')] || '';

    /** Render the host's port-matrix probe results as one readable line. */
    const attemptsLine = (attempts) => {
      if (!Array.isArray(attempts) || attempts.length === 0) return '';
      return (
        '已探测 ' +
        attempts
          .map((row) => {
            const reason = row.ok ? '成功' : reasonOf(row.code);
            return String(row.variant || '') + (row.ok ? '✓' : '✗') + (reason ? '（' + reason + '）' : '');
          })
          .join(' / ')
      );
    };

    /**
     * Turn the probe matrix into the one sentence that actually tells the user
     * where the problem is, so they do not have to read the matrix themselves.
     */
    const diagnoseAdvice = (attempts) => {
      const rows = Array.isArray(attempts) ? attempts : [];
      if (rows.length === 0) return '';
      const codes = rows.map((row) => String(row.code || ''));
      if (codes.some((code) => code === 'smtp-auth-failed' || code === 'smtp-auth-unsupported')) {
        return '结论：端口和加密方式都能连通，问题在账号——请确认填的是邮箱「授权码/专用密码」而不是登录密码，并且已在邮箱网页端开启 SMTP 服务。';
      }
      if (codes.every((code) => code === 'smtp-dns-failed')) {
        return '结论：这台电脑解析不到该邮件服务器地址，请核对 SMTP 服务器名是否写错，并检查是否开了代理/加速器或改过 hosts。';
      }
      if (codes.some((code) => code === 'smtp-cert-failed')) {
        return '结论：网络里有软件在做「中间人」替换证书（常见于公司网络、抓包工具、部分杀毒软件）。插件已自动跳过校验重试过，仍失败请关掉该软件或换手机热点。';
      }
      if (codes.every((code) => ['smtp-port-closed', 'smtp-unreachable', 'smtp-timeout', 'smtp-connect-failed'].includes(code))) {
        return '结论：465 / 587 / 25 三个端口都进不去，是网络层面在拦发信端口（公司或校园网最常见）。请换手机热点再点一次「测试连接」，能通就是原网络的问题。';
      }
      return '';
    };

    const testSmtp = async () => {
      setSmtp((prev) => Object.assign({}, prev, { busy: '正在连接邮件服务器…', error: '', hint: '' }));
      try {
        if (!(NW.io && NW.io.submit && NW.io.submit.smtpTest)) throw new Error('当前版本不支持连接测试');
        const data = await NW.io.submit.smtpTest();
        const ok = !data || data.ok !== false;
        const probe = attemptsLine(data && data.attempts);
        if (ok) {
          setSmtp((prev) =>
            Object.assign({}, prev, {
              error: '',
              hint:
                '连接成功：' +
                String((data && data.detail) || '服务器已响应') +
                (probe ? '。' + probe : ''),
            }),
          );
        } else {
          const advice = diagnoseAdvice(data && data.attempts);
          setSmtp((prev) =>
            Object.assign({}, prev, {
              error: String((data && data.message) || '连接失败'),
              hint: [smtpHintFor(String((data && data.code) || ''), String((data && data.message) || '')), advice, probe]
                .filter(Boolean)
                .join(' '),
            }),
          );
        }
      } catch (err) {
        const message = errText(err, '连接失败');
        setSmtp((prev) => Object.assign({}, prev, { error: message, hint: smtpHintFor('', message) }));
      } finally {
        setSmtp((prev) => Object.assign({}, prev, { busy: '' }));
      }
    };

    const openJournals = () => {
      openSibling(p, 'submit', { step: 1 });
    };

    // ---- 收件箱（IMAP）------------------------------------------------------
    // 编辑部回信用的是作者发信的那个邮箱，所以这里只需要主机名 + 授权码；把
    // SMTP 的账号密码借过来（useSmtp）是默认，绝大多数作者只有一个邮箱。
    const IMAP_REASON = {
      'imap-auth-failed': '服务器连上了，但账号或授权码被拒',
      'imap-dns-failed': '域名解析失败，主机名可能写错',
      'imap-port-closed': '端口未开放（993 是 SSL，143 是 STARTTLS）',
      'imap-unreachable': '网络不可达，可能有代理或防火墙',
      'imap-timeout': '连接超时',
      'imap-cert-failed': '证书校验失败，可能有中间人代理',
      'imap-greeting-failed': '服务器没有按 IMAP 协议问候',
      'imap-tls-failed': 'TLS 握手失败',
      'imap-connect-failed': '连接失败',
      'imap-not-configured': '还没有填 IMAP 服务器',
    };
    const imapReason = (code, fallback) => IMAP_REASON[String(code || '')] || String(fallback || '');

    const saveImap = async () => {
      // R82: same pre-flight as SMTP (see saveSmtp).
      if (imap.enabled && !String(imap.host || '').trim()) {
        setImap((prev) => Object.assign({}, prev, { error: '请填写 IMAP 主机（例如 imap.qq.com）' }));
        return;
      }
      const imapPort = Number(imap.port);
      if (!(imapPort > 0 && imapPort < 65536)) {
        setImap((prev) => Object.assign({}, prev, { error: '端口必须是 1 – 65535' }));
        return;
      }
      setImap((prev) => Object.assign({}, prev, { busy: '正在保存收件设置…', error: '', hint: '' }));
      try {
        if (!(NW.io && NW.io.inbox && NW.io.inbox.configure)) throw new Error('当前版本不支持收件设置');
        const data = await NW.io.inbox.configure({
          enabled: imap.enabled,
          host: imap.host,
          port: Number(imap.port) || 993,
          secure: imap.secure,
          user: imap.user,
          password: imap.password,
          useSmtp: imap.useSmtp,
          allowInsecureTls: imap.allowInsecureTls === true,
          allowPlaintextAuth: imap.allowPlaintextAuth === true,
        });
        setImap((prev) =>
          Object.assign({}, prev, {
            configured: !!(data && data.configured),
            hasPassword: data ? data.hasPassword !== false : prev.hasPassword,
            password: '',
            error: '',
            hint: data && data.configured ? '收件设置已保存。' : '',
          }),
        );
        notify('收件设置已保存', 'ok');
      } catch (err) {
        setImap((prev) =>
          Object.assign({}, prev, {
            error: errText(err, '保存收件设置失败'),
            hint: 'IMAP 与 SMTP 是同一套账号：QQ 邮箱是 imap.qq.com，网易是 imap.163.com，Gmail 是 imap.gmail.com。密码同样要填授权码。',
          }),
        );
      } finally {
        setImap((prev) => Object.assign({}, prev, { busy: '' }));
      }
    };

    const testImap = async () => {
      setImap((prev) => Object.assign({}, prev, { busy: '正在读取收件箱…', error: '', hint: '' }));
      try {
        if (!(NW.io && NW.io.inbox && NW.io.inbox.test)) throw new Error('当前版本不支持收件测试');
        const data = await NW.io.inbox.test();
        if (data && data.ok !== false) {
          const unseen = Number(data && data.unseen) || 0;
          setImap((prev) =>
            Object.assign({}, prev, {
              error: '',
              hint:
                '连接成功：收件箱共 ' +
                (Number(data && data.messages) || 0) +
                ' 封，未读 ' +
                unseen +
                ' 封。' +
                (data && data.certBypassed ? '（证书校验被跳过一次）' : ''),
            }),
          );
        } else {
          setImap((prev) =>
            Object.assign({}, prev, {
              error: String((data && data.message) || '收件箱连接失败'),
              hint: [imapReason(data && data.code, ''), String((data && data.hint) || '')].filter(Boolean).join(' '),
            }),
          );
        }
      } catch (err) {
        const message = errText(err, '收件箱连接失败');
        setImap((prev) => Object.assign({}, prev, { error: message, hint: imapReason('', '') }));
      } finally {
        setImap((prev) => Object.assign({}, prev, { busy: '' }));
      }
    };

    // "去配置邮箱" opens Settings with a section hint; land on that section
    // instead of dumping the user at 外观 and letting them hunt for 投稿.
    const submitSectionRef = useRef(null);
    useEffect(() => {
      const want = p.dialog && p.dialog.section;
      if (want !== 'submit') return;
      const node = submitSectionRef.current;
      if (!node || typeof node.scrollIntoView !== 'function') return;
      try {
        node.scrollIntoView({ block: 'start' });
      } catch (err) {
        /* older harness without scrollIntoView options */
      }
    }, []);

    // Settings is a two-column dialog in R5: a section rail on the left, one
    // section's form on the right. Before that it was one very long scroll list
    // (the user's complaint: 「设置页面太多选项，要左右两部分」). All six bodies
    // still render; `data-on` decides which one is visible, so switching a tab
    // never re-runs a section's async loaders.
    const [tab, setTab] = useState(() => {
      const want = String((p.dialog && p.dialog.section) || '');
      return SETTINGS_TABS.some((item) => item.id === want) ? want : 'appearance';
    });
    let sectionIndex = 0;
    const section = (title, children, extra) => {
      // R38 fix: this signature takes ONE body element. A second body used to
      // land in `extra`, get spread onto the <section>, and vanish — which is
      // how the pairing panel silently disappeared from the DOM. Fail loudly
      // instead: a React element always carries $$typeof.
      if (extra && typeof extra === 'object' && extra.$$typeof) {
        throw new Error('[novel-writer] section() takes one body; wrap multiple children in an array');
      }
      const meta = SETTINGS_TABS[sectionIndex] || { id: 'other' };
      sectionIndex += 1;
      return h(
        'section',
        Object.assign({}, extra || {}, {
          className: 'nw-settings-section',
          'data-tab': meta.id,
          'data-on': tab === meta.id ? '1' : '0',
        }),
        h('h3', null, title),
        children,
      );
    };

    // ---- 设置 → 手机：读取状态、轮询扫码结果、生成/取消配对码 ----------------
    const mobileOfferSig = mobile.offer
      ? String(mobile.offer.expiresAt || 0) + ':' + String(mobile.offer.token || '').slice(0, 6)
      : '';

    useEffect(() => {
      if (tab !== 'mobile') return undefined;
      let alive = true;
      setMobile((prev) => Object.assign({}, prev, { loading: true, error: '' }));
      Promise.resolve()
        .then(() => {
          if (!(NW.io && NW.io.pair && NW.io.pair.info)) throw new Error('当前版本不支持手机同步');
          return Promise.all([
            NW.io.pair.info(),
            typeof NW.io.pair.status === 'function'
              ? NW.io.pair.status().catch(() => ({ active: false }))
              : Promise.resolve({ active: false }),
          ]);
        })
        .then(([info, status]) => {
          if (!alive) return;
          setMobile((prev) =>
            Object.assign({}, prev, {
              loading: false,
              info: info || prev.info,
              offer: status && status.active ? status : null,
            }),
          );
        })
        .catch((err) => {
          if (alive) {
            setMobile((prev) =>
              Object.assign({}, prev, { loading: false, error: errText(err, '读取手机同步状态失败') }),
            );
          }
        });
      return () => {
        alive = false;
      };
    }, [tab]);

    useEffect(() => {
      if (tab !== 'mobile' || !mobileOfferSig) return undefined;
      let alive = true;
      const timer = setInterval(() => {
        if (!(NW.io && NW.io.pair && NW.io.pair.status && NW.io.pair.info)) return;
        Promise.all([NW.io.pair.status(), NW.io.pair.info()])
          .then(([status, info]) => {
            if (!alive) return;
            if (!status || !status.active) {
              setMobile((prev) => {
                const before = prev.info && Array.isArray(prev.info.peers) ? prev.info.peers.length : 0;
                const after = info && Array.isArray(info.peers) ? info.peers.length : 0;
                return Object.assign({}, prev, {
                  offer: null,
                  info: info || prev.info,
                  error: '',
                  pairedNotice:
                    after > before
                      ? '配对成功，手机已经连上了。现在就可以在手机上写，内容会自动同步回来。'
                      : '二维码已失效（超时或已取消），请重新生成。',
                });
              });
            } else {
              setMobile((prev) => Object.assign({}, prev, { offer: status, info: info || prev.info }));
            }
          })
          .catch(() => {});
      }, 1600);
      return () => {
        alive = false;
        clearInterval(timer);
      };
    }, [tab, mobileOfferSig]);

    const startMobilePairing = async () => {
      setMobile((prev) =>
        Object.assign({}, prev, { busy: '正在生成配对码…', error: '', pairedNotice: '', copiedUrl: '' }),
      );
      try {
        if (!(NW.io && NW.io.pair && NW.io.pair.start)) throw new Error('当前版本不支持手机同步');
        const offer = await NW.io.pair.start();
        if (!offer || !offer.webUrl || !offer.webSvg) {
          throw new Error('电脑没有返回可用的手机地址，请检查是否连接了局域网');
        }
        let info = null;
        try {
          info = await NW.io.pair.info();
        } catch (err) {
          info = null;
        }
        setMobile((prev) => Object.assign({}, prev, { busy: '', error: '', offer, info: info || prev.info }));
      } catch (err) {
        setMobile((prev) =>
          Object.assign({}, prev, { busy: '', error: errText(err, '生成配对码失败') }),
        );
      }
    };

    const cancelMobilePairing = async () => {
      setMobile((prev) => Object.assign({}, prev, { busy: '正在取消…', error: '' }));
      try {
        if (NW.io && NW.io.pair && typeof NW.io.pair.cancel === 'function') await NW.io.pair.cancel();
        setMobile((prev) => Object.assign({}, prev, { busy: '', offer: null, pairedNotice: '' }));
      } catch (err) {
        setMobile((prev) => Object.assign({}, prev, { busy: '', error: errText(err, '取消配对码失败') }));
      }
    };

    const copyMobileUrl = async (url) => {
      const text = String(url || '');
      if (!text) return;
      try {
        if (NW.io && NW.io.clipboard && typeof NW.io.clipboard.write === 'function') {
          await NW.io.clipboard.write(text);
        } else if (navigator && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
          await navigator.clipboard.writeText(text);
        } else {
          throw new Error('clipboard-unavailable');
        }
        setMobile((prev) => Object.assign({}, prev, { copiedUrl: text, error: '' }));
        notify('手机地址已复制', 'ok');
      } catch (err) {
        setMobile((prev) =>
          Object.assign({}, prev, { error: '复制失败，请直接选中上面的地址手动复制。' }),
        );
      }
    };

    const removeMobilePeer = async (peer) => {
      const name = String((peer && peer.name) || '这台手机');
      let ok = false;
      try {
        ok = await NW.ui.confirm(
          '移除「' + name + '」？移除后这台手机需要重新扫码才能同步。',
          { title: '移除手机', danger: true, okText: '移除' },
        );
      } catch (err) {
        ok = false;
      }
      if (!ok) return;
      try {
        if (!(NW.io && NW.io.pair && typeof NW.io.pair.remove === 'function')) {
          throw new Error('当前版本不支持移除手机');
        }
        const result = await NW.io.pair.remove(peer.id);
        setMobile((prev) =>
          Object.assign({}, prev, {
            error: '',
            info:
              prev.info && result && Array.isArray(result.peers)
                ? Object.assign({}, prev.info, { peers: result.peers })
                : prev.info,
          }),
        );
        notify('已移除「' + name + '」', 'ok');
      } catch (err) {
        setMobile((prev) => Object.assign({}, prev, { error: errText(err, '移除手机失败') }));
      }
    };

    // R16 ⑥: a 4th `hint` argument now renders as a real note under the row —
    // before it only reached the tooltip, and the 标点 switch needs to explain
    // what it changes.
    const rowToggle = (label, checked, onChange) =>
      h(
        'div',
        { className: 'nw-row' },
        h('span', { className: 'nw-rowlabel' }, h('span', null, label)),
        NW.ui.toggle({ checked: !!checked, onChange: onChange, label: label }),
      );

    // ------------------------------------------------------------------ R270 --
    // AI 打分标准 & 定级档位的设置编辑器。
    // `draft.scoreRubric === null` 表示沿用内置六维（NW.SCORE_RUBRIC_DEFAULT），
    // 第一次改动某一维时把六维整体复制成自定义数组写进设置；「恢复内置标准」清回 null。
    // 副本不共享内置数组的引用，避免改一行把内置常量也改了。
    const scoreDefaultRows = Array.isArray(NW.SCORE_RUBRIC_DEFAULT) ? NW.SCORE_RUBRIC_DEFAULT : [];
    const scoreRows =
      Array.isArray(draft.scoreRubric) && draft.scoreRubric.length > 0 ? draft.scoreRubric : scoreDefaultRows;
    const scoreLevelsList = typeof NW.parseScoreLevels === 'function' ? NW.parseScoreLevels(draft.scoreLevels) : [];
    const editScoreRows = (next) => {
      const safe = (Array.isArray(next) ? next : []).slice(0, 12).map((row) => Object.assign({}, row));
      set('scoreRubric', safe.length > 0 ? safe : null);
    };
    const patchScoreRow = (index, patch) => {
      editScoreRows(scoreRows.map((row, i) => (i === index ? Object.assign({}, row, patch) : row)));
    };
    const removeScoreRow = (index) => {
      if (scoreRows.length <= 1) return;
      editScoreRows(scoreRows.filter((_, i) => i !== index));
    };
    const addScoreRow = () => {
      if (scoreRows.length >= 12) return;
      editScoreRows(scoreRows.concat([{ key: '', label: '', weight: 10, criteria: '' }]));
    };
    const scoreEditor = h(
      'div',
      { className: 'nw-scorecfg' },
      h(
        'div',
        { className: 'nw-scorecfg-head' },
        h('span', { className: 'nw-scorecfg-title' }, NW.t('AI 打分标准')),
        NW.ui.btn({
          kind: 'ghost',
          className: 'nw-scorecfg-reset',
          onClick: () => set('scoreRubric', null),
          title: NW.t('清掉自定义，回到内置六维标准'),
          children: NW.t('恢复内置标准'),
        }),
      ),
      h(
        'p',
        { className: 'nw-scorecfg-note' },
        NW.t('AI 打分按下面每个维度分别给分，再按权重合成总分；维度名称、权重和评分标准都可以改。'),
      ),
      h(
        'div',
        { className: 'nw-scorecfg-rows' },
        scoreRows.map((row, index) =>
          h(
            'div',
            { key: String(index), className: 'nw-scorecfg-row' },
            h(
              'div',
              { className: 'nw-scorecfg-rowhead' },
              h('span', { className: 'nw-scorecfg-index' }, NW.t('维度 ') + String(index + 1)),
              h('span', { className: 'nw-scorecfg-key' }, row.key ? String(row.key) : NW.t('自定义')),
              h(
                'button',
                {
                  type: 'button',
                  className: 'nw-scorecfg-del',
                  onClick: () => removeScoreRow(index),
                  disabled: scoreRows.length <= 1,
                  title: NW.t('删除这个维度'),
                  'aria-label': NW.t('删除这个维度'),
                },
                '×',
              ),
            ),
            h(
              'div',
              { className: 'nw-scorecfg-fields' },
              NW.ui.field({
                label: NW.t('名称'),
                children: h('input', {
                  type: 'text',
                  className: 'nw-input',
                  maxLength: 24,
                  value: String(row.label == null ? '' : row.label),
                  placeholder: NW.t('如：人物'),
                  onChange: (ev) => patchScoreRow(index, { label: ev.target.value }),
                }),
              }),
              NW.ui.field({
                label: NW.t('权重'),
                children: h('input', {
                  type: 'number',
                  className: 'nw-input',
                  min: 0,
                  max: 100,
                  step: 1,
                  value: row.weight == null || row.weight === '' ? '' : String(row.weight),
                  onChange: (ev) =>
                    patchScoreRow(index, { weight: ev.target.value === '' ? 0 : Number(ev.target.value) }),
                }),
              }),
            ),
            NW.ui.field({
              label: NW.t('评分标准'),
              children: h('textarea', {
                className: 'nw-input nw-scorecfg-criteria',
                rows: 2,
                maxLength: 800,
                value: String(row.criteria == null ? '' : row.criteria),
                placeholder: NW.t('这一维主要看什么'),
                onChange: (ev) => patchScoreRow(index, { criteria: ev.target.value }),
              }),
            }),
          ),
        ),
      ),
      h(
        'div',
        { className: 'nw-scorecfg-actions' },
        NW.ui.btn({
          kind: 'ghost',
          onClick: addScoreRow,
          disabled: scoreRows.length >= 12,
          children: NW.t('+ 添加维度'),
        }),
        h(
          'span',
          { className: 'nw-scorecfg-count' },
          NW.t('共 ') + String(scoreRows.length) + NW.t(' 维（最多 12 维）'),
        ),
      ),
      NW.ui.field({
        label: NW.t('定级档位'),
        hint: NW.t('从低到高，用顿号或逗号分隔；留空 = 只打分、不定级。'),
        children: h('input', {
          type: 'text',
          className: 'nw-input',
          placeholder: '小学生、中学生、大学生、市刊、省刊、名刊',
          value: String(draft.scoreLevels == null ? '' : draft.scoreLevels),
          onChange: (ev) => set('scoreLevels', ev.target.value),
        }),
      }),
      scoreLevelsList.length > 0
        ? h(
            'div',
            { className: 'nw-scorecfg-ladder', 'aria-hidden': 'true' },
            scoreLevelsList.map((name, index) =>
              h('span', { key: name + '-' + String(index), className: 'nw-scorecfg-lv' }, name),
            ),
          )
        : h(
            'p',
            { className: 'nw-scorecfg-note' },
            NW.t('当前不定级：评分面板只显示总分、维度分、总评和建议。'),
          ),
    );

    // ---- 设置 → 手机：面板（配对二维码 + 已连接手机） ------------------------
    const mobilePanel = (() => {
      const info = mobile.info || {};
      const offer = mobile.offer;
      const peers = Array.isArray(info.peers) ? info.peers : [];
      const fmtWhen = (ts) => {
        const n = Number(ts) || 0;
        if (!n) return '';
        try {
          const d = new Date(n);
          const pad = (v) => (v < 10 ? '0' + v : '' + v);
          return d.getMonth() + 1 + '/' + d.getDate() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
        } catch (err) {
          return '';
        }
      };
      const qrSrc =
        offer && offer.webSvg
          ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(String(offer.webSvg))
          : '';
      const urls =
        offer && Array.isArray(offer.webUrls)
          ? offer.webUrls
          : offer && offer.webUrl
            ? [offer.webUrl]
            : [];
      const otherUrls = urls.filter((u) => u && u !== (offer && offer.webUrl));
      const children = [];

      children.push(
        h(
          'p',
          { className: 'nw-phone-lead' },
          NW.t(
            '手机不用装 App，也不用更新插件。手机和电脑连同一个 Wi‑Fi，用微信「扫一扫」下面的二维码，就会在手机浏览器打开精神空间手机版。在手机上写的内容会自动同步回这台电脑，电脑上写的也会自动出现在手机上。',
          ),
        ),
      );
      children.push(
        h(
          'div',
          { className: 'nw-phone-service' },
          h('span', { className: 'nw-phone-dot', 'data-on': info.running ? '1' : '0' }),
          h(
            'span',
            null,
            info.running
              ? NW.t('电脑端手机同步服务已启动') + (info.port ? NW.t('（端口 ') + info.port + '）' : '')
              : NW.t('电脑端手机同步服务尚未启动（生成配对码时会自动启动）'),
          ),
        ),
      );
      if (mobile.loading) {
        children.push(
          h('div', { className: 'nw-inline', style: { padding: '6px 0' } }, NW.ui.spinner(NW.t('正在读取手机同步状态…'))),
        );
      }
      if (mobile.error) {
        children.push(
          h('div', { className: 'nw-phone-error', role: 'alert', style: { padding: '4px 0' } }, mobile.error),
        );
      }
      if (mobile.pairedNotice) {
        children.push(
          h('div', { className: 'nw-phone-ok', role: 'status', style: { padding: '4px 0' } }, mobile.pairedNotice),
        );
      }

      if (offer) {
        children.push(
          h(
            'div',
            { className: 'nw-phone-pair' },
            h(
              'div',
              { className: 'nw-phone-qr' },
              qrSrc
                ? h('img', {
                    src: qrSrc,
                    alt: NW.t('用微信扫一扫打开精神空间手机版'),
                    width: 190,
                    height: 190,
                  })
                : h('span', { className: 'nw-phone-meta' }, NW.t('二维码暂时不可用')),
            ),
            h(
              'div',
              { className: 'nw-phone-copy' },
              h('div', { className: 'nw-phone-title' }, NW.t('用微信「扫一扫」，在手机上打开')),
              h(
                'ol',
                { className: 'nw-phone-steps' },
                h('li', null, NW.t('手机和电脑连同一个 Wi‑Fi。')),
                h(
                  'li',
                  null,
                  NW.t('手机打开微信「扫一扫」，对准左边的二维码；也可以用手机浏览器直接打开下面的地址。'),
                ),
                h(
                  'li',
                  null,
                  NW.t('打开后会自动配对并同步。想在桌面上一键进入，就在手机浏览器菜单里把它「添加到主屏幕」。'),
                ),
              ),
              h('div', { className: 'nw-phone-url' }, String(offer.webUrl || '')),
              h(
                'div',
                { className: 'nw-phone-actions' },
                NW.ui.btn({
                  kind: 'primary',
                  onClick: () => copyMobileUrl(offer.webUrl),
                  children: mobile.copiedUrl === offer.webUrl ? NW.t('已复制地址') : NW.t('复制手机地址'),
                }),
                NW.ui.btn({
                  kind: 'default',
                  onClick: startMobilePairing,
                  disabled: !!mobile.busy,
                  children: NW.t('换一个二维码'),
                }),
                NW.ui.btn({
                  kind: 'ghost',
                  onClick: cancelMobilePairing,
                  disabled: !!mobile.busy,
                  children: NW.t('取消'),
                }),
              ),
              h(
                'div',
                { className: 'nw-phone-meta' },
                (offer.expiresAt
                  ? NW.t('有效期至 ') + fmtWhen(offer.expiresAt) + NW.t('，扫码后立即失效。')
                  : NW.t('二维码扫码后即失效。')) +
                  NW.t('只能在同一 Wi‑Fi 下使用，别把这个地址发给别人。') +
                  (mobile.busy ? ' ' + mobile.busy : NW.t('等待手机扫码…')),
              ),
              otherUrls.length
                ? h(
                    'div',
                    { className: 'nw-phone-alts' },
                    h('span', null, NW.t('主地址打不开？电脑还有这些局域网地址，复制到手机浏览器试试：')),
                    otherUrls.map((u, idx) => h('code', { key: 'alt-' + String(idx) }, u)),
                  )
                : null,
            ),
          ),
        );
      } else {
        children.push(
          h(
            'div',
            { className: 'nw-phone-actions', style: { padding: '6px 0 4px' } },
            NW.ui.btn({
              kind: 'primary',
              onClick: startMobilePairing,
              disabled: !!mobile.busy,
              children: mobile.busy || NW.t('生成手机配对码'),
            }),
          ),
        );
        children.push(
          h(
            'div',
            { className: 'nw-phone-meta' },
            NW.t(
              '点一下生成二维码，再用微信扫一扫。只要电脑开着 DSH 和精神空间、手机连同一个 Wi‑Fi，就能随时在手机浏览器里写和自动同步；以后更新插件只需要更新电脑端。',
            ),
          ),
        );
      }

      if (peers.length) {
        children.push(
          h(
            'div',
            { className: 'nw-phone-peers' },
            h('div', { className: 'nw-phone-peers-title' }, NW.t('已连接的手机（') + peers.length + NW.t('）')),
            peers.map((peer) =>
              h(
                'div',
                { className: 'nw-phone-peer', key: String(peer.id || '') },
                h(
                  'div',
                  null,
                  h('div', { className: 'nw-phone-peer-name' }, String(peer.name || NW.t('手机浏览器'))),
                  h(
                    'div',
                    { className: 'nw-phone-meta' },
                    peer.lastSyncAt ? NW.t('上次同步 ') + fmtWhen(peer.lastSyncAt) : NW.t('尚未同步'),
                  ),
                ),
                NW.ui.btn({
                  kind: 'ghost',
                  onClick: () => removeMobilePeer(peer),
                  children: NW.t('移除'),
                }),
              ),
            ),
          ),
        );
      }

      return h.apply(null, ['div', { className: 'nw-phone' }].concat(children));
    })();

    return modal(
      NW.t('设置'),
      h(
        'div',
        { className: 'nw-settings' },
        h(
          'nav',
          { className: 'nw-settings-nav', role: 'tablist', 'aria-label': NW.t('设置') },
          SETTINGS_TABS.map((item) =>
            h(
              'button',
              {
                key: item.id,
                type: 'button',
                role: 'tab',
                className: 'nw-settings-navbtn',
                'data-active': tab === item.id ? '1' : '0',
                'aria-selected': tab === item.id ? 'true' : 'false',
                onClick: () => setTab(item.id),
              },
              NW.icon(item.icon, { size: 16 }),
              h('span', null, item.label),
            ),
          ),
        ),
        h(
        'div',
        { className: 'nw-settings-pane' },
        // ---------------------------------------------------------- 1 外观 ----
        section(
          '外观',
          h(
            'div',
            null,
            NW.ui.field({
              label: NW.t('主题'),
              children: h(
                'div',
                { style: { display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: '8px' } },
                THEME_OPTIONS.map((entry) => themeChoice(
                  entry,
                  (draft.theme || 'claude') === entry.value,
                  (value) => set('theme', value),
                  draft.themeAuto === true,
                )),
              ),
            }),
            // R77 (B2) / R133：跟随系统深浅色。开着时主题由系统决定——系统深色
            // 用下面选的那套，系统浅色则在非深色主题里随机抽一套，并每半小时
            // 换一套。浅色随机不再是单独开关：跟随系统本身就是「交给环境」的意思。
            NW.ui.field({
              label: NW.t('跟随系统深浅色'),
              children: NW.ui.toggle({
                checked: draft.themeAuto === true,
                label: NW.t('跟随系统'),
                onChange: (value) => set('themeAuto', !!value),
              }),
            }),
            draft.themeAuto
              ? NW.ui.field({
                  label: NW.t('系统为深色时用'),
                  children: NW.ui.select({
                    value: draft.themeDark || 'night',
                    onChange: (value) => set('themeDark', value),
                    options: THEME_OPTIONS.map((entry) => ({ value: entry.value, label: entry.label })),
                  }),
                })
              : null,
            // R113: the lock screen follows the reading theme by default; the
            // night room can be pinned for writers who liked that version.
            NW.ui.field({
              label: NW.t('锁屏外观'),
              children: NW.ui.seg({
                value: draft.lockDark === true ? 'dark' : 'theme',
                ariaLabel: NW.t('锁屏外观'),
                options: [
                  { value: 'theme', label: NW.t('跟随主题') },
                  { value: 'dark', label: NW.t('始终深色') },
                ],
                onChange: (value) => set('lockDark', value === 'dark'),
              }),
            }),
            // R161：字体从四项下拉换成「按笔迹列出来的一排」——每个名字用它自己的
            // 字体画，挑的时候就能看见长什么样；下面还给一行正文范例。
            NW.ui.field({
              label: NW.t('字体'),
              children: fontPicker({
                label: NW.t('字体'),
                value: draft.fontFamily,
                fallback: FONT_PRESETS[0].value,
                onPick: (value) => set('fontFamily', value),
                sample: NW.t('她站在檐下，看雨水沿着一片叶子的脉络走到尽头。'),
              }),
            }),
            h(
              'div',
              { className: 'nw-grid2' },
              NW.ui.field({
                label: NW.t('字号') + ' · ' + (draft.fontSize || 20) + 'px',
                children: rangeInput({ value: draft.fontSize || 20, min: 14, max: 28, step: 1, onChange: (v) => setLive('fontSize', v), onCommit: (v) => set('fontSize', v) }),
              }),
              NW.ui.field({
                label: NW.t('行距') + ' · ' + (draft.lineHeight || 2.0),
                children: rangeInput({ value: draft.lineHeight || 2.0, min: 1.4, max: 2.8, step: 0.1, onChange: (v) => setLive('lineHeight', v), onCommit: (v) => set('lineHeight', v) }),
              }),
            ),
            NW.ui.field({
              label: NW.t('页宽') + ' · ' + (draft.pageWidth || 760) + 'px',
              children: rangeInput({ value: draft.pageWidth || 760, min: 560, max: 1000, step: 20, onChange: (v) => setLive('pageWidth', v), onCommit: (v) => set('pageWidth', v) }),
            }),
            // R219：阅读时的字号、行距、栏数、字体都搬到了阅读页上方的设置面板
            // 里——读书时它们就在书上头，不用退出阅读、翻到设置里再找一遍。
            // 这里留一句话，免得用户以为功能没了。
            h(
              'div',
              { className: 'nw-dim', style: { fontSize: '12px', lineHeight: 1.7 } },
              NW.t('阅读时的字号、行距、栏数与字体，在阅读页上方的设置里调。'),
            ),
            // R11 ④: the caret is painted by the editor itself (.nw-cursor), so its
            // thickness, colour and blink are plain settings instead of a stylesheet
            // detail the user would have to hack.
            h(
              'div',
              { className: 'nw-grid2' },
              NW.ui.field({
                label: NW.t('光标粗细') + ' · ' + (draft.caretWidth || 3) + 'px',
                children: rangeInput({ value: draft.caretWidth || 3, min: 1, max: 8, step: 1, onChange: (v) => setLive('caretWidth', v), onCommit: (v) => set('caretWidth', v) }),
              }),
              NW.ui.field({
                label: NW.t('光标颜色'),
                children: h(
                  'div',
                  { style: { display: 'flex', gap: '8px', alignItems: 'center' } },
                  h('input', {
                    type: 'color',
                    value: draft.caretColor || '#141413',
                    'aria-label': NW.t('光标颜色'),
                    onChange: (ev) => set('caretColor', String(ev.target.value || '')),
                    style: {
                      width: '38px',
                      height: '32px',
                      padding: '2px',
                      border: '1px solid var(--dsw-alias-border-l1)',
                      borderRadius: '8px',
                      background: 'var(--dsw-alias-bg-base)',
                      cursor: 'pointer',
                      flex: '0 0 auto',
                    },
                  }),
                  NW.ui.input({
                    value: draft.caretColor || '',
                    placeholder: NW.t('跟随主题'),
                    ariaLabel: NW.t('光标颜色'),
                    onChange: (v) => set('caretColor', String(v || '').trim()),
                    style: { flex: '1 1 auto' },
                  }),
                ),
              }),
            ),
            rowToggle('光标闪烁', draft.caretBlink !== false, (v) => set('caretBlink', v)),
            rowToggle('打字机模式', draft.typewriter, (v) => set('typewriter', v)),
            rowToggle('沉浸模式', draft.immersive, (v) => set('immersive', v)),
            rowToggle(
              '只照亮光标所在的那一段',
              draft.focusDim !== false,
              (v) => set('focusDim', v),
            ),
          ),
        ),
        // ---------------------------------------------------------- 2 写作 ----
        section(
          '写作',
          h(
            'div',
            null,
            rowToggle(
              '统计字数包含标点符号',
              draft.countPunctuation !== false,
              (v) => set('countPunctuation', v),
            ),
            rowToggle(
              '显示字数',
              draft.showWordCount !== false,
              (v) => set('showWordCount', v),
            ),
            NW.ui.field({
              label: '自动保存间隔（毫秒）',
              children: NW.ui.input({
                type: 'number',
                value: draft.autoSaveMs || 1200,
                onChange: (v) => {
                  // R82: do not clamp while typing. `Math.max(300, 6)` turned a
                  // typed 「600」 into 「3000」 because every keystroke was pushed to
                  // settings; the editor applies its own 200–60000 clamp when it
                  // reads the value.
                  const raw = String(v == null ? '' : v).replace(/[^\d]/g, '').slice(0, 6);
                  set('autoSaveMs', raw === '' ? '' : Number(raw));
                },
                style: { maxWidth: '140px' },
              }),
            }),
            // R176: export formatting belongs to 导出与文件, not 写作. Keeping
            // the signature, meta toggle and cover control in the writing tab
            // made it read as three unrelated writing switches.
          ),
        ),
        // -------------------------------------------------- 3 导出与文件 ----
        section(
          '导出与文件',
          h(
            'div',
            null,
            NW.ui.field({
              label: '文末追加内容',
              children: NW.ui.textarea({
                rows: 3,
                value: String(draft.exportSignature || ''),
                placeholder: '例如：作者：某某 · 邮箱 someone@example.com',
                onChange: (v) => set('exportSignature', v),
                ariaLabel: '文末追加内容',
              }),
            }),
            rowToggle('导出时追加', draft.exportSignatureOn, (v) => set('exportSignatureOn', v)),
            rowToggle('导出包含书名与作者', draft.exportIncludeMeta, (v) => set('exportIncludeMeta', v)),
            h(
              'div',
              { className: 'nw-row' },
              h('span', null, '封面图片'),
              NW.ui.btn({ onClick: () => openSibling(p, 'export', {}), children: '在导出面板中选择…' }),
            ),
            NW.ui.field({
              label: '默认导出格式',
              children: NW.ui.select({
                value: draft.exportFormat || 'docx',
                onChange: (v) => set('exportFormat', v),
                options: ['docx', 'pdf', 'epub', 'txt'].map((value) => ({ value: value, label: formatLabelOf(value) })),
              }),
            }),
            // R35 ②: one click for the whole library. It sits next to the format
            // field because that is the format it will use — no second dialog,
            // no per-book file picker.
            h(
              'div',
              { className: 'nw-row' },
              h('span', null, NW.t('一键导出全部书籍')),
              h(
                'span',
                { className: 'nw-inline', style: { gap: '6px' } },
                NW.ui.btn({
                  onClick: () => {
                    if (typeof p.onExportAll !== 'function') return;
                    const format = String(draft.exportFormat || 'docx');
                    p.onExportAll({
                      format: format,
                      includeMeta: draft.exportIncludeMeta !== false,
                      appendOn: draft.exportSignatureOn === true,
                      appendText: String(draft.exportSignature || ''),
                      options: { includeMeta: draft.exportIncludeMeta !== false, pageBreaks: true, toc: false },
                    });
                  },
                  disabled: typeof p.onExportAll !== 'function',
                  children: NW.t('导出全部…'),
                }),
              ),
            ),
            h(
              'div',
              { className: 'nw-row' },
              h('span', null, '导出附加项'),
              h('span', { className: 'nw-dim' }, draft.exportSignatureOn ? '已开启文末追加' : '未开启文末追加'),
            ),
            h(
              'div',
              { className: 'nw-row' },
              h('span', null, '版本历史'),
              NW.ui.btn({
                onClick: () => openSibling(p, 'versions', { chapterId: (p.chapter && p.chapter.id) || '' }),
                children: '查看快照…',
              }),
            ),
            h(
              'div',
              { className: 'nw-row' },
              h('span', null, '自动保存与恢复'),
              h(
                'span',
                { className: 'nw-inline', style: { gap: '6px' } },
                h('span', { className: 'nw-dim' }, summaryOf(libState)),
                NW.ui.btn({ onClick: () => openSibling(p, 'backup', {}), children: '打开设置…' }),
              ),
            ),
          ),
        ),
        // ------------------------------------------------ 4 隐私与锁定 ----
        section(
          '隐私与锁定',
          h(
            'div',
            null,
            rowToggle(NW.t('自动锁定'), draft.lockEnabled, (v) => set('lockEnabled', v)),
            h(
              'div',
              { className: 'nw-row' },
              h('span', null, '离开后自动锁定（分钟）'),
              NW.ui.input({
                type: 'number',
                value: draft.autoLockMinutes || 15,
                onChange: (v) => set('autoLockMinutes', Math.max(1, Number(v) || 15)),
                style: { width: '90px' },
              }),
            ),
            h('div', { className: 'nw-row' }, h('span', null, '正文加密存储'), NW.ui.toggle({
              checked: !!draft.encryption,
              onChange: (v) => {
                // Flipping the flag must also rewrite the rows already on disk,
                // otherwise "enabled" only affects future saves.
                if (typeof p.onToggleEncryption === 'function') {
                  Promise.resolve(p.onToggleEncryption(v))
                    .then((ok) => {
                      if (!ok) setDraft((prev) => Object.assign({}, prev, { encryption: !v }));
                    })
                    .catch(() => {
                      setDraft((prev) => Object.assign({}, prev, { encryption: !v }));
                    });
                  setDraft((prev) => Object.assign({}, prev, { encryption: v }));
                } else {
                  set('encryption', v);
                }
              },
              label: '正文加密存储',
            })),
            pwState.has
              ? h(
                  'div',
                  { style: { marginTop: '8px' } },
                  NW.ui.field({
                    label: '当前密码',
                    children: NW.ui.input({
                      type: 'password',
                      value: pwState.oldValue,
                      onChange: (v) => setPwState((prev) => Object.assign({}, prev, { oldValue: v, error: '' })),
                    }),
                  }),
                  NW.ui.field({
                    label: '新密码',
                    children: NW.ui.input({
                      type: 'password',
                      value: pwState.nextValue,
                      onChange: (v) => setPwState((prev) => Object.assign({}, prev, { nextValue: v, error: '' })),
                      placeholder: '至少 4 位',
                    }),
                  }),
                  NW.ui.field({
                    label: '清除密码',
                    children: NW.ui.input({
                      type: 'password',
                      value: pwState.value,
                      onChange: (v) => setPwState((prev) => Object.assign({}, prev, { value: v, error: '' })),
                    }),
                  }),
                  h(
                    'div',
                    { className: 'nw-inline', style: { gap: '6px' } },
                    NW.ui.btn({ kind: 'primary', onClick: setPassword, disabled: !!busy, children: '修改密码' }),
                    NW.ui.btn({ kind: 'danger', onClick: clearPassword, disabled: !!busy, children: '清除密码' }),
                  ),
                )
              : h(
                  'div',
                  { style: { marginTop: '8px' } },
                  NW.ui.field({
                    label: NW.t('设置密码'),
                    children: NW.ui.input({
                      type: 'password',
                      value: pwState.value,
                      onChange: (v) => setPwState((prev) => Object.assign({}, prev, { value: v, error: '' })),
                      placeholder: '至少 4 位',
                    }),
                  }),
                  NW.ui.btn({ kind: 'primary', onClick: setPassword, disabled: !!busy, children: NW.t('设置密码') }),
                ),
            pwState.error ? h('div', { className: 'nw-lock-error', role: 'alert' }, pwState.error) : null,
            h(
              'div',
              { className: 'nw-row' },
              h('span', null, '立即锁定'),
              NW.ui.btn({ onClick: () => { if (typeof p.onLock === 'function') p.onLock(); }, children: NW.t('锁定') }),
            ),
          ),
        ),
        // --------------------------------------------------------- 5 AI ----
        // R183: two models, two different jobs. They no longer live in 投稿
        // (advice has nothing to do with sending mail); the tab sits between
        // privacy and submission so both are still one click from where used.
        section(
          'AI',
          h(
            'div',
            null,
            modelPicker('AI 投稿模型', 'submitProvider', 'submitModel'),
            modelPicker('AI建议模型', 'adviceProvider', 'adviceModel'),
            h(
              'div',
              {
                style: {
                  marginTop: '18px',
                  paddingTop: '14px',
                  borderTop: '1px solid var(--nw-panel-border)',
                  fontWeight: 600,
                },
              },
              NW.t('语音朗读'),
            ),
            // R131 / R196: 朗读的自定义接口。引擎本身在阅读页那个喇叭旁边切（那里
            // 才是「听着听着想换一个」的地方），这里放的是地址、密钥和音色——
            // 它们不该在弹层里挤着填。R196：从「外观」挪到「AI」。
            NW.ui.field({
              label: NW.t('朗读接口地址'),
              children: h('input', {
                type: 'text',
                className: 'nw-input',
                placeholder: 'http://127.0.0.1:8880/v1',
                value: String(draft.ttsApiUrl || ''),
                onChange: (ev) => set('ttsApiUrl', ev.target.value),
              }),
            }),
            h(
              'div',
              { className: 'nw-grid2' },
              NW.ui.field({
                label: NW.t('朗读接口密钥'),
                children: h('input', {
                  type: 'password',
                  className: 'nw-input',
                  placeholder: 'sk-…',
                  value: String(draft.ttsApiKey || ''),
                  onChange: (ev) => set('ttsApiKey', ev.target.value),
                }),
              }),
              NW.ui.field({
                label: NW.t('朗读模型'),
                children: h('input', {
                  type: 'text',
                  className: 'nw-input',
                  placeholder: 'tts-1',
                  value: String(draft.ttsApiModel || ''),
                  onChange: (ev) => set('ttsApiModel', ev.target.value),
                }),
              }),
            ),
            NW.ui.field({
              label: NW.t('朗读音色'),
              children: h('input', {
                type: 'text',
                className: 'nw-input',
                placeholder: 'alloy',
                value: String(draft.ttsApiVoice || ''),
                onChange: (ev) => set('ttsApiVoice', ev.target.value),
              }),
            }),
            // R270：打分标准 + 定级档位（不再写死六维与固定档位）。
            scoreEditor,
          ),
        ),
        // ------------------------------------------------------ 6 投稿 ----
        section(
          '投稿',
          h(
            'div',
            null,
            // One-click provider presets: typing smtp.qq.com + 465 + SSL by hand
            // was the single most common source of "连接已关闭".
            presets.length > 0
              ? NW.ui.field({
                  label: '快速填写',
                  children: h(
                    'div',
                    { className: 'nw-preset-wrap' },
                    presets.map((preset) =>
                      h(
                        'button',
                        {
                          key: preset.id,
                          type: 'button',
                          className: 'nw-preset',
                          title: preset.note || preset.name,
                          onClick: () => {
                            setSmtp((prev) =>
                              Object.assign({}, prev, {
                                host: preset.host || prev.host,
                                port: String(preset.port || prev.port),
                                secure: preset.secure !== false,
                                error: '',
                                hint: preset.note || '',
                              }),
                            );
                          },
                        },
                        preset.name,
                      ),
                    ),
                  ),
                })
              : null,
            NW.ui.field({
              label: 'SMTP 主机',
              children: NW.ui.input({
                value: smtp.host,
                placeholder: '例如 smtp.qq.com',
                onChange: (v) => setSmtp((prev) => Object.assign({}, prev, { host: v, error: '', hint: '' })),
              }),
            }),
            h(
              'div',
              { className: 'nw-grid2' },
              NW.ui.field({
                label: '端口',
                children: NW.ui.input({
                  type: 'number',
                  value: smtp.port,
                  onChange: (v) => setSmtp((prev) => Object.assign({}, prev, { port: String(v), error: '', hint: '' })),
                  style: { maxWidth: '120px' },
                }),
              }),
              NW.ui.field({
                label: 'TLS / SSL',
                children: h(
                  'div',
                  { style: { paddingTop: '4px' } },
                  NW.ui.toggle({
                    checked: !!smtp.secure,
                    onChange: (v) => setSmtp((prev) => Object.assign({}, prev, { secure: v })),
                    label: '使用 SSL',
                  }),
                ),
              }),
            ),
            NW.ui.field({
              label: '用户名（发件邮箱）',
              children: NW.ui.input({
                value: smtp.user,
                placeholder: '例如 you@qq.com',
                onChange: (v) => setSmtp((prev) => Object.assign({}, prev, { user: v, error: '', hint: '' })),
              }),
            }),
            NW.ui.field({
              label: '密码 / 授权码',
              children: NW.ui.input({
                type: 'password',
                value: smtp.password,
                placeholder: smtp.hasPassword ? '已保存，留空则不修改' : '',
                onChange: (v) => setSmtp((prev) => Object.assign({}, prev, { password: v, error: '', hint: '' })),
              }),
            }),
            rowToggle(
              '允许跳过证书校验（不推荐）',
              smtp.allowInsecureTls === true,
              (v) => setSmtp((prev) => Object.assign({}, prev, { allowInsecureTls: !!v })),
            ),
            rowToggle(
              '允许明文登录（不推荐）',
              smtp.allowPlaintextAuth === true,
              (v) => setSmtp((prev) => Object.assign({}, prev, { allowPlaintextAuth: !!v })),
            ),
            h(
              'div',
              { className: 'nw-inline', style: { gap: '6px', flexWrap: 'wrap' } },
              NW.ui.btn({ kind: 'primary', onClick: saveSmtp, disabled: !!smtp.busy, children: NW.t('保存') }),
              NW.ui.btn({ onClick: testSmtp, disabled: !!smtp.busy || !smtp.configured, children: NW.t('测试连接') }),
            ),
            smtp.busy ? h('div', { className: 'nw-inline', style: { marginTop: '8px' } }, NW.ui.spinner(smtp.busy)) : null,
            smtp.error ? h('div', { className: 'nw-lock-error', role: 'alert' }, smtp.error) : null,
            // ---- 收件箱（IMAP）----
            // 投稿是「发信」，编辑部的回信要「收信」，两者是同一套账号；把收件
            // 摆在同一节里，作者才不用去猜「我该填哪个服务器」。
            h('hr', { className: 'nw-rule' }),
            imapPresets.length > 0
              ? NW.ui.field({
                  label: '快速填写',
                  children: h(
                    'div',
                    { className: 'nw-preset-wrap' },
                    imapPresets.map((preset) =>
                      h(
                        'button',
                        {
                          key: 'imap-' + preset.id,
                          type: 'button',
                          className: 'nw-preset',
                          title: preset.note || preset.name,
                          onClick: () => {
                            setImap((prev) =>
                              Object.assign({}, prev, {
                                enabled: true,
                                useSmtp: false,
                                host: preset.host || prev.host,
                                port: String(preset.port || prev.port),
                                secure: preset.secure !== false,
                                error: '',
                                hint: preset.note || '',
                              }),
                            );
                          },
                        },
                        preset.name,
                      ),
                    ),
                  ),
                })
              : null,
            rowToggle(
              '启用收件箱',
              imap.enabled,
              (v) => setImap((prev) => Object.assign({}, prev, { enabled: !!v })),
            ),
            rowToggle(
              '沿用发信账号',
              imap.useSmtp,
              (v) =>
                setImap((prev) =>
                  Object.assign({}, prev, {
                    useSmtp: !!v,
                    host: v ? '' : prev.host,
                    user: v ? '' : prev.user,
                  }),
                ),
            ),
            NW.ui.field({
              label: 'IMAP 主机',
              children: NW.ui.input({
                value: imap.host,
                placeholder: '例如 imap.qq.com',
                onChange: (v) => setImap((prev) => Object.assign({}, prev, { host: v, error: '', hint: '' })),
              }),
            }),
            h(
              'div',
              { className: 'nw-grid2' },
              NW.ui.field({
                label: '端口',
                children: NW.ui.input({
                  type: 'number',
                  value: imap.port,
                  onChange: (v) => setImap((prev) => Object.assign({}, prev, { port: String(v), error: '', hint: '' })),
                  style: { maxWidth: '120px' },
                }),
              }),
              NW.ui.field({
                label: 'TLS / SSL',
                children: h(
                  'div',
                  { style: { paddingTop: '4px' } },
                  NW.ui.toggle({
                    checked: !!imap.secure,
                    onChange: (v) => setImap((prev) => Object.assign({}, prev, { secure: v })),
                    label: '使用 SSL',
                  }),
                ),
              }),
            ),
            NW.ui.field({
              label: '收件账号',
              children: NW.ui.input({
                value: imap.user,
                placeholder: '例如 you@qq.com',
                onChange: (v) => setImap((prev) => Object.assign({}, prev, { user: v, error: '', hint: '' })),
              }),
            }),
            NW.ui.field({
              label: '密码 / 授权码',
              children: NW.ui.input({
                type: 'password',
                value: imap.password,
                placeholder: imap.hasPassword ? '已保存，留空则不修改' : '',
                onChange: (v) => setImap((prev) => Object.assign({}, prev, { password: v, error: '', hint: '' })),
              }),
            }),
            rowToggle(
              '允许跳过证书校验（不推荐）',
              imap.allowInsecureTls === true,
              (v) => setImap((prev) => Object.assign({}, prev, { allowInsecureTls: !!v })),
            ),
            rowToggle(
              '允许明文登录（不推荐）',
              imap.allowPlaintextAuth === true,
              (v) => setImap((prev) => Object.assign({}, prev, { allowPlaintextAuth: !!v })),
            ),
            h(
              'div',
              { className: 'nw-inline', style: { gap: '6px', flexWrap: 'wrap' } },
              NW.ui.btn({ kind: 'primary', onClick: saveImap, disabled: !!imap.busy, children: NW.t('保存') }),
              NW.ui.btn({
                onClick: testImap,
                disabled: !!imap.busy || !imap.configured,
                children: '测试收件箱',
              }),
            ),
            imap.busy ? h('div', { className: 'nw-inline', style: { marginTop: '8px' } }, NW.ui.spinner(imap.busy)) : null,
            imap.error ? h('div', { className: 'nw-lock-error', role: 'alert' }, imap.error) : null,
            h(
              'div',
              { className: 'nw-row' },
              h('span', null, '默认署名'),
              NW.ui.input({
                value: String(draft.penName || ''),
                placeholder: '投稿时使用的笔名',
                onChange: (v) => set('penName', v),
                style: { maxWidth: '220px' },
              }),
            ),
            h(
              'div',
              { className: 'nw-row' },
              h('span', null, '默认联系方式'),
              NW.ui.input({
                value: String(draft.contactInfo || ''),
                placeholder: '手机 / 微信 / 其它',
                onChange: (v) => set('contactInfo', v),
                style: { maxWidth: '220px' },
              }),
            ),
            h(
              'div',
              { className: 'nw-row' },
              h('span', null, '默认回信邮箱'),
              NW.ui.input({
                value: String(draft.contactEmail || ''),
                placeholder: '编辑回复用的邮箱',
                onChange: (v) => set('contactEmail', v),
                style: { maxWidth: '220px' },
              }),
            ),
            h(
              'div',
              { className: 'nw-row' },
              h('span', null, '期刊清单'),
              h(
                'span',
                { className: 'nw-inline', style: { gap: '6px' } },
                h('span', { className: 'nw-dim' }, journalCount == null ? '' : journalCount + ' 家'),
                NW.ui.btn({ onClick: openJournals, children: '打开投稿助手…' }),
              ),
            ),
          ),
          { ref: submitSectionRef },
        ),
        // ---------------------------------------------------- 7 手机同步 ----
        section('手机同步', mobilePanel),
        // ---------------------------------------------------- 8 快捷键 ----
        section(
          '快捷键',
          h(
            'div',
            { className: 'nw-kbd-list' },
            [
              ['Ctrl / ⌘ + S', NW.t('保存')],
              ['Ctrl / ⌘ + B', '加粗'],
              ['Ctrl / ⌘ + I', '斜体'],
              ['Ctrl / ⌘ + F', NW.t('查找替换')],
              ['Ctrl / ⌘ + Shift + L', NW.t('锁定')],
              // R43 ②: the immersive toggle, so it is discoverable without a toast.
              ['Ctrl / ⌘ + Shift + F', NW.t('沉浸模式')],
              ['Esc', '退出沉浸模式'],
              // R22: the two new in-editor shortcuts.
              ['Alt + N', NW.t('新章节')],
              ['Alt + A', NW.t('AI建议')],
              ['Tab', '插入两个全角空格'],
              // R44: the reading view pages with the arrows, so say so where the
              // rest of the keys are listed rather than only in the footer hint.
              ['← → / PgUp PgDn / 空格', NW.t('读一遍时翻页')],
            ].map((row) => h('div', { key: row[0], className: 'nw-kbd-row' }, h('kbd', null, row[0]), h('span', null, row[1]))),
          ),
        ),
        busy ? h('div', { className: 'nw-inline' }, NW.ui.spinner(busy)) : null,
        ),
      ),
      h('div', { style: { display: 'flex', gap: '8px' } }, closeBtn(p)),
      '780px',
      p.onClose,
    );
  };

  /** One sentence of next-step advice for the two or three SMTP failures users hit. */
  function smtpHintFor(code, message) {
    const text = String(message || '');
    if (code === 'smtp-not-configured' || /未配置|not-configured/.test(code + text)) {
      return '先填好上面的主机、端口、用户名与授权码，点「保存」后再测试。';
    }
    if (/EAUTH|535|认证|auth|授权码|password/i.test(text)) {
      return '认证失败通常是授权码不对：QQ 邮箱要先用「设置 → 账户 → 生成授权码」，且账号与授权码要配对。';
    }
    if (/ENOTFOUND|ECONNREFUSED|ETIMEDOUT|timeout|超时|network/i.test(text)) {
      return '连不上服务器：检查主机名拼写、网络是否放行该端口（465/587），或换一个邮箱服务商。';
    }
    if (/ESOCKET|SSL|TLS|certificate|证书/i.test(text)) {
      return 'SSL / TLS 不匹配：465 端口请打开「TLS / SSL」开关，587 端口请关闭它改用 STARTTLS。';
    }
    return '可以先用网页版邮箱确认能正常登录，再回来重试；也可以直接复制预览里的邮件内容手动发送。';
  }

  // ============================================================== Submit ====
  // R8/R9 ③: the wizard argues from the manuscript outwards — pick the work,
  // then the journal that wants it, then read the mail exactly as it will be
  // sent. Nothing is decided on the user's behalf past step 3: journal, inbox,
  // subject, body, attachments and their filenames all stay editable in the
  // preview, which is where the automation is supposed to stop.
  NW.dialogs.Submit = function Submit(props) {
    const p = props || {};
    const settings = p.settings || {};
    const openedNovel = p.novel || {};
    const novelList = (Array.isArray(p.novels) ? p.novels : []).filter((row) => row && row.id);
    const allChapters = (Array.isArray(p.chapters) ? p.chapters : []).filter(Boolean);
    const [novelId, setNovelId] = useState(
      String((p.dialog && p.dialog.novelId) || openedNovel.id || (novelList[0] && novelList[0].id) || ''),
    );
    const activeNovel =
      novelList.filter((row) => String(row.id) === String(novelId))[0] ||
      (String(openedNovel.id || '') === String(novelId) ? openedNovel : null) ||
      {};
    const chapters = allChapters.filter((row) => String(row.novelId) === String(novelId));
    /**
     * R16 ⑧: novels carry no word count of their own — only chapters do — so the
     * book picker used to print `0 字` for every title. Sum the chapter counts
     * once here and use that everywhere the book's size is shown.
     */
    const bookWords = (() => {
      const map = {};
      for (let i = 0; i < allChapters.length; i += 1) {
        const row = allChapters[i];
        if (!row) continue;
        const key = String(row.novelId || '');
        if (!key) continue;
        map[key] = (map[key] || 0) + (Number(row.wordCount) || 0);
      }
      return map;
    })();
    const currentChapter =
      p.chapter && String(p.chapter.novelId == null ? novelId : p.chapter.novelId) === String(novelId) ? p.chapter : null;

    const initialStep = (() => {
      const want = Number((p.dialog && p.dialog.step) || 1);
      return want >= 1 && want <= 3 ? Math.floor(want) : 1;
    })();
    const [step, setStep] = useState(initialStep);

    const [journals, setJournals] = useState(null);
    const [journalsError, setJournalsError] = useState('');
    const [query, setQuery] = useState('');
    const [selectedId, setSelectedId] = useState(String((p.dialog && p.dialog.journalId) || ''));
    const [manage, setManage] = useState(false);
    const [editEmail, setEditEmail] = useState('');
    const [editEmailRows, setEditEmailRows] = useState([]);
    const [editRange, setEditRange] = useState('');
    const [editTier, setEditTier] = useState('other');
    const [editRequirements, setEditRequirements] = useState('');
    const [manageBusy, setManageBusy] = useState('');

    // ---- step 1: which work goes out ----
    const [scope, setScope] = useState('novel');
    const [pickedIds, setPickedIds] = useState([]);
    const [genre, setGenre] = useState('');
    const [genreTouched, setGenreTouched] = useState(false);
    const [workRows, setWorkRows] = useState(null);
    const [workBusy, setWorkBusy] = useState(false);
    // B11: 记住 workRows 属于哪本书/哪个范围，换书后旧手稿绝不能再被拿去生成邮件。
    const workKeyRef = useRef('');
    /** Ranked journal candidates for this manuscript (`[{journal, score, reasons, match?}]`). */
    const [recos, setRecos] = useState(null);
    /** `'model' | 'rules'` + optional note — surfaced so the card never overclaims. */
    const [recoMeta, setRecoMeta] = useState(null);
    const [recoBusy, setRecoBusy] = useState(false);

    /** Mail identity — editable in the preview, prefilled from settings. */
    const [form, setForm] = useState({
      penName: String(settings.penName || ''),
      email: String(settings.contactEmail || ''),
      contact: String(settings.contactInfo || ''),
      signature: String(settings.penName || ''),
    });

    const [smtp, setSmtp] = useState({ configured: false, user: '', loading: true });
    const [preparing, setPreparing] = useState(false);
    const [prepared, setPrepared] = useState(null);
    /**
     * `{email, note, band, bandLabel, matched, variants}` for the selected
     * journal + this manuscript. `matched` tells us whether we hit a
     * genre/length specific inbox or the journal's general one.
     */
    const [emailInfo, setEmailInfo] = useState(null);
    const [prepareError, setPrepareError] = useState('');
    // R32 ①: the progress panel steps through these while the host works. The
    // tick is cosmetic — it never gats the request, it only keeps the screen
    // telling the truth ("something is happening") on a slow model.
    const [prepareTick, setPrepareTick] = useState(0);
    const [subject, setSubject] = useState('');
    const [body, setBody] = useState('');
    /** Editable inbox — the resolved address is a suggestion, not a cage. */
    const [toDraft, setToDraft] = useState('');
    /** Editable attachment rows: `{filename, mime, base64, source}`. */
    const [attachRows, setAttachRows] = useState([]);
    const [attachBusy, setAttachBusy] = useState('');
    /** Bumped on discard, so an in-flight picker cannot repopulate the old letter. */
    const attachRunRef = useRef(0);
    const [fullBody, setFullBody] = useState(false);
    const [sending, setSending] = useState(false);
    const [sendError, setSendError] = useState('');
    const [sent, setSent] = useState(null);
    const [records, setRecords] = useState(null);

    // ③ 邮件预览 — every attachment gets a 预览 button that renders its text
    // through the host importer, so the author can confirm what the editor opens.
    const [attachmentPreview, setAttachmentPreview] = useState(null);
    const [attachmentBusy, setAttachmentBusy] = useState('');

    const openAttachment = async (row) => {
      const filename = String((row && row.filename) || '');
      if (!filename || !row || !row.base64) return;
      setAttachmentBusy(filename);
      try {
        const data = await NW.io.submit.attachment({ name: filename, base64: row.base64 });
        setAttachmentPreview({
          filename: filename,
          text: String((data && data.text) || ''),
          chars: Number((data && data.chars) || 0),
          truncated: !!(data && data.truncated),
          chapters: Number((data && data.chapters) || 0),
        });
      } catch (err) {
        if (typeof p.onToast === 'function') p.onToast(errText(err, '无法打开该附件'), 'warn');
      } finally {
        setAttachmentBusy('');
      }
    };

    /**
     * R10 ⑤: let the author download an attachment exactly as the editor will
     * receive it. Being able to open the very same bytes is the only honest way
     * to judge the formatting — a text preview cannot show spacing or fonts.
     */
    const downloadAttachment = (row) => {
      const filename = String((row && row.filename) || '附件');
      if (!row || !row.base64) {
        if (typeof p.onToast === 'function') p.onToast('这个附件还没有内容，无法下载', 'warn');
        return;
      }
      try {
        const bytes = NW.io.fromBase64(row.base64);
        const blob = new Blob([bytes], { type: row.mime || 'application/octet-stream' });
        NW.io.download(filename, blob);
      } catch (err) {
        if (typeof p.onToast === 'function') p.onToast(errText(err, '下载附件失败'), 'error');
      }
    };

    // B14/B15: 附件上限先在浏览器侧挡住，别把 100 MB 的扫描件塞进 base64 邮件。
    const ATTACH_LIMIT_COUNT = 8;
    const ATTACH_LIMIT_BYTES = 16 * 1024 * 1024;
    const ATTACH_TOTAL_BYTES = 32 * 1024 * 1024;
    const ATTACH_EXTS = ['doc', 'docx', 'pdf', 'rtf', 'txt', 'md', 'odt'];
    const addAttachmentFiles = async () => {
      if (!(NW.io && NW.io.pickFiles)) return;
      const run = attachRunRef.current + 1;
      attachRunRef.current = run;
      setAttachBusy('读取文件…');
      try {
        const files = await NW.io.pickFiles(ATTACH_EXTS.map((ext) => '.' + ext).join(','));
        const rows = [];
        const skipped = [];
        const existing = Array.isArray(attachRows) ? attachRows.length : 0;
        let totalBytes = 0;
        for (let i = 0; i < files.length; i += 1) {
          const file = files[i];
          if (!file) continue;
          const filename = String(file.name || '附件');
          const ext = (filename.split('.').pop() || '').toLowerCase();
          if (existing + rows.length >= ATTACH_LIMIT_COUNT) {
            skipped.push(filename + '：最多 ' + ATTACH_LIMIT_COUNT + ' 个附件');
            continue;
          }
          if (ATTACH_EXTS.indexOf(ext) < 0) {
            skipped.push(filename + '：只支持 ' + ATTACH_EXTS.join('/') + ' 文档');
            continue;
          }
          if (Number(file.size) > ATTACH_LIMIT_BYTES) {
            skipped.push(filename + '：超过 16 MB');
            continue;
          }
          const base64 = await fileToBase64(file);
          if (!base64) {
            skipped.push(filename + '：读取失败');
            continue;
          }
          const bytes = Number(file.size) || Math.floor(base64.length * 0.75);
          if (bytes > ATTACH_LIMIT_BYTES) {
            skipped.push(filename + '：超过 16 MB');
            continue;
          }
          if (totalBytes + bytes > ATTACH_TOTAL_BYTES) {
            skipped.push(filename + '：附件总大小超过 32 MB');
            continue;
          }
          totalBytes += bytes;
          rows.push({
            filename: filename,
            mime: String(file.type || 'application/octet-stream'),
            base64: base64,
            source: 'local',
          });
        }
        // The journal/book may have changed while the picker and FileReader were
        // running: dropping these rows is the whole point of the token.
        if (run !== attachRunRef.current) return;
        if (rows.length) setAttachRows((prev) => prev.concat(rows));
        if (skipped.length && typeof p.onToast === 'function') {
          const head = skipped.slice(0, 3).join('；');
          p.onToast(
            '已跳过 ' + skipped.length + ' 个文件：' + head + (skipped.length > 3 ? ' 等' : ''),
            'warn',
          );
        }
      } catch (err) {
        if (run === attachRunRef.current && typeof p.onToast === 'function') {
          p.onToast(errText(err, '读取附件失败'), 'error');
        }
      } finally {
        if (run === attachRunRef.current) setAttachBusy('');
      }
    };

    // ------------------------------------------------------------- journals --
    const loadJournals = async () => {
      if (!(NW.io && NW.io.journals && NW.io.journals.list)) {
        setJournalsError('当前版本不支持期刊清单');
        setJournals([]);
        return;
      }
      try {
        const data = await NW.io.journals.list();
        const rows = data && Array.isArray(data.journals) ? data.journals : [];
        setJournals(rows);
        setJournalsError(rows.length ? '' : '期刊清单为空');
      } catch (err) {
        setJournals([]);
        setJournalsError(errText(err, '读取期刊清单失败'));
      }
    };

    useEffect(() => {
      loadJournals();
      if (NW.io && NW.io.submit && NW.io.submit.smtpStatus) {
        NW.io.submit
          .smtpStatus()
          .then((data) =>
            setSmtp({ configured: !!(data && data.configured), user: String((data && data.user) || ''), loading: false }),
          )
          .catch(() => setSmtp({ configured: false, user: '', loading: false }));
      } else {
        setSmtp({ configured: false, user: '', loading: false });
      }
    }, []);

    const list = journals || [];
    const filtered = list.filter((entry) => {
      const text = String(query || '').trim().toLowerCase();
      if (!text) return true;
      const names = [entry.name].concat(Array.isArray(entry.aliases) ? entry.aliases : []);
      return names.some((name) => String(name || '').toLowerCase().indexOf(text) >= 0);
    });
    const selected = list.filter((entry) => String(entry.id) === String(selectedId))[0] || null;

    // ---------------------------------------------------------- manuscript ---
    /**
     * Read the chosen scope into `{title, content}` rows. A chapter whose 定稿
     * is set submits that version, not the draft behind the editor; everything
     * else reads IndexedDB so a stale sidebar row cannot submit an old draft.
     */
    const finalContentOf = async (row) => {
      if (!row || !NW.db) return '';
      let meta = row;
      try {
        const fresh = await NW.db.getChapter(row.id);
        if (fresh) meta = fresh;
      } catch (err) {
        /* keep the row we were given */
      }
      if (!meta.finalVersionId) return '';
      try {
        const version = await NW.db.getVersion(meta.finalVersionId);
        if (version && String(version.chapterId) === String(row.id) && version.locked !== true) {
          return String(version.content || '');
        }
      } catch (err) {
        /* fall back to the live/stored body */
      }
      return '';
    };

    const collectWork = async () => {
      const out = [];
      if (!novelId) return out;
      if (scope === 'chapter') {
        if (!currentChapter) return out;
        const finalText = await finalContentOf(currentChapter);
        let text = finalText;
        if (!text) {
          text = typeof p.getText === 'function' ? String(p.getText() || '') : '';
          if (!text) text = textOfChapter(currentChapter);
        }
        out.push({ title: String(currentChapter.title || '第 1 章'), content: text, final: !!finalText });
        return out;
      }
      const rows = scope === 'custom' ? chapters.filter((row) => pickedIds.indexOf(String(row.id)) >= 0) : chapters;
      for (let i = 0; i < rows.length; i += 1) {
        const row = rows[i];
        const finalText = await finalContentOf(row);
        let content = finalText || textOfChapter(row);
        if (!content && NW.db && typeof NW.db.getChapter === 'function') {
          try {
            const full = await NW.db.getChapter(row.id);
            if (full) content = textOfChapter(full);
          } catch (err) {
            content = textOfChapter(row);
          }
        }
        out.push({ title: String(row.title || '第 ' + (i + 1) + ' 章'), content: content, final: !!finalText });
      }
      return out;
    };

    // Step 1 already needs the word count (it drives the genre band and every
    // later address lookup), so this runs from the first render and re-runs
    // whenever the chosen book or scope changes.
    const workKey = String(novelId || '') + '|' + scope + '|' + pickedIds.join(',');
    const workRowsReady = !!workRows && workKeyRef.current === workKey;
    useEffect(() => {
      let alive = true;
      // B11: 换书/换范围时先清掉上一份 workRows，避免下一步拿旧手稿生成。
      if (workKeyRef.current !== workKey) setWorkRows(null);
      setWorkBusy(true);
      collectWork()
        .then((rows) => {
          if (!alive) return;
          setWorkRows(rows);
          workKeyRef.current = workKey;
          const count = rows.reduce((sum, row) => sum + countCharsOf(row.content), 0);
          if (!genreTouched) setGenre(suggestGenreOf(count));
        })
        .catch(() => {
          if (alive) {
            setWorkRows([]);
            workKeyRef.current = workKey;
          }
        })
        .finally(() => {
          if (alive) setWorkBusy(false);
        });
      return () => {
        alive = false;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [workKey, chapters.length]);

    const workCount = (workRowsReady ? workRows : []).reduce((sum, row) => sum + countCharsOf(row.content), 0);
    const recommendedGenre = suggestGenreOf(workCount);

    // R27 ③: hand the opening of the manuscript to the model and let it judge
    // fit + quality, instead of ranking journals by arithmetic. The rule ranker
    // still runs on the Host as the shortlist filter and as the fallback — the
    // response says which one answered (`by`), so the card can be honest about
    // whether a model actually read this manuscript.
    useEffect(() => {
      let alive = true;
      if (!workRowsReady || !(NW.io && NW.io.journals && NW.io.journals.recommend)) return undefined;
      const rows = workRows || [];
      const count = rows.reduce((sum, row) => sum + countCharsOf(row.content), 0);
      // B16: 第一步选的体裁要参与推荐，不能又退回按字数猜。
      const queryGenre = genre || suggestGenreOf(count);
      // First ~2400 characters of the piece: enough for voice and subject, cheap
      // enough to run on every entry to step 2. `textOfChapter` already handles
      // the "content was dropped by the lock" case by reading it back from IDB.
      const excerpt = rows.map((row) => textOfChapter(row)).join('\n\n').slice(0, 2400);
      setRecoBusy(true);
      NW.io.journals
        .recommend(
          { wordCount: count, genre: queryGenre, title: String((activeNovel && activeNovel.title) || '') },
          6,
          { excerpt, provider: settings.submitProvider, model: settings.submitModel },
        )
        .then((data) => {
          if (!alive) return;
          setRecos(Array.isArray(data && data.recommendations) ? data.recommendations : []);
          setRecoMeta({ by: String((data && data.by) || 'rules'), note: String((data && data.note) || '') });
        })
        .catch(() => {
          if (!alive) return;
          setRecos([]);
          setRecoMeta(null);
        })
        .then(() => {
          if (alive) setRecoBusy(false);
        });
      return () => {
        alive = false;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [workRows, workRowsReady, genre]);

    // R6: resolve the inbox for this exact manuscript. Same journal, same genre,
    // different length can mean a different address, so this re-runs whenever the
    // selection or the word count changes and always shows the reason.
    useEffect(() => {
      let alive = true;
      if (!selectedId || !(NW.io && NW.io.journals && NW.io.journals.email)) {
        setEmailInfo(null);
        return undefined;
      }
      const chosenGenre = genre || suggestGenreOf(workCount);
      NW.io.journals
        .email(selectedId, { genre: chosenGenre, wordCount: workCount })
        .then((data) => {
          if (!alive) return;
          setEmailInfo((data && data.resolved) || null);
        })
        .catch(() => {
          if (alive) setEmailInfo(null);
        });
      return () => {
        alive = false;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedId, genre, workCount]);

    /**
     * The address this mail will go to: what the host resolved, unless edited.
     *
     * R30: never fall back to `form.email`. That is the writer's own sending
     * address, and falling back to it meant "the journal has no inbox on file"
     * quietly became "post this letter to yourself" — the To field is prefilled
     * with the exact address it will be sent from. An empty field that says
     * 待核对 is honest; a self-addressed submission is a lost submission.
     */
    const suggestedTo = String(
      (emailInfo && emailInfo.email) || (selected && selected.email) || '',
    ).trim();
    // R31 ②: the note has to explain the choice, not just name it. Three states:
    //   variant — a row keyed to this 体裁 matched, and the row says which;
    //   default — the journal publishes one address for everything;
    //   divided — the journal *does* publish per-体裁 inboxes but none matched
    //             this manuscript, so the generic one is a guess and says so.
    const emailNote = emailInfo
      ? [
          emailInfo.bandLabel ? NW.fmtWords(workCount) + ' 字 · ' + emailInfo.bandLabel : '',
          emailInfo.matched === 'variant'
            ? '已匹配体裁'
            : emailInfo.matched === 'default'
              ? '该刊只登记了一个通用邮箱'
              : emailInfo.matched === 'none'
                ? '该刊未登记收稿邮箱'
                : '',
          emailInfo.note || '',
        ]
          .filter(Boolean)
          .join(' · ')
      : '';

    // R10 ⑥: every inbox the journal registers, with the one picked for this
    // manuscript marked. The address itself is shown in full — an editor's inbox
    // is not a secret, and the user has to be able to copy it by hand.
    const variantRows = emailInfo && Array.isArray(emailInfo.variants)
      ? emailInfo.variants
          .filter((row) => row && String(row.email || '').indexOf('@') > 0)
          .map((row, index) => {
            const tags = [];
            if (row.bandLabel) tags.push(String(row.bandLabel));
            const genreTags = ['weixiaoshuo', 'duanpian', 'zhongpian', 'changpian']
              .filter((key) => row.genres && row.genres[key])
              .map((key) => genreLabelOf(key));
            if (genreTags.length > 0) tags.push(genreTags.join('/'));
            if (Number(row.minWords) || Number(row.maxWords)) {
              tags.push(String(Number(row.minWords) || 0) + '–' + String(Number(row.maxWords) || 0) + '字');
            }
            if (row.note) tags.push(String(row.note));
            return h(
              'li',
              { key: 'variant-' + index, className: 'nw-variant-row', 'data-on': row.score > 0 ? '1' : '0' },
              h('span', { className: 'nw-variant-mail' }, String(row.email)),
              tags.length > 0 ? h('span', { className: 'nw-attach-hint' }, tags.join(' · ')) : null,
              row.score > 0 ? h('span', { className: 'nw-variant-pick' }, NW.t('本稿用这个')) : null,
            );
          })
      : [];

    useEffect(() => {
      if (!preparing) return undefined;
      setPrepareTick(0);
      const id = setInterval(() => {
        setPrepareTick((n) => (n >= 5 ? n : n + 1));
      }, 1100);
      return () => clearInterval(id);
    }, [preparing]);

    // -------------------------------------------------------------- prepare --
    // Only the newest preparation may write into the form: a slow model answer
    // for the journal the writer just switched away from must not overwrite the
    // letter, the recipient and the attachments of the new one.
    const prepareRunRef = useRef(0);
    const runPrepare = async () => {
      if (!(NW.io && NW.io.submit && NW.io.submit.prepare)) {
        setPrepareError('当前版本不支持投稿助手');
        return;
      }
      const runId = (prepareRunRef.current += 1);
      const stale = () => prepareRunRef.current !== runId;
      setPreparing(true);
      setPrepareError('');
      try {
        if (workBusy) throw new Error('正在统计字数，请稍候');
        const rows = workRowsReady && workRows ? workRows : await collectWork();
        if (!rows.length) throw new Error('请先选择要投稿的稿件');
        if (!workRowsReady) {
          setWorkRows(rows);
          workKeyRef.current = workKey;
        }
        const preparePayload = {
          journal: selected
            ? { id: selected.id, name: selected.name, email: selected.email || '', requirements: selected.requirements || [] }
            : null,
          genre: genre || suggestGenreOf(workCount),
          work: { title: String(activeNovel.title || '未命名作品'), author: form.penName, chapters: rows },
          profile: {
            penName: form.penName,
            contact: form.contact,
            email: form.email,
            signature: form.signature,
          },
          // R16 ⑥: the host counts the manuscript for the subject line and the
          // preview, so it has to know whether 标点 is included.
          countPunctuation: !(
            p.settings && p.settings.countPunctuation === false
          ),
        };
        // R34: the letter is model-written, so a dead provider used to kill the
        // whole flow with a bare error. Walk the other models instead, and only
        // fall back to the picker when none of them answer.
        let data = null;
        let list = null;
        try {
          list = await NW.ai.models();
        } catch (err) {
          list = null;
        }
        const wantedProvider = (p.settings && p.settings.submitProvider) || undefined;
        const wantedModel = (p.settings && p.settings.submitModel) || undefined;
        const candidates = NW.ai.candidates
          ? NW.ai.candidates(list, { provider: wantedProvider, model: wantedModel })
          : [{ provider: wantedProvider, model: wantedModel, label: String(wantedModel || '默认模型') }];
        const attempts = [];
        for (let index = 0; index < candidates.length; index += 1) {
          const candidate = candidates[index];
          if (index > 0) setPrepareError(NW.t('换用 {0} 重试…', candidate.label));
          try {
            data = await NW.io.submit.prepare(
              Object.assign({}, preparePayload, { provider: candidate.provider, model: candidate.model }),
            );
            if (stale()) return;
            if (index > 0 && typeof p.onToast === 'function') {
              p.onToast(NW.t('原模型没有响应，已改用 {0}', candidate.label), 'warn');
            }
            setPrepareError('');
            break;
          } catch (err) {
            if (err && err.code === 'aborted') throw err;
            attempts.push({ label: candidate.label, message: String((err && err.message) || err || '失败') });
          }
        }
        if (!data) {
          const picked =
            typeof NW.askModel === 'function'
              ? await NW.askModel({ kind: 'submit', label: 'AI 投稿', tried: attempts, models: list, preferred: { provider: wantedProvider, model: wantedModel } })
              : null;
          if (!picked) {
            const detail = attempts.length ? attempts[attempts.length - 1].message : '生成邮件失败';
            const err = new Error(detail);
            err.tried = attempts;
            throw err;
          }
          data = await NW.io.submit.prepare(Object.assign({}, preparePayload, { provider: picked.provider, model: picked.model }));
          if (stale()) return;
          setPrepareError('');
        }
        setPrepared(data || null);
        setSubject(String((data && data.subject) || ''));
        setBody(String((data && data.body) || ''));
        const resolvedTo = String(
          (data && data.journalEmail) || (emailInfo && emailInfo.email) || (selected && selected.email) || '',
        ).trim();
        setToDraft(resolvedTo);
        setAttachRows(
          (data && Array.isArray(data.attachments) ? data.attachments : [])
            .filter((row) => row && row.base64)
            .map((row) => ({
              filename: String(row.filename || '附件'),
              mime: String(row.mime || 'application/octet-stream'),
              base64: String(row.base64),
              source: 'host',
            })),
        );
        if (data && data.genre && !genreTouched) setGenre(String(data.genre));
        const warnings = data && Array.isArray(data.warnings) ? data.warnings : [];
        if (warnings.length && typeof p.onToast === 'function') p.onToast(warnings[0], 'info');
      } catch (err) {
        if (stale()) return;
        setPrepareError(errText(err, '生成邮件失败'));
      } finally {
        if (!stale()) setPreparing(false);
      }
    };

    // The preview belongs to one journal + one manuscript. Changing either has to
    // throw the old letter away, otherwise the prepare effect below sees a stale
    // `prepared` and never re-runs — the author would be reading (and could send)
    // the previous journal's mail. The token forces that re-generation even
    // though `step` stayed at 3.
    const [prepareToken, setPrepareToken] = useState(0);
    const autoPickedRef = useRef(false);
    const discardPrepared = useCallback(() => {
      // Bumped so any preparation still in flight knows its answer is obsolete.
      prepareRunRef.current += 1;
      // The stale run will not clear this itself (its finally only touches state
      // it still owns), so the spinner has to be released here.
      setPreparing(false);
      setPrepared(null);
      setSent(null);
      setSendError('');
      setPrepareError('');
      // A3: 换刊/换书后，旧 mail 的主题、正文、收件人与附件也必须一起作废，
      // 否则下一步仍能把上一封准备好的信发出去。
      setSubject('');
      setBody('');
      setToDraft('');
      setAttachRows([]);
      // A file already being read belongs to the discarded letter: invalidate it
      // and release the "reading" state it would otherwise hold forever.
      attachRunRef.current += 1;
      setAttachBusy('');
      setPrepareToken((n) => n + 1);
    }, []);

    useEffect(() => {
      discardPrepared();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [selectedId, novelId, scope, pickedIds.join(','), discardPrepared]);

    // R28 ②: 一键 AI 投稿 opens the wizard on step 3 with no journal chosen yet.
    // The recommendation effect above is already reading this manuscript with the
    // model, so the top row *is* the model's answer — take it, and let the author
    // change it from the preview. Guarded on `step === 3` so browsing journals on
    // step 2 never gets a choice made behind the writer's back.
    useEffect(() => {
      if (step !== 3) return undefined;
      if (selectedId) return undefined;
      // B13: 只自动挑一次；作者主动选「（未选择）」后不能再被抢回去。
      if (autoPickedRef.current) return undefined;
      if (!recos || recos.length === 0) return undefined;
      const first = recos[0] && recos[0].journal;
      if (!first || !first.id) return undefined;
      autoPickedRef.current = true;
      setSelectedId(String(first.id));
      return undefined;
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [step, recos, selectedId]);

    useEffect(() => {
      if (step !== 3 || sent) return undefined;
      if (prepared || preparing) return undefined;
      // B11: 字数没统计完就生成，会把上一本书的稿件带进来。
      if (workBusy || !workRowsReady) return undefined;
      runPrepare();
      return undefined;
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [step, prepareToken, workBusy, workRowsReady]);

    // ---------------------------------------------------------------- send ---
    const toAddress = String(toDraft || suggestedTo || '').trim();
    // R32 3: say which inbox this is. When the journal publishes four addresses
    // and the app silently picks one, the author has no way to tell whether the
    // pick was "the 中篇 desk" or "the only address we found".
    const matchedVariant =
      emailInfo && emailInfo.matched === 'variant'
        ? (Array.isArray(emailInfo.variants) ? emailInfo.variants : []).filter(
            (row) => row && row.qualified && String(row.email || '') === String(emailInfo.email || ''),
          )[0] || null
        : null;
    const toWhy = (() => {
      if (matchedVariant) {
        const bits = [];
        if (emailInfo.bandLabel) bits.push(String(emailInfo.bandLabel));
        const genres = Object.keys(matchedVariant.genres || {})
          .filter((key) => matchedVariant.genres[key])
          .map((key) => EMAIL_GENRE_LABELS[key] || key);
        if (genres.length) bits.push(genres.join('/'));
        return '匹配收稿邮箱' + (bits.length ? '：' + bits.join(' · ') : '') + '。';
      }
      if (emailInfo && emailInfo.matched === 'default' && Array.isArray(emailInfo.variants) && emailInfo.variants.length) {
        return '当前篇幅没有单独的收稿邮箱，填的是通用邮箱。';
      }
      return '';
    })();

    const doSend = async () => {
      if (!(NW.io && NW.io.submit && NW.io.submit.send)) {
        setSendError('当前版本不支持发送投稿邮件');
        return;
      }
      if (!toAddress) {
        setSendError('缺少收件邮箱：请在期刊详情或上面的「收件人」里填写。');
        return;
      }
      if (!String(subject || '').trim()) {
        setSendError('邮件主题为空，请先补上。');
        return;
      }
      // A3/B12/B15: 没准备好的信、正在读的附件、空正文，一律不许发。
      if (attachBusy) {
        setSendError('附件还在读取，请等它读完再发送。');
        return;
      }
      if (!prepared) {
        setSendError('邮件还没有准备好，请先按期刊要求生成。');
        return;
      }
      if (prepareError) {
        setSendError(prepareError);
        return;
      }
      if (!String(body || '').trim()) {
        setSendError('邮件正文为空，请先补上。');
        return;
      }
      setSending(true);
      setSendError('');
      try {
        const attachments = (attachRows || [])
          .filter((row) => row && row.base64)
          .map((row) => ({
            filename: String(row.filename || '附件'),
            mime: String(row.mime || 'application/octet-stream'),
            base64: String(row.base64),
          }));
        const data = await NW.io.submit.send({
          to: toAddress,
          subject: subject,
          body: body,
          attachments: attachments,
          journalId: selected ? String(selected.id) : '',
          // R41 ③: the log follows the book by id; the title stays a snapshot of
          // what was actually mailed, so a rename cannot rewrite history.
          novelId: novelId ? String(novelId) : '',
          title: String((prepared && prepared.formatted && prepared.formatted.title) || activeNovel.title || ''),
          genre: String((prepared && prepared.genre) || genre || recommendedGenre || ''),
          wordCount: Number((prepared && prepared.wordCount) || workCount) || 0,
        });
        // The host reports "no SMTP account" inside a normal response instead of
        // throwing, so check the shape before celebrating.
        if (data && data.ok === false) {
          const code = String(data.code || '');
          setSendError(String(data.message || '发送失败'));
          if (code === 'smtp-not-configured') setSmtp((prev) => Object.assign({}, prev, { configured: false }));
          return;
        }
        setSent({ record: (data && data.record) || null, at: Date.now(), to: toAddress });
        if (typeof p.onToast === 'function') p.onToast('投稿邮件已发送', 'ok');
        if (typeof p.onSubmissionChanged === 'function') await p.onSubmissionChanged();
        if (NW.io && NW.io.submit && NW.io.submit.record) {
          try {
            const rows = await NW.io.submit.record();
            setRecords(rows && Array.isArray(rows.records) ? rows.records : []);
          } catch (err) {
            setRecords(null);
          }
        }
      } catch (err) {
        setSendError(errText(err, '发送投稿邮件失败'));
      } finally {
        setSending(false);
      }
    };

    // -------------------------------------------------------- journal edit --
    const startManage = () => {
      if (!selected) {
        if (typeof p.onToast === 'function') p.onToast('请先在左侧选择一家期刊', 'info');
        return;
      }
      setEditEmail(String(selected.email || ''));
      setEditEmailRows(variantRowsOf(selected.emails));
      setEditRange(String(selected.wordRange || ''));
      setEditTier(String(selected.tier || 'other'));
      const requirements = Array.isArray(selected.requirements) ? selected.requirements : [];
      setEditRequirements(requirements.join('\n'));
      setManage(true);
    };

    const saveManage = async () => {
      if (!selected) return;
      setManageBusy('正在保存期刊信息…');
      try {
        if (!(NW.io && NW.io.journals && NW.io.journals.save)) throw new Error('当前版本不支持保存期刊');
        const lines = String(editRequirements || '')
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean);
        const entry = Object.assign({}, selected, {
          email: String(editEmail || '').trim(),
          emails: (Array.isArray(editEmailRows) ? editEmailRows : []).map(variantFromRow).filter(Boolean),
          wordRange: String(editRange || '').trim(),
          requirements: lines,
          tier: String(editTier || 'other'),
        });
        await NW.io.journals.save([entry]);
        await loadJournals();
        setManage(false);
        if (typeof p.onToast === 'function') p.onToast('期刊信息已保存', 'ok');
      } catch (err) {
        if (typeof p.onToast === 'function') p.onToast(errText(err, '保存期刊信息失败'), 'error');
      } finally {
        setManageBusy('');
      }
    };

    // -------------------------------------------------------------- render ---
    const steps = [
      { value: 1, label: '① 选小说' },
      { value: 2, label: '② 选期刊' },
      { value: 3, label: '③ 邮件预览' },
    ];

    const canNext =
      step === 1
        ? !!novelId && workRowsReady && !workBusy && workCount > 0
        : step === 2
          ? !!selected
          : true;

    const next = () => {
      if (step === 1 && !novelId) {
        if (typeof p.onToast === 'function') p.onToast('请先选择要投稿的小说', 'info');
        return;
      }
      if (step === 1 && workCount <= 0) {
        if (typeof p.onToast === 'function') p.onToast('所选稿件没有内容', 'info');
        return;
      }
      // B11: 还在统计/统计结果属于上一本书时，不能进入下一步。
      if (step === 1 && (workBusy || !workRowsReady)) {
        if (typeof p.onToast === 'function') p.onToast('正在统计这本书的字数，请稍候', 'info');
        return;
      }
      if (step === 2 && !selected) {
        if (typeof p.onToast === 'function') p.onToast('请先选择一家期刊', 'info');
        return;
      }
      // R12 ③: after the journal is picked the letter is already being built
      // (runPrepare fires on entering step 3), so "下一步" lands straight on the
      // preview instead of asking the author to press 生成 first.
      setStep(Math.min(3, step + 1));
    };

    const back = () => setStep(Math.max(1, step - 1));

    const stepBody = [];

    // ---- step 1 ---- the work is the subject of the sentence, so it comes first.
    if (step === 1) {
      stepBody.push(h('h4', null, '选择要投稿的小说'));

      if (novelList.length === 0) {
      }

      if (novelList.length > 0) {
        const bookButtons = novelList.map((row) =>
          h(
            'button',
            {
              key: String(row.id),
              type: 'button',
              className: 'nw-journal-item',
              'data-active': String(row.id) === String(novelId) ? '1' : '0',
              onClick: () => {
                setNovelId(String(row.id));
                setPickedIds([]);
                setScope('novel');
                setGenreTouched(false);
              },
            },
            h('span', null, String(row.title || '未命名小说')),
            h(
              'span',
              { className: 'nw-dim nw-nowrap' },
              NW.fmtWords(Number(bookWords[String(row.id)]) || 0) + ' 字',
            ),
          ),
        );
        const detail = h(
          'div',
          { className: 'nw-journal-detail' },
          h('h4', null, String(activeNovel.title || '未命名小说')),
          h(
            'dl',
            null,
            h('dt', null, '章节'),
            h('dd', null, chapters.length + ' 章'),
            h('dt', null, '字数'),
            h('dd', null, workBusy ? '统计中…' : workCount + ' 字'),
            h('dt', null, '付印稿'),
            h(
              'dd',
              null,
              workBusy
                ? '统计中…'
                : (() => {
                    const finals = (workRows || []).filter((row) => row.final).length;
                    if (!finals) return '未设置（按当前正文投稿）';
                    return scope === 'chapter' ? '本章使用付印稿' : finals + ' 章使用付印稿';
                  })(),
            ),
            h('dt', null, NW.t('体裁')),
            h('dd', null, genreLabelOf(genre || recommendedGenre)),
          ),
          activeNovel.description ? h('p', { className: 'nw-hint-block' }, String(activeNovel.description)) : null,
        );
        stepBody.push(
          h('div', { className: 'nw-submit-grid' }, h('div', { className: 'nw-journal-list' }, bookButtons), detail),
        );
      }

      stepBody.push(
        NW.ui.field({
          label: '投稿范围',
          children: segControl({
            ariaLabel: '投稿范围',
            value: scope,
            onChange: (value) => setScope(String(value)),
            options: [
              { value: 'novel', label: '全书（全部章节）' },
              { value: 'chapter', label: currentChapter ? '当前章' : '当前章（无）' },
              { value: 'custom', label: '指定章节' },
            ],
          }),
        }),
      );

      if (scope === 'custom') {
        const chapterBoxes = chapters.map((row) =>
          h(
            'label',
            { key: String(row.id), className: 'nw-journal-item' },
            h('span', null, String(row.title || '未命名章节')),
            h('input', {
              type: 'checkbox',
              checked: pickedIds.indexOf(String(row.id)) >= 0,
              onChange: () => {
                const id = String(row.id);
                setPickedIds((prev) =>
                  prev.indexOf(id) >= 0 ? prev.filter((item) => item !== id) : prev.concat([id]),
                );
              },
              style: { width: '16px', height: '16px' },
            }),
          ),
        );
        stepBody.push(
          h(
            'div',
            { className: 'nw-journal-list', style: { marginTop: '8px' } },
            chapters.length === 0 ? h('div', { className: 'nw-dim' }, '这本书还没有章节') : chapterBoxes,
          ),
        );
      }

      const genreButtons = GENRE_OPTIONS.map((entry) =>
        NW.ui.btn({
          key: entry.value,
          kind: (genre || recommendedGenre) === entry.value ? 'primary' : 'default',
          onClick: () => {
            setGenre(entry.value);
            setGenreTouched(true);
          },
          children:
            entry.label +
            ((genre || recommendedGenre) === entry.value && entry.value === recommendedGenre ? ' ✦' : ''),
        }),
      );
      stepBody.push(
        NW.ui.field({
          label: NW.t('体裁'),
          children: h('div', { className: 'nw-genre-seg nw-seg' }, genreButtons),
        }),
      );
    }

    // ---- step 2 ---- the journal, ranked for this manuscript first.
    if (step === 2) {
      if (recos && recos.length > 0) {
        const recoButtons = recos.map((row) => {
          const entry = (row && row.journal) || {};
          const reasons = Array.isArray(row && row.reasons) ? row.reasons : [];
          const match = row && row.match && typeof row.match === 'object' ? row.match : null;
          // R26: only the first two reasons used to be shown, which hid every
          // discriminating signal behind the generic "有公开投稿邮箱（待核对）"
          // tail. Drop that note (it is true for almost every journal) and show
          // up to three reasons, so the ordering explains itself.
          const shown = reasons.filter((text) => String(text).indexOf('邮箱') < 0).slice(0, 3);
          const why = (shown.length ? shown : reasons).join('·');
          const badge = match && match.quality ? h('span', { className: 'nw-reco-fit' }, match.quality) : null;
          return h(
            'button',
            {
              key: String(entry.id),
              type: 'button',
              className: 'nw-reco-item',
              title: reasons.join('；'),
              onClick: () => {
                setSelectedId(String(entry.id));
                setManage(false);
              },
            },
            h(
              'span',
              { className: 'nw-reco-line' },
              h('span', { className: 'nw-reco-name' }, String(entry.name || '')),
              badge,
            ),
            h('span', { className: 'nw-reco-why' }, why),
          );
        });
        // Say who ranked these: a model that read the manuscript, or the rule
        // ranker because the model was unavailable. Never let the card imply a
        // judgement that did not happen.
        const byModel = !!(recoMeta && recoMeta.by === 'model');
        const headText = byModel
          ? NW.t('大模型读过开头，按契合度与水准推荐')
          : NW.t('为你推荐（按字数、体裁与题材匹配）');
        const noteText = String((recoMeta && recoMeta.note) || '');
        stepBody.push(
          h(
            'div',
            { className: 'nw-reco' },
            h(
              'div',
              { className: 'nw-reco-head' },
              NW.icon('sparkle', { size: 14 }),
              h('span', null, headText),
              recoBusy ? NW.ui.spinner() : null,
            ),
            noteText ? h('div', { className: 'nw-reco-note' }, noteText) : null,
            h('div', { className: 'nw-reco-list' }, recoButtons),
          ),
        );
      }

      let detailBody = null;
      if (manage && selected) {
        detailBody = h(
          'div',
          null,
          h('h4', null, '编辑期刊信息'),
          // R16 ⑩: 期刊水平等级 — the badge the author weighs first.
          NW.ui.field({
            label: NW.t('期刊等级'),
            children: NW.ui.select({
              value: editTier,
              ariaLabel: NW.t('期刊等级'),
              options: [
                { value: 'national', label: '国家级' },
                { value: 'provincial', label: '省级' },
                { value: 'municipal', label: '市级' },
                { value: 'other', label: '其他' },
              ],
              onChange: (v) => setEditTier(v),
            }),
          }),
          NW.ui.field({
            label: '默认收稿邮箱',
            children: NW.ui.input({
              value: editEmail,
              placeholder: '编辑部收稿邮箱',
              onChange: (v) => setEditEmail(v),
            }),
          }),
          emailRowEditor(editEmailRows, {
            setRow: (index, patch) =>
              setEditEmailRows((prev) => prev.map((row, i) => (i === index ? Object.assign({}, row, patch) : row))),
            addRow: () => setEditEmailRows((prev) => prev.concat([{ email: '', genres: [], range: '', note: '' }])),
            removeRow: (index) => setEditEmailRows((prev) => prev.filter((row, i) => i !== index)),
            toggleGenre: (current, value) =>
              current.indexOf(value) >= 0 ? current.filter((item) => item !== value) : current.concat([value]),
          }),
          NW.ui.field({
            label: '字数区间',
            children: NW.ui.input({
              value: editRange,
              placeholder: '例如 3000–20000 字',
              onChange: (v) => setEditRange(v),
            }),
          }),
          NW.ui.field({
            label: '投稿要求（每行一条）',
            children: NW.ui.textarea({
              rows: 5,
              value: editRequirements,
              onChange: (v) => setEditRequirements(v),
              ariaLabel: '投稿要求',
            }),
          }),
          h(
            'div',
            { className: 'nw-inline', style: { gap: '6px', flexWrap: 'wrap' } },
            NW.ui.btn({ kind: 'primary', onClick: saveManage, disabled: !!manageBusy, children: NW.t('保存') }),
            NW.ui.btn({ onClick: () => setManage(false), disabled: !!manageBusy, children: '取消' }),
          ),
          manageBusy ? h('div', { className: 'nw-inline', style: { marginTop: '8px' } }, NW.ui.spinner(manageBusy)) : null,
        );
      } else if (selected) {
        const requirementRows = (Array.isArray(selected.requirements) ? selected.requirements : []).map((line, index) =>
          h('li', { key: String(index) }, String(line)),
        );
        detailBody = h(
          'div',
          null,
          h('h4', null, String(selected.name || '')),
          h(
            'dl',
            null,
            // R16 ⑩: the tier sits first — it is the fastest read on "how hard
            // is this to get into".
            h('dt', null, NW.t('期刊等级')),
            h('dd', null, tierBadge(selected.tier)),
            h('dt', null, NW.t('体裁')),
            h('dd', null, genreCodesOf(selected).map((code) => genreLabelOf(code)).join(' / ') || '不限'),
            h('dt', null, '字数范围'),
            h('dd', null, String(selected.wordRange || '未注明')),
            h('dt', null, '本稿收稿邮箱'),
            h(
              'dd',
              null,
              suggestedTo ? suggestedTo : badge('待核对', 'warn'),
              emailNote ? h('span', { className: 'nw-attach-hint' }, emailNote) : null,
            ),
            // R10 ⑥: a journal that divides by 体裁/篇幅 has several inboxes, and
            // hiding the ones that do not match this manuscript is exactly what
            // makes the list look like "only one address exists". Show every
            // registered inbox with the matching one marked.
            variantRows.length > 0
              ? h('dt', null, NW.t('该刊登记的收稿邮箱') + '（' + String(variantRows.length) + '）')
              : null,
            variantRows.length > 0 ? h('dd', null, h('ul', { className: 'nw-variant-list' }, variantRows)) : null,
            selected.website ? h('dt', null, '官网') : null,
            selected.website
              ? h(
                  'dd',
                  null,
                  h(
                    'a',
                    { className: 'nw-link', href: String(selected.website), target: '_blank', rel: 'noreferrer noopener' },
                    String(selected.website),
                  ),
                )
              : null,
          ),
          requirementRows.length > 0
            ? h('ul', null, requirementRows)
            : h('p', { className: 'nw-hint-block' }, '该刊还没有记录投稿要求。'),
          selected.note ? h('p', { className: 'nw-hint-block' }, String(selected.note)) : null,
          h(
            'div',
            { className: 'nw-row' },
            h('span', null, '本稿'),
            h(
              'span',
              { className: 'nw-dim' },
              (activeNovel.title || '未命名') + ' · ' + workCount + ' 字 · ' + genreLabelOf(genre || recommendedGenre),
            ),
          ),
        );
      } else {
        detailBody = null;
      }

      const journalButtons = filtered.map((entry) =>
        h(
          'button',
          {
            key: String(entry.id),
            type: 'button',
            className: 'nw-journal-item',
            'data-active': String(entry.id) === String(selectedId) ? '1' : '0',
            onClick: () => {
              setSelectedId(String(entry.id));
              setManage(false);
            },
          },
          h('span', { className: 'nw-journal-name' }, String(entry.name || '未命名期刊')),
          // R16 ⑩: the tier is the first thing an author weighs a journal by.
          h('span', { className: 'nw-journal-tags' }, tierBadge(entry.tier)),
          String(entry.email || '').trim() ? null : badge('待核对', 'warn'),
        ),
      );

      const searchRow = h(
        'div',
        { style: { display: 'flex', gap: '6px', marginBottom: '8px' } },
        NW.ui.input({
          value: query,
          placeholder: '搜索期刊名或别名',
          onChange: (v) => setQuery(v),
          ariaLabel: '搜索期刊',
        }),
        NW.ui.btn({ onClick: startManage, disabled: !selected, children: '管理' }),
      );

      const journalListBox =
        journals == null
          ? h('div', { className: 'nw-inline' }, NW.ui.spinner('读取期刊清单…'))
          : h(
              'div',
              { className: 'nw-journal-list' },
              filtered.length === 0 ? h('div', { className: 'nw-dim' }, '没有匹配的期刊') : journalButtons,
            );

      stepBody.push(
        h(
          'div',
          { className: 'nw-submit-grid' },
          h('div', null, searchRow, journalsError ? h('div', { className: 'nw-lock-error', role: 'alert' }, journalsError) : null, journalListBox),
          h('div', { className: 'nw-journal-detail' }, detailBody),
        ),
      );
    }

    // ---- step 3 ---- the whole mail, fully editable. This is the last screen
    // before sending, so nothing hides behind another confirmation: what you
    // read here is exactly what goes out.
    if (step >= 3) {
      if (sent) {
        const historyRows = (records || []).slice(0, 8).map((row) =>
          h(
            'div',
            { key: String(row.id || row.at), className: 'nw-row' },
            h('span', { className: 'nw-nowrap' }, String(row.journalName || '未注明期刊')),
            h('span', { className: 'nw-dim' }, NW.fmtDate(row.at) + ' · ' + String(row.status || '')),
          ),
        );
        stepBody.push(h('h4', null, '投稿邮件已发送'));
        stepBody.push(
          h('p', { className: 'nw-hint-block' }, '收件人：' + String(sent.to || '') + '　·　发送时间：' + NW.fmtDate(sent.at)),
        );
        if (historyRows.length > 0) {
          stepBody.push(h('div', { className: 'nw-version-list' }, historyRows));
        }
        if (sendError) stepBody.push(h('div', { className: 'nw-lock-error', role: 'alert' }, sendError));
      } else if (preparing || (!prepared && !prepareError)) {
        // R32 ①: nothing of the letter is shown until the letter exists. A
        // preview that grows in field by field reads as "it broke".
        const stages = ['读取稿件与章节', '分析期刊偏好与征稿要求', '按体裁匹配收稿邮箱', '撰写投稿邮件', '排版并生成附件'];
        const reached = Math.min(stages.length, prepareTick);
        stepBody.push(
          h(
            'div',
            { className: 'nw-prep', role: 'status', 'aria-live': 'polite' },
            h(
              'div',
              { className: 'nw-prep-head' },
              h('span', { className: 'nw-prep-orb', 'aria-hidden': 'true' }),
              h(
                'span',
                { className: 'nw-prep-title' },
                selected ? '正在为《' + String(selected.name || '') + '》准备投稿邮件' : '正在准备投稿邮件',
              ),
            ),
            h(
              'ol',
              { className: 'nw-prep-steps' },
              stages.map((label, index) =>
                h(
                  'li',
                  {
                    key: 'stage-' + String(index),
                    className: 'nw-prep-step',
                    'data-on': index < reached ? '1' : '0',
                    'data-now': index === reached && preparing ? '1' : '0',
                  },
                  h('span', { className: 'nw-prep-dot', 'aria-hidden': 'true' }),
                  h('span', null, label),
                ),
              ),
            ),
            h('div', { className: 'nw-prep-bar', 'aria-hidden': 'true' }, h('i', null)),
          ),
        );
      } else if (prepareError) {
        // R32 1: a failed prepare must not fall through to an empty preview.
        stepBody.push(
          h(
            'div',
            { className: 'nw-lock-error', role: 'alert' },
            prepareError,
            // A3: 重新生成失败时，之前那条发送错误也不能被这次失败盖掉。
            sendError ? h('div', { style: { marginTop: '8px' } }, sendError) : null,
            h(
              'div',
              { className: 'nw-inline', style: { marginTop: '8px' } },
              NW.ui.btn({ onClick: runPrepare, disabled: preparing, children: '重试' }),
            ),
          ),
        );
      } else {
        if (!smtp.loading && !smtp.configured) {
          stepBody.push(
            h(
              'div',
              { className: 'nw-lock-error', role: 'alert' },
              h('div', null, '还没有配置投稿邮箱，暂时不能直接发送。'),
              h(
                'div',
                { className: 'nw-inline', style: { marginTop: '8px' } },
                NW.ui.btn({
                  kind: 'primary',
                  onClick: () => openSibling(p, 'settings', { section: 'submit' }),
                  children: '去配置邮箱',
                }),
              ),
            ),
          );
        }
        // 期刊 + 收件人 — both editable: the automation is a suggestion and the
        // author is the one signing the letter.
        const journalOptions = [{ value: '', label: '（未选择）' }].concat(
          list.map((entry) => ({ value: String(entry.id), label: String(entry.name || '未命名期刊') })),
        );
        const toBox = h(
          'div',
          { style: { display: 'flex', gap: '6px' } },
          NW.ui.input({
            value: toDraft,
            placeholder: '编辑部收稿邮箱',
            ariaLabel: '收件人',
            onChange: (v) => setToDraft(v),
          }),
          suggestedTo && suggestedTo !== String(toDraft || '').trim()
            ? NW.ui.btn({ onClick: () => setToDraft(suggestedTo), children: '用推荐' })
            : null,
        );
        stepBody.push(
          h(
            'div',
            { className: 'nw-grid2' },
            NW.ui.field({
              label: '投稿期刊',
              children: NW.ui.select({
                value: String(selectedId || ''),
                ariaLabel: '投稿期刊',
                options: journalOptions,
                onChange: (v) => {
                  setSelectedId(String(v || ''));
                  setManage(false);
                },
              }),
            }),
            NW.ui.field({
              label: '收件人',
              hint: [toWhy, emailNote].filter(Boolean).join(' '),
              children: toBox,
            }),
          ),
        );

        const bodyHint =
          '共 ' +
          body.length +
          ' 字符' +
          (prepared && prepared.pasteInBody ? ' · 正文含稿件全文' : ' · 正文只含投稿信');

        stepBody.push(
          NW.ui.field({
            label: NW.t('邮件主题'),
            // R6 ⑤: if the journal spells out a subject format, surface that line
            // right under the subject box so it can be checked at a glance.
            hint: subjectRuleOf(prepared),
            children: NW.ui.input({ value: subject, onChange: (v) => setSubject(v), ariaLabel: '邮件主题' }),
          }),
        );
        stepBody.push(
          NW.ui.field({
            label: NW.t('邮件正文'),
            hint: bodyHint,
            children: NW.ui.textarea({ rows: 18, value: body, onChange: (v) => setBody(v), ariaLabel: '邮件正文' }),
          }),
        );
        stepBody.push(
          h(
            'div',
            { className: 'nw-inline', style: { gap: '6px', flexWrap: 'wrap' } },
            NW.ui.btn({ onClick: () => setFullBody(true), children: '全文查看' }),
            NW.ui.btn({ onClick: runPrepare, disabled: preparing, children: '按期刊要求重新生成' }),
            NW.ui.btn({ onClick: () => setBody(applySignature(body, form.signature)), children: '补上署名' }),
          ),
        );

        // 附件 — count, filename and bytes are all editable here.
        const attachBoxes = (attachRows || []).map((row, index) =>
          h(
            'div',
            { key: 'attach-' + String(index), style: { display: 'flex', gap: '6px', alignItems: 'center' } },
            NW.ui.input({
              value: row.filename,
              ariaLabel: '附件名',
              onChange: (v) =>
                setAttachRows((prev) =>
                  prev.map((item, i) => (i === index ? Object.assign({}, item, { filename: v }) : item)),
                ),
            }),
            h('button', {
              type: 'button',
              className: 'nw-attach-open',
              disabled: !!attachmentBusy,
              onClick: () => openAttachment(row),
              children: attachmentBusy === row.filename ? '读取…' : '预览',
            }),
            h('button', {
              type: 'button',
              className: 'nw-attach-open',
              onClick: () => downloadAttachment(row),
              children: '下载',
            }),
            h('button', {
              type: 'button',
              className: 'nw-attach-open',
              onClick: () => setAttachRows((prev) => prev.filter((item, i) => i !== index)),
              children: '移除',
            }),
          ),
        );
        const attachEmpty =
          prepared && Array.isArray(prepared.attachFormats) && prepared.attachFormats.length === 0
            ? '该刊不要求附件，全文已粘贴在正文'
            : '暂无附件';
        const attachRule = prepared && prepared.attachmentCount
          ? '该刊要求 ' +
            prepared.attachmentCount +
            ' 个附件' +
            (prepared.attachmentNaming && prepared.attachmentNaming.sentence
              ? '，命名：' + prepared.attachmentNaming.sentence
              : '')
          : '';
        stepBody.push(
          h(
            'div',
            { className: 'nw-field' },
            h('label', null, '附件'),
            attachBoxes.length > 0
              ? h('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px' } }, attachBoxes)
              : h('div', { className: 'nw-dim' }, attachEmpty),
            h(
              'div',
              { className: 'nw-inline', style: { gap: '6px', marginTop: '8px', flexWrap: 'wrap' } },
              NW.ui.btn({ onClick: addAttachmentFiles, disabled: !!attachBusy, children: attachBusy || '添加本地文件…' }),
              attachBoxes.length ? NW.ui.btn({ onClick: () => setAttachRows([]), children: '清空附件' }) : null,
            ),
            attachRule ? h('span', { className: 'nw-hint' }, attachRule) : null,
          ),
        );

        // R7 ③: show the rule that shaped this mail — attachments and body shape
        // are derived from 征稿要求, so say which rule was applied.
        if (prepared && Array.isArray(prepared.ruleNotes) && prepared.ruleNotes.length) {
          stepBody.push(
            h(
              'div',
              { className: 'nw-row' },
              h('span', null, '照刊要求'),
              h('span', { className: 'nw-attach-hint' }, prepared.ruleNotes.join('；')),
            ),
          );
        }

        // 署名信息 — part of the mail, so editable on the same screen.
        stepBody.push(
          h(
            'div',
            { className: 'nw-grid2', style: { marginTop: '12px' } },
            NW.ui.field({
              label: '笔名',
              children: NW.ui.input({
                value: form.penName,
                placeholder: '署名用的作者名',
                onChange: (v) => setForm((prev) => Object.assign({}, prev, { penName: v })),
              }),
            }),
            NW.ui.field({
              label: '回信邮箱',
              children: NW.ui.input({
                value: form.email,
                placeholder: '编辑回复用',
                onChange: (v) => setForm((prev) => Object.assign({}, prev, { email: v })),
              }),
            }),
          ),
        );
        stepBody.push(
          h(
            'div',
            { className: 'nw-grid2' },
            NW.ui.field({
              label: '联系方式',
              children: NW.ui.input({
                value: form.contact,
                placeholder: '手机 / 微信',
                onChange: (v) => setForm((prev) => Object.assign({}, prev, { contact: v })),
              }),
            }),
            NW.ui.field({
              label: '文末署名',
              children: NW.ui.input({
                value: form.signature,
                placeholder: '稿件末尾的署名行',
                onChange: (v) => setForm((prev) => Object.assign({}, prev, { signature: v })),
              }),
            }),
          ),
        );
        stepBody.push(
          h(
            'div',
            { className: 'nw-row' },
            h('span', null, '字数'),
            h(
              'span',
              { className: 'nw-dim' },
              (prepared && prepared.wordCount ? prepared.wordCount : workCount) + ' 字',
            ),
          ),
        );
        stepBody.push(
          h(
            'div',
            { className: 'nw-row' },
            h('span', null, NW.t('体裁')),
            h('span', { className: 'nw-dim' }, genreLabelOf((prepared && prepared.genre) || genre || recommendedGenre)),
          ),
        );

        if (prepared && Array.isArray(prepared.changes) && prepared.changes.length) {
          const changeRows = prepared.changes.map((change, index) =>
            h(
              'li',
              { key: String(index) },
              h('span', null, String(changeKindLabel(change && change.kind))),
              change && change.before ? h('del', null, String(change.before)) : null,
              change && change.after ? h('ins', null, String(change.after)) : null,
            ),
          );
          stepBody.push(
            h(
              'div',
              { style: { marginTop: '10px' } },
              h('div', { className: 'nw-dim' }, '按期刊要求做的调整'),
              h('ul', { className: 'nw-submit-changes' }, changeRows),
            ),
          );
        }

        if (sendError) stepBody.push(h('div', { className: 'nw-lock-error', role: 'alert' }, sendError));
        if (selected && selected.paperOnly) {
          stepBody.push(
            h(
              'div',
              { className: 'nw-lock-error', role: 'alert' },
              '这家期刊以纸质邮寄为主，直接发邮件可能不被受理。',
            ),
          );
        }
        if (smtp.configured && smtp.user) {
          stepBody.push(h('p', { className: 'nw-hint-block' }, '将从 ' + smtp.user + ' 发出。'));
        }

      }
    }

    // Reader views (attachment text, whole letter) replace the step body rather
    // than stacking another modal on top: a second ModalShell would also own the
    // window-level Escape handler, so one Esc would close both layers at once.
    let reader = null;

    if (attachmentPreview) {
      const previewMeta =
        attachmentPreview.chars +
        ' 字' +
        (attachmentPreview.chapters > 1 ? ' ・ ' + attachmentPreview.chapters + ' 章' : '') +
        (attachmentPreview.truncated ? ' ・ 仅显示前 12 万字' : '');
      reader = h(
        'div',
        null,
        h(
          'div',
          { className: 'nw-row', style: { marginBottom: '8px' } },
          h('span', null, '附件预览 · ' + attachmentPreview.filename),
          NW.ui.btn({ onClick: () => setAttachmentPreview(null), children: '返回' }),
        ),
        h('div', { className: 'nw-dim', style: { marginBottom: '8px' } }, previewMeta),
        h('pre', { className: 'nw-attach-text' }, attachmentPreview.text || '（该附件没有可显示的文本内容）'),
      );
    } else if (fullBody) {
      reader = h(
        'div',
        null,
        h(
          'div',
          { className: 'nw-row', style: { marginBottom: '8px' } },
          h('span', null, '邮件全文'),
          NW.ui.btn({ onClick: () => setFullBody(false), children: '返回' }),
        ),
        h('div', { className: 'nw-dim', style: { marginBottom: '8px' } }, body.length + ' 字符 · 完整内容，未截断'),
        h('pre', { className: 'nw-attach-text' }, body || '（正文为空）'),
      );
    }

    const footer = [];
    if (sent) {
      footer.push(
        NW.ui.btn({
          kind: 'primary',
          onClick: () => {
            if (typeof p.onSubmitSent === 'function') p.onSubmitSent();
            else if (typeof p.onClose === 'function') p.onClose();
          },
          children: NW.t('完成'),
        }),
      );
    } else if (preparing || (step >= 3 && (!prepared || prepareError))) {
      // R32 ① / A3: step 3 shows the progress or the prepare error, so 确认投稿
      // must not appear here at all — there is no letter to send.
      footer.push(closeBtn(p));
      if (!preparing && prepareError && step > 1) {
        footer.push(NW.ui.btn({ onClick: back, disabled: sending, children: '上一步' }));
      }
    } else {
      footer.push(closeBtn(p));
      if (step > 1) footer.push(NW.ui.btn({ onClick: back, disabled: sending, children: '上一步' }));
      if (step < 3) {
        footer.push(NW.ui.btn({ kind: 'primary', onClick: next, disabled: !canNext, children: '下一步' }));
      } else {
        footer.push(
          NW.ui.btn({
            kind: 'primary',
            onClick: doSend,
            disabled:
              sending ||
              preparing ||
              !!attachBusy ||
              !prepared ||
              !!prepareError ||
              !String(body || '').trim() ||
              !smtp.configured ||
              !toAddress,
            children: sending ? '发送中…' : '确认投稿',
          }),
        );
      }
    }

    return modal(
      '投稿助手',
      h(
        'div',
        null,
        reader
          ? reader
          : h(
              'div',
              null,
              segControl({
                ariaLabel: '投稿步骤',
                value: step,
                onChange: (value) => {
                  const target = Number(value) || 1;
                  if (target < step) setStep(target);
                },
                options: steps,
              }),
              h('div', { style: { marginTop: '12px' } }, stepBody),
            ),
      ),
      h('div', { style: { display: 'flex', gap: '8px' } }, reader ? [closeBtn(p)] : footer),
      '820px',
      p.onClose,
    );
  };

  /** Append the signature line once, so「补上署名」cannot double it. */
  function applySignature(body, signature) {
    const text = String(body == null ? '' : body);
    const line = String(signature == null ? '' : signature).trim();
    if (!line) return text;
    if (text.indexOf(line) >= 0) return text;
    return text.replace(/\s+$/, '') + '\n\n' + line;
  }

  /** Read a picked File into bare base64 (no `data:` prefix), for `submit.send`. */
  function fileToBase64(file) {
    return new Promise((resolve) => {
      if (!file) {
        resolve('');
        return;
      }
      try {
        const reader = new FileReader();
        reader.onerror = () => resolve('');
        reader.onload = () => {
          const result = String(reader.result || '');
          const at = result.indexOf(',');
          resolve(at >= 0 ? result.slice(at + 1) : '');
        };
        reader.readAsDataURL(file);
      } catch (err) {
        resolve('');
      }
    });
  }

  /** Journal entries store genres as a boolean map; the UI shows the codes. */
  function genreCodesOf(entry) {
    const map = (entry && entry.genres) || {};
    const codes = ['weixiaoshuo', 'duanpian', 'zhongpian', 'changpian'];
    return codes.filter((code) => map[code] === true);
  }

  /** Plain-language label for one `submit.prepare` change entry. */
  function changeKindLabel(kind) {
    const code = String(kind || '');
    if (code === 'chapter-title') return '章节标题';
    if (code === 'indent') return '首行缩进';
    if (code === 'punct') return '标点';
    if (code === 'blank') return '空行';
    return '格式';
  }

  // ============================================================ Versions ====
  // ============================================================ 全书搜索 ====
  /**
   * R212: 全书搜索只要三件事——哪几章命中、命中处前后长什么样、把命中全换掉
   * 之后这一章会变成什么。三件都是纯函数，对话框只负责渲染与落库，所以它们
   * 能被 verify-book-search.mjs 直接抠出来跑。
   */
  const BOOK_HITS_PER_CHAPTER = 40;
  const BOOK_SNIPPET_PAD = 24;

  function bookHitsOf(rows, query) {
    const needle = String(query == null ? '' : query).toLowerCase();
    const out = [];
    if (!needle) return out;
    (Array.isArray(rows) ? rows : []).forEach((row) => {
      if (!row || row.id == null) return;
      const text = typeof row.text === 'string' ? row.text : '';
      if (!text) return;
      const hay = text.toLowerCase();
      const hits = [];
      let from = 0;
      while (hits.length < BOOK_HITS_PER_CHAPTER) {
        const at = hay.indexOf(needle, from);
        if (at < 0) break;
        hits.push({ start: at, end: at + needle.length });
        from = at + needle.length;
      }
      if (!hits.length) return;
      out.push({ id: row.id, title: String(row.title || ''), text: text, hits: hits, count: hits.length });
    });
    return out;
  }

  /** The words around one hit, flattened to a single line for the result row. */
  function snippetOf(text, start, end, pad) {
    const src = typeof text === 'string' ? text : '';
    const p = Math.max(0, Math.round(Number(pad == null ? BOOK_SNIPPET_PAD : pad)) || 0);
    const s = Math.max(0, Math.min(src.length, Math.round(Number(start) || 0)));
    const e = Math.max(s, Math.min(src.length, Math.round(Number(end) || 0)));
    const flat = (chunk) => String(chunk).replace(/\s+/g, ' ');
    return {
      before: (s > p ? '…' : '') + flat(src.slice(Math.max(0, s - p), s)),
      hit: flat(src.slice(s, e)),
      after: flat(src.slice(e, Math.min(src.length, e + p))) + (e + p < src.length ? '…' : ''),
    };
  }

  /** Apply one chapter's hits in a single pass (offsets stay consistent). */
  function applyHits(text, hits, replacement) {
    const src = typeof text === 'string' ? text : '';
    const rep = typeof replacement === 'string' ? replacement : '';
    const list = (Array.isArray(hits) ? hits : [])
      .filter((hit) => hit && Number(hit.start) >= 0 && Number(hit.end) >= Number(hit.start) && Number(hit.end) <= src.length)
      .map((hit) => ({ start: Number(hit.start), end: Number(hit.end) }))
      .sort((a, b) => a.start - b.start);
    let out = '';
    let pos = 0;
    let count = 0;
    list.forEach((hit) => {
      if (hit.start < pos) return;
      out += src.slice(pos, hit.start) + rep;
      pos = hit.end;
      count += 1;
    });
    out += src.slice(pos);
    return { text: out, count: count };
  }

  /**
   * Same shape as `shiftMarksForEdit` wants: common head, common tail, and the
   * two middle lengths. It lives here (not in the editor) because the dialog
   * rewrites chapters the editor never loaded.
   */
  function commonDiff(before, after) {
    const a = typeof before === 'string' ? before : '';
    const b = typeof after === 'string' ? after : '';
    const max = Math.min(a.length, b.length);
    let head = 0;
    while (head < max && a.charCodeAt(head) === b.charCodeAt(head)) head += 1;
    const tailMax = max - head;
    let tail = 0;
    while (tail < tailMax && a.charCodeAt(a.length - 1 - tail) === b.charCodeAt(b.length - 1 - tail)) {
      tail += 1;
    }
    return { head: head, tail: tail, oldMid: a.length - head - tail, newMid: b.length - head - tail };
  }

  NW.bookSearchUtils = {
    bookHitsOf: bookHitsOf,
    snippetOf: snippetOf,
    applyHits: applyHits,
    commonDiff: commonDiff,
  };

  /**
   * R212 ⑤: 全书搜索。
   *
   * 写作页里的 Ctrl+F 只能看眼前这一章，所以要找「那句台词在哪一章」只能
   * 一章章翻。这里把整本书的正文读进来（当前这一章用纸面上的实时文本，其余
   * 走库里 hydrate 过的内容），结果是按章分组的命中列表，点一下跳到那一处。
   *
   * 替换是**真的写库**，所以每一步都留后路：先存一份版本快照，再写正文，
   * 再按同一份 diff 平移这一章的标注与已接收的建议——和在写作页里改字走的是
   * 同一套动作，区别只是不需要先把那章打开。整件事分两次点击确认。
   */
  NW.dialogs.BookSearch = function BookSearch(props) {
    const p = props || {};
    const novel = p.novel || null;
    const novelId = novel && novel.id != null ? novel.id : null;
    const activeId = p.chapter && p.chapter.id != null ? p.chapter.id : null;
    const [query, setQuery] = useState(String((p.dialog && p.dialog.query) || ''));
    const [replace, setReplace] = useState('');
    const [rows, setRows] = useState(null);
    const [result, setResult] = useState(null);
    const [busy, setBusy] = useState('');
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [confirming, setConfirming] = useState(false);

    const rowsOfBook = (chapters, liveId, liveText) =>
      (Array.isArray(chapters) ? chapters : [])
        .filter((row) => row && row.id != null)
        .map((row) => ({
          id: row.id,
          title: String(row.title || ''),
          locked: row.locked === true,
          text: liveId != null && String(row.id) === String(liveId) ? liveText : String(row.content || ''),
        }));

    const load = () => {
      if (novelId == null) return Promise.resolve([]);
      return NW.db.listChapters(novelId).then((chapters) => rowsOfBook(chapters, activeId, textOf(p)));
    };

    useEffect(() => {
      let alive = true;
      setRows(null);
      load()
        .then((list) => {
          if (!alive) return;
          setRows(list);
          setResult(list.some((row) => row.text) ? null : []);
        })
        .catch((err) => {
          if (alive) setError(errText(err, '读取全书失败'));
        });
      return () => {
        alive = false;
      };
    }, [novelId]);

    const runSearch = () => {
      if (!rows) return;
      setNotice('');
      setConfirming(false);
      setResult(bookHitsOf(rows, query));
    };

    const totalHits = result ? result.reduce((sum, row) => sum + row.count, 0) : 0;

    const replaceAllHits = async () => {
      if (!result || !result.length) return;
      if (!confirming) {
        setConfirming(true);
        return;
      }
      setConfirming(false);
      setBusy('正在替换…');
      setError('');
      setNotice('');
      let chaptersTouched = 0;
      let totalReplaced = 0;
      try {
        for (let i = 0; i < result.length; i += 1) {
          const row = result[i];
          const next = applyHits(row.text, row.hits, replace);
          if (!next.count) continue;
          if (typeof p.onProgress === 'function') {
            p.onProgress('正在替换 ' + (i + 1) + ' / ' + result.length + ' 章', i, result.length);
          }
          // 快照是尽力而为的：没有快照也不该拦住这次替换。
          try {
            await NW.db.saveVersion(row.id, row.text);
          } catch (err) {
            /* versions are best effort */
          }
          await NW.db.saveChapterContent(row.id, next.text);
          const diff = commonDiff(row.text, next.text);
          if (typeof NW.db.shiftMarksForEdit === 'function') {
            try {
              await NW.db.shiftMarksForEdit(row.id, diff);
            } catch (err) {
              /* 标注是附加物，不该让替换失败 */
            }
          }
          if (typeof NW.db.shiftRevisionsForEdit === 'function') {
            try {
              await NW.db.shiftRevisionsForEdit(row.id, diff);
            } catch (err) {
              /* 同上 */
            }
          }
          if (typeof p.onChapterRewritten === 'function') p.onChapterRewritten(row.id, next.text);
          chaptersTouched += 1;
          totalReplaced += next.count;
          if (typeof p.onProgress === 'function') {
            p.onProgress('已替换 ' + chaptersTouched + ' / ' + result.length + ' 章', i + 1, result.length);
          }
        }
        const fresh = await load();
        setRows(fresh);
        setResult(bookHitsOf(fresh, query));
        setNotice('已替换 ' + chaptersTouched + ' 章 · ' + totalReplaced + ' 处');
        if (typeof p.onToast === 'function') {
          p.onToast('已替换 ' + chaptersTouched + ' 章 · ' + totalReplaced + ' 处', 'ok');
        }
        if (typeof p.onAfterReplace === 'function') await p.onAfterReplace();
      } catch (err) {
        setError(errText(err, '替换失败'));
      } finally {
        if (typeof p.onProgressDone === 'function') p.onProgressDone();
        setBusy('');
      }
    };

    const body = [];
    if (rows == null) {
      body.push(NW.ui.spinner('读取全书…'));
    } else {
      body.push(
        h(
          'div',
          { className: 'nw-inline', style: { gap: '8px' } },
          h('input', {
            className: 'nw-input',
            type: 'text',
            value: query,
            placeholder: NW.t('查找') + '…',
            autoFocus: true,
            spellCheck: false,
            'aria-label': NW.t('查找'),
            style: { flex: '1 1 auto' },
            onChange: (ev) => {
              setQuery(ev.target.value);
              setResult(null);
              setConfirming(false);
            },
            onKeyDown: (ev) => {
              if (ev.key === 'Enter') {
                ev.preventDefault();
                runSearch();
              }
            },
          }),
          NW.ui.btn({ onClick: runSearch, disabled: !String(query).trim(), children: NW.t('搜索') }),
        ),
      );
      body.push(
        h(
          'div',
          { className: 'nw-inline', style: { gap: '8px', marginTop: '8px' } },
          h('input', {
            className: 'nw-input',
            type: 'text',
            value: replace,
            placeholder: NW.t('替换为') + '…',
            spellCheck: false,
            'aria-label': NW.t('替换为'),
            style: { flex: '1 1 auto' },
            onChange: (ev) => {
              setReplace(ev.target.value);
              setConfirming(false);
            },
          }),
          NW.ui.btn({
            kind: confirming ? 'primary' : 'default',
            onClick: replaceAllHits,
            disabled: !result || !result.length || !!busy,
            title: NW.t('整本替换，先存版本再改字'),
            children: confirming ? NW.t('确认替换全书') : NW.t('全部替换'),
          }),
        ),
      );
      if (result && result.length) {
        body.push(
          h(
            'div',
            { className: 'nw-dim', style: { marginTop: '10px' } },
            result.length + ' 章 · ' + totalHits + ' 处',
          ),
        );
        const list = [];
        result.forEach((row) => {
          list.push(
            h('div', { className: 'nw-bookhit-head', key: 'h' + String(row.id) }, String(row.title || NW.t('未命名章节')) + ' · ' + row.count),
          );
          row.hits.slice(0, 6).forEach((hit, i) => {
            const snip = snippetOf(row.text, hit.start, hit.end);
            list.push(
              h(
                'button',
                {
                  key: String(row.id) + ':' + i,
                  type: 'button',
                  className: 'nw-bookhit',
                  onClick: () => {
                    if (typeof p.onReveal === 'function') p.onReveal(row.id, hit.start, query);
                  },
                },
                h('span', { className: 'nw-bookhit-before' }, snip.before),
                h('span', { className: 'nw-bookhit-hit' }, snip.hit),
                h('span', { className: 'nw-bookhit-before' }, snip.after),
              ),
            );
          });
          if (row.hits.length > 6) {
            list.push(h('div', { className: 'nw-bookhit-more', key: 'm' + String(row.id) }, '还有 ' + (row.hits.length - 6) + ' 处'));
          }
        });
        body.push(h('div', { className: 'nw-booklist' }, list));
      } else if (result && !result.length) {
        body.push(h('div', { className: 'nw-dim', style: { marginTop: '10px' } }, NW.t('全书没有找到这个词。')));
      }
    }
    if (busy) body.push(h('div', { className: 'nw-inline', style: { marginTop: '8px' } }, NW.ui.spinner(busy)));
    if (notice) body.push(h('div', { className: 'nw-dim', style: { marginTop: '8px' }, role: 'status' }, notice));
    if (error) body.push(h('div', { className: 'nw-lock-error', role: 'alert' }, error));

    return modal(
      novel && novel.title ? NW.t('全书搜索') + ' · ' + String(novel.title) : NW.t('全书搜索'),
      h('div', null, body),
      h('div', { style: { display: 'flex', gap: '8px' } }, closeBtn(p)),
      '620px',
      p.onClose,
    );
  };

  NW.dialogs.Versions = function Versions(props) {
    const p = props || {};
    const chapterId = (p.dialog && p.dialog.chapterId) || (p.chapter && p.chapter.id);
    const [rows, setRows] = useState(null);
    const [busy, setBusy] = useState('');
    const [error, setError] = useState('');
    const [preview, setPreview] = useState(null);
    // R77: 恢复是不可逆的一步，光看「预览」等于让人在赌。对比把这一版和当前
    // 正文逐行摊开，先看清改了什么再决定要不要恢复。
    const [compare, setCompare] = useState(null);

    // 完稿 versions live in their own panel; keep this history list to the
    // automatic snapshots so the same save does not appear twice.
    const autoRowsOf = (list) => (Array.isArray(list) ? list : []).filter((row) => row && row.kind !== 'final');

    useEffect(() => {
      let alive = true;
      if (!chapterId) {
        setRows([]);
        return undefined;
      }
      NW.db
        .listVersions(chapterId)
        .then((list) => {
          if (alive) setRows(autoRowsOf(list));
        })
        .catch((err) => {
          if (alive) setError(errText(err, '读取版本失败'));
        });
      return () => {
        alive = false;
      };
    }, [chapterId]);

    const takeSnapshot = async () => {
      setBusy('保存快照…');
      try {
        let saved = true;
        if (typeof p.onSnapshotVersion === 'function') saved = await p.onSnapshotVersion(true);
        const list = await NW.db.listVersions(chapterId);
        setRows(autoRowsOf(list));
        if (typeof p.onToast === 'function') {
          if (saved === false) p.onToast('当前章节没有可保存的正文，未创建快照', 'warn');
          else p.onToast('已创建版本快照', 'ok');
        }
      } catch (err) {
        setError(errText(err, '创建快照失败'));
      } finally {
        setBusy('');
      }
    };

    const restore = async (row) => {
      const ok = await NW.ui.confirm('恢复到该版本？当前内容会先存为一个新版本。', { title: NW.t('恢复') });
      if (!ok) return;
      setBusy('恢复中…');
      try {
        // Forced: the throttle exists for browsing, not for overwriting text.
        if (typeof p.onSnapshotVersion === 'function') await p.onSnapshotVersion(true);
        const api = p.editorApi && p.editorApi.current;
        let applied = true;
        if (api && typeof api.setContent === 'function') applied = await api.setContent(row.content || '');
        if (applied === false) {
          // R247: the version is in the editor but the write failed — keep the
          // dialog open with the error instead of claiming success.
          setError('这一版已经放进编辑器，但没能保存成功，请重试');
          return;
        }
        if (typeof p.onRefreshData === 'function') await p.onRefreshData();
        if (typeof p.onToast === 'function') p.onToast('已恢复历史版本', 'ok');
        if (typeof p.onClose === 'function') p.onClose();
      } catch (err) {
        setError(errText(err, '恢复失败'));
      } finally {
        setBusy('');
      }
    };

    const body = [];
    if (rows == null) body.push(NW.ui.spinner('读取版本…'));
    else if (rows.length === 0) body.push(NW.ui.empty('还没有历史版本。'));
    else {
      body.push(
        h(
          'div',
          { className: 'nw-version-list', role: 'list' },
          rows.map((row) =>
            h(
              'div',
              { key: row.id, className: 'nw-row', role: 'listitem' },
              h(
                'span',
                { style: { display: 'inline-flex', flexDirection: 'column', gap: '2px', minWidth: 0 } },
                h('span', null, NW.fmtDate(row.createdAt)),
                h('span', { className: 'nw-dim' }, NW.fmtWords(row.words || (row.content || '').length) + ' 字'),
              ),
              h(
                'span',
                { style: { display: 'inline-flex', gap: '6px' } },
                NW.ui.btn({ onClick: () => setCompare(row), children: NW.t('对比当前') }),
                NW.ui.btn({ onClick: () => setPreview(row), children: NW.t('预览') }),
                NW.ui.btn({ kind: 'primary', onClick: () => restore(row), disabled: !!busy, children: NW.t('恢复') }),
              ),
            ),
          ),
        ),
      );
    }
    if (compare) {
      // R77: the diff is computed against the *live* buffer, not the saved row,
      // so unsaved typing shows up as part of the comparison.
      const api = p.editorApi && p.editorApi.current;
      const liveText = api && typeof api.getContent === 'function'
        ? String(api.getContent() || '')
        : String((p.chapter && p.chapter.content) || '');
      let diffRows = [];
      try {
        diffRows = NW.format.diffPreview(String(compare.content || ''), liveText);
      } catch (err) {
        diffRows = [];
      }
      const added = diffRows.filter((row) => row.type === 'add').length;
      const removed = diffRows.filter((row) => row.type === 'del').length;
      const LIMIT = 800;
      const shown = diffRows.slice(0, LIMIT);
      body.push(
        h(
          'div',
          { className: 'nw-preview-box' },
          h(
            'div',
            { className: 'nw-inline', style: { justifyContent: 'space-between', marginBottom: '6px' } },
            h('strong', null, '对比 ' + NW.fmtDate(compare.createdAt) + ' ↔ 当前'),
            h(
              'span',
              { style: { display: 'inline-flex', gap: '6px', alignItems: 'center' } },
              h('span', { className: 'nw-dim' }, '+' + added + ' / −' + removed),
              NW.ui.btn({ kind: 'ghost', onClick: () => setCompare(null), children: NW.t('关闭') }),
            ),
          ),
          h(
            'div',
            { className: 'nw-diff-list', role: 'list' },
            shown.length === 0
              ? h('div', { className: 'nw-dim', style: { padding: '10px' } }, '这一版和当前正文一模一样。')
              : shown.map((row, index) =>
                  h(
                    'div',
                    { key: 'v' + index, className: 'nw-diff-row', 'data-type': row.type, role: 'listitem' },
                    h('span', { className: 'nw-diff-mark', 'aria-hidden': 'true' }, row.type === 'add' ? '+' : row.type === 'del' ? '−' : ' '),
                    h('span', { className: 'nw-diff-text' }, row.text || ' '),
                  ),
                ),
            diffRows.length > LIMIT
              ? h('div', { className: 'nw-dim', style: { padding: '8px 10px' } }, '只显示了前 ' + LIMIT + ' 行。')
              : null,
          ),
        ),
      );
    }
    if (preview) {
      body.push(
        h(
          'div',
          { className: 'nw-preview-box' },
          h('div', { className: 'nw-inline', style: { justifyContent: 'space-between', marginBottom: '6px' } }, h('strong', null, '版本预览'), NW.ui.btn({ kind: 'ghost', onClick: () => setPreview(null), children: NW.t('关闭') })),
          h('pre', { className: 'nw-preview-text' }, String(preview.content || '').slice(0, 6000)),
        ),
      );
    }
    if (busy) body.push(h('div', { className: 'nw-inline' }, NW.ui.spinner(busy)));
    if (error) body.push(h('div', { className: 'nw-lock-error', role: 'alert' }, error));

    return modal(
      NW.t('版本历史'),
      h('div', null, body),
      h(
        'div',
        { style: { display: 'flex', gap: '8px' } },
        NW.ui.btn({ onClick: takeSnapshot, disabled: !!busy || !chapterId, children: '立即快照' }),
        closeBtn(p),
      ),
      '620px',
      p.onClose,
    );
  };

  // =============================================================== Final ====
  // ================================================================ Lore ====
  /**
   * R77: 设定集 —— 人物 / 地点 / 道具 / 随手设定，按书存。
   *
   * 长篇写到三十万字，谁在第几章死过、这个城在哪个方向，靠脑子是记不住的。
   * 它刻意不做成"知识库"：一栏、一张卡、四类，写完就关。正文永远不引用它，
   * 所以删掉也不会碰稿子。
   */
  // ================================================== R241 · F1-a 书籍大纲 ====
  //
  // 思维导图画布（NW.OutlineCanvas）+ 右侧「节点详情」。数据全走 `NW.db` 的
  // outlines 桶，坐标不落盘。契约 §3 的硬规矩在这里落地：
  //   · 中心主题节点 = 书名，虚拟的，不落盘（U-1 / §3.3）
  //   · 删除必须走既有 `NW.ui.confirm({ danger: true })`，文案区分有子节点 / 叶子，
  //     取消时不得写盘、不得乐观移除（U-14 / 【裁定 Q5 / Q19】）
  //   · 「生成章节」只把标题带进章节，**绝不**把摘要塞进正文（【裁定 Q6】）
  //   · Esc 落在输入框里只退出编辑、不关对话框（U-2）
  // ===========================================================================
  /** R269 · 旁注：挂在章后面的无边框 note 子节点（与顶层「伏笔 / 设定」note 卡片区分）。 */
  function isAsideOutline(row) {
    return !!row && String(row.kind || '') === 'note' && row.parentId != null && row.parentId !== '';
  }

  NW.dialogs.Outline = function Outline(props) {
    const p = props || {};
    const page = p.page === true;
    const novelId = String((p.dialog && p.dialog.novelId) || (p.novel && p.novel.id) || p.novelId || '');
    // 「只看本章」：从某章的编辑页进来时，只画这一章挂到的那一支。
    const focusChapterId = p.focusChapterId == null ? '' : String(p.focusChapterId);
    const [scope, setScope] = useState(focusChapterId ? 'chapter' : 'book');
    const [rows, setRows] = useState(null); // null = 读取中
    const rowsRef = useRef(rows);
    rowsRef.current = rows;
    const [chapters, setChapters] = useState(Array.isArray(p.chapters) ? p.chapters : []);
    const [rootTitle, setRootTitle] = useState('');
    const [selectedId, setSelectedId] = useState('');
    // R245：整屏页默认只显示导图；选中节点后才浮出内容面板。
    const [panelOpen, setPanelOpen] = useState(false);
    // R269：从画布外面（本章工作台）新建旁注后，让画布把输入框直接挂到这条旁注上。
    const [editReq, setEditReq] = useState({ id: '', seq: 0 });
    const requestEdit = useCallback((id) => {
      setPanelOpen(false);
      setEditReq((prev) => ({ id: String(id), seq: prev.seq + 1 }));
    }, []);
    // R246：内容栏开合不再重新 fit（缩放会跳），只把画布平移半个侧栏宽。
    const [panSignal, setPanSignal] = useState({ seq: 0, dx: 0 });
    const panelPrevRef = useRef(false);
    const titleRef = useRef(null);
    useEffect(() => {
      if (panelPrevRef.current === panelOpen) return undefined;
      const opening = panelOpen;
      panelPrevRef.current = panelOpen;
      setPanSignal((s) => ({ seq: s.seq + 1, dx: opening ? -176 : 176 }));
      return undefined;
    }, [panelOpen]);
    // 内容栏一打开（或换了一个节点）就把光标放进标题：新建小节后可以直接命名，
    // 不用再点一次输入框。只依赖 panelOpen / selectedId，不跟着 rows 重读抢焦点。
    useEffect(() => {
      if (!panelOpen || !selectedId) return;
      // R269 · 旁注在画布上点一下就进入输入；内容栏只在键盘 / 搜索选中它时才打开，
      // 这时不要把光标抢进内容栏（会把画布上刚挂上的输入框顶掉）。
      const list = rowsRef.current;
      if (Array.isArray(list)) {
        for (let i = 0; i < list.length; i += 1) {
          const row = list[i];
          if (row && String(row.id) === String(selectedId) && isAsideOutline(row)) return;
        }
      }
      const input = titleRef.current;
      if (input && typeof input.focus === 'function') {
        input.focus();
        if (typeof input.select === 'function') input.select();
      }
    }, [panelOpen, selectedId]);
    const [busy, setBusy] = useState('');
    const [error, setError] = useState('');
    const [titleDraft, setTitleDraft] = useState('');
    const [summaryDraft, setSummaryDraft] = useState('');
    const [pick, setPick] = useState('');

    const toast = useCallback(
      (message, kind) => {
        if (typeof p.onToast === 'function') p.onToast(message, kind);
      },
      [p],
    );

    const reload = useCallback(async () => {
      if (!novelId) {
        setRows([]);
        setError('这本书不存在或已被删除');
        return;
      }
      try {
        const novel = await NW.db.getNovel(novelId);
        if (!novel) {
          setRows([]);
          setError('这本书不存在或已被删除');
          return;
        }
        setRootTitle(String(novel.title || '未命名小说'));
        const list = await NW.db.listOutlines(novelId, { enrich: true });
        setRows(Array.isArray(list) ? list : []);
        // L2：章节树要跟着大纲一起刷新——「未进大纲的章节」和章节选择器都靠它。
        if (typeof NW.db.listChapters === 'function') {
          const chapterRows = await NW.db.listChapters(novelId);
          setChapters(Array.isArray(chapterRows) ? chapterRows : []);
        }
      } catch (err) {
        // 读失败按契约归一为 [] + 错误行（照 NW.dialogs.Lore 的 reload）。
        setRows([]);
        setError(errText(err, '读取大纲失败'));
      }
    }, [novelId]);

    useEffect(() => {
      reload();
    }, [reload]);

    const selected = useMemo(() => {
      if (!Array.isArray(rows) || !selectedId) return null;
      for (let i = 0; i < rows.length; i += 1) {
        if (rows[i] && String(rows[i].id) === selectedId) return rows[i];
      }
      return null;
    }, [rows, selectedId]);

    const bookChaptersAll = Array.isArray(chapters) ? chapters : [];
    const focusChapter = focusChapterId
      ? bookChaptersAll.find((row) => row && String(row.id) === focusChapterId) || null
      : null;

    /** 这一章挂到的那个大纲节点（一章最多一个节点绑定，DB 层保证）。 */
    const focusNode = useMemo(() => {
      if (!Array.isArray(rows) || !focusChapterId) return null;
      for (let i = 0; i < rows.length; i += 1) {
        if (rows[i] && String(rows[i].chapterId || '') === focusChapterId) return rows[i];
      }
      return null;
    }, [rows, focusChapterId]);

    /**
     * 画布上真正渲染的那几行。
     *
     * 「只看本章」= 这一章那一支（节点自己 + 全部子孙）；分支里任何一个节点在全书
     * 里被折叠过，这里都强制展开；就算它的上级卷被折叠，本章节点也强制可见——
     * 这是一个只读结构的局部视图，被折叠藏起来就等于「本章没有内容」。不改盘。 
     */
    const viewRows = useMemo(() => {
      if (!Array.isArray(rows)) return [];
      if (scope !== 'chapter') return rows;
      if (!focusNode || typeof NW.outlineLayout.subtree !== 'function') return [];
      const baseDepth = Number(focusNode.depth) || 0;
      return NW.outlineLayout.subtree(rows, focusNode.id).map((row) => {
        if (!row) return row;
        // 这一支被单独拎出来后，深度从本章节点重新起算：否则上级卷被折叠时，
        // 本章节点会带着原来的 depth 落在很右边的空列上。
        const patch = { depth: Math.max(0, (Number(row.depth) || 0) - baseDepth) };
        if (row.collapsed === true || row.visible === false) {
          patch.collapsed = false;
          patch.visible = true;
        }
        return Object.assign({}, row, patch);
      });
    }, [rows, scope, focusNode]);

    const scopeStats = useMemo(() => {
      const list = Array.isArray(viewRows) ? viewRows : [];
      let done = 0;
      let writing = 0;
      let words = 0;
      let volumes = 0;
      let chapters = 0;
      for (let i = 0; i < list.length; i += 1) {
        const node = list[i];
        const chapter = node && node.chapter;
        const n = chapter ? Number(chapter.wordCount) || 0 : 0;
        if (node && node.state === 'done') done += 1;
        if (node && node.state === 'writing') writing += 1;
        // R269：无边框旁注不进「N 章」的计数——它们不是章节节点。
        if (node && String(node.kind || 'chapter') === 'volume') volumes += 1;
        else if (!isAsideOutline(node)) chapters += 1;
        words += n;
      }
      // R265 · 两级大纲里「卷」是上层不是一节：顶栏分开报「N 卷 · M 章」，
      // 不再把 2 个卷 + 4 个章说成「6 节」。
      return {
        total: list.length,
        done: done,
        writing: writing,
        words: words,
        volumes: volumes,
        chapters: chapters,
      };
    }, [viewRows]);

    /**
     * R246 · L2：章节树里存在、但还没有任何大纲节点绑定的章。
     * 这是「大纲看不见全书」的补丁——作者可以从这里一键补进大纲。
     */
    const unboundChapters = useMemo(() => {
      if (!Array.isArray(rows)) return [];
      const bound = new Set();
      for (let i = 0; i < rows.length; i += 1) {
        if (rows[i] && rows[i].chapterId) bound.add(String(rows[i].chapterId));
      }
      return bookChaptersAll.filter((row) => row && !bound.has(String(row.id)));
    }, [rows, bookChaptersAll]);

    /** 从本章节点往上的标题链，页头用来告诉作者「现在看的是哪一支」。 */
    const focusPath = useMemo(() => {
      if (!focusNode || !Array.isArray(rows)) return [];
      const byId = new Map(rows.map((row) => [String(row.id), row]));
      const out = [];
      let cursor = focusNode;
      let guard = 0;
      while (cursor && guard < 40) {
        out.unshift(String(cursor.title || '未命名'));
        cursor = cursor.parentId == null ? null : byId.get(String(cursor.parentId));
        guard += 1;
      }
      return out;
    }, [focusNode, rows]);

    // 进「只看本章」或首次读到数据时，选中这一章那个节点：右侧详情直接是可操作的
    // 标题 / 摘要 / 绑定 / 删除 / 加子节点，不用再找一遍。
    useEffect(() => {
      if (scope !== 'chapter' || !focusNode) return;
      setSelectedId((prev) => (prev ? prev : String(focusNode.id)));
    }, [scope, focusNode]);

    useEffect(() => {
      setTitleDraft(selected ? String(selected.title || '') : '');
      setSummaryDraft(selected ? String(selected.summary || '') : '');
      setPick('');
    }, [selectedId, rows]);

    /** 只改内容不动结构：布局层的结构签名不含这些字段，所以不会重排整棵树。 */
    const patchRow = (id, patch) => {
      setRows((prev) =>
        Array.isArray(prev)
          ? prev.map((row) =>
              row && String(row.id) === String(id) ? Object.assign({}, row, patch) : row,
            )
          : prev,
      );
    };

    /**
     * R261 · 大纲只分两级：根上放「卷 / 章 / 场景 / 设定」，只有「卷」能收子节点，
     * 并且卷下面只能放「章」；章是叶子。
     *   parentId == null          → 在根上新建一章；
     *   parentId → 卷             → 在卷下新建一章；
     *   parentId → 章（afterId）  → 「下一章」：插在这一章后面（同一组兄弟里）；
     *   parentId → 场景 / 设定    → 它们不能再挂子节点，退回到根上新建一章。
     */
    const createNode = async (parentId, opts) => {
      if (!novelId || busy) return null;
      setBusy('新建中…');
      setError('');
      try {
        const all = Array.isArray(rows) ? rows : [];
        const parent = parentId == null
          ? null
          : all.find((row) => String(row.id) === String(parentId)) || null;
        const afterId = opts && opts.afterId != null ? String(opts.afterId) : '';
        let targetParentId = null;
        if (parent && parent.kind === 'volume') {
          targetParentId = String(parent.id);
        } else if (parent && parent.kind === 'chapter') {
          // 「下一章」：跟这一章同级。父级只可能是卷或根（旧数据里可能是上级章）。
          const grand = parent.parentId == null
            ? null
            : all.find((row) => String(row.id) === String(parent.parentId)) || null;
          targetParentId = grand && grand.kind === 'volume' ? String(grand.id) : null;
        }
        const created = await NW.db.createOutline(novelId, {
          parentId: targetParentId,
          kind: 'chapter',
          title: '未命名章节',
          ...(afterId ? { afterId: afterId } : {}),
        });
        await reload();
        if (created && created.id) {
          setSelectedId(String(created.id));
          return created;
        }
        setError('这个位置放不下新节点');
        return null;
      } catch (err) {
        setError(errText(err, '新建大纲失败'));
        return null;
      } finally {
        setBusy('');
      }
    };

    /**
     * 「这一章还没有大纲节点」时的唯一动作：建一个以章名命名的节点并绑上。
     * 只在页面的本章视图里出现，避免让作者去全书里自己找位置。
     */
    const createForFocusChapter = async () => {
      if (!novelId || !focusChapterId || busy) return;
      setBusy('新建中…');
      setError('');
      try {
        const title = String((focusChapter && focusChapter.title) || '未命名章节');
        const created = await NW.db.createOutline(novelId, {
          parentId: null,
          kind: 'chapter',
          title: title,
        });
        if (!created || !created.id) throw new Error('新建大纲失败');
        await NW.db.bindOutlineChapter(created.id, focusChapterId);
        await reload();
        setSelectedId(String(created.id));
        toast('已把「' + title + '」挂进大纲', 'ok');
      } catch (err) {
        setError(errText(err, '新建大纲失败'));
      } finally {
        setBusy('');
      }
    };

    /**
     * R269 · 在章后面挂一条「旁注」：kind=note、parentId=这一章，先建一条空记录，
     * 画布把输入框直接挂上去开始打字；什么都没写就删掉（deleteNote），盘上不留
     * 空旁注。只能挂在章下面——卷／场景／顶层旁注都不收。
     */
    const addNote = async (chapterId) => {
      if (!novelId || busy) return null;
      const parent = (Array.isArray(rows) ? rows : []).find((row) => String(row.id) === String(chapterId));
      if (!parent || String(parent.kind || 'chapter') !== 'chapter') return null;
      setBusy('新建旁注中…');
      setError('');
      try {
        const created = await NW.db.createOutline(novelId, {
          parentId: String(parent.id),
          kind: 'note',
          title: '',
        });
        if (!created || !created.id) {
          setError('这一章后面放不下旁注');
          return null;
        }
        await reload();
        return created;
      } catch (err) {
        setError(errText(err, '新建旁注失败'));
        return null;
      } finally {
        setBusy('');
      }
    };

    /** R269 · 删一条旁注：就是一行小字，不弹确认。 */
    const deleteNote = async (node) => {
      if (!node || !node.id || busy) return;
      setBusy('删除中…');
      setError('');
      try {
        await NW.db.deleteOutline(node.id);
        if (String(selectedId) === String(node.id)) {
          setSelectedId('');
          setPanelOpen(false);
        }
        await reload();
      } catch (err) {
        setError(errText(err, '删除旁注失败'));
      } finally {
        setBusy('');
      }
    };

    const renameNode = async (id, title) => {
      const text = String(title || '').trim();
      if (!text) return;
      setError('');
      try {
        const next = await NW.db.updateOutline(id, { title: text });
        if (!next) {
          setError('保存大纲失败');
          return;
        }
        patchRow(id, { title: next.title, updatedAt: next.updatedAt });
      } catch (err) {
        setError(errText(err, '保存大纲失败'));
      }
    };

    const saveTitle = async () => {
      if (!selected) return;
      const text = String(titleDraft || '').trim();
      if (!text) {
        // R269 · 旁注清空 = 删掉；不弹「标题不能为空」。
        if (isAsideOutline(selected)) {
          setTitleDraft('');
          await deleteNote(selected);
          return;
        }
        setTitleDraft(String(selected.title || ''));
        toast('标题不能为空', 'warn');
        return;
      }
      if (text === String(selected.title || '')) return;
      await renameNode(selected.id, text);
    };

    const saveSummary = async () => {
      if (!selected) return;
      // 摘要不做 trim（契约 §3.8）：作者可能用缩进排版。
      const text = String(summaryDraft == null ? '' : summaryDraft);
      if (text === String(selected.summary || '')) return;
      setError('');
      try {
        const next = await NW.db.updateOutline(selected.id, { summary: text });
        if (!next) {
          setError('保存大纲失败');
          return;
        }
        patchRow(selected.id, { summary: next.summary, updatedAt: next.updatedAt });
      } catch (err) {
        setError(errText(err, '保存大纲失败'));
      }
    };

    const toggleCollapse = async (id, collapsed) => {
      setError('');
      try {
        await NW.db.setOutlineCollapsed(id, collapsed === true);
      } catch (err) {
        setError(errText(err, '保存折叠状态失败'));
      }
      // 折叠 / 展开会改变可见子树，必须重读（visible / descendantCount 是派生值）。
      await reload();
    };

    const expandNode = async (id) => {
      try {
        await NW.db.setOutlineCollapsed(id, false);
      } catch (err) {
        setError(errText(err, '展开失败'));
      }
      await reload();
    };

    /** 画布拖拽落定：只在这里写一次盘（U-4）；返回 false 时画布回弹 + toast。 */
    const moveNode = async (id, parentId, orderIndex) => {
      setError('');
      try {
        const ok = await NW.db.moveOutline(id, parentId, orderIndex);
        await reload();
        return ok === true;
      } catch (err) {
        setError(errText(err, '移动大纲失败'));
        await reload();
        return false;
      }
    };

    const removeNode = async (node) => {
      if (!node || busy) return;
      // 【裁定 Q19 / U-14】N 必须取 enrich 派生的 descendantCount——折叠态下画布上
      // 肉眼可见的子节点是 0，照着数会谎报「没有子节点」。
      const count = Number(node.descendantCount) || 0;
      const title = String(node.title || '未命名大纲');
      const message = count > 0
        ? '删除「' + title + '」？它下面的 ' + count + ' 个子节点会一起删除，删除后无法恢复。'
        : '删除「' + title + '」？删除后无法恢复。';
      const ok = await NW.ui.confirm(message, { title: '删除大纲节点', danger: true, okText: '删除' });
      // 取消 = 不发起任何写盘，也不得先把节点从画布上拿掉（U-14 细则 5）。
      if (!ok) return;
      setBusy('删除中…');
      setError('');
      try {
        await NW.db.deleteOutline(node.id);
        setSelectedId('');
        setPanelOpen(false);
        await reload();
      } catch (err) {
        setError(errText(err, '删除大纲失败'));
      } finally {
        setBusy('');
      }
    };

    const generateChapter = async (node) => {
      if (!node || busy) return;
      setBusy('生成章节中…');
      setError('');
      try {
        // 【裁定 Q6】只把标题带进章节；摘要**绝不**进正文。
        const result = await NW.db.createChapterFromOutline(novelId, node.id);
        await reload();
        if (result && result.chapter && result.chapter.id) {
          setSelectedId(String(node.id));
        }
        if (typeof p.onAfterReplace === 'function') await p.onAfterReplace();
        toast(
          result && result.created === false
            ? '这个节点已经绑了章节'
            : '已生成章节「' + String((result && result.chapter && result.chapter.title) || node.title || '') + '」，正文待写',
          'ok',
        );
      } catch (err) {
        setError(errText(err, '生成章节失败'));
      } finally {
        setBusy('');
      }
    };

    /** L2：节点的类型。卷 / 伏笔不能绑章节，改成卷时会解除绑定。 */
    const setKind = async (node, kind) => {
      if (!node || busy || !kind) return;
      const nextKind = String(kind);
      if (nextKind === String(node.kind || 'chapter')) return;
      // R261 · 两级大纲：卷只能放最外层；卷下面只能放「章」；下面还挂着章的卷
      // 不能改成别的类型（章是叶子）。先在这里拦下，别等写盘被拒后报「保存失败」。
      if (nextKind !== 'volume' && node.hasChildren === true) {
        // R269：章下面只可能是旁注（note），卷下面只可能是章。
        toast(
          String(node.kind || '') === 'chapter'
            ? '下面还挂着旁注的章不能改成别的类型（先删掉旁注）'
            : '下面还挂着章节的卷不能改成别的类型',
          'warn',
        );
        return;
      }
      const parentRow = node.parentId == null
        ? null
        : (rows || []).find((row) => String(row.id) === String(node.parentId)) || null;
      if (nextKind === 'volume' && node.hasChildren === true
        && (rows || []).some((row) => row && String(row.parentId || '') === String(node.id) && isAsideOutline(row))) {
        toast('下面挂着旁注的章不能改成「卷」', 'warn');
        return;
      }
      if (parentRow && nextKind === 'volume') {
        toast('卷只能放在最外层', 'warn');
        return;
      }
      if (parentRow && parentRow.kind === 'chapter') {
        toast('旁注不能改类型：它挂在章后面，不是章节节点', 'warn');
        return;
      }
      if (parentRow && parentRow.kind === 'volume' && nextKind !== 'chapter') {
        toast('卷下面只能放「章」', 'warn');
        return;
      }
      if (node.chapterId && (nextKind === 'volume' || nextKind === 'note')) {
        const ok = await NW.ui.confirm(
          '改成「' + (nextKind === 'volume' ? '卷' : '伏笔 / 设定') + '」会解除和「'
            + String((node.chapter && node.chapter.title) || '当前章节') + '」的绑定。确定吗？',
          { title: '切换节点类型', danger: true },
        );
        if (!ok) return;
      }
      setBusy('保存中…');
      setError('');
      try {
        const next = await NW.db.updateOutline(node.id, { kind: nextKind });
        if (!next) {
          setError('保存大纲失败');
          return;
        }
        await reload();
      } catch (err) {
        setError(errText(err, '保存大纲失败'));
      } finally {
        setBusy('');
      }
    };

    /** L2：手动状态。'auto' = 交回给章节字数自动判断。 */
    const setStatus = async (node, value) => {
      if (!node || busy) return;
      setBusy('保存中…');
      setError('');
      try {
        const next = await NW.db.updateOutline(node.id, {
          status: value === 'auto' ? '' : String(value),
        });
        if (!next) {
          setError('保存大纲失败');
          return;
        }
        await reload();
      } catch (err) {
        setError(errText(err, '保存大纲失败'));
      } finally {
        setBusy('');
      }
    };

    /** L2：把章节树里漏掉的章全部补进大纲。 */
    const importAllChapters = async () => {
      if (busy) return;
      setBusy('导入中…');
      setError('');
      try {
        const result = await NW.db.importChaptersToOutline(novelId);
        await reload();
        toast(
          result && result.created
            ? '已把 ' + result.created + ' 章补进大纲'
            : '没有需要补的章节',
          'ok',
        );
      } catch (err) {
        setError(errText(err, '导入章节失败'));
      } finally {
        setBusy('');
      }
    };

    /** R261：只补某一章。大纲只分两级，一律平铺到根上建成一章。 */
    const attachChapter = async (chapterId) => {
      if (!novelId || !chapterId || busy) return;
      const chapter = bookChaptersAll.find((row) => String(row.id) === String(chapterId));
      if (!chapter) return;
      setBusy('补进大纲中…');
      setError('');
      try {
        const created = await NW.db.createOutline(novelId, {
          parentId: null,
          chapterId: String(chapterId),
          kind: 'chapter',
          title: String(chapter.title || '未命名章节'),
        });
        await reload();
        if (created && created.id) setSelectedId(String(created.id));
        toast('已把「' + String(chapter.title || '') + '」补进大纲', 'ok');
      } catch (err) {
        setError(errText(err, '补进大纲失败'));
      } finally {
        setBusy('');
      }
    };

    const bindExisting = async (node, chapterId) => {
      if (!node || !chapterId || busy) return;
      setBusy('绑定中…');
      setError('');
      try {
        const next = await NW.db.bindOutlineChapter(node.id, String(chapterId));
        if (!next) {
          setError('这一卷下面还有章节，不能直接把它变成「章」');
          toast('这一卷下面还有章节，不能直接关联为章', 'warn');
          return;
        }
        await reload();
      } catch (err) {
        setError(errText(err, '绑定章节失败'));
      } finally {
        setBusy('');
      }
    };

    const unbind = async (node) => {
      if (!node || busy) return;
      setBusy('解绑中…');
      setError('');
      try {
        await NW.db.bindOutlineChapter(node.id, null);
        await reload();
      } catch (err) {
        setError(errText(err, '解绑失败'));
      } finally {
        setBusy('');
      }
    };

    const jumpToChapter = (chapterId) => {
      if (typeof p.onSelectChapter === 'function') p.onSelectChapter(chapterId);
      if (typeof p.onClose === 'function') p.onClose();
    };

    // 这本书的章节，给「绑定已有章节」下拉用。
    const bookChapters = (Array.isArray(chapters) ? chapters : [])
      .filter((row) => row && String(row.novelId) === novelId)
      .slice()
      .sort(
        (a, b) =>
          (Number(a.order) || 0) - (Number(b.order) || 0)
          || String(a.id).localeCompare(String(b.id)),
      );

    // R265 · 面板上的小标签共用的名字表（和画布上的类型 / 状态一一对应）。
    const KIND_NAMES = { volume: '卷', chapter: '章', scene: '场景', note: '伏笔' };
    const STATE_NAMES = { done: '已写', writing: '在写', todo: '待写' };

    const detail = (() => {
      if (!selected) {
        return h(
          'div',
          { className: 'nw-outline-detail nw-outline-detail-empty' },
          rows == null ? NW.ui.spinner('读取…') : '点一个节点，这里显示它的详情。',
        );
      }
      const chapter = selected.chapter || null;
      const words = chapter ? Number(chapter.wordCount) || 0 : 0;
      const state = String(selected.bindState || 'unbound');
      const kind = String(selected.kind || 'chapter');
      const canBind = kind === 'chapter' || kind === 'scene';
      const statusValue = selected.stateAuto ? 'auto' : String(selected.status || 'auto');
      // R269 · 旁注：内容栏里只留「这一句写什么」+ 挂在哪一章后面 + 删除；
      // 类型 / 写作状态 / 摘要 / 关联章节对一行无边框小字没有意义。
      if (isAsideOutline(selected)) {
        const asideParent = (Array.isArray(rows) ? rows : []).find((row) => String(row.id) === String(selected.parentId)) || null;
        const asideLength = String(titleDraft || '').length;
        return h(
          'div',
          { className: 'nw-outline-detail nw-outline-detail-aside' },
          h(
            'div',
            { className: 'nw-omp-field nw-omp-field-title' },
            h(
              'div',
              { className: 'nw-omp-field-head' },
              h('span', { className: 'nw-omp-field-label' }, '旁注'),
              h('span', { className: 'nw-omp-field-count' }, asideLength + ' / 200'),
            ),
            h('input', {
              className: 'nw-input',
              ref: titleRef,
              value: titleDraft,
              maxLength: 200,
              spellCheck: false,
              placeholder: '这一句写什么？',
              'aria-label': '旁注内容',
              onChange: (ev) => setTitleDraft(ev.target.value),
              onBlur: saveTitle,
              onKeyDown: (ev) => {
                if (ev.key === 'Enter' && !(ev.nativeEvent && ev.nativeEvent.isComposing) && ev.keyCode !== 229) {
                  ev.preventDefault();
                  if (ev.currentTarget && ev.currentTarget.blur) ev.currentTarget.blur();
                }
              },
            }),
          ),
          h(
            'div',
            { className: 'nw-outline-bind', 'data-state': 'note' },
            h(
              'div',
              { className: 'nw-omp-bindhead' },
              h('span', { className: 'nw-omp-field-label' }, '挂在哪一章后面'),
            ),
            h(
              'div',
              { className: 'nw-outline-bindstate', 'data-state': 'note' },
              (asideParent ? '「' + String(asideParent.title || '未命名') + '」' : '这一章')
                + ' · 画布上是一行无边框的小字，点它就能直接改；清空就删掉。',
            ),
            h(
              'div',
              { className: 'nw-outline-bindacts' },
              NW.ui.btn({ kind: 'danger', disabled: !!busy, onClick: () => deleteNote(selected), children: '删除旁注' }),
            ),
          ),
        );
      }
      const bindText = state === 'bound'
        ? chapter
          ? '已绑定：' + String(chapter.title || '未命名章节') + ' · ' + words + ' 字'
            + (words === 0 ? ' · 正文待写' : '')
          : '已绑定章节'
        : state === 'orphan'
          ? '章节已删除（可以解绑或重新绑定）'
          : '未绑定章节';
      const acts = [];
      if (canBind && state !== 'bound') {
        acts.push(
          NW.ui.btn({
            kind: 'primary',
            disabled: !!busy,
            onClick: () => generateChapter(selected),
            children: '生成章节',
          }),
        );
      }
      if (state === 'bound' && chapter) {
        acts.push(
          NW.ui.btn({
            disabled: !!busy,
            onClick: () => jumpToChapter(chapter.id),
            children: '跳到该章',
          }),
        );
      }
      if (state !== 'unbound') {
        acts.push(
          NW.ui.btn({
            disabled: !!busy,
            onClick: () => unbind(selected),
            children: '解绑',
          }),
        );
      }
      const picker = canBind && (state === 'unbound' || state === 'orphan')
        ? h(
            'div',
            { className: 'nw-outline-pick' },
            NW.ui.select({
              value: pick,
              ariaLabel: '选择要绑定的章节',
              options: [{ value: '', label: '选一章…' }].concat(
                bookChapters.map((row, index) => ({
                  value: String(row.id),
                  label: NW.chapterLabel
                    ? NW.chapterLabel(row, index + 1)
                    : ('第 ' + (index + 1) + ' 章 · ' + String(row.title || '未命名章节')),
                })),
              ),
              onChange: (value) => setPick(value),
            }),
            NW.ui.btn({
              disabled: !!busy || !pick,
              onClick: () => bindExisting(selected, pick),
              children: state === 'orphan' ? '重新绑定' : '绑定已有章节',
            }),
          )
        : null;
      const summaryLength = String(summaryDraft || '').trim().length;
      const titleLength = String(titleDraft || '').length;
      // R265 · 「节点内容」不再是一摞 label + input：每一块都是一张有标题行
      // （标签 + 计数）的小卡片，绑定关系放进独立的一张卡，长说明收进 <details>。
      // 可访问性标签（aria-label）和按钮文字保持原样，读屏和测试照旧找得到。
      return h(
        'div',
        { className: 'nw-outline-detail' },
        h(
          'div',
          { className: 'nw-omp-field nw-omp-field-title' },
          h(
            'div',
            { className: 'nw-omp-field-head' },
            h('span', { className: 'nw-omp-field-label' }, '标题'),
            h('span', { className: 'nw-omp-field-count' }, titleLength + ' / 80'),
          ),
          h('input', {
            className: 'nw-input',
            ref: titleRef,
            value: titleDraft,
            maxLength: 80,
            spellCheck: false,
            'aria-label': '节点标题',
            onChange: (ev) => setTitleDraft(ev.target.value),
            onBlur: saveTitle,
            onKeyDown: (ev) => {
              if (ev.key === 'Enter') {
                ev.preventDefault();
                if (ev.currentTarget && ev.currentTarget.blur) ev.currentTarget.blur();
              }
            },
          }),
        ),
        h(
          'div',
          { className: 'nw-omp-field' },
          h(
            'div',
            { className: 'nw-omp-field-head' },
            h('span', { className: 'nw-omp-field-label' }, '类型'),
            h(
              'span',
              { className: 'nw-omp-field-count' },
              canBind ? '可关联章节' : kind === 'volume' ? '章节的上层' : '自由节点',
            ),
          ),
          NW.ui.seg({
            value: kind,
            ariaLabel: '大纲节点类型',
            options: [
              { value: 'volume', label: '卷' },
              { value: 'chapter', label: '章' },
              { value: 'scene', label: '场景' },
              { value: 'note', label: '伏笔' },
            ],
            onChange: (value) => setKind(selected, value),
          }),
        ),
        canBind
          ? h(
              'div',
              { className: 'nw-omp-field' },
              h(
                'div',
                { className: 'nw-omp-field-head' },
                h('span', { className: 'nw-omp-field-label' }, '写作状态'),
                h(
                  'span',
                  { className: 'nw-omp-field-count' },
                  selected.stateAuto ? '按章节自动' : '手动指定',
                ),
              ),
              NW.ui.seg({
                value: statusValue,
                ariaLabel: '写作状态',
                options: [
                  { value: 'auto', label: '自动' },
                  { value: 'todo', label: '待写' },
                  { value: 'writing', label: '在写' },
                  { value: 'done', label: '已写' },
                ],
                onChange: (value) => setStatus(selected, value),
              }),
            )
          : null,
        h(
          'div',
          { className: 'nw-omp-field nw-omp-field-summary' },
          h(
            'div',
            { className: 'nw-omp-field-head' },
            h('span', { className: 'nw-omp-field-label' }, '摘要'),
            h('span', { className: 'nw-omp-field-count' }, summaryLength + ' 字'),
          ),
          h('textarea', {
            className: 'nw-textarea',
            rows: 6,
            maxLength: 2000,
            value: summaryDraft,
            spellCheck: false,
            'aria-label': '节点摘要',
            placeholder: '这一段要发生什么？写给以后接着写的自己。',
            onChange: (ev) => setSummaryDraft(ev.target.value),
            onBlur: saveSummary,
          }),
        ),
        h(
          'div',
          { className: 'nw-outline-bind', 'data-state': canBind ? state : 'note' },
          h(
            'div',
            { className: 'nw-omp-bindhead' },
            h('span', { className: 'nw-omp-field-label' }, '关联章节'),
            canBind
              ? h(
                  'span',
                  { className: 'nw-omp-bindchip', 'data-state': state },
                  state === 'bound' ? '已绑定' : state === 'orphan' ? '章节已删除' : '未绑定',
                )
              : null,
          ),
          h(
            'div',
            { className: 'nw-outline-bindstate', 'data-state': canBind ? state : 'note' },
            canBind
              ? bindText
              : kind === 'volume'
                ? '卷是章节的上层，不绑定正文；在卷卡片的加号上新建一章。'
                : '伏笔是自由节点，不绑定正文，可以先把想法记在这里。',
          ),
          acts.length ? h('div', { className: 'nw-outline-bindacts' }, acts) : null,
          picker,
        ),
        h(
          'div',
          { className: 'nw-outline-acts nw-outline-acts-dup' },
          // R261 · 只有「卷」能往下加章；「章」是叶子，只能在后面接下一章。
          String(selected.kind || 'chapter') === 'volume'
            ? NW.ui.btn({
                disabled: !!busy,
                onClick: () => createNode(selected.id),
                children: '在卷下新建一章',
              })
            : selected.kind === 'chapter'
              ? NW.ui.btn({
                  disabled: !!busy,
                  onClick: () => {
                    setPanelOpen(false);
                    createNode(selected.id, { afterId: selected.id });
                  },
                  children: '新建下一章',
                })
              : null,
          NW.ui.btn({
            kind: 'danger',
            disabled: !!busy,
            onClick: () => removeNode(selected),
            children: '删除节点',
          }),
        ),
        h(
          'details',
          { className: 'nw-omp-helpbox' },
          h('summary', null, '操作提示'),
          h(
            'p',
            { className: 'nw-outline-footnote' },
            '卷不是必须的：全书卡上的加号直接在根上新建顶层章，卷卡上的加号在卷下加章；章里不再拆小节。选中章后用顶部的「新建下一章」在它后面接一章。章卡片上的铅笔是「加旁注」：在章后面挂一行无边框的小字，点它就能直接打字，清空即删。改名 / 删除 / 关联章节也可以在画布卡片上完成。',
          ),
        ),
      );
    })();

    /**
     * 【U-2】Esc 落在输入框里只 `blur()` 退出编辑，不关对话框。
     * 走既有的 `NW.useModalEscape`（Escape 归属栈）：上面叠着确认框时，这份监听
     * 根本不是栈顶，不会抢走那一次 Esc。
     */
    const onEsc = () => {
      const active = typeof document !== 'undefined' ? document.activeElement : null;
      if (active && active.closest && active.closest('.nw-input, .nw-textarea')) {
        try {
          active.blur();
        } catch (err) {
          /* 失焦失败也不能把对话框关掉 */
        }
        return;
      }
      // 整屏页：Esc 先收内容浮层，再按一次才回写作。
      if (page && panelOpen) {
        setPanelOpen(false);
        return;
      }
      if (typeof p.onClose === 'function') p.onClose();
    };
    NW.useModalEscape(true, onEsc);
    const boxRef = NW.useDialogFocus();

    const scopeEmpty = scope === 'chapter' && rows != null && !focusNode;
    // R261 · 这一章只挂了一个节点：大纲只分两级，章就是叶子，不再往下拆小节。
    // 不再画「书名 → 一张孤零零的卡」，改成一张本章工作台：看字数 / 状态 / 简介，
    // 需要改内容就进全书画布编辑这张卡，或者直接回正文写这一章。
    const scopeLeafEmpty = scope === 'chapter' && !!focusNode && viewRows.length === 1;
    const focusSummaryText = String(
      (focusNode && (focusNode.summary || (focusNode.chapter && focusNode.chapter.summary))) || '',
    ).trim();
    const focusWords = focusNode && focusNode.chapter ? Number(focusNode.chapter.wordCount) || 0 : 0;
    const focusTarget = focusNode && focusNode.chapter ? Number(focusNode.chapter.targetWords) || 0 : 0;
    const focusPct = focusTarget > 0 ? Math.min(100, Math.round((focusWords / focusTarget) * 100)) : 0;

    const stage = scopeEmpty
      ? h(
          'div',
          { className: 'nw-outline-stage nw-omp-stage-empty' },
          h(
            'div',
            { className: 'nw-omp-empty' },
            h('strong', null, '这一章还没有大纲'),
            h(
              'p',
              null,
              '给「' + String((focusChapter && focusChapter.title) || '当前章')
                + '」建一个章节节点，记下这一章要写的内容。',
            ),
            NW.ui.btn({
              kind: 'primary',
              disabled: !!busy,
              onClick: createForFocusChapter,
              children: '建一个本章节点',
            }),
          ),
        )
      : scopeLeafEmpty
        ? h(
            'div',
            { className: 'nw-outline-stage nw-omp-stage-empty', 'data-leaf': '1' },
            h(
              'div',
              { className: 'nw-omp-empty nw-omp-leaf' },
              h('div', { className: 'nw-omp-empty-kicker' }, '本章 · 骨架'),
              h(
                'div',
                { className: 'nw-omp-leafgrid' },
                h(
                  'div',
                  { className: 'nw-omp-leafmain' },
                  h('strong', null, '「' + String(focusNode.title || '本章') + '」就是这一章的大纲'),
                  h(
                    'p',
                    null,
                    '这张卡已关联「'
                      + String((focusNode.chapter && focusNode.chapter.title) || (focusChapter && focusChapter.title) || '本章')
                      + '」。写下这一章要发生什么，正文就有骨架。',
                  ),
                  focusSummaryText
                    ? h('p', { className: 'nw-omp-empty-quote' }, focusSummaryText)
                    : h('p', { className: 'nw-omp-leafhint' }, '还没有本章简介。回正文写一句「这一章要发生什么」，这里就能看到。'),
                ),
                h(
                  'div',
                  { className: 'nw-omp-leafstats' },
                  h(
                    'div',
                    { className: 'nw-omp-leafstat' },
                    h('span', null, '本章字数'),
                    h('strong', null, focusWords.toLocaleString('zh-CN')),
                  ),
                  h(
                    'div',
                    { className: 'nw-omp-leafstat' },
                    h('span', null, '目标'),
                    h('strong', null, focusTarget > 0 ? focusTarget.toLocaleString('zh-CN') : '—'),
                  ),
                  focusTarget > 0
                    ? h(
                        'div',
                        { className: 'nw-omp-leafbar', title: focusPct + '%' },
                        h('i', { style: { width: focusPct + '%' } }),
                      )
                    : null,
                  h(
                    'div',
                    { className: 'nw-omp-leafstat' },
                    h('span', null, '状态'),
                    h(
                      'strong',
                      { 'data-state': focusNode.state || 'todo' },
                      focusNode.state === 'done' ? '已写' : focusNode.state === 'writing' ? '在写' : '待写',
                    ),
                  ),
                ),
              ),
              h(
                'div',
                { className: 'nw-omp-empty-acts' },
                NW.ui.btn({
                  kind: 'primary',
                  disabled: !!busy,
                  onClick: () => {
                    setScope('book');
                    setSelectedId(String(focusNode.id));
                    setPanelOpen(true);
                  },
                  children: '去全书画布编辑',
                }),
                // R269 · 章后面可以挂无边框旁注：建好之后画布直接进入输入状态（不弹内容栏）。
                NW.ui.btn({
                  disabled: !!busy,
                  title: '在章后面加一条无边框旁注，建好直接打字',
                  onClick: async () => {
                    if (!focusNode) return;
                    const created = await addNote(focusNode.id);
                    if (created && created.id != null) requestEdit(created.id);
                  },
                  children: '加一条旁注',
                }),
                NW.ui.btn({
                  disabled: !!busy,
                  onClick: () => jumpToChapter(focusChapterId),
                  children: '回正文写这一章',
                }),
              ),
            ),
          )
        : NW.OutlineCanvas
        ? h(NW.OutlineCanvas, {
            nodes: viewRows,
            rootTitle: rootTitle,
            ready: rows != null,
            selectedId: selectedId,
            currentNodeId: focusNode ? String(focusNode.id) : '',
            busy: busy,
            scoped: scope === 'chapter',
            chapters: bookChapters,
            unboundChapters: scope === 'book' ? unboundChapters : [],
            panSignal: panSignal,
            onSelect: (id) => {
              setSelectedId(String(id));
              setPanelOpen(true);
            },
            onRename: renameNode,
            onToggleCollapse: toggleCollapse,
            onExpand: expandNode,
            onMove: moveNode,
            onCreateRoot: () => createNode(null),
            onAddChild: (id) => {
              // 新节点会立刻在画布上进入「起标题」状态，内容浮层先收起，
              // 免得同一个标题出现两个输入框。
              setPanelOpen(false);
              return createNode(id);
            },
            // R261 · 「下一章」：在这一章后面插一章，跟它同级（父级是卷或根）。
            onAddNext: (id) => {
              setPanelOpen(false);
              return createNode(id, { afterId: String(id) });
            },
            // R269 · 章后面加一条无边框旁注：新建后画布直接把输入框挂上去。
            onAddNote: (id) => {
              setPanelOpen(false);
              return addNote(id);
            },
            onDeleteNote: deleteNote,
            editId: editReq.id,
            editSeq: editReq.seq,
            // 旁注不弹确认（就是一行小字）；卡片的删除按钮和键盘 Delete 都走这里。
            onDelete: (node) => (isAsideOutline(node) ? deleteNote(node) : removeNode(node)),
            onBindChapter: (id, chapterId) => (
              chapterId == null ? unbind({ id: id }) : bindExisting({ id: id }, chapterId)
            ),
            onImportChapters: importAllChapters,
            onAttachChapter: attachChapter,
            onToast: toast,
          })
        : h('div', { className: 'nw-outline-stage' }, '大纲画布组件缺失');

    const body = page
      ? h(
          'div',
          { className: 'nw-outline nw-outline-page' },
          h(
            'div',
            { className: 'nw-omp-work' },
            h('div', { className: 'nw-omp-stagewrap' }, stage),
            panelOpen && selected
              ? h(
                  'aside',
                  {
                    className: 'nw-omp-inspector',
                    'aria-label': '节点内容',
                    'data-kind': String(selected.kind || 'chapter'),
                    'data-state': String(selected.state || 'todo'),
                  },
                  h(
                    'div',
                    { className: 'nw-omp-inspector-head' },
                    h(
                      'div',
                      { className: 'nw-omp-insp-headtext' },
                      h('span', { className: 'nw-omp-insp-kicker' }, '节点内容'),
                      h(
                        'strong',
                        { className: 'nw-omp-insp-name', title: String(selected.title || '未命名') },
                        String(selected.title || '未命名'),
                      ),
                      h(
                        'span',
                        { className: 'nw-omp-insp-tags' },
                        h(
                          'span',
                          { className: 'nw-omp-tag', 'data-kind': String(selected.kind || 'chapter') },
                          isAsideOutline(selected) ? '旁注' : (KIND_NAMES[String(selected.kind || 'chapter')] || '章'),
                        ),
                        isAsideOutline(selected)
                          ? null
                          : h(
                              'span',
                              { className: 'nw-omp-tag', 'data-state': String(selected.state || 'todo') },
                              STATE_NAMES[String(selected.state || 'todo')] || '待写',
                            ),
                        selected.chapter
                          ? h(
                              'span',
                              { className: 'nw-omp-tag nw-omp-tag-words' },
                              (Number(selected.chapter.wordCount) || 0).toLocaleString('zh-CN') + ' 字',
                            )
                          : null,
                      ),
                    ),
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'nw-omp-inspector-close',
                        'aria-label': '收起节点内容',
                        title: '收起',
                        onClick: () => setPanelOpen(false),
                      },
                      NW.icon('x', { size: 13 }),
                    ),
                  ),
                  detail,
                )
              : null,
          ),
        )
      : h('div', { className: 'nw-outline' }, stage, detail);

    if (page) {
      const scopeSwitch = focusChapterId
        ? h(
            'div',
            { className: 'nw-omp-scope', role: 'tablist', 'aria-label': '大纲范围' },
            h(
              'button',
              {
                type: 'button',
                role: 'tab',
                className: 'nw-omp-scopebtn',
                'data-on': scope === 'book' ? '1' : '0',
                'aria-selected': scope === 'book' ? 'true' : 'false',
                onClick: () => {
                  setScope('book');
                  // 切到全书仍停在这一章那个节点上：作者是从正文过来的，
                  // 不该一切视图就把选中丢了。
                  setSelectedId(focusNode ? String(focusNode.id) : '');
                  setPanelOpen(false);
                },
              },
              '全书',
            ),
            h(
              'button',
              {
                type: 'button',
                role: 'tab',
                className: 'nw-omp-scopebtn',
                'data-on': scope === 'chapter' ? '1' : '0',
                'aria-selected': scope === 'chapter' ? 'true' : 'false',
                onClick: () => {
                  setScope('chapter');
                  setSelectedId(focusNode ? String(focusNode.id) : '');
                  setPanelOpen(false);
                },
              },
              '只看本章',
            ),
          )
        : null;

      return h(
        'section',
        { className: 'nw-omp', role: 'dialog', 'aria-modal': 'true', 'aria-label': '书籍大纲' },
        h(
          'header',
          { className: 'nw-omp-bar' },
          h(
            'button',
            {
              type: 'button',
              className: 'nw-omp-back',
              onClick: () => {
                if (typeof p.onClose === 'function') p.onClose();
              },
            },
            NW.icon('chevleft', { size: 14 }),
            h('span', null, '回到写作'),
          ),
          h(
            'div',
            { className: 'nw-omp-heading' },
            h('span', null, '大纲'),
            h('strong', { title: rootTitle }, rootTitle),
            focusChapterId
              ? h(
                  'em',
                  { title: focusPath.join(' › ') },
                  focusPath.length ? focusPath.join(' › ') : String((focusChapter && focusChapter.title) || '当前章'),
                )
              : null,
          ),
          h(
            'div',
            { className: 'nw-omp-stats' },
            scopeStats.volumes
              ? h('span', { className: 'nw-omp-stat' }, h('b', null, scopeStats.volumes), ' 卷')
              : null,
            h('span', { className: 'nw-omp-stat' }, h('b', null, scopeStats.chapters), ' 章'),
            h('span', { className: 'nw-omp-statsep', 'aria-hidden': 'true' }),
            h('span', { className: 'nw-omp-stat' }, '已写 ', h('b', null, scopeStats.done)),
            scopeStats.writing
              ? h('span', { className: 'nw-omp-stat' }, '在写 ', h('b', null, scopeStats.writing))
              : null,
            h('span', { className: 'nw-omp-statsep', 'aria-hidden': 'true' }),
            h('span', { className: 'nw-omp-stat' }, '共 ', h('b', null, NW.fmtWords ? NW.fmtWords(scopeStats.words) : scopeStats.words), ' 字'),
            scope === 'chapter' && focusNode && focusNode.chapter && Number(focusNode.chapter.targetWords) > 0
              ? h(
                  'span',
                  { className: 'nw-omp-target' },
                  '本章 ' + (Number(focusNode.chapter.wordCount) || 0)
                    + ' / ' + Number(focusNode.chapter.targetWords),
                )
              : null,
          ),
          // R248：人物档案从纸面左上角搬到这里。大纲和人物是同一件事的两面——
          // 「这一章要发生什么」和「谁在里面」——所以在同一张桌上给个门，
          // 而不是在正文边上再挂第二颗按钮。
          typeof p.onCharacters === 'function'
            ? h(
                'button',
                {
                  type: 'button',
                  className: 'nw-omp-chars',
                  title: '人物档案 · 本章出场与人物日志',
                  onClick: () => {
                    if (typeof p.onCharacters === 'function') p.onCharacters();
                  },
                },
                NW.icon('person', { size: 13 }),
                h('span', null, '人物'),
              )
            : null,
          scopeSwitch,
          h(
            'button',
            {
              type: 'button',
              className: 'nw-omp-close',
              'aria-label': '关闭大纲',
              title: '关闭大纲',
              onClick: () => {
                if (typeof p.onClose === 'function') p.onClose();
              },
            },
            NW.icon('x', { size: 14 }),
          ),
        ),
        error ? h('div', { className: 'nw-omp-error', role: 'alert' }, error) : null,
        h('div', { className: 'nw-omp-body' }, body),
      );
    }

    return h(
      'div',
      {
        className: 'nw-modal-mask',
        role: 'presentation',
        onPointerDown: (ev) => {
          if (ev.target === ev.currentTarget && typeof p.onClose === 'function') p.onClose();
        },
      },
      h(
        'div',
        {
          ref: boxRef,
          className: 'nw-modal',
          role: 'dialog',
          'aria-modal': 'true',
          'aria-label': '书籍大纲',
          style: { maxWidth: '1120px' },
        },
        h(
          'div',
          { className: 'nw-modal-head' },
          h('h2', null, '书籍大纲'),
          NW.ui.iconBtn('✕', NW.t('关闭'), p.onClose),
        ),
        h('div', { className: 'nw-modal-body' }, body),
        h(
          'div',
          { className: 'nw-modal-foot' },
          error ? h('div', { className: 'nw-lock-error', role: 'alert' }, error) : null,
          closeBtn(p),
        ),
      ),
    );
  };

  NW.dialogs.Lore = function Lore(props) {
    const p = props || {};
    const novelId = String((p.dialog && p.dialog.novelId) || (p.novel && p.novel.id) || '');
    const [rows, setRows] = useState(null);
    const [activeId, setActiveId] = useState('');
    const [draft, setDraft] = useState(null);
    const [query, setQuery] = useState('');
    const [busy, setBusy] = useState('');
    const [error, setError] = useState('');
    // R241 · F1-b：人物日志。null = 还没读 / 正在读；[] = 这个人没有日志。
    const [journals, setJournals] = useState(null);
    const [journalBusy, setJournalBusy] = useState('');
    const [journalError, setJournalError] = useState('');
    // { id: ''|entryId, at, chapterId, text } —— id 为空是「新增」。
    const [journalDraft, setJournalDraft] = useState(null);

    const reload = useCallback(async () => {
      if (!novelId) {
        setRows([]);
        return;
      }
      try {
        const list = await NW.db.listLore(novelId);
        setRows(Array.isArray(list) ? list : []);
      } catch (err) {
        setRows([]);
        setError(errText(err, '读取设定失败'));
      }
    }, [novelId]);

    useEffect(() => {
      reload();
    }, [reload]);

    const filtered = useMemo(() => {
      const list = Array.isArray(rows) ? rows : [];
      const q = query.trim().toLowerCase();
      if (!q) return list;
      return list.filter(
        (row) =>
          String(row.name || '').toLowerCase().includes(q)
          || String(row.body || '').toLowerCase().includes(q),
      );
    }, [rows, query]);

    /**
     * R241 · F1-b：读这个人的日志（时间倒序，DB 层已排好，UI 不得再排）。
     * 读失败按契约归一为 [] 并在日志区显示错误行——不能因为读日志失败就把整个
     * 设定集对话框打不开。
     */
    const loadJournals = useCallback(async (loreId) => {
      if (!loreId) {
        setJournals(null);
        setJournalDraft(null);
        setJournalError('');
        return;
      }
      setJournals(null);
      try {
        const list = await NW.db.listJournals(loreId);
        setJournals(Array.isArray(list) ? list : []);
        setJournalError('');
      } catch (err) {
        setJournals([]);
        setJournalError(errText(err, '读取日志失败'));
      }
    }, []);

    const openRow = (row) => {
      setActiveId(row.id);
      setDraft({ id: row.id, name: row.name, kind: row.kind, body: row.body || '' });
      setError('');
      setJournalDraft(null);
      loadJournals(row.id);
    };

    const startNew = () => {
      setActiveId('');
      setDraft({ id: '', name: '', kind: 'character', body: '' });
      setError('');
      setJournals(null);
      setJournalDraft(null);
      setJournalError('');
    };

    const save = async () => {
      if (!draft) return;
      const name = String(draft.name || '').trim();
      if (!name) {
        setError('先给这张卡起个名字');
        return;
      }
      setBusy('保存中…');
      setError('');
      try {
        let savedId = draft.id;
        if (draft.id) {
          await NW.db.updateLore(draft.id, { name: name, kind: draft.kind, body: draft.body });
        } else {
          const created = await NW.db.createLore({ novelId: novelId, name: name, kind: draft.kind, body: draft.body });
          if (created && created.id) {
            setActiveId(created.id);
            savedId = created.id;
          }
        }
        await reload();
        // 新卡刚建出来 / kind 刚被改过，日志区都要跟着重读一遍。
        if (savedId) {
          setDraft(Object.assign({}, draft, { id: savedId }));
          await loadJournals(savedId);
        }
        if (typeof p.onToast === 'function') p.onToast('设定已保存', 'ok');
      } catch (err) {
        setError(errText(err, '保存失败'));
      } finally {
        setBusy('');
      }
    };

    const remove = async () => {
      if (!draft || !draft.id) {
        setDraft(null);
        setActiveId('');
        return;
      }
      const ok = await NW.ui.confirm('删掉这张设定？删掉不影响正文。', { title: NW.t('删除设定') });
      if (!ok) return;
      try {
        await NW.db.deleteLore(draft.id);
        setDraft(null);
        setActiveId('');
        setJournals(null);
        setJournalDraft(null);
        setJournalError('');
        await reload();
      } catch (err) {
        setError(errText(err, '删除失败'));
      }
    };

    const KIND_LABELS = { character: '人物', place: '地点', item: '道具', note: '设定' };

    // ---- R241 · F1-b 人物日志 ------------------------------------------------
    // 与 10-db.js 的 JOURNAL_LIMIT / JOURNAL_TEXT_MAX 同值：那边是写入层的硬约束
    // （超限抛错、单条 slice），这边只负责提前拦和显示 N / 200。
    const JOURNAL_LIMIT = 1000;
    const JOURNAL_TEXT_MAX = 1000;

    /** epoch ms → <input type="datetime-local"> 认的本地时间串。 */
    const toLocalInput = (ms) => {
      const d = new Date(Number(ms) || Date.now());
      if (Number.isNaN(d.getTime())) return '';
      const pad = (n) => String(n).padStart(2, '0');
      return (
        d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
        + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes())
      );
    };
    /** 本地时间串 → epoch ms；空串 / 解析失败一律回落「现在」。 */
    const fromLocalInput = (value) => {
      const at = Date.parse(String(value || ''));
      return Number.isFinite(at) && at > 0 ? at : Date.now();
    };
    /** 日志的时间要读到「哪一天」，NW.fmtDate 同年只给月-日，这里补全。 */
    const fmtDay = (ms) => {
      const d = new Date(Number(ms) || 0);
      if (!ms || Number.isNaN(d.getTime())) return '';
      const pad = (n) => String(n).padStart(2, '0');
      return (
        d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
        + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes())
      );
    };

    const journalCount = Array.isArray(journals) ? journals.length : 0;
    const journalFull = journalCount >= JOURNAL_LIMIT;

    // 这本书的章节（按 order 排），给「关联章节」下拉和条目标题用。
    const bookChapters = (Array.isArray(p.chapters) ? p.chapters : [])
      .filter((row) => row && String(row.novelId) === novelId)
      .slice()
      .sort(
        (a, b) =>
          (Number(a.order) || 0) - (Number(b.order) || 0)
          || String(a.id).localeCompare(String(b.id)),
      );
    const chapterById = new Map(bookChapters.map((row) => [String(row.id), row]));

    /**
     * 【契约 §4.3】把人物改成别的东西会连日志一起删掉，必须先问；取消就停在人物。
     * 没有日志时不弹（0 条删了也不心疼）。
     */
    const changeKind = async (value) => {
      if (!draft) return;
      if (draft.kind === 'character' && value !== 'character' && draft.id && journalCount > 0) {
        const ok = await NW.ui.confirm(
          '改成「' + (KIND_LABELS[value] || '设定') + '」后，这个人的 ' + journalCount + ' 条日志会一并删除。确定吗？',
          { title: '切换类型', danger: true },
        );
        if (!ok) return;
      }
      setDraft(Object.assign({}, draft, { kind: value }));
    };

    const startJournal = () => {
      // 【裁定 Q11】满了不许静默 disabled：按钮仍可点，点了把原因说出来。
      if (journalFull) {
        if (typeof p.onToast === 'function') {
          p.onToast('日志已满 ' + JOURNAL_LIMIT + ' 条，请先删掉一些', 'warn');
        }
        return;
      }
      setJournalDraft({ id: '', at: toLocalInput(Date.now()), chapterId: null, text: '' });
      setJournalError('');
    };

    const editJournal = (entry) => {
      setJournalDraft({
        id: entry.id,
        at: toLocalInput(entry.at),
        chapterId: entry.chapterId || null,
        text: entry.text,
      });
      setJournalError('');
    };

    const saveJournal = async () => {
      if (!journalDraft || !draft || !draft.id) return;
      const text = String(journalDraft.text || '').trim();
      if (!text) {
        setJournalError('日志内容不能为空');
        return;
      }
      setJournalBusy('保存中…');
      setJournalError('');
      try {
        const at = fromLocalInput(journalDraft.at);
        const chapterId = journalDraft.chapterId ? String(journalDraft.chapterId) : null;
        if (journalDraft.id) {
          await NW.db.updateJournal(draft.id, journalDraft.id, { at: at, chapterId: chapterId, text: text });
        } else {
          await NW.db.addJournal(draft.id, { at: at, chapterId: chapterId, text: text });
        }
        setJournalDraft(null);
        await loadJournals(draft.id);
        if (typeof p.onToast === 'function') p.onToast('日志已保存', 'ok');
      } catch (err) {
        // 「已满 200 条」「内容不能为空」都是 DB 层抛的错，原样显示——
        // 静默丢最旧的一条是契约明令禁止的。
        setJournalError(errText(err, '保存日志失败'));
      } finally {
        setJournalBusy('');
      }
    };

    const removeJournal = async (entry) => {
      if (!draft || !draft.id || !entry) return;
      const ok = await NW.ui.confirm('删掉这条日志？', { title: '删除日志', danger: true });
      if (!ok) return;
      setJournalBusy('删除中…');
      setJournalError('');
      try {
        await NW.db.deleteJournal(draft.id, entry.id);
        if (journalDraft && journalDraft.id === entry.id) setJournalDraft(null);
        await loadJournals(draft.id);
      } catch (err) {
        setJournalError(errText(err, '删除日志失败'));
      } finally {
        setJournalBusy('');
      }
    };

    /** 日志区：只有人物渲染（其它三类整区不渲染，既有形态不动）。 */
    const journalArea = (() => {
      if (!draft || draft.kind !== 'character') return null;
      const head = h(
        'div',
        { className: 'nw-journal-head' },
        h('span', { className: 'nw-journal-title' }, '人物日志'),
        h(
          'span',
          { className: 'nw-journal-count', 'data-full': journalFull ? '1' : '0' },
          journalCount + ' / ' + JOURNAL_LIMIT,
        ),
      );
      if (!draft.id) {
        return h(
          'div',
          { className: 'nw-journal' },
          head,
          h('div', { className: 'nw-journal-hint' }, '先保存这张卡，再给这个人记日志。'),
        );
      }
      const addBtn = h(
        'button',
        {
          type: 'button',
          className: 'nw-btn',
          'data-kind': 'primary',
          'data-blocked': journalFull ? '1' : '0',
          'aria-disabled': journalFull ? 'true' : 'false',
          title: journalFull
            ? '日志已满 ' + JOURNAL_LIMIT + ' 条，请先删掉一些'
            : '记一条新的日志',
          onClick: startJournal,
        },
        '记一条',
      );
      const entryRow = (entry) => {
        const chapter = entry.chapterId ? chapterById.get(String(entry.chapterId)) : null;
        const chapterState = !entry.chapterId ? 'none' : chapter ? 'bound' : 'gone';
        const chapterLabel = !entry.chapterId
          ? '未关联章节'
          : chapter
            ? String(chapter.title || '未命名章节')
            : '章节已删除';
        const edited = Number(entry.updatedAt) > Number(entry.createdAt);
        return h(
          'div',
          {
            key: entry.id,
            className: 'nw-journal-item',
            'data-editing': journalDraft && journalDraft.id === entry.id ? '1' : '0',
          },
          h(
            'div',
            { className: 'nw-journal-meta' },
            h(
              'span',
              {
                className: 'nw-journal-at',
                title:
                  '记于 ' + fmtDay(entry.createdAt)
                  + (edited ? ' · 改于 ' + fmtDay(entry.updatedAt) : ''),
              },
              fmtDay(entry.at),
            ),
            h(
              'span',
              { className: 'nw-journal-chapter', 'data-state': chapterState },
              chapterLabel,
            ),
            chapter
              ? h(
                  'button',
                  {
                    type: 'button',
                    className: 'nw-btn',
                    'data-kind': 'ghost',
                    onClick: () => {
                      if (typeof p.onSelectChapter === 'function') p.onSelectChapter(entry.chapterId);
                      if (typeof p.onClose === 'function') p.onClose();
                    },
                  },
                  '跳到该章',
                )
              : null,
          ),
          h('div', { className: 'nw-journal-text' }, entry.text),
          h(
            'div',
            { className: 'nw-journal-acts' },
            h(
              'button',
              {
                type: 'button',
                className: 'nw-btn',
                'data-kind': 'ghost',
                disabled: !!journalBusy,
                onClick: () => editJournal(entry),
              },
              '编辑',
            ),
            h(
              'button',
              {
                type: 'button',
                className: 'nw-btn',
                'data-kind': 'danger',
                disabled: !!journalBusy,
                onClick: () => removeJournal(entry),
              },
              '删除',
            ),
          ),
        );
      };
      const textLen = journalDraft ? String(journalDraft.text || '').length : 0;
      const form = journalDraft
        ? h(
            'div',
            { className: 'nw-journal-form' },
            NW.ui.field({
              label: '发生时间（可以补记过去）',
              children: NW.ui.input({
                type: 'datetime-local',
                value: journalDraft.at,
                ariaLabel: '日志发生时间',
                onChange: (value) => setJournalDraft(Object.assign({}, journalDraft, { at: value })),
              }),
            }),
            NW.ui.field({
              label: '关联章节',
              children: NW.ui.select({
                value: journalDraft.chapterId ? String(journalDraft.chapterId) : '',
                ariaLabel: '关联章节',
                options: [{ value: '', label: '未关联章节' }].concat(
                  bookChapters.map((row, index) => ({
                    value: String(row.id),
                    label: NW.chapterLabel
                    ? NW.chapterLabel(row, index + 1)
                    : ('第 ' + (index + 1) + ' 章 · ' + String(row.title || '未命名章节')),
                  })),
                ),
                onChange: (value) =>
                  setJournalDraft(Object.assign({}, journalDraft, { chapterId: value || null })),
              }),
            }),
            NW.ui.field({
              label: '日志内容',
              hint: textLen + ' / ' + JOURNAL_TEXT_MAX,
              children: h('textarea', {
                className: 'nw-textarea',
                rows: 4,
                maxLength: JOURNAL_TEXT_MAX,
                value: journalDraft.text,
                placeholder: '这个人在这一章做了什么、发生了什么变化…',
                'aria-label': '日志内容',
                spellCheck: false,
                onChange: (ev) =>
                  setJournalDraft(Object.assign({}, journalDraft, { text: ev.target.value })),
              }),
            }),
            h(
              'div',
              { className: 'nw-journal-formacts' },
              NW.ui.btn({
                kind: 'primary',
                onClick: saveJournal,
                disabled: !!journalBusy,
                children: journalBusy || '保存日志',
              }),
              NW.ui.btn({
                onClick: () => {
                  setJournalDraft(null);
                  setJournalError('');
                },
                disabled: !!journalBusy,
                children: '取消',
              }),
            ),
          )
        : null;
      return h(
        'div',
        { className: 'nw-journal' },
        h('div', { className: 'nw-journal-head' }, head, addBtn),
        journalError ? h('div', { className: 'nw-lock-error', role: 'alert' }, journalError) : null,
        journals == null
          ? NW.ui.spinner('读取…')
          : journals.length === 0
            ? h('div', { className: 'nw-journal-hint' }, '还没有日志。记下这个人在第几章做了什么。')
            : h('div', { className: 'nw-journal-items', role: 'list' }, journals.map(entryRow)),
        form,
      );
    })();

    const list = h(
      'div',
      { className: 'nw-lore-list' },
      h(
        'div',
        { className: 'nw-lore-listhead' },
        NW.ui.input({
          value: query,
          placeholder: '搜名字或内容…',
          ariaLabel: NW.t('搜索设定'),
          onChange: (value) => setQuery(value),
        }),
        NW.ui.btn({ kind: 'primary', onClick: startNew, children: NW.t('新建') }),
      ),
      rows == null
        ? NW.ui.spinner('读取…')
        : filtered.length === 0
          ? h('div', { className: 'nw-dim', style: { padding: '14px 6px' } }, query ? '没有匹配的设定' : '还没有设定。')
          : h(
              'div',
              { className: 'nw-lore-items', role: 'list' },
              filtered.map((row) =>
                h(
                  'button',
                  {
                    key: row.id,
                    type: 'button',
                    className: 'nw-lore-item' + (activeId === row.id ? ' is-active' : ''),
                    role: 'listitem',
                    onClick: () => openRow(row),
                  },
                  h('span', { className: 'nw-lore-itemname' }, String(row.name || '')),
                  h('span', { className: 'nw-lore-kind', 'data-kind': row.kind }, KIND_LABELS[row.kind] || '设定'),
                ),
              ),
            ),
    );

    const editor = draft
      ? h(
          'div',
          { className: 'nw-lore-editor' },
          NW.ui.field({
            label: NW.t('名字'),
            children: NW.ui.input({
              value: draft.name,
              placeholder: '例如：沈砚秋',
              ariaLabel: NW.t('设定名字'),
              onChange: (value) => setDraft(Object.assign({}, draft, { name: value })),
            }),
          }),
          NW.ui.field({
            label: NW.t('类型'),
            children: NW.ui.seg({
              value: draft.kind,
              ariaLabel: NW.t('设定类型'),
              options: [
                { value: 'character', label: '人物' },
                { value: 'place', label: '地点' },
                { value: 'item', label: '道具' },
                { value: 'note', label: '设定' },
              ],
              onChange: changeKind,
            }),
          }),
          NW.ui.field({
            label: NW.t('记下要知道的事'),
            children: NW.ui.textarea({
              value: draft.body,
              rows: 10,
              placeholder: '身份、说话方式、和谁有旧账、第一次出场的章节…',
              ariaLabel: NW.t('设定内容'),
              onChange: (value) => setDraft(Object.assign({}, draft, { body: value })),
            }),
          }),
          // R241 · F1-b：日志区插在「记下要知道的事」之后、错误行之前（契约 §4.4）。
          journalArea,
          error ? h('div', { className: 'nw-lock-error', role: 'alert' }, error) : null,
          h(
            'div',
            { style: { display: 'flex', gap: '8px' } },
            NW.ui.btn({ kind: 'primary', onClick: save, disabled: !!busy, children: busy ? '保存中…' : NW.t('保存') }),
            NW.ui.btn({ kind: 'danger', onClick: remove, disabled: !!busy, children: NW.t('删除') }),
          ),
        )
      : h(
          'div',
          { className: 'nw-lore-empty' },
          NW.icon('book', { size: 26 }),
        );

    return modal(
      NW.t('设定集'),
      h('div', { className: 'nw-lore' }, list, editor),
      h('div', null, closeBtn(p)),
      '900px',
      p.onClose,
    );
  };

  // ========================================================== Chapter info ====
  /**
   * R77: 章节信息 —— 状态、一句话简介、本章目标字数。
   *
   * "这一章写到哪了" 是长篇每天都会问一次的问题；目录树上的一枚小圆点 +
   * 「1200/3000」比在正文里数行要快得多。三个字段都可选：不填就是一本没有
   * 进度管理的书，和以前完全一样。
   */
  NW.dialogs.ChapterInfo = function ChapterInfo(props) {
    const p = props || {};
    const wantedId = (p.dialog && p.dialog.chapterId) || (p.chapter && p.chapter.id) || '';
    const list = Array.isArray(p.chapters) ? p.chapters : [];
    const seed =
      list.filter((row) => row && String(row.id) === String(wantedId))[0]
      || (p.chapter && String(p.chapter.id) === String(wantedId) ? p.chapter : null)
      || {};
    const [status, setStatus] = useState(String(seed.status || 'draft'));
    const [summary, setSummary] = useState(String(seed.summary || ''));
    const [target, setTarget] = useState(seed.targetWords ? String(seed.targetWords) : '');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const chapterId = seed.id != null ? seed.id : wantedId;

    const save = async () => {
      if (!chapterId) return;
      setBusy(true);
      setError('');
      try {
        await NW.db.updateChapter(chapterId, {
          status: status,
          summary: summary,
          targetWords: Number(target) || 0,
        });
        if (typeof p.onRefreshData === 'function') await p.onRefreshData();
        if (typeof p.onToast === 'function') p.onToast('章节信息已保存', 'ok');
        if (typeof p.onClose === 'function') p.onClose();
      } catch (err) {
        setError(errText(err, '保存失败'));
      } finally {
        setBusy(false);
      }
    };

    const body = [
      h(
        'div',
        { className: 'nw-field' },
        h('span', { className: 'nw-field-label' }, NW.t('写作状态')),
        NW.ui.seg({
          value: status,
          ariaLabel: NW.t('写作状态'),
          options: [
            { value: 'draft', label: NW.t('草稿') },
            { value: 'revising', label: NW.t('修改中') },
            { value: 'done', label: NW.t('已定稿') },
          ],
          onChange: setStatus,
        }),
      ),
      h(
        'div',
        { className: 'nw-field' },
        h('span', { className: 'nw-field-label' }, NW.t('本章目标字数')),
        NW.ui.input({
          value: target,
          type: 'number',
          placeholder: '留空表示不设目标',
          ariaLabel: NW.t('本章目标字数'),
          onChange: (value) => setTarget(value),
        }),
      ),
      h(
        'div',
        { className: 'nw-field' },
        h('span', { className: 'nw-field-label' }, NW.t('一句话简介')),
        NW.ui.textarea({
          value: summary,
          rows: 3,
          placeholder: '这一章发生了什么（只给自己看）',
          ariaLabel: NW.t('一句话简介'),
          onChange: (value) => setSummary(value),
        }),
      ),
      error ? h('div', { className: 'nw-lock-error', role: 'alert' }, error) : null,
    ];

    return modal(
      NW.t('章节信息'),
      h('div', null, body),
      h(
        'div',
        { style: { display: 'flex', gap: '8px' } },
        NW.ui.btn({ kind: 'primary', onClick: save, disabled: busy, children: busy ? '保存中…' : NW.t('保存') }),
        closeBtn(p),
      ),
      '520px',
      p.onClose,
    );
  };

  // =============================================================== Trash ====
  /**
   * 读信 (R12 ④) — the inbox rows were plain text and could not be opened.
   *
   * The list route only carries headers plus a 160-character snippet, so this
   * dialog asks the host for the full body on mount. Two states matter:
   * `loading` while the IMAP round trip runs (seconds, not milliseconds), and
   * the failure state, which must show *why* — "读不到" alone leaves the writer
   * unable to tell a network problem from an empty mailbox.
   */
  NW.dialogs.Mail = function Mail(props) {
    const p = props || {};
    const seed = (p.dialog && p.dialog.message) || p.message || {};
    const uid = Number((p.dialog && p.dialog.uid) || seed.uid || 0);
    const [state, setState] = useState({ loading: true, message: null, error: '', hint: '' });

    useEffect(() => {
      let alive = true;
      if (!uid) {
        setState({ loading: false, message: null, error: '这封邮件没有编号，无法读取', hint: '' });
        return undefined;
      }
      NW.io.inbox
        .read(uid)
        .then((data) => {
          if (!alive) return;
          const message = data && data.message ? data.message : null;
          setState({
            loading: false,
            message: message,
            error: String((data && data.error) || (message ? '' : '服务器没有返回正文')),
            hint: String((data && data.hint) || ''),
          });
          // R14 ②: the host marks the mail \Seen while fetching it, so the home
          // screen's 未读 badge is stale until it re-reads the mailbox. Refresh
          // only on success — a failed read must not look like a status change.
          if (message && typeof p.onMailRead === 'function') p.onMailRead(message);
        })
        .catch((err) => {
          if (!alive) return;
          setState({ loading: false, message: null, error: errText(err, '读取邮件失败'), hint: '' });
        });
      return () => {
        alive = false;
      };
    }, [uid]);

    // The headers are already in the list payload, so show them while the body
    // is still being fetched — the dialog never opens empty.
    const header = state.message || seed;
    const subject = String(header.subject || '（无主题）');
    const from = String(header.from || header.address || '未知发件人');
    const date = String(header.date || '');

    let body;
    if (state.loading) {
      body = h(
        'div',
        { className: 'nw-mail-loading' },
        NW.ui.spinner(),
        h('span', null, NW.t('正在从服务器读取这封邮件…')),
      );
    } else if (state.error) {
      body = h(
        'div',
        { className: 'nw-mail-loading' },
        h('span', { style: { color: 'var(--dsw-alias-state-error-primary)' } }, state.error),
        state.hint ? h('span', { className: 'nw-hint-block' }, state.hint) : null,
        NW.ui.btn({
          kind: 'primary',
          onClick: () => {
            setState({ loading: true, message: null, error: '', hint: '' });
            NW.io.inbox
              .read(uid)
              .then((data) => {
                const message = data && data.message ? data.message : null;
                setState({
                  loading: false,
                  message: message,
                  error: String((data && data.error) || (message ? '' : '服务器没有返回正文')),
                  hint: String((data && data.hint) || ''),
                });
                if (message && typeof p.onMailRead === 'function') p.onMailRead(message);
              })
              .catch((err) => setState({ loading: false, message: null, error: errText(err, '读取邮件失败'), hint: '' }));
          },
          children: NW.t('重试'),
        }),
      );
    } else {
      body = h('pre', { className: 'nw-mail-body' }, String(state.message.text || '（这封邮件没有可显示的正文）'));
    }

    const meta = h(
      'div',
      { className: 'nw-mail-meta' },
      h('span', { className: 'nw-mail-subject' }, subject),
      h('span', { className: 'nw-mail-from' }, from),
      date ? h('span', { className: 'nw-mail-date' }, date) : null,
    );

    return modal(
      NW.t('邮件'),
      h('div', { className: 'nw-mail' }, meta, body),
      [
        closeBtn(p),
        h('span', { style: { flex: '1 1 auto' } }),
        NW.ui.btn({
          kind: 'primary',
          // R17 ②: `onReply` is provided by DialogHost and opens the submit
          // wizard with this mail's journal pre-selected. Disable instead of
          // silently doing nothing when a host mounts the reader without it.
          disabled: typeof p.onReply !== 'function',
          title: NW.t('去投稿'),
          onClick: () => {
            if (typeof p.onReply === 'function') p.onReply(header);
          },
          children: NW.t('去投稿'),
        }),
      ],
      '760px',
      p.onClose,
    );
  };

  NW.dialogs.Trash = function Trash(props) {
    const p = props || {};
    const [rows, setRows] = useState(null);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState('');

    const load = useCallback(async () => {
      try {
        const list = await NW.db.listTrash();
        setRows(list || []);
      } catch (err) {
        setError(errText(err, '读取回收站失败'));
      }
    }, []);

    useEffect(() => {
      load();
    }, [load]);

    const restore = async (row) => {
      setBusy('恢复中…');
      try {
        await NW.db.restoreTrash(row.id);
        await load();
        if (typeof p.onRefreshData === 'function') await p.onRefreshData();
        if (typeof p.onToast === 'function') p.onToast('已恢复', 'ok');
      } catch (err) {
        setError(errText(err, '恢复失败'));
      } finally {
        setBusy('');
      }
    };

    const empty = async () => {
      const ok = await NW.ui.confirm('清空回收站？此操作不可撤销。', { danger: true, title: NW.t('清空回收站') });
      if (!ok) return;
      setBusy('清理中…');
      try {
        await NW.db.emptyTrash();
        await load();
        if (typeof p.onToast === 'function') p.onToast('回收站已清空', 'ok');
      } catch (err) {
        setError(errText(err, '清空失败'));
      } finally {
        setBusy('');
      }
    };

    const body = [];
    if (rows == null) body.push(NW.ui.spinner('读取回收站…'));
    else if (rows.length === 0) body.push(NW.ui.empty('回收站是空的。'));
    else {
      body.push(
        h(
          'div',
          { role: 'list' },
          rows.map((row) =>
            h(
              'div',
              { key: row.id, className: 'nw-row', role: 'listitem' },
              h(
                'span',
                { style: { display: 'inline-flex', flexDirection: 'column', gap: '2px', minWidth: 0 } },
                h('span', { className: 'nw-nowrap' }, (row.kind === 'novel' ? '《' + (row.title || '') + '》' : row.title || '') || '未命名'),
                h('span', { className: 'nw-dim' }, NW.fmtDate(row.deletedAt) + ' 删除'),
              ),
              NW.ui.btn({ onClick: () => restore(row), disabled: !!busy, children: NW.t('恢复') }),
            ),
          ),
        ),
      );
    }
    if (error) body.push(h('div', { className: 'nw-lock-error', role: 'alert' }, error));

    return modal(
      NW.t('回收站'),
      h('div', null, body, busy ? h('div', { className: 'nw-inline' }, NW.ui.spinner(busy)) : null),
      h(
        'div',
        { style: { display: 'flex', gap: '8px' } },
        NW.ui.btn({ kind: 'danger', onClick: empty, disabled: !!busy || !rows || rows.length === 0, children: NW.t('清空回收站') }),
        closeBtn(p),
      ),
      '520px',
      p.onClose,
    );
  };

  // ====================================================== SubmitManager =====
  /**
   * 投稿管理 — the bookkeeping side of submission, which used to be invisible:
   * the mail went out and nothing recorded where it went or what came back.
   *
   * One row per submission (newest first) with 小说名 / 期刊 / 日期 / 距今 /
   * 状态徽章 / 手动标记 / 重新投稿. The status is local-only and never leaves the
   * machine; `submit.update` rewrites `submissions.json` atomically.
   */
  /**
   * Statuses the author can pick. R34: `overdue` is deliberately absent — it is
   * derived from the journal's reply window, so offering it as a choice would
   * let the UI claim something the mailbox has not said. It still needs a label,
   * which `SUBMIT_STATUS_LABELS` carries.
   */
  const SUBMIT_STATUS_OPTIONS = [
    { value: 'sent', label: '已投稿' },
    { value: 'pending', label: '等待回复' },
    { value: 'accepted', label: '已过稿' },
    { value: 'rejected', label: '已退稿' },
    { value: 'published', label: '已发表' },
    { value: 'withdrawn', label: '已撤回' },
  ];

  /** Every status the UI may have to render, selectable or derived. */
  const SUBMIT_STATUS_LABELS = {
    sent: '已投稿',
    pending: '等待回复',
    overdue: '已超期',
    accepted: '已过稿',
    rejected: '已退稿',
    published: '已发表',
    withdrawn: '已撤回',
  };

  const SUBMIT_STATUS_TONE = {
    sent: 'idle',
    pending: 'info',
    overdue: 'warn',
    accepted: 'ok',
    rejected: 'danger',
    published: 'brand',
    withdrawn: 'idle',
  };

  /**
   * R34: 「等待回复」 and 「已超期」 are derived by the host from the mailbox (a
   * reply arrived / the journal's reply window elapsed), so they must not look
   * like something the author can pick — they are shown as a read-only note next
   * to the badge instead of being filter chips.
   */
  const SUBMIT_DERIVED_NOTE = {
    reply: '期刊已回信，等待决定',
    window: '超过该刊常见回复周期',
    awaiting: '',
  };

  function statusLabelOf(value) {
    const key = String(value || 'sent');
    if (SUBMIT_STATUS_LABELS[key]) return SUBMIT_STATUS_LABELS[key];
    for (let i = 0; i < SUBMIT_STATUS_OPTIONS.length; i += 1) {
      if (SUBMIT_STATUS_OPTIONS[i].value === key) return SUBMIT_STATUS_OPTIONS[i].label;
    }
    return key;
  }

  NW.dialogs.SubmitManager = function SubmitManager(props) {
    const p = props || {};
    const [rows, setRows] = useState(null);
    const [busy, setBusy] = useState('');
    const [error, setError] = useState('');
    const [filter, setFilter] = useState('all');

    const load = async () => {
      if (!(NW.io && NW.io.submit && NW.io.submit.record)) {
        setRows([]);
        setError('当前版本不支持投稿记录');
        return;
      }
      try {
        const data = await NW.io.submit.record();
        setRows(Array.isArray(data && data.records) ? data.records : []);
        setError('');
      } catch (err) {
        setRows([]);
        setError(errText(err, '读取投稿记录失败'));
      }
    };

    useEffect(() => {
      load();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const mark = async (row, status) => {
      if (!(NW.io && NW.io.submit && NW.io.submit.update)) {
        setError('当前版本不支持修改投稿状态');
        return;
      }
      setBusy('正在保存…');
      try {
        await NW.io.submit.update({ id: String(row.id), status: status });
        await load();
        // R34 a: the home screen holds its own copy of the log, so a status
        // changed here has to be pushed back or the 投稿记录 card keeps
        // showing the old badge until the next boot.
        if (typeof p.onSubmissionChanged === 'function') await p.onSubmissionChanged();
        if (typeof p.onToast === 'function') p.onToast('已标记为「' + statusLabelOf(status) + '」', 'ok');
      } catch (err) {
        setError(errText(err, '保存投稿状态失败'));
      } finally {
        setBusy('');
      }
    };

    const list = Array.isArray(rows) ? rows : [];
    const shown = filter === 'all' ? list : list.filter((row) => String(row && row.status) === filter);

    /**
     * R41 ③: what to print as the work's name.
     *
     * The host stores the title as a snapshot — it is what the editor received,
     * and rewriting it after a rename would falsify the record. The book itself
     * is tracked by `novelId`, so the current name is resolvable: when the two
     * disagree the row says 「现名（投稿时：旧名）」 instead of silently showing a
     * name the author no longer uses. A record from before R41 has no id, and a
     * deleted book no longer resolves, so the snapshot stays the fallback.
     */
    const liveTitles = new Map();
    for (const novel of Array.isArray(p.novels) ? p.novels : []) {
      if (novel && novel.id != null) liveTitles.set(String(novel.id), String(novel.title || '').trim());
    }
    const titleOf = (row) => {
      const stored = String((row && row.title) || '').trim();
      const fallback = stored || String((row && row.subject) || '') || '未命名稿件';
      const id = row && row.novelId != null ? String(row.novelId) : '';
      const live = id ? liveTitles.get(id) || '' : '';
      if (!live || live === stored) return fallback;
      return live + '（投稿时：' + (stored || '未命名稿件') + '）';
    };

    /**
     * R42: a record can fail to follow its book for two reasons, and both are
     * fixable by hand — the id is missing (the record predates R41-fix, which is
     * every submission sent before the id was forwarded at all), or the book it
     * points at is gone (deleted, or dropped by a phone↔desktop sync). Neither
     * is recoverable automatically: titles are not unique, a rename leaves no
     * trace in the database, and several deleted books can share the old name.
     * So the row offers 「关联稿件」 and the author says which book it was.
     */
    const needsLink = (row) => {
      const id = row && row.novelId != null ? String(row.novelId) : '';
      return !id || !liveTitles.has(id);
    };

    const link = async (row, novelId) => {
      if (!(NW.io && NW.io.submit && NW.io.submit.update)) {
        setError('当前版本不支持修改投稿记录');
        return;
      }
      setBusy('正在保存…');
      try {
        await NW.io.submit.update({ id: String(row.id), novelId: String(novelId || '') });
        await load();
        if (typeof p.onSubmissionChanged === 'function') await p.onSubmissionChanged();
        if (typeof p.onToast === 'function') {
          p.onToast(novelId ? '已关联到《' + (liveTitles.get(String(novelId)) || '') + '》' : '已取消关联', 'ok');
        }
      } catch (err) {
        setError(errText(err, '关联稿件失败'));
      } finally {
        setBusy('');
      }
    };

    const dayText = (row) => {
      const at = Number(row && row.at) || 0;
      const days = Number(row && row.daysAgo);
      const when = at ? NW.fmtDate(at) : '—';
      return Number.isFinite(days) && days > 0 ? when + ' · ' + days + ' 天前' : when;
    };

    const body = [];
    if (rows == null) body.push(h('div', { className: 'nw-inline' }, NW.ui.spinner('读取投稿记录…')));
    else if (list.length === 0) body.push(NW.ui.empty('还没有投稿记录。'));
    else {
      body.push(
        h(
          'div',
          { className: 'nw-submit-filters', role: 'tablist', 'aria-label': '按状态筛选' },
          [{ value: 'all', label: '全部' }]
            .concat(SUBMIT_STATUS_OPTIONS)
            .map((option) =>
              h(
                'button',
                {
                  key: option.value,
                  type: 'button',
                  role: 'tab',
                  className: 'nw-chip',
                  'data-active': filter === option.value ? '1' : '0',
                  'aria-selected': filter === option.value ? 'true' : 'false',
                  onClick: () => setFilter(option.value),
                },
                option.label,
              ),
            ),
        ),
      );
      if (shown.length === 0) {
        body.push(h('p', { className: 'nw-hint-block' }, '这个状态下没有投稿记录。'));
      } else {
        body.push(
          h(
            'div',
            { className: 'nw-submit-table', role: 'list' },
            shown.map((row) => {
              // R34: 「等待回复」/「已超期」 come from the host's read-time
              // derivation, so they are reported, not offered — the select stays
              // pinned to what the author actually chose.
              const note = SUBMIT_DERIVED_NOTE[String(row.statusReason || '')] || '';
              const chosen = String(row.statusStored || row.status || 'sent');
              return h(
                'div',
                { key: String(row.id), className: 'nw-submit-line', role: 'listitem' },
                h(
                  'span',
                  { className: 'nw-submit-line-main' },
                  h('span', { className: 'nw-submit-line-title' }, titleOf(row)),
                  h(
                    'span',
                    { className: 'nw-submit-line-meta' },
                    String(row.journalName || '未注明期刊') + ' · ' + dayText(row) +
                      (note ? ' · ' + note : '') +
                      (row.statusDerived && row.responseDays ? ` · 该刊常见回复期 ${row.responseDays} 天` : ''),
                  ),
                ),
                h('span', { className: 'nw-badge', 'data-tone': SUBMIT_STATUS_TONE[String(row.status)] || 'idle' }, statusLabelOf(row.status)),
                h(
                  'span',
                  { className: 'nw-submit-line-actions' },
                  needsLink(row)
                    ? h(
                        'span',
                        { className: 'nw-submit-line-link' },
                        NW.ui.select({
                          value: '',
                          onChange: (value) => {
                            if (!value) return;
                            link(row, value);
                          },
                          options: [{ value: '', label: '关联稿件…' }].concat(
                            Array.from(liveTitles.entries())
                              .map(([id, title]) => ({ value: id, label: title || '未命名小说' }))
                              .sort((a, b) => a.label.localeCompare(b.label, 'zh-Hans-CN')),
                          ),
                          ariaLabel: '把这条投稿记录关联到一本书',
                          style: { minWidth: '96px' },
                        }),
                      )
                    : null,
                  NW.ui.select({
                    value: chosen,
                    onChange: (value) => mark(row, value),
                    options: SUBMIT_STATUS_OPTIONS,
                    ariaLabel: '修改投稿状态',
                    style: { minWidth: '104px' },
                  }),
                  NW.ui.btn({
                    onClick: () => {
                      if (typeof p.onResubmit === 'function') p.onResubmit(row);
                    },
                    children: '重新投稿',
                  }),
                ),
              );
            }),
          ),
        );
      }
    }
    if (error) body.push(h('div', { className: 'nw-lock-error', role: 'alert' }, error));
    if (busy) body.push(h('div', { className: 'nw-inline' }, NW.ui.spinner(busy)));

    return modal(
      '投稿管理',
      h('div', null, body),
      h(
        'div',
        { style: { display: 'flex', gap: '8px' } },
        NW.ui.btn({ onClick: load, disabled: !!busy, children: NW.t('刷新') }),
        closeBtn(p),
      ),
      '760px',
      p.onClose,
    );
  };

  // ========================================================== Journals ======
  /**
   * 期刊库 — the full editable directory (79 built-in entries in R5). Each row
   * shows whether its inbox has been confirmed; editing it persists a delta
   * through `journals.save`, so a later release can still improve the defaults.
   */
  NW.dialogs.Journals = function Journals(props) {
    const p = props || {};
    const [rows, setRows] = useState(null);
    const [query, setQuery] = useState('');
    const [onlyMissing, setOnlyMissing] = useState(false);
    const [editing, setEditing] = useState(null);
    // R32 ②: the row editor works on this array; form.emailRows mirrors it so a
    // plain setForm() elsewhere never loses what the author typed.
    const [emailRows, setEmailRows] = useState([]);
    const [form, setForm] = useState({ name: '', email: '', website: '', wordRange: '', requirements: '', emails: '' });
    const [busy, setBusy] = useState('');
    const [error, setError] = useState('');
    // R7 ②: paste a magazine's 征稿启事 list and land it on the right rows.
    const [importOpen, setImportOpen] = useState(false);
    const [importText, setImportText] = useState('');
    const [importReport, setImportReport] = useState('');
    // R11 ⑦: `editing === NEW_JOURNAL` opens the same form in create mode.
    const NEW_JOURNAL = '\u0000new';

    const load = async () => {
      if (!(NW.io && NW.io.journals && NW.io.journals.list)) {
        setRows([]);
        setError('当前版本不支持期刊库');
        return;
      }
      try {
        const data = await NW.io.journals.list();
        setRows(Array.isArray(data && data.journals) ? data.journals : []);
        setError('');
      } catch (err) {
        setRows([]);
        setError(errText(err, '读取期刊库失败'));
      }
    };

    useEffect(() => {
      load();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const startEdit = (entry) => {
      setEditing(String(entry.id));
      setForm({
        name: String(entry.name || ''),
        email: String(entry.email || ''),
        website: String(entry.website || ''),
        wordRange: String(entry.wordRange || ''),
        requirements: (Array.isArray(entry.requirements) ? entry.requirements : []).join('\n'),
        // R32 ②: the row editor is the only representation of the per-体裁
        // inboxes now; this string is kept empty for older call sites.
        emails: '',
        emailRows: [],
      });
      setEmailRows(variantRowsOf(entry.emails));
    };

    /** R11 ⑦: start a blank record — the id is derived from the name on save. */
    const startCreate = () => {
      setEditing(NEW_JOURNAL);
      setForm({ name: '', email: '', website: '', wordRange: '', requirements: '', emails: '', emailRows: [] });
      setEmailRows([]);
      setError('');
    };

    const setEmailRow = (index, patch) => {
      setEmailRows((prev) => prev.map((row, i) => (i === index ? Object.assign({}, row, patch) : row)));
    };

    const toggleRowGenre = (current, value) =>
      current.indexOf(value) >= 0 ? current.filter((item) => item !== value) : current.concat([value]);

    const addEmailRow = () => {
      setEmailRows((prev) => prev.concat([{ email: '', genres: [], range: '', note: '' }]));
    };

    const removeEmailRow = (index) => {
      setEmailRows((prev) => prev.filter((row, i) => i !== index));
    };

    const saveEdit = async () => {
      const creating = editing === NEW_JOURNAL;
      const entry = creating
        ? { id: '', name: '', aliases: [], genres: {}, requirements: [], emails: [], tags: [] }
        : (rows || []).filter((row) => String(row.id) === String(editing))[0];
      if (!entry) return;
      const name = String(form.name || '').trim();
      if (creating && !name) {
        setError('请填写期刊名称');
        return;
      }
      setBusy('正在保存…');
      setError('');
      try {
        const requirements = String(form.requirements || '')
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean);
        const id = creating
          ? NW.io.journals.newId(name, (rows || []).map((row) => row.id))
          : String(entry.id);
        await NW.io.journals.save([
          Object.assign({}, entry, {
            id: id,
            name: name || String(entry.name || ''),
            email: String(form.email || '').trim(),
            website: String(form.website || '').trim(),
            wordRange: String(form.wordRange || '').trim(),
            requirements: requirements,
            // R32 ②: rows win over the textarea. A row whose address has no
            // '@' is simply not saved — the old pipe grammar dropped the whole
            // line silently, which is how a four-inbox journal ended up with one.
            emails: (Array.isArray(emailRows) ? emailRows : [])
              .map(variantFromRow)
              .filter(Boolean),
            verified: Boolean(String(form.email || '').trim()),
          }),
        ]);
        await load();
        setEditing(null);
        if (typeof p.onToast === 'function') {
          p.onToast(creating ? '已新增期刊《' + name + '》' : '期刊信息已保存', 'ok');
        }
      } catch (err) {
        setError(errText(err, '保存期刊信息失败'));
      } finally {
        setBusy('');
      }
    };

    /**
     * R11 ⑦: delete one journal. A shipped journal is tombstoned on the host so
     * it stays gone, which is why this asks before doing it — there is no undo
     * beyond re-adding a journal with the same name.
     */
    const removeJournal = async (entry) => {
      const name = String((entry && entry.name) || '');
      const ok = await NW.ui.confirm(
        '删除《' + name + '》？删除后不再出现在期刊库与投稿向导里，需要时可以重新新增。',
        { title: '删除期刊', danger: true, okText: '删除' },
      );
      if (!ok) return;
      setBusy('正在删除…');
      setError('');
      try {
        await NW.io.journals.remove(entry.id);
        if (String(editing) === String(entry.id)) setEditing(null);
        await load();
        if (typeof p.onToast === 'function') p.onToast('已删除《' + name + '》', 'ok');
      } catch (err) {
        setError(errText(err, '删除期刊失败'));
      } finally {
        setBusy('');
      }
    };

    const doImport = async (dryRun) => {
      const text = String(importText || '').trim();
      if (!text) {
        setError('请先粘贴「期刊名 | 邮箱」内容');
        return;
      }
      setBusy(dryRun ? '正在校验…' : '正在导入…');
      setError('');
      try {
        const data = await NW.io.journals.importEmails(text, dryRun);
        const updated = Number(data && data.updated) || 0;
        const added = Number(data && data.added) || 0;
        const unmatched = (data && data.unmatched) || [];
        const skipped = (data && data.skipped) || [];
        const lines = [];
        lines.push((dryRun ? '预演：' : '已导入：') + updated + ' 家期刊，新增 ' + added + ' 个分体裁邮箱。');
        if (unmatched.length) {
          lines.push('清单里没有这些刊：' + unmatched.map((row) => row.journal).join('、'));
        }
        if (skipped.length) {
          lines.push('忽略了 ' + skipped.length + ' 行：' + skipped.slice(0, 3).map((row) => '第 ' + row.line + ' 行 ' + row.reason).join('；'));
        }
        setImportReport(lines.join('\n'));
        if (!dryRun) {
          await load();
          if (typeof p.onToast === 'function') p.onToast('已导入 ' + updated + ' 家期刊的邮箱', 'ok');
        }
      } catch (err) {
        setError(errText(err, dryRun ? '校验失败' : '导入邮箱失败'));
      } finally {
        setBusy('');
      }
    };

    const list = Array.isArray(rows) ? rows : [];
    const text = String(query || '').trim().toLowerCase();
    const shown = list.filter((entry) => {
      if (onlyMissing && String(entry.email || '').trim()) return false;
      if (!text) return true;
      const names = [entry.name].concat(Array.isArray(entry.aliases) ? entry.aliases : []).concat(Array.isArray(entry.tags) ? entry.tags : []);
      return names.some((name) => String(name || '').toLowerCase().indexOf(text) >= 0);
    });
    const withEmail = list.filter((entry) => String(entry.email || '').trim()).length;

    const body = [];
    body.push(
      h(
        'div',
        { className: 'nw-journal-toolbar' },
        NW.ui.input({ value: query, placeholder: '搜索期刊名、别名或标签', onChange: (v) => setQuery(v), ariaLabel: '搜索期刊' }),
        NW.ui.btn({
          active: onlyMissing,
          onClick: () => setOnlyMissing((v) => !v),
          children: onlyMissing ? '只看待核对' : '全部期刊',
        }),
        NW.ui.btn({
          active: importOpen,
          onClick: () => {
            setImportOpen((v) => !v);
            setImportReport('');
          },
          children: '批量导入邮箱',
        }),
        // R11 ⑦: the library is now fully editable, not just overridable.
        NW.ui.btn({ kind: 'primary', onClick: startCreate, children: '新增期刊' }),
      ),
    );
    body.push(
      h(
        'p',
        { className: 'nw-hint-block' },
        rows == null
          ? '正在读取…'
          : '共 ' + list.length + ' 家，其中 ' + withEmail + ' 家已收录投稿邮箱。',
      ),
    );

    if (importOpen) {
      body.push(
        h(
          'div',
          { className: 'nw-journal-edit' },
          h('h4', null, '批量导入投稿邮箱'),
          NW.ui.textarea({
            rows: 7,
            value: importText,
            placeholder: '钟山 | zhongs@example.com | 短篇,中篇 | 5000-30000 | 只收现实题材\n钟山 | zscp@example.com | 长篇 | 80000以上',
            onChange: (v) => setImportText(v),
            ariaLabel: '批量导入的邮箱列表',
          }),
          h(
            'div',
            { className: 'nw-inline', style: { gap: '6px', flexWrap: 'wrap', marginTop: '8px' } },
            NW.ui.btn({ onClick: () => doImport(true), disabled: !!busy, children: '先预演一下' }),
            NW.ui.btn({ kind: 'primary', onClick: () => doImport(false), disabled: !!busy, children: '导入' }),
          ),
          importReport
            ? h('pre', { className: 'nw-attach-text', style: { marginTop: '8px', whiteSpace: 'pre-wrap' } }, importReport)
            : null,
        ),
      );
    }

    if (rows == null) {
      body.push(h('div', { className: 'nw-inline' }, NW.ui.spinner('读取期刊库…')));
    } else if (shown.length === 0) {
      body.push(NW.ui.empty('没有匹配的期刊。'));
    } else {
      body.push(
        h(
          'div',
          { className: 'nw-journal-table', role: 'list' },
          shown.slice(0, 200).map((entry) =>
            h(
              'div',
              { key: String(entry.id), className: 'nw-journal-row', role: 'listitem' },
              h(
                'span',
                { className: 'nw-journal-row-main' },
                h('span', { className: 'nw-journal-row-name' }, String(entry.name || '')),
                h(
                  'span',
                  { className: 'nw-journal-row-meta' },
                  String(entry.wordRange || '字数未注明'),
                ),
                // R32: every inbox on its own line — a journal with four
                // addresses used to read as one address plus "另有 3 个", which
                // is exactly the state that made 「只能编辑一个」 believable.
                h(
                  'span',
                  { className: 'nw-journal-mails' },
                  journalMailLines(entry).map((line, lineIndex) =>
                    h(
                      'span',
                      {
                        key: 'mail-' + String(entry.id) + '-' + String(lineIndex),
                        className: 'nw-journal-mail',
                        'data-main': lineIndex === 0 && line.main ? '1' : '0',
                      },
                      h('span', { className: 'nw-journal-mailaddr' }, line.email),
                      line.tags ? h('span', { className: 'nw-journal-mailtags' }, line.tags) : null,
                    ),
                  ),
                ),
              ),
              String(entry.email || '').trim() ? badge(String(entry.verified ? '已核对' : '待核对'), entry.verified ? 'ok' : 'warn') : badge('待核对', 'warn'),
              NW.ui.btn({ onClick: () => startEdit(entry), children: '编辑' }),
              NW.ui.btn({
                kind: 'ghost',
                onClick: () => removeJournal(entry),
                disabled: !!busy,
                title: '删除',
                ariaLabel: '删除《' + String(entry.name || '') + '》',
                children: '删除',
              }),
            ),
          ),
        ),
      );
    }

    if (editing) {
      const creating = editing === NEW_JOURNAL;
      const editingName = creating
        ? String(form.name || '').trim()
        : String(((rows || []).filter((row) => String(row.id) === String(editing))[0] || {}).name || '');
      body.push(
        h(
          'div',
          { className: 'nw-journal-edit' },
          h('h4', null, (creating ? '新增期刊' : '编辑：' + editingName)),
          creating
            ? NW.ui.field({
                label: '期刊名称',
                children: NW.ui.input({
                  value: form.name,
                  placeholder: '例如：青年作家',
                  onChange: (v) => setForm(Object.assign({}, form, { name: v })),
                }),
              })
            : null,
          NW.ui.field({
            label: '默认收稿邮箱',
            children: NW.ui.input({ value: form.email, placeholder: '编辑部收稿邮箱', onChange: (v) => setForm(Object.assign({}, form, { email: v })) }),
          }),
          NW.ui.field({
            label: '官网 / 投稿页',
            children: NW.ui.input({ value: form.website, placeholder: 'https://', onChange: (v) => setForm(Object.assign({}, form, { website: v })) }),
          }),
          NW.ui.field({
            label: '字数区间',
            children: NW.ui.input({ value: form.wordRange, onChange: (v) => setForm(Object.assign({}, form, { wordRange: v })) }),
          }),
          emailRowEditor(emailRows, {
            setRow: setEmailRow,
            addRow: addEmailRow,
            removeRow: removeEmailRow,
            toggleGenre: toggleRowGenre,
          }),
          NW.ui.field({
            label: '投稿要求（每行一条）',
            children: NW.ui.textarea({
              rows: 5,
              value: form.requirements,
              onChange: (v) => setForm(Object.assign({}, form, { requirements: v })),
              ariaLabel: '投稿要求',
            }),
          }),
          h(
            'div',
            { className: 'nw-inline', style: { gap: '6px', flexWrap: 'wrap' } },
            NW.ui.btn({ kind: 'primary', onClick: saveEdit, disabled: !!busy, children: creating ? '新增' : NW.t('保存') }),
            NW.ui.btn({ onClick: () => setEditing(null), disabled: !!busy, children: '取消' }),
            creating
              ? null
              : NW.ui.btn({
                  kind: 'ghost',
                  onClick: () => {
                    const entry = (rows || []).filter((row) => String(row.id) === String(editing))[0];
                    if (entry) removeJournal(entry);
                  },
                  disabled: !!busy,
                  children: '删除这家期刊',
                }),
          ),
        ),
      );
    }

    if (error) body.push(h('div', { className: 'nw-lock-error', role: 'alert' }, error));
    if (busy) body.push(h('div', { className: 'nw-inline' }, NW.ui.spinner(busy)));

    return modal(
      '期刊库',
      h('div', null, body),
      h('div', { style: { display: 'flex', gap: '8px' } }, closeBtn(p)),
      '820px',
      p.onClose,
    );
  };
})();
