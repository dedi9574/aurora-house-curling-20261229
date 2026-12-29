// Aurora House Curling — match flow, input and the turn-by-turn story.
//
// You skip Aurora (red) against Vera of Glacier (blue): four ends, six
// stones each per end, alternating deliveries, the hammer — last stone —
// going to whoever lost the previous end. Aim, pick a curl, hold to charge
// the weight, release to throw, then sweep your stone home. The side with
// the stone closest to the button scores one for every stone of theirs
// closer than the opponent's best.

import {
  DIFFICULTIES, ENDS_IN_MATCH, SHEET, STONES_PER_END, TEAMS, THROW,
} from './config.js';
import {
  distanceToButton, inHouse, makeStone, speedOf, stepStones,
} from './physics.js';
import { aiShouldSweep, chooseAiShot } from './ai.js';
import { drawScene } from './render.js';
import {
  isMuted, playClack, playRelease, playScore, playSweepCall, playWhistle,
  setMuted, setSlide, unlockAudio,
} from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');
const params = new URLSearchParams(location.search);
const shotMode = params.get('shot');

// Seeded random so a screenshot scene (and a replayed match) is identical
// every time; ordinary play seeds from the clock.
let seed = Number(params.get('seed')) || (Date.now() % 2147483647);
function random() {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
}

const state = {
  phase: 'title', // title | aim | sliding | ai-think | end-score | match-over
  stones: [],
  end: 1,
  endsTotal: ENDS_IN_MATCH,
  score: [0, 0],
  endScores: [],
  hammer: 0,
  turnTeam: 1,
  stonesLeft: [STONES_PER_END, STONES_PER_END],
  aim: 0,
  curl: 1,
  charging: false,
  chargeTime: 0,
  power: 0,
  lastPower: null,
  sweeping: false,
  sweepHeld: false,
  currentStoneId: null,
  currentCall: null,
  callText: '',
  message: '',
  countingIds: [],
  overlayLines: [],
  difficulty: DIFFICULTIES[1],
  sweepCallUntil: 0,
  frozen: false,
};

let aiTimer = 0;
let overlayTimer = 0;
let elapsed = 0;

function announce(message) {
  state.message = message;
  statusLine.textContent = message;
}

function shotStone() {
  const inPlay = state.stones.filter((s) => !s.out && inHouse(s));
  if (!inPlay.length) return null;
  return inPlay.reduce((best, s) =>
    distanceToButton(s) < distanceToButton(best) ? s : best);
}

function countingStones() {
  const shot = shotStone();
  if (!shot) return { team: null, stones: [] };
  const opponentBest = Math.min(
    ...state.stones
      .filter((s) => !s.out && s.team !== shot.team && inHouse(s))
      .map(distanceToButton),
    Infinity,
  );
  const stones = state.stones.filter(
    (s) => !s.out && s.team === shot.team && inHouse(s)
      && distanceToButton(s) < opponentBest,
  );
  return { team: shot.team, stones };
}

function newMatch() {
  state.score = [0, 0];
  state.endScores = [];
  state.end = 1;
  state.hammer = random() < 0.5 ? 0 : 1;
  startEnd();
  announce(state.hammer === 0
    ? 'You won the coin toss and hold the hammer — last stone of the end. Vera throws first.'
    : 'Vera holds the hammer, so you throw first. Steal the end if you can.');
}

function startEnd() {
  state.stones = [];
  state.stonesLeft = [STONES_PER_END, STONES_PER_END];
  state.countingIds = [];
  state.lastPower = null;
  state.currentStoneId = null;
  // The side without the hammer delivers first.
  state.turnTeam = 1 - state.hammer;
  beginTurn();
}

function beginTurn() {
  state.sweeping = false;
  state.charging = false;
  state.power = 0;
  if (state.stonesLeft[0] === 0 && state.stonesLeft[1] === 0) {
    scoreEnd();
    return;
  }
  if (state.turnTeam === 0) {
    state.phase = 'aim';
    state.callText = state.stonesLeft[0] === 1 && state.hammer === 0
      ? 'Your hammer stone — make it count'
      : 'Your stone: call the shot';
    announce('Aim with the mouse or arrow keys, Q/E sets the curl, '
      + 'hold Space to charge the weight and release to throw.');
  } else {
    state.phase = 'ai-think';
    state.callText = 'Vera is reading the house…';
    aiTimer = 0.95;
  }
}

