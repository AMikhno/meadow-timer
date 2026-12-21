/**
 * The menu flower (bottom-right, draggable) and its panel. This is the only
 * part of the overlay that accepts clicks, and the only place numbers appear.
 */
import {
  MAX_SESSION_MINUTES,
  MIN_SESSION_MINUTES,
  MINUTE,
  PRESET_MINUTES,
  SECOND,
  UNDO_WINDOW_MS,
} from '../../shared/constants.js';
import { formatClock, formatDuration } from '../../shared/format.js';
import { clampMenuPosition, DEFAULT_MENU_POSITION, placePanel } from '../../shared/geometry.js';
import { coinSvg, menuBloomSvg } from './artwork.js';
import { el } from './dom.js';

const DRAG_THRESHOLD_PX = 4;
const HOVER_OPEN_MS = 180;
const HOVER_CLOSE_MS = 380;
/** Rows of the coin pile under the flower, bottom row first. */
const PILE_ROWS = Object.freeze([4, 3, 2, 1]);
const MAX_CORNER_COINS = PILE_ROWS.reduce((a, b) => a + b, 0);
const CORNER_COIN_PX = 18;
const MAX_PANEL_COINS = 8;
const PANEL_COIN_PX = 23;
const WEEKDAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const KEY_NUDGE_PX = 16;

/**
 * @typedef {object} MenuModel
 * @property {import('../../shared/session.js').SessionView} view
 * @property {import('../../shared/session.js').Session | null} session
 * @property {number} now
 * @property {number} coinsToday
 * @property {{ days: { count: number, isToday: boolean, isFuture: boolean }[], total: number }} week
 * @property {boolean} debug         Show the 2-minute test session.
 * @property {import('../../shared/geometry.js').MenuPosition | null} position
 */

/**
 * @typedef {object} MenuActions
 * @property {(minutes: number | 'debug') => void} start
 * @property {() => Promise<string | null>} reset    End the session. Resolves with the ended session's id.
 * @property {() => Promise<string | null>} restart  Start the same length again from now. Resolves with the replaced session's id.
 * @property {(sessionId: string) => void} undoReset
 * @property {() => void} hideHere   Hide Meadow on this site (shown again from the settings).
 * @property {() => void} hideEverywhere  Hide Meadow on every page (shown again from the toolbar icon).
 * @property {() => void} openOptions
 * @property {(pos: import('../../shared/geometry.js').MenuPosition) => void} move
 * @property {() => MenuModel} model  Fresh model, used for the panel's live clock.
 */

export class Menu {
  /**
   * @param {HTMLElement} parent
   * @param {MenuActions} actions
   */
  constructor(parent, actions) {
    this.actions = actions;
    /** @type {MenuModel | null} */
    this.model = null;
    this.open = false;
    this.pinned = false; // opened by click/keyboard: stays open until dismissed
    /** @type {ReturnType<typeof setTimeout> | undefined} */
    this.hoverTimer = undefined;
    /** @type {ReturnType<typeof setInterval> | undefined} */
    this.clockTimer = undefined;
    /** @type {{ sessionId: string, timer: ReturnType<typeof setTimeout> } | null} */
    this.undo = null;
    /** @type {import('../../shared/geometry.js').MenuPosition} */
    this.position = { ...DEFAULT_MENU_POSITION };
    this.dragging = false;
    this.suppressClick = false; // the click that ends a drag must not toggle the panel

    this.parent = parent;
    this.ui = createWidget();
    /** @type {ReturnType<typeof createPanel> | null} Built the first time it opens. */
    this.panelUi = null;
    parent.append(this.ui.widget);
    this.bindEvents();
  }

  // -------------------------------------------------------------------------
  // Events
  // -------------------------------------------------------------------------

