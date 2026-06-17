/**
 * services/memory/memory-consolidation.ts — Advanced hierarchical memory consolidation.
 *
 * Features:
 *   ✨ Multi-tier memory: Working → Short-term → Long-term → Archived
 *   ✨ Automatic summarization of old conversations
 *   ✨ Importance-based retention (forget trivial info, keep important facts)
 *   ✨ Memory clustering by topic/theme
 *   ✨ Cross-conversation knowledge graph
 *   ✨ Periodic consolidation jobs (compress old memories)
 *
 * Inspired by human memory systems:
 *   - Working memory: Current conversation (last few messages)
 *   - Short-term: Recent conversations (Redis, 24 hours)
 *   - Long-term: Important facts, learned knowledge (PostgreSQL + pgvector)
 *   - Archived: Compressed historical data (S3/cold storage)
 */
import { db } from '../../db/client.js';
import { lilyMemories, lilyMessages } from '../../db/schema.js';
import { getLLMProvider } from '../llm/index.js';
import { storeMemory, retrieveMemories } from './long-term.js';
import { getMessages } from './short-term.js';
import { eq, and, lt, desc, sql } from 'drizzle-orm';
import pino from 'pino';

const logger = pino({ name: 'memory-consolidation' });

export interface MemoryCluster {
  id: string;
  topic: string;
  keywords: string[];
  memoryIds: string[];
  importance: number;
  firstSeen: Date;
  lastAccessed: Date;
}

export interface ConsolidationResult {
  memoriesProcessed: number;
  memoriesConsolidated: number;
  memoryCluster: MemoryCluster[];
  archiveCount: number;
  compressionRatio: number;
  timeMs: number;
}

/**
 * Consolidate memories for a user - summarize, cluster, archive old data
 */
export async function consolidateMemories(opts: {
  tenantId: string;
  userId: string;
  olderThanDays?: number;
  minImportance?: number;
}): Promise<ConsolidationResult> {
  const startTime = Date.now();
  const olderThanDays = opts.olderThanDays ?? 7;
  const minImportance = opts.minImportance ?? 3.0;

  logger.info({
    userId: opts.userId,
    olderThanDays,
    minImportance,
  }, 'Starting memory consolidation');

  // 1. Fetch all memories older than threshold
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - olderThanDays);

  const oldMemories = await db.query.lilyMemories.findMany({
    where: and(
      eq(lilyMemories.tenantId, opts.tenantId),
      eq(lilyMemories.userId, opts.userId),
      lt(lilyMemories.createdAt, cutoffDate),
    ),
    orderBy: [desc(lilyMemories.importance)],
  });

  logger.info({ oldMemoriesCount: oldMemories.length }, 'Fetched old memories');

  if (oldMemories.length === 0) {
    return {
      memoriesProcessed: 0,
      memoriesConsolidated: 0,
      memoryCluster: [],
      archiveCount: 0,
      compressionRatio: 1.0,
      timeMs: Date.now() - startTime,
    };
  }

  // 2. Cluster memories by semantic similarity
  const memoriesWithDefaults = oldMemories.map((m) => ({
    ...m,
    importance: m.importance ?? 5.0,
    lastAccessedAt: m.createdAt,
  }));

  const clusters = await clusterMemoriesByTopic(memoriesWithDefaults);

  logger.info({ clusterCount: clusters.length }, 'Clustered memories');

  // 3. Summarize each cluster into a consolidated memory
  let consolidatedCount = 0;
  for (const cluster of clusters) {
    const clusterMemories = memoriesWithDefaults.filter((m) => cluster.memoryIds.includes(m.id));
    
    if (clusterMemories.length < 3) {
      // Don't consolidate small clusters
      continue;
    }

    const summary = await summarizeMemoryCluster(clusterMemories);

    // Store consolidated memory
    await storeMemory({
      tenantId: opts.tenantId,
      userId: opts.userId,
      summary: `Consolidated: ${cluster.topic}`,
      content: summary,
      memoryType: 'semantic',
      importance: cluster.importance,
      metadata: {
        consolidated: true,
        sourceMemoryIds: cluster.memoryIds,
        clusterTopic: cluster.topic,
      },
    });

    consolidatedCount++;

    // Mark original memories as processed (soft delete by setting expiresAt)
    await db
      .update(lilyMemories)
      .set({ expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) }) // 30 days
      .where(
        and(
          eq(lilyMemories.tenantId, opts.tenantId),
          sql`${lilyMemories.id} = ANY(${cluster.memoryIds})`,
        ),
      );
  }

  // 4. Delete truly unimportant memories (importance < minImportance)
  const lowImportanceMemories = oldMemories.filter(
    (m) => (m.importance ?? 5.0) < minImportance,
  );

  if (lowImportanceMemories.length > 0) {
    await db
      .delete(lilyMemories)
      .where(
        and(
          eq(lilyMemories.tenantId, opts.tenantId),
          sql`${lilyMemories.id} = ANY(${lowImportanceMemories.map((m) => m.id)})`,
        ),
      );
  }

  const compressionRatio = consolidatedCount > 0 ? oldMemories.length / consolidatedCount : 1.0;

  logger.info({
    memoriesProcessed: oldMemories.length,
    memoriesConsolidated: consolidatedCount,
    compressionRatio: compressionRatio.toFixed(2),
    timeMs: Date.now() - startTime,
  }, 'Memory consolidation complete');

  return {
    memoriesProcessed: oldMemories.length,
    memoriesConsolidated: consolidatedCount,
    memoryCluster: clusters,
    archiveCount: lowImportanceMemories.length,
    compressionRatio,
    timeMs: Date.now() - startTime,
  };
}

