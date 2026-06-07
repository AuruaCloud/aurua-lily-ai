/**
 * services/llm/types.ts — shared types for the Hazel LLM provider abstraction.
 *
 * All providers normalise their responses into these structures so the agent
 * loop never needs to know which LLM it is talking to.
 */

export type MessageRole = 'system' | 'user' | 'assistant' | 'tool';

export interface ChatMessage {
  role: MessageRole;
  content: string;
  /** Present on role='tool' responses. */
  toolCallId?: string;
  toolName?: string;
}

export interface ToolDefinition {
  name: string;
  description: string;
  /** JSON Schema object for the tool's input parameters. */
  parameters: Record<string, unknown>;
}

export interface ToolCall {
  id: string;
  name: string;
  /** Parsed JSON arguments object. */
  arguments: Record<string, unknown>;
}

export interface LLMResponse {
  /** The assistant's text reply (may be empty if the turn is tool-calls only). */
  content: string;
  /** Tool calls the model wants to make this turn (may be empty). */
  toolCalls: ToolCall[];
  /** Whether the model wants to stop (no more tool calls needed). */
  finishReason: 'stop' | 'tool_calls' | 'length' | 'error';
  usage: {
    inputTokens: number;
    outputTokens: number;
  };
}

export interface LLMStreamChunk {
  delta: string;
  toolCallDelta?: { id: string; name?: string; argumentsDelta: string };
  done: boolean;
}

export interface LLMProvider {
  /** Model identifier used when calling this provider. */
  model: string;
  /**
   * Single-turn completion with optional tool definitions.
   * Returns the full response once the model finishes.
   */
  complete(messages: ChatMessage[], tools?: ToolDefinition[]): Promise<LLMResponse>;
  /**
   * Streaming completion. Yields chunks; callers collect deltas for SSE.
   * Tool calls are buffered and emitted as a complete ToolCall once the stream ends.
   */
  stream(messages: ChatMessage[], tools?: ToolDefinition[]): AsyncGenerator<LLMStreamChunk>;
  /**
   * Embed a string into a 1536-dimensional float32 vector.
   * Used for long-term memory storage and retrieval.
   */
  embed(text: string): Promise<number[]>;
}
