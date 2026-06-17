/// <reference types="node" />

declare namespace NodeJS {
  interface ProcessEnv {
    ENVIRONMENT?: 'development' | 'staging' | 'production';
    HTTP_PORT?: string;
    DATABASE_URL?: string;
    REDIS_URL?: string;
    NATS_URL?: string;
    OPENAI_API_KEY?: string;
    ANTHROPIC_API_KEY?: string;
    BEDROCK_REGION?: string;
    LILY_DEFAULT_PROVIDER?: 'openai' | 'anthropic' | 'bedrock';
    LILY_DEFAULT_MODEL?: string;
    LILY_MAX_TOOL_ROUNDS?: string;
    LILY_MEMORY_TTL_SECS?: string;
    LILY_MEMORY_CONTEXT_TOKENS?: string;
    LILY_API_KEY?: string;
    AURUA_REQUIRE_SIGNED_PLATFORM_HEADERS?: string;
    AURUA_PLATFORM_HEADER_SIGNING_SECRET?: string;
  }
}
