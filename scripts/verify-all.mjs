#!/usr/bin/env node
// The whole static contract suite in one command.
//
// Why this exists: every `scripts/verify-*.mjs` was written to be run by hand,
// one at a time, and `scripts/build-client.mjs` only ran fourteen of them — the
// rest quietly rotted for twenty rounds while `npm test` did not exist at all.
// Now there is one entry point, it discovers the scripts instead of listing
// them (so a new one is never forgotten), and CI runs exactly this.
//
// Usage:
//   node scripts/verify-all.mjs                # every static verifier
//   node scripts/verify-all.mjs --only docs    # just the ones whose name matches
//   node scripts/verify-all.mjs --verbose      # print each script's whole output
//   node scripts/verify-all.mjs --bail         # stop at the first failure
//   node scripts/verify-all.mjs --live         # also run verify-e2e against a live host
//   NOVEL_WRITER_BASE=http://127.0.0.1:60193 node scripts/verify-all.mjs --live
//
// `verify-e2e.mjs` is skipped unless `--live`: it talks to a RUNNING Host over
// real HTTP, writes a temp library directory (restored afterwards) and calls the
// configured AI model, so it is not something a plain `npm test` should do.
//
// Exit code 0 = every script that ran passed.

import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');

const argv = process.argv.slice(2);
const has = (flag) => argv.includes(flag);
const valueOf = (flag) => {
  const i = argv.indexOf(flag);
  return i >= 0 && i + 1 < argv.length ? argv[i + 1] : '';
};

const live = has('--live');
const verbose = has('--verbose');
const bail = has('--bail');
const only = (valueOf('--only') || '').split(',').map((s) => s.trim()).filter(Boolean);

// 600s per script: verify-host drives几百个 in-process 用例，最慢的那几个也就几十秒。
const TIMEOUT_MS = 600000;

const self = fileURLToPath(import.meta.url).split(/[\\/]/).pop();

const scripts = readdirSync(here)
  .filter((name) => /^verify-[a-z0-9-]+\.mjs$/.test(name) && name !== self)
  // e2e 最后跑：它最长，而且是最可能因为环境而不是代码失败的那一个。
  .sort((a, b) => (a === 'verify-e2e.mjs') - (b === 'verify-e2e.mjs') || a.localeCompare(b));

const chosen = scripts.filter((name) => (only.length ? only.some((k) => name.includes(k)) : true));
const skipped = [];
const runnable = [];
for (const name of chosen) {
  const needsLive = name === 'verify-e2e.mjs';
  if (needsLive && !live) {
    skipped.push({ name, why: '需要活着的宿主（--live）' });
    continue;
  }
  runnable.push(name);
}

if (!runnable.length) {
  console.log('verify-all: 没有可跑的检查（--only 过滤后为空）');
  process.exit(0);
}

const pad = (s, n) => (s + ' '.repeat(n)).slice(0, n);
const startedAt = Date.now();
const results = [];

for (const name of runnable) {
  const began = Date.now();
  const run = spawnSync(process.execPath, [join(here, name)], {
    cwd: root,
    encoding: 'utf8',
    timeout: TIMEOUT_MS,
    env: process.env,
  });
  const ms = Date.now() - began;
  const output = `${run.stdout || ''}${run.stderr || ''}`;
  const failed = run.status !== 0;
  results.push({ name, failed, ms, output, status: run.status, signal: run.signal });
  const mark = failed ? '✗' : '✓';
  process.stdout.write(`${mark} ${pad(name, 32)} ${String(ms).padStart(6)}ms\n`);
  if (failed && !verbose) {
    // 只挑那几行在意的：断言失败的那一行、或进程崩溃的第一行。
    const line = output.split('\n').map((s) => s.trim()).filter(Boolean)
      .find((s) => /FAIL|失败|Error|error:/.test(s)) || '(没有输出)';
    process.stdout.write(`${' '.repeat(2)}└─ ${line.slice(0, 150)}\n`);
  }
  if (verbose) process.stdout.write(output.replace(/^(?=.)/gm, '    '));
  if (failed && bail) {
    process.stdout.write('\nverify-all: --bail，停在第一个失败\n');
    break;
  }
}

const failures = results.filter((r) => r.failed);
const seconds = ((Date.now() - startedAt) / 1000).toFixed(1);

if (failures.length) {
  process.stdout.write(`\n${'='.repeat(60)}\n`);
  if (!verbose) {
    for (const f of failures) {
      process.stdout.write(`\n--- ${f.name}（exit ${f.status}${f.signal ? `, ${f.signal}` : ''}）---\n`);
      const lines = f.output.split('\n').filter((s) => s.trim());
      process.stdout.write(`${lines.slice(-25).join('\n')}\n`);
    }
  }
  process.stdout.write(`\n失败 ${failures.length} 个：${failures.map((f) => f.name).join('、')}\n`);
  if (skipped.length) process.stdout.write(`跳过 ${skipped.length} 个：${skipped.map((s) => s.name).join('、')}\n`);
  process.stdout.write(`用时 ${seconds}s\n`);
  process.exit(1);
}

process.stdout.write(`\n全部通过 ✅ ${results.length} 个检查，用时 ${seconds}s\n`);
if (skipped.length) {
  process.stdout.write(`${skipped.map((s) => `跳过 ${s.name}：${s.why}`).join('\n')}\n`);
}
process.exit(0);