function throwStone(team, release, callText) {
  const stone = makeStone(team, SHEET.centreX, SHEET.hackY);
  stone.vx = Math.sin(release.aim) * release.speed;
  stone.vy = -Math.cos(release.aim) * release.speed;
  stone.curl = release.curl;
  stone.moving = true;
  stone.delivered = true;
  state.stones.push(stone);
  state.stonesLeft[team] -= 1;
  state.currentStoneId = stone.id;
  state.currentCall = release.call || null;
  state.phase = 'sliding';
  state.callText = callText;
  state.lastPower = (release.speed - THROW.minSpeed)
    / (THROW.maxSpeed - THROW.minSpeed);
  playRelease();
  if (team === 0) {
    announce('Away it goes — hold Space or the mouse to sweep it farther and straighter.');
  }
}

function settleTurn() {
  const stone = state.stones.find((s) => s.id === state.currentStoneId);
  setSlide(0, false);
  // Hog-line rule: a delivered stone that stops short of the far hog line
  // without touching another stone is removed from play.
  if (stone && !stone.out && !stone.crossedHog && !stone.touched) {
    stone.out = true;
    playWhistle();
    announce(`${TEAMS[stone.team].name}'s stone never crossed the hog line — removed. `
      + 'A little more weight next time.');
  } else if (stone && stone.out) {
    announce(`${TEAMS[stone.team].name}'s stone slid out of play.`);
  } else {
    const shot = shotStone();
    if (!shot) {
      announce('No stone in the house yet — the end is wide open.');
    } else {
      const counting = countingStones();
      announce(`${TEAMS[shot.team].name} is lying shot, counting ${counting.stones.length} `
        + `so far. ${state.stonesLeft[0] + state.stonesLeft[1]} stones to come.`);
    }
  }
  state.currentStoneId = null;
  state.sweeping = false;
  state.turnTeam = 1 - state.turnTeam;
  // A side with no stones left sits out; the other keeps throwing.
  if (state.stonesLeft[state.turnTeam] === 0
    && state.stonesLeft[1 - state.turnTeam] > 0) {
    state.turnTeam = 1 - state.turnTeam;
  }
  beginTurn();
}

function scoreEnd() {
  const counting = countingStones();
  state.countingIds = counting.stones.map((s) => s.id);
  const endScore = [0, 0];
  if (counting.team !== null) endScore[counting.team] = counting.stones.length;
  state.endScores[state.end - 1] = endScore;
  state.score[0] += endScore[0];
  state.score[1] += endScore[1];
  playScore(counting.stones.length >= 3);

  const matchDone = state.end >= state.endsTotal && state.score[0] !== state.score[1];
  const tied = state.end >= state.endsTotal && state.score[0] === state.score[1];
  if (counting.team === null) {
    state.overlayLines = [
      { text: `END ${state.end} — BLANKED`, size: 26, colour: '#ffe9a8' },
      { text: 'No stone in the house, no score.', size: 19 },
      { text: `${TEAMS[state.hammer].name} keeps the hammer.`, size: 19 },
    ];
    announce(`End ${state.end} blanked. ${TEAMS[state.hammer].name} keeps the hammer.`);
  } else {
    const scorer = TEAMS[counting.team];
    const steal = counting.team !== state.hammer;
    state.overlayLines = [
      {
        text: `END ${state.end} — ${scorer.name.toUpperCase()} SCORES ${counting.stones.length}`,
        size: 25, colour: '#ffe9a8',
      },
      {
        text: steal ? 'A steal, without the hammer!' : 'The hammer tells.',
        size: 19,
      },
      {
        text: `Aurora ${state.score[0]} — ${state.score[1]} Glacier`,
        size: 22, colour: '#d9ecfa',
      },
    ];
    announce(`${scorer.name} scores ${counting.stones.length} in end ${state.end}. `
      + `Aurora ${state.score[0]}, Glacier ${state.score[1]}.`);
    // The side that did not score takes the hammer next end.
    state.hammer = 1 - counting.team;
  }

  if (matchDone) {
    state.phase = 'match-over';
    const winner = TEAMS[state.score[0] > state.score[1] ? 0 : 1];
    state.overlayLines = [
      { text: `${winner.name.toUpperCase()} WINS THE MATCH`, size: 26, colour: '#ffe9a8' },
      {
        text: `Aurora ${state.score[0]} — ${state.score[1]} Glacier`,
        size: 24, colour: '#d9ecfa',
      },
      {
        text: winner.id === 'aurora'
          ? 'The aurora is yours tonight, skip.'
          : 'Vera takes it. The rematch is yours to call.',
        size: 18,
      },
    ];
    announce(`${winner.name} wins ${state.score[0]} to ${state.score[1]}. Press R for a rematch.`);
    return;
  }
  state.phase = 'end-score';
  overlayTimer = 3.4;
  if (tied) {
    state.overlayLines.push({ text: 'Tied — an extra end decides it!', size: 19, colour: '#7fe3c0' });
  }
}

