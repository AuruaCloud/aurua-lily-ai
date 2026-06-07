/**
 * services/tools/index.ts — Hazel tool registry.
 *
 * All built-in tools are registered here. The agent loop calls getTool() to
 * look up and execute a tool by name. New tools are added by:
 *   1. Implementing the HazelTool interface.
 *   2. Importing and registering it in the TOOLS map below.
 */
import type { ToolDefinition } from '../llm/index.js';
import { webSearchTool } from './web-search.js';
import { codeInterpreterTool } from './code-interpreter.js';
import { platformTool } from './platform.js';

export interface HazelTool {
  /** Machine-readable name (matches ToolDefinition.name). */
  name: string;
  /** Human-readable description passed to the LLM. */
  description: string;
  /** JSON Schema for the input parameters. */
  parameters: Record<string, unknown>;
  /** Execute the tool and return a string result. */
  execute(args: Record<string, unknown>, context: ToolContext): Promise<string>;
}

export interface ToolContext {
  tenantId: string;
  userId: string;
  conversationId: string;
}

// ── Registry ─────────────────────────────────────────────────────────────────

const TOOLS: Map<string, HazelTool> = new Map([
  [webSearchTool.name, webSearchTool],
  [codeInterpreterTool.name, codeInterpreterTool],
  [platformTool.name, platformTool],
]);

/** Look up a registered tool by name. Returns undefined if not found. */
export function getTool(name: string): HazelTool | undefined {
  return TOOLS.get(name);
}

/** Return all tool definitions to pass to the LLM. */
export function getAllToolDefinitions(): ToolDefinition[] {
  return Array.from(TOOLS.values()).map((t) => ({
    name: t.name,
    description: t.description,
    parameters: t.parameters,
  }));
}
