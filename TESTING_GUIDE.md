# 🧪 Lily v2 Testing Guide

Quick guide to test Lily's new capabilities.

---

## 🚀 Getting Started

### 1. Install Dependencies
```bash
cd aurua-lily
npm install
```

### 2. Set Environment Variables
```bash
# .env file
OPENAI_API_KEY=sk-...
ANTHROPIC_API_KEY=sk-ant-...
DATABASE_URL=postgresql://user:pass@localhost:5432/aurua
REDIS_URL=redis://localhost:6379
GITHUB_TOKEN=ghp_...
BRAVE_SEARCH_API_KEY=BSA...  # Optional
```

### 3. Database Setup
```bash
npm run db:generate
npm run db:migrate

# Then run this SQL:
psql $DATABASE_URL << EOF
CREATE TABLE user_profiles (
  tenant_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  profile_data JSONB NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, user_id)
);

CREATE INDEX idx_user_profiles_updated ON user_profiles(updated_at);
CREATE INDEX idx_lily_memories_importance ON lily_memories(importance);
CREATE INDEX idx_lily_memories_accessed ON lily_memories(accessed_at);
EOF
```

---

## 🧪 Test Cases

### Test 1: Intent Routing
**Purpose:** Verify smart model selection

```typescript
// Test simple query (should use GPT-4o-mini)
const intent1 = await classifyIntent("What's the capital of France?");
console.log(intent1.recommendedModel); // Should be 'gpt-4o-mini'

// Test complex query (should use GPT-4o or Claude)
const intent2 = await classifyIntent("Write a full-stack TypeScript app with React, Node.js, and PostgreSQL");
console.log(intent2.recommendedModel); // Should be 'gpt-4o' or 'claude-3-5-sonnet'
```

### Test 2: Git Operations
**Purpose:** Verify Lily can interact with Git

```bash
# Create a test repo
mkdir /tmp/test-repo && cd /tmp/test-repo
git init
echo "# Test" > README.md
```

Then ask Lily:
- "Show me the git status"
- "Commit these changes with message 'Initial commit'"
- "Create a new branch called 'feature/test'"
- "Show me the git log"

**Expected:** Lily uses `git_status`, `git_commit`, `git_branch`, `git_log` tools

### Test 3: File Operations
**Purpose:** Test file reading/writing

Ask Lily:
- "Read the package.json file"
- "Create a new file called test.txt with content 'Hello World'"
- "Search for all TypeScript files in the src directory"
- "List all files in the current directory"

**Expected:** Lily uses `file_read`, `file_write`, `file_search`, `file_list_dir`

### Test 4: Database Queries
**Purpose:** Test SQL execution

Ask Lily:
- "List all tables in the database"
- "Show me the schema for the lily_messages table"
- "Query the last 10 messages from lily_messages"
- "Explain the query plan for SELECT * FROM lily_memories WHERE importance > 5"

**Expected:** Lily uses `sql_tables_list`, `sql_schema`, `sql_query`, `sql_explain`

### Test 5: GitHub API
**Purpose:** Test GitHub integration

Ask Lily:
- "Search GitHub for TypeScript projects with over 10k stars"
- "Create a GitHub issue in AuruaLily/aurua-lily with title 'Test Issue'"
- "Get details about issue #1 in AuruaLily/aurua-lily"

**Expected:** Lily uses `github_search_repos`, `github_create_issue`, `github_get_issue`

### Test 6: Image Generation
**Purpose:** Test DALL-E integration

Ask Lily:
- "Generate an image of a futuristic AI assistant named Lily"
- "Analyze this image: https://example.com/image.jpg"

**Expected:** Lily uses `image_generate`, `image_analyze`

### Test 7: Parallel Tool Execution
**Purpose:** Verify tools run in parallel

Ask Lily a query that needs multiple independent tools:
- "Check git status, list all TypeScript files, and search GitHub for React libraries"

**Expected:** All three tools (`git_status`, `file_search`, `github_search_repos`) execute simultaneously

Monitor logs for timing - should be ~1-2 seconds total, not 3-6 seconds

### Test 8: Self-Reflection
**Purpose:** Test confidence scoring

Ask Lily a question with ambiguous answer:
- "What's the best programming language?"

**Expected:** Response includes confidence note like "I'm 70% confident..." or alternative viewpoints

