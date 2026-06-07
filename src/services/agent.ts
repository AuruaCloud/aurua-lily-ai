/**
 * services/agent.ts — the Hazel agent loop.
 *
 * Implements a ReAct-style (Reason → Act → Observe) loop:
 *   1. Inject long-term memory context into the system prompt.
 *   2. Call the LLM with the full conversation history + tool definitions.
 *   3. If the LLM returns tool calls, execute them, append results, repeat.
 *   4. When the LLM returns a final text response (or MAX_TOOL_ROUNDS is hit),
 *      persist the turn to short-term (Redis) and long-term (pgvector) memory.
 *
 * The run() function returns the final assistant text.
 * The stream() generator yields text deltas suitable for SSE.
 *
 * System prompt personality: Hazel is Aurua's advanced AI assistant — helpful,
 * direct, knowledgeable across all domains, and deeply integrated with the
 * Aurua platform.
 */
import { getLLMProvider } from './llm/index.js';
import type { ChatMessage, ToolCall, LLMResponse } from './llm/index.js';
import { appendMessage, getMessages } from './memory/short-term.js';
import { retrieveMemories, storeMemory, buildMemoryContext } from './memory/long-term.js';
import { getTool, getAllToolDefinitions } from './tools/index.js';
import type { ToolContext } from './tools/index.js';
import { db } from '../db/client.js';
import { hazelMessages, hazelToolCalls } from '../db/schema.js';
import { config } from '../config.js';
import pino from 'pino';

const logger = pino({ name: 'hazel-agent' });

const HAZEL_SYSTEM_PROMPT = `You are Hazel, Aurua's advanced AI assistant. You are helpful, precise, and deeply knowledgeable across every domain — technology, creative writing, coding, mathematics, science, and more. You have access to tools you can use to retrieve real-time information, run code, and interact with the Aurua platform on behalf of the user.

Guidelines:
- Be direct and genuinely useful. Don't hedge unnecessarily.
- Use tools proactively when they would give a better answer.
- When using the code interpreter, prefer to show your work.
- Cite sources when using web search results.
- Respect the user's autonomy — offer options, don't be prescriptive.
- Maintain context across the conversation using your memory.`;

export interface AgentRunOptions {
  tenantId: string;
  userId: string;
  conversationId: string;
  userMessage: string;
  provider?: 'openai' | 'anthropic' | 'bedrock';
  model?: string;
  systemPromptOverride?: string;
  enableTools?: boolean;
}

export interface AgentRunResult {
  content: string;
  toolCallsMade: number;
  usage: { inputTokens: number; outputTokens: number };
}

/**
 * Run a full agent turn (non-streaming). Returns the final text response.
 */
export async function run(opts: AgentRunOptions): Promise<AgentRunResult> {
  const {
    tenantId, userId, conversationId, userMessage,
    provider, model, systemPromptOverride, enableTools = true,
  } = opts;

  const toolContext: ToolContext = { tenantId, userId, conversationId };
  const llm = getLLMProvider(provider, model);

  // 1. Retrieve relevant long-term memories for this query.
  const memories = await retrieveMemories({ tenantId, userId, query: userMessage, topK: 5 });
  const memoryContext = buildMemoryContext(memories, config.memoryContextTokens);

  // 2. Build the system message, injecting memories.
  const systemContent = [
    systemPromptOverride ?? HAZEL_SYSTEM_PROMPT,
    memoryContext,
  ].filter(Boolean).join('\n\n');

  // 3. Load conversation history from short-term (Redis) memory.
  const history = await getMessages(tenantId, conversationId);

  // 4. Append the new user message.
  const userMsg: ChatMessage = { role: 'user', content: userMessage };
  await appendMessage(tenantId, conversationId, userMsg);

  // 5. Persist to DB.
  await db.insert(hazelMessages).values({
    conversationId,
    tenantId,
    role: 'user',
    content: userMessage,
    rawMessage: userMsg,
  });

  // 6. Build the full message array for the LLM.
  const messages: ChatMessage[] = [
    { role: 'system', content: systemContent },
    ...history,
    userMsg,
  ];

  const tools = enableTools ? getAllToolDefinitions() : [];

  // 7. Agent loop.
  let toolCallsMade = 0;
  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let finalContent = '';

  for (let round = 0; round <= config.maxToolRounds; round++) {
    let response: LLMResponse;
    try {
      response = await llm.complete(messages, tools);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      logger.error({ err: msg, conversationId }, 'LLM completion failed');
      throw new Error(`Hazel LLM error: ${msg}`);
    }

    totalInputTokens += response.usage.inputTokens;
    totalOutputTokens += response.usage.outputTokens;

    // Append assistant turn to conversation (even if it has tool calls).
    const assistantMsg: ChatMessage = { role: 'assistant', content: response.content };
    messages.push(assistantMsg);

    if (response.toolCalls.length === 0 || response.finishReason !== 'tool_calls') {
      // Final answer.
      finalContent = response.content;

      await appendMessage(tenantId, conversationId, assistantMsg);
      await db.insert(hazelMessages).values({
        conversationId,
        tenantId,
        role: 'assistant',
        content: response.content,
        rawMessage: assistantMsg,
        inputTokens: totalInputTokens,
        outputTokens: totalOutputTokens,
      });

      break;
    }

    // 8. Execute tool calls.
    for (const tc of response.toolCalls) {
      toolCallsMade++;
      const result = await executeToolCall(tc, toolContext, conversationId, tenantId);
      const toolMsg: ChatMessage = {
        role: 'tool',
        content: result,
        toolCallId: tc.id,
        toolName: tc.name,
      };
      messages.push(toolMsg);
    }
  }

  // 9. Store a memory of this interaction if the response was substantive.
  if (finalContent.length > 100) {
    storeMemory({
      tenantId,
      userId,
      conversationId,
      summary: `User asked: "${userMessage.slice(0, 120)}". Hazel responded about: ${finalContent.slice(0, 120)}`,
      content: `Q: ${userMessage}\nA: ${finalContent}`,
      memoryType: 'episodic',
      importance: 5,
    }).catch((err) => logger.warn({ err }, 'Failed to store long-term memory'));
  }

  return { content: finalContent, toolCallsMade, usage: { inputTokens: totalInputTokens, outputTokens: totalOutputTokens } };
}

