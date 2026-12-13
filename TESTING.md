# Testing plan
Batch 1B static checks: frontend lint and TypeScript check passed; backend Ruff and import checks passed; pip check passed. At Batch 1B no application test cases or service startup had been run. Playwright browser binaries are not installed.

Batch 1C: 42 database test cases passed (actual migration, downgrade/re-upgrade, schema drift, SQLite pragmas, relational constraints, ORM relationships, receipt/reaction integrity, cascades, rollback and persistence). At Batch 1C, no API, WebSocket, browser or deployed-service tests had run.

Batch 1D: 48/48 backend tests passed (including 6 readiness/CORS tests); 2/2 Playwright smoke tests passed using the already-installed Chrome. Next.js production build and live API/UI HTTP checks passed. One upstream OpenTelemetry deprecation warning remains. No authentication, messaging, WebSocket, cross-browser or deployment tests yet.
- Unit/integration: auth, contacts, membership checks, unique direct pair and idempotency.
- Database: foreign keys, duplicate constraints, rollback, migrations and reopen persistence.
- WebSocket: unauthorized/expired connections, scoped routing, typing expiry, reconnect, receipts.
- UI: independently authenticated Alice, Bob, Charlie; direct/group send, reload, status progression.
- Responsive: mobile, tablet, desktop; light/dark contrast and overflow.
- Release: durable storage after restart, no confidential demo data.
CI is planned but not configured. Approval required before creating workflow files or enabling Actions.

## Batch 2A
42 new backend authentication tests passed using isolated migrated SQLite and ASGI HTTP clients. Full backend regression: 90/90 passed, one existing upstream OpenTelemetry deprecation warning.
Covers normalized identifiers, invalid inputs, wrong OTP, atomic duplicates (including concurrency),
hashed token persistence, login/session rotation, separate sessions, invalid and expired tokens,
logout revocation, database reopen, trusted Origin, secure cookie settings and rate-limit bounds.
Live Uvicorn HTTP authentication flow passed against a temporary database; real project DB unchanged.

## Batch 2B
10 new seed tests passed: exact counts, canonical direct pairs, group membership/administrator,
per-recipient chronology, identical repeat snapshot, existing data preservation, collision refusal,
transaction rollback, and authentication of all four seed users.
Actual local migration revision 0001 database seeded and verified twice with no second-run changes.
Full backend suite: 100/100 passed; lint/format passed; existing upstream deprecation warning.

## Batch 2C-2 / 2D
Overlay integrated into restored Windows source. Production Next.js build, lint and TypeScript
passed. Backend 100/100 passed (existing OpenTelemetry deprecation warning). 30/30 Chrome
Playwright tests passed: 5 actual auth journeys using a migrated/seeded disposable database,
25 mocked contract/foundation flows including widths 320,390,640,768,1024,1440 and keyboard.
The first browser run passed all tests but Windows file cleanup failed after server shutdown.
The cleanup handling was corrected and the complete test runner subsequently exited 0.
Run from backend via python -m scripts.auth_ui_smoke with PLAYWRIGHT_BROWSER_CHANNEL=chrome
after building frontend. It does not use or modify the actual local database. Other browser engines
and full messaging runtime are pending. No Playwright browser download required for this run.

## Batch 3A
15 new test cases passed: all 7 endpoints reject anonymous clients; directory privacy and literal
search; contact add/duplicate/remove/directionality; ordered summaries and unread previews;
canonical direct creation, concurrent idempotency, contact removal preserves history, current
membership/visibility boundary, and cross-origin mutation rejection. Tests use isolated migrated
SQLite, not actual demo DB. Full backend regression 115/115 passed, one existing upstream warning; Ruff passed.

## Batch 3B
Four new live Playwright workspace journeys passed: list order, unread and search/preview;
320px mobile selection/back/no overflow; contact add/direct create/remove/persistence; network
error and retry. The full 34-test Chrome suite passed on rerun against a disposable migrated
and seeded DB. Existing 115 backend tests passed. The first 33/34 run had an ambiguous alert
locator, not a failed application response; scope fixed. Windows failure-log encoding corrected.

