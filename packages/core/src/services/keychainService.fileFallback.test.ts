/**
 * @license
 * Copyright 2026 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { promises as fs } from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { KeychainService } from './keychainService.js';

vi.mock('../utils/events.js', () => ({
  coreEvents: { emitTelemetryKeychainAvailability: vi.fn() },
}));

describe('KeychainService Windows 7 file fallback', () => {
  let tempDir: string;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'gemini-keychain-ъ-'));
    vi.stubEnv('GEMINI_CLI_HOME', tempDir);
    vi.stubEnv('GEMINI_CLI_WIN7', '1');
    vi.stubEnv('GEMINI_FORCE_FILE_STORAGE', '');
  });

  afterEach(async () => {
    vi.unstubAllEnvs();
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('uses encrypted file fallback for non-ASCII strings in a host temporary directory', async () => {
    const serviceName = 'сервіс-test';
    const account = 'користувач-test';
    const password = 'host-only-test-secret';
    const service = new KeychainService(serviceName);

    await service.setPassword(account, password);

    expect(await service.isUsingFileFallback()).toBe(true);
    expect(await service.getPassword(account)).toBe(password);
    expect(await service.findCredentials()).toEqual([{ account, password }]);

    const credentialsFile = path.join(
      tempDir,
      '.gemini',
      'gemini-credentials.json',
    );
    const encryptedData = await fs.readFile(credentialsFile, 'utf8');
    expect(encryptedData).not.toContain(password);
    expect(encryptedData).not.toContain(account);

    await service.deletePassword(account);
    expect(await service.getPassword(account)).toBeNull();
  });
});
