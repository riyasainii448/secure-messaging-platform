# Public landing page design — pre-deployment refinement

Reference consulted: https://signal.org/ (public homepage, checked 2026-12-12). The page's journey introduces the product and then covers privacy, messaging, calls, expression, groups, distraction-free use, the organization/CTA and footer. Its content/asset identity is not copied. The assignment is an independent demo with original branding and deliberately different composition, palette, copy, cards, typography and illustrations. No external Signal logos, photos, source code, font files or assets are included.

## Adaptation matrix

| Public reference section type | Implementation at `/` |
| --- | --- |
| Header and download CTA | Original project mark, section anchors, signup/login (real routes) |
| Main hero and product imagery | Original desktop and mobile chat mockups rendered as HTML/CSS with existing first-party avatar SVGs; floating animation |
| Privacy overview | Accurate session/membership explanation and conspicuous simulated-verification/no-E2EE caveat |
| Text messaging | Live text/receipt illustration and factual feature copy |
| Calls | Original conceptual illustration labeled planned/coming soon; no false call capability |
| Expression | Emoji reaction illustration and actual implemented reactions |
| Group chats | Original group composition and implemented member management |
| Focus section | Original conversation orbit visual; no ad panels in this demonstration |
| Final CTA / about | Web signup/login and actual repository link, no invented nonprofit/donation claim |
| Footer | Section links, real web routes and project resources; independent project disclosure |

The page is public and has no dependency on auth API availability. Login/register still use the existing guest session gate; authenticated users who enter those routes continue to chats. `/chats` remains protected. The original app styling remains separate from landing CSS modules. Motion respects `prefers-reduced-motion`, local avatars are not downloaded from third party, and no proprietary photos or fonts are reused.

## Implementation
- `frontend/src/app/page.tsx`: sections/illustrations/links/metadata.
- `frontend/src/app/landing.module.css`: responsive layout, styles and keyframes, original system typography.
- `frontend/tests/landing.spec.ts`: public route, actual navigation, backend outage behavior, viewport/scroll and reduced motion.
- Auth frames link to the public homepage; existing session tests directly use `/login`.

## Public-site refinement, 2026-12-13
Reviewed the public homepage again and the public help center (https://support.signal.org/hc/en-us), blog (https://signal.org/blog/), and developer documentation (https://signal.org/docs/). Adapted section categories and navigation, not their exact expression. The public header now links to original Help, Blog, Developers and Our mission pages; English-only selector explicitly indicates other languages are coming soon. Get started links to registration; no donation call to action.

The homepage uses an original pale-blue photo-led hero with a moving phone mockup and original illustrated plant banner. Two new generated original photographic assets (`frontend/public/landing-hero-original.webp` and `frontend/public/landing-blog-original.webp`) depict fictional people in a cafe and a humorous coding desk, respectively. Both are optimized WebP files; no Signal assets, font files or exact UI are copied. The support page provides original local searchable FAQ content and is explicitly not official support; the other pages contain user-requested lighthearted assignment copy.
