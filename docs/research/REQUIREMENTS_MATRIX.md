# Initial requirements traceability
| ID | Priority | Requirement | Dependency | Verification |
|---|---|---|---|---|
| AUTH | P0 | Registration, profile, persistent session, logout | users/sessions | auth API |
| CONTACT | P0 | Search, add contacts | AUTH | integration |
| CHAT | P0 | Conversation list, sorting, preview, unread | CONTACT, messages/receipts | API + browser |
| DIRECT | P0 | Direct send/receive, history, timestamps | AUTH, CHAT, WebSocket | two-user E2E |
| RECEIPTS | P0 | sending/sent/delivered/read, typing/presence | DIRECT | multi-client E2E |
| GROUP | P0 | Create, list, add/remove members, persistent group chat | CHAT, DIRECT | three-user E2E |
| UI | P0 | Layout, forms, filters, toasts, settings | public UI research, APIs | responsive browser |
| BONUS | P1 | Reactions, dark theme, responsive design | P0 complete | E2E + viewports |
| OTHER | P2 | Attachments, replies, timers, shortcuts | P0/P1 | deferred |
| DELIVERY | P0 | Seed, README, public GitHub, hosted link | all P0 | deployment smoke |
