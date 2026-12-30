/**
 * @license
 * Copyright 2026 Google LLC
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import { AuthType, ModelConfigService } from '@google/gemini-cli-core';
import { createMockCommandContext } from '../../test-utils/mockCommandContext.js';
import { MessageType } from '../types.js';
import { thinkingCommand } from './thinkingCommand.js';
import type { CommandContext } from './types.js';

describe('thinkingCommand', () => {
  function makeContext(
    model: string,
    authType: AuthType | string = AuthType.ANTIGRAVITY,
  ) {
    const context = createMockCommandContext();
    const modelConfigService = new ModelConfigService({
      aliases: {},
      overrides: [],
    });
    context.services.agentContext = {
      config: {
        getModel: () => model,
        getContentGeneratorConfig: () => ({ authType }),
        getModelConfigService: () => modelConfigService,
      },
    } as unknown as NonNullable<CommandContext['services']['agentContext']>;
    return { context, modelConfigService };
  }

  it('sets LOW thinking level for a Gemini 3 model for the session', async () => {
    const { context, modelConfigService } = makeContext('gemini-3-pro');

    await thinkingCommand.action?.(context, 'low');

    expect(
      modelConfigService.getResolvedConfig({ model: 'gemini-3-pro' })
        .generateContentConfig.thinkingConfig,
    ).toEqual({ thinkingLevel: 'LOW' });
    expect(context.ui.addItem).toHaveBeenCalledWith(
      expect.objectContaining({
        type: MessageType.INFO,
        text: expect.stringContaining('set to low'),
      }),
    );
  });

  it('sets a low thinking budget for a Gemini 2.5 model', async () => {
    const { context, modelConfigService } = makeContext('gemini-2.5-pro');

    await thinkingCommand.action?.(context, 'low');

    expect(
      modelConfigService.getResolvedConfig({ model: 'gemini-2.5-pro' })
        .generateContentConfig.thinkingConfig,
    ).toEqual({ thinkingBudget: 1024 });
  });

  it('resets the current model override to its default', async () => {
    const { context, modelConfigService } = makeContext('gemini-3-pro');

    await thinkingCommand.action?.(context, 'high');
    await thinkingCommand.action?.(context, 'default');

    expect(
      modelConfigService.getResolvedConfig({ model: 'gemini-3-pro' })
        .generateContentConfig.thinkingConfig,
    ).toBeUndefined();
  });

  it('does not change settings for non-Antigravity sessions', async () => {
    const { context, modelConfigService } = makeContext(
      'gemini-3-pro',
      AuthType.USE_GEMINI,
    );

    await thinkingCommand.action?.(context, 'low');

    expect(
      modelConfigService.getResolvedConfig({ model: 'gemini-3-pro' })
        .generateContentConfig.thinkingConfig,
    ).toBeUndefined();
    expect(context.ui.addItem).toHaveBeenCalledWith(
      expect.objectContaining({ type: MessageType.ERROR }),
    );
  });

  it('suggests effort values as completion candidates', async () => {
    await expect(
      thinkingCommand.completion?.(createMockCommandContext(), ''),
    ).resolves.toEqual(['low', 'high', 'default']);
  });
});
