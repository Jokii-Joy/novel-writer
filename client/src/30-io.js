;(() => {
  'use strict';

  // ---------------------------------------------------------------------------
  // NW.api / NW.apiUrl — client → host transport (CONTRACT §3).
  // NW.io / NW.ai — thin wrappers over the host routes plus local file plumbing
  // (pick, download, backup JSON, library mirror/restore).
  // ---------------------------------------------------------------------------

  const API_PREFIX = 'novel-writer/api/';
  /** Ordinary request deadline. AI calls pass their own, much larger one. */
  const API_TIMEOUT_MS = 60 * 1000;
  const AI_TIMEOUT_MS = 10 * 60 * 1000;

  // -------------------------------- transport --------------------------------

  /** Mirrors the host's `document.baseURI`-relative routing so sub-path mounts work. */
  function apiUrl(path) {
    const rel = API_PREFIX + String(path == null ? '' : path).replace(/^\/+/, '');
    try {
      const base =
        typeof document !== 'undefined' && document && document.baseURI
          ? document.baseURI
          : typeof location !== 'undefined' && location
            ? location.href
            : 'http://localhost/';
      const url = new URL(rel, base);
      return url.pathname + (url.search || '');
    } catch (err) {
      return '/' + rel;
    }
  }

  function parseReply(body) {
    if (body && typeof body === 'object' && Object.prototype.hasOwnProperty.call(body, 'ok')) {
      if (body.ok) return body.data;
      const error = body.error || {};
      const message = error.message || error.code || '请求失败';
      const err = new Error(String(message));
      err.code = error.code || 'error';
      throw err;
    }
    return body;
  }

  /** The abort error every caller checks with `err.code === 'aborted'`. */
  function abortedError(message) {
    const err = new Error(message || '已取消');
    err.code = 'aborted';
    return err;
  }

  /**
   * One request. `options.timeoutMs` guards against a hung host (R81): the old
   * code had no deadline at all, so a stuck mirror/AI call left the button
   * spinning forever and the promise never settled. AI calls pass a much larger
   * budget than ordinary settings/library calls.
   *
   * B21: `options.signal` is the caller's own AbortSignal (the option name the
   * advice panel passes down as `input.signal`). It is composed with the timeout
   * controller so "the panel closed" and "the host hung" both settle the call,
   * and an external abort always rejects with `code:'aborted'` — never a raw
   * DOMException the UI would report as a model failure.
   */
  function api(method, payload, options) {
    const name = String(method == null ? '' : method).trim();
    if (!name) return Promise.reject(new Error('缺少接口方法名'));
    const opts = options && typeof options === 'object' ? options : {};
    const timeoutMs = Number(opts.timeoutMs) > 0 ? Number(opts.timeoutMs) : API_TIMEOUT_MS;
    const external = opts.signal && typeof opts.signal === 'object' ? opts.signal : null;
    const controller =
      typeof AbortController === 'function' && (timeoutMs > 0 || external) ? new AbortController() : null;
    const abortNow = () => {
      if (!controller) return;
      try {
        if (!controller.signal.aborted) controller.abort();
      } catch (err) {
        /* nothing else to do */
      }
    };
    const onExternalAbort = () => abortNow();
    let timer = 0;
    if (controller) {
      timer = setTimeout(() => controller.abort(), timeoutMs);
      if (external) {
        if (external.aborted) abortNow();
        else if (typeof external.addEventListener === 'function') {
          try {
            external.addEventListener('abort', onExternalAbort, { once: true });
          } catch (err) {
            /* older WebViews */
          }
        }
      }
    }
    const clear = () => {
      if (timer) clearTimeout(timer);
      timer = 0;
      if (external && typeof external.removeEventListener === 'function') {
        try {
          external.removeEventListener('abort', onExternalAbort);
        } catch (err) {
          /* ignore */
        }
      }
    };
    const isAborted = () => (controller && controller.signal.aborted) || !!(external && external.aborted);
    if (!controller && external && external.aborted) return Promise.reject(abortedError());
    const url = apiUrl(name);
    let response;
    try {
      response = fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload === undefined ? {} : payload),
        credentials: 'same-origin',
        ...(controller ? { signal: controller.signal } : external ? { signal: external } : {}),
      });
    } catch (err) {
      clear();
      if (isAborted()) return Promise.reject(abortedError());
      return Promise.reject(new Error('网络请求失败：' + (err && err.message ? err.message : String(err))));
    }
    return Promise.resolve(response)
      .then((res) => {
        if (!res || !res.ok) throw new Error('接口不可用：HTTP ' + (res ? res.status : '?'));
        return res.text();
      })
      .then((text) => {
        let parsed = null;
        try {
          parsed = text ? JSON.parse(text) : null;
        } catch (err) {
          throw new Error('接口返回格式错误');
        }
        return parseReply(parsed);
      })
      .catch((err) => {
        // An abort is indistinguishable from "host hung" for the caller; expose
        // the code so the AI fallback can stop instead of walking the list.
        if (isAborted()) throw abortedError();
        throw err instanceof Error ? err : new Error('请求失败');
      })
      .finally(clear);
  }

  /** GET ping — used for a cheap connectivity probe. */
  function ping() {
    const url = apiUrl('ping');
    let request;
    try {
      request = fetch(url, { method: 'GET', credentials: 'same-origin' });
    } catch (err) {
      return Promise.reject(new Error('网络请求失败'));
    }
    return Promise.resolve(request)
      .then((res) => (res && res.ok ? res.text() : ''))
      .then((text) => (text ? parseReply(JSON.parse(text)) : null))
      .catch(() => null);
  }

  // --------------------------------- helpers ---------------------------------

  function toBase64(bytes) {
    const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    let bin = '';
    const step = 0x8000;
    for (let i = 0; i < arr.length; i += step) {
      bin += String.fromCharCode.apply(null, arr.subarray(i, Math.min(arr.length, i + step)));
    }
    return btoa(bin);
  }

  function fromBase64(text) {
    const bin = atob(String(text || ''));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) out[i] = bin.charCodeAt(i);
    return out;
  }

  /** Reads raw bytes; accepts File/Blob with arrayBuffer() or falls back to FileReader. */
  function readFileBytes(file) {
    return new Promise((resolve, reject) => {
      if (!file) {
        reject(new Error('没有选中文件'));
        return;
      }
      if (typeof file.arrayBuffer === 'function') {
        Promise.resolve(file.arrayBuffer()).then((buffer) => resolve(new Uint8Array(buffer)), reject);
        return;
      }
      try {
        const reader = new FileReader();
        reader.onload = () => {
          const buffer = reader.result;
          resolve(buffer instanceof ArrayBuffer ? new Uint8Array(buffer) : new Uint8Array(0));
        };
        reader.onerror = () => reject(reader.error || new Error('读取文件失败'));
        reader.readAsArrayBuffer(file);
      } catch (err) {
        reject(err instanceof Error ? err : new Error('读取文件失败'));
      }
    });
  }

  /** Fraction of U+FFFD replacement characters; a mostly-replaced text is garbage. */
  function replacementRatio(text) {
    if (!text) return 0;
    let bad = 0;
    for (let i = 0; i < text.length; i += 1) {
      if (text.charCodeAt(i) === 0xfffd) bad += 1;
    }
    return bad / text.length;
  }

  const MAX_REPLACEMENT_RATIO = 0.05;

  /**
   * A7: decode text as UTF-8 first, then GBK/GB18030.
   *
   * TXT/MD novels written on Chinese Windows are usually GBK. `file.text()` and
   * `readAsText(file,'utf-8')` turn every Chinese byte into U+FFFD, and that
   * garbage used to be imported and written to IndexedDB. Strict UTF-8 tells
   * "this really is UTF-8" from "this is some other encoding" without guessing;
   * GB18030 is a superset of GBK/GB2312 and also contains the common characters.
   */
  function decodeFileText(bytes) {
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || 0);
    const decode = (label, fatal) => new TextDecoder(label, { fatal: !!fatal }).decode(u8);
    let text = '';
    let encoding = 'utf-8';
    try {
      text = decode('utf-8', true);
    } catch (err) {
      encoding = 'gb18030';
      try {
        text = decode('gb18030', true);
      } catch (err2) {
        throw new Error('无法识别文件编码（既不是 UTF-8 也不是 GBK/GB18030），请另存为 UTF-8 后重试');
      }
    }
    if (replacementRatio(text) > MAX_REPLACEMENT_RATIO) {
      // The decoder claimed success but produced mostly U+FFFD: try the other
      // family and keep the cleaner one; refuse when neither is readable.
      const altEncoding = encoding === 'utf-8' ? 'gb18030' : 'utf-8';
      let alt = '';
      try {
        alt = decode(altEncoding, true);
      } catch (err) {
        alt = '';
      }
      if (alt && replacementRatio(alt) < replacementRatio(text)) {
        text = alt;
        encoding = altEncoding;
      }
      if (replacementRatio(text) > MAX_REPLACEMENT_RATIO) {
        throw new Error('文件编码无法识别（UTF-8/GBK 解码结果大部分是乱码），请另存为 UTF-8 后重试');
      }
    }
    // TextDecoder strips the usual UTF-8 BOM, but keep a manual guard for
    // decoders/labels that do not.
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
    return text;
  }

  function readFileText(file) {
    return readFileBytes(file).then(decodeFileText);
  }

  function readFileBase64(file) {
    return new Promise((resolve, reject) => {
      if (!file) {
        reject(new Error('没有选中文件'));
        return;
      }
      try {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result || '');
          const comma = result.indexOf(',');
          resolve(comma >= 0 ? result.slice(comma + 1) : result);
        };
        reader.onerror = () => reject(reader.error || new Error('读取文件失败'));
        reader.readAsDataURL(file);
      } catch (err) {
        reject(err instanceof Error ? err : new Error('读取文件失败'));
      }
    });
  }

  function extensionOf(name) {
    const text = String(name || '');
    const dot = text.lastIndexOf('.');
    return dot >= 0 ? text.slice(dot + 1).toLowerCase() : '';
  }

  // ---------------------------------- files ----------------------------------

  function pickFiles(accept) {
    return new Promise((resolve, reject) => {
      let input = null;
      try {
        input = document.createElement('input');
        input.type = 'file';
        input.multiple = true;
        if (accept) input.accept = String(accept);
        input.style.position = 'fixed';
        input.style.left = '-9999px';
        input.style.opacity = '0';
        const cleanup = () => {
          try {
            if (input && input.parentNode) input.parentNode.removeChild(input);
          } catch (err) {
            /* ignore */
          }
        };
        input.onchange = () => {
          const files = [];
          try {
            const list = input.files || [];
            for (let i = 0; i < list.length; i += 1) files.push(list[i]);
          } catch (err) {
            /* ignore */
          }
          cleanup();
          resolve(files);
        };
        input.oncancel = () => {
          cleanup();
          resolve([]);
        };
        // Append (hidden) inside our own root so the picker inherits the document.
        const host =
          (typeof document !== 'undefined' && document.body) ||
          null;
        if (host) host.appendChild(input);
        input.click();
      } catch (err) {
        try {
          if (input && input.parentNode) input.parentNode.removeChild(input);
        } catch (e) {
          /* ignore */
        }
        reject(err instanceof Error ? err : new Error('无法打开文件选择器'));
      }
    });
  }

  /** txt/md are split locally; docx/epub go through the host parser. */
  async function importFile(file) {
    if (!file) throw new Error('没有选中文件');
    const name = String(file.name || 'import.txt');
    const ext = extensionOf(name);
    const stem = name.replace(/\.[^.]+$/, '');

    if (ext === 'docx' || ext === 'epub' || ext === 'pdf') {
      const base64 = await readFileBase64(file);
      const data = await api('import.parse', { name: name, base64: base64 });
      const parsed = data || {};
      const chapters = Array.isArray(parsed.chapters) ? parsed.chapters : [];
      return {
        title: String(parsed.title || stem || '导入的书'),
        author: String(parsed.author || ''),
        chapters: chapters.length
          ? chapters.map(function (row, index) {
              return {
                title: String((row && row.title) || '第' + (index + 1) + '章'),
                content: String((row && row.content) || ''),
              };
            })
          : [{ title: stem || '正文', content: '' }],
      };
    }

    const text = await readFileText(file);
    const isMarkdown = ext === 'md' || ext === 'markdown';
    const plain = isMarkdown && NW.format && NW.format.markdownToPlain
      ? NW.format.markdownToPlain(text)
      : text;
    const chapters =
      NW.format && NW.format.autoChapterSplit
        ? NW.format.autoChapterSplit(plain, stem)
        : [{ title: stem || '正文', content: plain }];
    let author = '';
    const authorMatch = /(?:作者|author)\s*[:：]\s*(.{1,40})/i.exec(text.slice(0, 2000));
    if (authorMatch) author = authorMatch[1].trim();
    return {
      title: stem || '导入的书',
      author: author,
      chapters: chapters,
    };
  }

  function download(name, blob) {
    try {
      const filename = String(name || 'download.bin');
      const body = blob instanceof Blob ? blob : new Blob([blob == null ? '' : blob]);
      const url = URL.createObjectURL(body);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = filename;
      anchor.style.display = 'none';
      const host = document.body || null;
      if (host) host.appendChild(anchor);
      anchor.click();
      const cleanup = () => {
        try {
          if (anchor.parentNode) anchor.parentNode.removeChild(anchor);
        } catch (err) {
          /* ignore */
        }
        setTimeout(() => {
          try {
            URL.revokeObjectURL(url);
          } catch (err) {
            /* ignore */
          }
        }, 4000);
      };
      setTimeout(cleanup, 0);
      return true;
    } catch (err) {
      return false;
    }
  }

  async function exportProject(novel, format, options) {
    const book = novel || {};
    const chapters = Array.isArray(book.chapters) ? book.chapters : [];
    const payload = {
      format: format || 'docx',
      novel: {
        title: String(book.title || '未命名小说'),
        author: String(book.author || ''),
        chapters: chapters.map(function (row) {
          return {
            title: String((row && row.title) || ''),
            content: String((row && row.content) || ''),
          };
        }),
      },
      options: options || {},
    };
    const built = await api('export.build', payload);
    const data = built || {};
    const base64 = String(data.base64 || '');
    if (!base64) throw new Error('导出失败：没有拿到文件数据');
    const bytes = fromBase64(base64);
    const blob = new Blob([bytes], { type: String(data.mime || 'application/octet-stream') });
    if (!download(String(data.filename || book.title || 'novel'), blob)) {
      throw new Error('浏览器拦截了下载，请允许本站下载后重试');
    }
    return { filename: data.filename, mime: data.mime, size: bytes.length };
  }

  /**
   * R35 ②: 一键导出所有书籍 — every book into one zip.
   *
   * Deliberately a single host call: exporting N books in the browser would
   * trigger N downloads (Chrome blocks the second one without a prompt) and N
   * round trips carrying N copies of the library. The host builds every document
   * and zips them, so the writer gets one file and one click.
   *
   * A book that cannot be built (e.g. PDF engine down) does not abort the rest;
   * the host reports it in `failed` and the caller decides what to say.
   */
  async function exportAll(novels, format, options) {
    const list = Array.isArray(novels) ? novels.filter(Boolean) : [];
    if (list.length === 0) throw new Error('没有可导出的作品');
    const payload = {
      format: format || 'docx',
      novels: list.map(function (book) {
        return {
          title: String(book.title || '未命名小说'),
          author: String(book.author || ''),
          chapters: (Array.isArray(book.chapters) ? book.chapters : []).map(function (row) {
            return {
              title: String((row && row.title) || ''),
              content: String((row && row.content) || ''),
            };
          }),
        };
      }),
      options: options || {},
    };
    const built = (await api('export.all', payload)) || {};
    const base64 = String(built.base64 || '');
    if (!base64) throw new Error('导出失败：没有拿到压缩包数据');
    const bytes = fromBase64(base64);
    const blob = new Blob([bytes], { type: String(built.mime || 'application/zip') });
    if (!download(String(built.filename || 'novel-writer.zip'), blob)) {
      throw new Error('浏览器拦截了下载，请允许本站下载后重试');
    }
    return {
      filename: built.filename,
      size: bytes.length,
      count: Number(built.count) || list.length,
      failed: Array.isArray(built.failed) ? built.failed : [],
    };
  }

  // --------------------------------- backups ---------------------------------

  function backupStamp() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return (
      d.getFullYear() +
      pad(d.getMonth() + 1) +
      pad(d.getDate()) +
      '-' +
      pad(d.getHours()) +
      pad(d.getMinutes()) +
      pad(d.getSeconds())
    );
  }

  async function exportBackupJson() {
    const snapshot = NW.db && typeof NW.db.dump === 'function'
      ? await NW.db.dump()
      : { novels: [], chapters: [], versions: [], trash: [], settings: {} };
    const body = {
      app: 'novel-writer',
      version: (NW && NW.version) || '1.0.0',
      schema: 1,
      exportedAt: new Date().toISOString(),
      data: snapshot,
    };
    return new Blob([JSON.stringify(body, null, 2)], { type: 'application/json' });
  }

  async function importBackupJson(blob) {
    if (!blob) throw new Error('没有选择备份文件');
    let text = '';
    if (typeof blob === 'string') text = blob;
    else if (typeof blob.text === 'function') text = await blob.text();
    else text = await readFileText(blob);
    let parsed = null;
    try {
      parsed = JSON.parse(String(text || '').trim());
    } catch (err) {
      throw new Error('备份文件不是有效的 JSON');
    }
    const data = parsed && parsed.data ? parsed.data : parsed;
    if (!data || typeof data !== 'object') throw new Error('备份文件内容为空');
    if (!NW.db || typeof NW.db.replaceAll !== 'function') throw new Error('数据库不可用');
    await NW.db.replaceAll(data);
    return {
      novels: Array.isArray(data.novels) ? data.novels.length : 0,
      chapters: Array.isArray(data.chapters) ? data.chapters.length : 0,
    };
  }

  function saveBackup(snapshot) {
    // Convenience used by the backup dialog: snapshot → JSON blob download.
    const body = {
      app: 'novel-writer',
      version: (NW && NW.version) || '1.0.0',
      schema: 1,
      exportedAt: new Date().toISOString(),
      data: snapshot,
    };
    const blob = new Blob([JSON.stringify(body, null, 2)], { type: 'application/json' });
    download('novel-writer-backup-' + backupStamp() + '.json', blob);
    return blob;
  }

  // ----------------------------------- AI ------------------------------------

  function models() {
    return api('models', {});
  }

  // R118: `proofread` / `proofreadSafe` were removed with the 「AI 校对」 panel.
  // The mechanical angle now rides inside AI建议 (`revise` with focus `words`),
  // so the client no longer calls the Host's `proofread` route at all. The route
  // and `lib/ai.js#proofread` stay for the LAN phone API and verify-host.

  /**
   * R34: ask the writer to pick a model, then try that one.
   *
   * Returns `{provider, model}` or null. `NW.askModel` is installed by the app
   * shell (it needs a dialog host); when nothing is installed we simply give up
   * and let the original error surface.
   */
  async function askModelForRetry(input) {
    if (typeof NW.askModel !== 'function') return null;
    const picked = await NW.askModel(input);
    if (!picked || !picked.provider || !picked.model) return null;
    return { provider: String(picked.provider), model: String(picked.model) };
  }

  /** `revise` with automatic model failover. */
  async function reviseSafe(input) {
    const body = input || {};
    let list = null;
    try {
      list = await models();
    } catch (err) {
      list = null;
    }
    const preferred = { provider: body.provider, model: body.model };
    const call = (candidate) => revise(Object.assign({}, body, { provider: candidate.provider, model: candidate.model }));
    const result = await withModelFallback(list, preferred, call, {
      emptyMessage: NW.t('还没有配置可用的模型，请先在 Harness 里登录一个模型提供方。'),
      onRetry: body.onRetry,
    });
    if (result.ok) return Object.assign({}, result.data, { usedModel: result.used, failovers: result.tried });
    // Cancelling is the writer's own action — never pop the model picker for it.
    if (result.error && result.error.code === 'aborted') throw result.error;
    const picked = await askModelForRetry({
      kind: 'revise',
      label: 'AI建议',
      tried: result.tried,
      models: list,
      preferred: preferred,
    });
    if (picked) {
      const second = await call(picked);
      return Object.assign({}, second, { usedModel: picked, failovers: result.tried });
    }
    const err = result.error || new Error(NW.t('模型调用失败'));
    err.tried = result.tried;
    throw err;
  }

  /** `reviseSelection` with automatic model failover (same contract as `reviseSafe`). */
  async function reviseSelectionSafe(input) {
    const body = input || {};
    let list = null;
    try {
      list = await models();
    } catch (err) {
      list = null;
    }
    // R73: no preferred model — the writer never picked one here. The harness
    // default leads, and `withModelFallback` walks the rest when it is down.
    const preferred = { provider: body.provider, model: body.model };
    const call = (candidate) => reviseSelection(Object.assign({}, body, { provider: candidate.provider, model: candidate.model }));
    const result = await withModelFallback(list, preferred, call, {
      emptyMessage: NW.t('还没有配置可用的模型，请先在 Harness 里登录一个模型提供方。'),
      onRetry: body.onRetry,
    });
    if (result.ok) return Object.assign({}, result.data, { usedModel: result.used, failovers: result.tried });
    // Cancelling is the writer's own action — never pop the model picker for it.
    if (result.error && result.error.code === 'aborted') throw result.error;
    const picked = await askModelForRetry({
      kind: 'revise',
      label: '选中改写',
      tried: result.tried,
      models: list,
      preferred: preferred,
    });
    if (picked) {
      const second = await call(picked);
      return Object.assign({}, second, { usedModel: picked, failovers: result.tried });
    }
    const err = result.error || new Error(NW.t('模型调用失败'));
    err.tried = result.tried;
    throw err;
  }

  function selftest() {
    return api('selftest', {});
  }

  // -------------------------------- AI 打分 ---------------------------------
  //
  // R241 · F2：给**选定版本**的章节稿打分。宿主 `score` 路由是一元的（不做流式、
  // 不做故障转移、不落盘），所以这里与既有 `revise` / `reviseSafe` 的分工完全
  // 一致：裸调用留给自己管模型的界面，Safe 变体承担模型故障转移。

  /**
   * 契约 §7 的 `score` 错误码 → 可读中文。UI 用它渲染错误态，不自己拼文案。
   * 未列出的 code 走宿主给的 `message` 原文（框架级既有错误码也在那条路上）。
   */
  const SCORE_ERROR_TEXT = {
    'score-empty-text': '这一稿没有正文可以打分',
    'score-text-too-long': '正文太长（超过 12 万字），请选定单个章节的版本再打分',
    'model-unavailable': '模型服务不可用，请先在 Harness 里登录一个模型提供方',
    'empty-model': '模型这次没有返回内容（可能是推理占满了输出预算），请重试或换一个模型',
    'score-parse-failed': '模型返回的评分格式不对，请重试或换一个模型',
    aborted: '已取消打分',
  };

  /** 把一个 score 失败渲染成用户能读的一句话。 */
  function scoreErrorText(err) {
    const code = err && err.code ? String(err.code) : '';
    if (Object.prototype.hasOwnProperty.call(SCORE_ERROR_TEXT, code)) return NW.t(SCORE_ERROR_TEXT[code]);
    // 上游原文（多为英文）不再占标题行，交给 humanError 分档，原文进「技术详情」。
    return humanError(err, '打分失败');
  }

  /** 标题行下面那行小字：只有真的有上游原文时才给，读不出东西就返回空。 */
  function scoreErrorDetail(err) {
    const code = err && err.code ? String(err.code) : '';
    if (code === 'score-upstream-failed') return humanErrorDetail(err);
    return humanErrorDetail(err);
  }

  // ------------------------------ 错误说人话 --------------------------------
  //
  // R243：宿主自己的错误码本来就是中文，真正会漏到界面上的是**上游 SDK** 的
  // 原文（`401 Unauthorized`、`fetch failed`、`ETIMEDOUT`……）。用户看到一行
  // 英文只知道「坏了」，不知道下一步该干什么，也不知道是不是自己写错了。
  // 这里按「能不能读出动作」分档给中文；原文不丢，挪到 `humanErrorDetail()`
  // 渲染在标题下面，需要排查的人还看得到。
  const AI_ERROR_TEXT = {
    'model-unavailable': '模型服务不可用，请先在 Harness 里登录一个模型提供方',
    'empty-model': '模型这次没有返回内容（可能是推理占满了输出预算），请重试或换一个模型',
    'score-parse-failed': '模型返回的评分格式不对，请重试或换一个模型',
    // R247: 模型输出撞到长度上限 / 非空但解析不出建议，都是模型失败而非「没问题」。
    'model-truncated': '模型输出达到长度上限，被截断了，请重试，或换一个输出更长的模型',
    'bad-model-reply': '模型返回的内容无法解析成修改建议，请重试或换一个模型',
    aborted: '已取消',
    timeout: '模型响应超时了，请重试或换一个模型',
  };

  /** 只有拉丁字母、没有任何汉字 —— 这种话不该直接给用户看。 */
  function looksEnglish(text) {
    const value = String(text == null ? '' : text);
    if (!value) return false;
    return /[A-Za-z]/.test(value) && !/[\u4e00-\u9fa5]/.test(value);
  }

  /**
   * 任何一条 AI 失败 → 一句中文。
   *
   * `fallback` 是这条链路的动作名（「获取AI建议失败」「打分失败」），英文原文
   * 认不出来时用它兜底，绝不把 `Error: xxx` 直接甩给作者。
   */
  function humanError(err, fallback) {
    const code = err && err.code ? String(err.code) : '';
    if (Object.prototype.hasOwnProperty.call(AI_ERROR_TEXT, code)) return NW.t(AI_ERROR_TEXT[code]);
    const raw = err && err.message ? String(err.message).trim() : '';
    const text = fallback || '操作没有成功';
    if (!raw) return text;
    // 先认英文特征，再看「有没有汉字」：`api()` 的拒绝是
    // 「网络请求失败：fetch failed」这种中西混排，先按汉字放过就会把
    // 后半句英文原样甩给作者——这正是用户看到「一款英文错误」的那条路。
    if (/timeout|timed out|ETIMEDOUT|UND_ERR_CONNECT_TIMEOUT/i.test(raw)) {
      return NW.t('模型响应超时了，请重试或换一个模型');
    }
    if (/fetch failed|network|ECONN|ENOTFOUND|EAI_AGAIN|socket hang up|connection reset/i.test(raw)) {
      return NW.t('连不上模型服务，请检查网络或稍后再试');
    }
    if (/\b(401|403)\b|unauthor|forbidden|api[ _-]?key|invalid token|permission/i.test(raw)) {
      return NW.t('模型服务拒绝了这个请求（密钥或登录状态有问题），请到 Harness 里检查模型设置');
    }
    if (/\b429\b|rate limit|too many requests|quota|insufficient/i.test(raw)) {
      return NW.t('模型服务限流或额度用完了，过一会儿再试');
    }
    if (/\b5\d\d\b|bad gateway|service unavailable|overload|internal error/i.test(raw)) {
      return NW.t('模型服务暂时不可用，请稍后再试');
    }
    if (!looksEnglish(raw)) return raw;
    return NW.t(text + '：模型那边出了点问题，请稍后重试');
  }

  /** 给人看的标题行之外，还要不要附一行原始错误。 */
  function humanErrorDetail(err) {
    const raw = err && err.message ? String(err.message).trim() : '';
    if (!raw || !looksEnglish(raw)) return '';
    return raw.length > 240 ? raw.slice(0, 240) + '…' : raw;
  }

  /**
   * 裸调用，不重试。
   *
   * 【硬约束 H-18】必须用 `AI_TIMEOUT_MS`（10 分钟），**禁止**用默认的
   * `API_TIMEOUT_MS`（60 秒）—— 长章节 + 推理模型必然超时，会被误判为「已取消」。
   *
   * `focus` 是**逗号分隔的字符串**（不是数组）：既有 `handleRevise` 用
   * `str(payload.focus)`，传数组会被压成 ''。
   */
  function score(input) {
    const body = input && typeof input === 'object' ? input : {};
    const payload = { text: String(body.text == null ? '' : body.text) };
    if (body.provider) payload.provider = String(body.provider);
    if (body.model) payload.model = String(body.model);
    if (body.chapterTitle) payload.chapterTitle = String(body.chapterTitle);
    if (body.novelTitle) payload.novelTitle = String(body.novelTitle);
    if (Array.isArray(body.focus)) payload.focus = body.focus.join(',');
    else if (body.focus) payload.focus = String(body.focus);
    // R270：可自定的打分标准 + 定级档位。调用方不给 rubric → 宿主按内置六维、不定级；
    // 给了就必须带上 `dimensions` 数组（宿主会再做一次归一与上限）。
    if (body.rubric && typeof body.rubric === 'object' && Array.isArray(body.rubric.dimensions)) {
      payload.rubric = {
        dimensions: body.rubric.dimensions.map((row) => ({
          key: row && typeof row.key === 'string' ? row.key : '',
          label: row && row.label != null ? String(row.label) : '',
          weight: row ? row.weight : 0,
          criteria: row && row.criteria != null ? String(row.criteria) : '',
        })),
      };
      if (Array.isArray(body.rubric.levels)) {
        payload.rubric.levels = body.rubric.levels.map((name) => String(name));
      }
    }
    // B21：可选取消 —— `input.signal`。abort 一律以 `code:'aborted'` 拒绝，
    // 所以 `scoreSafe` 不会为一次用户取消弹模型选择框。
    const requestOptions = { timeoutMs: AI_TIMEOUT_MS };
    if (body.signal) requestOptions.signal = body.signal;
    return api('score', payload, requestOptions);
  }

  /**
   * `score` with automatic model failover —— 与 `reviseSafe` 同构。
   *
   * 成功时返回 `Object.assign({}, data, { usedModel, failovers })`；
   * `input.onRetry(candidate, error, index)` 在第二次及以后的尝试前被调用。
   *
   * **为什么需要 `scoreSafe`（判断说明，不照抄）**：`score` 是宿主侧唯一真新增的
   * AI 路由，且契约 §2.5 明确把 `empty-model` / `score-parse-failed` /
   * `score-upstream-failed` 三个错误码都标成「✅ 可重试」。推理模型返回空串是
   * 本项目**已实测**的既有故障（`ai.js:743-749` 的注释记录了
   * `deepseek-v4.1-flash` 把预算全用于思考）。打分是一条用户主动发起、成本
   * 可感知（一次调用）的动作，让它「换一个模型再试一次」比直接弹「模型调用失败」
   * 更符合既有 `revise` / `reviseSelection` 的行为。`aborted` 立即停止不重试
   * （`withModelFallback` 既有约定），且失败后弹 `NW.askModel` 与 `reviseSafe` 一致。
   */
  async function scoreSafe(input) {
    const body = input || {};
    let list = null;
    try {
      list = await models();
    } catch (err) {
      list = null;
    }
    const preferred = { provider: body.provider, model: body.model };
    const call = (candidate) => score(Object.assign({}, body, { provider: candidate.provider, model: candidate.model }));
    const result = await withModelFallback(list, preferred, call, {
      emptyMessage: NW.t('还没有配置可用的模型，请先在 Harness 里登录一个模型提供方。'),
      onRetry: body.onRetry,
    });
    if (result.ok) return Object.assign({}, result.data, { usedModel: result.used, failovers: result.tried });
    // 取消是用户自己的动作 —— 绝不为此弹模型选择框。
    if (result.error && result.error.code === 'aborted') throw result.error;
    const picked = await askModelForRetry({
      kind: 'score',
      label: 'AI打分',
      tried: result.tried,
      models: list,
      preferred: preferred,
    });
    if (picked) {
      const second = await call(picked);
      return Object.assign({}, second, { usedModel: picked, failovers: result.tried });
    }
    const err = result.error || new Error(NW.t('模型调用失败'));
    err.tried = result.tried;
    throw err;
  }

  // ------------------------------ model fallback -----------------------------
  //
  // R34: "if the AI model cannot be reached, does it offer to pick another one?"
  // It did not — a dead provider just surfaced 「模型调用失败」 and stopped. The
  // two helpers below let every AI surface retry across the other configured
  // models before giving up.
  //
  // They live here rather than in each dialog because there are three callers
  // (typeset advice, submit.prepare, revise) and the ordering rule is
  // identical: the model the writer chose first, then the harness default, then
  // anything else the host knows about.

  /**
   * Collect `{provider, model, label}` candidates, best first.
   *
   * `preferred` is the writer's own choice from Settings; it leads the list even
   * when discovery does not list it (some providers expose no model list, and a
   * hand-typed pair is still a legitimate target).
   */
  function modelCandidates(list, preferred) {
    const out = [];
    const seen = new Set();
    const push = (provider, model, label) => {
      const pv = String(provider == null ? '' : provider).trim();
      const mv = String(model == null ? '' : model).trim();
      if (!pv || !mv) return;
      const key = pv + '\u0000' + mv;
      if (seen.has(key)) return;
      seen.add(key);
      out.push({ provider: pv, model: mv, label: label || mv + ' · ' + pv });
    };
    const pref = preferred || {};
    const defaultTarget = (list && list.current) || {};
    // 1. the writer's pick, 2. the harness default, 3. everything discovered.
    push(pref.provider, pref.model, pref.label);
    push(defaultTarget.provider, defaultTarget.model, (defaultTarget.model || '') + ' · ' + (defaultTarget.provider || '') + NW.t('（当前默认）'));
    for (const row of (list && list.models) || []) {
      if (row) push(row.provider, row.id, (row.name || row.id) + ' · ' + row.provider);
    }
    return out;
  }

  /**
   * Run `call(candidate)` until one succeeds.
   *
   * Returns `{ok:true, data, used, tried}` or `{ok:false, error, tried}` where
   * `tried` is the list of `{label, message}` failures — the caller shows them
   * so "it did not work" becomes "these three did not work, and why".
   *
   * `onRetry(candidate, error, index)` is called before each second-and-later
   * attempt so a UI can say 「正在改用 X 重试…」 instead of looking frozen.
   */
  async function withModelFallback(list, preferred, call, options) {
    const opts = options || {};
    const candidates = modelCandidates(list, preferred);
    if (!candidates.length) {
      return { ok: false, error: new Error(opts.emptyMessage || '没有可用的模型'), tried: [], used: null };
    }
    const tried = [];
    for (let index = 0; index < candidates.length; index += 1) {
      const candidate = candidates[index];
      if (index > 0 && typeof opts.onRetry === 'function') {
        try {
          opts.onRetry(candidate, tried[tried.length - 1] || null, index);
        } catch (err) {
          /* a UI callback must never break the retry loop */
        }
      }
      try {
        const data = await call(candidate);
        return { ok: true, data: data, used: candidate, tried: tried };
      } catch (err) {
        // An abort is the writer's own doing; retrying would fight them.
        if (err && err.code === 'aborted') return { ok: false, error: err, tried: tried, used: null };
        tried.push({ label: candidate.label, message: String((err && err.message) || err || '失败'), code: String((err && err.code) || '') });
      }
    }
    return { ok: false, error: new Error(tried.length ? tried[tried.length - 1].message : NW.t('模型调用失败')), tried: tried, used: null };
  }

  // --------------------------------- library ---------------------------------

  /** Reads the host-side library configuration ({dir, mirror, ...}). */
  function libraryGet() {
    return api('library.get', {});
  }

  /**
   * Persists the library configuration. Only the fields the dialog actually
   * owns are sent so a stale caller cannot clobber unrelated host settings.
   */
  function librarySet(patch) {
    const input = patch && typeof patch === 'object' ? patch : {};
    return api('library.set', {
      dir: input.dir == null ? '' : String(input.dir),
      mirror: input.mirror === true,
      encrypt: input.encrypt === true,
    });
  }

  /**
   * Writes the library snapshot to disk. Chapters and settings ride along so the
   * encrypted file alone can restore everything (not just the book list).
   */
  function libraryMirror(payload) {
    const input = payload && typeof payload === 'object' ? payload : {};
    const body = {
      novels: Array.isArray(input.novels) ? input.novels : [],
      chapters: Array.isArray(input.chapters) ? input.chapters : [],
      settings: input.settings && typeof input.settings === 'object' ? input.settings : null,
      encrypt: input.encrypt === true,
    };
    // R78: 便签与投稿记录本来就该跟着快照走 —— 这个包装层上一版把它们丢了，
    // 恢复时看着像数据丢失。同时新增 changed：只报变了的书，宿主就不再重写
    // 其它 .docx。
    // R79: 标注 / 设定集 / 已接收建议同理，漏在包装层就会「备份看着成功、恢复全没有」。
    if (Array.isArray(input.notes)) body.notes = input.notes;
    if (Array.isArray(input.submissions)) body.submissions = input.submissions;
    if (Array.isArray(input.marks)) body.marks = input.marks;
    if (Array.isArray(input.lore)) body.lore = input.lore;
    // R241: 书籍大纲与设定集 / 人物日志（`lore.journal`）一样随快照走。漏在包装层
    // 就是「备份看着成功、恢复全没有」。
    if (Array.isArray(input.outlines)) body.outlines = input.outlines;
    if (Array.isArray(input.revisions)) body.revisions = input.revisions;
    if (Array.isArray(input.changed)) body.changed = input.changed.map((id) => String(id));
    return api('library.mirror', body);
  }

  /** Opens the native folder picker on the host; resolves `{dir}`. */
  function libraryPick() {
    return api('library.pick', {});
  }

  /**
   * Reads back an encrypted snapshot; resolves `{dir, name, encrypted, snapshot}`.
   * Pass `{path}` / `{dir}` for a folder the host can open itself, or
   * `{text, name}` for a file the browser picker handed us (the page never sees
   * a real path, so the bytes travel to the host and it decrypts them there).
   */
  function libraryRestore(target) {
    const input = target && typeof target === 'object' ? target : {};
    return api('library.restore', {
      dir: input.dir == null ? '' : String(input.dir),
      path: input.path == null ? '' : String(input.path),
      text: input.text == null ? '' : String(input.text),
      name: input.name == null ? '' : String(input.name),
    });
  }

  /** Lists the book files the host already wrote into the library directory. */
  function libraryList() {
    return api('library.list', {});
  }

  /** Decrypts .nwe mirror files (.docx / .json) back into plain files under outDir. */
  function libraryDecryptTo(payload) {
    const input = payload && typeof payload === 'object' ? payload : {};
    return api('library.decryptTo', {
      dir: input.dir == null ? '' : String(input.dir),
      outDir: input.outDir == null ? '' : String(input.outDir),
    });
  }

  // --------------------------------- journals --------------------------------

  /** Built-in literary journals merged with the user's own overrides. */
  function journalsList() {
    return api('journals.list', {});
  }

  /** Persists user edits (email / requirements / notes) for journals. */
  function journalsSave(entries) {
    return api('journals.save', { entries: Array.isArray(entries) ? entries : [] });
  }

  /**
   * R11 ⑦: delete one journal.
   *
   * Deleting is its own call because a shipped journal needs a tombstone — a
   * plain "save without this row" would be undone by the next read, which
   * rebuilds the list from the built-in table.
   * → `{deleted, journals}`
   */
  function journalsRemove(id) {
    return api('journals.remove', { id: String(id == null ? '' : id) });
  }

  /** R11 ⑦: id for a journal the user is about to create (`name` → `slug`). */
  function journalsNewId(name, existingIds) {
    const taken = {};
    (Array.isArray(existingIds) ? existingIds : []).forEach((value) => {
      taken[String(value == null ? '' : value).trim().toLowerCase()] = true;
    });
    const base =
      String(name == null ? '' : name)
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'custom-journal';
    if (!taken[base]) return base;
    let index = 2;
    while (taken[base + '-' + index]) index += 1;
    return base + '-' + index;
  }

  /**
   * Which inbox a given manuscript should be sent to.
   *
   * A journal may publish short stories to one address and serialised novels to
   * another, so the answer depends on genre + word count. Resolving on the host
   * keeps this identical to what `submit.prepare` uses.
   * → `{journal, resolved:{email,note,band,bandLabel,matched,variants}}`
   */
  function journalsEmail(journalId, options) {
    const input = options && typeof options === 'object' ? options : {};
    return api('journals.email', {
      journalId: String(journalId || ''),
      genre: String(input.genre || ''),
      wordCount: Number(input.wordCount) || 0,
    });
  }

  /**
   * Bulk-paste inboxes onto existing journals. Lines are
   * `期刊名 | 邮箱 [| 体裁] [| 字数] [| 备注]`; rows with 体裁/字数 become
   * per-genre / per-length variants. → `{updated, added, unmatched, skipped, journals}`
   */
  function journalsImportEmails(text, dryRun) {
    return api('journals.importEmails', {
      text: String(text || ''),
      dryRun: dryRun === true,
    });
  }

  /**
   * Journal matching for one manuscript.
   *
   * `work` = `{wordCount, genre, tags:[…], title}`; `extra` may carry
   * `{excerpt, provider, model, limit}`. When an excerpt is supplied the Host
   * lets the model read it and judge fit + quality; otherwise (or if the model
   * is down) it answers from the rule ranker and says so via `by:'rules'`.
   * Resolves `{recommendations:[{journal,score,reasons,match?,rules?}], by, note?}`.
   */
  function journalsRecommend(work, limit, extra) {
    const input = work && typeof work === 'object' ? work : {};
    const opts = extra && typeof extra === 'object' ? extra : {};
    const body = {
      work: {
        wordCount: Number(input.wordCount) || 0,
        genre: String(input.genre || ''),
        tags: Array.isArray(input.tags) ? input.tags : [],
        title: String(input.title || ''),
      },
      limit: Number(limit) || 8,
    };
    if (opts.excerpt) body.excerpt = String(opts.excerpt);
    if (opts.provider) body.provider = String(opts.provider);
    if (opts.model) body.model = String(opts.model);
    return api('journals.recommend', body);
  }

  // ---------------------------------- submit ---------------------------------

  /** Builds the submission email + a format-adjusted manuscript. */
  function submitPrepare(payload) {
    const input = payload && typeof payload === 'object' ? payload : {};
    return api('submit.prepare', {
      journal: input.journal || null,
      genre: String(input.genre || ''),
      work: input.work || { title: '', author: '', chapters: [] },
      profile: input.profile || {},
    });
  }

  /**
   * Sends the previewed submission through the configured SMTP account.
   * `title` / `genre` / `wordCount` are persisted with the record so the
   * 投稿管理 dialog can list a submission after the novel is renamed.
   *
   * `novelId` must travel with them: the title above is a snapshot of what was
   * mailed, and the only way the log can later say 「现名（投稿时：旧名）」 is by
   * following the book by id. Dropping it here (this object is a whitelist, so
   * anything unlisted is silently discarded) is exactly what made a renamed
   * book keep showing its old name even though the wizard did send the id.
   */
  function submitSend(payload) {
    const input = payload && typeof payload === 'object' ? payload : {};
    return api('submit.send', {
      to: String(input.to || ''),
      subject: String(input.subject || ''),
      body: String(input.body || ''),
      attachments: Array.isArray(input.attachments) ? input.attachments : [],
      journalId: String(input.journalId || ''),
      novelId: String(input.novelId || ''),
      title: String(input.title || ''),
      genre: String(input.genre || ''),
      wordCount: Number(input.wordCount) || 0,
    });
  }

  /**
   * Inbox rows carry an RFC 2822 `date` string, not a timestamp — `Number()`
   * would give NaN and every reply would look like it predates the submission.
   */
  function mailTime(row) {
    const stamp = Number(row && (row.at || row.time));
    if (Number.isFinite(stamp) && stamp > 0) return stamp;
    const text = String((row && row.date) || '');
    if (!text) return 0;
    const parsed = Date.parse(text);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  /**
   * Recent submission records (newest first, capped by the host).
   *
   * `options.replies` is the inbox slice to reconcile against — the host derives
   * 「等待回复」/「已超期」 from it (R34). Omitting it keeps the stored statuses, so
   * a refresh that cannot reach IMAP never invents a status.
   */
  function submitRecord(options) {
    const input = options && typeof options === 'object' ? options : {};
    const payload = {};
    if (Array.isArray(input.replies)) {
      payload.replies = input.replies.map((row) => ({
        uid: Number(row && row.uid) || 0,
        from: String((row && (row.from || row.address)) || ''),
        subject: String((row && row.subject) || ''),
        at: mailTime(row),
      }));
    }
    return api('submit.record', payload);
  }

  /** Updates one submission's status (accepted / rejected / …) or note. */
  function submitUpdate(payload) {
    const input = payload && typeof payload === 'object' ? payload : {};
    const out = {
      id: String(input.id || ''),
      status: input.status == null ? undefined : String(input.status),
      note: input.note == null ? undefined : String(input.note),
    };
    // R42: a record written before the log carried `novelId` can still be
    // pointed at its book by hand. `null`/undefined here means "leave as is";
    // an empty string means "unlink", which is why the presence test is on the
    // property rather than on truthiness.
    if (input.novelId !== undefined) out.novelId = String(input.novelId || '');
    return api('submit.update', out);
  }

  /** Reads one outgoing attachment back as text so ③ 预览 can show it. */
  function submitAttachment(payload) {
    const input = payload && typeof payload === 'object' ? payload : {};
    return api('submit.attachment', {
      name: String(input.name || ''),
      base64: String(input.base64 || ''),
    });
  }

  function smtpStatus() {
    return api('smtp.status', {});
  }

  function smtpConfigure(config) {
    const input = config && typeof config === 'object' ? config : {};
    return api('smtp.configure', {
      host: String(input.host || ''),
      port: Number(input.port) || 465,
      secure: input.secure !== false,
      user: String(input.user || ''),
      password: input.password == null ? '' : String(input.password),
    });
  }

  function smtpTest() {
    return api('smtp.test', {});
  }

  /** Provider presets (QQ/163/Gmail/…) for the one-click fill buttons. */
  function smtpPresets() {
    return api('smtp.presets', {});
  }

  // ---- inbox (收件箱) -------------------------------------------------------
  // The replies to a submission land in the same mailbox the author sends from,
  // so the settings dialog only has to ask for an IMAP host once.
  function imapStatus() {
    return api('imap.status', {});
  }

  function imapConfigure(config) {
    const input = config && typeof config === 'object' ? config : {};
    const payload = {
      host: String(input.host || ''),
      port: Number(input.port) || 993,
      secure: input.secure !== false,
      user: String(input.user || ''),
      password: input.password == null ? '' : String(input.password),
    };
    if (input.enabled !== undefined) payload.enabled = input.enabled === true;
    if (input.useSmtp !== undefined) payload.useSmtp = input.useSmtp !== false;
    if (input.clearPassword !== undefined) payload.clearPassword = input.clearPassword === true;
    return api('imap.configure', payload);
  }

  function imapTest() {
    return api('imap.test', {});
  }

  function imapPresets() {
    return api('imap.presets', {});
  }

  /** Newest messages of INBOX, headers + snippet, for the home screen. */
  function inboxList(options) {
    const input = options && typeof options === 'object' ? options : {};
    return api('inbox.list', { limit: Number(input.limit) || 12 });
  }

  /** One message in full, by uid. The list only carries a 160-char snippet. */
  function inboxRead(uid) {
    return api('inbox.read', { uid: Number(uid) || 0 });
  }

  /** R16 ⑤: drops one message from the mailbox (mark \Deleted + expunge). */
  function inboxDelete(uid) {
    return api('inbox.delete', { uid: Number(uid) || 0 });
  }

  /** Editorial advice (not typo fixes) on one chapter. */
  function revise(input) {
    const body = input && typeof input === 'object' ? input : {};
    const payload = { text: String(body.text == null ? '' : body.text) };
    if (body.provider) payload.provider = String(body.provider);
    if (body.model) payload.model = String(body.model);
    // R74: angles are multi-select — the wire keeps a comma-joined string so an
    // older host (which only knew one id) still reads the first one.
    if (Array.isArray(body.focus)) payload.focus = body.focus.join(',');
    else if (body.focus) payload.focus = String(body.focus);
    if (body.note) payload.note = String(body.note);
    // B21: optional cancellation — `input.signal` (AbortSignal). The advice
    // panel owns it and aborts when it closes; the rejection carries
    // `code:'aborted'` so no failover prompt reopens the panel.
    const requestOptions = { timeoutMs: AI_TIMEOUT_MS };
    if (body.signal) requestOptions.signal = body.signal;
    return api('revise', payload, requestOptions);
  }

  /**
   * R73: rewrite one selected passage.
   *
   * Same default model as every other AI surface — the selection window is a
   * one-click action, so it deliberately has no model picker of its own; the
   * failover in `reviseSelectionSafe` is what keeps a dead provider from
   * turning a two-second action into a settings trip.
   */
  function reviseSelection(input) {
    const body = input && typeof input === 'object' ? input : {};
    const payload = { text: String(body.text == null ? '' : body.text) };
    if (body.provider) payload.provider = String(body.provider);
    if (body.model) payload.model = String(body.model);
    if (body.before) payload.before = String(body.before);
    if (body.after) payload.after = String(body.after);
    if (body.note) payload.note = String(body.note);
    // R76: 「再改一版」 — the version the writer just read, so the model can be
    // told to come back with something different.
    if (body.previous) payload.previous = String(body.previous);
    // B21: same `input.signal` contract as `revise` — see the note there.
    const requestOptions = { timeoutMs: AI_TIMEOUT_MS };
    if (body.signal) requestOptions.signal = body.signal;
    return api('revise.selection', payload, requestOptions);
  }

  // -------------------------------- streaming --------------------------------
  //
  // P2-14: both NDJSON surfaces used to own a bare read loop. On an abort (the
  // panel closed, or 「再改一版」 started a newer request) `reader.read()` rejected
  // with a bare DOMException that had no `code`, the reader was never canceled,
  // and a host that stopped sending mid-stream left the promise pending forever.
  // One helper now owns the loop: normalize abort errors, cancel the reader in
  // `finally`, and bound both the idle gap and the total time.

  const STREAM_IDLE_TIMEOUT_MS = 2 * 60 * 1000;

  function streamTimeoutError() {
    const err = new Error('读取 AI 响应超时，请重试');
    err.code = 'stream-timeout';
    return err;
  }

  function isAbortLike(err) {
    if (!err) return false;
    if (err.name === 'AbortError') return true;
    const code = err.code || (err.cause && err.cause.code);
    return code === 'ABORT_ERR' || code === 20;
  }

  /** One `reader.read()` bounded by the idle timeout; abort/limit become coded errors. */
  async function readStreamChunk(reader, signal) {
    if (signal && signal.aborted) throw abortedError();
    let timer = 0;
    const idle = new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(streamTimeoutError()), STREAM_IDLE_TIMEOUT_MS);
    });
    try {
      return await Promise.race([reader.read(), idle]);
    } catch (err) {
      if (isAbortLike(err) || (signal && signal.aborted)) throw abortedError();
      throw err;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  /**
   * Consumes an NDJSON body through `handleLine`, then always releases the reader.
   *
   * The total budget is the same `AI_TIMEOUT_MS` the unary AI route uses, so a
   * host that keeps the socket alive but never finishes cannot hold the panel.
   */
  async function consumeStream(response, handleLine, signal) {
    const deadline = Date.now() + AI_TIMEOUT_MS;
    if (response.body && typeof response.body.getReader === 'function') {
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      try {
        for (;;) {
          if (signal && signal.aborted) throw abortedError();
          if (Date.now() >= deadline) throw streamTimeoutError();
          // eslint-disable-next-line no-await-in-loop
          const step = await readStreamChunk(reader, signal);
          if (step.done) break;
          buffer += decoder.decode(step.value, { stream: true });
          let nl = buffer.indexOf('\n');
          while (nl >= 0) {
            handleLine(buffer.slice(0, nl));
            buffer = buffer.slice(nl + 1);
            nl = buffer.indexOf('\n');
          }
        }
        buffer += decoder.decode();
        handleLine(buffer);
      } finally {
        try {
          await reader.cancel();
        } catch (err) {
          /* the stream may already be closed */
        }
      }
      return;
    }
    let text;
    try {
      text = await response.text();
    } catch (err) {
      if (isAbortLike(err) || (signal && signal.aborted)) throw abortedError();
      throw err;
    }
    if (signal && signal.aborted) throw abortedError();
    String(text).split('\n').forEach(handleLine);
  }

  /** `response.text()` for the unary fallback, with abort normalized the same way. */
  async function readBodyText(response, signal) {
    try {
      return await response.text();
    } catch (err) {
      if (isAbortLike(err) || (signal && signal.aborted)) throw abortedError();
      throw err;
    }
  }

  /**
   * R76: the same rewrite as a stream of NDJSON events.
   *
   * `handlers.onEvent` receives `{type:'progress'|'suggestion'|'done'|'error'}`;
   * the promise resolves with the collected list once the stream ends, so the
   * caller can cache the result and still paint each card as it arrives.
   *
   * A browser without a readable body (or a proxy that buffers it) still works:
   * the whole response is read and split on newlines.
   */
  async function reviseSelectionStream(input, handlers) {
    const body = input && typeof input === 'object' ? input : {};
    const onEvent = handlers && typeof handlers.onEvent === 'function' ? handlers.onEvent : function () {};
    const payload = { text: String(body.text == null ? '' : body.text) };
    if (body.before) payload.before = String(body.before);
    if (body.after) payload.after = String(body.after);
    if (body.note) payload.note = String(body.note);
    if (body.previous) payload.previous = String(body.previous);

    const url = apiUrl('revise.selection.stream');
    // R81: the caller owns an AbortController, so closing the window (or asking
    // 「再改一版」 again) cuts the HTTP stream and, through it, the host's model
    // call. Without this the run continued to completion and billed for it.
    const signal = handlers && handlers.signal ? handlers.signal : undefined;
    let response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        credentials: 'same-origin',
        ...(signal ? { signal } : {}),
      });
    } catch (err) {
      const aborted = signal && signal.aborted;
      const error = new Error(aborted ? '已取消' : '网络请求失败：' + (err && err.message ? err.message : String(err)));
      if (aborted) error.code = 'aborted';
      throw error;
    }
    if (!response || !response.ok) throw new Error('接口不可用：HTTP ' + (response ? response.status : '?'));

    // R93: a host older than the streaming route (or a proxy in between) answers
    // with the unary JSON envelope instead of NDJSON. Parsing that as a stream
    // produced no suggestions and no error, so the panel confidently reported
    // "这一章没有被标出的明显问题" without the model ever running. Detect it
    // here and either use the unary payload or throw, which sends the panel down
    // its `reviseSafe` fallback.
    const contentType = String(
      (response.headers && typeof response.headers.get === 'function' && response.headers.get('content-type')) || '',
    ).toLowerCase();
    if (contentType.indexOf('ndjson') < 0 && contentType.indexOf('application/json') >= 0) {
      const raw = await readBodyText(response, signal);
      let envelope = null;
      try {
        envelope = JSON.parse(raw);
      } catch (err) {
        /* not JSON after all — fall through to the generic error */
      }
      if (envelope && envelope.ok === true && envelope.data) {
        return {
          suggestions: Array.isArray(envelope.data.suggestions) ? envelope.data.suggestions : [],
          model: String(envelope.data.model || ''),
          usedModel: envelope.data.usedModel || null,
        };
      }
      const message =
        envelope && envelope.error && envelope.error.message
          ? String(envelope.error.message)
          : '审读接口没有返回可读结果';
      const error = new Error(message);
      error.code = (envelope && envelope.error && envelope.error.code) || 'stream-unavailable';
      throw error;
    }

    const suggestions = [];
    let model = '';
    let failure = null;
    let sawDone = false;
    let emptyReplies = 0;
    const handleLine = (line) => {
      const text = String(line || '').trim();
      if (!text) return;
      let event = null;
      try {
        event = JSON.parse(text);
      } catch (err) {
        return;
      }
      if (!event || typeof event !== 'object') return;
      if (event.type === 'suggestion' && event.item) {
        suggestions.push(event.item);
        try {
          onEvent(event);
        } catch (err) {
          /* a broken listener must not kill the stream */
        }
        return;
      }
      if (event.type === 'done') {
        sawDone = true;
        model = String(event.model || '');
        emptyReplies = Number(event.emptyReplies) || 0;
        return;
      }
      if (event.type === 'error') {
        failure = new Error(String(event.message || '模型调用失败'));
        // R247: keep the host's error code so the UI can render it and the
        // caller can tell "truncated / unparseable reply" from a transport drop.
        if (event.code) failure.code = String(event.code);
        return;
      }
      try {
        onEvent(event);
      } catch (err) {
        /* ignore */
      }
    };

    // P2-14: one loop for both surfaces — abort normalization, reader cancel in
    // `finally`, idle/total timeout. It throws before we look at `failure`, so a
    // cancelled run is reported as cancelled instead of "no suggestions".
    await consumeStream(response, handleLine, signal);
    if (signal && signal.aborted) throw abortedError();

    // R247: an error after some cards arrived (e.g. model-truncated) is still a
    // failure. The caller keeps the partial cards and shows the error banner.
    if (failure) throw failure;
    // R99: same two fallbacks as reviseStream. Without them an empty answer or
    // a cut-off connection read as "no suggestions" and the panel said the
    // selection was fine, when in fact the request had failed.
    if (!suggestions.length && emptyReplies > 0) {
      const error = new Error('模型这次没有返回内容，正在换一种方式重试');
      error.code = 'model-empty';
      throw error;
    }
    if (!suggestions.length && !sawDone && !failure) {
      const error = new Error('审读接口没有返回结果');
      error.code = 'stream-empty';
      throw error;
    }
    return { suggestions: suggestions, model: model, emptyReplies: emptyReplies };
  }

  /**
   * R91: chapter advice as NDJSON — the streaming twin of `revise`.
   *
   * The host emits `progress` / `suggestion` / `done` / `error` lines; the panel
   * gets each card through `onEvent` while the model is still writing. Same
   * contract as `reviseSelectionStream`: the caller owns the AbortController so a
   * closed panel stops the host's model call instead of billing for it.
   */
  async function reviseStream(input, handlers) {
    const body = input && typeof input === 'object' ? input : {};
    const onEvent = handlers && typeof handlers.onEvent === 'function' ? handlers.onEvent : function () {};
    const payload = {
      text: String(body.text == null ? '' : body.text),
      focus: String(body.focus == null || body.focus === '' ? 'all' : body.focus),
    };
    if (body.note) payload.note = String(body.note);
    if (body.provider) payload.provider = String(body.provider);
    if (body.model) payload.model = String(body.model);

    const url = apiUrl('revise.stream');
    const signal = handlers && handlers.signal ? handlers.signal : undefined;
    let response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        credentials: 'same-origin',
        ...(signal ? { signal } : {}),
      });
    } catch (err) {
      const aborted = signal && signal.aborted;
      const error = new Error(aborted ? '已取消' : '网络请求失败：' + (err && err.message ? err.message : String(err)));
      if (aborted) error.code = 'aborted';
      throw error;
    }
    if (!response || !response.ok) throw new Error('接口不可用：HTTP ' + (response ? response.status : '?'));

    // R93: a host older than the streaming route (or a proxy in between) answers
    // with the unary JSON envelope instead of NDJSON. Parsing that as a stream
    // produced no suggestions and no error, so the panel confidently reported
    // "这一章没有被标出的明显问题" without the model ever running. Detect it
    // here and either use the unary payload or throw, which sends the panel down
    // its `reviseSafe` fallback.
    const contentType = String(
      (response.headers && typeof response.headers.get === 'function' && response.headers.get('content-type')) || '',
    ).toLowerCase();
    if (contentType.indexOf('ndjson') < 0 && contentType.indexOf('application/json') >= 0) {
      const raw = await readBodyText(response, signal);
      let envelope = null;
      try {
        envelope = JSON.parse(raw);
      } catch (err) {
        /* not JSON after all — fall through to the generic error */
      }
      if (envelope && envelope.ok === true && envelope.data) {
        return {
          suggestions: Array.isArray(envelope.data.suggestions) ? envelope.data.suggestions : [],
          model: String(envelope.data.model || ''),
          usedModel: envelope.data.usedModel || null,
        };
      }
      const message =
        envelope && envelope.error && envelope.error.message
          ? String(envelope.error.message)
          : '审读接口没有返回可读结果';
      const error = new Error(message);
      error.code = (envelope && envelope.error && envelope.error.code) || 'stream-unavailable';
      throw error;
    }

    const suggestions = [];
    let model = '';
    let failure = null;
    let sawDone = false;
    let emptyReplies = 0;
    const handleLine = (line) => {
      const text = String(line || '').trim();
      if (!text) return;
      let event = null;
      try {
        event = JSON.parse(text);
      } catch (err) {
        return;
      }
      if (!event || typeof event !== 'object') return;
      if (event.type === 'suggestion' && event.item) {
        suggestions.push(event.item);
        try {
          onEvent(event);
        } catch (err) {
          /* a broken listener must not kill the stream */
        }
        return;
      }
      if (event.type === 'done') {
        sawDone = true;
        model = String(event.model || '');
        emptyReplies = Number(event.emptyReplies) || 0;
        return;
      }
      if (event.type === 'error') {
        failure = new Error(String(event.message || '模型调用失败'));
        // R247: keep the host's error code so the UI can render it and the
        // caller can tell "truncated / unparseable reply" from a transport drop.
        if (event.code) failure.code = String(event.code);
        return;
      }
      try {
        onEvent(event);
      } catch (err) {
        /* ignore */
      }
    };

    // P2-14: the same guarded loop as `reviseSelectionStream`.
    await consumeStream(response, handleLine, signal);
    if (signal && signal.aborted) throw abortedError();

    // R247: any stream-level error is a failure, even after some cards arrived:
    // the caller keeps the partial cards and shows the error banner.
    if (failure) throw failure;
    // R93: `done` with zero cards can mean the model replied with nothing
    // (a reasoning model that spent its whole budget thinking, for example).
    // That is not "this chapter is clean" — throw so the caller can retry on
    // the unary route, which has model failover.
    if (!suggestions.length && emptyReplies > 0) {
      const error = new Error('模型这次没有返回内容，正在换一种方式重试');
      error.code = 'model-empty';
      throw error;
    }
    // A stream that never even reached `done` (truncated, or a host that does
    // not speak NDJSON) must not be read as an empty result either.
    if (!suggestions.length && !sawDone && !failure) {
      const error = new Error('审读接口没有返回结果');
      error.code = 'stream-empty';
      throw error;
    }
    return { suggestions: suggestions, model: model, emptyReplies: emptyReplies };
  }

  // ---- client state / password verifier (R80) -------------------------------
  //
  // localStorage and IndexedDB both live in the Harness WebView profile, which a
  // host reinstall can replace; `DSH_HOME` survives. These wrappers mirror the
  // password verifier, the settings row and the layout prefs there so a wiped
  // profile can recover them.
  function clientStateGet() {
    return api('client.state', {});
  }
  function clientSaveSettings(settings) {
    return api('client.saveSettings', { settings: settings || {} });
  }
  function clientSavePrefs(prefs) {
    return api('client.savePrefs', { prefs: prefs || {} });
  }
  function cryptoState() {
    return api('crypto.state', {});
  }
  function cryptoSave(meta) {
    return api('crypto.save', meta && typeof meta === 'object' ? meta : {});
  }
  function cryptoClear() {
    return api('crypto.clear', {});
  }

  /**
   * R87: asks the host to write the OS clipboard.
   *
   * The WebView's async clipboard API can be denied; the host's Electron
   * clipboard (or the platform's clip/pbcopy) is not. A whole chapter plus the
   * existing issues is a few tens of KB, hence the generous deadline.
   */
  function clipboardWrite(text) {
    return api('clipboard.write', { text: String(text == null ? '' : text) }, { timeoutMs: 15000 });
  }

  // R184: the native document strip (摸鱼模式). The host owns the Electron
  // window; these three calls are only the handshake and the commit channel.
  function moyuOpen(payload) {
    return api('moyu.open', payload || {}, { timeoutMs: 15000 });
  }

  function moyuPoll(since) {
    return api('moyu.poll', { since: Number(since) || 0 }, { timeoutMs: 15000 });
  }

  function moyuAck(revision) {
    return api('moyu.ack', { revision: Number(revision) || 0 }, { timeoutMs: 15000 });
  }

  function moyuClose() {
    return api('moyu.close', {}, { timeoutMs: 15000 });
  }

  // R246：局域网同步与配对。宿主侧的路由（pair.info / sync.push / sync.pull）
  // 一直在，但客户端封装在重构里丢了——90-app 每 6 秒的 pushSync / pullSync 与
  // 挂载时的 pair.info 每次都抛 TypeError 被 catch 吞掉，配对页永远显示「未启动」。
  // 这里只是把三个真正被调用的入口接回宿主，不改变任何同步协议。
  function syncPush(books) {
    // 90-app 的 syncLibrary() 传的是「书数组」，而宿主 normalizeLibrary()
    // 只认 `{ books: [...] }`（数组会被当成空库，推上去等于什么都没同步）。
    // 这里统一成宿主契约；传对象时原样透传。
    const payload = Array.isArray(books) ? { books } : books;
    return api('sync.push', payload, { timeoutMs: 60000 });
  }

  function syncPull() {
    return api('sync.pull', {}, { timeoutMs: 60000 });
  }

  function pairInfo() {
    return api('pair.info', {}, { timeoutMs: 30000 });
  }

  // 手机版：设置里的「手机」页用这组入口生成一次性配对二维码、查询是否已被扫走，
  // 并管理已配对的手机。pair.start 同时会确保局域网监听已启动并返回 webUrl/webSvg。
  function pairStart() {
    return api('pair.start', {}, { timeoutMs: 45000 });
  }

  function pairStatus() {
    return api('pair.status', {}, { timeoutMs: 20000 });
  }

  function pairCancel() {
    return api('pair.cancel', {}, { timeoutMs: 15000 });
  }

  function pairRemove(id) {
    return api('pair.remove', { id: String(id || '') }, { timeoutMs: 20000 });
  }

  NW.apiUrl = apiUrl;
  NW.api = api;

  NW.io = {
    pickFiles: pickFiles,
    importFile: importFile,
    exportProject: exportProject,
    exportAll: exportAll,
    download: download,
    exportBackupJson: exportBackupJson,
    importBackupJson: importBackupJson,
    saveBackup: saveBackup,
    ping: ping,
    toBase64: toBase64,
    fromBase64: fromBase64,
    /** R80: durable copies of the client half's small pieces (see 15-crypto). */
    client: {
      state: clientStateGet,
      saveSettings: clientSaveSettings,
      savePrefs: clientSavePrefs,
    },
    crypto: {
      state: cryptoState,
      save: cryptoSave,
      clear: cryptoClear,
    },
    clipboard: {
      write: clipboardWrite,
    },
    /** R184: native always-on-top document strip (Electron host only). */
    moyu: {
      open: moyuOpen,
      poll: moyuPoll,
      ack: moyuAck,
      close: moyuClose,
    },
    /** R131: one paragraph of speech from the host (Edge online / custom API). */
    tts: {
      speak: (payload) => api('tts', payload, { timeoutMs: 120000 }),
    },
    library: {
      get: libraryGet,
      set: librarySet,
      mirror: libraryMirror,
      pick: libraryPick,
      restore: libraryRestore,
      list: libraryList,
      decryptTo: libraryDecryptTo,
    },
    journals: {
      list: journalsList,
      save: journalsSave,
      remove: journalsRemove,
      newId: journalsNewId,
      recommend: journalsRecommend,
      email: journalsEmail,
      importEmails: journalsImportEmails,
    },
    submit: {
      prepare: submitPrepare,
      send: submitSend,
      record: submitRecord,
      update: submitUpdate,
      attachment: submitAttachment,
      recommend: journalsRecommend,
      smtpStatus: smtpStatus,
      smtpConfigure: smtpConfigure,
      smtpTest: smtpTest,
      smtpPresets: smtpPresets,
    },
    inbox: {
      status: imapStatus,
      configure: imapConfigure,
      test: imapTest,
      presets: imapPresets,
      list: inboxList,
      read: inboxRead,
      remove: inboxDelete,
    },
    sync: {
      push: syncPush,
      pull: syncPull,
    },
    pair: {
      info: pairInfo,
      start: pairStart,
      status: pairStatus,
      cancel: pairCancel,
      remove: pairRemove,
    },
  };

  /**
   * R133: 查阅. A lookup is deliberately outside NW.ai — it is a network read,
   * not an editorial suggestion, and the panel must stay usable when no model
   * is configured at all.
   */
  function searchQuery(engine, query) {
    return api(
      'search',
      { engine: String(engine || 'bing'), query: String(query == null ? '' : query) },
      { timeoutMs: 20000 },
    );
  }

  /*
   * R133 ②: the model route. Bing is read on the host as material, the answer
   * comes back as prose plus the links it rested on. The timeout covers both
   * legs (12s for the RSS read, up to 90s for the model).
   */
  function askQuestion(question) {
    return api('ask', { question: String(question == null ? '' : question) }, { timeoutMs: 120000 });
  }

  NW.search = { query: searchQuery, ask: askQuestion };

  NW.ai = {
    models: models,
    revise: revise,
    reviseSelection: reviseSelection,
    reviseSelectionStream: reviseSelectionStream,
    // R91: the chapter-level stream; `reviseSafe` remains the failover fallback.
    reviseStream: reviseStream,
    selftest: selftest,
    // R34: failover-aware variants. `revise` stays bare so the dialogs that
    // manage their own picker keep exact control.
    reviseSafe: reviseSafe,
    reviseSelectionSafe: reviseSelectionSafe,
    // R241 · F2：AI 给选定版本的章节稿打分（裸调用 + 故障转移变体）。
    score: score,
    scoreSafe: scoreSafe,
    scoreErrorText: scoreErrorText,
    scoreErrorDetail: scoreErrorDetail,
    // R243：AI 侧失败的统一口径。英文原文只进「技术详情」，标题行给中文。
    humanError: humanError,
    humanErrorDetail: humanErrorDetail,
    candidates: modelCandidates,
  };
})();
