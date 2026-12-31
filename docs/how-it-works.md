# How Blotted works

Blotted does nearly everything in the browser: the photos, the layout and the PDF never need a server. One small
function on Vercel helps with Google Photos albums. What the app can do is in the [README](../README.md); this page is
about how its parts fit together.

## The parts

```
 Your browser                                               Vercel                       Google Photos
 ┌────────────────────────────────────────────┐             ┌───────────────────┐        ┌──────────────────┐
 │ your files ───────────┐                    │             │                   │        │                  │
 │                       ▼                    │──a link────▶│ /api/album?url=   │───────▶│ the album's page │
 │ album picker ───▶ the photos ──▶ IndexedDB │──a photo───▶│ /api/album?photo= │───────▶│ the photos       │
 │                       │                    │             │                   │        │                  │
 │                       ▼                    │             │                   │        │                  │
 │ settings ───────▶ the layout               │             │                   │        │                  │
 │                    │       │               │             │                   │        │                  │
 │                    ▼       ▼               │             │                   │        │                  │
 │              the screen   PDF, JPEG        │             │                   │        │                  │
 └────────────────────────────────────────────┘             └───────────────────┘        └──────────────────┘
```

- **The layout** (`src/layout.ts`) says where each photo sits, what part of it shows and where the dots go, in
  millimetres. The screen, the PDF and the JPEG all draw from it, so they always match. It is plain maths, with tests.
- **The photos** (`src/photos.ts`) are kept whole. The screen shows a copy of 1400 pixels at most.
- **The exports** (`src/exporters.ts`) draw the originals at print size.
- **The album function** (`api/album.ts`) is the only server code. It has no database, no key and no settings.

## From a photo to the PDF

1. You pick a file. The browser opens it once, makes the screen copy, and keeps the original in IndexedDB. Photos are
   added one at a time, so a phone never holds many large ones open.
2. The layout counts the whole squares that fit inside the blank edge, and centres that grid on the paper.
3. It tries the largest photo size first, then goes down one square at a time until every photo fits on one page. Below
   2 squares across it stops, and uses more pages. With a fixed size, it goes straight to as many pages as needed.
4. Photos are placed in order, each in the first free place, row by row. Sizes are always whole squares, so the edge of a
   photo is always a cut line.
5. For the PDF, each original is opened, cropped and drawn at 300 dpi, then let go before the next. The page has the
   paper's exact size, and the dots are drawn as shapes, not pixels. The file is made in the browser.

A print is only exact at 100% ("Actual size"). "Fit to page" in the print window shrinks the squares.

## From a Google Photos album

Google has no API for an album shared by link, so Blotted reads the page anyone with the link can see.

1. The picker sends the link to `/api/album?url=`. Only Google Photos addresses are accepted.
2. A short link (`photos.app.goo.gl`) is followed by hand. Asked as a browser, Google answers it with a page that moves on
   by script, which a server can't follow. Asked plainly, it gives the album's address.
3. The function finds each photo's address and full size in the page's text, and answers with that list.
4. The picker shows small pictures, which come straight from Google.
5. Each photo you add comes through `/api/album?photo=`. Google shows album photos in a page but does not let a page
   download them (no CORS headers), so the function passes them on. It keeps no copy.
6. From there it is a photo like any other. It also remembers its address in the album, so the picker can mark it "Added".

Photos passed on count in Vercel's monthly allowance. So the function only answers Blotted's own page, and gives one
address at most 300 photos in ten minutes (`api/_lib/visitors.ts`). It counts in the server's memory: it slows down
misuse, it doesn't rule it out.

## What is kept where

| What                                          | Where                                                              |
| --------------------------------------------- | ------------------------------------------------------------------ |
| Original photos                               | IndexedDB `blotted`, store `blobs`                                 |
| Their order, sizes, crops and album addresses | IndexedDB `blotted`, store `project`, saved 0.4 s after a change   |
| Paper, squares, blank edge, photo size, dots  | localStorage `blotted.settings.v3`                                 |
| The last album link                           | localStorage `blotted.albumLink`                                   |
| The app itself, to open with no network       | The service worker's cache, one per build                          |
| An album's list of photos                     | Vercel's cache: 5 minutes, then up to an hour while it reads again |

Each browser has its own sheet, and there is no copy elsewhere. Clearing the browser's data for the site loses it.

## When something is down

| Case                                    | What happens                                                                                      |
| --------------------------------------- | ------------------------------------------------------------------------------------------------- |
| No network                              | On a device that opened Blotted before, all but albums ("No connection to Blotted")               |
| Vercel is down                          | The same                                                                                          |
| Google changes its album page           | "No photos found", for every album. The pattern to fix is `PHOTO_PATTERN` in `api/_lib/album.ts`  |
| The album is no longer shared           | "No album at that link" or "No photos found"                                                      |
| Google asks to slow down                | Each photo is tried again after 1.5 s, then once more at 2400 pixels. Those that fail are counted |
| More than 300 photos in ten minutes     | The rest fail the same way. Wait ten minutes, then add them                                       |
| A file the browser can't read           | It is left out and named. HEIC photos open in Safari, not in most other browsers                  |
| An original too large to open at export | The screen copy is drawn instead: less sharp, but the export doesn't fail                         |
| The device is full, or a private window | The sheet works until the page closes, then it may be gone. The app doesn't say so                |

## How it is updated

A push to `main` is a deploy, for the app and the function. Each build has its own service worker (`sw/sw.js`, filled in by
`vite.config.ts`). It keeps the new files in the background, then takes over: the page reloads at once if nothing was
tapped yet, else the next time you come back to it. The photos and settings stay.

`npm run dev` answers `/api/` itself (`local-api.ts`), and reads real albums.

## When something looks wrong

| What you see                         | Where to look                                                                                  |
| ------------------------------------ | ---------------------------------------------------------------------------------------------- |
| Squares have the wrong size on paper | The print window: 100%, not "Fit to page". Then "Square" in the app                            |
| Dots halfway between the corners     | "Spacing" under Dots is smaller than the squares. The real spacing always divides a square     |
| A photo is soft in print             | The file itself is small, or its original could not be opened (above)                          |
| No album works                       | Open `/api/album?url=<link>` in a tab: it shows the list, or the error                         |
| Albums list, but no photo comes in   | The function's logs on Vercel, for `photo=` calls: 403 and 429 are its own limits, or Google's |
| An old version stays                 | Leave the page and come back to it. That is when it looks for a new build                      |

## Changing it

- **A change to where things go** belongs in `src/layout.ts`, with a test. Drawn anywhere else, the screen and the PDF
  would no longer match.
- **A button that opens the photo picker must be a `<label>`** of the file input. Safari on iPhone ignores a script's click on
  a hidden input.
- **A new default setting** doesn't reach people who already have settings saved. Move them over once, as `loadSettings` in
  `src/storage.ts` does for the dots.
- **Only fetch checked addresses** in `api/`: `albumLink` and `photoAddress` keep the function from fetching anything else.
