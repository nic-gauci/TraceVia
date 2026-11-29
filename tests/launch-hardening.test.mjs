import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { stubSupabaseFetch } from "./helpers/supabase-fetch-stub.mjs";
import { contentSecurityPolicy, supabaseConnectSources } from "../worker/security-headers.ts";
import { cookieNoticeKey, headScript } from "../app/lib/head-script.ts";
import { defaultSiteUrl, siteUrl } from "../app/lib/site-url.ts";
import { adverseMediaEvent, adverseMediaLimits, quotaExceeded, reserveAdverseMediaSearch } from "../app/lib/adverse-media-quota.ts";

stubSupabaseFetch();

const read = path => readFile(new URL(path, import.meta.url), "utf8");
const readArea = async dir => { const { readdir } = await import("node:fs/promises"); const base = new URL(`../app/${dir}/`, import.meta.url); const files = (await readdir(base)).filter(name => /\.tsx?$/.test(name)).sort(); return (await Promise.all(files.map(name => readFile(new URL(name, base), "utf8")))).join("\n"); };

async function render(path = "/") {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}-${path}`);
  const { default: worker } = await import(workerUrl.href);
  return worker.fetch(new Request(`http://localhost${path}`, { headers: { accept: "text/html" } }), { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } }, { waitUntil() {}, passThroughOnException() {} });
}

const nonceOf = response => response.headers.get("content-security-policy")?.match(/'nonce-([^']+)'/)?.[1];

test("HTML documents get a strict CSP whose fresh nonce is on every inline script", async () => {
  const [first, second] = [await render("/"), await render("/login")];
  const csp = first.headers.get("content-security-policy");
  assert.match(csp, /script-src 'self' 'nonce-[A-Za-z0-9+/=]{16,}'/);
  assert.doesNotMatch(csp, /script-src[^;]*'unsafe-(inline|eval)'/);
  for (const directive of ["frame-ancestors 'none'", "object-src 'none'", "base-uri 'none'", "form-action 'self'"]) assert.ok(csp.includes(directive), directive);
  assert.notEqual(nonceOf(first), nonceOf(second));

  for (const response of [first, second]) {
    const nonce = nonceOf(response), html = await response.text();
    const inline = [...html.matchAll(/<script\b([^>]*)>/g)].map(match => match[1]).filter(attrs => !/\bsrc=/.test(attrs));
    assert.ok(inline.length > 0);
    for (const attrs of inline) assert.ok(attrs.includes(`nonce="${nonce}"`), `inline script without nonce: <script${attrs}>`);
  }
});

test("every response carries the baseline security headers", async () => {
  for (const path of ["/", "/robots.txt", "/no-such-page"]) {
    const response = await render(path);
    assert.equal(response.headers.get("x-content-type-options"), "nosniff", path);
    assert.equal(response.headers.get("x-frame-options"), "DENY", path);
    assert.equal(response.headers.get("referrer-policy"), "no-referrer", path);
    assert.match(response.headers.get("strict-transport-security") ?? "", /max-age=31536000/, path);
    assert.match(response.headers.get("permissions-policy") ?? "", /camera=\(\)/, path);
  }
  assert.equal((await render("/robots.txt")).headers.get("content-security-policy"), null);
});

test("CSP connect-src allows only the configured Supabase project", () => {
  assert.equal(supabaseConnectSources("https://abc123.supabase.co"), "https://abc123.supabase.co wss://abc123.supabase.co");
  assert.equal(supabaseConnectSources("http://abc.supabase.co"), "https://*.supabase.co wss://*.supabase.co");
  assert.equal(supabaseConnectSources(undefined), "https://*.supabase.co wss://*.supabase.co");
  assert.match(contentSecurityPolicy("n0nce", "https://abc123.supabase.co"), /connect-src 'self' https:\/\/abc123\.supabase\.co wss:\/\/abc123\.supabase\.co/);
});

