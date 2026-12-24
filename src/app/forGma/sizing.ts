import sizes from "../../../public/forGma/sprites/sizes.json";
import { FLOWERS } from "./config";

const SIZES: Record<string, number[]> = sizes;

/** Pixels in the source art that map to 1vmin on screen, for plants.
 *  The tallest full bloom is drawn BLOOM_VMIN tall; every other frame keeps
 *  its painted size relative to that, so plants grow in place. */
const BLOOM_VMIN = 19;
const tallestBloom = Math.max(...FLOWERS.map((f) => SIZES[`${f}_4`]?.[1] ?? 1));
const PLANT_PX_PER_VMIN = tallestBloom / BLOOM_VMIN;

/** Height in vmin for a plant sprite, keeping relative painted sizes. */
export function plantHeight(name: string): number {
  return (SIZES[name]?.[1] ?? tallestBloom) / PLANT_PX_PER_VMIN;
}
