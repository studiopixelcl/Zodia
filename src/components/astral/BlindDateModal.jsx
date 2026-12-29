'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  X, Sparkles, Send, Eye, ShieldCheck, Loader2,
  Heart, Lock, CheckCircle2, MessageCircle, RefreshCw
} from 'lucide-react';
import { ZodiacBadge } from './ZodiacBadge';
import { ViewportPortal } from '../ui/ViewportPortal';
import { apiFetch } from '../../lib/api';
import { showAppToast } from '../ui/ToastProvider';
import { playMatchCelebrationSound, playMessageSentSound } from '../../lib/sound-effects';

/**
 * Cita a Ciegas Astral v2
 * - Opt-in real en D1 (blind_date_opt_in = 1)
 * - Mensajes privados en blind_date_messages (sin crear match unilateral)
 * - Identidad y foto ocultas hasta que AMBOS pulsen "Revelar identidad"
 */
export function BlindDateModal({ isOpen, onClose, onConnectPartner }) {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [optedIn, setOptedIn] = useState(false);
  const [waitingCount, setWaitingCount] = useState(0);
  const [session, setSession] = useState(null);
  const [inputText, setInputText] = useState('');
  const endRef = useRef(null);

  const fetchState = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await apiFetch('/api/blind-dates');
      if (!res.ok) return;
      const data = await res.json();
      setOptedIn(Boolean(data.optedIn));
      setWaitingCount(Number(data.waitingCount || 0));
      setSession((prev) => {
        if (data.session?.isFullyRevealed && prev && !prev.isFullyRevealed) {
          playMatchCelebrationSound();
        }
        return data.session || null;
      });
    } catch {
      if (!silent) showAppToast('No se pudo conectar con Cita a Ciegas.', 'error');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    fetchState(false);
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      fetchState(true);
    }, 4500);
    return () => clearInterval(interval);
  }, [isOpen, fetchState]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [session?.messages?.length]);

  if (!isOpen) return null;

  const callAction = async (payload) => {
    setBusy(true);
    try {
      const res = await apiFetch('/api/blind-dates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'No se pudo completar la acción.');
      return data;
    } catch (err) {
      showAppToast(err.message || 'Ocurrió un error.', 'error');
      return null;
    } finally {
      setBusy(false);
    }
  };

  const handleOptToggle = async (next) => {
    const data = await callAction({ action: next ? 'opt_in' : 'opt_out' });
    if (data?.success) {
      setOptedIn(Boolean(data.optedIn));
      showAppToast(
        next ? '¡Modo Cita a Ciegas activado!' : 'Modo Cita a Ciegas desactivado.',
        'success'
      );
      if (next) fetchState(false);
    }
  };

  const handleStartNew = async () => {
    const data = await callAction({ action: 'start_new' });
    if (!data) return;
    if (data.session) {
      setSession(data.session);
    } else {
      showAppToast(data.message || 'No hay otra persona disponible ahora mismo.', 'info');
    }
  };

  const handleSend = async (e) => {
    e.preventDefault();
    const clean = inputText.trim();
    if (!clean || !session || busy) return;
    setInputText('');
    const data = await callAction({ action: 'send_message', sessionId: session.id, content: clean });
    if (data?.session) {
      setSession(data.session);
      playMessageSentSound();
    }
  };

  const handleReveal = async () => {
    if (!session || busy) return;
    const data = await callAction({ action: 'reveal', sessionId: session.id });
    if (data?.session) {
      setSession(data.session);
      if (data.isFullyRevealed) {
        playMatchCelebrationSound();
        showAppToast('¡Revelación mutua! Ya son Match en Vínculos.', 'success');
      } else {
        showAppToast('Listo, esperando que tu cita también acepte revelarse.', 'info');
      }
    }
  };

  const handleLeave = async () => {
    if (session && !session.isFullyRevealed) {
      await callAction({ action: 'leave', sessionId: session.id });
      setSession(null);
    }
    onClose?.();
  };

  return (
    <ViewportPortal>
      <div
        className="safe-modal fixed inset-0 z-[120] bg-black/85 backdrop-blur-xl flex items-center justify-center animate-fadeIn"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose?.();
        }}
      >
        <div className="w-full max-w-lg max-h-[90dvh] h-[640px] rounded-3xl bg-gradient-to-b from-[#0f0b20]/96 via-[#080a16]/96 to-[#04050b] border border-purple-400/35 shadow-2xl flex flex-col overflow-hidden">
          {/* Header */}
          <div className="p-4 border-b border-white/10 bg-black/35 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-purple-500/20 border border-purple-400/35 flex items-center justify-center text-purple-300 shrink-0">
                <Sparkles size={17} />
              </div>
              <div className="min-w-0">
                <h3 className="mystic-font text-sm font-bold text-white truncate">
                  Cita a Ciegas Astral
                </h3>
                <p className="text-[10px] text-gray-400 truncate">
                  {session
                    ? session.isFullyRevealed
                      ? 'Revelación mutua completada'
                      : 'Identidades ocultas hasta aceptar ambos'
                    : 'Solo usuarios con opt-in y respeto mutuo'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar"
              className="w-10 h-10 rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-gray-300 hover:text-white flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>

          {/* Body */}
          {loading ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-2 text-xs text-purple-300">
              <Loader2 className="w-6 h-6 animate-spin" />
              <span>Consultando sala cósmica...</span>
            </div>
          ) : !optedIn && !session ? (
            /* Pantalla de Opt-In */
            <div className="flex-1 p-6 flex flex-col items-center justify-center text-center space-y-5 overflow-y-auto">
              <div className="w-16 h-16 rounded-2xl bg-purple-500/15 border border-purple-400/35 flex items-center justify-center text-purple-200">
                <Lock size={28} />
              </div>
              <div className="space-y-2 max-w-sm">
                <h4 className="text-lg font-bold text-white">Conecta primero por energía</h4>
                <p className="text-xs text-gray-300 leading-relaxed">
                  Al activar este modo, solo podrás cruzarte con otras personas que también lo activaron. Tu nombre y foto permanecen ocultos hasta que <strong className="text-white">ambos</strong> pulsen Revelar.
                </p>
              </div>
              <div className="w-full max-w-xs space-y-2 text-[11px] text-gray-300 text-left bg-white/[0.03] border border-white/10 rounded-2xl p-3.5">
                <div className="flex items-center gap-2"><ShieldCheck size={14} className="text-emerald-400 shrink-0" /> Sin matches fantasma ni fotos filtradas</div>
                <div className="flex items-center gap-2"><Heart size={14} className="text-pink-400 shrink-0" /> Respeta tus preferencias y bloqueos</div>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleOptToggle(true)}
                className="btn-mystic w-full max-w-xs py-3 rounded-2xl text-xs font-bold text-white flex items-center justify-center gap-2 cursor-pointer"
              >
                {busy ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
                <span>Activar Cita a Ciegas</span>
              </button>
            </div>
          ) : !session ? (
            /* Sala de espera (opted-in sin sesión activa) */
            <div className="flex-1 p-6 flex flex-col items-center justify-center text-center space-y-5 overflow-y-auto">
              <div className="w-16 h-16 rounded-2xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center text-cyan-200">
                <Sparkles size={28} />
              </div>
              <div className="space-y-1.5 max-w-sm">
                <h4 className="text-lg font-bold text-white">Estás disponible en la sala</h4>
                <p className="text-xs text-gray-300 leading-relaxed">
                  {waitingCount > 0
                    ? `Hay ${waitingCount} ${waitingCount === 1 ? 'persona activa' : 'personas activas'} con Cita a Ciegas habilitada.`
                    : 'Por ahora no hay otra persona en espera. Cuando alguien se sume, podrás emparejarte al instante.'}
                </p>
              </div>
              <div className="w-full max-w-xs space-y-2.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleStartNew}
                  className="btn-mystic w-full py-3 rounded-2xl text-xs font-bold text-white flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {busy ? <Loader2 size={15} className="animate-spin" /> : <RefreshCw size={15} />}
                  <span>Buscar conexión ahora</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleOptToggle(false)}
                  className="w-full py-2.5 rounded-2xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-xs text-gray-300 font-medium cursor-pointer"
                >
                  Desactivar mi disponibilidad
                </button>
              </div>
            </div>
          ) : (
            /* Sesión Activa */
            <>
              {/* Tarjeta del partner (oculta o revelada) */}
              <div className="px-4 py-3 border-b border-white/10 bg-white/[0.03] flex items-center gap-3 shrink-0">
                <div className="relative shrink-0">
                  {session.isFullyRevealed && session.partner.image ? (
                    <img
                      src={session.partner.image}
                      alt={session.partner.name}
                      className="w-11 h-11 rounded-full object-cover border border-emerald-400/50"
                    />
                  ) : (
                    <div className="w-11 h-11 rounded-full bg-purple-950/70 border border-purple-400/40 flex items-center justify-center">
                      <ZodiacBadge sign={session.partner.sign} size="sm" />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-white truncate">
                      {session.partner.name}{session.partner.age ? `, ${session.partner.age}` : ''}
                    </span>
                    <span className="text-[10px] font-bold text-cyan-300 bg-cyan-500/15 px-1.5 py-0.5 rounded-full">
                      {session.partner.affinity}
                    </span>
                  </div>
                  <p className="text-[10px] text-gray-300 truncate">
                    {session.partner.sign} · {session.partner.element} — {session.partner.compatibilityReason}
                  </p>
                </div>
                {!session.isFullyRevealed ? (
                  <button
                    type="button"
                    disabled={busy || session.userRevealed}
                    onClick={handleReveal}
                    className={`px-3 py-2 rounded-xl text-[11px] font-bold flex items-center gap-1 shrink-0 transition cursor-pointer ${
                      session.userRevealed
                        ? 'bg-emerald-500/15 border border-emerald-400/40 text-emerald-200 cursor-default'
                        : 'bg-gradient-to-r from-purple-600 to-pink-600 text-white hover:opacity-95'
                    }`}
                  >
                    {session.userRevealed ? (
                      <>
                        <CheckCircle2 size={13} /> Esperando
                      </>
                    ) : (
                      <>
                        <Eye size={13} /> Revelar
                      </>
                    )}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      onConnectPartner?.(session.partner);
                      onClose?.();
                    }}
                    className="px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-[11px] font-bold flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <MessageCircle size={13} /> Ir al chat
                  </button>
                )}
              </div>

              {/* Aviso de estado de revelación */}
              {session.partnerRevealed && !session.userRevealed && (
                <div className="px-4 py-2 bg-pink-500/15 border-b border-pink-400/30 text-[11px] text-pink-100 text-center">
                  ✨ Tu cita ya aceptó revelarse. Pulsa <strong>Revelar</strong> si también quieres conectar.
                </div>
              )}

              {/* Mensajes privados */}
              <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                <div className="text-center text-[10px] text-gray-400 bg-white/[0.03] border border-white/10 rounded-2xl px-3 py-2">
                  Conversación privada de Cita a Ciegas. Solo pasará a Matches si ambos pulsan Revelar.
                </div>

                {(session.messages || []).map((m) => (
                  <div
                    key={m.id}
                    className={`flex ${m.sender === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[82%] px-3.5 py-2 rounded-2xl text-xs leading-relaxed break-words ${
                        m.sender === 'user'
                          ? 'bg-gradient-to-br from-purple-600 to-cyan-600 text-white'
                          : 'bg-white/[0.08] border border-white/10 text-gray-100'
                      }`}
                    >
                      {m.text}
                    </div>
                  </div>
                ))}
                <div ref={endRef} />
              </div>

              {/* Composer */}
              <div className="p-3 border-t border-white/10 bg-black/40 space-y-2 shrink-0">
                <form onSubmit={handleSend} className="flex items-center gap-2">
                  <input
                    type="text"
                    maxLength={400}
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    placeholder="Escribe un mensaje misterioso..."
                    className="flex-1 rounded-2xl bg-black/60 border border-white/15 focus:border-purple-400 outline-none px-3.5 py-2.5 text-xs text-white placeholder:text-gray-500"
                  />
                  <button
                    type="submit"
                    disabled={!inputText.trim() || busy}
                    className="w-10 h-10 rounded-2xl bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white flex items-center justify-center shrink-0 cursor-pointer"
                    aria-label="Enviar"
                  >
                    <Send size={16} />
                  </button>
                </form>

                {!session.isFullyRevealed && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleLeave}
                    className="w-full py-1.5 text-[11px] text-gray-400 hover:text-rose-300 transition cursor-pointer"
                  >
                    Salir y cerrar esta cita a ciegas
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </ViewportPortal>
  );
}
