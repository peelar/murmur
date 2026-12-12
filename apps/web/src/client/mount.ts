import "@fontsource-variable/newsreader/opsz.css";
import "@fontsource-variable/newsreader/opsz-italic.css";
import "@fontsource-variable/atkinson-hyperlegible-next/wght.css";
import "../app/styles/tokens.css";
import "../app/styles/base.css";
import "../app/styles/app.css";
import "../app/styles/auth-links.css";
import "../app/styles/feed.css";
import "../app/styles/tags.css";
import "../app/styles/settings.css";
import "../app/styles/record.css";
import "../app/styles/share.css";
import "../app/styles/import.css";
import { Effect, Layer } from "effect";
import { FetchHttpClient } from "effect/http";
import { KeyValueStore } from "effect/persistence";
import { Query, Router } from "effect/ui";
import { BrowserHost, BrowserRouter } from "effect/ui/html";

import { App } from "../app/app.js";
import { AppRoute } from "../app/routes.js";
import { registerServiceWorker } from "./register-service-worker.js";

const Main = Layer.suspend(() => {
  const root = document.querySelector("#root");

  if (root === null) {
    throw new Error(
      "Fonoteka's page is missing its root element. Reload the page."
    );
  }

  return BrowserHost.mount(App, Router.props(AppRoute), root);
}).pipe(
  Layer.provide([
    BrowserRouter.layerHash({ routes: AppRoute }),
    FetchHttpClient.layer,
    KeyValueStore.layerStorage(() => localStorage),
    Query.layer(),
  ])
);

void registerServiceWorker();

Layer.launch(Main).pipe(Effect.runFork);
