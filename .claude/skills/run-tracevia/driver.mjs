#!/usr/bin/env node
// Drives a running Tracevia dev server in headless Chrome and saves a screenshot.
//
//   node .claude/skills/run-tracevia/driver.mjs <path> [options]
//
// --signed-in fakes a logged-in workspace owner with demo data. Every request to the Supabase
// project and to the app's signed-in API routes is answered inside the browser, so nothing
// reaches the real project and no credits are used. Run from the repo root (it reads
// .env.local for the Supabase URL). See SKILL.md next to this file.
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir, tmpdir } from "node:os";
import { join, dirname } from "node:path";

const usage = `usage: driver.mjs <path> [--signed-in] [--role owner|admin|reviewer|member] [--theme light|dark]
                 [--size 1440x900] [--scale 2] [--full] [--out file.png] [--base http://localhost:3210]
                 [--step fill:<label>=<value> | check:<label> | click:<text> | hover:<text> | wait-for:<text> | wait:<ms> | reload | scroll:<y> | shot:<file>]...
                 [--expect <text>]`;

// ---------- arguments ----------
const args = process.argv.slice(2);
const opts = { steps: [], signedIn: false, role: "owner", theme: "light", size: "1440x900", scale: 1, full: false, base: process.env.TRACEVIA_URL || "http://localhost:3210" };
let path;
for (let i = 0; i < args.length; i++) {
  const a = args[i], next = () => { const v = args[++i]; if (v === undefined) { console.error(`${a} needs a value\n${usage}`); process.exit(2); } return v; };
  if (a === "--signed-in") opts.signedIn = true;
  else if (a === "--full") opts.full = true;
  else if (a === "--role") opts.role = next();
  else if (a === "--theme") opts.theme = next();
  else if (a === "--size") opts.size = next();
  else if (a === "--scale") opts.scale = Number(next());
  else if (a === "--out") opts.out = next();
  else if (a === "--base") opts.base = next();
  else if (a === "--step") opts.steps.push(next());
  else if (a === "--expect") opts.expect = next();
  else if (a === "-h" || a === "--help") { console.log(usage); process.exit(0); }
  else if (!path && !a.startsWith("--")) path = a;
  else { console.error(`unknown argument ${a}\n${usage}`); process.exit(2); }
}
if (!path) { console.error(usage); process.exit(2); }
const [width, height] = opts.size.split("x").map(Number);
const slug = path.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "home";
const out = opts.out || join(tmpdir(), "tracevia-shots", `${slug}-${opts.theme}.png`);

// ---------- Playwright + a browser ----------
const depsDir = process.env.TRACEVIA_DRIVER_DEPS || join(homedir(), ".cache", "tracevia-driver");
function loadPlaywright() {
  for (const base of [process.cwd(), depsDir]) {
    try { return createRequire(join(base, "package.json"))("playwright-core"); } catch {}
  }
  console.error(`playwright-core not found. Install it once, outside the repo:\n  npm install --prefix "${depsDir}" playwright-core@1.65.1`);
  process.exit(2);
}
const { chromium } = loadPlaywright();
const executablePath = [process.env.CHROME_PATH, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"]
  .filter(Boolean).find(p => existsSync(p));

// ---------- Supabase project the browser talks to ----------
function supabaseUrl() {
  if (process.env.NEXT_PUBLIC_SUPABASE_URL) return process.env.NEXT_PUBLIC_SUPABASE_URL;
  try { return readFileSync(".env.local", "utf8").match(/^\s*NEXT_PUBLIC_SUPABASE_URL\s*=\s*"?([^"\s]+)/m)?.[1]; } catch { return undefined; }
}

