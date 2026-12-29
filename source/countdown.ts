export interface Countdown {
  endsAt: number | null;
  remaining: number;
}

export function startCountdown(minutes: number, now: number): Countdown {
  const remaining = minutes * 60_000;
  return { endsAt: now + remaining, remaining };
}

export function remainingTime(countdown: Countdown, now: number): number {
  return countdown.endsAt === null ? countdown.remaining : Math.max(countdown.endsAt - now, 0);
}

export function pauseCountdown(countdown: Countdown, now: number): Countdown {
  return { endsAt: null, remaining: remainingTime(countdown, now) };
}

export function resumeCountdown(countdown: Countdown, now: number): Countdown {
  return countdown.endsAt === null ? { ...countdown, endsAt: now + countdown.remaining } : countdown;
}

export function formatRemaining(milliseconds: number): string {
  const seconds = Math.ceil(milliseconds / 1000);
  const padded = [Math.floor(seconds / 60), seconds % 60].map(part => String(part).padStart(2, '0'));
  return padded.join(':');
}

export function parseCountdown(saved: string | null): Countdown | null {
  try {
    const { endsAt, remaining } = JSON.parse(saved ?? '');
    const isValid = (endsAt === null || Number.isFinite(endsAt)) && Number.isFinite(remaining) && remaining >= 0;
    return isValid ? { endsAt, remaining } : null;
  } catch {
    return null;
  }
}
export function adjustMinutes(minutes: number, deltaY: number): number {
  return Math.min(Math.max(minutes - Math.sign(deltaY), 1), 180);
}
