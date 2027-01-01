import path from "node:path";
import { FileUniverseRepository } from "./fileRepository";
import { KeyedMutex, type UniverseRepository } from "./repository";

let repository: UniverseRepository | null = null;

/** Server-only accessor. Today there is one adapter: local development file storage. */
export function getRepository(): UniverseRepository {
  if (!repository) {
    const dir = process.env.CREATOR_DATA_DIR ?? path.join(process.cwd(), ".data", "universes");
    repository = new FileUniverseRepository(dir);
  }
  return repository;
}

export function setRepositoryForTests(repo: UniverseRepository): void {
  repository = repo;
}

export const universeLocks = new KeyedMutex();
