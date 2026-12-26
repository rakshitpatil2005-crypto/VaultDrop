import { motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";

interface CountdownRingProps {
  expiresAt: number;
  size?: number;
  stroke?: number;
  label?: string;
}

/** Circular countdown ring that shows the time remaining until expiry. */
export function CountdownRing({ expiresAt, size = 56, stroke = 5, label }: CountdownRingProps) {
  const reduce = useReducedMotion() ?? false;
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (reduce) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [reduce]);

  const total = Math.max(0, expiresAt - now);
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  // Normalize against a 7-day reference window for the ring fill.
  const ref = 7 * 24 * 60 * 60 * 1000;
  const pct = total > 0 ? Math.min(1, total / ref) : 0;
  const dash = circumference * (1 - pct);
  const expired = total <= 0;

  const mins = Math.floor(total / 60000);
  const secs = Math.floor((total % 60000) / 1000);

  return (
    <div className="inline-flex flex-col items-center gap-1" role="img" aria-label={`Expires in ${mins}m ${secs}s`}>
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="currentColor"
            className="text-vault-border"
            strokeWidth={stroke}
          />
          <motion.circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={expired ? "currentColor" : "currentColor"}
            className={expired ? "text-vault-danger" : "text-vault-accent"}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dash}
            style={{ color: expired ? "#ff5b7f" : "#5b8cff" }}
            animate={reduce ? { strokeDashoffset: dash } : { strokeDashoffset: dash }}
            transition={{ duration: 1, ease: "linear" }}
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="font-mono text-xs text-slate-200">
            {expired ? "0:00" : `${mins}:${String(secs).padStart(2, "0")}`}
          </span>
        </div>
      </div>
      {label && <span className="text-[10px] uppercase tracking-wide text-slate-500">{label}</span>}
      <span className="sr-only">{label}</span>
    </div>
  );
}
