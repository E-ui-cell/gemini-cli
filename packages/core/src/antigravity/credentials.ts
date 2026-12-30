/**
 * @license
 * Copyright 2026 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import { existsSync, readdirSync, promises as fs } from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { AntigravityCredentialError, AntigravityError } from './types.js';

/** The read-only token location used by the reference Antigravity client. */
export const ANTIGRAVITY_TOKEN_FILE =
  '.gemini/antigravity-cli/antigravity-oauth-token';
export const ANTIGRAVITY_DEFAULT_ENDPOINT =
  'https://daily-cloudcode-pa.googleapis.com';
export const ANTIGRAVITY_API_VERSION = 'v1internal';
export const ANTIGRAVITY_DEFAULT_TOKEN_MASK = 'antigravity-oauth-token*';

const MAX_CREDENTIAL_FILE_BYTES = 1024 * 1024;
const MAX_ACCESS_TOKEN_LENGTH = 16_384;

export interface AntigravityCredentialOptions {
  /** An explicitly supplied token. It takes precedence over the token file. */
  accessToken?: string;
  /** An explicit read-only token file. No other file is used when set. */
  credentialsFile?: string;
  /** Primarily useful for isolated tests. */
  homeDir?: string;
  /** Primarily useful for deterministic expiry tests. */
  now?: Date;
  /** Primarily useful for isolated discovery tests. */
  env?: Record<string, string | undefined>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stringProperty(value: unknown, key: string): string | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const property = value[key];
  return typeof property === 'string' ? property : undefined;
}

function errorCode(error: unknown): unknown {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    return error.code;
  }
  return undefined;
}

function homeDirectory(options: AntigravityCredentialOptions): string {
  return options.homeDir ?? os.homedir();
}

function environment(
  options: AntigravityCredentialOptions,
): Record<string, string | undefined> {
  return options.env ?? process.env;
}

/** Return the single approved default token path, or an explicit override. */
export function getAntigravityCredentialPath(
  options: AntigravityCredentialOptions = {},
): string {
  if (options.credentialsFile?.trim()) {
    return path.resolve(options.credentialsFile.trim());
  }
  return path.join(homeDirectory(options), ANTIGRAVITY_TOKEN_FILE);
}

function tokenMask(options: AntigravityCredentialOptions): string {
  const configured =
    environment(options)['MIRA_ANTIGRAVITY_TOKEN_MASK']?.trim();
  return configured || ANTIGRAVITY_DEFAULT_TOKEN_MASK;
}

function matchesTokenMask(name: string, mask: string): boolean {
  let pattern = '^';
  for (const character of mask) {
    if (character === '*') {
      pattern += '.*';
    } else if (character === '?') {
      pattern += '.';
    } else {
      pattern += character.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&');
    }
  }
  return new RegExp(`${pattern}$`, 'i').test(name);
}

function isTemporaryOrBackupFile(name: string): boolean {
  return /\.(?:tmp|bak)(?:-|$)/i.test(name);
}

function tokenDirectories(options: AntigravityCredentialOptions): string[] {
  const home = homeDirectory(options);
  const directories = [
    path.dirname(getAntigravityCredentialPath(options)),
    path.join(home, '.gemini', 'agy'),
    environment(options)['MIRA_ANTIGRAVITY_TOKEN_DIR']?.trim(),
  ].filter((directory): directory is string => Boolean(directory?.trim()));
  return Array.from(
    new Set(directories.map((directory) => path.resolve(directory))),
  ).sort();
}

/**
 * Discover existing token files without reading their contents. Explicit files
 * are handled separately so a missing explicit path is never silently ignored.
 */
export function getAntigravityCredentialPaths(
  options: AntigravityCredentialOptions = {},
): string[] {
  if (options.credentialsFile?.trim()) {
    const file = getAntigravityCredentialPath(options);
    return existsSync(file) ? [file] : [];
  }

  const mask = tokenMask(options);
  const files = new Set<string>();
  for (const directory of tokenDirectories(options)) {
    try {
      const directoryEntries = readdirSync(directory, { withFileTypes: true });
      for (const entry of directoryEntries) {
        if (
          entry.isFile() &&
          matchesTokenMask(entry.name, mask) &&
          !isTemporaryOrBackupFile(entry.name)
        ) {
          files.add(path.join(directory, entry.name));
        }
      }
    } catch {
      // Missing or unreadable discovery directories are equivalent to no file.
    }
  }
  return Array.from(files).sort();
}

/** Check for an explicit token or a discovered token file without reading it. */
export function hasAntigravityCredential(
  options: AntigravityCredentialOptions = {},
): boolean {
  if (options.accessToken?.trim()) {
    return true;
  }
  if (options.credentialsFile?.trim()) {
    return existsSync(getAntigravityCredentialPath(options));
  }
  return getAntigravityCredentialPaths(options).length > 0;
}

/** Normalize a token without ever including its value in an error. */
export function normalizeAntigravityAccessToken(token: string): string {
  const value = token
    .trim()
    .replace(/^Bearer\s+/i, '')
    .trim();
  if (!value) {
    throw new AntigravityCredentialError(
      'Antigravity authentication requires an access token. Provide the existing token file or an explicit token. No sign-in or token refresh is performed.',
    );
  }
  if (
    /[\r\n\0]/.test(value) ||
    /\s/.test(value) ||
    value.length > MAX_ACCESS_TOKEN_LENGTH
  ) {
    throw new AntigravityCredentialError(
      'The supplied Antigravity access token is invalid. Provide one bearer token without whitespace or control characters.',
    );
  }
  return value;
}

