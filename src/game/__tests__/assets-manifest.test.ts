import { describe, expect, it } from "vitest";
import { CHARACTER_ASSETS, resolveSpriteFrame } from "../assets-manifest";
import { SIGN_ORDER } from "../signs";

describe("Manifest de personajes y retratos", () => {
  it("define configuración completa para los 4 signos con fallback seguro (sin 404)", () => {
    for (const sign of SIGN_ORDER) {
      const cfg = CHARACTER_ASSETS[sign];
      expect(cfg.sign).toBe(sign);
      expect(cfg.enabled).toBe(false);
      expect(cfg.frameWidth).toBeGreaterThan(0);
      expect(cfg.frameHeight).toBeGreaterThan(0);
      expect(cfg.isoScale).toBeGreaterThan(0);
      expect(cfg.pivot.x).toBeGreaterThanOrEqual(0);
      expect(cfg.pivot.x).toBeLessThanOrEqual(1);
      expect(cfg.pivot.y).toBeGreaterThanOrEqual(0);
      expect(cfg.pivot.y).toBeLessThanOrEqual(1);
      expect(cfg.spriteSheet.endsWith(".png")).toBe(true);
      expect(cfg.portrait.endsWith(".png")).toBe(true);
    }
  });

  it("calcula frames de animación en ciclo loop (idle) y clamp (cast/hit)", () => {
    const leo = CHARACTER_ASSETS.leo;

    // idle: row 0, 4 frames, 6 fps, loop=true
    const f0 = resolveSpriteFrame(leo, "idle", 0);
    expect(f0.row).toBe(0);
    expect(f0.frameIndex).toBe(0);
    expect(f0.sx).toBe(0);

    const fLoop = resolveSpriteFrame(leo, "idle", 1000);
    expect(fLoop.frameIndex).toBe(6 % 4);
    expect(fLoop.sx).toBe(fLoop.frameIndex * leo.frameWidth);

    // hit: row 2, 2 frames, 10 fps, loop=false -> clamps to last frame (1)
    const hitEnd = resolveSpriteFrame(leo, "hit", 2000);
    expect(hitEnd.row).toBe(2);
    expect(hitEnd.sy).toBe(2 * leo.frameHeight);
    expect(hitEnd.frameIndex).toBe(1);
  });
});
