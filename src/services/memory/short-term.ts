/**
 * services/memory/short-term.ts — Redis-backed sliding-window conversation memory.
 *
 * Stores the last N messages for a conversation in a Redis list with a TTL.
 * Each key is scoped to tenantId + conversationId so tenant isolation is guaranteed.
 *
 * The list is capped at MAX_MESSAGES to bound memory usage; oldest messages
 * are evicted from the left when the cap is reached (LTRIM).
 * 
 * Gracefully falls back to in-memory storage if Redis is unavailable.
 */
import Redis from 'ioredis';
import { config } from '../../config.js';
import type { ChatMessage } from '../llm/index.js';

const MAX_MESSAGES = 100;

let _redis: Redis | null = null;
let _redisAvailable = true;
const _inMemoryFallback = new Map<string, ChatMessage[]>();

function getRedis(): Redis | null {
  if (!_redis && _redisAvailable) {
    try {
      _redis = new Redis(config.redisUrl, { 
        lazyConnect: false,
        maxRetriesPerRequest: 1,
        retryStrategy: () => null, // Disable automatic reconnection
        enableOfflineQueue: false,
      });
      
      _redis.on('error', (err) => {
        console.warn('[short-term-memory] Redis unavailable, using in-memory fallback:', err.message);
        _redisAvailable = false;
      });
    } catch (err) {
      console.warn('[short-term-memory] Redis connection failed, using in-memory fallback');
      _redisAvailable = false;
      return null;
    }
  }
  return _redisAvailable ? _redis : null;
}

function key(tenantId: string, conversationId: string): string {
  return `lily:mem:${tenantId}:${conversationId}`;
}

/** Append a message to the short-term memory buffer. */
export async function appendMessage(tenantId: string, conversationId: string, message: ChatMessage): Promise<void> {
  const redis = getRedis();
  const k = key(tenantId, conversationId);
  
  if (redis && _redisAvailable) {
    try {
      const serialised = JSON.stringify(message);
      const pipeline = redis.pipeline();
      pipeline.rpush(k, serialised);
      pipeline.ltrim(k, -MAX_MESSAGES, -1);
      pipeline.expire(k, config.memoryTtlSecs);
      await pipeline.exec();
      return;
    } catch (err) {
      console.warn('[short-term-memory] Redis operation failed, falling back to in-memory');
      _redisAvailable = false;
    }
  }
  
  // In-memory fallback
  const messages = _inMemoryFallback.get(k) || [];
  messages.push(message);
  if (messages.length > MAX_MESSAGES) {
    messages.shift();
  }
  _inMemoryFallback.set(k, messages);
}

/** Retrieve all messages in the short-term buffer (oldest first). */
export async function getMessages(tenantId: string, conversationId: string): Promise<ChatMessage[]> {
  const redis = getRedis();
  const k = key(tenantId, conversationId);
  
  if (redis && _redisAvailable) {
    try {
      const raw = await redis.lrange(k, 0, -1);
      return raw.map((s) => JSON.parse(s) as ChatMessage);
    } catch (err) {
      console.warn('[short-term-memory] Redis operation failed, falling back to in-memory');
      _redisAvailable = false;
    }
  }
  
  // In-memory fallback
  return _inMemoryFallback.get(k) || [];
}

/** Clear the short-term buffer for a conversation (e.g. on session end). */
export async function clearMessages(tenantId: string, conversationId: string): Promise<void> {
  const redis = getRedis();
  const k = key(tenantId, conversationId);
  
  if (redis && _redisAvailable) {
    try {
      await redis.del(k);
      return;
    } catch (err) {
      console.warn('[short-term-memory] Redis operation failed, falling back to in-memory');
      _redisAvailable = false;
    }
  }
  
  // In-memory fallback
  _inMemoryFallback.delete(k);
}
