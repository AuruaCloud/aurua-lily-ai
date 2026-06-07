/**
 * services/memory/short-term.ts — Redis-backed sliding-window conversation memory.
 *
 * Stores the last N messages for a conversation in a Redis list with a TTL.
 * Each key is scoped to tenantId + conversationId so tenant isolation is guaranteed.
 *
 * The list is capped at MAX_MESSAGES to bound memory usage; oldest messages
 * are evicted from the left when the cap is reached (LTRIM).
 */
import Redis from 'ioredis';
import { config } from '../../config.js';
import type { ChatMessage } from '../llm/index.js';

const MAX_MESSAGES = 100;

let _redis: Redis | null = null;

function getRedis(): Redis {
  if (!_redis) {
    _redis = new Redis(config.redisUrl, { lazyConnect: true, maxRetriesPerRequest: 3 });
  }
  return _redis;
}

function key(tenantId: string, conversationId: string): string {
  return `hazel:mem:${tenantId}:${conversationId}`;
}

/** Append a message to the short-term memory buffer. */
export async function appendMessage(tenantId: string, conversationId: string, message: ChatMessage): Promise<void> {
  const redis = getRedis();
  const k = key(tenantId, conversationId);
  const serialised = JSON.stringify(message);

  const pipeline = redis.pipeline();
  pipeline.rpush(k, serialised);
  pipeline.ltrim(k, -MAX_MESSAGES, -1);
  pipeline.expire(k, config.memoryTtlSecs);
  await pipeline.exec();
}

/** Retrieve all messages in the short-term buffer (oldest first). */
export async function getMessages(tenantId: string, conversationId: string): Promise<ChatMessage[]> {
  const redis = getRedis();
  const raw = await redis.lrange(key(tenantId, conversationId), 0, -1);
  return raw.map((s) => JSON.parse(s) as ChatMessage);
}

/** Clear the short-term buffer for a conversation (e.g. on session end). */
export async function clearMessages(tenantId: string, conversationId: string): Promise<void> {
  await getRedis().del(key(tenantId, conversationId));
}
