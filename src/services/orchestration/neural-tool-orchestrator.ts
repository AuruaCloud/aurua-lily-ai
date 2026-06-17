/**
 * services/orchestration/neural-tool-orchestrator.ts — Intelligent tool selection.
 *
 * Advanced tool orchestration inspired by Claude's tool use & Copilot's agent patterns:
 *   - Predictive tool selection based on query analysis
 *   - Dynamic tool chaining and sequencing
 *   - Parallel execution optimization
 *   - Tool dependency resolution
 *   - Fallback strategies for failures
 *
 * Makes tool execution smarter and more efficient.
 */
import type { ToolContext } from '../tools/index.js';
import { getAllToolDefinitions, getTool } from '../tools/index.js';
import { globalLearningSystem } from '../learning/adaptive-learning.js';
import { getLLMProvider } from '../llm/index.js';
import pino from 'pino';

const logger = pino({ name: 'neural-orchestrator' });

export interface ToolPlan {
  toolName: string;
  parameters: Record<string, unknown>;
  dependencies: string[]; // Tool names this depends on
  priority: number; // 1-10, higher = more important
  confidence: number; // 0-1, how confident we are this tool is needed
  fallbackTools?: string[]; // Alternative tools if this fails
}

export interface ExecutionPlan {
  steps: ToolPlan[];
  parallelGroups: ToolPlan[][]; // Groups of tools that can run in parallel
  estimatedDurationMs: number;
  riskScore: number; // 0-1, likelihood of failure
}

// ══════════════════════════════════════════════════════════════════════════════
// Neural Tool Orchestrator
// ══════════════════════════════════════════════════════════════════════════════

export class NeuralToolOrchestrator {
  /**
   * Analyze query and predict which tools will be needed
   */
  async predictRequiredTools(
    query: string,
    context: ToolContext,
  ): Promise<ToolPlan[]> {
    // Use smart heuristics for tool prediction (no external LLM needed!)
    const plans: ToolPlan[] = [];
    const lower = query.toLowerCase();
    
    // Code execution tools
    if (/run|execute|code|script|test|calculate/.test(lower)) {
      plans.push({
        toolName: 'lily_code_interpreter',
        parameters: {},
        dependencies: [],
        priority: 8,
        confidence: 0.85,
        fallbackTools: [],
      });
    }
    
    // Web search tools
    if (/search|find|lookup|what is|who is|latest/.test(lower)) {
      plans.push({
        toolName: 'lily_web_search',
        parameters: {},
        dependencies: [],
        priority: 7,
        confidence: 0.8,
        fallbackTools: [],
      });
    }
    
    // File operations
    if (/read|open|file|document/.test(lower)) {
      plans.push({
        toolName: 'lily_file_read',
        parameters: {},
        dependencies: [],
        priority: 6,
        confidence: 0.75,
        fallbackTools: [],
      });
    }
    
    if (/write|save|create.*file/.test(lower)) {
      plans.push({
        toolName: 'lily_file_write',
        parameters: {},
        dependencies: [],
        priority: 6,
        confidence: 0.75,
        fallbackTools: [],
      });
    }
    
    logger.info({ toolCount: plans.length }, 'Predicted required tools (heuristic)');
    
    return plans.sort((a, b) => b.priority - a.priority);
  }

  /**
   * Create execution plan with parallel groups
   */
  async createExecutionPlan(
    toolPlans: ToolPlan[],
    context: ToolContext,
  ): Promise<ExecutionPlan> {
    // Build dependency graph
    const dependencyGraph = this.buildDependencyGraph(toolPlans);

    // Group tools by dependencies
    const parallelGroups = this.groupByDependencies(toolPlans, dependencyGraph);

    // Estimate duration
    const estimatedDurationMs = parallelGroups.reduce((sum, group) => {
      // Parallel group takes time of slowest tool
      const maxGroupTime = Math.max(
        ...group.map((plan) => this.estimateToolDuration(plan.toolName)),
      );
      return sum + maxGroupTime;
    }, 0);

    // Calculate risk score
    const riskScore = toolPlans.reduce((sum, plan) => {
      return sum + (1 - plan.confidence);
    }, 0) / toolPlans.length;

    return {
      steps: toolPlans,
      parallelGroups,
      estimatedDurationMs,
      riskScore,
    };
  }

