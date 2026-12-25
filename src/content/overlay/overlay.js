/**
 * Mounts the overlay: one host element on <html>, with a closed shadow root so
 * pages can't restyle or script it, and it never affects page layout.
 */
import styles from './overlay.css';
import { SVG_DEFS } from './artwork.js';
import { el } from './dom.js';
import { Meadow } from './meadow.js';
import { Menu } from './menu.js';

export const HOST_TAG = 'meadow-timer-overlay';

export class Overlay {
  /** @param {import('./menu.js').MenuActions} actions */
  constructor(actions) {
    this.host = document.createElement(HOST_TAG);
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

    // Some web apps rebuild <html>'s children, or replace <html> itself, while
    // starting up; put the host back if that removed it.
    this.observer = new MutationObserver(() => {
      if (!this.host.isConnected && document.documentElement) this.attach();
    });
    this.attach();
  }

  /** Put the host on the page, and watch the page it is on now. */
  attach() {
    document.documentElement.append(this.host);
    this.observer.disconnect();
    this.observer.observe(document, { childList: true }); // <html> being replaced
    this.observer.observe(document.documentElement, { childList: true });
    try {
      this.host.showPopover();
    } catch {
      // Already showing, or popovers unavailable: the fixed, max z-index host still works.
    }
  }

  destroy() {
    this.observer.disconnect();
    window.removeEventListener('resize', this.onResize);
    document.removeEventListener('fullscreenchange', this.onFullscreen);
    document.removeEventListener('pointerdown', this.onPointerDown, { capture: true });
    this.menu.destroy();
    this.host.remove();
  }
}
