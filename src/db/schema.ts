/**
 * db/schema.ts — Drizzle ORM table definitions for aurua-hazel.
 *
 * Tables:
 *   hazel_conversations   — top-level conversation threads (one per user session).
 *   hazel_messages        — individual messages within a conversation (user / assistant / tool).
 *   hazel_memories        — long-term semantic memories stored as pgvector embeddings.
 *   hazel_tools           — registered tool definitions available to the agent.
 *   hazel_tool_calls      — audit log of every tool invocation made by Hazel.
 *   hazel_api_keys        — external developer API keys for Hazel access.
 *
 * All primary keys are UUIDs (defaultRandom → gen_random_uuid()).
 * Timestamps use withTimezone to avoid DST ambiguity.
 * Compound indexes are co-located with table definitions.
 *
 * The `embedding` column on hazel_memories uses the `vector(1536)` type from
 * pgvector. Run `CREATE EXTENSION IF NOT EXISTS vector;` before migrating.
 */
import {
  pgTable,
  uuid,
  varchar,
  text,
  timestamp,
  boolean,
  jsonb,
  integer,
  index,
  customType,
} from 'drizzle-orm/pg-core';

// ── pgvector custom column type ──────────────────────────────────────────────
// Stores a float32 vector as the native `vector(n)` postgres type.
const vector = (name: string, dimensions: number) =>
  customType<{ data: number[]; driverData: string }>({
    dataType() {
      return `vector(${dimensions})`;
    },
    toDriver(value: number[]): string {
      return `[${value.join(',')}]`;
    },
    fromDriver(value: string): number[] {
      return value.replace(/[\[\]]/g, '').split(',').map(Number);
    },
  })(name);

// ── Conversations ────────────────────────────────────────────────────────────

export const hazelConversations = pgTable('hazel_conversations', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id').notNull(),
  userId: uuid('user_id').notNull(),
  title: varchar('title', { length: 500 }).default(''),
  model: varchar('model', { length: 100 }).default(''),
  provider: varchar('provider', { length: 50 }).default('openai'),
  systemPrompt: text('system_prompt').default(''),
  metadata: jsonb('metadata').default({}),
  isArchived: boolean('is_archived').default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
}, (t) => ({
  idxTenantUser: index('idx_hazel_conv_tenant_user').on(t.tenantId, t.userId),
  idxCreatedAt: index('idx_hazel_conv_created_at').on(t.tenantId, t.createdAt),
}));

// ── Messages ─────────────────────────────────────────────────────────────────

export const hazelMessages = pgTable('hazel_messages', {
  id: uuid('id').primaryKey().defaultRandom(),
  conversationId: uuid('conversation_id').notNull().references(() => hazelConversations.id, { onDelete: 'cascade' }),
  tenantId: uuid('tenant_id').notNull(),
  // role: 'user' | 'assistant' | 'tool' | 'system'
  role: varchar('role', { length: 20 }).notNull(),
  content: text('content').default(''),
  // For tool role: stores the raw tool result payload.
  toolCallId: varchar('tool_call_id', { length: 255 }).default(''),
  toolName: varchar('tool_name', { length: 255 }).default(''),
  // Full OpenAI/Anthropic message object stored for lossless replay.
  rawMessage: jsonb('raw_message').default({}),
  inputTokens: integer('input_tokens').default(0),
  outputTokens: integer('output_tokens').default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
}, (t) => ({
  idxConversation: index('idx_hazel_msg_conversation').on(t.conversationId),
  idxTenantCreated: index('idx_hazel_msg_tenant_created').on(t.tenantId, t.createdAt),
}));

// ── Long-term Memories (pgvector) ────────────────────────────────────────────

export const hazelMemories = pgTable('hazel_memories', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id').notNull(),
  userId: uuid('user_id').notNull(),
  conversationId: uuid('conversation_id'),
  // Human-readable summary of what was remembered.
  summary: text('summary').notNull(),
  // Full context chunk that was embedded.
  content: text('content').notNull(),
  // 1536-dimensional embedding (text-embedding-3-small).
  embedding: vector('embedding', 1536).notNull(),
  // 'episodic' | 'semantic' | 'procedural'
  memoryType: varchar('memory_type', { length: 30 }).default('episodic'),
  importance: integer('importance').default(5), // 1–10 scale
  metadata: jsonb('metadata').default({}),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
}, (t) => ({
  idxTenantUser: index('idx_hazel_mem_tenant_user').on(t.tenantId, t.userId),
  // HNSW index created manually in migration: CREATE INDEX ... USING hnsw (embedding vector_cosine_ops)
}));

// ── Tools ────────────────────────────────────────────────────────────────────

export const hazelTools = pgTable('hazel_tools', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: varchar('name', { length: 100 }).notNull().unique(),
  description: text('description').notNull(),
  // JSON Schema object describing input parameters.
  inputSchema: jsonb('input_schema').notNull().default({}),
  // 'builtin' | 'platform' | 'external'
  toolType: varchar('tool_type', { length: 30 }).default('builtin'),
  // HTTP endpoint for external tools; null for builtin/platform tools.
  endpoint: varchar('endpoint', { length: 1000 }).default(''),
  isEnabled: boolean('is_enabled').default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
}, (t) => ({
  idxEnabled: index('idx_hazel_tools_enabled').on(t.isEnabled),
}));

// ── Tool Call Audit Log ───────────────────────────────────────────────────────

export const hazelToolCalls = pgTable('hazel_tool_calls', {
  id: uuid('id').primaryKey().defaultRandom(),
  messageId: uuid('message_id').references(() => hazelMessages.id, { onDelete: 'cascade' }),
  conversationId: uuid('conversation_id').notNull(),
  tenantId: uuid('tenant_id').notNull(),
  toolName: varchar('tool_name', { length: 100 }).notNull(),
  toolCallId: varchar('tool_call_id', { length: 255 }).notNull(),
  input: jsonb('input').default({}),
  output: jsonb('output').default({}),
  // 'success' | 'error' | 'timeout'
  status: varchar('status', { length: 20 }).default('success'),
  durationMs: integer('duration_ms').default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
}, (t) => ({
  idxConversation: index('idx_hazel_tool_calls_conv').on(t.conversationId),
  idxTenant: index('idx_hazel_tool_calls_tenant').on(t.tenantId, t.createdAt),
}));

// ── External Developer API Keys ───────────────────────────────────────────────

export const hazelApiKeys = pgTable('hazel_api_keys', {
  id: uuid('id').primaryKey().defaultRandom(),
  tenantId: uuid('tenant_id').notNull(),
  userId: uuid('user_id').notNull(),
  // Stored as a bcrypt hash — never store plaintext.
  keyHash: varchar('key_hash', { length: 255 }).notNull(),
  // Last 4 chars of the key for display (e.g. "••••ab3f").
  keyHint: varchar('key_hint', { length: 8 }).notNull(),
  name: varchar('name', { length: 255 }).default(''),
  scopes: jsonb('scopes').default([]), // ['chat', 'memory:read', 'tools:execute']
  isRevoked: boolean('is_revoked').default(false),
  lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
}, (t) => ({
  idxTenantUser: index('idx_hazel_keys_tenant_user').on(t.tenantId, t.userId),
}));
