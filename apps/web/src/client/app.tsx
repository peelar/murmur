import { CSPProvider } from "@base-ui/react/csp-provider";
import { Toast } from "@base-ui/react/toast";
import {
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { useMemo } from "react";
import { createHashRouter, RouterProvider } from "react-router";

import { Broken, NotFound } from "../features/app/lost.js";
import { SessionGate } from "../features/app/session-gate.js";
import { Shell } from "../features/app/shell.js";
import { ResetPassword } from "../features/auth/reset-password.js";
import { Welcome } from "../features/auth/welcome.js";
import { FieldView } from "../features/field/field-view.js";
import { NoteView } from "../features/note/note-view.js";
import { SettingsView } from "../features/settings/settings-view.js";
import { TagsView } from "../features/tags/tags-view.js";
import { SESSION_KEY } from "./account.js";
import { ApiError } from "./api.js";

const makeRouter = () =>
  createHashRouter([
    { element: <Welcome />, path: "/invite/:token" },
    { element: <ResetPassword />, path: "/reset/:token" },
    {
      children: [
        { element: <FieldView />, index: true },
        { element: <NoteView />, path: "n/:id" },
        { element: <TagsView />, path: "tags" },
        { element: <SettingsView />, path: "settings" },
        { element: <NotFound />, path: "*" },
      ],
      element: (
        <SessionGate>
          <Shell />
        </SessionGate>
      ),
      errorElement: <Broken />,
      path: "/",
    },
  ]);

const makeQueries = () => {
  const client: QueryClient = new QueryClient({
    defaultOptions: {
      queries: {
        refetchOnWindowFocus: true,
        retry: (failures, error) =>
          failures < 1 && !(error instanceof ApiError && error.status < 500),
        staleTime: 15_000,
      },
    },
    queryCache: new QueryCache({
      onError: (error) => {
        if (error instanceof ApiError && error.status === 401) {
          client.setQueryData(SESSION_KEY, null);
        }
      },
    }),
  });

  return client;
};

export const App = () => {
  const queries = useMemo(() => makeQueries(), []);
  const router = useMemo(() => makeRouter(), []);

  return (
    <CSPProvider disableStyleElements>
      <QueryClientProvider client={queries}>
        <Toast.Provider>
          <RouterProvider router={router} />
        </Toast.Provider>
      </QueryClientProvider>
    </CSPProvider>
  );
};