// ---------- demo data for --signed-in (fictional) ----------
const day = n => new Date(Date.UTC(2026, 10, 27 - n, 9 + (n % 6), 14)).toISOString();
const role = opts.role;
const user = { id: "user-1", aud: "authenticated", role: "authenticated", email: "maria.borg@example.com", user_metadata: { full_name: "Maria Borg" }, app_metadata: {}, created_at: "2026-08-01T09:00:00Z" };
const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url");
const exp = Math.floor(Date.now() / 1000) + 86400;
const session = { access_token: `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: user.id, exp, role: "authenticated", aud: "authenticated", email: user.email })}.c2ln`, refresh_token: "r", token_type: "bearer", expires_in: 86400, expires_at: exp, user };
const sources = (eu, st = "complete") => [
  { key: "EU", name: "European Union", status: st, count: eu, checkedAt: day(0) },
  { key: "UN", name: "United Nations", status: "complete", count: 0, checkedAt: day(0) },
  { key: "MT", name: "Malta court orders", status: "complete", count: 0, checkedAt: day(0) },
];
const screening = (i, name, type, risk, matches, review) => ({
  id: `scr-${i}`, case_reference: `TRV-2611-${String(4810 - i * 7).padStart(4, "0")}`, subject_name: name, subject_type: type, status: "completed", risk_state: risk,
  match_count: matches, source_count: 3, credits_charged: risk === "incomplete" ? 0 : 1, review_status: review, customer_reference: `CL-${200 + i}`, total_count: 37,
  results: matches ? [{ source: "EU", sourceClass: "eu", name: name.toUpperCase(), type: type === "person" ? "Individual" : "Entity", confidence: 88, detail: "Similar name on the consolidated list.", meta: [], href: "" }] : [],
  sources: sources(matches, risk === "incomplete" ? "unavailable" : "complete"), web_searches: webSearches(name), checked_at: day(i), completed_at: day(i), created_at: day(i),
});
function webSearches(name) {
  return ["fraud", "eCourts", "money laundering", "financial crime"].map(term => ({ term, label: term === "eCourts" ? term : term.replace(/\b\w/g, c => c.toUpperCase()), query: `"${name}" "${term}"`, href: `https://www.google.com/search?q=${encodeURIComponent(`"${name}" "${term}"`)}` }));
}
const screenings = [
  screening(0, "Nikolai Petrenko", "person", "review", 1, "unreviewed"),
  screening(1, "Valletta Marine Supplies Ltd", "business", "clear", 0, "closed_no_match"),
  screening(2, "Sara Camilleri", "person", "clear", 0, "false_positive"),
  screening(3, "Gozo Freight Holdings", "business", "incomplete", 0, "unreviewed"),
  screening(4, "Ahmed Al-Rashid", "person", "review", 1, "under_review"),
];
const plans = [
  { id: "p1", name: "Single screening", billing_mode: "single", price_cents: 900, credits: 1, interval_name: null, description: "One AML screening with a saved audit record and PDF report." },
  { id: "p2", name: "20-screen bundle", billing_mode: "bundle", price_cents: 12900, credits: 20, interval_name: null, description: "Twenty prepaid screening credits for occasional compliance work." },
  { id: "p3", name: "Compliance monthly", billing_mode: "monthly", price_cents: 24900, credits: 100, interval_name: "month", description: "One hundred screening credits renewed monthly." },
];
const ledger = [
  { amount: 25, entry_type: "beta", external_reference: null, created_at: day(40), plan_id: null, amount_paid_cents: null, currency: null, payment_status: null },
  { amount: 20, entry_type: "bundle", external_reference: "cs_test_demo", created_at: day(12), plan_id: "p2", amount_paid_cents: 12900, currency: "eur", payment_status: "paid" },
  { amount: -28, entry_type: "screening", external_reference: null, created_at: day(2), plan_id: null, amount_paid_cents: null, currency: null, payment_status: null },
];
const client = (i, name, type, stage, next) => ({ id: `cl-${i}`, organisation_id: "org-1", name, subject_type: type, reference: `CL-${200 + i}`, country: "Malta", email: "", stage, next_review: next, details: {}, version: 2, created_at: day(30 + i), updated_at: day(i) });
const clients = [
  client(1, "Valletta Marine Supplies Ltd", "business", "in_review", "2028-01-10"),
  client(2, "Sara Camilleri", "person", "approved", "2026-11-20"),
  client(3, "Gozo Freight Holdings", "business", "onboarding", null),
];
const snapshot = { clients, total: clients.length, page: 0, due: [clients[1]], expired: [], role, userId: user.id,
  tasks: [{ id: "t1", client_id: "cl-3", organisation_id: "org-1", kind: "task", title: "Collect proof of address", status: "open", due_at: "2026-12-01", assigned_to: null, payload: {}, created_at: day(4), created_by: user.id, clients: { name: "Gozo Freight Holdings" } }] };
