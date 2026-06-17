/**
 * index.ts — entry point for aurua-lily.
 *
 * Responsibilities:
 *   1. Build the Hono application with global middleware (security headers,
 *      tenant isolation, platform upstream proxy).
 *   2. Register all route groups under /api/v1/.
 *   3. Connect to NATS and start the Lily event consumer.
 *   4. Start the Hono HTTP server on the configured port.
 *
 * Lily — Aurua's advanced AI assistant.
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
import { globalTrainingCollector } from './services/training-data-collector.js';
import { platformTenantIsolation, securityHeaders, lilyApiKeyAuth } from './middleware/security.js';
import { platformUpstreamProxy } from './middleware/security.js';

const app = new Hono();

// ── Global middleware ─────────────────────────────────────────────────────────

app.use('*', securityHeaders);
app.use('/api/v1/*', platformTenantIsolation);
app.use('/api/v1/*', platformUpstreamProxy);

// ── Health check ──────────────────────────────────────────────────────────────

app.get('/health', (c) => c.json({ status: 'ok', service: 'aurua-lily', version: '0.1.0' }));

// ── API routes ────────────────────────────────────────────────────────────────

// Internal platform-facing routes (no external API key required).
app.route('/api/v1/chat', chatRoutes);
app.route('/api/v1/memory', memoryRoutes);
app.route('/api/v1/tools', toolRoutes);

// OpenAI-compatible completions endpoint — requires Lily API key for external access.
app.use('/api/v1/completions/*', lilyApiKeyAuth);
app.route('/api/v1/completions', completionsRoutes);

// ── Bootstrap ─────────────────────────────────────────────────────────────────

async function main() {
  // Initialize training data collector
  await globalTrainingCollector.initialize();
  console.log('[lily] Training data collector initialized — storing conversations for future model training');
  
  let nats: NatsConnection | undefined;

  try {
    nats = await connect({ servers: config.natsUrl });
    console.log('[lily] Connected to NATS');

    const consumer = new NatsConsumer(nats);
    await consumer.start();
  } catch (err) {
    console.warn('[lily] NATS unavailable — starting without event consumer:', err);
  }

  serve({ fetch: app.fetch, port: config.httpPort }, (info) => {
    console.log(`[lily] Lily AI service listening on http://localhost:${info.port}`);
    console.log(`[lily] Provider: ${config.defaultProvider} / Model: ${config.defaultModel}`);
    console.log(`[lily] Environment: ${config.environment}`);
  });
}

main().catch((err) => {
  console.error('[lily] Fatal startup error:', err);
  process.exit(1);
});