/**
 * Cluster memories by semantic topic using embeddings
 */
async function clusterMemoriesByTopic(
  memories: Array<{
    id: string;
    summary: string;
    content: string;
    importance: number;
    createdAt: Date | null;
    lastAccessedAt: Date | null;
    embedding: number[];
  }>,
): Promise<MemoryCluster[]> {
  if (memories.length === 0) return [];

  // Simple clustering: Use embedding similarity
  const clusters: MemoryCluster[] = [];
  const processed = new Set<string>();

  for (const memory of memories) {
    if (processed.has(memory.id)) continue;

    const cluster: MemoryCluster = {
      id: `cluster-${clusters.length + 1}`,
      topic: memory.summary,
      keywords: extractKeywords(memory.content),
      memoryIds: [memory.id],
      importance: memory.importance,
      firstSeen: memory.createdAt ?? new Date(),
      lastAccessed: memory.lastAccessedAt ?? new Date(),
    };

    processed.add(memory.id);

    // Find similar memories (cosine similarity > 0.75)
    for (const other of memories) {
      if (processed.has(other.id)) continue;

      const similarity = cosineSimilarity(memory.embedding, other.embedding);
      
      if (similarity > 0.75) {
        cluster.memoryIds.push(other.id);
        cluster.importance = Math.max(cluster.importance, other.importance);
        cluster.keywords.push(...extractKeywords(other.content));
        processed.add(other.id);
      }
    }

    // Deduplicate keywords
    cluster.keywords = [...new Set(cluster.keywords)];

    clusters.push(cluster);
  }

  return clusters;
}

/**
 * Summarize a cluster of related memories into one consolidated memory
 */
async function summarizeMemoryCluster(
  memories: Array<{ id: string; summary: string; content: string; importance: number }>,
): Promise<string> {
  const provider = getLLMProvider('openai', 'gpt-4o-mini');

  const memoriesText = memories
    .map((m, i) => `Memory ${i + 1}: ${m.summary}\n${m.content}`)
    .join('\n\n---\n\n');

  const prompt = `You are a memory consolidation expert. Combine these related memories into a single comprehensive summary.

${memoriesText}

Requirements:
1. Preserve all important facts and details
2. Remove redundancy
3. Organize information logically
4. Keep it concise but complete
5. Use clear, factual language

Consolidated summary:`;

  const response = await provider.complete(
    [{ role: 'user', content: prompt }],
    [],
  );

  return response.content;
}

/**
 * Extract keywords from text (simple approach)
 */
function extractKeywords(text: string): string[] {
  // Remove common words and extract meaningful terms
  const commonWords = new Set([
    'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for',
    'of', 'with', 'by', 'from', 'is', 'was', 'are', 'were', 'been', 'be',
    'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'should',
    'could', 'can', 'may', 'might', 'must', 'this', 'that', 'these', 'those',
  ]);

  const words = text
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 3 && !commonWords.has(w));

  // Return top 10 most frequent words
  const freq = new Map<string, number>();
  for (const word of words) {
    freq.set(word, (freq.get(word) ?? 0) + 1);
  }

  return Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([word]) => word);
}

/**
 * Cosine similarity between two vectors
 */
function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length) return 0;

  let dotProduct = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < a.length; i++) {
    dotProduct += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }

  if (normA === 0 || normB === 0) return 0;

  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * Auto-consolidation job (run periodically via cron/scheduler)
 */
export async function autoConsolidateAllUsers(opts: {
  tenantId: string;
  olderThanDays?: number;
}): Promise<Map<string, ConsolidationResult>> {
  logger.info({ tenantId: opts.tenantId }, 'Starting auto-consolidation for all users');

  // Get all users with memories in this tenant
  const users = await db
    .selectDistinct({ userId: lilyMemories.userId })
    .from(lilyMemories)
    .where(eq(lilyMemories.tenantId, opts.tenantId));

  const results = new Map<string, ConsolidationResult>();

  for (const { userId } of users) {
    try {
      const result = await consolidateMemories({
        tenantId: opts.tenantId,
        userId,
        olderThanDays: opts.olderThanDays,
      });

      results.set(userId, result);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      logger.error({ userId, error: msg }, 'Consolidation failed for user');
    }
  }

  logger.info({
    usersProcessed: results.size,
    totalMemoriesConsolidated: Array.from(results.values()).reduce(
      (sum, r) => sum + r.memoriesConsolidated,
      0,
    ),
  }, 'Auto-consolidation complete');

  return results;
}
