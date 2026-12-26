import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { VaultHero3D } from "../components/VaultHero3D";
import { FilesFlying } from "../components/FilesFlying";
import { RippleButton } from "../components/RippleButton";
import { PageTransition } from "../components/PageTransition";
import { useMe } from "../lib/hooks";
import { fireConfetti } from "../lib/confetti";

const FEATURES = [
  { icon: "🔒", title: "Hashed & private", body: "Only hashes of link tokens and passwords are stored. Files live in private Supabase storage behind signed URLs." },
  { icon: "⏳", title: "Expiring links", body: "1 hour, 1 day, 7 days or custom. One-time downloads, download limits, revoke and extend anytime." },
  { icon: "🔑", title: "Password protected", body: "Optional link passwords with temporary lockout after wrong attempts. Short-lived, single-use download grants." },
  { icon: "📊", title: "Dashboards", body: "Preview, search, filters, pagination, storage usage and charts. A full activity log of every action." },
];

export function Home() {
  const { data } = useMe();
  const navigate = useNavigate();
  const signedIn = Boolean(data?.user);

  return (
    <PageTransition label="home">
      <section className="relative overflow-hidden">
        <div className="relative grid items-center gap-8 md:grid-cols-2">
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5 }}
            className="relative z-10"
          >
            <span className="vd-chip mb-4">🔐 Secure file sharing</span>
            <h1 className="text-4xl font-bold leading-tight md:text-6xl">
              Share files that <span className="bg-gradient-to-r from-vault-accent to-vault-accent2 bg-clip-text text-transparent">disappear</span> when they should.
            </h1>
            <p className="mt-4 max-w-md text-slate-300">
              Drop a file, get an expiring, password-protected, one-time link. Track everything from a polished, animated dashboard.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              {signedIn ? (
                <>
                  <RippleButton onClick={() => navigate("/dashboard")}>Go to dashboard →</RippleButton>
                  <RippleButton variant="ghost" onClick={() => navigate("/files")}>Upload a file</RippleButton>
                </>
              ) : (
                <>
                  <RippleButton onClick={() => navigate("/signup")}>Get started — it's free</RippleButton>
                  <RippleButton variant="ghost" onClick={() => navigate("/login")}>I already have an account</RippleButton>
                </>
              )}
            </div>
            <p className="mt-4 text-xs text-slate-500">No credit card. Open registration. Runs on Vercel + Supabase.</p>
          </motion.div>

          <div className="relative h-[360px] md:h-[460px]">
            <VaultHero3D />
            <FilesFlying active />
          </div>
        </div>

        {/* glow background */}
        <div className="pointer-events-none absolute -top-20 left-1/2 h-72 w-[60%] -translate-x-1/2 rounded-full bg-vault-accent/20 blur-[100px]" aria-hidden />
      </section>

      <section className="mt-20">
        <div className="text-center">
          <h2 className="text-2xl font-semibold md:text-3xl">Everything you need to share securely</h2>
          <p className="mt-2 text-slate-400">Built with security and delight in mind.</p>
        </div>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((f, i) => (
            <motion.div
              key={f.title}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: "-50px" }}
              transition={{ duration: 0.4, delay: i * 0.08 }}
              className="vd-surface p-5"
            >
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-vault-bg/60 text-xl">{f.icon}</div>
              <h3 className="font-semibold">{f.title}</h3>
              <p className="mt-1.5 text-sm text-slate-400">{f.body}</p>
            </motion.div>
          ))}
        </div>
      </section>

      <section className="mt-20 text-center">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="vd-surface mx-auto max-w-2xl p-8"
        >
          <h2 className="text-2xl font-semibold md:text-3xl">Ready to drop a file?</h2>
          <p className="mt-2 text-slate-400">Create an account in seconds and share your first expiring link.</p>
          <div className="mt-6 flex justify-center gap-3">
            {signedIn ? (
              <RippleButton onClick={() => { fireConfetti(); navigate("/files"); }}>Drop a file →</RippleButton>
            ) : (
              <RippleButton onClick={() => { fireConfetti(); navigate("/signup"); }}>Create your account</RippleButton>
            )}
            <Link to="/login" className="vd-btn-ghost text-sm">
              {signedIn ? "Dashboard" : "Sign in"}
            </Link>
          </div>
        </motion.div>
      </section>
    </PageTransition>
  );
}
