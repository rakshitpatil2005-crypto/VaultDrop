import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { PageTransition } from "../components/PageTransition";
import { FileCard } from "../components/FileCard";
import { UploadDialog } from "../components/UploadDialog";
import { FileCardSkeleton } from "../components/Skeleton";
import { RippleButton } from "../components/RippleButton";
import { errMessage, useDeleteFile, useFiles } from "../lib/hooks";
import { useToastStore } from "../lib/stores";
import type { FileView, LinkView } from "../lib/types";

const TYPES = [
  { value: "", label: "All" },
  { value: "image", label: "Images" },
  { value: "video", label: "Videos" },
  { value: "audio", label: "Audio" },
  { value: "application", label: "Docs" },
  { value: "text", label: "Text" },
];

const PAGE_SIZE = 9;

export function Files() {
  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const [sort, setSort] = useState("newest");
  const [page, setPage] = useState(1);
  const [uploadOpen, setUploadOpen] = useState(false);
  const push = useToastStore((s) => s.push);

  const { data, isLoading, error } = useFiles({ search, type, sort, page, pageSize: PAGE_SIZE });
  const del = useDeleteFile();

  useEffect(() => {
    setPage(1);
  }, [search, type, sort]);

  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  async function share(file: FileView) {
    // Creating a link is done via the upload flow's result; for existing files
    // we re-use the same dialog by re-uploading. Simpler UX: open upload dialog.
    setUploadOpen(true);
    void file;
  }

  async function remove(file: FileView) {
    if (!confirm(`Delete "${file.fileName}"? Its links will be revoked.`)) return;
    try {
      await del.mutateAsync(file.id);
      push("File deleted.", "success");
    } catch (e) {
      push(errMessage(e), "error");
    }
  }

  return (
    <PageTransition label="files">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Files</h1>
          <p className="text-sm text-slate-400">{data ? `${data.total} file(s)` : "Your uploaded files"}</p>
        </div>
        <RippleButton onClick={() => setUploadOpen(true)}>📤 Upload file</RippleButton>
      </div>

      <div className="mb-6 flex flex-wrap items-center gap-2">
        <input
          className="vd-input max-w-xs"
          placeholder="🔍 Search files…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select className="vd-input w-auto" value={type} onChange={(e) => setType(e.target.value)}>
          {TYPES.map((t) => (
            <option key={t.value} value={t.value}>{t.label}</option>
          ))}
        </select>
        <select className="vd-input w-auto" value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="newest">Newest</option>
          <option value="oldest">Oldest</option>
          <option value="name">Name</option>
          <option value="size">Size</option>
        </select>
      </div>

      {error && <div className="vd-surface border-vault-danger/40 p-4 text-sm text-vault-danger">{errMessage(error)}</div>}

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => <FileCardSkeleton key={i} />)}
        </div>
      ) : data && data.items.length > 0 ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <AnimatePresence mode="popLayout">
              {data.items.map((f) => (
                <motion.div key={f.id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                  <FileCard file={f} onDelete={remove} onLink={share} />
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
          <div className="mb-3 text-4xl">📂</div>
          <p className="font-medium">No files yet</p>
          <p className="mt-1 text-sm text-slate-400">Upload your first file to get an expiring link.</p>
          <RippleButton className="mt-4" onClick={() => setUploadOpen(true)}>📤 Upload file</RippleButton>
        </div>
      )}

      <UploadDialog open={uploadOpen} onClose={() => setUploadOpen(false)} onCreated={(link: LinkView) => push("New link created.", "success")} />
    </PageTransition>
  );
}
