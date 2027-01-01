import { generateName } from "@/modules/cosmos/generation";
import { ARCHETYPES, type SpeciesArchetype } from "@/modules/life/archetypes";
import type { ClimateProfile, SpectralClass } from "@/modules/universe/types";
import type { AssistantContext, Interpretation, Interpreter } from "./types";

/**
 * Rule-based Creator Assistant used when no AI provider is configured
 * (GDD §19 item 6). It understands a useful subset of natural language and
 * is explicit about every assumption it makes.
 */

const NUMBER_WORDS: Record<string, number> = {
  no: 0, zero: 0, a: 1, an: 1, one: 1, single: 1, two: 2, twin: 2, three: 3, four: 4, five: 5,
  six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
};

function countOf(text: string, noun: string): number | null {
  const re = new RegExp(`\\b(\\d+|${Object.keys(NUMBER_WORDS).join("|")})\\s+(?:[a-z-]+\\s+)?${noun}s?\\b`);
  const m = text.match(re);
  if (!m) return null;
  const token = m[1]!;
  return /^\d+$/.test(token) ? Number(token) : NUMBER_WORDS[token]!;
}

const CLIMATE_KEYWORDS: [ClimateProfile, RegExp][] = [
  ["volcanic", /\b(volcanic|lava|molten|volcanoes?)\b/],
  ["frozen", /\b(frozen|icy|ice|snow(y)?|glacial|cold)\b/],
  ["arid", /\b(arid|desert|dry|barren|dune)\b/],
  ["tropical", /\b(tropical|jungle|rainforest|humid)\b/],
  ["oceanic", /\b(oceanic|ocean world|water world|archipelago)\b/],
  ["temperate", /\b(temperate|mild|earth-like|earthlike)\b/],
];

function detectClimate(text: string): { climate: ClimateProfile | null; others: ClimateProfile[] } {
  const explicit = text.match(/\b(frozen|temperate|tropical|arid|oceanic|volcanic|desert|icy|mild)\s+climate\b/);
  const found = CLIMATE_KEYWORDS.filter(([, re]) => re.test(text)).map(([c]) => c);
  if (explicit) {
    const map: Record<string, ClimateProfile> = { desert: "arid", icy: "frozen", mild: "temperate" };
    const c = (map[explicit[1]!] ?? explicit[1]) as ClimateProfile;
    return { climate: c, others: found.filter((f) => f !== c) };
  }
  return { climate: found[0] ?? null, others: found.slice(1) };
}

function detectOcean(text: string): { value: number; reason: string } | null {
  const pct = text.match(/(\d{1,3})\s*%\s*(?:of\s+(?:the\s+)?surface\s+)?(?:is\s+)?(?:ocean|water|sea)/);
  if (pct) return { value: Math.min(100, Number(pct[1])) / 100, reason: `${pct[1]}% ocean as requested` };
  if (/\b(ocean world|water world|entirely (?:ocean|water)|no land|all ocean)\b/.test(text)) return { value: 1, reason: "an ocean world (no land)" };
  if (/\b(no (?:oceans?|water|seas?)|waterless|dry world)\b/.test(text)) return { value: 0, reason: "no surface water" };
  if (/\b(extensive|vast|huge|large|deep|mostly|wide) (?:oceans?|seas?|water)\b/.test(text)) return { value: 0.78, reason: "“extensive oceans” interpreted as 78% ocean coverage" };
  if (/\b(small|few|some|little|shallow) (?:oceans?|seas?|lakes?)\b/.test(text)) return { value: 0.3, reason: "small seas interpreted as 30% ocean coverage" };
  if (/\b(desert|arid|dry)\b/.test(text)) return { value: 0.12, reason: "a dry world interpreted as 12% ocean coverage" };
  if (/\b(oceans?|seas?)\b/.test(text)) return { value: 0.65, reason: "oceans interpreted as 65% ocean coverage" };
  return null;
}

function detectRadius(text: string): { value: number; reason: string } | null {
  const explicit = text.match(/(\d+(?:\.\d+)?)\s*(?:x|×|times)?\s*(?:earth radii|earth radius|earths?\b|times (?:the size of )?earth)/);
  if (explicit) return { value: Number(explicit[1]), reason: `${explicit[1]} Earth radii as requested` };
  if (/\b(super[- ]earth)\b/.test(text)) return { value: 1.8, reason: "super-Earth interpreted as 1.8 Earth radii" };
  if (/\b(giant|huge|massive|enormous)\b/.test(text)) return { value: 2.6, reason: "a giant rocky world interpreted as 2.6 Earth radii" };
  if (/\b(large|big)\b(?! (?:oceans?|seas?|continents?))/.test(text)) return { value: 1.6, reason: "a large planet interpreted as 1.6 Earth radii" };
  if (/\b(small|tiny|little)\b(?! (?:oceans?|seas?|lakes?|continents?))/.test(text)) return { value: 0.6, reason: "a small planet interpreted as 0.6 Earth radii" };
  if (/\b(earth[- ]sized|earth[- ]like)\b/.test(text)) return { value: 1, reason: "Earth-sized (1 Earth radius)" };
  return null;
}

