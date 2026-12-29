#!/usr/bin/env node
/**
 * @license
 * Copyright 2026 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */
// Static checks for the Windows 7 package sources or a staged package.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, '../..');
const target = process.argv[2] ? path.resolve(process.argv[2]) : repoRoot;
const staged = process.argv[2] !== undefined;

const sourceFiles = [
  'gemini.bat',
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
    'git/usr/bin/mintty.exe',
    'git/usr/bin/stty.exe',
    'agent/bin/rg.exe',
    'agent/.gemini/settings.json',
    'gemini/bundle/gemini.js',
    'package.json',
    'NODE-LICENSE.txt',
    'PI-WIN7-LICENSE.txt',
    'CHECKSUMS.txt',
  ]) {
    if (!existsSync(path.join(target, file))) {
      throw new Error(`Staged package is missing ${file}`);
    }
  }
}

console.log(`Windows 7 package checks passed: ${packageDir}`);
