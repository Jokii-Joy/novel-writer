/*
 * 精神空间 · 手机离线版启动器（R277 → R284 多地址切换 + 局域网自动发现）
 *
 * 这个文件会被内联进「精神空间离线版.html」/安卓 APK。它先恢复下载那一刻的
 * 手稿快照，然后在本地执行 app.js；同步引擎一个字不改，只把请求地址换成
 * 已保存的电脑地址之一。电脑可达时自动推送待同步操作并拉取电脑改动；电脑
 * 不可达时，所有改动只写在本机 localStorage。
 *
 * R280：记住多个常用地址（家里 Wi-Fi、公司 Wi-Fi、手机热点、Tailscale 等）。
 * 启动、回到前台、网络恢复或手动同步时，并行 ping 每个已保存地址的
 * /nw/v1/ping，优先保持当前可用地址；当前地址失效时自动切换到同一台已配对
 * 电脑的其他可用地址，写回 localStorage 并通知界面。
 *
 * 为了让离线文件不必每次更新都重新下载，它每次打开都会在后台向电脑取最新的
 * app.js / style.css，成功后缓存到本机，下一次打开自动使用新界面。
 *
 * R284：电脑的局域网 IP 由路由器 DHCP 分配，重启或租约到期后可能变化
 * （如 192.168.0.6 → 192.168.0.4）。当已保存地址都连不上时，在已知地址
 * 所在的 /24 私网内并发探测 /nw/v1/ping，只认 deviceId 与已配对电脑一致的
 * 节点，找到后自动记住并切换；随后立即取新版 app.js / style.css，
 * 不再出现“地址变了所以离线页永远停在旧版”的情况。
 */
