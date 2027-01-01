# THE CREATOR
## Game Design Document (GDD) & Technical Build Blueprint
**Version:** 1.1  
**Date:** 1 January 2027  
**Product type:** Browser-based, single-player, persistent God / universe simulation  
**Primary purpose:** Master specification and implementation handoff for Claude and GitHub

---

# 1. Executive Summary

**THE CREATOR** is a browser-based God simulator in which the player begins in absolute nothingness and gradually creates existence: physical laws, space, time, galaxies, stars, planets, ecosystems, species, intelligence and civilisations.

The player is the Creator, but is not the author of every living being's choices. Once life exists, beings act according to their capabilities, needs, memories, personalities, environments and relationships. Their decisions create consequences. A universal karma system operates independently of the Creator.

The universe persists when the player is offline. It advances at a reduced simulation rate and reports meaningful developments when the player returns.

The game combines:
- A navigable 3D cosmic and planetary experience.
- Manual creation tools and a natural-language AI Creator Assistant.
- Procedural generation and deterministic simulation.
- AI-driven agents for selected intelligent beings.
- Biological and ecological simulation.
- A universal karma and spiritual / afterlife system.
- Persistent world state and historical records.

**Core design promise:** The Creator creates the conditions of existence. Life makes its choices. Universal laws govern consequences.

This is an ambitious long-term project. The first release must be a small, polished, playable vertical slice rather than an attempt to simulate an entire universe at full fidelity.

---

# 2. Product Vision and Pillars

## 2.1 Vision

Create a living, evolving universe that feels independent of the player. The player should be able to zoom from cosmic scale to an individual life, create worlds, observe life, and understand how decisions ripple through relationships, societies, ecosystems and generations.

## 2.2 Design pillars

1. **Creator, not puppeteer:** The player creates and influences the world but does not routinely control every individual's decisions.
2. **Autonomous life:** Agents act based on needs, goals, knowledge, personality and circumstances.
3. **Consequences over scores:** Karma is a contextual consequence system, not a simple good-versus-evil points meter.
4. **A living world:** The simulation continues at a reduced rate while the player is offline.
5. **Emergence:** Civilisations, cultures, beliefs, relationships and histories arise from simulation rather than fixed story scripts.
6. **Readable complexity:** The player can inspect why an event occurred through timelines, reports and causal explanations.
7. **Scalable simulation:** Detail is simulated at different levels depending on relevance and computational budget.

---

# 3. Target Platform and Experience

## 3.1 Platform

- Primary: modern desktop web browsers.
- Secondary: tablets and mobile browsers with simplified controls.
- Distribution: web application hosted publicly, with source code in GitHub.
- Initial mode: single-player, one persistent universe per player.
- Multiplayer is out of scope for the initial versions.

## 3.2 Visual direction

**Hybrid 3D**
- Physical universe: realistic, cinematic, physically inspired rendering.
- Creator interface: dark cosmic observatory with restrained holographic styling.
- Spiritual dimensions: stylised, ethereal and visually distinct.
- UI: minimal, legible, responsive and not obstructive.

## 3.3 Camera hierarchy

The intended navigation hierarchy is:
1. Universe / multiverse overview.
2. Galaxy.
3. Star system.
4. Planet.
5. Continent / region.
6. Local environment.
7. Individual character or organism.

The first playable release does not need all levels. It should implement a convincing cosmic view, one generated planet, and a basic surface / region view.

---

# 4. Core Gameplay Loop

1. **Observe** the current state of existence.
2. **Create** or modify permitted physical structures and environments.
3. **Establish conditions** for life or directly introduce a species.
4. **Advance time** and allow systems to evolve.
5. **Observe outcomes** across individuals, ecosystems and societies.
6. **Investigate events** through character histories, relationships and causal records.
7. **Intervene** through manifestation, communication or environmental events, without rewriting karma.
8. **Return later** to review offline developments.

The game should remain interesting even when the player chooses to observe rather than intervene.

---

# 5. Canonical Universe Rules

These rules are the game's current design constitution. They are game-world rules, not claims about real-world metaphysics.

## 5.1 Creation and existence

- The game begins in absolute nothingness: no physical space, time, matter, life or existing universe.
- The Creator discovers and unlocks creation powers through the Genesis sequence.
- The Creator can establish physical laws and generate physical universes, galaxies, star systems, planets and environments.
- Spiritual dimensions are part of the game's metaphysical architecture and are not ordinary physical planets.

## 5.2 Free will

- Intelligent beings make their own decisions within their cognitive capabilities and circumstances.
- Agents are not pre-scripted to follow a fixed destiny.
- The Creator may influence circumstances, communicate or manifest, but cannot force belief, love, worship, forgiveness or a particular decision.
- An agent's choices are shaped by knowledge, needs, memory, personality, social context and environment.

## 5.3 Universal karma

