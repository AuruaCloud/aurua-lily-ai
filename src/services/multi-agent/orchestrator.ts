/**
 * services/multi-agent/orchestrator.ts — Multi-agent orchestration system for Lily.
 *
 * For complex, multi-step tasks, the orchestrator spawns specialist agents
 * that work in parallel or sequence. Each specialist is an expert in their domain:
 *   - CoderAgent: Programming, debugging, refactoring
 *   - ResearchAgent: Deep research, fact-checking, citations
 *   - DataAgent: SQL, analytics, data science
 *   - CreativeAgent: Writing, brainstorming, content creation
 *   - OpsAgent: DevOps, deployment, system administration
 *
 * The orchestrator:
 *   1. Analyzes the task
 *   2. Decomposes it into subtasks
 *   3. Assigns each subtask to the best specialist
 *   4. Coordinates execution (parallel when possible)
 *   5. Synthesizes results into a coherent answer
 *
 * This enables Lily to tackle ambitious projects that would be impossible
 * for a single agent loop.
 */
import { getLLMProvider } from '../llm/index.js';
import type { ChatMessage } from '../llm/types.js';
import type { QueryIntent } from '../intent-router.js';
import type { ToolContext } from '../tools/index.js';
import pino from 'pino';

const logger = pino({ name: 'multi-agent-orchestrator' });

export type AgentType = 'coder' | 'research' | 'data' | 'creative' | 'ops' | 'orchestrator';

export interface AgentTask {
  id: string;
  type: AgentType;
  description: string;
  dependencies: string[]; // Task IDs that must complete first
  priority: number; // 1-10
  estimatedTokens: number;
}

export interface AgentResult {
  taskId: string;
  success: boolean;
  output: string;
  tokensUsed: number;
  durationMs: number;
  confidence: number;
}

export interface MultiAgentOptions {
  tenantId: string;
  userId: string;
  conversationId: string;
  userMessage: string;
  intent: QueryIntent;
  maxParallelAgents?: number;
  timeoutMs?: number;
}

/**
 * Orchestrate a multi-agent task execution.
 * Returns the synthesized final answer from all agent outputs.
 */
export async function orchestrateMultiAgent(opts: MultiAgentOptions): Promise<string> {
  const { tenantId, userId, conversationId, userMessage, intent } = opts;
  const maxParallel = opts.maxParallelAgents || 3;
  const timeout = opts.timeoutMs || 120000; // 2 minutes

  logger.info({ conversationId, userMessage }, 'Starting multi-agent orchestration');

  // 1. Decompose the task into subtasks
  const tasks = await decomposeTask(userMessage, intent);
  logger.info({ taskCount: tasks.length }, 'Task decomposed into subtasks');

  // 2. Execute tasks in dependency order (parallel when possible)
  const results = await executeTasks(tasks, { tenantId, userId, conversationId }, maxParallel, timeout);

  // 3. Synthesize results into final answer
  const finalAnswer = await synthesizeResults(userMessage, tasks, results);

  logger.info({ resultsCount: results.length }, 'Multi-agent orchestration complete');
  return finalAnswer;
}

/**
 * Decompose a complex task into subtasks with agent assignments.
 */