  /**
   * Execute tools with intelligent orchestration
   */
  async executeWithOrchestration(
    plan: ExecutionPlan,
    context: ToolContext,
  ): Promise<Map<string, string>> {
    const results = new Map<string, string>();
    const startTime = Date.now();

    logger.info({
      totalSteps: plan.steps.length,
      parallelGroups: plan.parallelGroups.length,
      estimatedDurationMs: plan.estimatedDurationMs,
      riskScore: plan.riskScore.toFixed(2),
    }, 'Starting orchestrated execution');

    // Execute each parallel group sequentially
    for (let groupIdx = 0; groupIdx < plan.parallelGroups.length; groupIdx++) {
      const group = plan.parallelGroups[groupIdx];

      logger.info({ groupIdx, toolCount: group.length }, 'Executing parallel group');

      // Execute tools in group in parallel
      const groupPromises = group.map(async (toolPlan) => {
        const tool = getTool(toolPlan.toolName);

        if (!tool) {
          logger.warn({ toolName: toolPlan.toolName }, 'Tool not found');
          return;
        }

        const toolStartTime = Date.now();
        let success = false;

        try {
          const result = await tool.execute(toolPlan.parameters, context);
          results.set(toolPlan.toolName, result);
          success = true;

          logger.info({
            toolName: toolPlan.toolName,
            executionTimeMs: Date.now() - toolStartTime,
          }, 'Tool executed successfully');
        } catch (err: any) {
          logger.error({
            toolName: toolPlan.toolName,
            error: err.message,
          }, 'Tool execution failed');

          // Try fallback tools
          if (toolPlan.fallbackTools && toolPlan.fallbackTools.length > 0) {
            for (const fallbackName of toolPlan.fallbackTools) {
              const fallbackTool = getTool(fallbackName);
              if (fallbackTool) {
                try {
                  logger.info({ originalTool: toolPlan.toolName, fallbackTool: fallbackName }, 'Trying fallback');
                  const result = await fallbackTool.execute(toolPlan.parameters, context);
                  results.set(toolPlan.toolName, result);
                  success = true;
                  break;
                } catch {
                  // Continue to next fallback
                }
              }
            }
          }

          if (!success) {
            results.set(toolPlan.toolName, `Error: ${err.message}`);
          }
        }

        // Record execution for learning
        await globalLearningSystem.recordToolExecution(
          toolPlan.toolName,
          success,
          Date.now() - toolStartTime,
          context,
        );
      });

      await Promise.all(groupPromises);
    }

    const totalDurationMs = Date.now() - startTime;

    logger.info({
      totalDurationMs,
      estimatedDurationMs: plan.estimatedDurationMs,
      accuracy: ((plan.estimatedDurationMs / totalDurationMs) * 100).toFixed(0) + '%',
      resultsCount: results.size,
    }, 'Orchestrated execution complete');

    return results;
  }

  /**
   * Build dependency graph between tools
   */
  private buildDependencyGraph(toolPlans: ToolPlan[]): Map<string, Set<string>> {
    const graph = new Map<string, Set<string>>();

    for (const plan of toolPlans) {
      const deps = new Set(plan.dependencies);
      graph.set(plan.toolName, deps);
    }

    return graph;
  }

  /**
   * Group tools into parallel execution groups based on dependencies
   */
  private groupByDependencies(
    toolPlans: ToolPlan[],
    dependencyGraph: Map<string, Set<string>>,
  ): ToolPlan[][] {
    const groups: ToolPlan[][] = [];
    const executed = new Set<string>();

    while (executed.size < toolPlans.length) {
      const currentGroup: ToolPlan[] = [];

      for (const plan of toolPlans) {
        if (executed.has(plan.toolName)) continue;

        const deps = dependencyGraph.get(plan.toolName) || new Set();
        const allDepsExecuted = Array.from(deps).every((dep) => executed.has(dep));

        if (allDepsExecuted) {
          currentGroup.push(plan);
          executed.add(plan.toolName);
        }
      }

      if (currentGroup.length > 0) {
        groups.push(currentGroup);
      } else {
        // Circular dependency or error - break
        break;
      }
    }

    return groups;
  }

  /**
   * Find fallback tools for a given tool
   */
  private findFallbackTools(toolName: string, allTools: any[]): string[] {
    // Simple heuristic: tools with similar names or descriptions
    const fallbacks: string[] = [];

    const baseName = toolName.split('_')[0]; // e.g., "github" from "github_create_issue"

    for (const tool of allTools) {
      if (tool.name !== toolName && tool.name.includes(baseName)) {
        fallbacks.push(tool.name);
      }
    }

    return fallbacks.slice(0, 2); // Max 2 fallbacks
  }

  /**
   * Estimate tool execution duration based on tool type
   */
  private estimateToolDuration(toolName: string): number {
    // Heuristic estimates
    if (toolName.includes('file')) return 50;
    if (toolName.includes('git')) return 200;
    if (toolName.includes('api') || toolName.includes('http')) return 500;
    if (toolName.includes('image') || toolName.includes('video')) return 3000;
    if (toolName.includes('ml') || toolName.includes('train')) return 10000;

    return 1000; // Default 1 second
  }

  /**
   * Optimize tool sequence based on learned patterns
   */
  async optimizeSequence(
    toolPlans: ToolPlan[],
    context: ToolContext,
  ): Promise<ToolPlan[]> {
    // Sort by priority and confidence
    return toolPlans.sort((a, b) => {
      const scoreA = a.priority * a.confidence;
      const scoreB = b.priority * b.confidence;
      return scoreB - scoreA;
    });
  }
}

/**
 * Global singleton instance
 */
export const globalOrchestrator = new NeuralToolOrchestrator();
