/**
 * services/reasoning/chain-of-thought.ts — Advanced reasoning engine for Lily.
 *
 * Implements multiple reasoning strategies inspired by Claude & GPT-4:
 *   - Chain-of-Thought (CoT): Step-by-step reasoning
 *   - Tree-of-Thought (ToT): Multiple reasoning paths with backtracking
 *   - Self-Consistency: Sample multiple reasoning paths, vote on answer
 *   - Reflexion: Learn from mistakes through self-reflection
 *
 * This makes Lily's reasoning transparent and more reliable.
 */
import type { LLMProvider } from '../llm/index.js';
import { getLLMProvider } from '../llm/index.js';
import pino from 'pino';

const logger = pino({ name: 'reasoning-engine' });

export interface ReasoningStep {
  step: number;
  thought: string;
  action?: string;
  observation?: string;
  confidence: number;
}

export interface ReasoningPath {
  id: string;
  steps: ReasoningStep[];
  finalAnswer: string;
  totalConfidence: number;
  strategy: 'cot' | 'tot' | 'reflexion';
}

export interface ReasoningResult {
  answer: string;
  reasoning: ReasoningPath[];
  selectedPath: ReasoningPath;
  strategy: string;
  executionTimeMs: number;
}

// ══════════════════════════════════════════════════════════════════════════════
// Chain-of-Thought (CoT) Reasoning
// ══════════════════════════════════════════════════════════════════════════════

export async function chainOfThoughtReasoning(
  query: string,
  provider: LLMProvider,
  model: string,
): Promise<ReasoningResult> {
  const startTime = Date.now();

  const cotPrompt = `You are an AI assistant that uses chain-of-thought reasoning. Break down your thinking into clear, logical steps.

Question: ${query}

Please solve this step-by-step:
1. First, identify what the question is asking
2. Break down the problem into smaller parts
3. Solve each part systematically
4. Combine your findings into a final answer

Format your response as:
STEP 1: [Your first step of reasoning]
STEP 2: [Your second step]
...
FINAL ANSWER: [Your conclusive answer]`;

  const response = await provider.complete(
    [{ role: 'user', content: cotPrompt }],
    [],
  );

  const text = response.content;
  const steps = parseReasoningSteps(text);
  const finalAnswer = extractFinalAnswer(text);

  const path: ReasoningPath = {
    id: 'cot-1',
    steps,
    finalAnswer,
    totalConfidence: steps.reduce((sum, s) => sum + s.confidence, 0) / steps.length,
    strategy: 'cot',
  };

  return {
    answer: finalAnswer,
    reasoning: [path],
    selectedPath: path,
    strategy: 'chain-of-thought',
    executionTimeMs: Date.now() - startTime,
  };
}

// ══════════════════════════════════════════════════════════════════════════════
// Tree-of-Thought (ToT) Reasoning - Explore multiple paths
// ══════════════════════════════════════════════════════════════════════════════

export async function treeOfThoughtReasoning(
  query: string,
  provider: LLMProvider,
  model: string,
  numPaths = 3,
): Promise<ReasoningResult> {
  const startTime = Date.now();

  const totPrompt = `You are an AI that explores multiple reasoning paths simultaneously.

Question: ${query}

Generate ${numPaths} different approaches to solve this problem. For each approach:
1. Describe the reasoning strategy
2. Work through the solution step-by-step
3. Rate your confidence in this approach (0-1)

Format:
APPROACH 1:
Strategy: [Brief description]
Steps: [Step-by-step reasoning]
Confidence: [0-1]
Answer: [Your answer]

APPROACH 2:
...`;

  const response = await provider.complete(
    [{ role: 'user', content: totPrompt }],
    [],
  );

  const paths = parseMultiplePaths(response.content, 'tot');

  // Select best path based on confidence
  const selectedPath = paths.reduce((best, current) =>
    current.totalConfidence > best.totalConfidence ? current : best,
  );

  return {
    answer: selectedPath.finalAnswer,
    reasoning: paths,
    selectedPath,
    strategy: 'tree-of-thought',
    executionTimeMs: Date.now() - startTime,
  };
}

