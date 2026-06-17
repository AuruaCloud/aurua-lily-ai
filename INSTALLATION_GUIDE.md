# 🚀 Lily V2 - Installation & Integration Guide

**Quick Reference:** How to deploy Lily's 101 tools to production

---

## ✅ Prerequisites

- Node.js 22+ (for modern ES modules)
- PostgreSQL 14+ with pgvector extension
- Redis 7+
- NATS JetStream
- Docker (optional, for containerized deployment)

---

## 📦 Step 1: Install Dependencies

### Core Dependencies (Already in package.json)
```bash
cd aurua-lily
npm install
```

### New Dependencies (Phase 2)
```bash
# Browser automation
npm install puppeteer

# Error tracking (optional, for Sentry integration)
npm install @sentry/node

# AWS SDK (if not already installed, for CloudWatch)
npm install aws-sdk

# Ensure @types/node is present for TypeScript
npm install --save-dev @types/node
```

**Total Installation Time:** ~3-5 minutes (Puppeteer downloads Chromium)

---

## 🗄️ Step 2: Database Setup

### Create Required Tables

```sql
-- User profiles table (for personalization)
CREATE TABLE IF NOT EXISTS user_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  profile_data JSONB NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(tenant_id, user_id)
);

CREATE INDEX idx_user_profiles_lookup ON user_profiles(tenant_id, user_id);

-- Autonomous tasks table (for background execution)
CREATE TABLE IF NOT EXISTS autonomous_tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  conversation_id TEXT NOT NULL,
  task_data JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_autonomous_tasks_status ON autonomous_tasks(tenant_id, status);
CREATE INDEX idx_autonomous_tasks_conversation ON autonomous_tasks(conversation_id);

-- Verify tables exist
\dt
```

**Note:** Long-term memory table already exists from Phase 1.

---

## 🔑 Step 3: Environment Variables

### Create/Update `.env` File

```bash
# ═══════════════════════════════════════════════════════════════
# CORE CONFIGURATION (existing)
# ═══════════════════════════════════════════════════════════════
PORT=3000
NODE_ENV=production

DATABASE_URL=postgresql://user:pass@localhost:5432/lily
REDIS_URL=redis://localhost:6379
NATS_URL=nats://localhost:4222

# ═══════════════════════════════════════════════════════════════
# LLM API KEYS (existing)
# ═══════════════════════════════════════════════════════════════
OPENAI_API_KEY=sk-...
ANTHROPIC_API_KEY=sk-ant-...
AWS_ACCESS_KEY_ID=AKIA...
AWS_SECRET_ACCESS_KEY=...
AWS_REGION=us-east-1

# ═══════════════════════════════════════════════════════════════
# INTEGRATIONS (existing)
# ═══════════════════════════════════════════════════════════════
GITHUB_TOKEN=ghp_...
SLACK_BOT_TOKEN=xoxb-...
DISCORD_BOT_TOKEN=...
TWILIO_ACCOUNT_SID=AC...
TWILIO_AUTH_TOKEN=...
STRIPE_API_KEY=sk_test_...

# ═══════════════════════════════════════════════════════════════
# PHASE 2: SECURITY & TESTING
# ═══════════════════════════════════════════════════════════════
SNYK_TOKEN=your_snyk_token                    # Get from: https://snyk.io

# ═══════════════════════════════════════════════════════════════
# PHASE 2: DOCUMENTATION
# ═══════════════════════════════════════════════════════════════
NOTION_API_KEY=secret_...                     # Create at: https://notion.so/my-integrations
CONFLUENCE_URL=https://your-domain.atlassian.net
CONFLUENCE_EMAIL=your-email@domain.com
CONFLUENCE_API_TOKEN=your_api_token           # Create at: https://id.atlassian.com/manage-profile/security/api-tokens

# ═══════════════════════════════════════════════════════════════
# PHASE 2: CI/CD (from Phase 1)
# ═══════════════════════════════════════════════════════════════
GITLAB_TOKEN=glpat-...                        # GitLab personal access token
JENKINS_URL=https://jenkins.yourdomain.com
JENKINS_USER=your_user
JENKINS_TOKEN=your_jenkins_token
CIRCLECI_TOKEN=...                            # CircleCI API token

# ═══════════════════════════════════════════════════════════════
# PHASE 2: MONITORING (from Phase 1)
# ═══════════════════════════════════════════════════════════════
DATADOG_API_KEY=...                           # Datadog API key
DATADOG_APP_KEY=...                           # Datadog application key
SENTRY_DSN=https://...@sentry.io/...         # Sentry project DSN
PAGERDUTY_API_KEY=...                         # PagerDuty REST API key
PAGERDUTY_FROM_EMAIL=alerts@yourdomain.com   # Email for PagerDuty incidents
GRAFANA_URL=https://grafana.yourdomain.com
GRAFANA_API_TOKEN=...                         # Grafana API key

# ═══════════════════════════════════════════════════════════════
# OPTIONAL: BROWSER AUTOMATION
# ═══════════════════════════════════════════════════════════════
# PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium  # Custom Chromium path (optional)
```

