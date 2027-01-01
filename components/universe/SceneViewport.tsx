"use client";

import dynamic from "next/dynamic";
import { Component, useSyncExternalStore, type ReactNode } from "react";

const CosmicScene = dynamic(() => import("./CosmicScene"), {
  ssr: false,
  loading: () => <SceneMessage text="Rendering the cosmos…" />,
});

function SceneMessage({ text, tone = "dim" }: { text: string; tone?: "dim" | "error" }) {
  return (
    <div className="flex h-full w-full items-center justify-center bg-void p-6 text-center">
      <p className={`max-w-md text-sm ${tone === "error" ? "text-red-300" : "holo-text animate-pulse text-xs text-dim"}`}>{text}</p>
    </div>
  );
}

class SceneErrorBoundary extends Component<{ children: ReactNode }, { error: boolean }> {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  componentDidCatch(error: unknown) {
    console.error("[scene] rendering failed", error);
  }
  render() {
    if (this.state.error) return <SceneMessage tone="error" text="The 3D view failed to render on this device. The rest of the game still works: use the Worlds panel to create and inspect objects." />;
    return this.props.children;
  }
}

function detectWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

const noopSubscribe = () => () => undefined;

export function SceneViewport() {
  // null on the server, boolean in the browser.
  const webgl = useSyncExternalStore<boolean | null>(noopSubscribe, detectWebGL, () => null);
  if (webgl === null) return <SceneMessage text="Rendering the cosmos…" />;
  if (!webgl) return <SceneMessage tone="error" text="WebGL is not available in this browser, so the 3D view is disabled. You can still create and inspect worlds from the Worlds panel." />;
  return (
    <SceneErrorBoundary>
      <CosmicScene />
    </SceneErrorBoundary>
  );
}
