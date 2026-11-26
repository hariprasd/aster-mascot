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

export interface Aster {
  play(name: EmoteName): void;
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
/** Square viewBox string to render paths() into. */
export declare const VIEWBOX: string;
/** Base stroke width in VIEWBOX units. */
export declare const STROKE: number;

export declare class AsterMascot extends HTMLElement {
  play(name: EmoteName): void;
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
