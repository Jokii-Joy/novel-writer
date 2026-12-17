// OS clipboard writer for the paste panel.
//
// Why this exists: in the Harness WebView, `navigator.clipboard.writeText` can
// reject (permission denied) and the old `textarea + execCommand('copy')`
// fallback can return false when the document is not focused. Copying a whole
// chapter would then fail with no way out. The host, however, already has access
// to the OS clipboard, so the client can ask it directly.
//
// Order of attempts:
//   1. Electron's clipboard module — exact, synchronous, no subprocess.
//   2. Windows: PowerShell reading a UTF-8 temp file (clip.exe mangles non-ASCII
//      text because it decodes stdin with the OEM code page), then clip.exe.
//   3. macOS: pbcopy. Linux: wl-copy / xclip / xsel.
//
// The module is deliberately tiny and has no state: every call is one write.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { promises as fsp } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';

const WRITE_TIMEOUT_MS = 12000;
const MAX_WRITE_CHARS = 8 * 1024 * 1024;

// `require('electron')` resolves to the API object in the Electron main
// process and to a binary path in plain Node, so the feature test is the
// `clipboard` object itself. When the plugin is hosted outside Electron this
// stays null and the subprocess path takes over.
let electronClipboard = null;
try {
  const electron = createRequire(import.meta.url)('electron');
  if (electron && electron.clipboard && typeof electron.clipboard.writeText === 'function') {
    electronClipboard = electron.clipboard;
  }
} catch (err) {
  electronClipboard = null;
}

function feed(command, args, value) {
  return new Promise((resolve) => {
    let settled = false;
    let timer = 0;
    const done = (result) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      resolve(result);
    };
    let child;
    try {
      child = spawn(command, args, { windowsHide: true, stdio: ['pipe', 'ignore', 'pipe'] });
    } catch (err) {
      resolve({ ok: false, error: err && err.message ? err.message : String(err) });
      return;
    }
    timer = setTimeout(() => {
      try {
        child.kill();
      } catch (err) {
        /* already gone */
      }
      done({ ok: false, error: 'timeout' });
    }, WRITE_TIMEOUT_MS);
    if (typeof timer.unref === 'function') timer.unref();
    let stderr = '';
    if (child.stderr) {
      child.stderr.on('data', (chunk) => {
        if (stderr.length < 4000) stderr += String(chunk);
      });
    }
    child.on('error', (err) => done({ ok: false, error: err && err.message ? err.message : String(err) }));
    child.on('close', (code) => {
      if (code === 0) done({ ok: true });
      else done({ ok: false, error: stderr.trim() || 'exit ' + String(code) });
    });
    if (child.stdin) {
      // EPIPE when the command exits before reading everything (e.g. `clip` on a
      // remote session); the close handler reports the real failure.
      child.stdin.on('error', () => {});
      child.stdin.end(value);
    }
  });
}

function quotePowerShell(value) {
  return "'" + String(value).replace(/'/g, "''") + "'";
}

const WINDOWS_TEMP_ATTEMPTS = 5;

/**
 * 以独占方式（'wx'）创建本次调用专用的临时文件：文件名带
 * crypto.randomBytes 随机段，同一毫秒内的并发调用不会落到同一个文件上；
 * 'wx' 保证即使随机名撞车也只会拿到 EEXIST 后换名重试，绝不会打开别人的
 * 文件。返回的文件只归本次调用所有，调用方可以在 finally 里放心删除。
 */
async function createClipboardTemp(value) {
  for (let attempt = 0; attempt < WINDOWS_TEMP_ATTEMPTS; attempt += 1) {
    const name = `nw-clipboard-${process.pid}-${Date.now().toString(36)}-${randomBytes(8).toString('hex')}.txt`;
    const file = path.join(os.tmpdir(), name);
    try {
      await fsp.writeFile(file, value, { encoding: 'utf8', flag: 'wx' });
      return file;
    } catch (error) {
      if (error && error.code === 'EEXIST') {
        // 名字被占用：换一个随机名重试，不能动那个已存在的文件。
        if (attempt < WINDOWS_TEMP_ATTEMPTS - 1) continue;
        throw error;
      }
      // 非 EEXIST：'wx' 要么没有创建文件，要么创建的是本轮独占的文件，
      // 后者（写满磁盘等）留下的是不完整残片，尽力清掉再抛错。
      try {
        await fsp.unlink(file);
      } catch {
        /* best effort */
      }
      throw error;
    }
  }
  throw new Error('无法创建唯一的剪贴板临时文件');
}

async function writeWindows(value) {
  // PowerShell's `$input | Set-Clipboard` decodes stdin with the OEM code page,
  // so Chinese prose arrives as mojibake. A UTF-8 temp file sidesteps both the
  // code page and the command-line length limit.
  let file = '';
  try {
    // 每次调用独占创建自己的临时文件（随机名 + 'wx'）：并发写剪贴板时不再
    // 共用 nw-clipboard-<pid>-<毫秒>.txt，也不会在 finally 里删掉别人的文件。
    file = await createClipboardTemp(value);
    const script =
      "$ErrorActionPreference='Stop'; " +
      `Set-Clipboard -Value ([IO.File]::ReadAllText(${quotePowerShell(file)}, [Text.Encoding]::UTF8))`;
    const result = await feed('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], '');
    if (result.ok) return { ok: true, via: 'powershell' };
  } catch (err) {
    /* fall through to clip.exe */
  } finally {
    // 只删本次调用用 'wx' 独占创建的文件；file 为空（创建失败）时什么都不删。
    if (file) {
      try {
        await fsp.unlink(file);
      } catch (err) {
        /* 自己的临时文件清理失败不应把成功的写入改判为失败 */
      }
    }
  }
  return feed('clip.exe', [], value);
}

function attemptsForPlatform() {
  if (process.platform === 'darwin') return [['pbcopy', []]];
  return [
    ['wl-copy', []],
    ['xclip', ['-selection', 'clipboard']],
    ['xsel', ['--clipboard', '--input']],
  ];
}

/**
 * Put `text` on the OS clipboard.
 *
 * Resolves `{ok:true, via}` on success and `{ok:false, error}` when every
 * channel failed; never rejects, because the caller turns the result into a
 * toast and a manual-copy hint.
 */
export async function writeClipboard(text) {
  const value = String(text == null ? '' : text);
  if (!value) return { ok: true, empty: true };
  if (value.length > MAX_WRITE_CHARS) {
    return { ok: false, error: 'text-too-large', chars: value.length };
  }
  if (electronClipboard) {
    try {
      electronClipboard.writeText(value);
      return { ok: true, via: 'electron' };
    } catch (err) {
      /* fall through to the native pipe */
    }
  }
  if (process.platform === 'win32') {
    const windows = await writeWindows(value);
    if (windows.ok) return windows;
    return { ok: false, error: windows.error || 'clipboard-unavailable' };
  }
  let last = null;
  for (const [command, args] of attemptsForPlatform()) {
    const result = await feed(command, args, value);
    if (result.ok) return { ok: true, via: command };
    last = result;
  }
  return { ok: false, error: last && last.error ? last.error : 'clipboard-unavailable' };
}

export const CLIPBOARD_MAX_CHARS = MAX_WRITE_CHARS;