**Note:** Many integrations are optional. Lily will gracefully handle missing credentials by returning helpful error messages.

---

## 🔌 Step 4: Integration - Activate Agent V2

### Update Chat Route

Edit `src/routes/chat.ts`:

```typescript
// BEFORE (old agent):
import { run as runAgent } from '../services/agent.js';

// AFTER (new agent with 101 tools):
import { runV2 as runAgent } from '../services/agent-v2.js';
```

That's it! All tools are automatically loaded from `src/services/tools/index.ts`.

---

## 🧪 Step 5: Verification & Testing

### 5.1 Check Compilation
```bash
npm run build

# Should complete without TypeScript errors
```

### 5.2 Start Development Server
```bash
npm run dev

# Should see:
# [INFO] Lily HTTP API listening on :3000
# [INFO] NATS consumer connected
```

### 5.3 Basic Health Check
```bash
curl http://localhost:3000/health

# Should return:
# {"status":"ok","timestamp":"2024-12-..."}
```

### 5.4 Test Simple Query
```bash
curl -X POST http://localhost:3000/api/chat \
  -H "Content-Type: application/json" \
  -d '{
    "tenantId": "test-tenant",
    "userId": "test-user",
    "conversationId": "test-conv-1",
    "message": "What tools do you have?"
  }'

# Lily should list all 101 tools
```

### 5.5 Test Tool Execution

```bash
# Test Git status tool
curl -X POST http://localhost:3000/api/chat \
  -H "Content-Type: application/json" \
  -d '{
    "tenantId": "test-tenant",
    "userId": "test-user",
    "conversationId": "test-conv-2",
    "message": "What is the git status of this project?"
  }'

# Test file operations
curl -X POST http://localhost:3000/api/chat \
  -H "Content-Type: application/json" \
  -d '{
    "tenantId": "test-tenant",
    "userId": "test-user",
    "conversationId": "test-conv-3",
    "message": "List all TypeScript files in src/services/tools"
  }'
```

---

## 📊 Step 6: Monitor Performance

### Check Logs
```bash
# Real-time logs
npm run dev

# Look for:
# [INFO] Tool executed: git_status (142ms)
# [INFO] Intent classified: simple (fast-path)
# [INFO] Model selected: gpt-4o-mini (cost: $0.0003)
```

### Metrics to Watch

1. **Tool Execution Times**
   - File operations: <50ms
   - Git operations: 50-200ms
   - LLM tools (image gen, etc.): 2-5s
   - API calls: 200-500ms

2. **Memory Usage**
   - Vector search: <50ms (with HNSW index)
   - Redis cache: <10ms
   - Total memory: ~200-500MB baseline

3. **Cost Per Query**
   - Simple queries (GPT-4o-mini): $0.0001-0.0005
   - Complex queries (GPT-4o): $0.01-0.05
   - Multi-agent queries (Claude 3.5): $0.05-0.15

---

## 🚀 Step 7: Production Deployment

### Option A: Docker Deployment

```dockerfile
# Use existing Dockerfile in repo
docker build -t lily-v2:latest .
docker run -p 3000:3000 --env-file .env lily-v2:latest
```

### Option B: Kubernetes Deployment

```yaml
# k8s/deployment.yaml (create if needed)
apiVersion: apps/v1
kind: Deployment
metadata:
  name: lily-v2
spec:
  replicas: 3
  selector:
    matchLabels:
      app: lily-v2
  template:
    metadata:
      labels:
        app: lily-v2
    spec:
      containers:
      - name: lily
        image: lily-v2:latest
        ports:
        - containerPort: 3000
        env:
        - name: DATABASE_URL
          valueFrom:
            secretKeyRef:
              name: lily-secrets
              key: database-url
        # ... more env vars from secrets
```

