"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { CommandReview } from "@/components/creator/CommandReview";
import { describePlace, formatLatLon } from "@/components/life/LandingPicker";
import { IntroduceSpecies } from "@/components/life/LifePanel";
import { SpeciesRow } from "@/components/life/LifeSummary";
import { surfaceMapFor, useLiveLife } from "@/components/life/useLiveLife";
import { api, type PreviewResponse } from "@/lib/client/api";
import { useGame } from "@/lib/client/store";
import { MIRACLES, type MiracleKind } from "@/modules/creator/commands";
import { sampleElevation } from "@/modules/cosmos/planetSurface";
import type { SpeciesArchetype } from "@/modules/life/archetypes";
import { MIRACLE_INFO } from "@/modules/life/rules";
import { weatherAt } from "@/modules/life/simulate";
import { estimateSimMinutes, formatSimTime } from "@/modules/universe/clock";
import type { MiracleFx } from "./SurfaceScene";
import { localHour } from "./SurfaceScene";

const SurfaceScene = dynamic(() => import("./SurfaceScene"), {
  ssr: false,
  loading: () => <p className="holo-text flex h-full items-center justify-center text-xs text-dim">Descending…</p>,
});

const MIRACLE_ICON: Record<MiracleKind, string> = { rain: "☂", calm: "☀", bloom: "❀", abundance: "✺", lightning: "ϟ" };

/** Ground-level view of a planet, where the Creator can watch life and perform miracles. */
export function SurfaceView() {
  const { universe, surface, setSurface, mutate, reducedMotion } = useGame();
  const found = (() => {
    for (const s of universe.starSystems) {
      const p = s.planets.find((x) => x.id === surface?.planetId);
      if (p) return { system: s, planet: p };
    }
    return null;
  })();
  const planet = found?.planet ?? null;
  const { life, simNow } = useLiveLife(planet);
  const [fx, setFx] = useState<MiracleFx>(null);
  const [review, setReview] = useState<{ kind: MiracleKind; data: PreviewResponse } | null>(null);
  const [introducing, setIntroducing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [lifeOpen, setLifeOpen] = useState(true);
  const clockRef = useRef(universe.clock);
  useEffect(() => {
    clockRef.current = universe.clock;
  }, [universe.clock]);
  const simMinutesRef = useRef(() => estimateSimMinutes(clockRef.current, Date.now()));

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  if (!found || !surface || !planet) return null;
  const { system } = found;
  const { lat, lon } = surface;
  const map = surfaceMapFor(planet);
  const place = describePlace(sampleElevation(map, lat, lon));
  const livePlanet = { ...planet, life };
  const weather = weatherAt(livePlanet, simNow, lat, lon);
  const hour = localHour(planet, lon, simNow);
  const isDay = hour >= 6 && hour < 18;
  // Equilibrium temperature plus a rough greenhouse warming for the climate type.
  const greenhouse = { temperate: 33, oceanic: 30, tropical: 38, arid: 22, frozen: 12, volcanic: 70 }[planet.parameters.climateProfile] ?? 30;
  const tempC = Math.round(planet.derived.equilibriumTempK + greenhouse - 273 + (isDay ? 4 : -4) - (Math.abs(lat) / 90) * 25);
  const fills: Partial<Record<SpeciesArchetype, number>> = {};
  for (const s of life?.species ?? []) if (s.status !== "extinct") fills[s.archetype] = s.fill;
  const species = life?.species ?? [];

  async function choose(kind: MiracleKind) {
    setBusy(true);
    setIntroducing(false);
    try {
      const data = await api.preview(universe.id, { type: "PERFORM_MIRACLE", planetId: planet!.id, miracle: kind, location: { lat, lon } });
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

  const weatherLabel = weather.snowing ? "Snow" : weather.raining ? "Rain" : weather.cloud > 0.7 ? "Overcast" : weather.cloud > 0.35 ? "Partly cloudy" : "Clear";

  return (
    <div className="absolute inset-0 z-30 bg-void">
      <SurfaceScene
        planet={planet}
        system={system}
        map={map}
        lat={lat}
        lon={lon}
        fills={fills}
        weather={weather}
        simMinutesRef={simMinutesRef}
        fx={fx}
        reducedMotion={reducedMotion}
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
            <p className="text-dim">{formatSimTime(simNow)}</p>
          </div>
          <button className="btn panel pointer-events-auto" onClick={() => setSurface(null)} title="Return to orbit (Esc)">
            ⤒ Return to orbit
          </button>
        </div>

        <div className="flex min-h-0 flex-1 justify-end">
          <aside className="panel pointer-events-auto h-fit max-h-full w-full overflow-hidden rounded-xl sm:w-[280px]" aria-label="Life here">
            <button className="flex w-full items-center justify-between px-3 py-2 text-left" onClick={() => setLifeOpen((o) => !o)} aria-expanded={lifeOpen}>
              <span className="holo-text text-[10px] text-glow">Life on {planet.name}</span>
              <span className="text-[10px] text-dim">{lifeOpen ? "hide ▴" : "show ▾"}</span>
            </button>
            {lifeOpen && (
              <div className="scroll-thin max-h-[40vh] overflow-y-auto border-t border-line px-3 py-2 text-xs max-sm:max-h-[28vh]">
                {species.length === 0 ? <p className="text-dim">Nothing lives here yet. Introduce life, or strike lightning to spark it.</p> : (
                  <ul className="space-y-2">
                    {species.map((s) => (
                      <SpeciesRow key={s.id} planet={planet} species={s} />
                    ))}
                  </ul>
                )}
              </div>
            )}
          </aside>
        </div>

        <div className="mx-auto w-full max-w-3xl space-y-2">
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
          <div className="panel pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-xl p-2" role="toolbar" aria-label="Miracles">
            <span className="holo-text mr-1 hidden text-[10px] text-ember sm:inline">Miracles</span>
            {MIRACLES.map((m) => (
              <button key={m} className="btn px-2.5 py-1.5 text-xs" onClick={() => choose(m)} disabled={busy} title={MIRACLE_INFO[m].effect}>
                <span aria-hidden className="mr-1">
                  {MIRACLE_ICON[m]}
                </span>
                {MIRACLE_INFO[m].label}
              </button>
            ))}
            <button
              className="btn btn-primary px-2.5 py-1.5 text-xs"
              onClick={() => {
                setReview(null);
                setIntroducing((o) => !o);
              }}
            >
              ❦ Introduce life
            </button>
          </div>
          <p className="text-center text-[10px] text-dim max-sm:hidden">Drag to look around · scroll to move closer · right-drag or W A S D to walk (Shift to run)</p>
        </div>
      </div>
    </div>
  );
}
