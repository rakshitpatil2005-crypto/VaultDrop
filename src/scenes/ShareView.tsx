import { useState } from "react";
import { useParams } from "react-router-dom";
import { motion } from "framer-motion";
import { PublicHeader } from "../components/Layout";
import { RippleButton } from "../components/RippleButton";
import { CountdownRing } from "../components/CountdownRing";
import { PageTransition } from "../components/PageTransition";
import { Toasts } from "../components/Toasts";
import { errMessage, useLinkGrant, useLinkInfo } from "../lib/hooks";
import { api } from "../lib/api";
import { useToastStore } from "../lib/stores";
import { formatBytes, fileIcon, timeAgo } from "../lib/format";

export function ShareView() {
  const { token = "" } = useParams();
  const { data, isLoading, error } = useLinkInfo(token);
  const grant = useLinkGrant(token);
  const push = useToastStore((s) => s.push);
  const [password, setPassword] = useState("");
  const [pwError, setPwError] = useState<string | null>(null);

  async function submitPassword(e: React.FormEvent) {
    e.preventDefault();
    setPwError(null);
    try {
      const { grant: g } = await grant.mutateAsync(password);
      startDownload(g);
    } catch (err) {
      setPwError(errMessage(err));
    }
  }

  async function startDownload(g?: string) {
    try {
      if (!g) {
        const { grant: gg } = await grant.mutateAsync(password || undefined);
        g = gg;
      }
      const url = api.fileUrl(token, g);
      // Trigger the download via a same-origin navigation so cookies flow.
      const a = document.createElement("a");
      a.href = url;
      a.rel = "noopener";
      a.download = data?.fileName || "download";
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err) {
      push(errMessage(err), "error");
    }
  }

  if (isLoading) {
    return (
      <Shell>
        <div className="vd-surface p-8 text-center text-slate-400">Loading link…</div>
      </Shell>
    );
  }

  if (error || !data) {
    return (
      <Shell>
        <StateCard icon="❓" title="Link not found" body="This link doesn't exist or was never created." />
      </Shell>
    );
  }

  if (data.status === "notfound") {
    return (
      <Shell>
        <StateCard icon="🚫" title="Link not found" body="This link doesn't exist. It may have never been created or was removed." tone="danger" />
      </Shell>
    );
  }

  if (data.status === "revoked") {
    return (
      <Shell>
        <StateCard icon="🚫" title="Link revoked" body="The owner has revoked this link. No further downloads are possible." tone="danger" />
      </Shell>
    );
  }

  if (data.status === "expired") {
    return (
      <Shell>
        <StateCard icon="⏳" title="Link expired" body="This link has passed its expiry time. Ask the owner for a new link." tone="warn" />
      </Shell>
    );
  }

  if (data.status === "limit") {
    return (
      <Shell>
        <StateCard icon="⛔" title="Download limit reached" body="This link has reached its download limit or was a one-time link that's been used." tone="danger" />
      </Shell>
    );
  }

  // status === "ok"
  return (
    <Shell>
      <PageTransition label={`share-${token.slice(0, 6)}`}>
        <div className="mx-auto max-w-md">
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="vd-surface p-7">
            <div className="mb-5 flex items-center justify-center">
              <CountdownRing expiresAt={data.expiresAt!} size={72} stroke={6} label="Expires in" />
            </div>

            <div className="flex items-center gap-3">
              <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-vault-bg/60 text-3xl">
                {fileIcon(data.fileType ?? "")}
              </div>
              <div className="min-w-0">
                <p className="truncate font-semibold" title={data.fileName ?? undefined}>{data.fileName}</p>
                <p className="text-sm text-slate-400">
                  {data.fileSize ? formatBytes(data.fileSize) : ""}
                  {data.downloadsLeft != null && ` · ${data.downloadsLeft} download(s) left`}
                </p>
              </div>
            </div>

            {data.needsPassword ? (
              <form onSubmit={submitPassword} className="mt-6 space-y-3">
                <div>
                  <label className="vd-label" htmlFor="pw">Password</label>
                  <input
                    id="pw"
                    type="password"
                    className="vd-input"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter link password"
                  />
                </div>
                {pwError && (
                  <div className="rounded-lg border border-vault-danger/40 bg-vault-danger/10 px-3 py-2 text-sm text-vault-danger">{pwError}</div>
                )}
                <RippleButton type="submit" disabled={grant.isPending} className="w-full">Unlock & download</RippleButton>
              </form>
            ) : (
              <div className="mt-6">
                <RippleButton onClick={() => startDownload()} disabled={grant.isPending} className="w-full">⬇ Download file</RippleButton>
                <p className="mt-3 text-center text-xs text-slate-500">
                  Expires {data.expiresAt ? timeAgo(data.expiresAt) : "soon"}.
                </p>
              </div>
            )}
          </motion.div>
        </div>
      </PageTransition>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-vault-bg">
      <PublicHeader />
      <main className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-lg items-center px-4 py-10">{children}</main>
      <Toasts />
    </div>
  );
}

function StateCard({ icon, title, body, tone }: { icon: string; title: string; body: string; tone?: "danger" | "warn" }) {
  return (
    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="vd-surface p-8 text-center">
      <div className="mb-4 text-5xl">{icon}</div>
      <h1 className="text-xl font-bold">{title}</h1>
      <p className="mt-2 text-sm text-slate-400">{body}</p>
      {tone === "danger" && <div className="mt-4 inline-block rounded-lg bg-vault-danger/10 px-3 py-1 text-xs text-vault-danger">Secure link</div>}
    </motion.div>
  );
}
