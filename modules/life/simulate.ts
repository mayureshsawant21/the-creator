import { LIFE_CONFIG } from "@/lib/config/simulation";
import { createRng, deriveSeed } from "@/modules/universe/rng";
import type { Planet, PlanetLife, Species, SpeciesStatus } from "@/modules/universe/types";
import { ARCHETYPES, type SpeciesArchetype } from "./archetypes";

/**
 * Population simulation (GDD §9.3, MVP 2). Each species is a population that
 * grows logistically toward what its habitat can hold, eats what it is allowed
 * to eat, and is eaten by what hunts it. It is a deterministic function of sim
 * time, so offline catch-up and live play produce the same result.
 */

const MINUTES_PER_DAY = 1440;
const EARTH_OCEAN = 0.71;

export const emptyLife = (simMinutes: number): PlanetLife => ({ species: [], lastSimMinutes: simMinutes, effects: [], emergenceResolved: false });

/** The planet's equilibrium temperature plus any warming or cooling the Creator applied. */
export function worldTempK(planet: Planet): number {
  return planet.derived.equilibriumTempK + (planet.life?.tempShiftK ?? 0);
}

/** How well an archetype can live on this planet, 0 (impossible) to 1 (ideal). */
export function habitatSuitability(planet: Planet, archetype: SpeciesArchetype): number {
  const info = ARCHETYPES[archetype];
  const ocean = planet.parameters.oceanCoverage;
  const area = info.habitat === "ocean" ? ocean : 1 - ocean;
  if (area < 0.02) return 0;
  const tolerance = archetype === "microbes" ? 140 : 55;
  const t = worldTempK(planet);
  const temperature = Math.max(0, Math.min(1, 1 - (Math.max(0, Math.abs(t - 280) - tolerance) / 70)));
  const zone = planet.derived.inHabitableZone ? 1 : 0.8;
  return Math.round(info.climate[planet.parameters.climateProfile] * temperature * zone * 1000) / 1000;
}

export function suitabilityReason(planet: Planet, archetype: SpeciesArchetype): string | null {
  const info = ARCHETYPES[archetype];
  const ocean = planet.parameters.oceanCoverage;
  if (info.habitat === "ocean" && ocean < 0.02) return `${info.label} need oceans, and ${planet.name} has almost none.`;
  if (info.habitat === "land" && 1 - ocean < 0.02) return `${info.label} need land, and ${planet.name} is almost entirely ocean.`;
  if (info.climate[planet.parameters.climateProfile] === 0) return `${info.label} cannot survive a ${planet.parameters.climateProfile} climate.`;
  if (habitatSuitability(planet, archetype) === 0) {
    const t = Math.round(worldTempK(planet));
    return `${planet.name} is too ${t > 280 ? "hot" : "cold"} (${t - 273} °C) for ${info.label.toLowerCase()}.`;
  }
  return null;
}

/** Headcount for display, scaled by the planet's size and habitat area. */
export function headcount(planet: Planet, species: Species): number {
  const info = ARCHETYPES[species.archetype];
  const ocean = planet.parameters.oceanCoverage;
  const area = info.habitat === "ocean" ? ocean / EARTH_OCEAN : (1 - ocean) / (1 - EARTH_OCEAN);
  return species.fill * info.unitsAtCapacity * area * planet.parameters.radiusEarth ** 2;
}

export function isAlive(s: Species) {
  return s.status !== "extinct";
}

export function livingSpecies(planet: Planet): Species[] {
  return planet.life?.species.filter(isAlive) ?? [];
}

export function rainActive(life: PlanetLife, simMinutes: number) {
  return life.effects.some((e) => (e.kind === "rain" || e.kind === "flood") && e.untilSimMinutes > simMinutes);
}

export function droughtActive(life: PlanetLife, simMinutes: number) {
  return life.effects.some((e) => e.kind === "drought" && e.untilSimMinutes > simMinutes);
}

interface GrowthMods {
  rain: boolean;
  drought: boolean;
}

function statusFor(s: Species, cap: number): SpeciesStatus {
  if (s.fill <= 0) return "extinct";
  if (s.fill < 0.01 && s.trendPerDay <= 0) return "endangered";
  if (s.trendPerDay < -0.002) return "declining";
  if (cap > 0 && s.fill >= cap * 0.8) return "thriving";
  return "growing";
}

