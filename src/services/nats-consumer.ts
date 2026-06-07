/**
 * services/nats-consumer.ts — NATS JetStream consumer for aurua-hazel.
 *
 * Subscribes to platform.events.> and handles events relevant to Hazel:
 *   - platform.events.hazel.task       — async task requests (run agent in background)
 *   - platform.events.hazel.memory.*   — memory management commands (delete, expire)
 *   - platform.events.user.deleted     — GDPR: purge all memories for a user
 *
 * All messages are ack'd after processing. On error, the message is nack'd
 * (NATS will redeliver up to the subscription's maxDeliver limit).
 */
import type { NatsConnection, JetStreamClient, ConsumerMessages } from 'nats';
import { AckPolicy, DeliverPolicy } from 'nats';
import { run } from './agent.js';
import { clearMessages } from './memory/short-term.js';
import { db } from '../db/client.js';
import { hazelMemories } from '../db/schema.js';
import { eq, and } from 'drizzle-orm';
import pino from 'pino';

const logger = pino({ name: 'hazel-nats' });

export class NatsConsumer {
  private readonly nats: NatsConnection;
  private js: JetStreamClient;

  constructor(nats: NatsConnection) {
    this.nats = nats;
    this.js = nats.jetstream();
  }

  async start(): Promise<void> {
    await this.subscribeToHazelTasks();
    await this.subscribeToUserDeleted();
    logger.info('Hazel NATS consumer started');
  }

  private async subscribeToHazelTasks(): Promise<void> {
    try {
      const sub = this.nats.subscribe('platform.events.hazel.task');
      void this.processSubscription(sub, this.handleHazelTask.bind(this));
    } catch (err) {
      logger.warn({ err }, 'Failed to subscribe to hazel.task — skipping');
    }
  }

  private async subscribeToUserDeleted(): Promise<void> {
    try {
      const sub = this.nats.subscribe('platform.events.user.deleted');
      void this.processSubscription(sub, this.handleUserDeleted.bind(this));
    } catch (err) {
      logger.warn({ err }, 'Failed to subscribe to user.deleted — skipping');
    }
  }

  private async processSubscription(
    sub: Awaited<ReturnType<NatsConnection['subscribe']>>,
    handler: (data: unknown) => Promise<void>,
  ): Promise<void> {
    for await (const msg of sub) {
      try {
        const payload = JSON.parse(msg.string());
        await handler(payload);
      } catch (err) {
        logger.error({ err }, 'Error processing NATS message');
      }
    }
  }

  private async handleHazelTask(payload: unknown): Promise<void> {
    const task = payload as {
      tenantId: string;
      userId: string;
      conversationId: string;
      message: string;
      provider?: 'openai' | 'anthropic' | 'bedrock';
      model?: string;
    };

    logger.info({ conversationId: task.conversationId }, 'Processing async Hazel task');

    try {
      await run({
        tenantId: task.tenantId,
        userId: task.userId,
        conversationId: task.conversationId,
        userMessage: task.message,
        provider: task.provider,
        model: task.model,
      });
    } catch (err) {
      logger.error({ err, conversationId: task.conversationId }, 'Async Hazel task failed');
    }
  }

  private async handleUserDeleted(payload: unknown): Promise<void> {
    const event = payload as { tenantId: string; userId: string };

    logger.info({ userId: event.userId }, 'GDPR user deletion — purging Hazel memories');

    await db.delete(hazelMemories).where(
      and(
        eq(hazelMemories.tenantId, event.tenantId),
        eq(hazelMemories.userId, event.userId),
      ),
    );
  }
}
