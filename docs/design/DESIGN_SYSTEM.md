# Design system — proposed after public UI research

Status: original specification from Batch 2C-1; refined and implemented in Phase 7. See [Phase 7 research](../research/PHASE7_UI_RESEARCH.md).
Evidence: [UI reference research](../research/UI_REFERENCE_RESEARCH.md).
The assignment's interaction model is preserved through an original web UI. Do not copy Signal
logos, stock imagery, proprietary code, precise native artwork, or falsely claim E2E encryption.

## Original visual direction
Use the project name Secure Messaging Platform, a simple original double-message geometric mark
to be drawn during implementation, indigo accents, cool neutral surfaces and readable system
typography. Avoid a pixel-identical Signal interface. No external font requests, copied photos,
marketing slogans or simulated security badges. The first-party avatar collection will consist of
original geometric illustrations (or initials fallback), not people from screenshots.

## Design tokens (proposed)
| Token | Light | Dark |
|---|---|---|
| canvas | #F7F8FA | #171A21 |
| surface | #FFFFFF | #20242D |
| accent | #4268D9 | #89A4FF |
| accent foreground | #FFFFFF | #171A21 |
| outgoing bubble | #DDE8FF | #29447D |
| incoming bubble | #EEF1F5 | #303642 |
| main text | #20252E | #F0F3F8 |
| secondary text | #596371 | #A5ADBA |
| subtle border | #E1E5EC | #343B48 |
| error | #B32635 | #FF808A |
| success | #247A4B | #76C89B |

Phase 7 implements these core light/dark tokens with semantic surface, control, bubble and status variables. System, Light and Dark preferences are stored locally.
Ten tested color pairs exceed 4.5:1: white/accent 4.98; main/light surface 15.38;
secondary/light canvas 5.73; light outgoing/main 12.49; error/light surface 6.47;
dark main/surface 13.97; dark secondary/canvas 7.70; dark accent foreground/accent 7.31;
dark outgoing/main 8.52; dark error/surface 6.44. Validate all actual state combinations later.

## Typography and geometry
- System font stack: system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif.
- H1 28px/34, weight 650; screen header 20px/26, weight 600; subheading 16px/22, weight 600.
- Body/input/message 15–16px/22–24; metadata 12px/17; helper 13px/19.
- Spacing: 4, 8, 12, 16, 24, 32, 48px. Standard input 48px high; main action 48px;
  icon button 44px min touch target, glyph 20–22px. Radius input/button 12px, bubble 16px,
  dialog/card 20px. Borders 1px; use focused outline with 2px accent plus 2px offset.
- Forms use visible labels, helper text and inline errors; never placeholders alone.
- Motion: 120–180ms for subtle hover, reduced-motion fallback; no decorative animation in auth.

## Layout breakpoints
| Width | Shell behavior |
|---|---|
| <640px | One active pane, list or thread; back button to list; bottom nav belongs to list, composer belongs to thread. |
| 640–1023px | Compact navigation; two panes only if list >=260px and thread >=320px, otherwise one active pane. |
| >=1024px | 64px utility rail, 320–360px conversation list, flexible thread; details panel only when sufficient width. |

Use min-width:0 on flex/grid children, 100dvh when available, safe-area insets, independent
sidebar/thread scrolling, long text wrapping, no horizontal page overflow at 320px or 200% zoom.

## Main workspace components (future phases)
| Component | Design and interaction |
|---|---|
| Navigation | Utility rail desktop, labeled mobile tabs for Chats, Calls, Stories; profile/settings action; unsupported tabs explicitly Coming Soon. |
| Conversation list | Header + new-chat action, search box, list rows sorted by latest activity; row min 72px, avatar 40px, title weight 600, preview one/two lines, timestamp and unread badge aligned right. |
| Search and filters | Search input with label, clear action, status when loading; empty/no results distinguish network error; unread filter optional but functional if exposed. |
| Chat header | 64px desktop / 56px mobile; avatar, name, group count or presence if real, back mobile; details action; call placeholder clearly labeled. |
| Message thread | Padding 16px mobile / 24–32 desktop; incoming left/outgoing right; max 76% width mobile, min(70%, 560px) desktop; message group sender label; day separator, timestamps and state with accessible name; wrap long text. |
| Composer | Fixed within thread flex layout, textarea 48px minimum, grows to 120px then scrolls; send enabled only nonblank valid input; Enter sends on desktop, Shift+Enter newline; touch send explicit. |
| Receipts | Sending spinner, sent single-check, delivered double-check, read distinct filled/colored double indicator (and accessible text); failed has retry. Actual database/WS state only. |
| Group detail | Header action opens right panel on spacious desktop or dedicated mobile screen; members list, role badges; admin add/remove with confirmation; normal member cannot act. |
| Reactions | P1 picker accessible by visible action and keyboard, not hover-only; compact chips below bubble; one reaction per user, toggle or replace. |
| Settings | Profile, Privacy, Notifications, Appearance, Linked Devices. Implement only supported controls; label placeholder sections, never fake encryption. |
| Dialogs and toasts | Modal focus trapped/restored, Escape/cancel, action confirmation; toast with aria-live and visible text, no duplicate notices. |
| Loading/empty/error | Skeleton or loading status, useful empty action, retry for network failures, explicit reconnect indicator, disabled send if required. |

### Interaction rules
- Do not show non-working attachment, archive, pin, disappearing timer, voice record or message edit
  actions as if functional. Optional/deferred items either omitted or explicitly labeled.
- Calls, Stories, Linked Devices are user-selected Coming Soon sections, not real workflows.
- Group chat status aggregates per recipient; show details if later implemented.
- Presence/last-seen and unread states must use backend-controlled data, not marketing screenshots.
- Privacy statement describes what is implemented: simulated OTP, no genuine end-to-end encryption.
- Screen list: boot/auth, login, registration identifier/code/profile, authenticated workspace,
  contacts/search, direct/group list, chat, group creation, details/members, settings, placeholders.

## Acceptance gates
Visual audit at 320, 390, 640, 768, 1024, 1440px; mobile keyboard and scrolling; 200% zoom;
keyboard-only navigation, focus contrast, labels and live states; all real actions tested; no
horizontal overflow and no copied branding. See [Auth UI spec](AUTH_UI_SPEC.md) for the next batch.

## Phase 7 refinement
The system appearance is the default; explicit Light and Dark override it. The browser theme is applied before hydration and remains local to this browser. Use color-scheme and semantic light-dark CSS values. The utility rail includes Settings; group details remain contextual. Profile edits use six existing first-party avatars or initials. Reaction controls are always discoverable and keyboard/touch accessible, with selected chips distinct by border and pressed state. The outgoing read icon uses contrast-aware blue rather than pale cyan on the light bubble. No new external assets or custom fonts.

Measured contrast of nine representative foreground/background pairs in each theme: surface text, surface metadata, incoming text and metadata, outgoing text and metadata, primary action, read indicator, group sender label. Worst light pair 4.95:1 (outgoing metadata), worst dark pair 5.36:1 (incoming metadata) after raising dark outgoing metadata from 4.19:1 to 6.10:1. This is a token-pair check, not a full WCAG audit.
