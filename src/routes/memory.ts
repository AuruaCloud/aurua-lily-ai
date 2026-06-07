/**
 * routes/memory.ts — long-term memory management routes.
 *
 * GET    /api/v1/memory            — list memories for the authenticated user.
 * POST   /api/v1/memory            — manually store a memory.
 * POST   /api/v1/memory/search     — semantic search over memories.
 * DELETE /api/v1/memory/:id        — delete a specific memory.
 * DELETE /api/v1/memory            — purge all memories for this user (GDPR).
 */
import { Hono } from 'hono';
import { z } from 'zod';
import { storeMemory, retrieveMemories } from '../services/memory/long-term.js';
import { db } from '../db/client.js';
import { hazelMemories } from '../db/schema.js';
import { eq, and, desc } from 'drizzle-orm';

type HazelEnv = { Variables: { tenantId: string } };
export const memoryRoutes = new Hono<HazelEnv>();

const storeSchema = z.object({
  summary: z.string().min(1).max(500),
  content: z.string().min(1).max(10_000),
  memoryType: z.enum(['episodic', 'semantic', 'procedural']).optional().default('episodic'),
  importance: z.number().int().min(1).max(10).optional().default(5),
  metadata: z.record(z.unknown()).optional().default({}),
});

const searchSchema = z.object({
  query: z.string().min(1).max(1000),
  topK: z.number().int().min(1).max(20).optional().default(5),
  minImportance: z.number().int().min(1).max(10).optional().default(1),
});

// ── GET / ─────────────────────────────────────────────────────────────────────

memoryRoutes.get('/', async (c) => {
  const tenantId = c.get('tenantId') as string;
  const userId = c.req.header('x-user-id') ?? '';

  const rows = await db
    .select({
      id: hazelMemories.id,
      summary: hazelMemories.summary,
      memoryType: hazelMemories.memoryType,
      importance: hazelMemories.importance,
      metadata: hazelMemories.metadata,
      createdAt: hazelMemories.createdAt,
    })
    .from(hazelMemories)
    .where(and(eq(hazelMemories.tenantId, tenantId), eq(hazelMemories.userId, userId)))
    .orderBy(desc(hazelMemories.createdAt))
    .limit(100);

  return c.json({ memories: rows });
});

// ── POST / ────────────────────────────────────────────────────────────────────

memoryRoutes.post('/', async (c) => {
  const tenantId = c.get('tenantId') as string;
  const userId = c.req.header('x-user-id') ?? '';

  const body = storeSchema.safeParse(await c.req.json());
  if (!body.success) return c.json({ error: body.error.flatten() }, 400);

  await storeMemory({ tenantId, userId, ...body.data });
  return c.json({ ok: true }, 201);
});

// ── POST /search ──────────────────────────────────────────────────────────────

memoryRoutes.post('/search', async (c) => {
  const tenantId = c.get('tenantId') as string;
  const userId = c.req.header('x-user-id') ?? '';

  const body = searchSchema.safeParse(await c.req.json());
  if (!body.success) return c.json({ error: body.error.flatten() }, 400);

  const results = await retrieveMemories({ tenantId, userId, ...body.data });
  return c.json({ memories: results });
});

// ── DELETE /:id ───────────────────────────────────────────────────────────────

memoryRoutes.delete('/:id', async (c) => {
  const tenantId = c.get('tenantId') as string;
  const userId = c.req.header('x-user-id') ?? '';
  const id = c.req.param('id');

  await db
    .delete(hazelMemories)
    .where(
      and(
        eq(hazelMemories.id, id),
        eq(hazelMemories.tenantId, tenantId),
        eq(hazelMemories.userId, userId),
      ),
    );

  return c.json({ ok: true });
});

// ── DELETE / (purge all — GDPR) ───────────────────────────────────────────────

memoryRoutes.delete('/', async (c) => {
  const tenantId = c.get('tenantId') as string;
  const userId = c.req.header('x-user-id') ?? '';

  await db
    .delete(hazelMemories)
    .where(and(eq(hazelMemories.tenantId, tenantId), eq(hazelMemories.userId, userId)));

  return c.json({ ok: true, message: 'All memories purged' });
});
