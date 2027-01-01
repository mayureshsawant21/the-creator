import { executeCommand } from "@/modules/creator/execute";
import { createUniverse, skipGenesis } from "@/modules/universe/universe";
import type { Universe } from "@/modules/universe/types";

export const T0 = new Date("2027-01-01T00:00:00.000Z");

/** A universe with Genesis complete and one G-class system. */
export function universeWithSystem(): { universe: Universe; systemId: string } {
  let u = skipGenesis(createUniverse("test-universe-0001", T0), T0);
  const res = executeCommand(u, { type: "CREATE_STAR_SYSTEM", name: "Helion", seed: 42, parameters: { spectralClass: "G" } }, "creator-manual", T0);
  u = res.universe;
  return { universe: u, systemId: res.createdId };
}

export const EARTHLIKE = {
  radiusEarth: 1,
  moonCount: 2,
  oceanCoverage: 0.7,
  continentCount: 3,
  climateProfile: "temperate",
} as const;
