// Board presets. Origin = front-left corner of the PCB seen from above, x along the length (L),
// y along the width (W). Sides: S = front (y=0), N = back (y=W), W = left (x=0), E = right (x=L).
//
// holes: mounting holes { x, y, d } (d = hole diameter). No holes -> the board sits in corner clips.
// ports: { name, side, at, w, h, z?, out?, shape? }
//   at  = centre along the side (x for S/N, y for W/E)
//   w,h = connector width and height (h above the PCB top; z = bottom offset above the PCB top)
//   shape 'round' uses w as the diameter, centred at z + w/2
//   out = how far the connector sticks out past the PCB edge
// tall  = tallest component above the PCB; below = pins/parts under the PCB.
//
// Dimensions are taken from the makers' published mechanical drawings and rounded to 0.1 mm.
// Every preset still needs a test print before it is trusted.
export const BOARDS = {
  uno: {
    name: 'Arduino Uno R3 / R4', L: 68.6, W: 53.3, tall: 11.0, below: 2.5,
    holes: [{ x: 14.0, y: 2.5, d: 3.2 }, { x: 15.3, y: 50.7, d: 3.2 }, { x: 66.1, y: 7.6, d: 3.2 }, { x: 66.1, y: 35.5, d: 3.2 }],
    ports: [
      { name: 'USB', side: 'W', at: 44.1, w: 12.0, h: 10.9, out: 6.3 },
      { name: 'PWR', side: 'W', at: 7.7, w: 9.0, h: 11.0, out: 1.8 },
    ],
  },
  nano: {
    name: 'Arduino Nano', L: 43.2, W: 18.0, tall: 4.5, below: 2.5, holes: [],
    ports: [{ name: 'USB', side: 'W', at: 9.0, w: 7.8, h: 4.0, out: 1.5 }],
  },
  esp32: {
    name: 'ESP32 DevKitC (38-pin)', L: 54.4, W: 27.9, tall: 5.0, below: 2.5, holes: [],
    ports: [{ name: 'USB', side: 'W', at: 13.95, w: 8.0, h: 3.2, out: 1.0 }],
  },
  pi4: {
    name: 'Raspberry Pi 4 Model B', L: 85.0, W: 56.0, tall: 16.0, below: 1.5,
    holes: [{ x: 3.5, y: 3.5, d: 2.7 }, { x: 61.5, y: 3.5, d: 2.7 }, { x: 3.5, y: 52.5, d: 2.7 }, { x: 61.5, y: 52.5, d: 2.7 }],
    ports: [
      { name: 'PWR', side: 'S', at: 11.2, w: 9.0, h: 3.3, out: 1.0 },
      { name: 'HDMI0', side: 'S', at: 26.0, w: 7.2, h: 3.2, out: 1.0 },
      { name: 'HDMI1', side: 'S', at: 39.5, w: 7.2, h: 3.2, out: 1.0 },
      { name: 'AUDIO', side: 'S', at: 54.0, w: 6.0, h: 6.0, out: 1.0, shape: 'round' },
      { name: 'USB2', side: 'E', at: 9.0, w: 13.2, h: 15.6, out: 2.5 },
      { name: 'USB3', side: 'E', at: 27.0, w: 13.2, h: 15.6, out: 2.5 },
      { name: 'LAN', side: 'E', at: 45.75, w: 16.0, h: 13.6, out: 2.5 },
    ],
  },
  pi5: {
    name: 'Raspberry Pi 5', L: 85.0, W: 56.0, tall: 16.0, below: 1.5,
    holes: [{ x: 3.5, y: 3.5, d: 2.7 }, { x: 61.5, y: 3.5, d: 2.7 }, { x: 3.5, y: 52.5, d: 2.7 }, { x: 61.5, y: 52.5, d: 2.7 }],
    ports: [
      { name: 'PWR', side: 'S', at: 11.2, w: 9.0, h: 3.3, out: 1.0 },
      { name: 'HDMI0', side: 'S', at: 25.8, w: 7.2, h: 3.2, out: 1.0 },
      { name: 'HDMI1', side: 'S', at: 39.2, w: 7.2, h: 3.2, out: 1.0 },
      { name: 'LAN', side: 'E', at: 10.2, w: 16.0, h: 13.6, out: 2.5 },
      { name: 'USB3', side: 'E', at: 29.1, w: 13.2, h: 15.6, out: 2.5 },
      { name: 'USB2', side: 'E', at: 47.0, w: 13.2, h: 15.6, out: 2.5 },
    ],
  },
  zero2: {
    name: 'Raspberry Pi Zero 2 W', L: 65.0, W: 30.0, tall: 3.6, below: 1.5,
    holes: [{ x: 3.5, y: 3.5, d: 2.75 }, { x: 61.5, y: 3.5, d: 2.75 }, { x: 3.5, y: 26.5, d: 2.75 }, { x: 61.5, y: 26.5, d: 2.75 }],
    ports: [
      { name: 'HDMI', side: 'S', at: 12.4, w: 11.2, h: 3.5, out: 0.5 },
      { name: 'USB', side: 'S', at: 41.4, w: 8.0, h: 3.0, out: 0.8 },
      { name: 'PWR', side: 'S', at: 54.0, w: 8.0, h: 3.0, out: 0.8 },
    ],
  },
  pico: {
    name: 'Raspberry Pi Pico / Pico W', L: 51.0, W: 21.0, tall: 3.2, below: 2.5,
    holes: [{ x: 2.0, y: 4.8, d: 2.1 }, { x: 2.0, y: 16.2, d: 2.1 }, { x: 49.0, y: 4.8, d: 2.1 }, { x: 49.0, y: 16.2, d: 2.1 }],
    ports: [{ name: 'USB', side: 'W', at: 10.5, w: 8.0, h: 3.0, out: 1.3 }],
  },
  custom: {
    name: 'Custom board…', L: 60, W: 40, tall: 10, below: 2, holes: [], ports: [], custom: true,
  },
};

