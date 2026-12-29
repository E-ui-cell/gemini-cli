/**
 * @license
 * Copyright 2026 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import os from 'node:os';

/**
 * Environment variable used to opt in to the Windows 7 compatibility path.
 *
 * This is also useful when testing the compatibility path on another Windows
 * version. Automatic detection still applies when this variable is not set.
 */
export const WINDOWS_7_COMPATIBILITY_ENV_VAR = 'GEMINI_CLI_WIN7';

function readOsRelease(): string {
  try {
    return typeof os.release === 'function' ? os.release() : '';
  } catch {
    return '';
  }
}

/**
 * Returns true for Windows NT 6.1 (Windows 7 and Windows Server 2008 R2).
 *
 * Keeping this check based on the NT version rather than the Windows 10 build
 * number is important: Windows 7 cannot provide the ConPTY or virtual-terminal
 * input APIs used by newer Windows releases.
 */
export function isWindows7(
  platform?: NodeJS.Platform,
  release?: string,
): boolean {
  let platformValue: NodeJS.Platform;
  try {
    platformValue = platform ?? os.platform();
  } catch {
    return false;
  }
  if (platformValue !== 'win32') {
    return false;
  }

  // Some embedded runtimes provide only a reduced os module. Keep detection
  // lazy and tolerate that surface rather than failing startup.
  const releaseValue = release ?? readOsRelease();
  const [major, minor] = releaseValue.split('.').map((part) => Number(part));
  return major === 6 && minor === 1;
}

/**
 * Returns whether legacy-Windows compatibility safeguards should be active.
 */
export function isWindows7CompatibilityEnabled(): boolean {
  return process.env[WINDOWS_7_COMPATIBILITY_ENV_VAR] === '1' || isWindows7();
}
