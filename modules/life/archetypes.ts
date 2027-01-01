import type { ClimateProfile } from "@/modules/universe/types";

/**
 * Species archetypes the Creator can introduce (GDD §5.5 direct creation, MVP 2).
 * Populations are simulated as a fraction of the planet's maximum capacity for
 * that archetype; `unitsAtCapacity` converts that fraction into a headcount for
 * display on an Earth-sized planet.
 */

export type SpeciesArchetype = "microbes" | "algae" | "grasses" | "forest" | "fish" | "grazers" | "predators" | "sea-hunters";
export type TrophicLevel = "producer" | "herbivore" | "carnivore";
export type Habitat = "ocean" | "land";

export interface ArchetypeInfo {
  id: SpeciesArchetype;
  label: string;
  /** Unit used for headcounts, e.g. "trees". */
  unit: string;
  description: string;
  trophic: TrophicLevel;
  habitat: Habitat;
  /** Intrinsic growth rate per game day. */
  growthPerDay: number;
  /** Population fraction when first introduced. */
  startingFill: number;
  /** Headcount when the population fills an Earth-sized planet's habitat. */
  unitsAtCapacity: number;
  /** What it eats (consumers only). */
  eats: SpeciesArchetype[];
  /** Habitat suitability multiplier per climate (0 = cannot survive). */
  climate: Record<ClimateProfile, number>;
}

export const ARCHETYPES: Record<SpeciesArchetype, ArchetypeInfo> = {
  microbes: {
    id: "microbes",
    label: "Primordial microbes",
    unit: "cells",
    description: "Single-celled life in warm shallows and vents. Hardy enough for almost any world with water.",
    trophic: "producer",
    habitat: "ocean",
    growthPerDay: 2,
    startingFill: 0.02,
    unitsAtCapacity: 4e27,
    eats: [],
    climate: { temperate: 1, tropical: 1, oceanic: 1, arid: 0.7, frozen: 0.45, volcanic: 0.55 },
  },
  algae: {
    id: "algae",
    label: "Ocean algae",
    unit: "tonnes",
    description: "Sunlit seaweed and plankton. The base of every ocean food web.",
    trophic: "producer",
    habitat: "ocean",
    growthPerDay: 1.2,
    startingFill: 0.03,
    unitsAtCapacity: 5e11,
    eats: [],
    climate: { temperate: 1, tropical: 1, oceanic: 1, arid: 0.7, frozen: 0.3, volcanic: 0 },
  },
  grasses: {
    id: "grasses",
    label: "Grasses and mosses",
    unit: "hectares",
    description: "Low green cover that spreads fast across open land.",
    trophic: "producer",
    habitat: "land",
    growthPerDay: 0.8,
    startingFill: 0.04,
    unitsAtCapacity: 6e9,
    eats: [],
    climate: { temperate: 1, tropical: 0.9, oceanic: 0.9, arid: 0.45, frozen: 0.2, volcanic: 0 },
  },
  forest: {
    id: "forest",
    label: "Forests",
    unit: "trees",
    description: "Tall trees that grow slowly but hold the land together.",
    trophic: "producer",
    habitat: "land",
    growthPerDay: 0.3,
    startingFill: 0.04,
    unitsAtCapacity: 3e12,
    eats: [],
    climate: { temperate: 1, tropical: 1, oceanic: 0.85, arid: 0.15, frozen: 0, volcanic: 0 },
  },
  fish: {
    id: "fish",
    label: "Fish",
    unit: "fish",
    description: "Shoals that graze on algae in the seas.",
    trophic: "herbivore",
    habitat: "ocean",
    growthPerDay: 0.5,
    startingFill: 0.05,
    unitsAtCapacity: 3.5e12,
    eats: ["algae", "microbes"],
    climate: { temperate: 1, tropical: 1, oceanic: 1, arid: 0.7, frozen: 0.4, volcanic: 0 },
  },
  grazers: {
    id: "grazers",
    label: "Grazing herds",
    unit: "animals",
    description: "Four-legged herbivores that roam grassland and forest edges.",
    trophic: "herbivore",
    habitat: "land",
    growthPerDay: 0.35,
    startingFill: 0.05,
    unitsAtCapacity: 2e10,
    eats: ["grasses", "forest"],
    climate: { temperate: 1, tropical: 0.9, oceanic: 0.85, arid: 0.5, frozen: 0.3, volcanic: 0 },
  },
  predators: {
    id: "predators",
    label: "Predators",
    unit: "animals",
    description: "Hunters that keep grazing herds in check.",
    trophic: "carnivore",
    habitat: "land",
    growthPerDay: 0.2,
    startingFill: 0.05,
    unitsAtCapacity: 8e8,
    eats: ["grazers"],
    climate: { temperate: 1, tropical: 0.9, oceanic: 0.85, arid: 0.6, frozen: 0.5, volcanic: 0 },
  },
  "sea-hunters": {
    id: "sea-hunters",
    label: "Sea hunters",
    unit: "animals",
    description: "Large ocean predators that feed on fish.",
    trophic: "carnivore",
    habitat: "ocean",
    growthPerDay: 0.2,
    startingFill: 0.05,
    unitsAtCapacity: 6e8,
    eats: ["fish"],
    climate: { temperate: 1, tropical: 1, oceanic: 1, arid: 0.7, frozen: 0.5, volcanic: 0 },
  },
};

export const ARCHETYPE_IDS = Object.keys(ARCHETYPES) as SpeciesArchetype[];
