/*
 * lansync.js — LAN pairing and book-level sync between this desktop plugin and
 * the phone app.
 *
 * Design decisions, and why:
 *
 * 1. **The host owns the sync copy.** The browser keeps the real library in
 *    IndexedDB; the host never saw it. For a phone to sync, *someone* on the
 *    desktop has to hold an addressable copy, so `sync.push` mirrors the whole
 *    library into `<DSH_HOME>/novel-writer/sync-state.json`. That file is the
 *    desktop's authoritative view for sync purposes; IndexedDB stays the editing
 *    surface.
 *
 * 2. **Book-level Last-Write-Wins.** The product rule is explicit: different
 *    books merge freely; the same book with two edits takes the newer
 *    `updatedAt`, whole-book. So the unit of merge is a book record
 *    `{id, title, author, updatedAt, deleted, chapters}`, and chapters never
 *    merge across devices. That is coarser than character-level merge, but it is
 *    what was asked for and it is the only rule that cannot silently interleave
 *    two authors' sentences.
 *
 * 3. **Deletes are tombstones, not absences.** "A book deleted while the peer was
 *    offline must not come back." An absent book is indistinguishable from a book
 *    the other side has never seen, so deletion writes `{deleted:true, updatedAt}`
 *    and tombstones are only dropped once both sides have acknowledged them
 *    (currently: kept forever — they are ~60 bytes each and the library is small).
 *
 * 4. **Pairing is a one-time token over the LAN, trust is a stored key.** The QR
 *    carries a token that expires, plus the host's device id and public key. A
 *    peer that completes pairing is written to `peers.json`; after that requests
 *    are authenticated by a per-peer shared secret derived at pairing time, not
 *    by the QR. Re-scanning is only required when the peer identity is lost.
 *
 * 5. **Discovery is UDP broadcast plus a probe, not mDNS.** mDNS needs a
 *    responder on 5353 and a library; the requirement is "same LAN, find each
 *    other", and a beacon on a private port gets that with 40 lines and no
 *    dependency. The host broadcasts on `DISCOVERY_PORT` *and* answers a
 *    `role:'probe'` packet by unicast, so the phone never has to wait for the
 *    next beacon — that wait was the "按几次才连得上" bug.
 */

import crypto from 'node:crypto';
import dgram from 'node:dgram';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { dataRoot, decryptMirrorText, deriveMirrorKey, encryptMirrorText, MIRROR_MAGIC } from './library.js';

export const PROTOCOL = 'nw-lansync/1';
export const DISCOVERY_PORT = 41287;
export const DEFAULT_PAIR_TTL_MS = 5 * 60 * 1000;

/**
 * LAN 请求签名协议（防重放）：
 *   HMAC-SHA256(key = base64url 解码后的配对 secret,
 *     "nw-lansync-request-v2\nMETHOD\nPATH\nDEVICEID\nTS\nNONCE\nBODY")
 * 输出 base64url。BODY 仍是请求里的 base64url 字符串本身（不做二次解析），
 * TS 是毫秒时间戳（也接受秒级），PATH 是去掉查询串与尾部斜杠的 pathname，
 * METHOD 默认 POST，DEVICEID 与配对记录一致。手机端必须用同一串材料签名。
 */
export const SIGNATURE_WINDOW_MS = 5 * 60 * 1000;
const NONCE_RETENTION_MS = 2 * SIGNATURE_WINDOW_MS;
const NONCE_MAX_PER_PEER = 1024;
const SIGNATURE_DOMAIN = 'nw-lansync-request-v2';

const DEVICE_FILE = 'device.json';
const PEERS_FILE = 'peers.json';
const STATE_FILE = 'sync-state.json';

// ---------------------------------------------------------------------------
// small helpers
// ---------------------------------------------------------------------------

function str(value) {
  return value == null ? '' : String(value);
}

function isObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function nowMs() {
  const value = Number(Date.now());
  return Number.isFinite(value) ? value : 0;
}

function readJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** Atomic replace: write a temp file beside the target, then rename over it. */
async function writeTextAtomic(target, text) {
  // The suffix carries a random component, not just the pid. Two writers can
  // reach the same target at the same time — the UDP beacon's identity read and
  // a phone's `ping` both call `deviceIdentity()` on a cold start — and with a
  // pid-only name they share one temp file: the first rename moves it away and
  // the second fails with ENOENT, which surfaced as a 500 on `ping` and as
  // "找不到电脑" on the phone.
  const temp = `${target}.${process.pid.toString(36)}.${Math.random().toString(36).slice(2, 8)}.tmp`;
  await fsp.mkdir(path.dirname(target), { recursive: true });
  try {
    await fsp.writeFile(temp, text, 'utf8');
    await fsp.rename(temp, target);
  } catch (error) {
    try {
      await fsp.rm(temp, { force: true });
    } catch {
      /* best effort */
    }
    throw error;
  }
}

async function writeJsonAtomic(target, value) {
  await writeTextAtomic(target, `${JSON.stringify(value, null, 2)}\n`);
}

/** Raw file text, or `fallback` when the file is missing or unreadable. */
async function readTextFile(target, fallback) {
  try {
    return await fsp.readFile(target, 'utf8');
  } catch {
    return fallback;
  }
}

async function readJsonFile(target, fallback) {
  try {
    const text = await fsp.readFile(target, 'utf8');
    const parsed = readJson(text);
    return parsed == null ? fallback : parsed;
  } catch {
    return fallback;
  }
}

