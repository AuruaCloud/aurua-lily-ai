/**
 * index.ts — entry point for aurua-hazel.
 *
 * Responsibilities:
 *   1. Build the Hono application with global middleware (security headers,
 *      tenant isolation, platform upstream proxy).
 *   2. Register all route groups under /api/v1/.
 *   3. Connect to NATS and start the Hazel event consumer.
 *   4. Start the Hono HTTP server on the configured port.
 *
 * Hazel — Aurua's advanced AI assistant.
 * Powered by OpenAI / Anthropic / AWS Bedrock with pgvector long-term memory.
 */
import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { connect, type NatsConnection } from 'nats';
import { config } from './config.js';
import { chatRoutes } from './routes/chat.js';
import { completionsRoutes } from './routes/completions.js';
import { memoryRoutes } from './routes/memory.js';
import { toolRoutes } from './routes/tools.js';
import { NatsConsumer } from './services/nats-consumer.js';
import { platformTenantIsolation, securityHeaders, hazelApiKeyAuth } from './middleware/security.js';
import { platformUpstreamProxy } from './middleware/security.js';

const app = new Hono();

// ── Global middleware ─────────────────────────────────────────────────────────

app.use('*', securityHeaders);
app.use('/api/v1/*', platformTenantIsolation);
app.use('/api/v1/*', platformUpstreamProxy);

// ── Health check ──────────────────────────────────────────────────────────────

app.get('/health', (c) => c.json({ status: 'ok', service: 'aurua-hazel', version: '0.1.0' }));

// ── API routes ────────────────────────────────────────────────────────────────

// Internal platform-facing routes (no external API key required).
app.route('/api/v1/chat', chatRoutes);
app.route('/api/v1/memory', memoryRoutes);
app.route('/api/v1/tools', toolRoutes);

// OpenAI-compatible completions endpoint — requires Hazel API key for external access.
app.use('/api/v1/completions/*', hazelApiKeyAuth);
app.route('/api/v1/completions', completionsRoutes);

// ── Bootstrap ─────────────────────────────────────────────────────────────────

async function main() {
  let nats: NatsConnection | undefined;

  try {
    nats = await connect({ servers: config.natsUrl });
    console.log('[hazel] Connected to NATS');

    const consumer = new NatsConsumer(nats);
    await consumer.start();
  } catch (err) {
    console.warn('[hazel] NATS unavailable — starting without event consumer:', err);
  }

  serve({ fetch: app.fetch, port: config.httpPort }, (info) => {
    console.log(`[hazel] Hazel AI service listening on http://localhost:${info.port}`);
    console.log(`[hazel] Provider: ${config.defaultProvider} / Model: ${config.defaultModel}`);
    console.log(`[hazel] Environment: ${config.environment}`);
  });
}

main().catch((err) => {
  console.error('[hazel] Fatal startup error:', err);
  process.exit(1);
});
