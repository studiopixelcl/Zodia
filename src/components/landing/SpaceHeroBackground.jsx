"use client";
import React, { useEffect, useRef, useState } from 'react';

/**
 * Fondo espacial animado en loop (60fps, cero peso de descarga) con:
 * - Nebulosas sutiles en la paleta oficial de Zodia (#07080D, #06B6D4, #A855F7, #FBBF24)
 * - Campo estelar en paralaje suave
 * - Anillos orbitales de astrolabio rotando lentamente
 * - Estrellas fugaces ocasionales y discretas
 * - Soporte para 1 video (videoSrc) o hasta 3 escenas en crossfade (videoScenes: [{ webm, mp4 }])
 */
export function SpaceHeroBackground({ videoSrc = null, videoScenes = null }) {
  const canvasRef = useRef(null);
  const [activeScene, setActiveScene] = useState(0);
  const [allowVideo, setAllowVideo] = useState(false);

  const normalizedScenes = Array.isArray(videoScenes) && videoScenes.length > 0
    ? videoScenes.slice(0, 3)
    : (videoSrc ? [{ mp4: videoSrc }] : []);

  useEffect(() => {
    if (normalizedScenes.length === 0 || typeof window === 'undefined') return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!reduced) setAllowVideo(true);
    if (normalizedScenes.length <= 1 || reduced) return;
    const timer = setInterval(() => {
      setActiveScene((prev) => (prev + 1) % normalizedScenes.length);
    }, 8500);
    return () => clearInterval(timer);
  }, [normalizedScenes.length]);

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
    let dpr = 1;

    const stars = [];
    const shootingStars = [];

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = canvas.clientWidth || window.innerWidth;
      height = canvas.clientHeight || window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      stars.length = 0;
      const count = Math.min(180, Math.max(70, Math.floor((width * height) / 9500)));
      const palette = ['#F8FAFC', '#38BDF8', '#C084FC', '#FDE68A', '#F8FAFC', '#F8FAFC'];
      for (let i = 0; i < count; i++) {
        const depth = 0.25 + Math.random() * 0.95;
        stars.push({
          x: Math.random() * width,
          y: Math.random() * height,
          r: (0.45 + Math.random() * 1.45) * depth,
          alpha: 0.2 + Math.random() * 0.72,
          twinkleSpeed: 0.6 + Math.random() * 1.8,
          twinklePhase: Math.random() * Math.PI * 2,
          vx: (Math.random() - 0.5) * 4 * depth,
          vy: -3.5 * depth - Math.random() * 3.5 * depth,
          color: palette[Math.floor(Math.random() * palette.length)],
        });
      }
    };

    resize();
    window.addEventListener('resize', resize);

    let lastTime = performance.now();
    let elapsed = 0;
    let nextShoot = 2.4;

    const render = (now) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      if (!prefersReduced) elapsed += dt;

      ctx.clearRect(0, 0, width, height);

      // 1. Degradado base del cosmos
      const baseGrad = ctx.createRadialGradient(
        width * 0.5,
        height * 0.35,
        0,
        width * 0.5,
        height * 0.45,
        Math.max(width, height) * 0.85
      );
      baseGrad.addColorStop(0, '#0d1630');
      baseGrad.addColorStop(0.5, '#07080D');
      baseGrad.addColorStop(1, '#030308');
      ctx.fillStyle = baseGrad;
      ctx.fillRect(0, 0, width, height);

      // 2. Nebulosas en movimiento muy sutil
      const n1x = width * (0.28 + Math.sin(elapsed * 0.14) * 0.08);
      const n1y = height * (0.26 + Math.cos(elapsed * 0.11) * 0.06);
      const g1 = ctx.createRadialGradient(n1x, n1y, 0, n1x, n1y, Math.max(width, height) * 0.48);
      g1.addColorStop(0, 'rgba(6, 182, 212, 0.22)');
      g1.addColorStop(0.55, 'rgba(56, 189, 248, 0.06)');
      g1.addColorStop(1, 'rgba(6, 182, 212, 0)');
      ctx.fillStyle = g1;
      ctx.fillRect(0, 0, width, height);

      const n2x = width * (0.74 + Math.cos(elapsed * 0.12) * 0.08);
      const n2y = height * (0.58 + Math.sin(elapsed * 0.15) * 0.07);
      const g2 = ctx.createRadialGradient(n2x, n2y, 0, n2x, n2y, Math.max(width, height) * 0.5);
      g2.addColorStop(0, 'rgba(168, 85, 247, 0.20)');
      g2.addColorStop(0.55, 'rgba(236, 72, 153, 0.05)');
      g2.addColorStop(1, 'rgba(168, 85, 247, 0)');
      ctx.fillStyle = g2;
      ctx.fillRect(0, 0, width, height);

      const n3x = width * (0.52 + Math.sin(elapsed * 0.09) * 0.06);
      const n3y = height * (0.85 + Math.cos(elapsed * 0.1) * 0.04);
      const g3 = ctx.createRadialGradient(n3x, n3y, 0, n3x, n3y, Math.max(width, height) * 0.36);
      g3.addColorStop(0, 'rgba(251, 191, 36, 0.09)');
      g3.addColorStop(1, 'rgba(251, 191, 36, 0)');
      ctx.fillStyle = g3;
      ctx.fillRect(0, 0, width, height);

      // 3. Anillos orbitales de astrolabio sutiles al centro
      const cx = width * 0.5;
      const cy = height * 0.44;
      const baseR = Math.min(width, height) * 0.44;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(elapsed * 0.035);
      ctx.beginPath();
      ctx.arc(0, 0, baseR, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.12)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, baseR * 0.78, 0, Math.PI * 2);
      ctx.setLineDash([6, 14]);
      ctx.strokeStyle = 'rgba(168, 85, 247, 0.12)';
      ctx.stroke();
      ctx.setLineDash([]);

      // Pequeño nodo orbital dorado y cian
      ctx.fillStyle = 'rgba(251, 191, 36, 0.65)';
      ctx.beginPath();
      ctx.arc(baseR, 0, 2.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(34, 211, 238, 0.7)';
      ctx.beginPath();
      ctx.arc(-baseR * 0.78, 0, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 4. Estrellas en deriva paralaje y parpadeo
      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        if (!prefersReduced) {
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          if (s.y < -10) {
            s.y = height + 10;
            s.x = Math.random() * width;
          }
          if (s.x < -10) s.x = width + 10;
          if (s.x > width + 10) s.x = -10;
        }
        const twinkle = 0.6 + 0.4 * Math.sin(elapsed * s.twinkleSpeed + s.twinklePhase);
        ctx.globalAlpha = s.alpha * twinkle;
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // 5. Estrellas fugaces ocasionales y elegantes
      if (!prefersReduced) {
        nextShoot -= dt;
        if (nextShoot <= 0 && shootingStars.length < 2) {
          nextShoot = 4.2 + Math.random() * 5.5;
          shootingStars.push({
            x: Math.random() * width * 0.85,
            y: Math.random() * height * 0.35,
            vx: 420 + Math.random() * 200,
            vy: 160 + Math.random() * 120,
            life: 0,
            maxLife: 0.9 + Math.random() * 0.5,
          });
        }

        for (let i = shootingStars.length - 1; i >= 0; i--) {
          const st = shootingStars[i];
          st.life += dt;
          st.x += st.vx * dt;
          st.y += st.vy * dt;
          const p = st.life / st.maxLife;
          if (p >= 1) {
            shootingStars.splice(i, 1);
            continue;
          }
          const alpha = Math.sin(p * Math.PI) * 0.7;
          const tailX = st.x - st.vx * 0.16;
          const tailY = st.y - st.vy * 0.16;
          const grad = ctx.createLinearGradient(st.x, st.y, tailX, tailY);
          grad.addColorStop(0, `rgba(248, 250, 252, ${alpha})`);
          grad.addColorStop(0.35, `rgba(56, 189, 248, ${alpha * 0.65})`);
          grad.addColorStop(1, 'rgba(6, 182, 212, 0)');
          ctx.strokeStyle = grad;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(st.x, st.y);
          ctx.lineTo(tailX, tailY);
          ctx.stroke();
        }
      }

      if (!prefersReduced) {
        rafId = window.requestAnimationFrame(render);
      }
    };

    rafId = window.requestAnimationFrame(render);
    return () => {
      window.removeEventListener('resize', resize);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none select-none" aria-hidden="true">
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full block" />
      {allowVideo && normalizedScenes.map((scene, idx) => {
        const isVisible = idx === activeScene;
        return (
          <video
            key={scene.webm || scene.mp4 || idx}
            autoPlay
            loop
            muted
            playsInline
            preload={idx === 0 ? 'metadata' : 'none'}
            className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-[1600ms] ease-in-out ${
              isVisible ? 'opacity-45' : 'opacity-0'
            }`}
          >
            {scene.webm && <source src={scene.webm} type="video/webm" />}
            {scene.mp4 && <source src={scene.mp4} type="video/mp4" />}
          </video>
        );
      })}
      {/* Viñeta suave inferior para fundir perfectamente con el resto de la página */}
      <div className="absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-[#07080D] via-[#07080D]/60 to-transparent" />
    </div>
  );
}
