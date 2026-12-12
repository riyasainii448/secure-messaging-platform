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