function detectName(original: string): string | null {
  const m = original.match(/\b(?:named|called)\s+["“']?([\p{L}\p{N}][\p{L}\p{N}' -]{0,38}?)["”']?(?=\s*(?:[,.;!?]|$|\s+(?:with|and|in|around|that|which|orbiting)\b))/u);
  return m ? m[1]!.trim() : null;
}

function detectSpectral(text: string): { cls: SpectralClass; reason: string } | null {
  const explicit = text.match(/\bclass\s+([obafgkm])\b/);
  if (explicit) return { cls: explicit[1]!.toUpperCase() as SpectralClass, reason: `class ${explicit[1]!.toUpperCase()} as requested` };
  const table: [RegExp, SpectralClass, string][] = [
    [/\bblue (?:super)?giant\b/, "O", "a blue giant → class O"],
    [/\bblue(?:-white)?\b/, "B", "a blue star → class B"],
    [/\bred dwarf\b|\bred star\b|\bred\b/, "M", "a red dwarf → class M"],
    [/\borange\b/, "K", "an orange star → class K"],
    [/\b(yellow|sun-like|sunlike|like (?:our|the) sun)\b/, "G", "a Sun-like star → class G"],
    [/\bwhite\b/, "A", "a white star → class A"],
  ];
  for (const [re, cls, reason] of table) if (re.test(text)) return { cls, reason };
  return null;
}

const LIFE_WORDS = /\b(forests?|trees?|plants?|vegetation|life|animals?|creatures?|species|people|humans?|civili[sz]ations?|cities|inhabitants?)\b/;
const INTELLIGENT_WORDS = /\b(people|humans?|civili[sz]ations?|cities|villages?|tribes?|intelligent|inhabitants?)\b/;

/** Words for each species archetype, in food-chain order (producers first). */
const SPECIES_WORDS: [SpeciesArchetype, RegExp][] = [
  ["microbes", /\b(microbes?|bacteria|cells?|single[- ]celled|microbial|primordial)\b/],
  ["algae", /\b(algae|seaweed|plankton|kelp)\b/],
  ["grasses", /\b(grass(es|land|lands)?|moss(es)?|meadows?|plants|vegetation|greenery)\b/],
  ["forest", /\b(forests?|trees?|woods?|woodlands?|jungles?)\b/],
  ["fish", /\b(fish(es)?|shoals?)\b/],
  ["grazers", /\b(herds?|grazers?|grazing|herbivores?|deer|cattle|antelopes?|animals?|creatures?)\b/],
  ["predators", /\b(predators?|hunters?|wolves|wolf|carnivores?|lions?|tigers?)\b/],
  ["sea-hunters", /\b(sharks?|whales?|orcas?|sea hunters?|sea predators?)\b/],
];
const GENERIC_LIFE = /\b(life|living things|species|biology|ecosystem)\b/;
const MIRACLE_WORDS = /\b(rain|storm|lightning|thunder|bloom|miracle|calm the|clear the sky|abundance|flood|drought|blizzard|earthquake|plague|meteor|wildfire|fire|aurora|rainbow|heal|revive|resurrect|warm the|cool the)\b/;
const PROTECTED_WORDS = /\b(karma|karmic|soul|souls|afterlife|judg(e)?ment|salvation|moksha|universal law|laws? of)\b/;

export class MockInterpreter implements Interpreter {
  readonly kind = "mock" as const;

  async interpret(rawText: string, context: AssistantContext, seed: number): Promise<Interpretation> {
    const text = rawText.toLowerCase().trim();
    const base = { interpreter: "mock" as const, assumptions: [] as string[], unsatisfied: [] as string[] };

    if (!context.workshopUnlocked) {
      return { ...base, command: null, message: "The Creator's Workshop is not unlocked yet. Complete the First Creation in Genesis first." };
    }
    if (PROTECTED_WORDS.test(text) && !/\b(planet|world|star)\b/.test(text)) {
      return {
        ...base,
        command: null,
        message: "Universal laws, karma and souls are protected. Neither you nor the assistant can edit them. You can read the established laws in the Universal Laws panel.",
      };
    }

    const createsWorld = /\b(create|make|form|build|add|generate|new)\b[^.]*\b(planet|world)\b/.test(text) && !/\b(on|to|for|in) (this|the|my|that) (planet|world)\b/.test(text);
    const wantsPlanet = /\b(planet|world|moon[s]? around)\b/.test(text);
    const wantsStar = /\b(star system|solar system|star|sun)\b/.test(text);
    const mentionsSpecies = SPECIES_WORDS.some(([, re]) => re.test(text)) || GENERIC_LIFE.test(text);

    if (!createsWorld && MIRACLE_WORDS.test(text) && !mentionsSpecies) {
      return {
        ...base,
        command: null,
        message: "Miracles are performed in person: select a planet, choose “Descend to surface”, and use the Miracles bar there. Every miracle is confirmed and logged.",
      };
    }
    if (!createsWorld && (mentionsSpecies || INTELLIGENT_WORDS.test(text))) return this.life(rawText, text, context, base);

    if (wantsPlanet) return this.planet(rawText, text, context, seed, base);
    if (wantsStar) return this.starSystem(rawText, text, seed, base);

    return {
      ...base,
      command: null,
      message: "I can currently create star systems and planets. Try: “Create a planet with two moons, three continents, extensive oceans and a temperate climate.”",
    };
  }

  private starSystem(raw: string, text: string, seed: number, base: Omit<Interpretation, "command" | "message">): Interpretation {
    const spectral = detectSpectral(text);
    const name = detectName(raw);
    const assumptions = [...base.assumptions];
    if (spectral) assumptions.push(`Star: ${spectral.reason}.`);
    else assumptions.push("No star type given: using a Sun-like class G star.");
    const finalName = name ?? generateName(seed);
    if (!name) assumptions.push(`No name given: generated the name “${finalName}”.`);
    return {
      ...base,
      assumptions,
      command: { type: "CREATE_STAR_SYSTEM", name: finalName, seed, parameters: { spectralClass: spectral?.cls ?? "G" } },
      message: `I prepared a star system proposal: ${finalName}. Review it and approve to create it.`,
    };
  }

  private planet(raw: string, text: string, context: AssistantContext, seed: number, base: Omit<Interpretation, "command" | "message">): Interpretation {
    const assumptions = [...base.assumptions];
    const unsatisfied = [...base.unsatisfied];

    // Which star system?
    let system = context.starSystems.find((s) => new RegExp(`\\b${s.name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(text));
    if (!system && context.selectedSystemId) {
      system = context.starSystems.find((s) => s.id === context.selectedSystemId);
      if (system) assumptions.push(`Placed in the selected star system, ${system.name}.`);
    }
    if (!system && context.starSystems.length === 1) {
      system = context.starSystems[0];
      assumptions.push(`Placed in ${system!.name}, the only star system.`);
    }
    if (!system && context.starSystems.length === 0) {
      const star = this.starSystem(raw, text, seed, base);
      return {
        ...star,
        unsatisfied: ["A planet needs a star to orbit, and no star system exists yet. Create this star system first, then ask for the planet again."],
        message: "There is no star yet. I prepared a star system proposal first; after approving it, ask for your planet again.",
      };
    }
    if (!system) {
      return {
        ...base,
        command: null,
        message: `Which star system should hold this planet? Select one in the Observatory or name it: ${context.starSystems.map((s) => s.name).join(", ")}.`,
      };
    }

    const ocean = detectOcean(text);
    const radius = detectRadius(text);
    const moons = /\bmoonless\b/.test(text) ? 0 : countOf(text, "moon");
    const explicitContinents = /\b(supercontinent|single landmass|one landmass)\b/.test(text) ? 1 : countOf(text, "continent");
    const { climate: detectedClimate, others } = detectClimate(text);

    let oceanCoverage = ocean?.value ?? 0.6;
    if (ocean) assumptions.push(`Ocean: ${ocean.reason}.`);
    else assumptions.push("No ocean amount given: using 60% ocean coverage.");

    let continentCount: number;
    if (explicitContinents !== null) continentCount = explicitContinents;
    else if (oceanCoverage >= 0.98) continentCount = 0;
    else if (oceanCoverage < 0.1) continentCount = 1;
    else {
      continentCount = 3;
      assumptions.push("No continent count given: using 3 continents.");
    }
    if (ocean?.value === 1 && explicitContinents === null) oceanCoverage = 1;

    let climate: ClimateProfile = detectedClimate ?? "temperate";
    if (!detectedClimate) {
      climate = oceanCoverage >= 0.98 ? "oceanic" : "temperate";
      assumptions.push(`No climate given: using ${climate}.`);
    }
    if (others.length) assumptions.push(`Several climates were mentioned; the planet-wide climate is ${climate} (${others.join(", ")} noted but not applied separately).`);

    const radiusEarth = radius?.value ?? 1;
    assumptions.push(radius ? `Size: ${radius.reason}.` : "No size given: using 1 Earth radius.");
    const moonCount = moons ?? 0;
    if (moons === null) assumptions.push("No moons mentioned: using 0 moons.");

    if (LIFE_WORDS.test(text)) {
      unsatisfied.push("This proposal creates only the physical world. Once it exists, ask me to introduce life on it (for example “plant forests on this world”) or use the Life panel.");
    }

    const name = detectName(raw);
    const finalName = name ?? generateName(seed);
    if (!name) assumptions.push(`No name given: generated the name “${finalName}”.`);

    return {
      interpreter: "mock",
      assumptions,
      unsatisfied,
      command: {
        type: "CREATE_PLANET",
        systemId: system.id,
        name: finalName,
        seed,
        parameters: { radiusEarth, moonCount, oceanCoverage, continentCount, climateProfile: climate },
      },
      message: `I prepared a planet proposal: ${finalName} in ${system.name}. Review the parameters and approve to create it.`,
    };
  }

  private life(raw: string, text: string, context: AssistantContext, base: Omit<Interpretation, "command" | "message">): Interpretation {
    const assumptions = [...base.assumptions];
    const unsatisfied = [...base.unsatisfied];
    if (INTELLIGENT_WORDS.test(text)) {
      unsatisfied.push("Intelligent life (people, tribes, civilisations) is not simulated yet. It arrives with the Intelligent Life milestone.");
    }

    // Which planet?
    const escape = (v: string) => v.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    let planet = context.planets.find((p) => new RegExp(`\\b${escape(p.name)}\\b`).test(text));
    if (!planet && context.selectedPlanetId) {
      planet = context.planets.find((p) => p.id === context.selectedPlanetId);
      if (planet) assumptions.push(`On the selected planet, ${planet.name}.`);
    }
    if (!planet && context.planets.length === 1) {
      planet = context.planets[0];
      assumptions.push(`On ${planet!.name}, the only planet.`);
    }
    if (!planet) {
      return {
        ...base,
        unsatisfied,
        command: null,
        message: context.planets.length
          ? `Which planet should receive this life? Select one or name it: ${context.planets.map((p) => p.name).join(", ")}.`
          : "Life needs a world to live on, and no planet exists yet. Create a planet first.",
      };
    }

    const requested = SPECIES_WORDS.filter(([, re]) => re.test(text)).map(([a]) => a);
    let archetype: SpeciesArchetype | undefined = requested.find((a) => !planet!.living.includes(a));
    if (!archetype && requested.length === 0) {
      // "Start life": begin with the simplest life this world can hold.
      const order: SpeciesArchetype[] = ["microbes", "algae", "grasses", "forest", "fish", "grazers", "predators", "sea-hunters"];
      archetype = order.find((a) => planet!.suitable.includes(a) && !planet!.living.includes(a));
      if (archetype) assumptions.push(`No particular species named: starting with ${ARCHETYPES[archetype].label.toLowerCase()}, the next step of life this world can support.`);
    }
    if (!archetype) {
      const already = requested.length ? requested.map((a) => ARCHETYPES[a].label.toLowerCase()).join(", ") : "every kind of life I can introduce";
      return { ...base, unsatisfied, command: null, message: `${planet.name} already has ${already}. Try a miracle such as Bloom or Abundance from the surface view to help them.` };
    }
    const others = requested.filter((a) => a !== archetype && !planet!.living.includes(a));
    if (others.length) {
      unsatisfied.push(`One species per proposal: after approving this one, ask again for ${others.map((a) => ARCHETYPES[a].label.toLowerCase()).join(" and ")}.`);
    }
    const name = detectName(raw);
    return {
      ...base,
      assumptions,
      unsatisfied,
      command: { type: "INTRODUCE_SPECIES", planetId: planet.id, archetype, ...(name ? { name } : {}) },
      message: `I prepared a proposal to introduce ${ARCHETYPES[archetype].label.toLowerCase()} on ${planet.name}. Review it and approve to bring it to life.`,
    };
  }
}
