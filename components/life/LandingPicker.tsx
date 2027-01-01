"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useGame } from "@/lib/client/store";
import { sampleElevation, suggestLanding } from "@/modules/cosmos/planetSurface";
import type { Planet } from "@/modules/universe/types";
import { surfaceMapFor } from "./useLiveLife";

export function describePlace(elevation: number): string {
  if (elevation < -0.25) return "Open ocean";
  if (elevation < 0) return "Shallow sea";
  if (elevation < 0.06) return "Coast";
  if (elevation < 0.55) return "Lowlands";
  if (elevation < 0.8) return "Highlands";
  return "Mountains";
}

export const formatLatLon = (lat: number, lon: number) => `${Math.abs(lat).toFixed(1)}° ${lat >= 0 ? "N" : "S"}, ${(((lon % 360) + 360) % 360).toFixed(1)}° E`;

/** Pick a spot on the planet's map, then descend to it. */
export function LandingPicker({ planet, systemId, onClose }: { planet: Planet; systemId: string; onClose: () => void }) {
  const { setSurface } = useGame();
  const map = useMemo(() => surfaceMapFor(planet), [planet]);
  const [spot, setSpot] = useState(() => suggestLanding(map));
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    c.width = map.width;
    c.height = map.height;
    c.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(map.pixels), map.width, map.height), 0, 0);
  }, [map]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && (e.stopPropagation(), onClose());
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  const elevation = sampleElevation(map, spot.lat, spot.lon);
  const pick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const fx = (e.clientX - r.left) / r.width;
    const fy = (e.clientY - r.top) / r.height;
    setSpot({ lat: Math.round((90 - fy * 180) * 10) / 10, lon: Math.round(fx * 3600) / 10 });
  };

  return createPortal(
    <div className="pointer-events-auto fixed inset-0 z-[60] flex items-center justify-center bg-void/80 p-3" role="dialog" aria-modal="true" aria-label={`Choose where to descend on ${planet.name}`}>
      <div className="panel w-full max-w-2xl rounded-xl bg-abyss p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="holo-text text-[10px] text-aura">Descend to {planet.name}</p>
            <p className="mt-1 text-sm text-ink">Touch the map where you want to stand.</p>
          </div>
          <button className="btn px-2 py-0.5 text-xs" onClick={onClose} aria-label="Cancel">
            ✕
          </button>
        </div>
        <div className="relative mt-3 overflow-hidden rounded-lg border border-line">
          <canvas ref={canvas} onClick={pick} className="block aspect-[2/1] w-full cursor-crosshair" style={{ imageRendering: "auto" }} aria-label="Planet map" />
          <span
            className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_12px_rgba(255,255,255,0.9)]"
            style={{ left: `${(spot.lon / 360) * 100}%`, top: `${((90 - spot.lat) / 180) * 100}%` }}
            aria-hidden
          />
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
          <p className="text-dim">
            <span className="text-ink">{describePlace(elevation)}</span> · {formatLatLon(spot.lat, spot.lon)}
          </p>
          <div className="flex gap-2">
            <button className="btn" onClick={() => setSpot(suggestLanding(map))}>
              Nearest coast
            </button>
            <button
              className="btn btn-primary"
              onClick={() => {
                setSurface({ systemId, planetId: planet.id, lat: spot.lat, lon: spot.lon });
                onClose();
              }}
            >
              Descend here
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
