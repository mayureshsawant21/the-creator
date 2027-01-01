/**
 * Configurable balancing values (GDD §5.8, §12.1, §22.2.10).
 * These are defaults, not immutable rules. Change them here rather than
 * hardcoding numbers inside simulation logic.
 */
export const SIMULATION_CONFIG = {
  /** Version stamped on every save so future migrations can detect old data. */
  simulationVersion: 2,

  /** Active mode: game minutes that pass per real minute (1 real min = 1 game hour). */
  activeGameMinutesPerRealMinute: 60,
  /** Offline mode: game minutes that pass per real minute (1 real min = 5 game min). */
  offlineGameMinutesPerRealMinute: 5,
  /** Allowed active-mode speed multipliers shown in the simulation toolbar. */
  speedMultipliers: [1, 4, 16] as const,

  /**
   * If no heartbeat arrives within this window, the player is considered
   * offline and the remaining elapsed time is processed at the offline rate.
   */
  heartbeatGraceSeconds: 90,
  /** Upper bound on offline catch-up processed in one request (bounded catch-up, GDD §12.3). */
  maxOfflineCatchUpRealHours: 24 * 30,
  /**
   * Assumption (GDD §20 open decision): a paused universe stays frozen while the
   * player is away. Set to false to let offline time advance even when paused.
   */
  pauseFreezesOfflineTime: true,
  /** Offline gaps shorter than this do not produce a Creator's Report entry. */
  reportThresholdRealMinutes: 10,
} as const;

/** Generation limits for MVP 1 (GDD §20.1 open decision: configurable defaults). */
export const GENERATION_LIMITS = {
  maxStarSystems: 12,
  maxPlanetsPerSystem: 8,
  maxMoonsPerPlanet: 8,
  planetRadiusEarth: { min: 0.3, max: 4 },
  maxContinents: 12,
  /** Simple object budget used for the preview "simulation cost" estimate. */
  objectBudget: 160,
  /** Spatial radius (scene units) in which star systems are placed. */
  galaxyRadius: 420,
} as const;

export type SpeedMultiplier = (typeof SIMULATION_CONFIG.speedMultipliers)[number];

/** Living Planet balancing (MVP 2). Defaults, tuned for visible change within a play session. */
export const LIFE_CONFIG = {
  /** Largest simulation step, in game days. */
  stepDays: 0.05,
  /** Bound on steps per sync so long catch-ups stay cheap (steps get longer instead). */
  maxStepsPerSync: 3000,
  /** Fraction of a population lost per day at most when it has no food or habitat. */
  starvationPerDay: 0.6,
  /** How hard consumers press on what they eat. */
  grazingPressure: 0.45,
  /** Below this fill a population is considered extinct. */
  extinctionFill: 1e-6,
  /** Growth multiplier for plants and algae while it rains. */
  rainGrowthBoost: 1.8,
  /** Microbes emerge naturally this many game days after a suitable planet forms. */
  emergenceDays: { min: 10, max: 30 },
  emergenceMinSuitability: 0.35,
  maxSpeciesPerPlanet: 12,
  /** How long miracle weather lasts, in game minutes. */
  miracleWeatherMinutes: 12 * 60,
  /** Bloom: fraction of habitat capacity added to each plant population. */
  bloomFill: 0.2,
  /** Abundance: fraction of habitat capacity added to each animal population. */
  abundanceFill: 0.1,
  /** Heal: every living population is raised to at least this fraction of its habitat capacity. */
  healFill: 0.15,
  /** Warm / Cool the world: kelvin per miracle, and the furthest the world can be pushed. */
  tempStepK: 5,
  maxTempShiftK: 40,
  /** Growth multiplier for land plants during a drought. */
  droughtGrowthFactor: 0.3,
  /** Drought lasts longer than ordinary miracle weather. */
  droughtMinutes: 48 * 60,
  /** Fraction of each affected population lost to a destructive miracle. */
  losses: {
    wildfire: { landPlants: 0.3, landAnimals: 0.1 },
    flood: { land: 0.1, oceanPlants: -0.1 },
    blizzard: { landPlants: 0.1, landAnimals: 0.05 },
    earthquake: { landAnimals: 0.05 },
    plague: { animals: 0.4 },
    meteor: { all: 0.5 },
  },
} as const;
