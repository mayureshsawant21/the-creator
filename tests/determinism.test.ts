import { describe, expect, it } from "vitest";
import { generatePlanet, generateStar, generateStarSystem } from "@/modules/cosmos/generation";
import { generateStarfield, generateSurfaceMap } from "@/modules/cosmos/planetSurface";
import { createRng, deriveSeed } from "@/modules/universe/rng";

describe("seeded randomness", () => {
  it("produces the same sequence for the same seed", () => {
    const a = createRng(123);
    const b = createRng(123);
    expect(Array.from({ length: 20 }, () => a.next())).toEqual(Array.from({ length: 20 }, () => b.next()));
  });

  it("produces different sequences for different seeds", () => {
    expect(createRng(1).next()).not.toEqual(createRng(2).next());
  });

  it("derives stable child seeds", () => {
    expect(deriveSeed(99, "moon:1")).toBe(deriveSeed(99, "moon:1"));
    expect(deriveSeed(99, "moon:1")).not.toBe(deriveSeed(99, "moon:2"));
  });
});

describe("procedural generation is reproducible", () => {
  it("generates identical stars, systems and planets from the same seed and inputs", () => {
    expect(generateStar(7, "K")).toEqual(generateStar(7, "K"));
    const sysA = generateStarSystem({ id: "s", name: "A", seed: 5, spectralClass: "G", createdAtSimMinutes: 0, existingPositions: [] });
    const sysB = generateStarSystem({ id: "s", name: "A", seed: 5, spectralClass: "G", createdAtSimMinutes: 0, existingPositions: [] });
    expect(sysA).toEqual(sysB);
    const params = { radiusEarth: 1.2, moonCount: 3, oceanCoverage: 0.6, continentCount: 4, climateProfile: "tropical" as const };
    const p1 = generatePlanet({ id: "p", name: "P", seed: 77, system: sysA, parameters: params, createdAtSimMinutes: 0 });
    const p2 = generatePlanet({ id: "p", name: "P", seed: 77, system: sysB, parameters: params, createdAtSimMinutes: 0 });
    expect(p1).toEqual(p2);
    expect(p1.moons).toHaveLength(3);
  });

  it("keeps star properties physically consistent with the spectral class", () => {
    const m = generateStar(1, "M");
    const o = generateStar(1, "O");
    expect(m.temperatureK).toBeLessThan(o.temperatureK);
    expect(m.luminositySolar).toBeLessThan(o.luminositySolar);
    expect(m.habitableZoneAu[0]).toBeLessThan(m.habitableZoneAu[1]);
  });

  it("places temperate worlds in the habitable zone and frozen worlds beyond it", () => {
    const system = generateStarSystem({ id: "s", name: "A", seed: 11, spectralClass: "G", createdAtSimMinutes: 0, existingPositions: [] });
    for (let seed = 0; seed < 20; seed++) {
      const temperate = generatePlanet({ id: "p", name: "T", seed, system, parameters: { radiusEarth: 1, moonCount: 0, oceanCoverage: 0.7, continentCount: 3, climateProfile: "temperate" }, createdAtSimMinutes: 0 });
      expect(temperate.derived.inHabitableZone).toBe(true);
      const frozen = generatePlanet({ id: "p", name: "F", seed, system, parameters: { radiusEarth: 1, moonCount: 0, oceanCoverage: 0.7, continentCount: 3, climateProfile: "frozen" }, createdAtSimMinutes: 0 });
      expect(frozen.derived.orbitAu).toBeGreaterThan(system.star.habitableZoneAu[1]);
    }
  });

  it("keeps new systems apart from existing ones", () => {
    const first = generateStarSystem({ id: "a", name: "A", seed: 1, createdAtSimMinutes: 0, existingPositions: [] });
    const second = generateStarSystem({ id: "b", name: "B", seed: 1, createdAtSimMinutes: 0, existingPositions: [first.position] });
    const d = Math.hypot(...first.position.map((v, i) => v - second.position[i]!) as [number, number, number]);
    expect(d).toBeGreaterThan(50);
  });

  it("generates the same surface map for the same planet and honours ocean coverage", () => {
    const params = { oceanCoverage: 0.7, continentCount: 3, climateProfile: "temperate" as const };
    const a = generateSurfaceMap(1234, params, 64, 32);
    const b = generateSurfaceMap(1234, params, 64, 32);
    expect(Buffer.from(a.pixels).equals(Buffer.from(b.pixels))).toBe(true);
    expect(a.measuredOceanFraction).toBeGreaterThan(0.6);
    expect(a.measuredOceanFraction).toBeLessThan(0.75);
  });

  it("generates a deterministic starfield", () => {
    expect(generateStarfield(9, 50, 100).positions).toEqual(generateStarfield(9, 50, 100).positions);
  });
});

describe("orbit spacing", () => {
  it("keeps every planet's orbit distinguishable from its neighbours", async () => {
    const { generatePlanet: gen, generateStarSystem: genSys } = await import("@/modules/cosmos/generation");
    const system = genSys({ id: "s", name: "A", seed: 3, spectralClass: "G", createdAtSimMinutes: 0, existingPositions: [] });
    for (let i = 0; i < 6; i++) {
      const planet = gen({ id: `p${i}`, name: `P${i}`, seed: 100 + i, system, parameters: { radiusEarth: 1, moonCount: 0, oceanCoverage: 0.7, continentCount: 3, climateProfile: "temperate" }, createdAtSimMinutes: 0 });
      system.planets.push(planet);
    }
    const orbits = system.planets.map((p) => p.derived.orbitAu).sort((a, b) => a - b);
    for (let i = 1; i < orbits.length; i++) expect(orbits[i]! / orbits[i - 1]!).toBeGreaterThanOrEqual(1.17);
  });
});
