/*
 * mobile-sync.js — the mobile web edition's write protocol and static assets.
 *
 * Why a second sync verb instead of reusing the old whole-library LWW push:
 *
 *   The Android app treated a book as the merge unit. That is acceptable when
 *   both sides push whole books, but the browser version of the plugin edits in
 *   IndexedDB and pushes the whole library on a 2 s debounce. A phone saving a
 *   chapter must not race that push and lose either side. So the web editor
 *   sends small operations (create a book/chapter, rename, save one chapter),
 *   each carrying the hash of the text it was based on. The host applies them
 *   inside the mirror's existing single-writer queue:
 *
 *     - base hash === current hash  → apply;
 *     - sent text === current text  → already there (idempotent retry);
 *     - otherwise                   → keep the desktop text and save the
 *                                     phone's text as a separate conflict copy.
 *
 *   Edits never overwrite a non-empty chapter with unrelated text: conflict
 *   copies get fresh chapter ids so the desktop's applyBooks never merges them
 *   into the original. Explicit deletions are separate, idempotent operations
 *   (R307) so a retry can never turn an intentional delete into a rescue copy.
 *   A safety copy of the mirror is written before every mutating request
 *   (rolling + periodic versioned copies).
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  dataRoot,
  deriveMirrorKey,
  encryptMirrorText,
  MIRROR_MAGIC,
} from './library.js';
import * as lansync from './lansync.js';

export const MAX_OPS_PER_REQUEST = 40;
const MAX_TITLE = 200;
const MAX_AUTHOR = 120;
const MAX_CONTENT = 2_000_000; // one chapter, in UTF-16 code units
const ID_RE = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,159}$/;
const OP_ID_RE = /^[A-Za-z0-9_.:-]{1,120}$/;
const VERSIONED_BACKUP_INTERVAL_MS = 5 * 60 * 1000;
const BACKUP_KEEP = 40;

let lastVersionedAt = 0;

function str(value) {
  return value == null ? '' : String(value);
}

function isObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function cleanTitle(value, fallback) {
  const text = Array.from(str(value).replace(/[\u0000-\u001f\u007f]/g, ' ').trim()).slice(0, MAX_TITLE).join('');
  return text || fallback;
}

function cleanAuthor(value) {
  return Array.from(str(value).replace(/[\u0000-\u001f\u007f]/g, ' ').trim()).slice(0, MAX_AUTHOR).join('');
}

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

function validId(value) {
  return typeof value === 'string' && ID_RE.test(value);
}

function newId(prefix, bytes = 10) {
  return `${prefix}${crypto.randomBytes(bytes).toString('hex')}`;
}

/** SHA-256 hex of the UTF-8 text. Shared with the browser's pure-JS SHA-256. */
export function hashText(text) {
  return crypto.createHash('sha256').update(String(text == null ? '' : text), 'utf8').digest('hex');
}

/** Revision token for a normalized library. Changes iff the JSON content changes. */
export function revOf(library) {
  return 'r' + hashText(JSON.stringify(lansync.normalizeLibrary(library)));
}

function bump(book) {
  book.updatedAt = Math.max(Date.now(), (Number(book.updatedAt) || 0) + 1);
}

function sortLibrary(library) {
  library.books.sort((a, b) => {
    if (a.deleted !== b.deleted) return a.deleted ? 1 : -1;
    return (Number(b.updatedAt) || 0) - (Number(a.updatedAt) || 0) || str(a.id).localeCompare(str(b.id));
  });
}

function findBook(library, id) {
  return library.books.find((book) => str(book.id) === str(id) && !book.deleted) || null;
}

function makeConflictTitle(baseTitle, chapters) {
  const base = cleanTitle(baseTitle, '未命名章节').replace(/（手机冲突副本[^）]*）$/, '');
  const taken = new Set(chapters.map((row) => str(row.title)));
  let title = `${base}（手机冲突副本）`;
  for (let n = 2; taken.has(title) && n < 1000; n += 1) title = `${base}（手机冲突副本 ${n}）`;
  return Array.from(title).slice(0, MAX_TITLE).join('');
}

