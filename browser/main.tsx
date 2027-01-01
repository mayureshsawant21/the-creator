import { createRoot } from "react-dom/client";
import { GameRoot } from "@/components/GameRoot";
import { localFetch } from "./localBackend";

globalThis.__creatorLocalTransport = localFetch;
createRoot(document.getElementById("root")!).render(<GameRoot />);
