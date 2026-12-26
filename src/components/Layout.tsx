import { useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { useThemeStore } from "../lib/stores";
import { useLogout } from "../lib/hooks";
import { RippleButton } from "./RippleButton";
import { Toasts } from "./Toasts";

const NAV = [
  { to: "/dashboard", label: "Dashboard", icon: "📊" },
  { to: "/files", label: "Files", icon: "📁" },
  { to: "/links", label: "Links", icon: "🔗" },
  { to: "/activity", label: "Activity", icon: "📋" },
];

export function Layout() {
  const { theme, toggle } = useThemeStore();
  const location = useLocation();
  const navigate = useNavigate();
  const logout = useLogout();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  // Close drawers on navigation.
  const path = location.pathname;
  function closeDrawers() {
    setDrawerOpen(false);
    setMenuOpen(false);
  }
  // Side effect on route change.
  const [lastPath, setLastPath] = useState(path);
  if (path !== lastPath) {
    setLastPath(path);
    closeDrawers();
  }

  return (
    <div className="min-h-screen bg-vault-bg text-slate-100">
      <header className="sticky top-0 z-40 border-b border-vault-border/60 bg-vault-bg/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4">
          <Link to="/" className="flex items-center gap-2 font-semibold" onClick={closeDrawers}>
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-vault-accent to-vault-accent2 text-base shadow-glow">
              🔐
            </span>
            <span className="text-lg">VaultDrop</span>
          </Link>

          <nav className="hidden items-center gap-1 md:flex">
            {NAV.map((n) => (
              <NavLink
                key={n.to}
                to={n.to}
                onClick={closeDrawers}
                className={({ isActive }) =>
                  `rounded-lg px-3 py-2 text-sm font-medium transition ${
                    isActive ? "bg-vault-accent/15 text-white" : "text-slate-300 hover:bg-vault-bg/60"
                  }`
                }
              >
                {n.label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <button
              onClick={toggle}
              aria-label="Toggle theme"
              className="rounded-lg p-2 text-slate-300 transition hover:bg-vault-bg/60"
            >
              {theme === "dark" ? "☀️" : "🌙"}
            </button>

            {/* User menu */}
            <div className="relative">
              <button
                onClick={() => setMenuOpen((v) => !v)}
                aria-label="Account menu"
                className="flex items-center gap-2 rounded-lg border border-vault-border bg-vault-bg/50 px-3 py-1.5 text-sm transition hover:bg-vault-bg/70"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-vault-accent to-vault-accent2 text-xs">
                  👤
                </span>
                <span className="hidden max-w-[120px] truncate sm:inline">Account</span>
                <span className="text-slate-500">▾</span>
              </button>
              <AnimatePresence>
                {menuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    className="absolute right-0 mt-2 w-44 vd-surface p-2"
                  >
                    <div className="px-2 py-1 text-xs text-slate-400">Signed in</div>
                    <Link to="/dashboard" onClick={closeDrawers} className="block rounded-lg px-2 py-2 text-sm hover:bg-vault-bg/60">
                      Dashboard
                    </Link>
                    <button
                      onClick={() => {
                        logout.mutate(undefined, { onSuccess: () => navigate("/") });
                        closeDrawers();
                      }}
                      className="w-full rounded-lg px-2 py-2 text-left text-sm text-vault-danger hover:bg-vault-bg/60"
                    >
                      Log out
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <button
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
              className="rounded-lg p-2 text-slate-300 transition hover:bg-vault-bg/60 md:hidden"
            >
              ☰
            </button>
          </div>
        </div>
      </header>

      {/* Mobile drawer */}
      <AnimatePresence>
        {drawerOpen && (
          <>
            <motion.div
              className="fixed inset-0 z-40 bg-black/60 md:hidden"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={closeDrawers}
            />
            <motion.aside
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "tween", duration: 0.25 }}
              className="fixed right-0 top-0 z-50 h-full w-64 border-l border-vault-border bg-vault-panel p-4 md:hidden"
            >
              <div className="mb-4 flex items-center justify-between">
                <span className="font-semibold">Menu</span>
                <button onClick={closeDrawers} className="rounded-lg p-1.5 text-slate-400 hover:bg-vault-bg/60">
                  ✕
                </button>
              </div>
              <nav className="flex flex-col gap-1">
                {NAV.map((n) => (
                  <NavLink
                    key={n.to}
                    to={n.to}
                    onClick={closeDrawers}
                    className={({ isActive }) =>
                      `rounded-lg px-3 py-2.5 text-sm ${isActive ? "bg-vault-accent/15" : "hover:bg-vault-bg/60"}`
                    }
                  >
                    <span className="mr-2">{n.icon}</span>
                    {n.label}
                  </NavLink>
                ))}
                <Link to="/" onClick={closeDrawers} className="rounded-lg px-3 py-2.5 text-sm hover:bg-vault-bg/60">
                  <span className="mr-2">🏠</span>Home
                </Link>
              </nav>
              <div className="mt-6 border-t border-vault-border pt-4">
                <button
                  onClick={() => {
                    logout.mutate(undefined, { onSuccess: () => navigate("/") });
                    closeDrawers();
                  }}
                  className="w-full rounded-lg px-3 py-2.5 text-left text-sm text-vault-danger hover:bg-vault-bg/60"
                >
                  Log out
                </button>
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      <main className="mx-auto max-w-6xl px-4 py-8">
        <Outlet />
      </main>

      <footer className="border-t border-vault-border/60 py-6 text-center text-xs text-slate-500">
        VaultDrop — secure file sharing with expiring, one-time, password-protected links.
      </footer>

      <Toasts />
    </div>
  );
}

export function PublicHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-vault-border/60 bg-vault-bg/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4">
        <Link to="/" className="flex items-center gap-2 font-semibold">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-vault-accent to-vault-accent2 text-base shadow-glow">
            🔐
          </span>
          <span className="text-lg">VaultDrop</span>
        </Link>
        <RippleButton variant="ghost" className="text-sm" onClick={() => (window.location.href = "/login")}>
          Sign in
        </RippleButton>
      </div>
    </header>
  );
}
