"use client";

import { useGame, type PanelId } from "@/lib/client/store";

export const NAV_ITEMS: { id: PanelId; label: string; icon: string; available: boolean }[] = [
  { id: "observatory", label: "Observatory", icon: "◎", available: true },
  { id: "genesis", label: "Genesis", icon: "✦", available: true },
  { id: "worlds", label: "Worlds", icon: "◐", available: true },
  { id: "life", label: "Life", icon: "❦", available: false },
  { id: "civilisation", label: "Civilisation", icon: "⌂", available: false },
  { id: "laws", label: "Universal Laws", icon: "⚖", available: true },
  { id: "spiritual", label: "Spiritual Realm", icon: "✧", available: false },
  { id: "settings", label: "Settings / Save", icon: "⚙", available: true },
];

export function NavRail() {
  const { panel, setPanel } = useGame();
  return (
    <nav className="panel scroll-thin pointer-events-auto flex max-h-full flex-col gap-1 overflow-y-auto rounded-xl p-1.5" aria-label="Main navigation">
      {NAV_ITEMS.map((item) => {
        const active = panel === item.id;
        return (
          <button
            key={item.id}
            onClick={() => setPanel(active && item.id !== "observatory" ? "observatory" : item.id)}
            aria-current={active ? "page" : undefined}
            title={item.available ? item.label : `${item.label} (coming in a later milestone)`}
            className={`group flex items-center gap-2 rounded-lg px-2 py-2 text-left text-xs transition ${active ? "bg-glow/20 text-white" : "text-dim hover:bg-white/5 hover:text-ink"}`}
          >
            <span className="w-5 text-center text-base leading-none" aria-hidden>
              {item.icon}
            </span>
            <span className="hidden lg:inline">{item.label}</span>
            {!item.available && <span className="hidden rounded bg-white/5 px-1 text-[9px] uppercase tracking-wider text-dim lg:inline">Later</span>}
          </button>
        );
      })}
    </nav>
  );
}