**Karma is independent of the Creator.** The Creator cannot arbitrarily erase, edit or selectively override an individual's karmic record.

Karma is not a simple numeric morality score. It evaluates:
- Intention and degree of awareness.
- Action and omission where relevant.
- Foreseeable and actual consequences.
- Harm and benefit to affected beings.
- Capacity, knowledge and available alternatives.
- Accountability, repair and genuine corrective action.
- Relevant context, coercion, accident and uncertainty.

Important fairness rules:
- Suffering is not proof of guilt or bad karma.
- Natural disasters, accidents and environmental conditions can cause suffering independently of moral action.
- Wealth, status, popularity, species and religious affiliation do not automatically determine karmic outcome.
- A harmful act committed knowingly is not equivalent to an accident.
- Genuine repentance and repair can affect future karmic assessment, but do not magically erase history.
- Karma should not punish a being for lacking cognitive abilities it never possessed.

The engine should maintain an auditable causal record and avoid arbitrary or unexplained judgement.

## 5.4 Mortality

- Living organisms have lifecycles appropriate to their species.
- Death ends the biological life of the body.
- The physical body returns to the material ecosystem through decomposition and other natural processes.
- For beings eligible for the game's spiritual system, death triggers a soul-transition event.

## 5.5 Life and evolution

Two creation routes exist:
1. **Natural emergence and evolution:** The Creator establishes physical and environmental conditions; life may emerge through simulated natural processes.
2. **Direct creation:** The Creator may introduce a species or organism through a creation tool.

Once introduced, created species are subject to biological and ecological rules. The Creator cannot guarantee survival without changing the environment or intervening through permitted means.

Evolution is not a predetermined ladder and does not guarantee human-like intelligence.

## 5.6 Intelligence

Intelligence evolves naturally and is not exclusive to humans. Other species may develop advanced cognition, communication, social complexity and potentially civilisation.

Suggested descriptive tiers:
- Instinctive behaviour.
- Learning and memory.
- Advanced problem-solving and communication.
- Self-awareness and abstract thought.
- Civilisational intelligence.

These are simulation categories, not a guaranteed progression sequence. Different species can develop different cognitive strengths.

## 5.7 Divine presence

- The Creator is invisible by default.
- The Creator may manifest in different forms, communicate with selected individuals, or perform extraordinary events.
- Inhabitants interpret experiences independently; a manifestation does not force belief or worship.
- Divine intervention does not erase karmic accountability.
- The AI assistant cannot impersonate the Creator or rewrite universal laws.

## 5.8 Persistent time

- The universe continues while the player is offline.
- Offline simulation advances at a reduced rate.
- Suggested initial time rates are configurable, not immutable:
  - Active mode: 1 real minute = 1 game hour.
  - Offline mode: 1 real minute = 5 game minutes.
- The engine must use elapsed timestamps and deterministic catch-up processing rather than relying on a continuously running browser tab.
- Offline catch-up must be bounded, efficient and reproducible.

## 5.9 Afterlife: hybrid system

The game's afterlife combines transition, judgement, spiritual realms, rebirth and salvation.

Proposed sequence:
1. Physical death.
2. Transition Realm.
3. Universal Karmic Judgement.
4. Destination assignment.
5. Rebirth or continued spiritual progression.
6. Potential final liberation (Moksha / Salvation).

Four spiritual destinations:
- **Realm of Peace:** a state of peace and spiritual development; not necessarily final liberation.
- **Realm of Reflection:** a place of understanding actions, consequences and opportunities for moral learning; not a place of arbitrary torture.
- **Realm of Rebirth:** souls return to material existence according to the game's karmic and spiritual rules.
- **Realm of Salvation (Moksha):** liberation from the cycle of rebirth.

Remembrance of the Creator is spiritually meaningful but does not automatically guarantee salvation. Worship without moral transformation is not a shortcut. Compassionate beings who never consciously know the Creator must still be evaluated fairly.

Rebirth:
- A new body, identity, family and environment are generated.
- Explicit autobiographical memories generally do not transfer.
- The design may allow limited carry-over of tendencies or dispositions, but these must be defined carefully and not used as an unfair deterministic punishment.
- Salvation ends the rebirth cycle.

**Implementation note:** The afterlife is a game mechanic. The precise judgement formula and destination thresholds must be configurable and transparent to the player through a codex, while the Creator cannot edit an individual's result.

---

# 6. Genesis and Progression

## 6.1 Opening sequence

The game begins with a black screen and absolute nothingness. A point of light appears. The player discovers the first creative power.

Suggested opening text:
> Before existence, there was nothing.  
> No time. No space. No life.  
> And then, there was a Creator.

Avoid a long unskippable cinematic. Provide an accessibility option to skip or replay it.

## 6.2 Genesis chapters

