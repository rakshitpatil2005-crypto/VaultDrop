import { useReducedMotion } from "framer-motion";
import type { Variants } from "framer-motion";

export function useMotionDisabled(): boolean {
  return useReducedMotion() ?? false;
}

/** Page/panel entrance variants that respect reduced motion via `useMotionDisabled`. */
export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 16 },
  show: (i: number = 0) => ({ opacity: 1, y: 0, transition: { delay: i * 0.04, duration: 0.4, ease: "easeOut" } }),
};

export const stagger = (items = 8, gap = 0.05): Variants => ({
  hidden: {},
  show: { transition: { staggerChildren: gap, delayChildren: 0.05 } },
});

export const cardVariants: Variants = {
  hidden: { opacity: 0, y: 20, scale: 0.98 },
  show: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.45, ease: "easeOut" } },
};

export const scaleIn: Variants = {
  hidden: { opacity: 0, scale: 0.9 },
  show: { opacity: 1, scale: 1, transition: { duration: 0.35, ease: "backOut" } },
};

/**
 * Tilt + zoom variants for cards. On hover the card lifts and zooms in; on leave
 * it returns to neutral. Touch/tap is handled by the component (no hover on mobile).
 */
export const tiltVariants = {
  hover: { y: -6, scale: 1.02, transition: { duration: 0.2, ease: "easeOut" } },
  rest: { y: 0, scale: 1, transition: { duration: 0.3, ease: "easeOut" } },
};