/** Every non-loopback IPv4 address, most likely LAN address first. */
export function lanAddresses() {
  const out = [];
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    for (const entry of interfaces[name] || []) {
      const family = typeof entry.family === 'string' ? entry.family : `IPv${entry.family}`;
      if (family !== 'IPv4' || entry.internal) continue;
      out.push({ name, address: entry.address, netmask: entry.netmask });
    }
  }
  // 192.168/10./172.16-31 first: those are the ones a phone on the same Wi-Fi
  // will also be on. Anything else (VPN, docker) is a worse guess.
  const score = (address) => {
    if (address.startsWith('192.168.')) return 0;
    if (address.startsWith('10.')) return 1;
    const match = /^172\.(\d+)\./.exec(address);
    if (match && Number(match[1]) >= 16 && Number(match[1]) <= 31) return 2;
    return 3;
  };
  out.sort((a, b) => score(a.address) - score(b.address));
  return out;
}

export function primaryAddress() {
  const list = lanAddresses();
  return list.length ? list[0].address : '';
}

/** Broadcast addresses for every interface (x.x.x.255 style, from the netmask). */
function broadcastTargets() {
  const targets = new Set(['255.255.255.255']);
  for (const entry of lanAddresses()) {
    const mask = str(entry.netmask);
    const parts = mask.split('.').map((part) => Number(part));
    if (parts.length !== 4 || parts.some((part) => !Number.isFinite(part))) continue;
    const addr = entry.address.split('.').map((part) => Number(part));
    if (addr.length !== 4) continue;
    const broadcast = addr.map((part, index) => (part & parts[index]) | (~parts[index] & 0xff));
    targets.add(broadcast.join('.'));
  }
  return Array.from(targets);
}

// ---------------------------------------------------------------------------
// identity
// ---------------------------------------------------------------------------

let identityCache = null;
/** R81: cold start has two callers (the UDP beacon and a phone's ping); they must
 * not each mint a different keypair and race the same file. */
let identityPromise = null;

/**
 * This device's identity: a stable id plus an Ed25519 keypair.
 *
 * The private key never leaves `device.json`; it signs the pairing handshake so
 * a peer that scanned the QR knows the host it is talking to is the one it saw.
 * Losing this file is exactly the "device changed" case that requires re-pairing.
 */
export async function deviceIdentity() {
  if (identityCache) return identityCache;
  if (identityPromise) return identityPromise;
  identityPromise = loadOrCreateIdentity().finally(() => {
    identityPromise = null;
  });
  return identityPromise;
}

async function loadOrCreateIdentity() {
  const target = path.join(dataRoot(), DEVICE_FILE);
  const stored = await readJsonFile(target, null);
  if (isObject(stored) && str(stored.id) && isObject(stored.keypair)) {
    identityCache = stored;
    return stored;
  }
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const record = {
    id: crypto.randomBytes(12).toString('hex'),
    name: os.hostname() || '台式机',
    createdAt: nowMs(),
    keypair: {
      publicKey: publicKey.export({ type: 'spki', format: 'pem' }),
      privateKey: privateKey.export({ type: 'pkcs8', format: 'pem' }),
    },
  };
  await writeJsonAtomic(target, record);
  identityCache = record;
  return record;
}

/** The public half of the identity, in the shape the QR and the peers file use. */
export function publicIdentity(identity) {
  const pem = identity && identity.keypair ? str(identity.keypair.publicKey) : '';
  const der = pem ? crypto.createPublicKey(pem).export({ type: 'spki', format: 'der' }) : Buffer.alloc(0);
  return {
    id: str(identity && identity.id),
    name: str(identity && identity.name),
    publicKey: der.toString('base64url'),
  };
}

// ---------------------------------------------------------------------------
// pairing
// ---------------------------------------------------------------------------

/**
 * One pending pairing offer. Held in memory on purpose: an offer that survives a
 * restart is an offer an attacker has more time to guess, and the window is five
 * minutes anyway.
 */
let pendingOffer = null;

/**
 * `pair.start` → the QR payload.
 *
 * The payload is **only** `nw1:HOST:PORT:TOKEN`, about 34 bytes, because the
 * host's Ed25519 public key alone is 59 base64url characters and would push the
 * code past version 5 at level M (86 bytes). Everything else — device id, name,
 * public key — is fetched over the LAN in `handshake`, which the token unlocks.
 *
 * That trade is also the security argument: the token travels out of band
 * (screen → camera), so a device that can present it has physically seen this
 * machine. The desktop stays the one that proves itself, by signing the token.
 */
export async function startPairing(options = {}) {
  const identity = await deviceIdentity();
  const publicPart = publicIdentity(identity);
  const token = crypto.randomBytes(9).toString('base64url');
  const port = Number(options.port) || 0;
  const address = str(options.address) || primaryAddress();
  const ttl = Number(options.ttlMs) > 0 ? Number(options.ttlMs) : DEFAULT_PAIR_TTL_MS;
  // Keep the whole offer, not just the token: `pair.status` hands it back so a
  // window that reopens within the TTL can redraw the same address, code and QR
  // instead of minting a new one while someone is halfway through typing it.
  const payload = 'nw1:' + address + ':' + port + ':' + token;
  pendingOffer = {
    token,
    address,
    port,
    payload,
    createdAt: nowMs(),
    expiresAt: nowMs() + ttl,
  };
  return {
    payload,
    token,
    deviceId: publicPart.id,
    deviceName: publicPart.name,
    address,
    port,
    expiresAt: pendingOffer.expiresAt,
    ttlMs: ttl,
    addresses: lanAddresses().map((entry) => entry.address),
  };
}

/**
 * `pair.handshake {token}` → who this desktop is, proven by a signature.
 *
 * Unauthenticated except for the token, which is exactly the point: the phone
 * just scanned a code and needs to learn the host's identity before it can post
 * its own. A wrong token gets the same `pair-expired` answer as a stale one, so
 * this cannot be used to enumerate live sessions.
 */