1. **Nothingness:** discover creative power.
2. **First Creation:** establish space, time, energy and fundamental physical laws.
3. **Creator's Workshop:** unlock the cosmic creation interface.
4. **Worlds of Possibility:** generate galaxies, stars, planets and dimensions.
5. **Birth of Life:** create conditions for life or introduce species.
6. **Emergence of Intelligence:** observe naturally evolving cognition and possible civilisations.

Progression should unlock tools and explain systems, but should not prevent experienced players from using a sandbox mode after the tutorial.

---

# 7. Creator Powers and Interaction

## 7.1 Primary Creator modes

- Creation Mode.
- World Mode.
- Life Mode.
- Civilisation Mode.
- Observation Mode.
- Spiritual Mode.

## 7.2 Creator powers

- Create physical structures and environments.
- Generate or edit planets within physical constraints.
- Introduce species.
- Observe individuals and populations.
- Manifest in the physical world.
- Communicate with individuals.
- Create extraordinary events / miracles.
- Protect against an immediate danger.
- Review history and timelines.

Interventions must be logged. They must not silently modify karma or rewrite past actions.

## 7.3 AI Creator Assistant

The player can use natural-language instructions, such as:
> Create a planet with two moons, three continents, extensive oceans, tropical forests and a temperate climate.

The assistant must:
1. Interpret the request.
2. Convert it into structured parameters.
3. Validate physical and simulation constraints.
4. Identify contradictions and explain them.
5. Present a preview and estimated resource cost.
6. Ask for confirmation for consequential actions.
7. Execute only through authorised game APIs.
8. Report what was created and what could not be satisfied.

### AI permissions

- Level 1: read-only observation and explanation.
- Level 2: prepare and preview proposed changes.
- Level 3: execute an approved action.

The AI must never directly write to protected karma, soul, judgement or universal-law records. Those are controlled by deterministic backend services.

---

# 8. Main Dashboard and UI

## 8.1 Main navigation

- Observatory.
- Genesis.
- Worlds.
- Life.
- Civilisation.
- Universal Laws.
- Spiritual Realm.
- Settings / Save.

## 8.2 Main dashboard information

- Universe age.
- Number of galaxies, stars and planets discovered/generated.
- Population by species.
- Number of active civilisations.
- Current simulation mode and speed.
- Recent major events.
- Notifications and Creator's Report.
- Current location / camera scale.

## 8.3 Individual observation screen

When selecting a character, show:
- Identity and species.
- Age and life stage.
- Location and occupation / role.
- Needs and emotional state.
- Personality traits.
- Family and relationships.
- Goals and current plans.
- Memories and important experiences.
- Life timeline.
- Karmic history with causal explanations.
- Spiritual status, if applicable.

Do not reveal inaccessible private thoughts as objective facts unless the game's observation mode explicitly provides that capability. Distinguish observed behaviour, remembered events and AI-generated interpretation.

## 8.4 Camera and navigation

- Smooth zoom and pan.
- Scale-aware level of detail.
- Clickable entities and locations.
- Breadcrumbs showing current location.
- Return-to-overview control.
- Keyboard and mouse support.
- Touch gestures on mobile.

---

# 9. Simulation Systems

## 9.1 Cosmic simulation

Responsibilities:
- Generate galaxies and star systems procedurally.
- Generate stars, planets, moons and other celestial objects.
- Store deterministic seeds and generation parameters.
- Use simplified physics appropriate to gameplay rather than attempting a full scientific universe simulation.

## 9.2 Planetary simulation

Responsibilities:
- Terrain, elevation and geology.
- Atmosphere and climate.
- Oceans and freshwater.
- Seasons and weather.
- Natural disasters.
- Resource distribution.
- Habitat suitability.

Use approximations and simulation scales suitable for a game. Full fluid dynamics or global climate modelling is out of scope.

## 9.3 Biological simulation

Responsibilities:
- Species traits and adaptations.
- Population growth and decline.
- Reproduction and lifecycle.
- Food webs and ecological dependencies.
- Migration and habitat use.
- Competition and predation.
- Disease and environmental pressures, at an appropriate abstraction level.
- Extinction and speciation as long-term possibilities.

## 9.4 Intelligence simulation

Intelligence is an emergent trait influenced by:
- Heritable characteristics.
- Learning and memory.
- Environmental challenges.
- Social structures.
- Communication.
- Tool use and cultural transmission.

Do not hardcode a path where every intelligent species becomes human-like.

## 9.5 AI life agents

Each important intelligent character should have:
- Unique ID and identity.
- Species and biological profile.
- Personality traits.
- Needs and motivations.
- Beliefs and knowledge.
- Goals and plans.
- Memory store.
- Relationships.
- Emotional state.
- Current context and location.
- Decision history.

### Agent decision cycle

1. Read current state and needs.
2. Retrieve relevant memories.
3. Evaluate available actions.
4. Select an action based on personality, goals, knowledge and constraints.
5. Execute the action in the simulation.
6. Record outcomes and update memory.
7. Update relationships and emotional state where relevant.

