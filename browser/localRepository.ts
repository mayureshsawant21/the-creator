import { ConflictError, NotFoundError, type UniverseRepository } from "@/modules/persistence/repository";
import { summarize } from "@/modules/universe/universe";
import type { Universe, UniverseSummary } from "@/modules/universe/types";

const PREFIX = "the-creator.universe.";

/**
 * Browser edition storage: each universe is a JSON entry in this browser's
 * localStorage. Falls back to memory when storage is blocked, and says so.
 */
export class BrowserUniverseRepository implements UniverseRepository {
  readonly isProductionGrade = false;
  readonly label: string;
  private memory = new Map<string, string>();
  private storage: Storage | null;

  constructor() {
    let storage: Storage | null = null;
    try {
      storage = window.localStorage;
      const probe = `${PREFIX}probe`;
      storage.setItem(probe, "1");
      storage.removeItem(probe);
    } catch {
      storage = null;
    }
    this.storage = storage;
    this.label = storage
      ? "Saved in this browser only (clearing site data erases it)"
      : "Not saved: this browser blocks storage, so the universe ends when the tab closes";
  }

  private read(id: string): string | null {
    return this.storage ? this.storage.getItem(PREFIX + id) : (this.memory.get(id) ?? null);
  }

  private write(id: string, value: string) {
    if (this.storage) this.storage.setItem(PREFIX + id, value);
    else this.memory.set(id, value);
  }

  private keys(): string[] {
    if (!this.storage) return [...this.memory.keys()];
    const ids: string[] = [];
    for (let i = 0; i < this.storage.length; i++) {
      const key = this.storage.key(i);
      if (key?.startsWith(PREFIX) && !key.endsWith("probe")) ids.push(key.slice(PREFIX.length));
    }
    return ids;
  }

  async get(id: string): Promise<Universe | null> {
    const raw = this.read(id);
    return raw ? (JSON.parse(raw) as Universe) : null;
  }

  async list(): Promise<UniverseSummary[]> {
    const out: UniverseSummary[] = [];
    for (const id of this.keys()) {
      const u = await this.get(id).catch(() => null);
      if (u) out.push(summarize(u));
    }
    return out;
  }

  async create(universe: Universe): Promise<Universe> {
    if (this.read(universe.id)) throw new ConflictError("Universe already exists.");
    this.write(universe.id, JSON.stringify(universe));
    return universe;
  }

  async save(universe: Universe, expectedRevision: number): Promise<Universe> {
    const current = await this.get(universe.id);
    if (!current) throw new NotFoundError("Universe not found.");
    if (current.revision !== expectedRevision) throw new ConflictError("Universe was modified in another tab.");
    const saved = { ...universe, revision: expectedRevision + 1 };
    this.write(universe.id, JSON.stringify(saved));
    return saved;
  }
}