export async function handshake(payload) {
  const offer = pendingPairing();
  const token = str(payload && payload.token).trim();
  if (!offer || !token || token !== offer.token) {
    return { ok: false, code: 'pair-expired', message: '配对码已过期，请在电脑上重新显示二维码。' };
  }
  const identity = await deviceIdentity();
  const publicPart = publicIdentity(identity);
  const signature = crypto.sign(null, Buffer.from(token, 'utf8'), identity.keypair.privateKey).toString('base64url');
  return {
    ok: true,
    protocol: PROTOCOL,
    deviceId: publicPart.id,
    deviceName: publicPart.name,
    publicKey: publicPart.publicKey,
    signature,
    expiresAt: offer.expiresAt,
  };
}

export function pendingPairing() {
  if (!pendingOffer) return null;
  if (nowMs() > pendingOffer.expiresAt) {
    pendingOffer = null;
    return null;
  }
  return { ...pendingOffer };
}

export function clearPairing() {
  pendingOffer = null;
}

/**
 * `sync.pair.accept {token, deviceId, deviceName, publicKey}` → the new peer.
 *
 * The phone scans the QR, keeps the token, and posts it back with its own
 * identity. The token proves the caller saw the screen; from then on the peer
 * record is the credential.
 */
export async function acceptPairing(payload) {
  return withPeersLock(() => acceptPairingUnlocked(payload));
}

async function acceptPairingUnlocked(payload) {
  const offer = pendingPairing();
  if (!offer) return { ok: false, code: 'pair-expired', message: '配对码已过期，请重新显示二维码。' };
  const token = str(payload && payload.token).trim();
  if (!token || token !== offer.token) {
    return { ok: false, code: 'pair-denied', message: '配对令牌不正确。' };
  }
  const deviceId = str(payload && payload.deviceId).trim();
  if (!deviceId) return { ok: false, code: 'pair-denied', message: '缺少设备标识。' };
  const publicKey = str(payload && payload.publicKey).trim();
  if (!publicKey) return { ok: false, code: 'pair-denied', message: '缺少设备公钥。' };

  const secret = crypto.randomBytes(32).toString('base64url');
  const peer = {
    id: deviceId,
    name: str(payload && payload.deviceName).trim() || '手机',
    publicKey,
    // Shared secret the peer must sign with on later calls. Derived at pairing
    // time precisely so the QR token is never reusable.
    secret,
    address: str(payload && payload.address).trim(),
    pairedAt: nowMs(),
    lastSeen: 0,
    lastSyncAt: 0,
  };
  const peers = await readPeers();
  const index = peers.findIndex((row) => str(row.id) === deviceId);
  if (index >= 0) peers[index] = { ...peers[index], ...peer };
  else peers.push(peer);
  await writeJsonAtomic(path.join(dataRoot(), PEERS_FILE), peers);
  // A token is single-use: the second phone to arrive must scan again.
  clearPairing();
  return { ok: true, peer: publicPeer(peer), peers: peers.map(publicPeer) };
}

/** Strip the secret before anything leaves the host. */
export function publicPeer(peer) {
  return {
    id: str(peer && peer.id),
    name: str(peer && peer.name),
    address: str(peer && peer.address),
    pairedAt: Number(peer && peer.pairedAt) || 0,
    lastSeen: Number(peer && peer.lastSeen) || 0,
    lastSyncAt: Number(peer && peer.lastSyncAt) || 0,
  };
}

async function readPeers() {
  const rows = await readJsonFile(path.join(dataRoot(), PEERS_FILE), []);
  return Array.isArray(rows) ? rows.filter((row) => isObject(row) && str(row.id)) : [];
}

/**
 * R81: every peer mutation is a read-modify-write of `peers.json` (pairing,
 * un-pairing, and the `lastSeen` bump on every authenticated call). Without a
 * queue, un-pairing a phone while it was syncing could be undone by the sync's
 * older snapshot — 「解绑没生效」. One chain, same idea as the mirror's lock.
 */
let peersChain = Promise.resolve();

function withPeersLock(task) {
  const run = peersChain.then(task, task);
  peersChain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

export async function listPeers() {
  return (await readPeers()).map(publicPeer);
}

export async function removePeer(id) {
  return withPeersLock(() => removePeerUnlocked(id));
}

async function removePeerUnlocked(id) {
  const peers = await readPeers();
  const next = peers.filter((row) => str(row.id) !== str(id));
  if (next.length === peers.length) return { ok: false, code: 'peer-not-found', message: '找不到这台设备。' };
  await writeJsonAtomic(path.join(dataRoot(), PEERS_FILE), next);
  return { ok: true, peers: next.map(publicPeer) };
}

/**
 * The pairing secret, for the LAN server's `pair/accept` response only.
 *
 * Deliberately a separate function rather than a field on `publicPeer`: every
 * other caller of `listPeers` is browser code that must never see this value, and
 * a property that "is usually stripped" is a property that eventually leaks. The
 * only legitimate reader is the phone, at the one moment it can receive it.
 */
export async function peerSecret(id) {
  const peers = await readPeers();
  const peer = peers.find((row) => str(row.id) === str(id));
  return peer ? str(peer.secret) : '';
}

/**
 * Remember that a sync with this peer actually completed.
 *
 * `verifyPeer` only moves `lastSeen` (it authenticates every call, including a
 * bare `library` probe). The settings page promises 「上次同步」, and for two
 * rounds that promise was empty: nothing ever wrote `lastSyncAt`, so a phone
 * could sync every minute and the desktop still said 「还没有同步过」. Only the
 * paths that merged a real payload call this.
 */
export async function markPeerSync(id) {
  return withPeersLock(() => markPeerSyncUnlocked(id));
}

async function markPeerSyncUnlocked(id) {
  const peers = await readPeers();
  const peer = peers.find((row) => str(row.id) === str(id));
  if (!peer) return false;
  const at = nowMs();
  peer.lastSeen = at;
  peer.lastSyncAt = at;
  try {
    await writeJsonAtomic(path.join(dataRoot(), PEERS_FILE), peers);
  } catch {
    /* a failed timestamp write must not fail the sync */
  }
  return true;
}

/** When the newest peer last synced, plus how many are paired — one read for the UI. */
export async function peerSyncSummary() {
  const peers = await readPeers();
  let lastSyncAt = 0;
  for (const peer of peers) lastSyncAt = Math.max(lastSyncAt, Number(peer.lastSyncAt) || 0);
  return { peers: peers.length, lastSyncAt };
}

/** 按配对手机的方式生成一次 LAN 请求的签名（桌面自测/测试也用它）。 */
export function signPeerRequest(secret, input = {}) {
  const source = isObject(input) ? input : {};
  const material = [
    SIGNATURE_DOMAIN,
    str(source.method || 'POST').toUpperCase(),
    str(source.path),
    str(source.deviceId),
    str(source.ts),
    str(source.nonce),
    str(source.body),
  ].join('\n');
  return crypto.createHmac('sha256', Buffer.from(str(secret), 'base64url')).update(material).digest('base64url');
}

/** 接受毫秒或秒级时间戳并归一到毫秒；非法值返回 NaN。 */
function timestampMs(raw) {
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) return NaN;
  return value < 1e12 ? value * 1000 : value;
}

