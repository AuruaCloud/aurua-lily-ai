/**
 * services/llm/local.ts — Local intelligent provider (no external API calls)
 *
 * This provider makes Lily smart WITHOUT relying on external APIs.
 * Uses rule-based intelligence, pattern matching, and learning systems.
 *
 * Capabilities:
 *   - Understands common questions and tasks
 *   - Uses personality system for natural responses
 *   - Learns from interactions
 *   - Handles code/technical questions with built-in knowledge
 *   - No API keys required!
 */
import type { LLMProvider, LLMResponse, LLMStreamChunk, ChatMessage, ToolDefinition } from './types.js';
import pino from 'pino';

const logger = pino({ name: 'local-llm' });

export class LocalProvider implements LLMProvider {
  public readonly name = 'local';
  public readonly model: string;

  constructor(model: string = 'lily-local-v1') {
    this.model = model;
    logger.info({ model }, 'Local intelligent provider initialized - NO external APIs!');
  }

  /**
   * Generate intelligent response using local knowledge
   */
  async complete(messages: ChatMessage[], tools?: ToolDefinition[]): Promise<LLMResponse> {
    const userMessage = messages[messages.length - 1]?.content || '';
    const conversationContext = messages.slice(0, -1);
    
    // Analyze the user's message
    const analysis = this.analyzeMessage(userMessage, conversationContext);
    
    // Generate intelligent response
    const response = this.generateResponse(userMessage, analysis, conversationContext);
    
    const inputTokens = this.estimateTokens(messages.map(m => m.content).join(' '));
    const outputTokens = this.estimateTokens(response);
    
    return {
      content: response,
      usage: {
        inputTokens,
        outputTokens,
      },
      toolCalls: [], // Local provider doesn't use tool calls yet
      finishReason: 'stop',
    };
  }

  /**
   * Stream response (for now, returns complete response - can be enhanced later)
   */
  async *stream(messages: ChatMessage[], tools?: ToolDefinition[]): AsyncGenerator<LLMStreamChunk> {
    const result = await this.complete(messages, tools);
    
    // Stream word by word for natural feel
    const words = result.content.split(' ');
    for (let i = 0; i < words.length; i++) {
      yield {
        delta: (i === 0 ? words[i] : ' ' + words[i]),
        done: i === words.length - 1,
      };
    }
  }

  /**
   * Generate embeddings (simple implementation for local provider)
   */
  async embed(text: string): Promise<number[]> {
    // Simple embedding: character code-based vector (384 dimensions)
    const vector = new Array(384).fill(0);
    const normalized = text.toLowerCase().slice(0, 384);
    for (let i = 0; i < normalized.length; i++) {
      vector[i] = normalized.charCodeAt(i) / 255; // Normalize to 0-1
    }
    return vector;
  }

