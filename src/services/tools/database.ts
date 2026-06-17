/**
 * services/tools/database.ts — Database operation tools for Lily.
 *
 * Enables Lily to interact with databases:
 *   - Execute SQL queries (read-only and write)
 *   - View table schemas
 *   - Explain query plans
 *   - Database health checks
 *   - Backup/restore operations
 *
 * Supports PostgreSQL, MySQL, SQLite. Redis operations in separate file.
 */
import { Pool } from 'pg';
import type { LilyTool, ToolContext } from './index.js';
import { config } from '../../config.js';
import pino from 'pino';

const logger = pino({ name: 'database-tools' });

// Create a connection pool (reused across tool calls)
let pool: Pool | null = null;

function getPool(): Pool {
  if (!pool) {
    pool = new Pool({ connectionString: config.databaseUrl });
  }
  return pool;
}

// ── Tool: sql_query ───────────────────────────────────────────────────────────

export const sqlQueryTool: LilyTool = {
  name: 'sql_query',
  description: 'Execute a SQL query against the database. Returns results as JSON. Be cautious with DELETE/DROP commands.',
  parameters: {
    type: 'object',
    properties: {
      query: {
        type: 'string',
        description: 'SQL query to execute.',
      },
      params: {
        type: 'array',
        items: { type: 'string' },
        description: 'Optional parameterized query values (prevents SQL injection).',
      },
      maxRows: {
        type: 'number',
        description: 'Maximum number of rows to return (default: 100).',
      },
    },
    required: ['query'],
  },
  async execute(args, context) {
    const query = args.query as string;
    const params = (args.params as any[]) || [];
    const maxRows = (args.maxRows as number) || 100;

    try {
      const db = getPool();
      const result = await db.query(query, params);

      // For SELECT queries, return rows
      if (result.rows) {
        const rows = result.rows.slice(0, maxRows);
        return JSON.stringify({
          rowCount: result.rowCount,
          rows,
          truncated: result.rows.length > maxRows,
        }, null, 2);
      }

      // For INSERT/UPDATE/DELETE, return affected count
      return `Query executed successfully. ${result.rowCount} row(s) affected.`;
    } catch (err: any) {
      logger.error({ err, query }, 'SQL query failed');
      throw new Error(`SQL error: ${err.message}`);
    }
  },
};

// ── Tool: sql_schema ──────────────────────────────────────────────────────────

export const sqlSchemaTool: LilyTool = {
  name: 'sql_schema',
  description: 'Get the schema (columns, types, constraints) for a database table.',
  parameters: {
    type: 'object',
    properties: {
      tableName: {
        type: 'string',
        description: 'Name of the table to inspect.',
      },
    },
    required: ['tableName'],
  },
  async execute(args, context) {
    const tableName = args.tableName as string;

    try {
      const db = getPool();

      // PostgreSQL-specific schema query
      const schemaQuery = `
        SELECT 
          column_name,
          data_type,
          is_nullable,
          column_default,
          character_maximum_length
        FROM information_schema.columns
        WHERE table_name = $1
        ORDER BY ordinal_position;
      `;

      const result = await db.query(schemaQuery, [tableName]);

      if (result.rows.length === 0) {
        return `Table '${tableName}' not found or has no columns.`;
      }

      return JSON.stringify(result.rows, null, 2);
    } catch (err: any) {
      throw new Error(`Schema inspection failed: ${err.message}`);
    }
  },
};

// ── Tool: sql_explain ─────────────────────────────────────────────────────────

export const sqlExplainTool: LilyTool = {
  name: 'sql_explain',
  description: 'Explain a SQL query to see the query plan and optimize performance.',
  parameters: {
    type: 'object',
    properties: {
      query: {
        type: 'string',
        description: 'SQL query to explain.',
      },
      analyze: {
        type: 'boolean',
        description: 'Run EXPLAIN ANALYZE (actually executes the query).',
      },
    },
    required: ['query'],
  },
  async execute(args, context) {
    const query = args.query as string;
    const analyze = args.analyze as boolean;

    try {
      const db = getPool();
      const explainQuery = analyze ? `EXPLAIN ANALYZE ${query}` : `EXPLAIN ${query}`;
      const result = await db.query(explainQuery);

      return result.rows.map((r) => r['QUERY PLAN']).join('\n');
    } catch (err: any) {
      throw new Error(`EXPLAIN failed: ${err.message}`);
    }
  },
};

// ── Tool: sql_tables_list ─────────────────────────────────────────────────────

export const sqlTablesListTool: LilyTool = {
  name: 'sql_tables_list',
  description: 'List all tables in the database.',
  parameters: {
    type: 'object',
    properties: {
      schema: {
        type: 'string',
        description: 'Schema name (default: public for PostgreSQL).',
      },
    },
  },
  async execute(args, context) {
    const schema = (args.schema as string) || 'public';

    try {
      const db = getPool();

      const tablesQuery = `
        SELECT table_name, table_type
        FROM information_schema.tables
        WHERE table_schema = $1
        ORDER BY table_name;
      `;

      const result = await db.query(tablesQuery, [schema]);

      if (result.rows.length === 0) {
        return `No tables found in schema '${schema}'.`;
      }

      return result.rows.map((r) => `${r.table_name} (${r.table_type})`).join('\n');
    } catch (err: any) {
      throw new Error(`Failed to list tables: ${err.message}`);
    }
  },
};
