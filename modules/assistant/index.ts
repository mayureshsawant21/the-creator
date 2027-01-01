import { generateName } from "@/modules/cosmos/generation";
import { ARCHETYPE_IDS } from "@/modules/life/archetypes";
import { habitatSuitability, livingSpecies } from "@/modules/life/simulate";
import type { Universe } from "@/modules/universe/types";
import { ClaudeInterpreter } from "./claudeInterpreter";
import { MockInterpreter } from "./mockInterpreter";
import type { AssistantContext, Interpretation, Interpreter } from "./types";

export const DEFAULT_ASSISTANT_MODEL = "claude-opus-5-6";

const mock = new MockInterpreter();
let claude: ClaudeInterpreter | null = null;

/** Picks the Claude interpreter when a key is configured, otherwise the mock. */
export function getInterpreter(): Interpreter {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return mock;
  claude ??= new ClaudeInterpreter(key, process.env.CREATOR_ASSISTANT_MODEL || DEFAULT_ASSISTANT_MODEL);
  return claude;
}

export function assistantMode(): "mock" | "claude" {
  return process.env.ANTHROPIC_API_KEY ? "claude" : "mock";
}

export function buildContext(universe: Universe, selectedSystemId: string | null, selectedPlanetId: string | null = null): AssistantContext {
  const planets = universe.starSystems.flatMap((s) =>
    s.planets.map((p) => ({
      id: p.id,
      name: p.name,
      systemId: s.id,
      living: livingSpecies(p).map((x) => x.archetype),
      suitable: ARCHETYPE_IDS.filter((a) => habitatSuitability(p, a) > 0),
    })),
  );
  return {
    planets,
    selectedPlanetId: planets.some((p) => p.id === selectedPlanetId) ? selectedPlanetId : null,
    workshopUnlocked: universe.genesis.workshopUnlocked,
    selectedSystemId: universe.starSystems.some((s) => s.id === selectedSystemId) ? selectedSystemId : null,
    starSystems: universe.starSystems.map((s) => ({
      id: s.id,
      name: s.name,
      spectralClass: s.star.spectralClass,
      planetNames: s.planets.map((p) => p.name),
    })),
  };
}

/**
 * Interpret a request. If the AI provider fails, fall back to the mock so the
 * game keeps working (GDD §14.3), and say so.
 */
export async function interpretRequest(text: string, context: AssistantContext, seed: number): Promise<Interpretation> {
  const interpreter = getInterpreter();
  let result: Interpretation;
  try {
    result = await interpreter.interpret(text, context, seed);
  } catch (error) {
    if (interpreter.kind === "mock") throw error;
    console.error("[assistant] AI provider failed; using the built-in assistant", error);
    result = await mock.interpret(text, context, seed);
    result.assumptions.unshift("The AI assistant was unavailable, so the built-in rule-based assistant interpreted this request.");
  }
  // Fill an empty name with a generated one so the preview is complete.
  const cmd = result.command as { type?: unknown; name?: unknown } | null;
  const namesRequired = cmd?.type === "CREATE_STAR_SYSTEM" || cmd?.type === "CREATE_PLANET";
  if (cmd && typeof cmd === "object" && (cmd.type === "INTRODUCE_SPECIES" && (cmd.name === "" || cmd.name === null))) delete cmd.name;
  if (cmd && typeof cmd === "object" && namesRequired && (cmd.name === "" || cmd.name == null)) {
    const generated = generateName(seed);
    (cmd as { name: string }).name = generated;
    result.assumptions.push(`No name given: generated the name “${generated}”.`);
  }
  return result;
}
