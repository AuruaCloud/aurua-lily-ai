/**
 * services/autonomous-executor.ts — Autonomous task execution system for Lily.
 *
 * Enables Lily to work on long-running tasks autonomously:
 *   - Accept task description
 *   - Break it into steps
 *   - Execute steps independently
 *   - Recover from failures
 *   - Report progress periodically
 *   - Request human approval at checkpoints (optional)
 *
 * Use cases:
 *   - "Build a full REST API for user management"
 *   - "Analyze this codebase and refactor for performance"
 *   - "Research competitive analysis for our product"
 *   - "Set up CI/CD pipeline for this project"
 */
import { getLLMProvider } from './llm/index.js';
import type { ChatMessage } from './llm/types.js';
import { orchestrateMultiAgent } from './multi-agent/orchestrator.js';
import type { ToolContext } from './tools/index.js';
import { db } from '../db/client.js';
import { sql } from 'drizzle-orm';
import pino from 'pino';

const logger = pino({ name: 'autonomous-executor' });

export interface AutonomousTask {
  id: string;
  tenantId: string;
  userId: string;
  conversationId: string;
  description: string;
  status: 'pending' | 'in-progress' | 'paused' | 'completed' | 'failed';
  progress: number; // 0-100
  currentStep: number;
  totalSteps: number;
  steps: TaskStep[];
  results: string[];
  errors: string[];
  requiresApproval: boolean;
  approvalCheckpoints: number[]; // Step indices that require approval
  createdAt: Date;
  updatedAt: Date;
  completedAt?: Date;
}

export interface TaskStep {
  id: string;
  description: string;
  status: 'pending' | 'in-progress' | 'completed' | 'failed' | 'skipped';
  agentType?: 'coder' | 'research' | 'data' | 'creative' | 'ops';
  result?: string;
  error?: string;
  startedAt?: Date;
  completedAt?: Date;
}

/**
 * Create a new autonomous task and start execution in the background.
 */
