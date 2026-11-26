/**
 * aster-core — the Aster mascot engine. Zero dependencies, no DOM.
 *
 * Each of Aster's three strokes is described by a handful of parameters
 * (offset, angle, half-length, S-amount, bend, wave, width). Emotes only
 * set *targets* for those parameters; damped springs chase the targets,
 * and path geometry is rebuilt from the parameters every frame.
 * Springing parameters (not points) keeps rotations true — lines never
 * shrink or cut corners mid-transition.
 *
 * Usage:
 *   const aster = createAster({ emote: 'idle' });
 *   // each frame:
 *   aster.update(dtSeconds);
 *   for (const { d, width } of aster.paths()) { ... }
 */

/** Center of the source artwork (717 × 697). */
export const CX = 358.289;
export const CY = 348.098;
/** Source stroke width. */
export const STROKE = 85.2;
/** Square viewBox centered on Aster, with room for round caps and motion. */
export const VIEWBOX = `${(CX - 420).toFixed(3)} ${(CY - 420).toFixed(3)} 840 840`;

const DEG = 180 / Math.PI;
const TAU = Math.PI * 2;

// ---- Base S-curve from the source path, as a 5-segment cubic chain ----
const sAbs = [
  [686.289, 183.098],
  null, null, [588.666, 281.812],                                   // L
  [546.718, 324.229], [489.543, 348.098], [429.888, 348.098],       // C
  null, null, [286.690, 348.098],                                   // H
  [227.035, 348.098], [169.860, 371.967], [127.912, 414.383],       // C
  null, null, [30.2891, 513.098],                                   // L
];
for (let i = 1; i < sAbs.length; i += 3) {
  if (sAbs[i] === null) {
    const a = sAbs[i - 1], b = sAbs[i + 2];
    sAbs[i] = [a[0] + (b[0] - a[0]) / 3, a[1] + (b[1] - a[1]) / 3];
    sAbs[i + 1] = [a[0] + (b[0] - a[0]) * 2 / 3, a[1] + (b[1] - a[1]) * 2 / 3];
  }
}
const sRel = sAbs.map(([x, y]) => [x - CX, y - CY]);
const S_END = sRel[sRel.length - 1];
const S_ANGLE = Math.atan2(S_END[1], S_END[0]);
const S_LEN = Math.hypot(S_END[0], S_END[1]);
/** Normalised shape: chord on x in [-1, 1], S-ness on y. */
const UNIT = sRel.map(([x, y]) => {
  const c = Math.cos(-S_ANGLE), s = Math.sin(-S_ANGLE);
  return [(x * c - y * s) / S_LEN, (x * s + y * c) / S_LEN];
});

const D_LEN = Math.hypot(165, 329);
const BASE = [
  { a: Math.atan2(329, 165) * DEG, l: D_LEN, s: 0 },   // "\" diagonal
  { a: Math.atan2(329, -165) * DEG, l: D_LEN, s: 0 },  // "/" diagonal
  { a: S_ANGLE * DEG, l: S_LEN, s: 1 },                // S-curve (arms)
];

// h  = hand: flexes only the tip at the u = -1 end (upper-right hand), rest stays still
// h2 = same for the u = +1 end (lower-left hand)
const STROKE_KEYS = ['x', 'y', 'a', 'l', 's', 'b', 'w', 'k', 'h', 'h2'];
const GLOBAL_KEYS = ['x', 'y', 'r', 'sx', 'sy'];
const ANGLE_KEYS = new Set(['a', 'r']);

function rest() {
  return {
    st: BASE.map(b => ({ x: 0, y: 0, a: b.a, l: b.l, s: b.s, b: 0, w: 0, k: 1, h: 0, h2: 0 })),
    g: { x: 0, y: 0, r: 0, sx: 1, sy: 1 },
  };
}

function lerpPose(a, b, m) {
  const out = rest();
  for (let i = 0; i < 3; i++)
    for (const k of STROKE_KEYS) out.st[i][k] = a.st[i][k] + (b.st[i][k] - a.st[i][k]) * m;
  for (const k of GLOBAL_KEYS) out.g[k] = a.g[k] + (b.g[k] - a.g[k]) * m;
  return out;
}

const easeInOut = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const clamp01 = t => Math.min(1, Math.max(0, t));

/**
 * Emotes. `pose(t, { rounded })` returns target parameters for local time t
 * (seconds since the emote began). `k` = spring stiffness, `z` = damping ratio.
 */
