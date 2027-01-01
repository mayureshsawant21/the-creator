"use client";

import { findSelected, useGame } from "@/lib/client/store";
import { LifeSummary } from "@/components/life/LifeSummary";
import { formatSimTime } from "@/modules/universe/clock";

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="contents">
      <dt className="text-dim">{label}</dt>
      <dd className="text-ink">{value}</dd>
    </div>
  );
}

/** Contextual inspector for the selected object (GDD §22.4). Shows observed data only. */
export function Inspector() {
  const { universe, selection, select, closeInspector, setPanel } = useGame();
  const { system, planet } = findSelected(universe, selection);
  if (!system) return null;
  const s = system.star;

  return (
    <aside className="panel pointer-events-auto w-full rounded-xl max-sm:bg-abyss sm:w-[300px]" aria-label="Inspector">
      <div className="flex items-start justify-between gap-2 border-b border-line px-4 py-3">
        <div>
          <p className="holo-text text-[10px] text-aura">{planet ? "Planet" : "Star system"}</p>
          <h2 className="mt-0.5 text-base text-white">{planet?.name ?? system.name}</h2>
        </div>
        <button className="btn px-2 py-0.5 text-xs" onClick={closeInspector} aria-label="Close inspector (the view stays where it is)" title="Close (the view stays where it is)">
          ✕
        </button>
      </div>
      <div className="scroll-thin max-h-[50vh] overflow-y-auto px-4 py-3 text-xs">
        {planet ? (
          <>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
              <Row label="Orbits" value={`${system.name} (class ${s.spectralClass})`} />
              <Row label="Radius" value={`${planet.parameters.radiusEarth} × Earth`} />
              <Row label="Surface gravity" value={`≈ ${planet.derived.surfaceGravityG} g`} />
              <Row label="Climate" value={planet.parameters.climateProfile} />
              <Row label="Ocean coverage" value={`${Math.round(planet.parameters.oceanCoverage * 100)}%`} />
              <Row label="Continents" value={String(planet.parameters.continentCount)} />
              <Row label="Orbit" value={`${planet.derived.orbitAu} AU`} />
              <Row label="Year" value={`${planet.derived.orbitalPeriodDays} days`} />
              <Row label="Day" value={`${planet.derived.rotationHours} hours`} />
              <Row label="Axial tilt" value={`${planet.derived.axialTiltDeg}°`} />
              <Row label="Equilibrium temp." value={`${planet.derived.equilibriumTempK} K (${planet.derived.equilibriumTempK - 273} °C)`} />
              <Row label="Habitable zone" value={planet.derived.inHabitableZone ? "Inside" : "Outside"} />
              <Row label="Moons" value={planet.moons.length ? planet.moons.map((m) => m.name).join(", ") : "None"} />
              <Row label="Formed" value={formatSimTime(planet.createdAtSimMinutes)} />
              <Row label="Seed" value={String(planet.seed)} />
            </dl>
            <LifeSummary planet={planet} systemId={system.id} />
            <button className="btn mt-2 w-full" onClick={() => setPanel("life")}>
              ❦ Life on {planet.name}
            </button>
            <button className="btn mt-2 w-full" onClick={() => select({ kind: "system", id: system.id })}>
              ← View {system.name}
            </button>
          </>
        ) : (
          <>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
              <Row label="Star class" value={s.spectralClass} />
              <Row label="Temperature" value={`${s.temperatureK.toLocaleString("en-IN")} K`} />
              <Row label="Mass" value={`${s.massSolar} × Sun`} />
              <Row label="Radius" value={`${s.radiusSolar} × Sun`} />
              <Row label="Luminosity" value={`${s.luminositySolar} × Sun`} />
              <Row label="Habitable zone" value={`${s.habitableZoneAu[0]}–${s.habitableZoneAu[1]} AU`} />
              <Row label="Formed" value={formatSimTime(system.createdAtSimMinutes)} />
              <Row label="Seed" value={String(system.seed)} />
            </dl>
            <h3 className="mt-3 mb-1 text-[10px] uppercase tracking-wider text-dim">Planets</h3>
            {system.planets.length === 0 ? (
              <p className="text-dim">No planets yet. Create one in Worlds or ask the assistant.</p>
            ) : (
              <ul className="space-y-1">
                {system.planets.map((p) => (
                  <li key={p.id}>
                    <button className="text-ink hover:text-white" onClick={() => select({ kind: "planet", systemId: system.id, id: p.id })}>
                      ◦ {p.name} <span className="text-dim">· {p.derived.orbitAu} AU · {p.parameters.climateProfile}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </aside>
  );
}
