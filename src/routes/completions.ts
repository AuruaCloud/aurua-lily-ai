/**
 * routes/completions.ts — OpenAI-compatible /v1/chat/completions endpoint.
 *
 * Allows any OpenAI SDK client to point at Lily by setting:
 *   baseURL: 'https://lily.aurua.gg/api/v1'
 *   apiKey: '<lily-api-key>'
 *
 * Supports: stream=true (SSE), stream=false (full JSON), model override.
 * Does NOT support: function_call (legacy), logprobs, presence_penalty (ignored).
 *
 * POST /api/v1/completions
 */
import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import { z } from 'zod';
import { runV4 } from '../services/agent-v4.js';
import { streamV2 as agentStream } from '../services/agent-v2.js';
import { randomUUID } from 'node:crypto';

type LilyEnv = { Variables: { tenantId: string } };
export const completionsRoutes = new Hono<LilyEnv>();

const completionsSchema = z.object({
  model: z.string().optional(),
  messages: z.array(z.object({
    role: z.enum(['system', 'user', 'assistant', 'tool']),
    content: z.string(),
  })).min(1),
  stream: z.boolean().optional().default(false),
  temperature: z.number().optional(), // accepted but passed through as model hint only
  max_tokens: z.number().optional(),  // accepted but not enforced at this layer
});

completionsRoutes.post('/', async (c) => {
  const tenantId = c.get('tenantId') as string;
  const userId = c.req.header('x-user-id') ?? 'api-user';
  const conversationId = randomUUID();

  const body = completionsSchema.safeParse(await c.req.json());
  if (!body.success) return c.json({ error: { message: 'Invalid request', details: body.error.flatten() } }, 400);

  const { messages, stream, model } = body.data;

  // Extract the last user message as the agent input.
  const lastUser = [...messages].reverse().find((m) => m.role === 'user');
  if (!lastUser) return c.json({ error: { message: 'No user message found in messages array' } }, 400);

  // System prompt override from messages[0] if it's a system role.
  const systemOverride = messages[0]?.role === 'system' ? messages[0].content : undefined;

  const completionId = `lily-${randomUUID()}`;
  const created = Math.floor(Date.now() / 1000);
  const resolvedModel = model ?? 'gpt-4o';

  if (!stream) {
    try {
      const result = await runV4({
        tenantId, userId, conversationId,
        userMessage: lastUser.content,
        model: resolvedModel,
        systemPromptOverride: systemOverride,
        // V4 capabilities for maximum quality
        verificationLevel: 'standard',
        enableSelfCorrection: true,
        enableMetaLearning: true,
      });

      return c.json({
        id: completionId,
        object: 'chat.completion',
        created,
        model: resolvedModel,
        choices: [{
          index: 0,
          message: { role: 'assistant', content: result.content },
          finish_reason: 'stop',
        }],
        usage: {
          prompt_tokens: result.usage.inputTokens,
          completion_tokens: result.usage.outputTokens,
          total_tokens: result.usage.inputTokens + result.usage.outputTokens,
        },
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Internal error';
      return c.json({ error: { message: msg, type: 'server_error' } }, 500);
    }
  }

  // Streaming — emit OpenAI-compatible SSE chunks.
  return streamSSE(c, async (sseStream) => {
    try {
      for await (const delta of agentStream({
        tenantId, userId, conversationId,
        userMessage: lastUser.content,
        model: resolvedModel,
        systemPromptOverride: systemOverride,
      })) {
        const chunk = {
          id: completionId,
          object: 'chat.completion.chunk',
          created,
          model: resolvedModel,
          choices: [{ index: 0, delta: { content: delta }, finish_reason: null }],
        };
        await sseStream.writeSSE({ data: JSON.stringify(chunk) });
      }

      // Final done chunk.
      const doneChunk = {
        id: completionId,
        object: 'chat.completion.chunk',
        created,
        model: resolvedModel,
        choices: [{ index: 0, delta: {}, finish_reason: 'stop' }],
      };
      await sseStream.writeSSE({ data: JSON.stringify(doneChunk) });
      await sseStream.writeSSE({ data: '[DONE]' });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Stream error';
      await sseStream.writeSSE({ data: JSON.stringify({ error: { message: msg } }) });
    }
  });
});
