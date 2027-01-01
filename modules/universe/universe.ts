import { SIMULATION_CONFIG } from "@/lib/config/simulation";
import { appendEvent } from "@/modules/events/log";
import { ARCHETYPES } from "@/modules/life/archetypes";
import { simulateLife, type LifeEvent } from "@/modules/life/simulate";
import { formatSimDuration, syncClock } from "./clock";
import { randomSeed } from "./rng";
import type { GenesisFoundation, Universe, UniversalLaw, UniverseSummary } from "./types";

/** Protected universal laws established during First Creation (GDD §5, §10.5). */
const FOUNDATION_LAWS: Record<GenesisFoundation, Omit<UniversalLaw, "establishedAtSimMinutes">[]> = {
  space: [
    {
      id: "law-space",
      name: "Law of Space",
      description: "Existence has extent. Objects occupy positions and are separated by distance.",
      protected: true,
      status: "active",
    },
  ],
  time: [
    {
      id: "law-time",
      name: "Law of Time",
      description: "Existence changes in sequence. Causes precede effects, and the universe keeps aging even when the Creator is away.",
      protected: true,
      status: "active",
    },
  ],
  energy: [
    {
      id: "law-energy",
      name: "Law of Energy and Matter",
      description: "Energy and matter are conserved through transformation. Stars shine by converting mass into light.",
      protected: true,
      status: "active",
    },
    {
      id: "law-gravity",
      name: "Law of Gravitation",
      description: "Mass attracts mass. Planets orbit stars and moons orbit planets according to simplified orbital rules.",
      protected: true,
      status: "active",
    },
    {
      id: "law-consequence",
      name: "Law of Consequence (Karma)",
      description:
        "Every conscious act carries consequences evaluated by intention, awareness, outcome and repair. Independent of the Creator. Dormant until conscious life exists.",
      protected: true,
      status: "dormant",
    },
  ],
};

export function createUniverse(id: string, now: Date, name = "The First Universe"): Universe {
  const iso = now.toISOString();
  const universe: Universe = {
    id,
    name,
    seed: randomSeed(),
    simulationVersion: SIMULATION_CONFIG.simulationVersion,
    createdAt: iso,
    updatedAt: iso,
    revision: 0,
    genesis: {
      powerDiscovered: true,
      established: { space: false, time: false, energy: false },
      workshopUnlocked: false,
      skipped: false,
      completedAt: null,
    },
    laws: [],
    // Time does not flow until the Law of Time is established.
    clock: { simMinutes: 0, running: false, speed: 1, lastSyncedAt: iso },
    starSystems: [],
    events: [],
    proposals: [],
  };
  return appendEvent(
    universe,
    {
      type: "POWER_DISCOVERED",
      category: "genesis",
      source: "creator-manual",
      message: "Before existence, there was nothing. A point of light appeared: the Creator discovered creative power.",
    },
    now,
  );
}

export class GenesisError extends Error {}

export function establishFoundation(universe: Universe, foundation: GenesisFoundation, now: Date): Universe {
  if (universe.genesis.established[foundation]) {
    throw new GenesisError(`${foundation} has already been established.`);
  }
  let next: Universe = {
    ...universe,
    genesis: { ...universe.genesis, established: { ...universe.genesis.established, [foundation]: true } },
    laws: [
      ...universe.laws,
      ...FOUNDATION_LAWS[foundation].map((law) => ({ ...law, establishedAtSimMinutes: universe.clock.simMinutes })),
    ],
  };
  if (foundation === "time") {
    next = { ...next, clock: { ...next.clock, running: true, lastSyncedAt: now.toISOString() } };
  }
  const labels: Record<GenesisFoundation, string> = {
    space: "Space unfolded. Existence now has extent.",
    time: "Time began to flow. The universe started to age.",
    energy: "Energy and the fundamental laws were established.",
  };
  next = appendEvent(next, { type: "FOUNDATION_ESTABLISHED", category: "genesis", source: "creator-manual", message: labels[foundation], refs: { foundation } }, now);

  const all = Object.values(next.genesis.established).every(Boolean);
  if (all && !next.genesis.workshopUnlocked) {
    next = {
      ...next,
      genesis: { ...next.genesis, workshopUnlocked: true, completedAt: now.toISOString() },
    };
    next = appendEvent(next, { type: "WORKSHOP_UNLOCKED", category: "genesis", source: "system", message: "The Creator's Workshop is unlocked. Worlds of possibility await." }, now);
  }
  return next;
}

