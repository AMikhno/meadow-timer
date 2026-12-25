# Chrome Web Store listing

Copy these fields into the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole).

## Name

**Meadow — Calm Visual Timer** (26 characters; limit 75)

The manifest's `short_name` is **Meadow**.

## Short description (manifest `description`, 113 of 132 characters)

> A calm visual timer: grass grows along the bottom of every page as your session passes. No countdowns, no alarms.

## Store listing links

- Homepage URL: `https://amikhno.github.io/meadow-timer/`
- Support URL: `https://github.com/AMikhno/meadow-timer/issues`
- Official URL: leave empty (it needs a domain verified in Google Search Console).

## Category and language

- Category: **Productivity › Workflow & Planning**
- Language: **English**

## Full description

> Meadow makes time visible without breaking your focus.
>
> Start a session from the small lily in the corner of any page. A strip of grass along the bottom of the page grows slowly as your session passes, so you can see roughly how far along you are from the corner of your eye, with no numbers and no countdown.
>
> • Halfway through, violet and orchid bulbs appear.
> • In the last five minutes, they slowly open into lilies: time to finish your thought.
> • At the end you hear one soft chime, earn a gold coin, and a small note offers a five-minute break or another round.
> • During a break the flowers close; when they open again, it's time to go on.
> • If you keep going, a petal drifts down about once a minute. The petals on the grass show how long you've gone over. Nothing turns red, flashes or wilts.
>
> Designed with ADHD adults in mind, and for anyone who loses track of time. Everything moves slowly: no loops, no pulsing, nothing crossing the page.
>
> THE MENU FLOWER
> One click on Start repeats your usual length. Hover or click the lily to open a small panel with the time, the time left, 15 / 25 / 45 / 60-minute presets or your own length, and your coins this week. Drag the lily anywhere; it remembers where you put it.
>
> HIDE IT WHEN YOU NEED TO
> Click the Meadow toolbar icon, or press Alt+Shift+M, to hide Meadow on every page, for a meeting or screen share; click again to bring it back. Your session keeps running. You can also hide it on single sites, such as video calls.
>
> SOCIAL MEDIA SITES
> While a session is running, the flowers fold shut on sites like YouTube, Reddit or Instagram, with a short chime when you arrive. Edit the list in the settings.
>
> YOUR SETTINGS
> Change the chime volume, turn on a desktop notification for when you are in another app, manage the sites where Meadow stays hidden, and optionally show websites in dark colours.
>
> PRIVATE BY DESIGN
> Meadow has no account, no analytics and no servers. Your sessions, coins and settings stay on your device. Page addresses are only checked locally against your lists of sites.
>
> Meadow is a general productivity tool. It is not a medical device and is not intended to diagnose, treat or manage any health condition.

## Single purpose

> Meadow is a visual session timer: it shows the progress of a focus session as grass and flowers growing along the bottom edge of web pages.

## Permission justifications

| Permission                                                | Justification                                                                                                                                                                  |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `storage`                                                 | Saves the current session's start and end time, coins, settings and the social media list on the device.                                                                       |
| `alarms`                                                  | Wakes the extension at the halfway, last-five-minutes and end moments of a session, to update the meadow and award the coin.                                                   |
| `offscreen`                                               | Plays the soft end-of-session chime, generated with Web Audio, from an offscreen document so it is heard whichever tab is active.                                              |
| `notifications` (optional)                                | Off by default and requested only when the user turns on “Show a desktop notification” in the settings: tells them a session or break has ended while another app is in front. |
| Host access: `http://*/*`, `https://*/*` (content script) | Draws the grass strip and menu flower along the bottom of every web page; the page's hostname is compared locally with the user's social media list.                           |

No `tabs`, `scripting`, `history`, `cookies` or `webRequest` permission is requested. There is no remote code.

## Privacy practices (Data usage form)

- Data collected: **none**. Tick no categories.
- Certify: does not sell or transfer data to third parties, does not use or transfer data for purposes unrelated to the single purpose, does not use or transfer data to determine creditworthiness or for lending.
- Privacy policy URL: `https://amikhno.github.io/meadow-timer/privacy.html` (enable GitHub Pages from the `docs/` folder of `main`).

## Images

| Asset                           | File                                                                                                                       |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Store icon (128×128)            | `src/icons/icon-128.png`                                                                                                   |
| Small promo tile (440×280)      | `store/promo-tile-440x280.png`                                                                                             |
| Screenshots (1280×800, up to 5) | `store/screenshots/1-start.png` … `5-menu.png` (leave out `6-dark-page-colours.png`, so the listing stays about the timer) |
