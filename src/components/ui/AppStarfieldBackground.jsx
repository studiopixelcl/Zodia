"use client";
import React, { useEffect, useRef } from 'react';

/**
 * Fondo estrellado sutil y sereno para toda la app autenticada.
 * - Muy bajo consumo de CPU/GPU (ideal para iPhone 12)
 * - Respetuoso con prefers-reduced-motion
 * - Realza el efecto de cristal translúcido sobrio (.glass-panel / .card-clean)
 */
export function AppStarfieldBackground() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let width = 0;
    let height = 0;
    let stars = [];

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const count = Math.min(110, Math.max(48, Math.floor((width * height) / 14000)));
      const colors = ['#F8FAFC', '#F8FAFC', '#F8FAFC', '#BAE6FD', '#DDD6FE', '#FDE68A'];
      stars = Array.from({ length: count }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        r: 0.45 + Math.random() * 1.15,
        baseAlpha: 0.12 + Math.random() * 0.48,
        speed: 0.4 + Math.random() * 1.2,
        phase: Math.random() * Math.PI * 2,
        color: colors[Math.floor(Math.random() * colors.length)],
      }));
    };

    const drawStaticOrFrame = (timeSec) => {
      ctx.clearRect(0, 0, width, height);
      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        const twinkle = prefersReduced
          ? 1
          : 0.62 + 0.38 * Math.sin(timeSec * s.speed + s.phase);
        ctx.globalAlpha = s.baseAlpha * twinkle;
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };

    resize();
    drawStaticOrFrame(0);

    let lastTick = 0;
    const animate = (now) => {
      // Actualizar a ~24fps para que el parpadeo sea sedoso y la batería dure muchísimo más
      if (now - lastTick >= 42) {
        lastTick = now;
        if (!document.hidden) {
          drawStaticOrFrame(now / 1000);
        }
      }
      rafId = window.requestAnimationFrame(animate);
    };

    window.addEventListener('resize', resize);
    if (!prefersReduced) {
      rafId = window.requestAnimationFrame(animate);
    }

    return () => {
      window.removeEventListener('resize', resize);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-0 pointer-events-none select-none overflow-hidden"
      aria-hidden="true"
    >
      {/* Degradado nocturno sobrio */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 90% 55% at 50% -12%, rgba(56, 189, 248, 0.08), transparent 65%), radial-gradient(ellipse 70% 50% at 88% 32%, rgba(139, 92, 246, 0.065), transparent 60%), radial-gradient(ellipse 65% 50% at 12% 85%, rgba(14, 165, 233, 0.05), transparent 60%), linear-gradient(180deg, #060913 0%, #05060c 55%, #030408 100%)',
        }}
      />
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full block" />
    </div>
  );
}