/** 每个 peer 最近用过的 nonce：Map(deviceId -> Map(nonce -> 过期时刻))。 */
const replaySeen = new Map();

/** 清掉该 peer 已过保留期的 nonce；空表顺手删除。 */
function prunePeerNonces(deviceId, now) {
  const seen = replaySeen.get(deviceId);
  if (!seen) return null;
  for (const [nonce, expiresAt] of seen) {
    if (!(expiresAt > now)) seen.delete(nonce);
  }
  if (seen.size === 0) {
    replaySeen.delete(deviceId);
    return null;
  }
  return seen;
}

/**
 * Authenticate a sync call: the peer signs `payload` with its stored secret.
 *
 * `meta` 必填字段：`{ts, nonce, path, method}`（method 默认 POST）。旧的三参数调用
 * （只签 body）会被明确拒绝并提示更新手机端，不再接受可重放的旧签名。
 * 失败时保留原有 `code`（peer-unknown / peer-denied）以兼容调用方，`reason` 给出
 * 更具体的原因：signature-required / signature-invalid / clock-skew / replay / bad-signature。
 */
export async function verifyPeer(deviceId, signature, body, meta) {
  return withPeersLock(() => verifyPeerUnlocked(deviceId, signature, body, meta));
}

async function verifyPeerUnlocked(deviceId, signature, body, meta) {
  const peers = await readPeers();
  const peer = peers.find((row) => str(row.id) === str(deviceId));
  if (!peer) return { ok: false, code: 'peer-unknown', message: '这台设备还没有配对。' };

  const info = isObject(meta) ? meta : {};
  const nonce = str(info.nonce);
  const requestPath = str(info.path);
  const method = str(info.method || 'POST').toUpperCase();
  const tsRaw = str(info.ts);
  const tsAt = /^\d{1,16}$/.test(tsRaw) ? timestampMs(tsRaw) : NaN;
  const signedBody = String(body == null ? '' : body);

  if (!nonce || !requestPath || !Number.isFinite(tsAt)) {
    return {
      ok: false,
      code: 'peer-denied',
      reason: 'signature-required',
      message: '这次请求缺少防重放签名信息（时间戳/随机数/路径），旧版签名已停用；请更新手机端后重新发起同步。',
    };
  }
  if (
    !/^[A-Za-z0-9._~-]{1,200}$/.test(nonce)
    || requestPath.length > 1024
    || !requestPath.startsWith('/')
    || /[\r\n]/.test(requestPath)
    || !/^[A-Z]{1,16}$/.test(method)
  ) {
    return { ok: false, code: 'peer-denied', reason: 'signature-invalid', message: '请求签名信息格式不正确，请重新发起同步。' };
  }

  const now = nowMs();
  if (Math.abs(now - tsAt) > SIGNATURE_WINDOW_MS) {
    return {
      ok: false,
      code: 'peer-denied',
      reason: 'clock-skew',
      message: `请求时间戳超出允许范围（±${Math.round(SIGNATURE_WINDOW_MS / 60000)} 分钟），请校准手机与电脑的时间后重试。`,
    };
  }

  const peerId = str(peer.id);
  const seen = prunePeerNonces(peerId, now);
  if (seen && seen.has(nonce)) {
    return { ok: false, code: 'peer-denied', reason: 'replay', message: '这个请求已经处理过了（防重放），请重新发起同步。' };
  }

  const expected = signPeerRequest(peer.secret, {
    method,
    path: requestPath,
    deviceId: peerId,
    ts: tsRaw,
    nonce,
    body: signedBody,
  });
  const given = str(signature);
  // Constant-time compare: a timing side channel here would leak the secret.
  const a = Buffer.from(expected);
  const b = Buffer.from(given);
  const same = a.length === b.length && crypto.timingSafeEqual(a, b);
  if (!same) return { ok: false, code: 'peer-denied', reason: 'bad-signature', message: '配对凭据无效，请重新配对。' };

  // 只有验签通过才记 nonce：伪造请求不能污染去重表，把正常请求挡在门外。
  let record = seen;
  if (!record) {
    record = new Map();
    replaySeen.set(peerId, record);
  }
  // 容量上限：表满时按插入顺序淘汰最老的 nonce（同时上面的 prune 已清过期项）。
  while (record.size >= NONCE_MAX_PER_PEER) record.delete(record.keys().next().value);
  record.set(nonce, now + NONCE_RETENTION_MS);

  peer.lastSeen = now;
  try {
    await writeJsonAtomic(path.join(dataRoot(), PEERS_FILE), peers);
  } catch {
    /* a failed lastSeen write must not fail the sync */
  }
  return { ok: true, peer };
}

// ---------------------------------------------------------------------------
// the merge engine
// ---------------------------------------------------------------------------

