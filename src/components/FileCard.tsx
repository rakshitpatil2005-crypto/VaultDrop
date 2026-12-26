import { motion } from "framer-motion";
import { cardVariants, tiltVariants, useMotionDisabled } from "../lib/motion";
import { fileIcon, formatBytes, timeAgo, typeLabel } from "../lib/format";
import type { FileView } from "../lib/types";
import { RippleButton } from "./RippleButton";

interface FileCardProps {
  file: FileView;
  onDelete?: (file: FileView) => void;
  onLink?: (file: FileView) => void;
}

/** Uploaded file card with hover tilt + zoom. Tap to open on mobile. */
export function FileCard({ file, onDelete, onLink }: FileCardProps) {
  const disabled = useMotionDisabled();
  return (
    <motion.div
      variants={cardVariants}
      whileHover={disabled ? undefined : tiltVariants.hover}
      whileTap={disabled ? undefined : { scale: 0.99 }}
      className="vd-surface group relative overflow-hidden p-4"
    >
      <div className="flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-vault-bg/60 text-2xl">
          {fileIcon(file.mimeType)}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium" title={file.fileName}>{file.fileName}</p>
          <p className="mt-0.5 text-xs text-slate-400">
            {formatBytes(file.sizeBytes)} · {typeLabel(file.mimeType)} · {timeAgo(file.createdAt)}
          </p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <RippleButton variant="primary" className="text-xs" onClick={() => onLink?.(file)}>
          🔗 Share
        </RippleButton>
        <span className="vd-chip">{file.links} link(s)</span>
        {file.lastDownloadAt && <span className="vd-chip">↓ {timeAgo(file.lastDownloadAt)}</span>}
        {onDelete && (
          <RippleButton variant="ghost" className="ml-auto text-xs text-vault-danger" onClick={() => onDelete(file)}>
            Delete
          </RippleButton>
        )}
      </div>
    </motion.div>
  );
}
