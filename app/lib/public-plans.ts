import { createClient } from "@supabase/supabase-js";
import { formatMoney } from "./money";

export type PublicPlan = { id: string; name: string; billing_mode: string; price_cents: number; credits: number | null; interval_name: string | null; description: string };

const successTtl = 5 * 60 * 1000;
const failureTtl = 30 * 1000;
let cached: { at: number; ttl: number; plans: PublicPlan[] } | null = null;

/**
 * Loads the public plan previews for server rendering, so visitors and crawlers
 * see the same pricing section the browser shows. Results are memoised per
 * isolate to keep the homepage fast; on failure the last good list (or the
 * beta-credit fallback card) is shown and the request is retried shortly.
 */
export async function loadPublicPlans(now = Date.now()): Promise<PublicPlan[]> {
  if (cached && now - cached.at < cached.ttl) return cached.plans;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return [];
  try {
    const { data, error } = await createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
      .from("plans")
      .select("id,name,billing_mode,price_cents,credits,interval_name,description")
      .neq("billing_mode", "beta")
      .order("sort_order")
      .abortSignal(AbortSignal.timeout(2500));
    if (error) throw error;
    const plans = (data || []) as PublicPlan[];
    cached = { at: now, ttl: successTtl, plans };
    return plans;
  } catch {
    cached = { at: now, ttl: failureTtl, plans: cached?.plans ?? [] };
    return cached.plans;
  }
}

export function formatPlanPrice(plan: Pick<PublicPlan, "price_cents">): string {
  return formatMoney(plan.price_cents);
}
