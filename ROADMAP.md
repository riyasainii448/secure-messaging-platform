# Project roadmap and checkpoint
Priority: P0 required, P1 selected enhancements, P2 deferred bonuses.
Estimated implementation budget: 24 hours including 2 hours contingency.

## Phase 1: Foundation (2h)
- [x] Batch 1A: create isolated scaffold, manifests, configuration and initial docs.
- [x] Batch 1B: dependencies installed; resolved versions, dependency tree and static checks verified.
- [x] Batch 1C: eight database models, SQLite engine, Alembic revision 0001, local initialized database, 42 passing database tests.
- [x] Batch 1D: health endpoint, successful Next.js production build, live localhost smoke, 48 backend tests and 2 Chrome tests. Phase 1 accepted.

## Remaining milestones
- [x] Authentication and sample users (2h)
  - [x] Batch 2A: backend registration, login/logout, profile lookup, session expiry/revocation and verification.
  - [x] Batch 2B: idempotent fictional seed data, real local database initialized with samples, full 100/100 backend regression.
  - [x] Batch 2C-1: public-source UI research and original auth/design specification.
  - [x] Batch 2C-2: original responsive frontend authentication integrated with existing FastAPI.
  - [x] Batch 2D: complete authentication acceptance, 100 backend and 30 browser tests; isolated database.
- [x] Contacts and conversation list (2h)
  - [x] Batch 3A: backend user search, contact add/list/remove, direct conversation creation and authorized summary list/detail.
  - [x] Batch 3B: responsive frontend workspace, contact search/add/remove, direct chat selection, list previews and unread counts; 34/34 browser tests.
- [x] Core messaging and durable history (3h)
- [x] WebSockets, delivery/read/typing/presence (3h)
- [x] Group messaging and administration (2h)
- [x] Public-source UI research, detailed specification, interface integration (3h)
- [x] P1 reactions, dark mode and responsive refinement (2h)
- [x] Tests, approved CI and deployment preparation (3h)
- [x] Debug contingency: fixed bootstrap transaction boundary, WebSocket malformed frames and prior UI issues.

## Checkpoint
GitHub milestone publishing is authorized via the Riya connection only; main is verified through the GitHub connector. Local .git is untouched. The read-only restriction applied at the start of the project.
Batch 1A created the scaffold. Batch 1B installed local dependencies and generated lockfiles; no CI configuration, commits, pushes, service startup or deployment.

### Batch 1B verification (2026-12-12)
- Node 22.17.0 / npm 10.9.2; frontend npm install successful, lockfile v3.
- Python 3.10.0 isolated venv; 40 packages recorded in backend/requirements.lock.txt.
- Frontend dependency tree exits 0, lint and typecheck pass; backend pip check, imports, Ruff pass.
- ESLint 10 trial conflicts with Next's import, React and accessibility plugins; restored exact ESLint 9.39.5 with strict peers. npm reports this dev-tool version deprecated.
- npm lists three extraneous entries (@emnapi/runtime, @img/sharp-wasm32, tslib); no invalid peer dependencies remain.
- At end of Batch 1B database and browser/runtime tests had not run.

### Batch 1C verification (2026-12-12)
- Initial Alembic migration created eight business tables plus alembic_version; revision 0001.
- 42/42 database tests passed; Alembic check reports no pending upgrade operations.
- Local SQLite initialized, integrity check ok, no FK violations, no user/message seed data.
- Ruff lint and format checks passed.
- At end of Batch 1C APIs, authentication, startup, browser tests and CI were pending.

### Batch 1D verification (2026-12-12)
- /health verified 200 for migrated DB, 503 for missing/stale revision; allowed/disallowed origin tests passed.
- 48/48 backend tests (42 database + 6 API/CORS), one upstream OpenTelemetry deprecation warning.
- Next.js 16.5.1 production build completed; local Next and Uvicorn responded on ports 3000, 8000.
- 2/2 real Chrome Playwright tests: live backend ready and simulated network failure.
- Reusable backend/scripts/foundation_smoke.py starts/stops only its own two services; no browser download or CI.
- Authentication and seed users are next, subject to approval.