export const EMOTES = {
  idle: {
    k: 120, z: 0.85,
    pose(t) {
      const p = rest();
      const br = Math.sin(t * 1.5);
      p.g.sx = p.g.sy = 1 + 0.014 * br;
      p.g.y = -5 * br;
      p.st[2].a += 3.5 * Math.sin(t * 0.8);
      p.st[2].s = 1 + 0.08 * Math.sin(t * 0.8 + 1.2);
      p.st[0].a += 1.4 * Math.sin(t * 0.7 + 0.6);
      p.st[1].a -= 1.4 * Math.sin(t * 0.7 + 0.6);
      return p;
    },
  },

  happy: {
    k: 180, z: 0.7,
    pose(t) {
      const p = rest();
      const th = t * Math.PI * 1.9;
      p.g.y = -38 * Math.abs(Math.sin(th));
      const sq = 0.055 * Math.cos(2 * th);       // squash on landing, stretch at apex
      p.g.sy = 1 - sq;
      p.g.sx = 1 + sq;
      p.st[0].b = 0.10; p.st[1].b = -0.10;
      // arms swing through on every hop: raised hand comes down, other goes up
      p.st[2].s = 1.35 * Math.cos(th);
      p.st[2].a += 4 * Math.sin(th);
      return p;
    },
  },

  wave: {
    k: 150, z: 0.65,
    pose(t) {
      const p = rest();
      const f = Math.sin(t * 8);
      // arm held up; only the hand waves side to side, with a little lag-swing in the forearm
      p.st[2].s = 1.45;
      p.st[2].l *= 1.04;
      p.st[2].h = 0.30 * f;
      p.st[2].a += 2.5 * Math.sin(t * 8 - 1.2);
      // happy body: slight lean and a soft bob on each swing
      p.g.r = -5 + 2 * Math.sin(t * 4);
      p.g.y = -8 * Math.abs(f);
      p.st[0].b = 0.05; p.st[1].b = -0.05;
      return p;
    },
  },

  thinking: {
    k: 90, z: 0.9,
    pose(t) {
      // alternates: chin tap (3.4s) → one slow swirl turn (3.6s) → chin tap …
      const CYC = 7, TAP = 3.4;
      const c = t % CYC;

      // chin tap: head tilts, one hand curls up and taps
      const tp = rest();
      const tap = Math.pow(Math.max(0, Math.sin(c * TAU * 1.5)), 2);
      tp.st[2].a = 140;
      tp.st[2].s = 1.55;
      tp.st[2].l *= 0.86;
      tp.st[2].h = 0.22 * tap;             // only the hand's tip taps
      tp.st[0].a += 3; tp.st[1].a += 3;
      tp.g.r = -6;
      tp.g.sx = tp.g.sy = 0.95;

      // swirl: pinwheel of S-curves
      const sw = rest();
      sw.g.sx = sw.g.sy = 0.9;
      sw.st.forEach((s, i) => {
        s.s = 0.55 + 0.15 * Math.sin(t * 1.4 + i * 2.1);
        s.l *= 0.96;
      });
      sw.st[2].s = 0.7 + 0.15 * Math.sin(t * 1.4 + 4.2);

      let m = 0, turn = 0;
      if (c >= TAP) {
        const u = (c - TAP) / (CYC - TAP);
        m = Math.sin(Math.PI * u);           // ease into the swirl shape and back out
        turn = 360 * easeInOut(u);            // exactly one full turn per swirl
      }
      const p = lerpPose(tp, sw, m);
      p.g.r = -6 * (1 - m) + turn;
      return p;
    },
  },

  working: {
    k: 140, z: 0.8,
    pose(t) {
      const p = rest();
      p.g.r = t * 150;
      p.st.forEach((s, i) => {
        const ph = t * 4.2 - i * TAU / 3;
        s.l *= 0.62 + 0.3 * (0.5 + 0.5 * Math.sin(ph));
        s.a += 14 * Math.sin(ph);
        s.s *= 0.3;
        s.k = 0.9;
      });
      p.g.sx = p.g.sy = 0.88;
      return p;
    },
  },

  listening: {
    k: 130, z: 0.75,
    pose(t) {
      const p = rest();
      const xs = [-230, 230, 0];
      p.st.forEach((s, i) => {
        const e = 0.5 + 0.25 * Math.sin(t * 5.1 + i * 1.7) + 0.25 * Math.sin(t * 8.3 + i * 0.9);
        s.a = 90; s.x = xs[i]; s.s = 0;
        s.l = 70 + 170 * e * (i === 2 ? 1.15 : 0.85);
      });
      return p;
    },
  },

  speaking: {
    k: 170, z: 0.75,
    pose(t) {
      const p = rest();
      const syll = Math.abs(Math.sin(t * 6.4) * Math.sin(t * 2.3 + 0.4));
      // the two spines do the talking: the X opens and closes like a jaw
      const jaw = -5 + 15 * syll;
      p.st[0].a += jaw; p.st[1].a -= jaw;
      p.st[0].l *= 1 + 0.05 * syll; p.st[1].l *= 1 + 0.05 * syll;
      p.st[0].b = 0.06 * syll; p.st[1].b = -0.06 * syll;
      // arms present: slow, calm hand gestures — one hand opens out, the other offers up
      p.st[2].s = 1 - 0.12 * syll;
      p.st[2].a += 2 * Math.sin(t * 1.3);
      p.st[2].h = -0.07 - 0.06 * Math.sin(t * 2.1);
      p.st[2].h2 = 0.07 + 0.06 * Math.sin(t * 2.1 + 1.3);
      p.g.sy = 1 + 0.03 * syll;
      p.g.sx = 1 - 0.01 * syll;
      return p;
    },
  },

  yes: {
    k: 220, z: 0.6,
    pose(t) {
      const p = rest();
      const cyc = t % 1.6;
      const n = cyc < 0.9 ? Math.max(0, Math.sin(cyc / 0.9 * TAU * 2)) : 0;
      p.g.y = 26 * n;
      p.g.sy = 1 - 0.07 * n;
      p.g.sx = 1 + 0.03 * n;
      return p;
    },
  },

  no: {
    k: 120, z: 0.75,
    pose(t) {
      const p = rest();
      // slow, deliberate head shake: ~2.5 swings, then a pause
      const cyc = t % 3.2;
      const env = cyc < 2.2 ? Math.sin(cyc / 2.2 * Math.PI) : 0;
      const sh = Math.sin(cyc / 2.2 * TAU * 2.5) * env;
      p.g.r = 8 * sh;
      p.g.x = 22 * sh;
      return p;
    },
  },

  surprised: {
    k: 320, z: 0.45,
    pose(t) {
      const p = rest();
      p.st[0].a = 60; p.st[1].a = 120; p.st[2].a = 180;
      p.st.forEach(s => { s.s = 0; s.l *= 1.06; });
      p.g.sx = p.g.sy = 1.08 + 0.01 * Math.sin(t * 2);
      p.g.y = -18;
      return p;
    },
  },

  sad: {
    k: 60, z: 0.95,
    pose(t) {
      const p = rest();
      p.st[0].a = 74; p.st[1].a = 106;
      p.st[0].b = -0.12; p.st[1].b = 0.12;
      p.st[0].l *= 0.92; p.st[1].l *= 0.92;
      // arms relax into a dome — middle high, both hands hanging down
      p.st[2].a = 180; p.st[2].s = 0; p.st[2].l *= 0.9;
      p.st[2].b = 0.24 + 0.015 * Math.sin(t * 0.9);
      p.st[2].y = 20;
      p.g.y = 46 + 4 * Math.sin(t * 0.9);
      p.g.sy = 0.93 + 0.01 * Math.sin(t * 0.9);
      p.g.r = 2;
      return p;
    },
  },

  sleep: {
    k: 45, z: 1.0,
    pose(t) {
      const p = rest();
      const br = Math.sin(t * 0.9);
      const rows = [{ y: -150, l: 110, x: 40 }, { y: 150, l: 220, x: -40 }, { y: 0, l: 165, x: 0 }];
      p.st.forEach((s, i) => {
        const r = rows[i];
        s.a = 0; s.x = r.x; s.y = r.y + 6 * br;
        s.l = r.l * (1 + 0.03 * br); s.b = 0.14; s.s = 0;
      });
      p.g.y = 30;
      p.g.r = -4;
      return p;
    },
  },

  success: {
    k: 200, z: 0.6,
    pose(t, o) {
      const p = rest();
      const ox = -20, oy = 20;
      if (o.rounded) {
        // round caps: legs meet exactly at the joint, caps form the corner
        Object.assign(p.st[0], { a: 45, x: -115 + ox, y: 65 + oy, l: 92, s: 0 });
        Object.assign(p.st[1], { a: 135, x: 85 + ox, y: -5 + oy, l: 191, s: 0 });
      } else {
        // flat caps: legs overlap past the joint so the corner has no notch
        Object.assign(p.st[0], { a: 45, x: -108 + ox, y: 72 + oy, l: 116, s: 0 });
        Object.assign(p.st[1], { a: 135, x: 85 + ox, y: -5 + oy, l: 205, s: 0 });
      }
      Object.assign(p.st[2], { a: 135, x: -50 + ox, y: 130 + oy, l: 0, s: 0 });
      const pop = Math.sin(Math.PI * clamp01(t / 0.5));
      p.g.sx = p.g.sy = 1 + 0.08 * pop;
      return p;
    },
  },

  error: {
    k: 240, z: 0.55,
    pose(t) {
      const p = rest();
      // square cross: diagonals at 45° / 135°
      p.st[0].a = 45; p.st[1].a = 135;
      p.st[0].l = 290; p.st[1].l = 290;
      Object.assign(p.st[2], { l: 0, s: 0, a: 180 });
      const env = Math.exp(-t * 3.2);
      p.g.x = 34 * Math.sin(t * 24) * env;
      p.g.r = 4 * Math.sin(t * 24) * env;
      return p;
    },
  },

  celebrate: {
    k: 160, z: 0.7,
    pose(t) {
      const p = rest();
      const u = clamp01(t / 1.15);
      p.g.r = 360 * easeInOut(u);
      const pop = Math.sin(Math.PI * u);
      p.g.sx = p.g.sy = 1 + 0.16 * pop;
      p.g.y = -50 * pop;
      p.st.forEach(s => { s.s *= 1 - pop; });
      if (u >= 1) {
        const th = (t - 1.15) * Math.PI * 1.9;
        p.g.y = -24 * Math.abs(Math.sin(th));
        p.st[2].s = 1.3;
      }
      return p;
    },
  },
};

