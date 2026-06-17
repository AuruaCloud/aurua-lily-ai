/**
 * services/memory/consolidator.ts — Memory consolidation system for Lily.
 *
 * Runs periodically (e.g., nightly cron job) to:
 *   1. Summarize old conversations (episodic → semantic memory)
 *   2. Apply temporal decay to old memories (reduce importance)
 *   3. Extract cross-conversation patterns
 *   4. Build knowledge graphs (relationships between concepts)
 *   5. Delete expired or low-value memories
 *
 * This prevents memory bloat and ensures Lily "forgets" irrelevant details
 * while retaining important long-term knowledge.
 */
import { sql, and, lt, eq } from 'drizzle-orm';
import { db } from '../../db/client.js';
import { lilyMemories, lilyMessages } from '../../db/schema.js';
import { getLLMProvider } from '../llm/index.js';
import pino from 'pino';

const logger = pino({ name: 'memory-consolidator' });

const MEMORY_DECAY_RATE = 0.1; // Reduce importance by 10% per month
const MIN_IMPORTANCE_THRESHOLD = 2; // Delete memories below this
const CONSOLIDATION_LOOKBACK_DAYS = 30;

/**
 * Run the full memory consolidation pipeline for all users.
 * Should be called by a scheduled cron job (e.g., nightly at 2 AM).
 */
export async function runConsolidation(): Promise<void> {
  logger.info('Starting memory consolidation...');
  const startTime = Date.now();

  try {
    // 1. Apply temporal decay to all memories
    await applyTemporalDecay();

    // 2. Delete low-value memories
    await deleteLowValueMemories();

    // 3. Summarize old conversations (per tenant)
    await summarizeOldConversations();

    // 4. Extract patterns (TODO: implement pattern extraction)
    // await extractPatterns();

    const elapsedMs = Date.now() - startTime;
    logger.info({ elapsedMs }, 'Memory consolidation complete');
  } catch (err) {
    logger.error({ err }, 'Memory consolidation failed');
    throw err;
  }
}

/**
 * Apply temporal decay to all memories (reduce importance over time).
 * Memories accessed recently are preserved; old unused memories decay.
 */
async function applyTemporalDecay(): Promise<void> {
  const oneMonthAgo = new Date();
  oneMonthAgo.setMonth(oneMonthAgo.getMonth() - 1);

  // Decay memories that haven't been accessed in the last month
  await db.execute(sql`
    UPDATE lily_memories
    SET importance = GREATEST(1, importance - ${MEMORY_DECAY_RATE})
    WHERE accessed_at < ${oneMonthAgo} OR accessed_at IS NULL
  `);

  logger.info('Applied temporal decay to old memories');
}

/**
 * Delete memories below the importance threshold (garbage collection).
 */
async function deleteLowValueMemories(): Promise<void> {
  const result = await db
    .delete(lilyMemories)
    .where(lt(lilyMemories.importance, MIN_IMPORTANCE_THRESHOLD));

  logger.info({ deletedCount: result.rowCount }, 'Deleted low-value memories');
}

/**
 * Summarize old conversations and create semantic memories.
 * For each user, look at conversations from the past month and create
 * high-level summaries to reduce memory clutter.
 */
async function summarizeOldConversations(): Promise<void> {
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - CONSOLIDATION_LOOKBACK_DAYS);

  // Get all users who had conversations in the lookback window
  const usersWithConvos = await db.execute<{ tenant_id: string; user_id: string }>(sql`
    SELECT DISTINCT tenant_id, user_id
    FROM lily_messages
    WHERE created_at >= ${cutoffDate}
  `);

  for (const { tenant_id, user_id } of usersWithConvos.rows) {
    try {
      await summarizeUserConversations(tenant_id, user_id, cutoffDate);
    } catch (err) {
      logger.warn({ err, tenant_id, user_id }, 'Failed to summarize user conversations');
    }
  }

  logger.info({ userCount: usersWithConvos.rowCount }, 'Summarized conversations for users');
}

/**
 * Summarize one user's recent conversations.
 */
async function summarizeUserConversations(tenantId: string, userId: string, since: Date): Promise<void> {
  // Get all messages for this user since the cutoff date
  const messages = await db.execute<{ conversation_id: string; role: string; content: string; created_at: Date }>(sql`
    SELECT conversation_id, role, content, created_at
    FROM lily_messages
    WHERE tenant_id = ${tenantId}
      AND user_id = ${userId}
      AND created_at >= ${since}
    ORDER BY created_at ASC
    LIMIT 1000
  `);

  if (messages.rowCount === 0) {
    return;
  }

  // Group by conversation and create summaries
  const conversationGroups = new Map<string, Array<{ role: string; content: string }>>();
  for (const msg of messages.rows) {
    if (!conversationGroups.has(msg.conversation_id)) {
      conversationGroups.set(msg.conversation_id, []);
    }
    conversationGroups.get(msg.conversation_id)!.push({ role: msg.role, content: msg.content });
  }

  const llm = getLLMProvider('openai', 'gpt-4o-mini'); // Use cheap model for summarization

  for (const [conversationId, msgs] of conversationGroups) {
    try {
      // Create a summary of this conversation
      const conversationText = msgs.map((m) => `${m.role}: ${m.content}`).join('\n');
      const summaryPrompt = `Summarize the key points from this conversation in 2-3 sentences:\n\n${conversationText.slice(0, 4000)}`;

      const response = await llm.complete([{ role: 'user', content: summaryPrompt }], []);
      const summary = response.content;

      // Store as a semantic memory
      await db.insert(lilyMemories).values({
        tenantId,
        userId,
        conversationId,
        summary: `Conversation summary: ${summary.slice(0, 200)}`,
        content: summary,
        embedding: await llm.embed(summary),
        memoryType: 'semantic',
        importance: 6, // Summaries are moderately important
        metadata: { consolidated: true, originalMessageCount: msgs.length },
      });

      logger.debug({ conversationId, summary }, 'Created conversation summary');
    } catch (err) {
      logger.warn({ err, conversationId }, 'Failed to summarize conversation');
    }
  }
}

/**
 * Extract cross-conversation patterns (e.g., "user always asks about TypeScript").
 * TODO: Implement pattern detection using clustering or LLM analysis.
 */
async function extractPatterns(): Promise<void> {
  // Placeholder for future implementation
  logger.info('Pattern extraction not yet implemented');
}
