"use client";

import { useState } from "react";
import { ARCHETYPES } from "@/modules/life/archetypes";
import { formatCount } from "@/modules/life/rules";
import { headcount, naturalEmergenceTime } from "@/modules/life/simulate";
import { formatSimTime } from "@/modules/universe/clock";
import type { Planet, Species } from "@/modules/universe/types";
import { LandingPicker } from "./LandingPicker";
import { useLiveLife } from "./useLiveLife";

const STATUS_STYLE: Record<Species["status"], string> = {
  growing: "text-lime-300",
  thriving: "text-emerald-300",
  declining: "text-amber-300",
  endangered: "text-red-300",
  extinct: "text-dim line-through",
};

export function SpeciesRow({ planet, species }: { planet: Planet; species: Species }) {
  const info = ARCHETYPES[species.archetype];
  const alive = species.status !== "extinct";
  return (
    <li className="space-y-0.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className={alive ? "text-ink" : "text-dim"}>{species.name}</span>
        <span className={`text-[10px] ${STATUS_STYLE[species.status]}`}>{species.status}</span>
      </div>
      {alive && (
        <>
          <div className="h-1 overflow-hidden rounded bg-white/10" aria-hidden>
            <div className="h-full rounded bg-lime-300/70" style={{ width: `${Math.max(1, species.fill * 100)}%` }} />
          </div>
          <p className="text-[10px] text-dim">
            ≈ {formatCount(headcount(planet, species))} {info.unit} · {info.habitat} · {species.origin === "emerged" ? "emerged naturally" : "created"}
          </p>
        </>
      )}
    </li>
  );
}

/** Compact life readout for the inspector, with the way down to the surface. */
export function LifeSummary({ planet, systemId }: { planet: Planet; systemId: string }) {
  const { life } = useLiveLife(planet);
  const [picking, setPicking] = useState(false);
  const species = life?.species ?? [];
  const living = species.filter((s) => s.status !== "extinct");
  const emergence = naturalEmergenceTime(planet);

  return (
    <section className="mt-3 rounded-md border border-line bg-white/5 p-2">
      <p className="mb-1.5 text-[10px] uppercase tracking-wider text-dim">Life</p>
      {living.length === 0 ? (
        <p className="text-dim">
          No life yet.{" "}
          {emergence === null
            ? "This world is too harsh for life to arise by itself, but hardy species may still be introduced."
            : life?.emergenceResolved
              ? "Introduce a species to begin."
              : `Simple life could arise on its own around ${formatSimTime(emergence)}, or you can introduce it now.`}
        </p>
      ) : (
        <ul className="space-y-1.5">
          {species.map((s) => (
            <SpeciesRow key={s.id} planet={planet} species={s} />
          ))}
        </ul>
      )}
      <button className="btn btn-primary mt-2 w-full" onClick={() => setPicking(true)}>
        ⤓ Descend to the surface
      </button>
      {picking && <LandingPicker planet={planet} systemId={systemId} onClose={() => setPicking(false)} />}
    </section>
  );
}
