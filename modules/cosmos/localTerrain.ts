import { createRng, deriveSeed } from "@/modules/universe/rng";
import type { Planet } from "@/modules/universe/types";
import { fbm, sampleElevation, type SurfaceMap } from "./planetSurface";

/**
 * Ground-level terrain for a whole planet (GDD §3.3 levels 5-6), built in
 * square chunks around wherever the viewer stands. Large shapes (coastlines,
 * mountains) come from the planet's own surface map; local noise adds detail.
 * Everything is a function of global position, so the same place always looks
 * the same and the viewer can walk anywhere.
 *
 * Scene units: x grows eastward, z grows southward, measured from the landing
 * point (the origin). One unit is DEG_PER_UNIT degrees of arc.
 */

export const CHUNK = 40;
export const CHUNK_SEGMENTS = 20;
/** Degrees of latitude/longitude per scene unit. */
export const DEG_PER_UNIT = 3 / 320;
/** How many chunks around the viewer are drawn in each direction. */
export const CHUNK_RADIUS = 3;
export const MAX_LAT = 84;
const LAND_HEIGHT = 34;
const SEA_DEPTH = 14;

export interface WorldTerrain {
  heightAt: (x: number, z: number) => number;
  /** Latitude/longitude of a scene position. */
  toLatLon: (x: number, z: number) => { lat: number; lon: number };
  /** Scene z at which latitude reaches +-MAX_LAT. */
  zLimits: [number, number];
  originHeight: number;
  /** Rough height of the tallest land, for colouring. */
  peakHeight: number;
  seed: number;
}

export function createWorldTerrain(planetSeed: number, climate: Planet["parameters"]["climateProfile"], map: SurfaceMap, originLat: number, originLon: number): WorldTerrain {
  const noiseSeed = deriveSeed(planetSeed, "ground-detail") | 0;
  const rough = climate === "volcanic" ? 1.6 : climate === "oceanic" ? 0.7 : 1;
  const gx0 = originLon / DEG_PER_UNIT;
  const gz0 = -originLat / DEG_PER_UNIT;
  const heightAt = (x: number, z: number) => {
    const lat = originLat - z * DEG_PER_UNIT;
    const lon = originLon + x * DEG_PER_UNIT;
    const e = sampleElevation(map, Math.max(-89.9, Math.min(89.9, lat)), lon);
    const gx = gx0 + x;
    const gz = gz0 + z;
    const detail = (fbm(gx * 0.018, gz * 0.018, 3.3, noiseSeed, 5) - 0.5) * 2;
    const ridges = (fbm(gx * 0.05, gz * 0.05, 9.1, noiseSeed + 5, 3) - 0.5) * 2;
    const base = e >= 0 ? e * LAND_HEIGHT : e * SEA_DEPTH;
    const landness = Math.max(0, Math.min(1, (e + 0.03) / 0.08));
    return base + detail * 4 * rough + ridges * 1.5 * rough * landness + landness * 0.6 - 0.3;
  };
  return {
    heightAt,
    toLatLon: (x, z) => ({ lat: originLat - z * DEG_PER_UNIT, lon: originLon + x * DEG_PER_UNIT }),
    zLimits: [(originLat - MAX_LAT) / DEG_PER_UNIT, (originLat + MAX_LAT) / DEG_PER_UNIT],
    originHeight: heightAt(0, 0),
    peakHeight: LAND_HEIGHT * 0.75,
    seed: (planetSeed ^ 0x5bd1e995) >>> 0,
  };
}

export const chunkOf = (v: number) => Math.floor(v / CHUNK);

/** Chunk keys within CHUNK_RADIUS of a chunk. */
export function chunksAround(ci: number, cj: number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = -CHUNK_RADIUS; i <= CHUNK_RADIUS; i++) for (let j = -CHUNK_RADIUS; j <= CHUNK_RADIUS; j++) out.push([ci + i, cj + j]);
  return out;
}

/**
 * Deterministic scatter inside one chunk: positions in scene units plus a
 * random 0..1 value per item. Positions depend only on the chunk, so items stay
 * put as the viewer moves.
 */
export function chunkScatter(seed: number, label: string, ci: number, cj: number, count: number): [number, number, number][] {
  const rng = createRng(deriveSeed(seed, `${label}:${ci}:${cj}`));
  return Array.from({ length: count }, () => [(ci + rng.next()) * CHUNK, (cj + rng.next()) * CHUNK, rng.next()]);
}
