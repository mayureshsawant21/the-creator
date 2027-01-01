"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { CommandReview } from "@/components/creator/CommandReview";
import { describePlace, formatLatLon, LandingPicker } from "@/components/life/LandingPicker";
import { IntroduceSpecies } from "@/components/life/LifePanel";
import { SpeciesRow } from "@/components/life/LifeSummary";
import { surfaceMapFor, useLiveLife } from "@/components/life/useLiveLife";
import { api, type PreviewResponse } from "@/lib/client/api";
import { useGame, type SurfaceTarget } from "@/lib/client/store";
import { MIRACLES, type MiracleKind } from "@/modules/creator/commands";
import { sampleElevation } from "@/modules/cosmos/planetSurface";
import type { SpeciesArchetype } from "@/modules/life/archetypes";
import { MIRACLE_INFO, type MiracleGroup } from "@/modules/life/rules";
import { weatherAt, worldTempK } from "@/modules/life/simulate";
import { estimateSimMinutes, formatSimTime } from "@/modules/universe/clock";
import type { Planet, StarSystem } from "@/modules/universe/types";
import type { MiracleFx } from "./SurfaceScene";
import { localHour } from "./SurfaceScene";

const SurfaceScene = dynamic(() => import("./SurfaceScene"), {
  ssr: false,
  loading: () => <p className="holo-text flex h-full items-center justify-center text-xs text-dim">Descending…</p>,
});

const GROUPS: { id: MiracleGroup; label: string; tone: string }[] = [
  { id: "blessing", label: "Blessings", tone: "text-emerald-200" },
  { id: "wrath", label: "Wrath", tone: "text-rose-200" },
  { id: "wonder", label: "Wonders", tone: "text-violet-200" },
];

const GREENHOUSE_K: Record<Planet["parameters"]["climateProfile"], number> = { temperate: 33, oceanic: 30, tropical: 38, arid: 22, frozen: 12, volcanic: 70 };

/** Ground-level view of a planet, where the Creator can roam, watch life and perform miracles. */
export function SurfaceView() {
  const { universe, surface } = useGame();
  if (!surface) return null;
  let found: { system: StarSystem; planet: Planet } | null = null;
  for (const s of universe.starSystems) {
    const p = s.planets.find((x) => x.id === surface.planetId);
    if (p) found = { system: s, planet: p };
  }
  if (!found) return null;
  // A new landing (travel) starts a fresh scene at the new place.
  return <SurfaceExperience key={`${surface.planetId}:${surface.lat}:${surface.lon}`} target={surface} system={found.system} planet={found.planet} />;
}

function HoldButton({ keyName, inputRef, label, children, className = "" }: { keyName: string; inputRef: React.MutableRefObject<Set<string>>; label: string; children: ReactNode; className?: string }) {
  const press = () => inputRef.current.add(keyName);
  const release = () => inputRef.current.delete(keyName);
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`btn btn-hud h-10 w-10 select-none touch-none p-0 text-base ${className}`}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        press();
      }}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
      onContextMenu={(e) => e.preventDefault()}
    >
      {children}
    </button>
  );
}

