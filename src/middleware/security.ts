/**
 * middleware/security.ts — security middleware for aurua-hazel (Hono).
 *
 * Exports:
 *   securityHeaders         — standard HTTP security response headers.
 *   rateLimiter             — in-memory sliding-window rate limiter.
 *   platformTenantIsolation — validates X-Tenant-ID + optional HMAC signature.
 *   platformUpstreamProxy   — multi-platform upstream proxy shim.
 *   hazelApiKeyAuth         — validates Hazel developer API keys (Bearer token).
 */
import type { Context, Next, MiddlewareHandler } from 'hono';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { config } from '../config.js';

const PLATFORM_TENANT_MAP: Record<string, string> = {
  comm: 'hazel_comm',
  gaming: 'hazel_gaming',
  productivity: 'hazel_productivity',
  development: 'hazel_development',
  shared: 'hazel_shared',
};

function buildPlatformSignature(method: string, path: string, platform: string, tenantId: string, ts: string): Buffer {
  const payload = `${method}\n${path}\n${platform}\n${tenantId}\n${ts}`;
  return createHmac('sha256', config.platformHeaderSigningSecret).update(payload).digest();
}

// ── Security Headers ─────────────────────────────────────────────────────────

export const securityHeaders: MiddlewareHandler = async (c: Context, next: Next) => {
  await next();
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('X-Frame-Options', 'DENY');
  c.header('X-XSS-Protection', '0');
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
  c.header('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  c.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  c.header('Cross-Origin-Opener-Policy', 'same-origin');
  c.header('Cross-Origin-Resource-Policy', 'same-origin');
};

// ── Rate Limiter (in-memory sliding window) ──────────────────────────────────

const windowMap = new Map<string, number[]>();

setInterval(() => {
  const now = Date.now();
  for (const [key, timestamps] of windowMap) {
    const valid = timestamps.filter((t) => now - t < 60_000);
    if (valid.length === 0) windowMap.delete(key);
    else windowMap.set(key, valid);
  }
}, 60_000);

export function rateLimiter(opts: { max: number; windowMs: number }): MiddlewareHandler {
  return async (c: Context, next: Next) => {
    const ip = c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
    const now = Date.now();
    const timestamps = windowMap.get(ip) ?? [];
    const valid = timestamps.filter((t) => now - t < opts.windowMs);

    if (valid.length >= opts.max) {
      return c.json({ error: 'Too many requests' }, 429);
    }

    valid.push(now);
    windowMap.set(ip, valid);
    await next();
  };
}

// ── Platform Tenant Isolation ────────────────────────────────────────────────

export const platformTenantIsolation: MiddlewareHandler = async (c: Context, next: Next) => {
  const tenantId = c.req.header('x-tenant-id');
  const platform = c.req.header('x-platform');

  if (!tenantId) {
    return c.json({ error: 'Missing X-Tenant-ID header' }, 400);
  }

  if (platform && !PLATFORM_TENANT_MAP[platform]) {
    return c.json({ error: `Unknown platform: ${platform}` }, 400);
  }

  if (config.requireSignedPlatformHeaders && config.platformHeaderSigningSecret) {
    const ts = c.req.header('x-platform-ts') ?? '';
    const sig = c.req.header('x-platform-sig') ?? '';

    if (!ts || !sig) {
      return c.json({ error: 'Missing platform signature headers' }, 401);
    }

    const tsNum = Number(ts);
    if (Math.abs(Date.now() - tsNum) > 30_000) {
      return c.json({ error: 'Platform signature timestamp expired' }, 401);
    }

    const expected = buildPlatformSignature(c.req.method, new URL(c.req.url).pathname, platform ?? '', tenantId, ts);
    let provided: Buffer;
    try {
      provided = Buffer.from(sig, 'hex');
    } catch {
      return c.json({ error: 'Invalid signature format' }, 401);
    }

    if (expected.length !== provided.length || !timingSafeEqual(expected, provided)) {
      return c.json({ error: 'Invalid platform signature' }, 401);
    }
  }

  c.set('tenantId', tenantId);
  c.set('platform', platform ?? 'shared');
  await next();
};

// ── Platform Upstream Proxy (shim) ───────────────────────────────────────────

export const platformUpstreamProxy: MiddlewareHandler = async (_c: Context, next: Next) => {
  // In production this middleware would resolve the correct upstream Hazel
  // instance for the given tenant/platform and proxy accordingly.
  // For now it's a pass-through; routing is handled at the Kong/gateway layer.
  await next();
};

// ── Hazel API Key Auth ───────────────────────────────────────────────────────

export const hazelApiKeyAuth: MiddlewareHandler = async (c: Context, next: Next) => {
  const authHeader = c.req.header('authorization') ?? '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';

  // If a static HAZEL_API_KEY is configured, use it as a fast path (dev/CI).
  if (config.hazelApiKey && token === config.hazelApiKey) {
    await next();
    return;
  }

  if (!token) {
    return c.json({ error: 'Authorization required' }, 401);
  }

  // TODO: validate against hazel_api_keys table (bcrypt compare) for full
  // developer key support. For now, require the static key.
  return c.json({ error: 'Invalid API key' }, 401);
};
