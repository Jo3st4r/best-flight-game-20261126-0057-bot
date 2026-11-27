// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. A sunset sky, low sun and mesa silhouettes, then the canyon itself: nested
// tunnel slices that recede to the horizon, a sandy floor with a scrolling centre line,
// glowing rings ahead, and the jet at the bottom with its instruments lit. Text that
// holds a number is rebuilt only when the number changes, so a frame allocates nothing.
import { FIELD, FONT, LIVES, PALETTE, RING, SLICES, VIEW_DEPTH } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

/** Perspective: a cross-section unit at depth z spans this many screen pixels. */
const FOCAL = 420;
const Z0 = 60;
function scaleAt(z) {
  return FOCAL / (z + Z0);
}
function projectX(u, z) {
  return FIELD.width / 2 + u * scaleAt(z) * 190;
}
function projectY(v, z) {
  return FIELD.horizonY + v * scaleAt(z) * 130;
}

function hexToRgb(color) {
  if (color.startsWith('rgb')) return color.slice(4, -1).split(',').map(Number);
  return [parseInt(color.slice(1, 3), 16), parseInt(color.slice(3, 5), 16), parseInt(color.slice(5, 7), 16)];
}
function mix(a, b, t) {
  const ca = hexToRgb(a);
  const cb = hexToRgb(b);
  return `rgb(${Math.round(ca[0] + (cb[0] - ca[0]) * t)},${Math.round(ca[1] + (cb[1] - ca[1]) * t)},${Math.round(ca[2] + (cb[2] - ca[2]) * t)})`;
}

/** Rock and floor shades per slice, far (dark) to near (sunlit). */
const ROCK_SHADES = [];
const FLOOR_SHADES = [];
for (let index = 0; index < SLICES; index += 1) {
  const t = index / (SLICES - 1);
  ROCK_SHADES.push(mix(PALETTE.rockFar, PALETTE.rockNear, t));
  FLOOR_SHADES.push(mix(PALETTE.floorFar, PALETTE.floorNear, t));
}
/** One vertical gradient per shade: shadowed at the top of the frame, sunlit at the bottom. */
const rockGradients = [];
function rockGradient(context, shade) {
  if (rockGradients[shade] === undefined) {
    const gradient = context.createLinearGradient(0, 0, 0, FIELD.height);
    gradient.addColorStop(0, mix(ROCK_SHADES[shade], '#2a0e1e', 0.35));
    gradient.addColorStop(0.5, ROCK_SHADES[shade]);
    gradient.addColorStop(1, mix(ROCK_SHADES[shade], '#ffd98a', 0.25));
    rockGradients[shade] = gradient;
  }
  return rockGradients[shade];
}

/** The gap at depth z, interpolated between the two gates that bracket it. */
function gapAt(gates, z) {
  let index = 0;
  while (index < gates.length - 1 && gates[index + 1].z <= z) index += 1;
  const near = gates[index];
  const far = gates[Math.min(index + 1, gates.length - 1)];
  const span = far.z - near.z || 1;
  const t = Math.min(1, Math.max(0, (z - near.z) / span));
  return {
    cx: near.cx + (far.cx - near.cx) * t,
    cy: near.cy + (far.cy - near.cy) * t,
    hw: near.hw + (far.hw - near.hw) * t,
    hh: near.hh + (far.hh - near.hh) * t,
  };
}

/** The opening rectangle of the gap at depth z, in screen pixels. */
function openingRect(gap, z) {
  const left = projectX(gap.cx - gap.hw, z);
  const top = projectY(gap.cy - gap.hh, z);
  return {
    left,
    top,
    right: projectX(gap.cx + gap.hw, z),
    bottom: projectY(gap.cy + gap.hh, z),
    floorY: projectY(gap.cy + gap.hh * 0.58, z),
    centreX: projectX(gap.cx, z),
  };
}

const PANEL = { width: 640, top: 150, line: 32, bottom: 72 };

