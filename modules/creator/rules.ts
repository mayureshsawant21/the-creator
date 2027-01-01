import { GENERATION_LIMITS } from "@/lib/config/simulation";
import { generatePlanet, generateStar } from "@/modules/cosmos/generation";
import type { ClimateProfile, SpectralClass, Universe } from "@/modules/universe/types";
import { previewIntroduceSpecies, previewMiracle, validateIntroduceSpecies, validateMiracle } from "@/modules/life/rules";
import type { CreatorCommand } from "./commands";

/**
 * Simulation-rule validation (GDD §7.3 step 3-4, §14.1). Runs after schema
 * validation and checks the command against the current universe and against
 * physical / logical contradictions. Errors block execution; warnings are shown
 * in the preview but the player may still approve.
 */

export interface RuleResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
}

export interface CommandPreview {
  summary: string;
  details: { label: string; value: string }[];
  /** New scene objects this command adds. */
  objectsAdded: number;
  objectsInUniverse: number;
  objectBudget: number;
}

export function countObjects(universe: Universe): number {
  return universe.starSystems.reduce(
    (sum, s) => sum + 1 + s.planets.reduce((ps, p) => ps + 1 + p.moons.length, 0),
    0,
  );
}

function climateContradictions(climate: ClimateProfile, ocean: number, continents: number): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (continents > 0 && ocean >= 0.98) {
    errors.push(`${continents} continent(s) cannot exist with ${Math.round(ocean * 100)}% ocean coverage. Lower ocean coverage below 98% or choose 0 continents for an ocean world.`);
  }
  if (continents === 0 && ocean < 0.98) {
    errors.push("With 0 continents the surface is entirely ocean. Set ocean coverage to at least 98%, or add continents.");
  }
  if (continents > 1 && ocean < 0.1) {
    errors.push("Separate continents need oceans between them. Use 1 continent (a single landmass) or raise ocean coverage to at least 10%.");
  }
  if (climate === "oceanic" && ocean < 0.6) {
    errors.push("An oceanic climate needs at least 60% ocean coverage.");
  }
  if (climate === "arid" && ocean > 0.5) {
    warnings.push("An arid climate with more than 50% ocean is unusual; the planet will have dry continents beside large seas.");
  }
  if (climate === "tropical" && ocean < 0.2) {
    warnings.push("A tropical climate with very little ocean will be hot and humid only near its small seas.");
  }
  return { errors, warnings };
}

export function validateCommandRules(universe: Universe, command: CreatorCommand): RuleResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!universe.genesis.workshopUnlocked) {
    errors.push("The Creator's Workshop is not unlocked yet. Complete the First Creation in Genesis.");
  }

  if (command.type === "CREATE_STAR_SYSTEM") {
    if (universe.starSystems.length >= GENERATION_LIMITS.maxStarSystems) {
      errors.push(`This universe already has the maximum of ${GENERATION_LIMITS.maxStarSystems} star systems for this version.`);
    }
    if (universe.starSystems.some((s) => s.name.toLowerCase() === command.name.toLowerCase())) {
      errors.push(`A star system named "${command.name}" already exists.`);
    }
    if (command.parameters.spectralClass === "O" || command.parameters.spectralClass === "B") {
      warnings.push("Class O and B stars are very hot and short-lived; their habitable zones are far out and wide.");
    }
  }

  if (command.type === "CREATE_PLANET") {
    const system = universe.starSystems.find((s) => s.id === command.systemId);
    if (!system) {
      errors.push("The chosen star system does not exist.");
    } else {
      if (system.planets.length >= GENERATION_LIMITS.maxPlanetsPerSystem) {
        errors.push(`${system.name} already has the maximum of ${GENERATION_LIMITS.maxPlanetsPerSystem} planets.`);
      }
      if (system.planets.some((p) => p.name.toLowerCase() === command.name.toLowerCase())) {
        errors.push(`${system.name} already has a planet named "${command.name}".`);
      }
    }
    const { oceanCoverage, continentCount, climateProfile, radiusEarth } = command.parameters;
    const c = climateContradictions(climateProfile as ClimateProfile, oceanCoverage, continentCount);
    errors.push(...c.errors);
    warnings.push(...c.warnings);
    if (radiusEarth > 2.5) warnings.push(`At ${radiusEarth} Earth radii this is a super-Earth with roughly ${radiusEarth.toFixed(1)}× Earth gravity.`);
    if (radiusEarth < 0.5 && command.parameters.moonCount > 2) warnings.push("A very small planet holding many moons is unusual but allowed.");
  }

  if (command.type === "INTRODUCE_SPECIES" || command.type === "PERFORM_MIRACLE") {
    if (!universe.genesis.established.time) errors.push("Life needs time to unfold. Establish the Law of Time in Genesis first.");
    const r = command.type === "INTRODUCE_SPECIES" ? validateIntroduceSpecies(universe, command) : validateMiracle(universe, command);
    errors.push(...r.errors);
    warnings.push(...r.warnings);
  }

  const budgetAfter = countObjects(universe) + objectsAddedBy(command);
  if (budgetAfter > GENERATION_LIMITS.objectBudget) {
    errors.push(`This would exceed the universe object budget (${budgetAfter}/${GENERATION_LIMITS.objectBudget}).`);
  }

  return { ok: errors.length === 0, errors, warnings };
}

