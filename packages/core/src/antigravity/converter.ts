/**
 * @license
 * Copyright 2026 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import type {
  GenerateContentResponse,
  Content,
  ContentListUnion,
  ContentUnion,
  CountTokensParameters,
  FunctionCall,
  GenerateContentParameters,
  GroundingMetadata,
  Part,
  PartUnion,
} from '@google/genai';
import {
  fromGenerateContentResponse,
  toGenerateContentRequest,
  type CaGenerateContentResponse,
} from '../code_assist/converter.js';
import {
  AntigravityError,
  AntigravityProtocolError,
  type AntigravityModel,
  type AntigravityModelCatalog,
  type AntigravityRequestType,
} from './types.js';

export type AntigravityJsonObject = Record<string, unknown>;

export interface AntigravityGenerateContentEnvelope {
  project: string;
  requestId: string;
  request: AntigravityJsonObject;
  model: string;
  userAgent: 'antigravity';
  requestType: AntigravityRequestType;
}

function isRecord(value: unknown): value is AntigravityJsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stringProperty(
  record: AntigravityJsonObject,
  key: string,
): string | undefined {
  const value = record[key];
  return typeof value === 'string' ? value : undefined;
}

function numberProperty(
  record: AntigravityJsonObject,
  key: string,
): number | undefined {
  const value = record[key];
  return typeof value === 'number' ? value : undefined;
}

function booleanProperty(
  record: AntigravityJsonObject,
  key: string,
): boolean | undefined {
  const value = record[key];
  return typeof value === 'boolean' ? value : undefined;
}

function isPart(value: ContentUnion): value is PartUnion {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    !('parts' in value) &&
    !('role' in value)
  );
}

function toAntigravityPart(part: PartUnion): Part {
  return typeof part === 'string' ? { text: part } : { ...part };
}

function toAntigravityContent(content: ContentUnion): Content {
  if (Array.isArray(content)) {
    return { role: 'user', parts: content.map(toAntigravityPart) };
  }
  if (typeof content === 'string') {
    return { role: 'user', parts: [{ text: content }] };
  }
  if (isPart(content)) {
    return { role: 'user', parts: [toAntigravityPart(content)] };
  }
  return {
    ...content,
    parts: (content.parts ?? [])
      .filter((part) => part != null)
      .map(toAntigravityPart),
  };
}

/** Convert contents without rewriting thought parts or thought signatures. */
export function toAntigravityContents(contents: ContentListUnion): Content[] {
  return Array.isArray(contents)
    ? contents.map(toAntigravityContent)
    : [toAntigravityContent(contents)];
}

