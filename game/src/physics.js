// Stone physics: sliding, curling, sweeping and stone-on-stone collisions.
//
// A stone is a circle with a position, a velocity, a team and a curl
// direction chosen at release (in-turn bends one way, out-turn the other).
// The simulation steps in small fixed slices so collisions stay clean even
// at peel weight, and it is fully deterministic for a given release, which
// the aim preview and the AI both rely on.

import { ICE, SHEET, STONE_RADIUS } from './config.js';

let nextStoneId = 1;

export function makeStone(team, x, y) {
  return {
    id: nextStoneId++,
    team,
    x,
    y,
    vx: 0,
    vy: 0,
    curl: 1, // +1 bends right, -1 bends left
    moving: false,
    delivered: false, // has this stone been thrown this end?
    crossedHog: false,
    touched: false, // has it hit another stone? (hog-line rule)
    out: false,
    spin: 0, // handle angle, purely for drawing
    trail: [], // recent brush-polished points behind a swept stone
  };
}

export function speedOf(stone) {
  return Math.hypot(stone.vx, stone.vy);
}

export function distanceToButton(stone) {
  return Math.hypot(stone.x - SHEET.centreX, stone.y - SHEET.houseY);
}

export function inHouse(stone) {
  // Any part of the stone touching the twelve-foot circle counts.
  return distanceToButton(stone) <= SHEET.houseRadii[0] + STONE_RADIUS;
}

function applyIce(stone, dt, sweeping) {
  const speed = speedOf(stone);
  if (speed <= 0) return;
  const friction = sweeping ? ICE.sweptFriction : ICE.friction;
  // Curl bends the stone sideways, most as it slows. The bend is applied
  // perpendicular to travel, in the direction of the handle turn.
  const bend = (sweeping ? ICE.sweptCurl : ICE.curl) * Math.max(0, 1 - speed / 620);
  const px = -stone.vy / speed;
  const py = stone.vx / speed;
  stone.vx += px * bend * stone.curl * dt;
  stone.vy += py * bend * stone.curl * dt;
  const newSpeed = Math.max(0, speedOf(stone) - friction * dt);
  const scale = speedOf(stone) > 0 ? newSpeed / speedOf(stone) : 0;
  stone.vx *= scale;
  stone.vy *= scale;
  stone.spin += stone.curl * dt * (0.35 + speed / 900);
}

function collide(a, b, events) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const minDist = STONE_RADIUS * 2;
  if (dist === 0 || dist >= minDist) return;
  const nx = dx / dist;
  const ny = dy / dist;
  // Separate the overlap so stones never sit inside each other.
  const overlap = (minDist - dist) / 2;
  a.x -= nx * overlap;
  a.y -= ny * overlap;
  b.x += nx * overlap;
  b.y += ny * overlap;
  // Equal masses: swap the velocity components along the line of centres,
  // softened by the restitution of granite on granite.
  const avn = a.vx * nx + a.vy * ny;
  const bvn = b.vx * nx + b.vy * ny;
  const impulse = (bvn - avn) * ((1 + ICE.restitution) / 2);
  if (impulse >= 0) return; // already separating
  a.vx += impulse * nx;
  a.vy += impulse * ny;
  b.vx -= impulse * nx;
  b.vy -= impulse * ny;
  a.touched = true;
  b.touched = true;
  a.moving = speedOf(a) > ICE.stopSpeed;
  b.moving = speedOf(b) > ICE.stopSpeed;
  events.push({ type: 'clack', x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, force: Math.abs(impulse) });
}

function checkBounds(stone, events) {
  if (stone.out) return;
  const fullyOutSide =
    stone.x + STONE_RADIUS < SHEET.left || stone.x - STONE_RADIUS > SHEET.right;
  const pastBack = stone.y + STONE_RADIUS < SHEET.backY;
  const pastBottom = stone.y - STONE_RADIUS > SHEET.bottom;
  if (fullyOutSide || pastBack || pastBottom) {
    stone.out = true;
    stone.moving = false;
    stone.vx = 0;
    stone.vy = 0;
    events.push({ type: 'out', stone });
  }
}

