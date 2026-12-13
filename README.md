# Pingnal — Secure Messaging Platform

An original, functional messaging platform for the Scaler SDE Full-Stack assignment.

**Status:** File attachments and camera capture: [hosted CI #7](https://github.com/riyasainii448/secure-messaging-platform/actions/runs/49083808414) passed 179 backend and 49 browser tests, including actual file delivery/download and synthetic camera capture, Docker startup, WebSockets and restart persistence. Pingnal branding refinement has its own CI run. Live app: [Pingnal](https://pingnal-riya.vercel.app/). Authentication navigation regression [CI](https://github.com/riyasainii448/secure-messaging-platform/actions/runs/49112182380) passed.

## Requirements
- Node.js 20.9+ (22 available in the execution environment)
- Python 3.10+
- npm, SQLite

## Setup (from a fresh clone or extracted ZIP)

Open two terminal windows in the project root. No database credentials are necessary; SQLite is local.

**Backend (PowerShell):**
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt -c requirements.lock.txt
Copy-Item .env.example .env
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe -m scripts.seed_demo
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload
```
On macOS/Linux use `python3 -m venv .venv`, `source .venv/bin/activate`, `cp .env.example .env`, and `python -m ...` commands. The lock file is a verified Windows/Python 3.10 dependency snapshot used as constraints; use portable manifests if a platform-specific dependency conflicts. Backend defaults to http://localhost:8000; check `/health`.

**Frontend (second terminal):**
```powershell
cd frontend
Copy-Item .env.example .env.local
npm ci
npm run dev
```
On macOS/Linux use `cp` instead of `Copy-Item`. Open http://localhost:3000. Use localhost consistently (not a mixture of localhost and 127.0.0.1) so cookie origin and configured CORS match.

**Testing:** From `backend/`, run `python -m pytest -q` using the activated environment and `python -m alembic check` after migration. From `frontend/`, run `npm run lint`, `npm run typecheck`, `npm run build`. To run the live browser suite, install Playwright Chromium with `npx playwright install chromium` (or use installed Chrome with `PLAYWRIGHT_BROWSER_CHANNEL=chrome`), build with the local API base, then run `python -m scripts.auth_ui_smoke` from backend. The runner starts isolated migrated/seeded services and stops its own processes; it never uses your existing sample database.

## Windows VS Code Command Prompt (cmd.exe)

From the folder where you want the project:
```cmd
git clone https://github.com/riyasainii448/secure-messaging-platform.git
cd secure-messaging-platform
code .
```
If already cloned, run `git pull --ff-only origin main` from the existing root instead.
In VS Code, choose **Terminal > New Terminal > Command Prompt**. Open two terminals.

Backend terminal (from repository root):
```cmd
cd backend
python -m venv .venv
.venv\Scripts\activate.bat
python -m pip install -r requirements-dev.txt -c requirements.lock.txt
if not exist .env copy .env.example .env
set SEED_DEMO=1
python -m scripts.bootstrap
python -m uvicorn app.main:app --reload --host localhost --port 8000
```
Frontend terminal (from repository root):
```cmd
cd frontend
if not exist .env.local copy .env.example .env.local
npm ci
npm run dev
```
Visit **http://localhost:3000** for the public landing page, choose Get started to register with an international phone number or username, enter the configured fixed code, choose a name and avatar, then open the protected chat workspace. Existing users can Log in. For the seeded demo sign in as `demo_alice` with OTP `123456`. Use a private/incognito window for another demo user. These accounts are seeded samples. Registration, contact discovery and messaging are real persistent workflows; phone verification uses a fixed code and messages are not end-to-end encrypted.

Dark is the default signed-in workspace theme; landing and onboarding remain light. Change Light, Dark or System in Settings. Search users by name, username or complete international phone number.

Public pages: `/help`, `/blog`, `/developers`, `/mission`; English-only language selector and Get started links. Landing UI: edit `frontend/src/app/page.tsx` and `frontend/src/app/landing.module.css`; shared public navigation and pages use `frontend/src/components/public/`; chat workspace styles remain in `frontend/src/app/globals.css`. See [landing reference analysis](docs/research/LANDING_PAGE_RESEARCH.md).

## Architecture
Next.js + TypeScript client; FastAPI REST/WebSocket backend; SQLAlchemy + SQLite.
See [HLD](docs/architecture/HLD.md), [LLD](docs/architecture/LLD.md),
[database](docs/architecture/DATABASE.md), [API](docs/API.md), and [roadmap](ROADMAP.md).

**Database overview:** users and sessions, directional contacts, conversations and memberships, messages and per-recipient receipts, reactions and attachments. SQLite persists data across restarts. Alembic manages schema revisions. REST handles authentication, contacts, conversation/group management and message history; authenticated WebSockets distribute live messages, receipts, typing, presence and reactions. The API reference documents endpoints and access controls.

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
The deployed assignment application is available at https://pingnal-riya.vercel.app/. No Signal branding or proprietary assets are included.

## Release and deployment
See [interview walkthrough](docs/INTERVIEW_GUIDE.md), [final requirement matrix](docs/research/FINAL_TRACEABILITY.md), [deployment guide](docs/DEPLOYMENT.md), [testing](TESTING.md), [HLD/LLD](docs/architecture/LLD.md) and [editable diagrams](docs/architecture/DIAGRAM_GUIDE.md). The CI workflow installs locked frontend dependencies and constrained Python dependencies, runs lint/build/backend/Chromium tests and checks a disposable Compose stack with persistent SQLite. The public hosted frontend is deployed on Vercel and the API on Railway; do not use this demonstration for real private messages.


### Updating an existing checkout for quoted replies
Stop only your own backend server, then from `backend/` activate the virtual environment and run `python -m alembic upgrade head`. Revision 0002 adds a nullable quote reference; existing messages, users and receipts are retained. Restart the backend and frontend. Do not delete or reseed your existing database. Use the reply icon beside any visible message, compose your answer, and send or cancel the quote.


### File and camera attachments
Run `python -m alembic upgrade head` before restarting the backend (migration 0003). Use the paperclip for JPEG/PNG/WebP/GIF, PDF, TXT/CSV or DOCX/XLSX/PPTX, up to 5 MiB each. Use the camera icon to capture a photo with permission on HTTPS/localhost, or choose a photo via the device picker. Preview or remove before Send. Images render in the conversation; documents download through authenticated membership-checked routes. 100 MiB aggregate storage limit. No malware scanning; sample data only.

Note to Self is available from New chat or the overflow menu; notes use the same persistent message and attachment storage.

### If the local development UI seems to reload
For a production-like preview, stop the frontend and run `npm run build` followed by `npm start` from frontend. Keep the backend running. Forms remain disabled until JavaScript is ready, preventing native reloads; use +country-code international numbers or a ten-digit Indian mobile number. If JavaScript fails to load, check browser developer console and ensure localhost is consistent across frontend and API.

### Local registration connection errors
The stock development configuration accepts localhost and 127.0.0.1 on ports 3000–3009, including Next.js fallback ports. HTTP API and WebSocket clients match the browser loopback hostname. A custom ALLOWED_ORIGINS list and production settings remain exact. Restart both services after updating. Open http://localhost:3000; if the port is occupied, stop your own other frontend or use the URL printed by Next.js.
