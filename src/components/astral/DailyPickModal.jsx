'use client';

import React, { useState } from 'react';
import { Sparkles, X, Heart, MessageCircle, Share2, Download, Loader2, CheckCircle2, MapPin } from 'lucide-react';
import { ViewportPortal } from '../ui/ViewportPortal';
import { ZodiacBadge } from './ZodiacBadge';
import { getZodiacSymbol } from '../../lib/astrology';
import { resolveAstralImage } from '../../lib/astral-avatar';
import { showAppToast } from '../ui/ToastProvider';

function drawWrappedText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = String(text || '').split(' ');
  let line = '';
  let currentY = y;
  for (let i = 0; i < words.length; i++) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      ctx.fillText(line, x, currentY);
      line = words[i];
      currentY += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line) ctx.fillText(line, x, currentY);
  return currentY;
}

/**
 * Genera una imagen vertical 1080x1920 lista para Instagram/TikTok Stories
 * sin exponer el nombre ni la foto privada del match (solo signos, % y frase).
 */
async function generateStoryImageBlob({ mySign, targetSign, percent, reason, quote }) {
  const w = 1080;
  const h = 1920;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Fondo astral oscuro
  const bg = ctx.createRadialGradient(w / 2, h * 0.35, 80, w / 2, h * 0.45, h * 0.72);
  bg.addColorStop(0, '#0f2547');
  bg.addColorStop(0.5, '#090e1f');
  bg.addColorStop(1, '#03050a');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Estrellas sutiles determinísticas
  for (let i = 0; i < 120; i++) {
    const sx = (i * 197 + 83) % w;
    const sy = (i * 353 + 127) % h;
    const r = (i % 3 === 0) ? 2.2 : 1.1;
    ctx.fillStyle = `rgba(224,242,254,${0.18 + (i % 5) * 0.1})`;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Marco cristalino sutil
  ctx.strokeStyle = 'rgba(56,189,248,0.28)';
  ctx.lineWidth = 3;
  ctx.roundRect(72, 120, w - 144, h - 240, 56);
  ctx.stroke();

  // Encabezado
  ctx.textAlign = 'center';
  ctx.fillStyle = '#38bdf8';
  ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
  ctx.fillText('DESTINO DEL DÍA · ZODIA', w / 2, 260);

  // Círculos de signos
  ctx.font = '120px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#e0f2fe';
  ctx.fillText(getZodiacSymbol(mySign), w / 2 - 200, 620);
  ctx.fillText(getZodiacSymbol(targetSign), w / 2 + 200, 620);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 44px system-ui, -apple-system, sans-serif';
  ctx.fillText(mySign, w / 2 - 200, 700);
  ctx.fillText(targetSign, w / 2 + 200, 700);

  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 64px system-ui, -apple-system, sans-serif';
  ctx.fillText('✦', w / 2, 610);

  // Porcentaje principal
  const pctGrad = ctx.createLinearGradient(w / 2 - 200, 0, w / 2 + 200, 0);
  pctGrad.addColorStop(0, '#38bdf8');
  pctGrad.addColorStop(0.5, '#a78bfa');
  pctGrad.addColorStop(1, '#f472b6');
  ctx.fillStyle = pctGrad;
  ctx.font = 'bold 172px system-ui, -apple-system, sans-serif';
  ctx.fillText(percent, w / 2, 990);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '500 36px system-ui, -apple-system, sans-serif';
  drawWrappedText(ctx, reason, w / 2, 1090, w - 260, 50);

  // Frase cósmica
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.roundRect(140, 1220, w - 280, 260, 36);
  ctx.fill();
  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'italic 38px Georgia, serif';
  drawWrappedText(ctx, `“${quote}”`, w / 2, 1320, w - 360, 54);

  // Footer
  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
  ctx.fillText('zodia.studiopixel.cl', w / 2, 1660);
  ctx.fillStyle = '#64748b';
  ctx.font = '26px system-ui, -apple-system, sans-serif';
  ctx.fillText('Astrología & Compatibilidad Consciente', w / 2, 1715);

  return await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

export function DailyPickModal({
  isOpen,
  onClose,
  dailyData,
  loading,
  onLike,
  onNote
}) {
  const [sharing, setSharing] = useState(false);

  if (!isOpen) return null;

  const pick = dailyData?.pick || null;
  const mySign = dailyData?.mySign || 'Tu Signo';

  const handleShareStory = async () => {
    if (!pick) return;
    setSharing(true);
    try {
      const blob = await generateStoryImageBlob({
        mySign,
        targetSign: pick.sign,
        percent: pick.affinity,
        reason: pick.compatibilityReason || 'Energías compatibles hoy',
        quote: pick.cosmicQuote || 'Una conexión genuina empieza con una buena charla.'
      });
      if (!blob) throw new Error('No se pudo generar la tarjeta.');

      const file = new File([blob], `zodia-destino-${mySign}-${pick.sign}.png`, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: 'Mi Destino del Día en Zodia',
          text: `${mySign} + ${pick.sign} = ${pick.affinity} hoy en Zodia ✨`
        });
      } else {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = file.name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        showAppToast('Tarjeta descargada para subir a tus Stories ✨', 'success');
      }
    } catch (err) {
      if (err?.name !== 'AbortError') {
        showAppToast('No se pudo compartir la tarjeta.', 'error');
      }
    } finally {
      setSharing(false);
    }
  };

  return (
    <ViewportPortal>
      <div
        className="safe-modal fixed inset-0 z-[120] bg-black/80 backdrop-blur-xl flex items-center justify-center animate-fadeIn"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose?.();
        }}
      >
        <div className="relative w-full max-w-md max-h-[88dvh] overflow-y-auto rounded-3xl bg-gradient-to-b from-[#0b1329]/95 via-[#070b16]/95 to-[#04060d] border border-amber-400/35 shadow-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-amber-300">
                <Sparkles size={12} /> Destino del Día
              </span>
              <h3 className="mystic-font text-lg font-bold text-white mt-0.5">
                Tu máxima sintonía de hoy
              </h3>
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

          {loading ? (
            <div className="py-12 flex flex-col items-center gap-2 text-xs text-cyan-300">
              <Loader2 className="w-6 h-6 animate-spin" />
              <span>Calculando tu conexión del día...</span>
            </div>
          ) : !pick ? (
            <div className="py-10 text-center space-y-2">
              <Sparkles className="w-8 h-8 text-amber-300/70 mx-auto" />
              <p className="text-sm font-semibold text-white">Ya exploraste tu selección de hoy</p>
              <p className="text-xs text-gray-400">
                Mañana se renovará tu Destino del Día con un nuevo perfil compatible.
              </p>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-3.5 p-3.5 rounded-2xl bg-white/[0.04] border border-white/10">
                <div className="relative shrink-0">
                  <img
                    src={resolveAstralImage(pick, 'avatar')}
                    alt={pick.name}
                    className="w-16 h-16 rounded-2xl object-cover border border-amber-400/45 bg-black"
                  />
                  <div className="absolute -bottom-1.5 -right-1.5">
                    <ZodiacBadge sign={pick.sign} size="xs" />
                  </div>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-base font-bold text-white truncate">
                      {pick.name}{pick.age ? `, ${pick.age}` : ''}
                    </span>
                    {pick.is_verified && <CheckCircle2 size={14} className="text-cyan-400 shrink-0" />}
                  </div>
                  <p className="text-xs text-cyan-300 font-medium">
                    {pick.sign} · {pick.element}
                  </p>
                  {pick.location && (
                    <p className="text-[11px] text-gray-400 flex items-center gap-1 truncate mt-0.5">
                      <MapPin size={10} /> {pick.location.split(',')[0]}
                    </p>
                  )}
                </div>
                <div className="text-right shrink-0">
                  <span className="block text-2xl font-black text-transparent bg-clip-text bg-gradient-to-r from-cyan-300 via-violet-300 to-amber-300 leading-none">
                    {pick.affinity}
                  </span>
                  <span className="text-[9px] uppercase tracking-wider text-gray-400">Afinidad</span>
                </div>
              </div>

              <div className="p-3 rounded-2xl bg-cyan-950/35 border border-cyan-400/25 space-y-1.5">
                <p className="text-xs font-semibold text-cyan-200">
                  {pick.compatibilityReason}
                </p>
                <p className="text-xs text-gray-300 italic leading-relaxed">
                  “{pick.cosmicQuote}”
                </p>
              </div>

              {pick.bio && (
                <p className="text-xs text-gray-200 leading-relaxed line-clamp-3">
                  {pick.bio}
                </p>
              )}

              {Array.isArray(pick.prompts) && pick.prompts[0] && (
                <div className="p-3 rounded-2xl bg-white/[0.03] border border-white/10">
                  <span className="block text-[9px] uppercase tracking-wider text-cyan-300 font-bold">
                    {pick.prompts[0].question}
                  </span>
                  <p className="text-xs text-white mt-0.5">{pick.prompts[0].answer}</p>
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onClose?.();
                    onLike?.(pick);
                  }}
                  className="btn-mystic flex-1 py-3 rounded-2xl text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Heart size={15} className="fill-current" />
                  <span>Sintonizar</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose?.();
                    onNote?.(pick);
                  }}
                  className="px-4 py-3 rounded-2xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/10 text-cyan-200 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  title="Enviar Like con nota"
                >
                  <MessageCircle size={15} />
                  <span>Nota</span>
                </button>
              </div>

              <button
                type="button"
                disabled={sharing}
                onClick={handleShareStory}
                className="w-full py-2.5 rounded-2xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-200 text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60"
              >
                {sharing ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : typeof navigator !== 'undefined' && navigator.share ? (
                  <Share2 size={14} />
                ) : (
                  <Download size={14} />
                )}
                <span>Compartir signo + % en Stories (sin exponer datos)</span>
              </button>
            </>
          )}
        </div>
      </div>
    </ViewportPortal>
  );
}
