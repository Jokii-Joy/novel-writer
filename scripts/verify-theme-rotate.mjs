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

const start = app.indexOf('const THEME_WATCH_MS');
ok(start > 0, '90-app.js: the theme watcher constant is gone');
const block = start > 0 ? app.slice(start, app.indexOf('const themeSettings = useMemo', start)) : '';

// --- 1. the cadence is local wall-clock :00 / :30 ----------------------------
ok(/const THEME_WATCH_MS = 15 \* 1000;/.test(block), 'the theme watcher is no longer a short local-clock poll');
ok(/window\.setInterval\(tick, THEME_WATCH_MS\)/.test(block) && !/window\.setTimeout\(/.test(block),
  'the rotation still waits on a long setTimeout, which is throttled while the window is hidden');
ok(/const slotOf = \(at\) => \{[\s\S]{0,220}?d\.getHours\(\)[\s\S]{0,80}?d\.getMinutes\(\) < 30/.test(block),
  'the half-hour slot is not read from the local wall clock (getHours/getMinutes)');
ok(/\(d\.getMinutes\(\) < 30 \? ':00' : ':30'\)/.test(block),
  'the slot does not snap to :00 / :30');

// --- 2. a boundary missed while hidden is caught up --------------------------
ok(/document\.addEventListener\('visibilitychange', wake\)/.test(block),
  'returning to the window no longer catches up a missed boundary');
ok(/window\.addEventListener\('focus', wake\)/.test(block),
  'regaining focus no longer catches up a missed boundary');
ok(/document\.visibilityState === 'visible'/.test(block), 'the catch-up fires while the window is hidden');
ok(/window\.clearInterval\(timer\)/.test(block), 'the watcher is no longer cleared on teardown');

// --- 3. what it rotates through, and how the theme is resolved --------------
ok(/const pool = \['claude', 'eye', 'newspaper', 'magazine'\];/.test(block),
  'the light-theme pool changed shape');
ok(/if \(!pool\.includes\(currentLight\)\) \{[\s\S]{0,400}?rotate\(true\);/.test(block),
  'a missing themeLight no longer seeds a pool colour (the writer would sit on claude for ever)');
ok(/else if \(!lastRotatedAt\) \{[\s\S]{0,500}?themeRotatedAt: lastRotatedAt/.test(block),
  'a lost clock record repaints a different theme on every launch instead of adopting "now"');
ok(/else if \(lastSlot !== slotOf\(Date\.now\(\)\)\) \{[\s\S]{0,400}?rotate\(\);/.test(block),
  'opening after a :00/:30 boundary no longer catches up once');
ok(!/rotate\(\);\s*\n\s*return undefined;/.test(block),
  'the seed/catch-up path returns before installing the watcher');

// --- 3b. R225: a restart after the boundary must rotate immediately ----------
// R224 只盯墙上的钟，于是 16:31 重启就要等到 17:00 —— 而人几乎总在边界之后才打开
// 面板，撞见的永远是「刚错过」，看起来就是「设了轮换，可它从来不变」。
ok(/window\.localStorage\.getItem\('nw\.themeRotatedAt'\)/.test(block),
  'the last rotation time is no longer remembered, so a restart after the boundary waits for the next one');
ok(/window\.localStorage\.setItem\('nw\.themeRotatedAt', String\(at\)\)/.test(block),
  'rotating no longer records when it happened');
ok(/let lastSlot = lastRotatedAt \? slotOf\(lastRotatedAt\) : '';/.test(block),
  'the slot of the last rotation is not restored, so a reload inside the same slot rotates again');
ok(/Math\.max\(themeRotatedAt, readLocalRotatedAt\(\)\)/.test(block),
  'the persisted settings timestamp is not merged with the local fallback');
ok(/applySettings\(\{ themeLight: next, themeRotatedAt: now \}\)/.test(block),
  'the rotation timestamp is not written into settings, so a new WebView origin forgets it');
ok(/if \(!force && slot === lastSlot\) return false;/.test(block),
  'visibilitychange + focus can rotate twice for the same :00/:30 slot');
// The slow-transition attribute marker now sits between the write and the
// change (R239 wiring), so allow for it — the order is what matters.
ok(/lastRotatedAt = now;[\s\S]{0,200}rememberRotated\(now\);/.test(block) &&
   /rememberRotated\(now\);[\s\S]{0,700}applySettings\(/.test(block),
  'the timestamp must be written before the theme changes, or a failed write rotates on every render');
ok(/const tick = \(\) => \{\s*if \(slotOf\(Date\.now\(\)\) !== lastSlot\) rotate\(\);/.test(block),
  'the watcher does not compare the current local slot before rotating');
ok(/settings\[systemDark \? 'themeDark' : 'themeLight'\]/.test(app),
  'the resolved theme no longer reads themeLight / themeDark');
ok(/if \(!autoTheme \|\| systemDark\) return undefined;/.test(block),
  'rotation must stay off when the system is dark or auto-follow is off');

// --- 3c. R269: automatic changes dissolve instead of hard-switching ----------
// 自动换主题（系统深浅变化 / 半小时轮换）要有一段渐变：支持 View Transitions 的
// 浏览器做 0.9s 交叉淡入，旧引擎退回整页 CSS 慢过渡；手动点主题不受影响。
const motion = readFileSync(join(root, 'client', 'src', '96-motion.js'), 'utf8');
const fadeSrc = app.slice(app.indexOf('const runThemeFade'), app.indexOf('const runThemeFade') + 3200);
ok(/runThemeFade\(\(\) => applySettings\(\{ themeLight: next, themeRotatedAt: now \}\)\)/.test(block),
  'R269: the half-hour rotation no longer goes through runThemeFade');
ok(/if \(themeAutoRef\.current && themeFadeRef\.current\) themeFadeRef\.current\(\(\) => setSystemDark\(next\)\);/.test(app),
  'R269: a system light/dark change in auto mode still snaps instead of fading');
ok(/const runThemeFade = useCallback\(/.test(app) && /doc\.startViewTransition\(\(\) => \{/.test(app) &&
   /window\.setTimeout\(resolve, 320\)/.test(fadeSrc),
  'R269: runThemeFade lost the View Transitions call or the settle wait before the new snapshot');
ok(/prefers-reduced-motion: reduce/.test(fadeSrc) && /typeof doc\.startViewTransition !== 'function'/.test(fadeSrc),
  'R269: runThemeFade no longer honours reduced motion / the CSS fallback');
ok(/::view-transition-old\(root\)/.test(motion) && /::view-transition-new\(root\)/.test(motion) &&
   /animation-duration:\.9s/.test(motion) && /html\[data-nw-theme-vt="1"\]/.test(motion),
  'R269: 96-motion.js lost the 0.9s cross-fade timing');
ok(/\.nw-root\[data-theme-slow="1"\] \*/.test(motion),
  'R269: the no-View-Transitions fallback only slows the root element again');

// --- 4. concurrent settings writes keep each other's keys ------------------
ok(/Object\.keys\(asked\)\.forEach/.test(app) &&
   /hasOwnProperty\.call\(saved, key\)/.test(app),
  'applySettings replaces the whole settings snapshot, so a slower write can rewind a theme rotation');

// --- 5. the built bundle carries it -----------------------------------------
ok(/THEME_WATCH_MS = 15 \* 1000/.test(bundle) && /nw\.themeRotatedAt/.test(bundle) &&
   /themeRotatedAt: now/.test(bundle) && /getMinutes\(\) < 30/.test(bundle),
  'client.js: the built bundle predates the local-clock watcher — rebuild before shipping');
ok(/data-nw-theme-vt/.test(bundle) && /::view-transition-old\(root\)/.test(bundle) &&
   /prefers-reduced-motion: reduce/.test(bundle),
  'client.js: the built bundle predates the R269 theme cross-fade — rebuild before shipping');

if (problems.length) {
  console.error(`verify-theme-rotate: ${problems.length} problem(s), ${checks} checks`);
  for (const p of problems) console.error(`  ! ${p}`);
  process.exit(1);
}
console.log(`verify-theme-rotate: ${checks} passed, 0 failed`);
