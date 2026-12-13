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


## Interior visual refinement (2026-12-13)
Revisited public Signal support descriptions of settings, group management and appearance. Adapt familiar interaction patterns, while keeping an original distinct indigo/neutral identity and original geometric illustration.
- Desktop: 72px utility rail with a profile shortcut, main chat/contact tabs and settings anchored at the bottom. Fresh white/light neutral sidebar, grouped search and filters, selected accent stripe, readable previews, bold unread rows and truthful live presence dots.
- Thread: compact avatar/title header, direct conversation info and group detail actions, live connection dot, subdued manual refresh, date chips, deep indigo outgoing and neutral incoming bubbles. White outgoing body text and metadata pass a minimum 6.39:1 contrast across measured states. Keep receipt labels, reaction controls and existing history/retry logic.
- Composer: one-line by default, grows with multiline content, accessible icon-only send/retry, visible typing state and connection guidance. Mobile remains single pane at 320px, with back navigation and compact controls.
- New empty-conversation illustration is rendered with original CSS and icons. Contact detail dialog shows actual profile and presence without exposing private phone data. Profile avatar opens existing editable settings. Group create/details have clearer profile summaries, selection and admin controls. No new nonfunctional calling/media buttons.
- Light default, explicit dark/system choices and all existing backend contracts retained. Existing dialog focus trap, Escape behavior and confirmation actions are retained.


## Reply and typing refinement
Public reference: https://support.signal.org/hc/en-us/articles/6851465208986-Reply-to-a-specific-message and https://support.signal.org/hc/en-us/articles/360020798451-Typing-Indicators. Original accessible reply control next to reaction action; click to select, composer preview with sender/excerpt, cancel X and Escape, quoted card within the sent bubble. If the original is loaded, the quote can scroll to it. Retry retains the selected quote and client ID. The server masks a pre-join quote rather than exposing historical content. Animated three-dot typing bubble with real sender label, no animation under reduced motion. Delivered and read receipt icon weights differ while accessible names remain.


## Final dashboard and onboarding refinement
Reference review: official Signal registration, Note to Self and screen security documentation. The supplied private screenshot ZIP could not be materialized; no screenshot contents are claimed or published. Used the user's detailed description and public workflows, preserving Pingnal's distinct visual design.
- Dark is default for /chats; public pages and auth stay light. Existing explicit device preference is honored in the workspace, with a short reduced-motion-aware route appearance transition.
- Mobile profile shortcut, new-account welcome cards, searchable new-message contact list, three-dot actions, real Note to Self, grouped attachment menu and emoji insertion. Unimplemented archive/contact/location sharing clearly labeled Coming soon.
- Note to Self is created on demand with a reserved self key and one authorized member. It reuses actual message/history/file/quote/reaction infrastructure; ordinary direct-chat self-selection remains rejected. No schema change.
- Phone-first registration confirms identifier and fixed-code verification, profile preview and help/privacy guidance. No fake SMS or PIN.
- Native platform screenshot protection cannot be guaranteed by an ordinary browser app; no screenshot interception added.
