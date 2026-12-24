"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { BACKGROUND, FOOT_GRASS, GRASSES, TIMING, depth, sprite } from "./config";
import { LAST_STAGE, createGarden, nearestPlant, plantOpacity, stepGarden, tapPlant, type Garden, type View } from "./garden";
import { plantHeight } from "./sizing";
import { createCritters, stepCritters, type CritterState } from "./critters";
import { CritterLayer } from "./CritterLayer";
import { useMusic } from "./useMusic";
import "./forGma.css";

/** the screen in vmin */
const view = (): View => {
  const { innerWidth: w, innerHeight: h } = window;
  const vmin = Math.min(w, h) / 100;
  return { w: w / vmin, h: h / vmin };
};

export default function ForGmaPage() {
  useMusic("/forGma/music.m4a");
  const clock = useRef(0);
  const gardenRef = useRef<Garden | null>(null);
  const crittersRef = useRef<CritterState | null>(null);
  const [now, setNow] = useState(0);
  const [garden, setGarden] = useState<Garden | null>(null);
  const [critters, setCritters] = useState<CritterState | null>(null);
  const [taps, setTaps] = useState<Record<number, number>>({});

  useEffect(() => {
    gardenRef.current = createGarden(0);
    crittersRef.current = createCritters(0, Math.random);
    let raf = 0;
    let last = performance.now();
    const tick = (t: number) => {
      // game clock: a long pause (tab hidden, iPad asleep) counts as one short frame
      clock.current += Math.min(Math.max(t - last, 0), TIMING.maxFrameMs);
      last = t;
      gardenRef.current = stepGarden(gardenRef.current!, clock.current, Math.random, view());
      crittersRef.current = stepCritters(crittersRef.current!, clock.current, Math.random);
      setNow(clock.current);
      setGarden(gardenRef.current);
      setCritters(crittersRef.current);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const tap = useCallback((e: PointerEvent) => {
    const g = gardenRef.current;
    if (!g) return;
    const x = (e.clientX / window.innerWidth) * 100;
    const y = (e.clientY / window.innerHeight) * 100;
    const plant = nearestPlant(g, x, y, view());
    if (!plant) return;
    // step straight after, so new buds are up before another tap can land
    const tapped = tapPlant(g, plant.id, clock.current, Math.random);
    gardenRef.current = stepGarden(tapped, clock.current, Math.random, view());
    setGarden(gardenRef.current);
    setTaps((t) => ({ ...t, [plant.id]: (t[plant.id] ?? 0) + 1 }));
  }, []);

  return (
    <div className="gma-root" style={{ backgroundImage: `url(${BACKGROUND})` }} onPointerDown={tap}>
      {GRASSES.map((g, i) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={`grass-${i}`}
          className="gma-grass"
          src={sprite(g.sprite)}
          alt=""
          draggable={false}
          style={{
            left: `${g.x}%`, top: `${g.y}%`, height: `${g.h}vmin`, zIndex: Math.round(g.y),
            transform: `translate(-50%, -100%) scaleX(${g.flip ? -1 : 1})`,
          }}
        />
      ))}

      {garden?.plants.map((p) => {
        const name = `${p.flower}_${p.stage}`;
        return (
          // the wrapper fades; the picture is keyed so each step or tap plays its little move
          <div
            key={p.id}
            className="gma-spot"
            style={{ left: `${p.x}%`, top: `${p.y}%`, zIndex: Math.round(p.y) + 1, opacity: plantOpacity(p, now) }}
          >
            {/* every other one faces the other way */}
            <div style={{ transform: `scaleX(${p.id % 2 ? 1 : -1})` }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                key={`${name}-${p.stage === LAST_STAGE ? taps[p.id] ?? 0 : ""}`}
                className={`gma-plant stage-${p.stage}`}
                src={sprite(name)}
                alt=""
                draggable={false}
                style={{ height: `${plantHeight(name) * depth(p.y)}vmin` }}
              />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                className="gma-foot"
                src={sprite(FOOT_GRASS[p.id % FOOT_GRASS.length])}
                alt=""
                draggable={false}
                style={{ height: `${4.2 * depth(p.y)}vmin` }}
              />
            </div>
          </div>
        );
      })}

      {critters && <CritterLayer critters={critters} now={now} />}
    </div>
  );
}
