#!/usr/bin/env node
// R221: the 摸鱼 strip lost its scrollbar and its ×.
//
// The strip is deliberately minimal — a Word-looking page you can type on while
// pretending to work. Three surfaces render it (Electron window, PowerShell/WPF
// fallback, Document PiP) and each one grew its own close button and its own
// scrollbar. The writer asked for both to go: a bar down the right edge and a
// cross in the corner are exactly the two things a real Word window has less of
// when you are reading over someone's shoulder, and the strip can be dismissed
// with Esc, with the dock row, or with the window itself.
//
// Losing them must not cost anything else, so this also pins what still has to
// work: Esc closes each surface, the PowerShell timer keeps saving every 700ms,
// and closing still writes the draft. Scrolling must stay possible where the bar
// used to be (Hidden, not Disabled, in WPF) — removing the bar is not removing
// the ability to scroll a long chapter.
//
// Static, so it runs on every build.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const ps1 = readFileSync(join(root, 'lib', 'moyu.ps1'), 'utf8');
const html = readFileSync(join(root, 'lib', 'moyu.html'), 'utf8');
const app = readFileSync(join(root, 'client', 'src', '90-app.js'), 'utf8');

const problems = [];
let checks = 0;
const ok = (cond, message) => { checks += 1; if (!cond) problems.push(message); };

// --- 1. the PowerShell strip (what the packaged desktop app runs) -------------
ok(!/CloseButton/.test(ps1), 'moyu.ps1 still declares the × button');
ok(!/\u00d7/.test(ps1), 'moyu.ps1 still carries a × glyph');
ok(!/<Window\.Resources>/.test(ps1), 'moyu.ps1 still defines a ScrollBar style to paint a bar');
ok(/VerticalScrollBarVisibility="Hidden"/.test(ps1), 'the strip lost its bar by disabling scrolling instead of hiding it');
ok(!/VerticalScrollBarVisibility="Auto"/.test(ps1), 'moyu.ps1 can still show a scrollbar');
ok(/Padding="20,14,20,10"/.test(ps1), 'the right padding still reserves room for the × it no longer has');
ok(/Add_PreviewKeyDown/.test(ps1) && /Key\]::Escape/.test(ps1) && /\$win\.Close\(\)/.test(ps1),
  'Esc no longer closes the strip');
ok(/\$win\.Add_Closing\(\{\s*(?:\$track\.Stop\(\)\s*)?& \$save/.test(ps1), 'closing no longer writes the draft');
// R222: the strip is mirrored live, so its flush timer must stay short — a
// 700ms+ interval put the manuscript a clause behind the writer's typing.
const flushMs = Number((ps1.match(/FromMilliseconds\((\d+)\)/) || [])[1] || 0);
ok(flushMs > 0 && flushMs <= 400, 'the strip flush timer is missing or too slow for the live mirror');

// --- 2. the Electron window ---------------------------------------------------
ok(!/id="close"/.test(html), 'moyu.html still renders the × button');
ok(!/getElementById\('close'\)/.test(html), 'moyu.html still wires the × handler');
ok(/#editor \{ scrollbar-width: none; \}/.test(html), 'the Electron strip can show a scrollbar again');
ok(!/width:\s*0 30px/.test(html), 'the Electron strip still pads for the × it no longer has');
ok(/event\.key === 'Escape'/.test(html) && /hide\(\)/.test(html), 'Esc no longer closes the Electron strip');

// --- 3. the Document PiP strip ------------------------------------------------
const pipAt = app.indexOf('const openMoyuPip = useCallback(');
ok(pipAt > 0, 'the PiP fallback is gone');
const pip = pipAt > 0 ? app.slice(pipAt, app.indexOf('[applyMoyuDraft],', pipAt)) : '';
ok(pip.length > 200, 'the PiP fallback block could not be read');
ok(!/createElement\('button'\)/.test(pip), 'the PiP strip still builds a × button');
ok(!/\u00d7/.test(pip), 'the PiP strip still carries a × glyph');
ok(/scrollbar-width:none/.test(pip), 'the PiP strip can show a scrollbar again');
ok(/if \(event\.key === 'Escape'\) win\.close\(\)/.test(pip), 'Esc no longer closes the PiP strip');
ok(/doc\.body\.append\(style, area\)/.test(pip), 'the PiP strip appends something besides the textarea');
ok(/applyMoyuDraft\(\{ chapterId, text: next \}, \{ live \}\)/.test(pip), 'the strip no longer routes its flush through applyMoyuDraft');
// R222: the strip mirrors live. Both halves are required — the input listener
// is the live mirror, pagehide is the final write that survives a close, and a
// build that has only one of them either loses the last keystrokes or goes back
// to "ESC 才同步".
ok(/addEventListener\('input'/.test(pip), 'the PiP strip no longer mirrors the draft while typing');
ok(/addEventListener\('pagehide'/.test(pip) && /flushDraft\(false\)/.test(pip), 'closing the PiP strip no longer writes the draft back');

// --- report -------------------------------------------------------------------
for (const message of problems) console.log('  FAIL ' + message);
if (problems.length) {
  console.log(`verify-moyu-strip: ${problems.length} failed of ${checks}`);
  process.exit(1);
}
console.log(`verify-moyu-strip: ${checks} passed, 0 failed`);
