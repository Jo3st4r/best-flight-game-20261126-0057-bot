// The game's rules and state, with no drawing and no browser in it: the jet, the canyon
// gates ahead of it, the rings, the walls, score, lives and level. step() advances one
// fixed step and returns what happened as bit flags, so the caller can react without the
// world knowing about screens or sound. Nothing here allocates after createWorld returns.
//
// The canyon is a cross-section the jet flies through: each gate ahead has a centre (cx, cy)
// and a half-size (hw, hh) in normalised units, and the jet's (x, y) must stay inside the
// gap at the jet's plane or it scrapes the wall. Gates drift by a seeded random walk, and
// the gap tightens as the run goes on. Every fourth gate carries a ring; threading the
// twelfth ring ends the run.
import {
  CLEAR_MIN_RINGS,
  FIELD,
  JET,
  LEVEL,
  LIVES,
  NODE_SPACING,
  NODES_AHEAD,
  RING,
  RING_EVERY,
  RINGS_TOTAL,
  WALL,
} from './config.js';

export const EVENT_HIT = 1;
export const EVENT_RING = 2;
export const EVENT_MISS = 4;
export const EVENT_OVER = 8;
export const EVENT_CLEAR = 16;

export function createWorld(random) {
  const jet = { x: 0, y: 0, vx: 0, vy: 0, invulnerable: 0 };
  const gates = [];
  for (let index = 0; index < NODES_AHEAD; index += 1) {
    gates.push({ z: 0, cx: 0, cy: 0, hw: 0.9, hh: 0.75, ring: false, ringId: 0, passed: false });
  }
  const state = {
    jet,
    gates,
    speed: JET.cruise,
    dist: 0,
    elapsed: 0,
    score: 0,
    rings: 0,
    ringsHit: 0,
    combo: 0,
    lives: LIVES,
    level: 1,
    gateCount: 0,
    shake: 0,
    boost: false,
    over: false,
    cleared: false,
  };

  /** Gap half-size at this level: the canyon tightens as the run goes on. */
  function gapSize() {
    return {
      hw: Math.max(0.62, 0.9 - 0.03 * (state.level - 1)),
      hh: Math.max(0.55, 0.75 - 0.025 * (state.level - 1)),
    };
  }

  function ringRadius() {
    return Math.max(RING.minRadius, RING.radius - RING.radiusPerLevel * (state.level - 1));
  }

  /** Lay a fresh gate at the far end, continuing the random walk from the last one. */
  function layGate(gate, z, previous) {
    const size = gapSize();
    const drift = 0.09 + 0.015 * (state.level - 1);
    gate.z = z;
    gate.cx = Math.min(0.6, Math.max(-0.6, previous.cx + (random() - 0.5) * 2 * drift));
    gate.cy = Math.min(0.38, Math.max(-0.38, previous.cy + (random() - 0.5) * 2 * drift * 0.8));
    gate.hw = size.hw;
    gate.hh = size.hh;
    gate.passed = false;
    state.gateCount += 1;
    gate.ring = state.gateCount % RING_EVERY === 0 && state.gateCount / RING_EVERY <= RINGS_TOTAL;
    gate.ringId = gate.ring ? state.gateCount / RING_EVERY : 0;
    // A ring sits off-centre inside its gate, so threading one means steering at the
    // ring itself, not just riding the middle of the gap.
    gate.rx = gate.ring ? gate.cx + (random() - 0.5) * 2 * 0.45 * gate.hw : gate.cx;
    gate.ry = gate.ring ? gate.cy + (random() - 0.5) * 2 * 0.4 * gate.hh : gate.cy;
  }

  function reset() {
    jet.x = 0;
    jet.y = 0;
    jet.vx = 0;
    jet.vy = 0;
    jet.invulnerable = 0;
    state.speed = JET.cruise;
    state.dist = 0;
    state.elapsed = 0;
    state.score = 0;
    state.rings = 0;
    state.ringsHit = 0;
    state.combo = 0;
    state.lives = LIVES;
    state.level = 1;
    state.gateCount = 0;
    state.shake = 0;
    state.boost = false;
    state.over = false;
    state.cleared = false;
    let previous = { cx: 0, cy: 0 };
    for (let index = 0; index < gates.length; index += 1) {
      layGate(gates[index], (index + 1) * NODE_SPACING, previous);
      previous = gates[index];
    }
  }

  /** The gap at the jet's plane, interpolated between the two nearest gates. */
  function gapAtZero() {
    let near = gates[0];
    let far = gates[1];
    for (let index = 0; index < gates.length - 1; index += 1) {
      if (gates[index].z <= 0 && gates[index + 1].z > 0) {
        near = gates[index];
        far = gates[index + 1];
        break;
      }
      if (gates[index].z > 0) {
        near = gates[index];
        far = gates[index + 1] ?? gates[index];
        break;
      }
    }
    const span = far.z - near.z || 1;
    const t = Math.min(1, Math.max(0, (0 - near.z) / span));
    return {
      cx: near.cx + (far.cx - near.cx) * t,
      cy: near.cy + (far.cy - near.cy) * t,
      hw: near.hw + (far.hw - near.hw) * t,
      hh: near.hh + (far.hh - near.hh) * t,
    };
  }

  /** The next ring ahead of the jet, or null when the canyon's rings are done. */
  function nextRing() {
    for (let index = 0; index < gates.length; index += 1) {
      if (gates[index].ring && !gates[index].passed && gates[index].z > -NODE_SPACING) return gates[index];
    }
    return null;
  }

  /**
   * One fixed step. `input` is { x, y } steering in -1..1 and `boost` true while the
   * afterburner is held. With `harmless` set (the title screen's backdrop) the jet flies
   * itself, nothing scores and nothing can hit it.
   */
  function step(dt, input, boost, harmless) {
    let events = 0;
    state.elapsed += dt;
    state.level = Math.min(LEVEL.max, 1 + Math.floor(state.elapsed / LEVEL.seconds));
    state.boost = boost;

    const targetSpeed = boost ? JET.boost : JET.cruise;
    state.speed += Math.min(JET.accel * dt, Math.max(-JET.accel * dt, targetSpeed - state.speed));
    state.dist += state.speed * dt;
    state.score += state.speed * dt * 0.05;

    // The jet chases its steering: velocity eases toward the held direction.
    jet.vx += (input.x * JET.lateral - jet.vx) * Math.min(1, dt * 8);
    jet.vy += (input.y * JET.vertical - jet.vy) * Math.min(1, dt * 8);
    jet.x += jet.vx * dt;
    jet.y += jet.vy * dt;
    if (jet.invulnerable > 0) jet.invulnerable = Math.max(0, jet.invulnerable - dt);
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 2.2);

    // The canyon scrolls past: gates approach, spent ones are re-laid at the far end.
    for (let index = 0; index < gates.length; index += 1) gates[index].z -= state.speed * dt;
    if (gates[0].z < -NODE_SPACING) {
      const spent = gates.shift();
      const last = gates[gates.length - 1];
      layGate(spent, last.z + NODE_SPACING, last);
      gates.push(spent);
    }

    if (harmless) return events;

    // Rings: resolve the moment one crosses the jet's plane.
    for (let index = 0; index < gates.length; index += 1) {
      const gate = gates[index];
      if (!gate.ring || gate.passed || gate.z > 0) continue;
      gate.passed = true;
      state.rings += 1;
      const dx = jet.x - gate.rx;
      const dy = jet.y - gate.ry;
      const radius = ringRadius();
      if (dx * dx + dy * dy < radius * radius * 0.92) {
        state.ringsHit += 1;
        state.combo = Math.min(8, state.combo + 1);
        state.score += RING.points * state.combo;
        events |= EVENT_RING;
      } else {
        state.combo = 0;
        events |= EVENT_MISS;
      }
      if (state.rings >= RINGS_TOTAL) {
        state.over = true;
        state.cleared = state.ringsHit >= CLEAR_MIN_RINGS;
        if (state.cleared) state.score += RING.clearBonus + RING.clearPerRing * state.ringsHit;
        events |= state.cleared ? EVENT_CLEAR : EVENT_OVER;
        return events;
      }
    }

    // Walls: the jet must stay inside the gap at its own plane.
    const gap = gapAtZero();
    const outside =
      jet.x < gap.cx - gap.hw + WALL.margin ||
      jet.x > gap.cx + gap.hw - WALL.margin ||
      jet.y < gap.cy - gap.hh + WALL.margin ||
      jet.y > gap.cy + gap.hh - WALL.margin;
    if (outside && jet.invulnerable === 0) {
      state.lives -= 1;
      state.combo = 0;
      state.shake = 0.5;
      state.speed *= 0.5;
      jet.invulnerable = JET.invulnerable;
      // Shove the jet back inside the gap so one scrape cannot take two lives at once.
      jet.x = Math.min(gap.cx + gap.hw - WALL.margin - 0.05, Math.max(gap.cx - gap.hw + WALL.margin + 0.05, jet.x));
      jet.y = Math.min(gap.cy + gap.hh - WALL.margin - 0.05, Math.max(gap.cy - gap.hh + WALL.margin + 0.05, jet.y));
      events |= EVENT_HIT;
      if (state.lives === 0) {
        state.over = true;
        events |= EVENT_OVER;
      }
    }
    return events;
  }

  reset();
  return { state, reset, step, gapAtZero, nextRing, ringRadius, FIELD };
}
