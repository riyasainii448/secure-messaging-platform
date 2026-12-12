# Phase 3B workspace
Implemented original three-column desktop shell with indigo utility rail, conversation/contacts
sidebar, and selected preview pane; narrow screens switch to list or selected conversation
with back navigation. Search requests are debounced and cancelled on navigation. Contacts show
real directory results, add/remove and direct conversation creation; errors and retries visible.
Previews and unread counts are returned by the backend and not simulated. Selected chat exposes
only the last-message preview, not history or message sending, until Phase 4. Group member count
is read-only until Phase 6. No fake attachments/calls/stories controls or copied Signal assets.

## Phase 4 message pane
The preview is replaced by paginated chronological history, date dividers, sender names in incoming group messages, and a text composer. Enter sends; Shift+Enter inserts a line break. A lost response retains the draft and identifier while the thread stays open; retry reuses that identifier. A single check marks server persistence only. Refresh retrieves new messages; no simulated delivery/read/typing. Switching threads or reloading does not retain unsent draft or retry state.

## Phase 5 real-time workspace
The existing original thread layout now shows connection status, live messages, single/double check with accessible Sent/Delivered/Read labels, direct peer online/offline presence and expiring typing notices. REST remains available if the WebSocket is temporarily unavailable; reconnect uses exponential backoff and recovers pending deliveries and recent history. Draft/retry state is still local to a selected thread and not retained across reload/navigation. No copied proprietary assets.

## Phase 6 group workspace
New group opens an accessible native modal with a name field, searchable contact/user picker, selection chips and create action. Existing groups expose Group details with roster and administrator labels; admin-only rename, member addition/removal and promotion/demotion controls; all members can leave. Destructive membership actions require a second confirmation. The final-admin rule is visible and enforced server-side. Live group updates refresh the list and selected details, removed users return to the conversation list, and changed join epochs remount history. Native dialog traps focus and Escape dismisses unless a write is in progress. The responsive layout is intentionally original.

## Phase 7 polish
Added Settings in the utility rail, native modal for profile and appearance, reactive light/dark/system palette, and a compact contextual reaction affordance with persistent chips and live counts. Theme preference remains local and follows system changes unless explicitly overridden. A ResizeObserver maintains the latest-message position when the thread shrinks if the user was already near the bottom; reading older messages no longer forces a jump on incoming events. Test screenshots use synthetic data only.
