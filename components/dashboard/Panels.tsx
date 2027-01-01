"use client";

import { useState } from "react";
import { GENERATION_LIMITS } from "@/lib/config/simulation";
import { useGame, type PanelId } from "@/lib/client/store";
import { Workshop } from "@/components/creator/Workshop";
import { LifePanel } from "@/components/life/LifePanel";
import { GenesisSequence } from "@/components/genesis/GenesisSequence";
import { countObjects } from "@/modules/creator/rules";
import { formatSimTime } from "@/modules/universe/clock";
import { localPrefs, api } from "@/lib/client/api";
import { NAV_ITEMS } from "./NavRail";

function PanelFrame({ title, subtitle, children, onClose }: { title: string; subtitle?: string; children: React.ReactNode; onClose: () => void }) {
  return (
    <aside className="panel pointer-events-auto flex max-h-full w-full flex-col rounded-xl max-sm:h-full max-sm:bg-abyss sm:w-[360px]" aria-label={title}>
      <div className="flex items-start justify-between gap-2 border-b border-line px-4 py-3">
        <div>
          <h2 className="holo-text text-xs text-white">{title}</h2>
          {subtitle && <p className="mt-1 text-xs text-dim">{subtitle}</p>}
        </div>
        <button className="btn px-2 py-0.5 text-xs" onClick={onClose} aria-label={`Close ${title}`}>
          ✕
        </button>
      </div>
      <div className="scroll-thin flex-1 overflow-y-auto px-4 py-3">{children}</div>
    </aside>
  );
}

