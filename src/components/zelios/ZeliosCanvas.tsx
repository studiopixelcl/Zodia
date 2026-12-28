"use client";

import React, { useEffect, useRef } from "react";
import { isStraightLine, manhattan, posKey, samePos } from "@/src/game/utils";
import { getTileEffect } from "@/src/zelios/engine";
import type {
  BoardPos,
  ZeliosInteractionMode,
  ZeliosMatchState,
  ZeliosPreview,
  ZeliosUnit,
} from "@/src/zelios/types";

interface ZeliosCanvasProps {
  state: ZeliosMatchState;
  mode: ZeliosInteractionMode;
  reachableMoves: BoardPos[];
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

export function ZeliosCanvas({
  state,
  mode,
  reachableMoves,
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
    targetTiles,
    hoveredTile,
    preview,
  });
  const animsRef = useRef<Map<string, UnitAnim>>(new Map());
  const avatarCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const fxRef = useRef<FloatingFx[]>([]);
  const wavesRef = useRef<Shockwave[]>([]);
  const lastFxSeqRef = useRef<number>(0);

  useEffect(() => {
    propsRef.current = { state, mode, reachableMoves, targetTiles, hoveredTile, preview };

    // Cargar retratos nuevos
    for (const u of state.units) {
      if (u.avatarUrl && !avatarCacheRef.current.has(u.avatarUrl)) {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.src = u.avatarUrl;
        avatarCacheRef.current.set(u.avatarUrl, img);
      }
    }

    const now = performance.now();
    for (const ev of state.fx) {
      if (ev.seq <= lastFxSeqRef.current) continue;
      lastFxSeqRef.current = ev.seq;
      fxRef.current.push({
        seq: ev.seq,
        pos: ev.pos,
        value: ev.value,
        color: ev.color,
        startedAt: now,
        duration: ev.kind === "ko" ? 1350 : 980,
      });
      if (
        ev.kind === "crit" ||
        ev.kind === "damage" ||
        ev.kind === "ko" ||
        ev.kind === "pet" ||
        ev.kind === "resonance"
      ) {
        wavesRef.current.push({
          pos: ev.pos,
          color: ev.color,
          startedAt: now,
          duration: ev.kind === "ko" ? 680 : 460,
          maxRadius: ev.kind === "ko" ? 56 : ev.kind === "crit" ? 46 : 34,
        });
      }
    }
  }, [state, mode, reachableMoves, targetTiles, hoveredTile, preview]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;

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
      const { state: st, mode: curMode, reachableMoves: moves, targetTiles: targets, hoveredTile: hover, preview: prev } = propsRef.current;
      const w = container.clientWidth || 640;
      const h = container.clientHeight || 420;
      const m = metricsRef.current;

      ctx.clearRect(0, 0, w, h);

      // Fondo holográfico plateado/cian sutil (estilo Guantes de Zodia de Mave)
      const bgGrad = ctx.createRadialGradient(
        m.originX,
        m.originY + (st.boardSize * m.tileH) / 2,
        m.tileW * 0.5,
        m.originX,
        m.originY + (st.boardSize * m.tileH) / 2,
        Math.max(w, h) * 0.65
      );
      bgGrad.addColorStop(0, "rgba(14, 116, 144, 0.16)");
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
      ctx.ellipse(0, 0, st.boardSize * m.tileW * 0.56, st.boardSize * m.tileH * 0.58, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      const moveSet = new Set(moves.map(posKey));
      const targetSet = new Set(targets.map(posKey));
      const affectedSet = new Set((prev?.affectedTiles || []).map(posKey));
      const activeUnit = st.units.find((u) => u.id === st.activeUnitId && u.alive);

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
          const isTarget = curMode !== "move" && targetSet.has(key);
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

          // Overlay de movimiento / ataque / habilidad / mascota
          if (isMove) {
            traceDiamond(ctx, cx, cy, m.tileW * 0.9, m.tileH * 0.9);
            ctx.fillStyle = isHovered ? "rgba(34, 211, 238, 0.36)" : "rgba(34, 211, 238, 0.14)";
            ctx.fill();
            ctx.strokeStyle = "rgba(103, 232, 249, 0.75)";
            ctx.lineWidth = 1.3;
            ctx.stroke();
          } else if (isTarget || isAffected) {
            traceDiamond(ctx, cx, cy, m.tileW * 0.92, m.tileH * 0.92);
            const isAllyMode = curMode === "pet" && activeUnit?.petSkill?.targetKind === "ally";
            const isSupport =
              isAllyMode ||
              ((curMode === "skill-0" || curMode === "skill-1") &&
                activeUnit?.skills[curMode === "skill-0" ? 0 : 1]?.targetKind === "ally");
            ctx.fillStyle = isAffected
              ? isSupport
                ? "rgba(52, 211, 153, 0.42)"
                : "rgba(244, 63, 94, 0.42)"
              : isSupport
                ? "rgba(52, 211, 153, 0.16)"
                : "rgba(244, 63, 94, 0.2)";
            ctx.fill();
            ctx.strokeStyle = isSupport
              ? "rgba(52, 211, 153, 0.85)"
              : "rgba(251, 113, 133, 0.85)";
            ctx.lineWidth = 1.4;
            ctx.stroke();
          } else if (isHovered) {
            traceDiamond(ctx, cx, cy, m.tileW * 0.95, m.tileH * 0.95);
            ctx.strokeStyle = "rgba(226, 232, 240, 0.6)";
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

          // Etiqueta sutil en nodos especiales (Brújula, Núcleo, Grieta)
          if (tile?.kind === "zodia_pure" || tile?.kind === "zodia_corrupt") {
            ctx.fillStyle = tile.kind === "zodia_pure" ? "rgba(165, 243, 252, 0.9)" : "rgba(253, 164, 175, 0.9)";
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

      // Trayectoria de movimiento + indicador de Inercia
      if (curMode === "move" && activeUnit && hover && moveSet.has(posKey(hover))) {
        const from = gridToScreen(activeUnit.pos.x, activeUnit.pos.y, m);
        const to = gridToScreen(hover.x, hover.y, m);
        const inertia = isStraightLine(activeUnit.pos, hover) && manhattan(activeUnit.pos, hover) >= 2;
        ctx.save();
        ctx.beginPath();
        ctx.setLineDash([5, 5]);
        ctx.moveTo(from.cx, from.cy - 4);
        ctx.lineTo(to.cx, to.cy - 4);
        ctx.strokeStyle = inertia ? "#38bdf8" : "rgba(226, 232, 240, 0.7)";
        ctx.lineWidth = inertia ? 2.5 : 1.8;
        ctx.stroke();
        ctx.restore();
      }

      // Ondas de impacto (shockwaves)
      wavesRef.current = wavesRef.current.filter((sw) => now - sw.startedAt < sw.duration);
      for (const sw of wavesRef.current) {
        const t = (now - sw.startedAt) / sw.duration;
        const { cx, cy } = gridToScreen(sw.pos.x, sw.pos.y, m);
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - t);
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = 2.6 * (1 - t * 0.5);
        ctx.beginPath();
        ctx.ellipse(cx, cy, sw.maxRadius * t, sw.maxRadius * 0.52 * t, 0, 0, Math.PI * 2);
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
          anim = { vx: u.pos.x, vy: u.pos.y, hitFlash: 0, lastHitSeq: u.lastHitSeq || 0 };
          animsRef.current.set(u.id, anim);
        }
        anim.vx += (u.pos.x - anim.vx) * 0.22;
        anim.vy += (u.pos.y - anim.vy) * 0.22;
        if ((u.lastHitSeq || 0) > anim.lastHitSeq) {
          anim.lastHitSeq = u.lastHitSeq || 0;
          anim.hitFlash = 1;
        }
        anim.hitFlash = Math.max(0, anim.hitFlash - 0.08);

        const { cx, cy } = gridToScreen(anim.vx, anim.vy, m);
        const isActive = u.id === st.activeUnitId;
        const bob = Math.sin(now * 0.0045 + u.spd) * (u.isPillar ? 0.5 : 2.2);
        const radius = Math.max(15, m.tileW * (u.isBoss ? 0.27 : 0.23));
        const unitY = cy - radius * 0.85 + bob;

        // Sombra en suelo + anillo de turno activo
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(cx, cy + 2, radius * 0.92, radius * 0.44, 0, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
        ctx.fill();

        if (isActive) {
          const glow = 0.72 + 0.28 * Math.sin(now * 0.007);
          ctx.strokeStyle = u.team === "zelios" ? `rgba(34, 211, 238, ${glow})` : `rgba(251, 113, 133, ${glow})`;
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.ellipse(cx, cy + 2, radius * 1.24, radius * 0.58, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();

        // Ficha circular holográfica del personaje
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, unitY, radius, 0, Math.PI * 2);
        ctx.fillStyle = u.team === "zelios" ? "#0b192c" : "#220a14";
        ctx.fill();

        // Recorte para foto real del jugador si existe
        const img = u.avatarUrl ? avatarCacheRef.current.get(u.avatarUrl) : undefined;
        if (img && img.complete && img.naturalWidth > 0) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(cx, unitY, radius - 2, 0, Math.PI * 2);
          ctx.clip();
          ctx.drawImage(img, cx - radius, unitY - radius, radius * 2, radius * 2);
          ctx.restore();
        } else {
          ctx.fillStyle = u.accent;
          ctx.font = `700 ${Math.round(radius * 1.05)}px serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(u.glyph, cx, unitY + 1);
        }

        // Borde brillante del equipo/elemento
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

        // Badge pequeño de corona para Jefes o estrella para Dax
        if (u.isBoss || u.isArchitect) {
          ctx.fillStyle = u.isBoss ? "#facc15" : "#38bdf8";
          ctx.font = `900 ${Math.max(9, Math.round(radius * 0.55))}px sans-serif`;
          ctx.textAlign = "center";
          ctx.fillText(u.isBoss ? "♛" : "⚙", cx + radius * 0.72, unitY - radius * 0.68);
        }

        // Barra compacta de HP + Escudo sobre la cabeza
        const barW = Math.max(36, radius * 2.35);
        const barH = 5;
        const bx = cx - barW / 2;
        const by = unitY - radius - 11;
        ctx.fillStyle = "rgba(2, 6, 15, 0.85)";
        ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
        const hpRatio = Math.max(0, Math.min(1, u.hp / u.maxHp));
        ctx.fillStyle = u.team === "zelios" ? "#22d3ee" : "#f43f5e";
        ctx.fillRect(bx, by, barW * hpRatio, barH);
        if (u.shield > 0) {
          const shRatio = Math.min(1, u.shield / u.maxHp);
          ctx.fillStyle = "#38bdf8";
          ctx.fillRect(bx, by - 3, barW * shRatio, 2);
        }

        // Nombre corto debajo de la unidad
        ctx.fillStyle = "rgba(241, 245, 249, 0.9)";
        ctx.font = `600 ${Math.max(9, Math.round(m.tileW * 0.125))}px sans-serif`;
        ctx.textAlign = "center";
        ctx.fillText(u.name.split(" ")[0], cx, cy + m.tileH * 0.38);
        ctx.restore();
      }

      // Textos flotantes FX
      fxRef.current = fxRef.current.filter((f) => now - f.startedAt < f.duration);
      for (const f of fxRef.current) {
        const t = (now - f.startedAt) / f.duration;
        const { cx, cy } = gridToScreen(f.pos.x, f.pos.y, m);
        const rise = t * 42;
        ctx.save();
        ctx.globalAlpha = t > 0.7 ? Math.max(0, 1 - (t - 0.7) / 0.3) : 1;
        ctx.font = "800 13px sans-serif";
        ctx.textAlign = "center";
        ctx.lineWidth = 3;
        ctx.strokeStyle = "rgba(2, 6, 15, 0.9)";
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
          ctx.fillStyle = "rgba(7, 13, 25, 0.92)";
          ctx.strokeStyle = hoveredUnit.team === "zelios" ? "rgba(34,211,238,0.6)" : "rgba(244,63,94,0.6)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(tx, ty, tw, 22, 6);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = "#f8fafc";
          ctx.textAlign = "left";
          ctx.textBaseline = "middle";
          ctx.fillText(label, tx + 8, ty + 11);
          ctx.restore();
        }
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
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
    <div ref={containerRef} className="relative h-full w-full min-h-[300px] select-none overflow-hidden rounded-2xl border border-cyan-500/20 bg-[#040914]/90">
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