function nextOrder(book) {
  let max = 0;
  for (const chapter of book.chapters) max = Math.max(max, Number(chapter.order) || 0);
  return max + 1;
}

function errorResult(opId, code, message) {
  return { opId, status: 'error', code, message };
}

/** Apply one validated operation to `working`. Returns `{result, changed, conflict}`. */
function applyOne(working, raw, ctx) {
  const op = isObject(raw) ? raw : {};
  const opId = OP_ID_RE.test(str(op.opId)) ? str(op.opId) : '';
  if (!opId) return { changed: false, conflict: false, result: errorResult('', 'bad-op', '操作缺少标识') };
  const type = str(op.type);
  const result = (extra) => ({ changed: true, conflict: false, result: { opId, ...extra } });
  const unchanged = (extra) => ({ changed: false, conflict: false, result: { opId, status: 'same', ...extra } });
  const failed = (code, message) => ({ changed: false, conflict: false, result: errorResult(opId, code, message) });

  if (type === 'createBook') {
    const bookId = str(op.bookId);
    if (!validId(bookId)) return failed('bad-id', '书的标识不合法');
    const title = cleanTitle(op.title, '未命名小说');
    const existing = working.books.find((book) => str(book.id) === bookId);
    if (existing) {
      return { changed: false, conflict: false, result: { opId, status: 'duplicate', bookId } };
    }
    working.books.push({
      id: bookId,
      title,
      author: cleanAuthor(op.author),
      updatedAt: Date.now(),
      deleted: false,
      chapters: [],
    });
    return result({ status: 'applied', bookId });
  }

  if (type === 'createChapter') {
    const bookId = str(op.bookId);
    const chapterId = str(op.chapterId);
    if (!validId(chapterId)) return failed('bad-id', '章节的标识不合法');
    const title = cleanTitle(op.title, '未命名章节');
    let book = null;
    if (validId(bookId)) book = findBook(working, bookId);
    if (!book) {
      // The book vanished (deleted on the desktop) or its create op failed.
      // Never drop the writer's new chapter: rescue it into a fresh live book.
      const rescueId = newId('mbook_');
      book = {
        id: rescueId,
        title: cleanTitle(op.bookTitle, '手机恢复的小说'),
        author: '',
        updatedAt: Date.now(),
        deleted: false,
        chapters: [],
      };
      working.books.push(book);
      book.chapters.push({ id: chapterId, title, content: '', order: 1 });
      return result({ status: 'applied', bookId: rescueId, redirectedBookId: rescueId, chapterId, rescued: true });
    }
    const existing = book.chapters.find((row) => str(row.id) === chapterId);
    if (existing) {
      return { changed: false, conflict: false, result: { opId, status: 'duplicate', bookId: book.id, chapterId } };
    }
    book.chapters.push({
      id: chapterId,
      title,
      content: str(op.content).slice(0, MAX_CONTENT),
      order: nextOrder(book),
    });
    bump(book);
    return result({ status: 'applied', bookId: book.id, chapterId });
  }

  if (type === 'renameBook') {
    const bookId = str(op.bookId);
    const book = validId(bookId) ? findBook(working, bookId) : null;
    if (!book) return failed('book-missing', '电脑上找不到这本书，可能已经被删除或改名。');
    const title = cleanTitle(op.title, '未命名小说');
    if (book.title === title) return unchanged({ bookId: book.id });
    book.title = title;
    bump(book);
    return result({ status: 'applied', bookId: book.id });
  }

  // R393：作者与文末日期随章节一起进入整库回传。作者可清空；日期只接收有效
  // ISO 年月日，空串表示清除；重复下发同一值不推高更新时间，避免无意义重推。
  if (type === 'setBookAuthor') {
    const bookId = str(op.bookId);
    const book = validId(bookId) ? findBook(working, bookId) : null;
    if (!book) return failed('book-missing', '电脑上找不到这本书，可能已经被删除或改名。');
    const author = cleanAuthor(op.author);
    if (str(book.author) === author) return unchanged({ bookId: book.id });
    book.author = author;
    bump(book);
    return result({ status: 'applied', bookId: book.id });
  }

  if (type === 'setBookColophon') {
    const bookId = str(op.bookId);
    const book = validId(bookId) ? findBook(working, bookId) : null;
    if (!book) return failed('book-missing', '电脑上找不到这本书，可能已经被删除或改名。');
    const rawDate = str(op.date).trim();
    const date = cleanColophonDate(rawDate);
    if (rawDate && !date) return failed('bad-date', '文末日期的格式不正确，应为真实的年月日。');
    if (!date) {
      if (!isObject(book.colophon) || !book.colophon.date) return unchanged({ bookId: book.id });
      delete book.colophon;
      bump(book);
      return result({ status: 'applied', bookId: book.id });
    }
    if (isObject(book.colophon) && book.colophon.date === date) return unchanged({ bookId: book.id });
    book.colophon = { date };
    bump(book);
    return result({ status: 'applied', bookId: book.id });
  }

  if (type === 'renameChapter') {
    const bookId = str(op.bookId);
    const chapterId = str(op.chapterId);
    const book = validId(bookId) ? findBook(working, bookId) : null;
    const chapter = book && book.chapters.find((row) => str(row.id) === chapterId);
    if (!chapter) return failed('chapter-missing', '电脑上找不到这一章，可能已经被删除。');
    const title = cleanTitle(op.title, '未命名章节');
    if (chapter.title === title) return unchanged({ bookId: book.id, chapterId: chapter.id });
    chapter.title = title;
    bump(book);
    return result({ status: 'applied', bookId: book.id, chapterId: chapter.id });
  }

  // R310: 手机调整章节顺序。必须一次交回这本书当前全部章节 id，防止手机
  // 用过期列表把电脑上刚新增的章覆盖掉；桌面同步按 order 排序并整库回传。
  if (type === 'reorderChapters') {
    const bookId = str(op.bookId);
    const book = validId(bookId) ? findBook(working, bookId) : null;
    if (!book) return failed('book-missing', '电脑上找不到这本书，可能已经被删除。');
    const ids = Array.isArray(op.chapterIds) ? op.chapterIds.map(str) : [];
    const byId = new Map(book.chapters.map((row) => [str(row.id), row]));
    if (ids.length !== book.chapters.length || ids.some((id) => !id || !byId.has(id)) || new Set(ids).size !== ids.length) {
      return failed('order-stale', '电脑上的章节有了变化，请先同步后再排序。');
    }
    let changed = false;
    for (let i = 0; i < ids.length; i += 1) {
      if (str(book.chapters[i] && book.chapters[i].id) !== ids[i] || Number(byId.get(ids[i]).order) !== i) changed = true;
      byId.get(ids[i]).order = i;
    }
    if (!changed) return unchanged({ bookId: book.id });
    book.chapters = ids.map((id) => byId.get(id));
    bump(book);
    return result({ status: 'applied', bookId: book.id });
  }

  if (type === 'saveChapter') {
    const content = typeof op.content === 'string' ? op.content : '';
    if (content.length > MAX_CONTENT) return failed('content-too-large', '这一章太长了，手机端单章上限为 200 万字符。');
    const bookId = str(op.bookId);
    const chapterId = str(op.chapterId);
    let book = validId(bookId) ? findBook(working, bookId) : null;
    let chapter = book && book.chapters.find((row) => str(row.id) === chapterId);
    const sentHash = hashText(content);
    if (!book) {
      // The book was deleted on the desktop (or its create never reached us).
      // Park the text in a new live book as a conflict copy, never as a
      // tombstoned id that the desktop would ignore.
      const rescueBook = {
        id: newId('mbook_'),
        title: cleanTitle(op.bookTitle, '手机恢复的小说'),
        author: '',
        updatedAt: Date.now(),
        deleted: false,
        chapters: [],
      };
      const copy = {
        id: newId('mconf_'),
        title: cleanTitle(op.chapterTitle, '未命名章节'),
        content,
        order: 1,
      };
      rescueBook.chapters.push(copy);
      working.books.push(rescueBook);
      ctx.conflict = true;
      return {
        changed: true,
        conflict: true,
        result: {
          opId,
          status: 'conflict',
          conflictBookId: rescueBook.id,
          conflictChapterId: copy.id,
          bookId: rescueBook.id,
          chapterId: copy.id,
          baseHash: sentHash,
          rescued: true,
          message: '电脑上这本书已经不在了，手机上的内容已另存为一本恢复副本。',
        },
      };
    }
    if (!chapter) {
      const copy = {
        id: newId('mconf_'),
        title: makeConflictTitle(op.chapterTitle, book.chapters),
        content,
        order: nextOrder(book),
      };
      book.chapters.push(copy);
      bump(book);
      ctx.conflict = true;
      return {
        changed: true,
        conflict: true,
        result: {
          opId,
          status: 'conflict',
          conflictBookId: book.id,
          conflictChapterId: copy.id,
          bookId: book.id,
          chapterId: copy.id,
          baseHash: sentHash,
          message: '电脑上这一章已经被删除或替换，手机上的内容已另存为冲突副本。',
        },
      };
    }
    const currentHash = hashText(chapter.content);
    if (currentHash === sentHash) {
      return {
        changed: false,
        conflict: false,
        result: { opId, status: 'same', bookId: book.id, chapterId: chapter.id, baseHash: sentHash },
      };
    }
    const baseHash = str(op.baseHash);
    if (baseHash && baseHash === currentHash) {
      chapter.content = content;
      bump(book);
      return {
        changed: true,
        conflict: false,
        result: { opId, status: 'applied', bookId: book.id, chapterId: chapter.id, baseHash: sentHash },
      };
    }
    // Both sides changed the same chapter. Keep the desktop text where it is
    // and copy the phone's version into a fresh chapter.
    const copy = {
      id: newId('mconf_'),
      title: makeConflictTitle(chapter.title, book.chapters),
      content,
      order: nextOrder(book),
    };
    book.chapters.push(copy);
    bump(book);
    ctx.conflict = true;
    return {
      changed: true,
      conflict: true,
      result: {
        opId,
        status: 'conflict',
        conflictBookId: book.id,
        conflictChapterId: copy.id,
        bookId: book.id,
        chapterId: copy.id,
        baseHash: sentHash,
        message: '电脑上这一章也有了改动；手机上的版本已另存为冲突副本，两份内容都保留。',
      },
    };
  }

  // R295: 手机端也可以「完稿」。完稿只增不改，正文由手机当前编辑器快照传来，
  // 不写回 live 章节；首个完稿沿用桌面规则自动成为付印稿，后续完稿不改已选
  // 付印稿。id 必须由手机生成并带 mver_ 前缀，这样桌面同步能分辨哪些完稿
  // 是手机新产出的，尚未被电脑拉走前不会被整库 push 清掉。
  if (type === 'saveFinal') {
    const bookId = str(op.bookId);
    const chapterId = str(op.chapterId);
    const versionId = str(op.versionId);
    const content = typeof op.content === 'string' ? op.content : '';
    if (!validId(versionId) || !versionId.startsWith('mver_')) {
      return failed('bad-id', '完稿的标识不合法');
    }
    if (content.length > MAX_CONTENT) return failed('content-too-large', '这一稿太长了，单章上限为 200 万字符。');
    if (!content.trim()) return failed('empty-final', '正文还是空的，先写一点再存完稿。');
    const book = validId(bookId) ? findBook(working, bookId) : null;
    const chapter = book && book.chapters.find((row) => str(row.id) === chapterId);
    if (!book || !chapter) return failed('chapter-missing', '电脑上找不到这一章，可能已经被删除；请先同步后再试。');
    const versions = Array.isArray(working.versions) ? working.versions : (working.versions = []);
    const prior = versions.find((row) => row && str(row.id) === versionId);
    if (prior) {
      if (str(prior.chapterId) !== chapterId || prior.kind !== 'final' || prior.content !== content) {
        return failed('bad-id', '这个完稿标识已经被使用了');
      }
      return unchanged({
        bookId: book.id,
        chapterId: chapter.id,
        versionId,
        label: prior.label || '',
        words: Number(prior.words) || 0,
        pinned: str(chapter.finalVersionId) === versionId,
      });
    }
    if (Array.isArray(working.deletedVersionIds) && working.deletedVersionIds.includes(versionId)) {
      return failed('deleted-id', '这个完稿标识已经被删除过，请重试。');
    }
    let count = 0;
    let highest = 0;
    for (const row of versions) {
      if (!row || row.kind !== 'final' || str(row.chapterId) !== chapterId) continue;
      count += 1;
      const match = /^第\s*(\d+)\s*稿$/.exec(str(row.label));
      if (match) highest = Math.max(highest, Number(match[1]) || 0);
    }
    const label = `第${Math.max(count, highest) + 1}稿`;
    const version = {
      id: versionId,
      chapterId: chapter.id,
      kind: 'final',
      content,
      words: Math.max(0, Math.floor(Number(op.words) || 0)),
      createdAt: Date.now(),
      label,
    };
    versions.push(version);
    const pin = op.setFinal === true || !chapter.finalVersionId;
    if (pin) {
      chapter.finalVersionId = versionId;
      bump(book);
    }
    return result({
      status: 'applied',
      bookId: book.id,
      chapterId: chapter.id,
      versionId,
      label,
      words: version.words,
      createdAt: version.createdAt,
      pinned: pin,
      finalVersionId: str(chapter.finalVersionId),
    });
  }

  // R295: 定付印稿（或传空 versionId 清除付印标记）。只能指向同一章真实存在
  // 的完稿；设置后 bump 书时间戳，桌面的下一次 pull 才会把它写进 IndexedDB。
  if (type === 'setFinalVersion') {
    const bookId = str(op.bookId);
    const chapterId = str(op.chapterId);
    const versionId = str(op.versionId);
    const book = validId(bookId) ? findBook(working, bookId) : null;
    const chapter = book && book.chapters.find((row) => str(row.id) === chapterId);
    if (!book || !chapter) return failed('chapter-missing', '电脑上找不到这一章，可能已经被删除；请先同步后再试。');
    if (versionId) {
      const version = (Array.isArray(working.versions) ? working.versions : [])
        .find((row) => row && row.kind === 'final' && str(row.id) === versionId);
      if (!version || str(version.chapterId) !== chapterId) {
        return failed('version-missing', '这一稿已经不在电脑上了，请重新同步后再选。');
      }
      if (str(chapter.finalVersionId) === versionId) {
        return unchanged({
          bookId: book.id,
          chapterId: chapter.id,
          finalVersionId: versionId,
          label: version.label || '',
          pinned: true,
        });
      }
      chapter.finalVersionId = versionId;
      bump(book);
      return result({
        status: 'applied',
        bookId: book.id,
        chapterId: chapter.id,
        finalVersionId: versionId,
        label: version.label || '',
        pinned: true,
      });
    }
    if (!chapter.finalVersionId) {
      return unchanged({ bookId: book.id, chapterId: chapter.id, finalVersionId: '', pinned: false });
    }
    delete chapter.finalVersionId;
    bump(book);
    return result({ status: 'applied', bookId: book.id, chapterId: chapter.id, finalVersionId: '', pinned: false });
  }

  // R307: explicit deletions are idempotent. A missing target is either a retry
  // of an operation that already landed or data deleted elsewhere; neither may
  // trigger the "rescue the writer's text" branch used for edits.
  if (type === 'deleteVersion') {
    const bookId = str(op.bookId);
    const chapterId = str(op.chapterId);
    const versionId = str(op.versionId);
    if (!validId(bookId) || !validId(chapterId) || !validId(versionId)) {
      return failed('bad-id', '要删除的完稿标识不合法。');
    }
    const book = findBook(working, bookId);
    if (!book) return failed('book-missing', '这本书已经不在电脑上了。');
    const chapter = book.chapters.find((row) => str(row.id) === chapterId);
    if (!chapter) return failed('chapter-missing', '这一章已经不在电脑上了。');
    const versions = Array.isArray(working.versions) ? working.versions : (working.versions = []);
    const tombstones = Array.isArray(working.deletedVersionIds)
      ? working.deletedVersionIds
      : (working.deletedVersionIds = []);
    const index = versions.findIndex((row) => row && str(row.id) === versionId);
    if (index < 0) {
      if (tombstones.includes(versionId)) {
        return unchanged({
          bookId: book.id,
          chapterId: chapter.id,
          versionId,
          deleted: true,
          finalVersionId: str(chapter.finalVersionId),
        });
      }
      return failed('version-missing', '这一稿已经不在电脑上了。');
    }
    const version = versions[index];
    if (version.kind !== 'final' || str(version.chapterId) !== chapter.id) {
      return failed('bad-id', '这一稿不属于这一章，不能通过这里删除。');
    }
    versions.splice(index, 1);
    if (!tombstones.includes(versionId)) tombstones.push(versionId);
    if (str(chapter.finalVersionId) === versionId) delete chapter.finalVersionId;
    bump(book);
    return result({
      status: 'applied',
      bookId: book.id,
      chapterId: chapter.id,
      versionId,
      deleted: true,
      finalVersionId: str(chapter.finalVersionId),
    });
  }

  if (type === 'deleteChapter') {
    const bookId = str(op.bookId);
    const chapterId = str(op.chapterId);
    if (!validId(bookId) || !validId(chapterId)) return failed('bad-id', '要删除的章节标识不合法。');
    const book = findBook(working, bookId);
    if (!book) return failed('book-missing', '这本书已经不在电脑上了。');
    const index = book.chapters.findIndex((row) => str(row.id) === chapterId);
    if (index < 0) return failed('chapter-missing', '这一章已经不在电脑上了。');
    book.chapters.splice(index, 1);
    // Chapters and their finals are removed together. There is no per-version
    // tombstone here: lansync prunes finals for dead chapters, and restoring a
    // chapter from desktop trash re-pushes its finals as a unit.
    if (Array.isArray(working.versions)) {
      working.versions = working.versions.filter((row) => !row || str(row.chapterId) !== chapterId);
    }
    bump(book);
    return result({ status: 'applied', bookId: book.id, chapterId, deleted: true });
  }

  if (type === 'deleteBook') {
    const bookId = str(op.bookId);
    if (!validId(bookId)) return failed('bad-id', '要删除的书标识不合法。');
    const book = working.books.find((row) => str(row.id) === bookId);
    if (!book) return failed('book-missing', '这本书已经不在电脑上了。');
    if (book.deleted) return unchanged({ bookId, deleted: true });
    const chapterIds = new Set(book.chapters.map((row) => str(row.id)));
    book.chapters = [];
    book.deleted = true;
    if (Array.isArray(working.versions)) {
      working.versions = working.versions.filter((row) => !row || !chapterIds.has(str(row.chapterId)));
    }
    bump(book);
    return result({ status: 'applied', bookId, deleted: true });
  }

  // R317: restore a complete mobile backup chosen by the writer. The imported
  // envelope is validated by the same normalizer as every other library input
  // so it cannot inject arbitrary fields into the desktop mirror. Replacing the
  // whole library (rather than replaying stale individual operations) also
  // restores deleted books, titles, chapter order and finals exactly.
  if (type === 'restoreBackup') {
    if (!isObject(op.library) || !Array.isArray(op.library.books) || op.library.books.length > 20000) {
      return failed('bad-backup', '备份数据不完整，无法恢复到电脑');
    }
    let restored;
    try {
      restored = lansync.normalizeLibrary(op.library);
      sortLibrary(restored);
    } catch {
      return failed('bad-backup', '备份数据无法解析');
    }
    const beforeRestore = revOf(working);
    working.version = 1;
    working.books = restored.books;
    working.versions = Array.isArray(restored.versions) ? restored.versions : [];
    if (Array.isArray(restored.deletedVersionIds)) working.deletedVersionIds = restored.deletedVersionIds;
    else delete working.deletedVersionIds;
    if (revOf(working) === beforeRestore) return unchanged({ restored: true });
    return result({ status: 'applied' });
  }

  return failed('bad-op', `不认识的同步操作：${type || '（空）'}`);
}

