/**
 * services/tools/web-search.ts — web search tool for Hazel.
 *
 * Uses the Brave Search API (privacy-respecting, no user tracking).
 * Falls back gracefully if BRAVE_SEARCH_API_KEY is not set.
 *
 * Tool name: hazel_web_search
 */
import type { HazelTool, ToolContext } from './index.js';

const BRAVE_API_KEY = process.env.BRAVE_SEARCH_API_KEY ?? '';
const BRAVE_SEARCH_URL = 'https://api.search.brave.com/res/v1/web/search';

export const webSearchTool: HazelTool = {
  name: 'hazel_web_search',
  description: 'Search the web for up-to-date information. Use this when the user asks about recent events, facts you are unsure about, or anything that may have changed after your training cutoff.',
  parameters: {
    type: 'object',
    properties: {
      query: {
        type: 'string',
        description: 'The search query to look up.',
      },
      count: {
        type: 'number',
        description: 'Number of results to return (1–10). Defaults to 5.',
      },
    },
    required: ['query'],
  },

  async execute(args: Record<string, unknown>, _ctx: ToolContext): Promise<string> {
    const query = String(args['query'] ?? '');
    const count = Math.min(Number(args['count'] ?? 5), 10);

    if (!BRAVE_API_KEY) {
      return JSON.stringify({ error: 'Web search is not configured (missing BRAVE_SEARCH_API_KEY).' });
    }

    const url = new URL(BRAVE_SEARCH_URL);
    url.searchParams.set('q', query);
    url.searchParams.set('count', String(count));
    url.searchParams.set('text_decorations', '0');
    url.searchParams.set('search_lang', 'en');

    const response = await fetch(url.toString(), {
      headers: {
        'Accept': 'application/json',
        'Accept-Encoding': 'gzip',
        'X-Subscription-Token': BRAVE_API_KEY,
      },
    });

    if (!response.ok) {
      return JSON.stringify({ error: `Search failed: ${response.status} ${response.statusText}` });
    }

    const data = await response.json() as {
      web?: { results?: Array<{ title: string; url: string; description: string }> };
    };

    const results = (data.web?.results ?? []).slice(0, count).map((r) => ({
      title: r.title,
      url: r.url,
      snippet: r.description,
    }));

    return JSON.stringify({ results });
  },
};
