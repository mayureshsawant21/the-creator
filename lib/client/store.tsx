"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import type { Universe } from "@/modules/universe/types";
import { ApiError, type ServerInfo } from "./api";

export type Selection = { kind: "system"; id: string } | { kind: "planet"; systemId: string; id: string } | null;
export type PanelId = "observatory" | "genesis" | "worlds" | "life" | "civilisation" | "laws" | "spiritual" | "settings";
export type SaveStatus = "saved" | "saving" | "error";
/** Ground-level view of one place on a planet (GDD §3.3 levels 5-6). */
export type SurfaceTarget = { systemId: string; planetId: string; lat: number; lon: number };

interface GameState {
  universe: Universe;
  info: ServerInfo | null;
  selection: Selection;
  focusRequest: number;
  panel: PanelId;
  saveStatus: SaveStatus;
  lastError: string | null;
  reducedMotion: boolean;
  /** The inspector can be closed without losing the selection (the camera stays put). */
  inspectorOpen: boolean;
  surface: SurfaceTarget | null;
}

interface GameActions {
  closeInspector: () => void;
  setSurface: (s: SurfaceTarget | null) => void;
  setUniverse: (u: Universe) => void;
  select: (s: Selection, focus?: boolean) => void;
  overview: () => void;
  setPanel: (p: PanelId) => void;
  setReducedMotion: (v: boolean) => void;
  /** Run a server call that returns the updated universe, tracking save status. */
  mutate: <T extends { universe: Universe }>(fn: () => Promise<T>) => Promise<T | null>;
  clearError: () => void;
  switchUniverse: (u: Universe | null) => void;
}

const GameContext = createContext<(GameState & GameActions) | null>(null);

export function GameProvider({
  initialUniverse,
  info,
  initialReducedMotion,
  onSwitchUniverse,
  children,
}: {
  initialUniverse: Universe;
  info: ServerInfo | null;
  initialReducedMotion: boolean;
  onSwitchUniverse: (u: Universe | null) => void;
  children: ReactNode;
}) {
  const [universe, setUniverseState] = useState(initialUniverse);
  const [selection, setSelection] = useState<Selection>(null);
  const [focusRequest, setFocusRequest] = useState(0);
  const [panel, setPanel] = useState<PanelId>("observatory");
  const [saveStatus, setSaveStatus] = useState<SaveStatus>("saved");
  const [lastError, setLastError] = useState<string | null>(null);
  const [reducedMotion, setReducedMotion] = useState(initialReducedMotion);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [surface, setSurface] = useState<SurfaceTarget | null>(null);

  const setUniverse = useCallback((u: Universe) => {
    // Ignore out-of-order responses carrying an older revision.
    setUniverseState((prev) => (u.id !== prev.id || u.revision >= prev.revision ? u : prev));
  }, []);

  const mutate = useCallback(
    async <T extends { universe: Universe }>(fn: () => Promise<T>) => {
      setSaveStatus("saving");
      try {
        const result = await fn();
        setUniverse(result.universe);
        setSaveStatus("saved");
        return result;
      } catch (error) {
        setSaveStatus(error instanceof ApiError && error.status >= 400 && error.status < 500 ? "saved" : "error");
        const details = error instanceof ApiError && error.details.length ? ` ${error.details.join(" ")}` : "";
        setLastError(`${error instanceof Error ? error.message : "Unknown error."}${details}`);
        return null;
      }
    },
    [setUniverse],
  );

  const value = useMemo(
    () => ({
      universe,
      info,
      selection,
      focusRequest,
      panel,
      saveStatus,
      lastError,
      reducedMotion,
      inspectorOpen,
      surface,
      setUniverse,
      select: (s: Selection, focus = true) => {
        setSelection(s);
        setInspectorOpen(true);
        if (focus) setFocusRequest((n) => n + 1);
      },
      overview: () => {
        setSelection(null);
        setFocusRequest((n) => n + 1);
      },
      closeInspector: () => setInspectorOpen(false),
      setSurface,
      setPanel,
      setReducedMotion,
      mutate,
      clearError: () => setLastError(null),
      switchUniverse: onSwitchUniverse,
    }),
    [universe, info, selection, focusRequest, panel, saveStatus, lastError, reducedMotion, inspectorOpen, surface, setUniverse, mutate, onSwitchUniverse],
  );

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}

export function useGame() {
  const ctx = useContext(GameContext);
  if (!ctx) throw new Error("useGame must be used inside GameProvider");
  return ctx;
}

export function findSelected(universe: Universe, selection: Selection) {
  if (!selection) return { system: null, planet: null };
  const system = universe.starSystems.find((s) => s.id === (selection.kind === "system" ? selection.id : selection.systemId)) ?? null;
  const planet = selection.kind === "planet" ? system?.planets.find((p) => p.id === selection.id) ?? null : null;
  return { system, planet };
}
