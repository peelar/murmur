import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  acceptInvitation,
  getSession,
  invitePerson,
  issueDevice,
  issuePasswordReset,
  listDevices,
  listPeople,
  removePerson,
  resetPassword,
  revokeDevice,
  signIn,
  signOut,
} from "./api.js";
import type { Acceptance } from "./api.js";

export const SESSION_KEY = ["session"] as const;

export const useSession = () =>
  useQuery({
    queryFn:
      // @effect-diagnostics-next-line asyncFunction:off -- TanStack Query calls the browser client with native promises.
      async ({ signal }) => await getSession(signal),
    queryKey: SESSION_KEY,
    staleTime: 60_000,
  });

export const useSignIn = () => {
  const client = useQueryClient();

  return useMutation({
    mutationFn: signIn,
    // @effect-diagnostics-next-line asyncFunction:off -- TanStack Query awaits cache resets as a native promise.
    onSuccess: async () => {
      client.removeQueries({
        predicate: (query) => query.queryKey[0] !== "session",
      });
      await client.invalidateQueries({ queryKey: SESSION_KEY });
    },
  });
};

export const useSignOut = () => {
  const client = useQueryClient();

  return useMutation({
    mutationFn: signOut,
    onSuccess: () => {
      client.clear();
      client.setQueryData(SESSION_KEY, null);
    },
  });
};

export const useAcceptInvitation = () => {
  const login = useSignIn();

  return useMutation({
    // @effect-diagnostics-next-line asyncFunction:off -- Accepting then signing in are two native browser calls.
    mutationFn: async (acceptance: Acceptance) => {
      const person = await acceptInvitation(acceptance);

      await login.mutateAsync({
        email: acceptance.email,
        password: acceptance.password,
      });

      return person;
    },
  });
};

export const useDevices = () =>
  useQuery({
    queryFn:
      // @effect-diagnostics-next-line asyncFunction:off -- TanStack Query calls the browser client with native promises.
      async ({ signal }) => await listDevices(signal),
    queryKey: ["devices"],
  });

export const useIssueDevice = () => {
  const client = useQueryClient();

  return useMutation({
    mutationFn: issueDevice,
    // @effect-diagnostics-next-line asyncFunction:off -- TanStack Query awaits cache invalidation as a native promise.
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["devices"] });
    },
  });
};

export const useRevokeDevice = () => {
  const client = useQueryClient();

  return useMutation({
    mutationFn: revokeDevice,
    // @effect-diagnostics-next-line asyncFunction:off -- TanStack Query awaits cache invalidation as a native promise.
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["devices"] });
    },
  });
};

export const usePeople = (enabled: boolean) =>
  useQuery({
    enabled,
    queryFn:
      // @effect-diagnostics-next-line asyncFunction:off -- TanStack Query calls the browser client with native promises.
      async ({ signal }) => await listPeople(signal),
    queryKey: ["people"],
  });

export const useInvitePerson = () => useMutation({ mutationFn: invitePerson });

export const useRemovePerson = () => {
  const client = useQueryClient();

  return useMutation({
    mutationFn: removePerson,
    // @effect-diagnostics-next-line asyncFunction:off -- TanStack Query awaits cache invalidation as a native promise.
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ["people"] }),
        client.invalidateQueries({ queryKey: ["devices"] }),
      ]);
    },
  });
};

export const useIssuePasswordReset = () =>
  useMutation({ mutationFn: issuePasswordReset });

export const useResetPassword = () => {
  const login = useSignIn();

  return useMutation({
    // @effect-diagnostics-next-line asyncFunction:off -- Resetting then signing in are two native browser calls.
    mutationFn: async (change: {
      readonly password: string;
      readonly token: string;
    }) => {
      const person = await resetPassword(change);

      await login.mutateAsync({
        email: person.email,
        password: change.password,
      });

      return person;
    },
  });
};
