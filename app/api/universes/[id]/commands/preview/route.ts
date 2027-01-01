import { NextResponse } from "next/server";
import { z } from "zod";
import { handle, readJson } from "@/lib/server/http";
import { getRepository } from "@/modules/persistence";
import { NotFoundError } from "@/modules/persistence/repository";
import { parseCommand } from "@/modules/creator/commands";
import { previewCommand, validateCommandRules } from "@/modules/creator/rules";
import { syncUniverse } from "@/modules/universe/universe";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

const Body = z.object({ command: z.unknown() });

/** Validate and preview a command without changing anything (read-only). */
export const POST = handle(async (request: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  const body = await readJson(request, Body);
  const stored = await getRepository().get(id);
  if (!stored) throw new NotFoundError("Universe not found.");
  // Preview against current populations; nothing is saved here.
  const universe = syncUniverse(stored, new Date());
  const parsed = parseCommand(body.command);
  if (!parsed.ok || !parsed.command) {
    return NextResponse.json({ valid: false, errors: parsed.errors, warnings: [], preview: null });
  }
  const rules = validateCommandRules(universe, parsed.command);
  return NextResponse.json({
    valid: rules.ok,
    errors: rules.errors,
    warnings: rules.warnings,
    command: parsed.command,
    preview: previewCommand(universe, parsed.command),
  });
});
