import { CSPProvider } from "@base-ui/react/csp-provider";
import { Toast } from "@base-ui/react/toast";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useMemo } from "react";
import { createHashRouter, RouterProvider } from "react-router";

import { Shell } from "../features/app/shell.js";
import { FieldView } from "../features/field/field-view.js";
import { NoteView } from "../features/note/note-view.js";

const makeRouter = () =>
  createHashRouter([
    {
      children: [
        { element: <FieldView />, index: true },
        { element: <NoteView />, path: "n/:id" },
      ],
      element: <Shell />,
      path: "/",
    },
  ]);

const makeQueries = () =>
  new QueryClient({
    defaultOptions: {
      queries: { refetchOnWindowFocus: true, retry: 1, staleTime: 15_000 },
    },
  });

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