function cachedLabel(prefix) {
  let value = null;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

function fmt(number) {
  return Math.floor(number).toLocaleString('en-US');
}

/** Flat-topped mesas along the horizon; their bases sit just below the horizon line. */
const MESAS_FAR = [
  { x: -80, w: 260, h: 46 },
  { x: 210, w: 180, h: 30 },
  { x: 430, w: 320, h: 58 },
  { x: 790, w: 200, h: 36 },
  { x: 1020, w: 300, h: 52 },
];
const MESAS_NEAR = [
  { x: -40, w: 340, h: 30 },
  { x: 330, w: 260, h: 44 },
  { x: 640, w: 300, h: 26 },
  { x: 980, w: 360, h: 38 },
];

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const altLabel = cachedLabel('ALT ');
  const spdLabel = cachedLabel('SPD ');
  const hdgLabel = cachedLabel('HDG ');
  const scoreLabel = cachedLabel('SCORE ');
  const ringsLabel = cachedLabel('RINGS ');
  const finalLabel = cachedLabel('SCORE ');
  const ringsFinalLabel = cachedLabel('RINGS ');
  const bestLabel = cachedLabel('BEST ');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  /** Lit instruments: a dim pass under a bright one, so the digits glow without shadowBlur. */
  function litText(value, x, y, size, color, align) {
    context.globalAlpha = 0.35;
    text(value, x + 1, y + 1, size, color, align);
    context.globalAlpha = 1;
    text(value, x, y, size, color, align);
  }

  function drawSky(state) {
    const gradient = context.createLinearGradient(0, 0, 0, FIELD.horizonY + 40);
    gradient.addColorStop(0, PALETTE.skyTop);
    gradient.addColorStop(0.55, PALETTE.skyMid);
    gradient.addColorStop(0.85, PALETTE.skyLow);
    gradient.addColorStop(1, PALETTE.horizon);
    context.fillStyle = gradient;
    context.fillRect(0, 0, FIELD.width, FIELD.horizonY + 40);
    // Mesas, far layer then near, shifting a little as the jet steers (parallax).
    for (const layer of [
      { mesas: MESAS_FAR, color: PALETTE.mesaFar, shift: 18 },
      { mesas: MESAS_NEAR, color: PALETTE.mesaNear, shift: 42 },
    ]) {
      context.fillStyle = layer.color;
      for (const mesa of layer.mesas) {
        const x = mesa.x - state.jet.x * layer.shift;
        context.fillRect(x, FIELD.horizonY - mesa.h, mesa.w, mesa.h + 60);
      }
    }
    // The low sun, drawn over the ridges and centred on the far opening, so it glows
    // through the canyon instead of hiding behind a wall.
    const sunX = 640;
    const sunY = 292;
    context.globalAlpha = 0.16;
    context.fillStyle = PALETTE.sun;
    context.beginPath();
    context.arc(sunX, sunY, 96, 0, Math.PI * 2);
    context.fill();
    context.globalAlpha = 0.35;
    context.beginPath();
    context.arc(sunX, sunY, 66, 0, Math.PI * 2);
    context.fill();
    context.globalAlpha = 1;
    context.fillStyle = PALETTE.sunCore;
    context.beginPath();
    context.arc(sunX, sunY, 44, 0, Math.PI * 2);
    context.fill();
  }

  function drawCanyon(state) {
    const gates = state.gates;
    const rects = [];
    for (let index = 0; index < SLICES; index += 1) {
      const z = (VIEW_DEPTH * index) / (SLICES - 1);
      rects.push(openingRect(gapAt(gates, z), z));
    }
    // Far to near: each slice paints the rock ring between its opening and the next
    // slice's (larger) opening, its floor band, and its strata edge. rects[0] is the
    // nearest slice, so its shade is the last (sunlit) entry of the shade tables.
    for (let index = SLICES - 1; index >= 0; index -= 1) {
      const shade = SLICES - 1 - index;
      const inner = rects[index];
      const outer = index === 0 ? { left: -80, top: -80, right: FIELD.width + 80, bottom: FIELD.height + 80 } : rects[index - 1];
      context.fillStyle = rockGradient(context, shade);
      context.beginPath();
      context.rect(outer.left, outer.top, outer.right - outer.left, outer.bottom - outer.top);
      context.rect(inner.left, inner.top, inner.right - inner.left, inner.bottom - inner.top);
      context.fill('evenodd');
      // The canyon floor: the bottom band of this opening, sunlit sand.
      context.fillStyle = FLOOR_SHADES[shade];
      context.fillRect(inner.left, inner.floorY, inner.right - inner.left, inner.bottom - inner.floorY);
      // Strata: two receding bands across the side walls only — a line drawn across
      // the opening would float in the air, so each band is two short segments, one
      // on the left wall and one on the right.
      context.globalAlpha = 0.4;
      context.strokeStyle = mix(PALETTE.rockEdge, '#f7d38a', 0.4);
      context.lineWidth = 3;
      const height = inner.bottom - inner.top;
      for (const fraction of [0.3, 0.7]) {
        const y = inner.top + height * fraction;
        context.beginPath();
        context.moveTo(outer.left, y);
        context.lineTo(inner.left, y);
        context.moveTo(inner.right, y);
        context.lineTo(outer.right, y);
        context.stroke();
      }
      context.globalAlpha = 1;
    }
    // The floor's centre line, scrolling toward the jet as distance grows.
    context.strokeStyle = PALETTE.floorLine;
    context.globalAlpha = 0.75;
    context.lineWidth = 4;
    context.setLineDash([22, 26]);
    context.lineDashOffset = -((state.dist * 3) % 34);
    context.beginPath();
    for (let index = SLICES - 1; index >= 0; index -= 1) {
      const rect = rects[index];
      if (index === SLICES - 1) context.moveTo(rect.centreX, rect.floorY);
      else context.lineTo(rect.centreX, rect.floorY);
    }
    context.stroke();
    context.setLineDash([]);
    context.globalAlpha = 1;
  }

  function drawRings(state) {
    const radius = Math.max(RING.minRadius, RING.radius - RING.radiusPerLevel * (state.level - 1));
    const rings = [];
    for (let index = 0; index < state.gates.length; index += 1) {
      const gate = state.gates[index];
      if (gate.ring && !gate.passed && gate.z > -20 && gate.z < VIEW_DEPTH) rings.push(gate);
    }
    // Far to near, so a near ring overlaps a far one.
    rings.sort((a, b) => b.z - a.z);
    for (const gate of rings) {
      const s = scaleAt(gate.z);
      const x = projectX(gate.rx, gate.z);
      const y = projectY(gate.ry, gate.z);
      const r = radius * s * 160;
      if (r < 2) continue;
      context.lineWidth = Math.max(2, r * 0.26);
      context.globalAlpha = 0.22;
      context.strokeStyle = PALETTE.ringGlow;
      context.beginPath();
      context.ellipse(x, y, r, r * 0.82, 0, 0, Math.PI * 2);
      context.stroke();
      context.globalAlpha = 1;
      context.lineWidth = Math.max(2, r * 0.09);
      context.strokeStyle = PALETTE.ring;
      context.beginPath();
      context.ellipse(x, y, r, r * 0.82, 0, 0, Math.PI * 2);
      context.stroke();
      context.lineWidth = Math.max(1, r * 0.03);
      context.strokeStyle = PALETTE.ringHot;
      context.beginPath();
      context.ellipse(x, y, r, r * 0.82, 0, 0, Math.PI * 2);
      context.stroke();
    }
  }

  function drawJet(state) {
    const jet = state.jet;
    // Blink while invulnerable after a wall scrape: hidden on every other tenth of a second.
    if (jet.invulnerable > 0 && Math.floor(jet.invulnerable * 10) % 2 === 0) return;
    const x = FIELD.width / 2 + jet.x * 175;
    const y = 440 + jet.y * 100;
    const bank = Math.max(-0.5, Math.min(0.5, jet.vx * 0.28));
    const stretch = 1 + ((state.speed - 90) / 60) * 0.06;
    context.save();
    context.translate(x, y);
    context.rotate(bank);
    context.scale(stretch, stretch);
    // Engine flames: two flickering triangles, the flicker driven by sim time alone.
    const flicker = Math.sin(state.elapsed * 37) * 5 + (state.boost ? 16 : 0);
    for (const side of [-1, 1]) {
      context.fillStyle = PALETTE.flame;
      context.beginPath();
      context.moveTo(side * 9 - 5, 28);
      context.lineTo(side * 9 + 5, 28);
      context.lineTo(side * 9, 52 + flicker);
      context.closePath();
      context.fill();
      context.fillStyle = PALETTE.flameCore;
      context.beginPath();
      context.moveTo(side * 9 - 2.5, 28);
      context.lineTo(side * 9 + 2.5, 28);
      context.lineTo(side * 9, 44 + flicker * 0.7);
      context.closePath();
      context.fill();
    }
    // Swept wings.
    context.fillStyle = '#2e3648';
    for (const side of [-1, 1]) {
      context.beginPath();
      context.moveTo(side * 8, -8);
      context.lineTo(side * 66, 22);
      context.lineTo(side * 58, 30);
      context.lineTo(side * 10, 18);
      context.closePath();
      context.fill();
    }
    // Fuselage: a dart from nose to tail, rim-lit on the sun side.
    context.fillStyle = PALETTE.jetBody;
    context.beginPath();
    context.moveTo(0, -62);
    context.quadraticCurveTo(11, -22, 15, 16);
    context.lineTo(17, 32);
    context.lineTo(0, 25);
    context.lineTo(-17, 32);
    context.lineTo(-15, 16);
    context.quadraticCurveTo(-11, -22, 0, -62);
    context.closePath();
    context.fill();
    context.strokeStyle = PALETTE.jetRim;
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(0, -62);
    context.quadraticCurveTo(11, -22, 15, 16);
    context.lineTo(17, 32);
    context.stroke();
    // Twin tail fins and the cockpit glint.
    context.fillStyle = PALETTE.jetBody;
    for (const side of [-1, 1]) {
      context.beginPath();
      context.moveTo(side * 7, 8);
      context.lineTo(side * 13, -14);
      context.lineTo(side * 16, 12);
      context.closePath();
      context.fill();
    }
    context.fillStyle = PALETTE.jetGlass;
    context.beginPath();
    context.ellipse(0, -30, 4.5, 10, 0, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawSpeedLines(state) {
    if (!state.boost) return;
    context.strokeStyle = '#ffffff';
    context.globalAlpha = 0.16;
    context.lineWidth = 2;
    for (let index = 0; index < 8; index += 1) {
      const angle = (index * Math.PI) / 4 + 0.4;
      const r0 = 330 + ((state.elapsed * 620 + index * 173) % 260);
      const r1 = r0 + 70;
      context.beginPath();
      context.moveTo(FIELD.width / 2 + Math.cos(angle) * r0, 380 + Math.sin(angle) * r0 * 0.7);
      context.lineTo(FIELD.width / 2 + Math.cos(angle) * r1, 380 + Math.sin(angle) * r1 * 0.7);
      context.stroke();
    }
    context.globalAlpha = 1;
  }

  function drawHud(state) {
    context.textBaseline = 'top';
    const alt = 1200 + state.jet.y * 700;
    const knots = Math.round(state.speed * 3.2);
    const heading = Math.round((270 + state.jet.x * 8 + state.gates[0].cx * 10 + 360) % 360);
    litText(altLabel(`${fmt(alt)} FT`), 24, 18, 26, PALETTE.hud, 'left');
    litText(spdLabel(`${knots} KT`), 24, 52, 26, PALETTE.hud, 'left');
    litText(hdgLabel(`${heading}°`), FIELD.width / 2, 18, 26, PALETTE.hud, 'center');
    litText(scoreLabel(fmt(state.score)), FIELD.width - 24, 18, 26, PALETTE.hud, 'right');
    litText(ringsLabel(`${state.ringsHit}/12`), FIELD.width - 24, 52, 26, PALETTE.hud, 'right');
    // Lives: little jets, gold while alive.
    for (let life = 0; life < LIVES; life += 1) {
      const x = FIELD.width - 24 - (LIVES - life) * 30;
      const y = 96;
      context.fillStyle = life < state.lives ? PALETTE.gold : '#3a2c22';
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x + 8, y + 16);
      context.lineTo(x, y + 12);
      context.lineTo(x - 8, y + 16);
      context.closePath();
      context.fill();
    }
    // Afterburner lamp, lit while boosting.
    context.globalAlpha = state.boost ? 1 : 0.35;
    context.fillStyle = PALETTE.gold;
    context.fillRect(FIELD.width / 2 - 90, FIELD.height - 34, 180, 10);
    context.globalAlpha = 1;
    text('AFTERBURNER', FIELD.width / 2, FIELD.height - 62, 16, state.boost ? PALETTE.gold : PALETTE.hudDim, 'center');
    if (state.combo >= 2) {
      litText(`COMBO ×${state.combo}`, FIELD.width / 2, 92, 30, PALETTE.gold, 'center');
    }
  }

  function drawPanel(title, lines, prompt, titleColor) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.globalAlpha = 0.92;
    context.fillRect(x, y, PANEL.width, height);
    context.globalAlpha = 1;
    context.strokeStyle = PALETTE.rockEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 76, 46, titleColor, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 21, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 38, 23, PALETTE.gold, 'center');
  }

  const TITLE_LINES = [
    '12 rings · 1 canyon · 0 room to miss',
    'Thread every ring through the sunset gap.',
    '← → or A D steer · ↑ ↓ or W S climb and dive',
    'Hold SHIFT or SPACE for the afterburner · P pauses',
    '',
  ];
  const PAUSED_LINES = ['The canyon will wait for you.'];

  /** Paint one frame: sky, canyon, rings, jet, speed lines, then HUD or a panel. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    // Camera shake after a wall scrape, driven by sim time alone.
    const shakeX = state.shake > 0 ? Math.sin(state.elapsed * 91) * state.shake * 10 : 0;
    const shakeY = state.shake > 0 ? Math.cos(state.elapsed * 83) * state.shake * 8 : 0;
    context.setTransform(view.scale, 0, 0, view.scale, view.x + shakeX * view.scale, view.y + shakeY * view.scale);
    drawSky(state);
    drawCanyon(state);
    drawRings(state);
    drawJet(state);
    drawSpeedLines(state);
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[4] = bestLabel(fmt(best));
      drawPanel('CANYON RUN', TITLE_LINES, 'Press SPACE or click to fly', PALETTE.text);
      return;
    }
    drawHud(state);
    if (screen === SCREEN_PAUSED) {
      drawPanel('Paused', PAUSED_LINES, 'Press P to resume', PALETTE.text);
    } else if (screen === SCREEN_OVER) {
      const cleared = state.cleared;
      const lines = ['', ''];
      lines[0] = finalLabel(fmt(state.score));
      lines[1] = `${ringsFinalLabel(`${state.ringsHit}/12`)}   ${bestLabel(fmt(best))}`;
      drawPanel(
        cleared ? 'CANYON CLEARED!' : 'JET DOWN',
        lines,
        'Press SPACE or click to fly again',
        cleared ? PALETTE.gold : PALETTE.danger,
      );
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
