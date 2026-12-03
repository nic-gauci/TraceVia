---
name: run-tracevia
description: Build, run, test and drive the Tracevia web app. Use when asked to start Tracevia or its dev server, run its tests, take a screenshot of a page (homepage, login, account, screening result, client workspace, risk assessment), check a UI change in a browser, or exercise signed-in screens without a real account.
---

Tracevia is a Next.js app served by vinext (Vite plus the Cloudflare Workers runtime). Start the
dev server on port 3210, then drive it with `.claude/skills/run-tracevia/driver.mjs`: headless
Chrome through playwright-core, one command per page, a screenshot every time. `--signed-in` fakes
a logged-in workspace owner inside the browser, so signed-in screens work without an account and
nothing reaches the real Supabase project. Paths are relative to the repo root.

Verified on macOS with Node 25.8 and Google Chrome. Linux was not tried.

## Prerequisites

- Node 22.13 or newer (`engines` in `package.json`), dependencies installed (`node_modules`).
- Google Chrome. The driver finds it at the macOS path or `/usr/bin/google-chrome`; override with `CHROME_PATH`.
- `.env.local` with the Supabase values (`.env.example` lists them). Never print its contents.
- Playwright for the driver, once, outside the repo so `package.json` stays untouched:

```bash
npm install --prefix "$HOME/.cache/tracevia-driver" playwright-core@1.65.1
```

## Run (agent path)

Start the dev server in the background, by port, with the log outside the repo:

```bash
lsof -ti tcp:3210 -sTCP:LISTEN | xargs kill 2>/dev/null
npm run dev -- --port 3210 > /tmp/tracevia-dev.log 2>&1 &
for i in $(seq 90); do curl -sf -o /dev/null http://localhost:3210/login && echo ready && break; sleep 1; done
```

Drive it. Each run prints the screenshot path, final URL, title and console errors:

```bash
# Public page
node .claude/skills/run-tracevia/driver.mjs / --expect "Sanctions screening"

# Signed-in flow: run a screening and land on the result page
node .claude/skills/run-tracevia/driver.mjs /screening --signed-in --step "fill:Full legal name=Example Harbour Trading" --step "click:Run screening" --step "wait-for:Screening result" --expect "Example Harbour Trading" --full --out /tmp/tracevia-shots/run-screening.png

# Client file risk tab, dark theme, filling the form
node .claude/skills/run-tracevia/driver.mjs "/workspace?client=cl-1&tab=risk" --signed-in --theme dark --full --step "fill:Geography score=2" --step "fill:Product / service score=1" --step "fill:Delivery channel score=1" --step "fill:Ownership / activity score=2" --step "check:Politically exposed person" --expect "raised from low by" --out /tmp/tracevia-shots/risk-tab-dark.png
```

Screenshots default to `$TMPDIR/tracevia-shots/<path>-<theme>.png`. Open the file and look at it.
Exit code 0 means loaded, steps done and expected text visible. 1 means a step failed, the
`--expect` text was missing or the page threw. 2 means a usage or setup problem.

| option | effect |
|---|---|
| `--signed-in` | Fake owner session plus demo data (see below) |
| `--role owner\|admin\|reviewer\|member` | Role for `--signed-in` (default `owner`) |
| `--theme light\|dark` | Sets `tracevia-theme` before load (default `light`) |
| `--size 1440x900` / `--full` | Viewport / full-page capture |
| `--scale 2` | Device pixel ratio: `--size 540x960 --scale 2` gives a sharp 1080×1920 phone capture |
| `--out file.png` | Screenshot path |
| `--expect "text"` | Fail unless the text is visible at the end |
| `--step fill:<label>=<value>` | Fill the input with that accessible label (substring) |
| `--step check:<label>` | Tick a checkbox by label |
| `--step click:<text>` | Click the button, link or labelled control (e.g. a `<summary aria-label>`) with that name. Names match as a substring; `click:=Review` matches exactly |
| `--step hover:<text>` | Hover the button or link with that name |
| `--step wait-for:<text>` / `wait:<ms>` | Wait for text (30 s) / fixed time |
| `--step reload` | Reload the page, keeping localStorage (checks saved preferences) |
| `--step scroll:<y>` | Scroll the window to that pixel offset (checks sticky parts) |
| `--step shot:<file>` | Extra screenshot at that point |

