import type { CommandPreview } from "@/modules/creator/rules";
import type { AssistantProposal, GenesisFoundation, Universe, UniverseSummary } from "@/modules/universe/types";

/** Thin typed client for the game API. All game state lives on the server. */

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly details: string[] = [],
  ) {
    super(message);
  }
}

type Transport = (url: string, init: RequestInit) => Promise<Response>;

/**
 * The browser edition installs an in-page transport that runs the same route
 * handlers locally; the normal build talks to the server with fetch.
 */
declare global {
  var __creatorLocalTransport: Transport | undefined;
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response;
  const transport: Transport = globalThis.__creatorLocalTransport ?? ((u, i) => fetch(u, i));
  try {
    response = await transport(url, {
      ...init,
      headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
      cache: "no-store",
    });
  } catch {
    throw new ApiError("Cannot reach the game server. Check that it is running.", 0);
  }
  const data = (await response.json().catch(() => ({}))) as { error?: string; details?: string[] };
  if (!response.ok) throw new ApiError(data.error ?? `Request failed (${response.status}).`, response.status, data.details ?? []);
  return data as T;
}

const post = <T>(url: string, body: unknown) => request<T>(url, { method: "POST", body: JSON.stringify(body) });

export interface ServerInfo {
  universes: UniverseSummary[];
  storage: { label: string; productionGrade: boolean };
  assistant: { mode: "mock" | "claude" };
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export interface PreviewResponse extends ValidationResult {
  command?: unknown;
  preview: CommandPreview | null;
}

export interface AssistantResponse {
  universe: Universe;
  proposal: AssistantProposal;
  validation: ValidationResult;
  preview: CommandPreview | null;
}

const base = (id: string) => `/api/universes/${encodeURIComponent(id)}`;

export const api = {
  info: () => request<ServerInfo>("/api/universes"),
  create: () => post<{ universe: Universe }>("/api/universes", {}),
  load: (id: string) => request<{ universe: Universe }>(base(id)),
  establish: (id: string, foundation: GenesisFoundation) => post<{ universe: Universe }>(`${base(id)}/genesis`, { action: "establish", foundation }),
  skipGenesis: (id: string) => post<{ universe: Universe }>(`${base(id)}/genesis`, { action: "skip" }),
  clock: (id: string, body: { action: "heartbeat" | "pause" | "resume" } | { action: "speed"; speed: number }) =>
    post<{ universe: Universe }>(`${base(id)}/clock`, body),
  preview: (id: string, command: unknown) => post<PreviewResponse>(`${base(id)}/commands/preview`, { command }),
  execute: (id: string, command: unknown) => post<{ universe: Universe; createdId: string; message: string }>(`${base(id)}/commands`, { command }),
  ask: (id: string, text: string, selectedSystemId: string | null, selectedPlanetId: string | null = null) =>
    post<AssistantResponse>(`${base(id)}/assistant`, { text, selectedSystemId, selectedPlanetId }),
  resolveProposal: (id: string, proposalId: string, action: "approve" | "cancel") =>
    post<{ universe: Universe; message: string; createdId?: string }>(`${base(id)}/proposals/${encodeURIComponent(proposalId)}`, { action }),
};

const UNIVERSE_KEY = "the-creator.universeId";
export const localPrefs = {
  getUniverseId: () => (typeof window === "undefined" ? null : window.localStorage.getItem(UNIVERSE_KEY)),
  setUniverseId: (id: string | null) => {
    if (id) window.localStorage.setItem(UNIVERSE_KEY, id);
    else window.localStorage.removeItem(UNIVERSE_KEY);
  },
  getReducedMotion: () => {
    if (typeof window === "undefined") return false;
    const stored = window.localStorage.getItem("the-creator.reducedMotion");
    if (stored !== null) return stored === "1";
    return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  },
  setReducedMotion: (v: boolean) => window.localStorage.setItem("the-creator.reducedMotion", v ? "1" : "0"),
};
