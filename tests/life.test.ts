import { describe, expect, it } from "vitest";
import { CommandRejectedError, executeCommand } from "@/modules/creator/execute";
import { previewCommand, validateCommandRules } from "@/modules/creator/rules";
import { habitatSuitability, naturalEmergenceTime, simulateLife, weatherAt } from "@/modules/life/simulate";
import { findPlanet } from "@/modules/life/rules";
import { syncUniverse } from "@/modules/universe/universe";
import type { Universe } from "@/modules/universe/types";
import { EARTHLIKE, T0, universeWithSystem } from "./helpers";

const DAY_MS = 24 * 60 * 60 * 1000;

function withPlanet(parameters: Record<string, unknown> = {}): { universe: Universe; planetId: string } {
  const { universe, systemId } = universeWithSystem();
  const r = executeCommand(
    universe,
    { type: "CREATE_PLANET", systemId, name: "Terra", seed: 1001, parameters: { ...EARTHLIKE, ...parameters } },
    "creator-manual",
    T0,
  );
  return { universe: r.universe, planetId: r.createdId };
}

const introduce = (u: Universe, planetId: string, archetype: string) =>
  executeCommand(u, { type: "INTRODUCE_SPECIES", planetId, archetype }, "creator-manual", T0).universe;

const planetOf = (u: Universe, id: string) => findPlanet(u, id)!.planet;

/** Advance the universe clock by `days` of game time without going through real time. */
function advance(u: Universe, days: number): Universe {
  const at = new Date(Date.parse(u.clock.lastSyncedAt));
  const shifted = { ...u, clock: { ...u.clock, simMinutes: u.clock.simMinutes + days * 1440 } };
  return syncUniverse(shifted, at);
}

describe("introducing life", () => {
  it("introduces producers immediately and logs the event", () => {
    const { universe, planetId } = withPlanet();
    const u = introduce(universe, planetId, "grasses");
    const p = planetOf(u, planetId);
    expect(p.life?.species).toHaveLength(1);
    expect(p.life?.species[0]).toMatchObject({ archetype: "grasses", origin: "created", status: "growing" });
    expect(u.events.at(-1)).toMatchObject({ type: "SPECIES_INTRODUCED", category: "life" });
  });

  it("rejects animals that would have nothing to eat", () => {
    const { universe, planetId } = withPlanet();
    const r = validateCommandRules(universe, { type: "INTRODUCE_SPECIES", planetId, archetype: "grazers" });
    expect(r.ok).toBe(false);
    expect(r.errors.join(" ")).toMatch(/need food/);
    expect(() => introduce(universe, planetId, "predators")).toThrow(CommandRejectedError);
  });

  it("rejects species the climate cannot support", () => {
    const { universe, planetId } = withPlanet({ climateProfile: "frozen" });
    const r = validateCommandRules(universe, { type: "INTRODUCE_SPECIES", planetId, archetype: "forest" });
    expect(r.errors.join(" ")).toMatch(/cannot survive a frozen climate/);
  });

  it("rejects a duplicate species and suggests a miracle instead", () => {
    const { universe, planetId } = withPlanet();
    const u = introduce(universe, planetId, "algae");
    const r = validateCommandRules(u, { type: "INTRODUCE_SPECIES", planetId, archetype: "algae" });
    expect(r.errors.join(" ")).toMatch(/already live/);
  });

  it("previews headcounts without changing the universe", () => {
    const { universe, planetId } = withPlanet();
    const preview = previewCommand(universe, { type: "INTRODUCE_SPECIES", planetId, archetype: "forest" });
    expect(preview.summary).toMatch(/Introduce Forests on Terra/);
    expect(preview.details.map((d) => d.label)).toContain("Starting population");
    expect(preview.objectsAdded).toBe(0);
    expect(planetOf(universe, planetId).life).toBeUndefined();
  });
});

