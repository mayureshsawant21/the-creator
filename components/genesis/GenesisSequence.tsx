"use client";

import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/client/api";
import type { GenesisFoundation, Universe, UniverseSummary } from "@/modules/universe/types";

const LINES = ["Before existence, there was nothing.", "No time. No space. No life.", "And then, there was a Creator."];

const FOUNDATIONS: { id: GenesisFoundation; title: string; verb: string; text: string }[] = [
  { id: "space", title: "Space", verb: "Unfold space", text: "Give existence extent, so that things may be somewhere." },
  { id: "time", title: "Time", verb: "Begin time", text: "Let change happen in sequence. From this moment the universe ages, even while you are away." },
  { id: "energy", title: "Energy & Laws", verb: "Kindle energy", text: "Establish energy, matter, gravitation and the protected Law of Consequence." },
];

type Stage = "intro" | "light" | "foundations" | "burst";

interface Props {
  mode: "play" | "replay";
  universe: Universe | null;
  reducedMotion: boolean;
  existing?: UniverseSummary[];
  onUniverse?: (u: Universe) => void;
  onComplete: (u: Universe | null) => void;
  onLoadExisting?: (id: string) => void;
}

/** Genesis chapters 1-3 (GDD §6): nothingness -> first light -> first creation -> workshop. */
export function GenesisSequence({ mode, universe, reducedMotion, existing = [], onUniverse, onComplete, onLoadExisting }: Props) {
  const resuming = mode === "play" && universe !== null;
  const [stage, setStage] = useState<Stage>(resuming ? "foundations" : "intro");
  const [visibleLines, setVisibleLines] = useState(reducedMotion || resuming ? LINES.length : 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (stage !== "intro") return;
    if (visibleLines >= LINES.length) {
      const t = setTimeout(() => setStage("light"), reducedMotion ? 0 : 1400);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => setVisibleLines((n) => n + 1), visibleLines === 0 ? 600 : 1900);
    return () => clearTimeout(t);
  }, [stage, visibleLines, reducedMotion]);

  const established = universe?.genesis.established ?? { space: false, time: false, energy: false };
  const stars = useMemo(
    () =>
      Array.from({ length: 140 }, (_, i) => {
        // Deterministic decorative positions (no Math.random during render).
        const a = Math.sin(i * 12.9898) * 43758.5453;
        const b = Math.sin(i * 78.233) * 12345.6789;
        return { x: (a - Math.floor(a)) * 100, y: (b - Math.floor(b)) * 100, s: 1 + ((i * 7) % 3) };
      }),
    [],
  );

  async function run<T>(fn: () => Promise<T>): Promise<T | null> {
    setBusy(true);
    setError(null);
    try {
      return await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function touchLight() {
    if (mode === "replay") return onComplete(null);
    const res = await run(() => api.create());
    if (res) {
      onUniverse?.(res.universe);
      setStage("foundations");
    }
  }

  async function establish(f: GenesisFoundation) {
    if (!universe) return;
    const res = await run(() => api.establish(universe.id, f));
    if (!res) return;
    onUniverse?.(res.universe);
    if (res.universe.genesis.workshopUnlocked) {
      setStage("burst");
      setTimeout(() => onComplete(res.universe), reducedMotion ? 0 : 1600);
    }
  }

  async function skip() {
    if (mode === "replay") return onComplete(null);
    const res = await run(async () => {
      const u = universe ?? (await api.create()).universe;
      return api.skipGenesis(u.id);
    });
    if (res) onComplete(res.universe);
  }

  return (
    <main className={`relative h-dvh w-full overflow-hidden bg-void ${reducedMotion ? "reduced-motion" : ""}`} aria-label="Genesis">
      {/* Background layers that appear as foundations are established */}
      {established.space && (
        <div className="pointer-events-none absolute inset-0 transition-opacity duration-[2000ms]" aria-hidden>
          {stars.map((s, i) => (
            <span key={i} className="absolute rounded-full bg-white/70" style={{ left: `${s.x}%`, top: `${s.y}%`, width: s.s, height: s.s }} />
          ))}
        </div>
      )}
      {established.energy && (
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(255,200,140,0.18),transparent_60%)]" aria-hidden />
      )}
      {established.time && (
        <div className="pointer-events-none absolute left-1/2 top-1/2 h-[70vmin] w-[70vmin] -translate-x-1/2 -translate-y-1/2 rounded-full border border-glow/20" aria-hidden>
          <div className="absolute inset-6 rounded-full border border-aura/10" />
        </div>
      )}

      <div className="absolute right-4 top-4 z-20 flex gap-2">
        <button className="btn" onClick={skip} disabled={busy}>
          {mode === "replay" ? "Close" : "Skip Genesis"}
        </button>
      </div>

      <div className="relative z-10 flex h-full flex-col items-center justify-center px-6 text-center">
        {(stage === "intro" || stage === "light") && (
          <div className="space-y-5" aria-live="polite">
            {LINES.slice(0, visibleLines).map((line) => (
              <p key={line} className={`${reducedMotion ? "" : "genesis-line"} text-lg text-ink/90 sm:text-2xl`} style={{ fontFamily: "var(--font-display)", opacity: reducedMotion ? 1 : undefined }}>
                {line}
              </p>
            ))}
          </div>
        )}

        {stage === "light" && (
          <div className="mt-16 flex flex-col items-center gap-6">
            <button
              onClick={touchLight}
              disabled={busy}
              aria-label={mode === "replay" ? "Return to your universe" : "Touch the first light to discover your creative power"}
              className="group flex h-24 w-24 items-center justify-center rounded-full disabled:opacity-60"
            >
              <span className="first-light block h-5 w-5 rounded-full bg-[#fff8e6] transition group-hover:bg-white" aria-hidden />
            </button>
            <p className="text-sm text-dim">{mode === "replay" ? "Touch the light to return." : busy ? "Something stirs…" : "A point of light appears. Touch it."}</p>
          </div>
        )}

        {stage === "foundations" && universe && (
          <div className="w-full max-w-4xl">
            <p className="holo-text text-xs text-glow">Chapter II · First Creation</p>
            <h1 className="mt-3 text-2xl sm:text-3xl" style={{ fontFamily: "var(--font-display)" }}>
              You have discovered creative power.
            </h1>
            <p className="mx-auto mt-3 max-w-xl text-sm text-dim">Establish the foundations of existence. Each becomes a protected universal law that no one, not even you, can later rewrite.</p>
            <div className="mt-8 grid gap-4 sm:grid-cols-3">
              {FOUNDATIONS.map((f) => {
                const done = established[f.id];
                return (
                  <div key={f.id} className={`panel rounded-xl p-5 text-left transition ${done ? "border-glow/50" : ""}`}>
                    <h2 className="holo-text text-sm text-ember">{f.title}</h2>
                    <p className="mt-2 min-h-16 text-sm text-dim">{f.text}</p>
                    <button className={`btn mt-4 w-full ${done ? "" : "btn-primary"}`} onClick={() => establish(f.id)} disabled={busy || done}>
                      {done ? "Established ✓" : f.verb}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {stage === "burst" && (
          <div className="flex flex-col items-center gap-6" aria-live="polite">
            <div className="burst h-6 w-6 rounded-full bg-white" aria-hidden />
            <p className="holo-text text-sm text-glow">The Creator&apos;s Workshop is unlocked</p>
          </div>
        )}

        {error && (
          <p role="alert" className="mt-6 rounded-md border border-red-400/40 bg-red-950/40 px-4 py-2 text-sm text-red-200">
            {error}
          </p>
        )}

        {mode === "play" && !universe && existing.length > 0 && stage !== "burst" && (
          <div className="absolute bottom-6 left-1/2 w-full max-w-md -translate-x-1/2 px-4 text-sm text-dim">
            <p>Or continue a universe saved on this server:</p>
            <ul className="mt-2 space-y-1">
              {existing.slice(0, 3).map((u) => (
                <li key={u.id}>
                  <button className="underline decoration-dotted hover:text-ink" onClick={() => onLoadExisting?.(u.id)}>
                    {u.name} · {u.starSystemCount} systems, {u.planetCount} planets
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </main>
  );
}
