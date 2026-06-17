-- Migration: Add enhanced intelligence tables
-- Created: 2026-06-16
-- Description: Add tables for performance metrics and user profiles

-- Performance metrics tracking table
CREATE TABLE IF NOT EXISTS lily_performance_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  conversation_id TEXT NOT NULL,
  metrics JSONB NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Index for fast user queries
  INDEX idx_performance_user (tenant_id, user_id, created_at DESC),
  INDEX idx_performance_conversation (conversation_id)
);

-- User profiles table (if not exists)
CREATE TABLE IF NOT EXISTS user_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  profile_data JSONB NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Unique constraint on tenant + user
  UNIQUE(tenant_id, user_id),
  
  -- Index for fast lookups
  INDEX idx_user_profiles_lookup (tenant_id, user_id)
);

-- Conversation insights table (for learning patterns)
CREATE TABLE IF NOT EXISTS lily_conversation_insights (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  conversation_id TEXT NOT NULL,
  insight_type TEXT NOT NULL, -- 'pattern', 'preference', 'workflow', etc.
  insight_data JSONB NOT NULL,
  confidence FLOAT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Indexes for analytics
  INDEX idx_insights_user (tenant_id, user_id, created_at DESC),
  INDEX idx_insights_type (insight_type, confidence DESC)
);

-- Document analysis cache (for better reading comprehension)
CREATE TABLE IF NOT EXISTS lily_document_cache (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  content_hash TEXT NOT NULL UNIQUE,
  analysis JSONB NOT NULL, -- DocumentUnderstanding
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  accessed_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  access_count INTEGER DEFAULT 1,
  
  -- TTL: documents older than 30 days get cleaned up
  INDEX idx_document_cache_ttl (created_at),
  INDEX idx_document_cache_popular (access_count DESC, accessed_at DESC)
);

-- Add comments for documentation
COMMENT ON TABLE lily_performance_metrics IS 'Tracks agent performance metrics for continuous learning';
COMMENT ON TABLE user_profiles IS 'Stores user preferences and learning statistics';
COMMENT ON TABLE lily_conversation_insights IS 'Stores learned patterns and insights from conversations';
COMMENT ON TABLE lily_document_cache IS 'Caches document analysis for faster comprehension';

-- Cleanup job for old cached documents (optional, can be run periodically)
-- DELETE FROM lily_document_cache WHERE created_at < NOW() - INTERVAL '30 days' AND access_count < 3;