### Agent tiers for performance

- **Tier 0 – Background population:** aggregate statistical simulation; no individual LLM.
- **Tier 1 – Named / nearby agents:** individual state, rules-based decisions and selective memory.
- **Tier 2 – Important agents:** richer memory, planning and occasional LLM-assisted dialogue or complex decisions.
- **Tier 3 – Focus agents:** detailed simulation while the player actively observes them.

LLMs should not be called for every routine action. Use deterministic rules, utility scoring, finite-state machines and scheduled decisions for most behaviour. LLM calls should be selective, cached where appropriate, and never be the sole authority for state changes.

## 9.6 Emotion system

Suggested emotional dimensions:
- Happiness / contentment.
- Sadness.
- Fear.
- Anger.
- Affection / love.
- Trust.
- Jealousy.
- Hope.
- Shame / guilt.
- Curiosity.

Emotions should be contextual and dynamic, not fixed labels. Avoid treating emotion values as universal clinical measurements.

## 9.7 Relationships and social simulation

Support:
- Family and kinship.
- Friendship.
- Romantic relationships where age-appropriate.
- Cooperation and rivalry.
- Trust and betrayal.
- Community membership.
- Social reputation.
- Cultural and intergenerational influence.

Relationships must change through interactions and memories, not only through scripted events.

## 9.8 Civilisation simulation

Possible emergent systems:
- Language and communication.
- Culture and traditions.
- Beliefs and religions.
- Agriculture and settlements.
- Technology and science.
- Trade and economies.
- Leadership and governance.
- Cooperation, conflict and diplomacy.
- Migration and discovery.
- Rise, transformation and collapse of societies.

Civilisations should not all follow the same progression or timeline.

---

# 10. Karma Engine Specification

## 10.1 Purpose

The Karma Engine records morally relevant actions and evaluates consequences under the universal laws. It must be independent from Creator powers and LLM discretion.

## 10.2 Action record

Each morally relevant event should record:
- Event ID.
- Actor ID.
- Affected entity IDs.
- Timestamp and simulation location.
- Action category.
- Intent / awareness estimate and evidence.
- Available knowledge and alternatives.
- Degree of coercion or accident.
- Direct and indirect consequences.
- Foreseeability.
- Harm / benefit.
- Attempted repair or restitution.
- Evidence and confidence.
- Source system and audit history.

## 10.3 Evaluation principles

- Do not reduce morality to a single score.
- Separate intent, action, outcome and repair.
- Account for capacity and knowledge.
- Distinguish accidental harm from deliberate harm.
- Account for uncertainty and unintended consequences.
- Avoid double-counting the same event.
- Preserve historical records; corrections should be append-only and auditable.
- Do not infer guilt from poverty, illness, disability, disaster or suffering.
- Do not equate social success with moral worth.

## 10.4 Karma and consequences

Karmic consequences can be:
- Immediate or delayed.
- Direct or indirect.
- Personal, relational or social.
- Material or spiritual, according to the game's rules.

Not every consequence must be a punishment or reward. The world also contains morally neutral chance, natural processes and other agents' choices.

## 10.5 Protected authority

Only the Karma Engine can create and evaluate karmic records. The Creator UI and AI Assistant may read permitted summaries but cannot edit or delete records.

---

# 11. Spiritual and Afterlife Engine

## 11.1 Death flow

Death event → body lifecycle / decomposition → soul transition → karmic evaluation → spiritual destination → rebirth or liberation.

## 11.2 Soul record

- Soul ID.
- Current / previous embodiment references.
- Life history references.
- Karmic event references.
- Spiritual development history.
- Current realm.
- Rebirth eligibility / state.
- Salvation state.

## 11.3 Judgement dimensions

The engine evaluates:
- Intention.
- Actions.
- Consequences.
- Compassion and treatment of other beings.
- Accountability and repair.
- Awareness and capacity.
- Spiritual development and genuine remembrance.

The weights and thresholds must be configurable for development and testing. They must not be editable by the player during normal gameplay.

## 11.4 Realms

1. Realm of Peace.
2. Realm of Reflection.
3. Realm of Rebirth.
4. Realm of Salvation / Moksha.

Define clear transitions, eligibility conditions and safeguards against impossible loops. The system should provide an explanation of the factors behind a result without exposing hidden implementation secrets or pretending that a simplistic score is absolute moral truth.

## 11.5 Rebirth

Generate a new embodiment using:
- Available species and worlds.
- Environmental suitability.
- Karmic and spiritual rules.
- Population and ecological constraints.
- Randomness controlled by a reproducible seed.

Do not make rebirth a simplistic punishment mechanism. New lives must have independent agency and meaningful opportunities.

---

# 12. Persistent Universe and Offline Simulation