function nextEnd() {
  state.end += 1;
  if (state.end > state.endsTotal) state.endsTotal = state.end; // extra end
  startEnd();
  announce(`End ${state.end}. ${TEAMS[state.hammer].name} holds the hammer.`);
}

// ---- input ---------------------------------------------------------------

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * 1280,
    y: ((event.clientY - rect.top) / rect.height) * 720,
  };
}

canvas.addEventListener('pointermove', (event) => {
  if (state.phase !== 'aim') return;
  const point = canvasPoint(event);
  const aim = Math.atan2(point.x - SHEET.centreX, SHEET.hackY - point.y);
  state.aim = Math.max(-THROW.maxAim, Math.min(THROW.maxAim, aim));
});

function pressAction() {
  unlockAudio();
  if (state.phase === 'title') {
    newMatch();
    return;
  }
  if (state.phase === 'aim' && !state.charging) {
    state.charging = true;
    state.chargeTime = 0;
    state.power = 0;
  }
  state.sweepHeld = true;
}

function releaseAction() {
  state.sweepHeld = false;
  if (state.phase === 'aim' && state.charging) {
    state.charging = false;
    const speed = THROW.minSpeed + state.power * (THROW.maxSpeed - THROW.minSpeed);
    const call = state.power < 0.20 ? 'Guard weight…'
      : state.power < 0.46 ? 'Draw weight — sweep it home!'
        : state.power < 0.74 ? 'Takeout weight!' : 'Peel weight — clear the house!';
    throwStone(0, { aim: state.aim, speed, curl: state.curl }, call);
  }
}

canvas.addEventListener('pointerdown', pressAction);
window.addEventListener('pointerup', releaseAction);

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (key === ' ' || key === 'enter') {
    event.preventDefault();
    if (!event.repeat) pressAction();
  } else if (key === 'arrowleft') {
    state.aim = Math.max(-THROW.maxAim, state.aim - 0.008);
  } else if (key === 'arrowright') {
    state.aim = Math.min(THROW.maxAim, state.aim + 0.008);
  } else if (key === 'q') {
    state.curl = -1;
  } else if (key === 'e') {
    state.curl = 1;
  } else if (key === 'm') {
    setMuted(!isMuted());
    announce(isMuted() ? 'Sound off.' : 'Sound on.');
  } else if (key === 'r') {
    unlockAudio();
    newMatch();
  } else if (['1', '2', '3'].includes(key)) {
    state.difficulty = DIFFICULTIES[Number(key) - 1];
    announce(`Vera now plays at ${state.difficulty.label} level.`);
  }
});

window.addEventListener('keyup', (event) => {
  if (event.key === ' ') {
    event.preventDefault();
    releaseAction();
  }
});

// ---- screenshot scenes ---------------------------------------------------
// Deterministic set pieces so the entry's screenshots show the real game:
// the house, both teams' stones, the brush and its trail, end/hammer/score.

function placeStone(team, x, y, spin = 0) {
  const stone = makeStone(team, x, y);
  stone.delivered = true;
  stone.crossedHog = true;
  stone.spin = spin;
  state.stones.push(stone);
  return stone;
}

