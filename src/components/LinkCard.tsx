import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { cardVariants, tiltVariants, useMotionDisabled } from "../lib/motion";
import { fileIcon, formatBytes, timeAgo } from "../lib/format";
import { useToastStore, useTokenStore } from "../lib/stores";
import type { LinkListItem } from "../lib/types";
import { RippleButton } from "./RippleButton";
import { CountdownRing } from "./CountdownRing";

interface LinkCardProps {
  link: LinkListItem;
  onRevoke: (id: string) => void;
  onExtend: (id: string) => void;
}

export function LinkCard({ link, onRevoke, onExtend }: LinkCardProps) {
  const disabled = useMotionDisabled();
  const push = useToastStore((s) => s.push);
  const getToken = useTokenStore((s) => s.get);
  const [showQr, setShowQr] = useState(false);
  const [confirmRevoke, setConfirmRevoke] = useState(false);

  const token = getToken(link.id);
  const shareUrl = token ? `${window.location.origin}/d/${token}` : null;
  const expired = link.expiresAt <= Date.now();

  async function copy() {
    if (!shareUrl) {
      push("This link's token isn't available in this session. Re-create it to get a fresh link.", "error");
      return;
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      push("Link copied to clipboard", "success");
    } catch {
      push("Couldn't copy — select and copy manually.", "error");
    }
  }

  const downloadsLeft =
    link.maxDownloads != null ? Math.max(0, link.maxDownloads - link.downloadCount) : link.oneTime ? Math.max(0, 1 - link.downloadCount) : null;

  return (
    <motion.div
      variants={cardVariants}
      whileHover={disabled ? undefined : tiltVariants.hover}
      className={`vd-surface relative overflow-hidden p-4 ${link.revoked ? "opacity-60" : ""}`}
    >
      <div className="flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-vault-bg/60 text-2xl">
          {fileIcon(link.fileType)}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium" title={link.fileName}>{link.fileName}</p>
          <p className="mt-0.5 text-xs text-slate-400">{formatBytes(link.fileSize)}</p>
        </div>
        {!link.revoked && !expired ? (
          <CountdownRing expiresAt={link.expiresAt} size={48} stroke={4} />
        ) : (
          <span className="vd-chip text-vault-danger">{link.revoked ? "Revoked" : "Expired"}</span>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {link.oneTime && <span className="vd-chip">1 use</span>}
        {link.hasPassword && <span className="vd-chip">🔒 Password</span>}
        {downloadsLeft != null && (
          <span className={`vd-chip ${downloadsLeft === 0 ? "text-vault-danger" : ""}`}>{downloadsLeft} left</span>
        )}
        <span className="vd-chip">↓ {link.downloadCount}</span>
        <span className="vd-chip">{timeAgo(link.createdAt)}</span>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <RippleButton variant="primary" className="text-xs" onClick={copy} disabled={!shareUrl || link.revoked}>
          🔗 Copy link
        </RippleButton>
        {!link.revoked && !expired && (
          <RippleButton variant="ghost" className="text-xs" onClick={() => onExtend(link.id)}>
            ⏳ Extend
          </RippleButton>
        )}
        {showQr && token && shareUrl && (
          <a
            href={`/api/links/${link.id}/qr?token=${encodeURIComponent(token)}`}
            target="_blank"
            rel="noreferrer"
            className="vd-btn-ghost text-xs"
          >
            QR ↗
          </a>
        )}
        <RippleButton
          variant="ghost"
          className={`ml-auto text-xs ${confirmRevoke ? "text-vault-danger" : "text-vault-danger"}`}
          onClick={() => {
            if (confirmRevoke || link.revoked) {
              onRevoke(link.id);
              setConfirmRevoke(false);
            } else {
              setConfirmRevoke(true);
              setTimeout(() => setConfirmRevoke(false), 2500);
            }
          }}
        >
          {confirmRevoke ? "Tap again to confirm" : link.revoked ? "Revoked" : "Revoke"}
        </RippleButton>
      </div>

      <AnimatePresence>
        {showQr && token && shareUrl && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="mt-4 overflow-hidden"
          >
            <img
              src={`/api/links/${link.id}/qr?token=${encodeURIComponent(token)}`}
              alt="QR code for this link"
              className="mx-auto w-full max-w-[200px] rounded-xl border border-vault-border bg-white p-2"
            />
            <p className="mt-2 text-center text-xs text-slate-400">{shareUrl}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