/** Skip the Genesis ritual: establish every remaining foundation with defaults (GDD §6.1 accessibility). */
export function skipGenesis(universe: Universe, now: Date): Universe {
  let next: Universe = { ...universe, genesis: { ...universe.genesis, skipped: true } };
  for (const f of ["space", "time", "energy"] as const) {
    if (!next.genesis.established[f]) next = establishFoundation(next, f, now);
  }
  return next;
}

/**
 * Bring the universe clock up to date. When a large offline gap was processed,
 * append an honest Creator's Report describing what actually changed.
 */
export function syncUniverse(universe: Universe, now: Date): Universe {
  const result = syncClock(universe.clock, now);
  const sim = result.clock.simMinutes;
  const before = lifeCensus(universe);
  const lifeEvents: LifeEvent[] = [];
  const starSystems = universe.starSystems.map((system) => ({
    ...system,
    planets: system.planets.map((planet) => {
      const { life, events } = simulateLife(planet, sim);
      lifeEvents.push(...events);
      return life === planet.life ? planet : { ...planet, life };
    }),
  }));
  let next: Universe = {
    ...universe,
    clock: result.clock,
    starSystems,
    simulationVersion: Math.max(universe.simulationVersion, SIMULATION_CONFIG.simulationVersion),
  };
  for (const e of lifeEvents) next = appendEvent(next, { type: e.type, category: "life", source: "system", message: e.message, refs: e.refs }, now);

  const offlineMinutes = result.offlineRealMs / 60000;
  if (offlineMinutes >= SIMULATION_CONFIG.reportThresholdRealMinutes) {
    const planets = next.starSystems.reduce((n, s) => n + s.planets.length, 0);
    const skipped = result.skippedRealMs > 0 ? " Some of the absence exceeded the catch-up limit and was not simulated." : "";
    const after = lifeCensus(next);
    let body: string;
    if (after.living > 0 || before.living > 0) {
      const changes = after.lines.length ? ` ${after.lines.join(" ")}` : "";
      body = `Life went on without you: ${after.living} living species across ${after.planets} world(s).${changes}${lifeEvents.length ? ` ${lifeEvents.length} notable change(s) are listed in the history.` : ""}`;
    } else {
      body =
        planets > 0
          ? `Its ${planets} planet(s) continued along their orbits. No life exists yet, so nothing else changed.`
          : "No worlds or life exist yet, so nothing else changed.";
    }
    next = appendEvent(
      next,
      {
        type: "CREATORS_REPORT",
        category: "report",
        source: "system",
        message: `Creator's Report: while you were away for ${formatRealDuration(result.offlineRealMs)}, the universe aged by ${formatSimDuration(result.gainedSimMinutes)}. ${body}${skipped}`,
      },
      now,
    );
  }
  return next;
}

/** Living species per planet, for the Creator's Report. */
function lifeCensus(universe: Universe) {
  let living = 0;
  let planets = 0;
  const lines: string[] = [];
  for (const s of universe.starSystems) {
    for (const p of s.planets) {
      const alive = p.life?.species.filter((x) => x.status !== "extinct") ?? [];
      if (!alive.length) continue;
      living += alive.length;
      planets += 1;
      if (lines.length < 3) {
        lines.push(`${p.name}: ${alive.map((x) => `${ARCHETYPES[x.archetype].label.toLowerCase()} ${Math.round(x.fill * 100)}% (${x.status})`).join(", ")}.`);
      }
    }
  }
  return { living, planets, lines };
}

function formatRealDuration(ms: number): string {
  const minutes = Math.round(ms / 60000);
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"}`;
  const hours = Math.round(minutes / 6) / 10;
  if (hours < 48) return `${hours} hours`;
  return `${Math.round(hours / 24)} days`;
}

export function summarize(universe: Universe): UniverseSummary {
  return {
    id: universe.id,
    name: universe.name,
    createdAt: universe.createdAt,
    updatedAt: universe.updatedAt,
    simMinutes: universe.clock.simMinutes,
    starSystemCount: universe.starSystems.length,
    planetCount: universe.starSystems.reduce((n, s) => n + s.planets.length, 0),
  };
}