// ---------------------------------------------------------------------------
// safety copies of the mirror
// ---------------------------------------------------------------------------

function backupDir() {
  return path.join(dataRoot(), 'mobile-backups');
}

async function atomicWrite(target, text) {
  const temp = `${target}.${process.pid.toString(36)}.${crypto.randomBytes(4).toString('hex')}.tmp`;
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

async function encodedMirror(library) {
  const json = `${JSON.stringify(lansync.normalizeLibrary(library), null, 2)}\n`;
  let key = null;
  try {
    key = await deriveMirrorKey();
  } catch {
    key = null;
  }
  if (Buffer.isBuffer(key)) {
    return { text: encryptMirrorText(json, key), ext: 'nwenc' };
  }
  return { text: json, ext: 'json' };
}

async function pruneBackups() {
  try {
    const names = (await fsp.readdir(backupDir())).filter((name) => /^mobile-\d{8}-\d{6}-[a-f0-9]+\.(json|nwenc)$/.test(name));
    if (names.length <= BACKUP_KEEP) return;
    const rows = [];
    for (const name of names) {
      try {
        const info = await fsp.stat(path.join(backupDir(), name));
        rows.push({ name, mtime: info.mtimeMs });
      } catch {
        /* raced with another prune */
      }
    }
    rows.sort((a, b) => a.mtime - b.mtime);
    for (const row of rows.slice(0, Math.max(0, rows.length - BACKUP_KEEP))) {
      try {
        await fsp.rm(path.join(backupDir(), row.name), { force: true });
      } catch {
        /* ignore */
      }
    }
  } catch {
    /* pruning is housekeeping only */
  }
}

async function writeBackup(library, forceVersioned) {
  try {
    const { text, ext } = await encodedMirror(library);
    await atomicWrite(path.join(backupDir(), `mobile-safety-latest.${ext}`), text);
    const now = Date.now();
    if (forceVersioned || now - lastVersionedAt > VERSIONED_BACKUP_INTERVAL_MS) {
      const stamp = new Date(now);
      const pad = (value) => String(value).padStart(2, '0');
      const name = `mobile-${stamp.getFullYear()}${pad(stamp.getMonth() + 1)}${pad(stamp.getDate())}-${pad(stamp.getHours())}${pad(stamp.getMinutes())}${pad(stamp.getSeconds())}-${crypto.randomBytes(2).toString('hex')}.${ext}`;
      await atomicWrite(path.join(backupDir(), name), text);
      lastVersionedAt = now;
      await pruneBackups();
    }
  } catch (error) {
    // A failed safety copy must not make saving impossible; the mirror write
    // itself is atomic and the next request will try the backup again.
    console.error('[novel-writer] mobile safety backup failed:', error && error.message);
  }
}

// ---------------------------------------------------------------------------
// sync endpoint
// ---------------------------------------------------------------------------

export async function handleMobileSync(payload, deviceId) {
  const request = isObject(payload) ? payload : {};
  const lastRev = str(request.lastRev);
  const rawOps = Array.isArray(request.ops) ? request.ops : [];
  const batch = rawOps.slice(0, MAX_OPS_PER_REQUEST);
  const hasMore = rawOps.length > MAX_OPS_PER_REQUEST;

  const outcome = await lansync.mutateLibrary(async (working) => {
    const original = JSON.parse(JSON.stringify(working));
    const ctx = { conflict: false };
    const results = [];
    let changed = false;
    for (const raw of batch) {
      try {
        const step = applyOne(working, raw, ctx);
        results.push(step.result);
        if (step.changed) changed = true;
      } catch (error) {
        results.push(errorResult(isObject(raw) ? str(raw.opId) : '', 'apply-failed', (error && error.message) || '处理操作时出错'));
      }
    }
    if (!changed) return { write: false, changed: false, results };
    sortLibrary(working);
    await writeBackup(original, ctx.conflict);
    return { write: true, changed: true, results };
  });

  const library = outcome.library;
  const rev = revOf(library);
  const unchanged = outcome.changed !== true && lastRev !== '' && lastRev === rev;
  return {
    ok: true,
    protocol: 'nw-lan/1',
    rev,
    serverTime: Date.now(),
    results: Array.isArray(outcome.results) ? outcome.results : [],
    hasMore,
    changed: outcome.changed === true,
    unchanged,
    ...(unchanged ? {} : { library }),
  };
}

// ---------------------------------------------------------------------------
// static assets for the mobile web edition (served on the LAN listener)
// ---------------------------------------------------------------------------

const MOBILE_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'mobile');
const ASSETS = {
  '/m': { file: 'index.html', type: 'text/html; charset=utf-8', html: true },
  '/m/index.html': { file: 'index.html', type: 'text/html; charset=utf-8', html: true },
  '/m/app.js': { file: 'app.js', type: 'application/javascript; charset=utf-8', html: false },
  '/m/boot-theme.js': { file: 'boot-theme.js', type: 'application/javascript; charset=utf-8', html: false },
  '/m/style.css': { file: 'style.css', type: 'text/css; charset=utf-8', html: false },
  '/m/fonts.css': { file: 'fonts.css', type: 'text/css; charset=utf-8', html: false },
  '/m/fonts/nw-fangsong.woff2': { file: 'fonts/nw-fangsong.woff2', type: 'font/woff2', html: false },
  '/m/fonts/nw-kai.woff2': { file: 'fonts/nw-kai.woff2', type: 'font/woff2', html: false },
  '/m/fonts/nw-shusong.woff2': { file: 'fonts/nw-shusong.woff2', type: 'font/woff2', html: false },
  '/m/offline-loader.js': { file: 'offline-loader.js', type: 'application/javascript; charset=utf-8', html: false },
  '/m/manifest.webmanifest': { file: 'manifest.webmanifest', type: 'application/manifest+json; charset=utf-8', html: false },
  '/m/icon.svg': { file: 'icon.svg', type: 'image/svg+xml; charset=utf-8', html: false },
};