// ══════════════════════════════════════════════════════════════════════════════
// Self-Consistency - Sample multiple times, vote on answer
// ══════════════════════════════════════════════════════════════════════════════

export async function selfConsistencyReasoning(
  query: string,
  provider: LLMProvider,
  model: string,
  numSamples = 5,
): Promise<ReasoningResult> {
  const startTime = Date.now();

  const prompt = `Question: ${query}

Think step-by-step and provide your final answer.`;

  // Generate multiple reasoning paths
  const paths: ReasoningPath[] = [];

  for (let i = 0; i < numSamples; i++) {
    const response = await provider.complete(
      [{ role: 'user', content: prompt }],
      [],
    );

    const steps = parseReasoningSteps(response.content);
    const finalAnswer = extractFinalAnswer(response.content);

    paths.push({
      id: `sc-${i + 1}`,
      steps,
      finalAnswer,
      totalConfidence: steps.reduce((sum, s) => sum + s.confidence, 0) / steps.length,
      strategy: 'cot',
    });
  }

  // Vote on most common answer
  const answerCounts = new Map<string, number>();
  for (const path of paths) {
    const normalized = path.finalAnswer.toLowerCase().trim();
    answerCounts.set(normalized, (answerCounts.get(normalized) || 0) + 1);
  }

  const mostCommonAnswer = [...answerCounts.entries()].reduce((a, b) =>
    a[1] > b[1] ? a : b,
  )[0];

  const selectedPath = paths.find(
    (p) => p.finalAnswer.toLowerCase().trim() === mostCommonAnswer,
  ) || paths[0];

  return {
    answer: selectedPath.finalAnswer,
    reasoning: paths,
    selectedPath,
    strategy: 'self-consistency',
    executionTimeMs: Date.now() - startTime,
  };
}

// ══════════════════════════════════════════════════════════════════════════════
// Reflexion - Learn from mistakes
// ══════════════════════════════════════════════════════════════════════════════

export async function reflexionReasoning(
  query: string,
  provider: LLMProvider,
  model: string,
  maxIterations = 3,
): Promise<ReasoningResult> {
  const startTime = Date.now();
  const paths: ReasoningPath[] = [];

  let previousAttempt = '';
  let previousFeedback = '';

  for (let iteration = 0; iteration < maxIterations; iteration++) {
    const prompt = iteration === 0
      ? `Question: ${query}

Solve this step-by-step.`
      : `Question: ${query}

Previous attempt:
${previousAttempt}

Feedback on previous attempt:
${previousFeedback}

Try again with this feedback in mind. What did you miss or get wrong?`;

    const response = await provider.complete(
      [{ role: 'user', content: prompt }],
      [],
    );

    const steps = parseReasoningSteps(response.content);
    const finalAnswer = extractFinalAnswer(response.content);

    paths.push({
      id: `reflexion-${iteration + 1}`,
      steps,
      finalAnswer,
      totalConfidence: steps.reduce((sum, s) => sum + s.confidence, 0) / steps.length,
      strategy: 'reflexion',
    });

    // Generate self-critique for next iteration
    if (iteration < maxIterations - 1) {
      const critiquePrompt = `Review this reasoning and identify potential flaws:

${response.content}

What could be improved or might be wrong?`;

      const critique = await provider.complete(
        [{ role: 'user', content: critiquePrompt }],
        [],
      );

      previousAttempt = response.content;
      previousFeedback = critique.content;
    }
  }

  // Use the last (most refined) attempt
  const selectedPath = paths[paths.length - 1];

  return {
    answer: selectedPath.finalAnswer,
    reasoning: paths,
    selectedPath,
    strategy: 'reflexion',
    executionTimeMs: Date.now() - startTime,
  };
}

