"use client";

import { butterflyPose, type ButterflyPose, type CritterState } from "./critters";
import { sprite } from "./config";
import shapes from "../../../public/forGma/sprites/butterflies.json";

/** painted pixels per vmin on screen. shapes: sizes in painted pixels, where along the
 *  wing's inner edge it hinges, and where along the body that hinge sits */
const PX_PER_VMIN = 54;

const YAW = 0.22; // turned a little toward us
const CAMERA = 0.45; // looking slightly down

/** Draws a butterfly from one flat wing: each wing is turned about the body in
 *  3D and projected to the screen, so the flap is continuous rather than frames. */
function Butterfly({ pose, art }: { pose: ButterflyPose; art: "1" | "2" }) {
  const { flap, pitch } = pose;
  const { wing: wingPx, hinge, body, joint } = shapes[art];
  const [wingW, wingH, bodyW, bodyH] = [...wingPx, ...body].map((px) => px / PX_PER_VMIN);
  const [cy, sy, cp, sp] = [Math.cos(YAW), Math.sin(YAW), Math.cos(pitch), Math.sin(pitch)];
  const fwd = [cy * cp, sp, sy * cp];
  const side = [-sy, 0, cy]; // toward the viewer
  const up = [
    side[1] * fwd[2] - side[2] * fwd[1],
    side[2] * fwd[0] - side[0] * fwd[2],
    side[0] * fwd[1] - side[1] * fwd[0],
  ];
  const screen = (v: number[]) => [v[0], v[2] * Math.sin(CAMERA) - v[1] * Math.cos(CAMERA)];
  const f = screen(fwd);
  const wing = (dir: 1 | -1) => {
    const o = screen(side.map((s, i) => dir * Math.cos(flap) * s + Math.sin(flap) * up[i]));
    return `matrix(${o[0]}, ${o[1]}, ${-f[0]}, ${-f[1]}, 0, 0)`;
  };
  const wingStyle = {
    position: "absolute" as const,
    left: 0,
    top: `${-wingH * hinge}vmin`,
    width: `${wingW}vmin`,
    height: `${wingH}vmin`,
    maxWidth: "none",
    transformOrigin: `0 ${hinge * 100}%`,
  };
  const angle = (Math.atan2(f[1], f[0]) * 180) / Math.PI;
  const bodyStyle = {
    position: "absolute" as const,
    left: `${-bodyW * joint}vmin`,
    top: `${-bodyH / 2}vmin`,
    width: `${bodyW}vmin`,
    height: `${bodyH}vmin`,
    maxWidth: "none",
    transformOrigin: `${joint * 100}% 50%`,
    transform: `rotate(${angle}deg)`,
  };
  return (
    <div
      className="gma-butterfly"
      style={{ left: `${pose.x}%`, top: `${pose.y}%`, transform: `scaleX(${pose.right ? 1 : -1})` }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={sprite(`wing_${art}`)} alt="" draggable={false} style={{ ...wingStyle, transform: wing(-1), filter: "brightness(0.86)" }} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={sprite(`body_${art}`)} alt="" draggable={false} style={bodyStyle} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={sprite(`wing_${art}`)} alt="" draggable={false} style={{ ...wingStyle, transform: wing(1) }} />
    </div>
  );
}

/** The butterfly pair. Purely decorative: never catches a tap. */
export function CritterLayer({ critters, now }: { critters: CritterState; now: number }) {
  if (!critters.pair) return null;
  return (
    <>
      <Butterfly pose={butterflyPose(critters.pair, 1, now)} art="2" />
      <Butterfly pose={butterflyPose(critters.pair, 0, now)} art="1" />
    </>
  );
}
