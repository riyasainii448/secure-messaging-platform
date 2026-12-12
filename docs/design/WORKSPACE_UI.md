# Phase 3B workspace
Implemented original three-column desktop shell with indigo utility rail, conversation/contacts
sidebar, and selected preview pane; narrow screens switch to list or selected conversation
with back navigation. Search requests are debounced and cancelled on navigation. Contacts show
real directory results, add/remove and direct conversation creation; errors and retries visible.
Previews and unread counts are returned by the backend and not simulated. Selected chat exposes
only the last-message preview, not history or message sending, until Phase 4. Group member count
is read-only until Phase 6. No fake attachments/calls/stories controls or copied Signal assets.
