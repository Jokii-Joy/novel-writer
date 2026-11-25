// R224: 跟随系统 + 浅色时的主题轮换，每半小时一次 —— 按墙上时钟的 :00 / :30，
// 不是「从面板打开那一刻起算的 30 分钟」。
//
// 旧实现是 `setInterval(…, 30 * 60 * 1000)`。它读起来完全正确，坏在计时起点：
// 桌面版每次重启都从零开始数，而用户一天里重启好几次，于是那个点几乎永远撞不上，
// 现象就是「设了轮换，可它从来没换过」。所以这里钉的不是「有个 30 分钟的定时器」，
// 而是「排到下一个整/半点」与「错过后回到前台补一次」。
//
// 用法：node scripts/verify-theme-rotate.mjs [client/client.js]
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const bundlePath = process.argv[2] || join(root, 'client', 'client.js');
const app = readFileSync(join(root, 'client', 'src', '90-app.js'), 'utf8');
const bundle = readFileSync(bundlePath, 'utf8');

const problems = [];
let checks = 0;
const ok = (cond, message) => {
  checks += 1;
  if (!cond) problems.push(message);
};

const start = app.indexOf('const THEME_ROTATE_MS');
ok(start > 0, '90-app.js: the half-hour rotation constant is gone');
const block = start > 0 ? app.slice(start, app.indexOf('const themeSettings = useMemo', start)) : '';

// --- 1. the cadence is wall-clock aligned ------------------------------------
ok(/const THEME_ROTATE_MS = 30 \* 60 \* 1000;/.test(block), 'the rotation is no longer every half hour');
ok(/dueAt = \(Math\.floor\(now \/ THEME_ROTATE_MS\) \+ 1\) \* THEME_ROTATE_MS;/.test(block),
  'the rotation no longer snaps to the next :00 / :30 boundary');
ok(/window\.setTimeout\(/.test(block) && !/window\.setInterval\(/.test(block),
  'a bare setInterval is back: the countdown restarts on every panel reload, so the writer never sees it fire');
ok(/Math\.max\(1000, dueAt - now\)/.test(block), 'the first tick is no longer clamped to a second');

// --- 2. a boundary missed while hidden is caught up --------------------------
ok(/document\.addEventListener\('visibilitychange', catchUp\)/.test(block),
  'returning to the window no longer catches up a missed boundary');
ok(/window\.addEventListener\('focus', catchUp\)/.test(block),
  'regaining focus no longer catches up a missed boundary');
ok(/Date\.now\(\) >= dueAt/.test(block), 'the catch-up no longer checks whether the boundary actually passed');
ok(/document\.visibilityState === 'visible'/.test(block), 'the catch-up fires while the window is hidden');
ok(/window\.clearTimeout\(timer\)/.test(block), 'the pending tick is no longer cleared on teardown');

// --- 3. what it rotates through, and how the theme is resolved --------------
ok(/const pool = \['claude', 'eye', 'newspaper', 'magazine'\];/.test(block),
  'the light-theme pool changed shape');
ok(/if \(!pool\.includes\(current\)\) \{[\s\S]{0,120}applySettings\(\{ themeLight: pickOne\(''\) \}\);/.test(block),
  'a missing themeLight no longer seeds a value (the writer would sit on claude for ever)');
ok(/settings\[systemDark \? 'themeDark' : 'themeLight'\]/.test(app),
  'the resolved theme no longer reads themeLight / themeDark');
ok(/if \(!autoTheme \|\| systemDark\) return undefined;/.test(block),
  'rotation must stay off when the system is dark or auto-follow is off');

// --- 4. the built bundle carries it -----------------------------------------
ok(/THEME_ROTATE_MS = 30 \* 60 \* 1000/.test(bundle),
  'client.js: the built bundle predates the wall-clock rotation — rebuild before shipping');

if (problems.length) {
  console.error(`verify-theme-rotate: ${problems.length} problem(s), ${checks} checks`);
  for (const p of problems) console.error(`  ! ${p}`);
  process.exit(1);
}
console.log(`verify-theme-rotate: ${checks} passed, 0 failed`);
