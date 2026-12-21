import { createRoot } from "react-dom/client";
import "@fontsource/literata/400.css";
import "@fontsource/literata/500.css";
import "@fontsource/literata/600.css";
import "@fontsource/literata/700.css";
import "@fontsource-variable/inter";
import "./index.css";
import "./styles/editor-methods.css";
import "./styles/ux-refresh.css";
import App from "./App.tsx";
import { registerServiceWorker } from "./lib/registerServiceWorker";

createRoot(document.getElementById("root")!).render(<App />);

/* Ouvre l’application hors ligne et la rend installable. Muet en développement. */
registerServiceWorker();