export interface LifeEvent {
  type: string;
  message: string;
  refs: Record<string, string>;
}

/** Sim minute at which microbes would emerge naturally on this planet, or null if they cannot. */
export function naturalEmergenceTime(planet: Planet): number | null {
  if (habitatSuitability(planet, "microbes") < LIFE_CONFIG.emergenceMinSuitability) return null;
  const rng = createRng(deriveSeed(planet.seed, "emergence"));
  const days = LIFE_CONFIG.emergenceDays.min + rng.next() * (LIFE_CONFIG.emergenceDays.max - LIFE_CONFIG.emergenceDays.min);
  return planet.createdAtSimMinutes + days * MINUTES_PER_DAY;
}

export function newSpecies(planet: Planet, archetype: SpeciesArchetype, simMinutes: number, origin: Species["origin"], name?: string): Species {
  const info = ARCHETYPES[archetype];
  const cap = habitatSuitability(planet, archetype);
  return {
    id: `sp-${archetype}-${Math.round(simMinutes)}`,
    archetype,
    name: name?.trim() || info.label,
    origin,
    introducedAtSimMinutes: simMinutes,
    fill: Math.min(cap, info.startingFill),
    trendPerDay: 0,
    status: "growing",
    established: false,
    extinctAtSimMinutes: null,
  };
}

/** One explicit step of `dtDays` for every living species. */
function step(planet: Planet, species: Species[], dtDays: number, mods: GrowthMods): number[] {
  const caps = species.map((s) => habitatSuitability(planet, s.archetype));
  const fills = species.map((s) => (isAlive(s) ? s.fill : 0));
  const next = fills.slice();
  species.forEach((s, i) => {
    if (fills[i]! <= 0) return;
    const info = ARCHETYPES[s.archetype];
    const f = fills[i]!;
    let cap = caps[i]!;
    let r = info.growthPerDay;
    if (info.trophic === "producer") {
      if (mods.rain) r *= LIFE_CONFIG.rainGrowthBoost;
      if (mods.drought && info.habitat === "land") r *= LIFE_CONFIG.droughtGrowthFactor;
    } else {
      // Food available: how full the populations it eats are, relative to their own habitat.
      let food = 0;
      species.forEach((p, j) => {
        if (info.eats.includes(p.archetype) && fills[j]! > 0) food += fills[j]! / Math.max(0.01, caps[j]!);
      });
      cap *= Math.min(1, food * 1.25);
    }
    let growth = cap > 1e-6 ? r * f * (1 - f / cap) : -LIFE_CONFIG.starvationPerDay * f;
    growth = Math.max(growth, -LIFE_CONFIG.starvationPerDay * f);
    // Being eaten.
    let eaten = 0;
    species.forEach((c, j) => {
      const ci = ARCHETYPES[c.archetype];
      if (fills[j]! > 0 && ci.eats.includes(s.archetype)) eaten += LIFE_CONFIG.grazingPressure * ci.growthPerDay * fills[j]! * f;
    });
    next[i] = Math.min(1, Math.max(0, f + (growth - eaten) * dtDays));
  });
  return next;
}

/**
 * Advance a planet's life to `toSim`. Returns the new life state and any
 * notable events (natural emergence, establishment, extinction).
 */
