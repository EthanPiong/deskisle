export interface CursorPosition {
  x: number;
  y: number;
}

export interface IslandArea {
  left: number;
  right: number;
  bottom: number;
  screenTop: number;
}

export interface IslandState {
  raised: boolean;
  changingSince: number | null;
}

const RAISE_DELAY = 150;
const LOWER_DELAY = 400;
const EDGE_HEIGHT = 2;

export function updateIsland(state: IslandState, cursor: CursorPosition, area: IslandArea, now: number): IslandState {
  const reach = state.raised ? area.bottom : area.screenTop + EDGE_HEIGHT;
  const isPointedAt = cursor.x >= area.left && cursor.x <= area.right && cursor.y >= area.screenTop && cursor.y <= reach;
  if (isPointedAt === state.raised) return { raised: state.raised, changingSince: null };

  const changingSince = state.changingSince ?? now;
  const delay = state.raised ? LOWER_DELAY : RAISE_DELAY;
  if (now - changingSince < delay) return { raised: state.raised, changingSince };
  return { raised: isPointedAt, changingSince: null };
}
