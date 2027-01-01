import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { executeCommand } from "@/modules/creator/execute";
import { FileUniverseRepository } from "@/modules/persistence/fileRepository";
import { ConflictError, KeyedMutex } from "@/modules/persistence/repository";
import { createUniverse, skipGenesis } from "@/modules/universe/universe";
import { EARTHLIKE, T0 } from "./helpers";

let dir: string;
let repo: FileUniverseRepository;

beforeEach(async () => {
  dir = await mkdtemp(path.join(tmpdir(), "creator-test-"));
  repo = new FileUniverseRepository(dir);
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

describe("local development storage adapter", () => {
  it("saves a universe and loads it back identically", async () => {
    let u = skipGenesis(createUniverse("0f8fad5b-d9cb-469f-a165-70867728950e", T0), T0);
    await repo.create(u);
    const sys = executeCommand(u, { type: "CREATE_STAR_SYSTEM", name: "Vesper", seed: 4, parameters: { spectralClass: "F" } }, "creator-manual", T0);
    u = executeCommand(sys.universe, { type: "CREATE_PLANET", systemId: sys.createdId, name: "Aurel", seed: 5, parameters: EARTHLIKE }, "creator-manual", T0).universe;
    const saved = await repo.save(u, 0);
    expect(saved.revision).toBe(1);
    const loaded = await repo.get(u.id);
    expect(loaded).toEqual(saved);
    expect(loaded!.starSystems[0]!.planets[0]!.name).toBe("Aurel");
    expect((await repo.list())[0]).toMatchObject({ id: u.id, starSystemCount: 1, planetCount: 1 });
  });

  it("rejects stale writes (optimistic concurrency)", async () => {
    const u = createUniverse("7c9e6679-7425-40de-944b-e07fc1f90ae7", T0);
    await repo.create(u);
    await repo.save(u, 0);
    await expect(repo.save(u, 0)).rejects.toBeInstanceOf(ConflictError);
  });

  it("returns null for unknown or malformed ids instead of touching arbitrary paths", async () => {
    expect(await repo.get("a1b2c3d4-0000-0000-0000-000000000000")).toBeNull();
    expect(await repo.get("../../etc/passwd")).toBeNull();
  });
});

describe("keyed mutex", () => {
  it("serialises work per key so read-modify-write cycles do not interleave", async () => {
    const mutex = new KeyedMutex();
    const order: string[] = [];
    const task = (label: string, ms: number) =>
      mutex.run("k", async () => {
        order.push(`start-${label}`);
        await new Promise((r) => setTimeout(r, ms));
        order.push(`end-${label}`);
      });
    await Promise.all([task("a", 20), task("b", 1)]);
    expect(order).toEqual(["start-a", "end-a", "start-b", "end-b"]);
  });
});