export function simulateLife(planet: Planet, toSim: number): { life: PlanetLife | undefined; events: LifeEvent[] } {
  let life = planet.life;
  const events: LifeEvent[] = [];
  const refs = { systemId: planet.systemId, planetId: planet.id };

  // Natural emergence (GDD §5.5 route 1): simple life arises on suitable worlds given time.
  if (!life || (!life.emergenceResolved && life.species.length === 0)) {
    const at = naturalEmergenceTime(planet);
    if (at === null) {
      life = { ...(life ?? emptyLife(toSim)), emergenceResolved: true };
    } else if (toSim >= at) {
      const microbes = newSpecies(planet, "microbes", at, "emerged");
      life = { ...(life ?? emptyLife(at)), species: [microbes], lastSimMinutes: at, emergenceResolved: true };
      events.push({ type: "LIFE_EMERGED", message: `Life emerged on its own on ${planet.name}: primordial microbes appeared in its waters.`, refs: { ...refs, speciesId: microbes.id } });
    } else if (!life) {
      return { life: undefined, events };
    }
  }
  if (!life) return { life, events };

  const from = life.lastSimMinutes;
  if (toSim <= from || !life.species.some(isAlive)) {
    return { life: { ...life, lastSimMinutes: Math.max(from, toSim), effects: life.effects.filter((e) => e.untilSimMinutes > toSim) }, events };
  }

  const totalDays = (toSim - from) / MINUTES_PER_DAY;
  const steps = Math.min(LIFE_CONFIG.maxStepsPerSync, Math.max(1, Math.ceil(totalDays / LIFE_CONFIG.stepDays)));
  const dt = totalDays / steps;
  const start = life.species.map((s) => s.fill);
  let species = life.species.map((s) => ({ ...s }));
  for (let k = 0; k < steps; k++) {
    const sim = from + k * dt * MINUTES_PER_DAY;
    const fills = step(planet, species, dt, { rain: rainActive(life, sim), drought: droughtActive(life, sim) });
    species = species.map((s, i) => {
      if (!isAlive(s)) return s;
      const fill = fills[i]! < LIFE_CONFIG.extinctionFill ? 0 : fills[i]!;
      if (fill === 0) {
        events.push({ type: "SPECIES_EXTINCT", message: `${s.name} died out on ${planet.name}.`, refs: { ...refs, speciesId: s.id } });
        return { ...s, fill: 0, status: "extinct" as const, extinctAtSimMinutes: sim + dt * MINUTES_PER_DAY };
      }
      const cap = habitatSuitability(planet, s.archetype);
      if (!s.established && fill >= cap * 0.5) {
        events.push({ type: "SPECIES_ESTABLISHED", message: `${s.name} became established on ${planet.name}.`, refs: { ...refs, speciesId: s.id } });
        return { ...s, fill, established: true };
      }
      return { ...s, fill };
    });
  }
  species = species.map((s, i) => {
    if (!isAlive(s)) return s;
    const trendPerDay = (s.fill - start[i]!) / Math.max(1e-6, totalDays);
    const withTrend = { ...s, trendPerDay: Math.round(trendPerDay * 1e5) / 1e5 };
    return { ...withTrend, status: statusFor(withTrend, habitatSuitability(planet, s.archetype)) };
  });
  return { life: { ...life, species, lastSimMinutes: toSim, effects: life.effects.filter((e) => e.untilSimMinutes > toSim) }, events };
}

const WEATHER_KINDS = new Set(["rain", "calm", "flood", "drought", "blizzard"]);

/** Deterministic local weather (GDD §9.2 "simple weather"), in 6-hour blocks, plus any miracles nearby. */
export function weatherAt(planet: Planet, simMinutes: number, lat: number, lon: number) {
  const block = Math.floor(simMinutes / 360);
  const region = `${Math.round(lat / 15)}:${Math.round(lon / 15)}`;
  const rng = createRng(deriveSeed(planet.seed, `weather-${block}-${region}`));
  const humidity = { temperate: 0.45, tropical: 0.7, oceanic: 0.65, arid: 0.1, frozen: 0.3, volcanic: 0.2 }[planet.parameters.climateProfile];
  let cloud = Math.min(1, rng.next() * 0.6 + humidity * 0.6);
  let raining = rng.next() < humidity * 0.5;
  const dLon = (a: number, b: number) => Math.abs((((a - b) % 360) + 540) % 360 - 180);
  const near = planet.life?.effects.filter((e) => e.untilSimMinutes > simMinutes && Math.abs(e.lat - lat) < 20 && dLon(e.lon, lon) < 20) ?? [];
  const weather = near.filter((e) => WEATHER_KINDS.has(e.kind)).at(-1)?.kind ?? null;
  const cold = worldTempK(planet) < 262 || planet.parameters.climateProfile === "frozen";
  let snowing = false;
  if (weather === "rain" || weather === "flood") {
    raining = true;
    cloud = Math.max(cloud, weather === "flood" ? 0.95 : 0.85);
  } else if (weather === "calm") {
    raining = false;
    cloud = 0.05;
  } else if (weather === "drought") {
    raining = false;
    cloud = 0;
  } else if (weather === "blizzard") {
    raining = true;
    snowing = true;
    cloud = 1;
  }
  if (raining && cold) snowing = true;
  return {
    cloud,
    raining,
    snowing,
    byMiracle: weather,
    flood: weather === "flood",
    drought: weather === "drought",
    aurora: near.some((e) => e.kind === "aurora"),
    rainbow: near.some((e) => e.kind === "rainbow"),
  };
}
