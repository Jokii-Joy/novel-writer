#!/usr/bin/env node
/**
 * R239 host-audit regression checks (A8/A9/B7/B8/B41-B48).
 *
 * Pure Node, no dependencies. Everything runs against in-memory fixtures or a
 * throwaway DSH_HOME: nothing touches the real library folder, the real
 * settings.json or the network beyond 127.0.0.1.
 */
import fs from 'node:fs';
import net from 'node:net';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const tmpRoot = path.join(here, '.tmp');
const tmpRun = path.join(tmpRoot, `verify-host-audit-${process.pid}`);
const tmpHome = path.join(tmpRun, 'dsh-home');

fs.rmSync(tmpRun, { recursive: true, force: true });
fs.mkdirSync(tmpHome, { recursive: true });
// Every lib module resolves DSH_HOME lazily, but set it before importing so a
// future eager read cannot leak the developer's real profile.
process.env.DSH_HOME = tmpHome;

const load = (name) => import(new URL(`../lib/${name}.js`, import.meta.url).href);

let passed = 0;
let failed = 0;
const failures = [];
function check(name, condition, detail = '') {
  if (condition) {
    passed += 1;
    console.log(`  ✓ ${name}${detail ? ` — ${detail}` : ''}`);
  } else {
    failed += 1;
    failures.push(name);
    console.log(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

const guard = setTimeout(() => {
  console.error('\n[verify-host-audit] 60 秒内没有跑完，强制退出（多半是遗留的 socket）');
  process.exit(1);
}, 60_000);
guard.unref();

// ---------------------------------------------------------------------------
// tiny fake servers
// ---------------------------------------------------------------------------

function track(server) {
  const sockets = new Set();
  server.on('connection', (socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
  });
  return sockets;
}

async function closeServer(server, sockets) {
  for (const socket of sockets) {
    try {
      socket.destroy();
    } catch {
      /* already gone */
    }
  }
  await new Promise((resolve) => server.close(resolve));
}

/** Minimal ESMTP peer: records the envelope, accepts one DATA block. */
function startFakeSmtp() {
  const seen = { mailFrom: '', recipients: [], data: '' };
  const server = net.createServer((socket) => {
    socket.setEncoding('utf8');
    socket.write('220 fake-smtp ready\r\n');
    let buffer = '';
    let dataMode = false;
    let dataLines = [];
    socket.on('data', (chunk) => {
      buffer += chunk;
      let index;
      while ((index = buffer.indexOf('\r\n')) >= 0) {
        const line = buffer.slice(0, index);
        buffer = buffer.slice(index + 2);
        if (dataMode) {
          if (line === '.') {
            dataMode = false;
            seen.data = dataLines.join('\n');
            dataLines = [];
            socket.write('250 2.0.0 queued\r\n');
          } else {
            dataLines.push(line.startsWith('..') ? line.slice(1) : line);
          }
          continue;
        }
        const upper = line.toUpperCase();
        if (upper.startsWith('EHLO') || upper.startsWith('HELO')) {
          socket.write('250-fake-smtp\r\n250 SIZE 10485760\r\n');
        } else if (upper.startsWith('MAIL FROM:')) {
          seen.mailFrom = line.slice('MAIL FROM:'.length).trim();
          socket.write('250 2.1.0 OK\r\n');
        } else if (upper.startsWith('RCPT TO:')) {
          seen.recipients.push(line.slice('RCPT TO:'.length).trim());
          socket.write('250 2.1.5 OK\r\n');
        } else if (upper === 'DATA') {
          dataMode = true;
          socket.write('354 End data with <CR><LF>.<CR><LF>\r\n');
        } else if (upper === 'QUIT') {
          socket.write('221 Bye\r\n');
          socket.end();
        } else {
          socket.write('250 OK\r\n');
        }
      }
    });
  });
  return { server, seen, sockets: track(server) };
}

/** Minimal IMAP peer advertising STARTTLS, then dropping the socket. */
function startFakeImap() {
  const seen = { starttls: 0 };
  const server = net.createServer((socket) => {
    socket.setEncoding('utf8');
    socket.write('* OK fake-imap ready\r\n');
    let buffer = '';
    socket.on('data', (chunk) => {
      buffer += chunk;
      let index;
      while ((index = buffer.indexOf('\r\n')) >= 0) {
        const line = buffer.slice(0, index);
        buffer = buffer.slice(index + 2);
        const match = /^(\S+)\s+(\S+)/.exec(line);
        if (!match) continue;
        const tag = match[1];
        const command = match[2].toUpperCase();
        if (command === 'CAPABILITY') {
          socket.write(`* CAPABILITY IMAP4rev1 STARTTLS\r\n${tag} OK done\r\n`);
        } else if (command === 'STARTTLS') {
          seen.starttls += 1;
          socket.write(`${tag} OK Begin TLS\r\n`);
          // The peer is deliberately plaintext: the TLS handshake must fail
          // (which is exactly what this check wants), but the STARTTLS command
          // itself has to have been sent first.
          setTimeout(() => socket.destroy(), 80);
        } else if (command === 'LOGOUT') {
          socket.write(`* BYE\r\n${tag} OK done\r\n`);
          socket.end();
        } else {
          socket.write(`${tag} OK done\r\n`);
        }
      }
    });
  });
  return { server, seen, sockets: track(server) };
}

async function listen(server) {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return server.address().port;
}

// ---------------------------------------------------------------------------
// A8 — DOCX cover part name / rels target / content type must agree
// ---------------------------------------------------------------------------
{
  const { buildDocx } = await load('docx');
  const { unzipSync } = await load('zip');
  const GIF_1PX = 'R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';
  const JPEG_FAKE = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00]).toString('base64');
  const book = { title: '封面测试', chapters: [{ title: '第一章', content: '正文' }] };

  const gif = unzipSync(buildDocx({ ...book, options: { coverBase64: GIF_1PX } }));
  const gifTypes = gif.get('[Content_Types].xml').toString('utf8');
  const gifRels = gif.get('word/_rels/document.xml.rels').toString('utf8');
  check('A8：GIF 封面写在 word/media/cover.gif', gif.has('word/media/cover.gif'), [...gif.keys()].filter((n) => n.includes('cover')).join(','));
  check('A8：GIF 封面不再假报 cover.png', !gif.has('word/media/cover.png'));
  check('A8：Content_Types 声明 gif', gifTypes.includes('Extension="gif"') && gifTypes.includes('image/gif'));
  check('A8：rels 指向 media/cover.gif', gifRels.includes('Target="media/cover.gif"') && !gifRels.includes('media/cover.png'));

  const jpg = unzipSync(buildDocx({ ...book, options: { coverBase64: JPEG_FAKE } }));
  const jpgTypes = jpg.get('[Content_Types].xml').toString('utf8');
  const jpgRels = jpg.get('word/_rels/document.xml.rels').toString('utf8');
  check('A8：JPEG 封面写在 word/media/cover.jpg', jpg.has('word/media/cover.jpg'), [...jpg.keys()].filter((n) => n.includes('cover')).join(','));
  check('A8：Content_Types 用 jpg→image/jpeg', jpgTypes.includes('Extension="jpg"') && jpgTypes.includes('image/jpeg'));
  check('A8：rels 指向 media/cover.jpg', jpgRels.includes('Target="media/cover.jpg"') && !jpgRels.includes('media/cover.png'));
}

// ---------------------------------------------------------------------------
// A9 — EPUB chapters laid out with <div> / <br> only
// ---------------------------------------------------------------------------
{
  const { parseEpub } = await load('epub');
  const { zipSync } = await load('zip');
  const xhtml = '<?xml version="1.0" encoding="utf-8"?><html><head><title>第一章</title></head><body>'
    + '<h1>第一章</h1><div>第一段</div><div>第二段<br/>第三行</div></body></html>';
  const opf = '<?xml version="1.0" encoding="utf-8"?><package><metadata>'
    + '<dc:title>测试书</dc:title><dc:creator>作者</dc:creator></metadata>'
    + '<manifest><item id="ch1" href="ch1.xhtml" media-type="application/xhtml+xml"/></manifest>'
    + '<spine><itemref idref="ch1"/></spine></package>';
  const container = '<?xml version="1.0"?><container><rootfiles>'
    + '<rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>'
    + '</rootfiles></container>';
  const archive = zipSync(
    {
      mimetype: Buffer.from('application/epub+zip'),
      'META-INF/container.xml': Buffer.from(container),
      'OEBPS/content.opf': Buffer.from(opf),
      'OEBPS/ch1.xhtml': Buffer.from(xhtml),
    },
    { store: ['mimetype'] },
  );
  const parsed = parseEpub(archive);
  check('A9：<div>/<br> 章节被识别为有正文', parsed.chapters.length === 1, `chapters=${parsed.chapters.length}`);
  const chapter = parsed.chapters[0] || { title: '', content: '' };
  check('A9：标题取 <h1>', chapter.title === '第一章', chapter.title);
  check('A9：div/br 正文全部保留', chapter.content.includes('第一段') && chapter.content.includes('第二段') && chapter.content.includes('第三行'), JSON.stringify(chapter.content));
}

// ---------------------------------------------------------------------------
// B8 — cumulative decompression budget
// ---------------------------------------------------------------------------
{
  const { zipSync, unzipSync } = await load('zip');
  const archive = zipSync({ 'a.txt': Buffer.alloc(2000, 0x61), 'b.txt': Buffer.alloc(2000, 0x62) });
  let cumulative = null;
  try {
    unzipSync(archive, { maxTotalBytes: 3000 });
  } catch (error) {
    cumulative = error;
  }
  check('B8：累计解压预算生效', Boolean(cumulative && /累计/.test(cumulative.message)), cumulative && cumulative.message);

  let single = null;
  try {
    unzipSync(archive, { maxTotalBytes: 1500 });
  } catch (error) {
    single = error;
  }
  check('B8：单条超过剩余预算也报错', Boolean(single && /累计|上限/.test(single.message)), single && single.message);

  const normal = unzipSync(archive);
  check('B8：正常 zip 不受影响', normal.get('a.txt').length === 2000 && normal.get('b.txt').length === 2000);
}

// ---------------------------------------------------------------------------
// B41 — SMTP envelope carries the bare addr-spec, header keeps the name
// ---------------------------------------------------------------------------
{
  const smtp = await load('smtp');
  const fake = startFakeSmtp();
  try {
    const port = await listen(fake.server);
    const result = await smtp.send({
      host: '127.0.0.1',
      port,
      secure: false,
      starttls: false,
      from: '"笔名" <writer@example.com>',
      to: 'editor@example.com',
      subject: '投稿',
      text: '你好。',
    });
    check('B41：本地假服务器收到邮件', result && result.ok === true, JSON.stringify(result).slice(0, 160));
    check('B41：MAIL FROM 是裸地址', fake.seen.mailFrom === '<writer@example.com>', fake.seen.mailFrom);
    check('B41：RCPT TO 是裸地址', fake.seen.recipients.length === 1 && fake.seen.recipients[0] === '<editor@example.com>', fake.seen.recipients.join(','));
    check('B41：From 头仍保留显示名', fake.seen.data.includes('From: "笔名" <writer@example.com>'), (fake.seen.data.match(/^From:.*$/m) || [''])[0]);
  } finally {
    await closeServer(fake.server, fake.sockets);
  }
}

// ---------------------------------------------------------------------------
// B42 — IMAP STARTTLS is actually requested before upgrading
// ---------------------------------------------------------------------------
{
  const imap = await load('imap');
  const fake = startFakeImap();
  try {
    const port = await listen(fake.server);
    const result = await imap.probe({
      host: '127.0.0.1',
      port,
      secure: false,
      user: 'u@example.com',
      pass: 'secret',
      timeoutMs: 3000,
    });
    check('B42：IMAP 先发 STARTTLS 命令', fake.seen.starttls >= 1, `starttls=${fake.seen.starttls}`);
    check('B42：对端不支持 TLS 时 probe 明确失败而不是挂起', Boolean(result && result.ok === false), JSON.stringify(result).slice(0, 120));
  } finally {
    await closeServer(fake.server, fake.sockets);
  }
}

// ---------------------------------------------------------------------------
// B43 — tombstone is judged by timestamp, repair branch never eats one
// ---------------------------------------------------------------------------
{
  const { mergeLibraries } = await load('lansync');
  const sealedBook = (id, updatedAt) => ({ id, title: '密文书', updatedAt, chapters: [{ id: 'c1', title: '一', order: 0, content: 'enc:v1:abc' }] });
  const plainBook = (id, updatedAt) => ({ id, title: '明文书', updatedAt, chapters: [{ id: 'c1', title: '一', order: 0, content: '可读正文' }] });

  const olderTombstone = mergeLibraries({ books: [sealedBook('b1', 200)] }, { books: [{ id: 'b1', updatedAt: 100, deleted: true, chapters: [] }] });
  const kept = olderTombstone.library.books.find((book) => book.id === 'b1');
  check('B43：旧墓碑不会删除较新的本地书', Boolean(kept && kept.deleted !== true), JSON.stringify(kept && { deleted: kept.deleted, updatedAt: kept.updatedAt }));

  const newerTombstone = mergeLibraries({ books: [{ id: 'b2', title: '活书', updatedAt: 100, chapters: [{ id: 'c1', title: '一', order: 0, content: '正文' }] }] }, { books: [{ id: 'b2', updatedAt: 300, deleted: true, chapters: [] }] });
  const buried = newerTombstone.library.books.find((book) => book.id === 'b2');
  check('B43：新墓碑仍能删除旧书', Boolean(buried && buried.deleted === true));

  const repaired = mergeLibraries({ books: [sealedBook('b3', 100)] }, { books: [plainBook('b3', 50)] });
  const fixed = repaired.library.books.find((book) => book.id === 'b3');
  check('B43：ciphertext 修复杂志仍然生效', Boolean(fixed && fixed.chapters[0].content === '可读正文' && repaired.stats.repaired === 1), JSON.stringify(repaired.stats));
}

// ---------------------------------------------------------------------------
// B44 — corrupt settings.json must not be overwritten with defaults
// ---------------------------------------------------------------------------
{
  const library = await load('library');
  const target = path.join(tmpRun, 'lib-b44');
  const first = await library.writeSettings({ dir: target });
  check('B44：正常写入设置成功', Boolean(first && first.ok !== false && first.dir === target), JSON.stringify(first));

  fs.writeFileSync(library.settingsPath(), '{ 这不是 JSON');
  const before = fs.readFileSync(library.settingsPath());
  const recovered = await library.writeSettings({ mirror: true });
  check('B44：损坏设置先备份再重建', Boolean(recovered && recovered.ok !== false && recovered.mirror === true && recovered.dir === ''), JSON.stringify(recovered));
  const settingsDir = path.dirname(library.settingsPath());
  const backups = fs.readdirSync(settingsDir).filter((name) => name.startsWith('settings.json.corrupt-'));
  check('B44：损坏文件的原始字节保留在 .bak', backups.length === 1 && fs.readFileSync(path.join(settingsDir, backups[0])).equals(before), backups.join(','));

  // A transient I/O failure (here: settings.json is a directory, so readFile
  // fails with EISDIR) must refuse the write instead of replacing the
  // unreadable target with the defaults.
  fs.rmSync(library.settingsPath(), { force: true });
  fs.mkdirSync(library.settingsPath());
  const refused = await library.writeSettings({ dir: target });
  check('B44：读取失败拒绝覆盖', Boolean(refused && refused.ok === false && refused.code === 'settings-read-failed'), JSON.stringify(refused));
  check('B44：失败后设置路径原样保留', fs.statSync(library.settingsPath()).isDirectory());
  fs.rmdirSync(library.settingsPath());

  // A valid file still merges normally (no accidental "always refuse").
  fs.writeFileSync(library.settingsPath(), JSON.stringify({ dir: target, mirror: false }));
  const merged = await library.writeSettings({ mirror: true });
  check('B44：修复后仍能正常合并', Boolean(merged && merged.ok !== false && merged.dir === target && merged.mirror === true), JSON.stringify(merged));
}

// ---------------------------------------------------------------------------
// B45 — failed snapshot write must not delete the previous snapshot
// ---------------------------------------------------------------------------
{
  const library = await load('library');
  const target = path.join(tmpRun, 'lib-b45');
  const first = await library.mirrorLibrary(target, []);
  check('B45：初始快照写入成功', Boolean(first && first.ok !== false && fs.existsSync(path.join(target, 'library.json'))), JSON.stringify(first && first.code));

  // A directory where the encrypted snapshot wants to land makes the rename
  // fail on both NTFS (EPERM) and POSIX (EISDIR).
  fs.mkdirSync(path.join(target, 'library.json.nwe'));
  const failedSave = await library.mirrorLibrary(target, [], { encrypt: true });
  check('B45：快照写入失败被报告', Boolean(failedSave && failedSave.ok === false), JSON.stringify(failedSave).slice(0, 120));
  check('B45：失败后旧 library.json 还在', fs.existsSync(path.join(target, 'library.json')));

  fs.rmSync(path.join(target, 'library.json.nwe'), { recursive: true, force: true });
  const snapshot = await library.readSnapshot(target);
  check('B45：旧快照仍可恢复', Boolean(snapshot && snapshot.ok !== false && snapshot.snapshot), JSON.stringify(snapshot && (snapshot.code || snapshot.name)));
}

// ---------------------------------------------------------------------------
// 新审计：failed snapshot write must not delete books the old snapshot lists
// ---------------------------------------------------------------------------
{
  const library = await load('library');
  const target = path.join(tmpRun, 'lib-b45-order');
  const first = await library.mirrorLibrary(target, [
    { id: 'old-book', title: '旧书', chapters: [{ title: '一', content: '正文' }] },
  ]);
  const oldDocx = path.join(target, '旧书.docx');
  check('审计：镜像写出旧书', Boolean(first && first.ok !== false && fs.existsSync(oldDocx)), JSON.stringify(first && first.code));

  // Keep a readable "previous snapshot" while making the next snapshot write
  // fail: a directory where library.json should land fails on NTFS and POSIX.
  fs.copyFileSync(path.join(target, 'library.json'), path.join(target, 'library.json.nwe'));
  fs.rmSync(path.join(target, 'library.json'));
  fs.mkdirSync(path.join(target, 'library.json'));

  const failed = await library.mirrorLibrary(target, []);
  check('审计：快照写入失败被报告', Boolean(failed && failed.ok === false), JSON.stringify(failed).slice(0, 120));
  check('审计：旧快照指向的书文件仍在', fs.existsSync(oldDocx), '旧书.docx 被提前删除');

  fs.rmSync(path.join(target, 'library.json'), { recursive: true, force: true });
}

// ---------------------------------------------------------------------------
// B46 — reverting a field to the built-in default deletes the stale override
// ---------------------------------------------------------------------------
{
  const journals = await load('journals');
  const library = await load('library');
  const listed = await journals.list();
  check('B46：内置期刊清单可用', Boolean(listed && Array.isArray(listed.journals) && listed.journals.length > 0), String(listed && listed.journals && listed.journals.length));
  const entry = listed.journals[0];
  const custom = '审计用期刊名';

  const saved = await journals.save([{ ...entry, name: custom }]);
  const settings = await library.readSettings();
  const row = (settings.journals || []).find((item) => item.id === entry.id);
  check('B46：自定义覆盖已保存', Boolean(saved && saved.ok !== false && row && row.name === custom), JSON.stringify(row));

  const reverted = await journals.save([{ ...entry, name: entry.name }]);
  const settings2 = await library.readSettings();
  const row2 = (settings2.journals || []).find((item) => item.id === entry.id);
  check('B46：改回默认值后覆盖字段被删除', Boolean(reverted && reverted.ok !== false && row2 && !('name' in row2)), JSON.stringify(row2));
  const reread = await journals.list();
  const back = reread.journals.find((item) => item.id === entry.id);
  check('B46：列表恢复内置默认值', Boolean(back && back.name === entry.name), back && back.name);
}

// ---------------------------------------------------------------------------
// B48 — incremental mirror rebuilds a book whose file vanished
// ---------------------------------------------------------------------------
{
  const library = await load('library');
  const target = path.join(tmpRun, 'lib-b48');
  const novel = { id: 'n1', title: '增量书', chapters: [{ id: 'c1', title: '一', order: 0, content: '正文' }] };
  const name = `${library.safeTitle(novel.title)}.docx`;
  const first = await library.mirrorLibrary(target, [novel], { changed: ['n1'] });
  check('B48：首次镜像写出 docx', Boolean(first && first.ok !== false && fs.existsSync(path.join(target, name))), `${name} ${JSON.stringify(first && first.code)}`);

  fs.rmSync(path.join(target, name));
  const second = await library.mirrorLibrary(target, [novel], { changed: [] });
  check('B48：增量跳过时先 stat，外部删除的文件被重建', Boolean(second && second.ok !== false && fs.existsSync(path.join(target, name))), `reused=${second && second.reused}`);
}

// ---------------------------------------------------------------------------
// B47 — oversized LAN request gets 413, not a reset socket
// ---------------------------------------------------------------------------
{
  const lanServer = await load('lansync-server');
  const sockets = new Set();
  const started = await (async () => {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const port = 43000 + ((process.pid + attempt * 37) % 500);
      const result = await lanServer.start({ port });
      if (result && result.ok !== false) return result;
    }
    return null;
  })();

  if (!started) {
    check('B47：局域网服务可启动', false, '三次端口都绑定失败');
  } else {
    try {
      const size = 17 * 1024 * 1024;
      const status = await new Promise((resolve) => {
        let settled = false;
        const finish = (value) => {
          if (settled) return;
          settled = true;
          resolve(value);
        };
        const req = http.request(
          {
            host: '127.0.0.1',
            port: started.port,
            method: 'POST',
            path: '/nw/v1/audit-unknown',
            headers: { 'content-type': 'application/json', 'content-length': String(size) },
          },
          (res) => {
            let body = '';
            res.setEncoding('utf8');
            res.on('data', (chunk) => {
              body += chunk;
            });
            res.on('end', () => finish({ status: res.statusCode, body }));
          },
        );
        req.on('error', (error) => finish({ status: 0, error: String(error) }));
        req.setTimeout(10_000, () => {
          req.destroy();
          finish({ status: 0, error: 'timeout' });
        });
        const chunk = Buffer.alloc(1024 * 1024, 0x78);
        for (let sent = 0; sent < size; sent += chunk.length) req.write(chunk);
        req.end();
      });
      let payload = null;
      try {
        payload = JSON.parse(status.body || '{}');
      } catch {
        payload = null;
      }
      check('B47：超大请求返回 413', status.status === 413, JSON.stringify(status).slice(0, 160));
      check('B47：413 响应里有明确错误码', Boolean(payload && payload.code === 'payload-too-large'), JSON.stringify(payload));
    } finally {
      lanServer.stop();
      for (const socket of sockets) socket.destroy();
    }
  }
}

// ---------------------------------------------------------------------------
// Summary
// ---------------------------------------------------------------------------
clearTimeout(guard);
console.log('\n' + '='.repeat(66));
console.log(`通过 ${passed} 项，失败 ${failed} 项`);
if (failed > 0) {
  console.log('失败项：' + failures.join(' / '));
} else {
  console.log('全部通过 ✅');
}
console.log('='.repeat(66));

fs.rmSync(tmpRun, { recursive: true, force: true });
try {
  if (fs.readdirSync(tmpRoot).length === 0) fs.rmdirSync(tmpRoot);
} catch {
  /* another verify run still owns .tmp */
}

process.exit(failed > 0 ? 1 : 0);