## 12.1 Time model

Maintain:
- Real-world UTC timestamp of last update.
- Universe simulation timestamp.
- Active / offline time multiplier.
- Simulation version.
- Last processed event ID / tick.

Suggested initial rates:
- Active: 1 real minute = 1 game hour.
- Offline: 1 real minute = 5 game minutes.

Expose rates as configuration.

## 12.2 Offline catch-up

On return:
1. Read last persisted timestamp.
2. Calculate elapsed real time.
3. Apply offline multiplier.
4. Process scheduled simulation ticks / events.
5. Use aggregate simulation for distant populations.
6. Process important character and ecosystem events.
7. Persist new state and event log.
8. Generate Creator's Report.

Never depend on a browser tab staying open. Use backend jobs or deterministic catch-up on demand.

## 12.3 Performance safeguards

- Cap catch-up work per request and continue in background jobs.
- Use aggregate populations for distant / unobserved regions.
- Use detail simulation only where relevant.
- Prevent uncontrolled population explosion.
- Use event queues and batching.
- Use idempotent processing so retrying a job does not duplicate births, deaths or events.
- Record simulation version to handle future updates safely.

---

# 13. Technical Architecture

## 13.1 Recommended stack

For the first playable web release:

| Layer | Recommended technology |
|---|---|
| Frontend | Next.js + React + TypeScript |
| 3D | Three.js via React Three Fiber |
| UI | Tailwind CSS or a consistent component library |
| Backend | Next.js server routes initially, or a separate Node.js service |
| Database | PostgreSQL |
| ORM | Prisma or Drizzle |
| Background jobs | A queue such as BullMQ with Redis, when needed |
| Real-time updates | WebSockets or Server-Sent Events, when needed |
| AI | Provider-agnostic LLM adapter |
| Memory search | Optional pgvector / vector database in later stages |
| Testing | Vitest / Playwright |
| Hosting | Vercel or equivalent frontend hosting; managed PostgreSQL and worker hosting |
| Source control | GitHub |

Use exact dependency versions and commit a lockfile. Do not add infrastructure that the current milestone does not need.

## 13.2 Architecture principles

- TypeScript across frontend and backend.
- Separate rendering from simulation state.
- Keep core simulation logic deterministic and testable.
- Use server-authoritative state for persistent worlds.
- Use typed schemas and runtime validation for all AI-generated commands.
- Keep AI provider credentials server-side only.
- Use migrations for database changes.
- Use environment variables and an `.env.example`; never commit secrets.
- Build modular boundaries before introducing microservices.
- Store generation seeds and event history for reproducibility.

## 13.3 Proposed modules

- `universe`: universe state, genesis and time.
- `cosmos`: galaxies, stars, systems and planets.
- `world`: terrain, climate and regions.
- `biology`: species, populations and ecosystems.
- `agents`: characters, needs, memory and decisions.
- `society`: relationships and civilisations.
- `karma`: action records and karmic evaluation.
- `spiritual`: souls, realms, judgement and rebirth.
- `creator`: powers, permissions and interventions.
- `assistant`: natural-language parsing and action proposals.
- `events`: event queue, history and reports.
- `persistence`: repositories and migrations.

## 13.4 Conceptual data entities

- User
- Universe
- UniverseLaw
- SimulationClock
- Galaxy
- StarSystem
- CelestialBody
- Planet
- Region
- Species
- Population
- Individual
- AgentMemory
- Relationship
- ActionEvent
- KarmicRecord
- Soul
- SpiritualTransition
- Civilisation
- HistoricalEvent
- CreatorIntervention
- AssistantProposal

Use stable IDs and references. Avoid storing an entire universe as one giant JSON object. Use relational tables for core entities and JSON fields for flexible traits where appropriate.

---

# 14. AI Creator Assistant Architecture

## 14.1 Command pipeline

Natural-language input → intent parser → typed action proposal → schema validation → rule validation → preview → player confirmation → authorised execution → event log → response.

## 14.2 Example typed command

```ts
type CreatorCommand =
  | {
      type: "CREATE_PLANET";
      name: string;
      seed: number;
      parameters: {
        radius: number;
        moonCount: number;
        oceanCoverage: number;
        continentCount: number;
        climateProfile: string;
      };
    }
  | {
      type: "INTRODUCE_SPECIES";
      planetId: string;
      speciesTemplateId: string;
      population: number;
    }
  | {
      type: "MANIFEST";
      targetLocationId: string;
      manifestationType: string;
    };
```

The server must validate every command. The AI must not be able to invent arbitrary tool names, SQL, code execution or direct database writes.

## 14.3 AI failure handling

- If a request is ambiguous, ask a concise clarification.
- If parameters are impossible, explain why and suggest valid alternatives.
- If the AI service is unavailable, manual controls must continue working.
- Never claim an action succeeded until the server confirms it.
- Keep an audit record of proposals and approved executions.

