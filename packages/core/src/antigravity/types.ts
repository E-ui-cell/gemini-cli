/**
 * @license
 * Copyright 2026 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

/** Error type for local credential and Antigravity RPC failures. */
export class AntigravityError extends Error {
  readonly status?: number;
  readonly code?: string;

  constructor(
    message: string,
    options: { status?: number; code?: string; cause?: unknown } = {},
  ) {
    super(message);
    this.name = 'AntigravityError';
    this.status = options.status;
    this.code = options.code;
    if (options.cause !== undefined) {
      this.cause = options.cause;
    }
  }

  get retryable(): boolean {
    return (
      this.status === 429 ||
      this.status === 499 ||
      (this.status !== undefined && this.status >= 500) ||
      this.code === 'RESOURCE_EXHAUSTED' ||
      this.code === 'UNAVAILABLE'
    );
  }
}

export class AntigravityCredentialError extends AntigravityError {
  constructor(message: string, options: { cause?: unknown } = {}) {
    super(message, options);
    this.name = 'AntigravityCredentialError';
  }
}

export class AntigravityProtocolError extends AntigravityError {
  constructor(message: string, options: { cause?: unknown } = {}) {
    super(message, options);
    this.name = 'AntigravityProtocolError';
  }
}

export type AntigravityRequestType = 'agent' | 'web_search';

export interface AntigravityModel {
  id: string;
  displayName?: string;
  description?: string;
  supportsImages?: boolean;
  supportsThinking?: boolean;
  maxTokens?: number;
  maxOutputTokens?: number;
  vertexModelId?: string;
}

export interface AntigravityModelCatalog {
  models: AntigravityModel[];
  defaultAgentModelId?: string;
  /** Undefined means the account did not advertise this capability. */
  webSearchModelIds?: string[];
}

/** Remove a bearer token and common token-bearing text from diagnostics. */
export function redactAntigravitySensitiveText(
  value: string,
  secrets: readonly string[] = [],
): string {
  let redacted = value;
  for (const secret of secrets) {
    if (secret) {
      redacted = redacted.split(secret).join('[redacted]');
    }
  }
  return redacted
    .replace(/Bearer\s+[^\s,;]+/gi, 'Bearer [redacted]')
    .replace(
      /((?:access[_-]?token|refresh[_-]?token|api[_-]?key)\s*[:=]\s*)[^\s,;]+/gi,
      '$1[redacted]',
    )
    .slice(0, 500);
}