### Batch 2A verification (2026-12-12)
- Implemented POST /api/auth/register, POST /api/auth/login, GET /api/auth/me, POST /api/auth/logout.
- Tested 42 new authentication cases against isolated migrated SQLite databases; full backend regression 90/90 passed.
- Live localhost Uvicorn smoke: registration, cookie session, lookup, logout, rejected session and login.
- Username lower-case ASCII; phone international format; avatar path limited to first-party presets.
- 32-byte random session secret; SHA-256 hash in SQLite; HttpOnly, SameSite=Lax, host-only cookie;
  Secure outside development/test. Server expiry, revocation and current-cookie rotation.
- Auth writes check Origin for cookie requests; bounded process-local throttling.
- Shared demo OTP is intentionally not real verification. No confidential usage.
- Project DB remains empty. No frontend changes, seed data, installs, CI, GitHub or deployment.

### Batch 2B verification (2026-12-12)
- Local seed command: python -m scripts.seed_demo from backend after migrations.
- 4 fictional users, 10 contacts, 4 conversations (3 direct/1 group), 10 members, 15 messages,
  25 receipts, zero sessions/reactions. Integrity and FK checks passed.
- Actual local seed command executed twice; row snapshots identical after second run, 0 inserted.
- 10 new tests; all four seeded accounts authenticated in isolated migrated databases.
- Full backend regression: 100/100 passed, existing upstream deprecation warning.
- No frontend/onboarding implementation, installs, GitHub writes, CI or deployment.

### Batch 2C-1 (2026-12-12)
- Official desktop, Android product gallery and privacy-setting public visuals inspected;
  official registration, profiles, groups, composer, receipts, settings and linked device docs reviewed.
- Apple App Store gallery failed in browser; iOS/onboarding visual evidence limited.
- Added docs/research/UI_REFERENCE_RESEARCH.md and docs/design/AUTH_UI_SPEC.md; revised
  docs/design/DESIGN_SYSTEM.md with proposed dimensions, states, tokens, breakpoints and acceptance.
- Ten core text/button contrast combinations calculated; all >=4.5:1.
- No frontend or backend code edited; no assets copied. Next gate: approve proposed original auth UI.

### Batch 2C-2 / 2D verification (2026-12-12)
- Original Windows workspace restored; Library overlay materialized, 24 files integrated; three overwritten originals backed up outside project.
- Existing backend, migration 0001, seed data, dependencies and package lock retained.
- Production build, lint, TypeScript: pass. Backend full regression: 100/100.
- Chrome Playwright: 30/30 passed, including 5 live API journeys against a disposable migrated/seeded SQLite database and 25 contract/foundation cases.
- A first successful browser run had a transient Windows temporary database deletion error; runner now waits for Windows file handles and reports deferred cleanup if needed. Rerun exited 0, no cleanup warning.
- No external DB credentials required. No GitHub, CI or deployment changes.
- Contacts/conversation APIs, durable messaging, WebSocket and groups are the next milestones.

### Batch 3A verification (2026-12-12)
- Seven new authenticated endpoints; no schema migration required.
- Directory searches username/display name or complete international phone; public results omit phone.
- Directional contacts; duplicate/self/unknown checks, idempotent removal does not delete chats.
- Canonical direct conversation creation, atomic membership and idempotency under concurrency.
- Current-member-only summaries with last visible message, unread count, peer/group metadata,
  activity ordering, pagination and search. Former members cannot access summaries.
- 15 new integration tests passed against disposable migrated/seeded SQLite; full backend regression 115/115 passed.
- Frontend contact/list integration, message persistence API, groups and WebSockets still pending.

### Batch 3B verification (2026-12-12)
- Responsive authenticated workspace with chat/contacts navigation, server-backed search and
  loading, empty, error/retry states, contact actions and direct chat selection.
- Actual conversation previews, unread counts, group member count, mobile back navigation.
- Message pane explicitly preview-only; sending/history/WebSocket not yet implemented.
- Next.js build, lint/typecheck passed; backend 115/115; Chrome 34/34 (9 live journeys and
  25 mocked contract/foundation cases). First run exposed a test selector matching the Next.js
  route announcer; scoped assertion and Windows failure-log encoding corrected; rerun passed.
- Disposable DB only; no added dependencies, CI or deployment.

