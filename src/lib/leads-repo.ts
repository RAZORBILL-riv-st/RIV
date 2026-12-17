import { newId, query } from "./db";
import type { LeadRecord } from "./types";
import type { LeadInput } from "./validation";

export const LEAD_COLUMNS =
  "id, studio_name, contact_name, contact_email, current_website_url, studio_size, expected_monthly_traffic, estimated_storage_tb, source_channel, preferred_slot, discovery_notes, stage, created_at, updated_at";

export async function listLeads(): Promise<LeadRecord[]> {
  return query<LeadRecord>(
    `SELECT ${LEAD_COLUMNS} FROM leads ORDER BY created_at DESC`
  );
}

export async function insertLead(
  input: LeadInput,
  overrideStage?: string
): Promise<LeadRecord> {
  const id = newId("lead");
  const rows = await query<LeadRecord>(
    `INSERT INTO leads (
      id, studio_name, contact_name, contact_email, current_website_url,
      studio_size, expected_monthly_traffic, estimated_storage_tb,
      source_channel, preferred_slot, discovery_notes, stage
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
    RETURNING ${LEAD_COLUMNS}`,
    [
      id,
      input.studioName,
      input.contactName,
      input.contactEmail,
      input.currentWebsiteUrl,
      input.studioSize,
      input.expectedMonthlyTraffic,
      input.estimatedStorageTb,
      input.sourceChannel,
      input.preferredSlot,
      input.discoveryNotes,
      overrideStage ?? input.stage,
    ]
  );
  return rows[0];
}
