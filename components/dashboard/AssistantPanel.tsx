"use client";

import { useState } from "react";
import { api, type AssistantResponse } from "@/lib/client/api";
import { findSelected, useGame } from "@/lib/client/store";
import { CommandReview } from "@/components/creator/CommandReview";

const EXAMPLES = [
  "Create a Sun-like star system named Aurora",
  "Create a planet with two moons, three continents, extensive oceans and a temperate climate",
  "Make a small frozen world with one moon",
  "Start life on this planet",
  "Plant forests on this world",
];

interface Entry {
  request: string;
  response: AssistantResponse;
  outcome: "pending" | "executed" | "cancelled" | "rejected";
  resultMessage?: string;
}

/** Bottom Creator Assistant panel: observation → proposal → explicit approval → execution. */
export function AssistantPanel() {
  const { universe, selection, info, mutate, select } = useGame();
  const [open, setOpen] = useState(true);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [entries, setEntries] = useState<Entry[]>([]);
  const { system: selectedSystem, planet: selectedPlanet } = findSelected(universe, selection);

  async function ask(request: string) {
    if (!request.trim()) return;
    setBusy(true);
    const res = await mutate(() => api.ask(universe.id, request, selectedSystem?.id ?? null, selectedPlanet?.id ?? null));
    setBusy(false);
    if (!res) return;
    setText("");
    setEntries((e) => [...e.slice(-4), { request, response: res, outcome: res.proposal.status === "pending" ? "pending" : "rejected" }]);
  }

  async function resolve(index: number, action: "approve" | "cancel") {
    const entry = entries[index];
    if (!entry) return;
    setBusy(true);
    const res = await mutate(() => api.resolveProposal(universe.id, entry.response.proposal.id, action));
    setBusy(false);
    if (!res) return;
    setEntries((all) => all.map((e, i) => (i === index ? { ...e, outcome: action === "approve" ? "executed" : "cancelled", resultMessage: res.message } : e)));
    if (action === "approve" && res.createdId) {
      const cmd = entry.response.proposal.command as { type?: string; systemId?: string; planetId?: string };
      if (cmd.type === "CREATE_PLANET" && cmd.systemId) select({ kind: "planet", systemId: cmd.systemId, id: res.createdId });
      else if (cmd.type === "CREATE_STAR_SYSTEM") select({ kind: "system", id: res.createdId });
      else if (cmd.planetId) {
        const host = res.universe.starSystems.find((s) => s.planets.some((p) => p.id === cmd.planetId));
        if (host) select({ kind: "planet", systemId: host.id, id: cmd.planetId }, false);
      }
    }
  }

  return (
    <section className="panel pointer-events-auto w-full rounded-xl" aria-label="Creator Assistant">
      <button className="flex w-full items-center justify-between px-4 py-2 text-left" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className="holo-text text-[10px] text-glow">Creator Assistant</span>
        <span className="text-[10px] text-dim">
          {info?.assistant.mode === "claude" ? "Claude" : "Built-in assistant (no AI key)"} · {open ? "collapse ▾" : "expand ▴"}
        </span>
      </button>
      {open && (
        <div className="border-t border-line px-4 pb-3 pt-2">
          {entries.length > 0 && (
            <div className="scroll-thin mb-2 max-h-[34vh] space-y-3 overflow-y-auto pr-1">
              {entries.map((e, i) => (
                <div key={e.response.proposal.id} className="space-y-1.5">
                  <p className="text-xs text-dim">
                    <span className="text-ink/60">You:</span> {e.request}
                  </p>
                  <p className="text-xs text-ink">
                    <span className="text-glow">Assistant:</span> {e.response.proposal.message}
                  </p>
                  {e.outcome === "cancelled" && <p className="text-xs text-dim">Cancelled · nothing was created.</p>}
                  {(e.outcome === "pending" || e.outcome === "rejected") && (e.response.preview || e.response.validation.errors.length > 0 || e.response.proposal.unsatisfied.length > 0) && (
                    <CommandReview
                      title={e.outcome === "pending" ? "Proposal · awaiting your approval" : "Cannot be executed"}
                      preview={e.response.preview}
                      errors={e.response.validation.errors}
                      warnings={e.response.validation.warnings}
                      assumptions={e.response.proposal.assumptions}
                      unsatisfied={e.response.proposal.unsatisfied}
                      busy={busy}
                      onConfirm={e.outcome === "pending" ? () => resolve(i, "approve") : undefined}
                      onCancel={e.outcome === "pending" ? () => resolve(i, "cancel") : undefined}
                    />
                  )}
                  {e.resultMessage && e.outcome === "executed" && <p className="text-xs text-emerald-200">✓ {e.resultMessage}</p>}
                </div>
              ))}
            </div>
          )}
          <form
            className="flex gap-2"
            onSubmit={(ev) => {
              ev.preventDefault();
              void ask(text);
            }}
          >
            <label className="sr-only" htmlFor="assistant-input">
              Ask the Creator Assistant
            </label>
            <input
              id="assistant-input"
              className="field flex-1"
              placeholder={selectedPlanet ? `Ask for life on ${selectedPlanet.name}, e.g. “add fish to the oceans”…` : selectedSystem ? `Describe a planet for ${selectedSystem.name}, or a new star system…` : "Describe a star system, planet or life to create…"}
              value={text}
              maxLength={600}
              onChange={(e) => setText(e.target.value)}
              disabled={busy}
            />
            <button className="btn btn-primary" type="submit" disabled={busy || !text.trim()}>
              {busy ? "…" : "Propose"}
            </button>
          </form>
          {entries.length === 0 && (
            <div className="mt-2 hidden flex-wrap gap-1.5 sm:flex">
              {EXAMPLES.map((ex) => (
                <button key={ex} className="rounded-full border border-line px-2 py-0.5 text-[11px] text-dim hover:text-ink" onClick={() => setText(ex)}>
                  {ex}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
