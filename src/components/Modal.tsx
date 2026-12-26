import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useEffect, useRef, type ReactNode } from "react";
import { useLocation } from "react-router-dom";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  size?: "sm" | "md" | "lg";
  /** Close automatically when the route changes while open. */
  closeOnNav?: boolean;
}

/**
 * Accessible modal. Closes on Escape, backdrop click, and (optionally) on
 * navigation so drawers/popups never linger over a new page.
 */
export function Modal({ open, onClose, title, children, size = "md", closeOnNav = true }: ModalProps) {
  const reduce = useReducedMotion() ?? false;
  const location = useLocation();
  // The route at the moment the modal opened. If the route later changes, we
  // close. Using a ref avoids closing on the opening render itself.
  const openAtRef = useRef<string | null>(null);

  useEffect(() => {
    if (!open) {
      openAtRef.current = null;
      return;
    }
    if (openAtRef.current === null) {
      openAtRef.current = location.pathname;
      return;
    }
    // Only close if the route actually changed after opening.
    if (location.pathname !== openAtRef.current) {
      onClose();
    }
  }, [location.pathname, open, closeOnNav, onClose]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  const widthClass = size === "sm" ? "max-w-sm" : size === "lg" ? "max-w-3xl" : "max-w-xl";

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center"
          initial={reduce ? { opacity: 1 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={reduce ? { opacity: 0 } : { opacity: 0 }}
          transition={{ duration: 0.2 }}
        >
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} aria-hidden />
          <motion.div
            role="dialog"
            aria-modal="true"
            className={`relative w-full ${widthClass} vd-surface max-h-[90vh] overflow-y-auto p-6`}
            initial={reduce ? { y: 0, opacity: 1 } : { y: 30, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={reduce ? { y: 0, opacity: 0 } : { y: 20, opacity: 0 }}
            transition={{ duration: 0.25, ease: "easeOut" }}
          >
            {title && (
              <div className="mb-4 flex items-center justify-between gap-4">
                <h2 className="text-lg font-semibold">{title}</h2>
                <button
                  onClick={onClose}
                  aria-label="Close"
                  className="rounded-lg p-1.5 text-slate-400 transition hover:bg-vault-bg/60 hover:text-white"
                >
                  ✕
                </button>
              </div>
            )}
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
