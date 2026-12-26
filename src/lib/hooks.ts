import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { api, ApiError } from "./api";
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
      // Navigate to the public home page FIRST, then clear the session cache.
      // Clearing the cache while still on a protected route makes <Protected>
      // render <Navigate to="/login">, which races with (and wins over) this
      // navigation. Batching the route change to "/" (a public route, so
      // Protected unmounts) before the cache clear avoids the redirect.
      navigate("/", { replace: true });
      qc.setQueryData(qk.me, { user: null });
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
