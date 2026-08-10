CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TYPE org_role AS ENUM ('owner', 'editor', 'viewer');
CREATE TYPE step_type AS ENUM ('llm_call', 'http_request', 'db_write', 'notify', 'conditional_branch', 'approval_gate');
CREATE TYPE trigger_type AS ENUM ('manual', 'webhook', 'scheduled', 'database_event');
CREATE TYPE run_status AS ENUM ('running', 'paused', 'completed', 'failed', 'canceled');
CREATE TYPE step_run_status AS ENUM ('pending', 'running', 'completed', 'failed', 'skipped', 'awaiting_approval');

CREATE TABLE organizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    quota_used BIGINT NOT NULL DEFAULT 0,
    quota_limit BIGINT NOT NULL,
    quota_period_start TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT quota_used_check CHECK (quota_used >= 0),
    CONSTRAINT quota_limit_check CHECK (quota_limit >= 0)
);

CREATE TABLE org_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    role org_role NOT NULL,
    joined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (organization_id, user_id)
);

CREATE TABLE workflows (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (organization_id, name)
);

CREATE TABLE workflow_steps (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workflow_id UUID NOT NULL REFERENCES workflows(id) ON DELETE CASCADE,
    step_index INTEGER NOT NULL,
    type step_type NOT NULL,
    config JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (workflow_id, step_index),
    CONSTRAINT step_index_check CHECK (step_index >= 0)
);

CREATE TABLE workflow_triggers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workflow_id UUID NOT NULL REFERENCES workflows(id) ON DELETE CASCADE,
    type trigger_type NOT NULL,
    config JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE workflow_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workflow_id UUID NOT NULL REFERENCES workflows(id) ON DELETE CASCADE,
    trigger_type trigger_type NOT NULL,
    started_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    status run_status NOT NULL DEFAULT 'running',
    started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    finished_at TIMESTAMPTZ,
    paused_at TIMESTAMPTZ,
    error TEXT
);

CREATE TABLE step_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    run_id UUID NOT NULL REFERENCES workflow_runs(id) ON DELETE CASCADE,
    step_id UUID NOT NULL REFERENCES workflow_steps(id) ON DELETE RESTRICT,
    attempt_count INTEGER NOT NULL DEFAULT 1,
    status step_run_status NOT NULL,
    input JSONB,
    output JSONB,
    error TEXT,
    approved_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    approved_at TIMESTAMPTZ,
    started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    finished_at TIMESTAMPTZ,
    UNIQUE (run_id, step_id),
    CONSTRAINT attempt_count_check CHECK (attempt_count >= 1)
);

CREATE TABLE workflow_data (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    run_id UUID NOT NULL REFERENCES workflow_runs(id) ON DELETE CASCADE,
    key TEXT NOT NULL,
    value JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (run_id, key)
);

-- Indexes
CREATE INDEX idx_org_members_org_role ON org_members (organization_id, role);
CREATE INDEX idx_workflow_steps_type ON workflow_steps (workflow_id, type);
CREATE INDEX idx_workflow_triggers_type ON workflow_triggers (workflow_id, type);
CREATE INDEX idx_workflow_runs_status ON workflow_runs (workflow_id, status);
CREATE INDEX idx_workflow_runs_started_at ON workflow_runs (workflow_id, started_at DESC);
CREATE INDEX idx_step_runs_status ON step_runs (run_id, status);
CREATE INDEX idx_step_runs_attempt ON step_runs (run_id, step_id, attempt_count);
CREATE INDEX idx_workflow_data_key ON workflow_data (run_id, key);
