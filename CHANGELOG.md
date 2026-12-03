# Changelog

What changed in Tracevia (named ClearCheck until November 2026), newest first.
Earlier entries are reconstructed from the git history; some older commits only carried a
one-line message, so those entries are as short as the message was. Add a new dated section
whenever a change is committed.

## 2026-12-04: Phone-sized captures from the run-tracevia driver

- `.claude/skills/run-tracevia/driver.mjs` takes `--scale` (device pixel ratio), so
  `--size 540x960 --scale 2` gives a sharp 1080×1920 capture of the mobile layout. Used for the
  vertical /brag video.

## 2026-12-03: Launch video output kept out of Git

- `.gitignore` excludes `brag-output*/`, where the /brag launch video, poster, plan and share copy
  are written (about 210 MB with the frames used to build it).

## 2026-12-02: Owner and director screenings belong in the client file

KYC
- **Screen** on a connected person or business now links the result into the client file under
  that relationship (it previously went only to screening history).
- Approval needs the latest screening of every recorded relationship to be complete and resolved
  (false positive or no match), as well as the client's own. Unresolved findings on any linked
  screening still block approval, even when a later screening of the same party is clean.
- Owner screenings never count as the client's own: the client's latest-screening requirement,
  the screening recorded with a risk assessment, and the "screening on file" all use only the
  client's screenings.
- Client details: each relationship shows its screening status (Not screened, Screening needs
  review, Screening incomplete, Finding to resolve, Screened and reviewed), a link to its latest
  report, and **Screen** or **Screen again**.
- Screenings tab: a "For" column says whether each screening is for this client or for a
  beneficial owner, director and so on.
- Review & decision checklist: "Client’s latest screening complete and reviewed", plus
  "Connected people and businesses screened and reviewed (1 of 2)".
- Clients approved before this keep their stage; the new rule applies at their next approval.

