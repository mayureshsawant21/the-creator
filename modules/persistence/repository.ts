import type { Universe, UniverseSummary } from "@/modules/universe/types";

/**
 * Persistence boundary. The game logic only talks to this interface so the
 * local development adapter can later be replaced by PostgreSQL (GDD §13)
 * without touching simulation code.
 */
export interface UniverseRepository {
  /** Human-readable label shown in the UI so storage is never misrepresented. */
  readonly label: string;
  readonly isProductionGrade: boolean;
  get(id: string): Promise<Universe | null>;
  list(): Promise<UniverseSummary[]>;
  /** Insert a new universe; fails if the id exists. */
  create(universe: Universe): Promise<Universe>;
  /**
   * Save with optimistic concurrency: fails with ConflictError unless the
   * stored revision equals `expectedRevision`. Returns the saved universe
   * with its revision incremented.
   */
  save(universe: Universe, expectedRevision: number): Promise<Universe>;
}

export class ConflictError extends Error {}
export class NotFoundError extends Error {}

/** Serialise async work per key so concurrent requests can't interleave read-modify-write cycles. */
export class KeyedMutex {
  private tails = new Map<string, Promise<unknown>>();

  async run<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const previous = this.tails.get(key) ?? Promise.resolve();
    const current = previous.then(fn, fn);
    const tail = current.catch(() => undefined);
    this.tails.set(key, tail);
    try {
      return await current;
    } finally {
      if (this.tails.get(key) === tail) this.tails.delete(key);
    }
  }
}
