# Authentication UI specification — batch 2C-2 proposal

This is the first UI implementation proposal following public source research. No changes to existing
frontend code in Batch 2C-1. Use the already-implemented API and original system tokens.

## Route and state map
- /: restore session via GET /api/auth/me (credentials: include). 200 -> authenticated workspace;
  401 -> login; network/5xx -> retry state, never silently interpret outage as logged out.
- /login: identifier selector and demo OTP; create-account link; demo account list for convenient
  manual selection. Submitting uses POST /api/auth/login. No auto-login, fake SMS or external services.
- /register: three client-side steps sharing temporary in-memory form state. Identifier -> demo code
  -> profile confirmation. Only the final step posts to registration; do not claim code verification
  before the backend validates it. Successful response routes to authenticated workspace.
- /chats: protected minimal authenticated landing until chat APIs implemented; show own profile,
  truthful under-development message and logout. No fake or disconnected message list.
- Logout: POST /api/auth/logout with browser Origin and credentials; on 204 return to login.
  If network failure, keep truthful uncertain state and retry rather than falsely claim logout.

## Desktop wireframe (>=1024)
+--------------------------+--------------------------------------+
| Quiet indigo-tinted      | [Project mark] Secure Messaging     |
| identity panel           |                                      |
| Original abstract        | Sign in                              |
| conversation illustration| Access your demonstration account   |
| Short product purpose    | [ Username | Phone number ]         |
|                          | Identifier [________________]       |
| Demo only, not E2EE      | Demo code [_________________]       |
|                          | [         Sign in          ]       |
|                          | Create an account                    |
|                          | Demo accounts (expandable list)     |
+--------------------------+--------------------------------------+
Main form column max 440px; left panel 38–42% of viewport, 48px padding; form panel center
with 32–48px padding; card-like boundary only where useful, no fake OS window chrome.

## Mobile/tablet layout
Single column below 1024 unless comfortable desktop split; 24px outer padding (16px at 320),
form max 440px, top brand and concise demo warning, title below; no large hero illustration on
phones. Keep page scrollable with virtual keyboard and landscape. No input hidden behind fixed CTA.

## Screen details
### Login
- Heading: Sign in. Supporting copy: Access your demonstration account.
- Segmented selector: Username / Phone number. Show only corresponding field; preserve typed values
  when toggling as temporary state; submit exactly one identifier.
- Username: trim/lowercase, validate 3–64 characters, leading alphanumeric, allowed period/underscore/
  hyphen. Phone: international + followed by 8–15 digits; no automatic fictional country guess.
- Demo code: one accessible text input, inputmode numeric, max length 6, leading zero preserved,
  paste supported. Hint: This project uses a demonstration code; no SMS is sent.
- Display demo code default 123456 as documented for local demo only; if configured differently,
  do not claim current code. Provide four demo usernames as manual quick-fill choices; fill username,
  no automatic submission.
- Primary button label Sign in; while pending show Signing in, disable repeat submit.
- Secondary link Create account. Inline errors remain with corresponding field; top summary only for
  server/network error, focus first invalid field. Preserve identifier when retrying.

### Registration: step 1 of 3 — Identifier
- Heading Create your account; visible step progress, Back and Continue actions.
- Choose username or international phone. Optional second identifier can be expanded if desired;
  API supports one or both. No form field for passwords, device linking or legal agreement.
- Continue validates local format(s), no network / no OTP request. Back returns to login without
  sending any data.

### Registration: step 2 of 3 — Demo code
- Show identifier summary and Edit/Back control. Single six-digit numeric input with accessible label.
- Copy: Enter the demonstration code. No SMS or verification call will be sent; code is checked
  when you create the account. Continue validates format and advances; no server success implied.
- Do not add countdown, resend fake SMS, real phone verification, PIN or recovery key.

### Registration: step 3 of 3 — Profile
- Display-name field (1–100 characters, one line, Unicode allowed); optional avatar selector
  with initials default and six original first-party geometric SVG choices. Selected state includes
  text/accessible radio label, not color alone. Paths /avatars/avatar-1.svg ... /avatars/avatar-6.svg.
