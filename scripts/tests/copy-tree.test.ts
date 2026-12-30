/**
 * @license
 * Copyright 2026 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { copyTree } from '../copy-tree.js';

describe('copyTree', () => {
  it('materializes absolute symlinks instead of leaking build-host paths', async () => {
    const temp = mkdtempSync(path.join(tmpdir(), 'copy-tree-'));
    const source = path.join(temp, 'source');
    const destination = path.join(temp, 'destination');
    const external = path.join(temp, 'external.txt');
    mkdirSync(source);
    mkdirSync(destination);
    writeFileSync(external, 'self-contained content\n');
    symlinkSync(external, path.join(source, 'linked.txt'));
    symlinkSync(external, path.join(destination, 'linked.txt'));

    try {
      await copyTree(source, destination);

      const copied = path.join(destination, 'linked.txt');
      expect(lstatSync(copied).isSymbolicLink()).toBe(false);
      expect(readFileSync(copied, 'utf8')).toBe('self-contained content\n');
    } finally {
      rmSync(temp, { recursive: true, force: true });
    }
  });
});