function tokenFromCredentialJson(value: unknown): {
  token: string;
  expiry?: unknown;
} {
  if (!isRecord(value) || !isRecord(value['token'])) {
    throw new AntigravityCredentialError(
      'The Antigravity token file does not contain the expected token object.',
    );
  }
  const token = value['token'];
  const accessToken = stringProperty(token, 'access_token');
  if (accessToken === undefined) {
    throw new AntigravityCredentialError(
      'The Antigravity token file contains no access token.',
    );
  }
  return {
    token: accessToken,
    expiry: token['expiry'],
  };
}

function checkExpiry(expiry: unknown, now: Date): void {
  if (expiry === undefined || expiry === null || expiry === '') {
    return;
  }
  if (typeof expiry !== 'string') {
    throw new AntigravityCredentialError(
      'The Antigravity token file contains an invalid token expiry.',
    );
  }
  const expiresAt = new Date(expiry);
  if (Number.isNaN(expiresAt.getTime())) {
    throw new AntigravityCredentialError(
      'The Antigravity token file contains an invalid token expiry.',
    );
  }
  if (expiresAt.getTime() <= now.getTime()) {
    throw new AntigravityCredentialError(
      'The Antigravity access token is expired. Provide a fresh token; automatic token refresh is not performed.',
    );
  }
}

async function readTokenFile(file: string, now: Date): Promise<string> {
  let contents: string;
  try {
    contents = await fs.readFile(file, 'utf8');
  } catch (error) {
    if (errorCode(error) === 'ENOENT') {
      throw error;
    }
    throw new AntigravityCredentialError(
      'The Antigravity token file could not be read.',
      { cause: error },
    );
  }
  if (Buffer.byteLength(contents, 'utf8') > MAX_CREDENTIAL_FILE_BYTES) {
    throw new AntigravityCredentialError(
      'The Antigravity token file is too large.',
    );
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(contents);
  } catch {
    throw new AntigravityCredentialError(
      'The Antigravity token file is not valid JSON.',
    );
  }
  const { token, expiry } = tokenFromCredentialJson(parsed);
  checkExpiry(expiry, now);
  return normalizeAntigravityAccessToken(token);
}

function missingCredentialError(cause?: unknown): AntigravityCredentialError {
  return new AntigravityCredentialError(
    'No Antigravity access token was found in the approved token locations. No sign-in or token refresh is performed.',
    cause === undefined ? {} : { cause },
  );
}

/**
 * Read an existing access token without refreshing, writing, or validating it
 * over the network. Explicit tokens and files take priority over discovery.
 */
export async function readAntigravityAccessToken(
  options: AntigravityCredentialOptions = {},
): Promise<string> {
  if (options.accessToken !== undefined) {
    if (!options.accessToken.trim()) {
      throw new AntigravityCredentialError(
        'The supplied Antigravity access token is empty.',
      );
    }
    return normalizeAntigravityAccessToken(options.accessToken);
  }

  if (options.credentialsFile?.trim()) {
    try {
      return await readTokenFile(
        getAntigravityCredentialPath(options),
        options.now ?? new Date(),
      );
    } catch (error) {
      if (errorCode(error) === 'ENOENT') {
        throw missingCredentialError(error);
      }
      throw error;
    }
  }

  const files = getAntigravityCredentialPaths(options);
  if (files.length === 0) {
    throw missingCredentialError();
  }
  let firstError: unknown;
  for (const file of files) {
    try {
      return await readTokenFile(file, options.now ?? new Date());
    } catch (error) {
      firstError ??= error;
    }
  }
  throw firstError === undefined ? missingCredentialError() : firstError;
}

/** Validate a custom endpoint without including its value in errors. */
export function validateAntigravityBaseUrl(baseUrl: string): string {
  let parsed: URL;
  try {
    parsed = new URL(baseUrl);
  } catch {
    throw new AntigravityError('Invalid Antigravity endpoint URL.');
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new AntigravityError(
      'The Antigravity endpoint must not contain credentials, a query, or a fragment.',
    );
  }
  const loopback =
    parsed.hostname === 'localhost' ||
    parsed.hostname === '127.0.0.1' ||
    parsed.hostname === '[::1]';
  if (
    parsed.protocol !== 'https:' &&
    !(parsed.protocol === 'http:' && loopback)
  ) {
    throw new AntigravityError(
      'The Antigravity endpoint must use HTTPS (loopback HTTP is reserved for local contract tests).',
    );
  }
  return baseUrl.replace(/\/+$/, '');
}

/** Resolve the draft endpoint; the production contract remains under C1. */
export function resolveAntigravityBaseUrl(
  explicit?: string,
  env: Record<string, string | undefined> = process.env,
): string {
  const value =
    explicit?.trim() ||
    env['CODE_ASSIST_ENDPOINT']?.trim() ||
    ANTIGRAVITY_DEFAULT_ENDPOINT;
  return validateAntigravityBaseUrl(value);
}