Database (new migration, applied to the Supabase project on 2026-12-02 through the SQL Editor, so
not in Supabase's migration history)
- `supabase/migrations/20261202120000_client_party_screenings.sql`: adds
  `client_screenings.party_item_id`, checks party links (relationship on this client, matching
  person or business type), and extends the approval guard. A client's type can still not change
  once its own screenings are linked; party screenings no longer block that.
- `tests/party-screenings-database.test.mjs` runs it in PGlite. Five of its six tests fail without
  the migration.

## 2026-12-01: Removed unused styles from the old homepage

- `app/globals.css` lost 146 rules (159 KB → 147 KB) for 47 class names that no page uses since
  the homepage redesign: the old hero, platform, coverage, industries, pricing and footer
  sections, and some earlier account and checkout layouts.
- Removed with a script that drops only selectors naming an unused class. `:is()` and `:where()`
  groups were left as written, because removing an entry can lower a group's specificity and
  change which rule wins; a first attempt that did this turned dashboard panels light in dark mode.
- Checked with 32 screenshots before and after (16 pages and states, light and dark, desktop and
  mobile, signed in and out): identical apart from the source-check time.

## 2026-12-01: Hosting and UN source notes

- README: Cloudflare hosting needs the Workers Paid plan. The free plan's 10 ms CPU limit per
  request is less than the 10–15 ms it takes to read the UN list for one screening.
- Checked the UN consolidated list on 2026-12-01: same schema (`sc-sanctions.xsd`), 733
  individuals and 275 entities, generated that day. No announced format change was found. The
  record-count guard added earlier today catches one if it happens.

## 2026-12-01: Two-workspace isolation tests; admins can no longer take over a workspace

Security (new migration, applied to the Supabase project on 2026-12-02 by pasting it into the SQL
Editor, so it is not recorded in Supabase's migration history)
- `supabase/migrations/20261201120000_close_direct_membership_and_review_writes.sql`.
- Signed-in users could write two tables directly through the Supabase API, skipping the server
  functions that enforce the rules and write the audit trail. The app never used either path:
  - `organisation_members`: an admin could add a second owner, demote the owner, promote
    themselves or remove members, bypassing "only the owner can…" in `team_workspace_action`.
  - `screenings`: a reviewer could change a screening's risk state, status or review notes
    without the audited review function.
- The migration drops those write policies and revokes the direct writes. Reads, and the direct
  saves the account page makes (profile, workspace name, retention, privacy requests), are
  unchanged.

Tests
- `tests/tenant-isolation-database.test.mjs` runs every migration in PGlite, seeds two
  workspaces and checks, as signed-in users:
  - every public table has row-level security;
  - every table with an `organisation_id` column (found automatically, so new tables are
    covered) shows no rows of the other workspace; outsiders and anonymous visitors see none;
  - no inserts or renames into the other workspace;
  - the two escalations above are refused, and the account page's own saves still work.
- `tests/helpers/database.mjs` has a `fullDatabase()` helper that applies every migration, with a
  stand-in for `pg_cron`.
- Still to do for the launch gate: the same checks against the real Supabase project, and the
  Supabase Security and Performance Advisors.

## 2026-12-01: A failed subscription payment no longer blocks the credits when it is later paid

Fixed
- Every Stripe invoice event used the reference `invoice:<id>`, and the database keeps only the
  first event per reference. When a monthly payment failed (`invoice.payment_failed`) and Stripe's
  retry later collected it (`invoice.paid`), the paid event was dropped as a duplicate: the
  customer paid and received no credits. `invoice.payment_succeeded` arriving before
  `invoice.paid` did the same. Only an event that grants credits now uses the invoice reference
  (`app/lib/billing-events.ts`), as checkout events already did.

Tests
- New `tests/billing-events.test.mjs` covers the payment cases in the launch gate: one-time card
  payment, duplicate delivery, cancelled or expired checkout, delayed payments that succeed or
  fail, subscription start, monthly renewals, a failed renewal later collected, other invoice
  events, older invoice payloads, cancellation, and the webhook signature check (tampered body,
  wrong secret, replays older than five minutes).
- These check the decisions in code. A run against Stripe test mode with the Stripe CLI is still
  needed for the launch gate, as is webhook failure alerting.

Docs
- README lists the webhook endpoint and the eight events it must receive, which event grants
  credits, and that subscription status can be overwritten by events that arrive out of order.

## 2026-12-01: Presented as an AML screening and KYC workspace

The public site described Tracevia as sanctions screening only, although the client workspace
already handles KYC. The wording now covers both, without claiming PEP data or identity checks.

Homepage
- Headline "AML screening and KYC in one workspace". The intro names the KYC file: onboarding
  details, owners, documents, risk assessment and next review date.
- The facts row shows "KYC client files" in place of "Source-by-source status", which stays in
  the Platform cards.
- New "KYC client files" section (`#kyc`) after Platform, with six cards: onboarding templates,
  ownership, documents with expiry dates, risk assessment, four-eyes approval and review dates.
  "KYC" added to the header navigation, desktop and mobile.
- Industries: "AML screening and KYC for teams with AML obligations". The note now says Tracevia
  has no PEP data or identity-document verification, and that PEP status found elsewhere can be
  recorded in the risk assessment (it used to say there was no AML risk assessment, which is no
  longer true).

Elsewhere
- Page title and share text: "Tracevia — AML Screening & KYC". The share image reads "AML
  screening · KYC client files · Human review" (`public/og-tracevia.svg`, rendered to PNG with
  Chrome; ImageMagick draws its gradient wrongly).
- Sign-up and log-in panels: "A clearer way to manage AML and KYC", and "KYC client files" in
  place of "Documented reviews". Log-in and sign-up descriptions and the README updated to match.

## 2026-12-01: One way of writing prices; a changed UN file can't pass as "no match"

Prices and payments
- New `app/lib/money.ts` (`formatMoney`) writes amounts one way everywhere: "€129.00" for
  euros, including Stripe's lowercase "eur", and "USD 12.00" style for other currencies.
- Used on the billing tab (plan prices and purchase history), the checkout success page, PDF
  purchase receipts and the public plan prices. Plan cards previously rounded to whole euros.
- Payment statuses in purchase history start with a capital letter ("Paid", not "paid").

UN sanctions
- The UN file normally holds about 730 individuals and 280 entities. If it parses to fewer
  than 100 individuals or 20 entities, its format has probably changed: screening now marks the
  UN source incomplete instead of reporting no match, and the health check reports the UN list
  as unavailable. The minimums are in `UN_MIN_RECORDS` in `app/lib/un-sanctions.ts`.

Housekeeping
- Removed `ui improvements.xlsx` from the repository.

## 2026-11-29: Homepage photo scene and photo backgrounds on the sign-in screens

Homepage
- New hero modelled on a reference design: a full-bleed photo of Valletta's fortifications
  across the harbour at golden hour (Dawid Tkocz on Unsplash, Unsplash License), served as
  1600px and 2400px WebP in `public/images/`.
- The headline sits on the darkened water, with "Create an account · 25 beta credits" on the
  right and "View a sample screening" under it. A row of four facts runs along the bottom:
  EU and UN sanctions, Malta court orders, source-by-source status, 25 beta credits.
- A code-drawn bracket frames the bastions, with a label beside it showing the live source
  status ("Official sources available").
- The header floats over the photo with light text.
- The hero's "Create an account" button follows the theme: sand in light mode, off-white in
  dark mode.
- The rest of the page keeps its content and section order, with a design pass:
  - One left edge (120px at desktop) shared by the header, sections and footer, and spacing
    on a 4px grid.
  - Removed the glow rings, gradient washes and per-source coloured badges. Source codes
    (EU, UN, MT, WEB) are now one flat stamped mark, and statuses are a dot with text.
  - Headings capped at weight 600, card text raised from 12px to 14px, no trailing periods on
    headlines. "Teams that need clarity" became "teams with AML obligations", and the pricing
    label reads "Pricing".
  - The example result card shows a short EU / UN / MT list under the match.
  - Removed the lift-on-hover; the hero text fades in once, and not at all with reduced motion.
- Fixed the "Flexible screening" label, which was almost invisible on the pricing band in
  light mode.
- New stylesheet `app/home.css`, scoped under `.lp`. The old homepage rules in
  `app/globals.css` are no longer used and can be removed separately.

Sign-in screens
- The same photo now sits behind log in, sign up, "Forgot password?" and `/reset-password`,
  with the header see-through over it. All four use one component, `app/PhotoBackdrop.tsx`,
  styled by `app/photo-backdrop.css`.
- Sign up: the story panel is a charcoal tint over the photo, and its glow rings are gone.
- Reset screens: fixed the header, which `place-items:center` had squeezed into a strip in the
  middle of the page.

Screening result page (and the sample result, which shares its layout)
- Removed the glow rings and radial washes from the charcoal band and the page behind the
  cards.
- Source codes (EU, UN, MT) use the homepage's flat mark instead of per-source gradient tiles.
- Cards use a hairline instead of drop shadows. The potential-match card loses its orange glow
  but keeps its orange border and pill.
- Source cards no longer lift on hover.
- "Record Review Decision" and saved outcomes are in sentence case.
- Fixed "1 web results to review".
- Styles live in `app/result.css`.

Client file
- The two attention warnings ("review due by … under the latest risk assessment" and "risk
  assessment needs updating") get their own box, one row each, instead of running into the
  status line. An "Open risk assessment" button jumps to that tab and hides once you are on it.
- The status line keeps stage, next review and "Updated … · v2" on one line.
- Form fields show their values in regular weight instead of inheriting the label's bold.
  This applies to every workspace form.
- No drop shadows on "View screenings", "Save client details" or the cards, and no gradient
  wash behind the page. These changes apply to the client file only.
- The empty-list divider and notices inside cards (such as on the Risk assessment tab) span
  the full card width.

Workspace overview, client files and open tasks
- The flat page and hairline cards from the client file now cover every workspace view: no
  gradient wash, no heavy card shadows, and no drop shadow on "Open client onboarding" or
  "+ New client".
- Stage, risk and task pills are in sentence case ("In review", "Very high").
- In dark mode, the "Approved" pill (solid white) and "In review" pill (bright cream) are toned
  down.
- Client names are at weight 600 instead of 750.
- Mobile: the clients table is one card per client (name and "Open file", then type, stage and
  "Review 10 Jan 2028") instead of a table cut off at the Stage column. Stat cards are short
  rows, so the first clients show on the first screen.

Client reviews
- Space between each card's intro text and its table, and the "No expired documents found"
  empty state lines up with the card instead of being indented.

History, Billing and Settings (and the account overview, which shares their layout)
- Same left edge as the workspace pages: the content is no longer a centred 1180px column, so
  titles no longer jump sideways when you move between Clients and History.
- Flat page, hairline panels, no drop shadows on buttons, and no lift on history rows.
- Form fields show their values in regular weight (they had been bold).
- Settings:
  - "Change password" looks like a link.
  - "Invite a colleague" and "Pending invitations" are styled as headings.
  - The role picker and "Remove" share one size.
  - "Review before deletion" sits beside "Retention & privacy rights" instead of leaving an
    empty half-width gap.
  - In dark mode, the "Owner" badge is no longer a solid white pill.
- Styles live in `app/account/account.css`. Billing's own markup is unchanged.

Tests: the homepage tests check the new class names (`lp-final`, `lp-industries`). 94 passing.

## 2026-11-28

- **Collapsible workspace sidebar.** A button on the sidebar edge collapses it to icons, with
  labels on hover or focus. The choice is saved and applied before first paint. Settings uses
  a gear icon (Lucide).
- **Forms close after saving.** Review editors close with the confirmation still visible, the
  history actions menu closes after a choice, and the risk-assessment form and decision notes
  clear. A failed save keeps everything as typed.
- **Client risk assessments.** New bands (low ≤40, medium 41–60, high 61–80, very high 81+).
  Mandatory overrides can only raise a rating: PEP, FATF call for action and law-enforcement
  interest set at least very high; high-risk country, cash-intensive business, no
  beneficial-ownership register, reviewer-verified adverse media or a 5 on any factor set at
  least high.
  - Each assessment records its due-diligence level and a review date: 5 years for low,
    3 for medium, 1 for high, 6 months for very high.
  - Assessments link the latest screening. A later confirmed or escalated review flags the
    client for a new one. The model is labelled `tracevia-risk-model-v2`.
- **Adverse media for companies.** A business is also searched without up to two trailing
  legal forms ("Ltd", "plc"), so articles that omit them are kept. "Pilatus Bank plc" went
  from 2 of 10 results to 10 of 10. The route logs which step failed, never the subject's
  name.
- **run-tracevia skill.** Instructions and a headless-Chrome driver for starting, screenshotting
  and checking the app, with a fake signed-in workspace.

## 2026-11-27

- **UN health check.** The UN list now redirects to a 2.2 MB file that can take 11–23 s, so
  the 15 s timeout reported a healthy source as down.
  - The UN download now gets 45 s.
  - A fast failure is retried once, a failed result is rechecked after 30 s, and each
    failure's reason is logged.
- **Calmer headers.** One 64px header across public and signed-in pages: 14px nav text at
  weight 500, smaller brand mark, quiet theme toggle, and Log in / Log out as text buttons.
  This header was kept from a wider redesign that was otherwise reverted.
- **Cloudflare hosting and CI.** Added `wrangler.jsonc` and `npm run deploy`, documented the
  deploy and secrets, removed unused scaffolding, and added GitHub Actions running lint, type
  check, build and tests.
  - Finished the ClearCheck → Tracevia rename, still reading the old storage keys so users
    keep their theme and invitations.
  - The account and screening pages were split into smaller components with no visual change.

## 2026-11-26: Launch readiness, cookie notice, consolidated UI

- **Security.** A per-request CSP nonce plus HSTS, nosniff, frame and referrer headers.
  Adverse-media searches are rate-limited per user and organisation, and audit-logged.
- **Site.** robots.txt, sitemap and canonical links. Server-rendered pricing. Signed-in
  visitors are redirected early.
- **Interface.**
  - An essential-storage cookie notice, and a cookies page listing all browser storage.
  - Readable password-checklist states and contrast fixes.
  - The sample result mirrors the real result screen.
  - The overview leads with a source status strip and a "Matches to review" stat.
  - Shared titles and stat cards across account and workspace, 14px app body text, and
    dark-mode fixes.
- **Stylesheet.** Removed dead CSS, verified against 172 computed-style captures, and added
  shared colour and type tokens. 76 tests passing.

## 2026-11-12 to 2026-11-23

- Improved screening, account verification and the client workspace (Nov 12–13).
- Polished accessibility, layouts, account recovery and PDF reports (Nov 18).
- Polished workflows and added verified team invitations (Nov 22).
- Several "Update Site source" commits synced the hosted site (Nov 12, 18, 23).

## 2026-08-25 to 2026-08-26

- Improved sanctions source reliability.
- Added persistent light and dark themes, then refined dark-mode contrast.
- Reliability and launch-readiness overhaul.

## 2026-08-01 to 2026-08-05

- Removed the OpenSanctions source.
- Automated daily EU sanctions snapshots.
- Hardened the Stripe billing integration and fixed checkout, the local return flow and
  account billing.
- Hardened screening sources and launch controls, and fixed screening audit compatibility.
- Added an account shortcut to the site headers, and polished the interface and billing flows.

## 2026-07-31: First build (as ClearCheck)

- Built the screening site and connected live official sources: the EU Official Journal and
  sanctions tracker, with freshness safeguards.
- Added Google adverse-media checks, embedded in the screening report, with web intelligence
  collapsible.
- Added the screening homepage, a focused report flow and downloadable AML screening PDF
  reports.
- Redesigned it as a KYC platform and polished the type and homepage cards.
- Added register and login screens with Supabase authentication.
- Built the secure commercial AML screening workspace and updated security dependencies.
