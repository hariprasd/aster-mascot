/**
 * aster-mascot/favicon — animate Aster in the browser tab's favicon.
 *
 *   import { animateFavicon } from 'aster-mascot/favicon';
 *   const fav = animateFavicon({ emote: 'working' });
 *   fav.play('success');
 *   fav.stop();          // restores the page's original favicon
 *
 * Frames are drawn with the same spring engine as <aster-mascot>, onto a
 * small canvas, and pushed into <link rel="icon"> as PNG data URLs.
 * Uses a timer rather than requestAnimationFrame so it keeps running in
 * background tabs (browsers slow timers there to about once per second).
 */
import { createAster, VIEWBOX } from './core.js';

const [VX, VY, VW] = VIEWBOX.split(' ').map(Number);

/**
 * @param {object} [opts]
 * @param {string}  [opts.emote='idle']
 * @param {number}  [opts.fps=12]          frames per second pushed to the tab (1–30)
 * @param {number}  [opts.size=64]         canvas size in px
 * @param {string}  [opts.color='auto']    stroke color; 'auto' follows light/dark mode
 * @param {string}  [opts.background]      optional fill behind Aster, e.g. '#fff'
 * @param {number}  [opts.radius=0.22]     corner radius of the background, 0–0.5 of size
 * @param {number}  [opts.padding=0.02]    inset around Aster, 0–0.3 of size
 * @param {boolean} [opts.rounded=true]
 * @param {number}  [opts.speed=1]
 * @param {boolean} [opts.pauseWhenHidden=false] stop drawing while the tab is hidden.
 *   Off by default so the tab keeps showing agent state while the user is
 *   elsewhere; turn it on to save a little battery (background timers already
 *   run at most about once a second).
 */
export function animateFavicon(opts = {}) {
  if (typeof document === 'undefined') {
    // server-side: hand back a no-op controller
    const noop = () => {};
    return { play: noop, stop: noop, start: noop, set: noop, get running() { return false; } };
  }

  const o = {
    emote: 'idle', fps: 12, size: 64, color: 'auto', background: null,
    radius: 0.22, padding: 0.02, rounded: true, speed: 1, pauseWhenHidden: false,
    ...opts,
  };

  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const dark = matchMedia('(prefers-color-scheme: dark)');
  const engine = createAster({ emote: o.emote, rounded: o.rounded, speed: o.speed, still: reduce.matches });

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');

  // take over (or create) the icon link, remember what was there
  const head = document.head;
  const existing = [...head.querySelectorAll('link[rel~="icon"]')];
  const saved = existing.map(l => ({ el: l, href: l.getAttribute('href'), type: l.getAttribute('type') }));
  let link = existing[0];
  const created = !link;
  if (created) {
    link = document.createElement('link');
    link.rel = 'icon';
    head.appendChild(link);
  }
  // other icon links would compete with ours; park them while we run
  existing.slice(1).forEach(l => l.setAttribute('href', 'data:,'));
  link.type = 'image/png';

  let timer = 0;
  let last = 0;
  let lastURL = '';

  function strokeColor() {
    if (o.color !== 'auto') return o.color;
    // on a background, contrast with it; else follow the browser's chrome
    if (o.background) return luminance(o.background) > 0.5 ? '#111111' : '#f2f0ea';
    return dark.matches ? '#f2f0ea' : '#111111';
  }

  function draw() {
    const s = Math.max(16, Math.round(o.size));
    if (canvas.width !== s) { canvas.width = canvas.height = s; }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, s, s);

    if (o.background) {
      ctx.fillStyle = o.background;
      roundRect(ctx, 0, 0, s, s, Math.min(0.5, Math.max(0, o.radius)) * s);
      ctx.fill();
    }

    const pad = Math.min(0.3, Math.max(0, o.padding)) * s;
    const k = (s - pad * 2) / VW;
    ctx.setTransform(k, 0, 0, k, pad - VX * k, pad - VY * k);
    ctx.strokeStyle = strokeColor();
    ctx.lineCap = engine.linecap;
    ctx.lineJoin = 'round';
    for (const { d, width } of engine.paths()) {
      if (width <= 0.01) continue;
      ctx.lineWidth = width;
      ctx.stroke(new Path2D(d));
    }

    const url = canvas.toDataURL('image/png');
    if (url !== lastURL) {         // skip identical frames (e.g. at rest)
      link.href = url;
      lastURL = url;
    }
  }

  function tick() {
    const now = performance.now();
    const dt = last ? (now - last) / 1000 : 0;
    last = now;
    if (o.pauseWhenHidden && document.hidden) return;
    engine.update(dt);
    draw();
  }

  function start() {
    if (timer) return;
    if (created && !link.isConnected) head.appendChild(link);
    else if (!created) { link.type = 'image/png'; existing.slice(1).forEach(l => l.setAttribute('href', 'data:,')); }
    reduce.addEventListener?.('change', onReduce);
    last = 0;
    const fps = Math.min(30, Math.max(1, o.fps));
    timer = setInterval(tick, 1000 / fps);
    tick();
  }

  function onReduce(e) { engine.still = e.matches; }

  start();

  return {
    /** Switch emote. No-op if it is already playing; { restart: true } replays it. */
    play(name, opts) { engine.play(name, opts); if (!timer) start(); },
    /** Update options on the fly: emote, fps, size, color, background, radius, padding, rounded, speed. */
    set(next = {}) {
      Object.assign(o, next);
      if ('emote' in next) engine.play(next.emote);
      if ('rounded' in next) engine.rounded = next.rounded;
      if ('speed' in next) engine.speed = next.speed;
      if ('fps' in next && timer) { clearInterval(timer); timer = 0; start(); }
      lastURL = '';
    },
    /** Resume after stop(). */
    start,
    /** Stop animating and restore the page's original favicon. */
    stop() {
      clearInterval(timer);
      timer = 0;
      reduce.removeEventListener?.('change', onReduce);
      if (created) link.remove();
      for (const s of saved) {
        if (s.href == null) s.el.removeAttribute('href'); else s.el.setAttribute('href', s.href);
        if (s.type == null) s.el.removeAttribute('type'); else s.el.setAttribute('type', s.type);
      }
      lastURL = '';
    },
    get emote() { return engine.emote; },
    get running() { return !!timer; },
  };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function luminance(color) {
  // resolve any CSS color through a 1×1 canvas
  const c = document.createElement('canvas').getContext('2d');
  c.fillStyle = color;
  c.fillRect(0, 0, 1, 1);
  const [r, g, b] = c.getImageData(0, 0, 1, 1).data;
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}
