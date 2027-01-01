"use client";

import { useGame } from "@/lib/client/store";
import { formatSimTime } from "@/modules/universe/clock";
import type { EventCategory, UniverseEvent } from "@/modules/universe/types";

const CATEGORY_STYLE: Record<EventCategory, string> = {
  genesis: "text-ember",
  creation: "text-glow",
  simulation: "text-dim",
  assistant: "text-aura",
  report: "text-emerald-300",
  life: "text-lime-300",
  miracle: "text-amber-200",
};

const SOURCE_LABEL = { system: "Universe", "creator-manual": "You", "creator-assistant": "Assistant" };

function sourceLabel(e: UniverseEvent): string {
  if (e.source === "creator-assistant" && e.refs?.proposalId && e.type !== "PROPOSAL_CREATED") return "Assistant proposal, approved by you";
  return SOURCE_LABEL[e.source];
}

/** Creator's Report and append-only event log. */
export function EventsPanel({ onClose }: { onClose: () => void }) {
  const { universe } = useGame();
  const events = [...universe.events].reverse();
  const latestReport = events.find((e) => e.type === "CREATORS_REPORT");
  return (
    <aside className="panel pointer-events-auto flex max-h-full w-full flex-col rounded-xl max-sm:h-full max-sm:bg-abyss sm:w-[340px]" aria-label="Creator's Report and event log">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <h2 className="holo-text text-xs text-white">Creator&apos;s Report</h2>
        <button className="btn px-2 py-0.5 text-xs" onClick={onClose} aria-label="Close report">
          ✕
        </button>
      </div>
      <div className="scroll-thin flex-1 overflow-y-auto px-4 py-3 text-xs">
        {latestReport ? (
          <p className="mb-3 rounded-md border border-emerald-300/30 bg-emerald-950/20 p-2 text-emerald-100">{latestReport.message}</p>
        ) : (
          <p className="mb-3 text-dim">Reports appear here after you return from time away.</p>
        )}
        <h3 className="mb-2 text-[10px] uppercase tracking-wider text-dim">History ({universe.events.length} events)</h3>
        <ol className="space-y-2">
          {events.map((e) => (
            <li key={e.id} className="border-l border-line pl-2">
              <p className={CATEGORY_STYLE[e.category]}>{e.message}</p>
              <p className="text-[10px] text-dim">
                {formatSimTime(e.simMinutes)} · {sourceLabel(e)} · {new Date(e.realTime).toLocaleString("en-IN")}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </aside>
  );
}
