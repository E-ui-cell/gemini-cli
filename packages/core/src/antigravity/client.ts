/**
 * @license
 * Copyright 2026 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import { randomUUID } from 'node:crypto';
import * as readline from 'node:readline';
import { Readable } from 'node:stream';
import {
  GenerateContentResponse,
  type Candidate,
  type CountTokensParameters,
  type CountTokensResponse,
  type EmbedContentParameters,
  type EmbedContentResponse,
  type GenerateContentParameters,
  type GroundingMetadata,
  type Part,
} from '@google/genai';
import type { GaxiosOptions } from 'gaxios';
import type { ContentGenerator } from '../core/contentGenerator.js';
import type { LlmRole } from '../telemetry/llmRole.js';
import {
  ANTIGRAVITY_API_VERSION,
  normalizeAntigravityAccessToken,
  resolveAntigravityBaseUrl,
} from './credentials.js';
import {
  fromAntigravityEnvelope,
  mergeAntigravityFunctionCallParts,
  mergeAntigravityGroundingMetadata,
  parseAntigravityModelCatalog,
  toAntigravityCountTokensRequest,
  toAntigravityGenerateContentRequest,
} from './converter.js';
import { AntigravityTokenClient } from './tokenClient.js';
import {
  AntigravityError,
  AntigravityProtocolError,
  redactAntigravitySensitiveText,
  type AntigravityModelCatalog,
  type AntigravityRequestType,
} from './types.js';

const ANTIGRAVITY_CLIENT_METADATA = JSON.stringify({
  ideType: 'ANTIGRAVITY',
  platform: 'PLATFORM_UNSPECIFIED',
  pluginType: 'GEMINI',
});
const ANTIGRAVITY_API_CLIENT = 'google-cloud-sdk vscode_cloudshelleditor/0.1';

export interface AntigravityHttpOptions {
  headers?: Record<string, string>;
}

export interface AntigravityServerOptions {
  accessToken: string;
  /** Draft endpoint override; production use remains gated by C1/C5. */
  baseUrl?: string;
  projectId?: string;
  httpOptions?: AntigravityHttpOptions;
  fetchImplementation?: GaxiosOptions['fetchImplementation'];
  requestIdFactory?: () => string;
}

function stringProperty(value: unknown, key: string): string | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const property = value[key];
  return typeof property === 'string' ? property : undefined;
}

function numberProperty(value: unknown, key: string): number | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const property = value[key];
  return typeof property === 'number' ? property : undefined;
}

function cloneResponse(
  response: GenerateContentResponse,
): GenerateContentResponse {
  return Object.assign(new GenerateContentResponse(), response);
}

function responseHasCandidateOutput(candidate: Candidate): boolean {
  return !!(
    candidate.content?.parts?.length ||
    candidate.groundingMetadata ||
    candidate.citationMetadata ||
    candidate.finishReason ||
    candidate.finishMessage ||
    candidate.safetyRatings?.length ||
    candidate.urlContextMetadata ||
    candidate.tokenCount
  );
}

function responseHasGrounding(response: GenerateContentResponse): boolean {
  return (
    response.candidates?.some((candidate) => {
      const metadata = candidate.groundingMetadata;
      return !!(
        metadata?.webSearchQueries?.length ||
        metadata?.groundingChunks?.length ||
        metadata?.groundingSupports?.length ||
        metadata?.searchEntryPoint
      );
    }) ?? false
  );
}