/**
 * Advance every stone by dt seconds. `sweepingId` is the stone currently
 * being swept (only the delivered stone can be swept). Returns events for
 * sound and commentary: clacks, stones leaving play, everything stopping.
 */
export function stepStones(stones, dt, sweepingId) {
  const events = [];
  const slices = Math.max(1, Math.ceil(dt / (1 / 240)));
  const slice = dt / slices;
  for (let s = 0; s < slices; s++) {
    for (const stone of stones) {
      if (stone.out || !stone.moving) continue;
      applyIce(stone, slice, stone.id === sweepingId);
      stone.x += stone.vx * slice;
      stone.y += stone.vy * slice;
      if (stone.y < SHEET.hogY) stone.crossedHog = true;
      if (speedOf(stone) <= ICE.stopSpeed) {
        stone.vx = 0;
        stone.vy = 0;
        stone.moving = false;
      }
      checkBounds(stone, events);
    }
    for (let i = 0; i < stones.length; i++) {
      for (let j = i + 1; j < stones.length; j++) {
        if (!stones[i].out && !stones[j].out) collide(stones[i], stones[j], events);
      }
    }
  }
  // Brush trail: remember where the swept stone has polished the ice, and
  // let old marks fade. The renderer draws this as the gleaming streak.
  for (const stone of stones) {
    if (stone.id === sweepingId && stone.moving) {
      const last = stone.trail[stone.trail.length - 1];
      if (!last || Math.hypot(stone.x - last.x, stone.y - last.y) > 9) {
        stone.trail.push({ x: stone.x, y: stone.y, life: 1 });
        if (stone.trail.length > 46) stone.trail.shift();
      }
    }
    for (const mark of stone.trail) mark.life -= dt * 0.16;
    stone.trail = stone.trail.filter((mark) => mark.life > 0);
  }
  if (!stones.some((stone) => stone.moving && !stone.out)) {
    events.push({ type: 'settled' });
  }
  return events;
}

/**
 * Simulate a release without touching the real stones, for the aim preview.
 * Returns the path points for the first `seconds` of travel — long enough
 * to read the line, short enough that the player still judges the weight.
 */
export function previewPath(stones, release, seconds = 1.55) {
  const ghost = makeStone(release.team, SHEET.centreX, SHEET.hackY);
  ghost.vx = Math.sin(release.aim) * release.speed;
  ghost.vy = -Math.cos(release.aim) * release.speed;
  ghost.curl = release.curl;
  ghost.moving = true;
  const points = [{ x: ghost.x, y: ghost.y }];
  const dt = 1 / 120;
  for (let t = 0; t < seconds; t += dt) {
    applyIce(ghost, dt, false);
    ghost.x += ghost.vx * dt;
    ghost.y += ghost.vy * dt;
    if (Math.round(t / dt) % 6 === 0) points.push({ x: ghost.x, y: ghost.y });
    const hit = stones.some(
      (s) => !s.out && Math.hypot(s.x - ghost.x, s.y - ghost.y) < STONE_RADIUS * 2,
    );
    if (hit || !ghost.moving || speedOf(ghost) <= ICE.stopSpeed) break;
  }
  points.push({ x: ghost.x, y: ghost.y });
  return points;
}

/**
 * Where an unswept stone released at `speed` from the hack would stop if
 * nothing were in the way, and how far sideways it would have curled.
 * The AI uses this to pick a weight and an ice allowance.
 */
export function carryDistance(speed) {
  return (speed * speed) / (2 * ICE.friction);
}

export function speedForDistance(distance, arrivalSpeed = 0) {
  return Math.sqrt(arrivalSpeed * arrivalSpeed + 2 * ICE.friction * Math.max(0, distance));
}

export function expectedCurlDrift(speed, curl) {
  // Integrated bend over a full slide, fitted against the step simulation:
  // a draw-weight stone bends roughly two stone-widths.
  const seconds = speed / ICE.friction;
  return curl * ICE.curl * seconds * seconds * 0.21;
}
