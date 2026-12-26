import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { PageTransition } from "../components/PageTransition";
import { LinkCard } from "../components/LinkCard";
import { Modal } from "../components/Modal";
import { RippleButton } from "../components/RippleButton";
import { Skeleton } from "../components/Skeleton";
import { errMessage, useExtendLink, useLinks, useRevokeLink } from "../lib/hooks";
import { useToastStore } from "../lib/stores";

export function Links() {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [extendLink, setExtendLink] = useState<{ id: string; name: string } | null>(null);
  const [newExpiry, setNewExpiry] = useState("");
  const push = useToastStore((s) => s.push);

  const { data, isLoading, error } = useLinks({ search, page, pageSize: 20 });
  const revoke = useRevokeLink();
  const extend = useExtendLink();

  useEffect(() => {
    setPage(1);
  }, [search]);

  const totalPages = data ? Math.max(1, Math.ceil(data.total / 20)) : 1;

  async function onRevoke(id: string) {
    try {
      await revoke.mutateAsync(id);
      push("Link revoked.", "success");
    } catch (e) {
      push(errMessage(e), "error");
    }
  }

  function openExtend(id: string, name: string) {
    const d = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    setNewExpiry(toLocalInput(d.getTime()));
    setExtendLink({ id, name });
  }

  async function confirmExtend() {
    if (!extendLink) return;
    try {
      const ts = fromLocalInput(newExpiry);
      await extend.mutateAsync({ id: extendLink.id, expiresAt: ts });
      push("Link extended.", "success");
      setExtendLink(null);
    } catch (e) {
      push(errMessage(e), "error");
    }
  }

  return (
    <PageTransition label="links">
      <div className="mb-6">
        <h1 className="text-2xl font-bold">Links</h1>
        <p className="text-sm text-slate-400">{data ? `${data.total} link(s)` : "All your share links"}</p>
      </div>

      <input
        className="vd-input mb-6 max-w-xs"
        placeholder="🔍 Search links…"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      {error && <div className="vd-surface border-vault-danger/40 p-4 text-sm text-vault-danger">{errMessage(error)}</div>}

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} style={{ height: 150 }} />)}
        </div>
      ) : data && data.items.length > 0 ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <AnimatePresence mode="popLayout">
              {data.items.map((l) => (
                <motion.div key={l.id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                  <LinkCard link={l} onRevoke={onRevoke} onExtend={(id) => openExtend(id, l.fileName)} />
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
          {totalPages > 1 && (
            <div className="mt-8 flex items-center justify-center gap-2">
              <RippleButton variant="ghost" className="text-sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>← Prev</RippleButton>
              <span className="text-sm text-slate-400">Page {page} of {totalPages}</span>
              <RippleButton variant="ghost" className="text-sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>Next →</RippleButton>
            </div>
          )}
        </>
      ) : (
        <div className="vd-surface flex flex-col items-center justify-center p-12 text-center">
          <div className="mb-3 text-4xl">🔗</div>
          <p className="font-medium">No links yet</p>
          <p className="mt-1 text-sm text-slate-400">Upload a file to create your first share link.</p>
        </div>
      )}

      <Modal open={Boolean(extendLink)} onClose={() => setExtendLink(null)} title="⏳ Extend link" size="sm">
        <p className="text-sm text-slate-400">Set a new expiry for {extendLink?.name}.</p>
        <label className="vd-label mt-4 block">New expiry</label>
        <input type="datetime-local" className="vd-input" value={newExpiry} onChange={(e) => setNewExpiry(e.target.value)} />
        <div className="mt-5 flex justify-end gap-2">
          <RippleButton variant="ghost" onClick={() => setExtendLink(null)}>Cancel</RippleButton>
          <RippleButton onClick={confirmExtend} disabled={!newExpiry}>Extend</RippleButton>
        </div>
      </Modal>
    </PageTransition>
  );
}

function toLocalInput(ms: number): string {
  const d = new Date(ms);
  return new Date(ms - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
function fromLocalInput(v: string): number {
  return new Date(v).getTime();
}
