# Aster

A three-stroke agent mascot with smooth, spring-driven emotes.
Zero dependencies. Works in any framework or none.

## Install

```bash
npm install aster-mascot
```

Or straight from a CDN, no build step:

```html
<script type="module" src="https://cdn.jsdelivr.net/npm/aster-mascot@0.3"></script>
```

Pin the version (`@0.3`) as above. While Aster is 0.x, a minor release can
change behaviour, and an unpinned URL follows whatever is latest.

### Size

Gzipped, unminified source. A minifier in your build makes it smaller still.

| Import                   | Gzipped |
|--------------------------|---------|
| `aster-mascot/core`      | 6.3 KB  |
| `aster-mascot` (element) | 9.0 KB  |
| `aster-mascot/favicon`   | 8.6 KB  |
| everything               | 11.2 KB |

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
| `label`   | `Aster`        | accessible name; the emote is appended ("Aster, thinking") |
| `announce`| off            | announce emote changes to screen readers         |

### Emotes

`idle` `happy` `wave` `thinking` `working` `listening` `speaking`
`yes` `no` `surprised` `sad` `sleep` `success` `error` `celebrate`

Switching emotes never cuts: every stroke springs from wherever it is to
the new pose.

### Methods and events

- `el.play(name)` switches emote. Calling it with the emote that is already
  playing does nothing, so it is safe to call on every agent event or token.
- `el.play(name, { restart: true })` replays the current emote from the start.
- `el.emote`, `el.speed`, `el.rounded`, `el.paused` read or set.
- The `aster-emote` event fires when the emote changes or restarts, with `detail.emote`.

## Agents

Map your agent's states to emotes with `emoteFor()`, and call it as often as
you like: repeated calls with the same emote are ignored.

```js
import { emoteFor } from 'aster-mascot';

const aster = document.querySelector('aster-mascot');

agent.on('state', state => aster.play(emoteFor(state)));
```

The default map, `AGENT_STATES`:

| Agent state   | Emote       | When                                         |
|---------------|-------------|----------------------------------------------|
| `idle`        | `idle`      | nothing happening                            |
| `greeting`    | `wave`      | session start, first message                 |
| `listening`   | `listening` | user is typing or speaking                   |
| `thinking`    | `thinking`  | model is reasoning, before output            |
| `tool`        | `working`   | running a tool call                          |
| `working`     | `working`   | long task in progress                        |
| `streaming`   | `speaking`  | writing a reply                              |
| `waiting`     | `listening` | blocked on the user: approval, question      |
| `approved`    | `yes`       |                                              |
| `denied`      | `no`        |                                              |
| `interrupted` | `surprised` |                                              |
| `done`        | `success`   | task finished                                |
| `error`       | `error`     | task failed                                  |
| `cancelled`   | `sad`       |                                              |
| `offline`     | `sleep`     | disconnected, rate-limited, timed out        |

Emote names pass through unchanged and unknown states fall back to `idle`.
Pass your own map to change it:

```js
emoteFor(state, { ...AGENT_STATES, waiting: 'wave' });
```

## Accessibility

Aster is a status signal, so don't rely on motion alone.

- The SVG has `role="img"` and an accessible name that includes the emote,
  e.g. "Aster, thinking". Change the first part with `label`.
- Add `announce` to also speak changes through a polite live region:

  ```html
  <aster-mascot announce label="Assistant"></aster-mascot>
  ```

  Changes are debounced (600 ms), so a burst of states is read once, with the
  last one. Use it on one mascot per page, the one that shows agent state.
- `prefers-reduced-motion` stops looping motion; transitions stay gentle.

### Behaviour

- Honours `prefers-reduced-motion`: looping motion stops, transitions stay.
- Pauses itself while off-screen.
- All instances share one `requestAnimationFrame` loop.
- Safe to import during server-side rendering.

## Frameworks

It's a standard custom element, so it works as-is.

```jsx
// React 19+
import { emoteFor } from 'aster-mascot';
<aster-mascot emote={emoteFor(agentState)} size="40" announce />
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
fav.play('success');           // no-op if already playing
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

`pauseWhenHidden` is off by default because the point of the favicon is to
show agent state while the user is in another tab. That keeps a timer running
there, which costs a little battery. Turn it on if the favicon only needs to
animate while the page is visible.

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
