import { NextResponse } from "next/server";
import { z } from "zod";
import { handle, readJson } from "@/lib/server/http";
import { assistantMode } from "@/modules/assistant";
import { getRepository } from "@/modules/persistence";
import { createUniverse } from "@/modules/universe/universe";

export const dynamic = "force-dynamic";

/** List saved universes plus honest information about storage and assistant mode. */
export const GET = handle(async () => {
  const repo = getRepository();
  return NextResponse.json({
    universes: await repo.list(),
    storage: { label: repo.label, productionGrade: repo.isProductionGrade },
    assistant: { mode: assistantMode() },
  });
});

const CreateBody = z.object({ name: z.string().trim().min(1).max(60).optional() });

/** Genesis chapter 1: touching the first light creates a new (empty) universe. */
export const POST = handle(async (request: Request) => {
  const body = await readJson(request, CreateBody);
  const universe = createUniverse(crypto.randomUUID(), new Date(), body.name);
  const saved = await getRepository().create(universe);
  return NextResponse.json({ universe: saved }, { status: 201 });
});
