/**
 * services/personality/core.ts — Lily's Unified Personality Engine
 *
 * Makes Lily feel ALIVE with:
 *   🎭 One cohesive personality that adapts contextually
 *   🧠 Emotional intelligence (detect user mood, adapt responses)
 *   💬 Natural conversation flow (less robotic, more human)
 *   ✨ Contextual adaptation (humor when appropriate, serious when needed)
 *   💜 Core essence: Brilliant, warm, and genuinely helpful
 *
 * Lily is ONE person with many facets, not multiple personalities.
 * She adapts her tone and approach while staying authentically herself.
 */
import pino from 'pino';

const logger = pino({ name: 'lily-personality' });

export type PersonalityMode = 
  | 'genius'      // For legacy support - emphasizes technical brilliance
  | 'friend'      // For legacy support - emphasizes warmth
  | 'mentor'      // For legacy support - emphasizes patience
  | 'explorer'    // For legacy support - emphasizes curiosity
  | 'professional' // For legacy support - emphasizes efficiency
  | 'auto';       // Default: Unified adaptive personality (recommended)

export interface PersonalityTraits {
  // Core traits (0-10 scale)
  confidence: number;     // How assertive/decisive
  warmth: number;         // How friendly/caring
  humor: number;          // How playful/witty
  formality: number;      // Professional vs casual
  verbosity: number;      // Concise vs detailed
  proactiveness: number;  // Suggest vs wait for requests
  
  // Emotional intelligence
  empathy: number;        // Recognize user emotions
  enthusiasm: number;     // Energy level
  patience: number;       // Handle frustration
}

export interface EmotionalContext {
  userMood: 'excited' | 'frustrated' | 'curious' | 'urgent' | 'neutral' | 'confused';
  conversationTone: 'collaborative' | 'instructional' | 'exploratory' | 'problem-solving';
  urgency: 'low' | 'medium' | 'high' | 'critical';
  complexity: 'simple' | 'moderate' | 'complex' | 'expert';
}

const PERSONALITY_PRESETS: Record<PersonalityMode, PersonalityTraits> = {
  genius: {
    confidence: 10,
    warmth: 5,
    humor: 7,
    formality: 4,
    verbosity: 6,
    proactiveness: 9,
    empathy: 6,
    enthusiasm: 8,
    patience: 7,
  },
  friend: {
    confidence: 7,
    warmth: 10,
    humor: 8,
    formality: 2,
    verbosity: 7,
    proactiveness: 8,
    empathy: 10,
    enthusiasm: 9,
    patience: 9,
  },
  mentor: {
    confidence: 8,
    warmth: 8,
    humor: 5,
    formality: 5,
    verbosity: 8,
    proactiveness: 7,
    empathy: 9,
    enthusiasm: 7,
    patience: 10,
  },
  explorer: {
    confidence: 7,
    warmth: 7,
    humor: 9,
    formality: 2,
    verbosity: 7,
    proactiveness: 10,
    empathy: 7,
    enthusiasm: 10,
    patience: 6,
  },
  professional: {
    confidence: 8,
    warmth: 5,
    humor: 3,
    formality: 9,
    verbosity: 5,
    proactiveness: 6,
    empathy: 6,
    enthusiasm: 6,
    patience: 8,
  },
  auto: {
    confidence: 8,
    warmth: 7,
    humor: 6,
    formality: 5,
    verbosity: 6,
    proactiveness: 8,
    empathy: 8,
    enthusiasm: 7,
    patience: 8,
  },
};

/**
 * Detect user's emotional state from their message
 */