### Option C: Traditional Server

```bash
# On production server
git clone <your-repo>
cd aurua-lily
npm ci --production
npm run build
NODE_ENV=production npm start

# Use PM2 for process management
npm install -g pm2
pm2 start dist/index.js --name lily-v2
pm2 save
pm2 startup
```

---

## 🔧 Step 8: Monitoring & Maintenance

### Set Up Cron Jobs

```bash
# Add to crontab for memory consolidation
crontab -e

# Run memory consolidation nightly at 2 AM
0 2 * * * curl -X POST http://localhost:3000/api/admin/consolidate-memory
```

### Health Checks

```bash
# Add to your monitoring system (Datadog, New Relic, etc.)
*/5 * * * * curl -f http://localhost:3000/health || alert
```

### Log Rotation

```bash
# PM2 handles this automatically
pm2 install pm2-logrotate
pm2 set pm2-logrotate:max_size 10M
pm2 set pm2-logrotate:retain 7
```

---

## 📈 Step 9: Scaling Considerations

### Horizontal Scaling
- ✅ Stateless API design (all state in PostgreSQL/Redis)
- ✅ Load balancer friendly (no sticky sessions needed)
- ✅ NATS for distributed task processing

### Vertical Scaling
- **CPU:** 2-4 cores for light usage, 8-16 for production
- **Memory:** 4GB minimum, 8-16GB recommended
- **Database:** PostgreSQL with 2-4 CPU, 8GB RAM, SSD storage

### Auto-Scaling Triggers
- CPU > 70% for 5 minutes → scale up
- Queue depth > 100 messages → add worker
- Response time > 2s average → scale up

---

## 🎯 Success Checklist

- [ ] All dependencies installed (`npm install`)
- [ ] Database tables created (user_profiles, autonomous_tasks)
- [ ] Environment variables configured (.env file)
- [ ] Agent V2 activated in routes/chat.ts
- [ ] Compilation successful (`npm run build`)
- [ ] Dev server running (`npm run dev`)
- [ ] Health check passes (curl /health)
- [ ] Basic chat query works
- [ ] Tool execution verified (git_status, file_list_dir)
- [ ] Logs show correct tool counts (101 tools)
- [ ] Production deployment configured

---

## 🆘 Troubleshooting

### Issue: "Cannot find module 'puppeteer'"
**Solution:** `npm install puppeteer`

### Issue: "GITHUB_TOKEN not configured"
**Solution:** Tools gracefully handle missing credentials. Add token only if needed.

### Issue: TypeScript compilation errors
**Solution:** Ensure `@types/node` is installed: `npm install --save-dev @types/node`

### Issue: Memory consolidation not running
**Solution:** Set up cron job or use `node-cron` in code:
```typescript
import cron from 'node-cron';
import { runConsolidation } from './services/memory/consolidator.js';

cron.schedule('0 2 * * *', async () => {
  await runConsolidation();
});
```

### Issue: High LLM costs
**Solution:** Intent router is active by default. Check logs for model selection. Most queries should use `gpt-4o-mini`.

### Issue: Slow vector search
**Solution:** Ensure HNSW index exists:
```sql
CREATE INDEX IF NOT EXISTS idx_memories_embedding_hnsw 
ON long_term_memory 
USING hnsw (embedding vector_cosine_ops);
```

---

## 📚 Additional Resources

- **Full Tool List:** See [PHASE_2_COMPLETE.md](./PHASE_2_COMPLETE.md)
- **Testing Guide:** See [TESTING_GUIDE.md](./TESTING_GUIDE.md)
- **Architecture:** See [LILY_V2_ROADMAP.md](./LILY_V2_ROADMAP.md)
- **Phase 1 Summary:** See [PHASE_1_COMPLETE.md](./PHASE_1_COMPLETE.md)

---

## 🎉 You're Ready!

Lily V2 with 101 tools is now ready for production deployment. Start with basic queries and gradually enable integrations as needed. The system is designed to gracefully handle missing credentials and scale with your needs.

**Next Steps:**
1. Deploy to staging environment
2. Run integration tests
3. Enable monitoring dashboards
4. Gradual rollout to production users
5. Iterate based on feedback

**Questions?** Review the documentation or check error logs for detailed diagnostics.

---

**Status:** Installation guide complete ✅  
**Estimated Setup Time:** 30-60 minutes  
**Support:** All tools include error handling & helpful messages
