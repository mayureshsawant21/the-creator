import { LIFE_CONFIG } from "@/lib/config/simulation";
import type { IntroduceSpeciesCommand, PerformMiracleCommand } from "@/modules/creator/commands";
import type { Planet, StarSystem, Universe } from "@/modules/universe/types";
import { ARCHETYPES, type SpeciesArchetype } from "./archetypes";
import { habitatSuitability, headcount, livingSpecies, newSpecies, suitabilityReason, worldTempK } from "./simulate";

export function findPlanet(universe: Universe, planetId: string): { system: StarSystem; planet: Planet } | null {
  for (const system of universe.starSystems) {
    const planet = system.planets.find((p) => p.id === planetId);
    if (planet) return { system, planet };
  }
  return null;
}

export type MiracleGroup = "blessing" | "wrath" | "wonder";

export const MIRACLE_INFO: Record<PerformMiracleCommand["miracle"], { label: string; effect: string; group: MiracleGroup; icon: string }> = {
  rain: { group: "blessing", icon: "☂", label: "Summon rain", effect: "Rain falls here for 12 game hours. While it rains, plants and algae on this world grow faster." },
  calm: { group: "blessing", icon: "☀", label: "Calm the skies", effect: "Clears clouds and rain here for 12 game hours." },
  bloom: { group: "blessing", icon: "❀", label: "Bloom", effect: "Every plant, algae and microbe population on this world surges by a fifth of what its habitat can hold." },
  abundance: { group: "blessing", icon: "✺", label: "Abundance", effect: "Every animal population on this world grows by a tenth of what its habitat can hold." },
  heal: { group: "blessing", icon: "✚", label: "Heal the world", effect: "Every living population that is weak, declining or endangered is restored to at least 15% of what its habitat can hold." },
  revive: { group: "blessing", icon: "☥", label: "Raise the fallen", effect: "Species that died out on this world return with a small population, if the world can still hold them." },
  warm: { group: "blessing", icon: "♨", label: "Warm the world", effect: "Raises the whole world's temperature by 5 °C. Cold worlds become kinder; hot worlds become harsher." },
  cool: { group: "blessing", icon: "❄", label: "Cool the world", effect: "Lowers the whole world's temperature by 5 °C. Hot worlds become kinder; cold worlds become harsher." },
  lightning: { group: "wrath", icon: "ϟ", label: "Strike lightning", effect: "A bolt strikes here. On a lifeless world that could hold life, it sparks the first microbes." },
  wildfire: { group: "wrath", icon: "🜂", label: "Wildfire", effect: "Fire sweeps the land: land plants lose 30% and land animals 10%. The land regrows in time." },
  flood: { group: "wrath", icon: "≋", label: "Great flood", effect: "The sea rises here for 12 game hours under heavy rain. Land life loses 10%; ocean plants gain 10% of their habitat." },
  drought: { group: "wrath", icon: "☼", label: "Drought", effect: "No rain falls here for 2 game days, and land plants on this world grow at less than a third of their normal rate." },
  blizzard: { group: "wrath", icon: "❅", label: "Blizzard", effect: "Snow storms here for 12 game hours. Land plants lose 10% and land animals 5%." },
  earthquake: { group: "wrath", icon: "⌇", label: "Earthquake", effect: "The ground shakes. Land animals lose 5%." },
  plague: { group: "wrath", icon: "☣", label: "Plague", effect: "A sickness spreads through every animal population on this world: each loses 40%." },
  meteor: { group: "wrath", icon: "☄", label: "Meteor strike", effect: "A meteor strikes nearby. Every population on this world loses half of its numbers." },
  aurora: { group: "wonder", icon: "♒", label: "Aurora", effect: "Curtains of light fill the night sky here for 12 game hours. A sign; it changes nothing else." },
  rainbow: { group: "wonder", icon: "◠", label: "Rainbow", effect: "A rainbow arcs across the sky here for 6 game hours. A sign; it changes nothing else." },
};

