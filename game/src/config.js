// Aurora House Curling — shared constants for the sheet, the stones and the match.
//
// The sheet is drawn from above, the way a skip reads it from the far end:
// the house at the top, the hack the stone is delivered from at the bottom.
// Every distance is in logical canvas pixels on a 1280x720 stage, so the
// physics, the renderer and the AI all agree on where things are.

export const STAGE = { width: 1280, height: 720 };

// The ice. `left`/`right` are the side lines a stone must stay inside,
// `back` is the back line behind the house, `hog` is the far hog line a
// delivered stone must cross to stay in play, and `hack` is where every
// delivery starts.
export const SHEET = {
  left: 72,
  right: 558,
  top: 34,
  bottom: 686,
  centreX: 315,
  houseY: 152,
  houseRadii: [110, 74, 38, 13], // twelve-foot, eight-foot, four-foot, button
  teeY: 152,
  backY: 42,
  hogY: 292,
  nearHogY: 548,
  hackY: 632,
};

export const STONE_RADIUS = 17;
export const STONES_PER_END = 6;
export const ENDS_IN_MATCH = 4;

// Ice physics. Friction is a constant deceleration; sweeping warms the ice
// in front of the stone, so it travels farther and curls less. Curl is a
// sideways acceleration that grows as the stone slows, which is why a draw
// bends most in its last metres — exactly when the sweepers matter.
export const ICE = {
  friction: 96, // px/s^2, unswept
  sweptFriction: 80, // px/s^2 while the brush is working
  curl: 17, // px/s^2 of sideways bend at low speed, unswept
  sweptCurl: 9,
  restitution: 0.92, // stone-on-stone bounce; granite is lively, not rubber
  stopSpeed: 7, // below this a stone is at rest
};

// A delivery: aim is an angle from straight up the sheet, power maps to a
// release speed. Draw weight to the button sits near the middle of the bar;
// the top of the bar is a peel-weight takeout.
export const THROW = {
  minSpeed: 190,
  maxSpeed: 520,
  maxAim: 0.30, // radians either side of centre
  chargeSeconds: 1.35, // hold to fill the power bar
};

export const TEAMS = [
  {
    id: 'aurora',
    name: 'Aurora',
    skip: 'You, the skip',
    colour: '#e8483f',
    dark: '#a8231c',
    light: '#ff8a7a',
    handle: '#c22e24',
  },
  {
    id: 'glacier',
    name: 'Glacier',
    skip: 'Vera the Glacier skip',
    colour: '#2e7fd9',
    dark: '#175a9e',
    light: '#8fc6ff',
    handle: '#1d64b4',
  },
];

// How straight Vera throws. `aimError` is the standard deviation of her
// release angle, `speedError` of her weight, both shrinking as she gets
// serious. She also calls a smarter shot on the higher settings.
export const DIFFICULTIES = [
  { id: 'club', label: 'Club night', aimError: 0.020, speedError: 0.055, smart: 0.35 },
  { id: 'pro', label: 'Pro tour', aimError: 0.011, speedError: 0.032, smart: 0.7 },
  { id: 'olympian', label: 'Olympian', aimError: 0.006, speedError: 0.018, smart: 1 },
];

// The calls a skip can make, shown on screen so the player learns the
// language of the game while playing it.
export const CALLS = {
  draw: 'Draw to the button',
  guard: 'Guard the house',
  takeout: 'Take out the shot stone',
  freeze: 'Freeze to the shot stone',
  raise: 'Raise the guard in',
  peel: 'Peel the guard away',
};
