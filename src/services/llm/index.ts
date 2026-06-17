/**
 * services/llm/index.ts — provider factory for Lily.
 *
 * Call getLLMProvider() to get the correct LLMProvider instance based on
 * config or an explicit override. Results are cached per (provider, model) pair.
 */
import type { LLMProvider } from './types.js';
import { OpenAIProvider } from './openai.js';
import { AnthropicProvider } from './anthropic.js';
import { BedrockProvider } from './bedrock.js';
import { LocalProvider } from './local.js';
import { config } from '../../config.js';

export type { LLMProvider, LLMResponse, LLMStreamChunk, ChatMessage, ToolDefinition, ToolCall, MessageRole } from './types.js';

const cache = new Map<string, LLMProvider>();

export function getLLMProvider(
  provider?: 'openai' | 'anthropic' | 'bedrock' | 'local',
  model?: string,
): LLMProvider {
  const resolvedProvider = provider ?? config.defaultProvider;
  const resolvedModel = model ?? config.defaultModel;
  const key = `${resolvedProvider}:${resolvedModel}`;

  if (cache.has(key)) return cache.get(key)!;

  let instance: LLMProvider;
  switch (resolvedProvider) {
    case 'local':
      instance = new LocalProvider(resolvedModel);
      break;
    case 'anthropic':
      instance = new AnthropicProvider(resolvedModel);
      break;
    case 'bedrock':
      instance = new BedrockProvider(resolvedModel);
      break;
    case 'openai':
    default:
      instance = new OpenAIProvider(resolvedModel);
      break;
  }

  cache.set(key, instance);
  return instance;
}
