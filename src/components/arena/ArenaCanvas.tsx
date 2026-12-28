"use client";

import React, { useEffect, useRef } from "react";
import type { ActionPreview, BoardPos, MatchState, UnitState, VisualFxEvent } from "@/src/types/game";
import { CLIMATE_META, SIGNS } from "@/src/game/signs";
import {
  CHARACTER_ASSETS,
  createSpriteSheetCache,
  resolveSpriteFrame,
  type CharacterAnimState,
} from "@/src/game/assets-manifest";
import { getMoveCost, getTileEffect, getTileTension } from "@/src/game/engine";
import { isStraightLine, manhattan, posKey, samePos } from "@/src/game/utils";

interface UnitVisualState {
  vx: number;
  vy: number;
  trail: Array<{ x: number; y: number; age: number }>;
  animState: CharacterAnimState;
  animStartedAt: number;
  lastHitSeq: number;
  recoilDirX: number;
  recoilDirY: number;
  hitShakeAmp: number;
}

export type InteractionMode = "move" | "ability-0" | "ability-1";

interface ArenaCanvasProps {
  state: MatchState;
  mode: InteractionMode;
  reachableMoves: BoardPos[];
  abilityTargets: BoardPos[];
  hoveredTile: BoardPos | null;
  selectedPreview: ActionPreview | null;
  transparentBg: boolean;
  onHoverTile: (pos: BoardPos | null) => void;
  onSelectTile: (pos: BoardPos) => void;
}

