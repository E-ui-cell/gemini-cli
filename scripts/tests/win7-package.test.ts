/**
 * @license
 * Copyright 2026 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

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

  it.skipIf(process.platform === 'win32')(
    'reports mintty success after the child starts with Unicode package paths',
    () => {
      const temp = mkdtempSync(path.join(tmpdir(), 'win7 launch λ '));
      const packageRoot = path.join(temp, 'package with spaces');
      const binDir = path.join(packageRoot, 'git', 'usr', 'bin');
      const tempHome = path.join(temp, 'tmp λ');
      mkdirSync(binDir, { recursive: true });
      mkdirSync(tempHome);

      for (const file of [
        'win7-mintty-launch.cjs',
        'win7-mintty-probe.cjs',
        'win7-mintty-tty.cjs',
      ]) {
        writeFileSync(
          path.join(packageRoot, file),
          readFileSync(path.join(packageDir, file)),
        );
      }

      const cliPath = path.join(temp, 'cli.js');
      writeFileSync(cliPath, 'process.exit(0);\n');
      const fakeMintty = path.join(binDir, 'mintty.exe');
      writeFileSync(fakeMintty, '#!/bin/sh\nshift 2\nexec "$@"\n');
      chmodSync(fakeMintty, 0o755);

      try {
        const result = spawnSync(
          process.execPath,
          [path.join(packageRoot, 'win7-mintty-launch.cjs'), cliPath],
          {
            encoding: 'utf8',
            timeout: 15_000,
            env: {
              ...process.env,
              TMPDIR: tempHome,
              TMP: tempHome,
              TEMP: tempHome,
            },
          },
        );

        expect(result.status, result.stderr).toBe(0);
        expect(result.stderr).not.toContain('console fallback required');
        expect(readdirSync(tempHome)).toEqual([]);
      } finally {
        rmSync(temp, { recursive: true, force: true });
      }
    },
  );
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

describe('Windows 7 builder archive tool', () => {
  it.skipIf(process.platform === 'win32')(
    'uses the npm 7zip-bin fallback when system 7z is unavailable',
    () => {
      const builder = readFileSync(
        path.resolve(scriptDir, '../win7/build-package.sh'),
        'utf8',
      );
      const start = builder.indexOf('if command -v 7z');
      const end = builder.indexOf('\n\nfetch() {', start);
      if (start < 0 || end < 0) {
        throw new Error('Could not locate the builder archive-tool selection');
      }
      const selection = builder.slice(start, end);
      const temp = mkdtempSync(path.join(tmpdir(), 'win7-7zip-'));
      const binDir = path.join(temp, 'bin');
      const npmPackage = path.join(temp, 'node_modules', '7zip-bin');
      const fakeBinary = path.join(temp, 'fake 7za');
      mkdirSync(binDir, { recursive: true });
      mkdirSync(npmPackage, { recursive: true });
      writeFileSync(
        path.join(npmPackage, 'index.js'),
        'module.exports = {};\n',
      );
      writeFileSync(fakeBinary, '#!/bin/sh\nexit 0\n');
      chmodSync(fakeBinary, 0o755);
      const fakeNode = path.join(binDir, 'node');
      writeFileSync(fakeNode, '#!/bin/sh\nprintf \'%s\' "$FAKE_7ZA"\n');
      chmodSync(fakeNode, 0o755);

      try {
        const command = `set -euo pipefail\nROOT="$1"\n${selection}\nprintf '%s' "\${SEVEN_ZIP[0]}"`;
        const result = spawnSync('/bin/bash', ['-c', command, 'bash', temp], {
          encoding: 'utf8',
          env: { ...process.env, PATH: binDir, FAKE_7ZA: fakeBinary },
        });

        expect(result.status, result.stderr).toBe(0);
        expect(result.stdout).toBe(fakeBinary);
      } finally {
        rmSync(temp, { recursive: true, force: true });
      }
    },
  );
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

describe('Windows 7 staged package checker', () => {
  const checker = path.resolve(scriptDir, '../win7/check-package.mjs');
  const roots: string[] = [];

  afterEach(() => {
    for (const root of roots.splice(0)) {
      rmSync(root, { recursive: true, force: true });
    }
  });

  function createStagedPackage(): string {
    const root = mkdtempSync(path.join(tmpdir(), 'win7 staged λ '));
    roots.push(root);
    for (const entry of readdirSync(packageDir)) {
      cpSync(path.join(packageDir, entry), path.join(root, entry), {
        recursive: true,
      });
    }

    const requiredFiles = [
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
    ];
    for (const file of requiredFiles) {
      const destination = path.join(root, ...file.split('/'));
      mkdirSync(path.dirname(destination), { recursive: true });
      writeFileSync(destination, file.endsWith('.json') ? '{}\n' : 'fixture\n');
    }

    const collectFiles = (directory: string): string[] =>
      readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
        const absolute = path.join(directory, entry.name);
        if (entry.isDirectory()) return collectFiles(absolute);
        return [path.relative(root, absolute).split(path.sep).join('/')];
      });
    const lines = collectFiles(root)
      .filter((file) => file !== 'CHECKSUMS.txt')
      .sort()
      .map((file) => {
        const digest = createHash('sha256')
          .update(readFileSync(path.join(root, ...file.split('/'))))
          .digest('hex');
        return `${digest}  ${file}`;
      });
    writeFileSync(path.join(root, 'CHECKSUMS.txt'), `${lines.join('\n')}\n`);
    return root;
  }

  function runChecker(root: string) {
    return spawnSync(process.execPath, [checker, root], {
      encoding: 'utf8',
    });
  }

  it('accepts a complete staged package with valid checksums', () => {
    const result = runChecker(createStagedPackage());
    expect(result.status, result.stderr).toBe(0);
  });

  it('rejects a staged file whose bytes no longer match the manifest', () => {
    const root = createStagedPackage();
    writeFileSync(path.join(root, 'node', 'node.exe'), 'tampered\n');
    const result = runChecker(root);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('Checksum mismatch for node/node.exe');
  });

  it('rejects an unexpected native binary in the bundle', () => {
    const root = createStagedPackage();
    writeFileSync(path.join(root, 'gemini', 'bundle', 'unexpected.node'), 'x');
    const result = runChecker(root);
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('Unexpected native binary in bundle');
  });

  it.skipIf(process.platform === 'win32')(
    'rejects a bundle symlink instead of shipping a host path',
    () => {
      const root = createStagedPackage();
      const bundle = path.join(root, 'gemini', 'bundle');
      const target = path.join(bundle, 'target.txt');
      writeFileSync(target, 'target\n');
      symlinkSync(target, path.join(bundle, 'linked.txt'));
      const result = runChecker(root);
      expect(result.status).not.toBe(0);
      expect(result.stderr).toContain('Symbolic link in bundle');
    },
  );
});

describe('Windows 7 pinned download checks', () => {
  const payload = 'pinned test payload';
  const builder = readFileSync(
    path.resolve(scriptDir, '../win7/build-package.sh'),
    'utf8',
  );
  const fetchStart = builder.indexOf('fetch() {');
  const fetchEnd = builder.indexOf('\n}\n\nmkdir -p', fetchStart);
  if (fetchStart < 0 || fetchEnd < 0) {
    throw new Error('Could not locate the builder fetch function');
  }
  // Exercise the exact shell function without contacting a release host.
  const fetchFunction = builder.slice(fetchStart, fetchEnd + 2);
  const pinnedHash = createHash('sha256').update(payload).digest('hex');

  function runPinnedFetch(
    expectedHash: string,
    { curlStatus = 0, cached = false } = {},
  ) {
    const temp = mkdtempSync(path.join(tmpdir(), 'win7-fetch-'));
    const binDir = path.join(temp, 'bin');
    const destination = path.join(temp, 'pinned-artifact');
    mkdirSync(binDir);
    const fakeCurl = path.join(binDir, 'curl');
    writeFileSync(
      fakeCurl,
      `#!/bin/sh
dest=
while [ "$#" -gt 0 ]; do
  if [ "$1" = "-o" ]; then
    shift
    dest=$1
  fi
  shift
done
if [ "$CURL_STATUS" -ne 0 ]; then
  echo "simulated download failure" >&2
  exit "$CURL_STATUS"
fi
printf '%s' '${payload}' > "$dest"
`,
    );
    chmodSync(fakeCurl, 0o755);
    if (cached) {
      writeFileSync(destination, payload);
    }

    try {
      const result = spawnSync(
        'bash',
        [
          '-c',
          `set -euo pipefail\n${fetchFunction}\nfetch "https://example.invalid/pinned" "$1" "$2"`,
          'bash',
          destination,
          expectedHash,
        ],
        {
          encoding: 'utf8',
          env: {
            ...process.env,
            PATH: `${binDir}:${process.env.PATH ?? ''}`,
            CURL_STATUS: String(curlStatus),
          },
        },
      );
      return { result, artifactExists: existsSync(destination) };
    } finally {
      rmSync(temp, { recursive: true, force: true });
    }
  }

  it('fails closed when the pinned download is missing', () => {
    const { result, artifactExists } = runPinnedFetch(pinnedHash, {
      curlStatus: 1,
    });

    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('simulated download failure');
    expect(artifactExists).toBe(false);
  });

  it('rejects an archive whose bytes do not match the pin', () => {
    const { result } = runPinnedFetch('0'.repeat(64));

    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('SHA-256 mismatch');
  });

  it('accepts a cached archive only when its bytes match the pin', () => {
    const { result } = runPinnedFetch(pinnedHash, {
      curlStatus: 1,
      cached: true,
    });

    expect(result.status, result.stderr).toBe(0);
  });
});