// R393：文末日期是可选的书籍元数据；与手机端同样只接受真实存在的 ISO 年月日。
function cleanColophonDate(value) {
  const text = str(value).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return '';
  const year = Number(text.slice(0, 4));
  const month = Number(text.slice(5, 7));
  const day = Number(text.slice(8, 10));
  if (year < 1000 || month < 1 || month > 12 || day < 1) return '';
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (probe.getUTCFullYear() !== year || probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== day) return '';
  return text;
}

/** A book in sync terms: metadata + its chapters, ordered, plus a tombstone. */
function normalizeBook(raw) {
  if (!isObject(raw)) return null;
  const id = str(raw.id).trim();
  if (!id) return null;
  const chapters = Array.isArray(raw.chapters)
    ? raw.chapters
        .filter((row) => isObject(row) && str(row.id))
        .map((row) => {
          const out = {
            id: str(row.id),
            title: str(row.title),
            content: typeof row.content === 'string' ? row.content : '',
            order: Number(row.order) || 0,
          };
          // R295: 每章只有一枚付印标记（指向一条 final 完稿）。电脑整库推送时
          // 总会显式带上这个键（取消付印时是空串），空值必须保留成空串，桌面
          // pull 才知道要清掉本机旧的 pin；旧客户端根本不带这个键，仍按「未知」
          // 处理，不能凭空清掉手机或电脑设好的付印稿。
          const pinned = str(row.finalVersionId).trim().slice(0, 160);
          if (Object.prototype.hasOwnProperty.call(row, 'finalVersionId') && row.finalVersionId != null) {
            out.finalVersionId = pinned;
          }
          return out;
        })
        .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id))
    : [];
  const book = {
    id,
    title: str(raw.title) || '未命名小说',
    author: str(raw.author),
    updatedAt: Number(raw.updatedAt) || 0,
    deleted: raw.deleted === true,
    chapters,
  };
  const colophonDate = isObject(raw.colophon) ? cleanColophonDate(raw.colophon.date) : '';
  if (colophonDate) book.colophon = { date: colophonDate };
  return book;
}

/**
 * A finished manuscript ("完稿") in sync terms.
 *
 * R294: only deliberate desktop finals travel to the phone. Automatic snapshots
 * stay on the desktop and never enter the mirror, even when an older desktop
 * tries to push them. Only the fields needed for listing and reading are kept.
 */
function normalizeVersion(raw) {
  if (!isObject(raw) || raw.kind !== 'final') return null;
  const id = str(raw.id).trim();
  const chapterId = str(raw.chapterId).trim();
  if (!id || !chapterId) return null;
  const version = {
    id,
    chapterId,
    kind: 'final',
    content: typeof raw.content === 'string' ? raw.content : '',
    words: Math.max(0, Math.floor(Number(raw.words) || 0)),
    createdAt: Number(raw.createdAt) || 0,
  };
  const label = str(raw.label).trim().slice(0, 80);
  if (label) version.label = label;
  const note = str(raw.note).trim().slice(0, 400);
  if (note) version.note = note;
  return version;
}

export function normalizeLibrary(raw) {
  const books = Array.isArray(raw && raw.books) ? raw.books.map(normalizeBook).filter(Boolean) : [];
  const library = { version: 1, books };
  // Keep the old `{ version, books }` shape when a caller predates finals.
  // An explicit array (including an empty one) is authoritative, so a deleted
  // final also propagates to the phone. normalizeVersion drops autos/conflicts.
  if (Array.isArray(raw && raw.versions)) {
    const seen = new Set();
    const versions = [];
    for (const row of raw.versions) {
      const version = normalizeVersion(row);
      if (!version || seen.has(version.id)) continue;
      seen.add(version.id);
      versions.push(version);
    }
    versions.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0) || a.id.localeCompare(b.id));
    library.versions = versions;
  }
  // R295: 手机自己写完的完稿 id 以 mver_ 开头。桌面删掉这类完稿时没有别的
  // 办法把它从 yet-to-pull 的镜像里区分出来，因此由桌面补一份墓碑；它只增
  // 不改，重复推送无害。只有显式给了数组才进入归一化结果，兼容旧版形状。
  if (Array.isArray(raw && raw.deletedVersionIds)) {
    const tombstones = [];
    const seenTombstones = new Set();
    for (const value of raw.deletedVersionIds) {
      const id = str(value).trim().slice(0, 160);
      if (!id || seenTombstones.has(id)) continue;
      seenTombstones.add(id);
      tombstones.push(id);
    }
    tombstones.sort();
    library.deletedVersionIds = tombstones;
  }
  return library;
}

function bookKey(book) {
  return str(book && book.id);
}

/**
 * Merge two libraries under book-level LWW.
 *
 * Returns `{books, stats}` where `stats` reports what moved, so the UI can say
 * "3 books updated, 1 deleted" instead of a mute "synced".
 *
 * Rules, in order:
 *   1. a book present on one side only is taken as-is (including tombstones —
 *      a delete from the phone must land on the desktop);
 *   2. both sides have it, one is a tombstone → the tombstone wins if it is
 *      newer, otherwise the live copy wins (an edit made *after* a delete is a
 *      deliberate resurrection);
 *   3. both live → the newer `updatedAt` wins, whole book;
 *   4. exact tie → the local copy wins, which keeps the merge stable across
 *      repeated calls instead of oscillating;
 *   5. exception to 3 and 4: an unreadable copy never beats a readable one — if
 *      every body the local side holds is `enc:v1:` ciphertext and the incoming
 *      copy is not, the incoming copy wins whatever the timestamps say. That is
 *      how a mirror written before R36 (ciphertext, same `updatedAt` as the
 *      browser's copy) gets washed back to plaintext by the first push.
 */