function readAssetText(name) {
  try {
    return fs.readFileSync(path.join(MOBILE_DIR, name), 'utf8');
  } catch {
    return '';
  }
}

function assetVersion() {
  return hashText(`${readAssetText('app.js')}\n${readAssetText('boot-theme.js')}\n${readAssetText('style.css')}\n${readAssetText('fonts.css')}\n${readAssetText('offline-loader.js')}\n${readAssetText('index.html')}`).slice(0, 12);
}

/**
 * GET/HEAD any of the fixed mobile files. Returns `{status, headers, body}` or
 * null for "no such asset". Uses synchronous cached-size reads (files are
 * small) so replacing a file on disk shows up on the very next reload without
 * restarting the plugin — the whole point of the web edition.
 */
export function getMobileAsset(pathname, ifNoneMatch, method) {
  const clean = str(pathname).replace(/\/+$/, '') || '/m';
  const meta = ASSETS[clean];
  if (!meta) return null;
  let raw;
  try {
    raw = fs.readFileSync(path.join(MOBILE_DIR, meta.file));
  } catch {
    return { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' }, body: Buffer.from('mobile asset missing\n') };
  }
  if (meta.html) raw = Buffer.from(raw.toString('utf8').replace(/__ASSET_VERSION__/g, assetVersion()), 'utf8');
  const body = raw;
  const etag = `"${crypto.createHash('sha1').update(body).digest('hex')}"`;
  const headers = {
    'content-type': meta.type,
    'content-length': String(body.length),
    'cache-control': 'no-cache',
    etag,
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
    'permissions-policy': 'camera=(), microphone=(), geolocation=()',
    // R277: the offline edition is opened as file:// and fetches assets/API from
    // the LAN listener as a cross-origin (Origin: null) client. Chromium's
    // private-network preflight also asks for the explicit opt-in below.
    'access-control-allow-origin': '*',
    'access-control-allow-private-network': 'true',
  };
  if (meta.html) {
    headers['content-security-policy'] = "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
  }
  if (ifNoneMatch && str(ifNoneMatch) === etag) {
    return { status: 304, headers: { etag, 'cache-control': 'no-cache', 'access-control-allow-origin': '*', 'access-control-allow-private-network': 'true' }, body: null };
  }
  if (method === 'HEAD') return { status: 200, headers, body: null };
  return { status: 200, headers, body };
}

export const _internal = { applyOne, sortLibrary };
