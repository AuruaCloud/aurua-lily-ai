/**
 * services/user-profile.ts — User preference modeling system for Lily.
 *
 * Learns and stores user preferences, habits, and patterns:
 *   - Coding style (tabs vs spaces, preferred languages)
 *   - Communication preferences (verbose vs concise, formal vs casual)
 *   - Common tasks and workflows
 *   - Favorite tools and frequently used features
 *   - Time zone and availability patterns
 *
 * Used to personalize Lily's responses and proactively assist users.
 */
import { db } from '../db/client.js';
import { sql } from 'drizzle-orm';
import pino from 'pino';

const logger = pino({ name: 'user-profile' });

export interface UserProfile {
  tenantId: string;
  userId: string;
  preferences: UserPreferences;
  learningStats: LearningStats;
}

export interface UserPreferences {
  // Communication style
  responseStyle: 'concise' | 'detailed' | 'balanced';
  tone: 'casual' | 'professional' | 'technical';
  
  // Code preferences
  preferredLanguages: string[];
  codingStyle: {
    indentation: 'tabs' | 'spaces' | 'auto';
    spacesPerIndent?: number;
    lineWidth?: number;
    namingConvention?: 'camelCase' | 'snake_case' | 'PascalCase';
  };

  // Workflow preferences
  favoriteTools: string[]; // Tool names user uses most
  commonTasks: string[]; // Frequently requested task types
  
  // Context preferences
  memoryDepth: 'short' | 'medium' | 'long'; // How much history to remember
  proactiveAssistance: boolean; // Enable proactive suggestions
  
  // Platform-specific
  timezone?: string;
  workingHours?: { start: number; end: number }; // Hours in 24h format
}

export interface LearningStats {
  totalInteractions: number;
  lastInteraction: Date;
  favoriteTopics: Array<{ topic: string; count: number }>;
  toolUsageFrequency: Record<string, number>;
  averageSessionLength: number; // Minutes
  successfulTaskCompletions: number;
  feedbackScore: number; // Average 1-5 rating
}

/**
 * Get or create a user profile with default preferences.
 */
export async function getUserProfile(tenantId: string, userId: string): Promise<UserProfile> {
  try {
    // Check if profile exists (stored in a user_profiles table)
    // For now, we'll use PostgreSQL JSONB columns
    const result = await db.execute<{ profile_data: any }>(sql`
      SELECT profile_data
      FROM user_profiles
      WHERE tenant_id = ${tenantId} AND user_id = ${userId}
    `);

    if (result.rowCount && result.rows[0]) {
      return result.rows[0].profile_data as UserProfile;
    }

    // Create default profile
    const defaultProfile: UserProfile = {
      tenantId,
      userId,
      preferences: {
        responseStyle: 'balanced',
        tone: 'professional',
        preferredLanguages: [],
        codingStyle: {
          indentation: 'spaces',
          spacesPerIndent: 2,
          lineWidth: 100,
          namingConvention: 'camelCase',
        },
        favoriteTools: [],
        commonTasks: [],
        memoryDepth: 'medium',
        proactiveAssistance: true,
      },
      learningStats: {
        totalInteractions: 0,
        lastInteraction: new Date(),
        favoriteTopics: [],
        toolUsageFrequency: {},
        averageSessionLength: 0,
        successfulTaskCompletions: 0,
        feedbackScore: 0,
      },
    };

    // Store it
    await db.execute(sql`
      INSERT INTO user_profiles (tenant_id, user_id, profile_data, created_at, updated_at)
      VALUES (${tenantId}, ${userId}, ${JSON.stringify(defaultProfile)}, NOW(), NOW())
      ON CONFLICT (tenant_id, user_id)
      DO UPDATE SET profile_data = EXCLUDED.profile_data, updated_at = NOW()
    `);

    return defaultProfile;
  } catch (err) {
    logger.warn({ err, tenantId, userId }, 'Failed to get user profile, using defaults');
    // Return defaults on error
    return {
      tenantId,
      userId,
      preferences: {
        responseStyle: 'balanced',
        tone: 'professional',
        preferredLanguages: [],
        codingStyle: { indentation: 'spaces', spacesPerIndent: 2 },
        favoriteTools: [],
        commonTasks: [],
        memoryDepth: 'medium',
        proactiveAssistance: true,
      },
      learningStats: {
        totalInteractions: 0,
        lastInteraction: new Date(),
        favoriteTopics: [],
        toolUsageFrequency: {},
        averageSessionLength: 0,
        successfulTaskCompletions: 0,
        feedbackScore: 0,
      },
    };
  }
}

