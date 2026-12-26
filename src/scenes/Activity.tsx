import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { PageTransition } from "../components/PageTransition";
import { RippleButton } from "../components/RippleButton";
import { Skeleton } from "../components/Skeleton";
import { errMessage, useActivity } from "../lib/hooks";
import { timeAgo, fmtDate } from "../lib/format";
import type { ActivityItem } from "../lib/types";

const ICON: Record<ActivityItem["type"], string> = {
  signup: "👤",
  login: "🔓",
  logout: "🚪",
  upload: "📤",
  link_created: "🔗",
  download: "↓",
  failed_password: "❌",
  locked: "🔒",
  revoked: "🚫",
  extended: "⏳",
  deleted: "🗑️",
};

export function Activity() {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const { data, isLoading, error } = useActivity({ search, page, pageSize: 30 });

  useEffect(() => {
    setPage(1);
  }, [search]);

  const totalPages = data ? Math.max(1, Math.ceil(data.total / 30)) : 1;

  return (
    <PageTransition label="activity">
      <div className="mb-6">
        <h1 className="text-2xl font-bold">Activity</h1>
        <p className="text-sm text-slate-400">{data ? `${data.total} event(s)` : "A log of everything that happened"}</p>
      </div>

      <input
        className="vd-input mb-6 max-w-xs"
        placeholder="🔍 Search activity…"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      {error && <div className="vd-surface border-vault-danger/40 p-4 text-sm text-vault-danger">{errMessage(error)}</div>}

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} style={{ height: 56 }} />)}
        </div>
      ) : data && data.items.length > 0 ? (
        <div className="vd-surface divide-y divide-vault-border/50">
          {data.items.map((a) => (
            <motion.div
              key={a.id}
              layout
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="flex items-center gap-3 p-4"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-vault-bg/60 text-base">{ICON[a.type]}</div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm">{a.detail}</p>
                <p className="text-xs text-slate-500">{timeAgo(a.at)} · {fmtDate(a.at)}</p>
              </div>
              <span className="vd-chip shrink-0">{a.type.replace("_", " ")}</span>
            </motion.div>
          ))}
        </div>
      ) : (
        <div className="vd-surface flex flex-col items-center justify-center p-12 text-center">
          <div className="mb-3 text-4xl">📋</div>
          <p className="font-medium">No activity yet</p>
          <p className="mt-1 text-sm text-slate-400">Sign in, upload and share to see events here.</p>
        </div>
      )}

      {totalPages > 1 && (
        <div className="mt-8 flex items-center justify-center gap-2">
          <RippleButton variant="ghost" className="text-sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>← Prev</RippleButton>
          <span className="text-sm text-slate-400">Page {page} of {totalPages}</span>
          <RippleButton variant="ghost" className="text-sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>Next →</RippleButton>
        </div>
      )}
    </PageTransition>
  );
}
