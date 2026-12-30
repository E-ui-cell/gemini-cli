/**
 * @license
 * Copyright 2026 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import os from 'node:os';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  isWindows7,
  isWindows7CompatibilityEnabled,
  WINDOWS_7_COMPATIBILITY_ENV_VAR,
} from './windows7.js';

describe('isWindows7', () => {
  it.each(['6.1', '6.1.7601'])('detects Windows NT %s', (release) => {
    expect(isWindows7('win32', release)).toBe(true);
  });

  it.each(['6.0.6003', '6.2.9200', '10.0.19045'])(
    'does not classify %s as Windows 7',
    (release) => {
      expect(isWindows7('win32', release)).toBe(false);
    },
  );

  it('does not classify non-Windows platforms as Windows 7', () => {
    expect(isWindows7('linux', '6.1.7601')).toBe(false);
  });

  it('does not fail when the OS release lookup is unavailable', () => {
    const release = vi.spyOn(os, 'release').mockImplementation(() => {
      throw new Error('release is unavailable');
    });
    try {
      expect(isWindows7('win32')).toBe(false);
    } finally {
      release.mockRestore();
    }
  });

  it('does not fail when the OS platform lookup is unavailable', () => {
    const platform = vi.spyOn(os, 'platform').mockImplementation(() => {
      throw new Error('platform is unavailable');
    });
    try {
      expect(isWindows7()).toBe(false);
    } finally {
      platform.mockRestore();
    }
  });
});

describe('isWindows7CompatibilityEnabled', () => {
  const originalValue = process.env[WINDOWS_7_COMPATIBILITY_ENV_VAR];

  afterEach(() => {
    if (originalValue === undefined) {
      delete process.env[WINDOWS_7_COMPATIBILITY_ENV_VAR];
    } else {
      process.env[WINDOWS_7_COMPATIBILITY_ENV_VAR] = originalValue;
    }
    vi.restoreAllMocks();
  });

  it('supports an explicit compatibility override', () => {
    process.env[WINDOWS_7_COMPATIBILITY_ENV_VAR] = '1';
    expect(isWindows7CompatibilityEnabled()).toBe(true);
  });

  it('detects Windows 7 from the operating system', () => {
    delete process.env[WINDOWS_7_COMPATIBILITY_ENV_VAR];
    vi.spyOn(os, 'platform').mockReturnValue('win32');
    vi.spyOn(os, 'release').mockReturnValue('6.1.7601');
    expect(isWindows7CompatibilityEnabled()).toBe(true);
  });

  it('keeps the explicit override available when OS lookups fail', () => {
    process.env[WINDOWS_7_COMPATIBILITY_ENV_VAR] = '1';
    vi.spyOn(os, 'platform').mockImplementation(() => {
      throw new Error('platform is unavailable');
    });
    vi.spyOn(os, 'release').mockImplementation(() => {
      throw new Error('release is unavailable');
    });
    expect(isWindows7CompatibilityEnabled()).toBe(true);
  });
});
