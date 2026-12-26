import { motion, useReducedMotion, type Variants } from "framer-motion";
import { type ReactNode } from "react";

/** Wrap a route's content so it animates in on navigation. */
export function PageTransition({ children, label }: { children: ReactNode; label?: string }) {
  const reduce = useReducedMotion() ?? false;
  const variants: Variants = reduce
    ? { hidden: {}, show: {} }
    : {
        hidden: { opacity: 0, y: 10 },
        show: { opacity: 1, y: 0, transition: { duration: 0.35, ease: "easeOut" } },
      };
  return (
    <motion.div
      key={label}
      initial="hidden"
      animate="show"
      exit={reduce ? { opacity: 0 } : { opacity: 0, y: -10, transition: { duration: 0.2 } }}
      variants={variants}
    >
      {children}
    </motion.div>
  );
}
