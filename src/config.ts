/**
 * config.ts — centralised runtime configuration for aurua-hazel.
 *
 * All values are read from environment variables at startup. Defaults are provided
 * for local development so the service can run without any env file.
 *
 * Port map:
 *   HTTP_PORT 3020  — Hono HTTP server (chat, completions, memory, tools).
 *   DATABASE_URL    — PostgreSQL (Aurora PG) connection string for Drizzle ORM + pgvector.
 *   REDIS_URL       — ioredis connection string (short-term memory, rate limiting, sessions).
 *   NATS_URL        — NATS JetStream connection (platform event consumer / tool invocations).
 *
 * LLM provider keys (at least one required in production):
 *   OPENAI_API_KEY      — OpenAI GPT-4o / o-series models.
 *   ANTHROPIC_API_KEY   — Anthropic Claude models.
 *   BEDROCK_REGION      — AWS region for Bedrock inference (uses IAM role in prod).
 *
 * Agent settings:
 *   HAZEL_DEFAULT_MODEL     — Default LLM model identifier.
 *   HAZEL_DEFAULT_PROVIDER  — 'openai' | 'anthropic' | 'bedrock'.
 *   HAZEL_MAX_TOOL_ROUNDS   — Max consecutive tool-call iterations per turn.
 *   HAZEL_MEMORY_TTL_SECS   — Redis short-term memory TTL in seconds.
 */
export const config = {
  /** Node environment: 'development' | 'staging' | 'production'. */
  environment: process.env.ENVIRONMENT || 'development',

  /** TCP port for the Hono HTTP server. Defaults to 3020. */
  httpPort: Number(process.env.HTTP_PORT || '3020'),

  /** PostgreSQL connection string. Drizzle ORM + pgvector uses node-postgres. */
  databaseUrl: process.env.DATABASE_URL || 'postgres://aurua:aurua@localhost:5432/aurua_hazel',

  /** Redis connection string. ioredis db=6 isolates Hazel state from other services. */
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379/6',

  /** NATS server URL for platform event consumption and tool invocation routing. */
  natsUrl: process.env.NATS_URL || 'nats://localhost:4222',

  // ── LLM providers ────────────────────────────────────────────────────────────

  /** OpenAI API key. Required when HAZEL_DEFAULT_PROVIDER='openai'. */
  openaiApiKey: process.env.OPENAI_API_KEY || '',

  /** Anthropic API key. Required when HAZEL_DEFAULT_PROVIDER='anthropic'. */
  anthropicApiKey: process.env.ANTHROPIC_API_KEY || '',

  /** AWS region for Bedrock. Uses instance IAM role in EKS — no explicit key needed. */
  bedrockRegion: process.env.BEDROCK_REGION || 'us-east-1',

  // ── Agent tuning ──────────────────────────────────────────────────────────────

  /** Default LLM provider: 'openai' | 'anthropic' | 'bedrock'. */
  defaultProvider: (process.env.HAZEL_DEFAULT_PROVIDER || 'openai') as 'openai' | 'anthropic' | 'bedrock',

  /** Default model identifier passed to the selected provider. */
  defaultModel: process.env.HAZEL_DEFAULT_MODEL || 'gpt-4o',

  /** Maximum number of tool-call iterations Hazel will perform in one turn. */
  maxToolRounds: Number(process.env.HAZEL_MAX_TOOL_ROUNDS || '8'),

  /** TTL in seconds for short-term Redis memory per conversation. */
  memoryTtlSecs: Number(process.env.HAZEL_MEMORY_TTL_SECS || '3600'),

  /** Maximum tokens to include from long-term memory context injection. */
  memoryContextTokens: Number(process.env.HAZEL_MEMORY_CONTEXT_TOKENS || '2000'),

  // ── Security ──────────────────────────────────────────────────────────────────

  /** Whether to require signed X-Platform-* headers (true in staging/production). */
  requireSignedPlatformHeaders: String(process.env.AURUA_REQUIRE_SIGNED_PLATFORM_HEADERS || '').toLowerCase() === 'true',

  /** HMAC secret for X-Platform-* header signing. */
  platformHeaderSigningSecret: process.env.AURUA_PLATFORM_HEADER_SIGNING_SECRET || '',

  /** API key for external developer access to Hazel (optional). */
  hazelApiKey: process.env.HAZEL_API_KEY || '',
};