---

# 15. MVP Scope: Build the Smallest Playable Game First

The full vision is far larger than a first release. The initial MVP should prove the core experience, not attempt to implement every system.

## MVP 1 — Genesis and Cosmic Observatory

Required:
- Responsive browser app.
- Dark cosmic visual identity.
- Opening Genesis sequence.
- Creator dashboard.
- 3D cosmic scene with stars and nebula visuals.
- Basic camera controls.
- Create one star system and one planet from structured controls.
- Save and reload universe state.
- Basic simulation clock.
- AI Assistant that proposes a planet creation command and waits for confirmation.

Not required:
- Full galaxies with billions of simulated stars.
- Realistic astrophysics.
- Humans, karma or afterlife.
- LLM-driven autonomous civilisation.

## MVP 2 — Living Planet

Add:
- One explorable planet.
- Procedural terrain and basic environment.
- Day / night and simple weather.
- Basic plant and animal species.
- Population, food and reproduction simulation.
- Species inspection and world reports.

## MVP 3 — Intelligent Life

Add:
- Named individual agents.
- Needs, goals, emotions and memory.
- Relationships and families.
- Rule-based decision engine.
- Optional LLM dialogue and complex decision support.
- Character observation screen.

## MVP 4 — Society and Karma

Add:
- Communities and early civilisation.
- Social actions and consequences.
- Karmic event ledger.
- Contextual karmic evaluation.
- Character history and audit interface.

## MVP 5 — Spiritual System

Add:
- Death and soul transition.
- Four spiritual realms.
- Judgement rules.
- Rebirth.
- Salvation.
- Spiritual observation interface.

## MVP 6 — Persistent Universe

Add:
- Offline catch-up jobs.
- Background population simulation.
- Creator's Report.
- Multi-planet and multi-civilisation scaling.
- Performance and data integrity improvements.

---

# 16. Non-Functional Requirements

## Performance
- The initial dashboard should load quickly on a typical modern desktop connection.
- 3D rendering should degrade gracefully on weaker devices.
- Use level of detail, instancing, culling and lazy loading.
- Avoid loading all generated universe objects into the browser.

## Reliability
- Autosave important state changes.
- Use transactional writes for consequential events.
- Make background jobs idempotent.
- Recover safely after refresh or server restart.

## Security
- Authenticate users before accessing private saved universes.
- Enforce server-side ownership checks.
- Keep API keys on the server.
- Validate all inputs.
- Rate-limit AI endpoints.
- Prevent prompt injection from being treated as system authority.
- Do not expose private agent memories to unauthorised users.

## Accessibility
- Keyboard navigation for essential controls.
- Readable text and contrast.
- Reduced-motion option.
- Captions / text alternatives for important audio events.
- Responsive layouts.

## Observability
- Structured server logs.
- Error tracking.
- Simulation tick metrics.
- AI usage and cost metrics.
- Event-processing failure reporting.

---

# 17. Testing and Acceptance Criteria

## MVP 1 acceptance checklist

- [ ] User can open the game in a browser.
- [ ] Genesis opening sequence displays and can be skipped.
- [ ] Dashboard navigation works.
- [ ] Cosmic scene renders without fatal console errors.
- [ ] Camera pan and zoom work.
- [ ] User can create a star system / planet using manual controls.
- [ ] AI assistant can translate a supported request into a typed proposal.
- [ ] User must approve a creation before execution.
- [ ] Invalid parameters are rejected with understandable messages.
- [ ] Universe state persists after refresh.
- [ ] A saved universe can be loaded again.
- [ ] No secret keys are exposed in client bundles.
- [ ] Basic automated tests pass.
- [ ] README explains local setup and deployment.

## Simulation tests

- Same seed and same inputs should produce reproducible procedural results.
- A repeated background job must not duplicate events.
- Karma records cannot be edited through Creator or AI APIs.
- The Creator cannot bypass protected universal-law checks.
- Accidental harm and intentional harm must not be treated identically.
- Suffering alone must never be used as evidence of wrongdoing.
- Agents must be able to choose actions other than worshipping or obeying the Creator.

---

# 18. GitHub Repository and Deployment Plan

Suggested repository name: `the-creator`

Suggested structure:

```text
the-creator/
├── app/
│   ├── page.tsx
│   ├── dashboard/
│   └── api/
├── components/
│   ├── dashboard/
│   ├── creator/
│   ├── universe/
│   └── ui/
├── modules/
│   ├── universe/
│   ├── cosmos/
│   ├── world/
│   ├── biology/
│   ├── agents/
│   ├── society/
│   ├── karma/
│   ├── spiritual/
│   └── assistant/
├── lib/
│   ├── database/
│   ├── validation/
│   └── config/
├── prisma/
│   └── schema.prisma
├── public/
│   ├── images/
│   └── audio/
├── tests/
├── docs/
│   └── GDD.md
├── .env.example
├── .gitignore
├── package.json
├── README.md
└── LICENSE
```

