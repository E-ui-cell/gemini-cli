/**
 * @license
 * Copyright 2025 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import { isWindows7CompatibilityEnabled } from './windows7.js';

export type PtyImplementation = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  module: any;
  name: 'lydell-node-pty' | 'node-pty';
} | null;

export interface PtyProcess {
  readonly pid: number;
  onData(callback: (data: string) => void): void;
  onExit(callback: (e: { exitCode: number; signal?: number }) => void): void;
  kill(signal?: string): void;
}

export const getPty = async (): Promise<PtyImplementation> => {
  // ConPTY requires Windows 10 1809. Do not even load a native PTY module on
  // Windows 7: a failed native import can be noisy and platform-specific.
  if (
    isWindows7CompatibilityEnabled() ||
    process.env['GEMINI_PTY_INFO'] === 'child_process'
  ) {
    return null;
  }
  try {
    const lydell = '@lydell/node-pty';
    // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
    const module = await import(lydell);
    // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
    return { module, name: 'lydell-node-pty' };
  } catch {
    try {
      const nodePty = 'node-pty';
      // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
      const module = await import(nodePty);
      // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
      return { module, name: 'node-pty' };
    } catch {
      return null;
    }
  }
};
