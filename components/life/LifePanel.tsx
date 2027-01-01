"use client";

import { useState } from "react";
import { CommandReview } from "@/components/creator/CommandReview";
import { api, type PreviewResponse } from "@/lib/client/api";
import { findSelected, useGame } from "@/lib/client/store";
import { ARCHETYPE_IDS, ARCHETYPES, type SpeciesArchetype } from "@/modules/life/archetypes";
import { habitatSuitability, livingSpecies, suitabilityReason } from "@/modules/life/simulate";
import type { Planet } from "@/modules/universe/types";
import { LandingPicker } from "./LandingPicker";
import { SpeciesRow } from "./LifeSummary";
import { useLiveLife } from "./useLiveLife";

/** Why this archetype can't be introduced right now (a hint; the server decides). */
function blocker(planet: Planet, archetype: SpeciesArchetype): string | null {
  const reason = suitabilityReason(planet, archetype);
  if (reason) return reason;
  const living = livingSpecies(planet);
  if (living.some((s) => s.archetype === archetype)) return "Already lives here";
  const info = ARCHETYPES[archetype];
  if (info.eats.length && !living.some((s) => info.eats.includes(s.archetype))) return `Needs ${info.eats.map((a) => ARCHETYPES[a].label.toLowerCase()).join(" or ")} to eat`;
  return null;
}

/** Choose a species, preview it, and confirm. Used in the Life panel and on the surface. */
export function IntroduceSpecies({ planet, onDone }: { planet: Planet; onDone?: (message: string) => void }) {
  const { universe, mutate } = useGame();
  const [review, setReview] = useState<PreviewResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function choose(archetype: SpeciesArchetype) {
    setBusy(true);
    setMessage(null);
    try {
      setReview(await api.preview(universe.id, { type: "INTRODUCE_SPECIES", planetId: planet.id, archetype }));
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Preview failed.");
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    if (!review?.command) return;
    setBusy(true);
    const res = await mutate(() => api.execute(universe.id, review.command));
    setBusy(false);
    if (res) {
      setReview(null);
      setMessage(res.message);
      onDone?.(res.message);
    }
  }

  if (review) {
    return (
      <CommandReview
        title="Introduce life · review"
        preview={review.preview}
        errors={review.errors}
        warnings={review.warnings}
        busy={busy}
        confirmLabel="Bring to life"
        onConfirm={confirm}
        onCancel={() => setReview(null)}
      />
    );
  }

  return (
    <div className="space-y-2">
      <ul className="grid grid-cols-2 gap-1.5">
        {ARCHETYPE_IDS.map((a) => {
          const info = ARCHETYPES[a];
          const block = blocker(planet, a);
          const s = habitatSuitability(planet, a);
          return (
            <li key={a}>
              <button
                className={`h-full w-full rounded-lg border p-2 text-left text-xs transition ${block ? "border-line/60 text-dim" : "border-line text-ink hover:border-glow/60 hover:bg-glow/10"}`}
                onClick={() => choose(a)}
                disabled={busy}
                title={block ?? info.description}
              >
                <span className="block text-[12px]">{info.label}</span>
                <span className="block text-[10px] text-dim">
                  {info.habitat} · {info.trophic} · habitat {Math.round(s * 100)}%
                </span>
                {block && <span className="mt-0.5 block text-[10px] text-amber-200/80">{block}</span>}
              </button>
            </li>
          );
        })}
      </ul>
      <p className="text-[10px] text-dim">Every introduction is previewed first and logged. Animals need something to eat: start with microbes, algae, grasses or forests.</p>
      {message && <p className="text-xs text-emerald-300">✓ {message}</p>}
    </div>
  );
}

/** Life panel (MVP 2): populations on each world, and the Creator's tools to begin life. */
export function LifePanel() {
  const { universe, selection, select } = useGame();
  const planets = universe.starSystems.flatMap((s) => s.planets.map((p) => ({ planet: p, system: s })));
  const selected = findSelected(universe, selection).planet;
  const [planetId, setPlanetId] = useState(selected?.id ?? planets[0]?.planet.id ?? "");
  const entry = planets.find((p) => p.planet.id === planetId) ?? planets[0];
  const { life } = useLiveLife(entry?.planet ?? null);
  const [picking, setPicking] = useState(false);

  if (!entry) {
    return <p className="text-sm text-dim">Life needs a world. Create a planet in Worlds first.</p>;
  }
  const { planet, system } = entry;
  const species = life?.species ?? [];

  return (
    <div className="space-y-5">
      <label className="block text-xs text-dim">
        Planet
        <select
          className="field mt-1"
          value={planet.id}
          onChange={(e) => {
            setPlanetId(e.target.value);
            const next = planets.find((p) => p.planet.id === e.target.value);
            if (next) select({ kind: "planet", systemId: next.system.id, id: next.planet.id });
          }}
        >
          {planets.map(({ planet: p, system: s }) => (
            <option key={p.id} value={p.id}>
              {p.name} ({s.name}) · {livingSpecies(p).length} species
            </option>
          ))}
        </select>
      </label>

      <section>
        <h3 className="mb-2 text-xs font-medium uppercase tracking-wider text-dim">Living on {planet.name}</h3>
        {species.length === 0 ? (
          <p className="text-sm text-dim">Nothing lives here yet.</p>
        ) : (
          <ul className="space-y-2 text-xs">
            {species.map((s) => (
              <SpeciesRow key={s.id} planet={planet} species={s} />
            ))}
          </ul>
        )}
        <button className="btn btn-primary mt-3 w-full" onClick={() => setPicking(true)}>
          ⤓ Descend to the surface
        </button>
      </section>

      <section>
        <h3 className="mb-2 text-xs font-medium uppercase tracking-wider text-dim">Introduce a species</h3>
        <IntroduceSpecies key={planet.id} planet={planet} />
      </section>
      {picking && <LandingPicker planet={planet} systemId={system.id} onClose={() => setPicking(false)} />}
    </div>
  );
}