export function mergeLibraries(localRaw, remoteRaw) {
  const local = normalizeLibrary(localRaw);
  const remote = normalizeLibrary(remoteRaw);
  const byId = new Map();
  for (const book of local.books) byId.set(bookKey(book), { book, from: 'local' });
  const stats = { added: 0, updated: 0, deleted: 0, kept: 0, repaired: 0, remoteWins: 0, localWins: 0 };

  for (const incoming of remote.books) {
    const key = bookKey(incoming);
    const current = byId.get(key);
    if (!current) {
      byId.set(key, { book: incoming, from: 'remote' });
      if (incoming.deleted) stats.deleted += 1;
      else stats.added += 1;
      continue;
    }
    const mine = current.book;
    const mineTime = Number(mine.updatedAt) || 0;
    const theirsTime = Number(incoming.updatedAt) || 0;

    // Rule 2 above comes before rule 5: a tombstone must be judged by its
    // timestamp, never consumed by the ciphertext-repair branch. R239 B43: the
    // repair branch used to run first with no `deleted` guard, so an older
    // tombstone arriving with a phone push replaced a live local book and
    // deleted it, even though the local copy was newer (and the repair branch
    // then claimed "remoteWins" without ever comparing `updatedAt`).
    if (mine.deleted !== incoming.deleted) {
      // Tombstone against a live copy: the newer timestamp decides, and an exact
      // tie goes to the live copy — a delete at the same millisecond as an edit
      // must not silently destroy the edit.
      //
      // Written as one expression on purpose: the previous version compared
      // "does the tombstone win" against "am I the tombstone", which flipped the
      // answer whenever the *live* side was the newer one, so a book edited after
      // being deleted stayed dead forever.
      const incomingWins = theirsTime > mineTime || (theirsTime === mineTime && !incoming.deleted);
      if (incomingWins) {
        byId.set(key, { book: incoming, from: 'remote' });
        stats.remoteWins += 1;
        if (incoming.deleted) stats.deleted += 1;
        else stats.updated += 1;
      } else {
        stats.localWins += 1;
      }
      continue;
    }

    // Rule 5 above: the browser decrypts before pushing, so its copy carries the
    // same `updatedAt` as the ciphertext sitting in the mirror. Without this the
    // tie in rule 4 would preserve the unreadable copy forever; because the phone
    // replaces its library with the merge result, this one branch is also what
    // makes the phone start showing readable text again.
    //
    // R239 B43: `!incoming.deleted` is deliberate — a dead book has no readable
    // body to repair, and letting it through here deleted local data (the
    // tombstone-vs-live rule above must have decided that, not this branch).
    if (!incoming.deleted && bookSealed(mine) && !bookSealed(incoming)) {
      byId.set(key, { book: incoming, from: 'remote' });
      stats.repaired += 1;
      stats.remoteWins += 1;
      stats.updated += 1;
      continue;
    }

    if (theirsTime > mineTime) {
      byId.set(key, { book: incoming, from: 'remote' });
      stats.remoteWins += 1;
      if (incoming.deleted) stats.deleted += 1;
      else stats.updated += 1;
    } else {
      stats.localWins += 1;
      stats.kept += 1;
    }
  }

  const books = Array.from(byId.values())
    .map((entry) => entry.book)
    .sort((a, b) => {
      // Live books first, newest first — the order the phone list wants.
      if (a.deleted !== b.deleted) return a.deleted ? 1 : -1;
      return (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0) || a.id.localeCompare(b.id);
    });
  const library = { version: 1, books };
  // R295 finals 合并：桌面 push 携带完整 versions 时仍是桌面自有完稿
  // （非 mver_）的权威全集，删掉的会从镜像移除；手机新建的 mver_ 完稿在
  // 尚未被电脑拉走前必须保留，不能被桌面下一次整库 push 覆盖掉。两侧都明确
  // 用 deletedVersionIds 报告删除；墓碑最终胜出，防止删除后又被旧副本复活。
  const finals = new Map();
  const addFinal = (version) => {
    if (!version) return;
    const old = finals.get(version.id);
    if (!old || (Number(version.createdAt) || 0) >= (Number(old.createdAt) || 0)) finals.set(version.id, version);
  };
  for (const version of local.versions || []) addFinal(version);
  if (Array.isArray(remote.versions)) {
    const incoming = new Map();
    for (const version of remote.versions) {
      addFinal(version);
      incoming.set(version.id, true);
    }
    for (const id of Array.from(finals.keys())) {
      if (!id.startsWith('mver_') && !incoming.has(id)) finals.delete(id);
    }
  }
  const tombstones = new Set([
    ...(Array.isArray(local.deletedVersionIds) ? local.deletedVersionIds : []),
    ...(Array.isArray(remote.deletedVersionIds) ? remote.deletedVersionIds : []),
  ]);
  for (const id of tombstones) finals.delete(id);
  const hasVersionData = Array.isArray(local.versions) || Array.isArray(remote.versions);
  if (hasVersionData) {
    // R295: 删除整章/整本书走的是批量删除，不会逐条写版本墓碑。只有仍然挂在
    // 活章节上的完稿才属于镜像；否则电脑下一次 pull 会把刚删掉的旧完稿又塞
    // 回本机（手机新建的 mver_ 完稿尤其如此）。回收站恢复时章节和完稿会一起
    // 重新推送，所以这里按章节存活情况清理，而不是写永久墓碑。
    const liveChapters = new Set();
    for (const book of books) {
      if (book.deleted) continue;
      for (const chapter of book.chapters) liveChapters.add(String(chapter.id));
    }
    for (const [id, version] of Array.from(finals.entries())) {
      if (!liveChapters.has(String(version.chapterId))) finals.delete(id);
    }
    for (const book of books) {
      if (book.deleted) continue;
      for (const chapter of book.chapters) {
        if (chapter.finalVersionId && !finals.has(String(chapter.finalVersionId))) delete chapter.finalVersionId;
      }
    }
    library.versions = Array.from(finals.values()).sort(
      (a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0) || a.id.localeCompare(b.id),
    );
  }
  if (tombstones.size || Array.isArray(local.deletedVersionIds) || Array.isArray(remote.deletedVersionIds)) {
    library.deletedVersionIds = Array.from(tombstones).sort();
  }
  return { library, stats };
}