async function decomposeTask(query: string, intent: QueryIntent): Promise<AgentTask[]> {
  const llm = getLLMProvider('openai', 'gpt-4o');

  const decompositionPrompt = `You are a task orchestrator. Break down this user request into 3-8 subtasks that specialist agents can handle.

User request: "${query}"

Available specialist agents:
- coder: Expert programmer (all languages, debugging, refactoring, code review)
- research: Deep research, fact-checking, academic papers, web search
- data: SQL queries, data analysis, statistics, visualization
- creative: Writing, brainstorming, content creation, storytelling
- ops: DevOps, deployment, infrastructure, monitoring

For each subtask, specify:
1. Agent type
2. Task description
3. Dependencies (which subtasks must complete first)
4. Priority (1-10, higher = more important)

Return JSON array:
[
  {
    "id": "task-1",
    "type": "research",
    "description": "Research X",
    "dependencies": [],
    "priority": 8,
    "estimatedTokens": 2000
  },
  ...
]`;

  const messages: ChatMessage[] = [
    { role: 'system', content: decompositionPrompt },
    { role: 'user', content: query },
  ];

  try {
    const response = await llm.complete(messages, []);
    const tasks = JSON.parse(response.content) as AgentTask[];

    // Validate and clean up
    return tasks.map((t, idx) => ({
      id: t.id || `task-${idx + 1}`,
      type: t.type || 'coder',
      description: t.description || 'Unknown task',
      dependencies: t.dependencies || [],
      priority: Math.max(1, Math.min(10, t.priority || 5)),
      estimatedTokens: t.estimatedTokens || 1000,
    }));
  } catch (err) {
    logger.warn({ err }, 'Task decomposition failed, falling back to single task');
    return [
      {
        id: 'task-1',
        type: 'coder',
        description: query,
        dependencies: [],
        priority: 5,
        estimatedTokens: 2000,
      },
    ];
  }
}

/**
 * Execute tasks respecting dependencies and parallelism constraints.
 */
async function executeTasks(
  tasks: AgentTask[],
  context: ToolContext,
  maxParallel: number,
  timeoutMs: number,
): Promise<AgentResult[]> {
  const results = new Map<string, AgentResult>();
  const pending = new Set(tasks.map((t) => t.id));
  const inProgress = new Set<string>();

  const startTime = Date.now();

  while (pending.size > 0) {
    // Check timeout
    if (Date.now() - startTime > timeoutMs) {
      logger.warn({ remainingTasks: pending.size }, 'Multi-agent execution timed out');
      break;
    }

    // Find tasks that can execute now (dependencies met, not in progress)
    const ready = tasks.filter((t) => {
      if (!pending.has(t.id) || inProgress.has(t.id)) return false;
      return t.dependencies.every((dep) => results.has(dep));
    });

    if (ready.length === 0) {
      // Deadlock or all tasks in progress
      await new Promise((resolve) => setTimeout(resolve, 100));
      continue;
    }

    // Execute up to maxParallel tasks in parallel
    const batch = ready.slice(0, maxParallel - inProgress.size);

    const promises = batch.map(async (task) => {
      inProgress.add(task.id);
      const result = await executeAgentTask(task, context, results);
      results.set(task.id, result);
      pending.delete(task.id);
      inProgress.delete(task.id);
    });

    await Promise.all(promises);
  }

  return Array.from(results.values());
}

/**
 * Execute a single agent task.
 */
async function executeAgentTask(
  task: AgentTask,
  context: ToolContext,
  previousResults: Map<string, AgentResult>,
): Promise<AgentResult> {
  const startTime = Date.now();
  logger.info({ taskId: task.id, agentType: task.type }, 'Executing agent task');

  try {
    // Build context from dependencies
    const dependencyContext = task.dependencies
      .map((depId) => {
        const dep = previousResults.get(depId);
        return dep ? `[${depId}] ${dep.output}` : '';
      })
      .filter(Boolean)
      .join('\n\n');

    const agent = getSpecialistAgent(task.type);
    const fullPrompt = dependencyContext
      ? `${task.description}\n\nContext from previous steps:\n${dependencyContext}`
      : task.description;

    const output = await agent.execute(fullPrompt, context);

    const result: AgentResult = {
      taskId: task.id,
      success: true,
      output,
      tokensUsed: task.estimatedTokens, // Estimate for now
      durationMs: Date.now() - startTime,
      confidence: 0.85,
    };

    logger.info({ taskId: task.id, durationMs: result.durationMs }, 'Agent task completed');
    return result;
  } catch (err: any) {
    logger.error({ err, taskId: task.id }, 'Agent task failed');
    return {
      taskId: task.id,
      success: false,
      output: `Error: ${err.message}`,
      tokensUsed: 0,
      durationMs: Date.now() - startTime,
      confidence: 0,
    };
  }
}

/**
 * Get the specialist agent for a given type.
 */
