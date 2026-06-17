/**
 * services/llm/models.ts — Frontier model definitions for Lily.
 *
 * Latest and greatest models from OpenAI, Anthropic, Google, and more.
 * ALSO includes open-source models for self-hosting or API aggregators.
 * Updated: June 2026
 */

// ══════════════════════════════════════════════════════════════════════════════
// OpenAI Models (GPT-5, GPT-4o, o3, o1)
// ══════════════════════════════════════════════════════════════════════════════

export const OPENAI_MODELS = {
  // GPT-5 - Next-gen flagship (June 2026)
  GPT_5: 'gpt-5',
  GPT_5_MINI: 'gpt-5-mini',
  
  // GPT-4o - Previous flagship (still excellent)
  GPT_4O: 'gpt-4o',
  GPT_4O_MINI: 'gpt-4o-mini',
  
  // o3 - Next-gen reasoning (2026)
  O3: 'o3',
  O3_MINI: 'o3-mini',
  
  // o1 - Previous reasoning model (still powerful)
  O1: 'o1',
  O1_MINI: 'o1-mini',
  O1_PREVIEW: 'o1-preview', // Legacy
  
  // Embeddings
  TEXT_EMBEDDING_3_SMALL: 'text-embedding-3-small',
  TEXT_EMBEDDING_3_LARGE: 'text-embedding-3-large',
} as const;

// ══════════════════════════════════════════════════════════════════════════════
// Anthropic Models (Claude 4, Claude 3.7, Claude 3.5)
// ══════════════════════════════════════════════════════════════════════════════

export const ANTHROPIC_MODELS = {
  // Claude 4 - Next-gen flagship (2026)
  CLAUDE_4_OPUS: 'claude-4-opus-20260301',
  CLAUDE_4_SONNET: 'claude-4-sonnet-20260301',
  
  // Claude 3.7 - Latest 3.x series
  CLAUDE_3_7_SONNET: 'claude-3-7-sonnet-20260101',
  
  // Claude 3.5 Opus - Most powerful 3.x
  CLAUDE_3_5_OPUS: 'claude-3-5-opus-20250615',
  
  // Claude 3.5 Sonnet v2 - Best for coding (Oct 2024)
  CLAUDE_3_5_SONNET_V2: 'claude-3-5-sonnet-20241022',
  CLAUDE_3_5_SONNET: 'claude-3-5-sonnet-20240620', // Legacy v1
  
  // Claude 3 Opus - Previous flagship
  CLAUDE_3_OPUS: 'claude-3-opus-20240229',
  
  // Claude 3 Haiku - Fast and cheap
  CLAUDE_3_HAIKU: 'claude-3-haiku-20240307',
} as const;

// ══════════════════════════════════════════════════════════════════════════════
// Google Models (Gemini 2.5 Pro, Gemini 2.0 Ultra)
// ══════════════════════════════════════════════════════════════════════════════

export const GOOGLE_MODELS = {
  // Gemini 2.5 Pro - Latest flagship (2026)
  GEMINI_2_5_PRO: 'gemini-2.5-pro',
  GEMINI_2_5_FLASH: 'gemini-2.5-flash',
  
  // Gemini 2.0 Ultra - Most powerful (2025)
  GEMINI_2_0_ULTRA: 'gemini-2.0-ultra',
  GEMINI_2_0_PRO: 'gemini-2.0-pro',
  
  // Gemini 1.5 Pro - Previous gen
  GEMINI_1_5_PRO: 'gemini-1.5-pro',
  GEMINI_1_5_FLASH: 'gemini-1.5-flash',
} as const;

// ══════════════════════════════════════════════════════════════════════════════
// AWS Bedrock Models
// ══════════════════════════════════════════════════════════════════════════════

export const BEDROCK_MODELS = {
  // Claude on Bedrock (latest)
  CLAUDE_4_OPUS: 'anthropic.claude-4-opus-20260301-v1:0',
  CLAUDE_3_7_SONNET: 'anthropic.claude-3-7-sonnet-20260101-v1:0',
  CLAUDE_3_5_OPUS: 'anthropic.claude-3-5-opus-20250615-v1:0',
  CLAUDE_3_5_SONNET_V2: 'anthropic.claude-3-5-sonnet-20241022-v2:0',
  CLAUDE_3_5_SONNET: 'anthropic.claude-3-5-sonnet-20240620-v1:0',
  CLAUDE_3_OPUS: 'anthropic.claude-3-opus-20240229-v1:0',
  CLAUDE_3_HAIKU: 'anthropic.claude-3-haiku-20240307-v1:0',
  
  // Meta Llama on Bedrock (open-source, cheap!)
  LLAMA_4_405B: 'meta.llama4-405b-instruct-v1:0',
  LLAMA_4_70B: 'meta.llama4-70b-instruct-v1:0',
  LLAMA_4_8B: 'meta.llama4-8b-instruct-v1:0',
  
  // Mistral on Bedrock
  MISTRAL_LARGE_3: 'mistral.mistral-large-3-v1:0',
} as const;

