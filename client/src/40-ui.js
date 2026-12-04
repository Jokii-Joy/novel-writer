;(() => {
  'use strict';

  NW.CSS_PARTS.push(`
.nw-btn{
  display:inline-flex;align-items:center;justify-content:center;gap:var(--nw-sp-0);
  padding:4px 10px;border-radius:var(--nw-r-control);border:1px solid var(--dsw-alias-border-l1);
  background:transparent;color:var(--dsw-alias-label-primary);font-size:12px;line-height:18px;
  cursor:pointer;white-space:nowrap;font-family:inherit;transition:background var(--nw-dur) ease,border-color var(--nw-dur) ease;
}
.nw-btn:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-border-l2);}
.nw-btn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px;}
.nw-btn:disabled{opacity:.45;cursor:not-allowed;}
.nw-btn[data-kind="primary"]{background:var(--dsw-alias-brand-primary);border-color:transparent;color:var(--nw-on-brand,#fff);}
.nw-btn[data-kind="primary"]:hover:not(:disabled){filter:brightness(1.08);background:var(--dsw-alias-brand-primary);}
.nw-btn[data-kind="danger"]{color:var(--dsw-alias-state-error-primary);border-color:var(--dsw-alias-border-l1);}
.nw-btn[data-kind="danger"]:hover:not(:disabled){background:var(--dsw-alias-state-error-primary);color:#fff;}
.nw-btn[data-kind="ghost"]{border-color:transparent;color:var(--dsw-alias-label-secondary);}
.nw-btn[data-kind="ghost"]:hover:not(:disabled){color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-2);}
.nw-btn[data-kind="icon"]{padding:3px;width:24px;height:24px;border-color:transparent;background:transparent;}
.nw-btn[data-kind="icon"]:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2);}
.nw-btn[data-active="1"]{background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-brand-primary);}

.nw-input,.nw-select,.nw-textarea{
  width:100%;padding:5px 8px;border-radius:var(--nw-r-control);border:1px solid var(--dsw-alias-border-l1);
  background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);
  font-family:inherit;font-size:12px;line-height:18px;outline:none;
}
.nw-input:focus,.nw-select:focus,.nw-textarea:focus{border-color:var(--dsw-alias-brand-primary);}
.nw-textarea{resize:vertical;min-height:64px;}
.nw-select{cursor:pointer;}
.nw-field{display:flex;flex-direction:column;gap:4px;margin-bottom:var(--nw-sp-2);}
.nw-field > label{font-size:var(--nw-fs-tiny);color:var(--dsw-alias-label-secondary);}
.nw-field .nw-hint{font-size:var(--nw-fs-tiny);color:var(--dsw-alias-label-secondary);opacity:.85;}
.nw-inline{display:flex;align-items:center;gap:var(--nw-sp-1);}
.nw-row{display:flex;align-items:center;justify-content:space-between;gap:var(--nw-sp-2);padding:7px 0;
  border-bottom:1px solid var(--dsw-alias-border-l1);}
.nw-row:last-child{border-bottom:none;}
.nw-switch{position:relative;display:inline-block;width:34px;height:19px;flex:0 0 auto;cursor:pointer;}
.nw-switch input{position:absolute;opacity:0;width:100%;height:100%;margin:0;cursor:pointer;}
.nw-switch i{position:absolute;inset:0;border-radius:var(--nw-r-pill);background:var(--dsw-alias-border-l2);transition:background var(--nw-dur);}
.nw-switch i::after{content:'';position:absolute;top:2px;left:2px;width:15px;height:15px;border-radius:50%;
  background:#fff;transition:transform var(--nw-dur);box-shadow:0 1px 2px rgba(0,0,0,.25);}
.nw-switch input:checked + i{background:var(--dsw-alias-brand-primary);}
.nw-switch input:checked + i::after{transform:translateX(15px);}
.nw-switch input:focus-visible + i{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px;}

.nw-modal-mask{position:absolute;inset:0;z-index:var(--nw-z-modal);display:flex;align-items:center;justify-content:center;
  background:rgba(8,10,14,.42);backdrop-filter:blur(1.5px);padding:var(--nw-sp-5);}
.nw-modal{display:flex;flex-direction:column;max-height:100%;width:100%;max-width:560px;
  background:var(--dsw-alias-bg-overlay);border:1px solid var(--dsw-alias-border-l2);border-radius:var(--nw-r-card);
  box-shadow:var(--nw-shadow-3);overflow:hidden;animation:nw-pop var(--nw-dur) ease-out;}
@keyframes nw-pop{from{opacity:0;transform:translateY(6px) scale(.99)}to{opacity:1;transform:none}}
.nw-modal-head{display:flex;align-items:center;gap:var(--nw-sp-1);padding:11px 14px;border-bottom:1px solid var(--dsw-alias-border-l1);}
.nw-modal-head h2{margin:0;font-size:13px;font-weight:600;flex:1;}
.nw-modal-body{padding:var(--nw-sp-4);overflow:auto;flex:1 1 auto;min-height:0;}
.nw-modal-foot{display:flex;align-items:center;justify-content:flex-end;gap:var(--nw-sp-1);padding:10px 14px;
  border-top:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);}
/* R212: 全书搜索的命中列表。每章一条小标题、命中各占一行（一排就是一处），
   整块限高自己滚，免得把对话框撑到看不见页脚。 */
.nw-booklist{margin-top:6px;max-height:min(46vh,360px);overflow-y:auto;
  border:1px solid var(--dsw-alias-border-l1);border-radius:var(--nw-r-control);padding:4px;}
.nw-bookhit-head{position:sticky;top:0;z-index:1;padding:6px 8px 4px;font-size:11px;font-weight:600;
  color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-overlay);}
.nw-bookhit{display:block;width:100%;text-align:left;padding:5px 8px;border:0;border-radius:var(--nw-r-hair);
  background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:1.6;cursor:pointer;}
.nw-bookhit:hover{background:var(--dsw-alias-fill-l1);}
.nw-bookhit:focus-visible{outline:2px solid var(--nw-find-ring);outline-offset:-1px;}
.nw-bookhit-before{color:var(--dsw-alias-label-secondary);}
.nw-bookhit-hit{color:var(--nw-accent);font-weight:600;border-radius:2px;background:var(--nw-find-bg);}
.nw-bookhit-more{padding:2px 8px 6px;font-size:11px;color:var(--dsw-alias-label-secondary);}
/* R207: without an explicit width this band is shrink-to-fit around
   percentage-width children, which resolves to min-content — the toast then
   collapsed to the width of its longest word ("已导出 12 部作品" wrapped into
   two lines). A real width makes one line the default and 520px the ceiling. */
.nw-toast-wrap{position:absolute;left:50%;bottom:44px;transform:translateX(-50%);z-index:var(--nw-z-toast);
  width:min(520px,calc(100% - 48px));display:flex;flex-direction:column;gap:var(--nw-sp-0);align-items:center;pointer-events:none;}
.nw-toast{padding:6px 14px;border-radius:var(--nw-r-pill);font-size:var(--nw-fs-tiny);color:var(--dsw-alias-label-primary);
  background:var(--dsw-alias-bg-overlay);border:1px solid var(--dsw-alias-border-l2);
  box-shadow:var(--nw-shadow-2);animation:nw-toast-in var(--nw-dur) var(--nw-ease,ease-out);max-width:100%;}
.nw-toast[data-kind="ok"]{border-color:var(--dsw-alias-state-success-primary);}
.nw-toast[data-kind="error"]{border-color:var(--dsw-alias-state-error-primary);}
@keyframes nw-toast-in{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
/* R207: 长任务（导出全部、导入多文件）以前只有一句 setBusy 字符串，而那句话
   没有任何地方渲染——点完「导出」界面就静止了，用户不知道在算还是卡死。这条
   悬浮条是唯一会报数的表面：知道总数的显示 done/total，不知道总数的走不定长
   滑动，绝不用假进度骗人。 */
.nw-prog-wrap{position:absolute;left:50%;bottom:52px;transform:translateX(-50%);z-index:var(--nw-z-toast);
  width:min(340px,72%);pointer-events:none;}
.nw-prog{display:flex;flex-direction:column;gap:6px;padding:8px 12px 9px;border-radius:var(--nw-r-control);
  background:var(--dsw-alias-bg-overlay);border:1px solid var(--dsw-alias-border-l2);box-shadow:var(--nw-shadow-2);}
.nw-prog-head{display:flex;align-items:baseline;gap:var(--nw-sp-1);font-size:var(--nw-fs-tiny);
  color:var(--dsw-alias-label-primary);min-width:0;}
.nw-prog-label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.nw-prog-num{margin-left:auto;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums;}
.nw-prog-track{height:3px;border-radius:2px;background:var(--dsw-alias-border-l1);overflow:hidden;}
.nw-prog-fill{display:block;height:100%;width:0;border-radius:2px;background:var(--dsw-alias-brand-primary);
  transition:width 140ms linear;}
.nw-prog-fill[data-indet="1"]{width:40%;animation:nw-prog-run 1.1s ease-in-out infinite;}
@keyframes nw-prog-run{from{transform:translateX(-100%)}to{transform:translateX(260%)}}
@media (prefers-reduced-motion: reduce){
  .nw-prog-fill{transition:none}
  .nw-prog-fill[data-indet="1"]{width:100%;animation:none;opacity:.45}
}
.nw-spin{width:14px;height:14px;border-radius:50%;border:2px solid var(--dsw-alias-border-l2);
  border-top-color:var(--dsw-alias-brand-primary);animation:nw-spin .7s linear infinite;display:inline-block;}
@keyframes nw-spin{to{transform:rotate(360deg)}}
.nw-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:var(--nw-sp-1);
  padding:28px 18px;color:var(--dsw-alias-label-secondary);font-size:12px;text-align:center;height:100%;}
.nw-empty svg{opacity:.5;}
.nw-rowitem{display:flex;align-items:center;gap:var(--nw-sp-1);padding:5px 8px;border-radius:var(--nw-r-control);cursor:pointer;
  color:var(--dsw-alias-label-primary);font-size:12px;min-width:0;}
.nw-rowitem:hover{background:var(--dsw-alias-bg-layer-2);}
.nw-rowitem[data-active="1"]{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-brand-primary);font-weight:600;}
.nw-rowitem .nw-rowmeta{margin-left:auto;font-size:var(--nw-fs-tiny);color:var(--dsw-alias-label-secondary);white-space:nowrap;
  font-variant-numeric:tabular-nums;}
`);

  const cx = (...parts) => parts.filter(Boolean).join(' ');

  function Btn(props) {
    const p = props || {};
    const kind = p.kind || 'default';
    return h(
      'button',
      {
        type: 'button',
        className: cx('nw-btn', p.className),
        'data-kind': kind,
        'data-active': p.active ? '1' : '0',
        title: p.title || undefined,
        'aria-label': p.ariaLabel || p.title || undefined,
        disabled: !!p.disabled,
        onClick: p.disabled ? undefined : p.onClick,
        style: p.style,
      },
      p.children,
    );
  }

  function IconBtn(label, title, onClick, opts) {
    const o = opts || {};
    return h(
      'button',
      {
        type: 'button',
        className: 'nw-btn',
        'data-kind': 'icon',
        title,
        'aria-label': title || label,
        'aria-pressed': o.active ? 'true' : undefined,
        onClick,
        style: o.style,
      },
      h('span', { 'aria-hidden': 'true', style: { fontSize: '13px', lineHeight: 1 } }, label),
    );
  }

  function Field(props) {
    return h(
      'div',
      { className: 'nw-field' },
      props.label ? h('label', null, props.label) : null,
      props.children,
      props.hint ? h('span', { className: 'nw-hint' }, props.hint) : null,
    );
  }

  function Input(props) {
    const p = props || {};
    return h('input', {
      className: cx('nw-input', p.className),
      type: p.type || 'text',
      value: p.value === undefined || p.value === null ? '' : p.value,
      placeholder: p.placeholder,
      style: p.style,
      autoFocus: p.autoFocus,
      disabled: p.disabled,
      spellCheck: false,
      onChange: (ev) => p.onChange && p.onChange(ev.target.value, ev),
      onKeyDown: p.onKeyDown,
      onBlur: p.onBlur,
      'aria-label': p.ariaLabel || p.placeholder,
    });
  }

  function TextArea(props) {
    const p = props || {};
    return h('textarea', {
      className: cx('nw-textarea', p.className),
      value: p.value === undefined || p.value === null ? '' : p.value,
      placeholder: p.placeholder,
      style: p.style,
      rows: p.rows || 4,
      autoFocus: p.autoFocus,
      onChange: (ev) => p.onChange && p.onChange(ev.target.value, ev),
      onKeyDown: p.onKeyDown,
      'aria-label': p.ariaLabel || p.placeholder,
    });
  }

  function Select(props) {
    const p = props || {};
    return h(
      'select',
      {
        className: cx('nw-select', p.className),
        value: p.value === undefined || p.value === null ? '' : p.value,
        style: p.style,
        disabled: p.disabled,
        onChange: (ev) => p.onChange && p.onChange(ev.target.value),
        'aria-label': p.ariaLabel,
      },
      (p.options || []).map((opt) =>
        h('option', { key: String(opt.value), value: opt.value }, opt.label),
      ),
    );
  }

  function Toggle(props) {
    const p = props || {};
    return h(
      'label',
      { className: 'nw-switch', title: p.title },
      h('input', {
        type: 'checkbox',
        checked: !!p.checked,
        onChange: (ev) => p.onChange && p.onChange(ev.target.checked),
        'aria-label': p.label || p.title,
      }),
      h('i', { 'aria-hidden': 'true' }),
    );
  }

  // ---- one Escape closes exactly one dialog ---------------------------------
  // Every dialog listens for Escape on window. Without an owner stack, a confirm
  // opened from inside a dialog closes the dialog underneath (its listener was
  // registered first) while the confirm stays on screen; the resume/delete the
  // confirm was guarding then runs against a component that is already gone.
  // Only the newest modal owns Escape, and the handler is read through a ref so
  // a re-render cannot reorder the stack.
  const escapeStack = [];
  function useEscapeOwner(active, handler) {
    const ref = React.useRef(handler);
    ref.current = handler;
    React.useEffect(() => {
      if (!active) return undefined;
      const id = {};
      escapeStack.push(id);
      const onKey = (ev) => {
        // R227: Esc is also how an IME cancels its candidate window. Swallowing
        // that Esc used to close the dialog and throw away the half-typed word.
        if (ev.isComposing || ev.keyCode === 229) return;
        if (ev.key !== 'Escape' && ev.key !== 'Esc') return;
        if (escapeStack[escapeStack.length - 1] !== id) return;
        ev.preventDefault();
        ev.stopPropagation();
        if (typeof ref.current === 'function') ref.current();
      };
      window.addEventListener('keydown', onKey, true);
      return () => {
        window.removeEventListener('keydown', onKey, true);
        const at = escapeStack.lastIndexOf(id);
        if (at >= 0) escapeStack.splice(at, 1);
      };
    }, [active]);
  }
  NW.useModalEscape = useEscapeOwner;

  // ---- R229/B49: one Tab trap owns the page -------------------------------
  // 每个对话框都往 window 上挂 Tab 捕获。上层对话框打开时，下层还没卸掉，
  // 两个陷阱同时抢 Tab：下层按自己的焦点环把焦点拽回自己框里，用户在上层
  // 怎么按都不动。和 Esc 一样维护一个所有者栈，只有最上层处理 Tab。
  const focusStack = [];

  // ---- R210: 键盘进得去、出得来 -------------------------------------------
  // 以前对话框只是「画在屏幕上」：打开后焦点还留在身后的纸面上，Tab 会一路
  // 走进被蒙住的背景控件，关掉之后焦点掉回 <body>，键盘用户得从页面开头重新
  // 摸一遍。这里只做三件事，但每件都必须有：
  //   1. 打开时把焦点送进框内——正文优先、页脚其次，最后才轮到框自己。
  //      先正文是因为一进来就落在右上角「✕」上，空格键就把对话框关掉了。
  //   2. Tab / Shift+Tab 在框内首尾循环，永远不溜到背景。
  //   3. 关闭时把焦点还给它打开前的那个元素。
  const FOCUSABLE_SELECTOR =
    'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),' +
    'textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

  function focusablesIn(box) {
    if (!box) return [];
    const all = box.querySelectorAll(FOCUSABLE_SELECTOR);
    const out = [];
    for (let i = 0; i < all.length; i += 1) {
      const node = all[i];
      if (node.getAttribute('aria-hidden') === 'true') continue;
      // offsetParent 为 null 也可能是 position:fixed，所以再看有没有盒子。
      if (node.offsetParent === null && node.getClientRects().length === 0) continue;
      out.push(node);
    }
    return out;
  }

  /**
   * R210: Tab 在框里怎么走。
   *
   * 返回要跳去的下标；-1 表示「这次让浏览器自己走」（焦点还在中间，没有越界）。
   * `at` 为 -1 是焦点已经丢到框外了——这种时候一律拽回框内，Shift 从末尾开始。
   */
  function tabTarget(at, count, shift) {
    if (!count) return -1;
    if (at < 0) return shift ? count - 1 : 0;
    if (shift) return at === 0 ? count - 1 : -1;
    return at === count - 1 ? 0 : -1;
  }

  /** R210: 焦点落点——正文 → 页脚 → 框自己。 */
  function firstStopIn(box) {
    const zones = ['.nw-modal-body', '.nw-modal-foot'];
    for (let i = 0; i < zones.length; i += 1) {
      const list = focusablesIn(box.querySelector(zones[i]));
      if (list.length) return list[0];
    }
    return null;
  }

  function useDialogFocus() {
    const boxRef = React.useRef(null);
    React.useEffect(() => {
      const prev = document.activeElement;
      const back = prev && prev !== document.body ? prev : null;
      const id = {};
      focusStack.push(id);
      const box = boxRef.current;
      const first = box ? firstStopIn(box) : null;
      try {
        if (first) first.focus();
        else if (box) {
          box.setAttribute('tabindex', '-1');
          box.focus();
        }
      } catch (err) {
        /* 焦点拿不到也不能让对话框开不出来 */
      }
      const onKey = (ev) => {
        if (focusStack[focusStack.length - 1] !== id) return;
        if (ev.key !== 'Tab' || !boxRef.current) return;
        const list = focusablesIn(boxRef.current);
        if (!list.length) {
          ev.preventDefault();
          return;
        }
        const at = list.indexOf(document.activeElement);
        const to = tabTarget(at, list.length, ev.shiftKey);
        if (to < 0) return;
        ev.preventDefault();
        try {
          list[to].focus();
        } catch (err) {
          /* ignore */
        }
      };
      window.addEventListener('keydown', onKey, true);
      return () => {
        window.removeEventListener('keydown', onKey, true);
        const wasTop = focusStack[focusStack.length - 1] === id;
        const at = focusStack.lastIndexOf(id);
        if (at >= 0) focusStack.splice(at, 1);
        // 只有关闭的时候还在最上层，才把焦点还给打开它的控件；下层随整棵树
        // 一起卸掉时乱还焦点会把焦点丢到仍然开着的对话框外面。
        if (!wasTop) return;
        if (back && back.isConnected && typeof back.focus === 'function') {
          try {
            back.focus();
          } catch (err) {
            /* 背景控件可能已经随视图卸掉了 */
          }
        }
      };
    }, []);
    return boxRef;
  }
  NW.useDialogFocus = useDialogFocus;

  function Modal(props) {
    const p = props || {};
    useEscapeOwner(!!p.onClose, p.onClose);
    const boxRef = useDialogFocus();
    return h(
      'div',
      {
        className: 'nw-modal-mask',
        role: 'presentation',
        onPointerDown: (ev) => {
          if (ev.target === ev.currentTarget && p.onClose) p.onClose();
        },
      },
      h(
        'div',
        {
          ref: boxRef,
          className: 'nw-modal',
          role: 'dialog',
          'aria-modal': 'true',
          'aria-label': p.title,
          style: p.width ? { maxWidth: p.width } : undefined,
        },
        h(
          'div',
          { className: 'nw-modal-head' },
          h('h2', null, p.title),
          // P2-15: IconBtn 是位置参数组件（label,title,onClick），h() 会把一个
          // props 对象当成第一个参数传进去——图标变成对象、onClick 丢失。
          IconBtn('✕', NW.t('关闭'), p.onClose),
        ),
        h('div', { className: 'nw-modal-body' }, p.children),
        p.footer ? h('div', { className: 'nw-modal-foot' }, p.footer) : null,
      ),
    );
  }

  // ---- promise-based prompts are mounted by the App through these hooks ----
  const modalHost = { request: null };
  NW.uiModalHost = modalHost;

  function confirmAsync(text, opts) {
    const o = opts || {};
    return new Promise((resolve) => {
      if (!modalHost.request) {
        resolve(window.confirm(text));
        return;
      }
      modalHost.request({
        kind: 'confirm',
        title: o.title || NW.t('确认删除'),
        text,
        danger: !!o.danger,
        okText: o.okText || NW.t('确定'),
        resolve,
      });
    });
  }

  function promptAsync(opts) {
    const o = typeof opts === 'string' ? { label: opts } : opts || {};
    return new Promise((resolve) => {
      if (!modalHost.request) {
        resolve(window.prompt(o.label || '', o.value || ''));
        return;
      }
      modalHost.request({
        kind: 'prompt',
        title: o.title || NW.t('重命名'),
        label: o.label || '',
        value: o.value || '',
        placeholder: o.placeholder || '',
        multiline: !!o.multiline,
        resolve,
      });
    });
  }

  const toastBus = { push: null };
  NW.uiToastBus = toastBus;

  /**
   * Segmented control (`.nw-seg`). Values are plain strings; the active one is
   * rendered as a primary button so the styles layer can highlight it without a
   * dedicated class.
   */
  function Seg(props) {
    const p = props || {};
    const options = Array.isArray(p.options) ? p.options : [];
    const value = String(p.value == null ? '' : p.value);
    return h(
      'div',
      { className: 'nw-seg', role: 'group', 'aria-label': p.ariaLabel || undefined },
      options.map((opt) =>
        h(
          'button',
          {
            key: String(opt.value),
            type: 'button',
            className: 'nw-btn',
            'data-kind': String(opt.value) === value ? 'primary' : 'ghost',
            'data-active': String(opt.value) === value ? '1' : '0',
            'aria-pressed': String(opt.value) === value ? 'true' : 'false',
            title: opt.title || undefined,
            onClick: p.disabled ? undefined : () => p.onChange && p.onChange(String(opt.value)),
          },
          opt.label,
        ),
      ),
    );
  }

  /**
   * R219：可选字体的清单。R161 起它只住在设置对话框里，可 R219 把阅读页的
   * 字体（`settings.readFontFamily`）搬到了阅读页上方的面板里——面板要给人挑
   * 字，就得在比 95-dialogs.js 更早的地方拿到这份清单，所以提到这里，两个
   * 地方共用同一份（少一份就少一处漂移）。
   *
   * 每条前面的名字是这台机器上真正会命中的那个面——Chrome 报回来的平台字体：
   * Windows 的 KaiTi / FangSong / STSong（华文宋体）都在，所以楷体、仿宋、书宋
   * 放前面就不会被系统替代成黑体；「书宋」这个名字只有装了方正书宋的机器才有，
   * 所以它后面接着 STSong 兜底，没装也还是宋体。
   */
  NW.FONT_PRESETS = [
    { value: '"Noto Serif SC","Source Han Serif SC","Songti SC",serif', label: '宋体' },
    { value: '"书宋","方正书宋_GBK","FZShuSong-Z01S","STSong","Songti SC","SimSun",serif', label: '书宋' },
    { value: '"KaiTi","Kaiti SC","STKaiti","KaiTi_GB2312",serif', label: '楷体' },
    { value: '"FangSong","STFangsong","FangSong_GB2312","仿宋",serif', label: '仿宋' },
    { value: '"LXGW WenKai","KaiTi","Kaiti SC",serif', label: '霞鹜文楷' },
    { value: '"SimHei","Heiti SC","Microsoft YaHei",sans-serif', label: '黑体' },
    { value: 'ui-monospace,SFMono-Regular,Menlo,Consolas,monospace', label: '等宽' },
  ];
  NW.ui = {
    btn: Btn,
    iconBtn: IconBtn,
    field: Field,
    input: Input,
    textarea: TextArea,
    select: Select,
    toggle: Toggle,
    seg: Seg,
    modal: Modal,
    confirm: confirmAsync,
    prompt: promptAsync,
    toast(message, kind) {
      if (toastBus.push) toastBus.push(message, kind || 'info');
      else if (typeof console !== 'undefined') console.log('[novel-writer]', message);
    },
    spinner(label) {
      return h(
        'span',
        { className: 'nw-inline', role: 'status' },
        h('i', { className: 'nw-spin', 'aria-hidden': 'true' }),
        label ? h('span', { className: 'nw-dim' }, label) : null,
      );
    },
    empty(text, extra) {
      return h(
        'div',
        { className: 'nw-empty' },
        h(
          'svg',
          { width: 34, height: 34, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': 'true' },
          h('path', {
            d: 'M4 5.5A1.5 1.5 0 0 1 5.5 4H10l1.6 2H19a1.5 1.5 0 0 1 1.5 1.5v10A1.5 1.5 0 0 1 19 19H5.5A1.5 1.5 0 0 1 4 17.5v-12Z',
            stroke: 'currentColor',
            strokeWidth: 1.4,
          }),
        ),
        h('span', null, text),
        extra || null,
      );
    },
    listRow(props) {
      const p = props || {};
      return h(
        'div',
        {
          className: 'nw-rowitem',
          'data-active': p.active ? '1' : '0',
          role: 'button',
          tabIndex: 0,
          onClick: p.onClick,
          onKeyDown: (ev) => {
            if (ev.key === 'Enter' || ev.key === ' ') {
              ev.preventDefault();
              if (p.onClick) p.onClick(ev);
            }
          },
        },
        p.icon || null,
        h('span', { className: 'nw-nowrap', style: { minWidth: 0 } }, p.title),
        p.meta ? h('span', { className: 'nw-rowmeta' }, p.meta) : null,
        p.actions || null,
      );
    },
    row(props) {
      const p = props || {};
      return h(
        'div',
        { className: 'nw-row' },
        h('span', { style: { fontSize: '12px' } }, p.label),
        p.children,
      );
    },
    shell: NW.Shell,
    statusBar: NW.StatusBar,
    splitter: NW.Splitter,
  };
})();
