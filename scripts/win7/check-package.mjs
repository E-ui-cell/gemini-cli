#!/usr/bin/env node
/**
 * @license
 * Copyright 2026 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */
// Static checks for the Windows 7 package sources or a staged package.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import console from 'node:console';
import process from 'node:process';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, '../..');
const target = process.argv[2] ? path.resolve(process.argv[2]) : repoRoot;
const staged = process.argv[2] !== undefined;

const sourceFiles = [
  'gemini.bat',
  'README.txt',
  'NODE-LICENSE.txt',
  'PI-WIN7-LICENSE.txt',
  'verify.ps1',
  'win7-ansi16.cjs',
  'win7-mintty-launch.cjs',
  'win7-mintty-probe.cjs',
  'win7-mintty-tty.cjs',
  'win7-tty-width.cjs',
];
const packageDir = staged ? target : path.join(scriptDir, 'package');

const requiredChecksumFiles = [
  'NODE-LICENSE.txt',
  'PI-WIN7-LICENSE.txt',
  'node/node.exe',
  'git/cmd/git.exe',
  'git/usr/bin/bash.exe',
  'git/usr/bin/mintty.exe',
  'git/usr/bin/stty.exe',
  'agent/bin/rg.exe',
  'gemini/bundle/vendor/ripgrep/rg-win32-x64.exe',
  'gemini.bat',
  'verify.ps1',
  'win7-ansi16.cjs',
  'win7-mintty-launch.cjs',
  'win7-mintty-probe.cjs',
  'win7-mintty-tty.cjs',
  'win7-tty-width.cjs',
];

function verifyChecksums(root) {
  const checksumPath = path.join(root, 'CHECKSUMS.txt');
  const lines = readFileSync(checksumPath, 'utf8').split(/\r?\n/);
  const seen = new Set();

  for (const [index, line] of lines.entries()) {
    if (!line.trim()) continue;
    const match = /^([0-9a-f]{64}) ([ *])(.+)$/.exec(line);
    if (!match) {
      throw new Error(`Invalid CHECKSUMS.txt line ${index + 1}`);
    }
    const [, expected, , file] = match;
    const candidate = path.resolve(root, file);
    const relative = path.relative(root, candidate);
    if (
      !file ||
      path.isAbsolute(file) ||
      path.win32.isAbsolute(file) ||
      relative === '..' ||
      relative.startsWith(`..${path.sep}`) ||
      path.isAbsolute(relative)
    ) {
      throw new Error(`Unsafe path in CHECKSUMS.txt: ${file}`);
    }
    if (seen.has(file)) {
      throw new Error(`Duplicate CHECKSUMS.txt entry: ${file}`);
    }
    seen.add(file);

    const actual = createHash('sha256')
      .update(readFileSync(candidate))
      .digest('hex');
    if (actual !== expected) {
      throw new Error(`Checksum mismatch for ${file}`);
    }
  }

  for (const file of requiredChecksumFiles) {
    if (!seen.has(file)) {
      throw new Error(`CHECKSUMS.txt is missing ${file}`);
    }
  }
}

function verifyBundleNativeFiles(root) {
  const bundleRoot = path.join(root, 'gemini', 'bundle');
  const allowedRipgrep = path.join('vendor', 'ripgrep', 'rg-win32-x64.exe');
  const nativeExtensions = new Set(['.node', '.exe', '.dll', '.so', '.dylib']);

  function walk(directory) {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const absolute = path.join(directory, entry.name);
      const relative = path.relative(bundleRoot, absolute);
      if (entry.isSymbolicLink()) {
        throw new Error(`Symbolic link in bundle: ${relative}`);
      }
      if (entry.isDirectory()) {
        walk(absolute);
        continue;
      }
      if (
        nativeExtensions.has(path.extname(entry.name).toLowerCase()) &&
        relative !== allowedRipgrep
      ) {
        throw new Error(`Unexpected native binary in bundle: ${relative}`);
      }
    }
  }

  walk(bundleRoot);
}

for (const file of sourceFiles) {
  const filePath = path.join(packageDir, file);
  if (!existsSync(filePath)) {
    throw new Error(`Missing package file: ${filePath}`);
  }
  if (file.endsWith('.cjs')) {
    const result = spawnSync(process.execPath, ['--check', filePath], {
      encoding: 'utf8',
    });
    if (result.status !== 0) {
      throw new Error(`Invalid JavaScript in ${filePath}:\n${result.stderr}`);
    }
  }
}

const batch = readFileSync(path.join(packageDir, 'gemini.bat'), 'utf8');
for (const required of [
  'GEMINI_CLI_WIN7=1',
  'GEMINI_PTY_INFO=child_process',
  'GEMINI_FORCE_FILE_STORAGE=true',
  'win7-mintty-launch.cjs',
  'win7-tty-width.cjs',
  'win7-ansi16.cjs',
]) {
  if (!batch.includes(required)) {
    throw new Error(`gemini.bat is missing ${required}`);
  }
}

if (staged) {
  for (const file of [
    'node/node.exe',
    'git/cmd/git.exe',
    'git/usr/bin/bash.exe',
    'git/usr/bin/mintty.exe',
    'git/usr/bin/stty.exe',
    'agent/bin/rg.exe',
    'agent/.gemini/settings.json',
    'gemini/bundle/gemini.js',
    'gemini/bundle/vendor/ripgrep/rg-win32-x64.exe',
    'package.json',
    'SOURCES.txt',
    'README.txt',
    'NODE-LICENSE.txt',
    'PI-WIN7-LICENSE.txt',
    'win7-mintty-probe.cjs',
    'CHECKSUMS.txt',
  ]) {
    if (!existsSync(path.join(target, file))) {
      throw new Error(`Staged package is missing ${file}`);
    }
  }
  verifyBundleNativeFiles(target);
  verifyChecksums(target);
}

console.log(`Windows 7 package checks passed: ${packageDir}`);
