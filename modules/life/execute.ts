import { LIFE_CONFIG } from "@/lib/config/simulation";
import type { IntroduceSpeciesCommand, PerformMiracleCommand } from "@/modules/creator/commands";
import type { LifeEffect, Planet, PlanetLife, Species } from "@/modules/universe/types";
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

  const info = (s: Species) => ARCHETYPES[s.archetype];
  const isLand = (s: Species) => info(s).habitat === "land";
  const isPlant = (s: Species) => info(s).trophic === "producer";
  /** Remove a fraction of each matching population; a loss never wipes a population out in one blow. */
  const harm = (species: Species[], pick: (s: Species) => boolean, fraction: number) =>
    species.map((s) => (isAlive(s) && pick(s) ? { ...s, fill: Math.max(LIFE_CONFIG.extinctionFill * 10, s.fill * (1 - fraction)), status: "declining" as const } : s));
  const weather = (kind: LifeEffect["kind"], minutes = LIFE_CONFIG.miracleWeatherMinutes): PlanetLife => ({
    ...life,
    effects: [...life.effects.filter((e) => e.untilSimMinutes > sim), { kind, untilSimMinutes: sim + minutes, lat, lon }],
  });
  const L = LIFE_CONFIG.losses;

  switch (command.miracle) {
    case "rain":
      next = weather("rain");
      detail = " Clouds gathered and rain began to fall.";
      break;
    case "calm":
      next = weather("calm");
      detail = " The clouds parted.";
      break;
    case "bloom":
      next = { ...life, species: grow(isPlant, LIFE_CONFIG.bloomFill) };
      detail = " Green life surged across the world.";
      break;
    case "abundance":
      next = { ...life, species: grow((s) => !isPlant(s), LIFE_CONFIG.abundanceFill) };
      detail = " Herds, shoals and hunters multiplied.";
      break;
    case "heal":
      next = {
        ...life,
        species: life.species.map((s) => {
          if (!isAlive(s)) return s;
          const cap = habitatSuitability(planet, s.archetype);
          const fill = Math.max(s.fill, cap * LIFE_CONFIG.healFill);
          return fill > s.fill ? { ...s, fill, status: "growing" as const } : s;
        }),
      };
      detail = " Weak and dwindling populations were made whole.";
      break;
    case "revive": {
      const living = new Set(life.species.filter(isAlive).map((s) => s.archetype));
      const revived: string[] = [];
      const species = life.species.map((s) => {
        if (s.status !== "extinct" || living.has(s.archetype) || habitatSuitability(planet, s.archetype) === 0) return s;
        living.add(s.archetype);
        revived.push(s.name);
        const fresh = newSpecies(planet, s.archetype, sim, s.origin, s.name);
        return { ...s, fill: fresh.fill, status: "growing" as const, extinctAtSimMinutes: null, established: false, trendPerDay: 0 };
      });
      next = { ...life, species };
      detail = revived.length ? ` ${revived.join(", ")} returned to life.` : "";
      break;
    }
    case "warm":
    case "cool": {
      const sign = command.miracle === "warm" ? 1 : -1;
      const shift = Math.max(-LIFE_CONFIG.maxTempShiftK, Math.min(LIFE_CONFIG.maxTempShiftK, (life.tempShiftK ?? 0) + sign * LIFE_CONFIG.tempStepK));
      next = { ...life, tempShiftK: shift };
      detail = sign > 0 ? " The whole world grew warmer." : " The whole world grew cooler.";
      break;
    }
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
    case "wildfire": {
      let species = harm(life.species, (s) => isLand(s) && isPlant(s), L.wildfire.landPlants);
      species = harm(species, (s) => isLand(s) && !isPlant(s), L.wildfire.landAnimals);
      next = { ...life, species };
      detail = " Flames swept across the land.";
      break;
    }
    case "flood": {
      const flooded = weather("flood");
      next = { ...flooded, species: harm(life.species, isLand, L.flood.land) };
      next = { ...next, species: next.species.map((s) => (isAlive(s) && !isLand(s) && isPlant(s) ? { ...s, fill: Math.min(habitatSuitability(planet, s.archetype), s.fill - habitatSuitability(planet, s.archetype) * L.flood.oceanPlants) } : s)) };
      detail = " The waters rose over the land.";
      break;
    }
    case "drought":
      next = weather("drought", LIFE_CONFIG.droughtMinutes);
      detail = " The rain stopped and the land began to dry.";
      break;
    case "blizzard": {
      const storm = weather("blizzard");
      let species = harm(life.species, (s) => isLand(s) && isPlant(s), L.blizzard.landPlants);
      species = harm(species, (s) => isLand(s) && !isPlant(s), L.blizzard.landAnimals);
      next = { ...storm, species };
      detail = " A freezing storm swept in.";
      break;
    }
    case "earthquake":
      next = { ...life, species: harm(life.species, (s) => isLand(s) && !isPlant(s), L.earthquake.landAnimals) };
      detail = " The ground shook and split.";
      break;
    case "plague":
      next = { ...life, species: harm(life.species, (s) => !isPlant(s), L.plague.animals) };
      detail = " Sickness spread through the animals.";
      break;
    case "meteor":
      next = { ...life, species: harm(life.species, () => true, L.meteor.all) };
      detail = " Fire fell from the sky and the world shook.";
      break;
    case "aurora":
      next = weather("aurora");
      detail = " Curtains of light rippled across the night sky.";
      break;
    case "rainbow":
      next = weather("rainbow", 6 * 60);
      detail = " A rainbow arched across the sky.";
      break;
  }
  return { planet: { ...planet, life: next }, message: `Miracle on ${planet.name}: ${label}.${detail}`, sparkedLife };
}
