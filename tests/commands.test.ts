import { describe, expect, it } from "vitest";
import { parseCommand } from "@/modules/creator/commands";
import { CommandRejectedError, executeCommand } from "@/modules/creator/execute";
import { previewCommand, validateCommandRules } from "@/modules/creator/rules";
import { createUniverse } from "@/modules/universe/universe";
import { EARTHLIKE, T0, universeWithSystem } from "./helpers";

const planet = (systemId: string, parameters: Record<string, unknown> = {}, name = "Terra") => ({
  type: "CREATE_PLANET",
  systemId,
  name,
  seed: 1001,
  parameters: { ...EARTHLIKE, ...parameters },
});

describe("command schema validation", () => {
  it("accepts a valid planet command", () => {
    expect(parseCommand(planet("sys-1")).ok).toBe(true);
  });

  it("rejects out-of-range parameters with understandable messages", () => {
    const r = parseCommand(planet("sys-1", { moonCount: 40, oceanCoverage: 1.5, radiusEarth: 10 }));
    expect(r.ok).toBe(false);
    expect(r.errors.join(" ")).toMatch(/at most 8 moons/);
    expect(r.errors.join(" ")).toMatch(/cannot exceed 100%/);
    expect(r.errors.join(" ")).toMatch(/at most 4 Earth radii/);
  });

  it("rejects unknown command types, including attempts to edit protected records", () => {
    for (const type of ["ALTER_UNIVERSAL_LAW", "EDIT_KARMA", "DELETE_SOUL", "RUN_SQL"]) {
      expect(parseCommand({ type, payload: {} }).ok).toBe(false);
    }
  });

  it("rejects invalid names", () => {
    expect(parseCommand(planet("sys-1", {}, "")).ok).toBe(false);
    expect(parseCommand(planet("sys-1", {}, "<script>")).ok).toBe(false);
  });
});

describe("rule validation", () => {
  it("rejects continents on a 100% ocean world", () => {
    const { universe, systemId } = universeWithSystem();
    const cmd = parseCommand(planet(systemId, { oceanCoverage: 1, continentCount: 3 })).command!;
    const r = validateCommandRules(universe, cmd);
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toMatch(/cannot exist with 100% ocean/);
  });

  it("rejects an oceanic climate with little water and several continents with no ocean", () => {
    const { universe, systemId } = universeWithSystem();
    expect(validateCommandRules(universe, parseCommand(planet(systemId, { climateProfile: "oceanic", oceanCoverage: 0.3 })).command!).ok).toBe(false);
    expect(validateCommandRules(universe, parseCommand(planet(systemId, { oceanCoverage: 0.02, continentCount: 4 })).command!).ok).toBe(false);
  });

  it("rejects planets in unknown systems and duplicate names", () => {
    const { universe, systemId } = universeWithSystem();
    expect(validateCommandRules(universe, parseCommand(planet("missing")).command!).errors).toContain("The chosen star system does not exist.");
    const created = executeCommand(universe, planet(systemId), "creator-manual", T0).universe;
    expect(validateCommandRules(created, parseCommand(planet(systemId)).command!).ok).toBe(false);
  });

  it("requires the Workshop to be unlocked", () => {
    const u = createUniverse("locked-universe-1", T0);
    const cmd = parseCommand({ type: "CREATE_STAR_SYSTEM", name: "Early", seed: 1, parameters: { spectralClass: "G" } }).command!;
    expect(validateCommandRules(u, cmd).ok).toBe(false);
  });

  it("produces a preview with derived values", () => {
    const { universe, systemId } = universeWithSystem();
    const p = previewCommand(universe, parseCommand(planet(systemId)).command!);
    expect(p.summary).toMatch(/Terra/);
    expect(p.objectsAdded).toBe(3);
    expect(p.details.find((d) => d.label === "In habitable zone")?.value).toBe("Yes");
  });
});

describe("authorised execution", () => {
  it("creates a planet and appends an event without touching existing events", () => {
    const { universe, systemId } = universeWithSystem();
    const before = structuredClone(universe.events);
    const r = executeCommand(universe, planet(systemId), "creator-manual", T0);
    const system = r.universe.starSystems.find((s) => s.id === systemId)!;
    expect(system.planets).toHaveLength(1);
    expect(system.planets[0]!.moons).toHaveLength(2);
    expect(r.universe.events.slice(0, before.length)).toEqual(before);
    expect(r.universe.events.at(-1)!.type).toBe("PLANET_CREATED");
    expect(r.universe.events.at(-1)!.seq).toBe(before.at(-1)!.seq + 1);
  });

  it("refuses invalid commands even when called directly", () => {
    const { universe, systemId } = universeWithSystem();
    expect(() => executeCommand(universe, planet(systemId, { oceanCoverage: 1 }), "creator-assistant", T0)).toThrow(CommandRejectedError);
    expect(() => executeCommand(universe, { type: "EDIT_KARMA" }, "creator-assistant", T0)).toThrow(CommandRejectedError);
  });

  it("does not mutate the input universe", () => {
    const { universe, systemId } = universeWithSystem();
    const snapshot = structuredClone(universe);
    executeCommand(universe, planet(systemId), "creator-manual", T0);
    expect(universe).toEqual(snapshot);
  });
});
