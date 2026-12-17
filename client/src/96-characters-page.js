;(() => {
  'use strict';

  const { useState, useEffect, useMemo, useCallback, useRef } = React;
  const { h } = NW;

  // 整屏层：与大纲页同一套「贴在宿主标题栏下面」的铺满方式。
  NW.CSS_PARTS = NW.CSS_PARTS || [];
  NW.CSS_PARTS.push(`
.nw-root.nw-charactering{position:fixed;
  inset:max(var(--nw-chrome-top,0px),var(--dsh-frame-top-clearance,0px),var(--dsh-windows-titlebar-height,0px),var(--dsh-frame-chrome-top,0px)) 0 0 0;
  z-index:900;height:auto;}
`);

  const KIND_LABEL = {
    event: '事件',
    psych: '心理',
    relation: '关系',
    foreshadow: '伏笔',
    item: '道具',
    injury: '伤病',
    other: '其它',
  };
  const KIND_ORDER = ['event', 'psych', 'relation', 'foreshadow', 'item', 'injury', 'other'];
  const LOG_LIMIT = 1000;

  function textOf(value) {
    return String(value == null ? '' : value).trim();
  }

  // ---- R266：列表筛选的三个纯函数 --------------------------------------------
  // 之前这段判定只写在组件里的 `filtered` memo 里，别处（切筛选、重载、新建）
  // 想「选中的人必须留在可见列表里」时没法复用，于是出现了两处不一致：
  //   · 本章筛选为空时左栏写「还没有人物」；
  //   · 右栏却还摊着一个不在本章出场、已被筛掉的选中人物。
  // 抽成纯函数后，列表渲染和「选谁」用同一份判定。
  function chapterHit(row, chapterId) {
    if (!chapterId || !row) return false;
    if (row.profile && String(row.profile.firstChapterId || '') === String(chapterId)) return true;
    if (Array.isArray(row.journal)) {
      return row.journal.some((entry) => String(entry.chapterId || '') === String(chapterId));
    }
    return false;
  }

  function filterHit(row, filter, chapterId) {
    if (!row) return false;
    if (filter === 'scene') return chapterHit(row, chapterId);
    if (filter === 'logged') return Array.isArray(row.journal) && row.journal.length > 0;
    if (filter === 'related') return Array.isArray(row.relations) && row.relations.length > 0;
    return true;
  }

  function rowHay(row) {
    const profile = (row && row.profile) || {};
    return [
      row && row.name,
      row && row.body,
      profile.role,
      profile.faction,
      (profile.aliases || []).join(' '),
      (profile.tags || []).join(' '),
    ].join(' ').toLowerCase();
  }

  function filterRows(rows, filter, query, chapterId) {
    const needle = textOf(query).toLowerCase();
    return (rows || []).filter((row) => {
      if (!filterHit(row, filter, chapterId)) return false;
      return !needle || rowHay(row).indexOf(needle) >= 0;
    });
  }

  /** 左栏「一个人都没有」时那句话：按筛选说清楚是「还没有」还是「这一栏空着」。 */
  function emptyListText(filter, query) {
    if (textOf(query)) return '没有匹配的人物';
    if (filter === 'scene') return '本章还没有出场人物。把档案里的「首次出场」设成本章，或给他记一条本章日志。';
    if (filter === 'logged') return '还没有人物记过日志。';
    if (filter === 'related') return '还没有人物记过关系。';
    return '还没有人物。点右上角「新建人物」。';
  }

  /** 右栏空状态：筛选把整张列表筛空了，不是「还没选人」，得说为什么空。 */
  function emptyMainText(filter) {
    if (filter === 'scene') {
      return {
        title: '这一章还没有出场人物',
        body: '左栏切到「全部」可以看到书里所有人物；给谁记一条本章日志，或在档案里把「首次出场」设成本章，他就会出现在这里。',
      };
    }
    if (filter === 'logged') {
      return {
        title: '还没有人物记过日志',
        body: '左栏切到「全部」，选中一个人物，在「人物日志」里点「＋ 记一条」。',
      };
    }
    if (filter === 'related') {
      return {
        title: '还没有人物记过关系',
        body: '左栏切到「全部」，选中一个人物，在「人物关系」里点「＋ 记一条关系」。',
      };
    }
    return {
      title: '选一个人物',
      body: '左边是这本书里所有人物。选中后，档案、关系和日志都在这一页。',
    };
  }

  function splitList(value) {
    return textOf(value)
      .split(/[、,，;；\s]+/)
      .map((one) => one.trim())
      .filter(Boolean);
  }

  function msgOf(err, fallback) {
    if (NW.errText) return NW.errText(err, fallback);
    const raw = err && err.message ? String(err.message) : String(err || '');
    return raw || fallback || '操作失败';
  }

  /** 章节名统一出口：标题自带「第N章」时不再叠一层。 */
  function chapName(row) {
    if (!row) return '章节已删除';
    if (NW.chapterLabel) return NW.chapterLabel(row, Number(row.index) || 0);
    return '第' + (Number(row.index) || 0) + '章 · ' + String(row.title || '');
  }

  /** 头像底色固定下来，同一个人翻页、重开都不会换色。 */
  function toneOf(name) {
    const s = textOf(name);
    let sum = 0;
    for (let i = 0; i < s.length; i += 1) sum = (sum * 31 + s.charCodeAt(i)) % 997;
    return String(sum % 6);
  }

  /** 档案表单是否动过：用来挡「改了一半直接切人」。 */
  function profileEqual(editing, row) {
    if (!editing || !row) return true;
    const profile = row.profile || {};
    const norm = (value) => textOf(value);
    return norm(editing.name) === norm(row.name)
      && norm(editing.body) === norm(row.body)
      && norm(editing.role) === norm(profile.role)
      && norm(editing.faction) === norm(profile.faction)
      && norm(editing.aliases).replace(/[、,，;；\s]+/g, '') === (profile.aliases || []).join('').replace(/[、,，;；\s]+/g, '')
      && norm(editing.tags).replace(/[、,，;；\s]+/g, '') === (profile.tags || []).join('').replace(/[、,，;；\s]+/g, '')
      && String(editing.firstChapterId || '') === String(profile.firstChapterId || '');
  }

  function fmtDay(at) {
    const n = Number(at);
    if (!Number.isFinite(n) || n <= 0) return '未记时间';
    const d = new Date(n);
    const now = new Date();
    const sameYear = d.getFullYear() === now.getFullYear();
    return (sameYear ? '' : d.getFullYear() + '年')
      + (d.getMonth() + 1) + '月' + d.getDate() + '日';
  }

  function fmtClock(at) {
    const n = Number(at);
    if (!Number.isFinite(n) || n <= 0) return '';
    const d = new Date(n);
    const pad = (v) => (v < 10 ? '0' + v : String(v));
    return pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function toLocalInput(ms) {
    const n = Number(ms);
    const d = new Date(Number.isFinite(n) && n > 0 ? n : Date.now());
    const pad = (v) => (v < 10 ? '0' + v : String(v));
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())
      + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function fromLocalInput(value) {
    const t = Date.parse(String(value || ''));
    return Number.isFinite(t) ? t : Date.now();
  }

  function initials(name) {
    const s = textOf(name);
    return s ? s.slice(0, 1) : '人';
  }

  /**
   * C2 · 人物档案整屏页。
   *
   * 三栏：人物列表 / 档案与关系 / 日志时间轴。数据仍然全部走 lore 行
   * （profile / relations / journal），页面只读写既有的 DB API，不另造存储。
   *
   * `focusChapterId` 是从某一章编辑页进来时带的那一章：列表可以一键筛
   * 「本章出场」，新日志默认就记在这一章上。
   */
  NW.CharactersPage = function CharactersPage(props) {
    const p = props || {};
    const novelId = String(p.novelId || (p.dialog && p.dialog.novelId) || '');
    const focusChapterId = p.focusChapterId == null ? '' : String(p.focusChapterId);

    const [rows, setRows] = useState(null); // null = 读取中
    const [chapters, setChapters] = useState(Array.isArray(p.chapters) ? p.chapters : []);
    const [selectedId, setSelectedId] = useState('');
    // G8: 异步操作把它发起时的选中记下来；响应回来先核对，旧人物的一律丢弃。
    // selectSeq 让「A → B → 又回到 A」时，第一次 A 的迟到响应也不会被当成当前。
    const selectedIdRef = useRef('');
    const selectSeqRef = useRef(0);
    const selectPerson = useCallback((next) => {
      const id = next == null ? '' : String(next);
      if (selectedIdRef.current !== id) selectSeqRef.current += 1;
      selectedIdRef.current = id;
      setSelectedId(id);
    }, []);
    const isCurrentSelection = useCallback((id, seq) => (
      selectedIdRef.current === String(id) && selectSeqRef.current === seq
    ), []);
    const [journals, setJournals] = useState(null);
    const [outlines, setOutlines] = useState([]);
    const [query, setQuery] = useState('');
    const [filter, setFilter] = useState(focusChapterId ? 'scene' : 'all');
    const [kindFilter, setKindFilter] = useState('all');
    const [chapterFilter, setChapterFilter] = useState('all');
    const [editing, setEditing] = useState(null);
    const [relDraft, setRelDraft] = useState(null);
    const [logDraft, setLogDraft] = useState(null);
    const [busy, setBusy] = useState('');
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [freshLogId, setFreshLogId] = useState('');

    const chapterById = useMemo(() => {
      const map = new Map();
      chapters.forEach((row, index) => {
        if (row && row.id != null) map.set(String(row.id), Object.assign({}, row, { index: index + 1 }));
      });
      return map;
    }, [chapters]);

    const selected = useMemo(
      () => (rows || []).filter((row) => String(row.id) === String(selectedId))[0] || null,
      [rows, selectedId],
    );
    const dirty = !!editing && !!selected && !profileEqual(editing, selected);

    const confirmDiscard = useCallback(async () => {
      if (!dirty) return true;
      return NW.ui.confirm('档案改过还没保存，离开就会丢掉这些修改。', {
        title: '放弃未保存的修改？',
        danger: true,
        okText: '放弃修改',
      });
    }, [dirty]);

    const toast = useCallback((message, tone) => {
      setNotice(message || '');
      if (typeof p.onToast === 'function') p.onToast(message, tone || 'ok');
    }, [p.onToast]);

    const loadRows = useCallback(async (keepId, override) => {
      const [lore, chs, outlineRows] = await Promise.all([
        NW.db.listLore(novelId),
        NW.db.listChapters(novelId).catch(() => []),
        NW.db.listOutlines
          ? NW.db.listOutlines(novelId, { enrich: true }).catch(() => [])
          : [],
      ]);
      const people = (lore || []).filter((row) => row && row.kind === 'character');
      setRows(people);
      setChapters(Array.isArray(chs) ? chs : []);
      setOutlines(Array.isArray(outlineRows) ? outlineRows : []);
      // R266：选中的人必须留在「当前筛选看得到的列表」里。保留不住 keepId 时落到
      // 这份列表的第一个（从某章进来时，本章筛选下第一个就是本章出场的人）；
      // 一个都没有就交回空串——右栏回到空状态，不再指着被筛掉的人。
      const f = override && override.filter != null ? override.filter : filter;
      const q = override && override.query != null ? override.query : query;
      const shown = filterRows(people, f, q, focusChapterId);
      const want = keepId == null ? selectedId : String(keepId);
      const hit = want ? shown.filter((row) => String(row.id) === want)[0] : null;
      if (hit) return String(hit.id);
      return shown.length ? String(shown[0].id) : '';
    }, [novelId, selectedId, focusChapterId, filter, query]);

    useEffect(() => {
      let alive = true;
      (async () => {
        try {
          const id = await loadRows('');
          if (!alive) return;
          selectPerson(id);
        } catch (err) {
          if (alive) {
            setRows([]);
            setError(msgOf(err, '读取人物档案失败'));
          }
        }
      })();
      return () => { alive = false; };
      // 只跟书走：换书才重读；selectedId 的变化不该触发整表重载。
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [novelId]);

    useEffect(() => {
      let alive = true;
      if (!selectedId) {
        setJournals([]);
        return () => { alive = false; };
      }
      setJournals(null);
      NW.db.listJournals(selectedId)
        .then((list) => { if (alive) setJournals(Array.isArray(list) ? list : []); })
        .catch((err) => {
          if (!alive) return;
          setJournals([]);
          setError(msgOf(err, '读取人物日志失败'));
        });
      return () => { alive = false; };
    }, [selectedId]);

    useEffect(() => {
      const onKey = (ev) => {
        if (!ev || ev.key !== 'Escape') return;
        // G8: 保存/删除还在飞的时候不许用 Esc 切走档案或丢掉编辑态。
        if (busy) return;
        const tag = String((ev.target && ev.target.tagName) || '').toUpperCase();
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        if (logDraft) { setLogDraft(null); return; }
        if (relDraft) { setRelDraft(null); return; }
        if (editing) {
          if (!dirty) { setEditing(null); return; }
          confirmDiscard().then((ok) => { if (ok) setEditing(null); });
          return;
        }
        if (typeof p.onClose === 'function') p.onClose();
      };
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
    }, [logDraft, relDraft, editing, dirty, confirmDiscard, p.onClose, busy]);

    useEffect(() => {
      if (!freshLogId) return undefined;
      const timer = setTimeout(() => {
        const nodes = document.querySelectorAll('.nw-chr-log');
        for (let i = 0; i < nodes.length; i += 1) {
          if (String(nodes[i].getAttribute('data-log-id') || '') === String(freshLogId)) {
            try { nodes[i].scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (err) { /* 老内核忽略平滑 */ }
            break;
          }
        }
        setFreshLogId('');
      }, 60);
      return () => clearTimeout(timer);
    }, [freshLogId, journals]);

    const localChapterOptions = [{ value: '', label: '未关联章节' }].concat(
      chapters
        .slice()
        .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0))
        .map((row) => ({
          value: String(row.id),
          label: chapName(chapterById.get(String(row.id)) || row),
        })),
    );
    const outlineOptions = [{ value: '', label: '不关联大纲' }].concat(
      (outlines || []).map((row) => ({ value: String(row.id), label: String(row.title || '未命名节点') })),
    );
    const outlineById = useMemo(() => {
      const map = new Map();
      (outlines || []).forEach((row) => map.set(String(row.id), row));
      return map;
    }, [outlines]);

    const inChapter = useCallback((row) => chapterHit(row, focusChapterId), [focusChapterId]);

    const filtered = useMemo(
      () => filterRows(rows, filter, query, focusChapterId),
      [rows, filter, query, focusChapterId],
    );

    const logCount = useCallback((row) => (
      row && Array.isArray(row.journal) ? row.journal.length : 0
    ), []);

    const openRow = async (row) => {
      if (!row) return;
      // G8: busy 期间不许切人——否则旧人物的保存响应会落到新人物身上。
      if (busy) return;
      if (editing && !(await confirmDiscard())) return;
      selectPerson(String(row.id));
      setEditing(null);
      setRelDraft(null);
      setLogDraft(null);
      setError('');
    };

    const closePage = async () => {
      if (editing && !(await confirmDiscard())) return;
      if (typeof p.onClose === 'function') p.onClose();
    };

    /**
     * R266：切筛选（全部 / 本章 / 有日志 / 有关系）时，把选中一起带走。
     * 右栏显示的人必须在左栏列表里：新筛选下还看得见他就留着他，看不见就落到
     * 新列表第一个；新列表为空就清空选中，右栏给出对应的空状态说明。
     * 档案改到一半（dirty）先问一句；正在写的日志 / 关系草稿随之收起。
     */
    const applyFilter = async (nextFilter) => {
      if (busy || nextFilter === filter) return;
      if (editing && dirty) {
        const ok = await confirmDiscard();
        if (!ok) return;
      }
      setError('');
      if (editing) setEditing(null);
      if (relDraft) setRelDraft(null);
      if (logDraft) setLogDraft(null);
      setFilter(nextFilter);
      const nextList = filterRows(rows, nextFilter, query, focusChapterId);
      const keep = nextList.some((row) => String(row.id) === String(selectedId));
      selectPerson(keep ? selectedId : (nextList.length ? String(nextList[0].id) : ''));
    };

    /**
     * R266：搜索词把选中的人筛出可见列表时，也把选中带走（含清空搜索）。
     * 切筛选走 applyFilter（会先问一句未保存的档案）；搜索是逐字触发的，这里不弹框：
     * 正在改档案 / 正在写日志、关系草稿时不动选中（免得打字把草稿顶掉），
     * 其余情况一律「右栏的人必须在左栏看得见」：有匹配就选第一个，没匹配就清空。
     */
    useEffect(() => {
      if (rows == null) return;
      if (editing && dirty) return;
      if (logDraft || relDraft) return;
      if (selectedId && filtered.some((row) => String(row.id) === String(selectedId))) return;
      const next = filtered.length ? String(filtered[0].id) : '';
      if (next === String(selectedId)) return;
      if (editing) setEditing(null);
      selectPerson(next);
    }, [filtered, rows, selectedId, editing, dirty, logDraft, relDraft, selectPerson]);

    const jumpLogs = () => {
      const el = document.querySelector('.nw-chr-logs');
      if (el && el.scrollIntoView) {
        try { el.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (err) { /* 忽略 */ }
      }
    };

    const startNew = async () => {
      if (busy) return;
      if (editing && !(await confirmDiscard())) return;
      setBusy('新建中…');
      setError('');
      try {
        // R266：新人物默认就落在当前这一章（档案里预填了「首次出场」= 本章），
        // 落盘时也一并写进去——否则「本章」筛选下新建的人不进列表，右栏却要他。
        const row = await NW.db.createLore({
          novelId: novelId,
          name: '新人物',
          kind: 'character',
          body: '',
          profile: focusChapterId ? { firstChapterId: focusChapterId } : undefined,
        });
        if (!row) throw new Error('没能新建人物');
        // 当前筛选 / 搜索把新人物挡住时（比如停在「有日志」「有关系」上），退回
        // 「全部」并清空搜索，保证这张新档案看得见、选得中。
        const needle = textOf(query).toLowerCase();
        const visibleNow = filterHit(row, filter, focusChapterId)
          && (!needle || rowHay(row).indexOf(needle) >= 0);
        if (!visibleNow) {
          setFilter('all');
          setQuery('');
        }
        const id = await loadRows(row.id, visibleNow ? null : { filter: 'all', query: '' });
        selectPerson(id || String(row.id));
        setEditing({
          name: '新人物',
          body: '',
          role: '',
          faction: '',
          aliases: '',
          tags: '',
          firstChapterId: focusChapterId || '',
        });
        toast('已新建人物，填好档案后保存');
      } catch (err) {
        setError(msgOf(err, '新建人物失败'));
      } finally {
        setBusy('');
      }
    };

    const startEdit = () => {
      if (!selected) return;
      const profile = selected.profile || {};
      setEditing({
        name: String(selected.name || ''),
        body: String(selected.body || ''),
        role: String(profile.role || ''),
        faction: String(profile.faction || ''),
        aliases: (profile.aliases || []).join('、'),
        tags: (profile.tags || []).join('、'),
        firstChapterId: profile.firstChapterId ? String(profile.firstChapterId) : '',
      });
      setError('');
    };

    const saveEdit = async () => {
      if (!selected || !editing || busy) return;
      const name = textOf(editing.name);
      if (!name) {
        setError('人物名字不能为空');
        return;
      }
      setBusy('保存中…');
      setError('');
      try {
        const profile = {
          role: textOf(editing.role),
          faction: textOf(editing.faction),
          aliases: splitList(editing.aliases),
          tags: splitList(editing.tags),
          firstChapterId: editing.firstChapterId ? String(editing.firstChapterId) : null,
        };
        await NW.db.updateLore(selected.id, {
          name: name,
          body: String(editing.body || ''),
          kind: 'character',
          profile: profile,
        });
        await loadRows(selected.id);
        setEditing(null);
        toast('档案已保存');
      } catch (err) {
        setError(msgOf(err, '保存人物档案失败'));
      } finally {
        setBusy('');
      }
    };

    const removeCharacter = async () => {
      if (!selected || busy) return;
      const ok = await NW.ui.confirm(
        '删除「' + String(selected.name || '') + '」？他/她的档案、关系和 '
          + logCount(selected) + ' 条日志都会一起删掉，无法恢复。',
        { title: '删除人物', danger: true },
      );
      if (!ok) return;
      setBusy('删除中…');
      setError('');
      try {
        await NW.db.deleteLore(selected.id);
        const id = await loadRows('');
        selectPerson(id);
        setEditing(null);
        toast('人物已删除');
      } catch (err) {
        setError(msgOf(err, '删除人物失败'));
      } finally {
        setBusy('');
      }
    };

    const startLog = (entry) => {
      if (!selected) return;
      if (!entry && Array.isArray(journals) && journals.length >= LOG_LIMIT) {
        setError('日志已满 ' + LOG_LIMIT + ' 条，请先删掉一些');
        return;
      }
      setError('');
      setLogDraft(entry
        ? {
            id: entry.id,
            at: Number(entry.at) > 0 ? toLocalInput(entry.at) : '',
            chapterId: entry.chapterId ? String(entry.chapterId) : '',
            outlineId: entry.outlineId ? String(entry.outlineId) : '',
            kind: entry.kind || 'event',
            people: (entry.people || []).join('、'),
            tags: (entry.tags || []).join('、'),
            text: String(entry.text || ''),
          }
        : {
            id: '',
            at: '',
            chapterId: focusChapterId || '',
            outlineId: '',
            kind: 'event',
            people: String(selected.name || ''),
            tags: '',
            text: '',
          });
    };

    const saveLog = async () => {
      if (!selected || !logDraft || busy) return;
      const text = textOf(logDraft.text);
      if (!text) {
        setError('日志内容不能为空');
        return;
      }
      // G8: 发起前记下「写的是谁、哪一次选中」。await 回来若已换人（或换走又选回
      // 同一个人），旧请求带回来的列表/编辑态一律丢弃，不能盖到当前人物上。
      const ownerId = String(selected.id);
      const seq = selectSeqRef.current;
      const draft = logDraft;
      setBusy('保存中…');
      setError('');
      try {
        const atText = textOf(logDraft.at);
        const payload = {
          // 空 = 不记故事内时间（0），而不是偷偷写成「现在」。
          at: atText ? fromLocalInput(atText) : 0,
          chapterId: logDraft.chapterId ? String(logDraft.chapterId) : null,
          outlineId: logDraft.outlineId ? String(logDraft.outlineId) : null,
          kind: logDraft.kind || 'event',
          people: splitList(logDraft.people),
          tags: splitList(logDraft.tags),
          text: text,
        };
        let savedId = logDraft.id;
        if (logDraft.id) await NW.db.updateJournal(selected.id, logDraft.id, payload);
        else {
          const added = await NW.db.addJournal(selected.id, payload);
          savedId = added && added.id ? added.id : '';
        }
        if (!isCurrentSelection(ownerId, seq)) return;
        // 只收起刚保存的那一份草稿；期间若又起了新草稿，不去动它。
        setLogDraft((prev) => (prev === draft ? null : prev));
        const list = await NW.db.listJournals(ownerId);
        if (!isCurrentSelection(ownerId, seq)) return;
        setJournals(Array.isArray(list) ? list : []);
        if (savedId) setFreshLogId(String(savedId));
        await loadRows(ownerId);
        if (!isCurrentSelection(ownerId, seq)) return;
        toast('日志已保存');
      } catch (err) {
        if (isCurrentSelection(ownerId, seq)) setError(msgOf(err, '保存人物日志失败'));
      } finally {
        setBusy('');
      }
    };

    const removeLog = async (entry) => {
      if (!selected || !entry || busy) return;
      const ok = await NW.ui.confirm('删掉这条日志？', { title: '删除日志', danger: true });
      if (!ok) return;
      // G8: 同上，旧人物/上一次选中的删除响应不许改当前人物的列表。
      const ownerId = String(selected.id);
      const seq = selectSeqRef.current;
      setBusy('删除中…');
      setError('');
      try {
        await NW.db.deleteJournal(ownerId, entry.id);
        if (!isCurrentSelection(ownerId, seq)) return;
        const list = await NW.db.listJournals(ownerId);
        if (!isCurrentSelection(ownerId, seq)) return;
        setJournals(Array.isArray(list) ? list : []);
        await loadRows(ownerId);
      } catch (err) {
        if (isCurrentSelection(ownerId, seq)) setError(msgOf(err, '删除日志失败'));
      } finally {
        setBusy('');
      }
    };

    const addRelation = async () => {
      if (!selected || !relDraft || busy) return;
      if (!relDraft.targetId) {
        setError('先选一个要关联的人物');
        return;
      }
      setBusy('保存中…');
      setError('');
      try {
        await NW.db.addCharacterRelation(selected.id, {
          targetId: relDraft.targetId,
          label: textOf(relDraft.label) || '关系',
          note: textOf(relDraft.note),
          sinceChapterId: relDraft.sinceChapterId ? String(relDraft.sinceChapterId) : null,
        });
        await loadRows(selected.id);
        setRelDraft(null);
        toast('关系已记录');
      } catch (err) {
        setError(msgOf(err, '保存人物关系失败'));
      } finally {
        setBusy('');
      }
    };

    const removeRelation = async (relation) => {
      if (!selected || !relation || busy) return;
      const target = (rows || []).filter((row) => String(row.id) === String(relation.targetId))[0];
      const ok = await NW.ui.confirm(
        '删掉与「' + String((target && target.name) || '未知人物') + '」的这条关系？',
        { title: '删除关系', danger: true },
      );
      if (!ok) return;
      setBusy('删除中…');
      setError('');
      try {
        await NW.db.deleteCharacterRelation(selected.id, relation.id);
        await loadRows(selected.id);
      } catch (err) {
        setError(msgOf(err, '删除人物关系失败'));
      } finally {
        setBusy('');
      }
    };

    const jumpChapter = async (chapterId) => {
      if (!chapterId || typeof p.onSelectChapter !== 'function') return;
      if (busy) {
        toast('还在保存，请稍候再跳转', 'warn');
        return;
      }
      // G4: 离开档案页前先过 confirmDiscard；用户点取消就原地不动。
      if (!(await confirmDiscard())) return;
      // 日志里存的是字符串 id；IndexedDB 的章节键可能是数字，必须换回原始键。
      const row = chapterById.get(String(chapterId));
      // G4: onSelectChapter 可能是异步的（先 flush 当前章），等它真正完成再关页；
      // 返回 false 或抛错说明没切成，留在档案页，不能把没保存的修改带走。
      let ok = true;
      try {
        const res = await p.onSelectChapter(row ? row.id : chapterId);
        if (res === false) ok = false;
      } catch (err) {
        ok = false;
        toast(msgOf(err, '打开章节失败'), 'warn');
      }
      if (!ok) return;
      if (typeof p.onClose === 'function') p.onClose();
    };

    const jumpOutline = async (outlineId) => {
      if (busy) {
        toast('还在保存，请稍候再跳转', 'warn');
        return;
      }
      const node = outlineById.get(String(outlineId));
      if (!node) {
        toast('这个大纲节点已被删除', 'warn');
        return;
      }
      if (node.chapterId) {
        await jumpChapter(node.chapterId);
        return;
      }
      toast('「' + String(node.title || '这个节点') + '」还没绑定章节', 'warn');
    };

    const selectOptions = [{ value: '', label: '未指定' }].concat(
      chapters
        .slice()
        .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0))
        .map((row, index) => ({
          value: String(row.id),
          label: chapName(Object.assign({}, row, { index: index + 1 })),
        })),
    );

    const targetOptions = [{ value: '', label: '选一个人物…' }].concat(
      (rows || [])
        .filter((row) => !selected || String(row.id) !== String(selected.id))
        .map((row) => ({ value: String(row.id), label: String(row.name || '') })),
    );

    const currentChapter = chapterById.get(focusChapterId) || null;
    const totalLogs = (journals || []).length;
    const appearances = (() => {
      if (!selected) return [];
      const seen = new Map();
      const note = (chapterId, delta) => {
        if (!chapterId) return;
        const key = String(chapterId);
        seen.set(key, (seen.get(key) || 0) + delta);
      };
      const profile = selected.profile || {};
      if (profile.firstChapterId) note(profile.firstChapterId, 0);
      (selected.journal || []).forEach((entry) => note(entry.chapterId, 1));
      return Array.from(seen.entries())
        .map((pair) => ({ chapter: chapterById.get(pair[0]), count: pair[1] }))
        .filter((row) => row.chapter)
        .sort((a, b) => a.chapter.index - b.chapter.index);
    })();
    const incoming = selected
      ? (rows || []).reduce((out, row) => {
          if (String(row.id) === String(selected.id)) return out;
          (row.relations || []).forEach((rel) => {
            if (String(rel.targetId) === String(selected.id)) out.push({ from: row, rel: rel });
          });
          return out;
        }, [])
      : [];

    const filterCounts = {
      all: (rows || []).length,
      scene: (rows || []).filter((row) => inChapter(row)).length,
      logged: (rows || []).filter((row) => Array.isArray(row.journal) && row.journal.length > 0).length,
      related: (rows || []).filter((row) => Array.isArray(row.relations) && row.relations.length > 0).length,
    };

    // ---------------------------------------------------------------- 左栏 ---
    const rail = h(
      'aside',
      { className: 'nw-chr-rail' },
      h(
        'div',
        { className: 'nw-chr-railhead' },
        h('div', { className: 'nw-chr-eyebrow' }, '人物'),
        h(
          'span',
          { className: 'nw-chr-count' },
          rows != null && filtered.length !== rows.length
            ? filtered.length + ' / ' + rows.length
            : String((rows || []).length),
        ),
      ),
      h(
        'div',
        { className: 'nw-chr-search' },
        NW.icon('search', { size: 14 }),
        h('input', {
          className: 'nw-chr-input nw-chr-searchinput',
          value: query,
          placeholder: '搜名字、身份、别名…',
          'aria-label': '搜索人物',
          spellCheck: false,
          onChange: (ev) => setQuery(ev.target.value),
        }),
      ),
      h(
        'div',
        { className: 'nw-chr-filters', role: 'tablist' },
        [
          { value: 'all', label: '全部' },
          { value: 'scene', label: '本章' },
          { value: 'logged', label: '有日志' },
          { value: 'related', label: '有关系' },
        ].map((opt) => h(
          'button',
          {
            key: opt.value,
            type: 'button',
            role: 'tab',
            className: 'nw-chr-filter',
            'data-on': filter === opt.value ? '1' : '0',
            'aria-selected': filter === opt.value ? 'true' : 'false',
            onClick: () => { applyFilter(opt.value); },
          },
          opt.label,
          h('span', { className: 'nw-chr-filternum' }, filterCounts[opt.value]),
        )),
      ),
      h(
        'div',
        { className: 'nw-chr-list', role: 'list' },
        rows == null
          ? h('div', { className: 'nw-chr-dim' }, '读取中…')
          : filtered.length === 0
            ? h('div', { className: 'nw-chr-dim' }, emptyListText(filter, query))
            : filtered.map((row) => {
                const profile = row.profile || {};
                const scene = inChapter(row);
                return h(
                  'button',
                  {
                    key: row.id,
                    type: 'button',
                    role: 'listitem',
                    className: 'nw-chr-item',
                    'data-on': String(row.id) === String(selectedId) ? '1' : '0',
                    onClick: () => openRow(row),
                  },
                  h('span', { className: 'nw-chr-avatar', 'data-size': 'sm', 'data-tone': toneOf(row.name) }, initials(row.name)),
                  h(
                    'span',
                    { className: 'nw-chr-itemmain' },
                    h('span', { className: 'nw-chr-itemname' }, String(row.name || '')),
                    h(
                      'span',
                      { className: 'nw-chr-itemmeta' },
                      [textOf(profile.role), textOf(profile.faction)].filter(Boolean).join(' · ') || '未填身份',
                    ),
                  ),
                  h(
                    'span',
                    { className: 'nw-chr-itembadges' },
                    scene ? h('span', { className: 'nw-chr-pill', 'data-tone': 'scene' }, '本章') : null,
                    logCount(row) ? h('span', { className: 'nw-chr-pill' }, logCount(row) + ' 条') : null,
                  ),
                );
              }),
      ),
    );

    // ---------------------------------------------------------------- 中栏 ---
    let main = null;
    if (!selected) {
      // R266：左栏被筛选筛空时，右栏不再是泛泛的「选一个人物」——说清楚是哪一栏
      // 空着、怎么让人物进来（与左栏那句提示同一套口径）。
      const noMatch = rows != null && filtered.length === 0 && !!textOf(query);
      const blank = noMatch
        ? { title: '没有匹配的人物', body: '换个关键词试试；清空搜索框就能看到全部人物。' }
        : ((rows != null && filtered.length === 0) ? emptyMainText(filter) : emptyMainText('all'));
      main = h(
        'section',
        { className: 'nw-chr-main nw-chr-blank' },
        h('div', { className: 'nw-chr-blankicon' }, NW.icon('person', { size: 30 })),
        h('h2', null, blank.title),
        h('p', null, blank.body),
      );
    } else if (editing) {
      main = h(
        'section',
        { className: 'nw-chr-main', 'data-editing': '1' },
        h(
          'div',
          { className: 'nw-chr-edithead' },
          h('div', { className: 'nw-chr-avatar', 'data-size': 'lg', 'data-tone': toneOf(editing.name) }, initials(editing.name)),
          h('div', { className: 'nw-chr-editkicker' }, '编辑人物档案'),
          dirty ? h('span', { className: 'nw-chr-dirty' }, '未保存') : null,
        ),
        h(
          'div',
          { className: 'nw-chr-formgrid' },
          h('div', { className: 'nw-chr-formgroup' }, '基本信息'),
          NW.ui.field({
            label: '姓名',
            children: NW.ui.input({
              value: editing.name,
              placeholder: '例如：沈砚秋',
              onChange: (value) => setEditing(Object.assign({}, editing, { name: value })),
            }),
          }),
          NW.ui.field({
            label: '身份',
            children: NW.ui.input({
              value: editing.role,
              placeholder: '例如：主角 / 师姐 / 掌柜',
              onChange: (value) => setEditing(Object.assign({}, editing, { role: value })),
            }),
          }),
          NW.ui.field({
            label: '阵营 / 归属',
            children: NW.ui.input({
              value: editing.faction,
              placeholder: '例如：青云宗',
              onChange: (value) => setEditing(Object.assign({}, editing, { faction: value })),
            }),
          }),
          NW.ui.field({
            label: '首次出场',
            children: NW.ui.select({
              value: editing.firstChapterId,
              options: selectOptions,
              onChange: (value) => setEditing(Object.assign({}, editing, { firstChapterId: value })),
            }),
          }),
          h('div', { className: 'nw-chr-formgroup' }, '出场与标签 · 顿号分开'),
          NW.ui.field({
            label: '别名',
            hint: '',
            children: NW.ui.input({
              value: editing.aliases,
              placeholder: '阿秋、沈师姐',
              onChange: (value) => setEditing(Object.assign({}, editing, { aliases: value })),
            }),
          }),
          NW.ui.field({
            label: '标签',
            hint: '',
            children: NW.ui.input({
              value: editing.tags,
              placeholder: '寡言、护短、怕水',
              onChange: (value) => setEditing(Object.assign({}, editing, { tags: value })),
            }),
          }),
        ),
        NW.ui.field({
          label: '小传',
          children: h('textarea', {
            className: 'nw-chr-textarea',
            rows: 8,
            value: editing.body,
            placeholder: '出身、说话方式、和谁有旧账、不能碰的底线…',
            onChange: (ev) => setEditing(Object.assign({}, editing, { body: ev.target.value })),
          }),
        }),
        h(
          'div',
          { className: 'nw-chr-formacts' },
          NW.ui.btn({ kind: 'primary', disabled: !!busy, onClick: saveEdit, children: busy || '保存档案' }),
          NW.ui.btn({ disabled: !!busy, onClick: () => setEditing(null), children: '取消' }),
        ),
      );
    } else {
      const profile = selected.profile || {};
      const relations = Array.isArray(selected.relations) ? selected.relations : [];
      const aliases = Array.isArray(profile.aliases) ? profile.aliases : [];
      const tags = Array.isArray(profile.tags) ? profile.tags : [];
      main = h(
        'section',
        { className: 'nw-chr-main' },
        h(
          'header',
          { className: 'nw-chr-profile' },
          h('div', { className: 'nw-chr-avatar', 'data-size': 'lg', 'data-tone': toneOf(selected.name) }, initials(selected.name)),
          h(
            'div',
            { className: 'nw-chr-profilemain' },
            h(
              'div',
              { className: 'nw-chr-nameline' },
              h('h1', null, String(selected.name || '')),
              inChapter(selected)
                ? h('span', { className: 'nw-chr-pill', 'data-tone': 'scene' }, '本章出场')
                : null,
            ),
            h(
              'div',
              { className: 'nw-chr-subline' },
              [textOf(profile.role), textOf(profile.faction)].filter(Boolean).join(' · ') || '还没有填身份',
            ),
            aliases.length
              ? h('div', { className: 'nw-chr-chips' }, aliases.map((one, i) => h('span', { key: i, className: 'nw-chr-chip' }, one)))
              : null,
          ),
          h(
            'div',
            { className: 'nw-chr-profileacts' },
            NW.ui.btn({ onClick: jumpLogs, disabled: !!busy, children: '日志 ' + logCount(selected) }),
            NW.ui.btn({ onClick: startEdit, disabled: !!busy, children: '编辑档案' }),
            NW.ui.btn({ kind: 'danger', onClick: removeCharacter, disabled: !!busy, children: '删除' }),
          ),
        ),
        h(
          'div',
          { className: 'nw-chr-facts' },
          [
            ['身份', textOf(profile.role) || '—'],
            ['阵营', textOf(profile.faction) || '—'],
          ].map((pair) => h(
            'div',
            { key: pair[0], className: 'nw-chr-fact' },
            h('span', null, pair[0]),
            h('strong', null, pair[1]),
          )),
        ),
        tags.length
          ? h('div', { className: 'nw-chr-tags' }, tags.map((one, i) => h('span', { key: i, className: 'nw-chr-tag' }, '#' + one)))
          : null,
        appearances.length
          ? h(
              'div',
              { className: 'nw-chr-appears' },
              h('span', { className: 'nw-chr-appearslabel' }, '出场'),
              appearances.map((row) => h(
                'button',
                {
                  key: row.chapter.id,
                  type: 'button',
                  className: 'nw-chr-appear',
                  title: '跳到' + chapName(row.chapter),
                  onClick: () => jumpChapter(row.chapter.id),
                },
                '第' + row.chapter.index + '章',
                row.count ? h('em', null, row.count + ' 条') : null,
              )),
            )
          : null,
        h(
          'div',
          { className: 'nw-chr-section' },
          h('div', { className: 'nw-chr-sectionhead' }, h('h3', null, '小传')),
          textOf(selected.body)
            ? h('div', { className: 'nw-chr-body' }, String(selected.body).split(/\n{2,}/).map((para, i) => h('p', { key: i }, para)))
            : h('div', { className: 'nw-chr-emptyline' }, '还没有小传。点「编辑档案」写下这个人的底色。'),
        ),
        h(
          'div',
          { className: 'nw-chr-section' },
          h(
            'div',
            { className: 'nw-chr-sectionhead' },
            h('h3', null, '人物关系'),
            h('span', { className: 'nw-chr-secnum' }, relations.length + ' 条'),
            relDraft
              ? null
              : h(
                  'button',
                  {
                    type: 'button',
                    className: 'nw-chr-textbtn',
                    onClick: () => {
                      setRelDraft({ targetId: '', label: '', note: '', sinceChapterId: focusChapterId || '' });
                      setError('');
                    },
                  },
                  '+ 记一条关系',
                ),
          ),
          relations.length === 0 && !relDraft
            ? h('div', { className: 'nw-chr-emptyline' }, '还没有关系。记下「谁和谁是什么」，写到对手戏时不用翻前文。')
            : h(
                'div',
                { className: 'nw-chr-relations' },
                relations.map((rel) => {
                  const target = (rows || []).filter((row) => String(row.id) === String(rel.targetId))[0];
                  const since = rel.sinceChapterId ? chapterById.get(String(rel.sinceChapterId)) : null;
                  return h(
                    'div',
                    { key: rel.id, className: 'nw-chr-rel' },
                    h('span', { className: 'nw-chr-relavatar' }, initials(target && target.name)),
                    h(
                      'div',
                      { className: 'nw-chr-relmain' },
                      h(
                        'div',
                        { className: 'nw-chr-relline' },
                        h('span', { className: 'nw-chr-relfrom' }, String(selected.name || '')),
                        h('span', { className: 'nw-chr-relarrow', 'aria-hidden': 'true' }, '→'),
                        h(
                          'button',
                          {
                            type: 'button',
                            className: 'nw-chr-linkbtn',
                            disabled: !target,
                            onClick: () => target && openRow(target),
                          },
                          target ? String(target.name || '') : '人物已删除',
                        ),
                        h('span', { className: 'nw-chr-rello' }, '：' + String(rel.label || '关系')),
                      ),
                      since ? h('div', { className: 'nw-chr-since' }, '始于 ' + chapName(since)) : null,
                      textOf(rel.note) ? h('p', null, rel.note) : null,
                    ),
                    h(
                      'button',
                      {
                        type: 'button',
                        className: 'nw-chr-iconbtn',
                        title: '删除这条关系',
                        'aria-label': '删除这条关系',
                        onClick: () => removeRelation(rel),
                      },
                      NW.icon('x', { size: 12 }),
                    ),
                  );
                }),
              ),
          relDraft
            ? h(
                'div',
                { className: 'nw-chr-relform' },
                h(
                  'div',
                  { className: 'nw-chr-relformgrid' },
                  NW.ui.select({
                    value: relDraft.targetId,
                    options: targetOptions,
                    ariaLabel: '关联人物',
                    onChange: (value) => setRelDraft(Object.assign({}, relDraft, { targetId: value })),
                  }),
                  NW.ui.input({
                    value: relDraft.label,
                    placeholder: '关系：师父 / 宿敌 / 债主',
                    ariaLabel: '关系',
                    onChange: (value) => setRelDraft(Object.assign({}, relDraft, { label: value })),
                  }),
                  NW.ui.select({
                    value: relDraft.sinceChapterId,
                    options: selectOptions,
                    ariaLabel: '从哪一章开始',
                    onChange: (value) => setRelDraft(Object.assign({}, relDraft, { sinceChapterId: value })),
                  }),
                  NW.ui.input({
                    value: relDraft.note,
                    placeholder: '备注（可不填）',
                    ariaLabel: '关系备注',
                    onChange: (value) => setRelDraft(Object.assign({}, relDraft, { note: value })),
                  }),
                ),
                h(
                  'div',
                  { className: 'nw-chr-relpresets' },
                  ['师父', '宿敌', '债主', '亲属', '旧识'].map((word) => h(
                    'button',
                    {
                      key: word,
                      type: 'button',
                      className: 'nw-chr-chipbtn',
                      'data-on': textOf(relDraft.label) === word ? '1' : '0',
                      onClick: () => setRelDraft(Object.assign({}, relDraft, { label: word })),
                    },
                    word,
                  )),
                ),
                h(
                  'div',
                  { className: 'nw-chr-formacts' },
                  NW.ui.btn({ kind: 'primary', disabled: !!busy || !relDraft.targetId, onClick: addRelation, children: busy || '保存关系' }),
                  NW.ui.btn({ disabled: !!busy, onClick: () => setRelDraft(null), children: '取消' }),
                ),
              )
            : null,
        ),
        incoming.length
          ? h(
              'div',
              { className: 'nw-chr-section' },
              h(
                'div',
                { className: 'nw-chr-sectionhead' },
                h('h3', null, '别人对他的关系'),
                h('span', { className: 'nw-chr-secnum' }, incoming.length + ' 条'),
              ),
              h(
                'div',
                { className: 'nw-chr-incoming' },
                incoming.map((row) => h(
                  'button',
                  {
                    key: row.from.id + ':' + row.rel.id,
                    type: 'button',
                    className: 'nw-chr-incomingrow',
                    title: '打开' + String(row.from.name || ''),
                    onClick: () => openRow(row.from),
                  },
                  h('strong', null, String(row.from.name || '')),
                  h('span', { className: 'nw-chr-relarrow', 'aria-hidden': 'true' }, '→'),
                  h('strong', null, String(selected.name || '')),
                  h('span', { className: 'nw-chr-rello' }, '：' + String(row.rel.label || '关系')),
                  row.rel.sinceChapterId && chapterById.get(String(row.rel.sinceChapterId))
                    ? h('em', null, '始于 ' + chapName(chapterById.get(String(row.rel.sinceChapterId))))
                    : null,
                )),
              ),
            )
          : null,
      );
    }

    // ---------------------------------------------------------------- 右栏 ---
    // C5：按章节顺序讲这个人的经历，而不是按「什么时候记的笔记」。
    const sortedJournals = useMemo(() => {
      const rank = (entry) => {
        const chapter = entry && entry.chapterId ? chapterById.get(String(entry.chapterId)) : null;
        return chapter ? Number(chapter.index) || 0 : 999999;
      };
      const time = (entry) => {
        const n = Number(entry && entry.at);
        return Number.isFinite(n) && n > 0 ? n : Number.POSITIVE_INFINITY;
      };
      return (journals || []).slice().sort((a, b) => {
        const ra = rank(a);
        const rb = rank(b);
        if (ra !== rb) return ra - rb;
        if (ra === 999999) {
          // 都没挂章节：最近记的排前面，仍然能当流水账看。
          return (Number(b.at) || 0) - (Number(a.at) || 0);
        }
        const ta = time(a);
        const tb = time(b);
        if (ta === tb) return (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0);
        return ta < tb ? -1 : 1;
      });
    }, [journals, chapterById]);

    const filteredLogs = sortedJournals.filter((entry) => {
      if (kindFilter !== 'all' && String(entry.kind || 'event') !== kindFilter) return false;
      if (chapterFilter === 'current' && String(entry.chapterId || '') !== focusChapterId) return false;
      if (chapterFilter === 'none' && entry.chapterId) return false;
      if (chapterFilter !== 'all' && chapterFilter !== 'current' && chapterFilter !== 'none' && String(entry.chapterId || '') !== chapterFilter) return false;
      return true;
    });

    const logPanel = h(
      'aside',
      { className: 'nw-chr-logs', 'data-form': logDraft ? '1' : '0', 'data-empty': selected ? '0' : '1' },
      h(
        'div',
        { className: 'nw-chr-logshead' },
        h(
          'div',
          { className: 'nw-chr-logstitle' },
          h('h2', null, '人物日志'),
          h('span', { className: 'nw-chr-count', title: '单人物上限 ' + LOG_LIMIT + ' 条' }, '本人物 ' + totalLogs + ' 条'),
        ),
        h(
          'button',
          {
            type: 'button',
            className: 'nw-chr-addlog',
            disabled: !selected || !!busy,
            onClick: () => startLog(null),
          },
          '+ 记一条',
        ),
      ),
      h(
        'div',
        { className: 'nw-chr-logfilters' },
        NW.ui.select({
          value: kindFilter,
          ariaLabel: '日志类型',
          options: [{ value: 'all', label: '所有类型' }].concat(
            KIND_ORDER.map((key) => ({ value: key, label: KIND_LABEL[key] })),
          ),
          onChange: (value) => setKindFilter(value),
        }),
        NW.ui.select({
          value: chapterFilter,
          ariaLabel: '按章节筛选',
          options: [{ value: 'all', label: '全书' }, { value: 'current', label: '本章' }, { value: 'none', label: '未关联章节' }].concat(
            chapters
              .slice()
              .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0))
              .map((row) => ({ value: String(row.id), label: chapName(chapterById.get(String(row.id)) || row) })),
          ),
          onChange: (value) => setChapterFilter(value),
        }),
      ),
      currentChapter
        ? h('div', { className: 'nw-chr-logcurrent' }, '正在写：' + String(currentChapter.title || '当前章'))
        : null,
      !selected
        ? h('div', { className: 'nw-chr-dim', style: { padding: '18px 2px' } }, '先选一个人物。')
        : journals == null
          ? h('div', { className: 'nw-chr-dim', style: { padding: '18px 2px' } }, '读取日志…')
          : h(
              'div',
              { className: 'nw-chr-timeline', role: 'list' },
              filteredLogs.length === 0
                ? h(
                    'div',
                    { className: 'nw-chr-emptyline', style: { padding: '6px 0 0 18px' } },
                    totalLogs ? '这个筛选下没有日志' : '还没有日志。记下这个人在这一章做了什么。',
                  )
                : filteredLogs.map((entry) => {
                    const chapter = entry.chapterId ? chapterById.get(String(entry.chapterId)) : null;
                    const linked = entry.outlineId ? outlineById.get(String(entry.outlineId)) : null;
                    const kind = String(entry.kind || 'event');
                    return h(
                      'article',
                      { key: entry.id, className: 'nw-chr-log', 'data-kind': kind, 'data-log-id': String(entry.id), role: 'listitem' },
                      h('span', { className: 'nw-chr-logdot', 'aria-hidden': 'true' }),
                      h(
                        'div',
                        { className: 'nw-chr-loghead' },
                        h('span', { className: 'nw-chr-logkind' }, KIND_LABEL[kind] || '事件'),
                        h('span', { className: 'nw-chr-logdate' }, fmtDay(entry.at) + ' ' + fmtClock(entry.at)),
                        chapter
                          ? h(
                              'button',
                              {
                                type: 'button',
                                className: 'nw-chr-logchap',
                                onClick: () => jumpChapter(entry.chapterId),
                              },
                              chapName(chapter),
                            )
                          : h('span', { className: 'nw-chr-logchap', 'data-state': 'none' }, entry.chapterId ? '章节已删' : '未关联章节'),
                        linked
                          ? h(
                              'button',
                              {
                                type: 'button',
                                className: 'nw-chr-logoutline',
                                title: '大纲节点：' + String(linked.title || ''),
                                onClick: () => jumpOutline(entry.outlineId),
                              },
                              NW.icon('list', { size: 10 }),
                              String(linked.title || '大纲节点'),
                            )
                          : null,
                      ),
                      h('p', { className: 'nw-chr-logtext' }, String(entry.text || '')),
                      (entry.people && entry.people.length) || (entry.tags && entry.tags.length)
                        ? h(
                            'div',
                            { className: 'nw-chr-logtags' },
                            (entry.people || []).filter((one) => one && one !== String(selected.name || '')).map((one, i) => h('span', { key: 'p' + i, className: 'nw-chr-logperson' }, one)),
                            (entry.tags || []).map((one, i) => h('span', { key: 't' + i, className: 'nw-chr-logtag' }, '#' + one)),
                          )
                        : null,
                      h(
                        'div',
                        { className: 'nw-chr-logacts' },
                        h('button', { type: 'button', className: 'nw-chr-textbtn', disabled: !!busy, onClick: () => startLog(entry) }, '编辑'),
                        h('button', { type: 'button', className: 'nw-chr-textbtn', 'data-tone': 'danger', disabled: !!busy, onClick: () => removeLog(entry) }, '删除'),
                      ),
                    );
                  }),
            ),
      logDraft
        ? h(
            'div',
            { className: 'nw-chr-logform' },
            h(
              'div',
              { className: 'nw-chr-logformhead' },
              h('strong', null, logDraft.id ? '编辑日志' : '新日志'),
              h(
                'button',
                { type: 'button', className: 'nw-chr-iconbtn', 'aria-label': '关闭日志表单', onClick: () => setLogDraft(null) },
                NW.icon('x', { size: 12 }),
              ),
            ),
            h(
              'div',
              { className: 'nw-chr-logformrow' },
              NW.ui.select({
                value: logDraft.kind,
                ariaLabel: '日志类型',
                options: KIND_ORDER.map((key) => ({ value: key, label: KIND_LABEL[key] })),
                onChange: (value) => setLogDraft(Object.assign({}, logDraft, { kind: value })),
              }),
              NW.ui.select({
                value: logDraft.chapterId,
                ariaLabel: '关联章节',
                options: localChapterOptions,
                onChange: (value) => setLogDraft(Object.assign({}, logDraft, { chapterId: value })),
              }),
            ),
            h(
              'div',
              { className: 'nw-chr-logformrow', 'data-single': '1' },
              h(
                'label',
                { className: 'nw-chr-minifield' },
                h('span', null, '故事内时间（可留空）'),
                NW.ui.input({
                  type: 'datetime-local',
                  value: logDraft.at,
                  ariaLabel: '故事内时间',
                  onChange: (value) => setLogDraft(Object.assign({}, logDraft, { at: value })),
                }),
              ),
            ),
            h(
              'div',
              { className: 'nw-chr-logformrow', 'data-single': '1' },
              h(
                'label',
                { className: 'nw-chr-minifield' },
                h('span', null, '关联大纲节点'),
                NW.ui.select({
                  value: logDraft.outlineId,
                  ariaLabel: '关联大纲节点',
                  options: outlineOptions,
                  onChange: (value) => setLogDraft(Object.assign({}, logDraft, { outlineId: value })),
                }),
              ),
            ),
            h('textarea', {
              className: 'nw-chr-textarea',
              rows: 5,
              maxLength: 1000,
              value: logDraft.text,
              placeholder: '这一章他做了什么、态度怎么变了…',
              'aria-label': '日志内容',
              onChange: (ev) => setLogDraft(Object.assign({}, logDraft, { text: ev.target.value })),
            }),
            h(
              'label',
              { className: 'nw-chr-minifield' },
              h('span', null, '同场人物'),
              NW.ui.input({
                value: logDraft.people,
                placeholder: '用顿号分开',
                ariaLabel: '同场人物',
                onChange: (value) => setLogDraft(Object.assign({}, logDraft, { people: value })),
              }),
            ),
            h(
              'label',
              { className: 'nw-chr-minifield' },
              h('span', null, '标签'),
              NW.ui.input({
                value: logDraft.tags,
                placeholder: '伏笔、承诺、受伤…',
                ariaLabel: '日志标签',
                onChange: (value) => setLogDraft(Object.assign({}, logDraft, { tags: value })),
              }),
            ),
            h(
              'div',
              { className: 'nw-chr-formacts' },
              NW.ui.btn({ kind: 'primary', disabled: !!busy, onClick: saveLog, children: busy || '保存日志' }),
              NW.ui.btn({ disabled: !!busy, onClick: () => setLogDraft(null), children: '取消' }),
            ),
          )
        : null,
    );

    return h(
      'div',
      { className: 'nw-chr', 'data-focus': focusChapterId ? '1' : '0' },
      h(
        'header',
        { className: 'nw-chr-top' },
        h(
          'button',
          {
            type: 'button',
            className: 'nw-chr-back',
            onClick: closePage,
          },
          NW.icon('chevleft', { size: 14 }),
          '回到写作',
        ),
        h(
          'div',
          { className: 'nw-chr-brand' },
          h('span', { className: 'nw-chr-book' }, String(p.novelTitle || '')),
          h('span', { className: 'nw-chr-slash' }, '/'),
          h('strong', null, '人物档案'),
          currentChapter
            ? h('em', null, String(currentChapter.title || '当前章'))
            : null,
        ),
        h(
          'div',
          { className: 'nw-chr-topacts' },
          h('span', { className: 'nw-chr-topcount' }, (rows || []).length + ' 人'),
          NW.ui.btn({ kind: 'primary', disabled: !!busy || !novelId, onClick: startNew, children: '新建人物' }),
          h(
            'button',
            {
              type: 'button',
              className: 'nw-chr-close',
              title: '关闭',
              'aria-label': '关闭人物档案',
              onClick: closePage,
            },
            NW.icon('x', { size: 14 }),
          ),
        ),
      ),
      notice
        ? h('div', { className: 'nw-chr-notice', role: 'status' }, notice, h(
            'button',
            { type: 'button', className: 'nw-chr-iconbtn', 'aria-label': '关闭提示', onClick: () => setNotice('') },
            NW.icon('x', { size: 11 }),
          ))
        : null,
      error
        ? h(
            'div',
            { className: 'nw-chr-error', role: 'alert' },
            NW.icon('warn', { size: 14 }),
            h('span', null, error),
            h(
              'button',
              { type: 'button', className: 'nw-chr-iconbtn', 'aria-label': '关闭错误提示', onClick: () => setError('') },
              NW.icon('x', { size: 11 }),
            ),
          )
        : null,
      h('div', { className: 'nw-chr-cols' }, rail, main, logPanel),
    );
  };
})();
