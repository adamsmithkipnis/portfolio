# AGENTS.md

macos desktop environment on the web. next.js, react, tailwind, supabase.

this file captures the patterns and conventions that matter most when working in this codebase. it should grow as new patterns emerge and stay trimmed as old ones become obvious.

## how to work in this repo

1. read `docs/design-system.md` before touching any UI — it defines colors, tokens, sidebar patterns, and has a checklist for new apps
2. run `npm run check` after making changes — it runs lint, Node tests, typecheck, and the production build

## key files

| path | purpose |
|------|---------|
| `lib/app-config.ts` | app registry (all apps defined here) |
| `lib/content-files.ts` | mounts the build-time case study tree into Finder's paths |
| `config/bookmarks.ts` | Safari's favorites — the only place external links are defined |
| `public/archive/smithkipnis/` | the archived squarespace site Safari frames, served at `/website` |
| `system/content/generated.ts` | **generated** content tree — run `npm run content` |
| `lib/window-context.tsx` | window state machine (open/close/focus/minimize/drag/resize) |
| `lib/sidebar-persistence.ts` | view state persistence + `clearAppState()` |
| `lib/ios/` | iOS shell state, history mirror and gesture recognition (pure, tested) — see `docs/ios-shell.md` |
| `components/ios/` | iOS shell (device frame, Home Screen, dock, home indicator, Control Center, Notification Center, Today View), at `/ios` while it is built |
| `system/ios/` | iOS design primitives (glass, bars, sheet) |
| `lib/desktop/z-index.ts` | z-index layers: windows 1-50, dock 60, menu bar 70, fullscreen 80, overlays 90-100 |
| `components/desktop/` | desktop shell (dock, menu bar, window, notification center) |
| `components/apps/` | all app implementations |

## living docs

read before building, update when you ship:

| file | update when |
|------|-------------|
| `AGENTS.md` | new patterns or conventions emerge |
| `docs/design-system.md` | new UI components or design tokens added |
| `docs/document-apps.md` | TextEdit/Preview launch behavior or empty-state UX changes |
| `docs/ios-shell.md` | iOS shell gesture model, architecture, or phase status changes |
| `docs/weather-scenes.md` | weather scene architecture, shared renderer behavior, or effect tuning changes |
| `README.md` | new apps added or architecture changes |

## conventions

- **state persistence**: sessionStorage for per-tab view/runtime state and the complete desktop window layout; localStorage for durable user content, preferences, and anonymous identity. window close clears app view state via `clearAppState()` automatically
- **window management**: `useWindowManager()` for operations, `useWindowFocus()` for focus state
- **desktop vs mobile**: use `isMobileView` / `isDesktop` prop, never raw viewport queries
- **hover states**: gate hover-only styles with Tailwind's `can-hover:` variant so touch devices never get sticky hover treatments
- **menu system**: menus are mutually exclusive via `openMenu` state in `menu-bar.tsx`. panel-style menus follow the `status-menus.tsx` pattern. use `useClickOutside()` for dismissal
- **app discoverability + availability**: define Dock, Finder, and mobile support policy in `lib/app-config.ts` (`showOnDockByDefault`, `showInFinderApplications`, and `mobile.*`). avoid hardcoded app-id allow/deny lists in app components
- **case study content**: `content/work/<project>/` is the source of truth — adding a project is creating a folder, never a registry edit. `npm run content` regenerates the bundled tree (`predev`/`prebuild` do it for you). case study sections open in Preview windows (`PreviewFileType` includes `case-study`); column view previews them on selection. see `docs/CONTENT-MODEL.md`
- **default window size**: apps with `fillDesktop` in `lib/app-config.ts` (Safari, Finder) open at a viewport-relative size, centered (`viewportSizedPreset` in `lib/window-fit.ts`); others use their fixed `defaultSize`. session-persisted sizes are never re-fit
- **finder + document apps**: Finder is multi-window on desktop. keep per-window Finder browsing state inside the Finder window/app pair, and keep TextEdit/Preview launch roots aligned with `components/desktop/desktop.tsx`, route files, and `docs/document-apps.md`
- **weather scenes**: weather visuals are shared between the weather app and notification center. use `components/apps/weather/weather-scene-effects.tsx` for scene rendering and `lib/weather.ts` for palettes/effect selection instead of duplicating scene markup

---

# fork-specific conventions

