// Drawing Aurora House Curling: the sheet from above, the house, the
// stones, the brush and its polished trail, and the scoreboard panel that
// always shows the end, the hammer and the score.
//
// The look is a night rink under aurora light: deep blue boards, pale
// pebbled ice, and the two teams in red and blue granite. Everything is
// drawn with canvas paths — no images, no fonts to load, no network.

import { SHEET, STAGE, STONE_RADIUS, TEAMS, THROW } from './config.js';
import { distanceToButton, inHouse, previewPath } from './physics.js';

const FONT = '"Avenir Next", "Segoe UI", system-ui, sans-serif';

// Pebbled ice texture, generated once from a fixed seed so every frame —
// and every screenshot — shows the same sheet.
const pebbles = (() => {
  let seed = 20261229;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const dots = [];
  for (let i = 0; i < 900; i++) {
    dots.push({
      x: SHEET.left + random() * (SHEET.right - SHEET.left),
      y: SHEET.top + random() * (SHEET.bottom - SHEET.top),
      r: 0.7 + random() * 1.5,
      a: 0.05 + random() * 0.12,
    });
  }
  return dots;
})();

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, value, x, y, size, colour, align = 'left', weight = 600) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = colour;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(value, x, y);
}

function drawArena(ctx, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, STAGE.height);
  grad.addColorStop(0, '#0d2138');
  grad.addColorStop(0.55, '#0a1828');
  grad.addColorStop(1, '#071120');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, STAGE.width, STAGE.height);

  // Aurora ribbons over the far boards, slowly breathing.
  for (let band = 0; band < 3; band++) {
    ctx.beginPath();
    const baseY = 6 + band * 13;
    for (let x = 0; x <= STAGE.width; x += 32) {
      const y = baseY + Math.sin(x / 210 + time * 0.35 + band * 1.7) * 9;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = ['rgba(64,224,170,0.30)', 'rgba(84,160,255,0.22)', 'rgba(190,120,255,0.16)'][band];
    ctx.lineWidth = 9 - band * 2;
    ctx.stroke();
  }
  // Boards and advertising hoardings either side of the sheet.
  ctx.fillStyle = '#12304d';
  ctx.fillRect(28, SHEET.top - 6, 34, SHEET.bottom - SHEET.top + 12);
  ctx.fillRect(SHEET.right + 10, SHEET.top - 6, 34, SHEET.bottom - SHEET.top + 12);
  ctx.save();
  ctx.translate(45, 360);
  ctx.rotate(-Math.PI / 2);
  text(ctx, 'AURORA  HOUSE  CURLING  CLUB', 0, 0, 17, 'rgba(190,225,255,0.75)', 'center', 800);
  ctx.restore();
  ctx.save();
  ctx.translate(SHEET.right + 27, 360);
  ctx.rotate(Math.PI / 2);
  text(ctx, 'EST. 2026  ·  SIX STONES  ·  FOUR ENDS', 0, 0, 15, 'rgba(190,225,255,0.6)', 'center', 700);
  ctx.restore();
}

