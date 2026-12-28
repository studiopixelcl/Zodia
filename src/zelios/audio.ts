"use client";

import type { ZeliosElement } from "./types";

export type ZeliosMusicTrack = "menu" | "battle" | "boss" | "workshop" | "victory";

const TRACK_URLS: Record<ZeliosMusicTrack, string> = {
  menu: "/zodia/assets/zelios/audio/Ascending_the_Silver_Meridian.mp3",
  battle: "/zodia/assets/zelios/audio/The_Commander_s_Gambit.mp3",
  boss: "/zodia/assets/zelios/audio/Crown_of_Clockwork_Malice.mp3",
  workshop: "/zodia/assets/zelios/audio/The_Clockwork_Forge.mp3",
  victory: "/zodia/assets/zelios/audio/Throne_of_the_Stars.mp3",
};

const STORAGE_MUSIC_MUTED = "zelios_music_muted";
const STORAGE_MUSIC_VOL = "zelios_music_vol";
const STORAGE_SFX_MUTED = "zelios_sfx_muted";

export function loadAudioPrefs(): {
  musicEnabled: boolean;
  musicVolume: number;
  sfxEnabled: boolean;
} {
  if (typeof window === "undefined") {
    return { musicEnabled: true, musicVolume: 0.36, sfxEnabled: true };
  }
  try {
    const musicMuted = localStorage.getItem(STORAGE_MUSIC_MUTED) === "1";
    const sfxMuted = localStorage.getItem(STORAGE_SFX_MUTED) === "1";
    const rawVol = Number(localStorage.getItem(STORAGE_MUSIC_VOL));
    const musicVolume = Number.isFinite(rawVol) && rawVol >= 0 && rawVol <= 1 ? rawVol : 0.36;
    return { musicEnabled: !musicMuted, musicVolume, sfxEnabled: !sfxMuted };
  } catch {
    return { musicEnabled: true, musicVolume: 0.36, sfxEnabled: true };
  }
}

export function saveMusicMuted(muted: boolean): void {
  try {
    localStorage.setItem(STORAGE_MUSIC_MUTED, muted ? "1" : "0");
  } catch {
    // ignore
  }
}

export function saveMusicVolume(vol: number): void {
  try {
    localStorage.setItem(STORAGE_MUSIC_VOL, String(Math.max(0, Math.min(1, vol))));
  } catch {
    // ignore
  }
}

export function saveSfxMuted(muted: boolean): void {
  try {
    localStorage.setItem(STORAGE_SFX_MUTED, muted ? "1" : "0");
  } catch {
    // ignore
  }
}

// =========================================================================
// REPRODUCTOR DE MÚSICA ADAPTATIVA CON CROSSFADE SUAVE
// =========================================================================

class ZeliosMusicManager {
  private currentAudio: HTMLAudioElement | null = null;
  private currentTrack: ZeliosMusicTrack | null = null;
  private desiredTrack: ZeliosMusicTrack | null = null;
  private enabled = true;
  private volume = 0.36;
  private fadeTimer: number | null = null;
  private unlocked = false;

