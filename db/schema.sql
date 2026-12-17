-- Razorbill Internal Software & Multi-Tenant Vault Schema (Supabase / PostgreSQL)
-- Enforces logical multi-tenant isolation, session auth, and BYO AWS S3 / Cloudflare R2 storage.

CREATE TABLE IF NOT EXISTS tenants (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  studio_name TEXT NOT NULL,
  custom_domain TEXT NOT NULL,
  storage_provider TEXT NOT NULL DEFAULT 'AWS_S3' CHECK (storage_provider IN ('AWS_S3', 'CLOUDFLARE_R2')),
  storage_auth_mode TEXT NOT NULL DEFAULT 'ACCESS_KEYS' CHECK (storage_auth_mode IN ('ACCESS_KEYS', 'IAM_ROLE_ARN')),
  storage_region TEXT NOT NULL DEFAULT 'us-east-1',
  storage_endpoint TEXT NOT NULL DEFAULT '',
  storage_external_id TEXT NOT NULL DEFAULT '',
  storage_role_arn TEXT NOT NULL DEFAULT '',
  storage_access_key_enc TEXT NOT NULL DEFAULT '',
  storage_secret_key_enc TEXT NOT NULL DEFAULT '',
  storage_connection_status TEXT NOT NULL DEFAULT 'UNCONFIGURED' CHECK (storage_connection_status IN ('UNCONFIGURED', 'CONNECTED', 'ERROR')),
  storage_last_checked_at TIMESTAMPTZ,
  storage_last_error TEXT NOT NULL DEFAULT '',
  s3_bucket_name TEXT NOT NULL DEFAULT '',
  s3_prefix TEXT NOT NULL DEFAULT '',
  cloudfront_domain TEXT NOT NULL DEFAULT '',
  cloudfront_key_pair_id TEXT NOT NULL DEFAULT '',
  brand_theme_ref TEXT NOT NULL DEFAULT 'studio-monolith-v1',
  primary_contact_email TEXT NOT NULL,
  storage_quota_gb INTEGER NOT NULL DEFAULT 2000,
  storage_used_gb NUMERIC(12, 4) NOT NULL DEFAULT 0,
  bandwidth_quota_tb NUMERIC(8, 2) NOT NULL DEFAULT 5.00,
  bandwidth_used_tb NUMERIC(8, 2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('PROVISIONING', 'ACTIVE', 'SUSPENDED', 'PENDING_DELETION')),
  billing_tier TEXT NOT NULL DEFAULT 'CUSTOM_MID_STUDIO',
  billing_cycle TEXT NOT NULL DEFAULT 'ANNUAL' CHECK (billing_cycle IN ('ANNUAL', 'QUARTERLY', 'MILESTONE')),
  monthly_retainer_usd NUMERIC(12, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Idempotent upgrades for existing tenants tables
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS storage_provider TEXT NOT NULL DEFAULT 'AWS_S3';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS storage_auth_mode TEXT NOT NULL DEFAULT 'ACCESS_KEYS';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS storage_region TEXT NOT NULL DEFAULT 'us-east-1';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS storage_endpoint TEXT NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS storage_external_id TEXT NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS storage_role_arn TEXT NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS storage_access_key_enc TEXT NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS storage_secret_key_enc TEXT NOT NULL DEFAULT '';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS storage_connection_status TEXT NOT NULL DEFAULT 'UNCONFIGURED';
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS storage_last_checked_at TIMESTAMPTZ;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS storage_last_error TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS app_users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('RAZORBILL_SUPER_ADMIN', 'RAZORBILL_OPS_MANAGER', 'STUDIO_TENANT_ADMIN')),
  tenant_id TEXT REFERENCES tenants(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'DISABLED')),
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS auth_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  token_hash TEXT UNIQUE NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  ip_address TEXT NOT NULL DEFAULT '',
  user_agent TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tenant_users (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('STUDIO_OWNER', 'STUDIO_PRODUCER', 'RETOUCHER', 'CLIENT_CONCIERGE')),
  permissions JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INVITED', 'REVOKED')),
  last_active_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, email)
);