  bindEvents() {
    const fb = this.ui.flowerButton;
    this.bindHover(this.ui.widget);

    // Drag vs click on the flower.
    fb.addEventListener('pointerdown', (e) => this.onPointerDown(e));
    fb.addEventListener('click', (e) => {
      if (this.suppressClick) {
        this.suppressClick = false;
        e.preventDefault();
        return;
      }
      if (this.open && this.pinned) this.setOpen(false);
      else this.setOpen(true, { pinned: true });
    });
    fb.addEventListener('keydown', (e) => this.onFlowerKey(e));

    this.ui.resetPill.addEventListener('click', () => void this.onPill());
  }

  /** Hover intent (mouse only; touch and pen use click). @param {HTMLElement} target */
  bindHover(target) {
    target.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'mouse' && !this.dragging) this.scheduleHover(true);
    });
    target.addEventListener('pointerleave', (e) => {
      if (e.pointerType === 'mouse') this.scheduleHover(false);
    });
  }

  /**
   * Build the panel on first use, so pages where it is never opened don't pay
   * for its DOM.
   */
  ensurePanel() {
    if (this.panelUi) return this.panelUi;
    const p = createPanel();
    this.panelUi = p;
    this.parent.append(p.panel);
    this.bindHover(p.panel);

    for (const button of p.presetButtons) {
      button.addEventListener('click', () => this.actions.start(Number(button.dataset.minutes)));
    }
    p.debugButton.addEventListener('click', () => this.actions.start('debug'));
    p.startButton.addEventListener('click', () => this.startCustom());
    p.customInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') this.startCustom();
    });
    p.customInput.addEventListener('input', () => p.customInput.removeAttribute('aria-invalid'));
    p.restartButton.addEventListener('click', () => void this.withUndo(this.actions.restart));
    p.resetButton.addEventListener('click', () => void this.withUndo(this.actions.reset));
    p.hideHereButton.addEventListener('click', () => {
      this.setOpen(false);
      this.actions.hideHere();
    });
    p.hideAllButton.addEventListener('click', () => {
      this.setOpen(false);
      this.actions.hideEverywhere();
    });
    p.optionsLink.addEventListener('click', () => this.actions.openOptions());

    p.panel.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        this.setOpen(false);
        this.ui.flowerButton.focus();
      }
    });
    // Keep pages' own keyboard shortcuts from firing while typing in the panel.
    for (const type of ['keydown', 'keyup', 'keypress']) {
      p.panel.addEventListener(type, (e) => e.stopPropagation());
    }
    return p;
  }

  /**
   * Called by the overlay for clicks anywhere on the page.
   * @param {boolean} insideOverlay
   */
  onDocumentPointerDown(insideOverlay) {
    if (this.open && !insideOverlay) this.setOpen(false);
  }

  /** @param {boolean} entering */
  scheduleHover(entering) {
    clearTimeout(this.hoverTimer);
    if (entering && !this.open) {
      this.hoverTimer = setTimeout(() => this.setOpen(true, { pinned: false }), HOVER_OPEN_MS);
    } else if (
      !entering &&
      this.open &&
      !this.pinned &&
      !this.panelUi?.panel.contains(this.panelUi.panel.ownerDocument.activeElement)
    ) {
      this.hoverTimer = setTimeout(() => this.setOpen(false), HOVER_CLOSE_MS);
    }
  }

  /**
   * @param {boolean} open
   * @param {{ pinned?: boolean }} [options]
   */
  setOpen(open, { pinned = false } = {}) {
    clearTimeout(this.hoverTimer);
    this.pinned = open && (pinned || this.pinned);
    if (open === this.open) return;
    this.open = open;
    this.ui.flowerButton.setAttribute('aria-expanded', String(open));
    if (open) this.ensurePanel();
    if (this.panelUi) this.panelUi.panel.hidden = !open;
    clearInterval(this.clockTimer);
    if (open) {
      this.render(this.actions.model());
      this.positionPanel();
      // The digital clock only ticks while the panel is open.
      this.clockTimer = setInterval(() => this.render(this.actions.model()), SECOND);
    }
  }

  /** @param {PointerEvent} e */
  onPointerDown(e) {
    if (e.button !== 0) return;
    const start = { x: e.clientX, y: e.clientY, ...this.position };
    const fb = this.ui.flowerButton;
    this.dragging = false;
    // Capture now, so a quick drag keeps reporting moves after leaving the flower.
    fb.setPointerCapture(e.pointerId);

    const move = (/** @type {PointerEvent} */ ev) => {
      const dx = ev.clientX - start.x;
      const dy = ev.clientY - start.y;
      if (!this.dragging && Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
      if (!this.dragging) {
        this.dragging = true;
        this.ui.widget.classList.add('dragging');
        this.setOpen(false);
      }
      this.applyPosition({ right: start.right - dx, bottom: start.bottom - dy });
    };
    const end = () => {
      fb.removeEventListener('pointermove', move);
      fb.removeEventListener('pointerup', end);
      fb.removeEventListener('pointercancel', end);
      if (this.dragging) {
        this.dragging = false;
        this.suppressClick = true;
        this.ui.widget.classList.remove('dragging');
        this.actions.move(this.position);
      }
    };
    fb.addEventListener('pointermove', move);
    fb.addEventListener('pointerup', end);
    fb.addEventListener('pointercancel', end);
  }

  /** Arrow keys move the flower, for keyboard users. @param {KeyboardEvent} e */
  onFlowerKey(e) {
    const step = e.shiftKey ? KEY_NUDGE_PX * 4 : KEY_NUDGE_PX;
    const delta = {
      ArrowLeft: [step, 0],
      ArrowRight: [-step, 0],
      ArrowUp: [0, step],
      ArrowDown: [0, -step],
    }[e.key];
    if (!delta) return;
    e.preventDefault();
    this.applyPosition({
      right: this.position.right + delta[0],
      bottom: this.position.bottom + delta[1],
    });
    this.actions.move(this.position);
    if (this.open) this.positionPanel();
  }

  /** The label under the flower: Undo, else Restart the session, else open the menu to start one. */
  async onPill() {
    if (this.undo) {
      const { sessionId, timer } = this.undo;
      clearTimeout(timer);
      this.setUndo(null);
      this.actions.undoReset(sessionId);
      return;
    }
    if (!this.model?.session) {
      this.setOpen(true, { pinned: true }); // nothing running: show the menu to pick a length
      return;
    }
    await this.withUndo(this.actions.restart);
  }

  /**
   * End or restart the session, then offer Undo on the flower's label for a few seconds.
   * @param {() => Promise<string | null>} action  Resolves with the replaced session's id.
   */
  async withUndo(action) {
    if (this.undo) clearTimeout(this.undo.timer);
    const sessionId = await action();
    if (sessionId) {
      this.setUndo({ sessionId, timer: setTimeout(() => this.setUndo(null), UNDO_WINDOW_MS) });
    }
  }

  /** @param {{ sessionId: string, timer: ReturnType<typeof setTimeout> } | null} undo */
  setUndo(undo) {
    this.undo = undo;
    this.renderPill();
  }

  /** The label under the flower: Undo right after a change, Restart while a session runs, otherwise Start. */
  renderPill() {
    const pill = this.ui.resetPill;
    const idle = !this.undo && !this.model?.session;
    const [text, label] = this.undo
      ? ['Undo', 'Undo: bring the previous session back']
      : idle
        ? ['Start', 'Start a session: open the menu']
        : ['Restart', 'Restart: a new session of the same length, from now'];
    if (pill.textContent !== text) pill.textContent = text;
    pill.setAttribute('aria-label', label);
    pill.classList.toggle('start-cue', idle);
  }

  startCustom() {
    const input = this.ensurePanel().customInput;
    const minutes = Number(input.value);
    if (
      !Number.isInteger(minutes) ||
      minutes < MIN_SESSION_MINUTES ||
      minutes > MAX_SESSION_MINUTES
    ) {
      input.setAttribute('aria-invalid', 'true');
      input.focus();
      return;
    }
    input.value = '';
    this.actions.start(minutes);
  }

  // -------------------------------------------------------------------------
  // Layout
  // -------------------------------------------------------------------------

  /** @param {import('../../shared/geometry.js').MenuPosition} pos */
  applyPosition(pos) {
    const size = {
      width: this.ui.widget.offsetWidth || 64,
      height: this.ui.widget.offsetHeight || 80,
    };
    this.position = clampMenuPosition(pos, size, {
      width: window.innerWidth,
      height: window.innerHeight,
    });
    this.ui.widget.style.right = `${this.position.right}px`;
    this.ui.widget.style.bottom = `${this.position.bottom}px`;
  }

  onResize() {
    this.applyPosition(this.position);
    if (this.open) this.positionPanel();
  }

  positionPanel() {
    if (!this.panelUi) return;
    const el = this.panelUi.panel;
    const anchor = this.ui.flowerButton.getBoundingClientRect();
    const panel = { width: el.offsetWidth, height: el.offsetHeight };
    const { left, top } = placePanel(anchor, panel, {
      width: window.innerWidth,
      height: window.innerHeight,
    });
    el.style.left = `${left}px`;
    el.style.top = `${top}px`;
  }

  // -------------------------------------------------------------------------
  // Rendering
  // -------------------------------------------------------------------------

  /** @param {MenuModel} model */
  render(model) {
    const previous = this.model;
    this.model = model;

    if (model.position && !this.dragging && model.position !== previous?.position) {
      this.applyPosition(model.position);
    } else if (!previous) {
      this.applyPosition(this.position);
    }

    this.renderCoinPile(model.coinsToday);
    this.ui.widget.classList.toggle('has-session', Boolean(model.session));
    this.renderPill();

    if (!this.open || !this.panelUi) return;
    const p = this.panelUi;

    const { view, session } = model;
    p.nowValue.textContent = formatClock(new Date(model.now));
    if (!session) {
      p.leftLabel.textContent = 'No session';
      p.leftValue.textContent = '—';
      p.leftValue.className = 'big-number dim';
    } else if (view.phase === 'complete') {
      p.leftLabel.textContent = 'Past the end';
      p.leftValue.textContent = `+${formatDuration(view.overrunMs)}`;
      p.leftValue.className = 'big-number lavender';
    } else {
      p.leftLabel.textContent = 'Left in session';
      p.leftValue.textContent = formatDuration(view.remainingMs);
      p.leftValue.className = 'big-number gold';
    }

    const activeMinutes = session ? Math.round((session.endAt - session.startAt) / MINUTE) : null;
    for (const button of p.presetButtons) {
      button.classList.toggle('active', Number(button.dataset.minutes) === activeMinutes);
    }
    p.debugButton.hidden = !model.debug;
    p.presets.classList.toggle('with-debug', model.debug);
    p.resetButton.disabled = !session;
    p.restartButton.disabled = !session;

    if (model.coinsToday === 0) {
      p.todayCoins.replaceChildren(el('span', { class: 'dim small' }, ['No coins yet']));
    } else {
      this.renderCoins(p.todayCoins, model.coinsToday, MAX_PANEL_COINS, PANEL_COIN_PX);
    }
    p.todayCoins.setAttribute('aria-label', `${model.coinsToday} coins today`);
    p.weekTotal.textContent = String(model.week.total);
    p.weekSummary.textContent = ` coins. ${model.week.days.map((d, i) => `${WEEKDAY_LABELS[i]} ${d.count}`).join(', ')}`;
    const max = Math.max(1, ...model.week.days.map((d) => d.count));
    model.week.days.forEach((day, i) => {
      const bar = p.weekBars[i];
      bar.style.height = `${day.count ? Math.max(8, Math.round((day.count / max) * 30)) : 4}px`;
      bar.classList.toggle('filled', day.count > 0);
      bar.classList.toggle('today', day.isToday);
    });

    if (!previous || previous.session !== session) this.positionPanel();
  }

  /**
   * @param {HTMLElement} container
   * @param {number} count
   * @param {number} max
   * @param {number} size
   */
  renderCoins(container, count, max, size) {
    if (container.dataset.count === String(count)) return;
    container.dataset.count = String(count);
    container.replaceChildren();
    for (let i = 0; i < Math.min(count, max); i++) container.append(makeCoin(size));
    if (count > max) container.append(el('span', { class: 'coin-more' }, [`+${count - max}`]));
  }

  /** Today's coins as a pile under the flower. @param {number} count */
  renderCoinPile(count) {
    const container = this.ui.cornerCoins;
    if (container.dataset.count === String(count)) return;
    container.dataset.count = String(count);
    container.replaceChildren();
    // Column-reverse: the first row is the bottom one.
    for (const n of coinPileRows(count)) {
      container.append(
        el(
          'div',
          { class: 'coin-row' },
          Array.from({ length: n }, () => makeCoin(CORNER_COIN_PX)),
        ),
      );
    }
    if (count > MAX_CORNER_COINS) {
      container.append(el('span', { class: 'coin-more' }, [`+${count - MAX_CORNER_COINS}`]));
    }
  }

  destroy() {
    clearInterval(this.clockTimer);
    clearTimeout(this.hoverTimer);
    if (this.undo) clearTimeout(this.undo.timer);
  }
}

