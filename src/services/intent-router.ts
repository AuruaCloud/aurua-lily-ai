/**
 * services/intent-router.ts — Intent classification and routing for Lily v2.
 *
 * Analyzes incoming user queries to determine:
 *   1. Complexity level (simple, balanced, complex, multi-agent)
 *   2. Required capabilities (vision, code, data, creative, etc.)
 *   3. Optimal model/provider selection
 *   4. Estimated cost and latency
 *
 * This enables smart routing: use fast/cheap models for simple queries,
 * powerful models for complex reasoning, and multi-agent swarms for
 * ambitious multi-step tasks.
 */
import { getLLMProvider } from './llm/index.js';
import type { ChatMessage } from './llm/types.js';
import { OPENAI_MODELS, ANTHROPIC_MODELS, GOOGLE_MODELS, RECOMMENDED_MODELS } from './llm/models.js';
import pino from 'pino';

const logger = pino({ name: 'intent-router' });

export type QueryComplexity = 'simple' | 'balanced' | 'complex' | 'multi-agent';

export interface QueryIntent {
  complexity: QueryComplexity;
  categories: QueryCategory[];
  requiresVision: boolean;
  requiresCodeExecution: boolean;
  requiresWebSearch: boolean;
  requiresMultiStep: boolean;
  estimatedSteps: number;
  recommendedProvider: 'local' | 'openai' | 'anthropic' | 'bedrock';
  recommendedModel: string;
  reasoning: string;
}

export type QueryCategory =
  | 'code'
  | 'data'
  | 'creative'
  | 'research'
  | 'conversation'
  | 'system'
  | 'integration'
  | 'math'
  | 'multimodal';

/**
 * Classify a user query to determine intent and optimal routing.
 * Uses smart heuristics - NO external API calls needed!
 */
export async function classifyIntent(userMessage: string, conversationHistory: ChatMessage[] = []): Promise<QueryIntent> {
  // Use comprehensive heuristic-based classification (fully local!)
  const intent = smartHeuristicClassify(userMessage);
  logger.info({ intent, method: 'heuristic' }, 'Intent classified (fast path)');
  return intent;
}

/**
 * Smart heuristic classification - comprehensive pattern matching (fully local!)
 */
function smartHeuristicClassify(query: string): QueryIntent {
  const lower = query.toLowerCase();

  // Simple greetings/farewells
  if (/^(hi|hello|hey|thanks|thank you|bye|goodbye|yo|sup|howdy)\.?$/i.test(query.trim())) {
    return {
      complexity: 'simple',
      categories: ['conversation'],
      requiresVision: false,
      requiresCodeExecution: false,
      requiresWebSearch: false,
      requiresMultiStep: false,
      estimatedSteps: 1,
      recommendedProvider: 'local',
      recommendedModel: 'lily-local-v1',
      reasoning: 'Simple greeting/farewell',
    };
  }

  // Image/vision queries
  if (lower.includes('image') || lower.includes('picture') || lower.includes('photo') || lower.includes('screenshot')) {
    return {
      complexity: 'balanced',
      categories: ['multimodal'],
      requiresVision: true,
      requiresCodeExecution: false,
      requiresWebSearch: false,
      requiresMultiStep: false,
      estimatedSteps: 1,
      recommendedProvider: 'local',
      recommendedModel: 'lily-local-v1',
      reasoning: 'Vision capability required',
    };
  }

  // Multi-step project keywords
  if (
    lower.includes('build') && (lower.includes('app') || lower.includes('project') || lower.includes('system')) ||
    lower.includes('create a full') ||
    lower.includes('architect') && lower.includes('system')
  ) {
    return {
      complexity: 'multi-agent',
      categories: ['code', 'system'],
      requiresVision: false,
      requiresCodeExecution: true,
      requiresWebSearch: false,
      requiresMultiStep: true,
      estimatedSteps: 10,
      recommendedProvider: 'local',
      recommendedModel: 'lily-local-v1',
      reasoning: 'Large multi-step project',
    };
  }

  // Advanced reasoning (math, algorithms, complex logic)
  if (
    lower.includes('algorithm') ||
    lower.includes('proof') ||
    lower.includes('mathematical') ||
    lower.includes('theorem')
  ) {
    return {
      complexity: 'complex',
      categories: ['math'],
      requiresVision: false,
      requiresCodeExecution: false,
      requiresWebSearch: false,
      requiresMultiStep: true,
      estimatedSteps: 3,
      recommendedProvider: 'local',
      recommendedModel: 'lily-local-v1',
      reasoning: 'Advanced mathematical reasoning',
    };
  }

  // Default: analyze query characteristics
  return getDefaultIntent(query);
}

/**
 * Default intent when classification fails.
 */
function getDefaultIntent(query: string): QueryIntent {
  const lower = query.toLowerCase();
  
  // Analyze query to provide smart defaults
  const categories: QueryCategory[] = ['conversation'];
  let complexity: QueryComplexity = 'simple';
  
  if (/code|function|class|implement|build/.test(lower)) {
    categories.push('code');
    complexity = 'balanced';
  }
  if (/explain|understand|learn|teach|how does/.test(lower)) {
    complexity = 'balanced';
  }
  if (/complex|advanced|optimize|architect/.test(lower)) {
    complexity = 'complex';
  }
  
  return {
    complexity,
    categories,
    requiresVision: false,
    requiresCodeExecution: /code|run|execute/.test(lower),
    requiresWebSearch: /search|find|look up|latest/.test(lower),
    requiresMultiStep: complexity !== 'simple',
    estimatedSteps: complexity === 'simple' ? 1 : complexity === 'balanced' ? 2 : 3,
    recommendedProvider: 'local',
    recommendedModel: 'lily-local-v1',
    reasoning: 'Smart default classification based on query analysis',
  };
}

/**
 * Get estimated cost in USD for processing this intent.
 */
export function estimateCost(intent: QueryIntent, estimatedInputTokens: number, estimatedOutputTokens: number): number {
  const pricing: Record<string, { input: number; output: number }> = {
    'gpt-4o-mini': { input: 0.15 / 1_000_000, output: 0.60 / 1_000_000 },
    'gpt-4o': { input: 2.50 / 1_000_000, output: 10.00 / 1_000_000 },
    'o1-preview': { input: 15.00 / 1_000_000, output: 60.00 / 1_000_000 },
    'claude-3-5-sonnet-20241022': { input: 3.00 / 1_000_000, output: 15.00 / 1_000_000 },
    'claude-3-opus-20240229': { input: 15.00 / 1_000_000, output: 75.00 / 1_000_000 },
    'claude-3-haiku-20240307': { input: 0.25 / 1_000_000, output: 1.25 / 1_000_000 },
  };

  const modelPricing = pricing[intent.recommendedModel] || pricing['gpt-4o'];
  const baseCost = (estimatedInputTokens * modelPricing.input) + (estimatedOutputTokens * modelPricing.output);

  // Multiply by estimated steps for multi-step tasks
  return baseCost * intent.estimatedSteps;
}

/**
 * Get estimated latency in milliseconds for processing this intent.
 */
export function estimateLatency(intent: QueryIntent): number {
  const baseLatency: Record<QueryComplexity, number> = {
    simple: 500,      // 0.5s
    balanced: 2000,   // 2s
    complex: 5000,    // 5s
    'multi-agent': 15000, // 15s
  };

  return baseLatency[intent.complexity] * intent.estimatedSteps;
}