## Phase 4
14 new backend tests: cursor chronology, persisted sender/recipient history, pending receipt rows, preview updates, replay/conflict/concurrency, membership boundaries including rejoin, validation and Origin. Full 129/129 passed; Ruff passed; existing upstream warning. Frontend lint, TypeScript and production build passed. Full 37/37 Chrome suite passed with a disposable migrated and seeded SQLite database: 12 live journeys plus 25 mocked/foundation tests. Three new live journeys exercise multiline two-user messaging and reload, real committed send with lost HTTP response and same-ID retry, and group composer at 320px. No external deployment or cross-browser claim.

## Phase 5
Five real ASGI WebSocket/REST integration tests with disposable migrated SQLite: rejected unauthenticated/untrusted sockets, message fanout and nonmember denial, monotonic durable receipts, session revocation, multi-device presence, typing start/stop, WebSocket send replay, pending recovery and group receipt aggregation. Full backend 134/134 passed (existing upstream warning); Ruff, Next.js build, ESLint and TypeScript passed. Chrome 39/39 passed (14 live, 25 mocked/foundation); two new live tests exercise delivered/read transitions, typing, presence, automatic display and intentional WebSocket interruption with recovery. No other browser engines or deployed-service tests yet.

## Phase 6
16 new group tests cover validation, authorization, direct-chat rejection, create/rename/roster, capacity, removal/rejoin, final-admin transfer/leave, concurrent admin demotion, WebSocket invalidation, group messaging and same-millisecond membership boundary. Full backend 150/150, Ruff, production build, lint and TypeScript passed. Full Chrome 41/41 (16 live, 25 mocked/foundation). First 40/41 run hit real login rate limiting (429) in the last mobile test; corrected the browser test to respect the UI cooldown, preserving the app's throttle; rerun exited successfully. Three-user browser journey covers live creation, role controls, renaming, removal/rejoin history boundary, administrator promotion/leave; mobile modal tested at 320px with Escape and back navigation. Actual seed DB integrity and counts verified read-only.

## Phase 7
11 new backend tests validate persisted profile updates, stable identifier, preset-only avatars, input/origin/session authorization, emoji reaction idempotence/replacement/removal, simultaneous reactions, membership boundary and live invalidations. Full backend 161/161 passed (existing upstream warning), Ruff passed. Final production build, ESLint and TypeScript passed. Full Chrome 43/43 passed in final 2.5-minute run (18 live and 25 mocked/foundation). The new browser journeys prove two-user reaction aggregation/replace/remove/reload, profile name/avatar persistence and live peer refresh, dark/light/system preference and reload, mobile viewport sticky latest position and Escape. Inspected five original synthetic UI screenshots; dark timestamp contrast revised from 4.19:1 to 6.10:1 and mobile resize fixed before successful final rerun. No cross-browser or deployed-service claim.

## Phase 8 local release checks
164/164 backend tests passed (including bootstrap seed/restart/no-seed, malformed WebSocket binary/oversize); Ruff and pip check passed; existing upstream deprecation warning. Fixed nested transaction in bootstrap from first regression failure. Full Chrome 43/43 passed in final 2.2-minute run: unread filter, actual in-app toast, persisted last-seen, placeholder labels, earlier multi-user flows. Frontend lint, TypeScript and production build passed. Static YAML parse/invariants passed; container stack not locally executed because Docker unavailable. CI configuration includes official Playwright Chromium, Compose config/build, HTTP/WS gateway smoke and backend restart persistence. Hosted CI results and deployment verification must be recorded separately; no cross-browser claim.

