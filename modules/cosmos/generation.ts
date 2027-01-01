import { GENERATION_LIMITS } from "@/lib/config/simulation";
import { createRng, deriveSeed, type Rng } from "@/modules/universe/rng";
import type {
  ClimateProfile,
  Moon,
  Planet,
  PlanetDerived,
  PlanetParameters,
  SpectralClass,
  Star,
  StarSystem,
} from "@/modules/universe/types";

/**
 * Procedural cosmic generation (GDD §9.1). Simplified, physically *inspired*
 * relationships for gameplay; not a scientific astrophysics model.
 * Every function is pure: the same seed and inputs give the same result.
 */

interface SpectralProfile {
  temperatureK: [number, number];
  massSolar: [number, number];
  radiusSolar: [number, number];
  color: string;
  /** Relative frequency when the class is chosen randomly (skewed toward stable, long-lived stars). */
  weight: number;
}

export const SPECTRAL_PROFILES: Record<SpectralClass, SpectralProfile> = {
  O: { temperatureK: [30000, 45000], massSolar: [16, 40], radiusSolar: [6.6, 12], color: "#9bb0ff", weight: 0.5 },
  B: { temperatureK: [10000, 30000], massSolar: [2.1, 16], radiusSolar: [1.8, 6.6], color: "#aabfff", weight: 2 },
  A: { temperatureK: [7500, 10000], massSolar: [1.4, 2.1], radiusSolar: [1.4, 1.8], color: "#cad7ff", weight: 5 },
  F: { temperatureK: [6000, 7500], massSolar: [1.04, 1.4], radiusSolar: [1.15, 1.4], color: "#f8f7ff", weight: 12 },
  G: { temperatureK: [5200, 6000], massSolar: [0.8, 1.04], radiusSolar: [0.96, 1.15], color: "#fff4ea", weight: 20 },
  K: { temperatureK: [3700, 5200], massSolar: [0.45, 0.8], radiusSolar: [0.7, 0.96], color: "#ffd2a1", weight: 25 },
  M: { temperatureK: [2400, 3700], massSolar: [0.08, 0.45], radiusSolar: [0.1, 0.7], color: "#ffb46b", weight: 30 },
};

const SUN_TEMPERATURE_K = 5778;

function round(value: number, digits = 3): number {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
}

function pickWeightedClass(rng: Rng): SpectralClass {
  const entries = Object.entries(SPECTRAL_PROFILES) as [SpectralClass, SpectralProfile][];
  const total = entries.reduce((sum, [, p]) => sum + p.weight, 0);
  let roll = rng.next() * total;
  for (const [cls, profile] of entries) {
    roll -= profile.weight;
    if (roll <= 0) return cls;
  }
  return "G";
}

export function generateStar(seed: number, spectralClass?: SpectralClass): Star {
  const rng = createRng(deriveSeed(seed, "star"));
  const cls = spectralClass ?? pickWeightedClass(rng);
  const p = SPECTRAL_PROFILES[cls];
  // One shared "position within class" keeps temperature, mass and radius consistent.
  const t = rng.next();
  const lerp = ([a, b]: [number, number]) => a + (b - a) * t;
  const temperatureK = lerp(p.temperatureK);
  const radiusSolar = lerp(p.radiusSolar);
  const massSolar = lerp(p.massSolar);
  const luminositySolar = radiusSolar ** 2 * (temperatureK / SUN_TEMPERATURE_K) ** 4;
  return {
    spectralClass: cls,
    temperatureK: Math.round(temperatureK),
    massSolar: round(massSolar),
    radiusSolar: round(radiusSolar),
    luminositySolar: round(luminositySolar, 4),
    color: p.color,
    habitableZoneAu: [round(Math.sqrt(luminositySolar / 1.1)), round(Math.sqrt(luminositySolar / 0.53))],
  };
}

/** Place a system in a flattened spiral disc, keeping a minimum distance from existing systems. */
export function generateSystemPosition(
  seed: number,
  existing: readonly [number, number, number][],
  minDistance = 70,
): [number, number, number] {
  const radius = GENERATION_LIMITS.galaxyRadius;
  let best: [number, number, number] = [0, 0, 0];
  let bestClearance = -1;
  for (let attempt = 0; attempt < 24; attempt++) {
    const rng = createRng(deriveSeed(seed, `position:${attempt}`));
    const arm = rng.int(0, 2);
    const r = radius * (0.15 + 0.85 * Math.sqrt(rng.next()));
    const angle = (arm * 2 * Math.PI) / 3 + r * 0.008 + rng.range(-0.35, 0.35);
    const candidate: [number, number, number] = [
      round(Math.cos(angle) * r, 2),
      round(rng.range(-1, 1) * radius * 0.08, 2),
      round(Math.sin(angle) * r, 2),
    ];
    const clearance = existing.reduce(
      (min, pos) => Math.min(min, Math.hypot(pos[0] - candidate[0], pos[1] - candidate[1], pos[2] - candidate[2])),
      Infinity,
    );
    if (clearance >= minDistance) return candidate;
    if (clearance > bestClearance) {
      bestClearance = clearance;
      best = candidate;
    }
  }
  return best;
}

const SYLLABLES = ["ae", "lor", "vin", "tha", "sel", "mor", "ka", "ri", "on", "esh", "ul", "dra", "nym", "ix", "cae", "zor", "li", "an", "ve", "tor"];

