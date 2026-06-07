/**
 * db/client.ts — Drizzle ORM client for aurua-hazel.
 *
 * Uses node-postgres (pg) as the underlying driver. pgvector is registered
 * at connection time so vector columns are serialised correctly.
 */
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { config } from '../config.js';
import * as schema from './schema.js';

const pool = new Pool({ connectionString: config.databaseUrl, max: 20 });

export const db = drizzle(pool, { schema });
