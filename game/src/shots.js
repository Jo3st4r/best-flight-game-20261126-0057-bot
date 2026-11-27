// The screenshot scenes behind ?shot=start|play|ring|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by an autopilot, so the
// frame is what a short game really looks like and the same seed always gives the same
// frame. The good pilot threads rings and stays inside the gap; the end scene's pilot
// steers a second late, overcorrects, and never boosts, so it is caught out once the
// canyon tightens, as a hurried player is.
import { STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 14;
const RING_LIMIT_SECONDS = 150;
const END_LIMIT_SECONDS = 600;

/** How far ahead, in seconds, the good pilot looks when it checks the gap's edge. */
const EDGE_MARGIN = 0.25;
/** The end pilot's input lag, in seconds. */
const END_LAG = 0.8;
/** How much the end pilot overcorrects: above 1 it swings past its target. */
const END_GAIN = 1.4;

/** Steer toward a point in the cross-section, capped at full deflection. */
function steerToward(jet, target) {
  return {
    x: Math.max(-1, Math.min(1, (target.x - jet.x) * 2.2)),
    y: Math.max(-1, Math.min(1, (target.y - jet.y) * 2.2)),
  };
}

/**
 * What the good pilot wants: the next ring's centre, or the gap's centre when the jet
 * is close to a wall or no ring is near. It boosts when it is lined up on a ring.
 */
function goodPilot(world) {
  const state = world.state;
  const gap = world.gapAtZero();
  const ring = world.nextRing();
  let target = { x: gap.cx, y: gap.cy };
  if (ring !== null && ring.z < 320) target = { x: ring.rx, y: ring.ry };
  const nearEdge =
    Math.abs(state.jet.x - gap.cx) > gap.hw - EDGE_MARGIN ||
    Math.abs(state.jet.y - gap.cy) > gap.hh - EDGE_MARGIN;
  if (nearEdge) target = { x: gap.cx, y: gap.cy };
  const steering = steerToward(state.jet, target);
  const linedUp =
    ring !== null && Math.abs(state.jet.x - ring.rx) < 0.15 && Math.abs(state.jet.y - ring.ry) < 0.15;
  return { steering, boost: linedUp && !nearEdge };
}

/**
 * What the end pilot wants: the same target as the good pilot, but a full second late,
 * overcorrecting, and blind to the walls — it keeps chasing a ring even when the chase
 * is about to scrape, as a hurried player does. `queue` holds its delayed inputs.
 */
function endPilot(world, queue, lagSteps) {
  const ring = world.nextRing();
  const gap = world.gapAtZero();
  let target = { x: gap.cx, y: gap.cy };
  if (ring !== null && ring.z < 320) target = { x: ring.rx, y: ring.ry };
  queue.push(steerToward(world.state.jet, target));
  const delayed = queue.length > lagSteps ? queue.shift() : { x: 0, y: 0 };
  return {
    steering: {
      x: Math.max(-1, Math.min(1, delayed.x * END_GAIN)),
      y: Math.max(-1, Math.min(1, delayed.y * END_GAIN)),
    },
    boost: false,
  };
}
function attractPilot(world) {
  const gap = world.gapAtZero();
  return { steering: steerToward(world.state.jet, { x: gap.cx, y: gap.cy }), boost: false };
}

/**
 * Set `world` to the named scene (start, play, ring or end; any other name is start)
 * and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'ring' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) {
      const pilot = attractPilot(world);
      world.step(STEP, pilot.steering, pilot.boost, true);
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'ring') {
    // Fly until a ring is about to cross the jet, with at least one already threaded,
    // so the frame catches the jet inside a ring.
    for (let index = 0; index < RING_LIMIT_SECONDS / STEP; index += 1) {
      const pilot = goodPilot(world);
      world.step(STEP, pilot.steering, pilot.boost, false);
      const ring = world.nextRing();
      if (world.state.ringsHit >= 1 && ring !== null && ring.z > 8 && ring.z < 55) {
        return { screen: SCREEN_PLAY, best: world.state.score };
      }
      if (world.state.over) break;
    }
    return { screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  const lagSteps = name === 'end' ? Math.round(END_LAG / STEP) : 0;
  const queue = [];
  for (let index = 0; index < limit / STEP; index += 1) {
    const pilot = name === 'end' ? endPilot(world, queue, lagSteps) : goodPilot(world);
    if (world.step(STEP, pilot.steering, pilot.boost, false) & EVENT_OVER) break;
  }
  const over = world.state.over;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}
