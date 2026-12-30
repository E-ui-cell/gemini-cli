/**
 * @license
 * Copyright 2026 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it, vi } from 'vitest';
import { AntigravityTokenClient } from './tokenClient.js';

const FAKE_TOKEN = 'fake-transport-token-123';
const LOCAL_URL = 'http://127.0.0.1:65535/v1internal:fake';

function requestHeaders(input: RequestInfo | URL, init?: RequestInit): Headers {
  return new Headers(
    init?.headers ?? (input instanceof Request ? input.headers : undefined),
  );
}

describe('AntigravityTokenClient', () => {
  it('adds only a bearer token and refuses redirect forwarding', async () => {
    let capturedInput: RequestInfo | URL | undefined;
    let capturedInit: RequestInit | undefined;
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        capturedInput = input;
        capturedInit = init;
        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      },
    );
    const client = new AntigravityTokenClient(
      FAKE_TOKEN,
      fetchMock as typeof fetch,
    );

    const response = await client.request<{ ok: boolean }>({
      url: LOCAL_URL,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        authorization: 'Bearer wrong-value',
      },
      body: '{}',
      redirect: 'follow',
    });

    expect(response.data).toEqual({ ok: true });
    expect(String(capturedInput)).toBe(LOCAL_URL);
    const headers = requestHeaders(capturedInput!, capturedInit);
    expect(headers.get('authorization')).toBe(`Bearer ${FAKE_TOKEN}`);
    expect(headers.get('content-type')).toBe('application/json');
    expect(capturedInit?.redirect).toBe('manual');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('redacts tokens from errors, headers, URLs, and causes', async () => {
    const fetchMock = vi.fn(async () => {
      throw new Error(`network failed for ${FAKE_TOKEN}`);
    });
    const client = new AntigravityTokenClient(
      FAKE_TOKEN,
      fetchMock as typeof fetch,
    );

    let error: unknown;
    try {
      await client.request({
        url: `${LOCAL_URL}?token=${FAKE_TOKEN}`,
        method: 'POST',
        headers: { authorization: `Bearer ${FAKE_TOKEN}` },
        body: '{}',
        retry: false,
      });
    } catch (caught) {
      error = caught;
    }

    expect(error).toBeInstanceOf(Error);
    const transportError = error as Error & {
      config?: { headers?: Headers; url?: string };
      cause?: unknown;
    };
    expect(transportError.message).not.toContain(FAKE_TOKEN);
    expect(String(transportError.cause ?? '')).not.toContain(FAKE_TOKEN);
    const headers = transportError.config?.headers;
    if (headers instanceof Headers) {
      expect(headers.get('authorization')).toBe('[redacted]');
    }
    expect(transportError.config?.url).not.toContain(FAKE_TOKEN);
  });
});