The exact structure can evolve, but keep modules separated and avoid building a monolithic component.

## Deployment approach

1. Create a GitHub repository.
2. Commit the working application and README.
3. Connect the repository to a web hosting provider.
4. Configure environment variables in the hosting dashboard.
5. Provision managed PostgreSQL when persistence is introduced.
6. Run database migrations.
7. Deploy and test the public URL.
8. Keep API secrets out of GitHub.

A static GitHub Pages deployment is suitable only for a frontend-only prototype. A persistent universe, authentication, server-side AI and background simulation require backend hosting and a database.

---

# 19. Build Instructions for Claude

Use the following as the project-level instruction when asking Claude to implement this GDD.

## Claude implementation prompt

You are the lead full-stack engineer and technical architect for THE CREATOR, a browser-based God and universe simulation game.

Treat this GDD as the product specification. Build the game incrementally, starting with MVP 1 only.

Engineering requirements:

1. Use Next.js, React, TypeScript and Three.js / React Three Fiber.
2. Create a polished, responsive, dark cosmic interface.
3. Implement the Genesis opening experience and Creator dashboard.
4. Build a navigable cosmic scene with camera pan and zoom.
5. Implement manual creation of a basic star system and planet.
6. Build a typed, validated AI command proposal pipeline. If no AI API key is configured, provide a functional mock assistant so the app remains usable.
7. Require user confirmation before executing creation commands.
8. Persist universe state. If a database is not configured, implement a clearly labelled local development adapter; do not pretend it is multi-user or production persistence.
9. Keep the architecture modular and ready for future biological, agent, karma and spiritual systems.
10. Do not implement fake buttons or claim unfinished functionality works.
11. Include loading, empty, error and success states.
12. Include automated tests for critical logic.
13. Include a complete README with setup, environment variables, testing and deployment instructions.
14. Never expose API keys or secrets in browser code.
15. Do not attempt to build the full universe in one response or one commit.

Working method:

- First inspect the existing repository before changing anything.
- If no project exists, scaffold it.
- Present a concise implementation plan.
- Implement one milestone at a time.
- Run type checks, linting and tests.
- Fix errors before declaring the milestone complete.
- Summarise files created, features implemented, commands run and known limitations.
- Do not silently replace the product vision with a generic dashboard or static mockup.
- Keep the project runnable after every milestone.

Start with MVP 1. Do not proceed to MVP 2 until MVP 1 acceptance criteria are met.

---

# 20. Open Design Decisions

These are intentionally not fixed yet and should be decided before the relevant implementation stage:

1. Exact universe generation scale and limits.
2. Final active and offline time multipliers.
3. Whether the player can create multiple independent universes.
4. Detailed species editor and biological trait model.
5. Exact karmic evaluation formula and transparent explanation system.
6. Exact spiritual transition and rebirth eligibility rules.
7. Whether the Creator's Workshop has resource or energy constraints.
8. AI provider, model and budget limits.
9. Account system and universe ownership / backup policy.
10. Mobile-specific interaction design.

Do not invent irreversible answers to these decisions. Use configurable defaults and document assumptions.

---

# 21. Final Product Definition

THE CREATOR is not intended to be a conventional city builder or a game in which every character exists to obey the player.

It is a persistent, AI-assisted universe simulator.

The player creates existence, establishes the conditions of life and observes what emerges. Living beings develop their own identities, relationships, beliefs, ambitions and histories. Their actions create consequences under universal laws that the Creator cannot arbitrarily override.

The universe continues evolving when the player is away.

**The Creator creates existence. Life creates its own story. Karma governs consequences.**

---

# 22. Consolidated Design Decisions and Assistant Recommendations

This section consolidates the design decisions already made in conversation and the recommendations that should guide implementation. It is part of the GDD and should be treated as the current working baseline.

## 22.1 Confirmed player decisions

The following choices were explicitly selected:

| Area | Confirmed decision |
|---|---|
| Platform | Web-based game |
| Universe starting scale | Cosmic / multiverse-capable |
| Initial human population | Zero |
| Initial animal and microorganism population | Zero |
| Karma | Universal, independent of Creator |
| Afterlife | Hybrid system: transition, judgement, realms, rebirth and salvation |
| Offline simulation | Hybrid persistence: world continues at a reduced rate |
| Life creation | Natural evolution and direct creation |
| Intelligence | Evolves naturally; not exclusive to humans |
| Creator visibility | Invisible by default; can manifest and communicate |
| Opening | Absolute nothingness, then gradual discovery of creation powers |
| Creator interface | Manual controls plus AI conversational assistant |
| Visual direction | Hybrid 3D: realistic physical worlds, cosmic interface, stylised spiritual dimensions |

## 22.2 Recommended product decisions