function getSpecialistAgent(type: AgentType): SpecialistAgent {
  switch (type) {
    case 'coder':
      return new CoderAgent();
    case 'research':
      return new ResearchAgent();
    case 'data':
      return new DataAgent();
    case 'creative':
      return new CreativeAgent();
    case 'ops':
      return new OpsAgent();
    default:
      return new CoderAgent();
  }
}

/**
 * Synthesize all agent results into a coherent final answer.
 */
async function synthesizeResults(
  originalQuery: string,
  tasks: AgentTask[],
  results: AgentResult[],
): Promise<string> {
  const llm = getLLMProvider('openai', 'gpt-4o');

  const resultsText = results
    .map((r) => `[${r.taskId}] ${r.success ? '✓' : '✗'} ${r.output}`)
    .join('\n\n---\n\n');

  const synthesisPrompt = `You are synthesizing results from multiple specialist agents.

Original user query: "${originalQuery}"

Agent results:
${resultsText}

Synthesize these results into a single, coherent, well-structured answer to the user's query.
- Integrate insights from all successful agents
- Highlight key findings
- Provide a clear, actionable response
- If any agents failed, note limitations`;

  const messages: ChatMessage[] = [
    { role: 'system', content: synthesisPrompt },
  ];

  try {
    const response = await llm.complete(messages, []);
    return response.content;
  } catch (err) {
    logger.error({ err }, 'Synthesis failed, returning raw results');
    return resultsText;
  }
}

// ── Specialist Agent Classes ─────────────────────────────────────────────────

abstract class SpecialistAgent {
  abstract execute(task: string, context: ToolContext): Promise<string>;
}

class CoderAgent extends SpecialistAgent {
  async execute(task: string, context: ToolContext): Promise<string> {
    const llm = getLLMProvider('anthropic', 'claude-3-5-sonnet-20241022');
    const systemPrompt = `You are an expert programmer with mastery of all languages. You write clean, efficient, well-documented code. You excel at debugging, refactoring, and code review.`;

    const response = await llm.complete([
      { role: 'system', content: systemPrompt },
      { role: 'user', content: task },
    ], []);

    return response.content;
  }
}

class ResearchAgent extends SpecialistAgent {
  async execute(task: string, context: ToolContext): Promise<string> {
    const llm = getLLMProvider('openai', 'gpt-4o');
    const systemPrompt = `You are a research expert. You conduct thorough research, fact-check rigorously, and cite sources. You're skilled at finding academic papers, analyzing data, and synthesizing complex information.`;

    const response = await llm.complete([
      { role: 'system', content: systemPrompt },
      { role: 'user', content: task },
    ], []);

    return response.content;
  }
}

class DataAgent extends SpecialistAgent {
  async execute(task: string, context: ToolContext): Promise<string> {
    const llm = getLLMProvider('openai', 'gpt-4o');
    const systemPrompt = `You are a data scientist and SQL expert. You excel at data analysis, statistics, query optimization, and data visualization. You can write complex SQL queries and analyze large datasets.`;

    const response = await llm.complete([
      { role: 'system', content: systemPrompt },
      { role: 'user', content: task },
    ], []);

    return response.content;
  }
}

class CreativeAgent extends SpecialistAgent {
  async execute(task: string, context: ToolContext): Promise<string> {
    const llm = getLLMProvider('anthropic', 'claude-3-5-sonnet-20241022');
    const systemPrompt = `You are a creative genius. You excel at writing, brainstorming, storytelling, and content creation. Your work is engaging, original, and perfectly tailored to the audience.`;

    const response = await llm.complete([
      { role: 'system', content: systemPrompt },
      { role: 'user', content: task },
    ], []);

    return response.content;
  }
}

class OpsAgent extends SpecialistAgent {
  async execute(task: string, context: ToolContext): Promise<string> {
    const llm = getLLMProvider('openai', 'gpt-4o');
    const systemPrompt = `You are a DevOps and infrastructure expert. You know Docker, Kubernetes, AWS, CI/CD, monitoring, and system administration inside out. You optimize for reliability, scalability, and cost.`;

    const response = await llm.complete([
      { role: 'system', content: systemPrompt },
      { role: 'user', content: task },
    ], []);

    return response.content;
  }
}
