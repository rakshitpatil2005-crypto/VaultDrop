import { useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { RippleButton } from "../components/RippleButton";
import { FilesFlying } from "../components/FilesFlying";
import { PageTransition } from "../components/PageTransition";
import { StatsSkeleton, Skeleton } from "../components/Skeleton";
import { UploadDialog } from "../components/UploadDialog";
import { errMessage, useStats } from "../lib/hooks";
import { formatBytes, fmtShortDate } from "../lib/format";

const PIE_COLORS = ["#5b8cff", "#9b6bff", "#7af0ff", "#46e0a8", "#ffb454", "#ff5b7f"];

export function Dashboard() {
  const { data, isLoading, error } = useStats();
  const [uploadOpen, setUploadOpen] = useState(false);
  const [fly, setFly] = useState(false);

  function onCreated() {
    setFly(true);
    setTimeout(() => setFly(false), 2200);
  }

  const usedPct = data ? Math.min(100, (data.storageUsedBytes / data.storageLimitBytes) * 100) : 0;

  return (
    <PageTransition label="dashboard">
      <div className="relative">
        <FilesFlying active={fly} />
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">Dashboard</h1>
            <p className="text-sm text-slate-400">An overview of your vault.</p>
          </div>
          <RippleButton onClick={() => setUploadOpen(true)}>📤 Upload file</RippleButton>
        </div>

        {error && <div className="vd-surface border-vault-danger/40 p-4 text-sm text-vault-danger">{errMessage(error)}</div>}

        {isLoading || !data ? (
          <div className="space-y-6">
            <StatsSkeleton />
            <Skeleton style={{ height: 220 }} />
          </div>
        ) : (
          <div className="space-y-6">
            {/* Stat cards */}
            <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
              <StatCard label="Storage used" value={`${usedPct.toFixed(1)}%`} sub={`${formatBytes(data.storageUsedBytes)} / ${formatBytes(data.storageLimitBytes)}`} icon="💾" />
              <StatCard label="Files" value={String(data.fileCount)} icon="📁" />
              <StatCard label="Active links" value={String(data.activeLinks)} icon="🔗" />
              <StatCard label="Total downloads" value={String(data.totalDownloads)} icon="↓" />
            </div>

            {/* Storage bar */}
            <div className="vd-surface p-5">
              <div className="mb-2 flex items-center justify-between text-sm">
                <span className="font-medium">Storage usage</span>
                <span className="text-slate-400">{formatBytes(data.storageUsedBytes)}</span>
              </div>
              <div className="h-3 overflow-hidden rounded-full bg-vault-bg/60">
                <motion.div className="h-full bg-gradient-to-r from-vault-accent to-vault-accent2" initial={{ width: 0 }} animate={{ width: `${usedPct}%` }} transition={{ duration: 0.6 }} />
              </div>
            </div>

            {/* Charts */}
            <div className="grid gap-6 lg:grid-cols-5">
              <div className="vd-surface p-5 lg:col-span-3">
                <h2 className="mb-3 font-semibold">Activity (14 days)</h2>
                <ResponsiveContainer width="100%" height={220}>
                  <AreaChart data={zipChart(data.uploadsByDay, data.downloadsByDay)} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="up" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#5b8cff" stopOpacity={0.6} />
                        <stop offset="95%" stopColor="#5b8cff" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="dl" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#9b6bff" stopOpacity={0.6} />
                        <stop offset="95%" stopColor="#9b6bff" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1c2740" />
                    <XAxis dataKey="date" stroke="#64748b" tickFormatter={fmtShortDate} fontSize={11} minTickGap={20} />
                    <YAxis stroke="#64748b" fontSize={11} allowDecimals={false} />
                    <Tooltip contentStyle={{ background: "#0d1322", border: "1px solid #1c2740", borderRadius: 8 }} />
                    <Area type="monotone" dataKey="uploads" stroke="#5b8cff" fill="url(#up)" name="Uploads" />
                    <Area type="monotone" dataKey="downloads" stroke="#9b6bff" fill="url(#dl)" name="Downloads" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              <div className="vd-surface p-5 lg:col-span-2">
                <h2 className="mb-3 font-semibold">By file type</h2>
                {data.byType.length === 0 ? (
                  <p className="py-8 text-center text-sm text-slate-500">No files yet.</p>
                ) : (
                  <ResponsiveContainer width="100%" height={220}>
                    <PieChart>
                      <Pie data={data.byType} dataKey="bytes" nameKey="type" innerRadius={50} outerRadius={80} paddingAngle={2}>
                        {data.byType.map((_, i) => (
                          <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={{ background: "#0d1322", border: "1px solid #1c2740", borderRadius: 8 }} formatter={(v: number) => formatBytes(v)} />
                    </PieChart>
                  </ResponsiveContainer>
                )}
                <div className="mt-2 flex flex-wrap gap-2">
                  {data.byType.map((t, i) => (
                    <span key={t.type} className="vd-chip" style={{ color: PIE_COLORS[i % PIE_COLORS.length] }}>
                      {t.type} · {t.count}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="vd-surface p-5 text-center">
              <h2 className="font-semibold">Ready to share?</h2>
              <p className="mt-1 text-sm text-slate-400">Upload a file to generate an expiring, secure link.</p>
              <div className="mt-4 flex justify-center gap-2">
                <RippleButton onClick={() => setUploadOpen(true)}>📤 Upload file</RippleButton>
                <Link to="/links" className="vd-btn-ghost text-sm">View links</Link>
              </div>
            </div>
          </div>
        )}

        <UploadDialog open={uploadOpen} onClose={() => setUploadOpen(false)} onCreated={onCreated} />
      </div>
    </PageTransition>
  );
}

function StatCard({ label, value, sub, icon }: { label: string; value: string; sub?: string; icon: string }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="vd-surface p-5"
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium uppercase tracking-wide text-slate-400">{label}</span>
        <span className="text-lg">{icon}</span>
      </div>
      <p className="mt-2 text-2xl font-bold">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-slate-500">{sub}</p>}
    </motion.div>
  );
}

function zipChart(up: { date: string; count: number }[], dl: { date: string; count: number }[]) {
  return up.map((u, i) => ({ date: u.date, uploads: u.count, downloads: dl[i]?.count ?? 0 }));
}
