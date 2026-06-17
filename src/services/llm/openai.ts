/**
 * services/llm/openai.ts — OpenAI provider for Lily.
 *
 * Wraps the openai SDK to conform to the LLMProvider interface.
 * Supports GPT-4o, o-series, and text-embedding-3-small for memory vectors.
 * 
 * ALSO supports OpenAI-compatible APIs via OPENAI_BASE_URL:
 * - Ollama (local): http://localhost:11434/v1
 * - vLLM (self-hosted): http://localhost:8000/v1
 * - Together.ai: https://api.together.xyz/v1
 * - Groq: https://api.groq.com/openai/v1
 * - Any other OpenAI-compatible endpoint
 */
import OpenAI from 'openai';
import type {
  LLMProvider,
  LLMResponse,
  LLMStreamChunk,
  ChatMessage,
  ToolDefinition,
  ToolCall,
} from './types.js';
import { config } from '../../config.js';

export class OpenAIProvider implements LLMProvider {
  readonly model: string;
  private readonly client: OpenAI;
  private readonly embeddingModel = 'text-embedding-3-small';

  constructor(model = config.defaultModel) {
    this.model = model;
    this.client = new OpenAI({
      apiKey: config.openaiApiKey || 'dummy', // Some local servers don't need real keys
      baseURL: config.openaiBaseUrl, // Override for Ollama, vLLM, Together.ai, etc.
    });
  }

  async complete(messages: ChatMessage[], tools?: ToolDefinition[]): Promise<LLMResponse> {
    const response = await this.client.chat.completions.create({
      model: this.model,
      messages: messages.map(toOpenAIMessage),
      tools: tools?.map(toOpenAITool),
      tool_choice: tools?.length ? 'auto' : undefined,
    });

    const choice = response.choices[0];
    const toolCalls: ToolCall[] = (choice.message.tool_calls ?? []).map((tc) => ({
      id: tc.id,
      name: tc.function.name,
      arguments: safeParseJson(tc.function.arguments),
    }));

    return {
      content: choice.message.content ?? '',
      toolCalls,
      finishReason: choice.finish_reason === 'tool_calls' ? 'tool_calls'
        : choice.finish_reason === 'length' ? 'length'
        : 'stop',
      usage: {
        inputTokens: response.usage?.prompt_tokens ?? 0,
        outputTokens: response.usage?.completion_tokens ?? 0,
      },
    };
  }

  async *stream(messages: ChatMessage[], tools?: ToolDefinition[]): AsyncGenerator<LLMStreamChunk> {
    const stream = await this.client.chat.completions.create({
      model: this.model,
      messages: messages.map(toOpenAIMessage),
      tools: tools?.map(toOpenAITool),
      tool_choice: tools?.length ? 'auto' : undefined,
      stream: true,
    });

    for await (const chunk of stream) {
      const delta = chunk.choices[0]?.delta;
      if (!delta) continue;

      const done = chunk.choices[0]?.finish_reason != null;

      if (delta.content) {
        yield { delta: delta.content, done: false };
      }

      if (delta.tool_calls?.[0]) {
        const tc = delta.tool_calls[0];
        yield {
          delta: '',
          toolCallDelta: {
            id: tc.id ?? '',
            name: tc.function?.name,
            argumentsDelta: tc.function?.arguments ?? '',
          },
          done: false,
        };
      }

      if (done) {
        yield { delta: '', done: true };
      }
    }
  }

  async embed(text: string): Promise<number[]> {
    const response = await this.client.embeddings.create({
      model: this.embeddingModel,
      input: text,
      encoding_format: 'float',
    });
    return response.data[0].embedding;
  }
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function toOpenAIMessage(m: ChatMessage): OpenAI.Chat.Completions.ChatCompletionMessageParam {
  if (m.role === 'tool') {
    return {
      role: 'tool',
      tool_call_id: m.toolCallId ?? '',
      content: m.content,
    };
  }
  return { role: m.role as 'system' | 'user' | 'assistant', content: m.content };
}

function toOpenAITool(t: ToolDefinition): OpenAI.Chat.Completions.ChatCompletionTool {
  return {
    type: 'function',
    function: {
      name: t.name,
      description: t.description,
      parameters: t.parameters as Record<string, unknown>,
    },
  };
}

function safeParseJson(str: string): Record<string, unknown> {
  try { return JSON.parse(str); } catch { return {}; }
}
