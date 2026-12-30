/**
 * @license
 * Copyright 2026 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

// Import the utility submodule rather than the core root barrel so this check
// does not evaluate the rest of core before safeguards are applied.
import {
  isWindows7CompatibilityEnabled,
  WINDOWS_7_COMPATIBILITY_ENV_VAR,
} from '@google/gemini-cli-core/dist/src/utils/windows7.js';

/**
 * Applies process-wide safeguards before the CLI supervisor or any native
 * optional dependency is initialized.
 *
 * The portable Windows 7 launcher sets these same values itself. This function
 * also makes a normal source/npm installation safe when it is run on NT 6.1.
 */
export function applyWindows7Compatibility(): boolean {
  if (!isWindows7CompatibilityEnabled()) {
    return false;
  }

  process.env[WINDOWS_7_COMPATIBILITY_ENV_VAR] = '1';
  process.env['GEMINI_PTY_INFO'] = 'child_process';
  process.env['GEMINI_FORCE_FILE_STORAGE'] = 'true';
  // Keep the supervisor enabled. It only relaunches the same local bundle and
  // is required by authentication and settings restart flows. The supervisor
  // marks its child with GEMINI_CLI_NO_RELAUNCH to prevent recursive spawning.
  return true;
}
