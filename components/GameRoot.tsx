"use client";

import { useCallback, useEffect, useState } from "react";
import { api, ApiError, localPrefs, type ServerInfo } from "@/lib/client/api";
import { GameProvider } from "@/lib/client/store";
import type { Universe } from "@/modules/universe/types";
import { Dashboard } from "./dashboard/Dashboard";
import { GenesisSequence } from "./genesis/GenesisSequence";

type Phase = { kind: "booting" } | { kind: "error"; message: string } | { kind: "genesis"; universe: Universe | null } | { kind: "dashboard"; universe: Universe };

export function GameRoot() {
  const [phase, setPhase] = useState<Phase>({ kind: "booting" });
  const [info, setInfo] = useState<ServerInfo | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);

  const enter = useCallback((u: Universe) => {
    localPrefs.setUniverseId(u.id);
    setPhase(u.genesis.workshopUnlocked ? { kind: "dashboard", universe: u } : { kind: "genesis", universe: u });
  }, []);

  const boot = useCallback(async () => {
    setPhase({ kind: "booting" });
    setReducedMotion(localPrefs.getReducedMotion());
    try {
      const serverInfo = await api.info();
      setInfo(serverInfo);
      const id = localPrefs.getUniverseId();
      if (!id) return setPhase({ kind: "genesis", universe: null });
      try {
        enter((await api.load(id)).universe);
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) {
          localPrefs.setUniverseId(null);
          return setPhase({ kind: "genesis", universe: null });
        }
        throw error;
      }
    } catch (error) {
      setPhase({ kind: "error", message: error instanceof Error ? error.message : "Could not start the game." });
    }
  }, [enter]);

  useEffect(() => {
    // Initial load from the server; setState happens after the awaited fetches.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void boot();
  }, [boot]);

  const loadExisting = useCallback(
    async (id: string) => {
      try {
        enter((await api.load(id)).universe);
      } catch (error) {
        setPhase({ kind: "error", message: error instanceof Error ? error.message : "Could not load that universe." });
      }
    },
    [enter],
  );

  const switchUniverse = useCallback(
    (u: Universe | null) => {
      if (u) return enter(u);
      localPrefs.setUniverseId(null);
      void api.info().then(setInfo).catch(() => undefined);
      setPhase({ kind: "genesis", universe: null });
    },
    [enter],
  );

  if (phase.kind === "booting") {
    return (
      <main className="flex h-dvh items-center justify-center bg-void" aria-busy>
        <p className="holo-text animate-pulse text-xs text-dim">Opening the observatory…</p>
      </main>
    );
  }

  if (phase.kind === "error") {
    return (
      <main className="flex h-dvh flex-col items-center justify-center gap-4 bg-void px-6 text-center">
        <p className="holo-text text-xs text-red-300">The observatory could not open</p>
        <p className="max-w-md text-sm text-dim">{phase.message}</p>
        <button className="btn btn-primary" onClick={boot}>
          Try again
        </button>
      </main>
    );
  }

  if (phase.kind === "genesis") {
    return (
      <GenesisSequence
        mode="play"
        universe={phase.universe}
        reducedMotion={reducedMotion}
        existing={info?.universes ?? []}
        onUniverse={(u) => {
          localPrefs.setUniverseId(u.id);
          setPhase({ kind: "genesis", universe: u });
        }}
        onComplete={(u) => u && enter(u)}
        onLoadExisting={loadExisting}
      />
    );
  }

  return (
    <GameProvider key={phase.universe.id} initialUniverse={phase.universe} info={info} initialReducedMotion={reducedMotion} onSwitchUniverse={switchUniverse}>
      <Dashboard />
    </GameProvider>
  );
}
