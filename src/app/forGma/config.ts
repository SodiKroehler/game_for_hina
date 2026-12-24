/** Everything tunable about the garden lives here. */

export type FlowerId = "tulip" | "sunflower";

/** Flower types in play. Add one here once its 4 growth frames are in public/forGma/sprites. */
export const FLOWERS: FlowerId[] = ["tulip"];

export const TIMING = {
  /** a new one comes up this often until the garden is full */
  sproutDelayMinMs: 4_000,
  sproutDelayMaxMs: 10_000,
  /** time per stage before it grows on by itself: 1→2→3→4 (bloom). Each plant keeps
   *  its own steady pace so they don't all move together */
  stageMinMs: 10_000,
  stageMaxMs: 18_000,
  /** how long a bloom stays; varied so they never all fade together */
  bloomMinMs: 180_000,
  bloomMaxMs: 300_000,
  fadeMs: 60_000,
  /** quicker goodbye for the oldest blooms when she's opening lots */
  crowdedFadeMs: 6_000,
  /** longest frame step the game clock accepts (tab hidden, iPad asleep) */
  maxFrameMs: 100,
};

/** Where flowers may come up, % of the screen (where the stem meets the ground). */
export const GROUND = { left: 8, right: 92, top: 27, bottom: 95 };

export const CROWD = {
  /** there are always at least this many not-yet-open flowers to tap */
  minUnopened: 3,
  /** a full garden; fast tapping can go over this for a moment, never past hardMax */
  max: 26,
  hardMax: 36,
  /** distances in vmin (1% of the screen's short side) */
  elbowRoom: 14,
  tapReach: 14,
};

/** Fixed grass and clover, in a few loose beds rather than dotted about:
 *  where each stands (%), its height in vmin. */
export const GRASSES: { sprite: string; x: number; y: number; h: number; flip?: boolean }[] = [
  // far left
  { sprite: "grass_2", x: 5, y: 47, h: 9 },
  { sprite: "grass_3", x: 13, y: 50, h: 7 },
  // right, middle distance
  { sprite: "grass_1", x: 88, y: 58, h: 11, flip: true },
  { sprite: "clover_2", x: 77, y: 60, h: 6 },
  { sprite: "flower_1", x: 79, y: 58.5, h: 1.3 },
  { sprite: "flower_1", x: 75.5, y: 59.5, h: 1.2, flip: true },
  // bottom left bed
  { sprite: "grass_1", x: 9, y: 101, h: 17 },
  { sprite: "clover_1", x: 27, y: 99, h: 10 },
  { sprite: "flower_1", x: 24, y: 95.5, h: 1.6 },
  { sprite: "flower_1", x: 29, y: 97, h: 1.7, flip: true },
  { sprite: "flower_1", x: 31, y: 94.5, h: 1.5 },
  // bottom right bed
  { sprite: "grass_2", x: 80, y: 102, h: 15, flip: true },
  { sprite: "grass_1", x: 95, y: 102, h: 18, flip: true },
];

/** a little grass around the foot of each flower, so it grows out of the ground */
export const FOOT_GRASS = ["foot_1", "foot_2"];

/** things further up the screen are further away, so a bit smaller */
export const depth = (yPercent: number) => 0.78 + 0.34 * (yPercent / 100);

export const sprite = (name: string) => `/forGma/sprites/${name}.png`;
export const BACKGROUND = "/forGma/sprites/background.jpg";
