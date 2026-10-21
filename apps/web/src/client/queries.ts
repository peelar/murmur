import type { InfiniteData } from "@tanstack/react-query";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useEffect, useMemo } from "react";

import {
  captureNote,
  deleteNote,
  getNote,
  getNoteAudio,
  listNotes,
  listTaxonomy,
  saveTaxonomy,
  searchNotes,
  setNoteVisibility,
} from "./api.js";
import type { Draft, Note, NoteCursor, NotePage, Visibility } from "./api.js";

export const MAX_VAULT_PAGES = 10;

const POLL_MS = 3000;

const firstPage = (): NoteCursor | null => null;

// @effect-diagnostics-next-line asyncFunction:off -- TanStack Query calls the browser capability client with native promises.
const vaultPage = async ({
  pageParam,
  signal,
}: {
  readonly pageParam: NoteCursor | null;
  readonly signal: AbortSignal;
}) => await listNotes(pageParam, signal);

// @effect-diagnostics-next-line asyncFunction:off -- TanStack Query calls the browser capability client with native promises.
const taxonomy = async ({ signal }: { readonly signal: AbortSignal }) =>
  await listTaxonomy(signal);

export const isSettled = (note: Note) =>
  note.state === "ready" || note.state === "failed";

export const useVault = () => {
  const query = useInfiniteQuery<
    NotePage,
    Error,
    InfiniteData<NotePage, NoteCursor | null>,
    readonly string[],
    NoteCursor | null
  >({
    getNextPageParam: (page) => page.next,
    initialPageParam: firstPage(),
    queryFn: vaultPage,
    queryKey: ["notes"],
    refetchInterval: POLL_MS,
  });

  const { fetchNextPage, hasNextPage, isFetchingNextPage } = query;
  const pageCount = query.data?.pages.length ?? 0;

  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage && pageCount < MAX_VAULT_PAGES) {
      void fetchNextPage();
    }
  }, [fetchNextPage, hasNextPage, isFetchingNextPage, pageCount]);

  const notes = useMemo(() => {
    const seen = new Map<string, Note>();

    for (const page of query.data?.pages ?? []) {
      for (const note of page.notes) {
        seen.set(note.id, note);
      }
    }

    return [...seen.values()].toSorted(
      (left, right) => right.recordedAt - left.recordedAt
    );
  }, [query.data]);

  return {
    complete: query.data !== undefined && !hasNextPage,
    error: query.error,
    loading: query.isPending,
    notes,
    retry: query.refetch,
    truncated: hasNextPage && pageCount >= MAX_VAULT_PAGES,
  };
};

export const useSearch = (text: string) =>
  useQuery({
    enabled: text !== "",
    queryFn:
      // @effect-diagnostics-next-line asyncFunction:off -- TanStack Query calls the browser capability client with native promises.
      async ({ signal }) => await searchNotes(text, signal),
    queryKey: ["search", text],
    select: (result) => new Set(result.notes.map((note) => note.id)),
    staleTime: 10_000,
  });

export const useNote = (id: string, placeholder: Note | undefined) =>
  useQuery({
    placeholderData: () => placeholder,
    queryFn:
      // @effect-diagnostics-next-line asyncFunction:off -- TanStack Query calls the browser capability client with native promises.
      async ({ signal }) => await getNote(id, signal),
    queryKey: ["note", id],
    refetchInterval: (current) =>
      current.state.data === undefined || isSettled(current.state.data)
        ? false
        : POLL_MS,
  });

export const useTaxonomy = () =>
  useQuery({
    queryFn: taxonomy,
    queryKey: ["taxonomy"],
    select: (result) => result.tags,
    staleTime: 300_000,
  });

export const useAudio = (id: string) =>
  useQuery({
    gcTime: 60_000,
    queryFn:
      // @effect-diagnostics-next-line asyncFunction:off -- TanStack Query calls the browser capability client with native promises.
      async ({ signal }) => await getNoteAudio(id, signal),
    queryKey: ["audio", id],
    staleTime: Number.POSITIVE_INFINITY,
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

export const useDeleteNote = () => {
  const client = useQueryClient();

  return useMutation({
    mutationFn: deleteNote,
    // @effect-diagnostics-next-line asyncFunction:off -- TanStack Query awaits cache invalidation as a native promise.
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ["notes"] }),
        client.invalidateQueries({ queryKey: ["search"] }),
      ]);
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

export const useNoteVisibility = () => {
  const client = useQueryClient();

  return useMutation({
    mutationFn: setNoteVisibility,
    // @effect-diagnostics-next-line asyncFunction:off -- TanStack Query awaits cache invalidation as a native promise.
    onSuccess: async (note) => {
      client.setQueryData(["note", note.id], note);
      await client.invalidateQueries({ queryKey: ["notes"] });
    },
  });
};