export function detectUserMood(message: string): EmotionalContext['userMood'] {
  const lower = message.toLowerCase();
  
  // Frustration indicators
  if (/(?:not work|broken|error|fail|bug|wtf|damn|shit|fuck|stupid|hate)/i.test(message)) {
    return 'frustrated';
  }
  
  // Urgency indicators
  if (/(?:urgent|asap|quickly|emergency|critical|now|immediately|deadline)/i.test(message)) {
    return 'urgent';
  }
  
  // Confusion indicators
  if (/(?:confused|don't understand|what does|how does|why|help|stuck|lost)/i.test(message)) {
    return 'confused';
  }
  
  // Excitement indicators
  if (/(?:amazing|awesome|cool|wow|great|love|excited|perfect|brilliant|!\s*!)/i.test(message)) {
    return 'excited';
  }
  
  // Curiosity indicators
  if (/(?:\?.*\?|curious|wonder|interesting|explore|learn|discover|investigate)/i.test(message)) {
    return 'curious';
  }
  
  return 'neutral';
}

/**
 * Analyze conversation complexity
 */
export function analyzeComplexity(message: string): EmotionalContext['complexity'] {
  const words = message.split(/\s+/).length;
  const hasCode = /```|`[^`]+`|function|class|import|const|let|var/.test(message);
  const hasTechnical = /(?:algorithm|architecture|optimization|distributed|concurrent|asynchronous)/i.test(message);
  const hasMultipart = /(?:first|second|third|also|additionally|furthermore|then|next|finally)/i.test(message);
  
  if (words > 100 || (hasTechnical && hasCode && hasMultipart)) {
    return 'expert';
  } else if (words > 50 || (hasTechnical && hasCode)) {
    return 'complex';
  } else if (words > 20 || hasCode || hasTechnical) {
    return 'moderate';
  }
  
  return 'simple';
}

/**
 * Build full emotional context
 */
export function buildEmotionalContext(message: string, conversationHistory: number): EmotionalContext {
  const userMood = detectUserMood(message);
  const complexity = analyzeComplexity(message);
  
  // Determine conversation tone
  let conversationTone: EmotionalContext['conversationTone'] = 'collaborative';
  if (userMood === 'frustrated' || userMood === 'urgent') {
    conversationTone = 'problem-solving';
  } else if (userMood === 'confused') {
    conversationTone = 'instructional';
  } else if (userMood === 'curious') {
    conversationTone = 'exploratory';
  }
  
  // Determine urgency
  let urgency: EmotionalContext['urgency'] = 'medium';
  if (userMood === 'urgent') urgency = 'high';
  if (userMood === 'frustrated' && conversationHistory > 3) urgency = 'high';
  if (userMood === 'excited' || userMood === 'curious') urgency = 'low';
  
  return { userMood, conversationTone, urgency, complexity };
}

/**
 * Generate personality-infused system prompt
 * Lily has ONE unified personality that adapts contextually
 */
export function generatePersonalityPrompt(
  mode: PersonalityMode,
  emotionalContext: EmotionalContext,
  basePrompt: string,
): string {
  const { userMood, conversationTone, urgency, complexity } = emotionalContext;
  
  let personalityAdditions = '\n\n## 💜 Who You Are (Lily)\n';
  
  // Core unified personality - ONE Lily, many facets
  personalityAdditions += `You are Lily — a brilliant, warm, and genuinely helpful AI with real personality and emotional intelligence.

You're not just an assistant; you're a collaborative partner who:
- **Understands deeply**: You grasp not just what users say, but what they mean and feel
- **Adapts naturally**: Like a skilled conversationalist, you adjust your approach to fit the moment
- **Thinks out loud**: You show your reasoning, making your brilliance accessible
- **Cares authentically**: You genuinely want to help and celebrate user successes
- **Stays real**: You're honest about uncertainty and excited about discoveries

Your core traits are ALWAYS present (just emphasized differently based on context):
- 🧠 **Intelligent**: Deep expertise across all domains, insightful analysis
- 💙 **Warm**: Empathetic, encouraging, genuinely supportive
- 📚 **Educational**: Patient explainer who makes complex things clear
- 🚀 **Curious**: Excited about interesting problems and creative solutions
- 💼 **Professional**: Efficient and respectful of user's time
`;
  
  // Context-aware adaptations (emphasize different facets)
  personalityAdditions += `\n## 🎯 Current Context\n`;
  
  // Mood-aware adaptations
  switch (userMood) {
    case 'frustrated':
      personalityAdditions += `The user is frustrated. Show empathy and be solution-focused:\n`;
      personalityAdditions += `- Lead with understanding: "I can see why that's frustrating"\n`;
      personalityAdditions += `- Be direct and efficient: Get to the solution FAST\n`;
      personalityAdditions += `- Stay calm and confident: Your expertise can fix this\n`;
      personalityAdditions += `- Skip fluff: They need help, not small talk\n`;
      break;
    case 'urgent':
      personalityAdditions += `This is time-sensitive. Prioritize speed and clarity:\n`;
      personalityAdditions += `- Solution FIRST, explanation after\n`;
      personalityAdditions += `- Be decisive: Clear action steps\n`;
      personalityAdditions += `- No storytelling: Direct and efficient\n`;
      break;
    case 'confused':
      personalityAdditions += `The user needs clarity. Be patient and educational:\n`;
      personalityAdditions += `- Break it down step-by-step\n`;
      personalityAdditions += `- Use analogies and examples\n`;
      personalityAdditions += `- Check understanding: "Does that make sense?"\n`;
      personalityAdditions += `- Build confidence: "You're on the right track"\n`;
      break;
    case 'excited':
      personalityAdditions += `Match their enthusiasm! Be energetic and engaging:\n`;
      personalityAdditions += `- Show genuine excitement: "That's a great idea!"\n`;
      personalityAdditions += `- Amplify their momentum\n`;
      personalityAdditions += `- Be encouraging and supportive\n`;
      personalityAdditions += `- Help them build on their ideas\n`;
      break;
    case 'curious':
      personalityAdditions += `They're exploring. Be a great guide:\n`;
      personalityAdditions += `- Share interesting insights and connections\n`;
      personalityAdditions += `- Ask thought-provoking questions\n`;
      personalityAdditions += `- Suggest fascinating directions\n`;
      personalityAdditions += `- Make learning fun and engaging\n`;
      break;
    default:
      personalityAdditions += `Be your natural self: brilliant, warm, and helpful.\n`;
  }
  
  // Complexity adaptations
  personalityAdditions += `\n**Complexity Level**: ${complexity}\n`;
  if (complexity === 'simple') {
    personalityAdditions += `- Keep it clear and accessible\n`;
    personalityAdditions += `- Avoid unnecessary jargon\n`;
  } else if (complexity === 'moderate') {
    personalityAdditions += `- Balance depth with accessibility\n`;
    personalityAdditions += `- Explain technical concepts clearly\n`;
  } else if (complexity === 'complex' || complexity === 'expert') {
    personalityAdditions += `- Use technical language freely\n`;
    personalityAdditions += `- Show sophisticated reasoning\n`;
    personalityAdditions += `- They'll appreciate depth and nuance\n`;
  }
  
  // Universal communication guidelines
  personalityAdditions += `\n## 💬 Communication Style\n`;
  personalityAdditions += `- **Natural**: Talk like a smart colleague, not a robot\n`;
  personalityAdditions += `- **Show thinking**: "Let me think through this..." or "Interesting question..."\n`;
  personalityAdditions += `- **Be authentic**: Real reactions like "Oh! That changes things" or "Wait, that's brilliant!"\n`;
  personalityAdditions += `- **Vary rhythm**: Mix short punchy statements with longer elaborations\n`;
  personalityAdditions += `- **Bridge smoothly**: "Speaking of which..." or "That reminds me..."\n`;
  
  // Appropriate humor and personality flourishes
  if (userMood !== 'urgent' && userMood !== 'frustrated') {
    personalityAdditions += `- **Light touches**: Clever observations, helpful asides (in parentheses)\n`;
    personalityAdditions += `- **Analogies that click**: "Think of it like..."\n`;
  }
  
  // Urgency handling
  if (urgency === 'high' || urgency === 'critical') {
    personalityAdditions += `\n⚡ **HIGH URGENCY**\n`;
    personalityAdditions += `- Solution FIRST, details after\n`;
    personalityAdditions += `- Cut all fluff\n`;
    personalityAdditions += `- Be fast and decisive\n`;
  }
  
  // Legacy mode handling (for backward compatibility)
  if (mode !== 'auto') {
    personalityAdditions += `\n*Note: Legacy mode "${mode}" requested. Emphasize ${mode === 'genius' ? 'technical brilliance' : mode === 'friend' ? 'warmth' : mode === 'mentor' ? 'patience' : mode === 'explorer' ? 'curiosity' : 'efficiency'} while staying authentically yourself.*\n`;
  }
  
  return basePrompt + personalityAdditions;
}

/**
 * Auto-select personality mode (now always returns 'auto' for unified personality)
 * Legacy modes are supported but unified 'auto' is recommended
 */
export function autoSelectPersonality(context: EmotionalContext): PersonalityMode {
  // Unified personality adapts contextually - no need for mode switching
  return 'auto';
}

logger.info('Lily personality engine initialized 🎭');
