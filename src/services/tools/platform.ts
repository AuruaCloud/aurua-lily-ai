/**
 * services/tools/platform.ts — Aurua platform integration tool for Hazel.
 *
 * Gives Hazel the ability to interact with the Aurua platform on behalf of
 * the authenticated user: look up user profiles, query stream status,
 * check presence, search notes (aurua-notes, future), etc.
 *
 * All calls are made via internal service-to-service HTTP with the tenant
 * and user context forwarded. This tool is intentionally read-only by default;
 * write actions require explicit `hazel:platform:write` scope on the API key.
 *
 * Tool name: hazel_platform
 */
import type { HazelTool, ToolContext } from './index.js';

const PLATFORM_GATEWAY = process.env.PLATFORM_GATEWAY_URL ?? 'http://localhost:3000';

type PlatformAction =
  | 'get_user_profile'
  | 'get_stream_status'
  | 'get_presence'
  | 'search_users';

export const platformTool: HazelTool = {
  name: 'hazel_platform',
  description: 'Interact with the Aurua platform. Use this to look up user profiles, check stream status, get presence information, or search for users. Only use this when the user is asking about something on the Aurua platform.',
  parameters: {
    type: 'object',
    properties: {
      action: {
        type: 'string',
        enum: ['get_user_profile', 'get_stream_status', 'get_presence', 'search_users'],
        description: 'The platform action to perform.',
      },
      userId: {
        type: 'string',
        description: 'Target user ID (UUID) for user-specific actions.',
      },
      query: {
        type: 'string',
        description: 'Search query string for search_users action.',
      },
    },
    required: ['action'],
  },

  async execute(args: Record<string, unknown>, ctx: ToolContext): Promise<string> {
    const action = args['action'] as PlatformAction;

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Tenant-ID': ctx.tenantId,
      'X-User-ID': ctx.userId,
      'X-Source-Service': 'aurua-hazel',
    };

    try {
      switch (action) {
        case 'get_user_profile': {
          const uid = String(args['userId'] ?? ctx.userId);
          const res = await fetch(`${PLATFORM_GATEWAY}/api/v1/users/${uid}`, { headers });
          if (!res.ok) return JSON.stringify({ error: `User not found (${res.status})` });
          return JSON.stringify(await res.json());
        }

        case 'get_stream_status': {
          const uid = String(args['userId'] ?? ctx.userId);
          const res = await fetch(`${PLATFORM_GATEWAY}/api/v1/streaming/status/${uid}`, { headers });
          if (!res.ok) return JSON.stringify({ error: `Stream status unavailable (${res.status})` });
          return JSON.stringify(await res.json());
        }

        case 'get_presence': {
          const uid = String(args['userId'] ?? ctx.userId);
          const res = await fetch(`${PLATFORM_GATEWAY}/api/v1/presence/${uid}`, { headers });
          if (!res.ok) return JSON.stringify({ error: `Presence unavailable (${res.status})` });
          return JSON.stringify(await res.json());
        }

        case 'search_users': {
          const q = encodeURIComponent(String(args['query'] ?? ''));
          const res = await fetch(`${PLATFORM_GATEWAY}/api/v1/users/search?q=${q}`, { headers });
          if (!res.ok) return JSON.stringify({ error: `Search failed (${res.status})` });
          return JSON.stringify(await res.json());
        }

        default:
          return JSON.stringify({ error: `Unknown action: ${action}` });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return JSON.stringify({ error: `Platform call failed: ${msg}` });
    }
  },
};