test("the homepage server-renders pricing and points the closing call to action at signup", async () => {
  const html = await (await render("/")).text();
  assert.match(html, /Fixture bundle/);
  assert.match(html, /€129\.00/);
  assert.doesNotMatch(html, /complimentary credits per new workspace/);
  assert.match(html, /<section class="lp-final"><h2>Ready to screen a client\?<\/h2><a class="lp-button" href="\/register">Create your workspace/);
  assert.match(html, /Log in to run a screening/);
  assert.doesNotMatch(html, /class="heroProof"/);
  assert.match(html, /class="lp-industries" role="region" aria-label="Industries" tabindex="0"/i);
  assert.match(html, /<link rel="canonical" href="https:\/\/clearcheck-malta\.nicgauci\.chatgpt\.site\/?"/);
});

test("robots, sitemap and canonical links describe only the public pages", async () => {
  const robots = await (await render("/robots.txt")).text();
  for (const path of ["/account", "/workspace", "/screening", "/api/"]) assert.match(robots, new RegExp(`Disallow: ${path.replace("/", "\\/")}`));
  assert.match(robots, new RegExp(`Sitemap: ${defaultSiteUrl}/sitemap.xml`));
  const sitemap = await (await render("/sitemap.xml")).text();
  for (const path of ["/sample", "/providers", "/security", "/privacy", "/terms", "/cookies"]) assert.ok(sitemap.includes(`<loc>${defaultSiteUrl}${path}</loc>`), path);
  assert.doesNotMatch(sitemap, /\/account|\/workspace|\/screening/);
  for (const [path, title] of [["/login", "Log in — Tracevia"], ["/sample", "Sample screening result — Tracevia"], ["/privacy", "Privacy notice — Tracevia"]]) {
    const html = await (await render(path)).text();
    assert.ok(html.includes(`<link rel="canonical" href="${defaultSiteUrl}${path}"`), path);
    assert.ok(html.includes(`<title>${title}</title>`), path);
  }
});

test("site URL uses APP_URL only when it is a valid HTTPS or local origin", () => {
  assert.equal(siteUrl("https://tracevia.example/some/path"), "https://tracevia.example");
  assert.equal(siteUrl("http://localhost:3000"), "http://localhost:3000");
  assert.equal(siteUrl("http://tracevia.example"), defaultSiteUrl);
  assert.equal(siteUrl("not a url"), defaultSiteUrl);
  assert.equal(siteUrl(""), defaultSiteUrl);
});

function runHeadScript({ path = "/", search = "", storage = {} } = {}) {
  const replaced = [], keys = Object.keys(storage);
  const localStorage = { get length() { return keys.length }, key: index => keys[index] ?? null, getItem: key => storage[key] ?? null };
  const document = { documentElement: { dataset: {}, style: {} } };
  new Function("document", "location", "localStorage", "matchMedia", headScript)(document, { pathname: path, search, replace: url => replaced.push(url) }, localStorage, () => ({ matches: false }));
  return { replaced, theme: document.documentElement.dataset.theme, cookieNotice: document.documentElement.dataset.cookieNotice };
}

test("the head script applies the theme and redirects only signed-in visitors on the homepage", () => {
  const session = expiresAt => ({ "sb-abc123-auth-token": JSON.stringify({ access_token: "token", expires_at: expiresAt }) });
  const future = Math.floor(Date.now() / 1000) + 3600, past = Math.floor(Date.now() / 1000) - 60;
  assert.deepEqual(runHeadScript({ storage: session(future) }).replaced, ["/account"]);
  assert.deepEqual(runHeadScript({ storage: session(past) }).replaced, []);
  assert.deepEqual(runHeadScript({ path: "/privacy", storage: session(future) }).replaced, []);
  assert.deepEqual(runHeadScript({ storage: { "unrelated-key": "{}" } }).replaced, []);
  assert.deepEqual(runHeadScript({ search: "?screening=abc" }).replaced, ["/screening?screening=abc"]);
  assert.equal(runHeadScript({ storage: { "tracevia-theme": "dark" } }).theme, "dark");
  assert.equal(runHeadScript({ storage: { "clearcheck-theme": "dark" } }).theme, "dark", "theme saved before the rename still applies");
  assert.equal(runHeadScript({ storage: { "tracevia-theme": "light", "clearcheck-theme": "dark" } }).theme, "light", "the new key wins");
  assert.equal(runHeadScript().theme, "light");
});