- Preview display name + chosen avatar and identifier summary, no phone displayed unnecessarily.
- Primary Create account posts full JSON once; pending state disables repeat submission.
- 401 returns to demo code step; 409 returns to identifier step; 422 maps relevant errors to step;
  429 displays rate-limit feedback and prevents eager retry; network/5xx leaves inputs in memory.
- 201: clear OTP from component state and navigate to protected workspace; registration cookie
  established by response. No auth token in JavaScript storage.

### Authenticated workspace (temporary)
- Display heading Chats, own name/avatar, concise "Messaging features are being built" text and
  sign-out action. A separate dedicated auth placeholder must not present seed conversations as
  working until conversation APIs are implemented. No mock receipt/presence claims.
- Session restore on full reload and direct navigation. Reject unauthorized access after logout.

### Accessibility and failure states
- Logical tab order; visible focus, native buttons, explicit labels, grouped selector semantics.
- Autofocus only on user-driven stage change (not intrusive initial mobile load).
- Loading state with non-spinning text alternative; aria-live status for errors and pending.
- Failed verification retains identifier; code errors clear/reselect code as appropriate.
- Browser back/forward must be consistent; no double submission or accidental registration.
- Logout network error provides Retry; invalid session 401 goes to login; no leaking token/hash.
- Credentials include; use configured API base. Do not store OTP, session token or personal profile
  in localStorage/sessionStorage. Cookie browser-managed; no third-party asset calls.

## Test plan — next approved implementation
| ID | Scenario | Acceptance |
|---|---|---|
| AU-01 | Fresh / | Loading then login on 401 |
| AU-02 | Login as each demo account | 200, correct display name, no fake chat data |
| AU-03 | Username and phone login | Exactly one identifier submitted |
| AU-04 | Register username only | 201 and authenticated workspace |
| AU-05 | Register phone only or both | Valid payload and profile |
| AU-06 | Incorrect code login | Clear 401 feedback; no navigation |
| AU-07 | Incorrect code register | Returns to code step; profile preserved |
| AU-08 | Existing identifier | 409 returns to identifier step |
| AU-09 | Invalid identifier/name/code | Inline validation, no invalid request |
| AU-10 | OTP paste and leading zero | Single input preserves digits |
| AU-11 | Back and edit | Retain in-memory form state, no request until submit |
| AU-12 | Double click submit | At most one in-flight request |
| AU-13 | Rate limitation | 429 human-readable feedback; retry only after delay |
| AU-14 | Server unavailable | Retry, not false sign-out |
| AU-15 | Refresh signed-in | /me restores correct session |
| AU-16 | Logout | 204, login shown; protected route rejected |
| AU-17 | Two isolated browser contexts | Separate accounts remain independent |
| AU-18 | Keyboard only / labels | All controls reachable; visible focus |
| AU-19 | 320/390/768/1024/1440 widths | No horizontal overflow, usable form |
| AU-20 | Original avatar options | valid local paths and initials fallback |
| AU-21 | No private inputs/branding | Explicit demo language, no Signal assets, no false E2EE |
| AU-22 | Full regression | Backend 100-test baseline and new browser tests pass |

Implementation gate: user approves this specification first. No installation, CI, commit, push
or deployment by approval of UI implementation alone.


## Current onboarding refinement (2026-12-13)
This section supersedes conflicting historical proposal details above.
- The public homepage lives at /; Get started opens /register. The guest form renders immediately while session restoration happens asynchronously. A valid existing session redirects to /chats; an unavailable API does not hide the form. Actual registration/sign-in reports server errors, and /chats always requires authenticated session data.
- Registration defaults to the international phone-number method; username and an optional secondary identifier remain supported. Three stages: identifier, verification code, profile with live name preview and six preset avatars or initials.
- A fixed verification code (default 123456) is checked by the server during account creation; the intermediate step does not claim SMS delivery or completed verification. No real identity proof or E2EE.
- Light is the initial appearance even when the OS uses dark. A user-selected light/dark/system preference remains persisted and synchronized.
- Original welcoming chat preview, clear progress, generous touch targets, keyboard support, and plain product language. The fixed verification and lack of E2EE remain candidly disclosed, with no app-wide demo branding.
- Conversation list updates retain visible rows during background event refreshes; explicit search or tab changes still indicate loading.