export function objectsAddedBy(command: CreatorCommand): number {
  if (command.type === "CREATE_STAR_SYSTEM") return 1;
  if (command.type === "CREATE_PLANET") return 1 + command.parameters.moonCount;
  return 0;
}

const pct = (v: number) => `${Math.round(v * 100)}%`;

/** Human-readable preview of what the command will create (GDD §22.5). */
export function previewCommand(universe: Universe, command: CreatorCommand): CommandPreview {
  const base = {
    objectsAdded: objectsAddedBy(command),
    objectsInUniverse: countObjects(universe),
    objectBudget: GENERATION_LIMITS.objectBudget,
  };
  if (command.type === "CREATE_STAR_SYSTEM") {
    const star = generateStar(command.seed, command.parameters.spectralClass as SpectralClass);
    return {
      ...base,
      summary: `Create the star system ${command.name} around a class ${star.spectralClass} star.`,
      details: [
        { label: "Star class", value: star.spectralClass },
        { label: "Surface temperature", value: `${star.temperatureK.toLocaleString("en-IN")} K` },
        { label: "Luminosity", value: `${star.luminositySolar} × Sun` },
        { label: "Habitable zone", value: `${star.habitableZoneAu[0]}–${star.habitableZoneAu[1]} AU` },
        { label: "Seed", value: String(command.seed) },
      ],
    };
  }
  if (command.type === "INTRODUCE_SPECIES") return { ...base, ...previewIntroduceSpecies(universe, command) };
  if (command.type === "PERFORM_MIRACLE") return { ...base, ...previewMiracle(universe, command) };
  const system = universe.starSystems.find((s) => s.id === command.systemId);
  const p = command.parameters;
  const details = [
    { label: "Star system", value: system?.name ?? "Unknown" },
    { label: "Radius", value: `${p.radiusEarth} × Earth` },
    { label: "Moons", value: String(p.moonCount) },
    { label: "Ocean coverage", value: pct(p.oceanCoverage) },
    { label: "Continents", value: String(p.continentCount) },
    { label: "Climate", value: p.climateProfile },
    { label: "Seed", value: String(command.seed) },
  ];
  if (system) {
    const planet = generatePlanet({
      id: "preview",
      name: command.name,
      seed: command.seed,
      system,
      parameters: { ...p, climateProfile: p.climateProfile as ClimateProfile },
      createdAtSimMinutes: 0,
    });
    details.push(
      { label: "Orbit", value: `${planet.derived.orbitAu} AU (${planet.derived.orbitalPeriodDays} day year)` },
      { label: "Equilibrium temperature", value: `${planet.derived.equilibriumTempK} K` },
      { label: "In habitable zone", value: planet.derived.inHabitableZone ? "Yes" : "No" },
    );
  }
  return { ...base, summary: `Create the planet ${command.name}${system ? ` in ${system.name}` : ""}.`, details };
}
