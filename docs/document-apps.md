# Document Apps

This note captures how file-backed document apps launch through Finder in the desktop shell.

## Current Behavior

### TextEdit

- `TextEdit` only opens when a text file path is available.
- Navigating to `/textedit` without a valid `file` query routes into the same Finder-picker flow as launching TextEdit from Finder.
- Choosing `TextEdit` from Finder's Applications view focuses the topmost open TextEdit document window if one exists; otherwise it opens a centered, slightly smaller Finder window at `Documents`.
- Finder opens text files in `TextEdit` windows, and those windows persist edited file contents by file path.
- On desktop, TextEdit's File menu supports New, Open, Close, Save, Duplicate, and Rename. New and duplicated documents are durable local documents in Finder's `Documents` folder; Open launches a dedicated Finder picker; Rename updates the Finder-visible path without mutating GitHub project files.
- TextEdit caches edits as they are typed so closing a window does not lose work. Save explicitly commits the current modified date and clears the window's `Edited` status.

### Preview

- `Preview` only opens when an image or PDF path is available.
- Navigating to `/preview` without a valid `file` query routes into the same Finder-picker flow as launching Preview from Finder.
- Choosing `Preview` from Finder's Applications view focuses the topmost open Preview document window if one exists; otherwise it opens a centered, slightly smaller Finder window at `Desktop`.
- Finder opens images and PDFs in `Preview` windows, each backed by a real file path.

## Why This Split Exists

- In this codebase, both apps are treated as document viewers/editors for existing files rather than standalone launch surfaces.
- Finder is multi-window, so document-app launches can open a fresh file-picking context when needed without hijacking whatever Finder window the user already has open.

## Launch Plumbing

- `app/(desktop)/textedit/page.tsx` and `app/(desktop)/preview/page.tsx` open document windows when a valid file is provided and otherwise defer to the desktop shell's Finder-picker behavior.
- `lib/app-config.ts` marks Finder as a multi-window app.
- `lib/file-route-utils.ts` is the source of truth for local sample document paths, Finder fallback targets, and local file metadata shared across Finder, TextEdit, and Preview.
- `components/desktop/desktop.tsx` focuses an existing TextEdit/Preview document window first, and only falls back to opening a centered, slightly smaller Finder window at `Documents` for TextEdit and `Desktop` for Preview when that app has no open documents.
- `components/desktop/window.tsx` provides the shared desktop window shell, while `components/apps/finder/finder-app.tsx` owns per-window Finder browsing state.
- `lib/shell-routing.ts` only generates desktop URLs for these apps when a `filePath` is present.

## Manual Test Plan

Run `npm run build`, then verify:

1. Navigate to `/textedit` with no `file` query and confirm the shell opens the centered Finder picker at `Documents`.
2. Navigate to `/preview` with no `file` query and confirm the shell opens the centered Finder picker at `Desktop`.
3. Open a text file in TextEdit, then click `TextEdit` from Finder's Applications view and confirm the existing TextEdit document window is focused instead of opening Finder.
4. Open an image or PDF in Preview, then click `Preview` from Finder's Applications view and confirm the existing Preview document window is focused instead of opening Finder.
5. With no open TextEdit windows, click `TextEdit` from Finder's Applications view and confirm a new centered Finder window opens at `Documents`.
6. With no open Preview windows, click `Preview` from Finder's Applications view and confirm a new centered Finder window opens at `Desktop`.
7. Verify the original Finder window keeps its own location/history instead of being repurposed.
8. Open a text file from Finder and confirm it opens in a `TextEdit` window.
9. Edit that text file, minimize and restore it, and confirm the content stays in sync for that file path.
10. Open an image or PDF from Finder and confirm it opens in a `Preview` window with the existing viewer behavior.
11. Navigate directly to `/textedit?file=<valid text file>` and `/preview?file=<valid image-or-pdf>` and confirm deep links still work.
12. In TextEdit, use File → New and confirm an `Untitled.txt` document opens and appears in Finder's Documents folder.
13. Use File → Duplicate and Rename, then confirm the copied content, updated title, and Finder-visible file name persist after closing and reopening the document.
14. Edit a document and confirm the title shows `Edited`; use File → Save and confirm the marker clears before using File → Close.
15. In an iPhone viewport with touch/coarse-pointer emulation, confirm `/textedit` still routes to Finder and TextEdit remains absent from Applications.

