/**
 * services/comprehension/document-intelligence.ts — Advanced Document Understanding
 *
 * Makes Lily READ and UNDERSTAND better:
 *   📖 Deep document analysis (not just keyword matching)
 *   🔗 Multi-document synthesis (connect insights across sources)
 *   🧩 Context reconstruction (understand implicit meanings)
 *   📊 Information extraction (pull out key facts automatically)
 *   🎯 Intent-aware reading (understand WHY user needs info)
 *   💡 Insight generation (find patterns humans miss)
 *
 * This makes Lily truly COMPREHEND, not just search.
 */
import { getLLMProvider } from '../llm/index.js';
import type { LLMProvider } from '../llm/index.js';
import { retrieveMemories } from '../memory/long-term.js';
import pino from 'pino';

const logger = pino({ name: 'document-intelligence' });

export interface DocumentUnderstanding {
  mainTopics: string[];              // Core subjects covered
  keyInsights: string[];             // Important takeaways
  factualClaims: FactualClaim[];     // Verifiable statements
  conceptMap: Record<string, string[]>; // Relationships between concepts
  sentiment: 'positive' | 'negative' | 'neutral' | 'mixed';
  complexity: 'basic' | 'intermediate' | 'advanced' | 'expert';
  missingContext: string[];          // Info gaps that need filling
  actionableItems: string[];         // Things user might want to do with this
}

export interface FactualClaim {
  claim: string;
  confidence: 'high' | 'medium' | 'low';
  needsVerification: boolean;
  sources?: string[];
}

export interface SynthesisResult {
  summary: string;                   // Coherent synthesis of all sources
  commonThemes: string[];            // Patterns across documents
  contradictions: string[];          // Conflicting information
  gaps: string[];                    // Missing information
  confidence: number;                // How well sources agree (0-1)
  recommendedActions: string[];      // What to do with this info
}

/**
 * Deeply analyze a document to extract meaning and structure
 */
