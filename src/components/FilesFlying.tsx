import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { useReducedMotion } from "framer-motion";

const ICONS = ["📄", "🖼️", "📕", "🗜️", "🎬", "📃"];

/**
 * A row of file icons that "fly in" from the top-right, staggered. Triggered by
 * setting `active` to true (e.g. after a successful upload). Uses GSAP and
 * respects prefers-reduced-motion.
 */
export function FilesFlying({ active, count = 6 }: { active: boolean; count?: number }) {
  const reduce = useReducedMotion() ?? false;
  const ref = useRef<HTMLDivElement>(null);
  const [run, setRun] = useState(false);

  useEffect(() => {
    if (!active || reduce) {
      setRun(false);
      return;
    }
    setRun(true);
    const el = ref.current;
    if (!el) return;
    const ctx = gsap.context(() => {
      const items = el.querySelectorAll<HTMLElement>(".fly-item");
      gsap.fromTo(
        items,
        { x: 120, y: -40, opacity: 0, rotation: -12, scale: 0.6 },
        { x: 0, y: 0, opacity: 1, rotation: 0, scale: 1, duration: 0.7, ease: "back.out(1.4)", stagger: 0.08 },
      );
      gsap.to(items, {
        opacity: 0,
        y: 20,
        duration: 0.4,
        stagger: 0.06,
        delay: 0.9,
        onComplete: () => setRun(false),
      });
    }, el);
    return () => ctx.revert();
  }, [active, reduce]);

  if (!run) return <div ref={ref} className="pointer-events-none absolute inset-0 overflow-hidden" />;

  return (
    <div ref={ref} className="pointer-events-none absolute inset-0 overflow-hidden">
      {Array.from({ length: count }).map((_, i) => (
        <span
          key={i}
          className="fly-item absolute text-3xl opacity-0"
          style={{ right: `${10 + i * 12}%`, top: `${10 + (i % 3) * 22}%` }}
        >
          {ICONS[i % ICONS.length]}
        </span>
      ))}
    </div>
  );
}
