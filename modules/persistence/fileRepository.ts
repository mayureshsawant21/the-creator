import { promises as fs } from "node:fs";
import path from "node:path";
import { summarize } from "@/modules/universe/universe";
import type { Universe, UniverseSummary } from "@/modules/universe/types";
import { ConflictError, NotFoundError, type UniverseRepository } from "./repository";

const ID_PATTERN = /^[a-zA-Z0-9-]{8,64}$/;

/**
 * LOCAL DEVELOPMENT STORAGE ADAPTER.
 * Stores each universe as a JSON file on the server's disk. Single-user, no
 * authentication, not suitable for serverless hosts with read-only or
 * ephemeral filesystems. It is NOT production or multi-user persistence;
 * replace it with a database-backed repository before a public launch.
 */
export class FileUniverseRepository implements UniverseRepository {
  readonly label = "Local development storage (single-user, not production)";
  readonly isProductionGrade = false;

  constructor(private readonly dir: string) {}

  private file(id: string): string {
    if (!ID_PATTERN.test(id)) throw new NotFoundError("Invalid universe id.");
    return path.join(this.dir, `${id}.json`);
  }

  async get(id: string): Promise<Universe | null> {
    try {
      const raw = await fs.readFile(this.file(id), "utf8");
      return JSON.parse(raw) as Universe;
    } catch (error) {
      if (error instanceof NotFoundError) return null;
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
  }

  async list(): Promise<UniverseSummary[]> {
    let names: string[];
    try {
      names = await fs.readdir(this.dir);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw error;
    }
    const summaries: UniverseSummary[] = [];
    for (const name of names) {
      if (!name.endsWith(".json")) continue;
      const universe = await this.get(name.slice(0, -5));
      if (universe) summaries.push(summarize(universe));
    }
    return summaries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async create(universe: Universe): Promise<Universe> {
    if (await this.get(universe.id)) throw new ConflictError("Universe already exists.");
    await this.write(universe);
    return universe;
  }

  async save(universe: Universe, expectedRevision: number): Promise<Universe> {
    const current = await this.get(universe.id);
    if (!current) throw new NotFoundError("Universe not found.");
    if (current.revision !== expectedRevision) throw new ConflictError("Universe was modified by another request.");
    const saved = { ...universe, revision: expectedRevision + 1 };
    await this.write(saved);
    return saved;
  }

  /** Atomic write: write a temp file then rename, so a crash never leaves a half-written save. */
  private async write(universe: Universe): Promise<void> {
    await fs.mkdir(this.dir, { recursive: true });
    const target = this.file(universe.id);
    const temp = `${target}.${process.pid}.${Date.now()}.tmp`;
    await fs.writeFile(temp, JSON.stringify(universe), "utf8");
    await fs.rename(temp, target);
  }
}