const formatCount = (n: number) => {
  if (n < 1000) return Math.round(n).toString();
  const units = ["thousand", "million", "billion", "trillion"];
  let v = n;
  let i = -1;
  while (v >= 1000 && i < units.length - 1) {
    v /= 1000;
    i++;
  }
  if (v >= 1000) return n.toExponential(1).replace("e+", " × 10^");
  return `${v.toFixed(v < 10 ? 1 : 0)} ${units[i]}`;
};
export { formatCount };

function foodProblem(planet: Planet, archetype: SpeciesArchetype): string | null {
  const info = ARCHETYPES[archetype];
  if (info.trophic === "producer") return null;
  const foods = livingSpecies(planet).filter((s) => info.eats.includes(s.archetype) && s.fill > 0.005);
  if (foods.length) return null;
  const names = info.eats.map((a) => ARCHETYPES[a].label.toLowerCase()).join(" or ");
  return `${info.label} need food, and ${planet.name} has no ${names} yet. Introduce ${names} first.`;
}

export function validateIntroduceSpecies(universe: Universe, command: IntroduceSpeciesCommand) {
  const errors: string[] = [];
  const warnings: string[] = [];
  const found = findPlanet(universe, command.planetId);
  if (!found) return { errors: ["The chosen planet does not exist."], warnings };
  const { planet } = found;
  const archetype = command.archetype as SpeciesArchetype;
  const info = ARCHETYPES[archetype];
  const reason = suitabilityReason(planet, archetype);
  if (reason) errors.push(reason);
  const living = livingSpecies(planet);
  if (living.some((s) => s.archetype === archetype)) {
    errors.push(`${info.label} already live on ${planet.name}. Use a miracle such as Bloom or Abundance to help them instead.`);
  }
  if (living.length >= LIFE_CONFIG.maxSpeciesPerPlanet) errors.push(`${planet.name} already has the maximum of ${LIFE_CONFIG.maxSpeciesPerPlanet} species for this version.`);
  const food = foodProblem(planet, archetype);
  if (food) errors.push(food);
  const s = habitatSuitability(planet, archetype);
  if (!reason && s < 0.35) warnings.push(`${planet.name} is a harsh home for ${info.label.toLowerCase()} (habitat ${Math.round(s * 100)}%). They will stay few.`);
  if (info.trophic === "carnivore") warnings.push("Hunters reduce their prey. If prey runs out, the hunters starve.");
  return { errors, warnings };
}

export function validateMiracle(universe: Universe, command: PerformMiracleCommand) {
  const errors: string[] = [];
  const warnings: string[] = [];
  const found = findPlanet(universe, command.planetId);
  if (!found) return { errors: ["The chosen planet does not exist."], warnings };
  const { planet } = found;
  const living = livingSpecies(planet);
  if (command.miracle === "bloom" && !living.some((s) => ARCHETYPES[s.archetype].trophic === "producer")) {
    errors.push(`Nothing grows on ${planet.name} yet. Introduce microbes, algae, grasses or forests first.`);
  }
  const animals = living.some((s) => ARCHETYPES[s.archetype].trophic !== "producer");
  if ((command.miracle === "abundance" || command.miracle === "plague") && !animals) {
    errors.push(`No animals live on ${planet.name} yet. Introduce fish or grazing herds first.`);
  }
  if (command.miracle === "heal" && living.length === 0) errors.push(`Nothing lives on ${planet.name} to heal yet.`);
  if (command.miracle === "revive") {
    const fallen = (planet.life?.species ?? []).filter((s) => s.status === "extinct" && !living.some((l) => l.archetype === s.archetype));
    if (!fallen.length) errors.push(`No species have died out on ${planet.name}.`);
    else if (!fallen.some((s) => habitatSuitability(planet, s.archetype) > 0)) errors.push(`${planet.name} can no longer hold any of the species that died out.`);
  }
  const shift = planet.life?.tempShiftK ?? 0;
  if (command.miracle === "warm" && shift >= LIFE_CONFIG.maxTempShiftK) errors.push(`${planet.name} has already been warmed as far as this version allows.`);
  if (command.miracle === "cool" && shift <= -LIFE_CONFIG.maxTempShiftK) errors.push(`${planet.name} has already been cooled as far as this version allows.`);
  if (command.miracle === "warm" || command.miracle === "cool") {
    const next = worldTempK(planet) + (command.miracle === "warm" ? 1 : -1) * LIFE_CONFIG.tempStepK;
    const harmed = living.filter((s) => habitatSuitability({ ...planet, life: { ...planet.life!, tempShiftK: next - planet.derived.equilibriumTempK } }, s.archetype) < habitatSuitability(planet, s.archetype));
    if (harmed.length) warnings.push(`This makes the world harsher for ${harmed.map((s) => s.name.toLowerCase()).join(", ")}.`);
  }
  if (["wildfire", "plague", "meteor", "flood", "blizzard", "earthquake"].includes(command.miracle) && living.length > 0) {
    warnings.push(command.miracle === "meteor" ? "This is devastating: every population on this world loses half of its numbers." : "This harms the life on this world. It can recover, but small populations may die out.");
  }
  if (command.miracle === "rain" && planet.parameters.climateProfile === "volcanic") warnings.push("On a volcanic world the rain is hot and short-lived.");
  if (command.miracle === "lightning" && living.length === 0 && habitatSuitability(planet, "microbes") === 0) {
    warnings.push(`${planet.name} cannot hold life yet, so the strike will not spark any.`);
  }
  return { errors, warnings };
}

