export interface AssistantContext {
  starSystems: { id: string; name: string; spectralClass: string; planetNames: string[] }[];
  selectedSystemId: string | null;
  planets: { id: string; name: string; systemId: string; living: string[]; suitable: string[] }[];
  selectedPlanetId: string | null;
  workshopUnlocked: boolean;
}

/**
 * Output of an interpreter. `command` is UNTRUSTED: it is always re-validated
 * with the command schema and rules before it can be previewed or executed.
 */
export interface Interpretation {
  interpreter: "mock" | "claude";
  command: unknown | null;
  assumptions: string[];
  unsatisfied: string[];
  message: string;
}

export interface Interpreter {
  readonly kind: "mock" | "claude";
  interpret(text: string, context: AssistantContext, seed: number): Promise<Interpretation>;
}