/**
 * Update user profile with learned preferences.
 */
export async function updateUserProfile(profile: UserProfile): Promise<void> {
  try {
    await db.execute(sql`
      UPDATE user_profiles
      SET profile_data = ${JSON.stringify(profile)}, updated_at = NOW()
      WHERE tenant_id = ${profile.tenantId} AND user_id = ${profile.userId}
    `);

    logger.info({ tenantId: profile.tenantId, userId: profile.userId }, 'Updated user profile');
  } catch (err) {
    logger.error({ err, profile }, 'Failed to update user profile');
  }
}

/**
 * Record tool usage to learn user's favorite tools.
 */
export async function recordToolUsage(tenantId: string, userId: string, toolName: string): Promise<void> {
  const profile = await getUserProfile(tenantId, userId);
  
  // Increment tool usage count
  profile.learningStats.toolUsageFrequency[toolName] =
    (profile.learningStats.toolUsageFrequency[toolName] || 0) + 1;

  // Update favorite tools list (top 10 most used)
  const sortedTools = Object.entries(profile.learningStats.toolUsageFrequency)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 10)
    .map(([name]) => name);

  profile.preferences.favoriteTools = sortedTools;

  await updateUserProfile(profile);
}

/**
 * Record user feedback (thumbs up/down) to improve future responses.
 */
export async function recordFeedback(
  tenantId: string,
  userId: string,
  rating: number, // 1-5 scale
): Promise<void> {
  const profile = await getUserProfile(tenantId, userId);

  // Update rolling average feedback score
  const totalFeedback = profile.learningStats.totalInteractions || 1;
  profile.learningStats.feedbackScore =
    (profile.learningStats.feedbackScore * totalFeedback + rating) / (totalFeedback + 1);

  await updateUserProfile(profile);
}

/**
 * Build a personalized system prompt based on user preferences.
 */
export function buildPersonalizedSystemPrompt(profile: UserProfile, basePrompt: string): string {
  const { responseStyle, tone, codingStyle, proactiveAssistance } = profile.preferences;

  let additions = basePrompt + '\n\n## User Preferences\n';

  // Response style
  if (responseStyle === 'concise') {
    additions += '- Keep responses SHORT and to the point. No fluff.\n';
  } else if (responseStyle === 'detailed') {
    additions += '- Provide DETAILED explanations with examples and context.\n';
  }

  // Tone
  if (tone === 'casual') {
    additions += '- Use a friendly, conversational tone. Feel free to use contractions.\n';
  } else if (tone === 'technical') {
    additions += '- Use precise technical language. Assume the user has advanced knowledge.\n';
  }

  // Coding style
  if (codingStyle.indentation) {
    additions += `- When writing code, use ${codingStyle.indentation === 'tabs' ? 'tabs' : `${codingStyle.spacesPerIndent} spaces`} for indentation.\n`;
  }

  if (profile.preferences.preferredLanguages.length > 0) {
    additions += `- User's preferred languages: ${profile.preferences.preferredLanguages.join(', ')}.\n`;
  }

  // Proactive assistance
  if (proactiveAssistance) {
    additions += '- Be PROACTIVE: Suggest improvements, anticipate needs, offer alternatives.\n';
  }

  // Favorite tools
  if (profile.preferences.favoriteTools.length > 0) {
    additions += `- User frequently uses these tools: ${profile.preferences.favoriteTools.slice(0, 5).join(', ')}.\n`;
  }

  return additions;
}