### Hosted CI result
[Run #1](https://github.com/riyasainii448/secure-messaging-platform/actions/runs/49006949694) tested commit `33a6b3222c5a0d054441f485c48277817ce6b770`: success. Logs verified Linux 164/164 backend tests (17.75s), official Chromium 43/43 (1.5m), Compose build/start, gateway authentication/HTTP/WS, and persisted message after restart. No public service deployed; container verification used disposable local CI stack.

## Pre-deployment landing refinement
Local full backend suite 164/164 passed (existing deprecation warning), Ruff passed. Frontend production build, TypeScript and ESLint passed. Full Chrome suite 45/45 passed (2.2m), including new public landing backend-outage/navigation and narrow viewport/reduced-motion/scroll checks. Existing root-session tests now visit `/login`; keyboard test validates the new home link then walks to form fields. Desktop/mobile screenshots inspected; no public deployment.
## Public website refinement
Frontend ESLint, TypeScript and production build passed. Four targeted Playwright Chrome landing tests passed against the production server on port 3100, including desktop/mobile navigation, language selector, searchable mock help, public page links and reduced motion. Full isolated browser runner was not rerun locally because the existing user server occupies port 3000; it was left untouched. Earlier full backend (164/164) and Chrome (45/45) results remain the baseline, not a new full regression result. Hosted CI for this update is tracked separately.

## Phone-first onboarding and interface refinement
Full backend 164/164 passed (existing upstream warning); Ruff passed. Frontend ESLint, TypeScript and production build passed. Full Chrome browser suite passed twice, 49/49, final run 1.4 minutes. New real browser journey registers two new phone-only accounts with avatars in independent browser contexts, searches by exact phone, adds contact, opens a direct chat, exchanges live messages, and logs out/back in to restore history. The final run also checks the conversation sidebar remains visible during a deliberately delayed 700ms background refresh. New mocked session-delay journey verifies signup form is visible without waiting for session lookup and light default even with dark OS; backend outage and retry, 320-1440px widths, keyboard, invalid inputs, existing live group/receipt/typing/reaction/theme tests pass. Inspected mobile onboarding and real chat screenshots. Tests used isolated ports 3100/8100 and a fresh migrated/seeded temporary database; existing services and persistent data untouched. Previous hosted CI run #3 succeeded. Latest hosted CI and public deployment are separate from local checks.

## Interior UI refinement
164/164 backend tests passed (existing upstream deprecation warning), Ruff, ESLint, TypeScript and production build passed. Full Chrome suite passed 49/49 in 1.6 minutes against isolated ports 3100/8100, disposable migrated/seeded database. Extended browser journeys verify opening direct details from the conversation header, live presence and privacy text, back-to-chat and Escape, opening settings from profile avatar, 320px mobile direct details without overflow, group creation/details dialogs, dark/light/system preference, and all existing live contact/auth/group/typing/receipt/reaction/reconnect journeys. Inspected screenshots of original desktop light and mobile dark chat, direct details, mobile group create/details and settings. Calculated outgoing white text, timestamp and read icon contrast against both bubble colors (6.39:1 minimum; not a complete accessibility audit). Previous hosted CI #4 succeeded; latest hosted CI tracked separately.

## Pre-deployment quoted replies and end-to-end workflow
172/172 backend tests passed (existing upstream deprecation warning) and Ruff passed. New tests cover reference persistence, validation, replay conflict, cross-conversation/missing targets, REST/pending/WebSocket pre-join redaction and an upgrade of populated revision 0001 preserving existing messages and receipts. First attempt at inline SET NULL foreign key was not reflected correctly by Alembic; changed to SQLite default NO ACTION and confirmed migration drift, downgrade/reupgrade and readiness tests. Final production build, lint and typecheck passed. All 49 Chrome tests passed twice (1.6m each), final run includes already-signed-in login/register redirect, signup, real new-user chat, three-dot typing bubble and disappearance, delivered/read, quote preview/cancel/live receive/reload, group sender labels/admin and existing reactions/reconnect/dark mobile coverage. Visual inspection found new quote partly outside thread when received; fixed post-render scroll and final viewport assertion passed. Isolated ports and temporary database only. Previous hosted CI #5 passed; latest hosted CI and public deployment separate.

## Attachment and camera refinement
Targeted 22 migration/messaging/reply checks passed, frontend lint/typecheck/production build passed before final refinements. Initial attachment tests passed live metadata, byte download, persistence, replay and rejection cases; oversized param ID caused Windows path-length fixture error, fixed by explicit short IDs. Local full-process output blocked by telemetry safety review; no external telemetry authorization. Extended existing two-new-user browser journey to upload text, download exact bytes, capture synthetic camera frame, preview/send, verify image natural width and reload. Full final backend/browser/container regression pending hosted CI; do not claim until verified.

Hosted verification: [CI #7](https://github.com/riyasainii448/secure-messaging-platform/actions/runs/49083808414) succeeded. 179/179 backend tests, 49/49 official Chromium tests, lint, typecheck, production build, Compose startup, gateway/auth/WS smoke and restart persistence all passed. Browser camera fixture used a synthetic canvas stream, not a physical camera. Branding change receives its own CI run.

Final dashboard: backend Ruff passed; extended test cases for authenticated self-chat creation/reuse, membership isolation, search, real note send/reload, emoji insertion, default theme and mobile profile. Hosted regression pending. Branding CI #8 completed successfully. Private screenshot archive access blocked; no exact screenshot visual review claimed.
