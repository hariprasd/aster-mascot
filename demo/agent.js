/**
 * Playground only (not published): a scripted agent that drives Aster the way
 * a real one would. Each reply is a small script of steps — think, run a tool,
 * stream text, ask for approval — and every step reports an agent state, which
 * goes through emoteFor() to the mascot, the favicon and the "under the hood"
 * panel.
 */
import { emoteFor } from '../src/index.js';

const STOP = Symbol('stop');

const STATUS = {
  idle: 'Online', greeting: 'Saying hi', listening: 'Listening…', thinking: 'Thinking…',
  tool: 'Running a tool…', working: 'Working…', streaming: 'Typing…', waiting: 'Waiting for you',
  approved: 'Approved', denied: 'Declined', interrupted: 'Interrupted', done: 'Done',
  error: 'Something went wrong', cancelled: 'Cancelled', offline: 'Away',
  happy: 'Online', celebrate: 'Online',
};
const DOT = {
  thinking: 'busy', tool: 'busy', working: 'busy', streaming: 'busy',
  waiting: 'wait', listening: 'wait', error: 'err', offline: 'off',
};

const SUGGESTIONS = [
  ['Hi', 'Hi'],
  ['What can you do?', 'What can you do?'],
  ['Check the weather in Lisbon', 'Check the weather in Lisbon'],
  ['Deploy the site', 'Deploy the site'],
  ['Fix the failing build', 'Fix the failing build'],
  ['How do you move? (try stop)', 'How do you move?'],
  ['Tell me a joke', 'Tell me a joke'],
  ['Boo!', 'Boo!'],
  ['Thanks!', 'Thanks!'],
  ['Bye', 'Bye'],
];

const ICON_SEND = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>';
const ICON_STOP = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2.5" fill="currentColor"/></svg>';
const ICON_OK = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7"/></svg>';
const ICON_FAIL = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="#e5534b" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7"/></svg>';
const ICON_SKIP = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 8h8"/></svg>';

const esc = s => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// tiny markdown: **bold**, `code`, blank line = paragraph, newline = <br>
function fmt(text) {
  return esc(text)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .split(/\n{2,}/).map(p => `<p>${p.replace(/\n/g, '<br>')}</p>`).join('');
}

