# Public UI reference research — Batch 2C-1

Research date: 2026-12-12. Public web sources only. No private chats, device registration, account
access, proprietary code, downloaded screenshots or copied assets. Visual observations are based on
the displayed public product imagery; dimensions in the design specification are original proposals,
not measurements of Signal's native implementation.

## Evidence register

| ID | Source | Evidence reviewed | Finding / implication |
|---|---|---|---|
| V01 | https://signal.org/download/ | Visually inspected public page, mobile and desktop product images | Conversation-first desktop and focused mobile screens; native desktop requires linked mobile installation. |
| V02 | https://signal.org/assets/images/screenshots/download-desktop-windows.png | Visually inspected standalone image | Left utility rail, Chats title/compose/menu, search/filter row, selected conversation, avatars, preview, timestamps/unread count, header actions, incoming gray and outgoing colored messages; group sender names and compact reactions. Bottom composer cropped. |
| V03 | https://play.google.com/store/apps/details?id=org.thoughtcrime.securesms | Visually inspected official developer gallery screenshots 1–5 | Screen 1: mobile chat list with avatar, search, grouped rows, unread, compose controls and bottom navigation. Screen 2: dark chat, back/header actions, alternating message bubbles, timestamp/receipt, bottom composer. Screens 3–4: call and story workflows (defer). Screen 5: group sender labels, media/voice/file examples and attachment tray. |
| V04 | https://support.signal.org/hc/en-us/articles/6829998083994-Phone-Number-Privacy-and-Usernames-Deeper-Dive | Visually inspected privacy-setting image and text | Settings use a title, grouped choices, selection checks and explanatory text. Profile visibility does not equal username discovery. |
| T01 | https://support.signal.org/hc/en-us/articles/360007318691-Register-a-phone-number | Official standard onboarding flow | Phone entry and confirmation precede code entry, then completion. Adapt sequence rather than simulate SMS. |
| T02 | https://support.signal.org/hc/en-us/articles/360007059952-Edit-my-Profile | Official profile documentation | Required name, optional photo, explicit save; separate display name from unique identifier. |
| T03 | https://support.signal.org/hc/en-us/articles/360007459591-Signal-Profiles-and-Message-Requests | Profile behavior | First name required, photo optional; do not require real personal photo. |
| T04 | https://support.signal.org/hc/en-us/articles/360007320551-Linked-Devices/ | Device linking | Desktop linking is not the web assignment's auth workflow. Do not create fake QR/linked-device flows. |
| T05 | https://support.signal.org/hc/en-us/articles/11197884108826-Phone-Numberless-Registration-for-Android-beta | Android beta phone-less account flow | Official beta uses account/recovery keys; our username + fixed OTP does not implement this or payments. |
| T06 | https://support.signal.org/hc/en-us/articles/360007060212-Send-a-message | Send workflow | Compose -> select/search recipient -> text -> send; Enter on desktop. |
| T07 | https://support.signal.org/hc/en-us/articles/360007319331-Group-chats | Group creation | Select members then name group then create. |
| T08 | https://support.signal.org/hc/en-us/articles/360050427692-Manage-a-group | Group management | Header/menu opens member/settings view; admin role, explicit removal confirmation. |
| T09 | https://support.signal.org/hc/en-us/articles/360007320751-How-do-I-know-if-my-message-was-delivered-or-read | Receipt semantics | Distinguish sending, accepted, delivered, read; backend state is authoritative. |
| T10 | https://support.signal.org/hc/en-us/articles/360020798451-Typing-Indicators | Typing behavior | Ephemeral animated indication, privacy-aware; do not persist typing messages. |
| T11 | https://support.signal.org/hc/en-us/articles/360039929972-Message-Reactions | Reaction behavior | Compact reaction strip and contextual picker; keyboard-accessible action needed, not hover only. |
| T12 | https://support.signal.org/hc/en-us/articles/360009091591-Navigate-to-Settings | App/chat settings | Separate account settings from per-conversation details. |
| T13 | https://support.signal.org/hc/en-us/articles/360036517511-Signal-Desktop-Keyboard-Shortcuts | Desktop interaction | Keyboard navigation and compose/send; broader shortcut support is optional. |
| T14 | https://support.signal.org/hc/en-us/articles/6712070553754-Phone-Number-Privacy-and-Usernames | Identifier privacy | Prefer display name and username in general chat; never casually expose personal phone numbers. |
| T15 | https://signal.org/brand/ | Official brand usage guidelines | No Signal trademark, mark, screenshot, icon, product wording or proprietary assets in the implementation. |
| T16 | https://support.signal.org/hc/en-us/articles/360007059792-Signal-PIN | PIN versus SMS code | Account PIN/recovery are distinct. Do not display a fake PIN, restore or registration-lock flow. |
| T17 | https://support.signal.org/hc/en-us/articles/360007059812-Read-Receipts | Read receipt feature | Signal has an optional privacy preference; assignment requires receipt functionality. Do not offer a pretend working preference until implemented. |
| T18 | https://support.signal.org/hc/en-us/articles/360048678832-Pin-or-Unpin-Chats | Pinning | Recognizable extra feature; omitted from MVP rather than a non-working control. |
| T19 | https://support.signal.org/hc/en-us/articles/360007321231-Archiving-or-unarchiving-chats | Archive workflow | Archive is outside mandatory assignment; omit rather than mimic a nonfunctional action. |

## Visual synthesis

- Desktop: persistent navigation, list search near top, quiet row boundaries, avatars and title first,
  preview/time/unread second. The conversation header anchors identity and context actions. The
  conversation occupies the remaining width; group sender names are adjacent to incoming bubbles.
- Mobile: list and thread are separate views with a back path; avoid shrinking all desktop columns
  onto phone screens. The thread header stays compact and composer stays reachable near the bottom.
- Message hierarchy: readable text, subdued timestamp, status icon as secondary information;
  outgoing/incoming distinguished by alignment and surface as well as color. Reaction chips belong
  to individual messages, not the entire thread.
- Settings: grouped controls, clear labels, explanatory copy, current selection, destructive action
  confirmation. Use original controls, not Signal's icon or artwork.
- Group creation: member selection then naming. Group membership view must separate administrator
  permissions from ordinary members.
- Onboarding: official standard flow is documented but no authoritative public full set of native
  onboarding screens was rendered. The proposed web onboarding layout is original, not a screenshot
  reconstruction. Account registration and OTP differ from native desktop linking and Android beta.

## Research limitations

Apple App Store listing was retrievable as text but the public gallery returned an error in the
browser; iOS layout-specific observations are limited to official public support imagery. No current
native onboarding, dialog or settings screenshots beyond the public privacy example were inspected.
Public Google Play app screenshots are promotional examples, not proof of every current runtime
interaction. No external asset was saved to the project. More focused source checks will precede
the messaging implementation when necessary.
