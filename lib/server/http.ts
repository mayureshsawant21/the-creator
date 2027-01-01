import { NextResponse } from "next/server";
import { ZodError, type ZodType } from "zod";
import { CommandRejectedError } from "@/modules/creator/execute";
import { ConflictError, NotFoundError } from "@/modules/persistence/repository";
import { GenesisError } from "@/modules/universe/universe";

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly details?: string[],
  ) {
    super(message);
  }
}

export async function readJson<T>(request: Request, schema: ZodType<T>): Promise<T> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new HttpError(400, "Request body must be valid JSON.");
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    throw new HttpError(400, "Invalid request.", parsed.error.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`));
  }
  return parsed.data;
}

/** Wrap a route handler so known errors map to clear JSON responses. */
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (error) {
      if (error instanceof HttpError) return NextResponse.json({ error: error.message, details: error.details ?? [] }, { status: error.status });
      if (error instanceof CommandRejectedError) return NextResponse.json({ error: "The command was rejected.", details: error.errors }, { status: 422 });
      if (error instanceof GenesisError) return NextResponse.json({ error: error.message, details: [] }, { status: 409 });
      if (error instanceof NotFoundError) return NextResponse.json({ error: "Universe not found.", details: [] }, { status: 404 });
      if (error instanceof ConflictError) return NextResponse.json({ error: "The universe changed in another request. Please retry.", details: [] }, { status: 409 });
      if (error instanceof ZodError) return NextResponse.json({ error: "Invalid data.", details: error.issues.map((i) => i.message) }, { status: 400 });
      console.error("[api] unexpected error", error);
      return NextResponse.json({ error: "Something went wrong on the server.", details: [] }, { status: 500 });
    }
  };
}

/** Very small fixed-window rate limiter (per process). Adequate for local development. */
export function createRateLimiter(limit: number, windowMs: number) {
  const hits = new Map<string, { count: number; reset: number }>();
  return (key: string): boolean => {
    const now = Date.now();
    const entry = hits.get(key);
    if (!entry || entry.reset <= now) {
      hits.set(key, { count: 1, reset: now + windowMs });
      return true;
    }
    entry.count += 1;
    return entry.count <= limit;
  };
}

export function clientKey(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
}
