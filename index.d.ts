export type EmoteName =
  | 'idle' | 'happy' | 'wave' | 'thinking' | 'working' | 'listening' | 'speaking'
  | 'yes' | 'no' | 'surprised' | 'sad' | 'sleep' | 'success' | 'error' | 'celebrate';

export interface AsterOptions {
  /** Starting emote. Default "idle". */
  emote?: EmoteName;
  /** Time multiplier. Default 1. */
  speed?: number;
  /** Round stroke ends. Default true. */
  rounded?: boolean;
  /** Reduced motion: no looping motion, transitions only. Default false. */
  still?: boolean;
}

export interface AsterStroke {
  /** SVG path data in VIEWBOX coordinates. */
  d: string;
  /** Stroke width in VIEWBOX units. */
  width: number;
}

export interface PlayOptions {
  /** Replay the emote from the start even if it is already playing. Default false. */
  restart?: boolean;
}

export interface Aster {
  /** Switch emote. No-op if already playing unless `restart`. Returns true if it changed or restarted. */
  play(name: EmoteName, opts?: PlayOptions): boolean;
  readonly emote: EmoteName;
  speed: number;
  rounded: boolean;
  still: boolean;
  /** Advance the simulation by dt seconds. */
  update(dt: number): void;
  /** Current geometry of the three strokes. */
  paths(): [AsterStroke, AsterStroke, AsterStroke];
  /** "round" or "butt". */
  readonly linecap: 'round' | 'butt';
}

export declare function createAster(opts?: AsterOptions): Aster;
export declare const EMOTES: Record<EmoteName, unknown>;
export declare const EMOTE_NAMES: EmoteName[];
/** Short human wording for each emote, used in accessible names and announcements. */
export declare const EMOTE_LABELS: Record<EmoteName, string>;

export type AgentState =
  | 'idle' | 'greeting' | 'listening' | 'thinking' | 'tool' | 'working' | 'streaming'
  | 'waiting' | 'approved' | 'denied' | 'interrupted' | 'done' | 'error' | 'cancelled' | 'offline';
/** Suggested emote for each common agent state. */
export declare const AGENT_STATES: Record<AgentState, EmoteName>;
/** Map an agent state (or emote name) to an emote; unknown states give `fallback` ("idle"). */
export declare function emoteFor(
  state: string,
  map?: Record<string, EmoteName>,
  fallback?: EmoteName,
): EmoteName;
/** Square viewBox string to render paths() into. */
export declare const VIEWBOX: string;
/** Base stroke width in VIEWBOX units. */
export declare const STROKE: number;

export interface FaviconOptions {
  /** Starting emote. Default "idle". */
  emote?: EmoteName;
  /** Frames per second pushed to the tab, 1–30. Default 12. */
  fps?: number;
  /** Canvas size in px. Default 64. */
  size?: number;
  /** Stroke color. "auto" (default) follows light/dark mode, or contrasts with `background`. */
  color?: string;
  /** Optional fill behind Aster, e.g. "#fff". Default none (transparent). */
  background?: string | null;
  /** Background corner radius as a fraction of size, 0–0.5. Default 0.22. */
  radius?: number;
  /** Inset around Aster as a fraction of size, 0–0.3. Default 0.02. */
  padding?: number;
  /** Round stroke ends. Default true. */
  rounded?: boolean;
  /** Time multiplier. Default 1. */
  speed?: number;
  /**
   * Stop drawing while the tab is hidden. Default false, so the tab keeps
   * showing agent state in the background (at about one frame a second).
   */
  pauseWhenHidden?: boolean;
}

export interface FaviconController {
  /** Switch emote. No-op if already playing unless `restart`. */
  play(name: EmoteName, opts?: PlayOptions): void;
  /** Change options on the fly. */
  set(opts: FaviconOptions): void;
  /** Resume after stop(). */
  start(): void;
  /** Stop and restore the page's original favicon. */
  stop(): void;
  readonly emote: EmoteName;
  readonly running: boolean;
}

/** Animate Aster in the page's favicon. */
export declare function animateFavicon(opts?: FaviconOptions): FaviconController;

export declare class AsterMascot extends HTMLElement {
  /** Switch emote. No-op if already playing unless `restart`. */
  play(name: EmoteName, opts?: PlayOptions): void;
  emote: EmoteName;
  speed: number;
  rounded: boolean;
  paused: boolean;
}
export declare function define(tag?: string): void;

declare global {
  interface HTMLElementTagNameMap {
    'aster-mascot': AsterMascot;
  }
  interface HTMLElementEventMap {
    'aster-emote': CustomEvent<{ emote: EmoteName }>;
  }
}
