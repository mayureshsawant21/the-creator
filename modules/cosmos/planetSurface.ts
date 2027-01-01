import { createRng, deriveSeed } from "@/modules/universe/rng";
import type { ClimateProfile, PlanetParameters } from "@/modules/universe/types";

/**
 * Deterministic planet surface map (equirectangular RGBA pixels) used by the
 * renderer. Land is built from `continentCount` seeded blobs plus fractal
 * noise; the sea level is chosen so that the ocean fraction matches
 * `oceanCoverage`. Pure function => same planet always looks the same.
 */

export type Rgb = [number, number, number];

export interface Palette {
  deepWater: Rgb;
  shallowWater: Rgb;
  lowland: Rgb;
  highland: Rgb;
  peak: Rgb;
  /** Latitude (0-1, 1 = pole) above which ice forms. */
  iceLatitude: number;
}

export const PALETTES: Record<ClimateProfile, Palette> = {
  temperate: { deepWater: [12, 42, 92], shallowWater: [28, 92, 150], lowland: [62, 118, 58], highland: [118, 112, 74], peak: [230, 230, 235], iceLatitude: 0.82 },
  tropical: { deepWater: [8, 50, 100], shallowWater: [24, 130, 160], lowland: [34, 112, 44], highland: [86, 120, 52], peak: [160, 150, 110], iceLatitude: 0.95 },
  arid: { deepWater: [20, 50, 90], shallowWater: [50, 110, 140], lowland: [196, 158, 98], highland: [160, 104, 62], peak: [120, 78, 52], iceLatitude: 0.93 },
  oceanic: { deepWater: [6, 30, 86], shallowWater: [20, 96, 160], lowland: [70, 130, 80], highland: [100, 120, 90], peak: [210, 210, 215], iceLatitude: 0.85 },
  frozen: { deepWater: [40, 70, 110], shallowWater: [110, 150, 180], lowland: [200, 210, 220], highland: [170, 180, 195], peak: [245, 248, 252], iceLatitude: 0.35 },
  volcanic: { deepWater: [30, 20, 24], shallowWater: [70, 40, 30], lowland: [52, 44, 44], highland: [36, 30, 32], peak: [240, 110, 30], iceLatitude: 1.01 },
};

function hash3(x: number, y: number, z: number, seed: number): number {
  let h = seed ^ Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

function valueNoise3(x: number, y: number, z: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const xf = smooth(x - xi);
  const yf = smooth(y - yi);
  const zf = smooth(z - zi);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  const c = (dx: number, dy: number, dz: number) => hash3(xi + dx, yi + dy, zi + dz, seed);
  return l(
    l(l(c(0, 0, 0), c(1, 0, 0), xf), l(c(0, 1, 0), c(1, 1, 0), xf), yf),
    l(l(c(0, 0, 1), c(1, 0, 1), xf), l(c(0, 1, 1), c(1, 1, 1), xf), yf),
    zf,
  );
}

export function fbm(x: number, y: number, z: number, seed: number, octaves = 5): number {
  let amplitude = 0.5;
  let frequency = 1;
  let sum = 0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amplitude * valueNoise3(x * frequency, y * frequency, z * frequency, seed + i * 1013);
    norm += amplitude;
    amplitude *= 0.5;
    frequency *= 2.03;
  }
  return sum / norm;
}

