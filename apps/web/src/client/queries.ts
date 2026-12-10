import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { captureNote, listTaxonomy, saveTaxonomy } from "./api.js";
import type { Draft, Visibility } from "./api.js";

// @effect-diagnostics-next-line asyncFunction:off -- TanStack Query calls the browser capability client with native promises.
const taxonomy = async ({ signal }: { readonly signal: AbortSignal }) =>
  await listTaxonomy(signal);

export const useTaxonomy = () =>
  useQuery({
    queryFn: taxonomy,
    queryKey: ["taxonomy"],
    select: (result) => result.tags,
    staleTime: 300_000,
  });

export const useCapture = () => {
  const client = useQueryClient();

  return useMutation({
    mutationFn:
      // @effect-diagnostics-next-line asyncFunction:off -- TanStack Query calls the browser client with native promises.
      async ({
        draft,
        visibility,
      }: {
        readonly draft: Draft;
        readonly visibility: Visibility;
      }) => await captureNote(draft, visibility),
    // @effect-diagnostics-next-line asyncFunction:off -- TanStack Query awaits cache invalidation as a native promise.
    onSuccess: async ({ note }) => {
      client.setQueryData(["note", note.id], note);
      await client.invalidateQueries({ queryKey: ["notes"] });
    },
  });
};

export const useSaveTaxonomy = () => {
  const client = useQueryClient();

  return useMutation({
    mutationFn: saveTaxonomy,
    onSuccess: (result) => {
      client.setQueryData(["taxonomy"], result);
    },
  });
};
