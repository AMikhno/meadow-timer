# Meadow — a calm visual timer for Chrome

A calm visual timer for Chrome. Grass grows along the bottom of every page as your session passes, so you can see time without watching a countdown.

Meadow was designed with ADHD adults and anyone who tends to lose track of time in mind. It aims to make time visible without breaking concentration or adding pressure: no countdowns, no alarms, no red warnings, just slowly growing grass and purple flowers at the edge of the screen.

Meadow timer is a general productivity tool. It is not a medical device and is not intended to diagnose, treat, or manage any health condition.

| Halfway                                                                    | Last five minutes                                                                | After the end                                                                          |
| -------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| ![Halfway: taller grass and violet bulbs](store/screenshots/2-halfway.png) | ![Last five minutes: flowers opening](store/screenshots/3-last-five-minutes.png) | ![After the end: open lilies and fallen petals](store/screenshots/4-after-the-end.png) |

## How a session looks

1. **Start**: short, pale seafoam grass, see-through.
2. **Throughout**: the grass grows and turns forest green. Tips stay slightly transparent so text underneath stays readable.
3. **Halfway**: nine violet and orchid bulbs appear, scattered a little differently each session.
4. **Last five minutes**: the bulbs slowly open into six-petal lilies.
5. **End**: one soft chime, all flowers open, one gold coin. The lily opens wider in a still, warm glow, and a small note says "25 minutes done" with **Take a break** and **Go again**. Closing it (×) means keep working.
6. **Overrun**: about once a minute a petal drifts onto the grass. Nothing turns red, flashes or wilts.
7. **Break**: five minutes. The meadow stays, its flowers close, and they open again as the break ends; then a note asks if you're ready for another. No coin, no petals, and social sites are free.
8. **Forgotten**: 12 hours after the end the session is cleared (the coin stays) and the label under the lily reads **Start**. An unanswered break clears itself after one hour.

The label under the lily is always the one-click choice: **Start 25** (your last length) when nothing runs, **Restart** during a session, **Go again** after it and during breaks. Click the Meadow toolbar icon, or press **Alt+Shift+M** (Option+Shift+M on a Mac), to hide Meadow on every page and again to bring it back.

Hover or click the lily in the corner to open the panel (time, time left, coins this week, and only the buttons that apply right now: lengths when you can start, Restart and End session while one runs). The clock and time left only ever appear there.

A welcome page opens once after installing. It plays a whole session in a few seconds and starts the first one. The settings link to it (**How Meadow works**).

## Install for development (load unpacked)