function mix(a: Rgb, b: Rgb, t: number): Rgb {
  const k = Math.min(1, Math.max(0, t));
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

export interface SurfaceMap {
  width: number;
  height: number;
  /** RGBA, row-major, top row = north pole. */
  pixels: Uint8ClampedArray;
  /** Fraction of pixels (area-weighted) below sea level. */
  measuredOceanFraction: number;
  /** Raw elevation per pixel (same layout as pixels) and the sea level that splits land from water. */
  elevation: Float32Array;
  seaLevel: number;
  minElevation: number;
  maxElevation: number;
}

export function generateSurfaceMap(
  seed: number,
  params: Pick<PlanetParameters, "oceanCoverage" | "continentCount" | "climateProfile">,
  width = 256,
  height = 128,
): SurfaceMap {
  const rng = createRng(deriveSeed(seed, "surface"));
  const noiseSeed = deriveSeed(seed, "surface-noise") | 0;
  const centers = Array.from({ length: params.continentCount }, () => {
    const u = rng.next() * 2 - 1;
    const theta = rng.next() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    return { x: s * Math.cos(theta), y: u, z: s * Math.sin(theta), size: rng.range(0.45, 0.85) };
  });

  const elevation = new Float32Array(width * height);
  const weights = new Float32Array(height);
  for (let j = 0; j < height; j++) {
    const lat = Math.PI / 2 - ((j + 0.5) / height) * Math.PI;
    weights[j] = Math.cos(lat);
    for (let i = 0; i < width; i++) {
      const lon = ((i + 0.5) / width) * Math.PI * 2;
      const x = Math.cos(lat) * Math.cos(lon);
      const y = Math.sin(lat);
      const z = Math.cos(lat) * Math.sin(lon);
      let continental = 0;
      for (const c of centers) {
        const d = Math.acos(Math.min(1, Math.max(-1, x * c.x + y * c.y + z * c.z)));
        continental = Math.max(continental, Math.exp(-((d / c.size) ** 2) * 2.2));
      }
      const detail = fbm(x * 2.2 + 11, y * 2.2 + 7, z * 2.2 + 3, noiseSeed);
      elevation[j * width + i] = centers.length ? continental * 0.75 + detail * 0.45 : detail * 0.3;
    }
  }

  // Area-weighted quantile: sea level such that `oceanCoverage` of the surface is water.
  const order = Array.from(elevation.keys()).sort((a, b) => elevation[a]! - elevation[b]!);
  const totalWeight = weights.reduce((s, w) => s + w * width, 0);
  const target = params.continentCount === 0 ? 1 : params.oceanCoverage;
  let accumulated = 0;
  let seaLevel = -Infinity;
  for (const idx of order) {
    const w = weights[Math.floor(idx / width)]!;
    if (accumulated + w > target * totalWeight) break;
    accumulated += w;
    seaLevel = elevation[idx]!;
  }
  const maxElevation = elevation[order[order.length - 1]!]!;
  const minElevation = elevation[order[0]!]!;

  const palette = PALETTES[params.climateProfile];
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let j = 0; j < height; j++) {
    const latitude = Math.abs(1 - ((j + 0.5) / height) * 2);
    for (let i = 0; i < width; i++) {
      const idx = j * width + i;
      const e = elevation[idx]!;
      let color: Rgb;
      if (e <= seaLevel) {
        const depth = (seaLevel - e) / Math.max(1e-6, seaLevel - minElevation);
        color = mix(palette.shallowWater, palette.deepWater, depth * 1.6);
      } else {
        const h = (e - seaLevel) / Math.max(1e-6, maxElevation - seaLevel);
        color = h < 0.55 ? mix(palette.lowland, palette.highland, h / 0.55) : mix(palette.highland, palette.peak, (h - 0.55) / 0.45);
      }
      const iceNoise = fbm(i * 0.05, j * 0.05, 5, noiseSeed + 77, 3) * 0.12;
      if (latitude + iceNoise > palette.iceLatitude) color = mix(color, [240, 245, 250], 0.85);
      const o = idx * 4;
      pixels[o] = color[0];
      pixels[o + 1] = color[1];
      pixels[o + 2] = color[2];
      pixels[o + 3] = 255;
    }
  }

  return { width, height, pixels, measuredOceanFraction: accumulated / totalWeight, elevation, seaLevel, minElevation, maxElevation };
}

/**
 * Elevation relative to sea level at a point (degrees; lon 0-360 increasing
 * eastward, matching map columns), bilinearly interpolated and normalised so
 * that 1 is the highest peak and -1 the deepest sea floor.
 */
export function sampleElevation(map: SurfaceMap, lat: number, lon: number): number {
  const x = ((((lon % 360) + 360) % 360) / 360) * map.width - 0.5;
  const y = ((90 - Math.max(-89.9, Math.min(89.9, lat))) / 180) * map.height - 0.5;
  const x0 = Math.floor(x);
  const y0 = Math.max(0, Math.min(map.height - 2, Math.floor(y)));
  const tx = x - x0;
  const ty = Math.max(0, Math.min(1, y - y0));
  const at = (i: number, j: number) => map.elevation[j * map.width + (((i % map.width) + map.width) % map.width)]!;
  const e = (at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx) * (1 - ty) + (at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx) * ty;
  return e >= map.seaLevel
    ? (e - map.seaLevel) / Math.max(1e-6, map.maxElevation - map.seaLevel)
    : -(map.seaLevel - e) / Math.max(1e-6, map.seaLevel - map.minElevation);
}

/** A good default landing spot: the land point closest to the sea (a coast), or the equator on ocean worlds. */
export function suggestLanding(map: SurfaceMap): { lat: number; lon: number } {
  let best = { lat: 0, lon: 0, score: Infinity };
  for (let j = Math.floor(map.height * 0.2); j < map.height * 0.8; j += 2) {
    for (let i = 0; i < map.width; i += 2) {
      const lat = 90 - ((j + 0.5) / map.height) * 180;
      const lon = ((i + 0.5) / map.width) * 360;
      const e = sampleElevation(map, lat, lon);
      if (e <= 0) continue;
      const score = e + Math.abs(lat) / 300;
      if (score < best.score) best = { lat, lon, score };
    }
  }
  return { lat: Math.round(best.lat * 10) / 10, lon: Math.round(best.lon * 10) / 10 };
}

/** Deterministic background starfield for the cosmic scene. */
export function generateStarfield(seed: number, count: number, radius: number) {
  const rng = createRng(deriveSeed(seed, "starfield"));
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const tints: Rgb[] = [[0.75, 0.82, 1], [1, 1, 1], [1, 0.95, 0.85], [1, 0.82, 0.62]];
  for (let i = 0; i < count; i++) {
    const u = rng.next() * 2 - 1;
    const theta = rng.next() * Math.PI * 2;
    const r = radius * (0.55 + 0.45 * rng.next());
    const s = Math.sqrt(1 - u * u);
    positions[i * 3] = r * s * Math.cos(theta);
    positions[i * 3 + 1] = r * u;
    positions[i * 3 + 2] = r * s * Math.sin(theta);
    const tint = rng.pick(tints);
    const brightness = 0.4 + 0.6 * rng.next() ** 2;
    colors[i * 3] = tint[0] * brightness;
    colors[i * 3 + 1] = tint[1] * brightness;
    colors[i * 3 + 2] = tint[2] * brightness;
  }
  return { positions, colors };
}
