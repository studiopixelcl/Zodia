'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Volume2, Pause, Square } from 'lucide-react';
import { showAppToast } from './ToastProvider';

/**
 * Reproductor de Texto a Voz (TTS) nativo del navegador (costo $0).
 * Selecciona la mejor voz en español disponible y permite pausar, detener y ajustar velocidad.
 */
export function ReadingTTSButton({ text, label = 'Escuchar lectura' }) {
  const [status, setStatus] = useState('idle'); // 'idle' | 'playing' | 'paused'
  const [rate, setRate] = useState(1);
  const utteranceRef = useRef(null);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        try { window.speechSynthesis.cancel(); } catch {}
      }
    };
  }, [text]);

  const stop = () => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;
    try { window.speechSynthesis.cancel(); } catch {}
    utteranceRef.current = null;
    setStatus('idle');
  };

  const togglePlay = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      showAppToast('Tu navegador no admite lectura en voz alta.', 'warning');
      return;
    }

    const synth = window.speechSynthesis;
    if (status === 'playing') {
      synth.pause();
      setStatus('paused');
      return;
    }
    if (status === 'paused') {
      synth.resume();
      setStatus('playing');
      return;
    }

    const cleanText = String(text || '').replace(/[•✦✨🔮🔥🌱💨🌊❤️😂⭐]/g, '').trim();
    if (!cleanText) return;

    synth.cancel();
    const utt = new SpeechSynthesisUtterance(cleanText);
    utt.lang = 'es-CL';
    utt.rate = rate;

    const voices = synth.getVoices?.() || [];
    const esVoice =
      voices.find((v) => v.lang === 'es-CL') ||
      voices.find((v) => v.lang === 'es-MX') ||
      voices.find((v) => v.lang === 'es-US') ||
      voices.find((v) => v.lang?.startsWith('es'));
    if (esVoice) utt.voice = esVoice;

    utt.onend = () => setStatus('idle');
    utt.onerror = () => setStatus('idle');
    utteranceRef.current = utt;
    setStatus('playing');
    synth.speak(utt);
  };

  const cycleRate = () => {
    const next = rate === 1 ? 1.15 : rate === 1.15 ? 0.9 : 1;
    setRate(next);
    if (status !== 'idle') {
      stop();
      showAppToast(`Velocidad ajustada a ${next}x. Pulsa Escuchar de nuevo.`, 'info', 2500);
    }
  };

  return (
    <div className="inline-flex items-center gap-1.5 flex-wrap">
      <button
        type="button"
        onClick={togglePlay}
        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-[11px] font-semibold transition cursor-pointer ${
          status === 'playing'
            ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-100'
            : 'bg-white/[0.06] hover:bg-white/[0.12] border-white/10 text-slate-200'
        }`}
      >
        {status === 'playing' ? <Pause size={13} /> : <Volume2 size={13} />}
        <span>
          {status === 'playing' ? 'Pausar audio' : status === 'paused' ? 'Reanudar' : label}
        </span>
      </button>

      {status !== 'idle' && (
        <button
          type="button"
          onClick={stop}
          aria-label="Detener audio"
          className="w-7 h-7 rounded-xl bg-white/[0.06] hover:bg-rose-500/20 border border-white/10 text-slate-300 hover:text-rose-200 flex items-center justify-center transition cursor-pointer"
        >
          <Square size={11} />
        </button>
      )}

      <button
        type="button"
        onClick={cycleRate}
        className="px-2 py-1.5 rounded-xl bg-black/40 border border-white/10 text-[10px] font-mono text-slate-300 hover:text-white transition cursor-pointer"
        title="Cambiar velocidad de lectura"
      >
        {rate}x
      </button>
    </div>
  );
}
