# Aster

A three-stroke agent mascot with smooth, spring-driven emotes.
Zero dependencies. Works in any framework or none.

## Install

```bash
npm install aster-mascot
```

Or straight from a CDN, no build step:

```html
<script type="module" src="https://cdn.jsdelivr.net/npm/aster-mascot"></script>
```

## Use

```html
<aster-mascot emote="thinking" size="64"></aster-mascot>
<aster-mascot emote="happy" size="48" rounded="false" color="#e4572e"></aster-mascot>
```

```js
import 'aster-mascot';

const aster = document.querySelector('aster-mascot');
aster.play('success');
aster.addEventListener('aster-emote', e => console.log(e.detail.emote));
```

### Attributes

| Attribute | Default        | Notes                                           |
|-----------|----------------|-------------------------------------------------|
| `emote`   | `idle`         | see list below                                  |
| `size`    | `64px`         | number (px) or any CSS length; or `--aster-size` |
| `color`   | `currentColor` | any CSS color; or `--aster-color`               |
| `speed`   | `1`            | time multiplier                                 |
| `rounded` | on             | `rounded="false"` for flat ends                 |
| `paused`  | off            | freeze                                          |
| `label`   | `Aster`        | accessible name                                 |

### Emotes

`idle` `happy` `wave` `thinking` `working` `listening` `speaking`
`yes` `no` `surprised` `sad` `sleep` `success` `error` `celebrate`

Switching emotes never cuts: every stroke springs from wherever it is to
the new pose.

### Behaviour

- Honours `prefers-reduced-motion`: looping motion stops, transitions stay.
- Pauses itself while off-screen.
- All instances share one `requestAnimationFrame` loop.
- Safe to import during server-side rendering.

## Frameworks

It's a standard custom element, so it works as-is.

```jsx
// React 19+
import 'aster-mascot';
<aster-mascot emote={busy ? 'working' : 'idle'} size="40" />
```

```vue
<!-- Vue: tell the compiler it's a custom element (isCustomElement: tag => tag === 'aster-mascot') -->
<aster-mascot :emote="state" size="40" />
```

## Animated favicon

Put Aster in the browser tab, to show an agent's state while the user is elsewhere.

```js
import { animateFavicon } from 'aster-mascot/favicon';

const fav = animateFavicon({ emote: 'working' });
fav.play('success');
fav.set({ background: '#111', fps: 15 });
fav.stop(); // restores the page's original favicon
```

| Option            | Default | Notes                                                  |
|-------------------|---------|--------------------------------------------------------|
| `emote`           | `idle`  | starting emote                                         |
| `fps`             | `12`    | frames pushed to the tab, 1–30                         |
| `size`            | `64`    | canvas size in px                                      |
| `color`           | `auto`  | follows light/dark mode, or contrasts with `background` |
| `background`      | none    | fill behind Aster (rounded square)                     |
| `radius`          | `0.22`  | background corner radius, fraction of size            |
| `padding`         | `0.02`  | inset around Aster, fraction of size                   |
| `rounded`         | on      | round stroke ends                                      |
| `speed`           | `1`     | time multiplier                                        |
| `pauseWhenHidden` | off     | stop drawing while the tab is hidden                   |

Runs on a timer so it keeps going in background tabs (browsers slow those
timers to about once a second). Skips identical frames and honours
`prefers-reduced-motion`.

## Engine only

Render Aster anywhere — canvas, React Native (`react-native-svg`), WebGL —
with the DOM-free core:

```js
import { createAster, VIEWBOX } from 'aster-mascot/core';

const aster = createAster({ emote: 'idle' }); // rounded by default
function frame(dt) {
  aster.update(dt);                      // seconds
  for (const { d, width } of aster.paths()) {
    // draw path `d` with stroke width `width` and aster.linecap, in VIEWBOX space
  }
}
```

## License

MIT
