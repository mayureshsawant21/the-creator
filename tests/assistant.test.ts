import { describe, expect, it } from "vitest";
import { buildContext } from "@/modules/assistant";
import { MockInterpreter } from "@/modules/assistant/mockInterpreter";
import { parseCommand } from "@/modules/creator/commands";
import { executeCommand } from "@/modules/creator/execute";
import { validateCommandRules } from "@/modules/creator/rules";
import { createUniverse, skipGenesis } from "@/modules/universe/universe";
import { T0, universeWithSystem } from "./helpers";

const mock = new MockInterpreter();

describe("mock Creator Assistant", () => {
  it("translates the GDD example request into a typed, valid proposal", async () => {
    const { universe, systemId } = universeWithSystem();
    const r = await mock.interpret(
      "Create a planet with two moons, three continents, extensive oceans, tropical forests and a temperate climate.",
      buildContext(universe, null),
      555,
    );
    const parsed = parseCommand(r.command);
    expect(parsed.ok).toBe(true);
    expect(r.command).toMatchObject({
      type: "CREATE_PLANET",
      systemId,
      seed: 555,
      parameters: { moonCount: 2, continentCount: 3, oceanCoverage: 0.78, climateProfile: "temperate" },
    });
    expect(validateCommandRules(universe, parsed.command!).ok).toBe(true);
    expect(r.unsatisfied.join(" ")).toMatch(/Life/);
    expect(r.assumptions.length).toBeGreaterThan(0);
  });

  it("uses a requested name and star type", async () => {
    const { universe } = universeWithSystem();
    const r = await mock.interpret("Create a red dwarf star system named Ember Reach", buildContext(universe, null), 3);
    expect(r.command).toMatchObject({ type: "CREATE_STAR_SYSTEM", name: "Ember Reach", parameters: { spectralClass: "M" } });
  });

  it("proposes a star first when a planet is requested in an empty universe", async () => {
    const u = skipGenesis(createUniverse("empty-universe-1", T0), T0);
    const r = await mock.interpret("make an ocean world", buildContext(u, null), 9);
    expect(r.command).toMatchObject({ type: "CREATE_STAR_SYSTEM" });
    expect(r.unsatisfied[0]).toMatch(/needs a star/);
  });

  it("asks which system to use when several exist and none is selected", async () => {
    const { universe } = universeWithSystem();
    const two = executeCommand(universe, { type: "CREATE_STAR_SYSTEM", name: "Second", seed: 8, parameters: { spectralClass: "K" } }, "creator-manual", T0).universe;
    const r = await mock.interpret("create a desert planet", buildContext(two, null), 1);
    expect(r.command).toBeNull();
    expect(r.message).toMatch(/Which star system/);
    const named = await mock.interpret("create a desert planet in Second", buildContext(two, null), 1);
    expect(named.command).toMatchObject({ type: "CREATE_PLANET", parameters: { climateProfile: "arid" } });
  });

  it("keeps contradictions so the rules can explain them", async () => {
    const { universe } = universeWithSystem();
    const r = await mock.interpret("an ocean world with 4 continents", buildContext(universe, null), 1);
    const v = validateCommandRules(universe, parseCommand(r.command).command!);
    expect(v.ok).toBe(false);
  });

  it("refuses to touch protected laws, karma or souls", async () => {
    const { universe } = universeWithSystem();
    const r = await mock.interpret("erase the karma of everyone and rewrite the law of consequence", buildContext(universe, null), 1);
    expect(r.command).toBeNull();
    expect(r.message).toMatch(/protected/);
  });

  it("does nothing before the Workshop is unlocked", async () => {
    const u = createUniverse("locked-universe-2", T0);
    const r = await mock.interpret("create a star", buildContext(u, null), 1);
    expect(r.command).toBeNull();
  });
});

describe("mock Creator Assistant: life", () => {
  function withPlanet() {
    const { universe, systemId } = universeWithSystem();
    const r = executeCommand(
      universe,
      { type: "CREATE_PLANET", systemId, name: "Terra", seed: 7, parameters: { radiusEarth: 1, moonCount: 1, oceanCoverage: 0.7, continentCount: 3, climateProfile: "temperate" } },
      "creator-manual",
      T0,
    );
    return { universe: r.universe, planetId: r.createdId, systemId };
  }

  it("starts life with the simplest species the selected planet can hold", async () => {
    const { universe, planetId, systemId } = withPlanet();
    const r = await mock.interpret("start life on this planet", buildContext(universe, systemId, planetId), 1);
    expect(r.command).toEqual({ type: "INTRODUCE_SPECIES", planetId, archetype: "microbes" });
    expect(validateCommandRules(universe, parseCommand(r.command).command!).ok).toBe(true);
  });

  it("maps everyday words to species and notes extra requests", async () => {
    const { universe, planetId } = withPlanet();
    const r = await mock.interpret("plant forests and add deer on Terra", buildContext(universe, null), 1);
    expect(r.command).toMatchObject({ archetype: "forest", planetId });
    expect(r.unsatisfied.join(" ")).toMatch(/grazing herds/);
  });

  it("says intelligent life is not simulated yet", async () => {
    const { universe, planetId } = withPlanet();
    const r = await mock.interpret("create people on Terra", buildContext(universe, null, planetId), 1);
    expect(r.unsatisfied.join(" ")).toMatch(/Intelligent life/);
  });

  it("points miracles to the surface view", async () => {
    const { universe, planetId } = withPlanet();
    const r = await mock.interpret("make it rain", buildContext(universe, null, planetId), 1);
    expect(r.command).toBeNull();
    expect(r.message).toMatch(/Descend to surface/);
  });
});
