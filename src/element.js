/**
 * <aster-mascot> — drop-in custom element for Aster. Zero dependencies.
 *
 *   <aster-mascot emote="thinking" size="64" rounded></aster-mascot>
 *
 * Attributes
 *   emote    one of EMOTE_NAMES (default "idle")
 *   size     CSS length or number of px (default 64px; or set --aster-size)
 *   color    stroke color (default currentColor; or set --aster-color)
 *   speed    time multiplier (default 1)
 *   rounded  round stroke ends (default); rounded="false" for flat ends
 *   paused   boolean — freeze animation
 *   label    accessible name (default "Aster"); the current emote is appended,
 *            e.g. "Aster, thinking"
 *   announce boolean — also announce emote changes to screen readers
 *            through a polite live region
 *
 * Methods / properties
 *   el.play(name)   switch emote; no-op if it is already playing
 *   el.play(name, { restart: true })   replay it from the start
 *   el.emote, el.speed, el.rounded, el.paused
 *
 * Events
 *   "aster-emote"   detail: { emote } — fired when the emote changes or restarts
 *
 * Respects prefers-reduced-motion (looping motion stops; transitions stay
 * gentle) and pauses itself while off-screen. All instances share one
 * requestAnimationFrame loop.
 */
import { createAster, EMOTES, EMOTE_LABELS, VIEWBOX } from './core.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

// ---- one shared animation loop for every instance on the page ----
const active = new Set();
let rafId = 0;
let last = 0;
function tick(now) {
  const dt = last ? (now - last) / 1000 : 0;
  last = now;
  for (const el of active) el._frame(dt);
  rafId = active.size ? requestAnimationFrame(tick) : 0;
  if (!rafId) last = 0;
}
function schedule(el, on) {
  if (on) active.add(el); else active.delete(el);
  if (active.size && !rafId) rafId = requestAnimationFrame(tick);
}

const reduceMQ = typeof matchMedia === 'function'
  ? matchMedia('(prefers-reduced-motion: reduce)') : null;

const STYLE = `
  :host {
    display: inline-block;
    width: var(--aster-size, 64px);
    height: var(--aster-size, 64px);
    color: inherit;
    line-height: 0;
    vertical-align: middle;
  }
  :host([hidden]) { display: none; }
  svg { width: 100%; height: 100%; overflow: visible; display: block; }
  path { fill: none; stroke: var(--aster-color, currentColor); stroke-linejoin: round; }
  .sr {
    position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0;
    overflow: hidden; clip: rect(0 0 0 0); clip-path: inset(50%); white-space: nowrap; border: 0;
  }
`;

// safe to import during server-side rendering, where HTMLElement doesn't exist
const Base = typeof HTMLElement !== 'undefined' ? HTMLElement : class {};

export class AsterMascot extends Base {
  static observedAttributes = ['emote', 'size', 'color', 'speed', 'rounded', 'paused', 'label', 'announce'];

  constructor() {
    super();
    this._engine = createAster({ still: !!reduceMQ?.matches });
    this._visible = true;
    this._connected = false;

    const root = this.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = STYLE;
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', VIEWBOX);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'Aster');
    this._svg = svg;
    this._paths = [0, 1, 2].map(() => {
      const p = document.createElementNS(SVG_NS, 'path');
      svg.appendChild(p);
      return p;
    });
    // polite live region; only filled when the `announce` attribute is set
    const live = document.createElement('span');
    live.className = 'sr';
    live.setAttribute('role', 'status');
    live.setAttribute('aria-live', 'polite');
    live.setAttribute('aria-atomic', 'true');
    this._live = live;
    this._spoken = '';
    root.append(style, svg, live);

    this._onReduce = e => { this._engine.still = e.matches; };
  }

  connectedCallback() {
    this._connected = true;
    reduceMQ?.addEventListener?.('change', this._onReduce);
    if (typeof IntersectionObserver === 'function') {
      this._io = new IntersectionObserver(entries => {
        this._visible = entries[entries.length - 1].isIntersecting;
        this._sync();
      });
      this._io.observe(this);
    }
    this._spoken = this._engine.emote;   // don't announce the starting emote
    this._describe();
    this._render();
    this._sync();
  }