function WorldsPanel() {
  const { universe, select, selection } = useGame();
  return (
    <div className="space-y-5">
      <section>
        <h3 className="mb-2 text-xs font-medium uppercase tracking-wider text-dim">Creator&apos;s Workshop</h3>
        <Workshop />
      </section>
      <section>
        <h3 className="mb-2 text-xs font-medium uppercase tracking-wider text-dim">
          Existence ({universe.starSystems.length}/{GENERATION_LIMITS.maxStarSystems} systems · {countObjects(universe)}/{GENERATION_LIMITS.objectBudget} objects)
        </h3>
        {universe.starSystems.length === 0 ? (
          <p className="text-sm text-dim">Nothing exists yet but the laws of existence.</p>
        ) : (
          <ul className="space-y-2">
            {universe.starSystems.map((s) => (
              <li key={s.id} className="rounded-lg border border-line p-2">
                <button className={`w-full text-left text-sm ${selection?.kind === "system" && selection.id === s.id ? "text-white" : "text-ink"}`} onClick={() => select({ kind: "system", id: s.id })}>
                  <span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: s.star.color }} aria-hidden />
                  {s.name} <span className="text-xs text-dim">· class {s.star.spectralClass}</span>
                </button>
                {s.planets.length > 0 && (
                  <ul className="mt-1 ml-4 space-y-0.5">
                    {s.planets.map((p) => (
                      <li key={p.id}>
                        <button className={`text-xs ${selection?.kind === "planet" && selection.id === p.id ? "text-white" : "text-dim hover:text-ink"}`} onClick={() => select({ kind: "planet", systemId: s.id, id: p.id })}>
                          ◦ {p.name} · {p.parameters.climateProfile}, {p.moons.length} moon{p.moons.length === 1 ? "" : "s"}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function LawsPanel() {
  const { universe } = useGame();
  return (
    <div className="space-y-3">
      <p className="text-xs text-dim">Universal laws are protected. They were set during First Creation and cannot be edited by you or by the assistant.</p>
      {universe.laws.map((law) => (
        <article key={law.id} className="rounded-lg border border-line p-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm text-ink">{law.name}</h3>
            <span className={`rounded px-1.5 py-0.5 text-[10px] uppercase tracking-wider ${law.status === "active" ? "bg-glow/15 text-glow" : "bg-white/5 text-dim"}`}>{law.status}</span>
          </div>
          <p className="mt-1 text-xs text-dim">{law.description}</p>
          <p className="mt-1 text-[10px] text-dim/70">🔒 Protected · established {formatSimTime(law.establishedAtSimMinutes)}</p>
        </article>
      ))}
    </div>
  );
}

const CHAPTERS = [
  "Nothingness: discover creative power",
  "First Creation: space, time, energy and laws",
  "Creator's Workshop",
  "Worlds of Possibility: stars and planets",
  "Birth of Life",
  "Emergence of Intelligence",
];

function GenesisPanel({ onReplay }: { onReplay: () => void }) {
  const { universe } = useGame();
  const g = universe.genesis;
  const hasPlanet = universe.starSystems.some((s) => s.planets.length > 0);
  const hasLife = universe.starSystems.some((s) => s.planets.some((p) => p.life?.species.some((x) => x.status !== "extinct")));
  const status = [g.powerDiscovered, Object.values(g.established).every(Boolean), g.workshopUnlocked, hasPlanet, hasLife, false];
  return (
    <div className="space-y-3">
      <ol className="space-y-2">
        {CHAPTERS.map((c, i) => (
          <li key={c} className="flex items-start gap-2 text-sm">
            <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] ${status[i] ? "bg-glow/30 text-white" : "border border-line text-dim"}`}>{status[i] ? "✓" : i + 1}</span>
            <span className={status[i] ? "text-ink" : "text-dim"}>
              {c}
              {i >= 5 && <span className="ml-1 text-[10px] uppercase tracking-wider text-dim">· later milestone</span>}
            </span>
          </li>
        ))}
      </ol>
      {g.skipped && <p className="text-xs text-dim">Genesis was skipped; default foundations were established.</p>}
      <button className="btn" onClick={onReplay}>
        Replay the opening
      </button>
    </div>
  );
}

const COMING: Partial<Record<PanelId, { milestone: string; text: string }>> = {
  civilisation: { milestone: "MVP 3–4 · Intelligent Life & Society", text: "Autonomous agents with needs, memories and relationships; communities and early civilisations that make their own choices." },
  spiritual: { milestone: "MVP 5 · Spiritual System", text: "Soul transition, the four realms, judgement under the Law of Consequence, rebirth and salvation." },
};

function ComingLater({ id }: { id: PanelId }) {
  const info = COMING[id]!;
  return (
    <div className="space-y-3 text-sm">
      <p className="holo-text text-[10px] text-aura">{info.milestone}</p>
      <p className="text-dim">{info.text}</p>
      <p className="rounded-md border border-line bg-white/5 p-2 text-xs text-dim">Not available yet. Nothing in this area is simulated in the current version.</p>
    </div>
  );
}

function SettingsPanel() {
  const { universe, info, reducedMotion, setReducedMotion, switchUniverse } = useGame();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const others = (info?.universes ?? []).filter((u) => u.id !== universe.id);

  const exportSave = () => {
    const blob = new Blob([JSON.stringify(universe, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `the-creator-${universe.id.slice(0, 8)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const load = async (id: string) => {
    setBusy(true);
    setError(null);
    try {
      switchUniverse((await api.load(id)).universe);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load universe.");
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5 text-sm">
      <section className="space-y-1">
        <h3 className="text-xs font-medium uppercase tracking-wider text-dim">Saving</h3>
        <p className="text-xs text-dim">Every change is saved automatically on the server.</p>
        <p className="rounded-md border border-amber-300/30 bg-amber-950/20 p-2 text-xs text-amber-100">Storage: {info?.storage.label ?? "unknown"}. This is a development adapter, not multi-user or production persistence.</p>
        <p className="text-xs text-dim">Universe ID: <code className="break-all text-ink/80">{universe.id}</code> · revision {universe.revision}</p>
        <button className="btn mt-1" onClick={exportSave}>
          Download save (JSON)
        </button>
      </section>
      <section className="space-y-2">
        <h3 className="text-xs font-medium uppercase tracking-wider text-dim">Load another universe</h3>
        {others.length === 0 ? (
          <p className="text-xs text-dim">No other universes are saved on this server.</p>
        ) : (
          <ul className="space-y-1">
            {others.map((u) => (
              <li key={u.id}>
                <button className="btn w-full justify-between text-xs" disabled={busy} onClick={() => load(u.id)}>
                  <span>{u.name}</span>
                  <span className="text-dim">
                    {u.starSystemCount} sys · {u.planetCount} pl · {formatSimTime(u.simMinutes).split(" · ")[0]}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <button
          className="btn"
          disabled={busy}
          onClick={() => {
            if (window.confirm("Begin a new universe from nothingness? Your current universe stays saved and can be loaded again.")) switchUniverse(null);
          }}
        >
          Begin a new universe
        </button>
        {error && <p className="text-xs text-red-300">{error}</p>}
      </section>
      <section className="space-y-2">
        <h3 className="text-xs font-medium uppercase tracking-wider text-dim">Accessibility</h3>
        <label className="flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={reducedMotion}
            onChange={(e) => {
              setReducedMotion(e.target.checked);
              localPrefs.setReducedMotion(e.target.checked);
            }}
          />
          Reduce motion (instant camera moves, no animated transitions)
        </label>
        <p className="text-xs text-dim">Keyboard: arrow keys pan the 3D view, Esc returns to the overview, Tab moves between controls.</p>
      </section>
      <section className="space-y-1">
        <h3 className="text-xs font-medium uppercase tracking-wider text-dim">Creator Assistant</h3>
        <p className="text-xs text-dim">{info?.assistant.mode === "claude" ? "Using Claude (server-side). If it is unavailable, the built-in assistant takes over." : "Using the built-in rule-based assistant. Set ANTHROPIC_API_KEY on the server to enable Claude."}</p>
      </section>
    </div>
  );
}

export function SidePanel() {
  const { panel, setPanel } = useGame();
  const [replay, setReplay] = useState(false);
  const { reducedMotion } = useGame();
  if (replay) {
    return (
      <div className="pointer-events-auto fixed inset-0 z-50">
        <GenesisSequence mode="replay" universe={null} reducedMotion={reducedMotion} onComplete={() => setReplay(false)} />
      </div>
    );
  }
  if (panel === "observatory") return null;
  const item = NAV_ITEMS.find((n) => n.id === panel)!;
  const close = () => setPanel("observatory");
  const subtitle: Partial<Record<PanelId, string>> = {
    worlds: "Create and browse star systems and planets.",
    genesis: "Your progress through the story of creation.",
    laws: "The protected constitution of this universe.",
    settings: "Saves, accessibility and assistant.",
    life: "Begin life, watch populations grow, and descend to the surface.",
  };
  return (
    <PanelFrame title={item.label} subtitle={subtitle[panel]} onClose={close}>
      {panel === "worlds" && <WorldsPanel />}
      {panel === "laws" && <LawsPanel />}
      {panel === "genesis" && <GenesisPanel onReplay={() => setReplay(true)} />}
      {panel === "settings" && <SettingsPanel />}
      {panel === "life" && <LifePanel />}
      {(panel === "civilisation" || panel === "spiritual") && <ComingLater id={panel} />}
    </PanelFrame>
  );
}
