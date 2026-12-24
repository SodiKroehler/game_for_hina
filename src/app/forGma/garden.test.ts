import { describe, expect, it } from "vitest";
import {
  LAST_STAGE, createGarden, nearestPlant, plantOpacity, stepGarden, tapPlant, unopened, type Garden, type View,
} from "./garden";
import { CROWD, GROUND, TIMING } from "./config";

const LANDSCAPE: View = { w: 133, h: 100 };
const PORTRAIT: View = { w: 100, h: 133 };

/** small seeded random source, so runs repeat exactly */
function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

const start = (rng = seeded(7)) => stepGarden(createGarden(0), 0, rng, LANDSCAPE);

describe("garden", () => {
  it("opens with something to tap", () => {
    const g = start();
    expect(g.plants.length).toBeGreaterThanOrEqual(CROWD.minUnopened);
    expect(g.plants.every((p) => p.stage === 1)).toBe(true);
  });

  it("grows by itself, one fixed step at a time, into bloom", () => {
    const rng = seeded(7);
    let g = start(rng);
    const { id, stepMs } = g.plants[0];
    const stageAt = (t: number) => {
      g = stepGarden(g, t, rng, LANDSCAPE);
      return g.plants.find((p) => p.id === id)!.stage;
    };
    for (let s = 1; s < LAST_STAGE; s++) {
      expect(stageAt(stepMs * s - 1)).toBe(s);
      expect(stageAt(stepMs * s)).toBe(s + 1);
    }
  });

  it("moves up one step per tap at every stage", () => {
    const rng = seeded(7);
    let g = start(rng);
    const id = g.plants[0].id;
    for (let s = 2; s <= LAST_STAGE; s++) {
      g = tapPlant(g, id, 10 * s, rng);
      expect(g.plants.find((p) => p.id === id)?.stage).toBe(s);
    }
  });

  it("a tap brings a fading flower fully back for its whole time", () => {
    const rng = () => 0;
    let g = stepGarden(createGarden(0), 0, seeded(7), LANDSCAPE);
    const id = g.plants[0].id;
    for (let i = 0; i < 3; i++) g = tapPlant(g, id, 0, rng);
    const get = () => g.plants.find((p) => p.id === id)!;
    const t = get().bloomUntil;
    expect(t).toBe(TIMING.bloomMinMs);
    g = stepGarden(g, t, seeded(7), LANDSCAPE);
    expect(plantOpacity(get(), t + TIMING.fadeMs / 2)).toBeCloseTo(0.5);
    g = tapPlant(g, id, t + 1000, rng);
    expect(plantOpacity(get(), t + 1000)).toBe(1);
    expect(get().bloomUntil).toBe(t + 1000 + TIMING.bloomMinMs);
  });

  // the promise: whatever she does, there are always unopened flowers to tap
  for (const [name, tapsPerSecond, view] of [
    ["just watching", 0, LANDSCAPE],
    ["tapping now and then", 0.2, LANDSCAPE],
    ["tapping fast", 3, LANDSCAPE],
    ["tapping fast, portrait", 3, PORTRAIT],
  ] as [string, number, View][]) {
    it(`always has ${CROWD.minUnopened}+ unopened for 40 minutes: ${name}`, () => {
      const rng = seeded(11);
      let g: Garden = createGarden(0);
      let fewest = Infinity, most = 0, blooms = 0, worstPop = 0;
      for (let t = 0; t < 40 * 60_000; t += 100) {
        const before = g;
        g = stepGarden(g, t, rng, view);
        const alive = new Set(g.plants.map((p) => p.id));
        for (const p of before.plants) if (!alive.has(p.id)) worstPop = Math.max(worstPop, plantOpacity(p, t));
        fewest = Math.min(fewest, unopened(g));
        most = Math.max(most, g.plants.length);
        blooms = Math.max(blooms, g.plants.length - unopened(g));
        if (rng() < tapsPerSecond / 10) {
          const buds = g.plants.filter((p) => p.stage < LAST_STAGE);
          g = tapPlant(g, buds[Math.floor(rng() * buds.length)].id, t, rng);
        }
      }
      console.log(name, { fewest, most, blooms, worstPop: +worstPop.toFixed(2) });
      expect(fewest).toBeGreaterThanOrEqual(CROWD.minUnopened);
      expect(most).toBeLessThanOrEqual(CROWD.hardMax);
      expect(blooms).toBeGreaterThan(10);
      expect(worstPop).toBeLessThan(0.15); // nothing visibly blinks out
    });
  }

  it("scatters plants on the ground, spaced apart, not in rows", () => {
    const rng = seeded(3);
    let g: Garden = createGarden(0);
    for (let t = 0; t < 180_000; t += 100) g = stepGarden(g, t, rng, LANDSCAPE);
    expect(g.plants.length).toBeGreaterThan(15);
    for (const p of g.plants) {
      expect(p.x).toBeGreaterThanOrEqual(GROUND.left);
      expect(p.x).toBeLessThanOrEqual(GROUND.right);
      expect(p.y).toBeGreaterThanOrEqual(GROUND.top);
      expect(p.y).toBeLessThanOrEqual(GROUND.bottom);
    }
    expect(new Set(g.plants.map((p) => Math.round(p.y))).size).toBeGreaterThan(8);
    const gaps = g.plants.flatMap((a, i) =>
      g.plants.slice(i + 1).map((b) => Math.hypot((a.x - b.x) * 1.33, a.y - b.y)));
    expect(Math.min(...gaps)).toBeGreaterThan(7);
  });

  it("a tap goes to the nearest flower, and bare ground does nothing", () => {
    const [a] = start().plants;
    const g: Garden = { ...start(), plants: [{ ...a, id: 1, x: 40, y: 60 }, { ...a, id: 2, x: 52, y: 62 }] };
    expect(nearestPlant(g, 41, 52, LANDSCAPE)?.id).toBe(1);
    expect(nearestPlant(g, 51, 52, LANDSCAPE)?.id).toBe(2);
    expect(nearestPlant(g, 90, 20, LANDSCAPE)).toBeNull();
  });
});