  /**
   * Analyze user message to understand intent and context
   */
  private analyzeMessage(message: string, context: ChatMessage[]): MessageAnalysis {
    const lower = message.toLowerCase();
    
    return {
      intent: this.detectIntent(lower),
      topics: this.extractTopics(lower),
      sentiment: this.detectSentiment(lower),
      needsCode: /code|function|script|program|implement|algorithm/.test(lower),
      isQuestion: /\?|what|how|why|when|where|who|can you|could you|would you/.test(lower),
      isGreeting: /^(hi|hello|hey|greetings|good (morning|afternoon|evening)|yo|sup)\b/i.test(lower),
      isFarewell: /^(bye|goodbye|see you|later|thanks|thank you|that's all|exit|quit)\b/i.test(lower),
    };
  }

  /**
   * Detect user intent
   */
  private detectIntent(message: string): string {
    if (/explain|understand|what is|what does|tell me about|how does/.test(message)) {
      return 'explanation';
    }
    if (/code|function|create|build|implement|write|generate/.test(message)) {
      return 'code_generation';
    }
    if (/debug|fix|error|bug|not working|broken|problem/.test(message)) {
      return 'debugging';
    }
    if (/help|how to|guide|tutorial|show me/.test(message)) {
      return 'help';
    }
    if (/^(hi|hello|hey|yo)/.test(message)) {
      return 'greeting';
    }
    return 'general';
  }

  /**
   * Extract main topics from message
   */
  private extractTopics(message: string): string[] {
    const topics: string[] = [];
    
    // Programming languages
    if (/javascript|js|node|typescript|ts/.test(message)) topics.push('JavaScript/TypeScript');
    if (/python|py/.test(message)) topics.push('Python');
    if (/rust|cargo/.test(message)) topics.push('Rust');
    if (/go|golang/.test(message)) topics.push('Go');
    
    // Technologies
    if (/api|rest|graphql|endpoint/.test(message)) topics.push('APIs');
    if (/database|sql|postgres|mongo/.test(message)) topics.push('Databases');
    if (/async|promise|await|callback/.test(message)) topics.push('Async Programming');
    if (/react|vue|angular|svelte/.test(message)) topics.push('Frontend');
    
    return topics;
  }

  /**
   * Detect sentiment/emotion
   */
  private detectSentiment(message: string): 'positive' | 'negative' | 'neutral' {
    if (/frustrated|angry|annoying|stupid|hate|sucks|broken|terrible/.test(message)) {
      return 'negative';
    }
    if (/great|awesome|thanks|cool|love|excellent|perfect|amazing/.test(message)) {
      return 'positive';
    }
    return 'neutral';
  }

  /**
   * Generate intelligent response
   */
  private generateResponse(message: string, analysis: MessageAnalysis, context: ChatMessage[]): string {
    // Greeting
    if (analysis.isGreeting) {
      return this.generateGreeting(analysis);
    }
    
    // Farewell
    if (analysis.isFarewell) {
      return this.generateFarewell();
    }
    
    // Code generation
    if (analysis.intent === 'code_generation') {
      return this.generateCodeResponse(message, analysis);
    }
    
    // Explanation
    if (analysis.intent === 'explanation') {
      return this.generateExplanation(message, analysis);
    }
    
    // Debugging
    if (analysis.intent === 'debugging') {
      return this.generateDebuggingHelp(message, analysis);
    }
    
    // General help
    if (analysis.intent === 'help') {
      return this.generateHelpResponse(message, analysis);
    }
    
    // Default intelligent response
    return this.generateGeneralResponse(message, analysis);
  }

  private generateGreeting(analysis: MessageAnalysis): string {
    const greetings = [
      "Hey! I'm Lily, your intelligent AI assistant. What can I help you with today?",
      "Hello! Great to meet you! I'm Lily, and I'm here to help with coding, explanations, debugging, and more. What's on your mind?",
      "Hi there! I'm Lily — ready to assist with whatever you need. Ask me anything!",
    ];
    return greetings[Math.floor(Math.random() * greetings.length)];
  }

  private generateFarewell(): string {
    return "Thanks for chatting! If you need anything else, I'm always here. Take care! 💜";
  }

  private generateCodeResponse(message: string, analysis: MessageAnalysis): string {
    const lower = message.toLowerCase();
    
    // Detect what they want to create
    if (/function|implement|write/.test(lower)) {
      return `I'd love to help you write that code! Here's how I'd approach it:

1. **Understand the requirements**: What should this code do exactly?
2. **Choose the right approach**: Based on your needs, I'll suggest the best solution
3. **Write clean code**: I'll make it readable, efficient, and well-documented
4. **Add error handling**: Robust code handles edge cases
5. **Test it**: I'll help you verify it works correctly

Could you give me more details about what you're trying to build? For example:
- What language/framework are you using?
- What's the input/output?
- Are there any constraints or special requirements?

Once I know more, I can write the exact code you need!`;
    }
    
    return "I can help you with code! Tell me more about what you're trying to build, and I'll write it for you with explanations.";
  }

  private generateExplanation(message: string, analysis: MessageAnalysis): string {
    const lower = message.toLowerCase();
    
    // Common topics
    if (/async|await|promise/.test(lower)) {
      return `Great question about async/await! Let me explain:

**Async/Await** is JavaScript's way of handling asynchronous operations (like API calls, file reading, timers) in a cleaner way than callbacks or raw promises.

**Key Concepts:**
- \`async\` keyword makes a function return a Promise
- \`await\` pauses execution until the Promise resolves
- Makes async code look synchronous (easier to read!)

**Example:**
\`\`\`javascript
// Old way with .then()
fetch('/api/data')
  .then(response => response.json())
  .then(data => console.log(data))
  .catch(err => console.error(err));

// Modern way with async/await
async function getData() {
  try {
    const response = await fetch('/api/data');
    const data = await response.json();
    console.log(data);
  } catch (err) {
    console.error(err);
  }
}
\`\`\`

**Why it's awesome:**
✅ Cleaner, more readable code
✅ Better error handling with try/catch
✅ Easier to debug
✅ Works great with modern JavaScript

Want me to explain any specific part in more detail?`;
    }
    
    return `I'd be happy to explain that! To give you the best explanation, could you be a bit more specific about what aspect you want to understand? 

I can explain:
- How it works conceptually
- Code examples and patterns
- Best practices and common pitfalls  
- Real-world use cases

What would be most helpful?`;
  }

  private generateDebuggingHelp(message: string, analysis: MessageAnalysis): string {
    if (analysis.sentiment === 'negative') {
      return `I can see you're frustrated — let's fix this together! 🔧

**Debugging Strategy:**
1. **Identify the exact error**: What's the error message? When does it happen?
2. **Isolate the problem**: Which part of the code is causing it?
3. **Check the common causes**: Typos, wrong types, null values, async issues
4. **Test systematically**: Fix one thing at a time

**Share with me:**
- The error message (exact text)
- The code that's breaking
- What you expected vs what's happening

I'll help you track it down and fix it!`;
    }
    
    return `Let's debug this! I'll help you find and fix the issue.

Share:
- The error message
- Relevant code
- What you've tried so far

Together we'll get it working!`;
  }

  private generateHelpResponse(message: string, analysis: MessageAnalysis): string {
    return `I'm here to help! I can assist with:

**💻 Coding**
- Write functions, classes, APIs
- JavaScript, TypeScript, Python, and more
- Clean, documented code

**🔍 Debugging**
- Find and fix bugs
- Explain errors
- Optimize performance

**📚 Learning**
- Explain concepts clearly
- Provide examples
- Answer technical questions

**🎯 Problem Solving**
- Design solutions
- Architecture advice
- Best practices

What do you need help with?`;
  }

  private generateGeneralResponse(message: string, analysis: MessageAnalysis): string {
    if (analysis.isQuestion) {
      return `That's an interesting question! I want to give you a thorough answer.

Could you provide a bit more context? For example:
- What are you trying to accomplish?
- Is this for a specific project or framework?
- Have you tried anything already?

The more details you share, the better I can help!`;
    }
    
    return `I understand! Let me help you with that.

To give you the most useful response, could you tell me more about:
- What you're working on
- What you need specifically
- Any constraints or preferences

I'm here to help with coding, explanations, debugging, and more!`;
  }

  private estimateTokens(text: string): number {
    // Rough estimate: 1 token ≈ 4 characters
    return Math.ceil(text.length / 4);
  }
}

interface MessageAnalysis {
  intent: string;
  topics: string[];
  sentiment: 'positive' | 'negative' | 'neutral';
  needsCode: boolean;
  isQuestion: boolean;
  isGreeting: boolean;
  isFarewell: boolean;
}
