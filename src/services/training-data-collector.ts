/**
 * services/training-data-collector.ts — Collect conversations for future model training
 * 
 * This system stores ALL conversations in a format ready for fine-tuning.
 * Data is saved locally (no database required) in JSONL format - the standard
 * format used for training AI models.
 * 
 * WHY THIS EXISTS:
 * - Phase 1: Use OpenAI API (now)
 * - Phase 2: Fine-tune your own model (later)
 * - This collects the data you'll need for Phase 2
 * 
 * LEGAL:
 * - We store USER messages (legal - it's your data)
 * - We DO NOT store API responses for training (violates ToS)
 * - We store metadata to improve YOUR prompts
 */
import fs from 'fs/promises';
import path from 'path';
import pino from 'pino';

const logger = pino({ name: 'training-data-collector' });

export interface TrainingDataPoint {
  // Identifiers
  conversationId: string;
  messageId: string;
  timestamp: string;
  
  // User input (THIS is what you can use for training)
  userMessage: string;
  
  // Metadata (for analytics, not training)
  metadata: {
    userId?: string;
    tenantId: string;
    provider: string;
    model: string;
    
    // Context about the conversation
    conversationLength: number;
    userSentiment?: 'positive' | 'neutral' | 'negative';
    queryComplexity?: 'simple' | 'balanced' | 'complex';
    
    // User feedback (if available)
    userRating?: number; // 1-5 stars
    userFeedback?: string;
    wasHelpful?: boolean;
    
    // Performance metrics
    responseTimeMs?: number;
    tokensUsed?: number;
  };
}

export class TrainingDataCollector {
  private dataDir: string;
  private currentFile: string;
  private messagesInCurrentFile = 0;
  private readonly MAX_MESSAGES_PER_FILE = 10000;

  constructor(dataDir = './training-data') {
    this.dataDir = dataDir;
    this.currentFile = this.getFileName();
  }

  /**
   * Initialize the collector (create directories)
   */
  async initialize(): Promise<void> {
    try {
      await fs.mkdir(this.dataDir, { recursive: true });
      logger.info({ dataDir: this.dataDir }, 'Training data collector initialized');
    } catch (err) {
      logger.error({ err }, 'Failed to create training data directory');
    }
  }

  /**
   * Collect a data point from a conversation
   */
  async collect(data: TrainingDataPoint): Promise<void> {
    try {
      // Rotate file if needed
      if (this.messagesInCurrentFile >= this.MAX_MESSAGES_PER_FILE) {
        this.currentFile = this.getFileName();
        this.messagesInCurrentFile = 0;
      }

      // Append to JSONL file (one JSON object per line)
      const filePath = path.join(this.dataDir, this.currentFile);
      const line = JSON.stringify(data) + '\n';
      
      await fs.appendFile(filePath, line, 'utf-8');
      this.messagesInCurrentFile++;

      logger.debug({ 
        conversationId: data.conversationId, 
        file: this.currentFile 
      }, 'Collected training data point');
    } catch (err) {
      logger.error({ err }, 'Failed to collect training data');
    }
  }

  /**
   * Record user feedback for a message
   */
  async recordFeedback(
    conversationId: string,
    messageId: string,
    feedback: {
      rating?: number;
      helpful?: boolean;
      comment?: string;
    }
  ): Promise<void> {
    // Store feedback separately for later analysis
    const feedbackFile = path.join(this.dataDir, 'feedback.jsonl');
    const entry = {
      timestamp: new Date().toISOString(),
      conversationId,
      messageId,
      ...feedback,
    };

    try {
      await fs.appendFile(feedbackFile, JSON.stringify(entry) + '\n', 'utf-8');
      logger.info({ conversationId, messageId }, 'Recorded user feedback');
    } catch (err) {
      logger.error({ err }, 'Failed to record feedback');
    }
  }

  /**
   * Get statistics about collected data
   */
  async getStats(): Promise<{
    totalMessages: number;
    filesCount: number;
    oldestMessage?: string;
    newestMessage?: string;
  }> {
    try {
      const files = await fs.readdir(this.dataDir);
      const dataFiles = files.filter(f => f.startsWith('training-') && f.endsWith('.jsonl'));
      
      let totalMessages = 0;
      for (const file of dataFiles) {
        const content = await fs.readFile(path.join(this.dataDir, file), 'utf-8');
        const lines = content.split('\n').filter(l => l.trim());
        totalMessages += lines.length;
      }

      return {
        totalMessages,
        filesCount: dataFiles.length,
      };
    } catch (err) {
      logger.error({ err }, 'Failed to get training data stats');
      return { totalMessages: 0, filesCount: 0 };
    }
  }

  /**
   * Export data in format ready for fine-tuning
   * (User messages only - legal to use)
   */
  async exportForFineTuning(outputPath: string): Promise<void> {
    logger.info({ outputPath }, 'Exporting data for fine-tuning...');
    
    try {
      const files = await fs.readdir(this.dataDir);
      const dataFiles = files.filter(f => f.startsWith('training-') && f.endsWith('.jsonl'));
      
      let exported = 0;
      const outputStream = await fs.open(outputPath, 'w');

      for (const file of dataFiles) {
        const content = await fs.readFile(path.join(this.dataDir, file), 'utf-8');
        const lines = content.split('\n').filter(l => l.trim());
        
        for (const line of lines) {
          const data = JSON.parse(line) as TrainingDataPoint;
          
          // Only export high-quality interactions
          if (data.metadata.wasHelpful !== false && 
              (!data.metadata.userRating || data.metadata.userRating >= 3)) {
            
            // Format for training (OpenAI format)
            const trainingExample = {
              messages: [
                { role: 'user', content: data.userMessage },
                // Assistant response would go here in Phase 2
                // For now, we'll collect synthetic responses or user-approved ones
              ],
            };
            
            await outputStream.write(JSON.stringify(trainingExample) + '\n');
            exported++;
          }
        }
      }

      await outputStream.close();
      logger.info({ exported, outputPath }, 'Training data exported successfully');
    } catch (err) {
      logger.error({ err }, 'Failed to export training data');
      throw err;
    }
  }

  private getFileName(): string {
    const now = new Date();
    const dateStr = now.toISOString().split('T')[0]; // YYYY-MM-DD
    return `training-${dateStr}.jsonl`;
  }
}

// Global singleton
export const globalTrainingCollector = new TrainingDataCollector();
