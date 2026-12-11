import { useEffect, useRef, useState } from "react";

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * Smooth athletic scoreboard counter using requestAnimationFrame.
 * Rolls cleanly between values (e.g. Collective Strength, Win Rate, Line Synergy)
 * with cubic deceleration and instant fallback under prefers-reduced-motion.
 */
export function useAnimatedNumber(target, duration = 340) {
  const numericTarget = Number.isFinite(Number(target)) ? Number(target) : 0;
  const [displayValue, setDisplayValue] = useState(numericTarget);
  const currentRef = useRef(numericTarget);

  useEffect(() => {
    const startVal = currentRef.current;
    if (startVal === numericTarget || prefersReducedMotion() || duration <= 0) {
      currentRef.current = numericTarget;
      setDisplayValue(numericTarget);
      return undefined;
    }

    let frameId = 0;
    const startTime = performance.now();

    function tick(now) {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      // Cubic ease-out matching --ease-sport
      const eased = 1 - Math.pow(1 - progress, 3);
      const nextVal = Math.round(startVal + (numericTarget - startVal) * eased);
      currentRef.current = nextVal;
      setDisplayValue(nextVal);
      if (progress < 1) {
        frameId = requestAnimationFrame(tick);
      } else {
        currentRef.current = numericTarget;
        setDisplayValue(numericTarget);
      }
    }

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [numericTarget, duration]);

  return displayValue;
}
