/**
 * services/learning/adaptive-learning.ts — Real-time learning system for Lily.
 *
 * Implements continuous learning inspired by Claude's contextual understanding:
 *   - Success/failure tracking for tools and strategies
 *   - User preference learning from interactions
 *   - Dynamic tool selection based on historical performance
 *   - Adaptive temperature/parameter tuning
 *   - Pattern recognition across conversations
 *
 * Makes Lily smarter over time through experience.
 */
import type { ToolContext } from '../tools/index.js';
import { storeMemory } from '../memory/long-term.js';
import pino from 'pino';

const logger = pino({ name: 'adaptive-learning' });

// ══════════════════════════════════════════════════════════════════════════════
// Learning Data Structures
// ══════════════════════════════════════════════════════════════════════════════

export interface ToolPerformance {
  toolName: string;
  successCount: number;
  failureCount: number;
  avgExecutionTimeMs: number;
  avgUserSatisfaction: number; // 0-1 based on follow-up feedback
  lastUsed: Date;
  commonUsePatterns: string[];
}

export interface StrategyPerformance {
  strategyName: string;
  successRate: number;
  avgConfidence: number;
  avgResponseQuality: number;
  timesUsed: number;
  optimalConditions: string[];
}

export interface UserBehaviorProfile {
  userId: string;
  tenantId: string;
  preferredTools: string[];
  preferredReasoningStyle: 'fast' | 'thorough' | 'creative';
  averageQueryComplexity: number;
  domainExpertise: string[]; // coding, data-science, creative, etc.
  communicationStyle: 'concise' | 'detailed' | 'technical';
  learningRate: number; // How quickly to adapt (0-1)
}

// In-memory learning cache (in production, use Redis/PostgreSQL)
const toolPerformanceCache = new Map<string, ToolPerformance>();
const strategyPerformanceCache = new Map<string, StrategyPerformance>();
const userProfileCache = new Map<string, UserBehaviorProfile>();

// ══════════════════════════════════════════════════════════════════════════════
// Adaptive Learning System
// ══════════════════════════════════════════════════════════════════════════════

export class AdaptiveLearningSystem {
  /**
   * Record tool execution outcome
   */
  async recordToolExecution(
    toolName: string,
    success: boolean,
    executionTimeMs: number,
    context: ToolContext,
  ): Promise<void> {
    const key = `${context.tenantId}:${toolName}`;
    let perf = toolPerformanceCache.get(key);

    if (!perf) {
      perf = {
        toolName,
        successCount: 0,
        failureCount: 0,
        avgExecutionTimeMs: 0,
        avgUserSatisfaction: 0.7,
        lastUsed: new Date(),
        commonUsePatterns: [],
      };
    }

    // Update statistics
    if (success) {
      perf.successCount++;
    } else {
      perf.failureCount++;
    }

    // Rolling average for execution time
    const totalExecutions = perf.successCount + perf.failureCount;
    perf.avgExecutionTimeMs =
      (perf.avgExecutionTimeMs * (totalExecutions - 1) + executionTimeMs) / totalExecutions;

    perf.lastUsed = new Date();

    toolPerformanceCache.set(key, perf);

    logger.debug({
      toolName,
      success,
      executionTimeMs,
      successRate: (perf.successCount / totalExecutions).toFixed(2),
    }, 'Tool execution recorded');
  }

  /**
   * Get tool success probability
   */
  getToolSuccessProbability(toolName: string, tenantId: string): number {
    const key = `${tenantId}:${toolName}`;
    const perf = toolPerformanceCache.get(key);

    if (!perf || perf.successCount + perf.failureCount < 5) {
      return 0.7; // Default for new tools
    }

    return perf.successCount / (perf.successCount + perf.failureCount);
  }

