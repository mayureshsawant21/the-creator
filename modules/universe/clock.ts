import { SIMULATION_CONFIG, type SpeedMultiplier } from "@/lib/config/simulation";
import type { SimulationClock } from "./types";

export interface ClockSyncResult {
  clock: SimulationClock;
  /** Real milliseconds processed at the active rate. */
  activeRealMs: number;
  /** Real milliseconds processed at the offline rate. */
  offlineRealMs: number;
  /** Real milliseconds that were beyond the catch-up cap and skipped. */
  skippedRealMs: number;
  gainedSimMinutes: number;
}

type ClockConfig = Pick<
  typeof SIMULATION_CONFIG,
  | "activeGameMinutesPerRealMinute"
  | "offlineGameMinutesPerRealMinute"
  | "heartbeatGraceSeconds"
  | "maxOfflineCatchUpRealHours"
  | "pauseFreezesOfflineTime"
>;

export function createClock(now: Date): SimulationClock {
  return { simMinutes: 0, running: true, speed: 1, lastSyncedAt: now.toISOString() };
}

/**
 * Bring the clock up to `now` deterministically from timestamps alone
 * (GDD §5.8, §12.2). No browser tab needs to stay open:
 *  - up to `heartbeatGraceSeconds` of the gap counts as active play (player present),
 *  - the remainder counts as offline time at the reduced rate,
 *  - offline catch-up is capped so a single request stays bounded.
 * Calling this twice with the same `now` gains nothing the second time (idempotent).
 */
export function syncClock(
  clock: SimulationClock,
  now: Date,
  config: ClockConfig = SIMULATION_CONFIG,
): ClockSyncResult {
  const last = Date.parse(clock.lastSyncedAt);
  const elapsed = Number.isFinite(last) ? Math.max(0, now.getTime() - last) : 0;
  const synced: SimulationClock = { ...clock, lastSyncedAt: now.toISOString() };

  if (!clock.running && config.pauseFreezesOfflineTime) {
    return { clock: synced, activeRealMs: 0, offlineRealMs: 0, skippedRealMs: 0, gainedSimMinutes: 0 };
  }

  const graceMs = config.heartbeatGraceSeconds * 1000;
  const activeRealMs = clock.running ? Math.min(elapsed, graceMs) : 0;
  const rawOffline = elapsed - activeRealMs;
  const capMs = config.maxOfflineCatchUpRealHours * 3600 * 1000;
  const offlineRealMs = Math.min(rawOffline, capMs);
  const skippedRealMs = rawOffline - offlineRealMs;

  const gainedSimMinutes =
    (activeRealMs / 60000) * config.activeGameMinutesPerRealMinute * clock.speed +
    (offlineRealMs / 60000) * config.offlineGameMinutesPerRealMinute;

  synced.simMinutes = clock.simMinutes + gainedSimMinutes;
  return { clock: synced, activeRealMs, offlineRealMs, skippedRealMs, gainedSimMinutes };
}

/**
 * Client-side display estimate between server syncs. This never becomes state:
 * the server recomputes from timestamps on the next sync.
 */
export function estimateSimMinutes(clock: SimulationClock, nowMs: number): number {
  if (!clock.running) return clock.simMinutes;
  const last = Date.parse(clock.lastSyncedAt);
  const elapsed = Math.max(0, nowMs - last);
  const graceMs = SIMULATION_CONFIG.heartbeatGraceSeconds * 1000;
  const active = Math.min(elapsed, graceMs);
  return (
    clock.simMinutes +
    (active / 60000) * SIMULATION_CONFIG.activeGameMinutesPerRealMinute * clock.speed +
    (Math.max(0, elapsed - graceMs) / 60000) * SIMULATION_CONFIG.offlineGameMinutesPerRealMinute
  );
}

export function isValidSpeed(value: unknown): value is SpeedMultiplier {
  return (SIMULATION_CONFIG.speedMultipliers as readonly unknown[]).includes(value);
}

const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 24 * MINUTES_PER_HOUR;
const DAYS_PER_YEAR = 365;

/** "Year 2 · Day 14 · 07:32" style label for game time. */
export function formatSimTime(simMinutes: number): string {
  const total = Math.max(0, Math.floor(simMinutes));
  const years = Math.floor(total / (MINUTES_PER_DAY * DAYS_PER_YEAR));
  const days = Math.floor(total / MINUTES_PER_DAY) % DAYS_PER_YEAR;
  const hours = Math.floor(total / MINUTES_PER_HOUR) % 24;
  const minutes = total % MINUTES_PER_HOUR;
  const hh = String(hours).padStart(2, "0");
  const mm = String(minutes).padStart(2, "0");
  return `Year ${years} · Day ${days} · ${hh}:${mm}`;
}

/** Human duration for game minutes, e.g. "3 days, 4 hours". */
export function formatSimDuration(simMinutes: number): string {
  const total = Math.max(0, Math.round(simMinutes));
  const days = Math.floor(total / MINUTES_PER_DAY);
  const hours = Math.floor((total % MINUTES_PER_DAY) / MINUTES_PER_HOUR);
  const minutes = total % MINUTES_PER_HOUR;
  const parts: string[] = [];
  if (days) parts.push(`${days} day${days === 1 ? "" : "s"}`);
  if (hours) parts.push(`${hours} hour${hours === 1 ? "" : "s"}`);
  if (!days && minutes) parts.push(`${minutes} minute${minutes === 1 ? "" : "s"}`);
  return parts.length ? parts.join(", ") : "less than a minute";
}
