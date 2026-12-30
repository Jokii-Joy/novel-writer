#!/usr/bin/env node
/**
 * 主题/外壳审计（R238 之后）：不启动浏览器、不依赖任何包，只做源码断言和
 * 纯函数计算。覆盖三块最近被改过、但审计没跟上的表面：
 *   97-theme / 98-shell-theme  主按钮、选中态、撤销 toast、占位符的五主题对比度
 *   07-locale                  {n} 插值里的 `$` 字面量、坏时间戳
 *   42-icons                  aria/尺寸契约、调用名是否都存在
 * 另带少量 00-boot / 99-end / 90-app 的接线断言。行号随时会漂，全部按选择器和
 * 片段匹配，不按行号。
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import vm from 'node:vm';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const SRC = resolve(ROOT, 'client/src');
const read = (name) => readFileSync(resolve(SRC, name), 'utf8');
const pkg = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8'));

let passed = 0;
const failures = [];
function check(name, ok, detail) {
  if (ok) passed += 1;
  else failures.push(detail ? name + ' — ' + detail : name);
}

// ---------------------------------------------------------------- 颜色工具 --
function parseHex(hex) {
  let s = String(hex).trim().replace('#', '');
  if (s.length === 3) s = s.split('').map((c) => c + c).join('');
  if (!/^[0-9a-fA-F]{6}$/.test(s)) return null;
  return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16));
}
function mix(fg, bg, weight) {
  const F = parseHex(fg);
  const B = parseHex(bg);
  if (!F || !B) return null;
  return '#' + F.map((v, i) => Math.round(v * weight + B[i] * (1 - weight)).toString(16).padStart(2, '0')).join('');
}
function luminance(hex) {
  const rgb = parseHex(hex);
  if (!rgb) return null;
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a, b) {
  const la = luminance(a);
  const lb = luminance(b);
  if (la === null || lb === null) return null;
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
function ruleBlock(css, selector) {
  const at = css.indexOf(selector);
  if (at < 0) return '';
  const end = css.indexOf('}', at);
  return end < 0 ? css.slice(at) : css.slice(at, end);
}

// ------------------------------------------------------------------- 97 --
const theme = read('97-theme.js');
const primary = ruleBlock(theme, '.nw-btn[data-kind="primary"]{');
check('97 主按钮用 --nw-on-brand 作文字色', /color:var\(--nw-on-brand/.test(primary), primary.slice(0, 120));
check('97 主按钮不再拿纸色当文字', primary.includes('color:var(--nw-bg)') === false);
const primaryHover = ruleBlock(theme, '.nw-btn[data-kind="primary"]:hover');
check('97 主按钮 hover 文字仍用 --nw-on-brand', /color:var\(--nw-on-brand/.test(primaryHover));
check('97 主按钮 hover 用正文色压暗品牌底', /color-mix\(in srgb, var\(--nw-fg\) 8%, var\(--nw-brand\)\)/.test(primaryHover));
const primaryActive = ruleBlock(theme, '.nw-btn[data-kind="primary"]:active');
check('97 主按钮 active 文字仍用 --nw-on-brand', /color:var\(--nw-on-brand/.test(primaryActive));
check('97 主按钮 active 背景是 4% 正文色', /var\(--nw-fg\) 4%, var\(--nw-brand\)/.test(primaryActive));

const activeBlock = ruleBlock(theme, '.nw-btn[data-active="1"]{');
check('97 选中态文字不再直接用品牌色', /color:var\(--nw-brand\);/.test(activeBlock) === false);
check('97 选中态文字混入 28% 正文色', /var\(--nw-fg\) 28%, var\(--nw-brand\)/.test(activeBlock));
const rowActive = ruleBlock(theme, '.nw-rowitem[data-active="1"]{');
check('97 选中行文字混入 28% 正文色（压过 40-ui 的纯品牌色）', /color:color-mix\(in srgb, var\(--nw-fg\) 28%, var\(--nw-brand\)\)/.test(rowActive));

const toast = ruleBlock(theme, '.nw-toast-act{');
check('97 toast 动作文字混入 28% 正文色', /var\(--nw-fg\) 28%, var\(--nw-brand\)/.test(toast));
const toastHover = ruleBlock(theme, '.nw-toast-act:hover');
check('97 toast hover 文字用 --nw-on-brand（不再用 panel）', /color:var\(--nw-on-brand/.test(toastHover) && !/var\(--nw-panel\)/.test(toastHover));

check('97 占位符规则限定在 .nw-root 内（压过组件层的同层规则）', /\.nw-root \.nw-input::placeholder[\s\S]{0,160}?opacity:1/.test(theme));
check('97 占位符不再乘 0.66', theme.includes('opacity:.66') === false);
check('97 占位符保留 fg-soft 语义色', /\.nw-root \.nw-input::placeholder[\s\S]{0,160}?color:var\(--nw-fg-soft\)/.test(theme));

// 97 也有一份 reduce-motion 全局 kill，注入晚于 96-motion：转圈指示器必须
// 在这里再豁免一次，否则 .nw-lock-spin 会被 .nw-root * 覆盖。
check('97 减动效下仍保留加载转圈', /@media \(prefers-reduced-motion: reduce\)\{[\s\S]*?\.nw-root \.nw-spin,\.nw-lock-spin\{[\s\S]{0,120}?animation-duration:1\.6s !important;animation-iteration-count:infinite !important/.test(theme));

// ------------------------------------------------------- 98 调色板对比度 --
const shell = read('98-shell-theme.js');
const THEMES = ['claude', 'eye', 'night', 'newspaper', 'magazine'];
function themeBlock(name) {
  const tag = '[data-theme="' + name + '"]';
  const at = shell.indexOf(tag);
  if (at < 0) return '';
  const rest = shell.slice(at + tag.length);
  const next = rest.search(/\n\.nw-root\[data-theme="/);
  return next < 0 ? rest : rest.slice(0, next);
}
function token(block, name) {
  const found = block.match(new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ':(#[0-9a-fA-F]{3,6})'));
  return found ? found[1] : null;
}
const rootCss = read('05-css.js');
const defaultOnBrand = (rootCss.match(/--nw-on-brand:(#[0-9a-fA-F]{3,6})/) || [])[1] || null;

check('98 eye 次要文字加深到 #4d6048', /--dsw-alias-label-secondary:#4d6048/.test(themeBlock('eye')));
check('98 eye 旧的次要文字色已不再生效', /--dsw-alias-label-secondary:#55684f/.test(shell) === false);
check('98 night 的 on-brand 是石墨深底（R368）', token(shell, '--nw-on-brand') === '#1f1f1f');
check('98 night 使用石墨灰底与暖杏强调色', themeBlock('night').includes('--dsw-alias-bg-base:#1f1f1f') && themeBlock('night').includes('--dsw-alias-label-primary:#d9d9d9') && themeBlock('night').includes('--dsw-alias-brand-primary:#e3a397'));
check('05 提供默认 on-brand', defaultOnBrand === '#fff');

const palettes = {};
for (const name of THEMES) {
  const block = themeBlock(name);
  const p = {
    bg: token(block, '--dsw-alias-bg-base'),
    fg: token(block, '--dsw-alias-label-primary'),
    brand: token(block, '--dsw-alias-brand-primary'),
    soft: token(block, '--dsw-alias-label-secondary'),
    overlay: token(block, '--dsw-alias-bg-overlay'),
    onBrand: name === 'night' ? token(block, '--nw-on-brand') : defaultOnBrand,
  };
  check('98 ' + name + ' 调色板可解析', Boolean(p.bg && p.fg && p.brand && p.soft && p.overlay && p.onBrand), JSON.stringify(p));
  palettes[name] = p;
}

for (const name of THEMES) {
  const p = palettes[name];
  if (!p || !p.brand) continue;
  const onBrand = contrast(p.onBrand, p.brand);
  check('98 ' + name + ' 主按钮文字 ≥4.5:1', onBrand !== null && onBrand >= 4.5, onBrand && onBrand.toFixed(2));
  const hoverBg = mix(p.fg, p.brand, 0.08);
  check('98 ' + name + ' 主按钮 hover ≥4.5:1', contrast(p.onBrand, hoverBg) >= 4.5, contrast(p.onBrand, hoverBg).toFixed(2));
  const inputOverlay = mix(p.fg, p.bg, 0.04);
  const placeholder = contrast(p.soft, inputOverlay);
  check('98 ' + name + ' 占位符 ≥4.5:1', placeholder >= 4.5, placeholder.toFixed(2));
  const surface1 = mix(p.fg, p.bg, 0.025);
  const activeBg = mix(p.brand, surface1, 0.09);
  const activeInk = mix(p.fg, p.brand, 0.28);
  const activeContrast = contrast(activeInk, activeBg);
  check('98 ' + name + ' 选中态文字 ≥4.5:1', activeContrast >= 4.5, activeContrast.toFixed(2));
  const rowBg = mix(p.brand, mix(p.fg, p.bg, 0.07), 0.07);
  const rowContrast = contrast(activeInk, rowBg);
  check('98 ' + name + ' 选中行文字 ≥4.5:1', rowContrast >= 4.5, rowContrast.toFixed(2));
  /* 97 的 toast 底色是 surface-overlay = 正文色 4% 混进底色；98 的
     --dsw-alias-bg-overlay 不是 97 实际画的那层，按混色重算。 */
  const toastBg = mix(p.fg, p.bg, 0.04);
  const toastInk = mix(p.fg, p.brand, 0.28);
  const toastContrast = contrast(toastInk, toastBg);
  check('98 ' + name + ' 撤销 toast ≥4.5:1', toastContrast >= 4.5, toastContrast.toFixed(2));
}