/** Deterministic pronounceable name, e.g. "Velorian". */
export function generateName(seed: number): string {
  const rng = createRng(deriveSeed(seed, "name"));
  const count = rng.int(2, 3);
  let name = "";
  for (let i = 0; i < count; i++) name += rng.pick(SYLLABLES);
  return name.charAt(0).toUpperCase() + name.slice(1);
}

export function generateStarSystem(input: {
  id: string;
  name: string;
  seed: number;
  spectralClass?: SpectralClass;
  createdAtSimMinutes: number;
  existingPositions: readonly [number, number, number][];
}): StarSystem {
  return {
    id: input.id,
    name: input.name,
    seed: input.seed,
    createdAtSimMinutes: input.createdAtSimMinutes,
    position: generateSystemPosition(input.seed, input.existingPositions),
    star: generateStar(input.seed, input.spectralClass),
    planets: [],
  };
}

/** Where each climate tends to sit relative to the habitable zone (see chooseOrbitAu). */
const CLIMATE_ORBIT_BANDS: Record<ClimateProfile, [number, number]> = {
  volcanic: [0.35, 0.9],
  arid: [0.75, 1.05],
  tropical: [0.95, 1.15],
  oceanic: [1.0, 1.35],
  temperate: [1.05, 1.45],
  frozen: [1.6, 3.2],
};

function chooseOrbitAu(rng: Rng, star: Star, climate: ClimateProfile, existingOrbits: readonly number[]): number {
  const [inner, outer] = star.habitableZoneAu;
  const [lo, hi] = CLIMATE_ORBIT_BANDS[climate];
  // Band fractions: 1.0 = inner edge of the habitable zone, 1.45 = outer edge.
  const f = rng.range(lo, hi);
  let orbit = f < 1 ? inner * f : inner + ((f - 1) / 0.45) * (outer - inner);
  orbit = Math.max(0.01, orbit);
  // Keep a minimal spacing from existing planets: if the chosen orbit clashes,
  // take the free slot closest (logarithmically) to the original choice, so a
  // climate stays as near to its intended band as possible.
  const clashes = (o: number) => existingOrbits.some((e) => Math.max(e, o) / Math.min(e, o) < 1.18);
  if (clashes(orbit)) {
    const candidates: number[] = [];
    for (let k = 1; k <= 24; k++) {
      candidates.push(orbit * 1.08 ** k);
      if (orbit / 1.08 ** k > 0.01) candidates.push(orbit / 1.08 ** k);
    }
    orbit = candidates.find((c) => !clashes(c)) ?? orbit * 1.2 ** (existingOrbits.length + 1);
  }
  return round(orbit);
}

export function derivePlanet(
  seed: number,
  star: Star,
  params: PlanetParameters,
  existingOrbits: readonly number[],
): PlanetDerived {
  const rng = createRng(deriveSeed(seed, "planet-orbit"));
  const orbitAu = chooseOrbitAu(rng, star, params.climateProfile, existingOrbits);
  const orbitalPeriodDays = 365.25 * Math.sqrt(orbitAu ** 3 / star.massSolar);
  const equilibriumTempK = 278 * star.luminositySolar ** 0.25 / Math.sqrt(orbitAu);
  const [hzIn, hzOut] = star.habitableZoneAu;
  return {
    orbitAu,
    orbitalPeriodDays: round(orbitalPeriodDays, 1),
    rotationHours: round(rng.range(10, 40), 1),
    axialTiltDeg: round(rng.range(0, 35), 1),
    initialPhase: round(rng.range(0, Math.PI * 2), 4),
    // Simplification: assumes Earth-like density, so surface gravity scales with radius.
    surfaceGravityG: round(params.radiusEarth, 2),
    equilibriumTempK: Math.round(equilibriumTempK),
    inHabitableZone: orbitAu >= hzIn && orbitAu <= hzOut,
  };
}

export function generateMoons(seed: number, planetId: string, planetName: string, count: number): Moon[] {
  const moons: Moon[] = [];
  let orbit = 2.2;
  for (let i = 0; i < count; i++) {
    const moonSeed = deriveSeed(seed, `moon:${i}`);
    const rng = createRng(moonSeed);
    orbit += rng.range(0.7, 1.4);
    moons.push({
      id: `${planetId}-moon-${i + 1}`,
      name: `${planetName} ${String.fromCharCode(97 + i)}`,
      seed: moonSeed,
      relativeRadius: round(rng.range(0.08, 0.27)),
      orbitPlanetRadii: round(orbit, 2),
      orbitalPeriodDays: round(1.5 * orbit ** 1.5 * rng.range(0.8, 1.2), 2),
      initialPhase: round(rng.range(0, Math.PI * 2), 4),
    });
  }
  return moons;
}

export function generatePlanet(input: {
  id: string;
  name: string;
  seed: number;
  system: StarSystem;
  parameters: PlanetParameters;
  createdAtSimMinutes: number;
}): Planet {
  const existingOrbits = input.system.planets.map((p) => p.derived.orbitAu);
  return {
    id: input.id,
    name: input.name,
    seed: input.seed,
    systemId: input.system.id,
    createdAtSimMinutes: input.createdAtSimMinutes,
    parameters: { ...input.parameters },
    derived: derivePlanet(input.seed, input.system.star, input.parameters, existingOrbits),
    moons: generateMoons(input.seed, input.id, input.name, input.parameters.moonCount),
  };
}