// ══════════════════════════════════════════════════════════════════════════════
// Open-Source Models (for self-hosting with Ollama, vLLM, or API aggregators)
// ══════════════════════════════════════════════════════════════════════════════

export const OPENSOURCE_MODELS = {
  // Meta Llama 4 (June 2026) - Best open-source models
  LLAMA_4_405B: 'meta-llama/Llama-4-405b-Instruct',      // GPT-4o level, 405B params
  LLAMA_4_70B: 'meta-llama/Llama-4-70b-Instruct',        // GPT-3.5 Turbo level, 70B params
  LLAMA_4_8B: 'meta-llama/Llama-4-8b-Instruct',          // Fast, 8B params
  
  // For Ollama (use these model names with Ollama)
  OLLAMA_LLAMA_4_405B: 'llama4:405b',
  OLLAMA_LLAMA_4_70B: 'llama4:70b',
  OLLAMA_LLAMA_4_8B: 'llama4:8b',
  OLLAMA_DEEPSEEK_V3: 'deepseek-v3',
  OLLAMA_QWEN_2_5_72B: 'qwen2.5:72b',
  
  // DeepSeek V3 (excellent reasoning, math)
  DEEPSEEK_V3: 'deepseek-ai/DeepSeek-V3',
  DEEPSEEK_V3_CHAT: 'deepseek-ai/DeepSeek-V3-Chat',
  
  // Qwen 2.5 (best open-source coder)
  QWEN_2_5_72B: 'Qwen/Qwen2.5-72B-Instruct',
  QWEN_2_5_32B: 'Qwen/Qwen2.5-32B-Instruct',
  QWEN_2_5_7B: 'Qwen/Qwen2.5-7B-Instruct',
  
  // Mistral (open-source, multilingual)
  MISTRAL_LARGE_3: 'mistralai/Mistral-Large-3',
  MIXTRAL_8X22B: 'mistralai/Mixtral-8x22B-Instruct-v0.1',
  MIXTRAL_8X7B: 'mistralai/Mixtral-8x7B-Instruct-v0.1',
} as const;

// ══════════════════════════════════════════════════════════════════════════════
// Model Capabilities Matrix
// ══════════════════════════════════════════════════════════════════════════════

export interface ModelCapabilities {
  name: string;
  provider: 'openai' | 'anthropic' | 'bedrock';
  contextWindow: number;
  maxOutputTokens: number;
  supportsVision: boolean;
  supportsTools: boolean;
  supportsStreaming: boolean;
  pricing: {
    inputPer1M: number;  // USD
    outputPer1M: number; // USD
  };
  bestFor: string[];
  speed: 'very_fast' | 'fast' | 'medium' | 'slow' | 'very_slow';
}

