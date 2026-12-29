/**
 * @license
 * Copyright 2026 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import { afterEach, describe, expect, it } from 'vitest';
import { getPty } from './getPty.js';
import { WINDOWS_7_COMPATIBILITY_ENV_VAR } from './windows7.js';

describe('getPty Windows 7 compatibility', () => {
  const originalWin7 = process.env[WINDOWS_7_COMPATIBILITY_ENV_VAR];
  const originalPty = process.env['GEMINI_PTY_INFO'];

  afterEach(() => {
    if (originalWin7 === undefined) {
      delete process.env[WINDOWS_7_COMPATIBILITY_ENV_VAR];
    } else {
      process.env[WINDOWS_7_COMPATIBILITY_ENV_VAR] = originalWin7;
    }
    if (originalPty === undefined) {
      delete process.env['GEMINI_PTY_INFO'];
    } else {
      process.env['GEMINI_PTY_INFO'] = originalPty;
    }
  });

  it('does not load a native PTY module in compatibility mode', async () => {
    process.env[WINDOWS_7_COMPATIBILITY_ENV_VAR] = '1';
    delete process.env['GEMINI_PTY_INFO'];

    await expect(getPty()).resolves.toBeNull();
  });
});