function fakeAdmin({ userCount = 0, organisationCount = 0, countError = null, insertError = null } = {}) {
  const inserts = [], filters = [];
  let queries = 0;
  return {
    inserts, filters,
    from(table) {
      assert.equal(table, "audit_events");
      return {
        select() {
          const count = queries++ === 0 ? userCount : organisationCount, applied = [];
          filters.push(applied);
          const query = { eq: (column, value) => (applied.push([column, value]), query), gte: (column, value) => (applied.push([column, value]), Promise.resolve({ count, error: countError })) };
          return query;
        },
        insert(row) { inserts.push(row); return Promise.resolve({ error: insertError }) },
      };
    },
  };
}

const reservation = { organisationId: "org-1", userId: "user-1", screeningId: "screening-1", now: new Date("2026-11-26T10:00:00Z") };

test("every page server-renders the cookie notice, and the head script hides it once dismissed", async () => {
  for (const path of ["/", "/login", "/privacy"]) {
    const html = await (await render(path)).text();
    assert.match(html, /<section class="cookieNotice" aria-label="Cookie notice">/, path);
    assert.match(html, /class="cookieNotice"[\s\S]*?<a href="\/cookies">Cookie details<\/a><button type="button">Got it<\/button>/, path);
  }
  assert.equal(runHeadScript().cookieNotice, undefined);
  assert.equal(runHeadScript({ path: "/privacy", storage: { [cookieNoticeKey]: "1" } }).cookieNotice, "seen");
  const css = await read("../app/globals.css");
  assert.ok(css.includes(`html[data-cookie-notice="seen"] .cookieNotice{display:none}`));
  assert.match(css, /@media print\{\.cookieNotice\{display:none\}\}/);
  const component = await read("../app/CookieNotice.tsx");
  assert.match(component, /localStorage\.setItem\(cookieNoticeKey, "1"\)/);
  assert.match(component, /dataset\.cookieNotice = "seen"/);
  const policy = await (await render("/cookies")).text();
  assert.match(policy, /Cookie notice\.<\/strong> When you dismiss the cookie notice/);
  assert.match(policy, /Team invitations\.<\/strong>/);
});

test("adverse-media searches are recorded without subject data while under the limits", async () => {
  const admin = fakeAdmin({ userCount: adverseMediaLimits.perUserPerMinute - 1, organisationCount: adverseMediaLimits.perOrganisationPerHour - 1 });
  assert.equal(await reserveAdverseMediaSearch(admin, reservation), "ok");
  assert.deepEqual(admin.inserts, [{ organisation_id: "org-1", actor_user_id: "user-1", event_type: adverseMediaEvent, entity_type: "screening", entity_id: "screening-1", metadata: { provider: "brave" } }]);
  assert.deepEqual(admin.filters[0], [["actor_user_id", "user-1"], ["event_type", adverseMediaEvent], ["created_at", "2026-11-26T09:59:00.000Z"]]);
  assert.deepEqual(admin.filters[1], [["organisation_id", "org-1"], ["event_type", adverseMediaEvent], ["created_at", "2026-11-26T09:00:00.000Z"]]);
});

test("adverse-media searches stop at either limit and fail closed on audit errors", async () => {
  for (const counts of [{ userCount: adverseMediaLimits.perUserPerMinute }, { organisationCount: adverseMediaLimits.perOrganisationPerHour }]) {
    const admin = fakeAdmin(counts);
    assert.equal(await reserveAdverseMediaSearch(admin, reservation), "limited");
    assert.equal(admin.inserts.length, 0);
  }
  assert.equal(await reserveAdverseMediaSearch(fakeAdmin({ countError: { message: "down" } }), reservation), "error");
  assert.equal(await reserveAdverseMediaSearch(fakeAdmin({ insertError: { message: "denied" } }), reservation), "error");
  assert.equal(quotaExceeded({ userLastMinute: 0, organisationLastHour: 0 }), false);
});

