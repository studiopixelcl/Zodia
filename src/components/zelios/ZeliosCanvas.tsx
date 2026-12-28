"use client";

import React, { useEffect, useRef } from "react";
import { isStraightLine, manhattan, posKey, samePos } from "@/src/game/utils";
import { findMovePath, getElementalAdvantage, getLineOfSightBlocker, getTileEffect } from "@/src/zelios/engine";
import type {
  BoardPos,
  ZeliosElement,
  ZeliosInteractionMode,
  ZeliosMatchState,
  ZeliosPreview,
  ZeliosUnit,
} from "@/src/zelios/types";

const ELEMENT_ICON: Record<ZeliosElement, string> = {
  Fuego: "🔥",
  Tierra: "🌿",
  Aire: "💨",
  Agua: "💧",
};

const ELEMENT_COLOR: Record<ZeliosElement, string> = {
  Fuego: "#fb923c",
  Tierra: "#34d399",
  Aire: "#38bdf8",
  Agua: "#60a5fa",
};

interface ZeliosCanvasProps {
  state: ZeliosMatchState;
  mode: ZeliosInteractionMode;
  reachableMoves: BoardPos[];
  rangeFootprint: BoardPos[];
  blockedLoSTiles: BoardPos[];
  targetTiles: BoardPos[];
  hoveredTile: BoardPos | null;
  preview: ZeliosPreview | null;
  onHoverTile: (pos: BoardPos | null) => void;
  onSelectTile: (pos: BoardPos) => void;
}

interface IsoMetrics {
  originX: number;
  originY: number;
  tileW: number;
  tileH: number;
  depth: number;
}

interface UnitAnim {
  vx: number;
  vy: number;
  hitFlash: number;
  lastHitSeq: number;
  recoilX: number;
  recoilY: number;
  lungeX: number;
  lungeY: number;
}

interface FloatingFx {
  seq: number;
  pos: BoardPos;
  value: string;
  color: string;
  startedAt: number;
  duration: number;
}

interface Shockwave {
  pos: BoardPos;
  color: string;
  startedAt: number;
  duration: number;
  maxRadius: number;
}

interface ProjectileFx {
  fromPos: BoardPos;
  toPos: BoardPos;
  color: string;
  startedAt: number;
  duration: number;
  isSlash: boolean;
}

interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  startedAt: number;
  duration: number;
}

function computeMetrics(width: number, height: number, boardSize: number): IsoMetrics {
  const maxByW = (width * 0.94) / (boardSize + 0.45);
  const maxByH = (height * 0.84) / (boardSize * 0.56 + 0.65);
  const tileW = Math.max(40, Math.min(maxByW, maxByH, 118));
  const tileH = tileW * 0.52;
  const depth = Math.max(9, Math.round(tileW * 0.17));
  const totalDiamondH = boardSize * tileH;
  const originX = width / 2;
  const originY = (height - totalDiamondH - depth * 1.1) / 2 + tileH * 0.66;
  return { originX, originY, tileW, tileH, depth };
}

function gridToScreen(x: number, y: number, m: IsoMetrics): { cx: number; cy: number } {
  return {
    cx: m.originX + (x - y) * (m.tileW / 2),
    cy: m.originY + (x + y) * (m.tileH / 2),
  };
}

function screenToGrid(px: number, py: number, m: IsoMetrics, boardSize: number): BoardPos | null {
  const dx = px - m.originX;
  const dy = py - m.originY;
  const gx = (dx / (m.tileW / 2) + dy / (m.tileH / 2)) / 2;
  const gy = (dy / (m.tileH / 2) - dx / (m.tileW / 2)) / 2;
  const rx = Math.round(gx);
  const ry = Math.round(gy);
  if (rx < 0 || ry < 0 || rx >= boardSize || ry >= boardSize) return null;
  if (Math.abs(gx - rx) + Math.abs(gy - ry) > 0.58) return null;
  return { x: rx, y: ry };
}

