import { PhysicalPosition, PhysicalSize } from '@tauri-apps/api/dpi';
import { primaryMonitor } from '@tauri-apps/api/window';
import { currentWidget } from 'zebar';
import type { IslandArea } from './island.ts';
import { DROP_EASING, RESHAPE_EASING } from './motion.ts';

interface Shape {
  width: number;
  height: number;
}

const WINDOW_WIDTH = 760;
const SCREEN_GAP = 6;
const SWING_ROOM = 14;
const LARGEST_RADIUS = 22;

const window = currentWidget().tauriWindow;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

let shape: Shape = { width: 0, height: 0 };
let shapeBefore: Shape = { width: 0, height: 0 };
let windowHeight = 0;
let isOnScreen = false;
let screen = { left: 0, top: 0, width: 0, scale: 1 };
let appliedSize = '';
let appliedPosition = '';
let lastSync: Promise<void> = Promise.resolve();

async function applyWindow(): Promise<void> {
  const monitor = await primaryMonitor();
  if (!monitor) return;
  screen = { left: monitor.position.x, top: monitor.position.y, width: monitor.size.width, scale: monitor.scaleFactor };
  const width = Math.ceil(WINDOW_WIDTH * screen.scale);
  const height = Math.ceil((SCREEN_GAP + windowHeight + SWING_ROOM) * screen.scale);
  const size = `${width} ${height}`;
  if (size !== appliedSize) await window.setSize(new PhysicalSize(width, height));
  appliedSize = size;

  const left = Math.round(screen.left + (screen.width - width) / 2);
  const top = isOnScreen ? screen.top : screen.top - 2 * height;
  const position = `${left} ${top}`;
  if (position !== appliedPosition) await window.setPosition(new PhysicalPosition(left, top));
  appliedPosition = position;
}

export function syncWindow(): Promise<void> {
  lastSync = lastSync.catch(() => {}).then(applyWindow);
  return lastSync;
}

// The larger of the last two shapes counts, so a smaller panel or list does not lose the cursor that opened it.
export function getIslandArea(): IslandArea {
  const halfWidth = (Math.max(shape.width, shapeBefore.width) / 2) * screen.scale;
  const middle = screen.left + screen.width / 2;
  const bottom = screen.top + (SCREEN_GAP + Math.max(shape.height, shapeBefore.height)) * screen.scale;
  return { left: middle - halfWidth, right: middle + halfWidth, bottom, screenTop: screen.top };
}

function play(island: HTMLElement, frames: PropertyIndexedKeyframes, duration: number, easing: string): Promise<Animation> {
  return island.animate(frames, { duration: reducedMotion.matches ? 0 : duration, easing }).finished;
}

export async function reshape(island: HTMLElement, next: Shape, isAnimated: boolean): Promise<void> {
  if (next.width === shape.width && next.height === shape.height) return;
  shapeBefore = shape;
  shape = next;
  const { width, height, borderRadius } = getComputedStyle(island);
  windowHeight = Math.max(parseFloat(height), next.height);
  await syncWindow();
  if (shape !== next) return;

  const radius = `${Math.min(next.height / 2, LARGEST_RADIUS)}px`;
  Object.assign(island.style, { width: `${next.width}px`, height: `${next.height}px`, borderRadius: radius });
  if (isAnimated) {
    const frames = { width: [width, `${next.width}px`], height: [height, `${next.height}px`], borderRadius: [borderRadius, radius] };
    // A spring would carry a tall panel past the bar's height and squash it, so shrinking only eases.
    await play(island, frames, 460, next.height < parseFloat(height) ? 'cubic-bezier(0.22, 1, 0.36, 1)' : RESHAPE_EASING);
  }
  if (shape !== next) return;
  windowHeight = next.height;
  await syncWindow();
}

export async function slideIn(island: HTMLElement): Promise<void> {
  isOnScreen = true;
  await syncWindow();
  const from = getComputedStyle(island).transform;
  island.style.transform = 'translateY(0)';
  await play(island, { transform: [from, 'translateY(0)'] }, 680, DROP_EASING);
}

export async function slideOut(island: HTMLElement): Promise<boolean> {
  isOnScreen = false;
  const from = getComputedStyle(island).transform;
  const to = `translateY(-${shape.height + 2 * SCREEN_GAP}px)`;
  island.style.transform = to;
  await play(island, { transform: [from, to] }, 260, 'cubic-bezier(0.5, 0, 0.75, 0.3)');
  if (isOnScreen) return false;
  await syncWindow();
  return true;
}
