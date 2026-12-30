/**
 * @license
 * Copyright 2026 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import os from 'node:os';

export const WINDOWS_7_COMPATIBILITY_ENV_VAR = 'GEMINI_CLI_WIN7';

/**
 * Lightweight bootstrap detection for development scripts. This module must
 * not import the core package: scripts/start.js runs before a core build and
 * must be able to initialize the environment for sandbox_command.js.
 */
export function isWindows7CompatibilityEnabled() {
  if (process.env[WINDOWS_7_COMPATIBILITY_ENV_VAR] === '1') {
    return true;
  }
  try {
    if (os.platform() !== 'win32') {
      return false;
    }
    const [major, minor] = os.release().split('.').map(Number);
    return major === 6 && minor === 1;
  } catch {
    return false;
  }
}

/**
 * Apply the same process-wide safeguards as the CLI entry point before any
 * launcher subprocess loads the core package.
 */
export function applyWindows7Compatibility() {
  if (!isWindows7CompatibilityEnabled()) {
    return false;
  }

  process.env[WINDOWS_7_COMPATIBILITY_ENV_VAR] = '1';
  process.env['GEMINI_PTY_INFO'] = 'child_process';
  process.env['GEMINI_FORCE_FILE_STORAGE'] = 'true';
  return true;
}