function drawSheet(ctx) {
  const { left, right, top, bottom, centreX, houseY, houseRadii } = SHEET;
  // Ice with a soft sheen running up the sheet.
  const ice = ctx.createLinearGradient(left, top, right, bottom);
  ice.addColorStop(0, '#eef6fb');
  ice.addColorStop(0.45, '#dcecf6');
  ice.addColorStop(1, '#c9dfef');
  ctx.fillStyle = ice;
  roundRect(ctx, left, top, right - left, bottom - top, 14);
  ctx.fill();
  ctx.save();
  roundRect(ctx, left, top, right - left, bottom - top, 14);
  ctx.clip();
  for (const dot of pebbles) {
    ctx.fillStyle = `rgba(90,130,165,${dot.a})`;
    ctx.beginPath();
    ctx.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Centre line and tee line.
  ctx.strokeStyle = 'rgba(40,90,140,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(centreX, top);
  ctx.lineTo(centreX, bottom);
  ctx.moveTo(left, houseY);
  ctx.lineTo(right, houseY);
  ctx.stroke();
  // The house: twelve-foot blue, eight-foot white, four-foot red, button.
  const ringColours = ['#2e6fc2', '#f4f9fd', '#d63a30', '#f4f9fd'];
  for (let i = 0; i < houseRadii.length; i++) {
    ctx.fillStyle = ringColours[i];
    ctx.beginPath();
    ctx.arc(centreX, houseY, houseRadii[i], 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(20,50,85,0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.fillStyle = '#2e6fc2';
  ctx.beginPath();
  ctx.arc(centreX, houseY, 4.5, 0, Math.PI * 2);
  ctx.fill();
  // Hog lines, back line and hacks.
  ctx.fillStyle = 'rgba(214,58,48,0.85)';
  ctx.fillRect(left, SHEET.hogY - 3, right - left, 6);
  ctx.fillRect(left, SHEET.nearHogY - 3, right - left, 6);
  ctx.fillStyle = 'rgba(40,90,140,0.7)';
  ctx.fillRect(left, SHEET.backY - 2, right - left, 4);
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#24384c';
    roundRect(ctx, centreX + side * 26 - 9, SHEET.hackY + 16, 18, 30, 4);
    ctx.fill();
  }
  text(ctx, 'HOG LINE', right - 8, SHEET.hogY - 14, 11, 'rgba(160,40,32,0.9)', 'right', 800);
  text(ctx, 'BACK LINE', right - 8, SHEET.backY + 14, 11, 'rgba(40,90,140,0.9)', 'right', 800);
  ctx.restore();
  ctx.strokeStyle = 'rgba(160,205,240,0.55)';
  ctx.lineWidth = 2;
  roundRect(ctx, left, top, right - left, bottom - top, 14);
  ctx.stroke();
}

function drawStone(ctx, stone, highlighted) {
  const team = TEAMS[stone.team];
  // Shadow, then the granite body with its polished running band.
  ctx.fillStyle = 'rgba(25,55,85,0.30)';
  ctx.beginPath();
  ctx.ellipse(stone.x + 3, stone.y + 5, STONE_RADIUS, STONE_RADIUS * 0.92, 0, 0, Math.PI * 2);
  ctx.fill();
  const body = ctx.createRadialGradient(
    stone.x - 6, stone.y - 7, 3, stone.x, stone.y, STONE_RADIUS,
  );
  body.addColorStop(0, '#f2f5f7');
  body.addColorStop(0.55, '#b9c4cc');
  body.addColorStop(1, '#7e8d97');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(stone.x, stone.y, STONE_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(45,65,80,0.65)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Team ring and the handle, turned by the stone's spin.
  ctx.strokeStyle = team.colour;
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.arc(stone.x, stone.y, STONE_RADIUS - 4.5, 0, Math.PI * 2);
  ctx.stroke();
  ctx.save();
  ctx.translate(stone.x, stone.y);
  ctx.rotate(stone.spin);
  ctx.fillStyle = team.handle;
  roundRect(ctx, -10, -3.4, 20, 6.8, 3.4);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.beginPath();
  ctx.arc(0, 0, 3.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  if (highlighted) {
    ctx.strokeStyle = 'rgba(255,196,64,0.95)';
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.arc(stone.x, stone.y, STONE_RADIUS + 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawBrushTrail(ctx, stones) {
  // The gleaming streak the brush leaves: a polished ribbon that fades
  // behind the stone, widest and brightest where the sweeping is hardest.
  for (const stone of stones) {
    if (stone.trail.length < 2) continue;
    for (let i = 1; i < stone.trail.length; i++) {
      const a = stone.trail[i - 1];
      const b = stone.trail[i];
      ctx.strokeStyle = `rgba(64,168,232,${0.55 * b.life})`;
      ctx.lineWidth = 19 * b.life + 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.strokeStyle = `rgba(255,255,255,${0.95 * b.life})`;
      ctx.lineWidth = 8 * b.life + 2;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }
  ctx.lineCap = 'butt';
}

function drawSweeper(ctx, state, time) {
  const stone = state.stones.find((s) => s.id === state.currentStoneId);
  if (!stone || !stone.moving || stone.out) return;
  const speed = Math.hypot(stone.vx, stone.vy);
  if (speed < 25) return;
  const ux = stone.vx / speed;
  const uy = stone.vy / speed;
  const sweeping = state.sweeping;
  // The brush works just in front of the stone, scrubbing side to side.
  const scrub = sweeping ? Math.sin(time * 26) * 13 : Math.sin(time * 3) * 3;
  const brushX = stone.x + ux * (STONE_RADIUS + 15) + -uy * scrub;
  const brushY = stone.y + uy * (STONE_RADIUS + 15) + ux * scrub;
  const side = stone.x < SHEET.centreX ? -1 : 1;
  const sweeperX = brushX + side * 44;
  const sweeperY = brushY + 30;
  // Handle from the sweeper's hands to the brush head.
  ctx.strokeStyle = '#8a5a33';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(sweeperX, sweeperY - 8);
  ctx.lineTo(brushX, brushY);
  ctx.stroke();
  ctx.lineCap = 'butt';
  // Brush head.
  ctx.save();
  ctx.translate(brushX, brushY);
  ctx.rotate(Math.atan2(uy, ux));
  ctx.fillStyle = sweeping ? '#ffd34d' : '#c8a24d';
  roundRect(ctx, -5, -17, 10, 34, 4);
  ctx.fill();
  ctx.fillStyle = 'rgba(90,60,20,0.8)';
  for (let i = -14; i <= 14; i += 5) ctx.fillRect(4, i, 5, 2.4);
  ctx.restore();
  if (sweeping) {
    // Ice spray kicked up by hard sweeping.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 9; i++) {
      const a = time * 17 + i * 2.4;
      const d = 14 + ((i * 37 + Math.floor(time * 24)) % 20);
      ctx.beginPath();
      ctx.arc(brushX + Math.cos(a) * d, brushY + Math.sin(a) * d * 0.6, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // The sweeper: team jacket, head, sliding legs.
  const team = TEAMS[stone.team];
  ctx.strokeStyle = '#1d2c3d';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(sweeperX, sweeperY + 12);
  ctx.lineTo(sweeperX - 13, sweeperY + 34);
  ctx.moveTo(sweeperX, sweeperY + 12);
  ctx.lineTo(sweeperX + 15, sweeperY + 32);
  ctx.stroke();
  ctx.lineCap = 'butt';
  ctx.fillStyle = team.colour;
  roundRect(ctx, sweeperX - 13, sweeperY - 16, 26, 31, 9);
  ctx.fill();
  ctx.fillStyle = '#f2c49b';
  ctx.beginPath();
  ctx.arc(sweeperX, sweeperY - 25, 9.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = team.dark;
  ctx.beginPath();
  ctx.arc(sweeperX, sweeperY - 29, 9.5, Math.PI, Math.PI * 2);
  ctx.fill();
}

function drawAim(ctx, state, time) {
  if (state.phase !== 'aim') return;
  const power = state.charging ? state.power : 0.36;
  const speed = THROW.minSpeed + power * (THROW.maxSpeed - THROW.minSpeed);
  const points = previewPath(state.stones, {
    team: 0, aim: state.aim, speed, curl: state.curl,
  });
  for (let i = 1; i < points.length; i++) {
    const fade = 1 - i / points.length;
    ctx.fillStyle = `rgba(232,72,63,${0.25 + fade * 0.65})`;
    ctx.beginPath();
    ctx.arc(points[i].x, points[i].y, 3.4 * fade + 1.4, 0, Math.PI * 2);
    ctx.fill();
  }
  // The skip's broom at the far end marks the line the stone is aimed on.
  const broomX = SHEET.centreX + Math.tan(state.aim) * (SHEET.hackY - SHEET.houseY);
  ctx.strokeStyle = '#8a5a33';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(broomX + 30, SHEET.top + 8);
  ctx.lineTo(broomX, SHEET.top + 44);
  ctx.stroke();
  ctx.lineCap = 'butt';
  ctx.fillStyle = '#ffd34d';
  roundRect(ctx, broomX - 17, SHEET.top + 42, 34, 10, 4);
  ctx.fill();
  // Curl direction, shown beside the stone in the hack with a bend arrow.
  const curlLabel = state.curl > 0 ? 'curls right' : 'curls left';
  const labelX = SHEET.centreX + state.curl * 92;
  text(ctx, curlLabel, labelX, SHEET.hackY - 6, 15, '#a8231c', 'center', 900);
  ctx.strokeStyle = '#a8231c';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(SHEET.centreX + state.curl * 46, SHEET.hackY - 34, 22,
    state.curl > 0 ? Math.PI * 0.9 : Math.PI * 1.55,
    state.curl > 0 ? Math.PI * 1.45 : Math.PI * 2.1);
  ctx.stroke();
  // The stone in the hack, handle set for the chosen turn.
  const ready = {
    team: 0, x: SHEET.centreX, y: SHEET.hackY,
    spin: state.curl * 0.5 + Math.sin(time * 2) * 0.04,
  };
  drawStone(ctx, ready, true);
}

function drawPanel(ctx, state) {
  const x = 628;
  const w = 612;
  ctx.fillStyle = 'rgba(13,32,52,0.92)';
  roundRect(ctx, x, 34, w, 652, 18);
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,190,240,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  text(ctx, 'AURORA HOUSE CURLING', x + 28, 66, 27, '#eaf5ff', 'left', 900);
  text(ctx, `${state.difficulty.label} · ${state.endsTotal} ends · six stones each`,
    x + 28, 94, 15, '#9fc4e4');

  // End, hammer and score — the three things a skip checks at a glance.
  const endLabel = state.end > state.endsTotal
    ? 'EXTRA END'
    : `END ${state.end} OF ${state.endsTotal}`;
  ctx.fillStyle = '#173d5e';
  roundRect(ctx, x + 28, 112, 176, 44, 10);
  ctx.fill();
  text(ctx, endLabel, x + 116, 134, 19, '#ffe9a8', 'center', 900);
  const hammerTeam = TEAMS[state.hammer];
  ctx.fillStyle = hammerTeam.dark;
  roundRect(ctx, x + 216, 112, 196, 44, 10);
  ctx.fill();
  text(ctx, `HAMMER · ${hammerTeam.name.toUpperCase()}`, x + 314, 134, 16, '#ffffff', 'center', 900);
  ctx.fillStyle = '#173d5e';
  roundRect(ctx, x + 424, 112, 160, 44, 10);
  ctx.fill();
  text(ctx, `${state.score[0]} — ${state.score[1]}`, x + 504, 134, 24, '#ffffff', 'center', 900);

  // Scoreboard by end.
  const tableY = 176;
  text(ctx, 'TEAM', x + 28, tableY, 13, '#9fc4e4', 'left', 800);
  for (let e = 0; e < state.endsTotal; e++) {
    text(ctx, String(e + 1), x + 250 + e * 62, tableY, 13, '#9fc4e4', 'center', 800);
  }
  text(ctx, 'TOTAL', x + 540, tableY, 13, '#9fc4e4', 'center', 800);
  TEAMS.forEach((team, t) => {
    const y = tableY + 34 + t * 40;
    ctx.fillStyle = team.colour;
    ctx.beginPath();
    ctx.arc(x + 40, y, 11, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, team.name, x + 62, y, 19, '#ffffff', 'left', 800);
    if (state.hammer === t) text(ctx, 'hammer', x + 150, y + 1, 13, '#ffe9a8');
    for (let e = 0; e < state.endsTotal; e++) {
      const value = state.endScores[e] ? state.endScores[e][t] : null;
      const current = e === state.end - 1 && !state.endScores[e];
      text(ctx, value === null ? (current ? '·' : '–') : String(value),
        x + 250 + e * 62, y, 19, current ? '#ffe9a8' : '#d9ecfa', 'center', 800);
    }
    text(ctx, String(state.score[t]), x + 540, y, 22, '#ffffff', 'center', 900);
  });

  // Stones remaining this end, as pips.
  TEAMS.forEach((team, t) => {
    const y = 292 + t * 30;
    text(ctx, `${team.name} stones`, x + 28, y, 14, '#9fc4e4');
    for (let i = 0; i < 6; i++) {
      const left = i < state.stonesLeft[t];
      ctx.fillStyle = left ? team.colour : 'rgba(120,150,180,0.25)';
      ctx.beginPath();
      ctx.arc(x + 190 + i * 34, y, 11, 0, Math.PI * 2);
      ctx.fill();
      if (left) {
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath();
        ctx.arc(x + 190 + i * 34, y, 3.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (state.turnTeam === t && state.phase !== 'title') {
      text(ctx, 'throwing', x + 420, y, 14, '#ffe9a8', 'left', 800);
    }
  });

  // The call and the running commentary.
  ctx.fillStyle = 'rgba(23,61,94,0.85)';
  roundRect(ctx, x + 28, 356, w - 56, 92, 12);
  ctx.fill();
  text(ctx, state.callText || 'Reading the ice…', x + 48, 384, 21, '#ffffff', 'left', 800);
  wrapText(ctx, state.message || '', x + 48, 414, w - 96, 16, '#c8e2f5');

  // Power bar with the weights marked: guard, draw, takeout, peel.
  const barX = x + 28;
  const barY = 478;
  const barW = w - 56;
  text(ctx, 'WEIGHT', barX, barY - 18, 13, '#9fc4e4', 'left', 800);
  ctx.fillStyle = 'rgba(120,150,180,0.30)';
  roundRect(ctx, barX, barY, barW, 22, 8);
  ctx.fill();
  const zones = [
    [0.02, 0.20, 'GUARD'], [0.27, 0.44, 'DRAW'],
    [0.50, 0.68, 'TAKEOUT'], [0.84, 1.0, 'PEEL'],
  ];
  for (const [from, to, label] of zones) {
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(barX + from * barW, barY + 3, (to - from) * barW, 16);
    text(ctx, label, barX + ((from + to) / 2) * barW, barY + 36, 11, '#9fc4e4', 'center', 800);
  }
  if (state.phase === 'aim' || state.phase === 'sliding') {
    const power = state.phase === 'aim' && state.charging ? state.power : state.lastPower;
    if (power !== null && power !== undefined) {
      const grad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
      grad.addColorStop(0, '#57d9a3');
      grad.addColorStop(0.55, '#ffd34d');
      grad.addColorStop(1, '#e8483f');
      ctx.fillStyle = grad;
      roundRect(ctx, barX, barY, Math.max(10, power * barW), 22, 8);
      ctx.fill();
    }
  }

  // Controls, always visible so nobody has to guess.
  const help = [
    'Mouse / ← →  aim        Q / E  curl left / right',
    'Hold Space, release  throw at that weight',
    'Hold Space or mouse while it slides  SWEEP!',
    'Sweeping: stone goes farther, curls less',
    '1 / 2 / 3 difficulty · M sound · R new match',
  ];
  help.forEach((line, i) => {
    text(ctx, line, x + 28, 548 + i * 27, 15.5, i === 2 ? '#ffe9a8' : '#a9cbe6', 'left', i === 2 ? 800 : 600);
  });
}

function wrapText(ctx, value, x, y, maxWidth, size, colour) {
  ctx.font = `600 ${size}px ${FONT}`;
  ctx.fillStyle = colour;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const words = value.split(' ');
  let line = '';
  let lineY = y;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, lineY);
      line = word;
      lineY += size + 5;
    } else {
      line = trial;
    }
  }
  if (line) ctx.fillText(line, x, lineY);
}

function drawOverlay(ctx, state, time) {
  if (state.phase === 'title') {
    ctx.fillStyle = 'rgba(6,18,32,0.72)';
    ctx.fillRect(0, 0, STAGE.width, STAGE.height);
    text(ctx, 'AURORA HOUSE', 640, 196, 74, '#ffffff', 'center', 900);
    text(ctx, 'C U R L I N G', 640, 262, 54, '#7fe3c0', 'center', 900);
    text(ctx, 'Four ends against Vera the Glacier skip. Six stones each, hammer to the loser.',
      640, 330, 20, '#d9ecfa', 'center');
    text(ctx, 'Aim with the mouse, choose your curl, hold and release to throw —',
      640, 368, 20, '#d9ecfa', 'center');
    text(ctx, 'then sweep it home. Closest stone to the button scores.',
      640, 398, 20, '#d9ecfa', 'center');
    const pulse = 0.75 + Math.sin(time * 3.2) * 0.25;
    ctx.fillStyle = `rgba(232,72,63,${pulse})`;
    roundRect(ctx, 470, 446, 340, 58, 14);
    ctx.fill();
    text(ctx, 'PRESS ENTER TO PLAY', 640, 476, 22, '#ffffff', 'center', 900);
    text(ctx, '1 Club night · 2 Pro tour · 3 Olympian      M sound on/off',
      640, 548, 17, '#9fc4e4', 'center');
    return;
  }
  if (state.phase === 'end-score' || state.phase === 'match-over') {
    ctx.fillStyle = 'rgba(6,18,32,0.62)';
    roundRect(ctx, 96, 238, 438, 218, 18);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,211,77,0.8)';
    ctx.lineWidth = 2;
    ctx.stroke();
    const lines = state.overlayLines || [];
    lines.forEach((line, i) => {
      text(ctx, line.text, 315, 282 + i * 40, line.size || 22,
        line.colour || '#ffffff', 'center', line.weight || 800);
    });
    if (state.phase === 'match-over') {
      text(ctx, 'Press R for a rematch', 315, 430, 16, '#9fc4e4', 'center');
    }
  }
  if (state.sweepCallUntil && time < state.sweepCallUntil) {
    // The skip's shout, big over the sheet.
    ctx.save();
    ctx.translate(315, 470);
    ctx.rotate(-0.04);
    text(ctx, 'SWEEP!  HARD!', 0, 0, 44, '#ffd34d', 'center', 900);
    ctx.restore();
  }
}

export function drawScene(ctx, state, time) {
  drawArena(ctx, time);
  drawSheet(ctx);
  drawBrushTrail(ctx, state.stones);
  const counting = new Set(state.countingIds || []);
  const sorted = [...state.stones].filter((s) => !s.out)
    .sort((a, b) => a.y - b.y);
  for (const stone of sorted) drawStone(ctx, stone, counting.has(stone.id));
  drawAim(ctx, state, time);
  drawSweeper(ctx, state, time);
  // Shot stone marker: a small flag on whoever is lying shot.
  const inPlay = state.stones.filter((s) => !s.out && inHouse(s));
  if (inPlay.length && state.phase !== 'title') {
    const shot = inPlay.reduce((best, s) =>
      distanceToButton(s) < distanceToButton(best) ? s : best);
    text(ctx, 'SHOT', shot.x, shot.y - STONE_RADIUS - 13, 11,
      TEAMS[shot.team].dark, 'center', 900);
  }
  drawPanel(ctx, state);
  drawOverlay(ctx, state, time);
}
