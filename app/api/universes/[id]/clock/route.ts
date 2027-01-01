import { NextResponse } from "next/server";
import { z } from "zod";
import { SIMULATION_CONFIG } from "@/lib/config/simulation";
import { HttpError, handle, readJson } from "@/lib/server/http";
import { withUniverse } from "@/lib/server/universeService";
import { appendEvent } from "@/modules/events/log";
import { isValidSpeed } from "@/modules/universe/clock";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("heartbeat") }),
  z.object({ action: z.literal("pause") }),
  z.object({ action: z.literal("resume") }),
  z.object({ action: z.literal("speed"), speed: z.number() }),
]);

/** Simulation toolbar: heartbeat (keeps active-rate time), pause, resume and speed. */
export const POST = handle(async (request: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  const body = await readJson(request, Body);
  const { universe } = await withUniverse(id, (u, now) => {
    if (body.action === "heartbeat") return { universe: u, result: null };
    if (!u.genesis.established.time) throw new HttpError(409, "Time has not been established yet.");
    if (body.action === "pause" || body.action === "resume") {
      const running = body.action === "resume";
      if (u.clock.running === running) return { universe: u, result: null };
      const next = { ...u, clock: { ...u.clock, running } };
      return {
        universe: appendEvent(next, { type: running ? "SIMULATION_RESUMED" : "SIMULATION_PAUSED", category: "simulation", source: "creator-manual", message: running ? "Time resumed." : "Time was paused." }, now),
        result: null,
      };
    }
    if (!isValidSpeed(body.speed)) {
      throw new HttpError(400, `Speed must be one of ${SIMULATION_CONFIG.speedMultipliers.join(", ")}.`);
    }
    if (u.clock.speed === body.speed) return { universe: u, result: null };
    const next = { ...u, clock: { ...u.clock, speed: body.speed } };
    return {
      universe: appendEvent(next, { type: "SPEED_CHANGED", category: "simulation", source: "creator-manual", message: `Active simulation speed set to ${body.speed}×.` }, now),
      result: null,
    };
  });
  return NextResponse.json({ universe });
});
