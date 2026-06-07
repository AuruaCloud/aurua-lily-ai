/**
 * services/llm/bedrock.ts — AWS Bedrock provider for Hazel.
 *
 * Uses the Converse API (model-agnostic) so the same code works for
 * Claude 3 on Bedrock, Meta Llama 3, and Mistral models.
 * Embed() delegates to OpenAI (Bedrock Titan Embeddings v2 is an option to swap in).
 */
import {
  BedrockRuntimeClient,
  ConverseCommand,
  ConverseStreamCommand,
  type Message as BedrockMessage,
  type Tool as BedrockTool,
  type ContentBlock,
} from '@aws-sdk/client-bedrock-runtime';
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

export class BedrockProvider implements LLMProvider {
  readonly model: string;
  private readonly client: BedrockRuntimeClient;
  private readonly embedder: OpenAIProvider;

  constructor(model = 'anthropic.claude-3-5-sonnet-20241022-v2:0') {
    this.model = model;
    this.client = new BedrockRuntimeClient({ region: config.bedrockRegion });
    this.embedder = new OpenAIProvider('text-embedding-3-small');
  }

  async complete(messages: ChatMessage[], tools?: ToolDefinition[]): Promise<LLMResponse> {
    const { system, bedrockMessages } = toBedrockMessages(messages);

    const command = new ConverseCommand({
      modelId: this.model,
      messages: bedrockMessages,
      system: system ? [{ text: system }] : undefined,
      toolConfig: tools?.length ? { tools: tools.map(toBedrockTool) } : undefined,
    });

    const response = await this.client.send(command);
    const output = response.output?.message;

    const textContent = output?.content?.find((b) => b.text != null);
    const toolUseBlocks = output?.content?.filter((b) => b.toolUse != null) ?? [];

    const toolCalls: ToolCall[] = toolUseBlocks.map((b) => ({
      id: b.toolUse!.toolUseId ?? '',
      name: b.toolUse!.name ?? '',
      arguments: (b.toolUse!.input ?? {}) as Record<string, unknown>,
    }));

    const stopReason = response.stopReason;
    const finishReason = stopReason === 'tool_use' ? 'tool_calls'
      : stopReason === 'max_tokens' ? 'length'
      : 'stop';

    return {
      content: textContent?.text ?? '',
      toolCalls,
      finishReason,
      usage: {
        inputTokens: response.usage?.inputTokens ?? 0,
        outputTokens: response.usage?.outputTokens ?? 0,
      },
    };
  }

  async *stream(messages: ChatMessage[], tools?: ToolDefinition[]): AsyncGenerator<LLMStreamChunk> {
    const { system, bedrockMessages } = toBedrockMessages(messages);

    const command = new ConverseStreamCommand({
      modelId: this.model,
      messages: bedrockMessages,
      system: system ? [{ text: system }] : undefined,
      toolConfig: tools?.length ? { tools: tools.map(toBedrockTool) } : undefined,
    });

    const response = await this.client.send(command);
    if (!response.stream) return;

    for await (const event of response.stream) {
      if (event.contentBlockDelta?.delta?.text) {
        yield { delta: event.contentBlockDelta.delta.text, done: false };
      } else if (event.contentBlockDelta?.delta?.toolUse) {
        yield {
          delta: '',
          toolCallDelta: {
            id: '',
            argumentsDelta: event.contentBlockDelta.delta.toolUse.input ?? '',
          },
          done: false,
        };
      } else if (event.messageStop) {
        yield { delta: '', done: true };
      }
    }
  }

  async embed(text: string): Promise<number[]> {
    return this.embedder.embed(text);
  }
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function toBedrockMessages(messages: ChatMessage[]): {
  system: string | null;
  bedrockMessages: BedrockMessage[];
} {
  const system = messages.find((m) => m.role === 'system')?.content ?? null;
  const rest = messages.filter((m) => m.role !== 'system');

  const bedrockMessages: BedrockMessage[] = rest.map((m) => {
    if (m.role === 'tool') {
      return {
        role: 'user',
        content: [{
          toolResult: {
            toolUseId: m.toolCallId ?? '',
            content: [{ text: m.content }],
          },
        } as ContentBlock],
      };
    }
    return {
      role: m.role as 'user' | 'assistant',
      content: [{ text: m.content } as ContentBlock],
    };
  });

  return { system, bedrockMessages };
}

function toBedrockTool(t: ToolDefinition): BedrockTool {
  return {
    toolSpec: {
      name: t.name,
      description: t.description,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      inputSchema: { json: t.parameters as any },
    },
  };
}
