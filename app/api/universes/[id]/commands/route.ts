import { NextResponse } from "next/server";
import { z } from "zod";
import { handle, readJson } from "@/lib/server/http";
import { withUniverse } from "@/lib/server/universeService";
import { executeCommand } from "@/modules/creator/execute";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

const Body = z.object({ command: z.unknown() });

/** Execute a manual Workshop command after the player confirmed its preview. */
export const POST = handle(async (request: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  const body = await readJson(request, Body);
  const { universe, result } = await withUniverse(id, (u, now) => {
    const exec = executeCommand(u, body.command, "creator-manual", now);
    return { universe: exec.universe, result: { createdId: exec.createdId, message: exec.message } };
  });
  return NextResponse.json({ universe, ...result });
});
