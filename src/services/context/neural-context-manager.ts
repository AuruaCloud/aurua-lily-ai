/**
 * services/context/neural-context-manager.ts — Advanced context management.
 *
 * Implements intelligent context window management inspired by Claude & Copilot:
 *   - Semantic compression: Condense long conversations while preserving meaning
 *   - Sliding window: Keep recent context, summarize old context
 *   - Importance scoring: Prioritize critical information
 *   - Context retrieval: Pull relevant past context on-demand
 *
 * Maximizes effective context usage within LLM token limits.
 */
import type { ChatMessage } from '../llm/types.js';
import { getLLMProvider } from '../llm/index.js';
import { retrieveMemories } from '../memory/long-term.js';
import pino from 'pino';

const logger = pino({ name: 'neural-context-manager' });

export interface ContextWindow {
  messages: ChatMessage[];
  systemPrompt: string;
  totalTokens: number;
  compressionRatio: number;
  retrievedMemories: string[];
}

export interface ContextConfig {
  maxTokens: number;
  recentMessageCount: number; // How many recent messages to keep in full
  compressionThreshold: number; // Start compressing after this many tokens
  semanticRetrievalEnabled: boolean;
}

const DEFAULT_CONFIG: ContextConfig = {
  maxTokens: 120000, // Claude 3.5 Sonnet has 200k context
  recentMessageCount: 10,
  compressionThreshold: 80000,
  semanticRetrievalEnabled: true,
};

// ══════════════════════════════════════════════════════════════════════════════
// Neural Context Manager
// ══════════════════════════════════════════════════════════════════════════════

export class NeuralContextManager {
  private config: ContextConfig;