// stream in words, keeping **bold** and `code` spans whole so markup never shows half-done
const tokens = text => text.match(/\*\*[^*]+\*\*|`[^`]+`|\s+|[^\s*`]+|[*`]/g) || [];

const rand = (a, b) => a + Math.random() * (b - a);
const pick = arr => arr[Math.floor(Math.random() * arr.length)];

export function mountAgent({ fav, roundedInput }) {
  const $ = id => document.getElementById(id);
  const log = $('chat-log'), form = $('chat-form'), input = $('chat-input'), send = $('chat-send');
  const sugg = $('chat-sugg'), statusEl = $('chat-status'), dot = $('chat-dot');
  const mini = $('chat-aster'), big = $('hood-aster');
  const hState = $('hood-state'), hEmote = $('hood-emote'), hAria = $('hood-aria');
  const hCalls = $('hood-calls'), hCode = $('hood-code'), hEvents = $('hood-events');
  const follow = $('fav-follow');

  let state = 'idle';
  let emote = 'idle';
  let calls = 0, changes = 0;
  let run = null;          // the reply in progress, if any
  let waiting = null;      // pending approval question
  let idleTimer = 0, typingTimer = 0, settleTimer = 0;

  // ---------- state: the one place the agent talks to Aster ----------
  function setState(next) {
    calls++;
    const e = emoteFor(next);
    mini.play(e);           // same emote again is a no-op, so this is safe per token
    big.play(e);
    if (follow.checked) fav.play(e);
    if (e !== emote) changes++;
    if (next !== state) logEvent(next, e);
    state = next;
    emote = e;

    statusEl.textContent = STATUS[next] || next;
    dot.className = 'dot ' + (DOT[next] || '');
    hState.textContent = next;
    hEmote.textContent = e;
    hCode.textContent = `aster.play(emoteFor('${next}'))`;
    hCalls.textContent = `${calls} calls · ${changes} changes`;
    hAria.textContent = `“${mini.shadowRoot.querySelector('svg').getAttribute('aria-label')}”`;

    clearTimeout(idleTimer);
    if (!run && next !== 'offline') idleTimer = setTimeout(doze, 45000);
  }

  function logEvent(s, e) {
    const li = document.createElement('li');
    const t = new Date().toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
    li.innerHTML = `<time>${t}</time><span>${esc(s)}</span><span class="em">${esc(e)}</span>`;
    hEvents.prepend(li);
    while (hEvents.children.length > 6) hEvents.lastChild.remove();
  }

  // return to idle after a final state has had its moment
  function settle(s, ms, to = 'idle') {
    clearTimeout(settleTimer);
    settleTimer = setTimeout(() => { if (!run && state === s) setState(to); }, ms);
  }

  function doze() {
    if (run || state === 'offline') return;
    setState('offline');
    note('Aster dozed off. Type to wake it.');
  }

  // ---------- chat log ----------
  const nearBottom = () => log.scrollHeight - log.scrollTop - log.clientHeight < 90;
  function add(el) {
    const stick = nearBottom();
    log.appendChild(el);
    if (stick) log.scrollTop = log.scrollHeight;
    return el;
  }
  function bubble(role, html) {
    const el = document.createElement('div');
    el.className = `msg ${role}`;
    el.innerHTML = html;
    return add(el);
  }
  const note = text => bubble('note', esc(text));
  const keepScrolled = stick => { if (stick) log.scrollTop = log.scrollHeight; };

  // ---------- step helpers handed to each script ----------
  function agent(ctl) {
    const wait = ms => new Promise((res, rej) => {
      if (ctl.stopped) return rej(STOP);
      const t = setTimeout(res, ms);
      ctl.cancel = () => { clearTimeout(t); rej(STOP); };
    });

    return {
      wait,
      state(s) { if (!ctl.stopped) setState(s); },

      async think(ms = 900) { setState('thinking'); await wait(ms * rand(0.8, 1.25)); },

      async tool(name, args, ms, { result = 'done', fail = false } = {}) {
        setState('tool');
        const el = document.createElement('div');
        el.className = 'tool';
        el.innerHTML = `<span class="ic"><aster-mascot size="16" emote="working"></aster-mascot></span>` +
          `<code>${esc(name)}</code><span class="args">${esc(args)}</span><span class="res">running…</span>`;
        el.querySelector('aster-mascot').rounded = roundedInput.checked;
        add(el);
        ctl.tool = el;
        await wait(ms * rand(0.85, 1.2));
        el.querySelector('.ic').innerHTML = fail ? ICON_FAIL : ICON_OK;
        el.querySelector('.res').textContent = result;
        el.classList.toggle('fail', fail);
        ctl.tool = null;
      },

      async say(text) {
        const el = bubble('agent', '<span class="caret"></span>');
        ctl.stream = el;
        let acc = '';
        for (const tk of tokens(text)) {
          acc += tk;
          setState('streaming');   // called on every token, like a real stream
          const stick = nearBottom();
          el.innerHTML = fmt(acc) + '<span class="caret"></span>';
          const p = el.querySelector('p:last-of-type');   // keep the caret inline
          if (p) p.appendChild(el.querySelector('.caret'));
          keepScrolled(stick);
          if (/\S/.test(tk)) await wait(tk.length > 12 ? 70 : rand(18, 55) + (/[.,!?]$/.test(tk) ? 120 : 0));
        }
        el.innerHTML = fmt(text);
        ctl.stream = null;
      },

      ask(text, options) {
        setState('waiting');
        const el = bubble('agent', fmt(text) + '<div class="choices"></div>');
        const box = el.querySelector('.choices');
        return new Promise((res, rej) => {
          const done = (value, label, typed) => {
            waiting = null;
            box.querySelectorAll('button').forEach(b => {
              b.disabled = true;
              b.classList.toggle('on', b.dataset.value === value);
            });
            if (!typed) bubble('user', esc(label));
            res(value);
          };
          options.forEach(([label, value]) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.textContent = label;
            b.dataset.value = value;
            b.onclick = () => done(value, label);
            box.appendChild(b);
          });
          waiting = { done, options, box };
          ctl.cancel = () => {
            waiting = null;
            box.querySelectorAll('button').forEach(b => { b.disabled = true; });
            rej(STOP);
          };
        });
      },

      end(s, hold = 2200, to = 'idle') {
        setState(s);
        ctl.final = [s, hold, to];
      },
    };
  }

  // ---------- scripts ----------
  const SCRIPTS = [
    {
      test: /\b(boo+|surprise)\b|!{3,}/i,
      async run(a) {
        a.state('interrupted');
        await a.wait(1300);
        await a.say('Whoa. You startled me.');
        a.end('happy', 1600);
      },
    },
    {
      test: /^(hi|hey|hello|yo|hiya|howdy|morning|good (morning|evening|afternoon))\b/i,
      async run(a) {
        a.state('greeting');
        await a.wait(1100);
        await a.say(pick([
          "Hi! I'm Aster, a scripted demo agent. Ask me to check the weather, deploy the site or fix the build. You can also hit stop while I'm talking.",
          "Hey there. I'm Aster. Everything I do here is scripted, but the states are real: watch the panel on the right while I work.",
        ]));
        a.end('idle', 0);
      },
    },
    {
      test: /\b(bye|good ?night|see (you|ya)|later|sleep|nap)\b/i,
      async run(a) {
        await a.say("See you. I'll nap until you're back.");
        await a.wait(500);
        a.end('offline', 0, 'offline');
      },
    },
    {
      test: /\b(thanks?|thank you|thx|ty|great|awesome|nice|cool|love it|perfect)\b/i,
      async run(a) {
        await a.think(350);
        await a.say(pick(['Anytime!', 'Happy to help.', 'Glad that worked.']));
        a.end('celebrate', 2600);
      },
    },
    {
      test: /\b(joke|funny|laugh)\b/i,
      async run(a) {
        await a.think(1000);
        await a.say(pick([
          'Why did the spring go to therapy?\n\nIt had too much **tension** and could never find its rest position.',
          "I'd tell you a joke about stroke widths, but it's a bit **thin**.",
          'How many strokes does it take to draw a mascot?\n\n**Three.** That was the whole brief.',
        ]));
        a.end('happy', 2000);
      },
    },
    {
      test: /\b(weather|temperature|forecast|rain|sunny)\b/i,
      async run(a, text) {
        const m = text.match(/\b(?:in|for|at)\s+([a-z][a-z .'-]{1,30})/i);
        const city = m ? m[1].trim().replace(/[?.!]+$/, '').replace(/\b\w/g, c => c.toUpperCase()) : 'Lisbon';
        const temp = Math.round(rand(9, 27));
        const sky = pick(['clear skies', 'a few clouds', 'light rain', 'sunshine']);
        await a.think(800);
        await a.tool('get_weather', `{ city: "${city}" }`, 1500, { result: `${temp}°C` });
        await a.say(`It's **${temp}°C** in ${city} with ${sky}. ${temp > 18 ? 'Good evening for a walk.' : 'Maybe bring a jacket.'}`);
        a.end('done', 2000);
      },
    },
    {
      test: /\b(deploy|ship|release|publish|go live)\b/i,
      async run(a) {
        await a.think(700);
        await a.say("I'll run the tests and build first.");
        await a.tool('run_tests', '{ suite: "all" }', 1800, { result: '128 passed' });
        await a.tool('build', '{ target: "production" }', 1300, { result: '42 kB' });
        const ok = await a.ask('Tests pass and the build is ready. Deploy to **production**?', [['Deploy', 'yes'], ['Cancel', 'no']]);
        if (ok === 'yes') {
          a.state('approved');
          await a.wait(900);
          await a.tool('deploy', '{ env: "production" }', 2200, { result: 'live' });
          await a.say("Deployed. It's live at `aster.example.com`, and the old version is kept for rollback.");
          a.end('done', 2400);
        } else {
          a.state('denied');
          await a.wait(1200);
          await a.say("Okay, nothing deployed. I've kept the build in case you change your mind.");
          a.end('cancelled', 2000);
        }
      },
    },
    {
      test: /\b(fix|build|bug|broken|fail(ing|ed)?|error|crash)\b/i,
      async run(a) {
        await a.think(900);
        await a.tool('read_logs', '{ lines: 200 }', 1300, { result: '1 error' });
        await a.say('Found something: a missing import in `src/favicon.js`. Patching it and rebuilding.');
        await a.tool('apply_patch', '{ file: "src/favicon.js" }', 900, { result: '+1 −0' });
        await a.tool('build', '{ target: "production" }', 1700, { result: 'exit 1', fail: true });
        a.state('error');
        await a.wait(1500);
        await a.say("The build still fails. The real cause is a type error on **line 42**, and it needs a decision I shouldn't make alone. Here's the log, ready for a human look.");
        a.end('error', 2600);
      },
    },
    {
      test: /\bhow (do|does) (you|aster|it) (move|work|animate)\b|\b(explain|springs?|animation)\b/i,
      async run(a) {
        await a.think(1100);
        await a.say(
          "I'm three strokes: two diagonals and an S-curve. Each stroke has about ten numbers — position, angle, length, bend, how S-shaped it is, and where each hand-tip points.\n\n" +
          "Every number is attached to its own **spring**. An emote never moves me directly; it only sets targets, and the springs pull each number toward its target with a bit of momentum. That's why I never jump between poses, even if you switch mid-gesture.\n\n" +
          "The simulation runs in small fixed steps, at most 1/240 of a second each, so it looks the same at 30 fps or 144. Angles are wrapped so a spin never unwinds the long way round. When nothing is moving, I stop drawing altogether.\n\n" +
          "You can stop me mid-sentence with the square button, like any real agent."
        );
        a.end('idle', 0);
      },
    },
    {
      test: /\b(what can you do|help|capabilit|features?|who are you|what are you)\b/i,
      async run(a) {
        await a.think(900);
        await a.say(
          "I'm scripted, but each step drives Aster the way a real agent would:\n\n" +
          "**thinking** while I plan, **working** while a tool runs, **speaking** while I stream, **listening** while you type or I wait on you, then **success**, **error**, **no** or **sad** when things end.\n\n" +
          "Try deploying the site (you get to approve it), fixing the build (it goes wrong), or stopping me mid-reply."
        );
        a.end('idle', 0);
      },
    },
  ];

  const FALLBACK = {
    async run(a) {
      await a.think(700);
      await a.say(pick([
        "I'm a scripted demo, so I only know a few tricks. Try one of the suggestions below.",
        "That one's not in my script. Try asking me to deploy, check the weather or fix the build.",
      ]));
      a.end('idle', 0);
    },
  };

  // ---------- running a reply ----------
  async function respond(text) {
    clearTimeout(settleTimer);
    clearTimeout(typingTimer);
    const script = SCRIPTS.find(s => s.test.test(text)) || FALLBACK;
    const ctl = { stopped: false };
    run = ctl;
    busy(true);
    try {
      await script.run(agent(ctl), text);
    } catch (e) {
      if (e !== STOP) throw e;
    } finally {
      if (run === ctl) {
        run = null;
        busy(false);
        if (ctl.stopped) {
          setState('interrupted');
          settle('interrupted', 1500);
        } else if (ctl.final) {
          const [s, hold, to] = ctl.final;
          setState(s);               // re-arms the doze timer now that we're free
          if (hold) settle(s, hold, to);
        } else {
          setState('idle');
        }
      }
    }
  }

  function stop() {
    if (!run) return;
    const ctl = run;
    ctl.stopped = true;
    if (ctl.stream) {
      ctl.stream.querySelector('.caret')?.remove();
      ctl.stream.insertAdjacentHTML('beforeend', ' <span style="color:var(--muted)">—</span>');
    }
    if (ctl.tool) {
      ctl.tool.querySelector('.ic').innerHTML = ICON_SKIP;
      ctl.tool.querySelector('.res').textContent = 'cancelled';
    }
    note('Stopped');
    ctl.cancel?.();
  }

  function busy(on) {
    send.innerHTML = on ? ICON_STOP : ICON_SEND;
    send.setAttribute('aria-label', on ? 'Stop' : 'Send');
  }

  // ---------- input ----------
  form.addEventListener('submit', e => {
    e.preventDefault();
    const text = input.value.trim();

    // answering an approval question by typing
    if (waiting && text) {
      input.value = '';
      bubble('user', esc(text));
      if (/^(y|yes|yep|yeah|ok|okay|sure|go|do it|deploy|approve)\b/i.test(text)) return waiting.done('yes', text, true);
      if (/^(n|no|nope|cancel|stop|don'?t|deny)\b/i.test(text)) return waiting.done('no', text, true);
      return note('Pick Deploy or Cancel');
    }

    if (run && !text) return stop();   // the send button doubles as stop
    if (!text) return;
    if (run) stop();                   // a new message interrupts the current reply
    input.value = '';
    bubble('user', esc(text));
    respond(text);
  });

  input.addEventListener('input', () => {
    if (run) return;
    clearTimeout(typingTimer);
    clearTimeout(settleTimer);
    if (state === 'offline') {
      setState('greeting');           // wake up with a wave
      typingTimer = setTimeout(() => { if (!run) setState(input.value ? 'listening' : 'idle'); }, 1300);
      return;
    }
    if (!input.value) return setState('idle');
    setState('listening');            // every keystroke; repeated calls are no-ops
    typingTimer = setTimeout(() => { if (!run && state === 'listening') setState('idle'); }, 2500);
  });

  SUGGESTIONS.forEach(([label, text]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.onclick = () => {
      if (waiting) return note('Pick Deploy or Cancel first');
      if (run) stop();
      bubble('user', esc(text));
      respond(text);
    };
    sugg.appendChild(b);
  });

  follow.onchange = () => { if (follow.checked) fav.play(emote); };

  // greet once, the first time the chat scrolls into view
  const chat = $('chat');
  const io = new IntersectionObserver(entries => {
    if (!entries.some(e => e.isIntersecting)) return;
    io.disconnect();
    if (!run && !log.children.length) respond('hi');
  }, { threshold: 0.5 });
  io.observe(chat);

  setState('idle');
}