/** Names of all built-in emotes. */
export const EMOTE_NAMES = Object.keys(EMOTES);

/** Short human wording for each emote, used for screen-reader announcements. */
export const EMOTE_LABELS = {
  idle: 'idle', happy: 'happy', wave: 'waving', thinking: 'thinking',
  working: 'working', listening: 'listening', speaking: 'speaking',
  yes: 'agreeing', no: 'disagreeing', surprised: 'surprised', sad: 'sad',
  sleep: 'asleep', success: 'done', error: 'error', celebrate: 'celebrating',
};

/**
 * Suggested emote for each common agent state. Use with emoteFor(), or copy
 * and edit to suit your agent.
 */
export const AGENT_STATES = {
  idle: 'idle',           // nothing happening
  greeting: 'wave',       // session start, first message
  listening: 'listening', // user is typing / speaking
  thinking: 'thinking',   // model is reasoning, before output
  tool: 'working',        // running a tool call
  working: 'working',     // long task in progress
  streaming: 'speaking',  // writing a reply
  waiting: 'listening',   // blocked on the user: approval, question, input
  approved: 'yes',
  denied: 'no',
  interrupted: 'surprised',
  done: 'success',        // task finished
  error: 'error',         // task failed
  cancelled: 'sad',
  offline: 'sleep',       // disconnected, rate-limited, idle timeout
};

