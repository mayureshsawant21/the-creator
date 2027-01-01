import { NextResponse } from "next/server";
import { z } from "zod";
import { handle, readJson } from "@/lib/server/http";
import { withUniverse } from "@/lib/server/universeService";
import { establishFoundation, skipGenesis } from "@/modules/universe/universe";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("establish"), foundation: z.enum(["space", "time", "energy"]) }),
  z.object({ action: z.literal("skip") }),
]);

export const POST = handle(async (request: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  const body = await readJson(request, Body);
  const { universe } = await withUniverse(id, (u, now) => ({
    universe: body.action === "skip" ? skipGenesis(u, now) : establishFoundation(u, body.foundation, now),
    result: null,
  }));
  return NextResponse.json({ universe });
});
