/**
 * @license
 * Copyright 2026 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import {
  ThinkingLevel,
  type GenerateContentParameters,
  type Part,
} from '@google/genai';
import {
  fromAntigravityEnvelope,
  mergeAntigravityFunctionCallParts,
  mergeAntigravityGroundingMetadata,
  parseAntigravityModelCatalog,
  toAntigravityGenerateContentRequest,
} from './converter.js';
import { AntigravityError } from './types.js';

const request: GenerateContentParameters = {
  model: 'fake-model',
  contents: [{ role: 'user', parts: [{ text: 'hello' }] }],
  config: {
    systemInstruction: {
      role: 'user',
      parts: [{ text: 'system instruction' }],
    },
  },
};

describe('Antigravity converter', () => {
  it('builds the native generation envelope without Code Assist fields', () => {
    const envelope = toAntigravityGenerateContentRequest(
      request,
      'fake-project',
      'fake-request-id',
    );

    expect(envelope).toMatchObject({
      project: 'fake-project',
      requestId: 'fake-request-id',
      model: 'fake-model',
      userAgent: 'antigravity',
      requestType: 'agent',
    });
    expect(envelope.request).toMatchObject({
      contents: [{ role: 'user', parts: [{ text: 'hello' }] }],
      systemInstruction: {
        role: 'user',
        parts: [{ text: 'system instruction' }],
      },
    });
    expect(envelope.request).not.toHaveProperty('session_id');
    expect(envelope.request).not.toHaveProperty('safetySettings');
  });

  it('normalizes model aliases in generation requests', () => {
    const envelope = toAntigravityGenerateContentRequest(
      request,
      'fake-project',
      'fake-request-id',
      'agent',
      'models/fake-alias',
    );

    expect(envelope.model).toBe('fake-alias');
  });

  it('preserves reasoning effort in the Antigravity request config', () => {
    const envelope = toAntigravityGenerateContentRequest(
      {
        ...request,
        config: {
          ...request.config,
          thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
        },
      },
      'fake-project',
      'fake-request-id',
    );

    expect(envelope.request).toMatchObject({
      generationConfig: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
      },
    });
  });

  it('converts wrapped and top-level generation responses', () => {
    const candidate = {
      content: { role: 'model', parts: [{ text: 'response' }] },
    };
    const wrapped = fromAntigravityEnvelope({
      traceId: 'fake-trace',
      response: {
        candidates: [candidate],
        usageMetadata: { totalTokenCount: 3 },
      },
    });
    const topLevel = fromAntigravityEnvelope({ candidates: [candidate] });

    expect(wrapped.responseId).toBe('fake-trace');
    expect(wrapped.candidates?.[0]?.content?.parts?.[0]?.text).toBe('response');
    expect(wrapped.usageMetadata?.totalTokenCount).toBe(3);
    expect(topLevel.candidates?.[0]?.content?.parts?.[0]?.text).toBe(
      'response',
    );
  });

  it('preserves RPC error status and retryability', () => {
    let error: unknown;
    try {
      fromAntigravityEnvelope({
        error: {
          code: 429,
          message: 'fake quota error',
          status: 'RESOURCE_EXHAUSTED',
        },
      });
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(AntigravityError);
    expect((error as AntigravityError).status).toBe(429);
    expect((error as AntigravityError).retryable).toBe(true);
  });

  it('rejects malformed and nested error envelopes', () => {
    expect(() => fromAntigravityEnvelope(null)).toThrow(/non-object/);
    expect(() =>
      fromAntigravityEnvelope({
        response: { error: { message: 'fake nested error' } },
      }),
    ).toThrow(/fake nested error/);
  });

  it('parses only account-advertised model catalog entries', () => {
    const catalog = parseAntigravityModelCatalog({
      models: {
        'models/fake-model': {
          displayName: 'Fake model',
          supportsImages: true,
          inputTokenLimit: 100,
          outputTokenLimit: 50,
        },
        'fake-other': { displayName: 'Other model' },
      },
      defaultAgentModelId: 'models/fake-model',
      webSearchModelIds: ['models/fake-search-model'],
    });

    expect(catalog.models.map((model) => model.id)).toEqual([
      'fake-model',
      'fake-other',
    ]);
    expect(catalog.models[0]).toMatchObject({
      displayName: 'Fake model',
      supportsImages: true,
      maxTokens: 100,
      maxOutputTokens: 50,
    });
    expect(catalog.defaultAgentModelId).toBe('fake-model');
    expect(catalog.webSearchModelIds).toEqual(['fake-search-model']);
  });

  it('supports wrapped catalogs and rejects malformed capabilities', () => {
    expect(
      parseAntigravityModelCatalog({
        response: { models: [{ id: 'fake-model' }] },
      }).models,
    ).toEqual([{ id: 'fake-model' }]);
    expect(() =>
      parseAntigravityModelCatalog({
        models: [],
        webSearchModelIds: 'not-an-array',
      }),
    ).toThrow(/webSearchModelIds/);
    expect(() =>
      parseAntigravityModelCatalog({ error: { message: 'no' } }),
    ).toThrow(/no/);
  });

  it('merges fragmented function calls and deduplicates grounding chunks', () => {
    const parts: Part[] = [
      {
        functionCall: {
          id: 'fake-call',
          name: 'fake_tool',
          args: { first: 1 },
        },
      },
      {
        functionCall: {
          id: 'fake-call',
          name: 'fake_tool',
          args: { second: 2 },
        },
      },
    ];
    const merged = mergeAntigravityFunctionCallParts(parts);
    expect(merged).toHaveLength(1);
    expect(merged[0]?.functionCall?.args).toEqual({ first: 1, second: 2 });

    const first = mergeAntigravityGroundingMetadata(
      { groundingChunks: [{ web: { uri: 'https://example.test' } }] },
      {
        groundingChunks: [
          { web: { uri: 'https://example.test' } },
          { web: { uri: 'https://example.test/other' } },
        ],
        webSearchQueries: ['fake query'],
      },
    );
    expect(first?.groundingChunks).toHaveLength(2);
    expect(first?.webSearchQueries).toEqual(['fake query']);
  });
});
