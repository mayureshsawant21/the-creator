import { beforeEach, describe, expect, it } from "vitest";
import { POST as createUniverseRoute } from "@/app/api/universes/route";
import { GET as loadRoute } from "@/app/api/universes/[id]/route";
import { POST as genesisRoute } from "@/app/api/universes/[id]/genesis/route";
import { POST as commandRoute } from "@/app/api/universes/[id]/commands/route";
import { POST as assistantRoute } from "@/app/api/universes/[id]/assistant/route";
import { POST as proposalRoute } from "@/app/api/universes/[id]/proposals/[proposalId]/route";
import { setRepositoryForTests } from "@/modules/persistence";
import { MemoryUniverseRepository } from "@/modules/persistence/memoryRepository";
import type { Universe } from "@/modules/universe/types";

const json = (body: unknown) => new Request("http://test.local", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const ctx = <T extends Record<string, string>>(params: T) => ({ params: Promise.resolve(params) });

async function newUniverse(): Promise<Universe> {
  const res = await createUniverseRoute(json({}));
  const { universe } = (await res.json()) as { universe: Universe };
  const skipped = await genesisRoute(json({ action: "skip" }), ctx({ id: universe.id }));
  return ((await skipped.json()) as { universe: Universe }).universe;
}

beforeEach(() => {
  delete process.env.ANTHROPIC_API_KEY;
  setRepositoryForTests(new MemoryUniverseRepository());
});

describe("API: proposal → approval → execution", () => {
  it("does not create anything until a proposal is approved, then executes the stored command", async () => {
    const u = await newUniverse();
    const askRes = await assistantRoute(json({ text: "Create an orange star system named Kethra" }), ctx({ id: u.id }));
    const ask = (await askRes.json()) as { universe: Universe; proposal: { id: string; status: string }; validation: { valid: boolean } };
    expect(ask.proposal.status).toBe("pending");
    expect(ask.validation.valid).toBe(true);
    expect(ask.universe.starSystems).toHaveLength(0);

    const approve = await proposalRoute(json({ action: "approve" }), ctx({ id: u.id, proposalId: ask.proposal.id }));
    const approved = (await approve.json()) as { universe: Universe };
    expect(approved.universe.starSystems.map((s) => s.name)).toEqual(["Kethra"]);
    expect(approved.universe.starSystems[0]!.star.spectralClass).toBe("K");

    // A proposal can only be resolved once.
    const again = await proposalRoute(json({ action: "approve" }), ctx({ id: u.id, proposalId: ask.proposal.id }));
    expect(again.status).toBe(409);
  });

  it("cancelling a proposal creates nothing and is recorded", async () => {
    const u = await newUniverse();
    const ask = (await (await assistantRoute(json({ text: "create a red dwarf star" }), ctx({ id: u.id }))).json()) as { proposal: { id: string } };
    const res = await proposalRoute(json({ action: "cancel" }), ctx({ id: u.id, proposalId: ask.proposal.id }));
    const body = (await res.json()) as { universe: Universe };
    expect(body.universe.starSystems).toHaveLength(0);
    expect(body.universe.proposals[0]!.status).toBe("cancelled");
    expect(body.universe.events.at(-1)!.type).toBe("PROPOSAL_CANCELLED");
  });

  it("rejects invalid manual commands with understandable messages and persists valid ones", async () => {
    const u = await newUniverse();
    const bad = await commandRoute(json({ command: { type: "CREATE_STAR_SYSTEM", name: "", seed: -1, parameters: { spectralClass: "Z" } } }), ctx({ id: u.id }));
    expect(bad.status).toBe(422);
    const badBody = (await bad.json()) as { details: string[] };
    expect(badBody.details.length).toBeGreaterThan(0);

    const good = await commandRoute(json({ command: { type: "CREATE_STAR_SYSTEM", name: "Vesper", seed: 7, parameters: { spectralClass: "F" } } }), ctx({ id: u.id }));
    expect(good.status).toBe(200);
    const loaded = (await (await loadRoute(new Request("http://test.local"), ctx({ id: u.id }))).json()) as { universe: Universe };
    expect(loaded.universe.starSystems[0]!.name).toBe("Vesper");
  });

  it("refuses commands that target protected records", async () => {
    const u = await newUniverse();
    const res = await commandRoute(json({ command: { type: "EDIT_KARMA", actorId: "x", delta: 100 } }), ctx({ id: u.id }));
    expect(res.status).toBe(422);
  });

  it("returns 404 for unknown universes", async () => {
    const res = await loadRoute(new Request("http://test.local"), ctx({ id: "00000000-0000-0000-0000-000000000000" }));
    expect(res.status).toBe(404);
  });
});
