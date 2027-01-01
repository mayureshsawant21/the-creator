import { describe, expect, it } from "vitest";
import { SIMULATION_CONFIG } from "@/lib/config/simulation";
import { formatSimTime, syncClock } from "@/modules/universe/clock";
import type { SimulationClock } from "@/modules/universe/types";
import { createUniverse, establishFoundation, syncUniverse } from "@/modules/universe/universe";
import { T0 } from "./helpers";

const clock = (over: Partial<SimulationClock> = {}): SimulationClock => ({
  simMinutes: 0,
  running: true,
  speed: 1,
  lastSyncedAt: T0.toISOString(),
  ...over,
});
const after = (ms: number) => new Date(T0.getTime() + ms);

describe("simulation clock", () => {
  it("advances 1 game hour per real minute in active mode", () => {
    const r = syncClock(clock(), after(60_000));
    expect(r.clock.simMinutes).toBeCloseTo(60);
    expect(r.offlineRealMs).toBe(0);
  });

  it("applies the speed multiplier to active time only", () => {
    expect(syncClock(clock({ speed: 4 }), after(60_000)).clock.simMinutes).toBeCloseTo(240);
  });

  it("processes long gaps at the reduced offline rate", () => {
    const threeHours = 3 * 3600_000;
    const r = syncClock(clock(), after(threeHours));
    const grace = SIMULATION_CONFIG.heartbeatGraceSeconds * 1000;
    expect(r.activeRealMs).toBe(grace);
    expect(r.offlineRealMs).toBe(threeHours - grace);
    const expected = (grace / 60000) * 60 + ((threeHours - grace) / 60000) * 5;
    expect(r.clock.simMinutes).toBeCloseTo(expected);
  });

  it("caps offline catch-up so one request stays bounded", () => {
    const r = syncClock(clock(), after(365 * 24 * 3600_000));
    expect(r.offlineRealMs).toBe(SIMULATION_CONFIG.maxOfflineCatchUpRealHours * 3600_000);
    expect(r.skippedRealMs).toBeGreaterThan(0);
  });

  it("does not advance a paused universe", () => {
    expect(syncClock(clock({ running: false, simMinutes: 10 }), after(3600_000)).clock.simMinutes).toBe(10);
  });

  it("is idempotent: syncing twice at the same instant gains nothing the second time", () => {
    const first = syncClock(clock(), after(120_000));
    const second = syncClock(first.clock, after(120_000));
    expect(second.gainedSimMinutes).toBe(0);
    expect(second.clock.simMinutes).toBe(first.clock.simMinutes);
  });

  it("ignores clock skew (now earlier than the last sync)", () => {
    expect(syncClock(clock({ simMinutes: 5 }), after(-60_000)).clock.simMinutes).toBe(5);
  });

  it("formats game time", () => {
    expect(formatSimTime(0)).toBe("Year 0 · Day 0 · 00:00");
    expect(formatSimTime(365 * 1440 + 1440 + 61)).toBe("Year 1 · Day 1 · 01:01");
  });
});

describe("time only flows after the Law of Time", () => {
  it("keeps the clock frozen until time is established", () => {
    const u = createUniverse("clock-universe-01", T0);
    expect(syncUniverse(u, after(3600_000)).clock.simMinutes).toBe(0);
    const withTime = establishFoundation(u, "time", T0);
    expect(syncUniverse(withTime, after(60_000)).clock.simMinutes).toBeCloseTo(60);
  });

  it("writes exactly one Creator's Report for an offline gap", () => {
    const u = establishFoundation(createUniverse("clock-universe-02", T0), "time", T0);
    const later = after(2 * 3600_000);
    const once = syncUniverse(u, later);
    const twice = syncUniverse(once, later);
    const reports = twice.events.filter((e) => e.type === "CREATORS_REPORT");
    expect(reports).toHaveLength(1);
    expect(reports[0]!.message).toMatch(/No worlds or life exist yet/);
  });
});