With `--signed-in`, the browser answers every request to the Supabase URL from `.env.local`
(auth, profiles, membership, screenings, ledger and so on) plus `/api/health`, `/api/clients`,
`/api/team`, `/api/client-templates`, `/api/retention`, `/api/reviews`, `/api/screen` and
`/api/screen/adverse-media` with fictional data: workspace "Demo Compliance Ltd", 5 screenings
(`scr-0`…`scr-4`), clients `cl-1`…`cl-3`. `cl-1` has a PEP assessment, a confirmed-match
screening and two relationships: a beneficial owner with a reviewed screening linked (`scr-p1`) and a business shareholder not yet screened. Running a screening returns `scr-new` and no credit is used. The server never sees
these requests. Server-side routes called with that token still fail for real, so test server
logic with curl or direct invocation instead.

Server checks with curl. Health uses the live public sources and is cached for 5 minutes. A signed-in
route answers 401 without a token:

```bash
curl -s -o /tmp/tracevia-health.json -w "health: HTTP %{http_code} in %{time_total}s\n" http://localhost:3210/api/health
curl -s -w "  <- HTTP %{http_code}\n" -X POST -H "Content-Type: application/json" -d '{"screeningId":"00000000-0000-0000-0000-000000000000"}' http://localhost:3210/api/screen/adverse-media
```

Server logs, including `tracevia.source_check_failed` and `tracevia.adverse_media_failed`
warnings, are in `/tmp/tracevia-dev.log`. Stop the server by port:

```bash
lsof -ti tcp:3210 -sTCP:LISTEN | xargs kill
```

## Direct invocation

Library files with no relative imports (`app/lib/clients.ts`, `app/lib/adverse-media.ts`) run
straight from TypeScript, as the tests do:

```bash
node --experimental-strip-types --no-warnings -e 'import("./app/lib/clients.ts").then(m=>{const r=m.calculateRisk([1,1,1,1],[25,25,25,25],["pep"],"2026-11-28");console.log(r.score,r.level,r.nextReviewDue)})'
```

That prints `20 very_high 2027-05-28`.

## Run (human path)

`npm run dev` serves on http://localhost:3000. Signing in needs a real account in the Supabase
project from `.env.local`. Stop with Ctrl-C.

## Test

```bash
npm run lint
npm run typecheck
npm test
```

`npm test` builds the Worker (`dist/`), then runs `tests/*.test.mjs` (88 pass) with Supabase
stubbed, so no real project is needed. CI (`.github/workflows/ci.yml`) runs the same three steps
with placeholder Supabase values.

## Gotchas

- **A new import added before its file exists stays broken.** Vite caches the failed lookup and
  shows "Failed to load url ./home.css … Does the file exist?" even after you create the file.
  Restart the dev server.
- **`/` redirects to `/account` when a session is in localStorage** (the head script in
  `app/lib/head-script.ts`). Screenshot the homepage without `--signed-in`.
- **The first `/api/health` after a restart can take about 20 s.** The UN list is a 2.2 MB file behind a
  redirect. Until it returns, the homepage badge says "Checking sources". `--signed-in` stubs health.
- **`networkidle` can stall on result pages** that talk to the real backend. The driver waits for
  `load`, then at most 8 s for idle, so use `wait-for:` for anything that arrives later.
- **Port 3000 is usually the user's own dev server.** Use 3210 and kill by port, never with `pkill -f`.
- **The driver's stubs must match the API shapes.** When `/api/team` lacked `invitations`, the Settings
  tab crashed with "Cannot read properties of undefined (reading 'length')" in `TeamSettings`.
  Update the stub in `driver.mjs` when a route's response changes.
- **Playwright's own Chromium won't start here.** The cached build is 1217 and playwright-core 1.65.1
  wants 1255, so the driver uses the system Chrome.
- **macOS has no `timeout` command.** Use the `for i in $(seq …)` loop above.
- **Keep logs out of the repo.** A dev log written to the repo root shows up as an untracked `dev.log`.
- **ESLint ignores `.claude/`**, so `npm run lint` doesn't check the driver.

## Troubleshooting

- **`playwright-core not found`**: run the one-time `npm install --prefix …` above.
- **`--signed-in needs NEXT_PUBLIC_SUPABASE_URL`**: run from the repo root with `.env.local` present.
- **`(eval): command not found: timeout`**: you're on macOS. Use the readiness loop above.
- **Error overlay "Failed to load url … Does the file exist?"**: restart the dev server.