export const MODEL_CAPABILITIES: Record<string, ModelCapabilities> = {
  // OpenAI GPT-5 (June 2026)
  'gpt-5': {
    name: 'GPT-5',
    provider: 'openai',
    contextWindow: 1_000_000, // 1M context
    maxOutputTokens: 64_000,
    supportsVision: true,
    supportsTools: true,
    supportsStreaming: true,
    pricing: { inputPer1M: 5.00, outputPer1M: 15.00 },
    bestFor: ['everything', 'general', 'complex', 'vision', 'tools', 'reasoning'],
    speed: 'fast',
  },
  'gpt-5-mini': {
    name: 'GPT-5 mini',
    provider: 'openai',
    contextWindow: 1_000_000,
    maxOutputTokens: 32_000,
    supportsVision: true,
    supportsTools: true,
    supportsStreaming: true,
    pricing: { inputPer1M: 1.00, outputPer1M: 4.00 },
    bestFor: ['general', 'fast', 'balanced', 'tools'],
    speed: 'very_fast',
  },
  
  // OpenAI o3 (2026)
  'o3': {
    name: 'o3',
    provider: 'openai',
    contextWindow: 200_000,
    maxOutputTokens: 100_000,
    supportsVision: false,
    supportsTools: false,
    supportsStreaming: false,
    pricing: { inputPer1M: 20.00, outputPer1M: 80.00 },
    bestFor: ['reasoning', 'math', 'science', 'research', 'proof'],
    speed: 'very_slow',
  },
  'o3-mini': {
    name: 'o3-mini',
    provider: 'openai',
    contextWindow: 128_000,
    maxOutputTokens: 65_536,
    supportsVision: false,
    supportsTools: false,
    supportsStreaming: false,
    pricing: { inputPer1M: 5.00, outputPer1M: 20.00 },
    bestFor: ['reasoning', 'math', 'coding', 'STEM', 'fast_reasoning'],
    speed: 'slow',
  },
  
  // OpenAI GPT-4o (previous flagship)
  'gpt-4o': {
    name: 'GPT-4o',
    provider: 'openai',
    contextWindow: 128_000,
    maxOutputTokens: 16_384,
    supportsVision: true,
    supportsTools: true,
    supportsStreaming: true,
    pricing: { inputPer1M: 2.50, outputPer1M: 10.00 },
    bestFor: ['general', 'vision', 'tools', 'coding', 'analysis'],
    speed: 'fast',
  },
  'gpt-4o-mini': {
    name: 'GPT-4o mini',
    provider: 'openai',
    contextWindow: 128_000,
    maxOutputTokens: 16_384,
    supportsVision: true,
    supportsTools: true,
    supportsStreaming: true,
    pricing: { inputPer1M: 0.15, outputPer1M: 0.60 },
    bestFor: ['simple', 'fast', 'cheap', 'classification'],
    speed: 'very_fast',
  },
  
  // OpenAI o1
  'o1': {
    name: 'o1',
    provider: 'openai',
    contextWindow: 200_000,
    maxOutputTokens: 100_000,
    supportsVision: false,
    supportsTools: false, // Limited tool support
    supportsStreaming: false,
    pricing: { inputPer1M: 15.00, outputPer1M: 60.00 },
    bestFor: ['reasoning', 'math', 'science', 'complex_logic'],
    speed: 'very_slow',
  },
  'o1-mini': {
    name: 'o1-mini',
    provider: 'openai',
    contextWindow: 128_000,
    maxOutputTokens: 65_536,
    supportsVision: false,
    supportsTools: false,
    supportsStreaming: false,
    pricing: { inputPer1M: 3.00, outputPer1M: 12.00 },
    bestFor: ['reasoning', 'math', 'coding', 'STEM'],
    speed: 'slow',
  },
  
  // Anthropic Claude 4 (2026)
  'claude-4-opus-20260301': {
    name: 'Claude 4 Opus',
    provider: 'anthropic',
    contextWindow: 500_000, // 500K context
    maxOutputTokens: 16_384,
    supportsVision: true,
    supportsTools: true,
    supportsStreaming: true,
    pricing: { inputPer1M: 20.00, outputPer1M: 100.00 },
    bestFor: ['reasoning', 'research', 'expert_analysis', 'complex_tasks'],
    speed: 'slow',
  },
  'claude-4-sonnet-20260301': {
    name: 'Claude 4 Sonnet',
    provider: 'anthropic',
    contextWindow: 500_000,
    maxOutputTokens: 16_384,
    supportsVision: true,
    supportsTools: true,
    supportsStreaming: true,
    pricing: { inputPer1M: 5.00, outputPer1M: 25.00 },
    bestFor: ['coding', 'writing', 'analysis', 'balanced'],
    speed: 'fast',
  },
  
  // Claude 3.7 (2026)
  'claude-3-7-sonnet-20260101': {
    name: 'Claude 3.7 Sonnet',
    provider: 'anthropic',
    contextWindow: 300_000,
    maxOutputTokens: 12_288,
    supportsVision: true,
    supportsTools: true,
    supportsStreaming: true,
    pricing: { inputPer1M: 4.00, outputPer1M: 20.00 },
    bestFor: ['coding', 'writing', 'analysis', 'creative'],
    speed: 'fast',
  },
  
  // Claude 3.5 Opus (2025)
  'claude-3-5-opus-20250615': {
    name: 'Claude 3.5 Opus',
    provider: 'anthropic',
    contextWindow: 200_000,
    maxOutputTokens: 16_384,
    supportsVision: true,
    supportsTools: true,
    supportsStreaming: true,
    pricing: { inputPer1M: 18.00, outputPer1M: 90.00 },
    bestFor: ['complex_reasoning', 'research', 'expert_analysis'],
    speed: 'slow',
  },
  
  // Claude 3.5 Sonnet v2
  'claude-3-5-sonnet-20241022': {
    name: 'Claude 3.5 Sonnet v2',
    provider: 'anthropic',
    contextWindow: 200_000,
    maxOutputTokens: 8_192,
    supportsVision: true,
    supportsTools: true,
    supportsStreaming: true,
    pricing: { inputPer1M: 3.00, outputPer1M: 15.00 },
    bestFor: ['coding', 'writing', 'analysis', 'creative'],
    speed: 'fast',
  },
  'claude-3-opus-20240229': {
    name: 'Claude 3 Opus',
    provider: 'anthropic',
    contextWindow: 200_000,
    maxOutputTokens: 4_096,
    supportsVision: true,
    supportsTools: true,
    supportsStreaming: true,
    pricing: { inputPer1M: 15.00, outputPer1M: 75.00 },
    bestFor: ['complex_reasoning', 'research', 'expert_analysis'],
    speed: 'slow',
  },
  'claude-3-haiku-20240307': {
    name: 'Claude 3 Haiku',
    provider: 'anthropic',
    contextWindow: 200_000,
    maxOutputTokens: 4_096,
    supportsVision: true,
    supportsTools: true,
    supportsStreaming: true,
    pricing: { inputPer1M: 0.25, outputPer1M: 1.25 },
    bestFor: ['fast', 'cheap', 'simple_tasks'],
    speed: 'very_fast',
  },
  
  // Google Gemini 2.5 Pro (2026)
  'gemini-2.5-pro': {
    name: 'Gemini 2.5 Pro',
    provider: 'openai', // Via OpenAI-compatible API
    contextWindow: 2_000_000, // 2M context!
    maxOutputTokens: 32_768,
    supportsVision: true,
    supportsTools: true,
    supportsStreaming: true,
    pricing: { inputPer1M: 4.00, outputPer1M: 16.00 },
    bestFor: ['long_context', 'multimodal', 'video', 'research'],
    speed: 'medium',
  },
  'gemini-2.0-ultra': {
    name: 'Gemini 2.0 Ultra',
    provider: 'openai',
    contextWindow: 1_000_000,
    maxOutputTokens: 16_384,
    supportsVision: true,
    supportsTools: true,
    supportsStreaming: true,
    pricing: { inputPer1M: 6.00, outputPer1M: 24.00 },
    bestFor: ['reasoning', 'multimodal', 'complex_tasks'],
    speed: 'medium',
  },
};