interface ActivePopup {
  id: number;
  kind: VisualFxEvent["kind"];
  pos: BoardPos;
  fromPos?: BoardPos;
  value: string;
  color: string;
  startedAt: number;
  duration: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface Shockwave {
  pos: BoardPos;
  color: string;
  startedAt: number;
  duration: number;
  maxRadius: number;
}

interface IsoMetrics {
  originX: number;
  originY: number;
  tileW: number;
  tileH: number;
  depth: number;
}

function computeMetrics(width: number, height: number, boardSize: number): IsoMetrics {
  // Generous framing for both 1920x1080 landscape and 1080x1920 vertical overlays,
  // leaving just enough margin for the 2.5D plinth, orbital frame, and unit popups.
  const maxByW = (width * 0.94) / (boardSize + 0.35);
  const maxByH = (height * 0.84) / (boardSize * 0.56 + 0.55);
  const tileW = Math.max(42, Math.min(maxByW, maxByH, 128));
  const tileH = tileW * 0.52;
  const depth = Math.max(9, Math.round(tileW * 0.16));
  const totalDiamondH = boardSize * tileH;
  const originX = width / 2;
  const originY = (height - totalDiamondH - depth * 1.1) / 2 + tileH * 0.62;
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
  // Tight diamond check so clicks in empty corners don't mis-select edge tiles.
  const lx = Math.abs(gx - rx);
  const ly = Math.abs(gy - ry);
  if (lx + ly > 0.56) return null;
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

export function ArenaCanvas({
  state,
  mode,
  reachableMoves,
  abilityTargets,
  hoveredTile,
  selectedPreview,
  transparentBg,
  onHoverTile,
  onSelectTile,
}: ArenaCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const metricsRef = useRef<IsoMetrics>({
    originX: 300,
    originY: 120,
    tileW: 64,
    tileH: 33,
    depth: 10,
  });
  const latestPropsRef = useRef({
    state,
    mode,
    reachableMoves,
    abilityTargets,
    hoveredTile,
    selectedPreview,
    transparentBg,
  });
  const lastFxSeqRef = useRef<number>(0);
  const lastActionSeqRef = useRef<number>(0);
  const unitVisualsRef = useRef<Map<string, UnitVisualState>>(new Map());
  const spriteCacheRef = useRef<ReturnType<typeof createSpriteSheetCache> | null>(null);
  const popupsRef = useRef<ActivePopup[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const shockwavesRef = useRef<Shockwave[]>([]);
  const shakeRef = useRef<{ amp: number; until: number }>({ amp: 0, until: 0 });
  const starsRef = useRef<Array<{ x: number; y: number; r: number; a: number; sp: number }>>([]);

  useEffect(() => {
    latestPropsRef.current = {
      state,
      mode,
      reachableMoves,
      abilityTargets,
      hoveredTile,
      selectedPreview,
      transparentBg,
    };

    // Spawn popups and particles only for newly appended FX events.
    const metrics = metricsRef.current;
    const now = performance.now();

    // Detect ability cast animations from the latest grouped TurnActionLog entry.
    const topAction = state.actionLog[0];
    if (topAction && topAction.seq > lastActionSeqRef.current) {
      lastActionSeqRef.current = topAction.seq;
      if (topAction.kind === "ability" && topAction.actorSign) {
        const caster = state.units.find(
          (u) => !u.isDecoy && u.sign === topAction.actorSign && u.alive
        );
        if (caster) {
          let vis = unitVisualsRef.current.get(caster.id);
          if (!vis) {
            vis = {
              vx: caster.pos.x,
              vy: caster.pos.y,
              trail: [],
              animState: "idle",
              animStartedAt: now,
              lastHitSeq: caster.lastHitSeq ?? 0,
              recoilDirX: 0,
              recoilDirY: 0,
              hitShakeAmp: 0,
            };
            unitVisualsRef.current.set(caster.id, vis);
          }
          // Subtle directional recoil opposite to the newest FX target position
          const targetFx = state.fx[state.fx.length - 1];
          if (targetFx) {
            const dx = caster.pos.x - targetFx.pos.x;
            const dy = caster.pos.y - targetFx.pos.y;
            const sx = (dx - dy) * 0.5;
            const sy = (dx + dy) * 0.26;
            const len = Math.hypot(sx, sy) || 1;
            vis.recoilDirX = sx / len;
            vis.recoilDirY = sy / len;
          } else {
            vis.recoilDirX = 0;
            vis.recoilDirY = -1;
          }
          vis.animState = "cast";
          vis.animStartedAt = now;
        }
      }
    }

    // Trigger hit animation & short shake when unit.lastHitSeq advances.
    for (const u of state.units) {
      let vis = unitVisualsRef.current.get(u.id);
      if (!vis) {
        vis = {
          vx: u.pos.x,
          vy: u.pos.y,
          trail: [],
          animState: "idle",
          animStartedAt: now,
          lastHitSeq: u.lastHitSeq ?? 0,
          recoilDirX: 0,
          recoilDirY: 0,
          hitShakeAmp: 0,
        };
        unitVisualsRef.current.set(u.id, vis);
      } else if ((u.lastHitSeq ?? 0) > vis.lastHitSeq) {
        vis.lastHitSeq = u.lastHitSeq ?? 0;
        vis.animState = "hit";
        vis.animStartedAt = now;
        vis.hitShakeAmp = 5.5;
      }
    }

    for (const fx of state.fx) {
      if (fx.seq <= lastFxSeqRef.current) continue;
      lastFxSeqRef.current = fx.seq;
      if (fx.value) {
        popupsRef.current.push({
          id: fx.seq,
          kind: fx.kind,
          pos: fx.pos,
          fromPos: fx.fromPos,
          value: fx.value,
          color: fx.color,
          startedAt: now,
          duration: fx.kind === "gift" || fx.kind === "resonance" ? 1350 : 950,
        });
      }
      const p = gridToScreen(fx.pos.x, fx.pos.y, metrics);
      const isHeavyFx =
        fx.kind === "gift" ||
        fx.kind === "resonance" ||
        fx.kind === "decoy" ||
        fx.kind === "push" ||
        (fx.kind === "damage" && Math.abs(parseInt(fx.value || "0", 10)) >= 14);
      if (isHeavyFx) {
        shockwavesRef.current.push({
          pos: fx.pos,
          color: fx.color,
          startedAt: now,
          duration: fx.kind === "gift" || fx.kind === "resonance" ? 680 : 480,
          maxRadius: fx.kind === "gift" || fx.kind === "resonance" ? 82 : 52,
        });
        if (fx.kind === "damage" || fx.kind === "decoy" || fx.kind === "resonance") {
          shakeRef.current = { amp: fx.kind === "resonance" ? 4.5 : 3.2, until: now + 180 };
        }
      }
      const count = fx.kind === "gift" || fx.kind === "resonance" ? 18 : 10;
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (i % 2) * 0.2;
        const speed = 28 + (i % 5) * 14;
        particlesRef.current.push({
          x: p.cx,
          y: p.cy - 10,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed * 0.6 - 24,
          life: 0,
          maxLife: 0.55 + (i % 4) * 0.12,
          size: fx.kind === "gift" ? 3 : 2.2,
          color: fx.color,
        });
      }
    }
  }, [state, mode, reachableMoves, abilityTargets, hoveredTile, selectedPreview, transparentBg]);

  useEffect(() => {
    // Seed deterministic decorative starfield once (client-only visual garnish).
    const stars: Array<{ x: number; y: number; r: number; a: number; sp: number }> = [];
    let s = 4219;
    const rand = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    for (let i = 0; i < 42; i++) {
      stars.push({
        x: rand(),
        y: rand(),
        r: 0.7 + rand() * 1.4,
        a: 0.15 + rand() * 0.45,
        sp: 0.6 + rand() * 1.5,
      });
    }
    starsRef.current = stars;
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let width = 640;
    let height = 460;
    let rafId = 0;
    let lastTime = performance.now();

    const resize = () => {
      const rect = container.getBoundingClientRect();
      width = Math.max(280, Math.floor(rect.width));
      height = Math.max(280, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      metricsRef.current = computeMetrics(width, height, latestPropsRef.current.state.boardSize);
    };

    const observer = new ResizeObserver(resize);
    observer.observe(container);
    resize();

    const spriteCache = createSpriteSheetCache();
    spriteCacheRef.current = spriteCache;
    spriteCache.preloadEnabled();

    const drawUnit = (
      unit: UnitState,
      m: IsoMetrics,
      t: number,
      dt: number,
      isActive: boolean
    ) => {
      const signDef = SIGNS[unit.sign];
      const asset = CHARACTER_ASSETS[unit.sign];

      // Smoothly interpolate visual board coordinates for fluid movement glides.
      let vis = unitVisualsRef.current.get(unit.id);
      if (!vis) {
        vis = {
          vx: unit.pos.x,
          vy: unit.pos.y,
          trail: [],
          animState: "idle",
          animStartedAt: t,
          lastHitSeq: unit.lastHitSeq ?? 0,
          recoilDirX: 0,
          recoilDirY: 0,
          hitShakeAmp: 0,
        };
        unitVisualsRef.current.set(unit.id, vis);
      }

      const prevVx = vis.vx;
      const prevVy = vis.vy;
      const lerpSpeed = Math.min(1, dt * 11);
      vis.vx += (unit.pos.x - vis.vx) * lerpSpeed;
      vis.vy += (unit.pos.y - vis.vy) * lerpSpeed;
      if (Math.abs(unit.pos.x - vis.vx) < 0.008) vis.vx = unit.pos.x;
      if (Math.abs(unit.pos.y - vis.vy) < 0.008) vis.vy = unit.pos.y;

      const isMoving = Math.hypot(unit.pos.x - vis.vx, unit.pos.y - vis.vy) > 0.03;
      const { cx: baseCx, cy: baseCy } = gridToScreen(vis.vx, vis.vy, m);

      // Build inertia / movement trail ribbon
      if (isMoving || Math.hypot(vis.vx - prevVx, vis.vy - prevVy) > 0.025) {
        vis.trail.push({ x: baseCx, y: baseCy - m.tileH * 0.34, age: 0 });
        if (vis.trail.length > 9) vis.trail.shift();
      }
      vis.trail = vis.trail.filter((pt) => {
        pt.age += dt;
        return pt.age < 0.28;
      });

      // Resolve temporary cast / hit animation state & recoil/shake offsets
      const animElapsed = t - vis.animStartedAt;
      let recoilX = 0;
      let recoilY = 0;
      let shakeX = 0;
      let castGlow = 0;

      if (vis.animState === "hit") {
        if (animElapsed > 360) {
          vis.animState = "idle";
          vis.hitShakeAmp = 0;
        } else {
          const decay = 1 - animElapsed / 360;
          shakeX = Math.sin(animElapsed * 0.065) * vis.hitShakeAmp * decay;
        }
      } else if (vis.animState === "cast") {
        if (animElapsed > 420) {
          vis.animState = "idle";
        } else {
          const p = animElapsed / 420;
          const kick = Math.sin(p * Math.PI) * (m.tileW * 0.11);
          recoilX = vis.recoilDirX * kick;
          recoilY = vis.recoilDirY * kick;
          castGlow = Math.sin(p * Math.PI);
        }
      }

      const cx = baseCx + recoilX + shakeX;
      const cy = baseCy + recoilY;
      const targetScreen = gridToScreen(unit.pos.x, unit.pos.y, m);
      const bob = isActive
        ? Math.sin(t * 0.0048) * 4.2 - 3.5
        : Math.sin(t * 0.002 + unit.pos.x) * 1.4;
      const uy = cy - m.tileH * 0.36 + bob;
      const radius = Math.max(15, m.tileW * 0.25);

      // Draw inertia / movement trail behind moving unit
      if (vis.trail.length >= 2) {
        ctx.save();
        for (let i = 1; i < vis.trail.length; i++) {
          const a = vis.trail[i - 1];
          const b = vis.trail[i];
          const alpha = (1 - b.age / 0.28) * (unit.inertiaSteps >= 1 ? 0.55 : 0.35);
          ctx.strokeStyle = unit.inertiaSteps >= 1 ? "#fbbf24" : signDef.accent;
          ctx.globalAlpha = Math.max(0, alpha);
          ctx.lineWidth = (i / vis.trail.length) * (radius * 0.65);
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Faction pedestal halo directly on logical destination tile
      const teamColor =
        unit.team === "solaris" ? "#fbbf24" : unit.team === "astral" ? "#38bdf8" : signDef.accent;
      const teamSoft =
        unit.team === "solaris"
          ? "rgba(251, 191, 36, 0.24)"
          : unit.team === "astral"
          ? "rgba(56, 189, 248, 0.24)"
          : signDef.accentSoft;

      if (!unit.isDecoy) {
        ctx.save();
        traceDiamond(ctx, targetScreen.cx, targetScreen.cy, m.tileW * 0.86, m.tileH * 0.86);
        ctx.fillStyle = teamSoft;
        ctx.fill();
        ctx.strokeStyle = teamColor;
        ctx.globalAlpha = isActive ? 0.8 : 0.42;
        ctx.lineWidth = isActive ? 1.9 : 1.1;
        ctx.stroke();
        ctx.restore();
      }

      // Ground contact shadow (shrinks slightly when active unit levitates)
      ctx.save();
      const shadowScale = isActive ? 0.78 + 0.08 * Math.sin(t * 0.0048) : 0.88;
      ctx.fillStyle = "rgba(0, 0, 0, 0.56)";
      ctx.beginPath();
      ctx.ellipse(cx, baseCy + 1, radius * shadowScale, radius * 0.4 * shadowScale, 0, 0, Math.PI * 2);
      ctx.fill();

      // Active unit astral halo ring on the tile
      if (isActive && !unit.isDecoy) {
        const pulse = 0.65 + 0.35 * Math.sin(t * 0.006);
        ctx.strokeStyle = `rgba(34, 211, 238, ${0.52 + pulse * 0.38})`;
        ctx.lineWidth = 2.1;
        ctx.beginPath();
        ctx.ellipse(
          targetScreen.cx,
          targetScreen.cy,
          m.tileW * 0.38 + pulse * 3.5,
          m.tileH * 0.38 + pulse * 1.8,
          0,
          0,
          Math.PI * 2
        );
        ctx.stroke();
      }

      // Cast aura burst ring
      if (castGlow > 0.05) {
        ctx.beginPath();
        ctx.arc(cx, uy, radius + (1 - castGlow) * 16 + 4, 0, Math.PI * 2);
        ctx.strokeStyle = signDef.accent;
        ctx.globalAlpha = castGlow * 0.75;
        ctx.lineWidth = 2.4;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // Try drawing enabled spritesheet frame; otherwise clean obsidian medallion + glyph fallback.
      const sheetImg = !unit.isDecoy ? spriteCache.getImage(unit.sign) : null;
      if (sheetImg) {
        const frame = resolveSpriteFrame(asset, vis.animState, animElapsed);
        const drawW = m.tileW * asset.isoScale;
        const drawH = drawW * (asset.frameHeight / asset.frameWidth);
        const drawX = cx - drawW * asset.pivot.x + m.tileW * asset.offset.x;
        const drawY = baseCy + m.tileH * asset.offset.y - drawH * asset.pivot.y + bob;
        ctx.drawImage(
          sheetImg,
          frame.sx,
          frame.sy,
          frame.sw,
          frame.sh,
          drawX,
          drawY,
          drawW,
          drawH
        );
      } else {
        // Medallion body (fallback when PNG sprite sheet is disabled or unavailable)
        const grad = ctx.createRadialGradient(
          cx - radius * 0.3,
          uy - radius * 0.35,
          2,
          cx,
          uy,
          radius
        );
        grad.addColorStop(
          0,
          unit.team === "solaris" ? "#26201a" : unit.team === "astral" ? "#162438" : "#1c2536"
        );
        grad.addColorStop(1, unit.isDecoy ? "rgba(18, 22, 36, 0.72)" : "#080c13");

        ctx.globalAlpha = unit.isDecoy ? 0.76 : 1;
        ctx.beginPath();
        ctx.arc(cx, uy, radius, 0, Math.PI * 2);
        ctx.fillStyle = grad;
        ctx.fill();

        ctx.lineWidth = isActive ? 2.8 : 2;
        ctx.strokeStyle = unit.isDecoy ? "#c4b5fd" : signDef.accent;
        ctx.stroke();

        // Inner faction rim
        ctx.beginPath();
        ctx.arc(cx, uy, radius - 3, 0, Math.PI * 2);
        ctx.lineWidth = 1.4;
        ctx.strokeStyle = unit.isDecoy ? "rgba(196,181,253,0.45)" : teamColor;
        ctx.globalAlpha = unit.isDecoy ? 0.5 : 0.72;
        ctx.stroke();

        // Small faction crest dot on bottom rim of medallion
        if (!unit.isDecoy) {
          ctx.globalAlpha = 1;
          ctx.fillStyle = teamColor;
          ctx.beginPath();
          ctx.arc(cx, uy + radius - 1.5, 3.1, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#05070b";
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }

        // Sign glyph
        ctx.globalAlpha = 1;
        ctx.fillStyle = "#f8fafc";
        ctx.font = `700 ${Math.round(radius * 0.98)}px "Segoe UI Symbol", "Apple Symbols", sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(unit.isDecoy ? "◇" : signDef.glyph, cx, uy + 0.5);
      }

      // Hit flash ring
      if (vis.animState === "hit" && animElapsed < 200) {
        ctx.beginPath();
        ctx.arc(cx, uy, radius + 2.5, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(255,255,255,0.9)";
        ctx.lineWidth = 2.6;
        ctx.stroke();
      }

      // Shield layer: translucent emerald dome / arc around unit
      if (unit.shield > 0) {
        const sRatio = Math.min(1, unit.shield / Math.max(1, unit.maxShield));
        ctx.save();
        ctx.strokeStyle = `rgba(52, 211, 153, ${0.42 + sRatio * 0.45})`;
        ctx.fillStyle = `rgba(16, 185, 129, ${0.08 + sRatio * 0.09})`;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(cx, uy, radius + 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Status mark layers: Focus Solar crosshair / Reflux Lunar orbiting arc
      if (unit.status.focusTurns > 0) {
        const fPulse = 0.65 + 0.35 * Math.sin(t * 0.008);
        ctx.save();
        ctx.strokeStyle = `rgba(251, 191, 36, ${0.55 + fPulse * 0.35})`;
        ctx.lineWidth = 1.4;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(cx, uy, radius + 8.5, t * 0.0016, t * 0.0016 + Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      if (unit.status.refluxTurns > 0) {
        ctx.save();
        const a = t * 0.003;
        ctx.strokeStyle = "rgba(96, 165, 250, 0.78)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(cx, uy, radius + 7, a, a + Math.PI * 0.85);
        ctx.stroke();
        ctx.restore();
      }

      // Compact HP + shield bar above unit
      const barW = Math.max(30, m.tileW * 0.52);
      const barH = 4.5;
      const bx = cx - barW / 2;
      const by = uy - radius - 11;

      ctx.fillStyle = "rgba(5, 7, 11, 0.88)";
      ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);

      const hpRatio = Math.max(0, Math.min(1, unit.hp / unit.maxHp));
      ctx.fillStyle = unit.isDecoy ? "#a78bfa" : signDef.accent;
      ctx.fillRect(bx, by, barW * hpRatio, barH);

      if (unit.shield > 0) {
        const shieldRatio = Math.max(0, Math.min(1, unit.shield / unit.maxShield));
        ctx.fillStyle = "#34d399";
        ctx.fillRect(bx, by - 3.5, barW * shieldRatio, 2.5);
      }

      // Status micro-badges
      const badges: Array<{ text: string; color: string }> = [];
      if (unit.status.focusTurns > 0) badges.push({ text: "F", color: "#fbbf24" });
      if (unit.status.refluxTurns > 0) badges.push({ text: "R", color: "#60a5fa" });
      if (unit.inertiaSteps >= 1) badges.push({ text: "I", color: "#f97316" });
      if (unit.status.freeStepReady) badges.push({ text: "P", color: "#a78bfa" });

      if (badges.length > 0) {
        const startX = cx - ((badges.length - 1) * 11) / 2;
        badges.forEach((b, idx) => {
          const px = startX + idx * 11;
          const py = uy + radius + 5;
          ctx.fillStyle = "rgba(5,7,11,0.9)";
          ctx.beginPath();
          ctx.arc(px, py, 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = b.color;
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.fillStyle = b.color;
          ctx.font = "700 7px Inter, sans-serif";
          ctx.fillText(b.text, px, py + 0.3);
        });
      }

      ctx.restore();
    };

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const {
        state: st,
        mode: activeMode,
        reachableMoves: moves,
        abilityTargets: targets,
        hoveredTile: hover,
        selectedPreview: preview,
        transparentBg: isTransparent,
      } = latestPropsRef.current;

      const m = metricsRef.current;
      ctx.clearRect(0, 0, width, height);

      // Optional micro-shake on heavy impacts
      let boardShakeX = 0;
      let boardShakeY = 0;
      if (now < shakeRef.current.until) {
        const remain = (shakeRef.current.until - now) / 180;
        boardShakeX = Math.sin(now * 0.08) * shakeRef.current.amp * remain;
        boardShakeY = Math.cos(now * 0.11) * shakeRef.current.amp * 0.65 * remain;
      }
      ctx.save();
      ctx.translate(boardShakeX, boardShakeY);

      const climateMeta = CLIMATE_META[st.climate];

      // Ambient background (skipped in OBS transparent mode)
      if (!isTransparent) {
        const bgGlow = ctx.createRadialGradient(
          width / 2,
          height * 0.5,
          16,
          width / 2,
          height * 0.5,
          Math.max(width, height) * 0.62
        );
        bgGlow.addColorStop(
          0,
          st.climate === "despejado" ? "rgba(34,211,238,0.12)" : `${climateMeta.accent}28`
        );
        bgGlow.addColorStop(0.55, "rgba(8,14,24,0.18)");
        bgGlow.addColorStop(1, "rgba(5,7,11,0)");
        ctx.fillStyle = bgGlow;
        ctx.fillRect(0, 0, width, height);

        // Subtle obsidian stars
        for (const star of starsRef.current) {
          const twinkle = 0.65 + 0.35 * Math.sin(now * 0.0012 * star.sp + star.x * 20);
          ctx.fillStyle = `rgba(226, 232, 240, ${star.a * twinkle})`;
          ctx.beginPath();
          ctx.arc(star.x * width, star.y * height, star.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Compute outer board diamond corners for the 2.5D plinth & orbital frame
      const boardCenter = gridToScreen((st.boardSize - 1) / 2, (st.boardSize - 1) / 2, m);
      const topTip = { x: m.originX, y: m.originY - m.tileH / 2 };
      const rightTip = {
        x: m.originX + (st.boardSize * m.tileW) / 2,
        y: m.originY + ((st.boardSize - 1) * m.tileH) / 2,
      };
      const bottomTip = {
        x: m.originX,
        y: m.originY + ((st.boardSize - 1) * m.tileH) + m.tileH / 2,
      };
      const leftTip = {
        x: m.originX - (st.boardSize * m.tileW) / 2,
        y: m.originY + ((st.boardSize - 1) * m.tileH) / 2,
      };

      // Subtle orbital / constellation ring framing the arena
      const orbitRx = (rightTip.x - leftTip.x) * 0.61;
      const orbitRy = (bottomTip.y - topTip.y) * 0.62;
      const orbitCy = boardCenter.cy + m.depth * 0.35;

      ctx.save();
      ctx.globalAlpha = isTransparent ? 0.34 : 0.72;

      // Outer faint constellation ellipse
      ctx.strokeStyle = st.climate === "despejado" ? "rgba(34, 211, 238, 0.16)" : `${climateMeta.accent}35`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(boardCenter.cx, orbitCy, orbitRx * 1.07, orbitRy * 1.07, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Inner dashed astral ring
      ctx.setLineDash([4, 7]);
      ctx.strokeStyle = "rgba(148, 163, 184, 0.18)";
      ctx.beginPath();
      ctx.ellipse(boardCenter.cx, orbitCy, orbitRx, orbitRy, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Slow rotating cyan/climate arc glint
      const sweepStart = now * 0.00025;
      ctx.strokeStyle = climateMeta.accent;
      ctx.globalAlpha = isTransparent ? 0.25 : 0.45;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(
        boardCenter.cx,
        orbitCy,
        orbitRx * 1.07,
        orbitRy * 1.07,
        0,
        sweepStart,
        sweepStart + 0.52
      );
      ctx.stroke();

      // Cardinal constellation nodes & hairline ticks
      const cardinalNodes = [
        { a: 0, label: "E" },
        { a: Math.PI / 2, label: "S" },
        { a: Math.PI, label: "O" },
        { a: (Math.PI * 3) / 2, label: "N" },
      ];
      for (const node of cardinalNodes) {
        const nx = boardCenter.cx + Math.cos(node.a) * orbitRx * 1.07;
        const ny = orbitCy + Math.sin(node.a) * orbitRy * 1.07;
        ctx.fillStyle = climateMeta.accent;
        ctx.globalAlpha = isTransparent ? 0.4 : 0.72;
        ctx.beginPath();
        ctx.arc(nx, ny, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Extruded 2.5D plinth / zócalo beneath the entire 7x7 diamond
      const padX = Math.max(8, m.tileW * 0.14);
      const padY = padX * 0.52;
      const plinthDrop = Math.round(m.depth * 1.75);

      const pTop = { x: topTip.x, y: topTip.y - padY };
      const pRight = { x: rightTip.x + padX, y: rightTip.y };
      const pBottom = { x: bottomTip.x, y: bottomTip.y + padY };
      const pLeft = { x: leftTip.x - padX, y: leftTip.y };

      ctx.save();
      // Soft drop shadow underneath plinth
      if (!isTransparent) {
        ctx.fillStyle = "rgba(0, 0, 0, 0.52)";
        ctx.beginPath();
        ctx.moveTo(pTop.x, pTop.y + plinthDrop + 12);
        ctx.lineTo(pRight.x + 8, pRight.y + plinthDrop + 10);
        ctx.lineTo(pBottom.x, pBottom.y + plinthDrop + 18);
        ctx.lineTo(pLeft.x - 8, pLeft.y + plinthDrop + 10);
        ctx.closePath();
        ctx.fill();
      }

      // Left zócalo wall
      ctx.beginPath();
      ctx.moveTo(pLeft.x, pLeft.y);
      ctx.lineTo(pBottom.x, pBottom.y);
      ctx.lineTo(pBottom.x, pBottom.y + plinthDrop);
      ctx.lineTo(pLeft.x, pLeft.y + plinthDrop);
      ctx.closePath();
      const leftWallGrad = ctx.createLinearGradient(pLeft.x, pLeft.y, pBottom.x, pBottom.y + plinthDrop);
      leftWallGrad.addColorStop(0, "#090e17");
      leftWallGrad.addColorStop(1, "#05070c");
      ctx.fillStyle = leftWallGrad;
      ctx.fill();

      // Right zócalo wall
      ctx.beginPath();
      ctx.moveTo(pRight.x, pRight.y);
      ctx.lineTo(pBottom.x, pBottom.y);
      ctx.lineTo(pBottom.x, pBottom.y + plinthDrop);
      ctx.lineTo(pRight.x, pRight.y + plinthDrop);
      ctx.closePath();
      const rightWallGrad = ctx.createLinearGradient(pRight.x, pRight.y, pBottom.x, pBottom.y + plinthDrop);
      rightWallGrad.addColorStop(0, "#101a2a");
      rightWallGrad.addColorStop(1, "#070b12");
      ctx.fillStyle = rightWallGrad;
      ctx.fill();

      // Subtle climate-tinted plinth deck surface
      ctx.beginPath();
      ctx.moveTo(pTop.x, pTop.y);
      ctx.lineTo(pRight.x, pRight.y);
      ctx.lineTo(pBottom.x, pBottom.y);
      ctx.lineTo(pLeft.x, pLeft.y);
      ctx.closePath();
      const deckGrad = ctx.createLinearGradient(pLeft.x, pTop.y, pRight.x, pBottom.y);
      deckGrad.addColorStop(0, "rgba(12, 18, 29, 0.94)");
      deckGrad.addColorStop(0.5, st.climate === "despejado" ? "rgba(14, 24, 38, 0.96)" : `${climateMeta.accent}1f`);
      deckGrad.addColorStop(1, "rgba(8, 12, 20, 0.95)");
      ctx.fillStyle = deckGrad;
      ctx.fill();

      ctx.strokeStyle = st.climate === "despejado" ? "rgba(34, 211, 238, 0.34)" : `${climateMeta.accent}66`;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Bottom glowing trim edge of the plinth
      ctx.beginPath();
      ctx.moveTo(pLeft.x, pLeft.y + plinthDrop);
      ctx.lineTo(pBottom.x, pBottom.y + plinthDrop);
      ctx.lineTo(pRight.x, pRight.y + plinthDrop);
      ctx.strokeStyle = st.climate === "despejado" ? "rgba(34, 211, 238, 0.25)" : `${climateMeta.accent}48`;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();

      const moveSet = new Set(moves.map(posKey));
      const targetSet = new Set(targets.map(posKey));
      const previewSet = new Set((preview?.affectedTiles ?? []).map(posKey));
      const activeUnit = st.units.find((u) => u.id === st.activeUnitId);
      const abilityColor = activeUnit ? SIGNS[activeUnit.sign].accent : "#22d3ee";

      // Draw 7x7 isometric grid back-to-front
      for (let sum = 0; sum <= (st.boardSize - 1) * 2; sum++) {
        for (let x = 0; x < st.boardSize; x++) {
          const y = sum - x;
          if (y < 0 || y >= st.boardSize) continue;

          const pos = { x, y };
          const key = posKey(pos);
          const { cx, cy } = gridToScreen(x, y, m);
          const tension = getTileTension(st, pos);
          const tide = getTileEffect(st, pos, "tide");
          const cover = getTileEffect(st, pos, "cover");
          const isHover = hover ? samePos(hover, pos) : false;
          const isMove = activeMode === "move" && moveSet.has(key);
          const isTarget = activeMode !== "move" && targetSet.has(key);
          const isAoe = previewSet.has(key);

          // Left & right extruded obsidian faces
          ctx.beginPath();
          ctx.moveTo(cx - m.tileW / 2, cy);
          ctx.lineTo(cx, cy + m.tileH / 2);
          ctx.lineTo(cx, cy + m.tileH / 2 + m.depth);
          ctx.lineTo(cx - m.tileW / 2, cy + m.depth);
          ctx.closePath();
          ctx.fillStyle = "#080c13";
          ctx.fill();

          ctx.beginPath();
          ctx.moveTo(cx + m.tileW / 2, cy);
          ctx.lineTo(cx, cy + m.tileH / 2);
          ctx.lineTo(cx, cy + m.tileH / 2 + m.depth);
          ctx.lineTo(cx + m.tileW / 2, cy + m.depth);
          ctx.closePath();
          ctx.fillStyle = "#0d1420";
          ctx.fill();

          // Top tile surface
          traceDiamond(ctx, cx, cy, m.tileW - 1.4, m.tileH - 0.8);
          const isChecker = (x + y) % 2 === 0;
          let fill = isChecker ? "rgba(15, 22, 34, 0.96)" : "rgba(11, 16, 26, 0.96)";
          if (x === 3 && y === 3) fill = "rgba(17, 29, 44, 0.98)";
          ctx.fillStyle = fill;
          ctx.fill();

          // Base crisp border
          ctx.strokeStyle =
            x === 3 && y === 3 ? "rgba(34, 211, 238, 0.42)" : "rgba(148, 163, 184, 0.14)";
          ctx.lineWidth = x === 3 && y === 3 ? 1.4 : 0.9;
          ctx.stroke();

          // Tile Effect: Tide (Piscis)
          if (tide) {
            const ripple = 0.22 + 0.08 * Math.sin(now * 0.004 + x * 0.9 + y * 0.7);
            traceDiamond(ctx, cx, cy, m.tileW * 0.92, m.tileH * 0.92);
            ctx.fillStyle = `rgba(45, 212, 191, ${ripple})`;
            ctx.fill();
            ctx.strokeStyle = "rgba(96, 165, 250, 0.55)";
            ctx.lineWidth = 1.1;
            ctx.stroke();
          }

          // Tile Effect: Tension (Trama Astral)
          if (tension > 0) {
            const pulse = 0.5 + 0.5 * Math.sin(now * (0.003 + tension * 0.0015) + x + y);
            const alpha = tension >= 3 ? 0.34 + pulse * 0.2 : tension * 0.11;
            traceDiamond(ctx, cx, cy, m.tileW * (0.36 + tension * 0.16), m.tileH * (0.36 + tension * 0.16));
            ctx.fillStyle = `rgba(34, 211, 238, ${alpha * 0.55})`;
            ctx.fill();
            ctx.strokeStyle = tension >= 3 ? "#f8fafc" : `rgba(34, 211, 238, ${0.45 + pulse * 0.35})`;
            ctx.lineWidth = tension >= 3 ? 1.5 : 1;
            ctx.stroke();

            // Corner tension pips
            for (let pip = 0; pip < tension; pip++) {
              const px = cx - (tension - 1) * 3.5 + pip * 7;
              const py = cy + m.tileH * 0.28;
              ctx.fillStyle = tension >= 3 ? "#ffffff" : "#22d3ee";
              ctx.beginPath();
              ctx.arc(px, py, 1.8, 0, Math.PI * 2);
              ctx.fill();
            }
          }

          // Reachable Move highlight
          if (isMove) {
            traceDiamond(ctx, cx, cy, m.tileW - 4, m.tileH - 2.5);
            ctx.fillStyle = isHover ? "rgba(34, 211, 238, 0.3)" : "rgba(34, 211, 238, 0.12)";
            ctx.fill();
            ctx.strokeStyle = isHover ? "#67e8f9" : "rgba(34, 211, 238, 0.48)";
            ctx.lineWidth = isHover ? 1.8 : 1.1;
            ctx.stroke();
          }

          // Ability target highlight
          if (isTarget) {
            traceDiamond(ctx, cx, cy, m.tileW - 4, m.tileH - 2.5);
            ctx.fillStyle = isHover ? `${abilityColor}55` : `${abilityColor}24`;
            ctx.fill();
            ctx.strokeStyle = abilityColor;
            ctx.lineWidth = isHover ? 2 : 1.25;
            ctx.stroke();
          }

          // Ability AoE preview highlight
          if (isAoe && hover) {
            traceDiamond(ctx, cx, cy, m.tileW - 6, m.tileH - 4);
            ctx.fillStyle = `${abilityColor}38`;
            ctx.fill();
            ctx.strokeStyle = "#f8fafc";
            ctx.lineWidth = 1.4;
            ctx.stroke();
          } else if (isHover) {
            traceDiamond(ctx, cx, cy, m.tileW - 3, m.tileH - 2);
            ctx.strokeStyle = "rgba(255,255,255,0.55)";
            ctx.lineWidth = 1.2;
            ctx.stroke();
          }

          // Tile Effect: Mineral Cover / Obelisk
          if (cover) {
            const pH = m.tileH * 0.46;
            const pW = m.tileW * 0.28;
            ctx.save();
            ctx.fillStyle = cover.sourceSign === "capricornio" ? "rgba(16, 185, 129, 0.24)" : "rgba(148, 163, 184, 0.18)";
            ctx.strokeStyle = cover.sourceSign === "capricornio" ? "#34d399" : "rgba(226, 232, 240, 0.35)";
            ctx.lineWidth = 1.2;

            ctx.beginPath();
            ctx.moveTo(cx, cy - pH);
            ctx.lineTo(cx + pW * 0.5, cy - pH * 0.22);
            ctx.lineTo(cx, cy + pH * 0.16);
            ctx.lineTo(cx - pW * 0.5, cy - pH * 0.22);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          }

          // Draw units on this tile in proper painter's order
          const unitHere = st.units.find((u) => u.alive && samePos(u.pos, pos));
          if (unitHere) {
            drawUnit(unitHere, m, now, dt, unitHere.id === st.activeUnitId);
          }
        }
      }

      // Draw movement trajectory preview when hovering a reachable tile in move mode
      if (activeMode === "move" && activeUnit && hover && moveSet.has(posKey(hover))) {
        const a = gridToScreen(activeUnit.pos.x, activeUnit.pos.y, m);
        const b = gridToScreen(hover.x, hover.y, m);
        const dist = manhattan(activeUnit.pos, hover);
        const grantsInertia = isStraightLine(activeUnit.pos, hover) && dist >= 2;
        const moveCost = getMoveCost(st, activeUnit, hover);

        ctx.save();
        ctx.strokeStyle = grantsInertia ? "#fbbf24" : "#22d3ee";
        ctx.lineWidth = grantsInertia ? 2.4 : 1.9;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(a.cx, a.cy - 6);
        ctx.lineTo(b.cx, b.cy - 6);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = grantsInertia ? "#fbbf24" : "#22d3ee";
        ctx.beginPath();
        ctx.arc(b.cx, b.cy - 6, 3.6, 0, Math.PI * 2);
        ctx.fill();

        const label = grantsInertia ? `-${moveCost} DER · INERCIA` : `-${moveCost} DER`;
        ctx.font = "700 9.5px Inter, sans-serif";
        const tw = ctx.measureText(label).width;
        const lx = b.cx - tw / 2 - 5;
        const ly = b.cy - m.tileH * 0.9 - 14;
        ctx.fillStyle = "rgba(5, 7, 11, 0.88)";
        ctx.strokeStyle = grantsInertia ? "rgba(251, 191, 36, 0.65)" : "rgba(34, 211, 238, 0.55)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(lx, ly, tw + 10, 15, 5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = grantsInertia ? "#fde68a" : "#a5f3fc";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(label, b.cx, ly + 7.5);
        ctx.restore();
      }

      // Draw push/swap preview vector arrow if hovering a valid ability target
      if (preview?.valid && preview.pushPreview && hover) {
        const from = gridToScreen(preview.pushPreview.from.x, preview.pushPreview.from.y, m);
        const to = gridToScreen(preview.pushPreview.to.x, preview.pushPreview.to.y, m);
        ctx.save();
        ctx.strokeStyle = preview.pushPreview.collision ? "#fbbf24" : "#f97316";
        ctx.lineWidth = 2.4;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(from.cx, from.cy - 10);
        ctx.lineTo(to.cx, to.cy - 10);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = preview.pushPreview.collision ? "#fbbf24" : "#f97316";
        ctx.beginPath();
        ctx.arc(to.cx, to.cy - 10, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      if (preview?.valid && preview.swapPreview && activeUnit && hover) {
        const a = gridToScreen(activeUnit.pos.x, activeUnit.pos.y, m);
        const b = gridToScreen(hover.x, hover.y, m);
        ctx.save();
        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(a.cx, a.cy - 12);
        ctx.quadraticCurveTo((a.cx + b.cx) / 2, Math.min(a.cy, b.cy) - 48, b.cx, b.cy - 12);
        ctx.stroke();
        ctx.restore();
      }

      // Draw expanding shockwave rings
      shockwavesRef.current = shockwavesRef.current.filter((sw) => {
        const elapsed = now - sw.startedAt;
        if (elapsed >= sw.duration) return false;
        const prog = elapsed / sw.duration;
        const ease = 1 - Math.pow(1 - prog, 3);
        const pt = gridToScreen(sw.pos.x, sw.pos.y, m);
        const rx = sw.maxRadius * ease;
        const ry = rx * 0.52;
        ctx.save();
        ctx.globalAlpha = (1 - prog) * 0.78;
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = 2.6 * (1 - prog * 0.65);
        ctx.beginPath();
        ctx.ellipse(pt.cx, pt.cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        return true;
      });

      // Update & draw particles
      particlesRef.current = particlesRef.current.filter((pt) => {
        pt.life += dt;
        if (pt.life >= pt.maxLife) return false;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vy += 45 * dt;
        const alpha = 1 - pt.life / pt.maxLife;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        return true;
      });

      // Draw floating popups
      popupsRef.current = popupsRef.current.filter((pop) => {
        const elapsed = now - pop.startedAt;
        if (elapsed >= pop.duration) return false;
        const progress = elapsed / pop.duration;
        const pt = gridToScreen(pop.pos.x, pop.pos.y, m);
        const py = pt.cy - m.tileH * 0.9 - progress * 34;
        const alpha = progress < 0.72 ? 1 : (1 - progress) / 0.28;

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font =
          pop.kind === "gift" || pop.kind === "resonance"
            ? "800 13px Inter, sans-serif"
            : "800 12px Inter, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.strokeStyle = "rgba(5, 7, 11, 0.92)";
        ctx.lineWidth = 3.5;
        ctx.strokeText(pop.value, pt.cx, py);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.value, pt.cx, py);
        ctx.restore();
        return true;
      });

      ctx.restore(); // end board micro-shake transform

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
      spriteCache.dispose();
    };
  }, []);

  const handlePointer = (clientX: number, clientY: number, isClick: boolean) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    const gridPos = screenToGrid(px, py, metricsRef.current, state.boardSize);
    if (isClick) {
      if (gridPos) onSelectTile(gridPos);
    } else {
      onHoverTile(gridPos);
    }
  };

  // Inspect hovered tile for clean tactical tooltip
  const hoveredUnit = hoveredTile
    ? state.units.find((u) => u.alive && samePos(u.pos, hoveredTile))
    : undefined;
  const hoveredTension = hoveredTile ? getTileTension(state, hoveredTile) : 0;
  const hoveredTide = hoveredTile ? getTileEffect(state, hoveredTile, "tide") : undefined;
  const hoveredCover = hoveredTile ? getTileEffect(state, hoveredTile, "cover") : undefined;
  const showTooltip =
    hoveredTile && (hoveredUnit || hoveredTension > 0 || hoveredTide || hoveredCover);

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full min-h-[300px] touch-none select-none overflow-hidden"
    >
      <canvas
        ref={canvasRef}
        className="block h-full w-full cursor-pointer"
        onPointerMove={(e) => handlePointer(e.clientX, e.clientY, false)}
        onPointerLeave={() => onHoverTile(null)}
        onClick={(e) => handlePointer(e.clientX, e.clientY, true)}
      />

      {/* Tactical hover tooltip (unit stats & tile modifiers) */}
      {showTooltip && hoveredTile && (
        <div className="pointer-events-none absolute top-3 left-3 z-20 max-w-[215px] rounded-xl border border-white/15 bg-[#070b14]/90 px-2.5 py-2 text-[10.5px] shadow-xl backdrop-blur-md">
          {hoveredUnit ? (
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-white">
                  {hoveredUnit.isDecoy ? "◇" : SIGNS[hoveredUnit.sign].glyph} {hoveredUnit.name}
                </span>
                <span className="text-[9px] text-slate-400 tabular-nums">
                  ({hoveredTile.x + 1},{hoveredTile.y + 1})
                </span>
              </div>
              <div className="flex items-center gap-2 text-[10px] tabular-nums">
                <span className="text-slate-200">
                  HP <strong>{hoveredUnit.hp}</strong>/{hoveredUnit.maxHp}
                </span>
                {hoveredUnit.shield > 0 && (
                  <span className="text-emerald-300">+{hoveredUnit.shield} esc</span>
                )}
              </div>
              {!hoveredUnit.isDecoy && (
                <div className="flex items-center gap-2 text-[9.5px] text-slate-400 tabular-nums">
                  <span className="text-cyan-300">{hoveredUnit.pulso} Pulso</span>
                  <span className="text-sky-300">{hoveredUnit.deriva} Deriva</span>
                </div>
              )}
              {(hoveredUnit.status.focusTurns > 0 ||
                hoveredUnit.status.refluxTurns > 0 ||
                hoveredUnit.inertiaSteps >= 1) && (
                <div className="flex flex-wrap gap-1 pt-0.5 text-[9px] font-semibold uppercase">
                  {hoveredUnit.status.focusTurns > 0 && (
                    <span className="rounded bg-amber-400/20 px-1 text-amber-200">Foco</span>
                  )}
                  {hoveredUnit.status.refluxTurns > 0 && (
                    <span className="rounded bg-sky-400/20 px-1 text-sky-200">Reflujo</span>
                  )}
                  {hoveredUnit.inertiaSteps >= 1 && (
                    <span className="rounded bg-orange-500/20 px-1 text-orange-200">Inercia</span>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="text-[10px] font-semibold text-slate-200">
              Casilla ({hoveredTile.x + 1},{hoveredTile.y + 1})
            </div>
          )}

          {(hoveredTension > 0 || hoveredTide || hoveredCover) && (
            <div className="mt-1 flex flex-wrap gap-1 border-t border-white/10 pt-1 text-[9px] font-semibold">
              {hoveredTension > 0 && (
                <span className="rounded bg-cyan-500/20 px-1.5 py-[1px] text-cyan-200">
                  Tensión {hoveredTension}/3
                </span>
              )}
              {hoveredTide && (
                <span className="rounded bg-teal-500/20 px-1.5 py-[1px] text-teal-200">
                  Marea ({hoveredTide.turnsLeft}r)
                </span>
              )}
              {hoveredCover && (
                <span className="rounded bg-emerald-500/20 px-1.5 py-[1px] text-emerald-200">
                  Cobertura -35%
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {/* Minimalist subtle corner legend */}
      <div className="pointer-events-none absolute bottom-2 left-3 hidden items-center gap-3 text-[10px] tracking-wider text-slate-400/85 uppercase sm:flex">
        <span className="flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" /> Tensión
        </span>
        <span className="flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-teal-400" /> Marea
        </span>
        <span className="flex items-center gap-1">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Cobertura
        </span>
        {state.mode === "duo" && (
          <>
            <span className="text-slate-600">·</span>
            <span className="flex items-center gap-1 text-amber-300/90">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-400" /> Solar
            </span>
            <span className="flex items-center gap-1 text-sky-300/90">
              <span className="h-1.5 w-1.5 rounded-full bg-sky-400" /> Astral
            </span>
          </>
        )}
      </div>
    </div>
  );
}