export function normalizeAntigravityModelId(model: string): string {
  return model.trim().replace(/^models\//, '');
}

function requiredModel(model: string | undefined): string {
  const value = model?.trim();
  if (!value) {
    throw new AntigravityError(
      'Antigravity requires a non-empty model identifier.',
    );
  }
  return value;
}

/** Build the native Antigravity GenerateContent envelope. */
export function toAntigravityGenerateContentRequest(
  req: GenerateContentParameters,
  project: string,
  requestId: string,
  requestType: AntigravityRequestType = 'agent',
  modelOverride?: string,
): AntigravityGenerateContentEnvelope {
  if (!project.trim()) {
    throw new AntigravityError(
      'Antigravity requires a Google Cloud project before generation.',
    );
  }
  const converted = toGenerateContentRequest(req, '', project);
  const convertedRequest: unknown = converted.request;
  if (!isRecord(convertedRequest)) {
    throw new AntigravityProtocolError(
      'Could not convert the Antigravity generation request.',
    );
  }
  const nested = { ...convertedRequest };
  // Code Assist session, credit, and safety fields are not part of the
  // Antigravity request envelope used by the reference client.
  delete nested['session_id'];
  delete nested['safetySettings'];
  if (requestType === 'web_search') {
    nested['toolConfig'] = {
      ...(isRecord(nested['toolConfig']) ? nested['toolConfig'] : {}),
      includeServerSideToolInvocations: true,
    };
  }
  nested['contents'] = toAntigravityContents(req.contents);
  if (req.config?.systemInstruction) {
    nested['systemInstruction'] = {
      ...toAntigravityContent(req.config.systemInstruction),
      role: 'user',
    };
  }
  return {
    project,
    requestId,
    request: nested,
    model: normalizeAntigravityModelId(
      requiredModel(modelOverride ?? req.model),
    ),
    userAgent: 'antigravity',
    requestType,
  };
}

export function toAntigravityCountTokensRequest(
  req: CountTokensParameters,
): AntigravityJsonObject {
  const model = normalizeAntigravityModelId(requiredModel(req.model));
  return {
    request: {
      model: `models/${model}`,
      contents: toAntigravityContents(req.contents),
    },
  };
}

function errorFromEnvelope(error: unknown): AntigravityError {
  const record = isRecord(error) ? error : {};
  const message =
    stringProperty(record, 'message') ??
    'The Antigravity RPC returned an error.';
  const status =
    numberProperty(record, 'status') ?? numberProperty(record, 'code');
  const code =
    stringProperty(record, 'code') ?? stringProperty(record, 'status');
  return new AntigravityError(message, { status, code });
}

/** Convert wrapped or top-level Antigravity responses to GenAI responses. */
export function fromAntigravityEnvelope(
  value: unknown,
): GenerateContentResponse {
  if (!isRecord(value)) {
    throw new AntigravityProtocolError(
      'Antigravity returned a non-object JSON response.',
    );
  }
  if (value['error'] !== undefined && value['error'] !== null) {
    throw errorFromEnvelope(value['error']);
  }

  const nested = value['response'];
  if (nested !== undefined && nested !== null && !isRecord(nested)) {
    throw new AntigravityProtocolError(
      'Antigravity returned an invalid response envelope.',
    );
  }
  if (isRecord(nested) && nested['error'] !== undefined) {
    throw errorFromEnvelope(nested['error']);
  }
  const response = isRecord(nested)
    ? nested
    : {
        candidates: value['candidates'],
        automaticFunctionCallingHistory:
          value['automaticFunctionCallingHistory'],
        promptFeedback: value['promptFeedback'],
        usageMetadata: value['usageMetadata'],
        modelVersion: value['modelVersion'],
      };
  if (
    !isRecord(nested) &&
    !Array.isArray(response['candidates']) &&
    response['usageMetadata'] === undefined &&
    response['promptFeedback'] === undefined
  ) {
    // Empty heartbeat-like events are valid SSE input and produce an empty
    // response rather than being mistaken for generated content.
    return fromGenerateContentResponse({
      response: { candidates: [] },
      traceId: stringProperty(value, 'traceId'),
    });
  }
  return fromGenerateContentResponse({
    response: response as CaGenerateContentResponse['response'],
    traceId: stringProperty(value, 'traceId'),
  });
}

function modelIdFromObject(value: AntigravityJsonObject): string | undefined {
  for (const key of [
    'catalogId',
    'catalogID',
    'modelId',
    'modelID',
    'id',
    'slug',
    'model',
    'name',
  ]) {
    const candidate = stringProperty(value, key);
    if (candidate?.trim()) {
      return normalizeAntigravityModelId(candidate);
    }
  }
  return undefined;
}

function displayNameFromObject(
  value: AntigravityJsonObject,
): string | undefined {
  for (const key of ['displayName', 'display_name', 'label', 'title', 'name']) {
    const candidate = stringProperty(value, key);
    if (candidate?.trim()) {
      return candidate.trim();
    }
  }
  return undefined;
}

function optionalNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? value
    : undefined;
}

function modelFromObject(
  value: AntigravityJsonObject,
  fallbackId?: string,
): AntigravityModel | undefined {
  if (value['isInternal'] === true) {
    return undefined;
  }
  const id = fallbackId ?? modelIdFromObject(value);
  if (!id) {
    return undefined;
  }
  const displayName = displayNameFromObject(value);
  const supportsImages =
    booleanProperty(value, 'supportsImages') ??
    booleanProperty(value, 'vision');
  const supportsThinking = booleanProperty(value, 'supportsThinking');
  const description = stringProperty(value, 'description');
  const vertexModelId = stringProperty(value, 'vertexModelId');
  return {
    id,
    ...(displayName ? { displayName } : {}),
    ...(description ? { description } : {}),
    ...(supportsImages !== undefined ? { supportsImages } : {}),
    ...(supportsThinking !== undefined ? { supportsThinking } : {}),
    ...(optionalNumber(value['inputTokenLimit']) !== undefined
      ? { maxTokens: optionalNumber(value['inputTokenLimit']) }
      : {}),
    ...(optionalNumber(value['outputTokenLimit']) !== undefined
      ? { maxOutputTokens: optionalNumber(value['outputTokenLimit']) }
      : {}),
    ...(vertexModelId ? { vertexModelId } : {}),
  };
}

function decodeModelItems(payload: unknown): AntigravityModel[] {
  const result: AntigravityModel[] = [];
  if (Array.isArray(payload)) {
    for (const item of payload) {
      if (typeof item === 'string') {
        const id = normalizeAntigravityModelId(item);
        if (id) result.push({ id });
      } else if (isRecord(item)) {
        const model = modelFromObject(item);
        if (model) result.push(model);
      }
    }
    return result;
  }
  if (isRecord(payload)) {
    for (const [key, item] of Object.entries(payload)) {
      const fallbackId = normalizeAntigravityModelId(key);
      if (isRecord(item)) {
        const model = modelFromObject(item, fallbackId);
        if (model) result.push(model);
      } else if (fallbackId) {
        result.push({ id: fallbackId });
      }
    }
  }
  return result;
}

