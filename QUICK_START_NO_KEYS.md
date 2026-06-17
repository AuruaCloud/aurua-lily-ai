# 🚀 Quick Start: Run Lily Without API Keys

Choose your preferred option:

---

## Option 1: AWS Bedrock (EASIEST - Already Works!) ⭐

**Best for:** Most users, already implemented, 30-50% cheaper than direct APIs

```bash
# 1. Set up AWS credentials (if not already configured)
export AWS_ACCESS_KEY_ID=AKIA...
export AWS_SECRET_ACCESS_KEY=...
export AWS_REGION=us-east-1

# 2. Update .env
cat >> .env << EOF
LILY_DEFAULT_PROVIDER=bedrock

# Use Claude 3.5 Sonnet (best balance)
LILY_DEFAULT_MODEL=anthropic.claude-3-5-sonnet-20241022-v2:0

# OR use Llama 4 405B (85% as good, 95% cheaper!)
# LILY_DEFAULT_MODEL=meta.llama4-405b-instruct-v1:0

# OR use Llama 4 70B (fast, cheap, still good)
# LILY_DEFAULT_MODEL=meta.llama4-70b-instruct-v1:0
EOF

# 3. Start Lily
npm start
```

**Cost:**
- Claude 3.5 Sonnet: $2.40/$12 per 1M tokens (20% cheaper than Anthropic)
- Llama 4 405B: $0.60/$1.20 per 1M tokens (95% cheaper than GPT-4o!)
- Llama 4 70B: $0.20/$0.40 per 1M tokens (98% cheaper than GPT-4o!)

**Performance:**
- Claude 3.5: Same as Anthropic direct
- Llama 4 405B: 85-90% of GPT-4o
- Llama 4 70B: 80-85% of GPT-4o

---

## Option 2: Local with Ollama (BEST FOR PRIVACY)

**Best for:** Privacy, development, low-volume production

### Step 1: Install Ollama

```bash
# Linux/Mac
curl -fsSL https://ollama.com/install.sh | sh

# Windows
# Download from https://ollama.com/download/windows
```

### Step 2: Download a Model

```bash
# Llama 4 8B (fast, works on consumer GPUs)
ollama pull llama4:8b

# Llama 4 70B (better quality, needs 80GB VRAM)
ollama pull llama4:70b

# Llama 4 405B (best quality, needs 400GB VRAM - 8x A100)
ollama pull llama4:405b

# DeepSeek V3 (excellent reasoning, needs 40GB VRAM)
ollama pull deepseek-v3

# Qwen 2.5 72B (best coding, needs 80GB VRAM)
ollama pull qwen2.5:72b
```

### Step 3: Configure Lily

```bash
# Update .env
cat >> .env << EOF
# Point to local Ollama (OpenAI-compatible API)
OPENAI_API_KEY=dummy  # Ollama doesn't need real key
OPENAI_BASE_URL=http://localhost:11434/v1

# Choose your model
LILY_DEFAULT_MODEL=llama4:70b
EOF

# Start Lily
npm start
```

**Cost:** Hardware only ($0 after initial purchase)

**Hardware Requirements:**
- Llama 4 8B: 16GB VRAM (RTX 4090, A100)
- Llama 4 70B: 80GB VRAM (2x A100 80GB)
- Llama 4 405B: 400GB VRAM (8x A100 80GB or 5x H100 80GB)
- DeepSeek V3: 40GB VRAM (1x A100)
- Qwen 2.5 72B: 80GB VRAM (2x A100)

---

## Option 3: vLLM (BEST FOR HIGH PERFORMANCE)

**Best for:** Production, high throughput, self-hosting

### Step 1: Install vLLM

```bash
# Install vLLM (requires CUDA)
pip install vllm

# Or use Docker
docker pull vllm/vllm-openai:latest
```

### Step 2: Start vLLM Server

```bash
# Llama 4 70B with 2x A100 (tensor parallelism)
vllm serve meta-llama/Llama-4-70b-Instruct \
  --tensor-parallel-size 2 \
  --port 8000

# Llama 4 405B with 8x A100
vllm serve meta-llama/Llama-4-405b-Instruct \
  --tensor-parallel-size 8 \
  --port 8000

# DeepSeek V3 with 2x A100
vllm serve deepseek-ai/DeepSeek-V3 \
  --tensor-parallel-size 2 \
  --port 8000
```

### Step 3: Configure Lily

```bash
# Update .env
cat >> .env << EOF
OPENAI_API_KEY=dummy
OPENAI_BASE_URL=http://localhost:8000/v1
LILY_DEFAULT_MODEL=meta-llama/Llama-4-70b-Instruct
EOF

# Start Lily
npm start
```