const dossier = {
  client: clients[0], documents: [], events: [], available: [], role, userId: user.id,
  links: [
    { screening_id: "scr-p1", party_item_id: "r1", screenings: { id: "scr-p1", subject_name: "Joseph Camilleri", subject_type: "person", case_reference: "TRV-2611-4811", risk_state: "review", review_status: "false_positive", checked_at: day(2), match_count: 1, reviewed_at: day(1) } },
    { screening_id: "scr-1", screenings: { id: "scr-1", subject_name: clients[0].name, subject_type: "business", case_reference: "TRV-2611-4803", risk_state: "review", review_status: "confirmed_match", checked_at: day(3), match_count: 1, reviewed_at: day(0) } },
    { screening_id: "scr-9", screenings: { id: "scr-9", subject_name: clients[0].name, subject_type: "business", case_reference: "TRV-2609-3101", risk_state: "review", review_status: "false_positive", checked_at: day(70), match_count: 1, reviewed_at: day(69) } },
  ],
  items: [
    { id: "r1", client_id: "cl-1", organisation_id: "org-1", kind: "relationship", title: "Joseph Camilleri", status: "open", due_at: null, assigned_to: null, created_at: day(6), created_by: user.id,
      payload: { notes: "Founder and managing director.", relationship: "Beneficial owner", party_type: "person", ownership: 75 } },
    { id: "r2", client_id: "cl-1", organisation_id: "org-1", kind: "relationship", title: "Grand Harbour Holdings Ltd", status: "open", due_at: null, assigned_to: null, created_at: day(6), created_by: user.id,
      payload: { notes: "", relationship: "Shareholder", party_type: "business", ownership: 25 } },
    { id: "a2", client_id: "cl-1", organisation_id: "org-1", kind: "assessment", title: "Risk assessment", status: "complete", due_at: null, assigned_to: null, created_at: day(1), created_by: "user-2",
      payload: { notes: "Director confirmed as a foreign PEP. Source of wealth evidence obtained.", score: 30, scoreLevel: "low", level: "very_high", overrides: ["pep"], factorsAtMaximum: [], dueDiligence: "Enhanced due diligence and approval by an owner or admin", reviewIntervalMonths: 6, assessedOn: day(1).slice(0, 10), nextReviewDue: "2027-05-26", scores: [2, 1, 1, 2], weights: [25, 25, 25, 25], modelVersion: "tracevia-risk-model-v2", policyReference: "Demo CRA policy v3", screeningResultSeparate: true, screeningEvidence: { id: "scr-9", caseReference: "TRV-2609-3101", riskState: "review", reviewStatus: "false_positive", checkedAt: day(70), matchCount: 1 } } },
  ],
};
const health = { status: "ok", service: "tracevia", time: new Date().toISOString(), sources: Object.fromEntries(["euConsolidated", "euOfficialJournal", "unConsolidated", "maltaArb"].map(k => [k, { status: "ready", healthy: true, lastUpdated: day(1), lastSuccessfulDownload: day(0), checkedAt: day(0), ageHours: 3, rowCount: 1000, message: "Demo source status (stubbed by the driver)." }])) };

