import { useCallback, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Modal } from "./Modal";
import { RippleButton } from "./RippleButton";
import { api, ApiError } from "../lib/api";
import { useTokenStore, useToastStore } from "../lib/stores";
import { bigConfetti } from "../lib/confetti";
import { EXPIRY_CHOICES, type LinkView } from "../lib/types";
import { formatBytes } from "../lib/format";

const MAX_BYTES = 25 * 1024 * 1024;
const ALLOWED = [
  "image/png", "image/jpeg", "image/gif", "image/webp", "image/svg+xml",
  "application/pdf", "text/plain", "text/csv", "text/markdown", "application/json",
  "application/zip", "application/octet-stream", "video/mp4", "audio/mpeg",
];

interface UploadDialogProps {
  open: boolean;
  onClose: () => void;
  onCreated?: (link: LinkView) => void;
}

type Phase = "idle" | "uploading" | "done";

export function UploadDialog({ open, onClose, onCreated }: UploadDialogProps) {
  const push = useToastStore((s) => s.push);
  const remember = useTokenStore((s) => s.remember);
  const [file, setFile] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [progress, setProgress] = useState(0);
  const [expiry, setExpiry] = useState<"1h" | "1d" | "7d" | "custom">("1d");
  const [customMs, setCustomMs] = useState(24 * 60 * 60 * 1000);
  const [oneTime, setOneTime] = useState(false);
  const [password, setPassword] = useState("");
  const [maxDownloads, setMaxDownloads] = useState<string>("");
  const [result, setResult] = useState<LinkView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const reset = () => {
    setFile(null);
    setPhase("idle");
    setProgress(0);
    setResult(null);
    setError(null);
  };

  function close() {
    if (phase === "uploading") return;
    reset();
    onClose();
  }

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      const f = e.dataTransfer.files?.[0];
      if (f) handleFile(f);
    },
    [],
  );

  function handleFile(f: File) {
    setError(null);
    setResult(null);
    setFile(null);
    if (f.size > MAX_BYTES) {
      setError(`"${f.name}" is ${formatBytes(f.size)} — the limit is ${formatBytes(MAX_BYTES)} (25 MB).`);
      return;
    }
    // MIME type check; also allow by extension fallback if MIME is empty.
    const mime = f.type || "application/octet-stream";
    if (!ALLOWED.includes(mime) && !ALLOWED.includes("application/octet-stream")) {
      setError(`"${f.name}" has an unsupported type (${mime || "unknown"}).`);
      return;
    }
    setFile(f);
    setPhase("idle");
    setProgress(0);
  }

  async function submit() {
    if (!file) return;
    setError(null);
    setPhase("uploading");
    setProgress(0);
    try {
      const expiresAt =
        expiry === "custom"
          ? customMs
          : EXPIRY_CHOICES.find((c) => c.value === expiry)!.hours * 3600 * 1000 + Date.now();
      const prepared = await api.prepareUpload({
        fileName: file.name,
        fileType: file.type || "application/octet-stream",
        sizeBytes: file.size,
        options: {
          expiry,
          customExpiresAt: expiry === "custom" ? expiresAt : undefined,
          oneTime,
          password: password || undefined,
          maxDownloads: maxDownloads ? Number(maxDownloads) : undefined,
        },
      });

      // Upload bytes with progress.
      if (prepared.upload.mode === "signed" && prepared.upload.uploadUrl) {
        await xhrPut(prepared.upload.uploadUrl, file, (p) => setProgress(p));
      } else {
        await xhrPost(`/api/files/direct?ticket=${encodeURIComponent(prepared.ticketId)}`, file, (p) => setProgress(p));
      }

      const { link } = await api.completeUpload(prepared.ticketId);
      remember(link.id, link.token);
      setResult(link);
      setPhase("done");
      bigConfetti();
      push("Upload complete — your link is ready!", "success");
      onCreated?.(link);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Upload failed. Please try again.");
      setPhase("idle");
    }
  }

  if (phase === "done" && result) {
    return (
      <Modal open={open} onClose={close} title="✅ Upload complete" size="md">
        <div className="space-y-4">
          <div className="rounded-xl border border-vault-ok/30 bg-vault-ok/5 p-4">
            <p className="font-medium">{result.fileName}</p>
            <p className="mt-1 text-sm text-slate-400">{formatBytes(result.fileSize)} · link created</p>
            <p className="mt-2 break-all rounded-lg bg-vault-bg/60 p-2 font-mono text-xs">{result.url}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <RippleButton onClick={() => { navigator.clipboard?.writeText(result.url).then(() => push("Link copied", "success")); }}>
              🔗 Copy link
            </RippleButton>
            <RippleButton variant="ghost" onClick={close}>Done</RippleButton>
          </div>
        </div>
      </Modal>
    );
  }

  return (
    <Modal open={open} onClose={close} title="📤 Share a file" size="md">
      <div className="space-y-5">
        {!file ? (
          <button
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={onDrop}
            className={`flex w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed p-10 text-center transition ${
              dragOver ? "border-vault-accent bg-vault-accent/5" : "border-vault-border hover:bg-vault-bg/40"
            }`}
          >
            <div className="mb-3 text-4xl">📁</div>
            <p className="font-medium">Drag & drop a file here</p>
            <p className="mt-1 text-sm text-slate-400">or click to browse · max {formatBytes(MAX_BYTES)}</p>
            <input
              ref={inputRef}
              type="file"
              className="hidden"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }}
            />
          </button>
        ) : (
          <div className="rounded-xl border border-vault-border bg-vault-bg/40 p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-vault-bg/60 text-xl">📄</div>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{file.name}</p>
                <p className="text-sm text-slate-400">{formatBytes(file.size)}</p>
              </div>
              <button onClick={() => setFile(null)} className="text-slate-400 hover:text-white" aria-label="Remove file">✕</button>
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-vault-danger/40 bg-vault-danger/10 px-3 py-2 text-sm text-vault-danger">{error}</div>
        )}

        {file && (
          <>
            <div>
              <label className="vd-label">Expiry</label>
              <div className="flex flex-wrap gap-2">
                {EXPIRY_CHOICES.map((c) => (
                  <button
                    key={c.value}
                    onClick={() => setExpiry(c.value)}
                    className={`rounded-lg border px-3 py-2 text-sm transition ${
                      expiry === c.value ? "border-vault-accent bg-vault-accent/15 text-white" : "border-vault-border hover:bg-vault-bg/60"
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            {expiry === "custom" && (
              <div>
                <label className="vd-label">Custom expiry</label>
                <input
                  type="datetime-local"
                  className="vd-input"
                  value={toLocalInput(customMs)}
                  onChange={(e) => setCustomMs(fromLocalInput(e.target.value))}
                />
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={oneTime} onChange={(e) => setOneTime(e.target.checked)} className="accent-vault-accent" />
                One-time download
              </label>
              <div>
                <label className="vd-label" htmlFor="download-limit">Download limit (optional)</label>
                <input id="download-limit" type="number" min={1} max={1000} placeholder="Unlimited" value={maxDownloads} onChange={(e) => setMaxDownloads(e.target.value)} className="vd-input" />
              </div>
            </div>

            <div>
              <label className="vd-label">Link password (optional)</label>
              <input type="password" className="vd-input" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Leave blank for no password" maxLength={200} />
            </div>

            {phase === "uploading" && (
              <div>
                <div className="vd-label">Uploading… {progress}%</div>
                <div className="h-2 overflow-hidden rounded-full bg-vault-bg/60">
                  <motion.div className="h-full bg-gradient-to-r from-vault-accent to-vault-accent2" animate={{ width: `${progress}%` }} />
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <RippleButton variant="ghost" onClick={close} disabled={phase === "uploading"}>Cancel</RippleButton>
              <RippleButton onClick={submit} disabled={phase === "uploading"}>
                {phase === "uploading" ? "Uploading…" : "Create link"}
              </RippleButton>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}

function toLocalInput(ms: number): string {
  const d = new Date(ms);
  const off = d.getTimezoneOffset();
  return new Date(ms - off * 60000).toISOString().slice(0, 16);
}
function fromLocalInput(v: string): number {
  return new Date(v).getTime();
}

// ---- XHR uploads with progress ----
function xhrPut(url: string, file: Blob, onProgress: (p: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.withCredentials = true;
    xhr.open("PUT", url);
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100)); };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new ApiError("Upload rejected by storage.", xhr.status, "upload_rejected")));
    xhr.onerror = () => reject(new ApiError("Network error during upload.", 0, "network_error"));
    xhr.send(file);
  });
}

function xhrPost(url: string, file: Blob, onProgress: (p: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.withCredentials = true;
    xhr.open("POST", url);
    xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100)); };
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new ApiError("Upload failed.", xhr.status, "upload_failed")));
    xhr.onerror = () => reject(new ApiError("Network error during upload.", 0, "network_error"));
    xhr.send(file);
  });
}