**Performance:** 2-5x faster than Ollama, production-ready

---

## Option 4: Together.ai (BEST FOR NO INFRASTRUCTURE)

**Best for:** No infrastructure, 90% cheaper than OpenAI

### Step 1: Get API Key

1. Sign up at https://together.ai
2. Get API key from dashboard

### Step 2: Configure Lily

```bash
# Update .env
cat >> .env << EOF
OPENAI_API_KEY=your_together_api_key
OPENAI_BASE_URL=https://api.together.xyz/v1

# Llama 4 405B (85% as good as GPT-4o, 85% cheaper)
LILY_DEFAULT_MODEL=meta-llama/Llama-4-405b-Instruct

# OR Llama 4 70B (faster, cheaper)
# LILY_DEFAULT_MODEL=meta-llama/Llama-4-70b-Instruct

# OR DeepSeek V3 (best reasoning)
# LILY_DEFAULT_MODEL=deepseek-ai/DeepSeek-V3

# OR Qwen 2.5 72B (best coding)
# LILY_DEFAULT_MODEL=Qwen/Qwen2.5-72B-Instruct
EOF

# Start Lily
npm start
```

**Cost:**
- Llama 4 405B: $0.80/$0.80 per 1M tokens
- Llama 4 70B: $0.20/$0.20 per 1M tokens
- DeepSeek V3: $0.30/$0.30 per 1M tokens
- Qwen 2.5 72B: $0.20/$0.20 per 1M tokens

---

## Option 5: Groq (BEST FOR SPEED)

**Best for:** Ultra-fast inference (10x faster than OpenAI)

### Step 1: Get API Key

1. Sign up at https://groq.com
2. Get API key from dashboard

### Step 2: Configure Lily

```bash
# Update .env
cat >> .env << EOF
OPENAI_API_KEY=your_groq_api_key
OPENAI_BASE_URL=https://api.groq.com/openai/v1
LILY_DEFAULT_MODEL=llama-4-70b
EOF

# Start Lily
npm start
```

**Speed:** 10x faster than OpenAI (specialized hardware)

---

## 📊 Comparison

| Option | Setup Time | Cost | Performance | Best For |
|--------|------------|------|-------------|----------|
| **AWS Bedrock** | 5 min | $0.20-2.40/1M | 85-95% | Most users ⭐ |
| **Ollama** | 10 min | $0 (hardware) | 85-90% | Privacy, dev |
| **vLLM** | 30 min | $0 (hardware) | 85-90% | High performance |
| **Together.ai** | 5 min | $0.20-0.80/1M | 85-90% | No infrastructure |
| **Groq** | 5 min | Free tier | 85-90% | Ultra-fast |

---

## ✅ Recommended Setup

### For Most Users:
```bash
# Use AWS Bedrock with Llama 4 405B
LILY_DEFAULT_PROVIDER=bedrock
LILY_DEFAULT_MODEL=meta.llama4-405b-instruct-v1:0
```
**Cost:** $0.60/$1.20 per 1M (95% cheaper than OpenAI)
**Performance:** 85-90% of GPT-4o
**Setup:** Already works, just add AWS credentials!

### For Privacy:
```bash
# Use Ollama locally
ollama pull llama4:70b
OPENAI_BASE_URL=http://localhost:11434/v1
LILY_DEFAULT_MODEL=llama4:70b
```
**Cost:** $0 (after hardware)
**Performance:** 85% of GPT-4o
**Privacy:** 100% local

### For High Volume:
```bash
# Self-host with vLLM
vllm serve meta-llama/Llama-4-70b-Instruct --tensor-parallel-size 2
OPENAI_BASE_URL=http://localhost:8000/v1
```
**Cost:** $7,200/month (rent 2x A100) or $0 (own hardware)
**Performance:** Production-grade, 2-5x faster than Ollama

---

## 🎯 Quick Test

After setup, test Lily:

```bash
# Start server
npm start

# Test in another terminal
curl -X POST http://localhost:3020/api/v1/chat/message \
  -H "Content-Type: application/json" \
  -d '{
    "conversationId": "test-123",
    "message": "What is 2+2? Also search the web for recent AI news.",
    "enableTools": true
  }'
```

Should return intelligent response using your chosen model!

---

## 🚀 You're Ready!

Lily is now running **without OpenAI or Anthropic API keys**!

Read [NO_API_KEYS_NEEDED.md](NO_API_KEYS_NEEDED.md) for detailed information.
