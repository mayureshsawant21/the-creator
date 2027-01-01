import { NextResponse } from "next/server";
import { handle } from "@/lib/server/http";
import { withUniverse } from "@/lib/server/universeService";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/** Load a universe. Loading also performs deterministic offline catch-up. */
export const GET = handle(async (_request: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  const { universe } = await withUniverse(id, (u) => ({ universe: u, result: null }));
  return NextResponse.json({ universe });
});