These recommendations are accepted as the working product direction unless later changed by the project owner:

1. **Desktop-first responsive web experience.** Optimise the first playable version for desktop browsers, then adapt core interactions for tablets and phones.
2. **MVP-first delivery.** Implement Genesis, the cosmic observatory, camera navigation, basic creation, save/load and an assistant proposal flow before attempting autonomous civilisations.
3. **Procedural generation plus deterministic simulation.** Use algorithms for cosmic and environmental generation; use rule-based systems for routine simulation; use LLMs selectively for complex dialogue and reasoning.
4. **Server-authoritative persistent state.** The backend owns universe state, simulation time, event history, karma records and spiritual transitions. The browser is a renderer and interaction client.
5. **Preview before consequential creation.** AI-generated creation commands must be typed, validated and previewed before player approval.
6. **Immutable protected records.** Karma and soul/judgement records must be append-only or otherwise auditable. Creator powers and AI tools cannot directly edit or delete them.
7. **Multi-scale simulation.** Use detailed simulation near the player's focus and aggregated simulation for distant or unobserved populations.
8. **Event-driven offline progression.** Use timestamps, scheduled jobs and deterministic catch-up; never depend on an open browser tab.
9. **Graceful degradation.** The game must remain playable with manual controls when an AI provider is unavailable.
10. **Configurable balancing.** Time multipliers, simulation rates, generation limits and judgement parameters should be configuration values rather than hardcoded constants.

## 22.3 Recommended MVP product experience

The first public playable version should provide this complete loop:

1. Open the game and experience the short Genesis introduction.
2. Enter the Creator dashboard.
3. Explore a 3D cosmic scene with pan and zoom.
4. Open the Creator's Workshop.
5. Create a basic star system and planet through manual controls.
6. Ask the Creator Assistant to propose a planet using natural language.
7. Inspect and approve the typed proposal.
8. See the created object in the universe.
9. Save the universe and reload it after refreshing the browser.

The MVP should feel like a functioning game, not a static mockup. All visible controls must work or be clearly marked as coming later.

## 22.4 Recommended initial dashboard layout

The dashboard should use:
- A large central 3D viewport.
- A compact top bar for THE CREATOR identity, universe age, simulation state and save status.
- A left navigation rail for Observatory, Genesis, Worlds, Life, Civilisation, Universal Laws and Spiritual Realm.
- A contextual right-side inspector for the selected object.
- A bottom Creator Assistant panel that can expand or collapse.
- A simulation toolbar for pause/resume and speed controls.
- A notifications / Creator's Report panel for important world events.

Do not permanently cover the 3D viewport with large panels. Panels should be collapsible and adapt to screen size.

## 22.5 Recommended interaction safeguards

- Creation commands that consume substantial resources or alter important world conditions require explicit confirmation.
- AI proposals must show the interpreted parameters and any assumptions.
- The player can cancel a proposal before execution.
- The player can inspect the event log after execution.
- Protected universal laws cannot be edited through the assistant.
- The game must distinguish between an observation, a proposed action and an executed action.
- No interface element should imply that a simulation has occurred when it has not.

## 22.6 Recommended implementation order inside MVP 1

1. Repository scaffold, TypeScript configuration, linting and tests.
2. Responsive shell and navigation.
3. Genesis opening sequence.
4. Three.js / React Three Fiber cosmic viewport.
5. Camera controls and selection.
6. Universe data model and local development persistence adapter.
7. Manual star-system and planet creation.
8. Typed command schema and validation.
9. Mock Creator Assistant and preview / approval flow.
10. Persistent save / load.
11. Automated tests, README and deployment configuration.

This order reduces risk: first establish a working application and rendering foundation, then add creation and AI interaction.

## 22.7 Scope protection

The following are explicitly out of scope for MVP 1:
- Fully simulated billions of stars.
- Real-time astrophysics.
- Fully autonomous human societies.
- Full biological evolution.
- Fully functional karma and afterlife simulation.
- Multiplayer.
- A production-scale vector memory system.
- Continuous LLM reasoning for every living being.

These remain part of the long-term vision and should be implemented only in later milestones.

---

# 23. Change Management for Future GDD Updates

The GDD is a living product specification.

Whenever a new recommendation is made:
1. Add it to the relevant section of the GDD.
2. Label it as **Confirmed**, **Recommended**, or **Open Decision**.
3. If it changes an earlier rule, update the earlier section as well as the decision register.
4. Record significant changes in the version history.
5. Keep implementation scope aligned with the MVP milestones.

Do not silently convert an optional idea into a confirmed rule. The project owner has final authority over product decisions.

## Version history

| Version | Change |
|---|---|
| 1.0 | Initial GDD and technical build blueprint |
| 1.1 | Consolidated confirmed decisions, recommendations, MVP experience, dashboard layout, implementation order and change-management rules |

