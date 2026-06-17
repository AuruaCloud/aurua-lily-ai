/**
 * services/learning/adaptive-intelligence.ts — Lily's Continuous Learning Engine
 *
 * Makes Lily SMARTER over time:
 *   🧠 Pattern recognition (learns user preferences automatically)
 *   🎯 Predictive intelligence (anticipates needs)
 *   📊 Performance tracking (improves from mistakes)
 *   🔄 Continuous adaptation (gets better every conversation)
 *   💡 Proactive suggestions (offers help before asked)
 *   📚 Knowledge synthesis (connects insights across conversations)
 *
 * This is TRUE learning — not just memory retrieval.
 */
import { db } from '../../db/client.js';
import { sql } from 'drizzle-orm';
import { storeMemory, retrieveMemories } from '../memory/long-term.js';
import { getUserProfile, updateUserProfile } from '../user-profile.js';
import pino from 'pino';

const logger = pino({ name: 'adaptive-intelligence' });

export interface LearningInsight {
  pattern: string;           // What pattern was detected
  confidence: number;        // How confident (0-1)
  examples: string[];        // Supporting evidence
  recommendation: string;    // What to do with this insight
  category: 'preference' | 'workflow' | 'style' | 'expertise' | 'habit';
}

export interface PredictiveContext {
  likelyIntent: string;      // Predicted user intent
  suggestedTools: string[];  // Tools they'll probably need
  anticipatedQuestions: string[]; // Follow-up questions they might ask
  proactiveSuggestions: string[]; // Things to offer unprompted
  confidence: number;        // Prediction confidence
}

export interface PerformanceMetrics {
  taskSuccessRate: number;       // % of tasks completed successfully
  avgResponseTime: number;       // Average time to complete tasks
  toolEfficiency: number;        // % of tool calls that were useful
  userSatisfaction: number;      // Inferred from interactions
  learningVelocity: number;      // How fast we're improving
  conversationQuality: number;   // Engagement and helpfulness
}

/**
 * Analyze conversation patterns to learn user preferences
 */
export async function learnFromConversation(
  tenantId: string,
  userId: string,
  conversationId: string,
  userMessage: string,
  assistantResponse: string,
  toolsUsed: string[],
  successful: boolean,
): Promise<LearningInsight[]> {
  const insights: LearningInsight[] = [];
  const profile = await getUserProfile(tenantId, userId);
  
  // Pattern 1: Preferred communication style
  const wordCount = assistantResponse.split(/\s+/).length;
  const isVerbose = wordCount > 300;
  const isConcise = wordCount < 100;
  
  if (isVerbose && successful) {
    insights.push({
      pattern: 'User prefers detailed explanations',
      confidence: 0.6,
      examples: [userMessage.substring(0, 50)],
      recommendation: 'Increase verbosity in future responses',
      category: 'preference',
    });
  } else if (isConcise && successful) {
    insights.push({
      pattern: 'User prefers concise responses',
      confidence: 0.6,
      examples: [userMessage.substring(0, 50)],
      recommendation: 'Keep responses shorter',
      category: 'preference',
    });
  }
  
  // Pattern 2: Domain expertise
  const technicalTerms = userMessage.match(/(?:algorithm|architecture|async|concurrency|distributed|kubernetes|microservice|api|database|optimization)/gi);
  if (technicalTerms && technicalTerms.length >= 3) {
    insights.push({
      pattern: 'User has advanced technical expertise',
      confidence: 0.8,
      examples: technicalTerms.slice(0, 3),
      recommendation: 'Use technical language freely, avoid over-explaining basics',
      category: 'expertise',
    });
  }
  
  // Pattern 3: Tool preferences
  if (toolsUsed.length > 0) {
    for (const tool of toolsUsed) {
      const frequency = profile.learningStats.toolUsageFrequency[tool] || 0;
      if (frequency >= 5) {
        insights.push({
          pattern: `Frequently uses ${tool}`,
          confidence: 0.9,
          examples: [`Used ${frequency} times`],
          recommendation: `Proactively suggest ${tool} for relevant tasks`,
          category: 'workflow',
        });
      }
    }
  }
  
  // Pattern 4: Time-of-day patterns
  const hour = new Date().getHours();
  if (hour >= 22 || hour <= 6) {
    insights.push({
      pattern: 'User works late night / early morning',
      confidence: 0.7,
      examples: [`Active at ${hour}:00`],
      recommendation: 'User might be tired — be extra patient and clear',
      category: 'habit',
    });
  }
  
  // Pattern 5: Multi-step task patterns
  const hasMultiStep = /(?:first|then|next|after|finally|also|additionally)/i.test(userMessage);
  if (hasMultiStep) {
    insights.push({
      pattern: 'User thinks in multi-step workflows',
      confidence: 0.7,
      examples: [userMessage.substring(0, 100)],
      recommendation: 'Break down responses into clear steps',
      category: 'style',
    });
  }
  
  // Store learned insights as memories
  for (const insight of insights) {
    if (insight.confidence >= 0.7) {
      await storeMemory({
        tenantId,
        userId,
        conversationId,
        summary: `Learning: ${insight.pattern}`,
        content: `Pattern detected: ${insight.pattern}. Confidence: ${insight.confidence}. Recommendation: ${insight.recommendation}`,
        memoryType: 'procedural',
        importance: Math.floor(insight.confidence * 10),
        metadata: { category: insight.category, confidence: insight.confidence },
      });
    }
  }
  
  logger.info({ userId, insights: insights.length }, 'Learned patterns from conversation');
  return insights;
}

