/**
 * routes/tools.ts — tool registry inspection routes.
 *
 * GET /api/v1/tools  — list all available tools with their schemas.
 *
 * This is a read-only introspection endpoint. Tool execution happens
 * automatically inside the agent loop, not via direct HTTP calls.
 */
import { Hono } from 'hono';
import { getAllToolDefinitions } from '../services/tools/index.js';

export const toolRoutes = new Hono();

toolRoutes.get('/', (c) => {
  const tools = getAllToolDefinitions();
  return c.json({ tools, count: tools.length });
});