  private clearFade(): void {
    if (this.fadeTimer !== null && typeof window !== "undefined") {
      window.clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
  }

  public unlock(): void {
    this.unlocked = true;
    if (this.enabled && this.desiredTrack) {
      if (this.currentAudio && this.currentAudio.paused && this.currentTrack === this.desiredTrack) {
        void this.currentAudio.play().catch(() => {});
      } else if (this.currentTrack !== this.desiredTrack) {
        this.play(this.desiredTrack, true);
      }
    }
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    saveMusicMuted(!enabled);
    if (!enabled) {
      this.clearFade();
      if (this.currentAudio) {
        this.currentAudio.pause();
      }
    } else if (this.desiredTrack) {
      this.play(this.desiredTrack, true);
    }
  }

  public setVolume(vol: number): void {
    const clamped = Math.max(0, Math.min(1, vol));
    this.volume = clamped;
    saveMusicVolume(clamped);
    if (this.currentAudio && this.fadeTimer === null) {
      this.currentAudio.volume = clamped;
    }
  }

  public play(track: ZeliosMusicTrack, force = false): void {
    if (typeof window === "undefined") return;
    this.desiredTrack = track;

    if (!this.enabled) return;
    if (!force && this.currentTrack === track && this.currentAudio && !this.currentAudio.paused) {
      return;
    }

    const oldAudio = this.currentAudio;
    const url = TRACK_URLS[track];
    const nextAudio = new Audio(url);
    nextAudio.preload = "auto";
    nextAudio.loop = track !== "victory";
    nextAudio.volume = oldAudio ? 0.01 : this.volume;

    this.currentTrack = track;
    this.currentAudio = nextAudio;

    const startPlay = () => {
      void nextAudio
        .play()
        .then(() => {
          this.unlocked = true;
        })
        .catch(() => {
          // Navegador/iOS bloqueó autoplay hasta la próxima interacción del usuario
        });
    };

    startPlay();

    // Crossfade suave entre pistas (650ms)
    this.clearFade();
    if (!oldAudio || oldAudio === nextAudio) {
      nextAudio.volume = this.volume;
      return;
    }

    const steps = 14;
    const stepMs = 45;
    let count = 0;
    const oldStartVol = oldAudio.volume;
    const targetVol = this.volume;

    this.fadeTimer = window.setInterval(() => {
      count += 1;
      const t = Math.min(1, count / steps);
      try {
        oldAudio.volume = Math.max(0, oldStartVol * (1 - t));
        nextAudio.volume = Math.min(targetVol, targetVol * t);
      } catch {
        // ignore
      }
      if (t >= 1) {
        this.clearFade();
        try {
          oldAudio.pause();
          oldAudio.src = "";
        } catch {
          // ignore
        }
      }
    }, stepMs);
  }

  public stop(): void {
    this.desiredTrack = null;
    this.currentTrack = null;
    this.clearFade();
    if (this.currentAudio) {
      try {
        this.currentAudio.pause();
        this.currentAudio.src = "";
      } catch {
        // ignore
      }
      this.currentAudio = null;
    }
  }
}

export const zeliosMusic = new ZeliosMusicManager();

// =========================================================================
// SINTETIZADOR DE EFECTOS DE SONIDO TÁCTICOS (WEB AUDIO, SIN ARCHIVOS EXTRA)
// =========================================================================

export type ZeliosSfxKind =
  | "move"
  | "weapon_slash"
  | "weapon_ranged"
  | "magic_cast"
  | "crit_hit"
  | "unit_ko"
  | "boss_ko"
  | "enemy_alert"
  | "low_hp_alert"
  | "heal"
  | "shield"
  | "tackle"
  | "turn"
  | "ui_click"
  | "victory_chime";

let sfxCtx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;

function getSfxCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sfxCtx) {
    try {
      sfxCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (sfxCtx.state === "suspended") {
    void sfxCtx.resume().catch(() => {});
  }
  return sfxCtx;
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer) return noiseBuffer;
  const length = Math.floor(ctx.sampleRate * 0.45);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBuffer = buffer;
  return buffer;
}

function tone(
  ctx: AudioContext,
  startFreq: number,
  endFreq: number,
  duration: number,
  type: OscillatorType,
  peakGain: number,
  delay = 0
): void {
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(30, startFreq), t0);
  osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), t0 + duration);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(peakGain, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.03);
}

function noiseBurst(
  ctx: AudioContext,
  freq: number,
  q: number,
  duration: number,
  peakGain: number,
  filterType: BiquadFilterType = "bandpass",
  delay = 0
): void {
  const t0 = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);
  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.setValueAtTime(freq, t0);
  filter.Q.setValueAtTime(q, t0);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.linearRampToValueAtTime(peakGain, t0 + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  src.start(t0);
  src.stop(t0 + duration + 0.02);
}