function doublingDays(rate: number) {
  return Math.max(0.1, Math.round((Math.log(2) / rate) * 10) / 10);
}

export function previewIntroduceSpecies(universe: Universe, command: IntroduceSpeciesCommand) {
  const found = findPlanet(universe, command.planetId);
  const archetype = command.archetype as SpeciesArchetype;
  const info = ARCHETYPES[archetype];
  const label = command.name?.trim() || info.label;
  if (!found) return { summary: `Introduce ${label}.`, details: [] };
  const { planet } = found;
  const s = habitatSuitability(planet, archetype);
  const species = newSpecies(planet, archetype, universe.clock.simMinutes, "created", command.name);
  const details = [
    { label: "Planet", value: planet.name },
    { label: "Lives in", value: info.habitat === "ocean" ? "Oceans" : "Land" },
    { label: "Habitat suitability", value: `${Math.round(s * 100)}%` },
    { label: "Starting population", value: `${formatCount(headcount(planet, species))} ${info.unit}` },
    { label: "Habitat can hold", value: `≈ ${formatCount(headcount(planet, { ...species, fill: s }))} ${info.unit}` },
    { label: "Doubles about every", value: `${doublingDays(info.growthPerDay)} game days while young` },
  ];
  if (info.eats.length) details.push({ label: "Eats", value: info.eats.map((a) => ARCHETYPES[a].label.toLowerCase()).join(", ") });
  return { summary: `Introduce ${label} on ${planet.name}.`, details };
}

function tempChange(planet: Planet, sign: number) {
  const now = Math.round(worldTempK(planet) - 273);
  return `${now} °C → ${now + sign * LIFE_CONFIG.tempStepK} °C (before greenhouse warming)`;
}

export function previewMiracle(universe: Universe, command: PerformMiracleCommand) {
  const found = findPlanet(universe, command.planetId);
  const info = MIRACLE_INFO[command.miracle];
  const place = `${Math.abs(command.location.lat).toFixed(0)}° ${command.location.lat >= 0 ? "N" : "S"}, ${((command.location.lon % 360) + 360) % 360 | 0}° E`;
  return {
    summary: `${info.label} on ${found?.planet.name ?? "an unknown planet"}.`,
    details: [
      { label: "Where", value: place },
      { label: "Effect", value: info.effect },
      ...((command.miracle === "warm" || command.miracle === "cool") && found
        ? [{ label: "World temperature", value: tempChange(found!.planet, command.miracle === "warm" ? 1 : -1) }]
        : []),
      { label: "Record", value: "Logged in the Creator's Report as a miracle" },
    ],
  };
}

/** Return a copy of the universe with one planet replaced. */
export function updatePlanet(universe: Universe, planetId: string, fn: (p: Planet) => Planet): Universe {
  return {
    ...universe,
    starSystems: universe.starSystems.map((s) =>
      s.planets.some((p) => p.id === planetId) ? { ...s, planets: s.planets.map((p) => (p.id === planetId ? fn(p) : p)) } : s,
    ),
  };
}
