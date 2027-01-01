import { getRepository, universeLocks } from "@/modules/persistence";
import { NotFoundError } from "@/modules/persistence/repository";
import type { Universe } from "@/modules/universe/types";
import { syncUniverse } from "@/modules/universe/universe";

/**
 * Load a universe, bring its clock up to date, apply `mutate`, and persist the
 * result - all under a per-universe lock so concurrent requests can't lose
 * updates. This is the server-authoritative path for every state change.
 */
export async function withUniverse<R>(
  id: string,
  mutate: (universe: Universe, now: Date) => { universe: Universe; result: R } | Promise<{ universe: Universe; result: R }>,
): Promise<{ universe: Universe; result: R }> {
  const repo = getRepository();
  return universeLocks.run(id, async () => {
    const stored = await repo.get(id);
    if (!stored) throw new NotFoundError("Universe not found.");
    const now = new Date();
    const synced = syncUniverse(stored, now);
    const { universe, result } = await mutate(synced, now);
    const saved = await repo.save({ ...universe, updatedAt: now.toISOString() }, stored.revision);
    return { universe: saved, result };
  });
}