  constructor(config: Partial<ContextConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * Prepare optimized context window for LLM call
   */
  async prepareContext(
    conversationHistory: ChatMessage[],
    systemPrompt: string,
    currentQuery: string,
    tenantId: string,
    userId: string,
  ): Promise<ContextWindow> {
    const startTime = Date.now();

    // 1. Calculate current token usage
    let totalTokens = this.estimateTokens(systemPrompt);
    for (const msg of conversationHistory) {
      totalTokens += this.estimateTokens(msg.content);
    }
    totalTokens += this.estimateTokens(currentQuery);

    logger.info({ totalTokens, threshold: this.config.compressionThreshold }, 'Context analysis');

    // 2. If under threshold, return as-is
    if (totalTokens < this.config.compressionThreshold) {
      return {
        messages: conversationHistory,
        systemPrompt,
        totalTokens,
        compressionRatio: 1.0,
        retrievedMemories: [],
      };
    }

    // 3. Apply sliding window + compression
    const recentMessages = conversationHistory.slice(-this.config.recentMessageCount);
    const oldMessages = conversationHistory.slice(0, -this.config.recentMessageCount);

    // 4. Compress old messages
    const compressedSummary = await this.compressMessages(oldMessages);

    // 5. Retrieve relevant semantic memories
    let retrievedMemories: string[] = [];
    if (this.config.semanticRetrievalEnabled) {
      const memories = await retrieveMemories({
        tenantId,
        userId,
        query: currentQuery,
        topK: 5, // Top 5 relevant memories
      });
      retrievedMemories = memories.map((m: any) => m.content);
    }

    // 6. Build optimized context
    const optimizedMessages: ChatMessage[] = [
      {
        role: 'user',
        content: `[Previous conversation summary]\n${compressedSummary}\n\n[Recent conversation continues below]`,
      },
      ...recentMessages,
    ];

    // 7. Inject retrieved memories into system prompt if available
    let enhancedSystemPrompt = systemPrompt;
    if (retrievedMemories.length > 0) {
      enhancedSystemPrompt += `\n\n## Relevant Context from Past Conversations\n${retrievedMemories.join('\n\n')}`;
    }

    const finalTokens = this.estimateTokens(enhancedSystemPrompt) +
      optimizedMessages.reduce((sum, m) => sum + this.estimateTokens(m.content), 0);

    const compressionRatio = finalTokens / totalTokens;

    logger.info({
      originalTokens: totalTokens,
      compressedTokens: finalTokens,
      compressionRatio: compressionRatio.toFixed(2),
      retrievedMemories: retrievedMemories.length,
      executionTimeMs: Date.now() - startTime,
    }, 'Context optimized');

    return {
      messages: optimizedMessages,
      systemPrompt: enhancedSystemPrompt,
      totalTokens: finalTokens,
      compressionRatio,
      retrievedMemories,
    };
  }

  /**
   * Compress multiple messages into a concise summary
   */
  private async compressMessages(messages: ChatMessage[]): Promise<string> {
    if (messages.length === 0) return '';

    const conversationText = messages
      .map((m: ChatMessage) => `${m.role}: ${m.content}`)
      .join('\n\n');

    try {
      const provider = getLLMProvider('openai', 'gpt-4o-mini');
      const response = await provider.complete(
        [
          {
            role: 'system',
            content: `You are a conversation compression expert. Summarize the following conversation while preserving:
1. Key facts and decisions
2. Important context and details
3. User preferences and requirements
4. Action items and outcomes

Be concise but don't lose critical information.`,
          },
          {
            role: 'user',
            content: `Compress this conversation:\n\n${conversationText}`,
          },
        ],
        [],
      );

      return response.content;
    } catch (err) {
      logger.error({ err }, 'Compression failed, using truncation');
      return conversationText.substring(0, 2000) + '... [truncated]';
    }
  }

  /**
   * Estimate token count (rough approximation)
   * Real implementation would use tiktoken or similar
   */
  private estimateTokens(text: string): number {
    // Rough estimate: 1 token ≈ 4 characters for English
    return Math.ceil(text.length / 4);
  }

  /**
   * Extract key entities and concepts from a message
   */
  async extractKeyEntities(message: string): Promise<string[]> {
    try {
      const provider = getLLMProvider('openai', 'gpt-4o-mini');
      const response = await provider.complete(
        [
          {
            role: 'system',
            content: 'Extract key entities, concepts, and important terms from the text. Return as comma-separated list.',
          },
          {
            role: 'user',
            content: message,
          },
        ],
        [],
      );

      return response.content.split(',').map((s: string) => s.trim()).filter(Boolean);
    } catch (err) {
      logger.error({ err }, 'Entity extraction failed');
      return [];
    }
  }

  /**
   * Score message importance (0-1)
   */
  scoreMessageImportance(message: ChatMessage): number {
    let score = 0.5; // Base score

    // Questions increase importance
    if (message.content.includes('?')) score += 0.1;

    // Tool calls are important
    if (message.role === 'assistant' && message.content.includes('```')) score += 0.2;

    // Error messages are important
    if (message.content.toLowerCase().includes('error')) score += 0.15;

    // Decisions and conclusions are important
    if (
      message.content.toLowerCase().includes('decided') ||
      message.content.toLowerCase().includes('conclusion')
    ) {
      score += 0.15;
    }

    return Math.min(score, 1.0);
  }
}

// ══════════════════════════════════════════════════════════════════════════════
// Adaptive Context Strategies
// ══════════════════════════════════════════════════════════════════════════════

/**
 * Select optimal context strategy based on conversation characteristics
 */
export function selectContextStrategy(
  messageCount: number,
  averageMessageLength: number,
  conversationType: 'qa' | 'coding' | 'creative' | 'analysis',
): ContextConfig {
  // Q&A: Keep more recent messages, less compression
  if (conversationType === 'qa') {
    return {
      maxTokens: 100000,
      recentMessageCount: 15,
      compressionThreshold: 70000,
      semanticRetrievalEnabled: true,
    };
  }

  // Coding: Keep detailed context, aggressive retrieval
  if (conversationType === 'coding') {
    return {
      maxTokens: 150000,
      recentMessageCount: 20,
      compressionThreshold: 100000,
      semanticRetrievalEnabled: true,
    };
  }

  // Creative: Less compression, preserve nuance
  if (conversationType === 'creative') {
    return {
      maxTokens: 120000,
      recentMessageCount: 12,
      compressionThreshold: 90000,
      semanticRetrievalEnabled: false, // Don't mix creative contexts
    };
  }

  // Analysis: Aggressive compression, high retrieval
  return {
    maxTokens: 150000,
    recentMessageCount: 8,
    compressionThreshold: 60000,
    semanticRetrievalEnabled: true,
  };
}

/**
 * Global singleton instance
 */
export const globalContextManager = new NeuralContextManager();
