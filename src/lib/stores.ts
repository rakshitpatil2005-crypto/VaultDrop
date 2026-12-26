import { create } from "zustand";

// ---------------- Theme ----------------
type Theme = "dark" | "light";

interface ThemeState {
  theme: Theme;
  toggle: () => void;
  set: (t: Theme) => void;
  init: () => void;
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  theme: "dark",
  init: () => {
    try {
      const saved = localStorage.getItem("vaultdrop-theme") as Theme | null;
      if (saved === "light" || saved === "dark") {
        set({ theme: saved });
      } else {
        const prefersLight = window.matchMedia?.("(prefers-color-scheme: light)").matches;
        set({ theme: prefersLight ? "light" : "dark" });
      }
    } catch {
      /* SSR / no storage */
    }
    applyTheme(get().theme);
  },
  toggle: () => {
    const next: Theme = get().theme === "dark" ? "light" : "dark";
    set({ theme: next });
    applyTheme(next);
    try {
      localStorage.setItem("vaultdrop-theme", next);
    } catch {
      /* ignore */
    }
  },
  set: (t) => {
    set({ theme: t });
    applyTheme(t);
    try {
      localStorage.setItem("vaultdrop-theme", t);
    } catch {
      /* ignore */
    }
  },
}));

function applyTheme(t: Theme) {
  const el = document.documentElement;
  if (t === "dark") el.classList.add("dark");
  else el.classList.remove("dark");
}

// ---------------- Toasts ----------------
export interface Toast {
  id: string;
  message: string;
  type: "success" | "error" | "info";
}

interface ToastState {
  toasts: Toast[];
  push: (message: string, type?: Toast["type"]) => void;
  dismiss: (id: string) => void;
}

export const useToastStore = create<ToastState>((set) => ({
  toasts: [],
  push: (message, type = "info") => {
    const id = Math.random().toString(36).slice(2);
    set((s) => ({ toasts: [...s.toasts, { id, message, type }] }));
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, 3800);
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));

// ---------------- Share-link token cache ----------------
/**
 * The server only stores hashes of link tokens, so after creation we keep the
 * raw token in the browser (sessionStorage) keyed by link id. This lets us
 * re-display a link's URL/QR without ever sending the token back to the server.
 */
interface TokenState {
  tokens: Record<string, string>;
  remember: (linkId: string, token: string) => void;
  get: (linkId: string) => string | undefined;
}

export const useTokenStore = create<TokenState>((set, get) => ({
  tokens: {},
  remember: (linkId, token) => {
    set((s) => ({ tokens: { ...s.tokens, [linkId]: token } }));
    try {
      const all = JSON.parse(sessionStorage.getItem("vd-tokens") || "{}") as Record<string, string>;
      all[linkId] = token;
      sessionStorage.setItem("vd-tokens", JSON.stringify(all));
    } catch {
      /* ignore */
    }
  },
  get: (linkId) => {
    const fromMemory = get().tokens[linkId];
    if (fromMemory) return fromMemory;
    try {
      const all = JSON.parse(sessionStorage.getItem("vd-tokens") || "{}") as Record<string, string>;
      return all[linkId];
    } catch {
      return undefined;
    }
  },
}));
