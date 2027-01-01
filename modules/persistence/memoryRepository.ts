import { summarize } from "@/modules/universe/universe";
import type { Universe, UniverseSummary } from "@/modules/universe/types";
import { ConflictError, NotFoundError, type UniverseRepository } from "./repository";

/** In-memory repository for tests. Data disappears when the process exits. */
export class MemoryUniverseRepository implements UniverseRepository {
  readonly label = "In-memory (tests only)";
  readonly isProductionGrade = false;
  private store = new Map<string, string>();

  async get(id: string): Promise<Universe | null> {
    const raw = this.store.get(id);
    return raw ? (JSON.parse(raw) as Universe) : null;
  }

  async list(): Promise<UniverseSummary[]> {
    return [...this.store.values()].map((raw) => summarize(JSON.parse(raw) as Universe));
  }

  async create(universe: Universe): Promise<Universe> {
    if (this.store.has(universe.id)) throw new ConflictError("Universe already exists.");
    this.store.set(universe.id, JSON.stringify(universe));
    return universe;
  }

  async save(universe: Universe, expectedRevision: number): Promise<Universe> {
    const current = await this.get(universe.id);
    if (!current) throw new NotFoundError("Universe not found.");
    if (current.revision !== expectedRevision) throw new ConflictError("Universe was modified by another request.");
    const saved = { ...universe, revision: expectedRevision + 1 };
    this.store.set(universe.id, JSON.stringify(saved));
    return saved;
  }
}