/**
 * Map an agent state (or an emote name) to an emote.
 * Unknown states fall back to `fallback` (default "idle").
 * @param {string} state
 * @param {Record<string,string>} [map=AGENT_STATES]
 * @param {string} [fallback='idle']
 */
export function emoteFor(state, map = AGENT_STATES, fallback = 'idle') {
  if (map[state] && EMOTES[map[state]]) return map[state];
  if (EMOTES[state]) return state;
  return fallback;
}

function springState(p) {
  return {
    st: p.st.map(o => Object.fromEntries(STROKE_KEYS.map(k => [k, { v: o[k], dv: 0 }]))),
    g: Object.fromEntries(GLOBAL_KEYS.map(k => [k, { v: p.g[k], dv: 0 }])),
  };
}

function stepSpring(sp, target, h, k, c, isAngle) {
  if (isAngle) {
    // keep angles within ±180° of their target so a spin never unwinds
    let d = sp.v - target;
    d = ((d + 180) % 360 + 360) % 360 - 180;
    sp.v = target + d;
  }
  sp.dv += (k * (target - sp.v) - c * sp.dv) * h;   // semi-implicit Euler
  sp.v += sp.dv * h;
}

/**
 * Create an Aster instance.
 * @param {object} [opts]
 * @param {string} [opts.emote='idle']  starting emote
 * @param {number} [opts.speed=1]       time multiplier
 * @param {boolean} [opts.rounded=true] round stroke ends (false = flat, like the source art)
 * @param {boolean} [opts.still=false]  reduced motion: no looping motion, transitions only
 */
