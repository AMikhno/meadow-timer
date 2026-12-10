
## Prompt

You're building a Chrome extension called **Meadow** (working name; check the Chrome Web Store for a clash and suggest alternatives if needed). It's a calm, visual session timer for people who lose track of time. It must be ready to publish on the Chrome Web Store, not just to load unpacked. I'm on macOS 13 with current Chrome, and I'll test by loading it unpacked.

Read `docs/BRIEF.md` (this file), `docs/mockup-source.html` and `docs/mockup.png` first. Reuse the mockup's SVG shapes, gradients and colours: grass blades, violet bulbs and flowers, the lily menu flower, coins, and the purple panel. The reference photos in `docs/references/` are for style only. Don't copy them into the extension.

### Core idea

A strip of grass along the bottom of every web page grows through a work session, so I can see roughly how far along I am without numbers or a countdown. Nothing on screen ever shows time running out. It shows things growing.

### Session visuals (all pages, bottom edge, full width)

1. **Start:** short (about 12 px), pale seafoam/mint grass at about 45% opacity.
2. **Throughout:** the grass grows smoothly to about 38 px, darkens toward lime/forest green, and becomes opaque. The blade tips stay slightly see-through, so text under them stays readable. Update every 10–30 s with CSS transitions, never per frame.
3. **Halfway:** violet and orchid-pink bulbs appear (about 7, spread along the strip).
4. **Last 5 minutes:** the bulbs slowly open into half-open flowers, then full six-petal lily-style flowers with gold stamens.
5. **End:** a soft chime (see Sound), all flowers fully open, one gold coin is earned.
6. **After the end (overrun):** petals detach and drift slowly onto the grass, about one per minute, each taking a few seconds to fall. The grass doesn't change. The number of petals on the grass shows how long I've gone over. Nothing turns red, wilts or flashes.

Motion rule: everything changes slowly. No looping animations, no pulsing, nothing crossing the page. Peripheral vision is very motion-sensitive, so the only motion allowed is slow growth, slow petal opening, and the occasional falling petal.

### Menu flower (bottom-right, draggable)

- A single lily-style flower (see mockup: six pointed violet petals, light midribs, dark purple stamens, a few tiny dew drops), about 58 px. A small "Reset" label overlaps its lower edge and is always visible. Today's coins sit directly under it.
- It can be dragged anywhere. Remember the position and keep it on screen when the window is resized.
- Hover or click opens the panel (deep purple gradient, rounded, designer feel, serif numbers; see mockup):
  - Current time and time left, digital, shown only here.
  - Start a session: preset pills 15 / 25 / 45 / 60 min, plus a custom minutes field and a Start button.
  - Reset session.
  - Page colours toggle: Original / Dark, remembered per site.
  - Today's coins, and this week's total with small daily bars (Mon–Sun).
  - Link to edit the social media list (options page).
- Only the flower and panel catch clicks. The grass, flowers and petals must use `pointer-events: none`.

### Coins

One coin per finished session (reaching the end counts, even if I keep working past it). Resetting before the end earns nothing and costs nothing. Today's coins reset at local midnight; the week resets on Monday.

### Social media sites

- Keep an editable list on the options page, prefilled with facebook.com, instagram.com, youtube.com, reddit.com, x.com, twitter.com and tiktok.com. I can add and remove sites.
- While a session is running and I'm on a listed site, the open flowers gently fold shut. They reopen when I leave. A short (about 0.5 s) version of the chime plays once when I arrive on a listed site.
- No sound on ordinary tab switches.

### Sound

Generate all sound in code with Web Audio (no audio files). Aim for a soft mallet on a glass or metal bar: higher than a singing bowl, softer and rounder than tapping crystal, close to a xylophone. Fundamental around 900–1300 Hz with a few quiet partials, soft attack, about 2 s decay for the end chime, about 0.5 s for the site chime. Quiet by default, with a volume slider and a mute option on the options page. Play it from an offscreen document so it works whichever tab is active.

### Dark mode toggle

Per site, optional. Use a CSS invert + hue-rotate filter on the page, re-inverting images, video, canvas and the extension's own overlay. Skip pages that are already dark (check the computed background brightness). Keep the overlay's colours correct in both modes.

### Technical requirements

- Manifest V3. Plain JS/CSS/SVG, no framework needed, no remote code, nothing loaded from the network (bundle the fonts or use system fonts).
- Draw the overlay inside a closed Shadow DOM attached to a single host element, so pages can't restyle it and it doesn't break page layout.
- Keep a single session state in `chrome.storage.local` as start and end timestamps, not a ticking counter, so it stays correct across tabs, windows, sleep and restarts. Use `chrome.alarms` for the halfway, last-5-minutes and end moments.
- The overlay doesn't run on chrome:// pages, the Web Store or the PDF viewer. Fail quietly there. Hide the overlay when a video goes fullscreen.
- Keep permissions to the minimum: `storage`, `alarms`, `offscreen`, plus content scripts on `<all_urls>` (needed to draw on every page). Avoid `tabs` if the URL can be read another way. Write a one-line justification for each permission for the store form.
- Keep the code well commented and readable, since I'll maintain it. Avoid minified or obfuscated output, because it slows Web Store review.
- Keep CPU and memory light. Many tabs will be open.

### Store readiness

Produce:

- Icons at 16/32/48/128 px, based on the lily.
- Store listing text: name, short description (132 characters max), full description, single-purpose statement, and permission justifications.
- A privacy policy page (as `docs/privacy.md`, plus an HTML version ready to host on GitHub Pages). It must say that all data stays on the device, nothing is collected or sent anywhere, and site URLs are checked locally only against my social media list.
- Screenshots at 1280×800 showing the stages, and a 440×280 small promo tile.
- A `npm run package` (or a simple script) that builds the upload zip.
- `README.md` covering how to load it unpacked, test it, and publish.

### How to work

1. Propose the file structure and a short plan first, then build in stages: (a) overlay and grass growth with a fast-forward debug mode (for example, a 2-minute session), (b) flowers, petals and coins, (c) menu panel and dragging, (d) sound, (e) social media sites, (f) dark mode, (g) store assets and packaging.
2. After each stage, run it in headless Chromium with the extension loaded (Playwright) on a light page and a dark page, take screenshots, and check them against the mockup before moving on.
3. Commit after each stage with a clear message. Open a PR at the end.
4. Ask me only when a decision really changes the product. Otherwise pick sensibly and note the choice in the README.
