import { describe, expect, it } from "vitest";
import { butterflyPose, createCritters, stepCritters } from "./critters";

function seeded(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

describe("critters", () => {
  it("over an hour: pairs come and go and never jump", () => {
    const rng = seeded(7);
    let s = createCritters(0, rng);
    let pairs = 0;
    for (let t = 0; t < 3_600_000; t += 50) {
      const before = s;
      s = stepCritters(s, t, rng);
      if (s.pair && s.pair !== before.pair) pairs++;
      if (s.pair && s.pair === before.pair) {
        for (const who of [0, 1] as const) {
          const a = butterflyPose(s.pair, who, t - 50);
          const b = butterflyPose(s.pair, who, t);
          expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(2.5);
        }
      }
    }
    expect(pairs).toBeGreaterThan(20);
  });

  it("both butterflies start and finish off-screen", () => {
    const rng = seeded(3);
    for (let i = 0; i < 200; i++) {
      const pair = { born: 0, dur: 42_000 + rng() * 14_000, fromLeft: rng() < 0.5, y0: 45, seed: rng() * 100 };
      for (const who of [0, 1] as const) {
        for (const at of [0, pair.dur]) {
          const { x } = butterflyPose(pair, who, at);
          expect(x < -4 || x > 104).toBe(true);
        }
      }
    }
  });
});
