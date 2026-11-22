# ClearCheck user walkthrough and improvement report

Date: 22 November 2026. Target: local development preview. This is a usability review, not a legal compliance certification.

## Scope and method

Walk through the public pages and the signed-in workspace as a person trying to understand and complete real tasks. Inspect existing records and open forms without changing real client decisions, sending email, purchasing plans, or changing credentials. Record the problem first, then fix and recheck it. Preserve existing source snapshots and audit records.

Browser coverage: homepage and pricing; sample potential-match and incomplete modes; login and password recovery; registration; email confirmation; invalid recovery link; privacy, terms, sources, security and cookies; checkout cancellation and missing-reference recovery; dashboard; history search and clearing filters; billing and purchase history; settings; password change; templates; integration availability; new screening person/business and optional details; saved potential-match result, review editor, official matches and automatic adverse-media results; client directory and all seven client sections; reviews due. Additional checks and final results are recorded below.

## Findings to fix

| ID | Priority | Finding and effect | Resolution |
| --- | --- | --- | --- |
| U01 | High | Reviews due uses the directory empty state, saying no clients exist and referring to a New client button that is absent. | Implemented a queue-specific No reviews due state and a useful next step. |
| U02 | High | Older Malta matches display raw `<br>` markup in names and identity numbers. Copy/search links become unusable; a recorded zero score can confuse a reviewer. | Implemented shared plain-text formatting in the result and PDF; copy and evidence search use the searched name for multi-subject records. The historical score remains unchanged, with a zero-score explanation. |
| U03 | High | Reopening a saved report says it is checking every source, suggesting a fresh screening and possible credit charge. | Implemented a separate saved-result loading message explicitly saying no official recheck or credit use. |
| U04 | High | Homepage, source register and integrations describe manual-only adverse media, despite working automatic Brave results. | Updated homepage, source register and integrations. Distinguished fresh web discovery from saved official results and PDFs. |
| U05 | Medium | Approval checklist has missing-field requirements without direct links and uses raw tab keys such as “Open risk.” | Linked missing country/purpose/review date to Client details; used readable section labels and explained the independent approver. |
| U06 | Medium | Review decision defaults to In review regardless of the current client stage; minimum note length is hidden. | Decision starts at the actual saved stage and explains the 20-character reason requirement. |
| U07 | Medium | Archive is buried in a stage dropdown, with no obvious explanation or restore route. | Added an explicit Archive client / Restore client action with an explanation, reason, confirmation and Cancel. Restore returns to In review; existing server permissions and audit logging remain in force. |
| U08 | Medium | Client directory mixes archived records with current work and cannot filter them. | Added server-filtered Active clients, Archived clients and All clients views, with pagination and search using the same scope. |
| U09 | Medium | Tasks, notes, relationships and requests can have blank lists without context; their shared submit label does not say what is being added. | Added contextual empty states and distinct Add task, Save note, Add relationship and Create internal request labels. |
| U10 | Medium | Risk form starts at a low score before the user has assessed any factor and gives no practical score guidance. | Scores start blank; preview waits for all four assessments. Added score/weight instructions and unique accessible names for each factor. |
| U11 | Medium | Billing repeats “Choose plan” for every purchase, with little distinction between a one-off credit and a subscription. | Distinguished Test purchase credit quantities from Start test subscription at the action. |
| U12 | Medium | Dashboard briefly labels all sources unavailable while checking and briefly shows zero counts/empty history. | Added Checking status instead of Unavailable before health arrives; initial history waits for its request and unloaded counts use a dash. |
| U13 | Medium | Client/profile forms show individual and business identifiers together; hidden irrelevant fields increase cognitive load. | Showed individual identifiers for individuals and registration number for businesses; existing details remain preserved. |
| U14 | Low | Long dataset hashes dominate source cards although they are secondary audit details. | Moved full dataset references behind View reference while keeping them available. |
| U15 | Medium | Internal view names, capitalised sentences and generic page descriptions make queues and configuration harder to understand. | Used readable page names and specific descriptions, sentence case in tabs/activity, plain review wording, and prominent save/error feedback. |

| U16 | High | Mobile navigation changes the URL hash without scrolling to Pricing. The menu appears to work but leaves the visitor at the top. | Switched section links to native anchors and added header spacing. Verified the Pricing section reaches approximately 110 pixels from the viewport top at 390 pixels wide. |

## Verification and limits

