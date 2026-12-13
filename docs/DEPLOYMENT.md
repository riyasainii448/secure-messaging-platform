# Deployment guide

**Architecture:** browser -> Caddy HTTPS gateway -> Next.js and one FastAPI worker; gateway forwards `/api/*`, `/ws` and `/health` without changing paths. SQLite uses a persistent named volume; no external database credential, Redis, or paid integration is required. Keep one backend replica/worker because connection routing is process-local. `NEXT_PUBLIC_API_BASE=/api` is built into the container frontend; the WebSocket URL is derived from the browser origin. Same-origin HTTPS avoids cross-site cookie restrictions and enables Secure cookies.

## Local development (no Docker required)
Use the README's Python/Node instructions. Copy example files, run `python -m scripts.bootstrap` with `SEED_DEMO=1` on first startup (or use the explicit migration/seed commands), then start the API and frontend. The actual demo database is excluded from source and the ZIP; seed generates fictional sample data.

## Production candidate (not deployed)
Prerequisites: a host with Docker Engine and Compose, persistent local disk, approved public DNS name, ports 80 and 443 reachable. No provider/account has been selected or charged. A single VM or container host supports the SQLite/WSS architecture; do not deploy backend to an ephemeral serverless filesystem or multiple replicas. On a PaaS, require a persistent disk and same-origin routing; avoid a split cross-site frontend/API URL.

1. Clone the public repository or extract the ZIP. Copy `deploy/.env.example` to `deploy/.env` and set **your actual approved domain** as APP_SITE_ADDRESS and `https://<domain>` as APP_ORIGIN. Keep APP_ENV=production. The default OTP is deliberately demo-only; never enter confidential data. Do not commit `deploy/.env`.
2. Point DNS to the approved host and permit HTTP/HTTPS. Run `docker compose --env-file deploy/.env config --quiet` and `docker compose --env-file deploy/.env up --build -d --wait` from repository root. Caddy obtains HTTPS certificates when DNS and reachability permit. Only gateway publishes ports; backend and frontend remain internal. Proxy forwarded headers are trusted only because backend is not exposed outside the private stack; do not publish its port directly.
3. Visit the hosted HTTPS URL. Check `/health` (schema_revision 0003), sign in with two fictional users, send/receive over WSS, exercise receipts and groups, and check mobile/theme. Restart only the backend using `docker compose --env-file deploy/.env restart backend`; verify messages/profile persist.
4. Keep the `sqlite_data` volume; **never use `docker compose down -v` on the deployed stack**. Back up SQLite consistently using the SQLite backup API or stop the writer and copy the DB and WAL state safely. Test restores on a separate volume. Caddy data/config volumes preserve certificate state. Restrict host access and use standard updates. The deployed backend disables access logs to avoid logging search query strings; Caddy access logging is not enabled.
5. If deployment is unsuccessful, use `docker compose --env-file deploy/.env ps` and `logs --tail 100`, diagnose, and re-run health checks. To stop the stack without deleting volume data use `docker compose --env-file deploy/.env down`.

## Configuration inventory
- `APP_SITE_ADDRESS`: Caddy public hostname; `APP_ORIGIN`: exact scheme+host origin (no trailing slash).
- `APP_ENV`: production for deployed HTTPS (Secure cookies), test only for disposable HTTP CI.
- `DATABASE_URL`: fixed to persistent `/app/data/app.sqlite3` in Compose.
- `ALLOWED_ORIGINS`: derives from APP_ORIGIN. Never allow all origins.
- `DEMO_OTP`: six-digit simulated verification; shared by all demo accounts; **not real authentication**.
- `SEED_DEMO`: defaults to 1, bootstrap migrations always run and seed only if users table is empty. Existing data and edited demo profiles are preserved. Set 0 to skip seed.
- `HTTP_PORT`, `HTTPS_PORT`: default 80/443. Test config maps 8080/8443.

## Verification and constraints
`deploy/ci.env` contains only synthetic values and local HTTP ports. GitHub Actions runs a disposable Compose stack, tests local gateway/auth/SQLite/WebSocket and restarts backend to check persistence. Local Docker is not installed in the current executor. The [first hosted CI run](https://github.com/riyasainii448/secure-messaging-platform/actions/runs/49006949694) passed Compose configuration, images/build, gateway auth/HTTP/WS and SQLite persistence after restart using a disposable local HTTP stack. Production HTTPS certificate/DNS and publicly hosted WSS must be verified in Phase 9. The app is a demo, not production-grade security or real E2EE; a publicly hosted demo must contain fictional data only. No public deployment is included in Phase 8. Phase 9 requires separate approval of provider, account and costs if any.

Official references: https://docs.docker.com/compose/how-tos/startup-order ; https://caddyserver.com/docs/caddyfile/directives/reverse_proxy ; https://nextjs.org/docs/app/guides/self-hosting ; https://playwright.dev/docs/ci ; https://docs.github.com/en/actions/concepts/billing-and-usage

## Split Railway/Vercel trial deployment
Railway service root is /backend, with port 8000, /health readiness and persistent volume /app/data. The container prepares volume ownership then drops privileges before migrations and serving. On Vercel set root frontend, NEXT_PUBLIC_API_BASE=/api and PINGNAL_BACKEND_ORIGIN to the Railway HTTPS origin. Configure ALLOWED_ORIGINS on Railway to the exact Vercel HTTPS origin and verify cookie and WebSocket proxy behavior before accepting the release.

The split-hosted frontend uses its same-origin HTTP session to request a one-use, origin-bound 30-second WebSocket ticket. The browser connects directly to Railway via WSS; the reusable session cookie stays HttpOnly on the frontend origin. Existing local/Compose cookie-based sockets remain supported.