export function createAster(opts = {}) {
  let emote = EMOTES[opts.emote] ? opts.emote : 'idle';
  let speed = opts.speed ?? 1;
  let rounded = opts.rounded ?? true;
  let still = !!opts.still;
  let local = 0;      // seconds since current emote began (scaled)
  let clock = 0;      // global scaled clock, drives the travelling wave
  const sp = springState(rest());

  function update(dt) {
    dt = Math.min(0.05, Math.max(0, dt)) * speed;   // clamp after tab switches
    if (dt === 0) return;
    local += dt;
    clock += dt;
    const em = EMOTES[emote];
    const target = em.pose(still ? 0 : local, { rounded });
    const k = em.k, c = 2 * em.z * Math.sqrt(k);
    // equal sub-steps per frame: stable and free of temporal aliasing
    const n = Math.max(1, Math.ceil(dt / (1 / 240)));
    const h = dt / n;
    for (let it = 0; it < n; it++) {
      for (let i = 0; i < 3; i++)
        for (const key of STROKE_KEYS)
          stepSpring(sp.st[i][key], target.st[i][key], h, k, c, ANGLE_KEYS.has(key));
      for (const key of GLOBAL_KEYS)
        stepSpring(sp.g[key], target.g[key], h, k, c, ANGLE_KEYS.has(key));
    }
  }

  function strokePath(i) {
    const s = sp.st[i], g = sp.g;
    const a = s.a.v / DEG, l = Math.max(0, s.l.v);
    const sa = s.s.v, b = s.b.v, w = s.w.v, h = s.h.v, h2 = s.h2.v;
    const ca = Math.cos(a), sn = Math.sin(a);
    const gr = g.r.v / DEG, gc = Math.cos(gr), gs = Math.sin(gr);
    const T = still ? 0 : clock;
    let d = '';
    for (let j = 0; j < UNIT.length; j++) {
      const u = UNIT[j][0];
      const tip = Math.max(0, (-u - 0.35) / 0.65);   // 1 at the u = -1 end, 0 from u = -0.35 on
      const tip2 = Math.max(0, (u - 0.35) / 0.65);   // mirror for the u = +1 end
      const ly = (UNIT[j][1] * sa + b * (1 - u * u) + w * Math.sin(u * Math.PI * 1.25 - T * 7)
        + h * tip * tip + h2 * tip2 * tip2) * l;
      const lx = u * l;
      let px = (lx * ca - ly * sn + s.x.v) * g.sx.v;
      let py = (lx * sn + ly * ca + s.y.v) * g.sy.v;
      const qx = px * gc - py * gs + CX + g.x.v;
      const qy = px * gs + py * gc + CY + g.y.v;
      d += (j === 0 ? 'M' : j % 3 === 1 ? 'C' : ' ') + qx.toFixed(2) + ' ' + qy.toFixed(2);
    }
    let width = STROKE * s.k.v;
    // round caps leave a dot on a zero-length line: shrink the width away with it
    if (rounded) width *= Math.min(1, l / (STROKE * 0.75));
    return { d, width: +width.toFixed(2) };
  }

  return {
    /**
     * Switch emote. Calling it with the emote already playing does nothing,
     * so it is safe to call on every agent event; pass { restart: true } to
     * replay it from the start. Returns true if the emote changed or restarted.
     */
    play(name, { restart = false } = {}) {
      if (!EMOTES[name]) throw new Error(`aster: unknown emote "${name}"`);
      if (name === emote && !restart) return false;
      emote = name;
      local = 0;
      return true;
    },
    get emote() { return emote; },
    get speed() { return speed; },
    set speed(v) { speed = Math.max(0, +v || 0); },
    get rounded() { return rounded; },
    set rounded(v) { rounded = !!v; },
    get still() { return still; },
    set still(v) { still = !!v; },
    /** Advance the simulation by dt seconds. */
    update,
    /** Current geometry: three `{ d, width }` entries, in VIEWBOX coordinates. */
    paths() { return [0, 1, 2].map(strokePath); },
    /** Stroke-linecap for the current style. */
    get linecap() { return rounded ? 'round' : 'butt'; },
  };
}
