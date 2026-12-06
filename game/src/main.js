// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is there.
// The game moves between five screens: title, play, paused, survey complete and out of fuel;
// a signal event holds the play screen (and the clock) until the captain answers it.
//
// ?seed=N fixes the sector. ?shot=start|play|scan|win|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, DEFAULT_SEED, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  createWorld, EVENT_CANISTER, EVENT_COMET, EVENT_CRYSTAL, EVENT_GATE, EVENT_LOW_FUEL,
  EVENT_OVER, EVENT_RESONANCE, EVENT_SCAN, EVENT_SIGNAL, EVENT_WIN,
} from './world.js';
import {
  ACTION_CHOICE_1, ACTION_CHOICE_2, ACTION_CONFIRM, ACTION_MAP, ACTION_MUTE, ACTION_PAUSE,
  ACTION_SCAN, createInput,
} from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_MAP, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : DEFAULT_SEED;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();
window.__world = world.state;

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, world.SUN, scene.screen, scene.best, {
      scanReady: scene.scanReady || false,
      predicted: world.predictPath(),
      resonance: world.resonanceInfo(),
    });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, (x, y, w, h) => renderer.toField(x, y, w, h));
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let pendingScan = false;

  // Screen readers (and anyone watching the page's text) hear the screen changes and each find.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    pendingScan = false;
    screen = SCREEN_PLAY;
    announce('Playing. Scan all nine bodies before the fuel runs out.');
  }

  function endGame(won) {
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    if (won) {
      audio.win();
      announce(`Survey complete. Score ${world.state.score}. Best ${best}.`);
    } else {
      audio.over();
      announce(`Out of fuel. ${world.state.charted} of ${world.state.totalBodies} bodies charted. Score ${world.state.score}.`);
    }
  }

  function scanReady() {
    const near = world.nearestScannable();
    return (
      near !== null &&
      near.edge <= world.scanRange() &&
      world.state.scanCooldown === 0 &&
      world.state.fuel > 0
    );
  }

  function handleClick() {
    const click = input.takeClick();
    if (!click) return;
    audio.unlock();
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN) {
      audio.click();
      startGame();
      return;
    }
    if (screen === SCREEN_MAP) {
      if (click.x < 968 && click.y > 64) {
        world.state.navTarget = { x: click.x, y: click.y };
        screen = SCREEN_PLAY;
        audio.click();
      }
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    // A pending signal event takes the click: its two option cards are the only
    // live targets until the captain chooses.
    if (world.state.pendingEvent) {
      const rects = renderer.eventOptionRects();
      const picked = rects.findIndex(
        (r) => click.x >= r.x && click.x <= r.x + r.w && click.y >= r.y && click.y <= r.y + r.h,
      );
      if (picked >= 0) answerSignal(picked);
      return;
    }
    const b = renderer.scanButton;
    if (click.x >= b.x && click.x <= b.x + b.w && click.y >= b.y && click.y <= b.y + b.h) {
      pendingScan = true;
      return;
    }
    // Clicking the sector sets a nav target; the autopilot flies the ship there and scans
    // anything in range on arrival. Clicking past the log panel is ignored.
    if (click.x < 968 && click.y > 64) {
      world.state.navTarget = { x: click.x, y: click.y };
      audio.click();
    }
  }

  /** Answer the pending signal event; a fatal trade ends the survey like a dry tank. */
  function answerSignal(optionIndex) {
    if (!world.state.pendingEvent) return;
    audio.unlock();
    audio.click();
    const events = world.resolveEvent(optionIndex);
    announce(world.state.log[world.state.log.length - 1]?.text || 'Signal answered.');
    if (events & EVENT_OVER) endGame(false);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN) startGame();
      else if (screen === SCREEN_PLAY) pendingScan = true;
      else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
    }
    if (actions & ACTION_SCAN && screen === SCREEN_PLAY) pendingScan = true;
    if (screen === SCREEN_PLAY && world.state.pendingEvent) {
      if (actions & ACTION_CHOICE_1) answerSignal(0);
      else if (actions & ACTION_CHOICE_2) answerSignal(1);
    }
    if (actions & ACTION_MAP) {
      if (screen === SCREEN_PLAY) { screen = SCREEN_MAP; announce('Star chart. Press Tab to return.'); }
      else if (screen === SCREEN_MAP) { screen = SCREEN_PLAY; announce('Playing.'); }
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { turn: 0, thrust: false, brake: false, scan: false, auto: false }, true);
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    // Any manual steering cancels the autopilot's nav target.
    const turn = input.turn();
    const thrust = input.thrusting();
    if (turn !== 0 || thrust || input.braking()) world.state.navTarget = null;
    const auto = world.state.navTarget !== null;
    const doScan = pendingScan;
    pendingScan = false;
    const events = world.step(
      STEP,
      { turn, thrust, brake: input.braking(), boost: input.boosting(), scan: doScan, auto },
      false,
    );
    if (events & EVENT_SCAN) audio.scan();
    if (events & EVENT_SIGNAL) {
      audio.signal();
      announce(`${world.state.pendingEvent.title}. Press 1 or 2, or click an option.`);
    }
    if (events & EVENT_GATE) {
      audio.gate();
      announce('Gate transit. You exit the twin gate with your velocity kept.');
    }
    if (events & EVENT_RESONANCE) audio.resonance();
    if (events & EVENT_COMET) {
      audio.comet();
      announce('Comet ice harvested. Oxygen topped up.');
    }
    if (events & EVENT_CRYSTAL) audio.crystal();
    if (events & EVENT_CANISTER) audio.canister();
    if (events & EVENT_LOW_FUEL) audio.lowFuel();
    if (events & EVENT_WIN) endGame(true);
    else if (events & EVENT_OVER) endGame(false);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleClick();
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, world.SUN, screen, best, {
      scanReady: scanReady(),
      predicted: world.predictPath(),
      resonance: world.resonanceInfo(),
    });
  }

  // Leaving the tab pauses a running game rather than letting fuel burn unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Aether Survey. Press Space or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
