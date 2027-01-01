"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/client/api";
import { findSelected, useGame } from "@/lib/client/store";
import { ZOOM_EVENT } from "@/components/universe/CosmicScene";
import { SceneViewport } from "@/components/universe/SceneViewport";
import { SurfaceView } from "@/components/surface/SurfaceView";
import { AssistantPanel } from "./AssistantPanel";
import { EventsPanel } from "./EventsPanel";
import { Inspector } from "./Inspector";
import { NavRail } from "./NavRail";
import { SidePanel } from "./Panels";
import { TopBar } from "./TopBar";

const HEARTBEAT_MS = 30_000;

function Breadcrumbs() {
  const { universe, selection, select, overview } = useGame();
  const { system, planet } = findSelected(universe, selection);
  return (
    <nav className="pointer-events-auto flex items-center gap-1 text-xs text-dim" aria-label="Location">
      <button className="hover:text-ink" onClick={overview}>
        {universe.name}
      </button>
      {system && (
        <>
          <span aria-hidden>›</span>
          <button className={planet ? "hover:text-ink" : "text-ink"} onClick={() => select({ kind: "system", id: system.id })}>
            {system.name}
          </button>
        </>
      )}
      {planet && (
        <>
          <span aria-hidden>›</span>
          <span className="text-ink">{planet.name}</span>
        </>
      )}
    </nav>
  );
}

function ViewControls() {
  const { overview } = useGame();
  const zoom = (f: number) => window.dispatchEvent(new CustomEvent(ZOOM_EVENT, { detail: f }));
  return (
    <div className="panel pointer-events-auto flex flex-col gap-1 rounded-xl p-1" role="group" aria-label="Camera controls">
      <button className="btn px-2 py-1" onClick={() => zoom(0.7)} aria-label="Zoom in" title="Zoom in">
        +
      </button>
      <button className="btn px-2 py-1" onClick={() => zoom(1.4)} aria-label="Zoom out" title="Zoom out">
        −
      </button>
      <button className="btn px-2 py-1 text-xs" onClick={overview} aria-label="Return to overview" title="Return to overview (Esc)">
        ⌂
      </button>
    </div>
  );
}

export function Dashboard() {
  const { universe, setUniverse, overview, lastError, clearError, reducedMotion, panel, setPanel, selection, inspectorOpen, surface, setSurface } = useGame();
  const [eventsOpen, setEventsOpen] = useState(false);
  const [seenEvents, setSeenEvents] = useState(universe.events.length);
  const idRef = useRef(universe.id);

  // Heartbeat: tells the server the player is present so time advances at the active rate.
  useEffect(() => {
    const id = idRef.current;
    const beat = () => {
      api.clock(id, { action: "heartbeat" }).then((r) => setUniverse(r.universe)).catch(() => undefined);
    };
    const timer = setInterval(beat, HEARTBEAT_MS);
    const onVisible = () => document.visibilityState === "visible" && beat();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [setUniverse]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const target = e.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;
      if (surface) setSurface(null);
      else overview();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [overview, surface, setSurface]);

  const unread = eventsOpen ? 0 : Math.max(0, universe.events.length - seenEvents);
  const empty = universe.starSystems.length === 0;

  return (
    <main className={`relative h-dvh w-full overflow-hidden bg-void ${reducedMotion ? "reduced-motion" : ""}`}>
      {/* The cosmic view stays mounted (hidden) while on the surface, so returning is instant. */}
      <div className={`absolute inset-0 ${surface ? "invisible" : ""}`} aria-hidden={surface ? true : undefined}>
        <SceneViewport />
      </div>
      {surface && <SurfaceView />}

      <div className={`pointer-events-none absolute inset-0 flex flex-col gap-2 p-2 sm:p-3 ${surface ? "hidden" : ""}`}>
        <TopBar
          eventsOpen={eventsOpen}
          unread={unread}
          onToggleEvents={() => {
            setEventsOpen((o) => !o);
            setSeenEvents(universe.events.length);
          }}
        />
        <div className="pl-1">
          <Breadcrumbs />
        </div>

        <div className="flex min-h-0 flex-1 gap-2">
          <div className="flex min-h-0 gap-2">
            <NavRail />
            {panel !== "observatory" && (
              <div className="flex min-h-0 max-sm:fixed max-sm:inset-0 max-sm:z-40 max-sm:bg-void/95 max-sm:p-2">
                <SidePanel />
              </div>
            )}
          </div>

          <div className="flex min-w-0 flex-1 items-center justify-center">
            {empty && panel !== "worlds" && (
              <div className="panel pointer-events-auto max-w-sm rounded-xl p-5 text-center">
                <p className="holo-text text-[10px] text-aura">Chapter IV · Worlds of Possibility</p>
                <p className="mt-2 text-sm text-ink">Space, time and the laws exist, but nothing yet shines.</p>
                <p className="mt-1 text-xs text-dim">Create your first star system in the Workshop, or describe one to the Creator Assistant below.</p>
                <button className="btn btn-primary mt-4" onClick={() => setPanel("worlds")}>
                  Open the Workshop
                </button>
              </div>
            )}
          </div>

          <div
            className={`flex min-h-0 flex-col items-end gap-2 ${eventsOpen || (selection && inspectorOpen) ? "max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:z-40 max-sm:max-h-[75dvh] max-sm:p-2" : ""} ${eventsOpen ? "max-sm:top-0 max-sm:max-h-none max-sm:bg-void/95" : ""}`}
          >
            {eventsOpen ? (
              <EventsPanel
                onClose={() => {
                  setEventsOpen(false);
                  setSeenEvents(universe.events.length);
                }}
              />
            ) : (
              selection && inspectorOpen && <Inspector />
            )}
          </div>
        </div>

        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1 sm:mx-auto sm:max-w-3xl">
            <AssistantPanel />
          </div>
          <ViewControls />
        </div>
      </div>

      {lastError && (
        <div role="alert" className="panel pointer-events-auto absolute left-1/2 top-20 z-40 flex max-w-lg -translate-x-1/2 items-start gap-3 rounded-lg border-red-400/40 px-4 py-2 text-sm text-red-200">
          <span>{lastError}</span>
          <button className="text-xs text-dim hover:text-ink" onClick={clearError} aria-label="Dismiss error">
            ✕
          </button>
        </div>
      )}
    </main>
  );
}