// ------------------------------------------------------------- 07 语言 --
const localeSrc = read('07-locale.js');
function loadNW(source, seed) {
  const NW = Object.assign({ CSS_PARTS: [] }, seed || {});
  const ctx = vm.createContext({ NW, console });
  vm.runInContext(source, ctx, { filename: 'inline.js' });
  return NW;
}
const locale = loadNW(localeSrc);
check('07 缺 key 时回落到 key 本身', locale.t('没有这条') === '没有这条');
check('07 多参数插值', locale.t('{0} 和 {1}', '甲', '乙') === '甲 和 乙');
check('07 参数里的 $& 按字面量输出', locale.t('已替换 {0} 处', '$&') === '已替换 $& 处');
check('07 参数里的 $\' 按字面量输出', locale.t('模型 {0}', "$'x") === "模型 $'x");
check('07 参数里的 $$ 不被折叠', locale.t('{0}', '$$') === '$$');
check('07 没有残留参数时保留 {n} 原文', locale.t('保留 {0}') === '保留 {0}');
check('07 坏时间戳返回空串', locale.fmtDate('not-a-date') === '');
check('07 正常时间戳仍是 HH:MM', /^\d{2}:\d{2}$/.test(locale.fmtDate(new Date())));
check('07 格式化 NaN 不产生 NaN 文案', locale.fmtDate(NaN) === '');
// 宿主 translator 若被写坏返回对象/数组，t() 不能把它透传给 React。
locale.bindLocale({ get: () => ({ register: () => () => {}, bind: () => () => ({ bad: 1 }) }) });
check('07 翻译服务返回对象时回落到 key', locale.t('对象键') === '对象键');