  /**
   * Recommend best tool for a given task based on learned performance
   */
  recommendTool(
    taskDescription: string,
    availableTools: string[],
    context: ToolContext,
  ): string {
    const scores = availableTools.map((tool) => {
      const successProb = this.getToolSuccessProbability(tool, context.tenantId);
      const key = `${context.tenantId}:${tool}`;
      const perf = toolPerformanceCache.get(key);

      // Combine success rate with recency
      const recencyScore = perf
        ? Math.max(0, 1 - (Date.now() - perf.lastUsed.getTime()) / (7 * 24 * 60 * 60 * 1000)) // Decay over 7 days
        : 0.5;

      return {
        tool,
        score: successProb * 0.7 + recencyScore * 0.3,
      };
    });

    scores.sort((a, b) => b.score - a.score);

    logger.info({ taskDescription, topTool: scores[0].tool, score: scores[0].score }, 'Tool recommended');

    return scores[0].tool;
  }

  /**
   * Record reasoning strategy performance
   */
  async recordStrategyPerformance(
    strategyName: string,
    success: boolean,
    confidence: number,
    responseQuality: number,
  ): Promise<void> {
    let perf = strategyPerformanceCache.get(strategyName);

    if (!perf) {
      perf = {
        strategyName,
        successRate: 0.7,
        avgConfidence: 0.7,
        avgResponseQuality: 0.7,
        timesUsed: 0,
        optimalConditions: [],
      };
    }

    perf.timesUsed++;

    // Update rolling averages
    const alpha = 0.2; // Learning rate
    perf.successRate = perf.successRate * (1 - alpha) + (success ? 1 : 0) * alpha;
    perf.avgConfidence = perf.avgConfidence * (1 - alpha) + confidence * alpha;
    perf.avgResponseQuality = perf.avgResponseQuality * (1 - alpha) + responseQuality * alpha;

    strategyPerformanceCache.set(strategyName, perf);

    logger.debug({
      strategyName,
      success,
      successRate: perf.successRate.toFixed(2),
      avgConfidence: perf.avgConfidence.toFixed(2),
    }, 'Strategy performance recorded');
  }

  /**
   * Learn from user feedback
   */
  async learnFromFeedback(
    userId: string,
    tenantId: string,
    conversationId: string,
    feedback: 'positive' | 'negative' | 'neutral',
    responseDetails: {
      toolsUsed: string[];
      strategyUsed: string;
      responseTime: number;
    },
  ): Promise<void> {
    const qualityScore = feedback === 'positive' ? 1.0 : feedback === 'negative' ? 0.0 : 0.5;

    // Update tool performance based on feedback
    for (const tool of responseDetails.toolsUsed) {
      const key = `${tenantId}:${tool}`;
      const perf = toolPerformanceCache.get(key);

      if (perf) {
        const alpha = 0.1;
        perf.avgUserSatisfaction =
          perf.avgUserSatisfaction * (1 - alpha) + qualityScore * alpha;
        toolPerformanceCache.set(key, perf);
      }
    }

    // Update strategy performance
    await this.recordStrategyPerformance(
      responseDetails.strategyUsed,
      feedback !== 'negative',
      qualityScore,
      qualityScore,
    );

    // Store as long-term memory
    await storeMemory({
      tenantId,
      userId,
      conversationId,
      summary: 'User feedback received',
      content: `User feedback: ${feedback}. Tools used: ${responseDetails.toolsUsed.join(', ')}. Strategy: ${responseDetails.strategyUsed}`,
      memoryType: 'episodic',
      importance: 5.0,
    });

    logger.info({ userId, feedback, toolsUsed: responseDetails.toolsUsed }, 'Learned from feedback');
  }

  /**
   * Get or create user behavior profile
   */
  async getUserProfile(userId: string, tenantId: string): Promise<UserBehaviorProfile> {
    const key = `${tenantId}:${userId}`;
    let profile = userProfileCache.get(key);

    if (!profile) {
      profile = {
        userId,
        tenantId,
        preferredTools: [],
        preferredReasoningStyle: 'thorough',
        averageQueryComplexity: 0.5,
        domainExpertise: [],
        communicationStyle: 'detailed',
        learningRate: 0.3,
      };
      userProfileCache.set(key, profile);
    }

    return profile;
  }

