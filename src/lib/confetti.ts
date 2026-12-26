import confetti from "canvas-confetti";

/** Celebrate with a burst of confetti. Respects prefers-reduced-motion. */
export function fireConfetti() {
  if (typeof window === "undefined") return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  const colors = ["#5b8cff", "#9b6bff", "#7af0ff", "#46e0a8"];
  const end = Date.now() + 900;
  (function frame(t: number) {
    confetti({ particleCount: 4, angle: 60, spread: 70, origin: { x: 0 }, colors, scalar: 0.9 });
    confetti({ particleCount: 4, angle: 120, spread: 70, origin: { x: 1 }, colors, scalar: 0.9 });
    if (Date.now() < end) requestAnimationFrame(frame);
  })(0);
}

/** Biger celebratory burst for successful uploads/link creation. */
export function bigConfetti() {
  if (typeof window === "undefined") return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  confetti({ particleCount: 120, spread: 80, origin: { y: 0.6 }, colors: ["#5b8cff", "#9b6bff", "#7af0ff"] });
}
