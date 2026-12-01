# Tracevia

Tracevia is a private-beta AML screening and KYC workspace for Malta and the EU. It screens people and businesses against official sanctions and court-order sources, and keeps each client's KYC file: onboarding details, owners, documents, risk assessment, approval and review dates. It also records source coverage, potential matches, human-review evidence, credits, payments and audit reports for an organisation.

## Local development

Requirements: Node.js 22.13 or newer and a Supabase project with the repository migrations applied.

1. Copy `.env.example` to `.env.local` and provide test credentials.
2. Run `npm install`.
3. Run `npm run dev`.
4. Run `npm test` before committing.

Stripe live keys are rejected unless `ALLOW_LIVE_STRIPE=true`. Do not enable that flag until every item in `docs/launch-gates.md` is approved.

## Styles

`app/globals.css` ends with an **App design layer** section that defines shared colour and type tokens (`--app-*`) for both themes. Put new or changed styles there and use the tokens instead of separate light and dark colours. The older rules above it still work but are layered; move a rule into the design layer when you change it. The workspace screens' own `--ws-*` tokens point at the shared ones.

## Official EU sanctions sources

EU screening requires two regularly refreshed snapshots: the European Commission Consolidated Financial Sanctions List and a generic extraction of named designations from recent restrictive-measures implementing regulations in the EU Publications Office Cellar. Obtain a dedicated crawler token through the Commission Financial Sanctions Files service and store it as the Supabase Edge Function secret `EU_FSF_CRAWLER_TOKEN`. Deploy the `sync-eu-sanctions` function and configure the existing scheduled sync; `npm run sources:sync-eu-journal` can refresh the Cellar snapshot manually. The latest successfully downloaded and validated snapshot remains usable regardless of elapsed time. If either snapshot is missing, marked failed or fails validation, Tracevia marks the EU check and overall screening incomplete.

## Governance

- `docs/source-register.md`: licensing and source approval status.
- `docs/privacy-rights-procedure.md`: access, correction and deletion workflow.
- `docs/backup-and-recovery.md`: production backup and restore-test procedure.
- `docs/launch-gates.md`: mandatory legal, security, data and payment approvals.

The in-product legal pages are operational drafts. A Malta-qualified lawyer and privacy professional must approve the final service before public launch.

## Signup email confirmation

Enable **Confirm email** in the Supabase Auth email provider settings. Add the app's exact confirmation URL (for local development, `http://localhost:3000/check-email?confirm=1`) to Auth's allowed redirect URLs. Add the corresponding URL for each deployed environment. The Supabase signup template should use its standard confirmation link (`{{ .ConfirmationURL }}`). Configure SMTP for delivery to users outside the Supabase project team.


## Releasing the incomplete-screening credit policy

Apply `20261112011435_waive_incomplete_screening_credits.sql` before deploying the matching application release. The screening endpoint requires the new database function and returns a no-charge availability error if the function is missing. Run `tests/screening-credits-database.sql` against a disposable test database after migrations, then exercise the billing and screening UI using test data. The migration preserves historical screening charges.

### Local adverse-media pilot

Set `BRAVE_SEARCH_API_KEY` and `ENABLE_ADVERSE_MEDIA=true` in `.env.local` and restart the dev server. Run a new screening with a synthetic name to test it. The provider receives the saved subject name and fixed search terms. Article results are displayed in the current view only. Reopening your saved screening runs a fresh search. Official results, credits and PDFs continue to use the existing screening flow. Leave the feature disabled for customers until the provider's terms and the privacy disclosures cover the planned use.

### Hosted adverse-media search

In the site's runtime environment, add `BRAVE_SEARCH_API_KEY` as a secret and set `ENABLE_ADVERSE_MEDIA=true`. Deploy a version containing `/api/screen/adverse-media` after saving both entries. With the hosted site signed in, open a synthetic screening you created and check **Adverse media** for web results or an explicit no-results message. The manual links are available if the search provider is unavailable.

Each automatic search is recorded as a `screening.adverse_media_search` audit event (screening id only, never the name or results). Searches stop at 10 per user per minute and 120 per organisation per hour (`app/lib/adverse-media-quota.ts`); over the limit, reviewers see a limit message and the manual links.