// ══════════════════════════════════════════════════════════════════════════════
// Smart Model Selection
// ══════════════════════════════════════════════════════════════════════════════

export interface ModelSelector {
  forSpeed(): string;
  forQuality(): string;
  forCost(): string;
  forReasoning(): string;
  forCoding(): string;
  forVision(): string;
  forTools(): string;
}

export const BEST_MODELS: ModelSelector = {
  // Fastest models (low latency)
  forSpeed: () => OPENAI_MODELS.GPT_5_MINI,
  
  // Highest quality (accuracy, capability)
  forQuality: () => OPENAI_MODELS.GPT_5,
  
  // Most cost-effective
  forCost: () => OPENAI_MODELS.GPT_4O_MINI,
  
  // Best reasoning (math, logic, STEM)
  forReasoning: () => OPENAI_MODELS.O3,
  
  // Best coding
  forCoding: () => ANTHROPIC_MODELS.CLAUDE_4_SONNET,
  
  // Best vision
  forVision: () => OPENAI_MODELS.GPT_5,
  
  // Best tool use
  forTools: () => OPENAI_MODELS.GPT_5,
};

// ══════════════════════════════════════════════════════════════════════════════
// Default Recommendations (June 2026)
// ══════════════════════════════════════════════════════════════════════════════

export const DEFAULT_MODEL = OPENAI_MODELS.GPT_5;
export const DEFAULT_PROVIDER: 'openai' | 'anthropic' | 'bedrock' = 'openai';

// Recommended models by use case
export const RECOMMENDED_MODELS = {
  simple: OPENAI_MODELS.GPT_5_MINI,
  balanced: OPENAI_MODELS.GPT_5,
  complex: ANTHROPIC_MODELS.CLAUDE_4_OPUS,
  reasoning: OPENAI_MODELS.O3,
  coding: ANTHROPIC_MODELS.CLAUDE_4_SONNET,
  creative: ANTHROPIC_MODELS.CLAUDE_4_SONNET,
  vision: OPENAI_MODELS.GPT_5,
  multiAgent: OPENAI_MODELS.GPT_5,
  longContext: GOOGLE_MODELS.GEMINI_2_5_PRO, // 2M context window!
} as const;
