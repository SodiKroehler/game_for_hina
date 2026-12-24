/** Pure garden state. Times are on the page's game clock (ms).
 *  Flowers grow, bloom, rest and fade by themselves; taps only ever help. */
import { CROWD, FLOWERS, GROUND, TIMING, type FlowerId } from "./config";

/** tiny bud, green bud, bud showing red, full bloom */
export type Stage = 1 | 2 | 3 | 4;
export const LAST_STAGE = 4;

export type Plant = {
  id: number;
  flower: FlowerId;
  /** where the stem meets the ground, % of the screen */
  x: number;
  y: number;
  stage: Stage;
  /** when the current stage began, and how long this plant takes per stage */
  stageAt: number;
  stepMs: number;
  /** blooms start fading at this time */
  bloomUntil: number;
  fadeFrom: number | null;
  fadeMs: number;
};

export type Garden = { plants: Plant[]; nextSproutAt: number; nextId: number };

/** screen size in vmin, so distances look the same either way up */
export type View = { w: number; h: number };

type Rng = () => number;
const between = (rng: Rng, lo: number, hi: number) => lo + rng() * (hi - lo);

export const unopened = (g: Garden) => g.plants.filter((p) => p.stage < LAST_STAGE).length;

export function createGarden(now: number): Garden {
  return { plants: [], nextSproutAt: now, nextId: 1 };
}

/** a random spot with elbow room; if it's crowded, the roomiest one tried */
function findSpot(plants: Plant[], rng: Rng, view: View): { x: number; y: number } {
  let best = { x: 50, y: 60 };
  let bestRoom = -1;
  for (let i = 0; i < 60; i++) {
    const x = between(rng, GROUND.left, GROUND.right);
    const y = between(rng, GROUND.top, GROUND.bottom);
    const room = Math.min(
      Infinity,
      ...plants.map((p) => Math.hypot(((p.x - x) * view.w) / 100, ((p.y - y) * view.h) / 100)),
    );
    if (room >= CROWD.elbowRoom) return { x, y };
    if (room > bestRoom) [best, bestRoom] = [{ x, y }, room];
  }
  return best;
}

/** one step on; a flower in bloom starts its full time again */
function advance(p: Plant, now: number, rng: Rng): Plant {
  const stage = Math.min(p.stage + 1, LAST_STAGE) as Stage;
  const bloomUntil = stage === LAST_STAGE ? now + between(rng, TIMING.bloomMinMs, TIMING.bloomMaxMs) : 0;
  return { ...p, stage, stageAt: now, bloomUntil, fadeFrom: null };
}

export function stepGarden(g: Garden, now: number, rng: Rng, view: View): Garden {
  let { nextSproutAt, nextId } = g;
  let changed = false;
  let buds = unopened(g);

  // fully faded flowers go
  let plants = g.plants.filter((p) => p.fadeFrom === null || now < p.fadeFrom + p.fadeMs);
  if (plants.length !== g.plants.length) changed = true;

  plants = plants.map((p) => {
    if (p.stage < LAST_STAGE) {
      if (now < p.stageAt + p.stepMs) return p;
      if (p.stage === LAST_STAGE - 1) {
        // opening by itself mustn't use up the last buds unless a new one can come up
        if (buds <= CROWD.minUnopened && plants.length >= CROWD.max) return p;
        buds--;
      }
      changed = true;
      return advance(p, now, rng);
    }
    if (p.fadeFrom !== null || now < p.bloomUntil) return p;
    changed = true;
    return { ...p, fadeFrom: now, fadeMs: TIMING.fadeMs };
  });

  const sprout = () => {
    const flower = FLOWERS[Math.min(FLOWERS.length - 1, Math.floor(rng() * FLOWERS.length))];
    plants.push({
      id: nextId++, flower, ...findSpot(plants, rng, view), stage: 1, stageAt: now,
      stepMs: between(rng, TIMING.stageMinMs, TIMING.stageMaxMs), bloomUntil: 0, fadeFrom: null, fadeMs: TIMING.fadeMs,
    });
    nextSproutAt = now + between(rng, TIMING.sproutDelayMinMs, TIMING.sproutDelayMaxMs);
    buds++;
    changed = true;
  };
  // always something to tap, however full it is
  while (buds < CROWD.minUnopened) {
    if (plants.length >= CROWD.hardMax) {
      const faintest = plants.reduce((a, b) => (plantOpacity(b, now) < plantOpacity(a, now) ? b : a));
      plants = plants.filter((p) => p !== faintest);
    }
    sprout();
  }
  if (now >= nextSproutAt && plants.length < CROWD.max) sprout();

  // full: let the oldest blooms go, one at a time, or several and quicker when she's opening lots
  const over = plants.length - CROWD.max;
  if (over > 0) {
    // hurry the ones already fading, carrying on from how faint they are now
    plants = plants.map((p) => {
      if (p.fadeFrom === null || p.fadeMs <= TIMING.crowdedFadeMs) return p;
      changed = true;
      return { ...p, fadeFrom: now - (1 - plantOpacity(p, now)) * TIMING.crowdedFadeMs, fadeMs: TIMING.crowdedFadeMs };
    });
  }
  const fading = plants.filter((p) => p.fadeFrom !== null).length;
  let letGo = over > 0 ? over + 2 - fading : over === 0 && buds <= CROWD.minUnopened && fading === 0 ? 1 : 0;
  const oldest = plants
    .filter((p) => p.stage === LAST_STAGE && p.fadeFrom === null)
    .sort((p, q) => p.bloomUntil - q.bloomUntil);
  for (const p of oldest) {
    if (letGo-- <= 0) break;
    plants[plants.indexOf(p)] = { ...p, fadeFrom: now, fadeMs: over > 0 ? TIMING.crowdedFadeMs : TIMING.fadeMs };
    changed = true;
  }

  return changed ? { plants, nextSproutAt, nextId } : g;
}

export function tapPlant(g: Garden, id: number, now: number, rng: Rng): Garden {
  return { ...g, plants: g.plants.map((p) => (p.id === id ? advance(p, now, rng) : p)) };
}

/** the flower nearest a tap (in % of the screen), or null on bare ground */
export function nearestPlant(g: Garden, x: number, y: number, view: View): Plant | null {
  let best: Plant | null = null;
  let bestDist = CROWD.tapReach;
  for (const p of g.plants) {
    // measured from the middle of the plant, a little above where it stands
    const d = Math.hypot(((p.x - x) * view.w) / 100, ((p.y - y) * view.h) / 100 - 8);
    if (d < bestDist) [best, bestDist] = [p, d];
  }
  return best;
}

export function plantOpacity(p: Plant, now: number): number {
  if (p.fadeFrom === null) return 1;
  return Math.max(0, Math.min(1, 1 - (now - p.fadeFrom) / p.fadeMs));
}
