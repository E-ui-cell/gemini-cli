/**
 * @license
 * Copyright 2026 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import os from 'node:os';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  applyWindows7Compatibility,
  isWindows7CompatibilityEnabled,
  WINDOWS_7_COMPATIBILITY_ENV_VAR,
} from '../win7-compatibility.js';

const { execFileSyncMock, spawnMock } = vi.hoisted(() => ({
  execFileSyncMock: vi.fn(),
  spawnMock: vi.fn(),
}));

vi.mock('node:child_process', () => ({
  execFileSync: execFileSyncMock,
  spawn: spawnMock,
}));

function compatibilityEnvironment() {
  return {
    win7: process.env[WINDOWS_7_COMPATIBILITY_ENV_VAR],
    pty: process.env['GEMINI_PTY_INFO'],
    storage: process.env['GEMINI_FORCE_FILE_STORAGE'],
  };
}

describe('Windows 7 development launcher compatibility', () => {
  beforeEach(() => {
    vi.stubEnv(WINDOWS_7_COMPATIBILITY_ENV_VAR, '');
    vi.stubEnv('GEMINI_PTY_INFO', '');
    vi.stubEnv('GEMINI_FORCE_FILE_STORAGE', '');
    execFileSyncMock.mockReset();
    spawnMock.mockReset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('detects NT 6.1 and applies all safeguards', () => {
    vi.spyOn(os, 'platform').mockReturnValue('win32');
    vi.spyOn(os, 'release').mockReturnValue('6.1.7601');

    expect(isWindows7CompatibilityEnabled()).toBe(true);
    expect(applyWindows7Compatibility()).toBe(true);
    expect(compatibilityEnvironment()).toEqual({
      win7: '1',
      pty: 'child_process',
      storage: 'true',
    });
  });

  it('leaves other platforms unchanged', () => {
    vi.spyOn(os, 'platform').mockReturnValue('linux');

    expect(applyWindows7Compatibility()).toBe(false);
    expect(compatibilityEnvironment()).toEqual({
      win7: '',
      pty: '',
      storage: '',
    });
  });

  it('initializes the environment before every launcher subprocess', async () => {
    vi.stubEnv(WINDOWS_7_COMPATIBILITY_ENV_VAR, '1');
    const observations: ReturnType<typeof compatibilityEnvironment>[] = [];
    execFileSyncMock.mockImplementation(() => {
      observations.push(compatibilityEnvironment());
      return '';
    });
    spawnMock.mockImplementation(() => {
      observations.push(compatibilityEnvironment());
      return { on: vi.fn() };
    });

    await import('../start.js');

    expect(observations).toHaveLength(3);
    for (const observation of observations) {
      expect(observation).toEqual({
        win7: '1',
        pty: 'child_process',
        storage: 'true',
      });
    }
    expect(execFileSyncMock).toHaveBeenNthCalledWith(
      1,
      process.execPath,
      ['./scripts/check-build-status.js'],
      expect.objectContaining({ stdio: 'inherit' }),
    );
    expect(execFileSyncMock).toHaveBeenNthCalledWith(
      2,
      process.execPath,
      ['scripts/sandbox_command.js'],
      expect.objectContaining({ cwd: expect.any(String) }),
    );
    expect(spawnMock).toHaveBeenCalledWith(
      process.execPath,
      expect.anything(),
      expect.objectContaining({
        env: expect.objectContaining({
          GEMINI_CLI_WIN7: '1',
          GEMINI_PTY_INFO: 'child_process',
          GEMINI_FORCE_FILE_STORAGE: 'true',
        }),
      }),
    );
  });
});