/**
 * Streaming agent turn. Yields SSE-compatible text deltas.
 * Tool calls are executed silently between stream segments.
 */
export async function* stream(opts: AgentRunOptions): AsyncGenerator<string> {
  const {
    tenantId, userId, conversationId, userMessage,
    provider, model, systemPromptOverride, enableTools = true,
  } = opts;

  const toolContext: ToolContext = { tenantId, userId, conversationId };
  const llm = getLLMProvider(provider, model);

  const memories = await retrieveMemories({ tenantId, userId, query: userMessage, topK: 5 });
  const memoryContext = buildMemoryContext(memories, config.memoryContextTokens);

  const systemContent = [systemPromptOverride ?? HAZEL_SYSTEM_PROMPT, memoryContext]
    .filter(Boolean).join('\n\n');

  const history = await getMessages(tenantId, conversationId);
  const userMsg: ChatMessage = { role: 'user', content: userMessage };
  await appendMessage(tenantId, conversationId, userMsg);

  const messages: ChatMessage[] = [
    { role: 'system', content: systemContent },
    ...history,
    userMsg,
  ];

  const tools = enableTools ? getAllToolDefinitions() : [];

  for (let round = 0; round <= config.maxToolRounds; round++) {
    let fullContent = '';
    const pendingToolCalls: Map<string, { name: string; argsRaw: string }> = new Map();

    for await (const chunk of llm.stream(messages, tools)) {
      if (chunk.delta) {
        fullContent += chunk.delta;
        yield chunk.delta;
      }

      if (chunk.toolCallDelta) {
        const { id, name, argumentsDelta } = chunk.toolCallDelta;
        const existing = pendingToolCalls.get(id) ?? { name: name ?? '', argsRaw: '' };
        existing.argsRaw += argumentsDelta;
        if (name) existing.name = name;
        pendingToolCalls.set(id, existing);
      }

      if (chunk.done) break;
    }

    const assistantMsg: ChatMessage = { role: 'assistant', content: fullContent };
    messages.push(assistantMsg);

    if (pendingToolCalls.size === 0) {
      // Final answer — persist.
      await appendMessage(tenantId, conversationId, assistantMsg);
      break;
    }

    // Execute buffered tool calls and continue.
    for (const [id, tc] of pendingToolCalls) {
      let args: Record<string, unknown> = {};
      try { args = JSON.parse(tc.argsRaw); } catch { /* ignore malformed */ }
      const result = await executeToolCall({ id, name: tc.name, arguments: args }, toolContext, conversationId, tenantId);
      messages.push({ role: 'tool', content: result, toolCallId: id, toolName: tc.name });
    }
  }
}

// ── Helpers ───────────────────────────────────────────────────────────────────

async function executeToolCall(
  tc: ToolCall,
  context: ToolContext,
  conversationId: string,
  tenantId: string,
): Promise<string> {
  const tool = getTool(tc.name);
  if (!tool) {
    return JSON.stringify({ error: `Unknown tool: ${tc.name}` });
  }

  const start = Date.now();
  let output = '';
  let status: 'success' | 'error' = 'success';

  try {
    output = await tool.execute(tc.arguments, context);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    output = JSON.stringify({ error: msg });
    status = 'error';
  }

  const durationMs = Date.now() - start;

  // Fire-and-forget audit log.
  db.insert(hazelToolCalls).values({
    conversationId,
    tenantId,
    toolName: tc.name,
    toolCallId: tc.id,
    input: tc.arguments,
    output: safeParseJson(output),
    status,
    durationMs,
  }).catch((err) => logger.warn({ err }, 'Failed to write tool call audit log'));

  return output;
}

function safeParseJson(str: string): Record<string, unknown> {
  try { return JSON.parse(str); } catch { return { raw: str }; }
}
