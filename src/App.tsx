import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { AnimatePresence } from "framer-motion";
import { Layout } from "./components/Layout";
import { Home } from "./scenes/Home";
import { Auth } from "./scenes/Auth";
import { Dashboard } from "./scenes/Dashboard";
import { Files } from "./scenes/Files";
import { Links } from "./scenes/Links";
import { Activity } from "./scenes/Activity";
import { ShareView } from "./scenes/ShareView";
import { useMe, isLoggingOut } from "./lib/hooks";
import type { ReactNode } from "react";

function Protected({ children }: { children: ReactNode }) {
  const { data, isLoading } = useMe();
  const location = useLocation();
  if (isLoading) return <div className="flex min-h-screen items-center justify-center text-slate-400">Loading…</div>;
  // Don't redirect to /login while a logout is in progress: the route is still
  // transitioning out (AnimatePresence mode="wait"), and clearing the session
  // cache would otherwise make this redirect override the logout navigation to
  // the home page.
  if (!data?.user && !isLoggingOut()) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  return <>{children}</>;
}

export default function App() {
  const location = useLocation();
  return (
    <AnimatePresence mode="wait">
      <Routes location={location} key={location.pathname}>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Auth mode="login" />} />
        <Route path="/signup" element={<Auth mode="signup" />} />
        <Route path="/d/:token" element={<ShareView />} />

        <Route
          element={
            <Protected>
              <Layout />
            </Protected>
          }
        >
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/files" element={<Files />} />
          <Route path="/links" element={<Links />} />
          <Route path="/activity" element={<Activity />} />
        </Route>

        <Route path="*" element={<NotFound />} />
      </Routes>
    </AnimatePresence>
  );
}

function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 text-center">
      <div className="mb-4 text-6xl">🧭</div>
      <h1 className="text-2xl font-bold">Page not found</h1>
      <p className="mt-2 text-slate-400">The page you're looking for doesn't exist.</p>
      <a href="/" className="vd-btn-ghost mt-6 text-sm">Back to home</a>
    </div>
  );
}