function setupShotScene(name) {
  state.frozen = true;
  state.score = [2, 2];
  state.endScores = [[1, 0], [1, 2]];
  state.end = 3;
  state.hammer = 0;
  state.difficulty = DIFFICULTIES[1];
  if (name === 'title') {
    state.phase = 'title';
    placeStone(0, 292, 138, 0.4);
    placeStone(1, 348, 176, -0.7);
    placeStone(0, 315, 330, 1.1);
    state.stonesLeft = [4, 4];
    state.callText = 'Four ends under the aurora';
    state.message = 'Closest stone to the button scores.';
    return;
  }
  if (name === 'aim') {
    state.phase = 'aim';
    state.turnTeam = 0;
    state.aim = -0.045;
    state.curl = 1;
    state.charging = true;
    state.power = 0.36;
    placeStone(1, 330, 140, -0.5); // Vera lying shot
    placeStone(0, 278, 182, 0.8);
    placeStone(1, 366, 196, 0.2);
    placeStone(0, 308, 352, -1.0); // centre guard
    placeStone(1, 258, 118, 1.4);
    state.stonesLeft = [3, 3];
    state.callText = 'Your stone: draw around the guard';
    state.message = 'Vera is lying shot. Curl it in from the left and sweep it home.';
    return;
  }
  if (name === 'score') {
    state.phase = 'end-score';
    state.turnTeam = 0;
    const a = placeStone(0, 306, 144, 0.4);
    const b = placeStone(0, 342, 172, -0.6);
    placeStone(1, 262, 196, 0.9);
    placeStone(1, 372, 128, -1.2);
    placeStone(0, 315, 336, 0.1);
    state.countingIds = [a.id, b.id];
    state.score = [4, 2];
    state.endScores = [[1, 0], [1, 2], [2, 0]];
    state.stonesLeft = [0, 0];
    state.callText = 'Aurora counts two';
    state.message = 'Both red stones beat Vera’s best blue. Hammer passes to Glacier.';
    state.overlayLines = [
      { text: 'END 3 — AURORA SCORES 2', size: 25, colour: '#ffe9a8' },
      { text: 'The hammer tells.', size: 19 },
      { text: 'Aurora 4 — 2 Glacier', size: 22, colour: '#d9ecfa' },
    ];
    return;
  }
  // Default: the action cover — your stone sliding in, brush working hard.
  state.phase = 'sliding';
  state.turnTeam = 0;
  placeStone(1, 336, 142, -0.5);
  placeStone(0, 282, 178, 0.8);
  placeStone(1, 368, 198, 0.2);
  placeStone(0, 252, 124, 1.3);
  placeStone(1, 402, 338, -0.9);
  const sliding = placeStone(0, 296, 392, 0.6);
  sliding.vx = 14;
  sliding.vy = -178;
  sliding.moving = true;
  sliding.curl = 1;
  for (let i = 0; i < 26; i++) {
    sliding.trail.push({
      x: 296 - i * 0.55 + Math.sin(i / 4) * 3,
      y: 392 + i * 8.5,
      life: 1 - i / 30,
    });
  }
  state.currentStoneId = sliding.id;
  state.sweeping = true;
  state.sweepCallUntil = 99;
  state.lastPower = 0.36;
  state.stonesLeft = [2, 3];
  state.callText = 'Draw weight — sweep it home!';
  state.message = 'The brush is polishing the ice: farther, straighter, onto the button.';
}

if (shotMode) {
  setupShotScene(shotMode);
} else {
  // A dressed house behind the title screen.
  setupShotScene('title');
  state.frozen = false;
  state.phase = 'title';
}

// ---- main loop -------------------------------------------------------------

let lastTime = performance.now();

function frame(now) {
  const dt = state.frozen ? 0 : Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  elapsed += dt;
  const time = state.frozen ? 1.25 : elapsed;

  if (state.phase === 'aim' && state.charging && !state.frozen) {
    state.chargeTime += dt;
    // The power bar fills and falls, so releasing is a timing skill.
    const cycle = (state.chargeTime / THROW.chargeSeconds) % 2;
    state.power = cycle < 1 ? cycle : 2 - cycle;
  }

  if (state.phase === 'ai-think' && !state.frozen) {
    aiTimer -= dt;
    if (aiTimer <= 0) {
      const shot = chooseAiShot(state, random);
      throwStone(1, shot, `Vera calls: ${shot.callText}`);
      announce(`Vera throws the ${shot.call}. Her sweepers are ready.`);
    }
  }

  if (state.phase === 'sliding') {
    const stone = state.stones.find((s) => s.id === state.currentStoneId);
    state.sweeping = stone && stone.team === 0
      ? state.sweepHeld
      : aiShouldSweep(state, stone);
    if (state.sweeping && stone && stone.team === 0
      && elapsed > state.sweepCallUntil + 2.5) {
      state.sweepCallUntil = elapsed + 0.9;
      playSweepCall();
    }
    const events = stepStones(
      state.stones, dt, state.sweeping ? state.currentStoneId : null,
    );
    for (const event of events) {
      if (event.type === 'clack') playClack(event.force);
    }
    if (stone) setSlide(speedOf(stone), state.sweeping);
    if (events.some((e) => e.type === 'settled')) settleTurn();
  }

  if (state.phase === 'end-score' && !state.frozen) {
    overlayTimer -= dt;
    if (overlayTimer <= 0) nextEnd();
  }

  drawScene(ctx, state, time);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
