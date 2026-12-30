#!/usr/bin/env node
/*
 * build-apk.mjs — 把「精神空间离线版」网页装进安卓 WebView 壳，生成可安装 APK（R279）。
 *
 * 为什么不用 Gradle：壳只用 Android framework 的 Activity + WebView，零 AndroidX，
 * 五步命令行（aapt2 → javac → d8 → zipalign → apksigner）即可复现，工具链沿用
 * `.tools/android` 里已有的 JDK 17 / SDK 34 / 签名 keystore。
 *
 * 用法：
 *   node tools/build-apk.mjs
 *   node tools/build-apk.mjs --offline dist/精神空间离线版.html --out dist/精神空间.apk
 *
 * 注意：输入的离线 HTML 内嵌配对凭据和书稿快照，属于私密构建输入；不要把带真实
 * 数据的 offline.html 提交到仓库或外传。网页以后更新时，loader 会在电脑可达时
 * 拉取最新 app.js/style.css 并缓存到本机，通常不必重新打包 APK。
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ZipArchive } from './zip-append.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const android = path.join(root, '.tools', 'android');
const sdk = path.join(android, 'sdk');
const jdk = path.join(android, 'jdk');
const build = path.join(android, 'webview-build');
const shellDir = path.join(root, 'android-shell');
const resDir = path.join(shellDir, 'res');
const manifest = path.join(shellDir, 'AndroidManifest.xml');
const javaSrc = path.join(shellDir, 'src');

const aapt2 = path.join(sdk, 'build-tools', '34.0.0', 'aapt2.exe');
const androidJar = path.join(sdk, 'platforms', 'android-34', 'android.jar');
const java = path.join(jdk, 'bin', 'java.exe');
const javac = path.join(jdk, 'bin', 'javac.exe');
const d8Jar = path.join(sdk, 'build-tools', '34.0.0', 'lib', 'd8.jar');
const apksignerJar = path.join(sdk, 'build-tools', '34.0.0', 'lib', 'apksigner.jar');
const zipalign = path.join(sdk, 'build-tools', '34.0.0', 'zipalign.exe');
const keystore = path.join(android, 'debug.keystore');

function arg(name, fallback) {
  const i = process.argv.indexOf(name);
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : fallback;
}
const offlineArg = arg('--offline', path.join('dist', '精神空间离线版.html'));
const offlineHtml = path.resolve(root, offlineArg);
const outApk = path.resolve(root, arg('--out', path.join('dist', '精神空间.apk')));

// aapt2 34 在 Windows 上无法处理含中文的绝对路径；传相对 root 的 ASCII 路径。
const rel = (target) => path.relative(root, target);

function run(file, args, options = {}) {
  const started = Date.now();
  const shown = path.basename(file) + ' ' + args.filter((a) => !a.startsWith('-')).slice(0, 2).map((a) => path.basename(a)).join(' ');
  try {
    execFileSync(file, args, { stdio: ['ignore', 'inherit', 'inherit'], maxBuffer: 64 * 1024 * 1024, ...options });
    console.log(`  ok  ${shown} (${Date.now() - started}ms)`);
  } catch (error) {
    console.error(`  !!  ${shown}`);
    console.error(error && error.message ? error.message : String(error));
    throw new Error(`step failed: ${shown}`);
  }
}

async function walk(dir, test, out = []) {
  for (const entry of await fsp.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) await walk(full, test, out);
    else if (test(full)) out.push(full);
  }
  return out;
}

for (const [label, file] of [
  ['aapt2', aapt2], ['android.jar', androidJar], ['java', java], ['javac', javac],
  ['d8.jar', d8Jar], ['apksigner.jar', apksignerJar], ['zipalign', zipalign],
]) {
  if (!fs.existsSync(file)) {
    console.error(`missing ${label}: ${file}\nrun: pwsh -File .tools/setup-android.ps1`);
    process.exit(1);
  }
}
if (!fs.existsSync(keystore)) {
  console.error(`missing signing keystore: ${keystore}`);
  process.exit(1);
}
if (!fs.existsSync(offlineHtml)) {
  console.error(`missing offline HTML: ${offlineHtml}\n请先从电脑上的精神空间导出「精神空间离线版」，或传入 --offline <路径>。`);
  process.exit(1);
}
const offlineText = fs.readFileSync(offlineHtml, 'utf8');
for (const marker of ['nwOfflineSeed', 'nw-mobile-v1', '__NW_OFFLINE__', 'offline-check']) {
  if (!offlineText.includes(marker)) {
    console.error(`offline HTML 看起来不是有效的离线版（缺少 ${marker}）: ${offlineHtml}`);
    process.exit(1);
  }
}

// 清掉上一次的中间产物；不碰工具链和其他旧构建目录。
await fsp.rm(build, { recursive: true, force: true });
const assetsDir = path.join(build, 'assets');
const classesDir = path.join(build, 'classes');
const dexDir = path.join(build, 'dex');
await fsp.mkdir(assetsDir, { recursive: true });
await fsp.mkdir(classesDir, { recursive: true });
await fsp.mkdir(dexDir, { recursive: true });
await fsp.mkdir(path.dirname(outApk), { recursive: true });

// ---------------------------------------------------------------- 1. 资源与资产
console.log('resources');
await fsp.copyFile(offlineHtml, path.join(assetsDir, 'offline.html'));
const compiled = path.join(build, 'res.zip');
run(aapt2, ['compile', '--dir', rel(resDir), '-o', rel(compiled)], { cwd: root });

// --------------------------------------------------------------------- 2. 链接
console.log('link');
const unsigned = path.join(build, 'app-unsigned.apk');
const linkArgs = [
  'link',
  '-o', rel(unsigned),
  '-I', rel(androidJar),
  '--manifest', rel(manifest),
  '-A', rel(assetsDir),
  '--min-sdk-version', '24',
  '--target-sdk-version', '34',
    '--version-code', '70',
    '--version-name', '2.7.46',
  '--auto-add-overlay', '-R', rel(compiled),
];
run(aapt2, linkArgs, { cwd: root });

// --------------------------------------------------------------------- 3. javac
console.log('javac');
const javaFiles = await walk(javaSrc, (f) => f.endsWith('.java'));
run(javac, [
  '-encoding', 'UTF-8',
  '-source', '17', '-target', '17',
  '-classpath', androidJar,
  '-d', classesDir,
  ...javaFiles,
]);

// ----------------------------------------------------------------------- 4. d8
console.log('d8');
const classFiles = await walk(classesDir, (f) => f.endsWith('.class'));
run(java, [
  '-Xmx1024M', '-cp', d8Jar, 'com.android.tools.r8.D8',
  '--release', '--min-api', '24', '--lib', androidJar,
  '--output', dexDir,
  ...classFiles,
]);
const dexFiles = (await fsp.readdir(dexDir)).filter((n) => n.endsWith('.dex'));
if (!dexFiles.length) throw new Error('d8 produced no dex');
const withDex = path.join(build, 'app-with-dex.apk');
await fsp.copyFile(unsigned, withDex);
await ZipArchive.append(withDex, dexDir, dexFiles);

// ---------------------------------------------------------------- 5. 对齐与签名
console.log('zipalign');
const aligned = path.join(build, 'app-aligned.apk');
run(zipalign, ['-p', '-f', '4', withDex, aligned]);

console.log('sign');
run(java, [
  '-Xmx1024M', '-cp', apksignerJar, 'com.android.apksigner.ApkSignerTool',
  'sign',
  '--ks', keystore,
  '--ks-pass', 'pass:android',
  '--key-pass', 'pass:android',
  '--ks-key-alias', 'novelwriter',
  '--out', outApk,
  aligned,
]);

const stat = fs.statSync(outApk);
console.log(`\napk: ${outApk}`);
console.log(`size: ${(stat.size / 1024).toFixed(1)} KB (${stat.size} bytes)`);
console.log(`embedded page: ${(offlineText.length / 1024).toFixed(1)} KB`);