  disconnectedCallback() {
    clearTimeout(this._sayTimer);
    this._connected = false;
    reduceMQ?.removeEventListener?.('change', this._onReduce);
    this._io?.disconnect();
    this._sync();
  }

  attributeChangedCallback(name, _old, val) {
    switch (name) {
      case 'emote':
        if (val && EMOTES[val] && val !== this._engine.emote) this._play(val);
        break;
      case 'size':
        if (val == null || val === '') this.style.removeProperty('--aster-size');
        else this.style.setProperty('--aster-size', /^\d+(\.\d+)?$/.test(val) ? `${val}px` : val);
        break;
      case 'color':
        if (val == null || val === '') this.style.removeProperty('--aster-color');
        else this.style.setProperty('--aster-color', val);
        break;
      case 'speed':
        this._engine.speed = val == null ? 1 : parseFloat(val);
        break;
      case 'rounded':
        // rounded by default; rounded="false" gives flat ends
        this._engine.rounded = val !== 'false';
        this._render();
        break;
      case 'paused':
        this._sync();
        break;
      case 'label':
        this._describe();
        break;
      case 'announce':
        if (val == null) { clearTimeout(this._sayTimer); this._live.textContent = ''; }
        break;
    }
  }

  /**
   * Switch emote. Does nothing if it is already playing, so it is safe to call
   * on every agent event. Pass { restart: true } to replay it from the start.
   */
  play(name, opts) {
    this._play(name, opts);
    if (this.getAttribute('emote') !== name) {
      this._quiet = true;
      this.setAttribute('emote', name);
      this._quiet = false;
    }
  }

  _play(name, opts) {
    if (this._quiet) return;
    if (!this._engine.play(name, opts)) return;
    this._describe();
    this._announce();
    this.dispatchEvent(new CustomEvent('aster-emote', { detail: { emote: name }, bubbles: true }));
  }

  _text() {
    const label = this.getAttribute('label') || 'Aster';
    return `${label}, ${EMOTE_LABELS[this._engine.emote] || this._engine.emote}`;
  }

  _describe() {
    this._svg.setAttribute('aria-label', this._text());
  }

  // Debounced, so a burst of emote changes is announced once, with the last one.
  _announce() {
    if (!this.hasAttribute('announce') || !this._connected) return;
    clearTimeout(this._sayTimer);
    this._sayTimer = setTimeout(() => {
      const emote = this._engine.emote;
      if (emote === this._spoken) return;
      this._spoken = emote;
      this._live.textContent = this._text();
    }, 600);
  }

  get emote() { return this._engine.emote; }
  set emote(v) { this.play(v); }
  get speed() { return this._engine.speed; }
  set speed(v) { this.setAttribute('speed', String(v)); }
  get rounded() { return this.getAttribute('rounded') !== 'false'; }
  set rounded(v) {
    if (v) this.removeAttribute('rounded');
    else this.setAttribute('rounded', 'false');
  }
  get paused() { return this.hasAttribute('paused'); }
  set paused(v) { this.toggleAttribute('paused', !!v); }

  _sync() {
    schedule(this, this._connected && this._visible && !this.hasAttribute('paused'));
  }

  _frame(dt) {
    this._engine.update(dt);
    this._render();
  }

  _render() {
    const cap = this._engine.linecap;
    const geo = this._engine.paths();
    for (let i = 0; i < 3; i++) {
      const p = this._paths[i];
      p.setAttribute('d', geo[i].d);
      p.setAttribute('stroke-width', geo[i].width);
      p.setAttribute('stroke-linecap', cap);
    }
  }
}

/** Register the element (idempotent). */
export function define(tag = 'aster-mascot') {
  if (typeof customElements !== 'undefined' && !customElements.get(tag)) {
    customElements.define(tag, AsterMascot);
  }
}
