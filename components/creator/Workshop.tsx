"use client";

import { useState } from "react";
import { GENERATION_LIMITS } from "@/lib/config/simulation";
import { api, type PreviewResponse } from "@/lib/client/api";
import { findSelected, useGame } from "@/lib/client/store";
import { generateName, SPECTRAL_PROFILES } from "@/modules/cosmos/generation";
import { CLIMATE_PROFILES, SPECTRAL_CLASSES, type ClimateProfile, type SpectralClass } from "@/modules/universe/types";
import { CommandReview } from "./CommandReview";

const newSeed = () => Math.floor(Math.random() * 4294967295);

const CLASS_NOTES: Record<SpectralClass, string> = {
  O: "blue giant, extremely hot",
  B: "blue-white, very hot",
  A: "white",
  F: "yellow-white",
  G: "yellow, Sun-like",
  K: "orange, long-lived",
  M: "red dwarf, cool and common",
};

const CLIMATE_NOTES: Record<ClimateProfile, string> = {
  temperate: "mild seasons, polar ice",
  tropical: "warm and humid",
  arid: "dry deserts",
  oceanic: "water-dominated",
  frozen: "ice-covered, far from its star",
  volcanic: "molten, close to its star",
};

/** The Creator's Workshop: manual, structured creation (GDD §7, MVP 1). */
export function Workshop() {
  const { universe, selection, mutate, select } = useGame();
  const [tab, setTab] = useState<"system" | "planet">(universe.starSystems.length ? "planet" : "system");
  const [seed, setSeed] = useState(newSeed);
  const [name, setName] = useState(() => generateName(seed));
  const [spectralClass, setSpectralClass] = useState<SpectralClass>("G");
  const selectedSystem = findSelected(universe, selection).system;
  const [systemId, setSystemId] = useState(selectedSystem?.id ?? universe.starSystems[0]?.id ?? "");
  const [radius, setRadius] = useState(1);
  const [moons, setMoons] = useState(1);
  const [ocean, setOcean] = useState(70);
  const [continents, setContinents] = useState(3);
  const [climate, setClimate] = useState<ClimateProfile>("temperate");
  const [review, setReview] = useState<PreviewResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const reroll = () => {
    const s = newSeed();
    setSeed(s);
    setName(generateName(s));
    setReview(null);
  };

  const command = () =>
    tab === "system"
      ? { type: "CREATE_STAR_SYSTEM", name, seed, parameters: { spectralClass } }
      : {
          type: "CREATE_PLANET",
          systemId,
          name,
          seed,
          parameters: { radiusEarth: radius, moonCount: moons, oceanCoverage: ocean / 100, continentCount: continents, climateProfile: climate },
        };

  async function preview() {
    setBusy(true);
    setSuccess(null);
    setLocalError(null);
    try {
      setReview(await api.preview(universe.id, command()));
    } catch (e) {
      setLocalError(e instanceof Error ? e.message : "Preview failed.");
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    if (!review?.command) return;
    setBusy(true);
    const res = await mutate(() => api.execute(universe.id, review.command));
    setBusy(false);
    if (!res) return;
    setSuccess(res.message);
    setReview(null);
    if (tab === "system") {
      select({ kind: "system", id: res.createdId });
      setSystemId(res.createdId);
      setTab("planet");
    } else {
      select({ kind: "planet", systemId, id: res.createdId });
    }
    reroll();
  }

  const change = <T,>(setter: (v: T) => void) => (v: T) => {
    setter(v);
    setReview(null);
  };

  return (
    <div className="space-y-3">
      <div className="flex gap-1 rounded-lg border border-line p-1" role="tablist" aria-label="What to create">
        {(["system", "planet"] as const).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            className={`flex-1 rounded-md px-2 py-1 text-xs ${tab === t ? "bg-glow/20 text-white" : "text-dim hover:text-ink"}`}
            onClick={() => {
              setTab(t);
              setReview(null);
            }}
          >
            {t === "system" ? "Star system" : "Planet"}
          </button>
        ))}
      </div>

      {tab === "planet" && universe.starSystems.length === 0 ? (
        <p className="text-sm text-dim">A planet needs a star to orbit. Create a star system first.</p>
      ) : (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void preview();
          }}
        >
          <label className="block text-xs text-dim">
            Name
            <input className="field mt-1" value={name} maxLength={40} onChange={(e) => change(setName)(e.target.value)} />
          </label>

          {tab === "system" ? (
            <label className="block text-xs text-dim">
              Star class
              <select className="field mt-1" value={spectralClass} onChange={(e) => change(setSpectralClass)(e.target.value as SpectralClass)}>
                {SPECTRAL_CLASSES.map((c) => (
                  <option key={c} value={c}>
                    {c} · {CLASS_NOTES[c]} ({SPECTRAL_PROFILES[c].temperatureK[0].toLocaleString("en-IN")}–{SPECTRAL_PROFILES[c].temperatureK[1].toLocaleString("en-IN")} K)
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <>
              <label className="block text-xs text-dim">
                Star system
                <select className="field mt-1" value={systemId} onChange={(e) => change(setSystemId)(e.target.value)}>
                  {universe.starSystems.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} (class {s.star.spectralClass}, {s.planets.length}/{GENERATION_LIMITS.maxPlanetsPerSystem} planets)
                    </option>
                  ))}
                </select>
              </label>
              <Slider label="Radius" value={radius} min={GENERATION_LIMITS.planetRadiusEarth.min} max={GENERATION_LIMITS.planetRadiusEarth.max} step={0.1} display={`${radius.toFixed(1)} × Earth`} onChange={change(setRadius)} />
              <Slider label="Moons" value={moons} min={0} max={GENERATION_LIMITS.maxMoonsPerPlanet} step={1} display={String(moons)} onChange={change(setMoons)} />
              <Slider label="Ocean coverage" value={ocean} min={0} max={100} step={1} display={`${ocean}%`} onChange={change(setOcean)} />
              <Slider label="Continents" value={continents} min={0} max={GENERATION_LIMITS.maxContinents} step={1} display={String(continents)} onChange={change(setContinents)} />
              <label className="block text-xs text-dim">
                Climate
                <select className="field mt-1" value={climate} onChange={(e) => change(setClimate)(e.target.value as ClimateProfile)}>
                  {CLIMATE_PROFILES.map((c) => (
                    <option key={c} value={c}>
                      {c} · {CLIMATE_NOTES[c]}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}

          <div className="flex items-end gap-2">
            <label className="block flex-1 text-xs text-dim">
              Seed
              <input
                className="field mt-1 font-mono"
                inputMode="numeric"
                value={seed}
                onChange={(e) => {
                  const n = Number(e.target.value.replace(/\D/g, ""));
                  if (Number.isFinite(n)) change(setSeed)(Math.min(n, 4294967295));
                }}
              />
            </label>
            <button type="button" className="btn" onClick={reroll} title="New random seed and name">
              ⟳ Reroll
            </button>
          </div>

          {!review && (
            <button type="submit" className="btn btn-primary w-full" disabled={busy}>
              {busy ? "Checking…" : "Preview creation"}
            </button>
          )}
        </form>
      )}

      {review && (
        <CommandReview
          title="Preview · nothing has been created yet"
          preview={review.preview}
          errors={review.errors}
          warnings={review.warnings}
          busy={busy}
          confirmLabel="Confirm & create"
          onConfirm={confirm}
          onCancel={() => setReview(null)}
        />
      )}
      {localError && (
        <p role="alert" className="text-xs text-red-300">
          {localError}
        </p>
      )}
      {success && (
        <p role="status" className="rounded-md border border-emerald-400/30 bg-emerald-950/30 px-3 py-2 text-xs text-emerald-200">
          ✓ {success}
        </p>
      )}
    </div>
  );
}

function Slider({ label, value, min, max, step, display, onChange }: { label: string; value: number; min: number; max: number; step: number; display: string; onChange: (v: number) => void }) {
  return (
    <label className="block text-xs text-dim">
      <span className="flex justify-between">
        <span>{label}</span>
        <span className="text-ink">{display}</span>
      </span>
      <input type="range" className="mt-1 w-full" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}
