import "@fontsource-variable/newsreader/opsz.css";
import "@fontsource-variable/newsreader/opsz-italic.css";
import "@fontsource-variable/atkinson-hyperlegible-next/wght.css";
import "../features/design/tokens.css";
import "../features/design/base.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { App } from "./app.js";
import { locale } from "./i18n/locale.js";
import { registerServiceWorker } from "./register-service-worker.js";

document.documentElement.lang = locale;

const root = document.querySelector("#root");

if (root === null) {
  throw new Error(
    "Murmur's page is missing its root element. Reload the page."
  );
}

void registerServiceWorker();

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>
);
