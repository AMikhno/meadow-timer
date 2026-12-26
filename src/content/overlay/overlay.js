/**
 * Mounts the overlay: one host element at the end of <body>, with a closed shadow root so
 * pages can't restyle or script it, and it never affects page layout.
 */
import styles from './overlay.css';
import { SVG_DEFS } from './artwork.js';
import { el } from './dom.js';
import { Meadow } from './meadow.js';
import { Menu } from './menu.js';

export const HOST_TAG = 'meadow-timer-overlay';

/** Pause before coming back after a page removed the overlay; doubles each time. */
const REATTACH_MS = 150;
const REATTACH_MAX_MS = 10_000;

export class Overlay {
  /** @param {import('./menu.js').MenuActions} actions */
  constructor(actions) {
    this.host = document.createElement(HOST_TAG);
    /** @type {ReturnType<typeof setTimeout> | undefined} */
    this.reattachTimer = undefined;
    this.reattachDelay = REATTACH_MS;
    // The host is shown as a manual popover, which puts it in the browser's top
    // layer: above every page z-index, and outside the page's own CSS filters
    // (so the per-site Dark mode can't distort the overlay's colours).
    this.host.popover = 'manual';
    // Inline !important styles win over anything the page might target at the tag,
    // and reset the popover's default box (border, padding, background, size).
    const hostStyle = {
      all: 'initial',
      position: 'fixed',
      inset: '0',
      width: '100vw',
      height: '100vh',
      'max-width': 'none',
      'max-height': 'none',
      margin: '0',
      padding: '0',
      border: '0',
      background: 'transparent',
      overflow: 'visible',
      'pointer-events': 'none',
      'z-index': '2147483647',
      display: 'block',
      contain: 'layout style size',
    };
    for (const [prop, value] of Object.entries(hostStyle))
      this.host.style.setProperty(prop, value, 'important');

    const shadow = this.host.attachShadow({ mode: __SHADOW_MODE__ });
    const style = document.createElement('style');
    style.textContent = styles;
    const defs = el('div', { 'aria-hidden': 'true' });
    defs.innerHTML = SVG_DEFS; // static artwork only
    const layer = el('div', { class: 'layer' });
    shadow.append(style, defs, layer);

    this.meadow = new Meadow(layer);
    this.menu = new Menu(layer, actions);
    this.meadow.layout(window.innerWidth);

    this.onResize = () => {
      this.meadow.layout(window.innerWidth);
      this.menu.onResize();
    };
    this.onFullscreen = () => {
      // Hide while a video (or anything) is fullscreen.
      this.host.style.setProperty(
        'display',
        document.fullscreenElement ? 'none' : 'block',
        'important',
      );
    };
    this.onPointerDown = (/** @type {PointerEvent} */ e) => {
      this.menu.onDocumentPointerDown(e.composedPath().includes(this.host));
    };

    window.addEventListener('resize', this.onResize, { passive: true });
    document.addEventListener('fullscreenchange', this.onFullscreen);
    document.addEventListener('pointerdown', this.onPointerDown, { capture: true, passive: true });

    // Web apps may rebuild the page around the host; put it back if that removed it.
    this.observer = new MutationObserver(() => {
      if (!this.host.isConnected) this.scheduleReattach();
    });
    this.attach();
  }

  /**
   * Come back once the page has had a moment to finish, waiting longer each
   * time, so Meadow never gets into a tug-of-war with a page that keeps removing it.
   */
  scheduleReattach() {
    if (this.reattachTimer) return;
    this.reattachTimer = setTimeout(() => {
      this.reattachTimer = undefined;
      if (!this.host.isConnected) this.attach();
    }, this.reattachDelay);
    this.reattachDelay = Math.min(this.reattachDelay * 2, REATTACH_MAX_MS);
  }

  /**
   * Put the host at the end of <body>, and watch the page it is on now. Not
   * directly under <html>: React apps that render the whole document treat an
   * extra element there as damage, and throw away and rebuild the entire page
   * (loading embedded windows twice). They ignore extras at the end of <body>.
   */
  attach() {
    (document.body ?? document.documentElement).append(this.host);
    this.observer.disconnect();
    for (const node of [document, document.documentElement, document.body]) {
      if (node) this.observer.observe(node, { childList: true });
    }
    try {
      this.host.showPopover();
    } catch {
      // Already showing, or popovers unavailable: the fixed, max z-index host still works.
    }
  }

  destroy() {
    clearTimeout(this.reattachTimer);
    this.observer.disconnect();
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('fullscreenchange', this.onFullscreen);
    document.removeEventListener('pointerdown', this.onPointerDown, { capture: true });
    this.menu.destroy();
    this.host.remove();
  }
}