Requirements: [Node.js](https://nodejs.org/) 20 or newer, and Chrome 120 or newer.

```bash
npm install
```

```bash
npm run build
```

Then in Chrome:

1. Open `chrome://extensions`.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose the `dist/` folder of this project.
4. Open any website (pages that were already open need a reload). The lily appears in the bottom-right corner.

While editing, `npm run watch` rebuilds on every change; click the reload icon on the extension's card in `chrome://extensions`, then reload the page.

### Trying a whole session in two minutes

Right-click the Meadow icon in the toolbar, choose **Options**, and turn on **Try it quickly**. The panel then shows a dashed **2′** pill: a two-minute session where bulbs appear after one minute, flowers open over the last 40 seconds, and petals fall every six seconds instead of every minute.

### Manual test checklist

- Start a 2′ session on a light page (e.g. Wikipedia) and a dark page (e.g. GitHub in dark mode); watch the stages; hear the chime at the end; a coin appears under the lily. The break after a test session lasts 30 seconds.
- Open a second tab mid-session: it shows the same meadow at the same stage.
- Visit youtube.com during a session: open flowers fold shut and a short chime plays once. Switching away and back within three minutes stays quiet.
- Drag the lily somewhere else, reload, resize the window: it stays where you put it and on screen.
- Click the toolbar icon (or press Alt+Shift+M): Meadow disappears from every tab and the icon shows **off**; click again and it comes back. The session keeps running.
- At the end of a session: the note appears in every tab; **Take a break** closes the flowers, and **Go again** starts the same length. × removes the note everywhere.
- Settings: turn on the desktop notification, allow it in Chrome's prompt, finish a 2′ session with another app in front, and click the notification: Chrome comes forward.
- Panel: **Hide**, then **This site**, removes Meadow from that site; it stays hidden after a reload and comes back when the site is removed in the settings.
- Settings: turn on **Dark page colours**: open light pages invert at once, pages that are already dark are left as they are, and sites under **Keep original colours** stay as they are.
- Click **Restart** under the lily: a new session of the same length starts at once, and the label shows **Undo** for six seconds. **End session** in the panel ends it instead, with the same Undo.
- Fullscreen a YouTube video: the meadow hides.
- Settings: add and remove social and hidden sites and original-colour exceptions, change volume, mute, play both chimes.

## Scripts

| Command            | What it does                                                                                                                                                                                         |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run build`    | Build the extension into `dist/` (readable, non-minified bundles).                                                                                                                                   |
| `npm run watch`    | Rebuild on change.                                                                                                                                                                                   |
| `npm run check`    | ESLint, Prettier check, type-check (JSDoc + TypeScript compiler) and unit tests.                                                                                                                     |
| `npm test`         | Unit tests (Vitest).                                                                                                                                                                                 |
| `npm run test:e2e` | End-to-end tests: builds a test variant into `dist-e2e/` (open shadow root, so tests can look inside) and loads it into Chromium with Playwright. First run once: `npx playwright install chromium`. |
| `npm run assets`   | Re-render the icons and the promo tile from the SVG artwork.                                                                                                                                         |
| `npm run package`  | Build and zip `dist/` into `release/meadow-<version>.zip` for the Web Store.                                                                                                                         |

Store screenshots (1280×800) come from the e2e suite:

```bash
SCREENSHOTS_DIR=store/screenshots npm run test:e2e -- screenshots
```

## Publish to the Chrome Web Store

1. Bump `version` in `package.json` (the build copies it into the manifest).
2. Run `npm run check` and `npm run test:e2e`.
3. Run `npm run package` and upload `release/meadow-<version>.zip` in the [Developer Dashboard](https://chrome.google.com/webstore/devconsole) (one-time $5 developer registration).
4. Fill the listing from [`store/listing.md`](store/listing.md): name, descriptions, category, single purpose, permission justifications, privacy answers. Upload the icon, promo tile and screenshots listed there.
5. Publish the privacy policy: in the repository's **Settings › Pages**, choose **Deploy from a branch**, branch `main`, folder `/docs` (no GitHub Actions workflow needed). The policy is then at `https://amikhno.github.io/meadow-timer/privacy.html` ([source](docs/privacy.md)). `docs/.nojekyll` makes Pages serve the files as they are, so `privacy.md` isn't turned into a second `privacy.html`.
6. Submit for review. Narrow permissions and readable code usually mean a quick review.

## Architecture

```mermaid
flowchart LR
  subgraph Page["Every web page (content script)"]
    CS[index.js<br/>controller] --> OV[Overlay<br/>closed shadow root,<br/>top-layer host]
    OV --> MD[Meadow<br/>grass · flowers · petals]
    OV --> MN[Menu<br/>lily · panel · drag]
    CS --> DK[dark-mode.js]
  end
  SW[Background service worker<br/>sessions · alarms · coins] --> ST[(chrome.storage.local)]
  ST -- onChanged --> CS
  CS -- start / restart / end / site arrived --> SW
  SW -- play chime --> OS[Offscreen document<br/>Web Audio]
  OP[Options page] --> ST
```

- **One source of truth.** The session is stored once, as start and end timestamps (`chrome.storage.local`), never as a ticking counter. Every tab derives its picture from the clock, so all tabs agree and it survives sleep and restarts.
- **One writer.** Only the service worker starts, resets and completes sessions and awards coins. Tabs render and send requests; every message is validated (`src/shared/messages.js`).
- **Alarms for moments, CSS for motion.** `chrome.alarms` fire at halfway, bloom and end; the end alarm awards the coin exactly once and plays the chime. Between those, a visible tab re-renders every 15 s and CSS transitions animate the change. Nothing runs per frame, and background tabs, idle pages and sites where Meadow is hidden don't tick at all.
- **Light on idle pages.** With no session running a page gets only the lily and its label: the panel is built the first time it opens, the flowers and grass blades when a session starts, and the grass becomes a compositor layer only while it grows. On a hidden site nothing is built.
- **Pure core, thin shells.** Timing, coins, site matching and layout maths are pure functions in `src/shared/`, covered by unit tests. Chrome APIs live at the edges.

```
src/
  manifest.json
  background/      service worker (session lifecycle, alarms, coins) and offscreen audio client
  offscreen/       offscreen document that owns the AudioContext
  content/         content script: controller, dark mode, overlay (artwork, meadow, menu, styles)
  options/         settings page
  welcome/         page shown once after installing
  shared/          pure modules: constants, session, coins, sites, geometry, format, storage, messages, chime
  icons/           rendered from the lily SVG by scripts/render-assets.mjs
scripts/           build, package and asset rendering (Node)
tests/unit/        Vitest unit tests
tests/e2e/         Playwright tests with the real extension loaded in Chromium
store/             listing text, promo tile, screenshots
docs/              brief, mockup, privacy policy (md + GitHub Pages HTML)
```

## Security and privacy

- **Least privilege**: `storage`, `alarms`, `offscreen`, the optional `notifications` (requested only when the user turns that setting on), and a content script on `http://*/*` and `https://*/*`. No `tabs`, `scripting`, `webRequest`, `history` or `cookies`. The current site is read from `location.hostname` inside the content script, which is why `tabs` isn't needed.
- **No network, no remote code.** No fonts, scripts or images are fetched. A strict CSP is set for extension pages.
- **No page data is read** beyond the hostname, which is compared locally with the user's list.
- **Isolation.** The overlay is a closed Shadow DOM on a single host element, so pages can't restyle or script it. Dynamic text is always set with `textContent`; `innerHTML` is only used for static, compile-time SVG artwork.
- **Untrusted input is validated**: storage contents, messages between contexts, and the user's site entries. The background re-checks that a "site arrived" message really comes from a page on a listed site.
- No `web_accessible_resources`, so pages can't detect the extension by probing its files.

See [docs/privacy.md](docs/privacy.md).

## Product decisions

Choices made where the brief left room; all easy to revisit.

- **Name.** A search of the Chrome Web Store found no extension called Meadow, but the word is generic, so the listing uses **"Meadow — Calm Visual Timer"**. Alternatives if needed: _Meadow Focus_, _Grasstime_, _Bloomtime_, _Slow Meadow_.
- **Sites: `http`/`https` instead of `<all_urls>`.** Same visible permission warning, but it leaves out `file://` and other schemes the extension doesn't need.
- **System fonts.** Fraunces and Manrope are used when installed; otherwise a matching serif (Iowan Old Style on macOS) and sans-serif. Nothing is downloaded, and web fonts don't load reliably inside a Shadow DOM.
- **A build step (esbuild).** Content scripts can't use ES modules, and sharing code between the page, background and options page matters more. Output is bundled but not minified, with a source banner, so review stays easy.
- **Short sessions.** The flowers open over the last five minutes, or the last third of the session if that is shorter (a 15-minute session gets the full five minutes).
- **The label under the lily starts in one click** with the same length, so "go again" needs no menu; it then turns into **Undo** for six seconds. Forgiving beats a confirmation dialog. **End session** (in the panel) is for stopping without starting again.
- **Overrun in the panel** shows as "Past the end +3:12" in soft lavender, not red. The page itself never shows numbers.
- **Forgotten sessions end on their own** 12 hours after the end, so a session left running overnight doesn't keep flowers (and "+67:01:18") on every page. The label under the lily then reads **Start** in gold. Longer durations, if ever shown, read as days ("2d 19h").
- **Coins under the lily** form a small pile centred under it: rows of 4, 3, 2 and 1 (10 coins), then "+N".
- **Flowers keep their petals.** Fallen petals drift from the flowers, but the flowers stay full: bare stems would read as wilting. Petals on the grass are capped at 120 (two hours) to keep the page light.
- **Site chime:** plays when a tab on a listed site becomes visible during a session, then stays quiet for that site for three minutes, so flipping between tabs doesn't chime each time. Ordinary tab switches never make a sound. Flowers fold shut a moment after the page appears, so the fold itself is visible.
- **The end chime** is two soft strikes (C6, then E6) on a modelled glass/metal bar with inharmonic partials, about 2 s of ring. The site chime is a single, quieter, 0.5 s strike. The default volume is 35%.
- **Dark page colours** are one switch in the settings (off by default) that covers every site, with a short list of sites to keep in their original colours (maps, photo editors). They live in the settings rather than the panel, so the panel stays about the timer and the store's single-purpose rule stays easy to meet. They use `invert(1) hue-rotate(180deg)` on the page, with photos, video, canvas and iframes inverted back. A page counts as already dark when its background's relative luminance is under 0.2. The overlay is drawn in the browser's top layer, outside that filter, so its colours stay exact.
- **The end note waits instead of insisting.** It fades in once, never moves, and stays until answered, because the end is the moment people who lose track of time miss. It says how long the session was, never how late it is.
- **Breaks are five minutes** after any length. The closed flowers opening again is the same signal as in a session, so there is nothing new to learn.
- **Desktop notifications are off by default** and use an optional permission, so installing shows no extra warning. They are silent: Meadow's own chime is the sound.
- **The panel shows only what applies now.** Today's coins are under the lily already, so the panel has just the week; hiding is behind a small **Hide** link.
- **Hide this site** has no confirmation; the settings list the hidden sites to bring Meadow back. Hidden, original-colour and social sites all match subdomains (`google.com` covers `meet.google.com`).
- **Toolbar icon and Alt+Shift+M hide Meadow everywhere** and show it again, for meetings, screen sharing or just a break, without uninstalling. The session keeps running and the end chime still plays; the social-site chime doesn't, while hidden. The badge reads **off** while hidden. Settings open from the icon's right-click **Options** item or the panel's Settings link. There is no popup, so nothing new to learn.
- **Reduced motion.** With the operating system's "Reduce motion" on, changes apply without transitions and petals appear in place.
- **Keyboard.** The lily is a button: Enter or Space opens the panel, arrow keys move it (Shift for bigger steps), Escape closes the panel.

## License

[GPL-3.0](LICENSE)