  /**
   * Update user profile based on interaction
   */
  async updateUserProfile(
    userId: string,
    tenantId: string,
    interaction: {
      queryComplexity: number;
      toolsUsed: string[];
      preferredStyle?: 'fast' | 'thorough' | 'creative';
    },
  ): Promise<void> {
    const profile = await this.getUserProfile(userId, tenantId);
    const alpha = profile.learningRate;

    // Update average query complexity
    profile.averageQueryComplexity =
      profile.averageQueryComplexity * (1 - alpha) + interaction.queryComplexity * alpha;

    // Update preferred tools (increment usage counts)
    for (const tool of interaction.toolsUsed) {
      if (!profile.preferredTools.includes(tool)) {
        profile.preferredTools.push(tool);
      }
    }

    // Update reasoning style preference if specified
    if (interaction.preferredStyle) {
      profile.preferredReasoningStyle = interaction.preferredStyle;
    }

    userProfileCache.set(`${tenantId}:${userId}`, profile);

    logger.debug({ userId, profile }, 'User profile updated');
  }

  /**
   * Predict optimal temperature for user based on their profile
   */
  predictOptimalTemperature(profile: UserBehaviorProfile, taskType: string): number {
    let baseTemp = 0.7;

    // Adjust based on user's preferred reasoning style
    if (profile.preferredReasoningStyle === 'creative') baseTemp = 0.9;
    if (profile.preferredReasoningStyle === 'fast') baseTemp = 0.5;

    // Adjust based on task type
    if (taskType === 'coding') baseTemp = 0.3;
    if (taskType === 'creative-writing') baseTemp = 0.95;
    if (taskType === 'analysis') baseTemp = 0.4;

    return Math.max(0.1, Math.min(1.0, baseTemp));
  }

  /**
   * Get system-wide learning statistics
   */
  getLearningStats(): {
    totalToolExecutions: number;
    topPerformingTools: { name: string; successRate: number }[];
    topStrategies: { name: string; successRate: number }[];
    activeUsers: number;
  } {
    const toolStats = Array.from(toolPerformanceCache.values());
    const totalExecutions = toolStats.reduce(
      (sum, t) => sum + t.successCount + t.failureCount,
      0,
    );

    const topTools = toolStats
      .map((t) => ({
        name: t.toolName,
        successRate: t.successCount / (t.successCount + t.failureCount || 1),
      }))
      .sort((a, b) => b.successRate - a.successRate)
      .slice(0, 10);

    const topStrategies = Array.from(strategyPerformanceCache.values())
      .map((s) => ({
        name: s.strategyName,
        successRate: s.successRate,
      }))
      .sort((a, b) => b.successRate - a.successRate)
      .slice(0, 5);

    return {
      totalToolExecutions: totalExecutions,
      topPerformingTools: topTools,
      topStrategies,
      activeUsers: userProfileCache.size,
    };
  }

  /**
   * Export learning data for persistence
   */
  exportLearningData(): {
    tools: ToolPerformance[];
    strategies: StrategyPerformance[];
    users: UserBehaviorProfile[];
  } {
    return {
      tools: Array.from(toolPerformanceCache.values()),
      strategies: Array.from(strategyPerformanceCache.values()),
      users: Array.from(userProfileCache.values()),
    };
  }

  /**
   * Import learning data from storage
   */
  importLearningData(data: {
    tools?: ToolPerformance[];
    strategies?: StrategyPerformance[];
    users?: UserBehaviorProfile[];
  }): void {
    if (data.tools) {
      for (const tool of data.tools) {
        toolPerformanceCache.set(`${tool.toolName}`, tool);
      }
    }

    if (data.strategies) {
      for (const strategy of data.strategies) {
        strategyPerformanceCache.set(strategy.strategyName, strategy);
      }
    }

    if (data.users) {
      for (const user of data.users) {
        userProfileCache.set(`${user.tenantId}:${user.userId}`, user);
      }
    }

    logger.info({
      toolsImported: data.tools?.length || 0,
      strategiesImported: data.strategies?.length || 0,
      usersImported: data.users?.length || 0,
    }, 'Learning data imported');
  }
}

/**
 * Global singleton instance
 */
export const globalLearningSystem = new AdaptiveLearningSystem();
