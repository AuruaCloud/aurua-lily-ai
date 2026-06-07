/**
 * services/llm/anthropic.ts — Anthropic Claude provider for Hazel.
 *
 * Wraps @anthropic-ai/sdk to conform to the LLMProvider interface.
 * Supports Claude 3.5 Sonnet, Claude 3 Opus, and claude-3-haiku.
 * Note: Anthropic does not expose an embedding model; embed() delegates to OpenAI.
 */
import Anthropic from '@anthropic-ai/sdk';
import type {
  LLMProvider,
  LLMResponse,
  LLMStreamChunk,
  ChatMessage,
  ToolDefinition,
  ToolCall,
} from './types.js';
import { config } from '../../config.js';
import { OpenAIProvider } from './openai.js';

const MAX_TOKENS = 8192;

export class AnthropicProvider implements LLMProvider {
  readonly model: string;
  private readonly client: Anthropic;
  // Anthropic has no embedding API — we delegate to OpenAI for vector memory.
  private readonly embedder: OpenAIProvider;

  constructor(model = 'claude-3-5-sonnet-20241022') {
    this.model = model;
    this.client = new Anthropic({ apiKey: config.anthropicApiKey });
    this.embedder = new OpenAIProvider('text-embedding-3-small');
  }

  async complete(messages: ChatMessage[], tools?: ToolDefinition[]): Promise<LLMResponse> {
    const { system, anthropicMessages } = splitSystemMessage(messages);

    const response = await this.client.messages.create({
      model: this.model,
      max_tokens: MAX_TOKENS,
      system: system ?? undefined,
      messages: anthropicMessages,
      tools: tools?.map(toAnthropicTool),
    });

    const textBlock = response.content.find((b) => b.type === 'text');
    const toolUseBlocks = response.content.filter((b) => b.type === 'tool_use');

    const toolCalls: ToolCall[] = toolUseBlocks.map((b) => {
      if (b.type !== 'tool_use') return null!;
      return { id: b.id, name: b.name, arguments: b.input as Record<string, unknown> };
    });

    const finishReason = response.stop_reason === 'tool_use' ? 'tool_calls'
      : response.stop_reason === 'max_tokens' ? 'length'
      : 'stop';

    return {
      content: textBlock?.type === 'text' ? textBlock.text : '',
      toolCalls,
      finishReason,
      usage: {
        inputTokens: response.usage.input_tokens,
        outputTokens: response.usage.output_tokens,
      },
    };
  }

  async *stream(messages: ChatMessage[], tools?: ToolDefinition[]): AsyncGenerator<LLMStreamChunk> {
    const { system, anthropicMessages } = splitSystemMessage(messages);

    const stream = await this.client.messages.stream({
      model: this.model,
      max_tokens: MAX_TOKENS,
      system: system ?? undefined,
      messages: anthropicMessages,
      tools: tools?.map(toAnthropicTool),
    });

    for await (const event of stream) {
      if (event.type === 'content_block_delta') {
        if (event.delta.type === 'text_delta') {
          yield { delta: event.delta.text, done: false };
        } else if (event.delta.type === 'input_json_delta') {
          yield {
            delta: '',
            toolCallDelta: { id: '', argumentsDelta: event.delta.partial_json },
            done: false,
          };
        }
      } else if (event.type === 'message_stop') {
        yield { delta: '', done: true };
      }
    }
  }

  async embed(text: string): Promise<number[]> {
    return this.embedder.embed(text);
  }
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function splitSystemMessage(messages: ChatMessage[]): {
  system: string | null;
  anthropicMessages: Anthropic.Messages.MessageParam[];
} {
  const system = messages.find((m) => m.role === 'system')?.content ?? null;
  const rest = messages.filter((m) => m.role !== 'system');

  const anthropicMessages: Anthropic.Messages.MessageParam[] = rest.map((m) => {
    if (m.role === 'tool') {
      return {
        role: 'user',
        content: [{
          type: 'tool_result',
          tool_use_id: m.toolCallId ?? '',
          content: m.content,
        }],
      };
    }
    return {
      role: m.role as 'user' | 'assistant',
      content: m.content,
    };
  });

  return { system, anthropicMessages };
}

function toAnthropicTool(t: ToolDefinition): Anthropic.Messages.Tool {
  return {
    name: t.name,
    description: t.description,
    input_schema: t.parameters as Anthropic.Messages.Tool['input_schema'],
  };
}