/** Resolves the chosen board, applying the custom board fields. */
export function boardFor(cfg) {
  const b = BOARDS[cfg.board] || BOARDS.uno;
  if (!b.custom) return b;
  const c = cfg.custom;
  const holes = [];
  if (c.holeD > 0) {
    const i = c.holeInset;
    for (const [x, y] of [[i, i], [c.L - i, i], [i, c.W - i], [c.L - i, c.W - i]]) holes.push({ x, y, d: c.holeD });
  }
  return { ...b, L: c.L, W: c.W, tall: c.tall, below: 2, holes };
}

/** Panel parts a user can click onto a wall or the lid. Sizes are the hole to cut. */
export const CUTOUTS = {
  led5: { name: 'LED 5 mm', shape: 'round', w: 5.2, label: 'LED' },
  led3: { name: 'LED 3 mm', shape: 'round', w: 3.2, label: 'LED' },
  btn12: { name: 'Push button 12 mm', shape: 'round', w: 12.2, label: '' },
  btn16: { name: 'Push button 16 mm', shape: 'round', w: 16.2, label: '' },
  toggle: { name: 'Toggle switch (M6)', shape: 'round', w: 6.4, label: 'ON' },
  rocker: { name: 'Rocker switch 19×13', shape: 'rect', w: 19.2, h: 13.0, label: 'POWER' },
  dcjack: { name: 'DC jack panel mount (M8)', shape: 'round', w: 8.2, label: 'DC' },
  usbc: { name: 'USB-C panel slot', shape: 'rect', w: 9.6, h: 3.8, label: 'USB-C' },
  pg7: { name: 'PG7 cable gland', shape: 'round', w: 12.7, label: '' },
  pg9: { name: 'PG9 cable gland', shape: 'round', w: 15.4, label: '' },
  oled096: { name: 'OLED 0.96" window', shape: 'rect', w: 23.0, h: 12.0, label: '' },
  hole: { name: 'Round hole (custom)', shape: 'round', w: 6.0, label: '', custom: true },
  slot: { name: 'Rectangle (custom)', shape: 'rect', w: 10.0, h: 6.0, label: '', custom: true },
};