function SurfaceExperience({ target, system, planet }: { target: SurfaceTarget; system: StarSystem; planet: Planet }) {
  const { universe, setSurface, mutate, reducedMotion } = useGame();
  const { life, simNow } = useLiveLife(planet);
  const [fx, setFx] = useState<MiracleFx>(null);
  const [review, setReview] = useState<{ kind: MiracleKind; data: PreviewResponse } | null>(null);
  const [introducing, setIntroducing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [lifeOpen, setLifeOpen] = useState(true);
  const [group, setGroup] = useState<MiracleGroup>("blessing");
  const [flying, setFlying] = useState(false);
  const [travelling, setTravelling] = useState(false);
  const [pos, setPos] = useState({ lat: target.lat, lon: target.lon });
  const inputRef = useRef(new Set<string>());
  const clockRef = useRef(universe.clock);
  useEffect(() => {
    clockRef.current = universe.clock;
  }, [universe.clock]);
  const simMinutesRef = useRef(() => estimateSimMinutes(clockRef.current, Date.now()));
  const onMove = useCallback((lat: number, lon: number) => setPos({ lat, lon }), []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName)) return;
      if (e.key.toLowerCase() === "f") setFlying((f) => !f);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const map = surfaceMapFor(planet);
  const { lat, lon } = pos;
  const place = describePlace(sampleElevation(map, lat, lon));
  const livePlanet = { ...planet, life };
  const weather = weatherAt(livePlanet, simNow, lat, lon);
  const hour = localHour(planet, lon, simNow);
  const isDay = hour >= 6 && hour < 18;
  const tempC = Math.round(worldTempK(livePlanet) + GREENHOUSE_K[planet.parameters.climateProfile] - 273 + (isDay ? 4 : -4) - (Math.abs(lat) / 90) * 25 - (weather.snowing ? 6 : 0));
  const fills: Partial<Record<SpeciesArchetype, number>> = {};
  for (const s of life?.species ?? []) if (s.status !== "extinct") fills[s.archetype] = s.fill;
  const species = life?.species ?? [];

  async function choose(kind: MiracleKind) {
    setBusy(true);
    setIntroducing(false);
    try {
      const data = await api.preview(universe.id, { type: "PERFORM_MIRACLE", planetId: planet.id, miracle: kind, location: { lat: Math.max(-90, Math.min(90, lat)), lon: ((lon % 360) + 360) % 360 } });
      setReview({ kind, data });
    } catch (e) {
      setToast(e instanceof Error ? e.message : "Preview failed.");
    } finally {
      setBusy(false);
    }
  }

  async function perform() {
    if (!review?.data.command) return;
    setBusy(true);
    const res = await mutate(() => api.execute(universe.id, review.data.command));
    setBusy(false);
    if (!res) return;
    setFx({ kind: review.kind, at: performance.now() });
    setToast(res.message);
    setReview(null);
  }

  const weatherLabel = weather.snowing
    ? weather.byMiracle === "blizzard" ? "Blizzard" : "Snow"
    : weather.flood ? "Flooding rain" : weather.raining ? "Rain" : weather.drought ? "Drought" : weather.cloud > 0.7 ? "Overcast" : weather.cloud > 0.35 ? "Partly cloudy" : "Clear";
  const signs = [weather.aurora && "aurora", weather.rainbow && "rainbow"].filter(Boolean).join(" · ");

  return (
    <div className="absolute inset-0 z-30 bg-void">
      <SurfaceScene
        planet={planet}
        system={system}
        map={map}
        lat={target.lat}
        lon={target.lon}
        fills={fills}
        weather={weather}
        simMinutesRef={simMinutesRef}
        fx={fx}
        reducedMotion={reducedMotion}
        inputRef={inputRef}
        flying={flying}
        onMove={onMove}
      />

      <div className="pointer-events-none absolute inset-0 flex flex-col gap-2 p-2 sm:p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="panel pointer-events-auto rounded-xl px-3 py-2 text-xs">
            <p className="holo-text text-[10px] text-aura">
              {planet.name} · {system.name}
            </p>
            <p className="mt-0.5 text-sm text-white">{place}</p>
            <p className="text-dim">{formatLatLon(lat, lon)}</p>
            <p className="mt-1 text-ink">
              {isDay ? "☀ Day" : "☾ Night"} · local time {String(Math.floor(hour)).padStart(2, "0")}:{String(Math.floor((hour % 1) * 60)).padStart(2, "0")}
            </p>
            <p className="text-ink">
              {weatherLabel}
              {weather.byMiracle ? " (miracle)" : ""} · ≈ {tempC} °C
            </p>
            {signs && <p className="text-violet-200">✧ {signs}</p>}
            <p className="text-dim">{formatSimTime(simNow)}</p>
          </div>
          <div className="pointer-events-auto flex flex-wrap justify-end gap-1.5">
            <button className="btn btn-hud" onClick={() => setTravelling(true)} title="Pick any place on this planet">
              ⌖ Travel
            </button>
            <button className="btn btn-hud" onClick={() => setSurface(null)} title="Return to orbit (Esc)">
              ⤒ Return to orbit
            </button>
          </div>
        </div>

        <div className="flex min-h-0 flex-1 items-start justify-end">
          <aside className="panel pointer-events-auto h-fit max-h-full w-full overflow-hidden rounded-xl sm:w-[280px]" aria-label="Life here">
            <button className="flex w-full items-center justify-between px-3 py-2 text-left" onClick={() => setLifeOpen((o) => !o)} aria-expanded={lifeOpen}>
              <span className="holo-text text-[10px] text-glow">Life on {planet.name}</span>
              <span className="text-[10px] text-dim">{lifeOpen ? "hide ▴" : "show ▾"}</span>
            </button>
            {lifeOpen && (
              <div className="scroll-thin max-h-[36vh] overflow-y-auto border-t border-line px-3 py-2 text-xs max-sm:max-h-[22vh]">
                {species.length === 0 ? <p className="text-dim">Nothing lives here yet. Introduce life, or strike lightning to spark it.</p> : (
                  <ul className="space-y-2">
                    {species.map((s) => (
                      <SpeciesRow key={s.id} planet={livePlanet} species={s} />
                    ))}
                  </ul>
                )}
                {life?.tempShiftK ? <p className="mt-2 text-[11px] text-dim">World {life.tempShiftK > 0 ? "warmed" : "cooled"} by {Math.abs(life.tempShiftK)} °C by your hand.</p> : null}
              </div>
            )}
          </aside>
        </div>

        <div className="flex items-end justify-between gap-2">
          {/* Movement pad: hold to walk or fly. */}
          <div className="pointer-events-auto grid grid-cols-3 gap-1" aria-label="Move">
            <span />
            <HoldButton keyName="w" inputRef={inputRef} label="Forward">▲</HoldButton>
            <span />
            <HoldButton keyName="a" inputRef={inputRef} label="Left">◀</HoldButton>
            <button
              type="button"
              className={`btn btn-hud h-10 w-10 p-0 text-[10px] ${flying ? "btn-primary" : ""}`}
              onClick={() => setFlying((f) => !f)}
              aria-pressed={flying}
              title="Switch between walking and flying (F)"
            >
              {flying ? "Fly" : "Walk"}
            </button>
            <HoldButton keyName="d" inputRef={inputRef} label="Right">▶</HoldButton>
            {flying ? <HoldButton keyName="q" inputRef={inputRef} label="Fly lower">⤓</HoldButton> : <span />}
            <HoldButton keyName="s" inputRef={inputRef} label="Back">▼</HoldButton>
            {flying ? <HoldButton keyName="e" inputRef={inputRef} label="Fly higher">⤒</HoldButton> : <span />}
          </div>

          <div className="mx-auto w-full max-w-3xl min-w-0 space-y-2">
            {review && (
              <div className="pointer-events-auto">
                <CommandReview
                  title={`Miracle · ${MIRACLE_INFO[review.kind].label}`}
                  preview={review.data.preview}
                  errors={review.data.errors}
                  warnings={review.data.warnings}
                  busy={busy}
                  confirmLabel="Perform miracle"
                  onConfirm={perform}
                  onCancel={() => setReview(null)}
                />
              </div>
            )}
            {introducing && (
              <div className="panel pointer-events-auto scroll-thin max-h-[45vh] overflow-y-auto rounded-xl p-3">
                <div className="mb-2 flex items-center justify-between">
                  <p className="holo-text text-[10px] text-aura">Introduce life on {planet.name}</p>
                  <button className="btn px-2 py-0.5 text-xs" onClick={() => setIntroducing(false)} aria-label="Close">
                    ✕
                  </button>
                </div>
                <IntroduceSpecies
                  planet={planet}
                  onDone={(m) => {
                    setFx({ kind: "life", at: performance.now() });
                    setToast(m);
                    setIntroducing(false);
                  }}
                />
              </div>
            )}
            {toast && (
              <p role="status" className="panel pointer-events-auto rounded-lg px-3 py-2 text-center text-xs text-emerald-200">
                ✓ {toast}
              </p>
            )}
            <div className="panel pointer-events-auto rounded-xl p-2">
              <div className="mb-1.5 flex flex-wrap items-center justify-center gap-1" role="tablist" aria-label="Kinds of miracle">
                {GROUPS.map((g) => (
                  <button
                    key={g.id}
                    role="tab"
                    aria-selected={group === g.id}
                    className={`rounded-md px-2.5 py-1 text-[11px] uppercase tracking-wider ${group === g.id ? `bg-white/10 ${g.tone}` : "text-dim hover:text-ink"}`}
                    onClick={() => setGroup(g.id)}
                  >
                    {g.label}
                  </button>
                ))}
                <button
                  className="btn btn-primary ml-1 px-2.5 py-1 text-xs"
                  onClick={() => {
                    setReview(null);
                    setIntroducing((o) => !o);
                  }}
                >
                  ❦ Introduce life
                </button>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-1.5" role="toolbar" aria-label="Miracles">
                {MIRACLES.filter((m) => MIRACLE_INFO[m].group === group).map((m) => (
                  <button key={m} className="btn px-2.5 py-1.5 text-xs" onClick={() => choose(m)} disabled={busy} title={MIRACLE_INFO[m].effect}>
                    <span aria-hidden className="mr-1">
                      {MIRACLE_INFO[m].icon}
                    </span>
                    {MIRACLE_INFO[m].label}
                  </button>
                ))}
              </div>
            </div>
            <p className="text-center text-[10px] text-dim max-sm:hidden">
              Drag to look · scroll to zoom · W A S D or the pad to move (Shift runs) · F to fly, E / Q up and down · Travel to jump anywhere
            </p>
          </div>
          <div className="hidden w-[132px] shrink-0 sm:block" />
        </div>
      </div>

      {travelling && <LandingPicker planet={planet} systemId={system.id} onClose={() => setTravelling(false)} />}
    </div>
  );
}
