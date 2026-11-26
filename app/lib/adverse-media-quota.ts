import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Each automatic web search is a paid provider call, and reopening a saved
 * screening runs a fresh search. These limits stop loops or scripted calls
 * from exhausting the provider quota while leaving normal review untouched.
 */
export const adverseMediaLimits = { perUserPerMinute: 10, perOrganisationPerHour: 120 } as const;
export const adverseMediaEvent = "screening.adverse_media_search";

export function quotaExceeded(
  counts: { userLastMinute: number; organisationLastHour: number },
  limits: { perUserPerMinute: number; perOrganisationPerHour: number } = adverseMediaLimits,
): boolean {
  return counts.userLastMinute >= limits.perUserPerMinute || counts.organisationLastHour >= limits.perOrganisationPerHour;
}

/**
 * Counts recent searches from the audit trail and, if under the limits, records
 * this one before the provider is called (so parallel requests are counted).
 * The audit event holds only the screening id: never the subject name or results.
 */
export async function reserveAdverseMediaSearch(
  admin: SupabaseClient,
  { organisationId, userId, screeningId, now = new Date() }: { organisationId: string; userId: string; screeningId: string; now?: Date },
): Promise<"ok" | "limited" | "error"> {
  const minuteAgo = new Date(now.getTime() - 60_000).toISOString();
  const hourAgo = new Date(now.getTime() - 3_600_000).toISOString();
  const [user, organisation] = await Promise.all([
    admin.from("audit_events").select("id", { count: "exact", head: true })
      .eq("actor_user_id", userId).eq("event_type", adverseMediaEvent).gte("created_at", minuteAgo),
    admin.from("audit_events").select("id", { count: "exact", head: true })
      .eq("organisation_id", organisationId).eq("event_type", adverseMediaEvent).gte("created_at", hourAgo),
  ]);
  if (user.error || organisation.error || user.count == null || organisation.count == null) return "error";
  if (quotaExceeded({ userLastMinute: user.count, organisationLastHour: organisation.count })) return "limited";
  const { error } = await admin.from("audit_events").insert({
    organisation_id: organisationId,
    actor_user_id: userId,
    event_type: adverseMediaEvent,
    entity_type: "screening",
    entity_id: screeningId,
    metadata: { provider: "brave" },
  });
  return error ? "error" : "ok";
}
