import { createRoot } from "react-dom/client";
import App from "./App";
import "@fontsource-variable/geist";
import "@fontsource/instrument-serif/400.css";
import "@fontsource/instrument-serif/400-italic.css";
import "@fontsource/be-vietnam-pro/300.css";
import "@fontsource-variable/geist-mono";
import "./components/arc/foundation.css";
import "./app.css";

createRoot(document.getElementById("root")!).render(<App />);
