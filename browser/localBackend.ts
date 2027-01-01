import { setRepositoryForTests } from "@/modules/persistence";
import { BrowserUniverseRepository } from "./localRepository";
import * as list from "@/app/api/universes/route";
import * as one from "@/app/api/universes/[id]/route";
import * as genesis from "@/app/api/universes/[id]/genesis/route";
import * as clock from "@/app/api/universes/[id]/clock/route";
import * as commands from "@/app/api/universes/[id]/commands/route";
import * as preview from "@/app/api/universes/[id]/commands/preview/route";
import * as assistant from "@/app/api/universes/[id]/assistant/route";
import * as proposals from "@/app/api/universes/[id]/proposals/[proposalId]/route";

/**
 * Browser edition: the same route handlers the server runs, called in the
 * page instead of over HTTP, with storage in this browser.
 */
setRepositoryForTests(new BrowserUniverseRepository());

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- each route types its own params
type Handler = (request: Request, ctx: { params: Promise<any> }) => Promise<Response>;
type RouteModule = Partial<Record<"GET" | "POST", Handler>>;

const routes: [RegExp, string[], RouteModule][] = [
  [/^\/api\/universes$/, [], list as RouteModule],
  [/^\/api\/universes\/([^/]+)$/, ["id"], one as RouteModule],
  [/^\/api\/universes\/([^/]+)\/genesis$/, ["id"], genesis as RouteModule],
  [/^\/api\/universes\/([^/]+)\/clock$/, ["id"], clock as RouteModule],
  [/^\/api\/universes\/([^/]+)\/commands$/, ["id"], commands as RouteModule],
  [/^\/api\/universes\/([^/]+)\/commands\/preview$/, ["id"], preview as RouteModule],
  [/^\/api\/universes\/([^/]+)\/assistant$/, ["id"], assistant as RouteModule],
  [/^\/api\/universes\/([^/]+)\/proposals\/([^/]+)$/, ["id", "proposalId"], proposals as RouteModule],
];

export async function localFetch(url: string, init: RequestInit = {}): Promise<Response> {
  const method = (init.method ?? "GET").toUpperCase() as "GET" | "POST";
  for (const [pattern, names, mod] of routes) {
    const match = pattern.exec(url);
    if (!match) continue;
    const handler = mod[method];
    if (!handler) return Response.json({ error: "Method not allowed." }, { status: 405 });
    const params = Object.fromEntries(names.map((n, i) => [n, decodeURIComponent(match[i + 1] ?? "")]));
    const { cache: _cache, ...rest } = init;
    void _cache;
    return handler(new Request(`https://local.invalid${url}`, rest), { params: Promise.resolve(params) });
  }
  return Response.json({ error: "Not found." }, { status: 404 });
}
