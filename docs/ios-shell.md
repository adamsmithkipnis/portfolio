# iOS shell

phones get a simulated iOS 27, held to the HIG the way the desktop is held to
Tahoe. this doc is the plan of record and the rules that keep the simulation
from fighting the visitor's real phone.

**status: phase 1.** the shell runs at `/ios`, unlinked and `noindex`. nothing a
visitor sees has changed: a phone on `/` still gets the archived site, and app
routes still open `components/mobile/mobile-shell.tsx`. it is on the
site's existing theme colours inside the apps not yet converted; the shell's own
chrome, the primitives and Safari are on the UIKit tokens (iOS 27.2).

## the gesture model

the visitor's OS and browser own the physical screen edges. a page cannot
intercept a swipe that starts there, and should not try. so:

> **never fight a real edge gesture. move ours inside the viewport, or make the
> real one do the right thing.**

| simulated gesture | what really owns it | what we do |
|---|---|---|
| swipe up from the bottom (home, switcher) | OS home gesture, browser toolbar | the simulated screen is inset from the real one with a deep chin, so the simulated home indicator sits well clear of the physical edge, in a strip the shell owns (`touch-action: none`). a touch that starts in the strip is ours, as is one that starts in the upper part of the chin just under it (the strip is short, and the frame's round corners cut into it); one from the physical edge stays the OS's. apps pad with `--ios-safe-bottom`, as real apps respect the safe area |
| edge swipe back | Safari / Android back | **align, don't block.** every app open and in-app push writes a history entry (`pushUrl` in `lib/set-url.ts`), inside the tap that causes it, so the visitor's real back swipe *is* the simulated back. a transition caused by `popstate` is instant, because the browser already animated it; a tap on the back chevron animates |
| pull down from the top (Notification Center, Control Center) | pull-to-refresh, the real status bar | the start zone is our simulated status bar, inside the viewport. the body never scrolls (`h-dvh`, `overscroll-behavior: none`) |
| pull down on Home (Spotlight) | pull-to-refresh | as above, plus the Search pill above the dock as a tap target |
| swipe right on Home (Today View) | Safari / Android back, which start at the screen edge | the swipe is read on the Home Screen page itself, inside the frame (`resolvePageSwipe`); the Today mark beside the page dot above the dock is the tap equivalent |
| pinch, double-tap, long-press | page zoom, the text callout | `touch-action: pan-x pan-y` on the shell root (not `manipulation`, which still allows pinch-zoom); `-webkit-touch-callout: none` and `select-none` on chrome |
| any gesture over Safari's iframe | the iframe swallows touches | gesture strips are shell-owned and sit outside the iframe |

rules that follow from it:

- **every gesture has a tap equivalent.** tap the home indicator for the
  switcher, the status bar clock for Notification Center, its right cluster for
  Control Center, the Today mark for Today View, a card to open it. this is also
  the accessibility path.
- **the landing teaches the model.** a tab with no saved scene arrives in the
  App Switcher with Safari centred and showing the site, Messages and Files
  behind it (`LANDING_STACK` in `components/ios/scene-provider.tsx`), and one
  line above the home indicator saying how to leave. see "the landing" below.
- **recognition is pure.** `lib/ios/gestures.ts` classifies pointer samples and
  is tested without a DOM. its thresholds are hand-seeded and tuned by feel;
  none is a measured iOS value.

### the phase 0 spike

`/ios-spike` (unlinked, `noindex`) is a throwaway page that tests exactly the
table above on a real device. it is a guided run: one instruction at a time,
and the page records the outcome itself (which gesture resolved, whether the
browser took the touch with a `pointercancel`, whether the page was hidden,
resized, reloaded or zoomed, whether back stepped one level). the tester only
supplies the finger. at the end the run is posted to `/api/ios-spike`, which
writes it to the function log under a four-character code shown on screen;
search the runtime logs for `ios-spike-result <code>`.

touches cannot usefully be injected instead: synthetic swipes are not
guaranteed to trigger a phone's own navigation gestures, which is the thing
under test.

run it in each of: iOS Safari, iOS Chrome, Android Chrome with gesture
navigation, Android Chrome with three-button navigation. an iPad is a partial
stand-in for an iPhone: same engine, but no browser toolbar at the bottom, so
iPhone Safari's bottom edge stays unverified until an iPhone run.

if the bottom strip is unreliable anywhere, the fallback is to inset the
simulated screen as a rounded "device within the device", so no simulated edge
touches a physical one.

delete `app/ios-spike/`, `app/api/ios-spike/` and `components/ios/spike/` once
the table is confirmed.

### findings so far

- **the chin is confirmed (2026-11-29).** on the inset build, at 56px, every
  home-indicator step passed with no `pointercancel` on iPad mini Safari and on
  Android Chrome with gesture navigation, the two cases where the page reaches
  the bottom of the glass. iPhone Safari is still untested.
- **push a history entry only inside the tap that causes it.** the spike used
  to create its two entries from an effect. on the iPad, Safari's back arrow
  stepped past both and left the page: Safari skips entries a page makes
  without a user gesture, and not consistently, since an earlier run passed.
  the rule for the shell: one entry per interaction, pushed in the handler,
  never from an effect or a timer. the reworked step is not yet re-run on
  device.
- **`touch-action` stops at an iframe on WebKit.** pinch held at 1× on our own
  content and zoomed the framed site to 2.45× on the iPad (Android Chrome held
  both). the Safari app's `BrowserFrame` must set `touch-action: pan-x pan-y`
  on the framed document's root and cancel WebKit's `gesturestart` /
  `gesturechange` there. not yet re-run on device.
- **tablets get their own back swipe.** in a centred phone-sized frame the real
  edge swipe is nowhere near the simulated edge, so where the frame has more
  than 40px beside it, a strip on its left edge goes back
  (`resolveEdgeBack`). phones do not get one: the frame is at the glass, the
  real back swipe fires there, and answering it twice would go back twice.
- **iPad Safari (2026-11-29): a bar on the physical bottom edge loses to the
  OS.** iPad Safari has no bottom toolbar, so the simulated home indicator sat
  directly over the real one. every swipe from it ended in `pointercancel` and
  backgrounded Safari. pull-downs, list scrolling and real back all worked.
  **decision: the fallback is now the design.** the simulated screen is inset
  as a device within the device, with a chin deep enough that its home
  indicator is clear of the system gesture zone. on a tablet that is a
  phone-sized frame, centred. the chin depth (56px in the spike) is hand-seeded
  and still to be confirmed on device. the same exposure applies wherever the
  page reaches the bottom of the glass: Android gesture navigation, and any
  browser in standalone mode.
- **Android Chrome, three-button navigation (2026-11-29): the model holds.**
  flick, pause, both over the framed site, list scrolling beside the strip,
  both pull-downs and real back all resolved correctly, with no `pointercancel`,
  no viewport resize and no reload. three-button navigation has no bottom-edge
  OS gesture, so this run does not test the main risk; the gesture-navigation
  run does.
- **`touch-action: manipulation` does not stop pinch-zoom.** that run zoomed
  the page to 5×. the shell root uses `pan-x pan-y` instead. whether that
  reaches into the Safari app's iframe is what the spike's last step checks.
- **a late lift read a flick as a pause.** over the framed site, the finger's
  lift can be reported well after its last move. measuring speed up to the lift
  read zero and opened the switcher; one real flick and every emulated one over
  the iframe did this. `releaseVelocityY` now measures up to the last movement,
  and only a gap of `pauseMs` or more counts as a pause.
- **the switcher is a pause, not a distance.** the first real run sent a slow
  drag Home because it travelled far. `resolveHomeGesture` now decides on
  release speed alone, and `isHomeGesturePaused` lets the shell show the card
  settle ("Let go") before the finger lifts. once that has shown, lifting
  cannot turn into a flick.
- **a short swipe is the switcher, and the app follows the finger.** on the
  phone a fast swipe went Home with nothing seen to move, and on the iPad a
  swipe let go of early still lands in the switcher. a flick now goes Home only
  from `homeTravelFraction` of the screen up (0.35, raised from 0.2 after
  corner swipes meant for the switcher kept going Home; still a guess); anything shorter opens the
  switcher. the app in front tracks the drag (up, across and shrinking), snaps
  back on a cancel, shrinks away on Home and settles into its card from where
  the finger left it.
- **a tap right after a flick loses its `click`.** in Chromium touch emulation
  a tap within roughly 400ms of a flick gets `pointerdown` and `pointerup` but
  no `click`. not yet confirmed on a real device. if it holds, Home Screen
  icons should act on `pointerup`, so a quick flick-home-then-tap is not eaten.

## reference: what real iOS looks like

fidelity is checked against the real thing, not memory.

- **the iOS Simulator** on the extraction Mac (iPhone 18 Pro, iOS 27.2) is the
  reference for iPhone layouts. `xcrun simctl launch <udid> <bundle id>` opens
  a system app and `xcrun simctl io <udid> screenshot` captures it;
  `xcrun simctl ui <udid> appearance dark` switches scheme. it has Safari,
  Files, Messages, Settings and Calendar; it has no Notes and no third-party
  apps, and nothing can tap it from the command line, so only each app's first
  screen and what a URL scheme reaches (`sms:`, `shareddocuments:`) can be seen.
- **a real device** over USB (`xcrun devicectl device capture screenshot`) needs
  Developer Mode turned on on the device. not yet used.

what the reference showed, and the shell now follows (iOS 27, light and dark):

- controls float in glass capsules over the content: Safari's back button,
  address and right-hand button; Files' back button and its tab bar.
- search fields are 44pt capsules. in Settings and Messages the field floats at
  the **bottom** of the screen; in Files it sits under the title.
- Files has a tab bar: Recents, Shared, Browse.
- grouped lists: 52pt rows, a 30pt icon, the separator starting at the row's
  text, cards about 26pt round.
- Home Screen: 64pt icons in four columns, rows 100pt apart, a glass dock inset
  18pt.
- an app opened from another shows "◀ Files" under the clock, which goes back.

sizes measured from those screenshots are `--ios-*` variables under "measured"
in `design-tokens/tokens.ios.css`; they are read off pictures, to a point or so.

known differences from the reference, left on purpose:

- no dictation microphone in search fields, no "•••" button in Files, no
  Search pill on the Home Screen: each would be a control that does nothing.
- Safari's right-hand button opens Favorites; the real one opens tabs, which
  this Safari does not have.
- Files' tab bar shows on its root screens only; the real one stays as you go
  deeper.
- Files has no search field.
- Notes, Calendar past its first-run sheet, and every third-party app (Claude,
  Spotify, Figma) have not been compared with a reference at all.

### the iPad reference

Notes, Spotify, Calendar, Weather, Settings and Files were also captured from a
real iPad mini on iPadOS 27.3 (`devicectl device capture screenshot`, dark
mode, portrait). the simulator has no Notes, Weather or third-party apps, and
its Calendar stops at an onboarding sheet that nothing can tap.

an iPad shows tablet layouts (sidebars, 744pt wide). the shell is a phone, so
the iPad is the reference for controls, colour and structure, not for columns.
no phone capture of Calendar or Notes exists yet; Spotify's phone layout comes
from screenshots of the real app. Claude and Figma were captured once signed in: Claude's sidebar and new-chat
screen, Figma's Recents browser. the captures show a
personal device and stay off the repo.

an app that is dark in both appearances sets `ios.darkChrome` (Spotify): black
behind the status bar, white glyphs. one that is light in both sets
`ios.lightChrome` (Safari, whose framed site is always light): white behind
the status bar, black glyphs, so its switcher card has no dark band on top.

**the band behind the status bar and home indicator.** the shell pads every app
by `--ios-safe-top` and `--ios-safe-bottom` and paints that band in the system
background. two ways to change it:

- a screen on the grouped background carries `data-ios-chrome="grouped"` on an
  element that is only rendered while that screen shows (Files, the Settings
  root, the Notes list); the band follows it
- an app with a colour of its own sets `ios.edgeToEdge` (Claude, Weather): the
  shell stops padding it, and the app pads itself with
  `ios:pt-[var(--ios-safe-top)] ios:pb-[var(--ios-safe-bottom)]`
- `ios.edgeToEdge: "bottom"` keeps the top padding and lets content run under
  the home indicator (a Safari page, a Figma canvas, Calendar's grid); the
  app lifts its own bottom controls by `--ios-safe-bottom`

the home indicator blends by difference over an app, so it is dark on a light
page and light on a dark one without the shell knowing the colour.

## architecture

a second shell beside `components/desktop/`. the layer rule holds: shell → apps
→ system.

| path | purpose |
|---|---|
| `app/ios/page.tsx` | the route while the shell is being built |
| `components/ios/ios-shell.tsx` | composes the shell; every history push starts in a tap handler here |
| `components/ios/device-frame.tsx` | the inset screen, its chin, and `--ios-safe-top` / `--ios-safe-bottom` |
| `components/ios/` | status bar, Home Screen, dock, app icon, home indicator, edge-back strip, Quick Look, scene provider |
| `components/ios/app-registry.tsx` | the component shown for each app id |
| `components/ios/use-ios-history.ts` | the browser side of the history contract |
| `lib/ios/scene-state.ts` | scene state machine: mode, the open-app stack, the pulled-down panel |
| `lib/ios/history.ts` | the shell's mirror of its own history entries (pure) |
| `lib/ios/gestures.ts` | gesture recognition (pure) |
| `lib/ios/zoom-guard.ts` | keeps the page, and a framed page, at 1× |
| `system/ios/` | primitives apps build iOS chrome from: `Glass`, `GlassButton`, `SearchField`, `TabBar`, `NavigationBar`, `LargeTitle`, `Sheet`, and the grouped-list classes in `list-classes.ts`. import nothing from apps or the shell |
| `types/ios.ts` | `IOSAppNavigation`, what the shell hands an app |
| `design-tokens/extract-tokens-ios.swift` | UIKit extraction, run in the simulator |

- the shell sets `data-shell="ios"`. iOS tokens are scoped to it, and the
  `ios:` Tailwind variant keys on it, next to `desktop:`.
- which apps appear, where, and under what name is `ios` in
  `lib/app-config.ts` (`placement`, `order`, `name`), never an id list in a
  component. an app placed there needs an entry in `app-registry.tsx`.
- apps still never import each other. the shell answers `onOpenApp`,
  `onOpenPreviewFile` and `onOpenTextFile`; the last two present a Quick Look
  sheet, built on the frameless `PreviewApp` and `TextEditApp`.
- apps read the shell's `--ios-safe-*` variables, not `env(safe-area-inset-*)`:
  the safe area that matters is the simulated one.
- an app not yet converted still sizes its mobile layout with `h-dvh`. a rule
  in `app/globals.css` holds that to the simulated screen inside the shell.

### the App Switcher

a pause on the home indicator, or a tap on it, opens the switcher from an app
or from the Home Screen: the open apps as cards, most recent first, in a row
that scrolls sideways.

- **the cards are the apps.** the same elements serve as full screens and as
  cards (`components/ios/ios-shell.tsx`); only their classes change, so the
  switcher never remounts an app and a card shows it live. the app is inert
  while it is a card; `SwitcherCardChrome` takes the touch.
- tap a card to open it. drag it up, or use its close button, to close the app
  (`resolveCardGesture`). tap the wallpaper, or flick the indicator, for Home.
- the row scrolls natively (`touch-action: pan-x` on a card), so a sideways
  drag is the browser's and an upward one is ours.
- the switcher is a history entry (`overlay: "switcher"`): real Back leaves it,
  and Back from a card returns to it. closing an app makes the current entry
  forget it (`withoutApp`), so it starts again from its first screen.

- a card is the row's width inside its padding, which is the card's share of
  the screen (`SWITCHER_CARD_SCALE`), so it keeps the screen's proportions. a
  percentage width on the card itself would be taken twice and draw it slim.
- the scene inside a card is sized in pixels from the screen itself
  (`--ios-screen-width` / `--ios-screen-height`, set by `DeviceFrame`), so a
  card lays its app out at exactly the full-screen size and text does not
  rewrap on the way to full screen. opening a card is one transform on that
  element, from where the card sat to nothing (`cardFlip`, run with
  `element.animate` in a layout effect). a class-driven animation drew a frame
  in the screen's corner first. the browser's Back out of the switcher takes
  the same path (`rememberCard` in `onScene`).
- while the home gesture drags the app, nothing is rendered: the shell sets
  `data-ios-moving` and `--ios-drag` straight on the scene at each pointer
  event, from the touch itself, and the rule in `app/globals.css` does the rest
  (own layer, no blur in the glass inside, no events to a framed page; the home
  indicator stops blending). React hears of the drag in a transition, so that
  render gives way to the finger, and the attribute comes off in a layout
  effect once what follows the lift has rendered. rendering the shell and every
  open app at the start of the drag held the first frames up. a browser cannot
  take a picture of a framed page, so Safari's are taken ahead of time (below). `DRAG_RISE` is 0.85, so the app's bottom edge stays near
  the finger. none of this has been measured on a phone.
- a card opens on `pointerup`, and the same tap's `click` arrives afterwards.
  a shield covers the screen for `CARD_OPEN_CLICK_MS` so that click cannot land
  on the app just opened. it has to be an element: a click that reaches
  Safari's framed page never passes through React. this was written from the
  reported symptom (Safari opening on Favorites or on a case study); synthetic
  taps did not reproduce it, so it is unconfirmed on a real phone.
- a Home Screen icon opens on `pointerup` as well, so the same shield goes up
  in `openFromIcon`. this is the likelier source of that symptom: Safari's dock
  icon sits exactly where its address capsule appears (a click there opens
  Favorites), and with Favorites open the same spot is a Favorites row.

### the landing

- the first entry in history is the switcher's (`initialSwitcher`), so Back
  from the first app opened returns to the landing.
- all three landing apps are mounted as cards, so each card shows the app and
  not its icon. apps restored by a reload are still mounted only when shown.
- a reload comes back to the app in front or to Home, never to the landing,
  and the hint line shows only until the landing is left.

### landscape

a phone held on its side gets the simulated phone on its side: the `ios-wide`
Tailwind variant (`orientation: landscape` and at most 500px tall, which is
what tells a phone from a desktop window). under it the frame takes the full
width, the safe areas shrink (30px top, 20px bottom), the Home Screen is one
row of eight above a centred dock, system panels scroll, and the landing hint
is dropped (the chin keeps the way out). apps are given the wide, short screen
and nothing more: none has a landscape layout of its own yet. the values are
set by eye in an emulated 844 × 340 viewport, not on a device.

### leaving the phone

three links to `ARCHIVE_ROOT` (`/website`, the archived site as ordinary
pages), each a plain anchor:

- **in the chin**, under the home indicator and outside the simulated screen:
  "View as a regular website" (`ios-exit`), always there
- **in the landing hint**: "Or view as a regular website" (`ios-hint-exit`)
- **in Safari's Favorites sheet**: "Open in Browser", which goes to the page
  being read rather than to the site's root

not built: remembering the choice, and a link back to the phone from the
archived pages. both wait for the `/` switch-over, when there is a redirect to
remember against.

### the resume

one document is offered in three places, all opening it in Quick Look
(`RESUME_FILE` in `lib/file-route-utils.ts`):

- a **Resume icon on the Home Screen** (`HomeIcon`). iOS puts no document on
  the Home Screen, only apps, widgets, web pages and shortcuts, so it is drawn
  as a shortcut is: a coloured tile with a white glyph. nothing joins the stack. the home indicator closes
  a document opened this way
- a **Resume row in Safari's Favorites**, after the site's pages
- a **pinned row at the top of Files' Browse**, as well as its place on Desktop

a PDF in Quick Look has a download link in the sheet's bar (`ios-quick-look-download`,
a plain `<a download>` to the file). it zooms as it does on iOS: pinch, or double-tap a spot to
zoom in on it and again to fit (`touchZoom` on `PdfViewer`). it drives the
viewer's own zoom (the one its zoom buttons use), from fitting the width up to
four times that, so one finger still pans. the browser's own zoom stays off.

a PDF that lives on this origin is fetched directly (`getPdfSourceUrl` in
`lib/preview-utils.ts`). the proxy route fetches the file again from the
server, which a protected preview deployment refuses, and that showed as
"Unable to display PDF".

### pictures of Safari's pages for the drag

a live framed page trailed the finger in the home gesture on a real phone, so
Safari gives way to a still picture of the page while it is dragged.

- `scripts/capture-archive-snapshots.mjs` photographs the top 860px of each
  archived page at twelve common frame widths, into `public/archive-snapshots/`
  with a manifest in `config/archive-snapshots.json`. run it by hand against a
  running copy of the site whenever the archive changes, and commit the result.
  it needs Playwright, which the site does not depend on.
- `BrowserFrame`'s `still` keeps the picture under the frame and marks it
  `data-ios-still="ready"` only while it is exactly what the frame shows: that
  page, at exactly a photographed width, loaded, scrolled to the top. the rule
  under `[data-ios-moving]` in `app/globals.css` then hides the frame. anything
  else (scrolled, another width, landscape) keeps the live page.
- the site spaces itself in `vh`, so its top looked different at every frame
  height and no picture could match. inside the shell's Safari, and in the
  capture, `pinViewportUnits` (`lib/framed-viewport-units.mjs`) rewrites the
  page's `vh` to a fixed 6.7px. the desktop's Safari is not touched.
- a page with a video in the photographed area has no picture (11 of 25): the
  embed would be whatever the capturing machine could load.
- the pictures were taken in Chromium. on a phone's WebKit the text may sit a
  pixel differently, which would show as a flicker when the drag starts; not
  checked on a device. whether the picture ends the trailing is also unmeasured.

### app lifetime

- an app is mounted the first time it comes to the front, not before. one
  restored into the stack by a reload would otherwise mount under
  `display: none`, where it cannot measure or scroll itself.
- each app sits in an `AppBoundary`. an app that throws shows that it could not
  open; the Home Screen and the other apps carry on.

### the history contract

the visitor's real back is the simulated back, so the shell owns the tab's
history and apps never touch it.

- **the shell mirrors its own entries** (`lib/ios/history.ts`) and only ever
  goes back within them. the browser cannot say what lies before the shell's
  first entry, and one step too far leaves the site.
- **an entry is pushed only inside the tap that causes it.** Safari steps past
  entries a page makes on its own.
- **every entry records how deep every app is**, not only the one in front.
  moving between entries can change a background app too (see the framed-page
  note below), so on `popstate` each app is popped, or sent forward, to the
  depth the entry holds.
- **an app takes part through `IOSAppNavigation`**: `push()` when it moves a
  screen deeper (inside the tap), `back()` for its own back button, and
  `onBack` / `onForward` handlers the shell calls. `back()` uses the browser's
  back when the entry behind is exactly that screen's predecessor, and
  otherwise pops the screen in place and corrects the current entry.
- an entry the mirror does not recognise (left from before a reload) becomes
  the new start.

**a framed page must not add history of its own.** an iframe navigating is an
entry in the tab's history, in among the shell's, so one Back could undo a page
here and a screen there. `BrowserFrame` takes `onLinkClick` for this: links
between archived pages are caught inside the tap and reported, and the frame is
then moved with `location.replace`, which adds nothing. this is also what puts
the push for a link inside the visitor's tap.

### system panels

Control Center, Notification Center and Today View are scene overlays
(`IOSOverlay` in `lib/ios/scene-state.ts`), drawn on `SystemPanel`
(`components/ios/system-panel.tsx`): over the app or Home Screen, under the
status bar and home indicator.

- **opening.** the status bar is two strips (`PullStrip` in `status-bar.tsx`):
  the clock's two thirds open Notification Center and the right third Control
  Center (`GESTURE_TUNING.controlCenterFraction`), by a pull down
  (`resolvePullDown`) or a tap. Today View opens from the Home Screen by a
  swipe right or the Today mark beside Home's page dot. the panels do not follow the finger yet: they
  open when it lifts
- **closing.** the home indicator (swipe or tap), a tap on empty space, Escape,
  and Back. Today View also closes by a swipe left. it is an overlay, so it has no
  page dots of its own. a dismiss within 350ms of opening is ignored: it is
  the click that trails the opening tap, landing on the new panel's empty space
- **history.** a panel is an entry (`overlay` on `IOSHistoryEntry`), so Back
  closes it and Forward shows it again (the `panel` pop effect). an app opened
  *from* a panel (a widget, a notification) replaces the panel's entry, so Back
  from the app does not land on a panel that is gone
- **no panel over the App Switcher or Quick Look**; Today View only on Home

what is in them follows the no-inert-controls rule, so each is a subset of the
real thing (iPadOS 27.3 screenshots from the owner's iPad were the reference):

| panel | has | left out, because it would do nothing |
|---|---|---|
| Control Center | three pages, chosen from the heart, note and antenna marks on the right edge. everything: Airplane Mode, AirDrop, Wi-Fi, Bluetooth and Focus (the shared `useSystemSettings` values the Settings app shows), a Now Playing tile that opens Spotify, brightness (dims the simulated screen, `ios-dim` in the shell), volume (the site's sounds), Dark Mode, a Notes shortcut. Now Playing: volume and a button into Spotify. connectivity: the same toggles as labelled tiles. Airplane Mode swaps the status bar's signal bars for an aeroplane; Wi-Fi off removes its glyph | cellular, hotspot, VPN, flashlight, camera, rotation lock, mirroring, transport controls (Spotify is an embed the shell cannot drive), the edit and power buttons |
| badges and banners | the Messages icon carries its unread count (`getStoredUnreadCount` until the app runs, then the app's own count). a banner drops in under the clock (`notification-banner.tsx`) when a reply arrives while Messages is behind another app, and once per browser, 30 seconds into a first visit, with the unread count (`lib/messages/first-visit.ts`, the flag the desktop's nudge shares). a tap opens Messages on that conversation: the shell makes the conversation's history entry in the same tap (the list stays one Back behind it) and hands Messages the id (`messagesSelect`), which opens it without pushing again. a Focus silences both | message text, for the reason below; swiping a banner away (it leaves by itself) |
| Notification Center | the Lock Screen's date and clock over the wallpaper, and one notification: the unread Messages count (`getStoredUnreadCount`), which opens Messages. clearing it lasts the tab | message text (the threads are AI personas; their words stay beside the disclosure Messages shows), notification grouping and options |
| Today View | Calendar (today's date) and Weather (current conditions for the Weather app's first city; no numbers when the forecast fails) widgets that open their apps, and a Tips card on the shell's gestures, ending in a link out to the regular website | News, Maps, Screen Time, widget editing |

modules, widgets and the dock are clear glass (`CLEAR_GLASS_STYLE` in
`system/ios/glass.tsx`): a faint fill, the backdrop blur, a bright rim along
the top inner edge and a soft one around the rest. the fill and rim
(`--ios-glass-clear-fill`, `--ios-glass-rim`, `--ios-glass-rim-soft`) and the
Control Center grid (`--ios-cc-unit` 72, `--ios-cc-gap` 12, `--ios-cc-radius`
33) are hand-seeded in `build-tokens.mjs`. the grid keeps the proportions read
from the iPad's screenshots (button 115 : gap 18 : large corner 52), scaled to
the phone frame; none of it is measured from UIKit.

the panels' glass (dark tint, blur) is hand-tuned by eye, not measured. the
backdrop blur is `xl` (24px) on purpose: at 40px Chromium left parts of the
screen sharp under the dim.

## apps

| macOS | iOS | state |
|---|---|---|
| Safari | Safari | converted: `components/apps/safari/safari-ios.tsx`, a bottom bar around `BrowserFrame` |
| Finder | Files | iOS layout (large title, grouped lists), on `navigation`: folders are screens, files open in Quick Look |
| Messages | Messages | iOS list and type sizes, on `navigation`: the list and a conversation are a screen each; the message field is a glass capsule with no bar behind it (iOS 27.2 simulator), without the "+" and dictation buttons, which would do nothing here. a conversation has no bar either (iPadOS 27.3): a glass back capsule with the unread count, the avatars, and the name in a glass capsule that opens the details, with the messages fading out under them. New Message has its "To:" field in a capsule and its contacts as rows across the screen with the typed letters in bold; it is still a screen, not the sheet iOS presents. a conversation sits on the elevated background in dark mode (`data-ios-level`), and tells the shell so (`data-ios-chrome="elevated"`). Messages is told when it is in front (`inFront`), reports its unread count for its icon's badge, and hands messages that arrive behind another app to the shell as a banner |
| Notes | Notes | iOS list, on `navigation`: the list and a note are a screen each, held in state, not the URL |
| Settings | Settings | iOS root (large title, grouped lists). its panels still speak of the Mac ("your Mac", "macOS version"). on `IOSAppNavigation`: each screen under the list is a history entry, so Back (the app's or the visitor's) goes up one screen |
| Calendar | Calendar | iOS header after iPadOS 27 (`IOSNav`): glass add button, Day/Week/Month/Year capsule, month title, red Today. the two chevrons stand in for the real app's page swipe |
| Spotify | Spotify | phone layout (`iosLayout`): filter chips, Home / Search / Your Library tabs, Spotify's own embed as the player above them. a playlist is a screen in history, laid out as the phone app's: the cover centred on the colour wash, the name, owner and length left-aligned, shuffle and play at the right of the action row, rows of cover, title and artist. download, add and edit are left out, and so is "Create": they would do nothing |
| Weather | Weather | on the Home Screen with its existing mobile layout. `ios` alone places an app; `mobile.supported` is the old mobile shell's |
| Claude | Claude | after Claude on iPadOS: the conversation is the root, spark over the greeting, composer at the bottom; the chat list opens from a round button as a screen in history, with a floating compose button. the real composer's attach, dictate and voice buttons are left out |
| Terminal, TextEdit, Preview | none | hidden on iOS, and Files' Applications list leaves them out there (the `ios` context in `lib/app-availability.ts`); Preview and TextEdit back Quick Look |
| Figma | Figma | phone layout (`navigation`): Recents is the root, a file is a screen in history shown as a canvas alone with glass back, title, zoom and page controls. drag pans; the zoom buttons stand in for pinch, which the shell locks. no Search, Activity or Mirror tabs |
| Photos | deferred | hidden, as today |

**how an app is given its iOS look.** the apps are shared with the desktop, so
their iOS layout is added in place, not forked:

- the `ios:` Tailwind variant applies a class only inside the shell
  (`ios:rounded-[1.6rem] ios:bg-ios-secondary-system-grouped-background`). it
  is registered after Tailwind's own variants, so it wins over a `dark:` class
  on the same element.
- a root screen gets `<LargeTitle className="hidden ios:block">`.
- lists are inset grouped: a grouped background, rounded cells on the secondary
  grouped background, rows at least 44pt, `text-ios-body`, separators in
  `border-ios-separator`.
- anything still drawn with the site theme (`bg-background`,
  `text-muted-foreground`) takes iOS colours through the theme bridge
  (`design-tokens/README.md`).

an app joins the shell's history by taking an optional `navigation` prop
(`IOSAppNavigation`). with it the app must not read or write the URL; without
it, on the desktop and in the old mobile shell, it behaves as before. apps also
take `hideWindowControls`, since nothing on a phone can act on them.

## phases

0. **spike + tokens** — done for Android and iPad; iPhone Safari untested.
   tokens extracted from iOS 27.2
1. **shell core** — *built, at `/ios`*: frame, status bar, Home Screen, dock,
   home indicator, edge-back, history, Quick Look, Safari. launch and close use
   CSS transforms; no motion library was needed yet
2. **switcher + switch-over** — the App Switcher and the landing in it are
   *built*; the `/` rewrite in `next.config.mjs` pointed at the shell and removing
   `MobileShell` are not
3. **remaining apps**, one at a time, each onto `IOSAppNavigation`
4. **system layer** — Control Center, Notification Center and Today View are
   *built* (see "system panels"). the Lock Screen and Spotlight are not

## open

- the system panels have not been tried on a real device: the pull-down from
  the status bar, the Home Screen swipe, and how the blur renders there
- the panels open on release rather than tracking the finger
- Notes (and anything else on Supabase) cannot open on a Vercel *preview*:
  `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are set for
  Production only, so the browser client throws there. production is fine
- wallpapers: `lib/ios/wallpapers.ts` lists them (owner-supplied images in
  `public/wallpapers/ios`), each with a light and a dark rendering that
  follows the appearance. the choice is `iosWallpaperId` in
  `useSystemSettings` (localStorage), made under Settings > Appearance, and
  drawn by `components/ios/wallpaper.tsx`. Home and Notification Center share
  it; there is no separate Lock Screen choice yet
- the Calendar widget shows the date only. showing today's events would mean
  the shell reading the Calendar app's event code, which the layer rule forbids;
  it needs that code moved to `lib/` first
- Spotify's phone layout has not been played on a real device from this build
- the phone simulates **iOS 27** and the desktop macOS 26 (Tahoe), a generation
  apart. iOS 27 is what the extraction Mac has; the Tahoe tokens were kept.
  `IOS_VERSION=26 bash design-tokens/extract-ios.sh` would close the gap.
- iPads count as mobile today and will get the iPhone layout on a wider grid.
- Android visitors get the same simulation, with Inter as the font fallback.
- the app icons in `public/` have the macOS shape and shadow baked in. iOS needs
  full-bleed artwork, masked in CSS.
- interruptible, finger-tracked springs (switcher cards) will likely need a
  motion library; the plan is `motion`, imported only under `components/ios/`
  and `system/ios/`. phase 1 did without.
- Quick Look shows the file name twice, once in the sheet and once in
  `PreviewApp`'s own header.
- the dark Messages bubble images have the site's dark background painted into
  their corners, so a conversation sits on the elevated background inside the
  shell (two levels off that colour) where iOS would use black. fixing it
  properly means new bubble artwork.
- Settings' panels describe a Mac. what an iPhone's Settings should say here is
  a content decision, not yet made.
- deleting the open conversation in Messages returns to its list without a
  history step, so the next Back there does nothing.
- Spotify's first pause of its opening track takes two taps of the embed's own
  button on a phone. the shell loads that track through `loadUri` as a
  workaround (`reloadInitialTrack`); whether it helps is unconfirmed.
- "apps occasionally stop opening" was reported once on a device and could not
  be reproduced, there or in emulation. icon taps and app mounting were
  hardened; the cause is unknown.
- whether Safari on a real iPhone or iPad honours a history entry pushed from a
  link tap inside the framed page, and whether the double-tap guard holds
  there, can only be seen on a device.
