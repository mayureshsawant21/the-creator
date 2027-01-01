"use client";

import { useEffect, useState } from "react";
import { SIMULATION_CONFIG } from "@/lib/config/simulation";
import { api } from "@/lib/client/api";
import { useGame } from "@/lib/client/store";
import { estimateSimMinutes, formatSimTime } from "@/modules/universe/clock";

export function TopBar({ eventsOpen, onToggleEvents, unread }: { eventsOpen: boolean; onToggleEvents: () => void; unread: number }) {
  const { universe, saveStatus, mutate } = useGame();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const clock = universe.clock;
  const age = formatSimTime(estimateSimMinutes(clock, now));

  const saveLabel = { saved: "Saved", saving: "Saving…", error: "Save failed" }[saveStatus];
  const saveColor = { saved: "bg-emerald-400", saving: "bg-amber-300 animate-pulse", error: "bg-red-400" }[saveStatus];

  return (
    <header className="panel pointer-events-auto flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl px-3 py-2 sm:px-4">
      <h1 className="holo-text text-xs text-white sm:text-sm">The Creator</h1>
      <div className="hidden h-5 w-px bg-line sm:block" />
      <div className="min-w-0">
        <p className="text-[10px] uppercase tracking-widest text-dim">{universe.name} · age</p>
        <p className="font-mono text-xs text-ink tabular-nums" aria-live="off">
          {age}
        </p>
      </div>

      <div className="flex items-center gap-1" role="group" aria-label="Simulation controls">
        <button
          className="btn px-2 py-1"
          onClick={() => mutate(() => api.clock(universe.id, { action: clock.running ? "pause" : "resume" }))}
          aria-label={clock.running ? "Pause time" : "Resume time"}
          title={clock.running ? "Pause time" : "Resume time"}
        >
          {clock.running ? "❚❚" : "▶"}
        </button>
        {SIMULATION_CONFIG.speedMultipliers.map((s) => (
          <button
            key={s}
            className={`btn px-2 py-1 text-xs ${clock.speed === s ? "border-glow/60 bg-glow/20" : ""}`}
            onClick={() => mutate(() => api.clock(universe.id, { action: "speed", speed: s }))}
            aria-pressed={clock.speed === s}
            title={`${s}× active speed: 1 real minute = ${s} game hour${s === 1 ? "" : "s"}`}
          >
            {s}×
          </button>
        ))}
        <span className="ml-1 hidden text-[10px] text-dim md:inline">{clock.running ? `Active · 1 min = ${clock.speed}h` : "Paused"}</span>
      </div>

      <div className="ml-auto flex items-center gap-3">
        <span className="flex items-center gap-1.5 text-xs text-dim" role="status" title="Every change is saved on the server automatically">
          <span className={`h-2 w-2 rounded-full ${saveColor}`} aria-hidden />
          {saveLabel}
        </span>
        <button className={`btn relative px-2 py-1 text-xs ${eventsOpen ? "border-glow/60 bg-glow/20" : ""}`} onClick={onToggleEvents} aria-expanded={eventsOpen}>
          Creator&apos;s Report
          {unread > 0 && <span className="absolute -right-1.5 -top-1.5 rounded-full bg-aura px-1.5 text-[10px] text-void">{unread}</span>}
        </button>
      </div>
    </header>
  );
}