## PDF rendering

Preview renders PDFs with **pdf.js drawing to canvas**, not an `<iframe>`.

An iframe pointing at a PDF delegates rendering to whatever plugin the visitor's
browser provides, which is not dependable: some Chromium builds inject the PDF
extension's stylesheet but never create the `<embed>`, leaving a blank pane, and
any browser set to "download PDFs instead of automatically opening them" shows
nothing at all. The resume is the most important document on the site, so it
cannot be contingent on a browser setting.

- `pdfjs-dist` is imported dynamically, so it stays out of the main bundle until
  a PDF is actually opened
- the worker is served from our own origin at `/pdf.worker.min.mjs`, copied from
  `node_modules` by `npm run pdf-worker` (wired into `predev` and `prebuild`)
- **the worker and the library must be the same version.** never hand-edit the
  copy in `public/`; a stale one fails with a version-mismatch error that gives
  no hint that the cause was upgrading `pdfjs-dist`
- pages render into stacked canvases with per-page aria labels, and only pages on
  or near the screen are drawn

### PDF controls and sidebar

The PDF window follows macOS Preview. There is no separate toolbar row: the
controls sit in the title bar.

- left: the sidebar button, then the file name with `Page 1 of 2` under it
- right: Info, Zoom Out, Zoom In, Share (a menu with Download and Print…), and
  Rotate Left
- the sidebar lists a thumbnail per page (`pdf-thumbnails.tsx`), marks the page
  in view, and jumps to a page on click. it is open by default for documents
  with more than one page

`PdfViewer` owns the state, so it draws these controls itself and portals them
into two slots that `preview-window.tsx` leaves in its title bar (`leadingSlot`,
`controlsSlot`). A shell with no title bar omits the slots, and the same
controls render in a strip above the document, without the sidebar. Preview is
not offered on mobile today, so that strip is a fallback only.

Real Preview also has Highlight, Markup, Form Filling and Search. These are not
built, and are left out rather than shown as dead buttons.

- a PDF opens in an "auto" fit: fit to width, but never enlarged past 100%
- 100% means one PDF point is 1/72in, so 96/72 CSS pixels
- the zoom maths live in `lib/pdf-zoom.ts` and are unit tested
- Cmd/Ctrl `+` and `-` zoom, `0` is Actual Size and `9` is Zoom to Fit, while
  the window is focused
- print draws each page to an image in a hidden frame and prints that, so it
  does not rely on the browser's PDF plugin either
- zoom, rotation, and page position are per-window view state and are not
  persisted

### PDF text and link layers

The drawn page is only a picture, so `pdf-page-layers.tsx` puts two layers over it:

- **text**: pdf.js's `TextLayer`, transparent, for selecting, copying, the
  browser's find, and screen readers. styles are `.pdf-text-layer` in
  `app/globals.css`, based on pdfjs-dist's `web/pdf_viewer.css`; compare the two
  when upgrading `pdfjs-dist`
- **links**: the PDF's own link annotations. web links open in a new tab, mail
  and phone links hand off in place, links within the document scroll to their
  page, and any other scheme is ignored (`lib/pdf-links.ts`). an address that is
  only printed text, with no annotation, is not clickable

Both are laid out once on the unturned page. Zoom changes `--scale-factor` and
rotation is a CSS transform, so neither rebuilds them. Documents of up to 50
pages load all their text at once so find covers every page; longer ones load
text as pages come near the screen. Scanned PDFs have no text to select, and
their pages are still announced as pictures.

### Inspector and image controls

The title bar's Info button opens an inspector for images and PDFs (name, kind,
size, pixel dimensions for images, containing folder). Size comes from a `HEAD`
request made when the inspector opens, and reads "Unavailable" when the host
does not expose `content-length`. Images also get Flip Horizontal next to
Rotate Left. Case studies have no inspector: they are bundled content, not
files. The formatting helpers are in `lib/preview-inspector.ts`.

The inspector is a plain popover under the Info button, with no title bar or
window controls. It closes on Escape, on an outside click, or by pressing Info
again.

PDFs on this site load straight from their own URL. Only PDFs on another host
go through the `/api/preview/pdf` proxy (`getPdfSourceUrl` in
`lib/preview-utils.ts`), which keeps its remote-host restrictions. The proxy
must not be used for this site's own files: it re-fetches them without the
visitor's cookies, so it fails on a protected Vercel preview deployment.