### Phase 4 verification (2026-12-12)
- Implemented authenticated paginated history, durable text send for direct and existing group chats, idempotent retry and atomic pending receipt creation with conversation activity updates.
- Original message pane with chronological bubbles, date dividers, group sender names, composer, manual refresh and lost-response retry. No simulated real-time or read/delivery statuses.
- 14 new backend cases; full backend 129/129 passed, Ruff passed, existing upstream OpenTelemetry deprecation warning.
- Next.js production build, lint and TypeScript passed. Full Chrome 37/37 passed (12 live and 25 mocked/foundation), including two-user persisted multiline message, lost-response idempotency, narrow group composer.
- Disposable migrated and seeded test DB only. No new dependencies, CI configuration, deployment or database credentials.
- Next: Phase 5 WebSocket delivery, receipts, typing and presence, subject to approval.

### Phase 5 verification (2026-12-12)
- Cookie-authenticated WebSocket with exact Origin and active membership checks, bounded queues, session revalidation, scoped presence and typing; database-authoritative message and receipt transitions.
- Live browser message updates, durable sent/delivered/read state, typing expiry and presence, exponential reconnect and pending-delivery recovery. REST send stays idempotent. Single-process deployment model; no real E2EE.
- Five new backend integration tests (real ASGI WebSocket, receipt ownership/monotonicity, group aggregate, session revocation, multi-device presence, pending recovery); full 134/134 passed. Ruff passed.
- Full Chrome 39/39 passed (14 live and 25 mocked/foundation), including two-user delivered/read/typing/presence and deliberate connection interruption/recovery. Next.js production build, ESLint, TypeScript passed.
- No dependency installation, CI, deployment, or credential changes. Test database disposable. Next approval: Phase 6 group creation and administration.

### Phase 6 verification (2026-12-12)
- Six group REST endpoints: create, rename, active roster, member add/remove/leave and admin changes. Group capacity 50; final-admin safeguards with serialized writes. No migration needed.
- Group creation and details modals with searchable member picker, role labels, confirmation controls, responsive layout and live group invalidations. Removed members lose access; rejoin exposes only new history, including same-millisecond edge cases.
- 16 new integration tests; full backend 150/150 passed, Ruff passed (existing upstream warning). Next.js production build, lint and TypeScript passed.
- Full Chrome 41/41 passed (16 live, 25 mocked/foundation); three-user group lifecycle and narrow 320px modal. First run 40/41 hit legitimate authentication throttle; test now honors cooldown, rerun 41/41. No security setting changed.
- Actual local seed DB verified read-only: original 4 users, 10 contacts, 4 conversations, 15 messages, 25 receipts; integrity ok and zero FK violations. No dependencies, CI or deployment changes.
- Next: Phase 7 public-source interface research, detailed specification and original UI refinement/additional features, subject to approval.

### Phase 7 verification (2026-12-12)
- Revisited official public desktop/mobile references, settings, message/group, reaction and theme guides; documented evidence and original detailed design specification before coding. iOS gallery unrenderable; no copied assets.
- Persisted six emoji reactions (one per user/message; replace/remove), live aggregation and history recovery; editable display name and first-party avatar with live public-profile refresh. System/Light/Dark local appearance preference, responsive settings and reaction controls.
- 11 new integration cases; full backend 161/161, Ruff passed (existing upstream warning); final Next.js production build, ESLint and TypeScript passed.
- Full Chrome 43/43 passed (18 live, 25 mocked/foundation) on final build. Two new live journeys cover multi-user reaction add/replace/remove/reload, profile persistence and live refresh, theme system switch and override, 320px mobile scroll and settings. Inspected 5 synthetic screenshots; corrected mobile latest-message positioning and dark timestamp contrast (6.10:1); final screenshot check passed.
- Eighteen representative text/icon contrast pairs checked; lowest 4.95:1 light, 5.36:1 dark. Not a formal accessibility audit. Actual seed database remains unchanged. No new dependencies, workflows, deployment or account changes.
- Next: Phase 8 final assignment reconciliation, release preparation and approved CI; actual deployment separately approved.

### Phase 8 local release verification (2026-12-12)
- Reconciled all four assignment pages and project instructions. Added unread filter, genuine in-app notification toasts, persisted last-seen display, and explicitly labeled coming-soon sections for privacy/notifications/calls/stories/linked devices. Appearance works.
- Hardened WebSocket text/byte limit and per-connection event-volume bound; binary and oversized frames now close cleanly.
- Startup bootstrap applies migrations and seeds only an empty DB; restart regression verifies edited existing profile/data unchanged. First bootstrap test exposed nested transaction; corrected and reran.
- Local backend 164/164 passed; Ruff and pip check passed. Chrome 43/43 passed (18 live, 25 mocked/foundation); production build, lint and TypeScript passed.
- Prepared Dockerfiles, persistent-volume Compose stack, Caddy same-origin gateway, CI workflow, local container smoke script, deployment environment example, full traceability and eight editable diagram sources plus interview guide. YAML structural checks passed; Docker not installed locally. No public deployment or spending.
- GitHub Actions configuration is approved; hosted CI status requires separate actual evidence. Hosted demo URL remains the final submission gate (Phase 9).

