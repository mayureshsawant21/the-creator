import { NextResponse } from "next/server";
import { z } from "zod";
import { HttpError, clientKey, createRateLimiter, handle, readJson } from "@/lib/server/http";
import { withUniverse } from "@/lib/server/universeService";
import { buildContext, interpretRequest } from "@/modules/assistant";
import { parseCommand } from "@/modules/creator/commands";
import { previewCommand, validateCommandRules, type CommandPreview } from "@/modules/creator/rules";
import { appendEvent } from "@/modules/events/log";
import { getRepository } from "@/modules/persistence";
import { NotFoundError } from "@/modules/persistence/repository";
import { randomSeed } from "@/modules/universe/rng";
import { syncUniverse } from "@/modules/universe/universe";
import type { AssistantProposal } from "@/modules/universe/types";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

const Body = z.object({
  text: z.string().trim().min(1, "Type a request for the assistant.").max(600, "Requests can be at most 600 characters."),
  selectedSystemId: z.string().nullable().optional(),
  selectedPlanetId: z.string().nullable().optional(),
});

const limiter = createRateLimiter(12, 60_000);

/**
 * Natural language -> typed proposal -> schema + rule validation -> preview.
 * Nothing is created here; the proposal is stored as "pending" for the audit
 * record and must be approved separately.
 */
export const POST = handle(async (request: Request, ctx: Ctx) => {
  if (!limiter(clientKey(request))) throw new HttpError(429, "Too many assistant requests. Please wait a minute.");
  const { id } = await ctx.params;
  const body = await readJson(request, Body);

  // Interpret outside the lock: an AI call can take seconds.
  const snapshot = await getRepository().get(id);
  if (!snapshot) throw new NotFoundError("Universe not found.");
  const interpretation = await interpretRequest(body.text, buildContext(syncUniverse(snapshot, new Date()), body.selectedSystemId ?? null, body.selectedPlanetId ?? null), randomSeed());

  const { universe, result } = await withUniverse(id, (u, now) => {
    let errors: string[] = [];
    let warnings: string[] = [];
    let preview: CommandPreview | null = null;
    let command: unknown = interpretation.command;
    if (interpretation.command !== null) {
      const parsed = parseCommand(interpretation.command);
      if (parsed.ok && parsed.command) {
        command = parsed.command;
        const rules = validateCommandRules(u, parsed.command);
        errors = rules.errors;
        warnings = rules.warnings;
        preview = previewCommand(u, parsed.command);
      } else {
        errors = parsed.errors;
      }
    }
    const proposal: AssistantProposal = {
      id: `${u.id}-prop-${u.proposals.length + 1}`,
      createdAt: now.toISOString(),
      requestText: body.text,
      interpreter: interpretation.interpreter,
      status: command !== null && errors.length === 0 ? "pending" : "rejected",
      command,
      assumptions: interpretation.assumptions,
      unsatisfied: interpretation.unsatisfied,
      message: interpretation.message,
      resolvedAt: command !== null && errors.length === 0 ? null : now.toISOString(),
    };
    const next = appendEvent(
      { ...u, proposals: [...u.proposals, proposal] },
      {
        type: "PROPOSAL_CREATED",
        category: "assistant",
        source: "creator-assistant",
        message: proposal.status === "pending" ? `Assistant proposed: ${preview?.summary ?? "a creation"} (awaiting approval).` : "Assistant could not produce a valid proposal for the request.",
        refs: { proposalId: proposal.id },
      },
      now,
    );
    return { universe: next, result: { proposal, validation: { valid: errors.length === 0 && command !== null, errors, warnings }, preview } };
  });

  return NextResponse.json({ universe, ...result });
});
