# THE CREATOR

> Before existence, there was nothing.
> No time. No space. No life.
> And then, there was a Creator.

A browser-based, persistent universe simulation. The full product specification lives in [`docs/GDD.md`](docs/GDD.md).

This repository implements **MVP 1: Genesis and Cosmic Observatory** (GDD §15, §22.3) and the first part of **MVP 2: Living Planet**: life on planets, a ground-level surface view, and miracles. Later milestones (intelligent life, society and karma, the spiritual system, large-scale persistence) are not built yet, and the UI marks them as coming later.

## Life, the surface and miracles

- **Starting life.** Open **Life** in the left menu, or select a planet and use **Life on …** in its info box. Introduce any of eight species types: microbes, ocean algae, grasses, forests, fish, grazing herds, predators and sea hunters. Each one goes through preview → confirm, like every other creation. You can also ask the assistant, for example "start life on this planet" or "add fish to the oceans of Terra Nova". On a suitable world, simple microbes also appear naturally 10–30 game days after it forms.
- **Populations.** Each species grows toward the capacity its habitat allows (climate × temperature). Animals need food: grazers eat plants, predators eat grazers. Populations can decline, become endangered or die out. The simulation is deterministic and keeps running while you are away; the Creator's Report summarises what happened.
- **The surface.** Choose **Descend to the surface**, pick a spot on the planet's map (or use "Nearest coast"), and you stand on the ground or the shore. Terrain comes from the same map as the planet seen from orbit and is built in tiles around you, so you can walk or fly anywhere on the planet. Day and night follow the planet's rotation, and the weather is local. The trees, grass, herds and fish you see follow the live population numbers.
- **Moving around.** Drag to look around and scroll to zoom. W A S D, the arrow keys or the on-screen pad move you; Shift runs. **F** (or the Walk/Fly button) switches to flying, with E / Q to go up and down. **Travel** jumps to any point on the planet's map. Esc returns to orbit.
- **Miracles** (on the surface, in three groups):
  - *Blessings:* Summon rain (faster plant growth), Calm the skies, Bloom, Abundance, Heal the world (restores weak populations), Raise the fallen (brings back extinct species), and Warm / Cool the world (shifts the whole planet's temperature by 5 °C, up to ±40 °C).
  - *Wrath:* Strike lightning (can spark the first microbes on a lifeless world), Wildfire, Great flood (the sea rises), Drought (land plants grow slowly for 2 game days), Blizzard, Earthquake, Plague (animals) and Meteor strike (every population loses half). Destructive miracles never wipe a species out in one blow, but small populations can die out afterwards.
  - *Wonders:* Aurora and Rainbow. These are signs in the sky and change nothing else.
  - Every miracle is previewed and confirmed, changes the simulation (apart from the wonders), and is logged in the Creator's Report.
- **Existing saves keep working.** Life data is optional on planets, so universes created before this update load unchanged and can have life added straight away.
- **Camera.** Closing a planet's or star's info box no longer zooms out, and you can zoom right down to the surface.

## What works today

| Area | Status |
|---|---|
| Genesis opening | Short text sequence, then touch the first light. Chapter II has you establish **Space**, **Time** and **Energy & Laws**, which unlocks the Creator's Workshop. You can skip it at any point and replay it from the Genesis panel. |
| Creator dashboard | Top bar (universe age, pause/resume, 1×/4×/16× speed, save status, Creator's Report), left navigation rail, contextual inspector, collapsible assistant panel, camera controls. Laid out as described in GDD §22.4. |
| 3D cosmic scene | React Three Fiber. Seeded starfield, galactic dust and nebulae. Stars are coloured by spectral class. Planets get procedural surfaces and moons. Orbits follow the **simulation clock**, so nothing moves unless simulated time passes. Pan, zoom and rotate; click to select; the camera flies to and follows your selection; Esc returns to the overview. |
| Manual creation | The Workshop creates star systems (spectral class O–M) and planets (radius, moons, ocean coverage, continents, climate, seed). Every creation shows a server-side preview and needs confirmation. |
| Creator Assistant | Natural language goes through a typed proposal, then schema validation, rule validation, a preview, and your approval before anything executes. Proposals list their assumptions, the parts of the request that can't be met, warnings and errors. Without an AI key a **built-in rule-based assistant** is used. With `ANTHROPIC_API_KEY` set, Claude interprets requests on the server. |
| Validation | Out-of-range values and contradictions are rejected with readable messages (for example, continents on a 100%-ocean world). Unknown command types, including any attempt to edit laws, karma or souls, are refused. |
| Persistence | Server-authoritative. Every change is saved automatically. Reloading the page restores your universe, and you can load other saved universes or download a JSON save. Uses the **local development storage adapter** (see below). |
| Time | Active rate: 1 real minute = 1 game hour (×speed). Offline rate: 1 real minute = 5 game minutes. Catch-up is computed from timestamps and capped, so no browser tab needs to stay open. When you come back, the Creator's Report says honestly what changed. |

## Quick start

Requirements: Node.js ≥ 20.9 (tested on Node 22) and npm.

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:3000. Saves are written to `./.data/universes/` (gitignored).

### Environment variables

Copy `.env.example` to `.env.local`. Every variable is optional and is read **only on the server**.

| Variable | Purpose |
|---|---|
| `ANTHROPIC_API_KEY` | Enables the Claude-backed Creator Assistant. Without it, the built-in assistant is used and the game stays fully playable. |
| `CREATOR_ASSISTANT_MODEL` | Overrides the Claude model (default `claude-opus-5-6`). |
| `CREATOR_DATA_DIR` | Directory for the local storage adapter (default `./.data/universes`). |

About the Claude assistant:
- It uses structured outputs, so Claude returns data and never calls tools.
- It enables server-side refusal fallbacks (`fallbacks: "default"`).
- Effort is set to `low`, which suits a short parsing task.
- If the call fails, the built-in assistant takes over and the proposal says so.
- Claude Opus 5.6 requires 30-day data retention on the API account. If your organisation uses zero data retention, set `CREATOR_ASSISTANT_MODEL=claude-opus-5-5`.
- The assistant endpoint is rate-limited to 12 requests per minute per client.

## Browser edition (no install)

`npm run build:browser` writes a static copy of the game to `dist-browser/`
(`index.html`, `app.js`, `app.css`). It runs the same route handlers and game
logic inside the page instead of on a server, and saves universes in that
browser's localStorage. Open it from any static host; nothing else is needed.

`npm run build:pages` also copies it to the repository root (`index.html`,
`game/`, `.nojekyll`), so GitHub Pages serves the game at
https://mayureshsawant21.github.io/the-creator/. Rerun it and commit after
changing the game, or Pages keeps serving the older build.

Differences from the server edition:

- Saves stay in that one browser. Clearing site data erases them, and they do
  not move between devices.
- The Creator Assistant is always the built-in one. The Claude assistant
  needs a server so the API key never reaches the browser.
- Offline catch-up still works: time is worked out from timestamps when the
  page opens.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build and server |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint (Next.js core-web-vitals and TypeScript rules) |
| `npm test` | Vitest unit and API tests |
| `npm run check` | Typecheck, lint and tests |

## Tests

`tests/` covers the critical logic:

- **Determinism**: the same seed and inputs give identical stars, systems, planets, surface maps and starfields.
- **Clock**: active and offline rates, speed multiplier, capped catch-up, paused universes, idempotent sync, clock skew, exactly one Creator's Report per absence.
- **Commands**: schema errors are readable; contradictions are rejected; unknown or protected command types (`EDIT_KARMA`, `ALTER_UNIVERSAL_LAW`, …) are refused; execution appends events without mutating history.
- **Assistant**: the GDD's example request ("two moons, three continents, extensive oceans, tropical forests, temperate climate") becomes a valid typed proposal, with forests reported as not yet possible. Protected requests are refused, and it asks which system to use when the request is ambiguous.
- **Persistence**: save/load round trip, optimistic-concurrency conflicts, path-traversal-safe ids, per-universe locking.
- **API**: nothing is created before approval; approval executes the command stored on the server; a proposal can't be resolved twice; cancelled proposals are recorded.

The full browser flow (Genesis → Workshop → planet → assistant proposal → approve → reload) was also checked manually with Playwright in headless Chromium, on desktop and iPhone-sized viewports, with no console errors.

## Architecture

```text
app/
  page.tsx                  → GameRoot (client)
  api/universes/...         → route handlers: the only way state changes
components/
  genesis/                  → opening sequence
  dashboard/                → top bar, nav rail, panels, inspector, assistant, report
  creator/                  → Workshop form and the shared CommandReview preview
  universe/                 → React Three Fiber scene (client-only, WebGL fallback)
modules/                    → framework-free, deterministic, unit-tested game logic
  universe/                 → types, seeded RNG, clock, genesis and laws, offline sync
  cosmos/                   → star, system, planet and moon generation, surface maps, render layout
  creator/                  → typed commands (zod), rule validation, preview, execution
  assistant/                → interpreter interface, mock interpreter, Claude interpreter
  events/                   → append-only event log
  persistence/              → repository interface, file adapter, in-memory adapter, locks
lib/
  config/simulation.ts      → all balancing values (time rates, limits, budgets)
  server/                   → HTTP helpers and the load → sync → mutate → save service
  client/                   → typed API client and React state store
```

Key principles, from GDD §13.2 and §22.2:

- **Server-authoritative.** The browser renders and sends requests. Every state change goes through `lib/server/universeService.ts`, which loads the universe, syncs the clock, applies the change and saves with optimistic concurrency, all under a per-universe lock.
- **Commands are the only way to create.** Manual and AI-originated commands both go through `parseCommand`, then `validateCommandRules`, then `executeCommand`. Approving a proposal executes the command stored on the server, so the client can't swap in a different one.
- **Protected records.** There is no command type for laws, karma or souls. Laws are created only during Genesis and shown read-only.
- **Deterministic.** All generation uses seeded RNG (`modules/universe/rng.ts`), and seeds are stored with every object.
- **Honest UI.** Unfinished areas are labelled "Later". The Creator's Report only reports life that the simulation actually produced.

## Storage: local development adapter (not production)

`FileUniverseRepository` stores each universe as a JSON file, using atomic writes.

- It is **single-user, has no authentication, and is not production persistence**. Anyone who can reach the server can list and load every universe on it.
- It needs a writable, persistent filesystem. It will **not** persist on serverless hosts such as Vercel, where the filesystem is read-only or ephemeral.
- `UniverseRepository` is the seam for replacing it with PostgreSQL (Prisma or Drizzle, GDD §13.1) together with authentication and ownership checks before any public multi-user launch.

## Deployment

**Today (single instance):** run `npm run build && npm start` on any Node host with a persistent disk (a VM, or a container with a mounted volume). Set `CREATOR_DATA_DIR` to a path on that volume, and `ANTHROPIC_API_KEY` if you want Claude. Only one server process should write to a data directory, because locking is in-process.

**Public multi-user hosting (future milestone):**
1. Add a database-backed `UniverseRepository` with migrations.
2. Add authentication and per-user ownership checks.
3. Move rate limiting to a shared store.
4. Deploy to Vercel or similar, with managed PostgreSQL.
5. Configure environment variables in the host dashboard.

GitHub Pages is not suitable, because the game needs server routes.

## Assumptions and open decisions

These follow GDD §20. All of them are configurable defaults in `lib/config/simulation.ts`, not final answers:

- **Time.** Time starts when the Law of Time is established. A paused universe stays frozen while you are away (`pauseFreezesOfflineTime`). Up to 90 seconds of any gap count as active play, and the rest is offline time. Offline catch-up is capped at 30 days of real time per request.
- **Limits.** Up to 12 star systems per universe, 8 planets per system and 8 moons per planet; rocky planets of 0.3–4 Earth radii; an object budget of 160.
- **Resource cost.** The Workshop has no energy economy (open decision #7). The preview shows an honest "simulation cost" in terms of the object budget instead.
- **Physics.** Simplified and physically inspired: luminosity from radius and temperature, habitable zone from luminosity, Kepler periods, and surface gravity assuming Earth-like density. Distances in the 3D view are log-compressed.
- **Multiple universes.** Supported through the save/load panel (open decision #3 is left open for product design).
- **Licence.** Not chosen yet. Add a `LICENSE` file once the project owner decides.

## Known limitations

- There is no authentication, and storage is single-user (see above).
- Intelligent agents, civilisation, karma and the spiritual realm are not implemented. Their panels explain what is coming.
- Life is modelled as planet-wide populations per species type, not as individual creatures. The surface view draws a representative sample.
- The event log grows without bound. Fine for MVP 1, but it will need paging or archiving later.
- The built-in assistant understands a useful subset of English creation requests. Complex phrasing works better with Claude enabled.
- Only one universe is simulated at a time, in the request that loads it. There are no background jobs yet (MVP 6).