### Phase 8 hosted CI verification
- First public GitHub Actions run passed all 19 executed steps; failure-only logging was skipped. Verified logs: Linux 164 backend tests and 43 official Chromium tests passed; Compose images built, gateway REST/auth and WebSocket smoke succeeded, and message persisted after backend restart.
- Tested code commit: `33a6b3222c5a0d054441f485c48277817ce6b770`. [CI run #1](https://github.com/riyasainii448/secure-messaging-platform/actions/runs/49006949694). Phase 8 is complete; Phase 9 public HTTPS hosting and submission link remain pending separate approval.

### Pre-deployment landing page refinement (2026-12-12)
- Public homepage at `/`, original responsive visual composition with section navigation, animated chat illustrations, six content areas, signup/login, and footer. Public page works independently of API; login/register retain session guards and chats remains protected.
- Reviewed official public Signal homepage section types; no copied images, proprietary fonts, branding or text. Clearly labels demo security and future calls.
- Added Windows cmd.exe checkout/setup instructions, explicit environment and bootstrap details, and return-home links from authentication.
- Local verification: 164/164 backend, 45/45 Chrome browser tests, production build, ESLint, TypeScript, Ruff all passed. First browser run 44/45 revealed the newly added accessible homepage link changes expected tab order; corrected the keyboard test, rerun passed. Inspected full desktop and 320px mobile screenshots; made small original avatars eager to load.
- Public deployment remains pending explicit approval.

### Public website refinement (2026-12-13)
- Added a shared public navigation, responsive menu, English-only language selector, original plant call-to-action and photo-led homepage.
- Added mock Help with local search, a playful Blog, Developers attribution and Mission page. Original generated photos and CSS illustrations; no copied Signal assets or exact branded interface.
- Production build, ESLint, TypeScript and four targeted Playwright Chrome tests passed. Existing server on port 3000 was preserved; used port 3100 for production-browser verification. No backend changes, deployment or cost.

### Phone-first onboarding and interface refinement (2026-12-13)
- Reread all four assignment pages. Immediate public signup, mobile-number default, username alternative, fixed verification code, profile setup/avatar and authenticated workspace; sign-in forms do not block on session lookup. Existing session/route guards retained.
- New appearance default Light, explicit saved Dark/System preserved. Removed app-wide demonstration branding, kept accurate fixed-code/no-E2EE disclosure and seeded sample labels. Refined onboarding typography, progress and original conversation preview.
- Exact phone contact search guidance; fixed conversation list flicker on background refresh and reselecting current tab.
- Final backend 164/164 and full Chrome 49/49 passed locally, lint, typecheck, Ruff and production build passed. Two newly registered accounts demonstrated contact discovery, messaging and history after sign-in. New 700ms delayed refresh and slow session tests pass. No production DB, new dependency or workflow changes.
- All core feature categories implemented; optional attachments, quoted replies, disappearing messages and expanded shortcuts deferred. Hosting and verification of public URL remain the only required submission gate, pending approval.

### Interior UI refinement (2026-12-13)
- Reviewed official public Signal support for settings, group creation/admin and appearance workflows. Refined the original desktop/mobile workspace identity without copying proprietary interfaces or assets.
- Improved navigation, profile shortcut, search, filters, unread emphasis, avatars/presence, conversation heading, connection indicator, blue outgoing bubbles, compact multiline composer, empty state and group/settings dialogs.
- Direct conversation details shows actual profile, presence and honest security information; groups retain all existing administrator controls.
- Final local regression 164/164 backend, 49/49 Chrome (1.6 minutes), ESLint, TypeScript, production build and Ruff passed. Desktop/mobile screenshots inspected; outgoing text/metadata/read icon contrast minimum 6.39:1. Previous hosted CI run #4 passed. No dependencies, schema, workflows or deployment changes.

### Pre-deployment quoted replies and workflow acceptance (2026-12-13)
- Added optional persistent quoted-message references (Alembic 0002), sender/member authorization, idempotent retries, REST/pending/WebSocket support and recipient-specific redaction of pre-join group quotes. No seed/user data modified; populated test migration preserved messages and receipts.
- Added accessible reply action, cancelable composer preview, excerpt in sent bubble, jump to loaded original, and animated three-dot typing bubble with reduced-motion fallback. Strengthened receipt icon differentiation and fixed bottom scroll after committed message render. Original distinct UI.
- Actual returning session visiting login/register automatically returned to chats; independent new users registered, found one another, sent messages and restored history. Live delivery/read, typing dots, reactions, group sender name, admin transfer/removal/rejoin verified. Final backend 172/172 and Chrome 49/49 (1.6m) passed; ESLint, TypeScript, production build and Ruff passed. First browser pass showed partial bottom clipping in screenshot; fixed and reran with explicit viewport assertion.
- Previous hosted CI run #5 passed. Latest hosted CI tracked separately. Hosting remains pending approval. Existing checkout requires alembic upgrade head before backend restart.

### File attachments and camera capture
Added migration 0003, bounded persistent attachments, authorized download and image preview, paperclip, optional caption, camera capture/preview/cancel and device picker fallback. File payloads are not distributed over WebSocket; metadata is. No new dependency or hosting cost. Targeted message/migration/reply checks (22) passed and initial attachment live and validation checks passed; oversized test fixture name corrected. Full verification delegated to existing CI because local process output was blocked by an external telemetry safety check. No deployment.

- Hosted CI #7 verified 179/179 backend, 49/49 Chromium tests, lint, build, Compose, gateway, DB/WebSocket and backend restart persistence. Synthetic camera capture and live file download passed; physical camera not exercised.
### Pingnal branding
User selected Pingnal as the application name. Updated public and signed-in branding, auth frames, browser titles, API title and original favicon. Repo slug, data and technical environment names unchanged. New branding assertion in landing regression; separate CI run pending.

### Final dashboard and onboarding refinement
Public reference research and user description informed private Note to Self, dark workspace default, light auth/public transition, mobile profile, empty dashboard shortcuts, overflow menu, grouped attachment actions and emoji composer; permitted placeholders labeled. Private ZIP materialization failed; no screenshot visual comparison claimed. No new dependency, migration, or screenshot-blocking feature. Backend Ruff passed; hosted full regression pending.

### Mobile welcome and desktop inbox refinement
Individual reference OCR and user descriptions informed a quieter desktop inbox and mobile welcome shortcuts for groups, invitations and stories. Mobile Calls and Stories are explicitly unavailable; invitations surface the current app address. No private screenshot was copied into source. TypeScript and targeted ESLint passed; hosted browser regression remains pending.

### Authentication navigation recovery
Guarded server-rendered login and registration controls until hydration, prevented native GET form fallback, enlarged identifier/avatar radio click targets, and accepted Indian local mobile input alongside international numbers. Added no-JavaScript and same-document navigation regressions. Production build passed; local browser runner could not bind port 3000, hosted acceptance pending.

### Local registration preflight recovery
User screenshots showed failed OPTIONS registration requests. Default development origin compatibility now includes bounded loopback frontend fallback ports, shared by CORS, write-origin and WebSocket checks. Client API resolves the same browser loopback hostname for authentication, messaging, attachments and WebSockets; no wildcard origins or production changes. Added preflight/registration/login and client alias regressions.

### Assignment must-have final review
- Live website deployed on Vercel and API on Railway; authentication routing fix merged after successful CI run 49112182380.
- Reviewed all five required categories: onboarding/session persistence, contacts and conversation list, direct real-time messages with receipts/typing/persistence, groups and admin membership, and messaging UX with settings placeholders.
- Added navigation from in-app notifications, contact presence/last-seen where available, and reset unread-only filtering when opening new chats/groups. No database or transport changes. Regression verification runs in existing CI. Disappearing messages remain optional and deferred.

### Profile-only sign out
Moved sign out from the dashboard footer into the Profile settings section, shared by desktop and mobile profile buttons. The same authenticated logout API revokes the session; failed logout stays in the profile with an error. Updated mocked and real browser logout journeys, including mobile profile navigation. No database, dependency or API changes.