// -------------------------------------------------------------- 42 图标 --
const iconsSrc = read('42-icons.js');
check('42 没有 <symbol>/<defs>/id（不存在重复 id 面）', !/<symbol|<defs|\sid=/.test(iconsSrc));
check('42 没有 <title> 子节点（aria-label 路径）', !/<title/.test(iconsSrc));
const icons = loadNW(iconsSrc, {
  h(tag, props, ...children) {
    return { tag, props: props || {}, children: children.flat(Infinity) };
  },
});
check('42 暴露 icon/iconNames', typeof icons.icon === 'function' && Array.isArray(icons.iconNames));
const book = icons.icon('book', { size: 16 });
check('42 图标是 20×20 的 svg', book.tag === 'svg' && book.props.viewBox === '0 0 20 20');
check('42 图标默认对读屏隐藏', book.props['aria-hidden'] === 'true' && book.props.role === undefined);
check('42 传入 title 时暴露 role=img + aria-label', (() => {
  const labelled = icons.icon('book', { size: 16, title: '阅读' });
  return labelled.props.role === 'img' && labelled.props['aria-label'] === '阅读' && labelled.props['aria-hidden'] === undefined;
})());
check('42 未知图标返回空 svg 而不是抛错', icons.icon('nope', { size: 16 }).children.length === 0);
const whale = icons.icon('whale', { size: 32 });
check('42 鲸鱼是实心 path 且尺寸走阶梯', whale.props.width === 32 && whale.children[0] && whale.children[0].tag === 'path');
check('42 iconNames 无重复', new Set(icons.iconNames).size === icons.iconNames.length);

const callNames = new Set();
for (const file of ['05-css.js', '10-db.js', '30-io.js', '40-ui.js', '42-icons.js', '45-dialogs-css.js', '50-shelf.js', '55-welcome.js', '60-editor.js', '62-read.js', '89-folio.js', '90-app.js', '92-advice.js', '95-dialogs.js', '97-theme.js', '98-shell-theme.js']) {
  const src = read(file);
  for (const m of src.matchAll(/NW\.icon\(\s*'([a-z]+)'/g)) callNames.add(m[1]);
}
const missing = [...callNames].filter((name) => !icons.iconNames.includes(name));
check('42 所有静态 icon 调用名都存在', missing.length === 0, missing.join(','));

// ------------------------------------------------- 00 / 99 / 90 接线 --
const boot = read('00-boot.js');
const end = read('99-end.js');
check('00 模块 id 与 package.json 一致', new RegExp("id:\\s*'" + pkg.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + "'").test(boot));
check('00 版本号与 package.json 一致', boot.includes("version: '" + pkg.version + "'"));
check('00 提供 CSS_PARTS 与 h', /CSS_PARTS:\s*\[\]/.test(boot) && /h,/.test(boot));
check('00 不吞全局 error/unhandledrejection', !/unhandledrejection|addEventListener\(['"]error/.test(boot));
check('99 末端返回 inject + apply', /inject:\s*\[\s*'slots',\s*'layout',\s*'locale'\s*\]/.test(end) && /apply:\s*NW\.apply/.test(end));

const app = read('90-app.js');
check('90 主题轮询仍是 15s（R229）', app.includes('THEME_WATCH_MS = 15 * 1000'));
check('90 轮换仍看 visibilitychange', app.includes("visibilitychange"));
check('90 轮换时间戳仍走 themeRotatedAt', app.includes('themeRotatedAt'));

// ---------------------------------------------------------------- 汇总 --
if (failures.length) {
  console.log('verify-theme-audit: ' + passed + ' passed, ' + failures.length + ' failed');
  for (const f of failures) console.log('  ✗ ' + f);
  process.exitCode = 1;
} else {
  console.log('verify-theme-audit: ' + passed + ' passed, 0 failed');
}