/**
 * How many coins go in each row of the pile, bottom row first: fill a row of
 * 4, then 3 on top of it, then 2, then 1. E.g. 6 coins → [4, 2].
 * @param {number} count
 * @returns {number[]}
 */
export function coinPileRows(count) {
  const rows = [];
  let left = Math.max(0, Math.min(count, MAX_CORNER_COINS));
  for (const capacity of PILE_ROWS) {
    if (left <= 0) break;
    const n = Math.min(capacity, left);
    rows.push(n);
    left -= n;
  }
  return rows;
}

/** @param {number} size */
function makeCoin(size) {
  const coin = el('span', { class: 'coin' });
  coin.innerHTML = coinSvg(size);
  return coin;
}

// ---------------------------------------------------------------------------
// DOM construction
// ---------------------------------------------------------------------------

function createWidget() {
  const flowerButton = el('button', {
    class: 'menu-flower',
    type: 'button',
    'aria-label': 'Meadow timer. Open the menu; drag to move.',
    'aria-haspopup': 'dialog',
    'aria-expanded': 'false',
    'aria-controls': 'meadow-panel',
  });
  flowerButton.innerHTML = menuBloomSvg(58);
  const resetPill = el('button', { class: 'reset-pill', type: 'button' }, ['Reset']);
  const cornerCoins = el('div', { class: 'corner-coins', 'aria-hidden': 'true' });
  const widget = el('div', { class: 'menu' }, [flowerButton, resetPill, cornerCoins]);
  return { flowerButton, resetPill, cornerCoins, widget };
}

