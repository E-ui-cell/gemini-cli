/**
 * @license
 * Copyright 2026 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const packageDir = path.resolve(scriptDir, '../win7/package');

const ansi = require(path.join(packageDir, 'win7-ansi16.cjs')) as {
  convertSgr(value: string): string;
  transform(value: string): string;
};
const mintty = require(path.join(packageDir, 'win7-mintty-tty.cjs')) as {
  parseSize(value: string): { columns: number; rows: number } | undefined;
};
const width = require(path.join(packageDir, 'win7-tty-width.cjs')) as {
  adjustSize(value: unknown): unknown;
};

describe('Windows 7 package shims', () => {
  it('downgrades 256-colour and truecolour SGR sequences to 16 colours', () => {
    expect(ansi.convertSgr('38;5;196')).toBe('\x1b[91m');
    expect(ansi.convertSgr('48;5;196')).toBe('\x1b[101m');
    expect(ansi.convertSgr('38;2;255;0;0')).toBe('\x1b[91m');
    expect(ansi.transform('\x1b[38;5;196mred\x1b[0m')).toBe(
      '\x1b[91mred\x1b[0m',
    );
  });

  it('leaves plain output and basic SGR sequences unchanged', () => {
    expect(ansi.transform('plain text')).toBe('plain text');
    expect(ansi.transform('\x1b[31mred\x1b[0m')).toBe('\x1b[31mred\x1b[0m');
  });

  it('parses mintty dimensions and rejects invalid sizes', () => {
    expect(mintty.parseSize('24 120\n')).toEqual({ columns: 120, rows: 24 });
    expect(mintty.parseSize('not a size')).toBeUndefined();
  });

  it('keeps the console one cell and row away from the edges', () => {
    expect(width.adjustSize(80)).toBe(79);
    expect(width.adjustSize(1)).toBe(1);
    expect(width.adjustSize('80')).toBe('80');
  });

  it('requests console fallback when the mintty startup probe is unwritable', () => {
    const temp = mkdtempSync(path.join(tmpdir(), 'win7-launcher-'));
    const notDirectory = path.join(temp, 'not-a-directory');
    writeFileSync(notDirectory, 'x');

    try {
      const result = spawnSync(
        process.execPath,
        [path.join(packageDir, 'win7-mintty-launch.cjs'), 'cli.js'],
        {
          encoding: 'utf8',
          env: {
            ...process.env,
            TMPDIR: notDirectory,
            TMP: notDirectory,
            TEMP: notDirectory,
          },
        },
      );

      expect(result.status, result.stderr).toBe(1);
      expect(result.stderr).toContain('console fallback required');
    } finally {
      rmSync(temp, { recursive: true, force: true });
    }
  });
});

describe('Windows 7 portable settings', () => {
  it('disables both sandbox modes by default', () => {
    const script = readFileSync(
      path.resolve(scriptDir, '../win7/build-package.sh'),
      'utf8',
    );
    const match = script.match(
      /cat >"\$PKG_DIR\/agent\/\.gemini\/settings\.json" <<'EOF'\n([\s\S]*?)\nEOF/,
    );
    if (!match) {
      throw new Error('Portable settings template was not found');
    }
    const settings = JSON.parse(match[1]) as {
      tools: { sandbox: boolean };
      security: { toolSandboxing: boolean };
    };

    expect(settings.tools.sandbox).toBe(false);
    expect(settings.security.toolSandboxing).toBe(false);
  });
});

describe('Windows 7 package checker', () => {
  it('accepts the package source files', () => {
    const checker = path.resolve(scriptDir, '../win7/check-package.mjs');
    const result = spawnSync(process.execPath, [checker], {
      encoding: 'utf8',
    });
    expect(result.status, result.stderr).toBe(0);
  });
});
