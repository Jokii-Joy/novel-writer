#!/usr/bin/env node
// R220: the 灵感便签 feature is gone.
//
// It arrived in R10 as a floating card beside the paper, was rewritten twice
// (R11 as a full sheet, R13/R14 as a per-chapter card), rode along in the trash
// payload, the backup dump and the folder snapshot, and owned a 212px lane in
// the editor. The user asked for it to be removed, so "removed" has to stay
// true: a single leftover — the dock row, the lane constant, `notes` in the
// mirror payload — would bring a dead feature back to life, or worse, keep
// writing rows nothing can read any more.
//
// What deliberately stays: the `notes` object store in the IndexedDB upgrade
// path. Dropping it would need a version bump and would break the upgrade of a
// database written by an older build; nothing reads or writes it, and a restore
// still clears it through `STORES`.
//
// Static, so it runs on every build.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const src = join(root, 'client', 'src');

const app = readFileSync(join(src, '90-app.js'), 'utf8');
const editor = readFileSync(join(src, '60-editor.js'), 'utf8');
const db = readFileSync(join(src, '10-db.js'), 'utf8');
const dialogs = readFileSync(join(src, '95-dialogs.js'), 'utf8');
const library = readFileSync(join(root, 'lib', 'library.js'), 'utf8');
const routes = readFileSync(join(root, 'lib', 'routes.js'), 'utf8');

const problems = [];
let checks = 0;
const ok = (cond, message) => { checks += 1; if (!cond) problems.push(message); };
const countOf = (hay, needle) => hay.split(needle).length - 1;

// --- the surface -------------------------------------------------------------
ok(!/nw-notes/.test(app), '90-app.js still styles or renders .nw-notes');
ok(!/nw-notes/.test(editor), '60-editor.js still knows about the notes lane');
ok(!/notesOpen|setNotesOpen/.test(app), '90-app.js still holds the notes open flag');
ok(!/noteText|setNoteText/.test(app), '90-app.js still holds the note draft');
ok(!/function Notes\(/.test(app), 'the Notes component is still mounted');
ok(!/灵感/.test(app), '90-app.js still mentions 灵感');
ok(!/灵感/.test(editor), '60-editor.js still mentions 灵感');
ok(!/p\.onNotes|barItem\('pencil', NW\.t\('灵感'\)/.test(app), 'the dock still has the 灵感 row');
ok(!/LS_NOTES_OPEN|nw\.notesOpen/.test(app), 'the notes-open preference is still persisted');

// --- the lane ----------------------------------------------------------------
ok(!/NOTES_CLEAR_PX/.test(editor), 'the 212px notes lane constant survived');
ok(!/data-notes-lane/.test(app) && !/data-notes-lane/.test(editor), 'the notes-lane attribute survived');
ok(/const clearPx = DOCK_CLEAR_PX;/.test(editor), 'the reserved lane no longer comes from the dock rule');

// --- the data path -----------------------------------------------------------
ok(!/listNotes|saveChapterNote|createNote|updateNote|deleteNote/.test(db),
  '10-db.js still exposes the notes API');
ok(!/readAll\('notes'\)/.test(db), 'something still reads the notes store');
ok(!/store: 'notes'/.test(db), 'something still writes the notes store');
ok(/createObjectStore\('notes'/.test(db), 'the legacy notes store was deleted from the upgrade path');
ok(countOf(db, "for (const key of ['lore', 'revisions'])") === 1, 'the trash payload no longer lists lore/revisions');
ok(!/notes: notes \|\| \[\]/.test(db), 'dump() still carries notes');
ok(!/notes: snapshot\.notes \|\| \[\]/.test(app), 'the folder mirror still carries notes');
ok(!/notePart|noteSig|metaRef\.note/.test(app), 'the autosave signature still counts notes');
ok(!/extra\.notes|snapshot\.notes/.test(library), 'lib/library.js still writes notes into the snapshot');
ok(!/payload\.notes|written\.notes/.test(routes), 'the host route still passes notes through');
ok(!/条灵感/.test(dialogs), 'the restore summary still counts 灵感');

// --- what the dock still offers ---------------------------------------------
ok(/barItem\('list', NW\.t\('目录'\)/.test(app), 'the dock lost 目录 while removing 灵感');
ok(/barItem\('sparkle', NW\.t\('建议'\)/.test(app), 'the dock lost 建议 while removing 灵感');
ok(/barItem\('book', NW\.t\('读一遍'\)/.test(app), 'the dock lost 读一遍 while removing 灵感');

// --- report ------------------------------------------------------------------
for (const message of problems) console.log('  FAIL ' + message);
if (problems.length) {
  console.log(`verify-no-notes: ${problems.length} failed`);
  process.exit(1);
}
console.log(`verify-no-notes: ${checks} passed, 0 failed`);
