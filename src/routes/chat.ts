/**
 * routes/chat.ts — multi-turn conversational chat routes for Hazel.
 *
 * POST /api/v1/chat/message        — single-turn, returns full response JSON.
 * POST /api/v1/chat/stream         — SSE streaming response.
 * GET  /api/v1/chat/conversations  — list conversations for the authenticated user.
 * GET  /api/v1/chat/conversations/:id/history — message history for a conversation.
 * DELETE /api/v1/chat/conversations/:id       — delete a conversation + clear memory.
 */
import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import { z } from 'zod';
import { run, stream as agentStream } from '../services/agent.js';
import { clearMessages } from '../services/memory/short-term.js';
import { db } from '../db/client.js';
import { hazelConversations, hazelMessages } from '../db/schema.js';
import { eq, and, desc } from 'drizzle-orm';
import { rateLimiter } from '../middleware/security.js';

type HazelEnv = { Variables: { tenantId: string } };
export const chatRoutes = new Hono<HazelEnv>();

const messageSchema = z.object({
  conversationId: z.string().uuid(),
  message: z.string().min(1).max(32_000),
  provider: z.enum(['openai', 'anthropic', 'bedrock']).optional(),
  model: z.string().optional(),
  enableTools: z.boolean().optional().default(true),
});

// ── POST /message ─────────────────────────────────────────────────────────────

chatRoutes.post('/message', rateLimiter({ max: 60, windowMs: 60_000 }), async (c) => {
  const tenantId = c.get('tenantId') as string;
  const userId = c.req.header('x-user-id') ?? '';

  const body = messageSchema.safeParse(await c.req.json());
  if (!body.success) return c.json({ error: body.error.flatten() }, 400);

  const { conversationId, message, provider, model, enableTools } = body.data;

  try {
    const result = await run({ tenantId, userId, conversationId, userMessage: message, provider, model, enableTools });
    return c.json({ conversationId, content: result.content, usage: result.usage, toolCallsMade: result.toolCallsMade });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Internal error';
    return c.json({ error: msg }, 500);
  }
});

// ── POST /stream ──────────────────────────────────────────────────────────────

chatRoutes.post('/stream', rateLimiter({ max: 30, windowMs: 60_000 }), async (c) => {
  const tenantId = c.get('tenantId') as string;
  const userId = c.req.header('x-user-id') ?? '';

  const body = messageSchema.safeParse(await c.req.json());
  if (!body.success) return c.json({ error: body.error.flatten() }, 400);

  const { conversationId, message, provider, model, enableTools } = body.data;

  return streamSSE(c, async (sseStream) => {
    try {
      for await (const delta of agentStream({ tenantId, userId, conversationId, userMessage: message, provider, model, enableTools })) {
        await sseStream.writeSSE({ data: JSON.stringify({ delta }), event: 'delta' });
      }
      await sseStream.writeSSE({ data: JSON.stringify({ done: true }), event: 'done' });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Stream error';
      await sseStream.writeSSE({ data: JSON.stringify({ error: msg }), event: 'error' });
    }
  });
});

// ── GET /conversations ────────────────────────────────────────────────────────

chatRoutes.get('/conversations', async (c) => {
  const tenantId = c.get('tenantId') as string;
  const userId = c.req.header('x-user-id') ?? '';

  const rows = await db
    .select()
    .from(hazelConversations)
    .where(and(eq(hazelConversations.tenantId, tenantId), eq(hazelConversations.userId, userId)))
    .orderBy(desc(hazelConversations.updatedAt))
    .limit(50);

  return c.json({ conversations: rows });
});

// ── GET /conversations/:id/history ────────────────────────────────────────────

chatRoutes.get('/conversations/:id/history', async (c) => {
  const tenantId = c.get('tenantId') as string;
  const conversationId = c.req.param('id');

  const rows = await db
    .select()
    .from(hazelMessages)
    .where(and(eq(hazelMessages.conversationId, conversationId), eq(hazelMessages.tenantId, tenantId)))
    .orderBy(hazelMessages.createdAt)
    .limit(200);

  return c.json({ messages: rows });
});

// ── DELETE /conversations/:id ─────────────────────────────────────────────────

chatRoutes.delete('/conversations/:id', async (c) => {
  const tenantId = c.get('tenantId') as string;
  const userId = c.req.header('x-user-id') ?? '';
  const conversationId = c.req.param('id');

  await clearMessages(tenantId, conversationId);

  await db
    .delete(hazelConversations)
    .where(and(eq(hazelConversations.id, conversationId), eq(hazelConversations.tenantId, tenantId)));

  return c.json({ ok: true });
});
