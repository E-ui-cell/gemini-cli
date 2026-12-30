/**
 * @license
 * Copyright 2026 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import { promises as fs } from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  ANTIGRAVITY_TOKEN_FILE,
  getAntigravityCredentialPath,
  getAntigravityCredentialPaths,
  hasAntigravityCredential,
  normalizeAntigravityAccessToken,
  readAntigravityAccessToken,
  resolveAntigravityBaseUrl,
  validateAntigravityBaseUrl,
} from './credentials.js';

const FAKE_TOKEN = 'fake-access-token-123';

describe('Antigravity credentials', () => {
  let tempDir: string;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'agy-credentials-'));
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  async function writeToken(
    value: unknown,
    file = path.join(tempDir, 'token.json'),
  ): Promise<string> {
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, JSON.stringify(value), 'utf8');
    return file;
  }

  it('uses the confirmed default token-file path', () => {
    expect(getAntigravityCredentialPath({ homeDir: tempDir })).toBe(
      path.join(tempDir, ANTIGRAVITY_TOKEN_FILE),
    );
  });

  it('reads only the nested access token from an existing token file', async () => {
    const file = await writeToken(
      {
        token: {
          access_token: FAKE_TOKEN,
          expiry: '2099-01-01T00:00:00Z',
        },
      },
      path.join(tempDir, ANTIGRAVITY_TOKEN_FILE),
    );

    await expect(
      readAntigravityAccessToken({
        homeDir: tempDir,
        env: {},
        now: new Date('2026-01-01T00:00:00Z'),
      }),
    ).resolves.toBe(FAKE_TOKEN);
    expect(hasAntigravityCredential({ homeDir: tempDir, env: {} })).toBe(true);
    expect(await fs.readFile(file, 'utf8')).toContain(FAKE_TOKEN);
  });

  it('reads the token object saved by Gemma without requiring its OAuth flow', async () => {
    await writeToken(
      {
        auth_method: 'consumer',
        token: {
          access_token: FAKE_TOKEN,
          refresh_token: 'fake-refresh-token',
          token_type: 'Bearer',
          expiry: '2099-01-01T00:00:00Z',
        },
      },
      path.join(tempDir, ANTIGRAVITY_TOKEN_FILE),
    );

    await expect(
      readAntigravityAccessToken({
        homeDir: tempDir,
        env: {},
        now: new Date('2026-01-01T00:00:00Z'),
      }),
    ).resolves.toBe(FAKE_TOKEN);
  });

  it('accepts an explicit token without reading the file', async () => {
    const file = await writeToken({ token: { access_token: 'file-token' } });
    await expect(
      readAntigravityAccessToken({
        accessToken: `Bearer ${FAKE_TOKEN}`,
        credentialsFile: file,
      }),
    ).resolves.toBe(FAKE_TOKEN);
  });

  it('rejects an expired token without exposing its value', async () => {
    const file = await writeToken({
      token: { access_token: FAKE_TOKEN, expiry: '2000-01-01T00:00:00Z' },
    });

    let error: unknown;
    try {
      await readAntigravityAccessToken({
        credentialsFile: file,
        now: new Date('2026-01-01T00:00:00Z'),
      });
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toMatch(/expired/);
    expect((error as Error).message).not.toContain(FAKE_TOKEN);
  });

  it.each([
    ['invalid JSON', '{not json'],
    ['missing token object', JSON.stringify({ access_token: FAKE_TOKEN })],
    [
      'missing access token',
      JSON.stringify({ token: { expiry: '2099-01-01T00:00:00Z' } }),
    ],
  ])(
    'rejects %s without reading or writing credentials',
    async (_name, body) => {
      const file = path.join(tempDir, 'bad-token.json');
      await fs.writeFile(file, body, 'utf8');
      await expect(
        readAntigravityAccessToken({ credentialsFile: file }),
      ).rejects.toThrow();
    },
  );

  it('rejects whitespace and control characters in tokens', () => {
    expect(() => normalizeAntigravityAccessToken('bad token')).toThrow(
      /invalid/,
    );
    expect(() => normalizeAntigravityAccessToken('bad\ntoken')).toThrow(
      /invalid/,
    );
  });

  it('reports a missing default file without a sign-in or refresh hint', async () => {
    await expect(
      readAntigravityAccessToken({ homeDir: tempDir, env: {} }),
    ).rejects.toThrow(/No Antigravity access token was found/);
    expect(hasAntigravityCredential({ homeDir: tempDir, env: {} })).toBe(false);
  });

  it('discovers alternate directories and excludes temporary or backup files', async () => {
    const defaultFile = await writeToken(
      { token: { access_token: FAKE_TOKEN } },
      path.join(tempDir, ANTIGRAVITY_TOKEN_FILE),
    );
    const alternateFile = await writeToken(
      { token: { access_token: FAKE_TOKEN } },
      path.join(tempDir, '.gemini', 'agy', 'antigravity-oauth-token-alt'),
    );
    const customDirectory = path.join(tempDir, 'custom-tokens');
    const customFile = await writeToken(
      { token: { access_token: FAKE_TOKEN } },
      path.join(customDirectory, 'antigravity-oauth-token-custom'),
    );
    await writeToken(
      { token: { access_token: 'fake-temporary-token' } },
      path.join(customDirectory, 'antigravity-oauth-token.tmp-123'),
    );
    await writeToken(
      { token: { access_token: 'fake-backup-token' } },
      path.join(customDirectory, 'antigravity-oauth-token.bak-123'),
    );
    const options = {
      homeDir: tempDir,
      env: { MIRA_ANTIGRAVITY_TOKEN_DIR: customDirectory },
    };

    expect(getAntigravityCredentialPaths(options)).toEqual(
      [defaultFile, alternateFile, customFile].sort(),
    );
    await expect(readAntigravityAccessToken(options)).resolves.toBe(FAKE_TOKEN);
  });

  it('honors a custom token filename mask', async () => {
    const customDirectory = path.join(tempDir, 'custom-tokens');
    const matchingFile = await writeToken(
      { token: { access_token: FAKE_TOKEN } },
      path.join(customDirectory, 'mira-token.json'),
    );
    await writeToken(
      { token: { access_token: 'fake-other-token' } },
      path.join(customDirectory, 'antigravity-oauth-token.json'),
    );
    const options = {
      homeDir: tempDir,
      env: {
        MIRA_ANTIGRAVITY_TOKEN_DIR: customDirectory,
        MIRA_ANTIGRAVITY_TOKEN_MASK: 'mira-token*',
      },
    };

    expect(getAntigravityCredentialPaths(options)).toEqual([matchingFile]);
    await expect(readAntigravityAccessToken(options)).resolves.toBe(FAKE_TOKEN);
  });

  it('validates endpoint overrides without embedding credentials in URLs', () => {
    expect(resolveAntigravityBaseUrl('https://example.test/', {})).toBe(
      'https://example.test',
    );
    expect(
      resolveAntigravityBaseUrl(undefined, {
        CODE_ASSIST_ENDPOINT: 'https://override.test',
      }),
    ).toBe('https://override.test');
    expect(() =>
      validateAntigravityBaseUrl('https://user:pass@example.test'),
    ).toThrow(/must not contain credentials/);
    expect(() => validateAntigravityBaseUrl('http://example.test')).toThrow(
      /must use HTTPS/,
    );
    expect(validateAntigravityBaseUrl('http://127.0.0.1:1234')).toBe(
      'http://127.0.0.1:1234',
    );
  });
});
