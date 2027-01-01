import { createRng, deriveSeed } from "@/modules/universe/rng";
import type { Planet } from "@/modules/universe/types";
import { fbm, sampleElevation, type SurfaceMap } from "./planetSurface";

/**
 * Ground-level terrain around one point of a planet (GDD §3.3 levels 5-6).
 * Large shapes (coastlines, mountains) come from the same surface map the
 * planet is drawn with from orbit; local noise adds detail. Deterministic, so
 * the same place always looks the same.
 */

export const TERRAIN_SIZE = 320;
/** Degrees of latitude/longitude covered by the local terrain square. */
export const TERRAIN_SPAN_DEG = 3;
const LAND_HEIGHT = 34;
const SEA_DEPTH = 14;

export interface LocalTerrain {
  heightAt: (x: number, z: number) => number;
  /** Height above sea level of the landing point. */
  originHeight: number;
  maxHeight: number;
}

export function createLocalTerrain(planet: Planet, map: SurfaceMap, lat: number, lon: number): LocalTerrain {
  const noiseSeed = deriveSeed(planet.seed, `local-${Math.round(lat * 10)}-${Math.round(lon * 10)}`) | 0;
  const rough = planet.parameters.climateProfile === "volcanic" ? 1.6 : planet.parameters.climateProfile === "oceanic" ? 0.7 : 1;
  const degPerUnit = TERRAIN_SPAN_DEG / TERRAIN_SIZE;
  const heightAt = (x: number, z: number) => {
    // x grows eastward, z grows southward (towards the camera's default view).
    const e = sampleElevation(map, lat - z * degPerUnit, lon + x * degPerUnit);
    const detail = (fbm(x * 0.018 + 50, z * 0.018 + 20, 3.3, noiseSeed, 5) - 0.5) * 2;
    const ridges = (fbm(x * 0.05, z * 0.05, 9.1, noiseSeed + 5, 3) - 0.5) * 2;
    const base = e >= 0 ? e * LAND_HEIGHT : e * SEA_DEPTH;
    const landness = Math.max(0, Math.min(1, (e + 0.03) / 0.08));
    return base + detail * 4 * rough + ridges * 1.5 * rough * landness + landness * 0.6 - 0.3;
  };
  let maxHeight = 0;
  for (let i = -8; i <= 8; i++) for (let j = -8; j <= 8; j++) maxHeight = Math.max(maxHeight, heightAt(i * 20, j * 20));
  return { heightAt, originHeight: heightAt(0, 0), maxHeight };
}

/** Deterministic scatter of candidate positions for vegetation and animals. */
export function scatter(seed: number, label: string, count: number, radius: number): [number, number, number][] {
  const rng = createRng(deriveSeed(seed, label));
  return Array.from({ length: count }, () => {
    const r = radius * Math.sqrt(rng.next());
    const a = rng.next() * Math.PI * 2;
    return [Math.cos(a) * r, Math.sin(a) * r, rng.next()];
  });
}
