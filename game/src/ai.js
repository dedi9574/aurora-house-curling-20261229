// Vera, the Glacier skip: how the computer side calls and throws its stones.
//
// She reads the house the way a skip does. If she is lying shot she guards
// it; if you are lying shot she takes your stone out (or freezes to it when
// a takeout would roll her own stone away); with an empty house she draws.
// Her execution error shrinks with the difficulty, and on Club night she
// sometimes calls the simple shot instead of the right one.

import { CALLS, SHEET, STONE_RADIUS, THROW } from './config.js';
import {
  distanceToButton,
  expectedCurlDrift,
  inHouse,
  speedForDistance,
} from './physics.js';

function gaussian(random) {
  // Box-Muller, driven by the game's seeded random so shots replay cleanly.
  const u = Math.max(1e-9, random());
  const v = random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function stonesOf(stones, team) {
  return stones.filter((s) => s.team === team && !s.out);
}

function shotStone(stones) {
  const inPlay = stones.filter((s) => !s.out && inHouse(s));
  if (!inPlay.length) return null;
  return inPlay.reduce((best, s) => (distanceToButton(s) < distanceToButton(best) ? s : best));
}

function guardInFrontOf(stones, target) {
  return stones.some(
    (s) =>
      !s.out &&
      s.id !== target.id &&
      s.y > target.y + STONE_RADIUS &&
      s.y < SHEET.hogY + 90 &&
      Math.abs(s.x - target.x) < STONE_RADIUS * 1.7,
  );
}

/**
 * Choose Vera's shot. Returns a release {aim, speed, curl} plus the call
 * she announces, so the player sees the thinking, not just the stone.
 */
export function chooseAiShot(state, random) {
  const me = 1;
  const you = 0;
  const difficulty = state.difficulty;
  const shot = shotStone(state.stones);
  const myStones = stonesOf(state.stones, me);
  const stonesLeft = state.stonesLeft[me];
  const lastStone = stonesLeft === 1;
  const clever = random() < difficulty.smart;

  let call = 'draw';
  let targetX = SHEET.centreX;
  let targetY = SHEET.houseY;
  let arrivalSpeed = 0;

  if (shot && shot.team === you && clever) {
    // You are lying shot: remove it. Freeze instead when it is buried
    // behind a guard and this is not the last stone of the end.
    if (guardInFrontOf(state.stones, shot) && !lastStone && random() < 0.55) {
      call = 'freeze';
      targetX = shot.x;
      targetY = shot.y + STONE_RADIUS * 2;
    } else {
      call = 'takeout';
      targetX = shot.x;
      targetY = shot.y;
      arrivalSpeed = 205;
    }
  } else if (shot && shot.team === me && clever && !guardInFrontOf(state.stones, shot)) {
    // She is lying shot with an open path: put a guard in front of it,
    // unless it is her last stone, when she draws a second counter.
    if (lastStone) {
      call = 'draw';
      targetX = SHEET.centreX + (shot.x <= SHEET.centreX ? 52 : -52);
      targetY = SHEET.houseY + 18;
    } else {
      call = 'guard';
      targetX = shot.x;
      targetY = Math.min(SHEET.hogY + 64, shot.y + 150);
    }
  } else if (!shot && myStones.length === 0 && state.hammer !== me && clever && !lastStone) {
    // No hammer and an empty house: a centre guard starts the steal.
    call = 'guard';
    targetX = SHEET.centreX;
    targetY = SHEET.hogY + 58;
  } else {
    // Draw, favouring the side of the house with fewer of your stones.
    const yourLeft = stonesOf(state.stones, you).filter((s) => s.x < SHEET.centreX).length;
    const yourRight = stonesOf(state.stones, you).filter((s) => s.x >= SHEET.centreX).length;
    call = 'draw';
    targetX = SHEET.centreX + (yourLeft <= yourRight ? -34 : 34);
    targetY = SHEET.houseY + 10;
  }

  // Turn the target into a release: weight from the carry distance, aim
  // allowing for the curl the stone will take on its way up the sheet.
  const distance = Math.hypot(targetX - SHEET.centreX, SHEET.hackY - targetY);
  let speed = speedForDistance(distance, arrivalSpeed);
  const curl = targetX >= SHEET.centreX ? 1 : -1;
  const drift = expectedCurlDrift(speed, curl);
  let aim = Math.atan2(targetX - drift - SHEET.centreX, SHEET.hackY - targetY);

  // Execution error: the difference between Club night and Olympian.
  aim += gaussian(random) * difficulty.aimError;
  speed *= 1 + gaussian(random) * difficulty.speedError;
  speed = Math.max(THROW.minSpeed, Math.min(THROW.maxSpeed, speed));
  aim = Math.max(-THROW.maxAim, Math.min(THROW.maxAim, aim));

  return { aim, speed, curl, call, callText: CALLS[call] };
}

/**
 * Should Vera's sweepers work on her own stone? They sweep a draw that
 * looks light and leave a takeout alone, like a real front end.
 */
export function aiShouldSweep(state, stone) {
  if (!stone || stone.team !== 1 || !stone.moving) return false;
  const shot = state.currentCall;
  if (shot === 'takeout' || shot === 'peel') return false;
  const speed = Math.hypot(stone.vx, stone.vy);
  return stone.y > SHEET.houseY + 30 && speed < 210;
}