// ---------------------------------------------------------------------------
// the desktop's sync mirror
// ---------------------------------------------------------------------------

/** `enc:v1:` — what the browser stores in IndexedDB when 正文加密 is on. */
const SEALED_CONTENT = 'enc:v1:';

function sealedContent(content) {
  return typeof content === 'string' && content.startsWith(SEALED_CONTENT);
}

/**
 * True when every non-empty chapter body of `book` is ciphertext.
 *
 * Only the browser can turn those back into text, and it does so before pushing
 * (see `syncLibrary` in client/src/90-app.js). A book in that state inside the
 * mirror is therefore unreadable to every peer, which is exactly what the merge
 * rule below uses to let a readable copy replace it.
 */
function bookSealed(book) {
  if (!book) return false;
  // R239 B43: whether the bodies are ciphertext has nothing to do with whether
  // the book is alive. The old `deleted → false` shortcut is what let an older
  // remote tombstone pass `!bookSealed(incoming)` in the repair branch and
  // delete a live local book; tombstones are now settled by the timestamp rule
  // before this predicate is consulted, so report the real body state.
  const chapters = (book.chapters || []).filter((chapter) => str(chapter.content).trim() !== '');
  if (!chapters.length) return false;
  return chapters.every((chapter) => sealedContent(chapter.content));
}

function statePath() {
  return path.join(dataRoot(), STATE_FILE);
}

/**
 * Read the desktop's sync mirror.
 *
 * R36: the file is stored as an `NWENC1` container (lib/library.js) because it
 * holds the same chapter text the browser keeps encrypted in IndexedDB — writing
 * it as plain JSON would quietly undo 正文加密 for every user of phone sync. The
 * same host key that encrypts the folder mirror is used, so there is one secret
 * to lose instead of two.
 *
 * Backwards compatible: a file from before R36 is plain JSON and is still
 * parsed. Anything unreadable (missing key after a secrets reset, a corrupt
 * container) degrades to an empty library rather than throwing — the browser's
 * next push refills it from IndexedDB, which is the authoritative copy.
 */
export async function readSyncState() {
  const text = await readTextFile(statePath(), '');
  if (!text.trim()) return normalizeLibrary({ books: [] });
  if (!text.startsWith(MIRROR_MAGIC)) return normalizeLibrary(readJson(text) || { books: [] });
  const key = await deriveMirrorKey();
  if (!Buffer.isBuffer(key)) return normalizeLibrary({ books: [] });
  try {
    return normalizeLibrary(readJson(decryptMirrorText(text, key)) || { books: [] });
  } catch {
    return normalizeLibrary({ books: [] });
  }
}

/**
 * Persist the sync mirror.
 *
 * Encrypted when a key is available. Without one (secrets store unreadable) the
 * mirror is written as plain JSON instead of failing the push: losing sync for
 * every peer is worse than a plaintext cache on the same disk the books already
 * sit on.
 */
export async function writeSyncState(library) {
  const normalized = normalizeLibrary(library);
  const target = statePath();
  let key = null;
  try {
    key = await deriveMirrorKey();
  } catch {
    key = null;
  }
  if (Buffer.isBuffer(key)) {
    await writeTextAtomic(target, encryptMirrorText(`${JSON.stringify(normalized, null, 2)}\n`, key));
  } else {
    await writeJsonAtomic(target, normalized);
  }
  return normalized;
}

/**
 * Serialise the read → merge → write cycles on the mirror.
 *
 * Three independent writers touch the same file: the browser pushing on every
 * library change, the phone pushing through the LAN listener, and sync.apply.
 * Each one is read → merge → write, and writeTextAtomic only guarantees the
 * *file* is swapped atomically — it cannot stop two merges from starting on the
 * same snapshot. When that happens the later write silently discards every book
 * the earlier one merged in, which is how a phone pushing while the browser
 * pushes loses an entire book.
 *
 * Chaining is the whole fix: the second task reads what the first one wrote.
 * A pull goes through the same queue, so it can never observe the half-finished
 * state of a push that is still in flight.
 */
let stateChain = Promise.resolve();

function withStateLock(task) {
  const run = stateChain.then(task, task);
  // Absorb rejections: one failed push must not poison every later merge.
  stateChain = run.then(
    () => {},
    () => {},
  );
  return run;
}

/** sync.push — the browser hands over its current library. */
export function pushLibrary(raw) {
  // Normalise outside the lock: it is pure, and doing it here keeps the queued
  // task small.
  const incoming = normalizeLibrary(raw);
  return withStateLock(async () => {
    const current = await readSyncState();
    const merged = mergeLibraries(current, incoming);
    await writeSyncState(merged.library);
    return { library: merged.library, stats: merged.stats, books: merged.library.books.length };
  });
}

/** sync.pull — what the browser should apply to IndexedDB. */
export function pullLibrary() {
  return withStateLock(async () => {
    const library = await readSyncState();
    return { library, books: library.books.length, updatedAt: nowMs() };
  });
}

/** sync.apply {books} — a peer's library arrives; merge it in. */
export function applyRemote(raw) {
  return withStateLock(async () => {
    const current = await readSyncState();
    const merged = mergeLibraries(current, raw);
    await writeSyncState(merged.library);
    return { library: merged.library, stats: merged.stats, books: merged.library.books.length };
  });
}

