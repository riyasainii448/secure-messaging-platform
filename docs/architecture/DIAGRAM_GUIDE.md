# Diagram guide

Mermaid source is editable; open in a Mermaid-compatible editor or use Mermaid import in Excalidraw where supported. No external Excalidraw board was created. Use original labels from files. For manual recreation: left-to-right architecture, top-to-bottom event sequences, simple arrows with payload labels, restrained palette (indigo client, teal backend, violet database, gray transient hub, red denial). Group components into labeled containers; avoid crossing arrows. Use a readable system font and consistent spacing.

| File | Excalidraw creation prompt |
|---|---|
| HLD.mmd | Three lanes Browser, API/WSS and persistent SQLite; distinguish REST arrow from bidirectional WS; include HTTPS gateway and one-worker assumption. |
| COMPONENTS.mmd | Two large containers client and backend; connect forms/workspace/thread/dialogs/REST/socket to route guards, services, hub and ORM; DB far right. |
| ERD.mmd | Place users and conversations centrally, messages and memberships between, contacts/sessions next to users and receipts/reactions next to messages; label PK/FK and cardinalities. |
| AUTH_SEQUENCE.mmd | Three vertical lifelines, registration/login through session commit, cookie/me/logout, clearly mark error branch 401. |
| DIRECT_SEQUENCE.mmd | Five lifelines Alice, API, DB, hub, Bob; commit before ack/fanout, delivery acknowledgement back. |
| GROUP_SEQUENCE.mmd | Four lifelines admin, group API, DB, member; creation and live update, persisted send, role check/remove, deny old history. |
| RECEIPTS_SEQUENCE.mmd | Sender/backend/DB/recipient; sent then delivered then read as durable monotonic transitions; group aggregate annotation. |
| SOCKET_LIFECYCLE.mmd | Connecting/authenticated/live/reconnecting/closed states; arrows for session expiry, overflow and exponential backoff; recovery annotation. |
