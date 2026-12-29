const EASING_STEPS = 60;
const HALF_SWINGS = 3.3;

export function springProgress(time: number, damping: number): number {
  if (time >= 1) return 1;
  const phase = HALF_SWINGS * Math.PI * time;
  const decay = damping / Math.sqrt(1 - damping ** 2);
  return 1 - Math.exp(-decay * phase) * (Math.cos(phase) + decay * Math.sin(phase));
}

function springEasing(damping: number): string {
  const points = Array.from({ length: EASING_STEPS + 1 }, (_, step) => +springProgress(step / EASING_STEPS, damping).toFixed(4));
  return `linear(${points.join(', ')})`;
}

export const DROP_EASING = springEasing(0.55);
export const RESHAPE_EASING = springEasing(0.75);
