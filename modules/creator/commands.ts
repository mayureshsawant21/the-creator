import { z } from "zod";
import { GENERATION_LIMITS } from "@/lib/config/simulation";
import { ARCHETYPE_IDS } from "@/modules/life/archetypes";
import { CLIMATE_PROFILES, SPECTRAL_CLASSES } from "@/modules/universe/types";

/**
 * Typed Creator commands (GDD §14.2). Every command - whether it comes from the
 * manual Workshop or from the AI assistant - is parsed with these schemas on
 * the server before anything executes. Unknown command types are rejected:
 * there is deliberately no command for editing universal laws, karma or souls,
 * and miracles can change weather and populations but never a being's will.
 */

const name = z
  .string()
  .trim()
  .min(1, "A name is required.")
  .max(40, "Names can be at most 40 characters.")
  .regex(/^[\p{L}\p{N}][\p{L}\p{N} '\-]*$/u, "Names may contain letters, numbers, spaces, apostrophes and hyphens.");

const seed = z.number().int("Seed must be a whole number.").min(0).max(4294967295);

export const CreateStarSystemSchema = z.object({
  type: z.literal("CREATE_STAR_SYSTEM"),
  name,
  seed,
  parameters: z.object({
    spectralClass: z.enum(SPECTRAL_CLASSES as [string, ...string[]], {
      error: `Star class must be one of ${SPECTRAL_CLASSES.join(", ")}.`,
    }),
  }),
});

const { planetRadiusEarth, maxMoonsPerPlanet, maxContinents } = GENERATION_LIMITS;

export const PlanetParametersSchema = z.object({
  radiusEarth: z
    .number({ error: "Radius must be a number." })
    .min(planetRadiusEarth.min, `Radius must be at least ${planetRadiusEarth.min} Earth radii.`)
    .max(planetRadiusEarth.max, `Radius can be at most ${planetRadiusEarth.max} Earth radii (larger bodies are gas giants, not yet supported).`),
  moonCount: z
    .number()
    .int("Moon count must be a whole number.")
    .min(0, "Moon count cannot be negative.")
    .max(maxMoonsPerPlanet, `A planet can have at most ${maxMoonsPerPlanet} moons in this version.`),
  oceanCoverage: z
    .number()
    .min(0, "Ocean coverage cannot be below 0%.")
    .max(1, "Ocean coverage cannot exceed 100%."),
  continentCount: z
    .number()
    .int("Continent count must be a whole number.")
    .min(0, "Continent count cannot be negative.")
    .max(maxContinents, `At most ${maxContinents} continents are supported.`),
  climateProfile: z.enum(CLIMATE_PROFILES as [string, ...string[]], {
    error: `Climate must be one of: ${CLIMATE_PROFILES.join(", ")}.`,
  }),
});

export const CreatePlanetSchema = z.object({
  type: z.literal("CREATE_PLANET"),
  systemId: z.string().min(1, "A star system must be chosen."),
  name,
  seed,
  parameters: PlanetParametersSchema,
});

export const IntroduceSpeciesSchema = z.object({
  type: z.literal("INTRODUCE_SPECIES"),
  planetId: z.string().min(1, "A planet must be chosen."),
  archetype: z.enum(ARCHETYPE_IDS as [string, ...string[]], { error: `Species type must be one of: ${ARCHETYPE_IDS.join(", ")}.` }),
  name: name.optional(),
});

export const MIRACLES = [
  // Blessings
  "rain", "calm", "bloom", "abundance", "heal", "revive", "warm", "cool",
  // Wrath
  "lightning", "wildfire", "flood", "drought", "blizzard", "earthquake", "plague", "meteor",
  // Wonders
  "aurora", "rainbow",
] as const;
export type MiracleKind = (typeof MIRACLES)[number];

export const PerformMiracleSchema = z.object({
  type: z.literal("PERFORM_MIRACLE"),
  planetId: z.string().min(1, "A planet must be chosen."),
  miracle: z.enum(MIRACLES, { error: `Miracle must be one of: ${MIRACLES.join(", ")}.` }),
  location: z.object({
    lat: z.number().min(-90).max(90),
    lon: z.number().min(-180).max(360),
  }),
});

export const CreatorCommandSchema = z.discriminatedUnion("type", [CreateStarSystemSchema, CreatePlanetSchema, IntroduceSpeciesSchema, PerformMiracleSchema], {
  error: "Unsupported command type.",
});

export type CreateStarSystemCommand = z.infer<typeof CreateStarSystemSchema>;
export type CreatePlanetCommand = z.infer<typeof CreatePlanetSchema>;
export type IntroduceSpeciesCommand = z.infer<typeof IntroduceSpeciesSchema>;
export type PerformMiracleCommand = z.infer<typeof PerformMiracleSchema>;
export type CreatorCommand = z.infer<typeof CreatorCommandSchema>;

export interface SchemaResult {
  ok: boolean;
  command?: CreatorCommand;
  errors: string[];
}

/** Parse untrusted input into a CreatorCommand with readable error messages. */
export function parseCommand(input: unknown): SchemaResult {
  const result = CreatorCommandSchema.safeParse(input);
  if (result.success) return { ok: true, command: result.data, errors: [] };
  return {
    ok: false,
    errors: result.error.issues.map((issue) => {
      const field = issue.path.filter((p) => p !== "parameters").join(".");
      return field ? `${field}: ${issue.message}` : issue.message;
    }),
  };
}