function normalizeIds(value: unknown): string[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) {
    throw new AntigravityProtocolError(
      'Antigravity returned an invalid webSearchModelIds value.',
    );
  }
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const id = normalizeAntigravityModelId(item);
    if (id && !seen.has(id)) {
      seen.add(id);
      result.push(id);
    }
  }
  return result;
}

/** Parse the account-advertised model catalog without inventing model IDs. */
export function parseAntigravityModelCatalog(
  value: unknown,
): AntigravityModelCatalog {
  if (!isRecord(value)) {
    throw new AntigravityProtocolError(
      'Antigravity returned an invalid model catalog.',
    );
  }
  if (value['error'] !== undefined && value['error'] !== null) {
    throw errorFromEnvelope(value['error']);
  }
  const catalog = isRecord(value['response']) ? value['response'] : value;
  if (catalog['error'] !== undefined && catalog['error'] !== null) {
    throw errorFromEnvelope(catalog['error']);
  }
  let payload: unknown;
  for (const key of [
    'models',
    'modelInfos',
    'availableModels',
    'availableModelInfos',
  ]) {
    if (catalog[key] !== undefined) {
      payload = catalog[key];
      break;
    }
  }
  if (payload === undefined) {
    throw new AntigravityProtocolError(
      'Antigravity model catalog contained no model list.',
    );
  }
  const models = decodeModelItems(payload);
  const seen = new Set<string>();
  const uniqueModels = models.filter((model) => {
    if (seen.has(model.id)) return false;
    seen.add(model.id);
    return true;
  });
  const defaultValue =
    catalog['defaultAgentModelId'] ?? catalog['default_agent_model_id'];
  return {
    models: uniqueModels,
    ...(typeof defaultValue === 'string' && defaultValue.trim()
      ? { defaultAgentModelId: normalizeAntigravityModelId(defaultValue) }
      : {}),
    webSearchModelIds: normalizeIds(
      catalog['webSearchModelIds'] ?? catalog['web_search_model_ids'],
    ),
  };
}

function mergeFunctionCall(
  existing: FunctionCall,
  incoming: FunctionCall,
): FunctionCall {
  return {
    ...existing,
    ...incoming,
    id: incoming.id || existing.id,
    name: incoming.name || existing.name,
    args: { ...existing.args, ...incoming.args },
    partialArgs: [
      ...(existing.partialArgs ?? []),
      ...(incoming.partialArgs ?? []),
    ],
    willContinue: incoming.willContinue ?? existing.willContinue,
  };
}

/** Merge repeated provider function-call fragments by ID or part index. */
export function mergeAntigravityFunctionCallParts(parts: Part[]): Part[] {
  const merged: Part[] = [];
  const byId = new Map<string, number>();
  const byPartIndex = new Map<number, number>();
  parts.forEach((part, partIndex) => {
    const call = part.functionCall;
    if (!call) {
      merged.push(part);
      return;
    }
    const existingIndex = call.id
      ? byId.get(call.id)
      : byPartIndex.get(partIndex);
    if (existingIndex === undefined) {
      const index = merged.length;
      merged.push({ ...part, functionCall: { ...call } });
      if (call.id) byId.set(call.id, index);
      else byPartIndex.set(partIndex, index);
      return;
    }
    const existing = merged[existingIndex];
    if (existing?.functionCall) {
      existing.functionCall = mergeFunctionCall(existing.functionCall, call);
      if (part.thoughtSignature) {
        existing.thoughtSignature = part.thoughtSignature;
      }
    }
  });
  return merged;
}

export function mergeAntigravityGroundingMetadata(
  current: GroundingMetadata | undefined,
  incoming: GroundingMetadata | undefined,
): GroundingMetadata | undefined {
  if (!current) return incoming;
  if (!incoming) return current;
  const chunks = [...(current.groundingChunks ?? [])];
  const seen = new Set(
    chunks.map((chunk) => chunk.web?.uri ?? JSON.stringify(chunk)),
  );
  for (const chunk of incoming.groundingChunks ?? []) {
    const key = chunk.web?.uri ?? JSON.stringify(chunk);
    if (!seen.has(key)) {
      chunks.push(chunk);
      seen.add(key);
    }
  }
  return {
    ...current,
    ...incoming,
    webSearchQueries: [
      ...new Set([
        ...(current.webSearchQueries ?? []),
        ...(incoming.webSearchQueries ?? []),
      ]),
    ],
    groundingChunks: chunks,
    groundingSupports: [
      ...(current.groundingSupports ?? []),
      ...(incoming.groundingSupports ?? []),
    ],
    searchEntryPoint: incoming.searchEntryPoint ?? current.searchEntryPoint,
  };
}
