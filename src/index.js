/**
 * aster-mascot — entry point.
 * Importing this module registers <aster-mascot> in the browser.
 * For the engine alone (canvas, React Native, SSR), import 'aster-mascot/core'.
 */
export { createAster, EMOTES, EMOTE_NAMES, VIEWBOX, STROKE } from './core.js';
export { AsterMascot, define } from './element.js';
export { animateFavicon } from './favicon.js';
import { define } from './element.js';

define();
