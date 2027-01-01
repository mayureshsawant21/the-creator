import type { SpeedMultiplier } from "@/lib/config/simulation";
import type { SpeciesArchetype } from "@/modules/life/archetypes";

/** ISO-8601 UTC timestamp string. */
export type IsoTime = string;

export type ClimateProfile = "frozen" | "temperate" | "tropical" | "arid" | "oceanic" | "volcanic";
export const CLIMATE_PROFILES: readonly ClimateProfile[] = [
  "frozen",
  "temperate",
  "tropical",
  "arid",
  "oceanic",
  "volcanic",
];

export type SpectralClass = "O" | "B" | "A" | "F" | "G" | "K" | "M";
export const SPECTRAL_CLASSES: readonly SpectralClass[] = ["O", "B", "A", "F", "G", "K", "M"];

export interface SimulationClock {
  /** Universe time since First Creation, in game minutes. */
  simMinutes: number;
  running: boolean;
  speed: SpeedMultiplier;
  /** Real UTC time at which simMinutes was last brought up to date. */
  lastSyncedAt: IsoTime;
}

export interface UniversalLaw {
  id: string;
  name: string;
  description: string;
  /** Protected laws cannot be edited by the Creator UI or the assistant. */
  protected: true;
  /** "active" laws shape the current simulation; "dormant" ones await later systems. */
  status: "active" | "dormant";
  establishedAtSimMinutes: number;
}

export type GenesisFoundation = "space" | "time" | "energy";
export const GENESIS_FOUNDATIONS: readonly GenesisFoundation[] = ["space", "time", "energy"];

export interface GenesisState {
  /** Chapter 1: the Creator touched the first light and discovered creative power. */
  powerDiscovered: boolean;
  /** Chapter 2: foundations of existence established. */
  established: Record<GenesisFoundation, boolean>;
  /** Chapter 3: Creator's Workshop unlocked (set when all foundations exist). */
  workshopUnlocked: boolean;
  skipped: boolean;
  completedAt: IsoTime | null;
}

export interface Star {
  spectralClass: SpectralClass;
  temperatureK: number;
  massSolar: number;
  radiusSolar: number;
  luminositySolar: number;
  /** Display colour as a hex string. */
  color: string;
  /** Approximate liquid-water zone, in astronomical units. */
  habitableZoneAu: [number, number];
}

export interface Moon {
  id: string;
  name: string;
  seed: number;
  /** Radius relative to its planet (0-1). */
  relativeRadius: number;
  /** Orbit radius in planet radii (render units). */
  orbitPlanetRadii: number;
  orbitalPeriodDays: number;
  initialPhase: number;
}

export interface PlanetParameters {
  radiusEarth: number;
  moonCount: number;
  oceanCoverage: number;
  continentCount: number;
  climateProfile: ClimateProfile;
}

export interface PlanetDerived {
  orbitAu: number;
  orbitalPeriodDays: number;
  rotationHours: number;
  axialTiltDeg: number;
  initialPhase: number;
  surfaceGravityG: number;
  equilibriumTempK: number;
  inHabitableZone: boolean;
}

export type SpeciesStatus = "growing" | "thriving" | "declining" | "endangered" | "extinct";

export interface Species {
  id: string;
  archetype: SpeciesArchetype;
  name: string;
  /** "created" by the Creator, or "emerged" through natural processes. */
  origin: "created" | "emerged";
  introducedAtSimMinutes: number;
  /** Population as a fraction (0-1) of the planet's maximum for this archetype. */
  fill: number;
  /** Change in fill per game day over the last simulated stretch. */
  trendPerDay: number;
  status: SpeciesStatus;
  /** True once the population has reached half of what its habitat can hold. */
  established: boolean;
  extinctAtSimMinutes: number | null;
}

export interface LifeEffect {
  kind: "rain" | "calm" | "flood" | "drought" | "blizzard" | "aurora" | "rainbow";
  untilSimMinutes: number;
  /** Where on the planet the miracle was performed (degrees). */
  lat: number;
  lon: number;
}

/** Biological state of a planet (GDD §9.3). Absent on planets from older saves. */
export interface PlanetLife {
  species: Species[];
  /** Sim time up to which populations have been simulated. */
  lastSimMinutes: number;
  effects: LifeEffect[];
  /** Natural emergence was checked and either happened or was ruled out. */
  emergenceResolved: boolean;
  /** Warming (+) or cooling (-) the Creator has applied to the whole world, in kelvin. Absent in older saves. */
  tempShiftK?: number;
}

export interface Planet {
  id: string;
  name: string;
  seed: number;
  systemId: string;
  createdAtSimMinutes: number;
  parameters: PlanetParameters;
  derived: PlanetDerived;
  moons: Moon[];
  life?: PlanetLife;
}

export interface StarSystem {
  id: string;
  name: string;
  seed: number;
  createdAtSimMinutes: number;
  /** Position in the cosmic scene (render units). */
  position: [number, number, number];
  star: Star;
  planets: Planet[];
}

export type EventSource = "system" | "creator-manual" | "creator-assistant";
export type EventCategory = "genesis" | "creation" | "simulation" | "assistant" | "report" | "life" | "miracle";

export interface UniverseEvent {
  id: string;
  /** Monotonic sequence number within the universe. */
  seq: number;
  type: string;
  category: EventCategory;
  source: EventSource;
  message: string;
  realTime: IsoTime;
  simMinutes: number;
  refs?: Record<string, string>;
}

export type ProposalStatus = "pending" | "executed" | "cancelled" | "rejected";

export interface AssistantProposal {
  id: string;
  createdAt: IsoTime;
  /** The player's natural-language request, kept for the audit record. */
  requestText: string;
  /** Which interpreter produced the proposal. */
  interpreter: "mock" | "claude";
  status: ProposalStatus;
  /** Null when the assistant could not produce a supported command. */
  command: unknown | null;
  assumptions: string[];
  unsatisfied: string[];
  message: string;
  resolvedAt: IsoTime | null;
}

export interface Universe {
  id: string;
  name: string;
  seed: number;
  simulationVersion: number;
  createdAt: IsoTime;
  updatedAt: IsoTime;
  /** Incremented on every persisted change (optimistic concurrency). */
  revision: number;
  genesis: GenesisState;
  laws: UniversalLaw[];
  clock: SimulationClock;
  starSystems: StarSystem[];
  /** Append-only event history. */
  events: UniverseEvent[];
  proposals: AssistantProposal[];
}

/** Lightweight listing entry for the save/load screen. */
export interface UniverseSummary {
  id: string;
  name: string;
  createdAt: IsoTime;
  updatedAt: IsoTime;
  simMinutes: number;
  starSystemCount: number;
  planetCount: number;
}