### Test 9: Planning Mode
**Purpose:** Test multi-step task decomposition

Ask Lily a complex task:
- "Build a REST API with user authentication"

**Expected:** Lily creates a plan with steps before executing:
1. Set up project structure
2. Install dependencies
3. Create database schema
4. Implement auth endpoints
5. Add middleware
...

### Test 10: User Preference Learning
**Purpose:** Test personalization

```typescript
// Simulate multiple interactions
await recordToolUsage('tenant-1', 'user-1', 'git_commit');
await recordToolUsage('tenant-1', 'user-1', 'git_commit');
await recordToolUsage('tenant-1', 'user-1', 'file_read');

const profile = await getUserProfile('tenant-1', 'user-1');
console.log(profile.preferences.favoriteTools);
// Should show ['git_commit', 'file_read']
```

### Test 11: Memory Consolidation
**Purpose:** Test background memory processing

```typescript
// Run consolidation manually
await runConsolidation();

// Check logs for:
// - Temporal decay applied
// - Low-value memories deleted
// - Conversation summaries created
```

---

## 📊 Performance Benchmarks

Run these to measure improvements:

### Before v2 (Sequential Tools)
```typescript
const start = Date.now();
// Execute 3 tools sequentially
await tool1.execute(...);
await tool2.execute(...);
await tool3.execute(...);
console.log(`Sequential: ${Date.now() - start}ms`);
```

### After v2 (Parallel Tools)
```typescript
const start = Date.now();
// Execute 3 tools in parallel
await Promise.all([
  tool1.execute(...),
  tool2.execute(...),
  tool3.execute(...),
]);
console.log(`Parallel: ${Date.now() - start}ms`);
```

**Expected:** 2-3x speedup

---

## 🐛 Debugging

### Enable Debug Logs
```bash
export LOG_LEVEL=debug
npm run dev
```

### Check Tool Execution
```typescript
import { getTool } from './services/tools/index.js';

const tool = getTool('git_status');
if (tool) {
  const result = await tool.execute({ cwd: '/path/to/repo' }, context);
  console.log(result);
}
```

### Test Intent Classification
```typescript
import { classifyIntent } from './services/intent-router.js';

const queries = [
  "Hi",
  "What's 2+2?",
  "Build a machine learning model",
  "Prove the Riemann Hypothesis",
];

for (const q of queries) {
  const intent = await classifyIntent(q);
  console.log(`"${q}" -> ${intent.complexity} (${intent.recommendedModel})`);
}
```

---

## ✅ Success Criteria

Lily v2 is working correctly if:
- ✅ Intent router classifies queries accurately (95%+ correct)
- ✅ All 28 tools execute without errors
- ✅ Parallel execution is 2-3x faster than sequential
- ✅ Self-reflection adds confidence scores
- ✅ Planning mode creates step-by-step plans for complex tasks
- ✅ User profiles store and retrieve preferences
- ✅ Memory consolidation runs without errors
- ✅ Cost per query drops 60-80% (simple queries use cheap models)

---

## 🎯 Next Steps After Testing

1. **Stress test** - 100 concurrent requests
2. **Load test** - Sustained 1000 req/min
3. **Cost monitoring** - Track token usage per model
4. **User testing** - Get real feedback
5. **Add more tools** - Expand to 50, then 100

---

## 🆘 Common Issues

### Issue: "Unknown tool: git_status"
**Fix:** Make sure you imported and registered the tool in `services/tools/index.ts`

### Issue: "GITHUB_TOKEN not set"
**Fix:** Add `GITHUB_TOKEN=ghp_...` to `.env`

### Issue: "Table user_profiles does not exist"
**Fix:** Run the SQL migration (see Database Setup above)

### Issue: Intent classification is slow
**Fix:** Use fast heuristics for obvious cases (already implemented)

### Issue: Parallel execution isn't faster
**Fix:** Check tool dependency graph - may be falsely sequential

---

## 📈 Monitoring

Track these metrics:
- **Requests per model** (verify intent routing works)
- **Average tool execution time** (should decrease with parallelization)
- **Confidence scores** (average should be 0.8+)
- **Cost per 1000 requests** (should be $1-5, not $50+)
- **User satisfaction** (from feedback scores)

---

## 🎉 Success!

If all tests pass, Lily v2 is **production-ready** for Phase 1. 🚀

Time to add more tools and build the multi-agent swarm! 💪