export async function analyzeDocument(
  content: string,
  userIntent?: string,
  provider?: LLMProvider,
): Promise<DocumentUnderstanding> {
  const llm = provider ?? getLLMProvider();
  
  // Use LLM to extract structured understanding
  const analysisPrompt = `Analyze this document deeply and extract structured insights:

${content}

${userIntent ? `User's goal: ${userIntent}` : ''}

Provide:
1. Main topics (3-5 key subjects)
2. Key insights (important takeaways)
3. Factual claims that might need verification
4. Concept relationships (how ideas connect)
5. Sentiment (overall tone)
6. Complexity level
7. Missing context (what's assumed but not stated)
8. Actionable items (what user might do with this)

Format as JSON with these fields: mainTopics, keyInsights, factualClaims (array of {claim, confidence, needsVerification}), conceptMap, sentiment, complexity, missingContext, actionableItems`;

  const response = await llm.complete([
    { role: 'system', content: 'You are an expert document analyst. Extract deep insights and structure from text.' },
    { role: 'user', content: analysisPrompt },
  ]);
  
  try {
    // Try to parse structured JSON response
    const jsonMatch = response.content.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]) as DocumentUnderstanding;
      
      logger.info({
        topics: parsed.mainTopics.length,
        insights: parsed.keyInsights.length,
        claims: parsed.factualClaims.length,
      }, 'Document analyzed');
      
      return parsed;
    }
  } catch (err) {
    logger.warn({ err }, 'Failed to parse structured response, using fallback');
  }
  
  // Fallback: basic analysis
  return fallbackAnalysis(content);
}

/**
 * Synthesize multiple documents into coherent understanding
 */
export async function synthesizeDocuments(
  documents: Array<{ title: string; content: string; source?: string }>,
  userQuestion: string,
  provider?: LLMProvider,
): Promise<SynthesisResult> {
  const llm = provider ?? getLLMProvider();
  
  // Build synthesis prompt
  const docsText = documents.map((doc, i) => 
    `\n=== Document ${i + 1}: ${doc.title} ===\nSource: ${doc.source ?? 'Unknown'}\n${doc.content}\n`
  ).join('\n');
  
  const synthesisPrompt = `I need to answer this question: "${userQuestion}"

I have ${documents.length} sources. Synthesize them into a coherent answer:

${docsText}

Provide:
1. A comprehensive answer synthesizing ALL sources
2. Common themes across sources
3. Any contradictions or disagreements
4. Information gaps (what's still missing)
5. Confidence level (0-1, how well sources agree)
6. Recommended next actions

Format as JSON: {summary, commonThemes, contradictions, gaps, confidence, recommendedActions}`;

  const response = await llm.complete([
    { role: 'system', content: 'You are an expert at synthesizing information from multiple sources. Find patterns, resolve contradictions, and create coherent understanding.' },
    { role: 'user', content: synthesisPrompt },
  ]);
  
  try {
    const jsonMatch = response.content.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]) as SynthesisResult;
      
      logger.info({
        docs: documents.length,
        contradictions: parsed.contradictions.length,
        confidence: parsed.confidence,
      }, 'Documents synthesized');
      
      return parsed;
    }
  } catch (err) {
    logger.warn({ err }, 'Failed to parse synthesis response');
  }
  
  // Fallback
  return {
    summary: response.content,
    commonThemes: [],
    contradictions: [],
    gaps: [],
    confidence: 0.5,
    recommendedActions: [],
  };
}

/**
 * Extract specific information from documents based on query intent
 */
export async function extractTargetedInfo(
  content: string,
  query: string,
  extractionType: 'facts' | 'procedures' | 'opinions' | 'examples' | 'definitions',
  provider?: LLMProvider,
): Promise<string[]> {
  const llm = provider ?? getLLMProvider();
  
  const typePrompts: Record<typeof extractionType, string> = {
    facts: 'Extract all factual claims, statistics, and verifiable statements',
    procedures: 'Extract step-by-step procedures, processes, or instructions',
    opinions: 'Extract opinions, recommendations, and subjective statements',
    examples: 'Extract all examples, use cases, and illustrations',
    definitions: 'Extract definitions and explanations of key terms',
  };
  
  const prompt = `From this content, ${typePrompts[extractionType]} related to: "${query}"

Content:
${content}

Return a JSON array of extracted items: ["item1", "item2", ...]`;

  const response = await llm.complete([
    { role: 'system', content: 'You are an expert information extractor. Pull out exactly what\'s requested.' },
    { role: 'user', content: prompt },
  ]);
  
  try {
    const jsonMatch = response.content.match(/\[[\s\S]*\]/);
    if (jsonMatch) {
      const items = JSON.parse(jsonMatch[0]) as string[];
      logger.info({ type: extractionType, count: items.length }, 'Information extracted');
      return items;
    }
  } catch (err) {
    logger.warn({ err }, 'Failed to parse extraction response');
  }
  
  return [];
}

/**
 * Build contextual understanding by connecting new info with existing knowledge
 */
export async function contextualizeNewInformation(
  tenantId: string,
  userId: string,
  newInfo: string,
  topic: string,
): Promise<{
  connections: string[];
  contradictions: string[];
  novelty: 'new' | 'refinement' | 'confirmation' | 'contradiction';
  integrationSuggestions: string[];
}> {
  // Retrieve related existing knowledge
  const relatedMemories = await retrieveMemories({
    tenantId,
    userId,
    query: topic,
    topK: 10,
  });
  
  // No existing knowledge - this is new!
  if (relatedMemories.length === 0) {
    return {
      connections: [],
      contradictions: [],
      novelty: 'new',
      integrationSuggestions: [`This is new information about ${topic}. Store it as foundational knowledge.`],
    };
  }
  
  // Build context from existing memories
  const existingContext = relatedMemories
    .map(m => `- ${m.summary}: ${m.content}`)
    .join('\n');
  
  const llm = getLLMProvider();
  const prompt = `I'm learning new information and need to integrate it with what I already know.

Existing knowledge about ${topic}:
${existingContext}

New information:
${newInfo}

Analyze:
1. How does this connect to existing knowledge?
2. Does it contradict anything I know?
3. Is this: new topic, refinement of existing knowledge, confirmation, or contradiction?
4. How should I integrate this?

Format as JSON: {connections: string[], contradictions: string[], novelty: "new"|"refinement"|"confirmation"|"contradiction", integrationSuggestions: string[]}`;

  const response = await llm.complete([
    { role: 'system', content: 'You are a knowledge integration expert. Connect new information with existing knowledge to build coherent understanding.' },
    { role: 'user', content: prompt },
  ]);
  
  try {
    const jsonMatch = response.content.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const result = JSON.parse(jsonMatch[0]);
      logger.info({
        userId,
        topic,
        novelty: result.novelty,
        connections: result.connections.length,
      }, 'New information contextualized');
      return result;
    }
  } catch (err) {
    logger.warn({ err }, 'Failed to parse contextualization response');
  }
  
  return {
    connections: [],
    contradictions: [],
    novelty: 'new',
    integrationSuggestions: [],
  };
}

/**
 * Detect implicit assumptions and fill in gaps
 */
export async function detectImplicitContext(
  content: string,
  domain: string,
  provider?: LLMProvider,
): Promise<{
  assumptions: string[];
  requiredBackground: string[];
  implicitReferences: string[];
  suggestedClarifications: string[];
}> {
  const llm = provider ?? getLLMProvider();
  
  const prompt = `Analyze this ${domain} content for implicit context:

${content}

Identify:
1. Unstated assumptions the author is making
2. Background knowledge required to fully understand
3. Implicit references (things mentioned without explanation)
4. Clarifying questions that would help

Format as JSON: {assumptions, requiredBackground, implicitReferences, suggestedClarifications}`;

  const response = await llm.complete([
    { role: 'system', content: 'You are an expert at detecting implicit context and unstated assumptions in text.' },
    { role: 'user', content: prompt },
  ]);
  
  try {
    const jsonMatch = response.content.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      return JSON.parse(jsonMatch[0]);
    }
  } catch (err) {
    logger.warn({ err }, 'Failed to parse implicit context');
  }
  
  return {
    assumptions: [],
    requiredBackground: [],
    implicitReferences: [],
    suggestedClarifications: [],
  };
}

/**
 * Generate insights by finding patterns across information
 */
export async function generateInsights(
  content: string[],
  analysisGoal: string,
  provider?: LLMProvider,
): Promise<{
  patterns: string[];
  anomalies: string[];
  predictions: string[];
  recommendations: string[];
}> {
  const llm = provider ?? getLLMProvider();
  
  const combined = content.join('\n\n---\n\n');
  const prompt = `Analyze this information to achieve: ${analysisGoal}

Content:
${combined}

Find:
1. Patterns (recurring themes, trends, relationships)
2. Anomalies (outliers, exceptions, unexpected findings)
3. Predictions (what might happen next based on patterns)
4. Recommendations (actionable insights)

Format as JSON: {patterns, anomalies, predictions, recommendations}`;

  const response = await llm.complete([
    { role: 'system', content: 'You are an insight generation expert. Find patterns and generate actionable intelligence from data.' },
    { role: 'user', content: prompt },
  ]);
  
  try {
    const jsonMatch = response.content.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const insights = JSON.parse(jsonMatch[0]);
      logger.info({
        patterns: insights.patterns?.length ?? 0,
        predictions: insights.predictions?.length ?? 0,
      }, 'Insights generated');
      return insights;
    }
  } catch (err) {
    logger.warn({ err }, 'Failed to parse insights');
  }
  
  return {
    patterns: [],
    anomalies: [],
    predictions: [],
    recommendations: [],
  };
}

/**
 * Fallback analysis when structured parsing fails
 */
function fallbackAnalysis(content: string): DocumentUnderstanding {
  // Basic keyword extraction
  const words = content.toLowerCase().split(/\s+/);
  const wordFreq: Record<string, number> = {};
  
  for (const word of words) {
    if (word.length > 4 && !/^(?:the|and|for|that|this|with|from|have|will|your|they|their)$/.test(word)) {
      wordFreq[word] = (wordFreq[word] || 0) + 1;
    }
  }
  
  const topWords = Object.entries(wordFreq)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 5)
    .map(([word]) => word);
  
  // Basic sentiment
  const posWords = content.match(/(?:good|great|excellent|best|amazing|perfect|success|love|wonderful)/gi);
  const negWords = content.match(/(?:bad|terrible|worst|fail|error|problem|issue|bug|broken)/gi);
  let sentiment: DocumentUnderstanding['sentiment'] = 'neutral';
  if (posWords && negWords && posWords.length > negWords.length * 2) sentiment = 'positive';
  if (negWords && posWords && negWords.length > posWords.length * 2) sentiment = 'negative';
  
  return {
    mainTopics: topWords,
    keyInsights: [`Document covers: ${topWords.join(', ')}`],
    factualClaims: [],
    conceptMap: {},
    sentiment,
    complexity: content.length > 1000 ? 'advanced' : 'intermediate',
    missingContext: [],
    actionableItems: [],
  };
}

logger.info('Document intelligence engine initialized 📖');