describe("population simulation", () => {
  it("grows producers toward what the habitat can hold", () => {
    const { universe, planetId } = withPlanet();
    const u = advance(introduce(universe, planetId, "grasses"), 20);
    const grass = planetOf(u, planetId).life!.species[0]!;
    const cap = habitatSuitability(planetOf(u, planetId), "grasses");
    expect(grass.fill).toBeGreaterThan(cap * 0.9);
    expect(grass.fill).toBeLessThanOrEqual(cap + 1e-9);
    expect(grass.established).toBe(true);
    expect(u.events.some((e) => e.type === "SPECIES_ESTABLISHED")).toBe(true);
  });

  it("feeds grazers from plants and lets them starve when the plants are gone", () => {
    const { universe, planetId } = withPlanet();
    let u = introduce(universe, planetId, "grasses");
    u = advance(u, 5);
    u = introduce(u, planetId, "grazers");
    u = advance(u, 30);
    const [grass, grazers] = planetOf(u, planetId).life!.species;
    expect(grazers!.fill).toBeGreaterThan(0.2);
    // Grazing keeps the grass below its ungrazed capacity.
    expect(grass!.fill).toBeLessThan(habitatSuitability(planetOf(u, planetId), "grasses"));

    // Remove the food and the herds decline, then die out.
    const p = planetOf(u, planetId);
    const starved = simulateLife({ ...p, life: { ...p.life!, species: [{ ...grass!, fill: 0, status: "extinct" }, grazers!] } }, p.life!.lastSimMinutes + 40 * 1440);
    expect(starved.life!.species[1]!.status).toBe("extinct");
    expect(starved.events.some((e) => e.type === "SPECIES_EXTINCT")).toBe(true);
  });

  it("is deterministic and gives the same result in one long step or many short ones", () => {
    const { universe, planetId } = withPlanet();
    const start = advance(introduce(introduce(universe, planetId, "algae"), planetId, "microbes"), 1);
    const once = planetOf(advance(start, 6), planetId).life!.species.map((s) => s.fill);
    let stepwise = start;
    for (let i = 0; i < 6; i++) stepwise = advance(stepwise, 1);
    const many = planetOf(stepwise, planetId).life!.species.map((s) => s.fill);
    once.forEach((f, i) => expect(f).toBeCloseTo(many[i]!, 3));
  });

  it("lets microbes emerge naturally on suitable worlds after some days", () => {
    const { universe, planetId } = withPlanet();
    const at = naturalEmergenceTime(planetOf(universe, planetId))!;
    expect(at).toBeGreaterThan(10 * 1440);
    const u = advance(universe, 31);
    const life = planetOf(u, planetId).life!;
    expect(life.species[0]).toMatchObject({ archetype: "microbes", origin: "emerged" });
    expect(u.events.some((e) => e.type === "LIFE_EMERGED")).toBe(true);
  });

  it("keeps universes from older saves (no life field) loading and syncing", () => {
    const { universe, planetId } = withPlanet();
    const old = JSON.parse(JSON.stringify({ ...universe, simulationVersion: 1 })) as Universe;
    delete old.starSystems[0]!.planets[0]!.life;
    const synced = syncUniverse(old, new Date(T0.getTime() + 60_000));
    expect(synced.simulationVersion).toBe(2);
    expect(planetOf(synced, planetId).name).toBe("Terra");
  });

  it("describes life in the Creator's Report after an absence", () => {
    const { universe, planetId } = withPlanet();
    const u = introduce(universe, planetId, "grasses");
    const later = syncUniverse(u, new Date(Date.parse(u.clock.lastSyncedAt) + DAY_MS));
    const report = later.events.find((e) => e.type === "CREATORS_REPORT")!;
    expect(report.message).toMatch(/Life went on without you/);
    expect(report.message).toMatch(/grasses and mosses/);
  });
});

describe("miracles", () => {
  const miracle = (u: Universe, planetId: string, kind: string) =>
    executeCommand(u, { type: "PERFORM_MIRACLE", planetId, miracle: kind, location: { lat: 10, lon: 40 } }, "creator-manual", T0).universe;

  it("summons rain at the chosen place and logs a miracle", () => {
    const { universe, planetId } = withPlanet({ climateProfile: "arid", oceanCoverage: 0.3 });
    const u = miracle(universe, planetId, "rain");
    const p = planetOf(u, planetId);
    expect(weatherAt(p, u.clock.simMinutes + 60, 10, 40)).toMatchObject({ raining: true, byMiracle: "rain" });
    expect(u.events.at(-1)).toMatchObject({ type: "MIRACLE_PERFORMED", category: "miracle" });
  });

  it("makes plants grow faster while it rains", () => {
    const { universe, planetId } = withPlanet();
    const base = introduce(universe, planetId, "forest");
    const dry = planetOf(advance(base, 0.5), planetId).life!.species[0]!.fill;
    const wet = planetOf(advance(miracle(base, planetId, "rain"), 0.5), planetId).life!.species[0]!.fill;
    expect(wet).toBeGreaterThan(dry);
  });

  it("blooms existing plants but refuses to bloom a lifeless world", () => {
    const { universe, planetId } = withPlanet();
    expect(() => miracle(universe, planetId, "bloom")).toThrow(/Nothing grows/);
    const u = introduce(universe, planetId, "grasses");
    const before = planetOf(u, planetId).life!.species[0]!.fill;
    const after = planetOf(miracle(u, planetId, "bloom"), planetId).life!.species[0]!.fill;
    expect(after).toBeGreaterThan(before + 0.1);
  });

  it("sparks the first microbes with lightning on a lifeless world", () => {
    const { universe, planetId } = withPlanet();
    const u = miracle(universe, planetId, "lightning");
    expect(planetOf(u, planetId).life!.species[0]).toMatchObject({ archetype: "microbes", origin: "created" });
    expect(u.events.at(-1)!.message).toMatch(/sparked the first living cells/);
  });

  it("cannot be used to reach protected records", () => {
    const { universe, planetId } = withPlanet();
    expect(() => executeCommand(universe, { type: "PERFORM_MIRACLE", planetId, miracle: "resurrect", location: { lat: 0, lon: 0 } }, "creator-manual", T0)).toThrow(CommandRejectedError);
  });
});