CREATE TABLE IF NOT EXISTS albums (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  shoot_code TEXT NOT NULL,
  client_name TEXT NOT NULL,
  asset_count INTEGER NOT NULL DEFAULT 0,
  size_gb NUMERIC(12, 4) NOT NULL DEFAULT 0,
  delivery_mode TEXT NOT NULL DEFAULT 'SIGNED_COOKIE' CHECK (delivery_mode IN ('SIGNED_COOKIE', 'SIGNED_URL')),
  ttl_seconds INTEGER NOT NULL DEFAULT 900,
  s3_key_prefix TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PUBLISHED' CHECK (status IN ('PUBLISHED', 'PROOFING', 'ARCHIVED', 'LOCKED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS assets (
  id TEXT PRIMARY KEY,
  album_id TEXT NOT NULL REFERENCES albums(id) ON DELETE CASCADE,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  object_key TEXT NOT NULL,
  filename TEXT NOT NULL,
  mime_type TEXT NOT NULL DEFAULT 'image/jpeg',
  size_bytes BIGINT NOT NULL DEFAULT 0,
  etag TEXT NOT NULL DEFAULT '',
  uploaded_by TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, object_key)
);

CREATE TABLE IF NOT EXISTS leads (
  id TEXT PRIMARY KEY,
  studio_name TEXT NOT NULL,
  contact_name TEXT NOT NULL,
  contact_email TEXT NOT NULL,
  current_website_url TEXT NOT NULL DEFAULT '',
  studio_size TEXT NOT NULL,
  expected_monthly_traffic TEXT NOT NULL,
  estimated_storage_tb NUMERIC(8, 2) NOT NULL DEFAULT 2.00,
  source_channel TEXT NOT NULL CHECK (source_channel IN ('BOOK_CONSULTATION', 'CONTACT_FORM', 'DIRECT_REFERRAL')),
  preferred_slot TEXT NOT NULL DEFAULT '',
  discovery_notes TEXT NOT NULL DEFAULT '',
  stage TEXT NOT NULL DEFAULT 'NEW' CHECK (stage IN ('NEW', 'DISCOVERY_SCHEDULED', 'SCOPING', 'PROPOSAL_SENT', 'CONVERTED', 'ARCHIVED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  lead_id TEXT REFERENCES leads(id) ON DELETE SET NULL,
  tenant_id TEXT REFERENCES tenants(id) ON DELETE SET NULL,
  studio_name TEXT NOT NULL,
  project_title TEXT NOT NULL,
  current_stage TEXT NOT NULL CHECK (current_stage IN (
    'PROPOSAL_GENERATION',
    'CUSTOM_SCOPING',
    'INITIAL_PAYMENT',
    'BRAND_ASSET_COLLECTION',
    'INFRA_CONFIGURATION',
    'CLIENT_SIGN_OFF',
    'LAUNCHED'
  )),
  scope_summary TEXT NOT NULL,
  contract_value_usd NUMERIC(12, 2) NOT NULL DEFAULT 0,
  estimated_expenses_usd NUMERIC(12, 2) NOT NULL DEFAULT 0,
  partner_split_pct NUMERIC(5, 2) NOT NULL DEFAULT 50.00,
  deposit_paid BOOLEAN NOT NULL DEFAULT FALSE,
  brand_assets_received BOOLEAN NOT NULL DEFAULT FALSE,
  infra_configured BOOLEAN NOT NULL DEFAULT FALSE,
  client_signed_off BOOLEAN NOT NULL DEFAULT FALSE,
  target_launch_date TEXT NOT NULL,
  milestones JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ledger_entries (
  id TEXT PRIMARY KEY,
  project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
  studio_name TEXT NOT NULL,
  entry_type TEXT NOT NULL CHECK (entry_type IN ('CONTRACT_REVENUE', 'INFRA_EXPENSE', 'DELIVERY_EXPENSE', 'PARTNER_DISTRIBUTION')),
  description TEXT NOT NULL,
  amount_usd NUMERIC(12, 2) NOT NULL,
  partner_a_share_usd NUMERIC(12, 2) NOT NULL DEFAULT 0,
  partner_b_share_usd NUMERIC(12, 2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('SETTLED', 'PENDING', 'SCHEDULED')),
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS support_tickets (
  id TEXT PRIMARY KEY,
  tenant_id TEXT REFERENCES tenants(id) ON DELETE SET NULL,
  studio_name TEXT NOT NULL,
  subject TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('SIGNED_URL_AUTH', 'S3_MIGRATION', 'DNS_CLOUDFRONT', 'QUOTA_ADJUSTMENT', 'CUSTOM_BRANDING')),
  priority TEXT NOT NULL CHECK (priority IN ('CRITICAL', 'HIGH', 'NORMAL')),
  status TEXT NOT NULL CHECK (status IN ('OPEN', 'IN_PROGRESS', 'RESOLVED')),
  assignee TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  tenant_id TEXT REFERENCES tenants(id) ON DELETE SET NULL,
  actor_id TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT NOT NULL,
  outcome TEXT NOT NULL CHECK (outcome IN ('ALLOWED', 'DENIED')),
  details TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS backup_snapshots (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  snapshot_scope TEXT NOT NULL CHECK (snapshot_scope IN ('TENANT_FULL', 'PG_METADATA_ONLY', 'S3_MANIFEST')),
  size_gb NUMERIC(12, 6) NOT NULL DEFAULT 0,
  status TEXT NOT NULL CHECK (status IN ('VERIFIED', 'RESTORING', 'RESTORED', 'FAILED')),
  storage_location TEXT NOT NULL DEFAULT '',
  checksum_sha256 TEXT NOT NULL DEFAULT '',
  record_count INTEGER NOT NULL DEFAULT 0,
  error_message TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE backup_snapshots ADD COLUMN IF NOT EXISTS storage_location TEXT NOT NULL DEFAULT '';
ALTER TABLE backup_snapshots ADD COLUMN IF NOT EXISTS checksum_sha256 TEXT NOT NULL DEFAULT '';
ALTER TABLE backup_snapshots ADD COLUMN IF NOT EXISTS record_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE backup_snapshots ADD COLUMN IF NOT EXISTS error_message TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS error_events (
  id TEXT PRIMARY KEY,
  tenant_id TEXT REFERENCES tenants(id) ON DELETE SET NULL,
  service TEXT NOT NULL CHECK (service IN ('CLOUDFRONT_SIGNER', 'S3_ORIGIN_SYNC', 'TENANT_AUTH_GUARD', 'POSTGRES_POOL')),
  error_code TEXT NOT NULL,
  message TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('CRITICAL', 'WARNING', 'INFO')),
  resolved BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_app_users_tenant ON app_users(tenant_id);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_token ON auth_sessions(token_hash);
CREATE INDEX IF NOT EXISTS idx_auth_sessions_expires ON auth_sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_tenant_users_tenant ON tenant_users(tenant_id);
CREATE INDEX IF NOT EXISTS idx_albums_tenant ON albums(tenant_id);
CREATE INDEX IF NOT EXISTS idx_assets_album ON assets(album_id);
CREATE INDEX IF NOT EXISTS idx_assets_tenant ON assets(tenant_id);
CREATE INDEX IF NOT EXISTS idx_audit_logs_tenant ON audit_logs(tenant_id);
CREATE INDEX IF NOT EXISTS idx_backup_snapshots_tenant ON backup_snapshots(tenant_id);
CREATE INDEX IF NOT EXISTS idx_error_events_tenant ON error_events(tenant_id);
CREATE INDEX IF NOT EXISTS idx_projects_stage ON projects(current_stage);
CREATE INDEX IF NOT EXISTS idx_leads_stage ON leads(stage);
