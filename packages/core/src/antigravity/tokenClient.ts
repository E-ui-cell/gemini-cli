/**
 * @license
 * Copyright 2026 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import { Gaxios, type GaxiosOptions, type GaxiosPromise } from 'gaxios';
import { redactAntigravitySensitiveText } from './types.js';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function redactValue(
  value: unknown,
  token: string,
  seen: WeakSet<object>,
): unknown {
  if (typeof value === 'string') {
    return redactAntigravitySensitiveText(value, [token]);
  }
  if (typeof value !== 'object' || value === null || seen.has(value)) {
    return value;
  }
  if (value instanceof Error) {
    value.message = redactAntigravitySensitiveText(value.message, [token]);
    if (value.stack) {
      value.stack = redactAntigravitySensitiveText(value.stack, [token]);
    }
    return value;
  }
  if (typeof Headers !== 'undefined' && value instanceof Headers) {
    for (const key of Array.from(value.keys())) {
      if (/^(authorization|authentication|proxy-authorization)$/i.test(key)) {
        value.set(key, '[redacted]');
      } else {
        value.set(
          key,
          redactAntigravitySensitiveText(value.get(key) ?? '', [token]),
        );
      }
    }
    return value;
  }
  if (value instanceof URL) {
    return redactAntigravitySensitiveText(value.href, [token]);
  }
  if (value instanceof URLSearchParams) {
    for (const key of Array.from(value.keys())) {
      value.set(
        key,
        redactAntigravitySensitiveText(value.get(key) ?? '', [token]),
      );
    }
    return value;
  }
  seen.add(value);
  if (Array.isArray(value)) {
    for (let index = 0; index < value.length; index++) {
      value[index] = redactValue(value[index], token, seen);
    }
    return value;
  }
  if (!isRecord(value)) {
    return value;
  }
  for (const [key, child] of Object.entries(value)) {
    if (/^(authorization|authentication|proxy-authorization)$/i.test(key)) {
      value[key] = '[redacted]';
    } else {
      value[key] = redactValue(child, token, seen);
    }
  }
  return value;
}

/**
 * A Code Assist transport that adds only a bearer token. It deliberately has
 * no OAuth client, refresh callback, token persistence, or token endpoint.
 */
export class AntigravityTokenClient {
  private readonly gaxios: Gaxios;

  constructor(
    private readonly accessToken: string,
    fetchImplementation?: GaxiosOptions['fetchImplementation'],
  ) {
    this.gaxios = new Gaxios(
      fetchImplementation ? { fetchImplementation } : undefined,
    );
  }

  request<T>(options: GaxiosOptions): GaxiosPromise<T> {
    const headers = new Headers(options.headers);
    headers.set('Authorization', `Bearer ${this.accessToken}`);
    const requestOptions: GaxiosOptions = {
      ...options,
      headers,
      // Never forward the bearer token to a redirect target.
      redirect: 'manual',
    };
    return this.gaxios.request<T>(requestOptions).catch((error: unknown) => {
      throw this.sanitizeError(error);
    });
  }

  private sanitizeError(error: unknown): unknown {
    if (error instanceof Error) {
      error.message = redactAntigravitySensitiveText(error.message, [
        this.accessToken,
      ]);
      if (error.stack) {
        error.stack = redactAntigravitySensitiveText(error.stack, [
          this.accessToken,
        ]);
      }
    }
    if (!isRecord(error)) {
      return error;
    }
    const seen = new WeakSet<object>();
    for (const key of ['config', 'response', 'cause'] as const) {
      const value = error[key];
      if (isRecord(value)) {
        error[key] = redactValue(value, this.accessToken, seen);
      }
    }
    return error;
  }
}
