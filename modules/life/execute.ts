import { LIFE_CONFIG } from "@/lib/config/simulation";
import type { IntroduceSpeciesCommand, PerformMiracleCommand } from "@/modules/creator/commands";
import type { Planet, PlanetLife, Species } from "@/modules/universe/types";
import { ARCHETYPES, type SpeciesArchetype } from "./archetypes";
import { emptyLife, habitatSuitability, isAlive, newSpecies } from "./simulate";
import { MIRACLE_INFO } from "./rules";

/**
 * Pure state changes for life commands. Validation has already run in
 * executeCommand; these only apply the effect and describe it.
 */

const lifeOf = (planet: Planet, sim: number): PlanetLife => planet.life ?? emptyLife(sim);

export function applyIntroduceSpecies(planet: Planet, command: IntroduceSpeciesCommand, sim: number): { planet: Planet; species: Species; message: string } {
  const life = lifeOf(planet, sim);
  const species = newSpecies(planet, command.archetype as SpeciesArchetype, sim, "created", command.name);
  // Keep ids unique even if the same archetype is reintroduced after going extinct.
  const taken = new Set(life.species.map((s) => s.id));
  let id = species.id;
  for (let n = 2; taken.has(id); n++) id = `${species.id}-${n}`;
  const placed = { ...species, id };
  const message = `${placed.name} ${ARCHETYPES[placed.archetype].trophic === "producer" ? "took root" : "were brought to life"} on ${planet.name}.`;
  return { planet: { ...planet, life: { ...life, species: [...life.species, placed], emergenceResolved: true } }, species: placed, message };
}

export function applyMiracle(planet: Planet, command: PerformMiracleCommand, sim: number): { planet: Planet; message: string; sparkedLife: boolean } {
  const life = lifeOf(planet, sim);
  const { lat, lon } = command.location;
  const label = MIRACLE_INFO[command.miracle].label;
  let next: PlanetLife = life;
  let detail = "";
  let sparkedLife = false;

  const grow = (pick: (s: Species) => boolean, amount: number) =>
    life.species.map((s) => {
      if (!isAlive(s) || !pick(s)) return s;
      const cap = habitatSuitability(planet, s.archetype);
      return { ...s, fill: Math.min(cap, s.fill + cap * amount) };
    });

  switch (command.miracle) {
    case "rain":
    case "calm":
      next = {
        ...life,
        effects: [...life.effects.filter((e) => e.untilSimMinutes > sim), { kind: command.miracle, untilSimMinutes: sim + LIFE_CONFIG.miracleWeatherMinutes, lat, lon }],
      };
      detail = command.miracle === "rain" ? " Clouds gathered and rain began to fall." : " The clouds parted.";
      break;
    case "bloom":
      next = { ...life, species: grow((s) => ARCHETYPES[s.archetype].trophic === "producer", LIFE_CONFIG.bloomFill) };
      detail = " Green life surged across the world.";
      break;
    case "abundance":
      next = { ...life, species: grow((s) => ARCHETYPES[s.archetype].trophic !== "producer", LIFE_CONFIG.abundanceFill) };
      detail = " Herds, shoals and hunters multiplied.";
      break;
    case "lightning": {
      const lifeless = !life.species.some(isAlive);
      if (lifeless && habitatSuitability(planet, "microbes") > 0) {
        const microbes = newSpecies(planet, "microbes", sim, "created", "Spark-born microbes");
        next = { ...life, species: [...life.species, microbes], emergenceResolved: true };
        detail = " The strike sparked the first living cells in the water.";
        sparkedLife = true;
      } else {
        detail = " Thunder rolled across the land.";
      }
      break;
    }
  }
  return { planet: { ...planet, life: next }, message: `Miracle on ${planet.name}: ${label}.${detail}`, sparkedLife };
}
