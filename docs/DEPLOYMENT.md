# Deployment proposal
Same-origin HTTPS reverse proxy routes frontend, /api and /ws to Next.js and one FastAPI process.
Use a persistent mounted SQLite volume, not an ephemeral container filesystem; WSS in production.
Use configured exact origins, secure HttpOnly cookies, session expiry, safe demo data and rate limits.
Provider/cost not selected. No deployment or CI configuration without approval.
Reference: https://render.com/docs/disks and https://render.com/docs/websocket .
