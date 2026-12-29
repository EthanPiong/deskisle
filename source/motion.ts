const DAMPING = 0.55;
const HALF_SWINGS = 3.3;
const EASING_STEPS = 60;

export function springProgress(time: number): number {
  if (time >= 1) return 1;
  const phase = HALF_SWINGS * Math.PI * time;
  const decay = DAMPING / Math.sqrt(1 - DAMPING ** 2);
  return 1 - Math.exp(-decay * phase) * (Math.cos(phase) + decay * Math.sin(phase));
}

const easingPoints = Array.from({ length: EASING_STEPS + 1 }, (_, step) => +springProgress(step / EASING_STEPS).toFixed(4));

export const SPRING_EASING = `linear(${easingPoints.join(', ')})`;