// ══════════════════════════════════════════════════════════════════════════════
// Automatic Strategy Selection
// ══════════════════════════════════════════════════════════════════════════════

export async function advancedReasoning(
  query: string,
  complexity: 'simple' | 'moderate' | 'complex' | 'very_complex',
): Promise<ReasoningResult> {
  const provider = getLLMProvider('openai', 'gpt-4o'); // Use GPT-4o for reasoning
  const model = 'gpt-4o';

  logger.info({ query, complexity }, 'Starting advanced reasoning');

  switch (complexity) {
    case 'simple':
      // Direct answer for simple queries
      return chainOfThoughtReasoning(query, provider, model);

    case 'moderate':
      // CoT for moderate complexity
      return chainOfThoughtReasoning(query, provider, model);

    case 'complex':
      // ToT for complex problems with multiple approaches
      return treeOfThoughtReasoning(query, provider, model, 3);

    case 'very_complex':
      // Self-consistency + Reflexion for very complex problems
      const scResult = await selfConsistencyReasoning(query, provider, model, 5);

      // If confidence is low, apply reflexion
      if (scResult.selectedPath.totalConfidence < 0.7) {
        return reflexionReasoning(query, provider, model, 3);
      }

      return scResult;

    default:
      return chainOfThoughtReasoning(query, provider, model);
  }
}

// ══════════════════════════════════════════════════════════════════════════════
// Utility Functions
// ══════════════════════════════════════════════════════════════════════════════

function parseReasoningSteps(text: string): ReasoningStep[] {
  const steps: ReasoningStep[] = [];
  const stepRegex = /STEP (\d+):?\s*(.+?)(?=STEP \d+:|FINAL ANSWER:|$)/gis;

  let match;
  let stepNum = 1;

  while ((match = stepRegex.exec(text)) !== null) {
    steps.push({
      step: parseInt(match[1]) || stepNum++,
      thought: match[2].trim(),
      confidence: 0.8, // Default confidence
    });
  }

  // If no explicit steps found, treat whole text as one step
  if (steps.length === 0) {
    steps.push({
      step: 1,
      thought: text.substring(0, 500),
      confidence: 0.7,
    });
  }

  return steps;
}

function extractFinalAnswer(text: string): string {
  const finalAnswerRegex = /FINAL ANSWER:?\s*(.+?)(?:\n\n|$)/is;
  const match = text.match(finalAnswerRegex);

  if (match) {
    return match[1].trim();
  }

  // Fallback: take last paragraph
  const paragraphs = text.split('\n\n').filter((p) => p.trim());
  return paragraphs[paragraphs.length - 1]?.trim() || text.substring(0, 200);
}

function parseMultiplePaths(text: string, strategy: 'tot' | 'reflexion'): ReasoningPath[] {
  const paths: ReasoningPath[] = [];
  const approachRegex = /APPROACH (\d+):?\s*(.+?)(?=APPROACH \d+:|$)/gis;

  let match;
  let pathNum = 1;

  while ((match = approachRegex.exec(text)) !== null) {
    const content = match[2];
    const steps = parseReasoningSteps(content);
    const confidenceMatch = content.match(/Confidence:\s*([\d.]+)/i);
    const answerMatch = content.match(/Answer:\s*(.+?)(?:\n|$)/is);

    paths.push({
      id: `${strategy}-${pathNum++}`,
      steps,
      finalAnswer: answerMatch ? answerMatch[1].trim() : extractFinalAnswer(content),
      totalConfidence: confidenceMatch ? parseFloat(confidenceMatch[1]) : 0.7,
      strategy,
    });
  }

  return paths.length > 0 ? paths : [
    {
      id: `${strategy}-1`,
      steps: parseReasoningSteps(text),
      finalAnswer: extractFinalAnswer(text),
      totalConfidence: 0.7,
      strategy,
    },
  ];
}