(function () {
  'use strict';

  var SEED_ID = 'nwOfflineSeed';
  var STATE_KEY = 'nw-mobile-v1';
  var STATE_META_KEY = 'nw-mobile-state-meta-v1';
  var CANON_KEY = 'nw-mobile-v1-canon';
  var SEED_META_KEY = 'nw-mobile-offline-seed-v1';
  var ASSET_KEY = 'nw-mobile-offline-assets-v1';
  var API_KEY = 'nw-mobile-offline-api-v1';
  var APIS_KEY = 'nw-mobile-offline-apis-v1';
  var CHECK_INTERVAL_MS = 20000;
  var PROBE_TIMEOUT_MS = 1400;
  var PROBE_CACHE_MS = 2000;
  var LAN_PROTOCOL = 'nw-lan/1';
  var DISCOVERY_CACHE_MS = 20000;
  var SCAN_TIMEOUT_MS = 700;
  var SCAN_CONCURRENCY = 32;
  var SCAN_MAX_SUBNETS = 2;

  function normalizeApiBase(raw) {
    var text = String(raw == null ? '' : raw).trim();
    if (!text) return '';
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) text = 'http://' + text;
    var u;
    try { u = new URL(text); } catch (e) { return ''; }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
    if (!u.hostname || u.username || u.password) return '';
    if (u.protocol === 'http:' && !u.port) {
      try { u.port = '41288'; } catch (e) { return ''; }
    }
    return u.origin;
  }

  function showFatal(message) {
    var app = document.getElementById('app');
    if (!app) return;
    app.innerHTML = '';
    var box = document.createElement('div');
    box.className = 'pair-wrap';
    var card = document.createElement('section');
    card.className = 'pair-card';
    var title = document.createElement('h1');
    title.className = 'pair-title';
    title.textContent = '离线版打不开';
    var desc = document.createElement('p');
    desc.className = 'pair-desc';
    desc.textContent = message;
    card.appendChild(title);
    card.appendChild(desc);
    box.appendChild(card);
    app.appendChild(box);
  }

  var seedNode = document.getElementById(SEED_ID);
  var seed = null;
  try { seed = JSON.parse(seedNode && seedNode.textContent ? seedNode.textContent : 'null'); } catch (e) { seed = null; }
  if (!seed || typeof seed.js !== 'string' || typeof seed.css !== 'string' || !seed.apiBase) {
    showFatal('这个离线文件不完整或已损坏。请回到电脑上的精神空间，在「手机」页面重新下载离线版。');
    return;
  }

  function addUnique(list, base) {
    if (base && list.indexOf(base) < 0) list.push(base);
  }

  function readStoredApis() {
    try {
      var raw = window.localStorage.getItem(APIS_KEY);
      if (raw == null) return null;
      var parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return null;
      var out = [];
      for (var i = 0; i < parsed.length; i += 1) addUnique(out, normalizeApiBase(parsed[i]));
      return out;
    } catch (e) { return null; }
  }

  var savedApiBase = '';
  try { savedApiBase = normalizeApiBase(window.localStorage.getItem(API_KEY) || ''); } catch (e) { savedApiBase = ''; }
  var seedApiBase = normalizeApiBase(seed.apiBase) || String(seed.apiBase).replace(/\/+$/, '');
  var storedApis = readStoredApis();
  var apiBases = [];
  if (storedApis && storedApis.length) {
    // R280 之后的正常情况：列表是唯一事实来源（允许用户删掉下载时自带的地址）。
    for (var si = 0; si < storedApis.length; si += 1) addUnique(apiBases, storedApis[si]);
    addUnique(apiBases, savedApiBase);
  } else {
    // 首次打开：把 R278 的单地址（若有）和下载时地址都收进列表。
    addUnique(apiBases, savedApiBase);
    addUnique(apiBases, seedApiBase);
  }
  if (!apiBases.length) addUnique(apiBases, seedApiBase);
  var apiBase = (savedApiBase && apiBases.indexOf(savedApiBase) >= 0) ? savedApiBase : (apiBases[0] || seedApiBase);
  var lastCheckAt = 0;

  function persistApiSettings() {
    try {
      window.localStorage.setItem(APIS_KEY, JSON.stringify(apiBases));
      window.localStorage.setItem(API_KEY, apiBase);
    } catch (e) { /* 存不下时本次打开仍生效 */ }
  }

  function emitApiChange(previous, auto, reason) {
    var detail = { base: apiBase, previous: previous, auto: !!auto, reason: reason || '' };
    try {
      var ev;
      if (typeof window.CustomEvent === 'function') {
        ev = new window.CustomEvent('nw-api-base-change', { detail: detail });
      } else {
        ev = document.createEvent('CustomEvent');
        ev.initCustomEvent('nw-api-base-change', false, false, detail);
      }
      window.dispatchEvent(ev);
    } catch (e) { /* 老 WebView 不支持事件时只是没有提示 */ }
  }

  function activateBase(next, opts) {
    var prev = apiBase;
    apiBase = next;
    window.__NW_OFFLINE__.apiBase = next;
    persistApiSettings();
    lastProbeCache = null;
    lastCheckAt = 0;
    scheduleRefresh();
    if (prev !== next) emitApiChange(prev, !!(opts && opts.auto), opts && opts.reason);
  }

  // 记住并切换到新地址。已存在则只切换；不存在则加入列表末尾。
  function setApiBase(raw) {
    var next = normalizeApiBase(raw);
    if (!next) return '';
    addUnique(apiBases, next);
    if (next !== apiBase) activateBase(next, { auto: false, reason: 'manual' });
    else persistApiSettings();
    return next;
  }

  // 删除一个已保存地址；至少保留一个。删掉当前地址时自动切到列表第一个。
  function removeApiBase(raw) {
    var target = normalizeApiBase(raw);
    if (!target) return { ok: false, reason: 'invalid' };
    var idx = apiBases.indexOf(target);
    if (idx < 0) return { ok: false, reason: 'missing' };
    if (apiBases.length <= 1) return { ok: false, reason: 'last', base: apiBase };
    apiBases.splice(idx, 1);
    if (target === apiBase) {
      activateBase(apiBases[0], { auto: false, reason: 'removed' });
      return { ok: true, removed: target, base: apiBase, switched: true };
    }
    persistApiSettings();
    return { ok: true, removed: target, base: apiBase, switched: false };
  }

  function getApiBases() { return apiBases.slice(); }

  // 单地址 ping：成功返回 {deviceId, deviceName, ...}，不可达/不是精神空间电脑返回 null。
  function probeBase(base, timeoutMs) {
    if (!base || !window.fetch) return Promise.resolve(null);
    var controller = null;
    try { if (window.AbortController) controller = new window.AbortController(); } catch (e) { controller = null; }
    var options = { cache: 'no-store' };
    if (controller) options.signal = controller.signal;
    var limit = Math.max(250, Number(timeoutMs) || PROBE_TIMEOUT_MS);
    var timer = setTimeout(function () {
      if (controller) { try { controller.abort(); } catch (e) { /* ignore */ } }
    }, limit);
    return fetch(base + '/nw/v1/ping?probe=' + Date.now(), options).then(function (res) {
      if (!res || !res.ok) return null;
      return res.json().catch(function () { return null; });
    }).then(function (data) {
      clearTimeout(timer);
      if (!data || data.ok !== true || data.protocol !== LAN_PROTOCOL || !data.deviceId) return null;
      return data;
    }).catch(function () { clearTimeout(timer); return null; });
  }

  var probeInFlight = null;
  var lastProbeCache = null;

  function isPrivateLanIPv4(host) {
    var m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(String(host || ''));
    if (!m) return false;
    var a = +m[1], b = +m[2], c = +m[3], d = +m[4];
    if (a > 255 || b > 255 || c > 255 || d > 255) return false;
    return a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31);
  }

  // 从已保存地址和下载时的地址推导同一个 /24 私网（最多两个网段），
  // 端口沿用原地址（通常是 41288）。不扫描 100.64/10 等非局域网地址。
  function discoveryTargets() {
    var sources = [];
    addUnique(sources, apiBase);
    addUnique(sources, seedApiBase);
    for (var b = 0; b < apiBases.length; b += 1) addUnique(sources, apiBases[b]);
    var targets = [];
    var seen = {};
    var prefixes = 0;
    for (var i = 0; i < sources.length && prefixes < SCAN_MAX_SUBNETS; i += 1) {
      var u;
      try { u = new URL(sources[i]); } catch (e) { continue; }
      if (u.protocol !== 'http:' || !isPrivateLanIPv4(u.hostname)) continue;
      var parts = u.hostname.split('.');
      var prefix = parts[0] + '.' + parts[1] + '.' + parts[2] + '.';
      var port = u.port || '41288';
      var key = prefix + ':' + port;
      if (seen[key]) continue;
      seen[key] = true;
      prefixes += 1;
      for (var n = 1; n <= 254; n += 1) {
        var base = 'http://' + prefix + n + ':' + port;
        if (apiBases.indexOf(base) >= 0) continue;
        targets.push(base);
      }
    }
    return targets;
  }

  var scanInFlight = null;
  var lastScanAt = 0;
  var lastScanResult = null;

  // 在局域网里找“同一台已配对电脑”。只匹配 deviceId === hostId，
  // 不会因为别的设备也装了精神空间就贸然切过去。
  function scanLanForHost(hostId, force) {
    if (!hostId || !window.fetch) return Promise.resolve('');
    if (scanInFlight) return scanInFlight;
    var now = Date.now();
    if (lastScanResult && lastScanResult.hostId === hostId) {
      if (lastScanResult.base && now - lastScanAt < DISCOVERY_CACHE_MS) return Promise.resolve(lastScanResult.base);
      if (!lastScanResult.base && !force && now - lastScanAt < DISCOVERY_CACHE_MS) return Promise.resolve('');
    }
    var targets = discoveryTargets();
    if (!targets.length) return Promise.resolve('');
    lastScanAt = now;
    var next = 0;
    var found = '';
    function worker() {
      if (found) return Promise.resolve();
      var base = '';
      while (next < targets.length) {
        var candidate = targets[next];
        next += 1;
        if (apiBases.indexOf(candidate) < 0) { base = candidate; break; }
      }
      if (!base) return Promise.resolve();
      return probeBase(base, SCAN_TIMEOUT_MS).then(function (info) {
        if (found) return;
        if (info && info.deviceId === hostId) { found = base; return; }
        return worker();
      });
    }
    var workers = [];
    var count = Math.min(SCAN_CONCURRENCY, targets.length);
    for (var w = 0; w < count; w += 1) workers.push(worker());
    var run = Promise.all(workers).then(function () {
      lastScanAt = Date.now();
      lastScanResult = { hostId: hostId, base: found, at: lastScanAt };
      if (found) {
        addUnique(apiBases, found);
        activateBase(found, { auto: true, reason: 'discover' });
        lastProbeCache = { at: Date.now(), hostId: hostId, base: found };
      }
      return found;
    }).catch(function () { return ''; });
    scanInFlight = run;
    run.then(function () { if (scanInFlight === run) scanInFlight = null; },
             function () { if (scanInFlight === run) scanInFlight = null; });
    return run;
  }

  /*
   * 在所有已保存地址里找一台可用的电脑，必要时扫描局域网发现新 IP。规则：
   *   1. 当前地址可达且就是已配对的那台电脑 → 保持不变（避免来回跳）；
   *   2. 否则优先选 deviceId 等于已配对 hostId 的其他地址；
   *   3. 已保存地址都找不到 hostId 时，扫描同一 /24 局域网；找到同一台电脑
   *      就自动加入地址簿并切换（reason: discover）；
   *   4. 扫描也没有，但某地址有精神空间响应 → 先切过去，让同步引擎给出
   *      明确的「重新配对」提示，而不是一直假装离线；
   *   5. 全部不可达 → 返回 ''，不改动当前地址。
   * 找到并切换后会更新 API_KEY / APIS_KEY 并派发 nw-api-base-change 事件。
   */
  function ensureReachableBase(hostId, opts) {
    var force = !!(opts && opts.force);
    var host = String(hostId || '');
    if (!apiBases.length) return Promise.resolve('');
    if (probeInFlight) return probeInFlight;
    var now = Date.now();
    if (!force && lastProbeCache && lastProbeCache.hostId === host && now - lastProbeCache.at < PROBE_CACHE_MS) {
      return Promise.resolve(lastProbeCache.base);
    }
    var ordered = [];
    if (apiBases.indexOf(apiBase) >= 0) ordered.push(apiBase);
    for (var i = 0; i < apiBases.length; i += 1) {
      if (ordered.indexOf(apiBases[i]) < 0) ordered.push(apiBases[i]);
    }
    var p = Promise.all(ordered.map(function (base) {
      return probeBase(base).then(function (info) { return { base: base, info: info }; });
    })).then(function (results) {
      var current = null;
      for (var j = 0; j < results.length; j += 1) {
        if (results[j].base === apiBase) current = results[j];
      }
      var chosen = '';
      if (current && current.info && (!host || current.info.deviceId === host)) chosen = current.base;
      if (!chosen) {
        for (var k = 0; k < results.length; k += 1) {
          if (results[k].info && (!host || results[k].info.deviceId === host)) { chosen = results[k].base; break; }
        }
      }
      function finish(fallbackAllowed) {
        if (!chosen && fallbackAllowed) {
          if (current && current.info) chosen = current.base;
          if (!chosen) {
            for (var m = 0; m < results.length; m += 1) {
              if (results[m].info) { chosen = results[m].base; break; }
            }
          }
        }
        if (chosen && chosen !== apiBase) activateBase(chosen, { auto: true, reason: 'auto' });
        lastProbeCache = { at: Date.now(), hostId: host, base: chosen };
        return chosen;
      }
      if (chosen || !host) return finish(true);
      return scanLanForHost(host, force).then(function (discovered) {
        if (discovered) {
          chosen = discovered;
          lastProbeCache = { at: Date.now(), hostId: host, base: chosen };
          return chosen;
        }
        return finish(true);
      });
    }).catch(function () { return ''; });
    probeInFlight = p;
    p.then(function () { if (probeInFlight === p) probeInFlight = null; },
           function () { if (probeInFlight === p) probeInFlight = null; });
    return p;
  }

  // 同一台手机可能在浏览器里打开来自不同电脑、不同版本的离线文件；localStorage 是共用的。
  // 缓存只对“同一台已配对电脑、同一份内嵌资源”的离线文件有效，避免旧缓存把新文件盖回旧界面。
  function assetSignature(text) {
    var hash = 5381;
    for (var i = 0; i < text.length; i += 1) hash = ((hash << 5) + hash + text.charCodeAt(i)) | 0;
    return (hash >>> 0).toString(36) + ':' + text.length;
  }
  var seedHostId = seed.state && seed.state.session ? String(seed.state.session.hostId || '') : '';
  var seedAssetsAt = Number(seed.assetsAt || 0);
  var seedSig = assetSignature(seed.js) + '|' + assetSignature(seed.css);
  var cache = null;
  try { cache = JSON.parse(window.localStorage.getItem(ASSET_KEY) || 'null'); } catch (e) { cache = null; }
  var useCache = !!(cache && cache.v === 1 && typeof cache.js === 'string' && typeof cache.css === 'string' && seedHostId && cache.hostId === seedHostId && cache.seedAt === seedAssetsAt && cache.seedSig === seedSig);
  var active = useCache ? { js: cache.js, css: cache.css } : { js: seed.js, css: seed.css };

  window.__NW_OFFLINE__ = {
    apiBase: apiBase,
    exportedAt: seed.exportedAt || 0,
    getAssets: function () { return { js: active.js, css: active.css }; },
    assetsUpdated: false,
    // R280：已保存的常用地址列表 + 单地址兼容接口。
    getApiBases: getApiBases,
    setApiBase: setApiBase,
    removeApiBase: removeApiBase,
    ensureReachableBase: ensureReachableBase,
    probeBase: probeBase,
    ensureFont: ensureFont,
    ensureFonts: ensureFonts
  };
  persistApiSettings();

  // Chrome shares one localStorage area for all file:// pages. Therefore this
  // cannot key "first open" on the file path alone:
  //   - never overwrite edits that have not reached the computer yet;
  //   - when a newer offline HTML is downloaded from the same paired computer
  //     and there is nothing pending, adopt the newer embedded snapshot;
  //   - after re-pairing to another computer with a clean local state, adopt
  //     the new computer's snapshot too.
  // Older snapshots never roll back a newer local state.
  try {
    // R341：小元数据与原始保存的 savedAt/长度对应时，启动器无需把整部百万字书库再解析一遍。
    // 旧版本没有元数据、数据损坏或任何字段对不上时，仍回退到完整解析，保持原有种子选择规则。
    var existingMeta = null;
    try { existingMeta = JSON.parse(window.localStorage.getItem(SEED_META_KEY) || 'null'); } catch (e) { existingMeta = null; }
    var seedSession = seed.state && seed.state.session ? seed.state.session : null;
    var existingRaw = window.localStorage.getItem(STATE_KEY) || '';
    var existingExists = !!existingRaw;
    var existingDeviceId = '', existingSecret = '', hasUnsynced = false;
    if (existingExists) {
      var compact = null;
      try { compact = JSON.parse(window.localStorage.getItem(STATE_META_KEY) || 'null'); } catch (eCompact) { compact = null; }
      var rawSavedAt = 0;
      var savedMatch = /^\{"v":1,"savedAt":(\d+),/.exec(existingRaw.slice(0, 48));
      if (savedMatch) rawSavedAt = Number(savedMatch[1]) || 0;
      if (compact && compact.v === 1 && compact.savedAt === rawSavedAt && compact.chars === existingRaw.length &&
          typeof compact.deviceId === 'string' && compact.deviceId && typeof compact.secret === 'string' && compact.secret) {
        existingDeviceId = compact.deviceId; existingSecret = compact.secret; hasUnsynced = !!compact.unsynced;
      } else {
        var existingState = null;
        try { existingState = JSON.parse(existingRaw); } catch (eState) { existingState = null; }
        if (!existingState || !existingState.session) {
          existingExists = false;
        } else {
          existingDeviceId = String(existingState.session.deviceId || '');
          existingSecret = String(existingState.session.secret || '');
          var pendingOps = Array.isArray(existingState.pendingOps) ? existingState.pendingOps : [];
          var drafts = existingState.drafts && typeof existingState.drafts === 'object' ? existingState.drafts : {};
          var draftKeys = Object.keys(drafts);
          for (var di = 0; di < draftKeys.length; di += 1) {
            if (drafts[draftKeys[di]] && drafts[draftKeys[di]].dirty) { hasUnsynced = true; break; }
          }
          if (pendingOps.length) hasUnsynced = true;
        }
      }
    }
    var sameWriter = !!(existingExists && seedSession &&
      existingDeviceId === seedSession.deviceId && existingSecret === seedSession.secret);
    var existingExportAt = existingMeta && seedSession && existingMeta.deviceId === seedSession.deviceId ? Number(existingMeta.exportedAt) || 0 : 0;
    var seedExportAt = Number(seed.exportedAt) || 0;
    var shouldSeed = !existingExists || (!hasUnsynced && (!sameWriter || seedExportAt > existingExportAt));
    var mismatchWithPending = !!(existingExists && !sameWriter && hasUnsynced);
    if (seed.state) {
      if (shouldSeed) {
        // 离线文件里只带恢复手稿需要的字段，且必须是 app 的持久化信封（v/savedAt）。
        // 旧文件若仍是内存 state，这里顺手升级，防止带 token 的旧格式被当成无效状态。
        var seedStoredState = seed.state.v === 1 ? seed.state : {
          v: 1,
          savedAt: Number(seed.exportedAt) || 0,
          session: seedSession,
          library: seed.state.library || { version: 1, updatedAt: 0, books: [], versions: [] },
          drafts: seed.state.drafts && typeof seed.state.drafts === 'object' ? seed.state.drafts : {},
          pendingOps: Array.isArray(seed.state.pendingOps) ? seed.state.pendingOps : [],
          conflicts: Array.isArray(seed.state.conflicts) ? seed.state.conflicts : [],
          lastSyncAt: Number(seed.state.lastSyncAt) || 0
        };
        var seedRaw = JSON.stringify(seedStoredState);
        try { window.localStorage.removeItem(CANON_KEY); window.localStorage.removeItem(STATE_META_KEY); } catch (eMark) { /* ignore */ }
        window.localStorage.setItem(STATE_KEY, seedRaw);
        try {
          window.localStorage.setItem(SEED_META_KEY, JSON.stringify({
            deviceId: seedSession ? seedSession.deviceId : '',
            exportedAt: seedExportAt
          }));
          var seedDrafts = seedStoredState.drafts && typeof seedStoredState.drafts === 'object' ? seedStoredState.drafts : {};
          var seedDraftKeys = Object.keys(seedDrafts);
          var seedUnsynced = Array.isArray(seedStoredState.pendingOps) && seedStoredState.pendingOps.length > 0;
          for (var sd = 0; sd < seedDraftKeys.length; sd += 1) {
            if (seedDrafts[seedDraftKeys[sd]] && seedDrafts[seedDraftKeys[sd]].dirty) { seedUnsynced = true; break; }
          }
          window.localStorage.setItem(STATE_META_KEY, JSON.stringify({
            v: 1, savedAt: Number(seedStoredState.savedAt) || 0, chars: seedRaw.length,
            deviceId: String(seedStoredState.session && seedStoredState.session.deviceId || ''),
            secret: String(seedStoredState.session && seedStoredState.session.secret || ''),
            unsynced: seedUnsynced
          }));
        } catch (eMeta) { /* non-fatal */ }
      }
    }
    if (mismatchWithPending) {
      setTimeout(function () {
        var toast = document.getElementById('toast');
        if (toast) {
          toast.textContent = '这个浏览器里还有另一个离线文件的未同步改动；已为你保留，请先回到原来的电脑同步。';
          toast.classList.add('show');
        }
      }, 900);
    }
  } catch (e) {
    showFatal('这个浏览器不允许本地网页保存数据。请改用 Chrome 或 Edge 打开离线版文件（并关闭无痕模式）。');
    return;
  }

  var styleEl = document.getElementById('nwOfflineStyle');
  if (styleEl) styleEl.textContent = active.css;

  // R340：字体仍完整随离线文件带走，但默认黑体不解析十几 MB 的 data-URI
  // CSS。新导出将字库放在不执行的原始数据块里，选到对应字体时才注入一条
  // @font-face；旧离线文件的 seed.fonts[].data 继续兼容。
  var OFFLINE_FONT_FAMILIES = ['NW FangSong', 'NW Kai', 'NW ShuSong'];
  var seedFonts = Array.isArray(seed.fonts) ? seed.fonts : [];
  var loadedFontFamilies = {};
  function rawFontData(family) {
    if (OFFLINE_FONT_FAMILIES.indexOf(family) < 0) return null;
    var fi, font, data;
    for (fi = 0; fi < seedFonts.length; fi += 1) {
      font = seedFonts[fi] || {};
      if (font.family !== family || typeof font.data !== 'string' || font.data.length < 10000) continue;
      return { family: family, data: font.data, node: null };
    }
    var nodes = document.querySelectorAll('script[data-nw-offline-font]');
    for (fi = 0; fi < nodes.length; fi += 1) {
      if (nodes[fi].getAttribute('data-nw-offline-font') !== family) continue;
      data = String(nodes[fi].textContent || '').replace(/\s+/g, '');
      if (data.length < 10000) return null;
      return { family: family, data: data, node: nodes[fi] };
    }
    return null;
  }
  function ensureFont(family) {
    var wanted = String(family || '');
    if (OFFLINE_FONT_FAMILIES.indexOf(wanted) < 0) return false;
    if (loadedFontFamilies[wanted]) return true;
    var font = rawFontData(wanted);
    if (!font) return false;
    var css = '@font-face{font-family:"' + wanted + '";src:url("data:font/woff2;base64,' + font.data + '") format("woff2");font-weight:400;font-style:normal;font-display:swap}';
    var fontEl = document.createElement('style');
    fontEl.className = 'nwOfflineFonts';
    fontEl.setAttribute('data-nw-offline-font-style', wanted);
    fontEl.textContent = css;
    (document.head || document.documentElement).appendChild(fontEl);
    loadedFontFamilies[wanted] = true;
    if (font.node) font.node.textContent = '';
    return true;
  }
  function ensureFonts() {
    var count = 0;
    for (var fi = 0; fi < OFFLINE_FONT_FAMILIES.length; fi += 1) {
      if (ensureFont(OFFLINE_FONT_FAMILIES[fi])) count += 1;
    }
    return count;
  }

  var appScript = document.createElement('script');
  appScript.setAttribute('data-nw-offline-app', '1');
  appScript.textContent = active.js;
  (document.body || document.documentElement).appendChild(appScript);

  var checkTimer = null;

  function notifyAssetsUpdated() {
    try {
      window.__NW_OFFLINE__.assetsUpdated = true;
      var ev;
      if (typeof window.CustomEvent === 'function') {
        ev = new window.CustomEvent('nw-offline-assets-updated', { detail: { at: Date.now() } });
      } else {
        ev = document.createEvent('CustomEvent');
        ev.initCustomEvent('nw-offline-assets-updated', false, false, { at: Date.now() });
      }
      window.dispatchEvent(ev);
    } catch (e) { /* 老 WebView 不支持事件时静默，下次打开仍会用新版 */ }
  }

  function refreshAssets() {
    if (!window.fetch) return;
    var now = Date.now();
    if (now - lastCheckAt < CHECK_INTERVAL_MS) return;
    lastCheckAt = now;
    // R284：取资源前先确认电脑可达；若电脑换了新 IP，先由 ensureReachableBase
    // 自动发现并切过去，再用切换后的 base 拉 app.js / style.css。旧版只认
    // apiBase，地址一变就永远拉到“空气”，界面也就一直停在旧版。
    if (!seedHostId) return;
    // ensureReachableBase 找不到已配对电脑时会回退到任意有响应的地址（让同步引擎提示重新配对）；
    // 但界面资源只能取自已配对的那台电脑，所以取资源前再核对一次 deviceId。
    var ensure = seedHostId ? ensureReachableBase(seedHostId, {}) : Promise.resolve('');
    ensure.then(function (base) {
      if (!base || !seedHostId) return;
      return probeBase(base).then(function (info) {
        if (!info || String(info.deviceId) !== seedHostId) return;
        var controller = null;
        try { if (window.AbortController) controller = new window.AbortController(); } catch (e) { controller = null; }
        var options = { cache: 'no-store' };
        if (controller) options.signal = controller.signal;
        var abortTimer = setTimeout(function () { if (controller) { try { controller.abort(); } catch (e) { /* ignore */ } } }, 6000);
        return Promise.all([
          fetch(base + '/m/app.js?offline-check=' + now, options).then(function (res) {
            if (!res.ok) throw new Error('asset');
            return res.text();
          }),
          fetch(base + '/m/style.css?offline-check=' + now, options).then(function (res) {
            if (!res.ok) throw new Error('asset');
            return res.text();
          })
        ]).then(function (parts) {
          clearTimeout(abortTimer);
          var js = parts[0];
          var css = parts[1];
          if (!js || !css || js.indexOf('nw-mobile-v1') < 0 || css.indexOf('.boot-screen') < 0) return;
          if (js === active.js && css === active.css) return;
          try {
            window.localStorage.setItem(ASSET_KEY, JSON.stringify({ v: 1, at: Date.now(), hostId: seedHostId, seedAt: seedAssetsAt, seedSig: seedSig, js: js, css: css }));
            active = { js: js, css: css };
            notifyAssetsUpdated();
          } catch (e) { /* quota: keep using the embedded copy */ }
        }).catch(function () { clearTimeout(abortTimer); });
      });
    }).catch(function () { /* 离线：保持当前界面，等下次回到前台再试 */ });
  }

  function scheduleRefresh() {
    if (checkTimer) return;
    checkTimer = setTimeout(function () { checkTimer = null; refreshAssets(); }, 700);
  }

  window.addEventListener('online', function () {
    lastProbeCache = null;
    lastCheckAt = 0;
    scheduleRefresh();
  });
  // 同步引擎在地址切换后立刻允许重新取资源，不等 20 秒节流。
  window.addEventListener('nw-api-base-change', function () {
    lastProbeCache = null;
    lastCheckAt = 0;
    scheduleRefresh();
  });
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') { lastProbeCache = null; scheduleRefresh(); }
  });
  window.addEventListener('focus', scheduleRefresh);
  scheduleRefresh();
}());