/**
 * R272 — read → mutate → write inside the mirror's single writer queue.
 *
 * The browser push and the old LAN sync both use whole-library LWW, which is
 * fine when one side writes a whole book. The mobile web editor needs finer
 * operations (create one chapter, save one chapter, keep a conflict copy when
 * the desktop changed that same chapter) and every one of them has to observe
 * the snapshot left by the previous writer. Without sharing this queue, a
 * whole-library push from the desktop could land between our read and write
 * and be silently replaced.
 *
 * `mutator(working)` receives a private deep clone. Return `{write:false,...}`
 * when nothing changed; otherwise the (normalised) working library is written
 * atomically and returned alongside the mutator's own fields.
 */
export function mutateLibrary(mutator) {
  return withStateLock(async () => {
    const current = await readSyncState();
    const working = normalizeLibrary(JSON.parse(JSON.stringify(current)));
    const outcome = (await mutator(working, current)) || {};
    if (outcome.write === false) {
      return { ...outcome, library: current };
    }
    const next = await writeSyncState(working);
    return { ...outcome, library: next };
  });
}

// ---------------------------------------------------------------------------
// discovery
// ---------------------------------------------------------------------------

let announcer = null;

/**
 * Answer one probe with a beacon, right away.
 *
 * The phone does not wait for our 30-second tick — it asks, and we reply on the
 * spot. That is what turns "press sync a few times until it catches a beacon"
 * into "press sync once".
 */
function beaconMessage(announcePort, identity) {
  return Buffer.from(
    JSON.stringify({
      protocol: PROTOCOL,
      role: 'host',
      id: str(identity.id),
      name: str(identity.name),
      port: announcePort,
      addresses: lanAddresses().map((entry) => entry.address),
      at: nowMs(),
    }),
  );
}

/**
 * Broadcast "I am here" so the phone can find the desktop without a typed IP,
 * and answer probes so it never has to wait for the next broadcast.
 *
 * The host used to broadcast only. A phone that started listening between two
 * beacons (they were 30s apart) heard nothing and reported "找不到电脑", while a
 * phone whose saved address had gone stale — DHCP handed the desktop a new
 * lease — could not recover at all until the next beacon landed. Both are now
 * handled on the same socket: we bind the discovery port and reply to every
 * `role:'probe'` packet by unicast, immediately.
 *
 * Broadcast targets are recomputed on every send rather than once at startup, so
 * a laptop that moves between networks (or whose Wi-Fi adapter comes up late)
 * keeps reaching the right subnet.
 *
 * Runs only while a socket exists: `startDiscovery` is idempotent, and the
 * plugin's dispose path calls `stopDiscovery`. A failure to bind (port in use by
 * a second copy of the plugin) is reported, never thrown — discovery is a
 * convenience, not a requirement, since pairing carries a literal address.
 */
export function startDiscovery(options = {}) {
  const port = Number(options.port) || DISCOVERY_PORT;
  const announcePort = Number(options.announcePort) || 0;
  if (announcer) {
    // The HTTP server may have come back on a different port after a restart
    // (the previous listener was still closing). Announce the current one — a
    // stale port in the beacon is exactly how the phone "finds the desktop" and
    // still fails to connect.
    announcer.announcePort = announcePort || announcer.announcePort;
    announcer.send().catch(() => {});
    return { ok: true, already: true, port: announcer.announcePort };
  }
  let socket;
  try {
    socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
  } catch (error) {
    return { ok: false, code: 'discovery-failed', message: str(error && error.message) };
  }
  const send = async () => {
    const identity = await deviceIdentity().catch(() => null);
    if (!identity) return;
    const message = beaconMessage(announcer ? announcer.announcePort : announcePort, identity);
    for (const target of broadcastTargets()) {
      try {
        await new Promise((resolve) => socket.send(message, port, target, () => resolve()));
      } catch {
        /* one bad interface must not stop the others */
      }
    }
  };
  socket.on('error', () => {
    /* keep the plugin quiet; discovery is optional */
  });
  socket.on('message', (packet, remote) => {
    const parsed = readJson(packet.toString('utf8'));
    if (!isObject(parsed) || str(parsed.protocol) !== PROTOCOL) return;
    if (str(parsed.role) !== 'probe') return;
    // `deviceId` lets the phone ignore a probe answered by a different desktop.
    deviceIdentity()
      .then((identity) => {
        const reply = beaconMessage(announcer ? announcer.announcePort : announcePort, identity);
        try {
          socket.send(reply, remote.port, remote.address, () => {});
        } catch {
          /* a probe we cannot answer is not fatal: the next beacon may land */
        }
      })
      .catch(() => {});
  });
  // Bind the discovery port so probes reach us. If another copy holds it we still
  // broadcast — hearing the phone is a bonus, being heard is the requirement.
  let listening = false;
  socket.once('listening', () => {
    listening = true;
    try {
      socket.setBroadcast(true);
    } catch {
      /* not every platform allows it; broadcast still works on most */
    }
    send().catch(() => {});
  });
  try {
    socket.bind({ port, address: '0.0.0.0', exclusive: false });
  } catch {
    listening = false;
  }
  announcer = {
    socket,
    announcePort,
    timer: setInterval(send, Number(options.intervalMs) || 10_000),
    send,
    listening: () => listening,
  };
  // A phone that is already listening should not wait for the timer. If the bind
  // failed outright the send auto-binds a throwaway port and still broadcasts.
  setTimeout(() => {
    if (!listening) send().catch(() => {});
  }, 300);
  return { ok: true, targets: broadcastTargets(), port };
}

export function stopDiscovery() {
  if (!announcer) return;
  try {
    clearInterval(announcer.timer);
    announcer.socket.close();
  } catch {
    /* ignore */
  }
  announcer = null;
}

export function discoveryStatus() {
  return {
    running: Boolean(announcer),
    port: DISCOVERY_PORT,
    listening: Boolean(announcer && announcer.listening && announcer.listening()),
    addresses: lanAddresses().map((entry) => entry.address),
    primary: primaryAddress(),
  };
}