function isGoogleSearchRequest(req: GenerateContentParameters): boolean {
  return (
    req.config?.tools?.some(
      (tool) => 'googleSearch' in tool || 'googleSearchRetrieval' in tool,
    ) ?? false
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Native Antigravity RPC content generator. It deliberately does not extend
 * CodeAssistServer: no OAuth client, quota refresh, experiments, or admin
 * requests are initialized by this provider.
 */
export class AntigravityContentGenerator implements ContentGenerator {
  private readonly client: AntigravityTokenClient;
  private readonly baseUrl: string;
  private readonly headers: Record<string, string>;
  private readonly accessToken: string;
  private readonly requestIdFactory: () => string;
  private projectId?: string;
  private projectPromise?: Promise<string>;
  private catalogPromise?: Promise<AntigravityModelCatalog>;

  constructor(options: AntigravityServerOptions) {
    this.accessToken = normalizeAntigravityAccessToken(options.accessToken);
    this.client = new AntigravityTokenClient(
      this.accessToken,
      options.fetchImplementation,
    );
    this.baseUrl = `${resolveAntigravityBaseUrl(options.baseUrl)}/${ANTIGRAVITY_API_VERSION}`;
    this.headers = {
      'User-Agent': 'antigravity',
      'X-Goog-Api-Client': ANTIGRAVITY_API_CLIENT,
      ...options.httpOptions?.headers,
      'Client-Metadata':
        options.httpOptions?.headers?.['Client-Metadata'] ??
        ANTIGRAVITY_CLIENT_METADATA,
    };
    this.projectId = options.projectId?.trim() || undefined;
    this.requestIdFactory =
      options.requestIdFactory ??
      (() => `agent-${randomUUID().replace(/-/g, '')}`);
  }

  getMethodUrl(method: string): string {
    return `${this.baseUrl}:${method}`;
  }

  private redactError(error: unknown): unknown {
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
    return error;
  }

  private async run<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (error) {
      throw this.redactError(error);
    }
  }

  private async requestPost<T>(
    method: string,
    body: object,
    signal?: AbortSignal,
  ): Promise<T> {
    const response = await this.client.request<T>({
      url: this.getMethodUrl(method),
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...this.headers,
      },
      responseType: 'json',
      body: JSON.stringify(body),
      signal,
      retryConfig: {
        retryDelay: 100,
        retry: 3,
        noResponseRetries: 3,
        httpMethodsToRetry: ['POST'],
        statusCodesToRetry: [
          [429, 429],
          [499, 499],
          [500, 599],
        ],
      },
    });
    return response.data;
  }

  private async requestStreamingPost(
    method: string,
    body: object,
    signal?: AbortSignal,
  ): Promise<AsyncGenerator<unknown>> {
    const response = await this.client.request<AsyncIterable<unknown>>({
      url: this.getMethodUrl(method),
      method: 'POST',
      params: { alt: 'sse' },
      headers: {
        'Content-Type': 'application/json',
        ...this.headers,
      },
      responseType: 'stream',
      body: JSON.stringify(body),
      signal,
      retry: false,
    });

    return (async function* (): AsyncGenerator<unknown> {
      const input = Readable.from(response.data);
      const lines = readline.createInterface({
        input,
        crlfDelay: Infinity,
      });
      let dataLines: string[] = [];

      function takeEvent(): { present: boolean; value?: unknown } {
        if (dataLines.length === 0) {
          return { present: false };
        }
        const text = dataLines.join('\n').trim();
        dataLines = [];
        if (!text || text === '[DONE]') {
          return { present: false };
        }
        try {
          const value: unknown = JSON.parse(text);
          return { present: true, value };
        } catch {
          throw new AntigravityProtocolError(
            'Antigravity returned malformed streaming data.',
          );
        }
      }

      try {
        for await (const line of lines) {
          if (line.startsWith('data:')) {
            dataLines.push(line.slice(5).trimStart());
          } else if (line === '') {
            const event = takeEvent();
            if (event.present) {
              yield event.value;
            }
          }
          // SSE comments, ids, and event names do not carry response data.
        }
        const event = takeEvent();
        if (event.present) {
          yield event.value;
        }
      } finally {
        lines.close();
      }
    })();
  }

  private async ensureProject(signal?: AbortSignal): Promise<string> {
    return this.run(async () => {
      if (signal?.aborted) {
        throw new AntigravityError('The Antigravity request was cancelled.');
      }
      if (this.projectId) {
        return this.projectId;
      }
      if (!this.projectPromise) {
        this.projectPromise = (async () => {
          const response = await this.requestPost<unknown>(
            'loadCodeAssist',
            {
              metadata: {
                ideType: 'ANTIGRAVITY',
                platform: 'PLATFORM_UNSPECIFIED',
                pluginType: 'GEMINI',
              },
            },
            signal,
          );
          if (!isRecord(response)) {
            throw new AntigravityProtocolError(
              'Antigravity project discovery returned an invalid response.',
            );
          }
          if (response['error']) {
            // Use the normal response converter to preserve RPC error details.
            fromAntigravityEnvelope(response);
          }
          const project =
            stringProperty(response, 'cloudaicompanionProject')?.trim() ?? '';
          if (!project) {
            throw new AntigravityError(
              'The Antigravity account did not provide cloudaicompanionProject. Set GOOGLE_CLOUD_PROJECT or GOOGLE_CLOUD_PROJECT_ID explicitly; no onboarding or OAuth login is performed.',
            );
          }
          this.projectId = project;
          return project;
        })().catch((error: unknown) => {
          this.projectPromise = undefined;
          throw error;
        });
      }
      const project = await this.projectPromise;
      if (signal?.aborted) {
        throw new AntigravityError('The Antigravity request was cancelled.');
      }
      return project;
    });
  }

  private convertResponse(value: unknown): GenerateContentResponse {
    try {
      return fromAntigravityEnvelope(value);
    } catch (error) {
      throw this.redactError(error);
    }
  }

  private async *convertStream(
    responses: AsyncGenerator<unknown>,
  ): AsyncGenerator<GenerateContentResponse> {
    try {
      for await (const response of responses) {
        yield this.convertResponse(response);
      }
    } catch (error) {
      throw this.redactError(error);
    }
  }

  async generateContent(
    req: GenerateContentParameters,
    _userPromptId: string,
    _role: LlmRole,
  ): Promise<GenerateContentResponse> {
    return this.run(async () => {
      const signal = req.config?.abortSignal;
      const project = await this.ensureProject(signal);
      const isSearch = isGoogleSearchRequest(req);
      if (isSearch) {
        const searchModels =
          (await this.listModels(signal)).webSearchModelIds ?? [];
        if (searchModels.length === 0) {
          throw new AntigravityProtocolError(
            'The Antigravity account did not advertise a web search model.',
          );
        }

        let lastError: unknown;
        for (const searchModel of searchModels) {
          try {
            const envelope = toAntigravityGenerateContentRequest(
              req,
              project,
              this.requestIdFactory(),
              'web_search',
              searchModel,
            );
            const response = this.convertResponse(
              await this.requestPost<unknown>(
                'generateContent',
                envelope,
                signal,
              ),
            );
            if (responseHasGrounding(response)) {
              return response;
            }
            lastError = new AntigravityProtocolError(
              `Antigravity web search model "${searchModel}" returned no grounding metadata.`,
            );
          } catch (error) {
            if (signal?.aborted) {
              throw error;
            }
            lastError = error;
          }
        }

        if (lastError) {
          throw lastError;
        }
        throw new AntigravityProtocolError(
          'Antigravity did not return usable Google Search grounding data.',
        );
      }
      const envelope = toAntigravityGenerateContentRequest(
        req,
        project,
        this.requestIdFactory(),
        'agent',
      );
      const response = await this.requestPost<unknown>(
        'generateContent',
        envelope,
        signal,
      );
      return this.convertResponse(response);
    });
  }

  async generateContentStream(
    req: GenerateContentParameters,
    _userPromptId: string,
    _role: LlmRole,
  ): Promise<AsyncGenerator<GenerateContentResponse>> {
    return this.run(async () => {
      const signal = req.config?.abortSignal;
      const project = await this.ensureProject(signal);
      const envelope = toAntigravityGenerateContentRequest(
        req,
        project,
        this.requestIdFactory(),
        'agent',
      );
      const responses = await this.requestStreamingPost(
        'streamGenerateContent',
        envelope,
        signal,
      );
      return this.mergeFunctionCallStream(this.convertStream(responses));
    });
  }

  async countTokens(req: CountTokensParameters): Promise<CountTokensResponse> {
    return this.run(async () => {
      const signal = req.config?.abortSignal;
      await this.ensureProject(signal);
      const response = await this.requestPost<unknown>(
        'countTokens',
        toAntigravityCountTokensRequest(req),
        signal,
      );
      const responseRecord = isRecord(response) ? response : {};
      const total =
        numberProperty(responseRecord, 'totalTokens') ??
        numberProperty(responseRecord['response'], 'totalTokens');
      if (typeof total !== 'number' || !Number.isFinite(total) || total < 0) {
        throw new AntigravityProtocolError(
          'Antigravity countTokens returned no valid totalTokens value.',
        );
      }
      return { totalTokens: total };
    });
  }

  async embedContent(
    _request: EmbedContentParameters,
  ): Promise<EmbedContentResponse> {
    throw new AntigravityError(
      'Antigravity embedContent is not supported by this draft provider.',
    );
  }

  /** Fetch only models advertised by the account catalog. */
  async listModels(signal?: AbortSignal): Promise<AntigravityModelCatalog> {
    return this.run(async () => {
      if (!this.catalogPromise) {
        this.catalogPromise = (async () => {
          const project = await this.ensureProject(signal);
          const response = await this.requestPost<unknown>(
            'fetchAvailableModels',
            { project },
            signal,
          );
          return parseAntigravityModelCatalog(response);
        })().catch((error: unknown) => {
          this.catalogPromise = undefined;
          throw error;
        });
      }
      return this.catalogPromise;
    });
  }

  async listModelIds(signal?: AbortSignal): Promise<string[]> {
    return (await this.listModels(signal)).models.map((model) => model.id);
  }

  /** Merge fragmented function calls while preserving text and metadata. */
  private async *mergeFunctionCallStream(
    stream: AsyncGenerator<GenerateContentResponse>,
  ): AsyncGenerator<GenerateContentResponse> {
    const pendingCalls: Part[] = [];
    let lastResponse: GenerateContentResponse | undefined;
    let grounding: GroundingMetadata | undefined;

    for await (const response of stream) {
      lastResponse = response;
      let sawCall = false;
      const candidates = response.candidates?.map((candidate) => {
        const parts = candidate.content?.parts ?? [];
        const nonCallParts = parts.filter((part) => !part.functionCall);
        if (nonCallParts.length !== parts.length) {
          sawCall = true;
          pendingCalls.push(...parts.filter((part) => part.functionCall));
        }
        return {
          ...candidate,
          ...(candidate.content
            ? {
                content: { ...candidate.content, parts: nonCallParts },
              }
            : {}),
        };
      });
      for (const candidate of response.candidates ?? []) {
        grounding = mergeAntigravityGroundingMetadata(
          grounding,
          candidate.groundingMetadata,
        );
      }
      if (!sawCall) {
        yield response;
        continue;
      }
      const outputCandidates = candidates?.filter(responseHasCandidateOutput);
      if (outputCandidates?.length) {
        const output = cloneResponse(response);
        output.candidates = outputCandidates;
        yield output;
      }
    }

    if (pendingCalls.length === 0) {
      return;
    }
    const finalResponse = cloneResponse(
      lastResponse ?? new GenerateContentResponse(),
    );
    const previousCandidate = lastResponse?.candidates?.[0];
    finalResponse.candidates = [
      {
        ...previousCandidate,
        content: {
          role: previousCandidate?.content?.role ?? 'model',
          parts: mergeAntigravityFunctionCallParts(pendingCalls),
        },
        ...(grounding ? { groundingMetadata: grounding } : {}),
      },
    ];
    yield finalResponse;
  }
}

// Keep the request type visible to callers implementing native RPC adapters.
export type { AntigravityRequestType };
