import { NextResponse } from "next/server";
import { z } from "zod";
import { HttpError, handle, readJson } from "@/lib/server/http";
import { withUniverse } from "@/lib/server/universeService";
import { executeCommand } from "@/modules/creator/execute";
import { appendEvent } from "@/modules/events/log";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string; proposalId: string }> };

const Body = z.object({ action: z.enum(["approve", "cancel"]) });

/**
 * Approve or cancel a pending assistant proposal. Approval executes the
 * command stored on the server - the client cannot substitute a different one.
 */
export const POST = handle(async (request: Request, ctx: Ctx) => {
  const { id, proposalId } = await ctx.params;
  const body = await readJson(request, Body);
  const { universe, result } = await withUniverse<{ message: string; createdId?: string }>(id, (u, now) => {
    const proposal = u.proposals.find((p) => p.id === proposalId);
    if (!proposal) throw new HttpError(404, "Proposal not found.");
    if (proposal.status !== "pending") throw new HttpError(409, `This proposal is already ${proposal.status}.`);
    const resolve = (status: "executed" | "cancelled") =>
      u.proposals.map((p) => (p.id === proposalId ? { ...p, status, resolvedAt: now.toISOString() } : p));

    if (body.action === "cancel") {
      const next = appendEvent({ ...u, proposals: resolve("cancelled") }, { type: "PROPOSAL_CANCELLED", category: "assistant", source: "creator-manual", message: "An assistant proposal was cancelled; nothing was created.", refs: { proposalId } }, now);
      return { universe: next, result: { message: "Proposal cancelled." } };
    }
    const exec = executeCommand({ ...u, proposals: resolve("executed") }, proposal.command, "creator-assistant", now, proposalId);
    return { universe: exec.universe, result: { message: exec.message, createdId: exec.createdId } };
  });
  return NextResponse.json({ universe, ...result });
});
