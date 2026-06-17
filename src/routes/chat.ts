/**
 * routes/chat.ts — multi-turn conversational chat routes for Lily.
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
import { runV4 } from '../services/agent-v4.js';
import { streamV2 as agentStream } from '../services/agent-v2.js';
import { clearMessages } from '../services/memory/short-term.js';
import { db } from '../db/client.js';
import { lilyConversations, lilyMessages } from '../db/schema.js';
import { eq, and, desc } from 'drizzle-orm';
import { rateLimiter } from '../middleware/security.js';

type LilyEnv = { Variables: { tenantId: string } };
export const chatRoutes = new Hono<LilyEnv>();

const messageSchema = z.object({
  conversationId: z.string().uuid(),
  message: z.string().min(1).max(32_000),
  provider: z.enum(['local', 'openai', 'anthropic', 'bedrock']).optional(),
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
    // Use Agent V4 with advanced capabilities
    const result = await runV4({
      tenantId,
      userId,
      conversationId,
      userMessage: message,
      provider,
      model,
      enableTools,
      // V4 advanced features
      verificationLevel: 'standard',
      enableMetaLearning: true,
      enableSelfCorrection: true,
      useEnsemble: false, // Enable for critical queries
      strictSafety: false,
      autoEscalate: true,
    });
    return c.json({
      conversationId,
      content: result.content,
      usage: result.usage,
      toolCallsMade: result.toolCallsMade,
      confidence: result.confidence,
      verified: result.verification.verified,
    });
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
    .from(lilyConversations)
    .where(and(eq(lilyConversations.tenantId, tenantId), eq(lilyConversations.userId, userId)))
    .orderBy(desc(lilyConversations.updatedAt))
    .limit(50);

  return c.json({ conversations: rows });
});

// ── GET /conversations/:id/history ────────────────────────────────────────────

chatRoutes.get('/conversations/:id/history', async (c) => {
  const tenantId = c.get('tenantId') as string;
  const conversationId = c.req.param('id');

  const rows = await db
    .select()
    .from(lilyMessages)
    .where(and(eq(lilyMessages.conversationId, conversationId), eq(lilyMessages.tenantId, tenantId)))
    .orderBy(lilyMessages.createdAt)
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
    .delete(lilyConversations)
    .where(and(eq(lilyConversations.id, conversationId), eq(lilyConversations.tenantId, tenantId)));

  return c.json({ ok: true });
});