function createPanel() {
  const header = el('div', { class: 'panel-header' });
  header.innerHTML = menuBloomSvg(34);
  header.append(el('span', { class: 'brand' }, ['Meadow']));

  const nowValue = el('span', { class: 'big-number' });
  const leftLabel = el('span', { class: 'label' });
  const leftValue = el('span', { class: 'big-number gold' });
  const times = el('div', { class: 'times' }, [
    el('div', { class: 'time-block' }, [el('span', { class: 'label' }, ['Now']), nowValue]),
    el('div', { class: 'time-block right' }, [leftLabel, leftValue]),
  ]);

  const presetButtons = PRESET_MINUTES.map((m) =>
    el(
      'button',
      {
        class: 'pill',
        type: 'button',
        'data-minutes': String(m),
        'aria-label': `Start ${m} minutes`,
      },
      [String(m)],
    ),
  );
  const debugButton = el(
    'button',
    { class: 'pill debug', type: 'button', 'aria-label': 'Start a 2-minute test session' },
    ['2′'],
  );
  const presets = el('div', { class: 'presets' }, [...presetButtons, debugButton]);

  const customInput = el('input', {
    id: 'meadow-custom',
    class: 'custom-input',
    type: 'number',
    inputmode: 'numeric',
    min: String(MIN_SESSION_MINUTES),
    max: String(MAX_SESSION_MINUTES),
    step: '1',
    placeholder: '35',
    'aria-label': 'Custom session length in minutes',
  });
  const startButton = el('button', { class: 'start', type: 'button' }, ['Start']);
  const custom = el('div', { class: 'custom' }, [
    el('label', { for: 'meadow-custom', class: 'muted' }, ['Custom']),
    customInput,
    el('span', { class: 'muted' }, ['min']),
    startButton,
  ]);

  const restartButton = el(
    'button',
    { class: 'outline', type: 'button', title: 'A new session of the same length, from now' },
    ['Restart'],
  );
  const resetButton = el('button', { class: 'outline', type: 'button' }, ['End session']);
  const hideHereButton = el(
    'button',
    {
      class: 'chip-button',
      type: 'button',
      'aria-label': 'Hide Meadow on this site',
      title: 'Show it here again from Meadow’s settings',
    },
    ['This site'],
  );
  const hideAllButton = el(
    'button',
    {
      class: 'chip-button',
      type: 'button',
      'aria-label': 'Hide Meadow everywhere',
      title: 'Click the Meadow toolbar icon, or press Alt+Shift+M, to show it again',
    },
    ['Everywhere'],
  );
  const hideRow = el('div', { class: 'hide-row' }, [
    el('span', { class: 'muted' }, ['Hide']),
    hideHereButton,
    hideAllButton,
  ]);
  const hideHint = el('p', { class: 'hint' }, [
    'Bring it back with the Meadow toolbar icon or Alt+Shift+M.',
  ]);

  const todayCoins = el('span', { class: 'today-coins' });
  const weekTotal = el('span', { class: 'gold-strong' });
  const weekBars = WEEKDAY_LABELS.map(() => el('div', { class: 'bar' }));
  const weekChart = el(
    'div',
    { class: 'week-chart', 'aria-hidden': 'true' },
    WEEKDAY_LABELS.map((label, i) =>
      el('div', { class: 'day' }, [weekBars[i], el('span', {}, [label])]),
    ),
  );
  const weekSummary = el('span', { class: 'visually-hidden' });
  const stats = el('div', { class: 'stats' }, [
    el('div', { class: 'row' }, [el('span', { class: 'muted' }, ['Today']), todayCoins]),
    el('div', { class: 'row bottom' }, [
      el('span', { class: 'muted' }, ['This week · ', weekTotal, weekSummary]),
      weekChart,
    ]),
  ]);

  const optionsLink = el('button', { class: 'link', type: 'button' }, ['Settings']);

  const panel = el(
    'div',
    {
      id: 'meadow-panel',
      class: 'panel',
      role: 'dialog',
      'aria-label': 'Meadow timer',
      hidden: '',
    },
    [
      header,
      times,
      el('div', { class: 'section' }, [
        el('span', { class: 'eyebrow' }, ['Start a session']),
        presets,
        custom,
      ]),
      el('div', { class: 'actions' }, [restartButton, resetButton]),
      el('div', { class: 'section tight' }, [hideRow, hideHint]),
      stats,
      optionsLink,
    ],
  );
  return {
    nowValue,
    leftLabel,
    leftValue,
    presetButtons,
    debugButton,
    presets,
    customInput,
    startButton,
    restartButton,
    resetButton,
    hideHereButton,
    hideAllButton,
    todayCoins,
    weekTotal,
    weekBars,
    weekSummary,
    optionsLink,
    panel,
  };
}
