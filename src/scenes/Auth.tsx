import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { RippleButton } from "../components/RippleButton";
import { PageTransition } from "../components/PageTransition";
import { errMessage, useLogin, useSignup } from "../lib/hooks";
import { useQueryClient } from "@tanstack/react-query";
import { bigConfetti } from "../lib/confetti";
import { qk } from "../lib/hooks";

type Mode = "login" | "signup";

export function Auth({ mode }: { mode: Mode }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const isSignup = mode === "signup";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState<string | null>(null);

  const signup = useSignup();
  const login = useLogin();
  const busy = signup.isPending || login.isPending;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      if (isSignup) {
        const { user } = await signup.mutateAsync({ email, password, displayName: displayName || null });
        // Set the session data immediately so Protected doesn't see a stale
        // { user: null } cache and redirect back to /login.
        qc.setQueryData(qk.me, { user });
        bigConfetti();
        navigate("/dashboard");
      } else {
        const { user } = await login.mutateAsync({ email, password });
        qc.setQueryData(qk.me, { user });
        navigate("/dashboard");
      }
    } catch (err) {
      setError(errMessage(err));
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <PageTransition label={mode}>
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-md">
          <div className="mb-6 text-center">
            <Link to="/" className="text-xl font-semibold">🔐 VaultDrop</Link>
            <h1 className="mt-4 text-2xl font-bold">{isSignup ? "Create your account" : "Welcome back"}</h1>
            <p className="mt-1 text-sm text-slate-400">
              {isSignup ? "Start sharing expiring, secure links." : "Sign in to manage your files and links."}
            </p>
          </div>

          <form onSubmit={submit} className="vd-surface space-y-4 p-6">
            {isSignup && (
              <div>
                <label className="vd-label" htmlFor="name">Display name</label>
                <input id="name" className="vd-input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Alice" maxLength={80} />
              </div>
            )}
            <div>
              <label className="vd-label" htmlFor="email">Email</label>
              <input id="email" type="email" autoComplete="email" required className="vd-input" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
            </div>
            <div>
              <label className="vd-label" htmlFor="password">Password</label>
              <input id="password" type="password" autoComplete={isSignup ? "new-password" : "current-password"} required minLength={isSignup ? 8 : 1} className="vd-input" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
              {isSignup && <p className="mt-1.5 text-xs text-slate-500">At least 8 characters.</p>}
            </div>

            {error && (
              <div className="rounded-lg border border-vault-danger/40 bg-vault-danger/10 px-3 py-2 text-sm text-vault-danger">
                {error}
              </div>
            )}

            <RippleButton type="submit" disabled={busy} className="w-full">
              {busy ? "Please wait…" : isSignup ? "Create account" : "Sign in"}
            </RippleButton>

            <p className="text-center text-sm text-slate-400">
              {isSignup ? (
                <>Already have an account? <Link to="/login" className="text-vault-accent hover:underline">Sign in</Link></>
              ) : (
                <>New here? <Link to="/signup" className="text-vault-accent hover:underline">Create an account</Link></>
              )}
            </p>
          </form>
        </motion.div>
      </PageTransition>
    </div>
  );
}
