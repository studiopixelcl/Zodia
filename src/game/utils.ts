import type { BoardPos, Direction } from "@/src/types/game";

export const BOARD_SIZE = 7;

export function inBounds(pos: BoardPos, size = BOARD_SIZE): boolean {
  return pos.x >= 0 && pos.y >= 0 && pos.x < size && pos.y < size;
}

export function samePos(a: BoardPos, b: BoardPos): boolean {
  return a.x === b.x && a.y === b.y;
}

export function manhattan(a: BoardPos, b: BoardPos): number {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

export function chebyshev(a: BoardPos, b: BoardPos): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

export function isLineOrShortDiag(a: BoardPos, b: BoardPos): boolean {
  const dx = Math.abs(a.x - b.x);
  const dy = Math.abs(a.y - b.y);
  return dx === 0 || dy === 0 || dx === dy;
}

export function isStraightLine(a: BoardPos, b: BoardPos): boolean {
  return a.x === b.x || a.y === b.y;
}

export function posKey(pos: BoardPos): string {
  return `${pos.x},${pos.y}`;
}

export function getCrossTiles(center: BoardPos, size = BOARD_SIZE): BoardPos[] {
  const candidates: BoardPos[] = [
    center,
    { x: center.x + 1, y: center.y },
    { x: center.x - 1, y: center.y },
    { x: center.x, y: center.y + 1 },
    { x: center.x, y: center.y - 1 },
  ];
  return candidates.filter((p) => inBounds(p, size));
}

export function getDirectionVector(from: BoardPos, to: BoardPos): { dx: number; dy: number } {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  return {
    dx: dx === 0 ? 0 : Math.sign(dx),
    dy: dy === 0 ? 0 : Math.sign(dy),
  };
}

export function stepToDirection(from: BoardPos, to: BoardPos): Direction | null {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dx) >= Math.abs(dy)) {
    if (dx > 0) return "e";
    if (dx < 0) return "o";
  } else {
    if (dy > 0) return "s";
    if (dy < 0) return "n";
  }
  return null;
}

/** PRNG determinista Mulberry32 (sin usar Math.random). */
export function nextRng(state: number): { value: number; nextState: number } {
  let t = (state + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { value, nextState: (state + 0x6d2b79f5) | 0 };
}

export function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}
