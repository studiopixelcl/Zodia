/**
 * Sintetizador Web Audio minimalista para Zodia Arena.
 * Sin archivos externos ni dependencias; seguro en SSR y en OBS.
 */

export type ArenaSfxKind =
  | "move"
  | "hit"
  | "heavy"
  | "heal"
  | "shield"
  | "cast"
  | "turn"
  | "live"
  | "ko"
  | "victory";

let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === "suspended") {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(
  ctx: AudioContext,
  freqStart: number,
  freqEnd: number,
  duration: number,
  type: OscillatorType,
  gainPeak: number,
  delay = 0
): void {
  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, start);
  osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), start + duration);

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(gainPeak, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

export function playArenaSfx(kind: ArenaSfxKind, enabled: boolean): void {
  if (!enabled) return;
  const ctx = getCtx();
  if (!ctx) return;

  try {
    switch (kind) {
      case "move":
        playTone(ctx, 280, 420, 0.09, "sine", 0.04);
        break;
      case "cast":
        playTone(ctx, 360, 620, 0.14, "triangle", 0.045);
        playTone(ctx, 540, 740, 0.12, "sine", 0.025, 0.03);
        break;
      case "hit":
        playTone(ctx, 190, 78, 0.14, "sawtooth", 0.05);
        playTone(ctx, 120, 55, 0.12, "triangle", 0.04);
        break;
      case "heavy":
        playTone(ctx, 160, 48, 0.24, "sawtooth", 0.07);
        playTone(ctx, 320, 110, 0.18, "triangle", 0.045);
        playTone(ctx, 880, 440, 0.16, "sine", 0.03, 0.02);
        break;
      case "heal":
        playTone(ctx, 440, 587, 0.18, "sine", 0.045);
        playTone(ctx, 587, 784, 0.22, "sine", 0.035, 0.08);
        break;
      case "shield":
        playTone(ctx, 330, 495, 0.16, "triangle", 0.045);
        playTone(ctx, 495, 660, 0.16, "sine", 0.03, 0.04);
        break;
      case "turn":
        playTone(ctx, 520, 640, 0.08, "sine", 0.025);
        break;
      case "live":
        playTone(ctx, 587, 880, 0.14, "sine", 0.04);
        playTone(ctx, 784, 1174, 0.2, "triangle", 0.03, 0.07);
        break;
      case "ko":
        playTone(ctx, 220, 55, 0.36, "sawtooth", 0.075);
        playTone(ctx, 150, 42, 0.42, "triangle", 0.055, 0.05);
        break;
      case "victory":
        playTone(ctx, 440, 440, 0.16, "triangle", 0.05, 0);
        playTone(ctx, 554, 554, 0.16, "triangle", 0.05, 0.11);
        playTone(ctx, 659, 659, 0.18, "triangle", 0.055, 0.22);
        playTone(ctx, 880, 880, 0.38, "sine", 0.06, 0.34);
        break;
    }
  } catch {
    // Silencioso en caso de restricción del navegador
  }
}