/**
 * Predict what the user likely wants based on context
 */
export async function predictUserIntent(
  tenantId: string,
  userId: string,
  currentMessage: string,
  conversationHistory: Array<{ role: string; content: string }>,
): Promise<PredictiveContext> {
  const profile = await getUserProfile(tenantId, userId);
  
  // Analyze current message
  const messageLower = currentMessage.toLowerCase();
  
  // Retrieve relevant past interactions
  let memories = [];
  try {
    memories = await retrieveMemories({
      tenantId,
      userId,
      query: currentMessage,
      topK: 10,
    });
  } catch (err) {
    // Ignore memory retrieval errors - just use empty memories
    console.warn('[predictUserIntent] Failed to retrieve memories:', err);
  }
  
  // Initialize predictions
  const prediction: PredictiveContext = {
    likelyIntent: 'unknown',
    suggestedTools: [],
    anticipatedQuestions: [],
    proactiveSuggestions: [],
    confidence: 0.5,
  };
  
  // Intent classification with confidence scoring
  const intents: Array<{ intent: string; score: number }> = [];
  
  if (/(?:write|create|build|generate|make).*(?:code|function|class|api|app|script)/i.test(messageLower)) {
    intents.push({ intent: 'code_generation', score: 0.9 });
    prediction.suggestedTools.push('lily_code_interpreter', 'lily_file_write');
    prediction.anticipatedQuestions.push('Can you also add error handling?', 'How do I test this?');
  }
  
  if (/(?:debug|fix|error|bug|not working|broken|issue|problem)/i.test(messageLower)) {
    intents.push({ intent: 'debugging', score: 0.9 });
    prediction.suggestedTools.push('lily_code_interpreter', 'lily_web_search', 'lily_file_read');
    prediction.anticipatedQuestions.push('What caused this?', 'How can I prevent this in the future?');
  }
  
  if (/(?:search|find|look up|what is|who is|information about|tell me about)/i.test(messageLower)) {
    intents.push({ intent: 'information_retrieval', score: 0.85 });
    prediction.suggestedTools.push('lily_web_search', 'lily_wikipedia', 'lily_document_read');
    prediction.anticipatedQuestions.push('Can you give more details?', 'What are the sources?');
  }
  
  if (/(?:explain|how does|why|understand|clarify|what does.*mean)/i.test(messageLower)) {
    intents.push({ intent: 'learning', score: 0.85 });
    prediction.suggestedTools.push('lily_web_search', 'lily_code_interpreter');
    prediction.anticipatedQuestions.push('Can you give an example?', 'How is this used in practice?');
  }
  
  if (/(?:optimize|improve|better|faster|more efficient|performance)/i.test(messageLower)) {
    intents.push({ intent: 'optimization', score: 0.85 });
    prediction.suggestedTools.push('lily_code_interpreter', 'lily_profiler');
    prediction.proactiveSuggestions.push('I can analyze performance bottlenecks', 'Would you like benchmarks?');
  }
  
  if (/(?:review|check|analyze|audit|assess|evaluate)/i.test(messageLower)) {
    intents.push({ intent: 'code_review', score: 0.8 });
    prediction.suggestedTools.push('lily_file_read', 'lily_code_interpreter', 'lily_lint');
    prediction.proactiveSuggestions.push('I can check for security issues', 'Want me to suggest improvements?');
  }
  
  // Select highest confidence intent
  if (intents.length > 0) {
    intents.sort((a, b) => b.score - a.score);
    prediction.likelyIntent = intents[0].intent;
    prediction.confidence = intents[0].score;
  }
  
  // Add user's favorite tools to suggestions
  const favoriteTools = profile.preferences.favoriteTools.slice(0, 3);
  for (const tool of favoriteTools) {
    if (!prediction.suggestedTools.includes(tool)) {
      prediction.suggestedTools.push(tool);
    }
  }
  
  // Contextual suggestions based on conversation history
  if (conversationHistory.length >= 3) {
    const recentTopics = conversationHistory.slice(-3).map(m => m.content).join(' ');
    
    if (/(?:that didn't work|still not|error|issue)/i.test(currentMessage)) {
      prediction.proactiveSuggestions.push(
        'I notice you\'re hitting roadblocks. Want me to try a completely different approach?',
      );
    }
    
    if (/(?:thanks|great|perfect|works)/i.test(currentMessage)) {
      prediction.proactiveSuggestions.push(
        'Glad that worked! Anything else you want to improve or build on?',
      );
    }
  }
  
  logger.info({
    userId,
    intent: prediction.likelyIntent,
    confidence: prediction.confidence,
    tools: prediction.suggestedTools.length,
  }, 'Predicted user intent');
  
  return prediction;
}

/**
 * Track performance metrics and identify improvement opportunities
 */
export async function trackPerformance(
  tenantId: string,
  userId: string,
  conversationId: string,
  metrics: {
    taskCompleted: boolean;
    responseTimeMs: number;
    toolsUsed: string[];
    usefulToolCalls: number;
    totalToolCalls: number;
    userFeedback?: 'positive' | 'negative' | 'neutral';
  },
): Promise<PerformanceMetrics> {
  const profile = await getUserProfile(tenantId, userId);
  
  // Update profile stats
  profile.learningStats.totalInteractions++;
  if (metrics.taskCompleted) {
    profile.learningStats.successfulTaskCompletions++;
  }
  
  // Calculate current metrics
  const taskSuccessRate = profile.learningStats.successfulTaskCompletions / profile.learningStats.totalInteractions;
  const toolEfficiency = metrics.totalToolCalls > 0
    ? metrics.usefulToolCalls / metrics.totalToolCalls
    : 1.0;
  
  // Infer user satisfaction from feedback and success rate
  let userSatisfaction = profile.learningStats.feedbackScore / 5; // Normalize to 0-1
  if (metrics.userFeedback === 'positive') userSatisfaction += 0.1;
  if (metrics.userFeedback === 'negative') userSatisfaction -= 0.1;
  userSatisfaction = Math.max(0, Math.min(1, userSatisfaction));
  
  // Calculate learning velocity (improvement rate)
  const recent10Success = await getRecentSuccessRate(tenantId, userId, 10);
  const overall = taskSuccessRate;
  const learningVelocity = recent10Success - overall; // Positive = improving
  
  // Conversation quality (combination of factors)
  const conversationQuality = (
    taskSuccessRate * 0.4 +
    toolEfficiency * 0.3 +
    userSatisfaction * 0.3
  );
  
  const performanceMetrics: PerformanceMetrics = {
    taskSuccessRate,
    avgResponseTime: metrics.responseTimeMs,
    toolEfficiency,
    userSatisfaction,
    learningVelocity,
    conversationQuality,
  };
  
  // Store performance data for trend analysis
  await db.execute(sql`
    INSERT INTO lily_performance_metrics (
      tenant_id, user_id, conversation_id, metrics, created_at
    ) VALUES (
      ${tenantId}, ${userId}, ${conversationId},
      ${JSON.stringify(performanceMetrics)}, NOW()
    )
    ON CONFLICT DO NOTHING
  `);
  
  await updateUserProfile(profile);
  
  logger.info({
    userId,
    taskSuccessRate: taskSuccessRate.toFixed(2),
    toolEfficiency: toolEfficiency.toFixed(2),
    learningVelocity: learningVelocity.toFixed(2),
  }, 'Performance metrics tracked');
  
  return performanceMetrics;
}

/**
 * Get recent success rate for learning velocity calculation
 */
async function getRecentSuccessRate(
  tenantId: string,
  userId: string,
  limit: number,
): Promise<number> {
  try {
    const result = await db.execute<{ success_rate: number }>(sql`
      SELECT 
        AVG(CASE WHEN (metrics->>'taskSuccessRate')::float > 0.5 THEN 1.0 ELSE 0.0 END) as success_rate
      FROM (
        SELECT metrics
        FROM lily_performance_metrics
        WHERE tenant_id = ${tenantId} AND user_id = ${userId}
        ORDER BY created_at DESC
        LIMIT ${limit}
      ) recent
    `);
    
    return result.rows[0]?.success_rate ?? 0.5;
  } catch (err) {
    logger.warn({ err }, 'Could not calculate recent success rate');
    return 0.5;
  }
}

/**
 * Generate proactive suggestions based on learned patterns
 */
export async function generateProactiveSuggestions(
  tenantId: string,
  userId: string,
  currentContext: string,
): Promise<string[]> {
  const suggestions: string[] = [];
  const profile = await getUserProfile(tenantId, userId);
  
  // Analyze current context
  const lower = currentContext.toLowerCase();
  
  // Suggest based on common workflows
  if (/(?:api|endpoint|route|controller)/i.test(lower)) {
    suggestions.push('Want me to generate tests for this API?');
    suggestions.push('Should I add error handling and validation?');
    suggestions.push('I can create API documentation for this too.');
  }
  
  if (/(?:component|react|vue|angular)/i.test(lower)) {
    suggestions.push('Want me to add TypeScript types?');
    suggestions.push('I can create unit tests for this component.');
    suggestions.push('Should I make this component reusable with props?');
  }
  
  if (/(?:database|table|schema|model)/i.test(lower)) {
    suggestions.push('Need indexes for query optimization?');
    suggestions.push('Want me to add validation and constraints?');
    suggestions.push('I can generate migration scripts for this.');
  }
  
  // Suggest based on user patterns
  const favoriteTool = profile.preferences.favoriteTools[0];
  if (favoriteTool && !lower.includes(favoriteTool.replace('lily_', ''))) {
    suggestions.push(`By the way, ${favoriteTool} might be useful here.`);
  }
  
  // Time-sensitive suggestions
  const hour = new Date().getHours();
  if (hour >= 17 && hour < 22 && profile.learningStats.totalInteractions % 10 === 0) {
    suggestions.push('You\'ve been at this a while. Want me to summarize what we\'ve accomplished?');
  }
  
  return suggestions.slice(0, 3); // Max 3 suggestions
}

logger.info('Adaptive intelligence engine initialized 🧠');