## Security headers and site URL

`worker/security-headers.ts` adds HSTS, `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer` and a Permissions-Policy to every response. HTML documents also get a Content-Security-Policy with a fresh script nonce per request. vinext applies the nonce to its own scripts, and the root layout reads `x-nonce` for the inline theme script. Any new inline `<script>` must use that nonce. The CSP is skipped in `npm run dev` because Vite's dev client injects scripts without one.

Canonical links, `robots.txt` and `sitemap.xml` use `APP_URL` (`app/lib/site-url.ts`). Update `APP_URL` in the hosted runtime settings when the site moves to a custom domain.

## Deploying to Cloudflare

The app builds to a Cloudflare Worker described by `wrangler.jsonc`.

**Use the Workers Paid plan ($5 a month).** The free plan allows 10 ms of CPU time per request.
Reading the UN list alone takes 10–15 ms per screening (measured on 2026-12-01: 2.2 MB, 733
individuals and 275 entities), before the EU list is parsed. Over the limit, the Worker fails with
error 1102. The paid plan allows 30 s by default. Waiting on network requests does not count.
See Cloudflare's [Workers limits](https://developers.cloudflare.com/workers/platform/limits/).

1. **Once:** create a Cloudflare account and run `npx wrangler login`.
2. **Public values:** the build includes `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` from your environment or `.env.local`. Make sure they are the production Supabase project's values before deploying. Every other setting is read when the site runs.
3. **Runtime settings, once:** add each with `npx wrangler secret put NAME`. Secrets are encrypted and kept across deploys.
   - `SUPABASE_SECRET_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`
   - `APP_URL`: the site's address, for example `https://tracevia.com.mt`
   - Optional: `STRIPE_PRICE_SINGLE`, `STRIPE_PRICE_BUNDLE_20`, `STRIPE_PRICE_MONTHLY_100`, `ENABLE_ADVERSE_MEDIA` with `BRAVE_SEARCH_API_KEY`
   - Leave `ALLOW_LIVE_STRIPE` and `TRACEVIA_LEGAL_IDENTITY_COMPLETE` unset until every item in `docs/launch-gates.md` is approved. The earlier name `CLEARCHECK_LEGAL_IDENTITY_COMPLETE` is still accepted.
4. **Deploy:** run `npm run deploy`. The first deploy prints a `…workers.dev` address.
5. **Domain:** once the domain uses Cloudflare's nameservers, add it under **Workers → tracevia → Settings → Domains & Routes**, or uncomment `routes` in `wrangler.jsonc`.
6. **Outside services:** add the new address to Supabase Auth (Site URL and redirect URLs, including `/check-email?confirm=1`, `/reset-password` and `/join`). Add a Stripe webhook endpoint for it, then save that endpoint's signing secret as `STRIPE_WEBHOOK_SECRET`.
   - Endpoint: `https://<domain>/api/billing/webhook`. Send these events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`, `invoice.paid`, `invoice.payment_failed`, `customer.subscription.updated` and `customer.subscription.deleted`.
   - Credits come from `checkout.session.completed` when paid (one-time plans), `checkout.session.async_payment_succeeded` (delayed payment methods) and `invoice.paid` (each subscription month). The success page grants the same purchase under the same reference, so whichever arrives first wins and the other is a no-op. `tests/billing-events.test.mjs` covers each case.
   - Subscription status and period end are stored but not shown anywhere yet. Events are applied in arrival order, so an older `customer.subscription.updated` arriving late can overwrite a newer status; read the subscription from Stripe before relying on that column.

To keep the site private until launch, put it behind **Cloudflare Zero Trust → Access** and allow only invited email addresses.

`EU_FSF_CRAWLER_TOKEN` and `SOURCE_SYNC_SECRET` belong to the Supabase Edge Function, not the Worker.

### ChatGPT Sites (until it is retired)

`.openai/hosting.json` and `build/sites-vite-plugin.ts` package the build for the earlier ChatGPT Sites deployment. Remove both when that site is switched off.
