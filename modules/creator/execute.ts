import { generatePlanet, generateStarSystem } from "@/modules/cosmos/generation";
import { appendEvent } from "@/modules/events/log";
import type { ClimateProfile, EventSource, SpectralClass, Universe } from "@/modules/universe/types";
import { applyIntroduceSpecies, applyMiracle } from "@/modules/life/execute";
import { findPlanet, updatePlanet } from "@/modules/life/rules";
import { parseCommand, type CreatorCommand } from "./commands";
import { validateCommandRules } from "./rules";

export class CommandRejectedError extends Error {
  constructor(public readonly errors: string[]) {
    super(errors.join(" "));
  }
}

export interface ExecutionResult {
  universe: Universe;
  createdId: string;
  message: string;
}

/**
 * The only path by which Creator commands change the universe ("authorised
 * execution", GDD §14.1). Re-validates schema and rules every time, so neither
 * the UI nor the assistant can bypass checks.
 */
export function executeCommand(
  universe: Universe,
  input: unknown,
  source: Exclude<EventSource, "system">,
  now: Date,
  proposalId?: string,
): ExecutionResult {
  const parsed = parseCommand(input);
  if (!parsed.ok || !parsed.command) throw new CommandRejectedError(parsed.errors);
  const command: CreatorCommand = parsed.command;
  const rules = validateCommandRules(universe, command);
  if (!rules.ok) throw new CommandRejectedError(rules.errors);

  const sim = universe.clock.simMinutes;
  const refs: Record<string, string> = proposalId ? { proposalId } : {};

  if (command.type === "CREATE_STAR_SYSTEM") {
    const id = `sys-${universe.seed.toString(36)}-${(universe.events.at(-1)?.seq ?? 0) + 1}`;
    const system = generateStarSystem({
      id,
      name: command.name,
      seed: command.seed,
      spectralClass: command.parameters.spectralClass as SpectralClass,
      createdAtSimMinutes: sim,
      existingPositions: universe.starSystems.map((s) => s.position),
    });
    const message = `Star system ${system.name} was created around a class ${system.star.spectralClass} star.`;
    const next = appendEvent(
      { ...universe, starSystems: [...universe.starSystems, system] },
      { type: "STAR_SYSTEM_CREATED", category: "creation", source, message, refs: { ...refs, systemId: id } },
      now,
    );
    return { universe: next, createdId: id, message };
  }

  if (command.type === "INTRODUCE_SPECIES" || command.type === "PERFORM_MIRACLE") {
    const { planet, system } = findPlanet(universe, command.planetId)!;
    const baseRefs = { ...refs, systemId: system.id, planetId: planet.id };
    if (command.type === "INTRODUCE_SPECIES") {
      const r = applyIntroduceSpecies(planet, command, sim);
      const next = appendEvent(
        updatePlanet(universe, planet.id, () => r.planet),
        { type: "SPECIES_INTRODUCED", category: "life", source, message: r.message, refs: { ...baseRefs, speciesId: r.species.id } },
        now,
      );
      return { universe: next, createdId: r.species.id, message: r.message };
    }
    const r = applyMiracle(planet, command, sim);
    const next = appendEvent(
      updatePlanet(universe, planet.id, () => r.planet),
      { type: "MIRACLE_PERFORMED", category: "miracle", source, message: r.message, refs: { ...baseRefs, miracle: command.miracle } },
      now,
    );
    return { universe: next, createdId: planet.id, message: r.message };
  }

  const system = universe.starSystems.find((s) => s.id === command.systemId)!;
  const id = `pl-${universe.seed.toString(36)}-${(universe.events.at(-1)?.seq ?? 0) + 1}`;
  const planet = generatePlanet({
    id,
    name: command.name,
    seed: command.seed,
    system,
    parameters: { ...command.parameters, climateProfile: command.parameters.climateProfile as ClimateProfile },
    createdAtSimMinutes: sim,
  });
  const message = `Planet ${planet.name} was formed in ${system.name} at ${planet.derived.orbitAu} AU${planet.moons.length ? ` with ${planet.moons.length} moon(s)` : ""}.`;
  const next = appendEvent(
    {
      ...universe,
      starSystems: universe.starSystems.map((s) => (s.id === system.id ? { ...s, planets: [...s.planets, planet] } : s)),
    },
    { type: "PLANET_CREATED", category: "creation", source, message, refs: { ...refs, systemId: system.id, planetId: id } },
    now,
  );
  return { universe: next, createdId: id, message };
}
