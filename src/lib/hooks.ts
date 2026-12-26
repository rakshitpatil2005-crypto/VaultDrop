import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { api, ApiError } from "./api";

// True while a logout is in progress. <Protected> checks this so it does not
// redirect to /login when the session cache is cleared while the route is still
// transitioning out (the app uses <AnimatePresence mode="wait">, so the old
// route — and Protected — stay mounted during the exit animation). Without this,
// clearing the cache makes Protected render <Navigate to="/login">, which
// races with and overrides the logout navigation to the home page.
let loggingOut = false;
export function isLoggingOut(): boolean {
  return loggingOut;
}
function setLoggingOut(v: boolean): void {
  loggingOut = v;
}

import type {
  ActivityItem,
  FileView,
  LinkListItem,
  LinkView,
  PublicUser,
  Stats,
} from "./types";

export const qk = {
  me: ["me"] as const,
  files: (params: Record<string, string | number | undefined>) => ["files", params] as const,
  links: (params: Record<string, string | number | undefined>) => ["links", params] as const,
  activity: (params: Record<string, string | number | undefined>) => ["activity", params] as const,
  stats: ["stats"] as const,
};

// ---- Auth ----
export function useMe(): UseQueryResult<{ user: PublicUser | null }> {
  return useQuery({ queryKey: qk.me, queryFn: api.me, retry: false });
}

export function useSignup() {
  return useMutation({
    mutationFn: api.signup,
    onSuccess: () => {
      // The session cookie is set; refresh "me".
    },
  });
}

export function useLogin() {
  return useMutation({
    mutationFn: api.login,
  });
}

export function useLogout() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: api.logout,
    onSuccess: () => {
      // Set the logging-out flag before clearing the cache so <Protected> does
      // not redirect to /login while the route is still transitioning out
      // (AnimatePresence mode="wait" keeps it mounted during the exit
      // animation). Navigate to the public home page, clear the session cache,
      // then reset the flag after the transition has had time to complete.
      setLoggingOut(true);
      navigate("/", { replace: true });
      qc.setQueryData(qk.me, { user: null });
      setTimeout(() => setLoggingOut(false), 2000);
    },
  });
}

// ---- Files ----
export function useFiles(params: Record<string, string | number | undefined> = {}) {
  return useQuery({ queryKey: qk.files(params), queryFn: () => api.listFiles(params) });
}

export function useDeleteFile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.deleteFile(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["files"] });
      qc.invalidateQueries({ queryKey: ["stats"] });
    },
  });
}

// ---- Links ----
export function useLinks(params: Record<string, string | number | undefined> = {}) {
  return useQuery({ queryKey: qk.links(params), queryFn: () => api.listLinks(params) });
}

export function useRevokeLink() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.revokeLink(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["links"] }),
  });
}

export function useExtendLink() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, expiresAt }: { id: string; expiresAt: number }) => api.extendLink(id, expiresAt),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["links"] }),
  });
}

// ---- Activity & stats ----
export function useActivity(params: Record<string, string | number | undefined> = {}) {
  return useQuery({ queryKey: qk.activity(params), queryFn: () => api.listActivity(params) });
}

export function useStats(): UseQueryResult<Stats> {
  return useQuery({ queryKey: qk.stats, queryFn: api.stats });
}

// ---- Public ----
export function useLinkInfo(token: string) {
  return useQuery({
    queryKey: ["linkInfo", token],
    queryFn: () => api.linkInfo(token),
    enabled: Boolean(token),
    retry: false,
  });
}

export function useLinkGrant(token: string) {
  return useMutation({
    mutationFn: (password?: string) => api.linkGrant(token, password),
  });
}

// ---- Helpers ----
export function errMessage(e: unknown): string {
  if (e instanceof ApiError) return e.message;
  if (e instanceof Error) return e.message;
  return "Something went wrong.";
}

export type { FileView, LinkListItem, LinkView, ActivityItem };
export type { UseMutationResult };
