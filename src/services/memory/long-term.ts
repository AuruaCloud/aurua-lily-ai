/**
 * services/memory/long-term.ts — pgvector semantic long-term memory for Hazel.
 *
 * Responsibilities:
 *   - Store important facts / summaries as embeddings in hazel_memories.
 *   - Retrieve the top-K most relevant memories for a given query using
 *     cosine similarity (<=> operator) with an HNSW index.
 *   - Inject retrieved memories into the system prompt context window.
 *
 * The HNSW index must be created manually in a migration:
 *   CREATE INDEX hazel_memories_embedding_hnsw_idx
 *   ON hazel_memories USING hnsw (embedding vector_cosine_ops)
 *   WITH (m = 16, ef_construction = 64);
 */
import { sql, and, eq, isNull, gt } from 'drizzle-orm';
import { db } from '../../db/client.js';
import { hazelMemories } from '../../db/schema.js';
import { getLLMProvider } from '../llm/index.js';

const DEFAULT_TOP_K = 5;

export interface MemoryResult {
  id: string;
  summary: string;
  content: string;
  memoryType: string;
  importance: number;
  similarity: number;
}

/**
 * Store a new long-term memory for a user.
 * The content is embedded automatically using the default LLM provider.
 */
export async function storeMemory(opts: {
  tenantId: string;
  userId: string;
  conversationId?: string;
  summary: string;
  content: string;
  memoryType?: 'episodic' | 'semantic' | 'procedural';
  importance?: number;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  const provider = getLLMProvider();
  const embedding = await provider.embed(opts.content);

  await db.insert(hazelMemories).values({
    tenantId: opts.tenantId,
    userId: opts.userId,
    conversationId: opts.conversationId,
    summary: opts.summary,
    content: opts.content,
    embedding,
    memoryType: opts.memoryType ?? 'episodic',
    importance: opts.importance ?? 5,
    metadata: opts.metadata ?? {},
  });
}

/**
 * Retrieve the top-K most semantically similar memories for a given query string.
 * Filters by tenantId + userId, excludes expired memories.
 */
export async function retrieveMemories(opts: {
  tenantId: string;
  userId: string;
  query: string;
  topK?: number;
  minImportance?: number;
}): Promise<MemoryResult[]> {
  const provider = getLLMProvider();
  const queryEmbedding = await provider.embed(opts.query);
  const topK = opts.topK ?? DEFAULT_TOP_K;

  const embeddingLiteral = `[${queryEmbedding.join(',')}]`;

  const rows = await db.execute<{
    id: string;
    summary: string;
    content: string;
    memory_type: string;
    importance: number;
    similarity: number;
  }>(sql`
    SELECT
      id,
      summary,
      content,
      memory_type,
      importance,
      1 - (embedding <=> ${embeddingLiteral}::vector) AS similarity
    FROM hazel_memories
    WHERE
      tenant_id = ${opts.tenantId}
      AND user_id = ${opts.userId}
      AND (expires_at IS NULL OR expires_at > NOW())
      AND importance >= ${opts.minImportance ?? 1}
    ORDER BY embedding <=> ${embeddingLiteral}::vector
    LIMIT ${topK}
  `);

  return rows.rows.map((r) => ({
    id: r.id,
    summary: r.summary,
    content: r.content,
    memoryType: r.memory_type,
    importance: r.importance,
    similarity: r.similarity,
  }));
}

/**
 * Build a compact memory context string suitable for injection into a system prompt.
 * Limits total length to avoid blowing the context window.
 */
export function buildMemoryContext(memories: MemoryResult[], maxChars = 3000): string {
  if (memories.length === 0) return '';

  const lines: string[] = ['--- Relevant memories from past conversations ---'];
  let chars = lines[0].length;

  for (const m of memories) {
    const line = `[${m.memoryType}] ${m.summary}`;
    if (chars + line.length > maxChars) break;
    lines.push(line);
    chars += line.length + 1;
  }

  lines.push('--- End of memories ---');
  return lines.join('\n');
}
