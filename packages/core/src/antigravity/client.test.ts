/**
 * @license
 * Copyright 2026 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it, vi } from 'vitest';
import type {
  CountTokensParameters,
  GenerateContentParameters,
} from '@google/genai';
import { LlmRole } from '../telemetry/llmRole.js';
import { AntigravityContentGenerator } from './client.js';
import { AntigravityProtocolError } from './types.js';

const FAKE_TOKEN = 'fake-provider-token-123';
const BASE_URL = 'http://127.0.0.1:65535';

interface CapturedCall {
  url: string;
  headers: Headers;
  body: string;
  init?: RequestInit;
}

function jsonResponse(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function sseResponse(events: unknown[]): Response {
  const text = events
    .map((event) => `data: ${JSON.stringify(event)}\n\n`)
    .join('');
  return new Response(
    new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(text));
        controller.close();
      },
    }),
    { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
  );
}

function makeFetch(
  handler: (call: CapturedCall) => Response | Promise<Response>,
) {
  const calls: CapturedCall[] = [];
  const fetchMock = vi.fn(
    async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      const url =
        typeof input === 'string'
          ? input
          : input instanceof URL
            ? input.href
            : input.url;
      const headers = new Headers(
        init?.headers ?? (input instanceof Request ? input.headers : undefined),
      );
      const body =
        typeof init?.body === 'string'
          ? init.body
          : input instanceof Request
            ? await input.clone().text()
            : '';
      const call = { url, headers, body, init };
      calls.push(call);
      return handler(call);
    },
  );
  return { calls, fetchMock: fetchMock as typeof fetch };
}

function makeProvider(fetchMock: typeof fetch, projectId?: string) {
  return new AntigravityContentGenerator({
    accessToken: FAKE_TOKEN,
    baseUrl: BASE_URL,
    projectId,
    fetchImplementation: fetchMock,
    requestIdFactory: () => 'fake-request-id',
  });
}

function generationRequest(
  abortSignal?: AbortSignal,
): GenerateContentParameters {
  return {
    model: 'fake-model',
    contents: [{ role: 'user', parts: [{ text: 'hello' }] }],
    config: abortSignal ? { abortSignal } : undefined,
  };
}

async function collect<T>(stream: AsyncGenerator<T>): Promise<T[]> {
  const values: T[] = [];
  for await (const value of stream) {
    values.push(value);
  }
  return values;
}

describe('AntigravityContentGenerator mocked contract', () => {
  it('sends a bearer-authenticated native unary envelope', async () => {
    const { calls, fetchMock } = makeFetch(() =>
      jsonResponse({
        response: {
          candidates: [
            { content: { role: 'model', parts: [{ text: 'response' }] } },
          ],
        },
      }),
    );
    const provider = makeProvider(fetchMock, 'fake-project');

    const response = await provider.generateContent(
      generationRequest(),
      'fake-prompt-id',
      LlmRole.MAIN,
    );

    expect(response.candidates?.[0]?.content?.parts?.[0]?.text).toBe(
      'response',
    );
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe(`${BASE_URL}/v1internal:generateContent`);
    expect(calls[0]?.headers.get('authorization')).toBe(`Bearer ${FAKE_TOKEN}`);
    expect(calls[0]?.headers.get('x-goog-api-client')).toBe(
      'google-cloud-sdk vscode_cloudshelleditor/0.1',
    );
    const envelope = JSON.parse(calls[0]?.body ?? '{}');
    expect(envelope).toMatchObject({
      project: 'fake-project',
      requestId: 'fake-request-id',
      model: 'fake-model',
      userAgent: 'antigravity',
      requestType: 'agent',
    });
    expect(envelope.request.contents).toEqual([
      { role: 'user', parts: [{ text: 'hello' }] },
    ]);
  });

  it('uses the account search model and web_search request type for Google Search', async () => {
    const { calls, fetchMock } = makeFetch((call) => {
      if (call.url.endsWith(':fetchAvailableModels')) {
        return jsonResponse({
          models: { 'fake-agent-model': {} },
          webSearchModelIds: ['models/fake-search-model'],
        });
      }
      if (call.url.endsWith(':generateContent')) {
        return jsonResponse({
          response: {
            candidates: [
              {
                content: {
                  role: 'model',
                  parts: [{ text: 'Search result from Antigravity.' }],
                },
                groundingMetadata: {
                  groundingChunks: [
                    { web: { uri: 'https://example.test', title: 'Example' } },
                  ],
                },
              },
            ],
          },
        });
      }
      throw new Error(`Unexpected URL: ${call.url}`);
    });
    const provider = makeProvider(fetchMock, 'fake-project');
    const request = generationRequest();
    request.config = { tools: [{ googleSearch: {} }] };

    const response = await provider.generateContent(
      request,
      'fake-prompt-id',
      LlmRole.UTILITY_TOOL,
    );

    expect(response.candidates?.[0]?.content?.parts?.[0]?.text).toBe(
      'Search result from Antigravity.',
    );
    expect(calls.map((call) => call.url)).toEqual([
      `${BASE_URL}/v1internal:fetchAvailableModels`,
      `${BASE_URL}/v1internal:generateContent`,
    ]);
    expect(JSON.parse(calls[1]?.body ?? '{}')).toMatchObject({
      model: 'fake-search-model',
      requestType: 'web_search',
      request: {
        tools: [{ googleSearch: {} }],
        toolConfig: { includeServerSideToolInvocations: true },
      },
    });
  });

  it('tries the next advertised search model when one returns no grounding', async () => {
    const { calls, fetchMock } = makeFetch((call) => {
      if (call.url.endsWith(':fetchAvailableModels')) {
        return jsonResponse({
          models: {},
          webSearchModelIds: ['first-search-model', 'backup-search-model'],
        });
      }
      if (call.url.endsWith(':generateContent')) {
        const request = JSON.parse(call.body);
        const model = request.model;
        return jsonResponse({
          response: {
            candidates: [
              {
                content: {
                  role: 'model',
                  parts: [{ text: `Response from ${model}` }],
                },
                ...(model === 'backup-search-model'
                  ? {
                      groundingMetadata: {
                        groundingChunks: [
                          {
                            web: {
                              uri: 'https://example.test/grounded',
                              title: 'Grounded',
                            },
                          },
                        ],
                      },
                    }
                  : {}),
              },
            ],
          },
        });
      }
      throw new Error(`Unexpected URL: ${call.url}`);
    });
    const provider = makeProvider(fetchMock, 'fake-project');
    const request = generationRequest();
    request.config = { tools: [{ googleSearch: {} }] };

    const response = await provider.generateContent(
      request,
      'fake-prompt-id',
      LlmRole.UTILITY_TOOL,
    );

    expect(
      response.candidates?.[0]?.groundingMetadata?.groundingChunks,
    ).toHaveLength(1);
    expect(
      calls
        .filter((call) => call.url.endsWith(':generateContent'))
        .map((call) => JSON.parse(call.body).model),
    ).toEqual(['first-search-model', 'backup-search-model']);
  });

  it('fails instead of returning an empty-looking success without grounding metadata', async () => {
    const { fetchMock } = makeFetch((call) => {
      if (call.url.endsWith(':fetchAvailableModels')) {
        return jsonResponse({
          models: {},
          webSearchModelIds: ['fake-search-model'],
        });
      }
      if (call.url.endsWith(':generateContent')) {
        return jsonResponse({
          response: {
            candidates: [
              {
                content: {
                  role: 'model',
                  parts: [{ text: 'unverified response' }],
                },
              },
            ],
          },
        });
      }
      throw new Error(`Unexpected URL: ${call.url}`);
    });
    const provider = makeProvider(fetchMock, 'fake-project');
    const request = generationRequest();
    request.config = { tools: [{ googleSearch: {} }] };

    await expect(
      provider.generateContent(request, 'fake-prompt-id', LlmRole.UTILITY_TOOL),
    ).rejects.toThrow(/returned no grounding metadata/);
  });

  it('fails clearly when an account advertises no web search model', async () => {
    const { calls, fetchMock } = makeFetch((call) => {
      if (call.url.endsWith(':fetchAvailableModels')) {
        return jsonResponse({ models: { 'fake-agent-model': {} } });
      }
      throw new Error(`Unexpected URL: ${call.url}`);
    });
    const provider = makeProvider(fetchMock, 'fake-project');
    const request = generationRequest();
    request.config = { tools: [{ googleSearch: {} }] };

    await expect(
      provider.generateContent(request, 'fake-prompt-id', LlmRole.UTILITY_TOOL),
    ).rejects.toThrow(/did not advertise a web search model/);
    expect(calls.map((call) => call.url)).toEqual([
      `${BASE_URL}/v1internal:fetchAvailableModels`,
    ]);
  });

  it('discovers the project and reads the advertised model catalog', async () => {
    const { calls, fetchMock } = makeFetch((call) => {
      if (call.url.endsWith(':loadCodeAssist')) {
        return jsonResponse({ cloudaicompanionProject: 'fake-project' });
      }
      if (call.url.endsWith(':fetchAvailableModels')) {
        return jsonResponse({
          models: {
            'fake-model': { displayName: 'Fake model' },
            'fake-other': { displayName: 'Other model' },
          },
          webSearchModelIds: ['fake-search-model'],
        });
      }
      throw new Error(`Unexpected URL: ${call.url}`);
    });
    const provider = makeProvider(fetchMock);

    await expect(provider.listModelIds()).resolves.toEqual([
      'fake-model',
      'fake-other',
    ]);
    expect(calls.map((call) => call.url)).toEqual([
      `${BASE_URL}/v1internal:loadCodeAssist`,
      `${BASE_URL}/v1internal:fetchAvailableModels`,
    ]);
    expect(JSON.parse(calls[0]?.body ?? '{}')).toEqual({
      metadata: {
        ideType: 'ANTIGRAVITY',
        platform: 'PLATFORM_UNSPECIFIED',
        pluginType: 'GEMINI',
      },
    });
    expect(JSON.parse(calls[1]?.body ?? '{}')).toEqual({
      project: 'fake-project',
    });
    expect(
      calls.every(
        (call) =>
          !call.url.includes('oauth2.googleapis.com') &&
          !call.url.includes('accounts.google.com'),
      ),
    ).toBe(true);
  });

  it('parses wrapped and top-level SSE events', async () => {
    const { calls, fetchMock } = makeFetch(() =>
      sseResponse([
        {
          response: {
            candidates: [
              { content: { role: 'model', parts: [{ text: 'Hello' }] } },
            ],
          },
        },
        {
          candidates: [
            { content: { role: 'model', parts: [{ text: ' world' }] } },
          ],
        },
      ]),
    );
    const provider = makeProvider(fetchMock, 'fake-project');

    const stream = await provider.generateContentStream(
      generationRequest(),
      'fake-prompt-id',
      LlmRole.MAIN,
    );
    const responses = await collect(stream);

    expect(
      responses.map(
        (response) => response.candidates?.[0]?.content?.parts?.[0]?.text,
      ),
    ).toEqual(['Hello', ' world']);
    expect(calls[0]?.url).toBe(
      `${BASE_URL}/v1internal:streamGenerateContent?alt=sse`,
    );
  });

  it('merges fragmented function calls and grounding metadata', async () => {
    const { fetchMock } = makeFetch(() =>
      sseResponse([
        {
          response: {
            candidates: [
              {
                content: {
                  role: 'model',
                  parts: [
                    {
                      functionCall: {
                        id: 'fake-call',
                        name: 'fake_tool',
                        args: { first: 1 },
                      },
                    },
                  ],
                },
                groundingMetadata: {
                  groundingChunks: [{ web: { uri: 'https://example.test' } }],
                },
              },
            ],
          },
        },
        {
          response: {
            candidates: [
              {
                content: {
                  role: 'model',
                  parts: [
                    {
                      functionCall: {
                        id: 'fake-call',
                        name: 'fake_tool',
                        args: { second: 2 },
                      },
                    },
                  ],
                },
                groundingMetadata: {
                  groundingChunks: [
                    { web: { uri: 'https://example.test' } },
                    { web: { uri: 'https://example.test/other' } },
                  ],
                },
              },
            ],
          },
        },
        {
          response: {
            candidates: [
              { content: { role: 'model', parts: [{ text: 'done' }] } },
            ],
          },
        },
      ]),
    );
    const provider = makeProvider(fetchMock, 'fake-project');
    const stream = await provider.generateContentStream(
      generationRequest(),
      'fake-prompt-id',
      LlmRole.MAIN,
    );

    const responses = await collect(stream);
    const finalResponse = responses.at(-1);
    expect(
      finalResponse?.candidates?.[0]?.content?.parts?.[0]?.functionCall,
    ).toMatchObject({
      id: 'fake-call',
      name: 'fake_tool',
      args: { first: 1, second: 2 },
    });
    expect(
      finalResponse?.candidates?.[0]?.groundingMetadata?.groundingChunks,
    ).toHaveLength(2);
  });

  it('rejects malformed SSE without logging its contents', async () => {
    const { fetchMock } = makeFetch(
      () =>
        new Response('data: {not-json}\n\n', {
          status: 200,
          headers: { 'Content-Type': 'text/event-stream' },
        }),
    );
    const provider = makeProvider(fetchMock, 'fake-project');
    const stream = await provider.generateContentStream(
      generationRequest(),
      'fake-prompt-id',
      LlmRole.MAIN,
    );

    await expect(collect(stream)).rejects.toBeInstanceOf(
      AntigravityProtocolError,
    );
  });

  it('retries transient RPC failures through the mocked transport', async () => {
    let attempts = 0;
    const { calls, fetchMock } = makeFetch(() => {
      attempts += 1;
      return attempts < 3
        ? jsonResponse({ error: { message: 'fake temporary failure' } }, 500)
        : jsonResponse({ response: { candidates: [] } });
    });
    const provider = makeProvider(fetchMock, 'fake-project');

    await expect(
      provider.generateContent(
        generationRequest(),
        'fake-prompt-id',
        LlmRole.MAIN,
      ),
    ).resolves.toMatchObject({ candidates: [] });
    expect(calls).toHaveLength(3);
  });

  it('honors an already-aborted signal without making a request', async () => {
    const { calls, fetchMock } = makeFetch(() => jsonResponse({}));
    const provider = makeProvider(fetchMock, 'fake-project');
    const controller = new AbortController();
    controller.abort();

    await expect(
      provider.generateContent(
        generationRequest(controller.signal),
        'fake-prompt-id',
        LlmRole.MAIN,
      ),
    ).rejects.toThrow(/cancelled/);
    expect(calls).toHaveLength(0);
  });

  it('redacts fake tokens from RPC failures', async () => {
    const { fetchMock } = makeFetch(() =>
      jsonResponse({ error: { message: `fake failure ${FAKE_TOKEN}` } }, 400),
    );
    const provider = makeProvider(fetchMock, 'fake-project');

    let error: unknown;
    try {
      await provider.generateContent(
        generationRequest(),
        'fake-prompt-id',
        LlmRole.MAIN,
      );
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).not.toContain(FAKE_TOKEN);
  });

  it('converts a mocked countTokens response', async () => {
    const { calls, fetchMock } = makeFetch(() =>
      jsonResponse({ totalTokens: 42 }),
    );
    const provider = makeProvider(fetchMock, 'fake-project');
    const request: CountTokensParameters = {
      model: 'fake-model',
      contents: [{ role: 'user', parts: [{ text: 'hello' }] }],
    };

    await expect(provider.countTokens(request)).resolves.toEqual({
      totalTokens: 42,
    });
    expect(JSON.parse(calls[0]?.body ?? '{}')).toEqual({
      request: {
        model: 'models/fake-model',
        contents: [{ role: 'user', parts: [{ text: 'hello' }] }],
      },
    });
  });

  it('does not silently accept a missing countTokens value', async () => {
    const { fetchMock } = makeFetch(() => jsonResponse({}));
    const provider = makeProvider(fetchMock, 'fake-project');
    const request: CountTokensParameters = {
      model: 'fake-model',
      contents: 'hello',
    };

    await expect(provider.countTokens(request)).rejects.toThrow(/totalTokens/);
  });
});
