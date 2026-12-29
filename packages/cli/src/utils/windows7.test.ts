/**
 * @license
 * Copyright 2026 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import os from 'node:os';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyWindows7Compatibility } from './windows7.js';
import { WINDOWS_7_COMPATIBILITY_ENV_VAR } from '@google/gemini-cli-core/dist/src/utils/windows7.js';

describe('applyWindows7Compatibility', () => {
  beforeEach(() => {
    vi.stubEnv(WINDOWS_7_COMPATIBILITY_ENV_VAR, '');
    vi.stubEnv('GEMINI_PTY_INFO', '');
    vi.stubEnv('GEMINI_FORCE_FILE_STORAGE', '');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('sets the PTY and credential safeguards in compatibility mode', () => {
    vi.stubEnv(WINDOWS_7_COMPATIBILITY_ENV_VAR, '1');

    expect(applyWindows7Compatibility()).toBe(true);
    expect(process.env[WINDOWS_7_COMPATIBILITY_ENV_VAR]).toBe('1');
    expect(process.env['GEMINI_PTY_INFO']).toBe('child_process');
    expect(process.env['GEMINI_FORCE_FILE_STORAGE']).toBe('true');
  });

  it('leaves a non-Windows 7 environment unchanged', () => {
    vi.spyOn(os, 'platform').mockReturnValue('linux');

    expect(applyWindows7Compatibility()).toBe(false);
    expect(process.env[WINDOWS_7_COMPATIBILITY_ENV_VAR]).toBe('');
    expect(process.env['GEMINI_PTY_INFO']).toBe('');
    expect(process.env['GEMINI_FORCE_FILE_STORAGE']).toBe('');
  });
});