// ---------- run ----------
const browser = await chromium.launch({ executablePath, args: process.platform === "linux" ? ["--no-sandbox"] : [] });
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: opts.scale, colorScheme: opts.theme });
const consoleErrors = [], pageErrors = [];
page.on("console", m => { if (m.type() === "error") consoleErrors.push(m.text()); });
page.on("pageerror", e => pageErrors.push(e.message));
const json = (route, body, status = 200, headers = {}) => route.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*", "access-control-expose-headers": "content-range", ...headers }, body: JSON.stringify(body) });

if (opts.signedIn) {
  const url = supabaseUrl();
  if (!url) { console.error("--signed-in needs NEXT_PUBLIC_SUPABASE_URL (env or .env.local) to know which requests to answer."); process.exit(2); }
  const { origin, hostname } = new URL(url);
  const storageKey = `sb-${hostname.split(".")[0]}-auth-token`;
  await page.addInitScript(([k, s]) => localStorage.setItem(k, s), [storageKey, JSON.stringify(session)]);
  await page.route(`${origin}/**`, route => {
    const req = route.request(), u = new URL(req.url()), p = u.pathname, one = (req.headers().accept || "").includes("vnd.pgrst.object");
    if (req.method() === "OPTIONS") return route.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" } });
    const obj = o => json(route, one ? o : [o]);
    if (p.startsWith("/auth/v1/user")) return json(route, user);
    if (p.startsWith("/auth/v1/token")) return json(route, session);
    if (p.startsWith("/auth/v1/logout")) return route.fulfill({ status: 204 });
    if (p.endsWith("/rpc/current_workspace_membership")) return json(route, [{ organisation_id: "org-1", role }]);
    if (p.endsWith("/rpc/search_screenings")) return json(route, screenings.slice(0, JSON.parse(req.postData() || "{}").p_limit || 10));
    if (p.endsWith("/profiles")) return obj({ first_name: "Maria", last_name: "Borg", display_name: "Maria Borg", company: "Demo Compliance Ltd", phone: "" });
    if (p.endsWith("/organisations")) return obj({ id: "org-1", name: "Demo Compliance Ltd", billing_email: "billing@example.com" });
    if (p.endsWith("/plans")) return json(route, plans);
    if (p.endsWith("/credit_ledger")) return json(route, ledger);
    if (p.endsWith("/compliance_settings")) return obj({ retention_months: 60 });
    if (p.endsWith("/screenings")) return req.method() === "HEAD" || u.searchParams.get("select") === "id" ? json(route, [], 200, { "content-range": "*/2" }) : obj(screenings.find(s => u.searchParams.get("id") === `eq.${s.id}`) || screenings[0]);
    if (p.endsWith("/clients")) return json(route, [], 200, { "content-range": "*/1" });
    return json(route, []);
  });
  await page.route("**/api/health", r => json(r, health));
  await page.route("**/api/clients**", r => json(r, r.request().method() === "GET" && r.request().url().includes("client=") ? dossier : r.request().method() === "GET" ? snapshot : { client: dossier.client }));
  await page.route("**/api/team**", r => json(r, { members: [{ user_id: user.id, display_name: "Maria Borg", role }, { user_id: "user-2", display_name: "Daniel Grech", role: "reviewer" }], invitations: [], canManage: ["owner", "admin"].includes(role), invitationsReady: true, organisationId: "org-1", workspaces: [{ organisation_id: "org-1", role, organisations: { name: "Demo Compliance Ltd" } }] }));
  await page.route("**/api/client-templates**", r => json(r, { templates: [] }));
  await page.route("**/api/retention**", r => json(r, { preview: [] }));
  await page.route("**/api/reviews", r => {
    const body = JSON.parse(r.request().postData() || "{}");
    return json(r, { review: { review_status: body.reviewStatus, review_notes: body.reviewNotes, review_identifiers: body.reviewIdentifiers, review_due_at: body.reviewDueAt ?? null, reviewed_at: new Date().toISOString(), reviewed_by_display_name: "Maria Borg" } });
  });
  await page.route("**/api/screen/adverse-media", r => json(r, { status: "complete", articles: [{ title: "Example court report (demo result)", url: "https://example.com/demo-court-report", publisher: "example.com", date: day(5).slice(0, 10) }] }));
  await page.route("**/api/screen", r => {
    const body = JSON.parse(r.request().postData() || "{}"), name = String(body.query || "Demo subject");
    return json(r, { query: name, matches: [], sources: sources(0), webSearches: webSearches(name), complete: true, creditsCharged: 1, checkedAt: new Date().toISOString(), screeningId: "scr-new", caseReference: "TRV-2611-9001" });
  });
}
await page.addInitScript(theme => { localStorage.setItem("tracevia-theme", theme); localStorage.setItem("tracevia-cookie-notice", "1"); }, opts.theme);

