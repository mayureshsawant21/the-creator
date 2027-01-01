import type { EventCategory, EventSource, Universe, UniverseEvent } from "@/modules/universe/types";

/**
 * Append-only event history (GDD §12, §22.2.6). Existing events are never
 * modified or removed; new events get the next sequence number.
 */
export function appendEvent(
  universe: Universe,
  event: {
    type: string;
    category: EventCategory;
    source: EventSource;
    message: string;
    refs?: Record<string, string>;
  },
  now: Date,
): Universe {
  const seq = (universe.events.at(-1)?.seq ?? 0) + 1;
  const record: UniverseEvent = {
    id: `${universe.id}-evt-${seq}`,
    seq,
    realTime: now.toISOString(),
    simMinutes: universe.clock.simMinutes,
    ...event,
  };
  return { ...universe, events: [...universe.events, record] };
}
