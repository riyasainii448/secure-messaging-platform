# Secure Messaging Platform

An original messaging demonstration for the Scaler SDE Full-Stack assignment.

**Status:** Phase 7 adds original UI refinement informed by public research, Light/Dark/System appearance, persisted emoji reactions and profile settings. 161/161 backend tests and 43/43 Chrome browser tests passed. CI and deployment remain pending.

## Requirements
- Node.js 20.9+ (22 available in the execution environment)
- Python 3.10+
- npm, SQLite

## Setup
Use the frontend and backend environment examples. From `frontend/`, install with `npm ci`
and start with `npm run dev`. From `backend/`, create and activate a Python virtual environment,
install `requirements-dev.txt`, and start with `python -m uvicorn app.main:app --reload`.
Installation, lint, type checking, production build and localhost startup were verified in Batch 1D.
The Python `requirements.lock.txt` records the resolved Windows/Python 3.10 environment;
use the portable requirements manifests where platform-specific dependencies differ.
From the backend directory with the virtual environment activated, initialize or upgrade the database
with `python -m alembic upgrade head`. Check schema drift with `python -m alembic check`.
Run isolated database/API tests with `python -m pytest -q`. After migration, populate the fictional
demo dataset with `python -m scripts.seed_demo` from the backend directory. Reruns make no
changes when the original seed markers are present; conflicting reserved usernames cause an
explicit refusal rather than overwriting records. The database file itself is not shipped.

For repeatable local acceptance, build the frontend with `npm run build`, then from the backend directory
run `python scripts/foundation_smoke.py` in the virtual environment. Set
`PLAYWRIGHT_BROWSER_CHANNEL=chrome` (or an installed browser channel) to use a system browser.
The runner checks that localhost ports 3000/8000 are free, starts both services, checks /health,
executes browser tests, then stops its own servers. No public deployment is involved.

## Architecture
Next.js + TypeScript client; FastAPI REST/WebSocket backend; SQLAlchemy + SQLite.
See [HLD](docs/architecture/HLD.md), [LLD](docs/architecture/LLD.md),
[database](docs/architecture/DATABASE.md), [API](docs/API.md), and [roadmap](ROADMAP.md).

## Demo accounts
All four fictional accounts use the configured demo OTP (default `123456`).

| Username | Display name |
|---|---|
| `demo_alice` | Alice Example |
| `demo_bob` | Bob Example |
| `demo_charlie` | Charlie Example |
| `demo_dana` | Dana Example |

The seed creates 4 users, 10 directional contacts, 3 direct chats and 1 group, 10 memberships,
15 messages and 25 per-recipient receipts (2 sent, 2 delivered, 21 read). It creates no sessions.
The demo accounts can sign in, search contacts/conversations, add/remove contacts, create direct chats, and send and read persistent text messages in direct and group chats, create groups, rename groups, manage members, transfer administrator authority and leave groups. They can also react to messages, edit profile names and choose first-party avatar presets, and set local appearance preferences. Messages appear live over WebSocket and missed deliveries are recovered from SQLite after reconnect. A single check means sent; two checks mean delivered, with a distinct read color and accessible label. Group status represents all original recipients.

## Demo safety
Authentication and encryption are simulated by design. The shared configured demo OTP (example 123456)
is not genuine identity verification and must never be used to secure real accounts. Do not enter real
private information. Session secrets are random and stored only as hashes. Non-development/test
deployments require HTTPS for Secure cookies; the deployment remains a demonstration.
There is no deployed demo yet. No Signal branding or proprietary assets are included.
