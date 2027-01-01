import type { Moon, Planet, Star, StarSystem } from "@/modules/universe/types";

/**
 * Render-space layout. Real distances span many orders of magnitude, so the
 * scene uses a compressed (logarithmic) scale. Orbital *positions* are driven
 * by the simulation clock, so what you see is what the simulation says.
 */

export function starVisualRadius(star: Star): number {
  return 1 + 1.2 * Math.log10(1 + star.radiusSolar);
}

export function planetVisualRadius(planet: Planet): number {
  return 0.35 + 0.25 * planet.parameters.radiusEarth;
}

/** Orbit radius in scene units, scaled relative to the star's habitable zone. */
export function orbitSceneRadius(planet: Planet, star: Star): number {
  const reference = Math.max(0.005, star.habitableZoneAu[0]);
  return starVisualRadius(star) + 4 + 10 * Math.log2(1 + planet.derived.orbitAu / reference);
}

export function systemExtent(system: StarSystem): number {
  const star = starVisualRadius(system.star);
  return system.planets.reduce((max, p) => Math.max(max, orbitSceneRadius(p, system.star) + planetVisualRadius(p) * 6), star + 8);
}

const MINUTES_PER_DAY = 1440;

export function orbitAngle(periodDays: number, initialPhase: number, simMinutes: number): number {
  return initialPhase + (2 * Math.PI * (simMinutes / MINUTES_PER_DAY)) / Math.max(0.01, periodDays);
}

/** Planet position relative to its star, in scene units. */
export function planetLocalPosition(planet: Planet, star: Star, simMinutes: number): [number, number, number] {
  const r = orbitSceneRadius(planet, star);
  const a = orbitAngle(planet.derived.orbitalPeriodDays, planet.derived.initialPhase, simMinutes);
  return [Math.cos(a) * r, 0, -Math.sin(a) * r];
}

export function moonLocalPosition(moon: Moon, planet: Planet, simMinutes: number): [number, number, number] {
  const r = moon.orbitPlanetRadii * planetVisualRadius(planet) * 0.75;
  const a = orbitAngle(moon.orbitalPeriodDays, moon.initialPhase, simMinutes);
  return [Math.cos(a) * r, Math.sin(a) * r * 0.15, -Math.sin(a) * r];
}

/** Planet self-rotation angle from its day length. */
export function spinAngle(planet: Planet, simMinutes: number): number {
  return (2 * Math.PI * (simMinutes / 60)) / Math.max(1, planet.derived.rotationHours);
}
