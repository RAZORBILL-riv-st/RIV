export type ActorRole =
  | "RAZORBILL_SUPER_ADMIN"
  | "RAZORBILL_OPS_MANAGER"
  | "STUDIO_TENANT_ADMIN";

export interface AuthContext {
  actorId: string;
  actorName: string;
  actorEmail: string;
  role: ActorRole;
  scopedTenantId: string | null;
}

export type TenantStatus =
  | "PROVISIONING"
  | "ACTIVE"
  | "SUSPENDED"
  | "PENDING_DELETION";

export type StorageProvider = "AWS_S3" | "CLOUDFLARE_R2";
export type StorageAuthMode = "ACCESS_KEYS" | "IAM_ROLE_ARN";
export type StorageConnectionStatus = "UNCONFIGURED" | "CONNECTED" | "ERROR";

export interface TenantRecord {
  id: string;
  slug: string;
  studio_name: string;
  custom_domain: string;
  storage_provider: StorageProvider;
  storage_auth_mode: StorageAuthMode;
  storage_region: string;
  storage_endpoint: string;
  storage_external_id: string;
  storage_role_arn: string;
  storage_access_key_enc?: string;
  storage_secret_key_enc?: string;
  credentials_configured?: boolean;
  storage_connection_status: StorageConnectionStatus;
  storage_last_checked_at: string | null;
  storage_last_error: string;
  s3_bucket_name: string;
  s3_prefix: string;
  cloudfront_domain: string;
  cloudfront_key_pair_id: string;
  brand_theme_ref: string;
  primary_contact_email: string;
  storage_quota_gb: number;
  storage_used_gb: number;
  bandwidth_quota_tb: number;
  bandwidth_used_tb: number;
  status: TenantStatus;
  billing_tier: string;
  billing_cycle: "ANNUAL" | "QUARTERLY" | "MILESTONE";
  monthly_retainer_usd: number;
  created_at: string;
  updated_at: string;
}

export interface TenantUserPermissions {
  can_upload: boolean;
  can_publish_albums: boolean;
  can_manage_billing: boolean;
  can_invite_clients: boolean;
  can_download_originals: boolean;
}

export interface TenantUserRecord {
  id: string;
  tenant_id: string;
  full_name: string;
  email: string;
  role: "STUDIO_OWNER" | "STUDIO_PRODUCER" | "RETOUCHER" | "CLIENT_CONCIERGE";
  permissions: TenantUserPermissions;
  status: "ACTIVE" | "INVITED" | "REVOKED";
  last_active_at: string | null;
  created_at: string;
}

export interface AlbumRecord {
  id: string;
  tenant_id: string;
  title: string;
  shoot_code: string;
  client_name: string;
  asset_count: number;
  size_gb: number;
  delivery_mode: "SIGNED_COOKIE" | "SIGNED_URL";
  ttl_seconds: number;
  s3_key_prefix: string;
  status: "PUBLISHED" | "PROOFING" | "ARCHIVED" | "LOCKED";
  created_at: string;
}

export interface AssetRecord {
  id: string;
  album_id: string;
  tenant_id: string;
  object_key: string;
  filename: string;
  mime_type: string;
  size_bytes: number;
  etag: string;
  uploaded_by: string;
  created_at: string;
}

export type LeadStage =
  | "NEW"
  | "DISCOVERY_SCHEDULED"
  | "SCOPING"
  | "PROPOSAL_SENT"
  | "CONVERTED"
  | "ARCHIVED";

export interface LeadRecord {
  id: string;
  studio_name: string;
  contact_name: string;
  contact_email: string;
  current_website_url: string;
  studio_size: string;
  expected_monthly_traffic: string;
  estimated_storage_tb: number;
  source_channel: "BOOK_CONSULTATION" | "CONTACT_FORM" | "DIRECT_REFERRAL";
  preferred_slot: string;
  discovery_notes: string;
  stage: LeadStage;
  created_at: string;
  updated_at: string;
}

export type ProjectStage =
  | "PROPOSAL_GENERATION"
  | "CUSTOM_SCOPING"
  | "INITIAL_PAYMENT"
  | "BRAND_ASSET_COLLECTION"
  | "INFRA_CONFIGURATION"
  | "CLIENT_SIGN_OFF"
  | "LAUNCHED";

export interface ProjectMilestone {
  key: ProjectStage;
  label: string;
  completed: boolean;
  owner: string;
  updatedAt?: string;
}

export interface ProjectRecord {
  id: string;
  lead_id: string | null;
  tenant_id: string | null;
  studio_name: string;
  project_title: string;
  current_stage: ProjectStage;
  scope_summary: string;
  contract_value_usd: number;
  estimated_expenses_usd: number;
  partner_split_pct: number;
  deposit_paid: boolean;
  brand_assets_received: boolean;
  infra_configured: boolean;
  client_signed_off: boolean;
  target_launch_date: string;
  milestones: ProjectMilestone[];
  created_at: string;
  updated_at: string;
}

export interface LedgerEntryRecord {
  id: string;
  project_id: string | null;
  studio_name: string;
  entry_type:
    | "CONTRACT_REVENUE"
    | "INFRA_EXPENSE"
    | "DELIVERY_EXPENSE"
    | "PARTNER_DISTRIBUTION";
  description: string;
  amount_usd: number;
  partner_a_share_usd: number;
  partner_b_share_usd: number;
  status: "SETTLED" | "PENDING" | "SCHEDULED";
  recorded_at: string;
}

export interface SupportTicketRecord {
  id: string;
  tenant_id: string | null;
  studio_name: string;
  subject: string;
  category:
    | "SIGNED_URL_AUTH"
    | "S3_MIGRATION"
    | "DNS_CLOUDFRONT"
    | "QUOTA_ADJUSTMENT"
    | "CUSTOM_BRANDING";
  priority: "CRITICAL" | "HIGH" | "NORMAL";
  status: "OPEN" | "IN_PROGRESS" | "RESOLVED";
  assignee: string;
  created_at: string;
  updated_at: string;
}

export interface AuditLogRecord {
  id: string;
  tenant_id: string | null;
  actor_id: string;
  actor_role: string;
  action: string;
  resource_type: string;
  resource_id: string;
  outcome: "ALLOWED" | "DENIED";
  details: string;
  created_at: string;
}

export interface BackupSnapshotRecord {
  id: string;
  tenant_id: string;
  snapshot_scope: "TENANT_FULL" | "PG_METADATA_ONLY" | "S3_MANIFEST";
  size_gb: number;
  status: "VERIFIED" | "RESTORING" | "RESTORED" | "FAILED";
  storage_location: string;
  checksum_sha256: string;
  record_count: number;
  error_message: string;
  created_by: string;
  created_at: string;
}

export interface ErrorEventRecord {
  id: string;
  tenant_id: string | null;
  service:
    | "CLOUDFRONT_SIGNER"
    | "S3_ORIGIN_SYNC"
    | "TENANT_AUTH_GUARD"
    | "POSTGRES_POOL";
  error_code: string;
  message: string;
  severity: "CRITICAL" | "WARNING" | "INFO";
  resolved: boolean;
  created_at: string;
}
