/** A pair of butterflies: pure motion on the game clock. */

export type Rng = () => number;
export type Pair = { born: number; dur: number; fromLeft: boolean; y0: number; seed: number };
export type CritterState = { pair: Pair | null; nextPairAt: number };

const TAU = Math.PI * 2;
const between = (rng: Rng, lo: number, hi: number) => lo + rng() * (hi - lo);

export function createCritters(now: number, rng: Rng): CritterState {
  return { pair: null, nextPairAt: now + between(rng, 1_000, 2_500) };
}

export function stepCritters(s: CritterState, now: number, rng: Rng): CritterState {
  let { pair, nextPairAt } = s;
  if (pair && now >= pair.born + pair.dur) {
    pair = null;
    nextPairAt = now + between(rng, 4_000, 10_000);
  }
  if (!pair && now >= nextPairAt) {
    pair = {
      born: now, dur: between(rng, 42_000, 56_000), fromLeft: rng() < 0.5,
      y0: between(rng, 32, 62), seed: rng() * 100,
    };
  }
  return pair === s.pair && nextPairAt === s.nextPairAt ? s : { pair, nextPairAt };
}

export type ButterflyPose = { x: number; y: number; right: boolean; /** wing angle above flat */ flap: number; /** nose-up */ pitch: number };

/** `who` 0 leads, 1 follows a moment behind while slowly circling the leader. */
export function butterflyPose(p: Pair, who: 0 | 1, now: number): ButterflyPose {
  const seed = p.seed + who * 17;
  const wander = (ms: number) => {
    const t = ms / 1000 - who * 1.1;
    const u = ms / p.dur;
    const along = -14 + 138 * u + 4 * Math.sin(t * 0.55 + p.seed) + 1.8 * Math.sin(t * 1.27 + p.seed * 2);
    const orbit = who ? 5 : 0;
    return {
      along: along - (who ? 5 : 0) + orbit * Math.sin(t * 0.7 + seed),
      y: p.y0 + 11 * Math.sin(t * 0.31 + p.seed) + 5 * Math.sin(t * 0.83 + p.seed * 3) + orbit * Math.cos(t * 0.7 + seed),
    };
  };
  const age = now - p.born;
  const t = age / 1000;

  // wing beat: about one a second, never quite regular
  const beat = TAU * (t * (who ? 1.0 : 0.88)) + 1.3 * Math.sin(t * 0.9 + seed) + 0.6 * Math.sin(t * 2.1 + seed);
  // a sharper downstroke and a lingering upstroke
  const stroke = Math.sin(beat + 0.45 * Math.sin(beat));
  // every so often the wings nearly rest and it glides
  const g = Math.min(1, Math.max(0, 0.75 + 0.95 * Math.sin(t * 0.62 + seed)));
  const effort = 0.18 + 0.82 * g * g * (3 - 2 * g);
  const flap = 1.0 - 0.45 * effort + 0.88 * effort * stroke; // glides with wings held up

  // the body lifts and surges just after the downstroke, and sinks in between
  const lurch = effort * Math.sin(beat - 2.2);
  const here = wander(age);
  const soon = wander(age + 150);
  const along = here.along + 0.45 * effort * Math.sin(beat - 2.7);
  const climb = here.y - soon.y;
  return {
    x: p.fromLeft ? along : 100 - along,
    y: here.y - 1.5 * lurch,
    right: p.fromLeft,
    flap,
    pitch: 0.38 + Math.max(-0.35, Math.min(0.35, climb * 0.25)) + 0.1 * lurch,
  };
}
