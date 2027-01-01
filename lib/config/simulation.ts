/**
 * Configurable balancing values (GDD §5.8, §12.1, §22.2.10).
 * These are defaults, not immutable rules. Change them here rather than
 * hardcoding numbers inside simulation logic.
 */
export const SIMULATION_CONFIG = {
  /** Version stamped on every save so future migrations can detect old data. */
  simulationVersion: 1,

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