export function playZeliosSfx(
  kind: ZeliosSfxKind,
  enabled: boolean,
  element?: ZeliosElement
): void {
  if (!enabled) return;
  const ctx = getSfxCtx();
  if (!ctx) return;

  try {
    switch (kind) {
      case "move":
        tone(ctx, 290, 410, 0.07, "sine", 0.04);
        break;

      case "ui_click":
        tone(ctx, 640, 820, 0.05, "triangle", 0.03);
        break;

      case "turn":
        tone(ctx, 480, 620, 0.09, "sine", 0.03);
        break;

      case "tackle":
        tone(ctx, 180, 95, 0.16, "sawtooth", 0.06);
        tone(ctx, 120, 75, 0.14, "square", 0.04, 0.06);
        break;

      case "weapon_slash":
        // Corte metálico + golpe seco
        noiseBurst(ctx, 2600, 1.4, 0.14, 0.09, "highpass");
        tone(ctx, 280, 75, 0.13, "sawtooth", 0.07);
        tone(ctx, 1180, 680, 0.1, "triangle", 0.035, 0.02);
        break;

      case "weapon_ranged":
        // Disparo / proyectil de arco, orbe o báculo
        tone(ctx, 520, 1180, 0.09, "triangle", 0.05);
        noiseBurst(ctx, 1800, 2.2, 0.12, 0.05, "bandpass", 0.03);
        tone(ctx, 210, 90, 0.14, "sawtooth", 0.06, 0.08);
        break;

      case "magic_cast":
        if (element === "Fuego") {
          noiseBurst(ctx, 750, 0.9, 0.28, 0.09, "lowpass");
          tone(ctx, 220, 440, 0.22, "sawtooth", 0.05);
          tone(ctx, 330, 120, 0.26, "triangle", 0.05, 0.06);
        } else if (element === "Tierra") {
          tone(ctx, 125, 48, 0.28, "sawtooth", 0.09);
          noiseBurst(ctx, 320, 1.1, 0.24, 0.08, "lowpass", 0.02);
        } else if (element === "Agua") {
          noiseBurst(ctx, 1400, 2.8, 0.26, 0.06, "bandpass");
          tone(ctx, 380, 640, 0.18, "sine", 0.045);
          tone(ctx, 640, 480, 0.22, "sine", 0.04, 0.09);
        } else {
          // Aire / astral
          noiseBurst(ctx, 2200, 1.8, 0.24, 0.07, "highpass");
          tone(ctx, 420, 880, 0.18, "triangle", 0.045);
          tone(ctx, 880, 620, 0.16, "sine", 0.035, 0.06);
        }
        break;

      case "crit_hit":
        // Impacto crítico dorado contundente
        tone(ctx, 190, 48, 0.28, "sawtooth", 0.1);
        noiseBurst(ctx, 3200, 1.2, 0.2, 0.09, "highpass");
        tone(ctx, 784, 1568, 0.18, "triangle", 0.06, 0.03);
        tone(ctx, 1046, 1568, 0.24, "sine", 0.045, 0.09);
        break;

      case "enemy_alert":
        // Aviso cuando un enemigo se altera (debuff, sobrecarga, DoT, furia)
        tone(ctx, 340, 260, 0.09, "square", 0.04);
        tone(ctx, 460, 290, 0.12, "sawtooth", 0.045, 0.08);
        break;

      case "low_hp_alert":
        // Doble latido grave de advertencia (poca vida)
        tone(ctx, 92, 46, 0.14, "sine", 0.11, 0);
        tone(ctx, 86, 42, 0.16, "sine", 0.09, 0.18);
        tone(ctx, 420, 320, 0.14, "triangle", 0.025, 0.04);
        break;

      case "unit_ko":
        // Derrota y cristalización de unidad normal
        tone(ctx, 420, 95, 0.34, "sawtooth", 0.08);
        noiseBurst(ctx, 1800, 1.5, 0.32, 0.08, "bandpass", 0.06);
        tone(ctx, 160, 52, 0.38, "triangle", 0.07, 0.12);
        break;

      case "boss_ko":
        // Explosión épica de Jefe (Reina Kormin / Guardián / Comandante)
        tone(ctx, 140, 36, 0.62, "sawtooth", 0.13);
        noiseBurst(ctx, 1200, 0.8, 0.52, 0.12, "lowpass", 0.03);
        tone(ctx, 520, 78, 0.55, "sawtooth", 0.07, 0.1);
        tone(ctx, 980, 1480, 0.3, "sine", 0.05, 0.24);
        tone(ctx, 1320, 1960, 0.38, "triangle", 0.04, 0.34);
        break;

      case "heal":
        tone(ctx, 440, 587, 0.16, "sine", 0.05);
        tone(ctx, 587, 784, 0.2, "sine", 0.04, 0.08);
        break;

      case "shield":
        tone(ctx, 320, 490, 0.14, "triangle", 0.05);
        tone(ctx, 490, 660, 0.16, "sine", 0.035, 0.05);
        break;

      case "victory_chime":
        tone(ctx, 523, 523, 0.14, "triangle", 0.05, 0);
        tone(ctx, 659, 659, 0.14, "triangle", 0.05, 0.09);
        tone(ctx, 784, 784, 0.18, "triangle", 0.055, 0.18);
        tone(ctx, 1046, 1046, 0.32, "sine", 0.06, 0.28);
        break;
    }
  } catch {
    // Web Audio fallbacks silently in restricted contexts
  }
}
