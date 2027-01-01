"use client";

import { useEffect, useMemo, useState } from "react";
import { useGame } from "@/lib/client/store";
import { generateSurfaceMap, type SurfaceMap } from "@/modules/cosmos/planetSurface";
import { simulateLife } from "@/modules/life/simulate";
import { estimateSimMinutes } from "@/modules/universe/clock";
import type { Planet, PlanetLife } from "@/modules/universe/types";

/** Current game time, re-estimated on an interval between server syncs (display only). */
export function useSimNow(intervalMs = 2000): number {
  const { universe } = useGame();
  const [now, setNow] = useState(() => estimateSimMinutes(universe.clock, Date.now()));
  useEffect(() => {
    const tick = () => setNow(estimateSimMinutes(universe.clock, Date.now()));
    tick();
    const t = setInterval(tick, intervalMs);
    return () => clearInterval(t);
  }, [universe.clock, intervalMs]);
  return now;
}

/**
 * Life as it is right now. The server owns the state; between syncs the same
 * deterministic simulation runs here so populations visibly change. This
 * estimate is never saved.
 */
export function useLiveLife(planet: Planet | null): { life: PlanetLife | undefined; simNow: number } {
  const simNow = useSimNow();
  const life = useMemo(() => (planet ? simulateLife(planet, simNow).life : undefined), [planet, simNow]);
  return { life, simNow };
}

const mapCache = new Map<string, SurfaceMap>();

/** Deterministic surface map for a planet, cached per planet. */
export function surfaceMapFor(planet: Planet, width = 512, height = 256): SurfaceMap {
  const key = `${planet.id}:${planet.seed}:${width}`;
  let map = mapCache.get(key);
  if (!map) {
    map = generateSurfaceMap(planet.seed, planet.parameters, width, height);
    mapCache.set(key, map);
  }
  return map;
}
