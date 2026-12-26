import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import { motion, useMotionValue, useTransform, useReducedMotion } from "framer-motion";

interface RippleButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "ghost" | "danger";
  children: ReactNode;
}

const variantClass: Record<NonNullable<RippleButtonProps["variant"]>, string> = {
  primary: "vd-btn-primary",
  ghost: "vd-btn-ghost",
  danger: "vd-btn-danger",
};

/**
 * Button with a Material-style ripple. The ripple originates at the pointer
 * position. Respects prefers-reduced-motion (renders as a plain button).
 */
export const RippleButton = forwardRef<HTMLButtonElement, RippleButtonProps>(
  ({ variant = "primary", className = "", children, onPointerDown, disabled, ...rest }, ref) => {
    const reduce = useReducedMotion() ?? false;

    function handlePointerDown(e: React.PointerEvent<HTMLButtonElement>) {
      onPointerDown?.(e);
      if (reduce || disabled) return;
      const el = e.currentTarget;
      const rect = el.getBoundingClientRect();
      const size = Math.max(rect.width, rect.height);
      const span = document.createElement("span");
      span.className = "ripple-span";
      span.style.width = span.style.height = `${size}px`;
      span.style.left = `${e.clientX - rect.left - size / 2}px`;
      span.style.top = `${e.clientY - rect.top - size / 2}px`;
      el.appendChild(span);
      span.addEventListener("animationend", () => span.remove(), { once: true });
    }

    return (
      <button
        ref={ref}
        onPointerDown={handlePointerDown}
        disabled={disabled}
        className={`relative overflow-hidden ${variantClass[variant]} ${className}`}
        {...rest}
      >
        {children}
      </button>
    );
  },
);
RippleButton.displayName = "RippleButton";

/** Small animated floating indicator used in the 3D scene. */
export function PulseRing({ size = 40 }: { size?: number }) {
  const reduce = useReducedMotion() ?? false;
  const scale = useMotionValue(1);
  const opacity = useTransform(scale, [1, 1.8], [0.6, 0]);
  return (
    <motion.div
      style={{ width: size, height: size, scale, opacity }}
      animate={reduce ? {} : { scale: [1, 1.8] }}
      transition={{ duration: 2, repeat: Infinity, ease: "easeOut" }}
      className="rounded-full border-2 border-vault-accent"
    />
  );
}
