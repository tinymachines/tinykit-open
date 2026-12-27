// the extensions are written out, so on a disk that takes no notice of case (a Mac) "./App" cannot find app.ts
import "./app.ts";   // first: defineApp() runs before any kit module reads its config
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import "./styles/globals.css";
import { registerSW } from "@tinymachines/kit/lib/pwa";
import { startTheme } from "@tinymachines/kit/lib/theme";

startTheme();
registerSW();
createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
