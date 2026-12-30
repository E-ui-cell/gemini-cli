/**
 * @license
 * Copyright 2026 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import { ThinkingLevel } from '@google/genai';
import {
  AuthType,
  DEFAULT_THINKING_MODE,
  type ModelConfigOverride,
} from '@google/gemini-cli-core';
import {
  type CommandContext,
  CommandKind,
  type SlashCommand,
} from './types.js';
import { MessageType } from '../types.js';

type ThinkingEffort = 'low' | 'high' | 'default';

function thinkingConfigForModel(
  model: string,
  effort: Exclude<ThinkingEffort, 'default'>,
): NonNullable<
  ModelConfigOverride['modelConfig']['generateContentConfig']
>['thinkingConfig'] {
  if (/^gemini-3(?:\.|-)/i.test(model)) {
    return {
      thinkingLevel: effort === 'low' ? ThinkingLevel.LOW : ThinkingLevel.HIGH,
    };
  }
  if (/^gemini-2\.5(?:\.|-)/i.test(model)) {
    return { thinkingBudget: effort === 'low' ? 1024 : DEFAULT_THINKING_MODE };
  }
  return undefined;
}

export const thinkingCommand: SlashCommand = {
  name: 'thinking',
  description:
    'Set per-session reasoning effort for the current Antigravity model. Usage: /thinking <low|high|default>',
  kind: CommandKind.BUILT_IN,
  autoExecute: true,
  action: async (context: CommandContext, args: string) => {
    const config = context.services.agentContext?.config;
    if (!config) {
      context.ui.addItem({
        type: MessageType.ERROR,
        text: 'Reasoning effort is unavailable because the session is not initialized.',
      });
      return;
    }
    if (config.getContentGeneratorConfig().authType !== AuthType.ANTIGRAVITY) {
      context.ui.addItem({
        type: MessageType.ERROR,
        text: 'The /thinking command currently applies only to Antigravity models.',
      });
      return;
    }

    const effort = args.trim().toLowerCase();
    if (effort !== 'low' && effort !== 'high' && effort !== 'default') {
      context.ui.addItem({
        type: MessageType.ERROR,
        text: 'Usage: /thinking <low|high|default>',
      });
      return;
    }

    const model = config.getModel();
    const overrideId = `session-thinking:${model}`;
    const modelConfigService = config.getModelConfigService();
    if (effort === 'default') {
      modelConfigService.clearRuntimeModelOverride(overrideId);
      context.ui.addItem({
        type: MessageType.INFO,
        text: `Reasoning effort reset to the model default for ${model}.`,
      });
      return;
    }

    const thinkingConfig = thinkingConfigForModel(model, effort);
    if (!thinkingConfig) {
      context.ui.addItem({
        type: MessageType.ERROR,
        text: `Reasoning effort controls are not available for Antigravity model "${model}".`,
      });
      return;
    }

    modelConfigService.registerRuntimeModelOverride({
      id: overrideId,
      match: { model },
      modelConfig: { generateContentConfig: { thinkingConfig } },
    });
    context.ui.addItem({
      type: MessageType.INFO,
      text: `Reasoning effort set to ${effort} for ${model} for this session.`,
    });
  },
  completion: async (_context: CommandContext, partialArg: string) =>
    ['low', 'high', 'default'].filter((effort) =>
      effort.startsWith(partialArg.toLowerCase()),
    ),
};