let failed = false;
try {
  await page.goto(new URL(path, opts.base).href, { waitUntil: "load", timeout: 90_000 });
  await page.waitForLoadState("networkidle", { timeout: 8_000 }).catch(() => {});
  for (const step of opts.steps) {
    const [kind, ...restParts] = step.split(":"), rest = restParts.join(":");
    if (kind === "fill") { const [label, ...value] = rest.split("="); await page.getByLabel(label).first().fill(value.join("=")); }
    else if (kind === "check") await page.getByLabel(rest).first().check();
    // Disclosure toggles (<summary aria-label>) are not buttons, so labelled elements match too.
    // "click:=Review" matches the name exactly; plain names match as a substring ("Review" also matches "Client reviews").
    else if (kind === "click") { const exact = rest.startsWith("="), name = exact ? rest.slice(1) : rest; await page.getByRole("button", { name, exact }).or(page.getByRole("link", { name, exact })).or(page.getByLabel(name, { exact })).first().click(); }
    else if (kind === "hover") await page.getByRole("button", { name: rest }).or(page.getByRole("link", { name: rest })).first().hover();
    else if (kind === "wait-for") await page.getByText(rest).first().waitFor({ timeout: 30_000 });
    else if (kind === "wait") await page.waitForTimeout(Number(rest));
    else if (kind === "reload") await page.reload({ waitUntil: "load" });
    else if (kind === "scroll") await page.evaluate(y => window.scrollTo(0, y), Number(rest));
    else if (kind === "shot") { mkdirSync(dirname(rest), { recursive: true }); if (opts.full) await page.evaluate(() => window.scrollTo(0, 0)); await page.screenshot({ path: rest, fullPage: opts.full }); console.log(`screenshot: ${rest}`); }
    else throw new Error(`unknown step "${step}"`);
    await page.waitForLoadState("networkidle", { timeout: 5_000 }).catch(() => {});
  }
  if (opts.expect && !(await page.getByText(opts.expect).first().isVisible().catch(() => false))) { console.error(`expected text not visible: ${opts.expect}`); failed = true; }
} catch (error) { console.error(`step failed: ${error.message.split("\n")[0]}`); failed = true; }

mkdirSync(dirname(out), { recursive: true });
// Steps scroll the page; a full-page capture taken mid-scroll shows the sticky header and sidebar halfway down.
if (opts.full) await page.evaluate(() => window.scrollTo(0, 0));
await page.screenshot({ path: out, fullPage: opts.full });
console.log(`screenshot: ${out}`);
console.log(`url: ${page.url()}`);
console.log(`title: ${await page.title()}`);
console.log(`console errors: ${consoleErrors.length}${consoleErrors.length ? `\n  ${consoleErrors.slice(0, 5).join("\n  ")}` : ""}`);
if (pageErrors.length) { console.error(`page errors:\n  ${pageErrors.join("\n  ")}`); failed = true; }
await browser.close();
process.exit(failed ? 1 : 0);
