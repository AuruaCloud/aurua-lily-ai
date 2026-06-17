#!/usr/bin/env node
/**
 * Interactive chat with Lily
 * Usage: node chat.js
 */

import readline from 'readline';
import fetch from 'node-fetch';
import crypto from 'crypto';

const API_URL = 'http://localhost:3020/api/v1/chat/message';
const CONVERSATION_ID = crypto.randomUUID();

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
  prompt: '\n💬 You: '
});

console.log('╔════════════════════════════════════════════════════════════╗');
console.log('║                  💜 Welcome to Lily! 💜                    ║');
console.log('║                                                            ║');
console.log('║  Your intelligent AI assistant with personality & heart   ║');
console.log('║  Type your questions and press Enter                      ║');
console.log('║  Type "exit" or "quit" to end the conversation            ║');
console.log('╚════════════════════════════════════════════════════════════╝\n');

rl.prompt();

rl.on('line', async (line) => {
  const message = line.trim();
  
  if (!message) {
    rl.prompt();
    return;
  }
  
  if (message.toLowerCase() === 'exit' || message.toLowerCase() === 'quit') {
    console.log('\n👋 Lily: Thanks for chatting! See you next time! 💜\n');
    process.exit(0);
  }
  
  try {
    console.log('\n🤔 Lily is thinking...\n');
    
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'X-Tenant-ID': 'lily_development',
      },
      body: JSON.stringify({
        conversationId: CONVERSATION_ID,
        message,
        provider: 'openai',
        model: 'gpt-4o',
        enableTools: true,
        enableMetaLearning: true,
        adaptPersonality: true,
      }),
    });
    
    if (!response.ok) {
      console.error('❌ Error:', response.statusText);
      rl.prompt();
      return;
    }
    
    const data = await response.json();
    
    // Show personality context if available
    if (data.personality?.emotionalContext) {
      const ctx = data.personality.emotionalContext;
      const emoji = {
        frustrated: '😤',
        excited: '🎉',
        curious: '🤔',
        urgent: '⚡',
        confused: '😕',
        neutral: '💭',
      }[ctx.userMood] || '💭';
      
      console.log(`${emoji} [Lily detected: ${ctx.userMood}, ${ctx.complexity} complexity]`);
    }
    
    // Main response
    console.log('\n🌟 Lily:\n');
    console.log(data.content);
    
    // Show proactive suggestions
    if (data.proactiveSuggestions && data.proactiveSuggestions.length > 0) {
      console.log('\n💡 Proactive suggestions:');
      data.proactiveSuggestions.forEach((suggestion, i) => {
        console.log(`   ${i + 1}. ${suggestion}`);
      });
    }
    
    // Show confidence
    if (data.confidence !== undefined) {
      const confidenceBar = '█'.repeat(Math.floor(data.confidence * 10)) + '░'.repeat(10 - Math.floor(data.confidence * 10));
      console.log(`\n📊 Confidence: [${confidenceBar}] ${(data.confidence * 100).toFixed(0)}%`);
    }
    
    // Show learning insights (occasionally)
    if (data.learningInsights && data.learningInsights.length > 0) {
      console.log(`\n🧠 What I learned about you:`);
      data.learningInsights.slice(0, 2).forEach(insight => {
        console.log(`   • ${insight.pattern} (${(insight.confidence * 100).toFixed(0)}% confident)`);
      });
    }
    
  } catch (error) {
    console.error('❌ Error:', error.message);
    console.log('\n💡 Make sure Lily is running: npm start\n');
  }
  
  rl.prompt();
});

rl.on('close', () => {
  console.log('\n👋 Goodbye!\n');
  process.exit(0);
});