this is a fork of [alanagoyal/alanagoyal](https://github.com/alanagoyal/alanagoyal) (MIT),
being reworked into a personal portfolio with macOS Tahoe visual fidelity.
everything above is upstream's; everything below is ours.

**read `docs/PLAN.md` for phases and decisions before starting work.**

## design tokens — non-negotiable

colors, type, and control metrics are **extracted from macOS via AppKit**, not
hand-authored. see `design-tokens/README.md`.

- **never hardcode a color.** use `var(--color-*)` or the tailwind token
- **never edit `design-tokens/tokens.css` or `tailwind.tokens.js`** — they're
  generated. change `extract-tokens.swift` or `build-tokens.mjs` and regenerate
- labels are semantic alpha over black/white (`rgb(0 0 0 / 0.85)`), not opaque
  hex. preserve that — it's how the OS composites
- **blur radii are hand-seeded, not extracted.** `NSVisualEffectView`'s backdrop
  blur is composited by the window server and can't be read programmatically.
  tune visually; never present the seed values as measured

```bash
cd design-tokens && swift extract-tokens.swift > tokens.json   # re-extract from OS
cd design-tokens && node build-tokens.mjs                      # regenerate CSS + tailwind
```

## fonts — licensing

**never embed the SF font files.** apple's license permits system font use in
apps and mockups but not web embedding. use `-apple-system` (already in
`--font-sans`); apple devices resolve to the real system font, everyone else
falls back to Inter.

## layer discipline

dependencies point **downward only**: shell → apps → system.

- design primitives import nothing from apps or the desktop shell
- **no app imports another app**
- the shell reads the app registry (`lib/app-config.ts`); it never reaches into
  an app's internals

if a change requires violating this, the change is wrong — fix the boundary.

## platform seam (for a future iOS shell)

keep app **content** separate from app **chrome**. content components render
data and own state; platform wrappers supply the frame. this is what makes
adding an iOS shell later a new chrome layer rather than a rewrite.

the iOS shell is being built in phases; `docs/ios-shell.md` is the plan of
record. two rules from it apply everywhere:

- **never fight a real edge gesture.** the visitor's OS and browser own the
  physical screen edges. simulated gestures start in shell-owned strips inside
  the viewport, and the real back swipe is made to do the simulated back through
  history entries
- **every gesture has a tap equivalent**
- **the shell owns browser history.** an app moves through `IOSAppNavigation`
  (`types/ios.ts`) and never calls `history` itself; an entry is pushed only
  inside the tap that causes it; a framed page must not add entries of its own
- which apps the shell shows, and under what name, is `ios` in
  `lib/app-config.ts`

iOS tokens come from UIKit (`design-tokens/extract-tokens-ios.swift`, iOS 27)
and are scoped to `[data-shell="ios"]`; the same never-hardcode and
never-edit-generated rules apply. in Tailwind they carry an `ios` name
(`bg-ios-system-background`, `text-ios-body`, `font-ios`). a new type style
must also be listed in `lib/utils.ts`, or `cn()` drops it beside a text colour
(`tests/ios-class-merge.test.ts` checks this).

## upstream

synced once at tag `baseline-upstream`. **do not bulk-merge upstream** — the
re-skin and pruning make merges conflict-heavy and low-value. cherry-pick
security fixes and bug fixes in unmodified logic only:

```bash
git fetch upstream && git log --oneline HEAD..upstream/main
git cherry-pick <sha>
```

keep `LICENSE.md` and the attribution in `README.md`.

## AI chat

messages runs through the braintrust proxy to gpt-5.2 (`GROUP_CHAT_MODEL` in
`lib/messages/group-chat-model.ts`).

`/api/chat` **must** keep: per-IP rate limiting, the sliding history window (last
40 messages / 12k chars, `lib/messages/history-window.ts`), and a `max_tokens`
cap (~300). it's a public endpoint — an unguarded one is the only
real cost risk in this project.

the claude app's `/api/claude` follows the same rules: per-session and per-IP
rate limits, the same history window, a per-message cap, and a `max_tokens`
cap (1500, `lib/claude/model.ts`). it goes through the braintrust proxy, which
needs an anthropic key in braintrust's ai providers. each visitor gets
`claude-sonnet-5-5` for their first `SONNET_ANSWERS_PER_VISITOR` (10) answers,
then `claude-haiku-5-5`; the count is kept per session cookie in server memory
(`lib/claude/visitor-usage.ts`). don't send `temperature` — these models 400
on non-default sampling. the key is meant to run on the max plan's monthly api
credit with auto-reload off, so running out stops replies instead of billing.
`CLAUDE_APP_MODEL_OVERRIDE` is for local testing only — never set it in
production. the model answers only from `lib/claude/portfolio-facts.ts`
(built from `config/case-studies.mjs`), and its tool calls are matched against
known slugs and page ids in `lib/claude/tools.ts` before the desktop acts on
them. model output is rendered as markdown **without** `rehype-raw`.
example chats in `data/claude/example-chats.ts` must be real sessions; they
stay hidden while `EXAMPLE_CHATS_READY` is false.

if a persona speaks as a real person it must be clearly labeled AI. **never
fabricate quotes or testimonials attributed to real people.**

## content

case studies are MDX under `content/`; the filesystem is the information
architecture. see `docs/CONTENT-MODEL.md`. adding a project = creating a folder.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