export async function createAutonomousTask(
  tenantId: string,
  userId: string,
  conversationId: string,
  description: string,
  requiresApproval: boolean = false,
): Promise<string> {
  const taskId = `task-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

  // Plan the task
  const steps = await planTask(description);

  const task: AutonomousTask = {
    id: taskId,
    tenantId,
    userId,
    conversationId,
    description,
    status: 'pending',
    progress: 0,
    currentStep: 0,
    totalSteps: steps.length,
    steps,
    results: [],
    errors: [],
    requiresApproval,
    approvalCheckpoints: requiresApproval ? steps.map((_, i) => i).filter((i) => i % 3 === 0) : [],
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  // Store task in database
  await db.execute(sql`
    INSERT INTO autonomous_tasks (id, tenant_id, user_id, conversation_id, task_data, created_at, updated_at)
    VALUES (${taskId}, ${tenantId}, ${userId}, ${conversationId}, ${JSON.stringify(task)}, NOW(), NOW())
  `);

  // Start execution asynchronously (don't await)
  executeAutonomousTask(taskId).catch((err) => {
    logger.error({ err, taskId }, 'Autonomous task execution failed');
  });

  logger.info({ taskId, steps: steps.length }, 'Autonomous task created');
  return taskId;
}

/**
 * Get the current status of an autonomous task.
 */
export async function getTaskStatus(taskId: string): Promise<AutonomousTask | null> {
  const result = await db.execute<{ task_data: any }>(sql`
    SELECT task_data FROM autonomous_tasks WHERE id = ${taskId}
  `);

  if (result.rowCount === 0) return null;
  return result.rows[0].task_data as AutonomousTask;
}

/**
 * Approve a task to continue past a checkpoint.
 */
export async function approveTaskCheckpoint(taskId: string): Promise<void> {
  const task = await getTaskStatus(taskId);
  if (!task) throw new Error('Task not found');

  if (task.status === 'paused') {
    task.status = 'in-progress';
    await updateTask(task);

    // Resume execution
    executeAutonomousTask(taskId).catch((err) => {
      logger.error({ err, taskId }, 'Task resume failed');
    });
  }
}

/**
 * Cancel an autonomous task.
 */
export async function cancelTask(taskId: string): Promise<void> {
  await db.execute(sql`
    UPDATE autonomous_tasks
    SET task_data = jsonb_set(task_data, '{status}', '"failed"'),
        updated_at = NOW()
    WHERE id = ${taskId}
  `);

  logger.info({ taskId }, 'Autonomous task cancelled');
}

/**
 * Plan a task into executable steps.
 */
async function planTask(description: string): Promise<TaskStep[]> {
  const llm = getLLMProvider('openai', 'gpt-4o');

  const planningPrompt = `Break down this task into 5-15 actionable steps.

Task: "${description}"

Each step should be:
- Specific and executable
- Independent (can be done in sequence)
- Testable (clear success criteria)

Assign each step to an agent type: coder, research, data, creative, or ops.

Return JSON array:
[
  {
    "id": "step-1",
    "description": "Step description",
    "agentType": "coder"
  },
  ...
]`;

  const messages: ChatMessage[] = [
    { role: 'system', content: planningPrompt },
  ];

  try {
    const response = await llm.complete(messages, []);
    const stepsData = JSON.parse(response.content);

    return stepsData.map((s: any, idx: number) => ({
      id: s.id || `step-${idx + 1}`,
      description: s.description || 'Unknown step',
      status: 'pending' as const,
      agentType: s.agentType || 'coder',
    }));
  } catch (err) {
    logger.warn({ err }, 'Task planning failed, using default steps');
    return [
      { id: 'step-1', description, status: 'pending', agentType: 'coder' },
    ];
  }
}

/**
 * Execute all steps of an autonomous task.
 */
async function executeAutonomousTask(taskId: string): Promise<void> {
  const task = await getTaskStatus(taskId);
  if (!task) throw new Error('Task not found');

  task.status = 'in-progress';
  await updateTask(task);

  const context: ToolContext = {
    tenantId: task.tenantId,
    userId: task.userId,
    conversationId: task.conversationId,
  };

  for (let i = task.currentStep; i < task.steps.length; i++) {
    const step = task.steps[i];

    // Check if this is an approval checkpoint
    if (task.requiresApproval && task.approvalCheckpoints.includes(i)) {
      task.status = 'paused';
      task.currentStep = i;
      await updateTask(task);
      logger.info({ taskId, stepIndex: i }, 'Task paused for approval');
      return; // Wait for approval
    }

    // Execute step
    step.status = 'in-progress';
    step.startedAt = new Date();
    task.currentStep = i;
    await updateTask(task);

    try {
      logger.info({ taskId, stepIndex: i, stepDescription: step.description }, 'Executing step');

      const llm = getLLMProvider();
      const response = await llm.complete([
        { role: 'system', content: `You are a ${step.agentType} agent. Complete this task step.` },
        { role: 'user', content: step.description },
      ], []);

      step.result = response.content;
      step.status = 'completed';
      step.completedAt = new Date();
      task.results.push(`Step ${i + 1}: ${step.result.slice(0, 200)}`);
    } catch (err: any) {
      logger.error({ err, taskId, stepIndex: i }, 'Step execution failed');
      step.error = err.message;
      step.status = 'failed';
      task.errors.push(`Step ${i + 1}: ${err.message}`);

      // Retry logic (up to 2 retries)
      // TODO: Implement retry with exponential backoff
    }

    // Update progress
    task.progress = Math.round(((i + 1) / task.steps.length) * 100);
    await updateTask(task);
  }

  // Task complete
  task.status = 'completed';
  task.completedAt = new Date();
  task.progress = 100;
  await updateTask(task);

  logger.info({ taskId, duration: task.completedAt.getTime() - task.createdAt.getTime() }, 'Autonomous task completed');
}

/**
 * Update task in database.
 */
async function updateTask(task: AutonomousTask): Promise<void> {
  task.updatedAt = new Date();

  await db.execute(sql`
    UPDATE autonomous_tasks
    SET task_data = ${JSON.stringify(task)}, updated_at = NOW()
    WHERE id = ${task.id}
  `);
}