function traceDiamond(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number
): void {
  ctx.beginPath();
  ctx.moveTo(cx, cy - h / 2);
  ctx.lineTo(cx + w / 2, cy);
  ctx.lineTo(cx, cy + h / 2);
  ctx.lineTo(cx - w / 2, cy);
  ctx.closePath();
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  if (typeof ctx.roundRect === "function") {
    ctx.roundRect(x, y, w, h, r);
    return;
  }
  const rad = Math.min(r, w / 2, h / 2);
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

export function ZeliosCanvas({
  state,
  mode,
  reachableMoves,
  rangeFootprint,
  blockedLoSTiles,
  targetTiles,
  hoveredTile,
  preview,
  onHoverTile,
  onSelectTile,
}: ZeliosCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const metricsRef = useRef<IsoMetrics>({
    originX: 300,
    originY: 120,
    tileW: 64,
    tileH: 33,
    depth: 10,
  });

  const propsRef = useRef({
    state,
    mode,
    reachableMoves,
    rangeFootprint,
    blockedLoSTiles,
    targetTiles,
    hoveredTile,
    preview,
  });
  const animsRef = useRef<Map<string, UnitAnim>>(new Map());
  const avatarCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const fxRef = useRef<FloatingFx[]>([]);
  const wavesRef = useRef<Shockwave[]>([]);
  const projectilesRef = useRef<ProjectileFx[]>([]);
  const sparksRef = useRef<SparkParticle[]>([]);
  const critFlashRef = useRef<number>(0);
  const lastFxSeqRef = useRef<number>(0);

  useEffect(() => {
    propsRef.current = {
      state,
      mode,
      reachableMoves,
      rangeFootprint,
      blockedLoSTiles,
      targetTiles,
      hoveredTile,
      preview,
    };

    // Cargar retratos reales sin forzar CORS (evita bloqueo en imágenes externas/R2)
    for (const u of state.units) {
      if (u.avatarUrl && !avatarCacheRef.current.has(u.avatarUrl)) {
        const img = new Image();
        img.src = u.avatarUrl;
        avatarCacheRef.current.set(u.avatarUrl, img);
      }
    }

    const now = performance.now();
    const m = metricsRef.current;

    for (const ev of state.fx) {
      if (ev.seq <= lastFxSeqRef.current) continue;
      lastFxSeqRef.current = ev.seq;

      const elemColor = ev.element ? ELEMENT_COLOR[ev.element] : ev.color;
      const fxColor = ev.kind === "crit" ? "#facc15" : ev.kind === "damage" ? elemColor : ev.color;

      fxRef.current.push({
        seq: ev.seq,
        pos: ev.pos,
        value: ev.value,
        color: fxColor,
        startedAt: now,
        duration: ev.kind === "ko" ? 1400 : ev.kind === "crit" ? 1320 : 1020,
      });

      if (ev.kind === "crit") {
        critFlashRef.current = 0.55;
        wavesRef.current.push({
          pos: ev.pos,
          color: "#facc15",
          startedAt: now,
          duration: 600,
          maxRadius: 56,
        });
        wavesRef.current.push({
          pos: ev.pos,
          color: elemColor,
          startedAt: now + 60,
          duration: 460,
          maxRadius: 38,
        });
      } else if (
        ev.kind === "damage" ||
        ev.kind === "ko" ||
        ev.kind === "pet" ||
        ev.kind === "resonance" ||
        ev.kind === "heal" ||
        ev.kind === "shield" ||
        ev.kind === "tackle"
      ) {
        wavesRef.current.push({
          pos: ev.pos,
          color: fxColor,
          startedAt: now,
          duration: ev.kind === "ko" ? 720 : 480,
          maxRadius: ev.kind === "ko" ? 62 : 38,
        });
      }

      // Chispas radiales diferenciadas por elemento / crítico
      const targetPt = gridToScreen(ev.pos.x, ev.pos.y, m);
      const count =
        ev.kind === "ko"
          ? 20
          : ev.kind === "crit"
            ? 18
            : ev.kind === "damage" || ev.kind === "pet"
              ? 12
              : 6;
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + Math.random() * 0.45;
        const speed =
          ev.kind === "crit" || ev.kind === "ko"
            ? 1.9 + Math.random() * 2.4
            : ev.element === "Fuego"
              ? 1.4 + Math.random() * 1.9
              : 1.0 + Math.random() * 1.6;
        sparksRef.current.push({
          x: targetPt.cx,
          y: targetPt.cy - 18,
          vx: Math.cos(angle) * speed,
          vy:
            Math.sin(angle) * speed -
            (ev.element === "Fuego" ? 1.15 : ev.element === "Tierra" ? 0.25 : 0.6),
          color: ev.kind === "crit" && i % 2 === 0 ? "#fde047" : fxColor,
          size: ev.kind === "crit" || ev.kind === "ko" ? 3.5 : 2.5,
          startedAt: now,
          duration: 420 + Math.random() * 260,
        });
      }

      // Proyectil / estela energética elemental y embestida (lunge)
      if (ev.fromPos) {
        const dist = manhattan(ev.fromPos, ev.pos);
        projectilesRef.current.push({
          fromPos: ev.fromPos,
          toPos: ev.pos,
          color: fxColor,
          startedAt: now,
          duration: dist <= 1 ? 260 : 340,
          isSlash: dist <= 1,
        });

        const attacker = state.units.find(
          (u) => u.alive && samePos(u.pos, ev.fromPos!)
        );
        const defender = state.units.find((u) => samePos(u.pos, ev.pos));
        const fromPt = gridToScreen(ev.fromPos.x, ev.fromPos.y, m);
        const dx = targetPt.cx - fromPt.cx;
        const dy = targetPt.cy - fromPt.cy;
        const len = Math.hypot(dx, dy) || 1;

        if (attacker) {
          let aAnim = animsRef.current.get(attacker.id);
          if (!aAnim) {
            aAnim = {
              vx: attacker.pos.x,
              vy: attacker.pos.y,
              hitFlash: 0,
              lastHitSeq: attacker.lastHitSeq || 0,
              recoilX: 0,
              recoilY: 0,
              lungeX: 0,
              lungeY: 0,
            };
            animsRef.current.set(attacker.id, aAnim);
          }
          aAnim.lungeX = (dx / len) * 16;
          aAnim.lungeY = (dy / len) * 10;
        }

        if (defender) {
          let dAnim = animsRef.current.get(defender.id);
          if (!dAnim) {
            dAnim = {
              vx: defender.pos.x,
              vy: defender.pos.y,
              hitFlash: 1,
              lastHitSeq: defender.lastHitSeq || 0,
              recoilX: 0,
              recoilY: 0,
              lungeX: 0,
              lungeY: 0,
            };
            animsRef.current.set(defender.id, dAnim);
          }
          dAnim.recoilX = (dx / len) * 11;
          dAnim.recoilY = (dy / len) * 6;
        }
      }
    }
  }, [state, mode, reachableMoves, rangeFootprint, blockedLoSTiles, targetTiles, hoveredTile, preview]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let disposed = false;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(280, Math.floor(rect.width));
      const h = Math.max(260, Math.floor(rect.height));
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      metricsRef.current = computeMetrics(w, h, propsRef.current.state.boardSize);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const draw = (now: number) => {
      if (disposed) return;
      try {
        const {
          state: st,
          mode: curMode,
          reachableMoves: moves,
          rangeFootprint: footprint,
          blockedLoSTiles: blockedLoS,
          targetTiles: targets,
          hoveredTile: hover,
          preview: prev,
        } = propsRef.current;
        const w = container.clientWidth || 640;
        const h = container.clientHeight || 420;
        const m = metricsRef.current;

        ctx.clearRect(0, 0, w, h);

        // Fondo holográfico plateado/cian sutil (Guantes de Zodia de Mave)
        const bgGrad = ctx.createRadialGradient(
          m.originX,
          m.originY + (st.boardSize * m.tileH) / 2,
          Math.max(10, m.tileW * 0.5),
          m.originX,
          m.originY + (st.boardSize * m.tileH) / 2,
          Math.max(100, Math.max(w, h) * 0.65)
        );
        bgGrad.addColorStop(0, "rgba(14, 116, 144, 0.18)");
        bgGrad.addColorStop(0.55, "rgba(15, 23, 42, 0.35)");
        bgGrad.addColorStop(1, "rgba(2, 6, 15, 0.0)");
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, w, h);

        // Anillo orbital decorativo bajo el tablero
        ctx.save();
        ctx.translate(m.originX, m.originY + (st.boardSize * m.tileH) / 2 + m.depth * 0.6);
        ctx.strokeStyle = "rgba(56, 189, 248, 0.14)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(
          0,
          0,
          Math.max(10, st.boardSize * m.tileW * 0.56),
          Math.max(10, st.boardSize * m.tileH * 0.58),
          0,
          0,
          Math.PI * 2
        );
        ctx.stroke();
        ctx.restore();

        const moveSet = new Set(moves.map(posKey));
        const spawnSet = new Set(
          st.phase === "setup" ? st.playerSpawnTiles.map(posKey) : []
        );
        const rangeSet = new Set(footprint.map(posKey));
        const blockedSet = new Set(blockedLoS.map(posKey));
        const targetSet = new Set(targets.map(posKey));
        const affectedSet = new Set((prev?.affectedTiles || []).map(posKey));
        const activeUnit = st.units.find((u) => u.id === st.activeUnitId && u.alive);

        const isAllySupportMode =
          (curMode === "pet" && activeUnit?.petSkill?.targetKind === "ally") ||
          ((curMode === "skill-0" || curMode === "skill-1") &&
            activeUnit?.skills[curMode === "skill-0" ? 0 : 1]?.targetKind === "ally");

        // Dibujar losetas de atrás hacia adelante
        for (let sum = 0; sum <= (st.boardSize - 1) * 2; sum++) {
          for (let x = 0; x < st.boardSize; x++) {
            const y = sum - x;
            if (y < 0 || y >= st.boardSize) continue;
            const pos = { x, y };
            const key = posKey(pos);
            const { cx, cy } = gridToScreen(x, y, m);
            const tile = getTileEffect(st, pos);
            const isEven = (x + y) % 2 === 0;
            const isHovered = hover && samePos(hover, pos);
            const isMove = curMode === "move" && moveSet.has(key);
            const isInRange = curMode !== "move" && curMode !== "item" && rangeSet.has(key);
            const isBlockedLoS = curMode !== "move" && curMode !== "item" && blockedSet.has(key);
            const isTarget = curMode !== "move" && curMode !== "item" && targetSet.has(key);
            const isAffected = affectedSet.has(key);

            // Laterales 2.5D del tablero
            ctx.beginPath();
            ctx.moveTo(cx - m.tileW / 2, cy);
            ctx.lineTo(cx, cy + m.tileH / 2);
            ctx.lineTo(cx, cy + m.tileH / 2 + m.depth);
            ctx.lineTo(cx - m.tileW / 2, cy + m.depth);
            ctx.closePath();
            ctx.fillStyle = tile?.kind === "zodia_corrupt" ? "#2d0b14" : "#0b1322";
            ctx.fill();

            ctx.beginPath();
            ctx.moveTo(cx + m.tileW / 2, cy);
            ctx.lineTo(cx, cy + m.tileH / 2);
            ctx.lineTo(cx, cy + m.tileH / 2 + m.depth);
            ctx.lineTo(cx + m.tileW / 2, cy + m.depth);
            ctx.closePath();
            ctx.fillStyle = tile?.kind === "zodia_corrupt" ? "#1f070e" : "#070c17";
            ctx.fill();

            // Cara superior
            traceDiamond(ctx, cx, cy, m.tileW, m.tileH);
            let fill = isEven ? "rgba(18, 28, 46, 0.92)" : "rgba(13, 21, 36, 0.94)";
            let stroke = "rgba(148, 163, 184, 0.16)";
            let lw = 1;

            if (tile?.kind === "zodia_pure") {
              const pulse = 0.22 + 0.08 * Math.sin(now * 0.004 + x + y);
              fill = `rgba(14, 116, 144, ${pulse + tile.intensity * 0.12})`;
              stroke = "rgba(34, 211, 238, 0.72)";
              lw = 1.4;
            } else if (tile?.kind === "zodia_corrupt") {
              const pulse = 0.26 + 0.1 * Math.sin(now * 0.005 + x * 2);
              fill = `rgba(159, 18, 57, ${pulse})`;
              stroke = "rgba(251, 113, 133, 0.75)";
              lw = 1.4;
            } else if (tile?.kind === "cover") {
              fill = "rgba(51, 65, 85, 0.95)";
              stroke = "rgba(203, 213, 225, 0.35)";
            }

            ctx.fillStyle = fill;
            ctx.fill();
            ctx.strokeStyle = stroke;
            ctx.lineWidth = lw;
            ctx.stroke();

            // 0) Casillas de posicionamiento inicial (fase setup)
            if (st.phase === "setup" && spawnSet.has(key)) {
              const pulse = 0.24 + 0.12 * Math.sin(now * 0.006 + x + y);
              traceDiamond(ctx, cx, cy, m.tileW * 0.9, m.tileH * 0.9);
              ctx.fillStyle = isHovered
                ? "rgba(34, 211, 238, 0.45)"
                : `rgba(56, 189, 248, ${pulse})`;
              ctx.fill();
              ctx.strokeStyle = "rgba(125, 211, 252, 0.95)";
              ctx.lineWidth = 1.8;
              ctx.stroke();
            }

            // 1) Capa de alcance completo del ataque/habilidad (con distinción LdV estilo Dofus/Wakfu)
            if (isInRange && !isTarget && !isAffected) {
              traceDiamond(ctx, cx, cy, m.tileW * 0.92, m.tileH * 0.92);
              if (isBlockedLoS) {
                ctx.fillStyle = "rgba(15, 23, 42, 0.56)";
                ctx.fill();
                ctx.strokeStyle = "rgba(148, 163, 184, 0.35)";
                ctx.lineWidth = 1;
                ctx.stroke();
                // Pequeña cruz tenue indicando Sin Línea de Visión
                ctx.save();
                ctx.strokeStyle = "rgba(248, 113, 113, 0.42)";
                ctx.lineWidth = 1.2;
                ctx.beginPath();
                ctx.moveTo(cx - 5, cy - 3);
                ctx.lineTo(cx + 5, cy + 3);
                ctx.moveTo(cx + 5, cy - 3);
                ctx.lineTo(cx - 5, cy + 3);
                ctx.stroke();
                ctx.restore();
              } else {
                ctx.fillStyle = isAllySupportMode
                  ? "rgba(52, 211, 153, 0.12)"
                  : curMode === "pet"
                    ? "rgba(167, 139, 250, 0.13)"
                    : curMode === "attack"
                      ? "rgba(251, 146, 60, 0.14)"
                      : "rgba(244, 63, 94, 0.13)";
                ctx.fill();
                ctx.strokeStyle = isAllySupportMode
                  ? "rgba(52, 211, 153, 0.45)"
                  : curMode === "pet"
                    ? "rgba(167, 139, 250, 0.48)"
                    : curMode === "attack"
                      ? "rgba(251, 146, 60, 0.55)"
                      : "rgba(251, 113, 133, 0.48)";
                ctx.lineWidth = 1.2;
                ctx.stroke();
              }
            }

            // 2) Overlay de movimiento o blanco válido
            if (isMove) {
              traceDiamond(ctx, cx, cy, m.tileW * 0.9, m.tileH * 0.9);
              ctx.fillStyle = isHovered ? "rgba(34, 211, 238, 0.38)" : "rgba(34, 211, 238, 0.15)";
              ctx.fill();
              ctx.strokeStyle = "rgba(103, 232, 249, 0.78)";
              ctx.lineWidth = 1.35;
              ctx.stroke();
            } else if (isTarget || isAffected) {
              const pulse = 0.25 + 0.1 * Math.sin(now * 0.007);
              traceDiamond(ctx, cx, cy, m.tileW * 0.92, m.tileH * 0.92);
              ctx.fillStyle = isAffected
                ? isAllySupportMode
                  ? "rgba(52, 211, 153, 0.48)"
                  : "rgba(244, 63, 94, 0.48)"
                : isAllySupportMode
                  ? `rgba(52, 211, 153, ${pulse})`
                  : curMode === "pet"
                    ? `rgba(167, 139, 250, ${pulse})`
                    : `rgba(244, 63, 94, ${pulse})`;
              ctx.fill();
              ctx.strokeStyle = isAllySupportMode
                ? "rgba(110, 231, 183, 0.95)"
                : curMode === "pet"
                  ? "rgba(196, 181, 253, 0.95)"
                  : "rgba(253, 164, 175, 0.95)";
              ctx.lineWidth = 1.8;
              ctx.stroke();
            } else if (isHovered) {
              traceDiamond(ctx, cx, cy, m.tileW * 0.95, m.tileH * 0.95);
              ctx.strokeStyle = "rgba(226, 232, 240, 0.65)";
              ctx.lineWidth = 1.4;
              ctx.stroke();
            }

            // Bloque 2.5D para cobertura (ruinas / convoy)
            if (tile?.kind === "cover") {
              const boxH = m.tileH * 0.55;
              traceDiamond(ctx, cx, cy - boxH, m.tileW * 0.68, m.tileH * 0.68);
              ctx.fillStyle = "#334155";
              ctx.fill();
              ctx.strokeStyle = "rgba(203, 213, 225, 0.45)";
              ctx.stroke();

              ctx.beginPath();
              ctx.moveTo(cx - m.tileW * 0.34, cy - boxH);
              ctx.lineTo(cx, cy - boxH + m.tileH * 0.34);
              ctx.lineTo(cx, cy + m.tileH * 0.34);
              ctx.lineTo(cx - m.tileW * 0.34, cy);
              ctx.closePath();
              ctx.fillStyle = "#1e293b";
              ctx.fill();

              ctx.beginPath();
              ctx.moveTo(cx + m.tileW * 0.34, cy - boxH);
              ctx.lineTo(cx, cy - boxH + m.tileH * 0.34);
              ctx.lineTo(cx, cy + m.tileH * 0.34);
              ctx.lineTo(cx + m.tileW * 0.34, cy);
              ctx.closePath();
              ctx.fillStyle = "#0f172a";
              ctx.fill();
            }

            // Etiqueta sutil en nodos especiales
            if (tile?.kind === "zodia_pure" || tile?.kind === "zodia_corrupt") {
              ctx.fillStyle =
                tile.kind === "zodia_pure"
                  ? "rgba(165, 243, 252, 0.9)"
                  : "rgba(253, 164, 175, 0.9)";
              ctx.font = `700 ${Math.max(9, Math.round(m.tileW * 0.13))}px sans-serif`;
              ctx.textAlign = "center";
              ctx.fillText(
                tile.kind === "zodia_pure" ? "✦".repeat(Math.max(1, tile.intensity)) : "⚠",
                cx,
                cy + 3
              );
            }
          }
        }

        // Trayectoria real BFS de movimiento (rodeando obstáculos) + Inercia
        if (curMode === "move" && activeUnit && hover && moveSet.has(posKey(hover))) {
          const path = findMovePath(st, activeUnit, hover);
          if (path.length > 0) {
            const inertia =
              isStraightLine(activeUnit.pos, hover) &&
              path.length === manhattan(activeUnit.pos, hover) &&
              path.length >= 2;
            ctx.save();
            ctx.beginPath();
            const start = gridToScreen(activeUnit.pos.x, activeUnit.pos.y, m);
            ctx.moveTo(start.cx, start.cy - 4);
            for (const step of path) {
              const pt = gridToScreen(step.x, step.y, m);
              ctx.lineTo(pt.cx, pt.cy - 4);
            }
            ctx.setLineDash([5, 4]);
            ctx.strokeStyle = inertia ? "#38bdf8" : "#e2e8f0";
            ctx.lineWidth = inertia ? 2.8 : 2.2;
            ctx.stroke();
            ctx.setLineDash([]);
            for (const step of path) {
              const pt = gridToScreen(step.x, step.y, m);
              ctx.fillStyle = inertia ? "#38bdf8" : "#f8fafc";
              ctx.beginPath();
              ctx.arc(pt.cx, pt.cy - 4, 3, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
          }
        }

        // Rayo visual de Línea de Visión bloqueada (estilo Dofus/Wakfu)
        if (
          curMode !== "move" &&
          curMode !== "item" &&
          curMode !== "pet" &&
          activeUnit &&
          hover &&
          blockedSet.has(posKey(hover))
        ) {
          const blocker = getLineOfSightBlocker(st, activeUnit.pos, hover);
          if (blocker) {
            const from = gridToScreen(activeUnit.pos.x, activeUnit.pos.y, m);
            const mid = gridToScreen(blocker.x, blocker.y, m);
            const to = gridToScreen(hover.x, hover.y, m);
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(from.cx, from.cy - 10);
            ctx.lineTo(mid.cx, mid.cy - 10);
            ctx.strokeStyle = "rgba(251, 146, 60, 0.8)";
            ctx.lineWidth = 2;
            ctx.stroke();

            ctx.beginPath();
            ctx.setLineDash([4, 4]);
            ctx.moveTo(mid.cx, mid.cy - 10);
            ctx.lineTo(to.cx, to.cy - 10);
            ctx.strokeStyle = "rgba(248, 113, 113, 0.65)";
            ctx.lineWidth = 1.6;
            ctx.stroke();
            ctx.setLineDash([]);

            ctx.fillStyle = "#ef4444";
            ctx.font = "900 13px sans-serif";
            ctx.textAlign = "center";
            ctx.fillText("✕", mid.cx, mid.cy - 20);
            ctx.restore();
          }
        }

        // Ondas de impacto (shockwaves) — con protección anti-radio negativo
        wavesRef.current = wavesRef.current.filter(
          (sw) => now - sw.startedAt < sw.duration
        );
        for (const sw of wavesRef.current) {
          const rawT = (now - sw.startedAt) / Math.max(1, sw.duration);
          if (rawT < 0) continue;
          const t = Math.min(1, rawT);
          const rx = Math.max(1, sw.maxRadius * t);
          const ry = Math.max(1, sw.maxRadius * 0.52 * t);
          const { cx, cy } = gridToScreen(sw.pos.x, sw.pos.y, m);
          ctx.save();
          ctx.globalAlpha = Math.max(0, 1 - t);
          ctx.strokeStyle = sw.color;
          ctx.lineWidth = Math.max(0.8, 2.8 * (1 - t * 0.5));
          ctx.beginPath();
          ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // Dibujar unidades ordenadas por profundidad (x + y)
        const aliveUnits = st.units
          .filter((u) => u.alive)
          .sort((a, b) => a.pos.x + a.pos.y - (b.pos.x + b.pos.y));

        for (const u of aliveUnits) {
          let anim = animsRef.current.get(u.id);
          if (!anim) {
            anim = {
              vx: u.pos.x,
              vy: u.pos.y,
              hitFlash: 0,
              lastHitSeq: u.lastHitSeq || 0,
              recoilX: 0,
              recoilY: 0,
              lungeX: 0,
              lungeY: 0,
            };
            animsRef.current.set(u.id, anim);
          }
          anim.vx += (u.pos.x - anim.vx) * 0.22;
          anim.vy += (u.pos.y - anim.vy) * 0.22;
          anim.recoilX *= 0.78;
          anim.recoilY *= 0.78;
          anim.lungeX *= 0.76;
          anim.lungeY *= 0.76;
          if ((u.lastHitSeq || 0) > anim.lastHitSeq) {
            anim.lastHitSeq = u.lastHitSeq || 0;
            anim.hitFlash = 1;
          }
          anim.hitFlash = Math.max(0, anim.hitFlash - 0.08);

          const basePt = gridToScreen(anim.vx, anim.vy, m);
          const cx = basePt.cx + anim.lungeX + anim.recoilX;
          const cy = basePt.cy + anim.lungeY + anim.recoilY;
          const isActive = u.id === st.activeUnitId;
          const isValidTargetUnit =
            curMode !== "move" &&
            curMode !== "item" &&
            targetSet.has(posKey(u.pos)) &&
            u.id !== st.activeUnitId;
          const bob = Math.sin(now * 0.0045 + u.spd) * (u.isPillar ? 0.5 : 2.3);
          const radius = Math.max(15, m.tileW * (u.isBoss ? 0.27 : 0.23));
          const unitY = cy - radius * 0.85 + bob;

          // Sombra en suelo + anillo de turno activo / mira de blanco
          ctx.save();
          ctx.beginPath();
          ctx.ellipse(basePt.cx, basePt.cy + 2, radius * 0.92, radius * 0.44, 0, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
          ctx.fill();

          if (isActive) {
            const glow = 0.72 + 0.28 * Math.sin(now * 0.007);
            ctx.strokeStyle =
              u.team === "zelios"
                ? `rgba(34, 211, 238, ${glow})`
                : `rgba(251, 113, 133, ${glow})`;
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.ellipse(basePt.cx, basePt.cy + 2, radius * 1.28, radius * 0.6, 0, 0, Math.PI * 2);
            ctx.stroke();
          }

          if (isValidTargetUnit) {
            const pulse = 0.7 + 0.3 * Math.sin(now * 0.009);
            ctx.strokeStyle = isAllySupportMode
              ? `rgba(52, 211, 153, ${pulse})`
              : `rgba(251, 113, 133, ${pulse})`;
            ctx.lineWidth = 2.2;
            ctx.setLineDash([4, 3]);
            ctx.beginPath();
            ctx.ellipse(basePt.cx, basePt.cy + 2, radius * 1.42, radius * 0.68, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
          }
          ctx.restore();

          // Aura sutil de jefe o arquitecto
          if (u.isBoss || u.isArchitect) {
            ctx.save();
            const auraR = radius * 1.35 + Math.sin(now * 0.005) * 2.5;
            const aura = ctx.createRadialGradient(cx, unitY, radius * 0.4, cx, unitY, Math.max(2, auraR));
            aura.addColorStop(0, u.isBoss ? "rgba(244, 63, 94, 0.28)" : "rgba(56, 189, 248, 0.28)");
            aura.addColorStop(1, "rgba(0, 0, 0, 0)");
            ctx.fillStyle = aura;
            ctx.beginPath();
            ctx.arc(cx, unitY, Math.max(2, auraR), 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }

          // Ficha circular holográfica del personaje
          ctx.save();
          ctx.beginPath();
          ctx.arc(cx, unitY, radius, 0, Math.PI * 2);
          ctx.fillStyle = u.team === "zelios" ? "#0b192c" : "#220a14";
          ctx.fill();

          const img = u.avatarUrl ? avatarCacheRef.current.get(u.avatarUrl) : undefined;
          if (img && img.complete && img.naturalWidth > 0) {
            try {
              ctx.save();
              ctx.beginPath();
              ctx.arc(cx, unitY, Math.max(2, radius - 2), 0, Math.PI * 2);
              ctx.clip();
              ctx.drawImage(img, cx - radius, unitY - radius, radius * 2, radius * 2);
              ctx.restore();
            } catch {
              ctx.fillStyle = u.accent;
              ctx.font = `700 ${Math.round(radius * 1.05)}px serif`;
              ctx.textAlign = "center";
              ctx.textBaseline = "middle";
              ctx.fillText(u.glyph, cx, unitY + 1);
            }
          } else {
            ctx.fillStyle = u.accent;
            ctx.font = `700 ${Math.round(radius * 1.05)}px serif`;
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(u.glyph, cx, unitY + 1);
          }

          // Flash blanco breve al recibir daño
          if (anim.hitFlash > 0.1) {
            ctx.fillStyle = `rgba(255, 255, 255, ${anim.hitFlash * 0.55})`;
            ctx.beginPath();
            ctx.arc(cx, unitY, radius, 0, Math.PI * 2);
            ctx.fill();
          }

          // Borde brillante del equipo/jefe
          ctx.strokeStyle =
            anim.hitFlash > 0.2
              ? "#ffffff"
              : u.isBoss
                ? "#facc15"
                : u.team === "zelios"
                  ? "#38bdf8"
                  : "#fb7185";
          ctx.lineWidth = u.isBoss ? 3 : 2.3;
          ctx.beginPath();
          ctx.arc(cx, unitY, radius, 0, Math.PI * 2);
          ctx.stroke();

          if (u.isBoss || u.isArchitect) {
            ctx.fillStyle = u.isBoss ? "#facc15" : "#38bdf8";
            ctx.font = `900 ${Math.max(9, Math.round(radius * 0.55))}px sans-serif`;
            ctx.textAlign = "center";
            ctx.fillText(u.isBoss ? "♛" : "⚙", cx + radius * 0.72, unitY - radius * 0.68);
          }

          // Barra compacta de HP + Escudo + ícono elemental
          const barW = Math.max(36, radius * 2.35);
          const barH = 5;
          const bx = cx - barW / 2;
          const by = unitY - radius - 11;
          ctx.fillStyle = "rgba(2, 6, 15, 0.85)";
          ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
          const hpRatio = Math.max(0, Math.min(1, u.hp / Math.max(1, u.maxHp)));
          ctx.fillStyle = u.team === "zelios" ? "#22d3ee" : "#f43f5e";
          ctx.fillRect(bx, by, barW * hpRatio, barH);
          if (u.shield > 0) {
            const shRatio = Math.min(1, u.shield / Math.max(1, u.maxHp));
            ctx.fillStyle = "#38bdf8";
            ctx.fillRect(bx, by - 3, barW * shRatio, 2);
          }

          // Ícono elemental notorio junto a la barra de vida
          ctx.font = `${Math.max(10, Math.round(radius * 0.56))}px sans-serif`;
          ctx.textAlign = "right";
          ctx.textBaseline = "middle";
          ctx.fillText(ELEMENT_ICON[u.element] || "✦", bx - 3, by + 2.5);

          // Etiqueta directa de ventaja elemental sobre enemigos al apuntar
          if (
            st.phase === "active" &&
            activeUnit &&
            u.team !== activeUnit.team &&
            !isAllySupportMode &&
            (curMode === "attack" || curMode === "skill-0" || curMode === "skill-1" || curMode === "pet")
          ) {
            const adv = getElementalAdvantage(activeUnit.element, u.element);
            if (adv !== "neutral") {
              const badgeTxt = adv === "super" ? "▲ +35%" : "▼ -25%";
              const bw = 46;
              const pillX = cx - bw / 2;
              const pillY = by - 19;
              ctx.fillStyle =
                adv === "super" ? "rgba(6, 78, 59, 0.92)" : "rgba(136, 19, 55, 0.92)";
              ctx.strokeStyle = adv === "super" ? "#34d399" : "#fb7185";
              ctx.lineWidth = 1;
              drawRoundedRectPath(ctx, pillX, pillY, bw, 14, 5);
              ctx.fill();
              ctx.stroke();
              ctx.fillStyle = adv === "super" ? "#a7f3d0" : "#fecdd3";
              ctx.font = "800 9px sans-serif";
              ctx.textAlign = "center";
              ctx.textBaseline = "middle";
              ctx.fillText(badgeTxt, cx, pillY + 7);
            }
          }

          ctx.fillStyle = "rgba(241, 245, 249, 0.92)";
          ctx.font = `600 ${Math.max(9, Math.round(m.tileW * 0.125))}px sans-serif`;
          ctx.textAlign = "center";
          ctx.fillText(u.name.split(" ")[0], cx, cy + m.tileH * 0.38);
          ctx.restore();
        }

        // Destello dorado suave de pantalla en Golpe Crítico (sin mover el tablero)
        if (critFlashRef.current > 0.01) {
          ctx.save();
          ctx.fillStyle = `rgba(250, 204, 21, ${critFlashRef.current * 0.18})`;
          ctx.fillRect(0, 0, w, h);
          ctx.restore();
          critFlashRef.current *= 0.86;
        }

        // Proyectiles energéticos y tajos (slash arcs)
        projectilesRef.current = projectilesRef.current.filter(
          (p) => now - p.startedAt < p.duration
        );
        for (const p of projectilesRef.current) {
          const rawT = (now - p.startedAt) / Math.max(1, p.duration);
          if (rawT < 0) continue;
          const t = Math.min(1, rawT);
          const from = gridToScreen(p.fromPos.x, p.fromPos.y, m);
          const to = gridToScreen(p.toPos.x, p.toPos.y, m);
          const px = from.cx + (to.cx - from.cx) * t;
          const py = from.cy - 20 + (to.cy - from.cy) * t - Math.sin(t * Math.PI) * 18;

          ctx.save();
          if (p.isSlash) {
            ctx.globalAlpha = Math.max(0, 1 - t);
            ctx.strokeStyle = p.color;
            ctx.lineWidth = Math.max(1.5, 4.5 * (1 - t));
            ctx.beginPath();
            const startAng = -Math.PI * 0.8 + t * 0.4;
            ctx.arc(
              to.cx,
              to.cy - 18,
              Math.max(8, m.tileW * 0.34),
              startAng,
              startAng + Math.PI * 0.95
            );
            ctx.stroke();
          } else {
            const grad = ctx.createLinearGradient(from.cx, from.cy - 20, px, py);
            grad.addColorStop(0, "rgba(255,255,255,0)");
            grad.addColorStop(1, p.color);
            ctx.strokeStyle = grad;
            ctx.lineWidth = 3.5;
            ctx.beginPath();
            ctx.moveTo(
              from.cx + (px - from.cx) * 0.35,
              from.cy - 20 + (py - (from.cy - 20)) * 0.35
            );
            ctx.lineTo(px, py);
            ctx.stroke();

            ctx.fillStyle = "#ffffff";
            ctx.beginPath();
            ctx.arc(px, py, 5, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = p.color;
            ctx.globalAlpha = 0.5;
            ctx.beginPath();
            ctx.arc(px, py, 10, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }

        // Chispas radiales
        sparksRef.current = sparksRef.current.filter((sp) => now - sp.startedAt < sp.duration);
        for (const sp of sparksRef.current) {
          const rawT = (now - sp.startedAt) / Math.max(1, sp.duration);
          if (rawT < 0) continue;
          const t = Math.min(1, rawT);
          const x = sp.x + sp.vx * t * 34;
          const y = sp.y + sp.vy * t * 34 + t * t * 14;
          ctx.save();
          ctx.globalAlpha = Math.max(0, 1 - t);
          ctx.fillStyle = sp.color;
          ctx.beginPath();
          ctx.arc(x, y, Math.max(0.6, sp.size * (1 - t * 0.5)), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // Textos flotantes FX
        fxRef.current = fxRef.current.filter((f) => now - f.startedAt < f.duration);
        for (const f of fxRef.current) {
          const rawT = (now - f.startedAt) / Math.max(1, f.duration);
          if (rawT < 0) continue;
          const t = Math.min(1, rawT);
          const { cx, cy } = gridToScreen(f.pos.x, f.pos.y, m);
          const rise = t * 44;
          ctx.save();
          ctx.globalAlpha = t > 0.7 ? Math.max(0, 1 - (t - 0.7) / 0.3) : 1;
          ctx.font = "800 13px sans-serif";
          ctx.textAlign = "center";
          ctx.lineWidth = 3;
          ctx.strokeStyle = "rgba(2, 6, 15, 0.92)";
          ctx.strokeText(f.value, cx, cy - 36 - rise);
          ctx.fillStyle = f.color;
          ctx.fillText(f.value, cx, cy - 36 - rise);
          ctx.restore();
        }

        // Tooltip compacto cuando el cursor pasa sobre una unidad
        if (hover) {
          const hoveredUnit: ZeliosUnit | undefined = st.units.find(
            (u) => u.alive && samePos(u.pos, hover)
          );
          if (hoveredUnit) {
            const { cx, cy } = gridToScreen(hover.x, hover.y, m);
            const label = `${hoveredUnit.name} · ${hoveredUnit.hp}/${hoveredUnit.maxHp} HP${
              hoveredUnit.shield > 0 ? ` (+${hoveredUnit.shield})` : ""
            }`;
            ctx.save();
            ctx.font = "600 11px sans-serif";
            const tw = ctx.measureText(label).width + 16;
            const tx = Math.max(8, Math.min(w - tw - 8, cx - tw / 2));
            const ty = Math.max(8, cy - m.tileW * 0.78);
            ctx.fillStyle = "rgba(7, 13, 25, 0.94)";
            ctx.strokeStyle =
              hoveredUnit.team === "zelios"
                ? "rgba(34,211,238,0.65)"
                : "rgba(244,63,94,0.65)";
            ctx.lineWidth = 1;
            drawRoundedRectPath(ctx, tx, ty, tw, 22, 6);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = "#f8fafc";
            ctx.textAlign = "left";
            ctx.textBaseline = "middle";
            ctx.fillText(label, tx + 8, ty + 11);
            ctx.restore();
          }
        }
      } catch (err) {
        console.error("[ZeliosCanvas] Frame error safely caught:", err);
      } finally {
        if (!disposed) {
          rafId = requestAnimationFrame(draw);
        }
      }
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  const handlePointer = (e: React.PointerEvent<HTMLCanvasElement>, isClick: boolean) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const pos = screenToGrid(px, py, metricsRef.current, propsRef.current.state.boardSize);
    if (isClick) {
      if (pos) onSelectTile(pos);
    } else {
      onHoverTile(pos);
    }
  };

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full min-h-[300px] select-none overflow-hidden rounded-2xl border border-cyan-500/20 bg-[#040914]/90"
    >
      <canvas
        ref={canvasRef}
        className="block h-full w-full cursor-pointer touch-none"
        onPointerMove={(e) => handlePointer(e, false)}
        onPointerLeave={() => onHoverTile(null)}
        onPointerDown={(e) => handlePointer(e, true)}
      />
    </div>
  );
}