test("the adverse-media route reserves quota before calling the provider", async () => {
  const route = await read("../app/api/screen/adverse-media/route.ts");
  assert.ok(route.indexOf("reserveAdverseMediaSearch(") > 0);
  assert.ok(route.indexOf("reserveAdverseMediaSearch(") < route.indexOf("searchAdverseMedia(screening"));
  assert.match(route, /quota === "limited"\) return respond\(\{ status: "limited" \}, 429\)/);
  const panel = await read("../app/screening/AdverseMediaPanel.tsx");
  assert.match(panel, /adverseMedia\.status==="limited"/);
});

test("signup shows each password rule's state as text, not colour alone", async () => {
  const html = await (await render("/register")).text();
  assert.match(html, /TRACEVIA WORKSPACE/);
  assert.match(html, /<ul class="passwordChecks" aria-label="Password requirements"/);
  for (const rule of ["At least 8 characters", "Upper and lowercase letters", "Number and symbol", "Passwords match"]) {
    assert.match(html, new RegExp(`<span aria-hidden="true">○</span> (<!-- -->)?${rule}<span class="sr-only">: not met</span>`), rule);
  }
  assert.doesNotMatch(html, /✓ At least 8 characters/);
});

test("the old product name is not shown in the interface", async () => {
  for (const path of ["../app/AuthScreen.tsx", "../app/error.tsx", "../app/workspace/page.tsx"]) {
    assert.doesNotMatch(await read(path), /CLEARCHECK|ClearCheck/, path);
  }
});

test("stylesheet keeps body text at 12px or more and labels at 11px or more", async () => {
  const css = (await read("../app/globals.css")).replace(/\/\*[\s\S]*?\*\//g, "");
  const sizes = [...css.matchAll(/font(?:-size)?:[^;}]*?(\d+(?:\.\d+)?)px/g)].map(match => +match[1]);
  assert.ok(sizes.length > 100);
  assert.deepEqual(sizes.filter(size => size < 11), []);
});

test("the public sample mirrors the saved-result layout and ends with a signup prompt", async () => {
  const html = await (await render("/sample")).text();
  assert.match(html, /<section class="resultHero potential">/);
  assert.match(html, /SAMPLE SCREENING RESULT/);
  assert.match(html, /Fictional records\. No screening was run and no credit is used\./);
  assert.match(html, /<div class="sourceReport">/);
  assert.match(html, /<section class="sampleCta">[\s\S]*?href="\/register"/);
  const css = await read("../app/globals.css");
  assert.match(css, /html\[data-theme="dark"\] body \.findingsSection \.match\{[^}]*background:#2a1f1a/);
});

test("the overview leads with matches to review and uses distinct names for client reviews", async () => {
  const [account, shell, workspace] = await Promise.all([readArea("account"), read("../app/WorkspaceShell.tsx"), read("../app/workspace/page.tsx")]);
  assert.match(account, /from\("screenings"\)\.select\("id",\{count:"exact",head:true\}\)\.eq\("organisation_id",orgId\)\.eq\("risk_state","review"\)\.eq\("review_status","unreviewed"\)/);
  assert.match(account, /<small>Matches to review<\/small>/);
  assert.match(account, /function showMatchesToReview\(\)\{resetScreeningFilters\(\);setScreeningStatus\("review"\);setReviewStatus\("unreviewed"\);selectTab\("screenings"\)\}/);
  assert.ok(account.indexOf("{sourceHealthPanel}<div className=\"dashboardStats\">") > 0, "source status sits above the stats");
  assert.doesNotMatch(account, /PDF REPORTS/);
  assert.match(shell, /label:"Client reviews"/);
  assert.match(workspace, /monitoring:"Client reviews due"/);
  assert.match(workspace, /className="dashboardStats workspaceStats"/);
  assert.doesNotMatch(shell + workspace, /"Reviews due"/);
});