- Build passes. The application test suite passes 52 tests, including publisher-formatting regressions that preserve original evidence and confidence values.
- The additional TypeScript pass found existing runtime declarations/import-extension issues outside this change. New display-helper optional-field errors were fixed. The final check reports no errors in the changed UI files; existing import-extension and Cloudflare/Deno declarations still prevent a clean repository-wide TypeScript run.
- Browser rechecks: mobile homepage and pricing in dark mode; sources in light mode; 390-pixel widths on homepage, login and sources without horizontal overflow; mobile menu closes after a section selection; pricing reaches its section; password changes from hidden to visible and returns to hidden on reload.
- The signed-in walkthrough before implementation inspected actual saved results, automatic web results and each client section. The Mac locked during implementation. The Mac was then unlocked and signed-in verification resumed successfully; no account credentials were copied or bypassed.
- Existing real client records were not archived, approved or otherwise changed. The archive/restore control reuses the existing version-checked, role-scoped, audit-logged stage action; the full write round trip was then verified on a new synthetic QA file, as recorded below.
- No deployment or Git push was performed.

Operational items requiring separate evidence remain separate: actual inbox flows, live payments, roles in other accounts, a completed upload/download round trip and production deployment. Previous work is documented in `ux-audit-backlog.md`; do not interpret this report as claiming those external operations have been repeated today.

## Screens that did not need a new redesign

History search returned the correct empty state and clearing filters restored the 26 existing checks. Signup clearly separates personal/workspace/security details and requires terms acceptance. Recovery without a valid link offers a new-link route. Checkout without a reference directs the user to purchase history; cancellation explains that no payment was taken. Settings separates profile, organisation, retention and member controls. Document upload explains accepted types and the 5 MB limit, and internal requests explicitly say no email is sent. Public sample modes distinguish potential matches from incomplete coverage. These observations do not imply that emails, payments, uploads or permissions were submitted again today.

## Remaining product constraints

- Client approval requires a different owner/admin from the risk assessor. A workspace with one person cannot approve its own assessment. Team invitations remain disabled; this needs a separate, deliberate team-access implementation rather than weakening approval checks.
- Retention preferences and privacy requests are recorded; automatic deletion is not implemented.
- Automatic web search depends on provider configuration and capacity. It is discovery for human review, not PEP coverage or a complete adverse-media database.
- Email delivery, live payments, other role-specific accounts and document upload/download were not repeated during this usability pass.

## Resumed signed-in verification — completed after unlock

- Reviews due shows **No reviews due**, while the existing client is still present in the directory.
- Active, Archived and All client filters each loaded the appropriate records. An empty archive showed the correct explanation.
- Opened Archive client on the existing file and cancelled without changing it.
- Created **ClearCheck UX QA 20261122**, reference **UX-ARCHIVE-RESTORE-TEST**, without an email or personal identifiers. The blank review date saved as **Not set**.
- Archived the synthetic client (version 2), restored it to **In review** (version 3), and verified the reasons and actor in Notes & activity.
- Created a synthetic follow-up (version 4) and marked it complete (version 5). The workspace task queue then showed no open follow-ups.
- Left the QA file archived (version 6) with its completed task and audit trail retained. The Active list contains only the original client; Archived contains the synthetic file. No real client decisions were changed.
- Risk scores start blank and Record assessment is disabled. Entering 1, 2, 3 and 4 at 25% each produced **50/100 · medium**. No risk assessment was saved.
- The decision dropdown opens at the actual saved stage (**onboarding** on the original file); missing requirements have readable destination labels.
- Reopening a saved potential-match screening explicitly says no new official check or credit charge. Dataset references start collapsed. Older Malta names and identifiers display readable separators instead of `<br>`; multi-subject evidence controls use the searched name. The recorded 0% score is preserved and explained.
- Inspected the directory in light mode and the client/review screens in dark mode. Saved a screenshot at `/tmp/ClearCheck-verified-client-archive.png`.
- Resumed validation: build and all **52 tests passed**. Small copy fixes corrected the singular result count, removed “below” from the restore message and translated old lifecycle-note titles to readable Client decision labels.

## Follow-up implementation and publication work

- Added verified-email team invitations, expiry, revocation, member removal, atomic role changes and explicit workspace selection. Wrong-email, terms, replay, expiry, revocation, role-boundary, suspension and RLS checks run in isolated PostgreSQL as part of the tests.
- The invitation/workspace database migration was applied only after explicit user approval of the hosted database update. No existing memberships were changed by the migration.
- Added a non-destructive retention preview and legal-hold controls locally, with isolated database tests. Its separate migration is **not applied** and automatic deletion remains off: the user asked for help defining the policy scope. The UI explains when that database update is still needed.
- Private document upload/download completed on the synthetic archived QA file. The downloaded PDF matches the original SHA-256 exactly. Fixed misleading Uploading text during downloads.
- The requested test invitation recipient is recorded in the conversation. No invitation email has been sent yet; acceptance and the role-specific browser walkthrough still remain.
- Stripe remains on test credentials. No live payment was made, and no live-payment gate was disabled.
- User then explicitly requested publication of the latest local version to the existing ChatGPT Site. Final deployment details will be recorded after publication succeeds.
