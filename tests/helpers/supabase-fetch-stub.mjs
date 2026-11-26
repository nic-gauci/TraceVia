// The build inlines the Supabase URL, so server-rendered pages would call the real
// project. Tests answer every Supabase request locally instead.
export const planFixture = [
  { id: "fixture-bundle", name: "Fixture bundle", billing_mode: "bundle", price_cents: 12900, credits: 20, interval_name: null, description: "Twenty prepaid credits." },
];

export function stubSupabaseFetch() {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    const json = body => new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
    if (url.includes("/rest/v1/plans")) return json(planFixture);
    if (/\.supabase\.co\//.test(url)) return json([]);
    return realFetch(input, init);
  };
}
