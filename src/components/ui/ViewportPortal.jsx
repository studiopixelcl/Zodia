"use client";
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

/**
 * ViewportPortal
 * Monta cualquier ventana flotante o lightbox directamente en document.body
 * para garantizar posicionamiento fijo real sobre el viewport actual del usuario
 * (sin quedar atrapado dentro de contenedores con scroll, transform o backdrop-filter).
 */
export function ViewportPortal({ children, lockScroll = true }) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted || !lockScroll) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [mounted, lockScroll]);

  if (!mounted || typeof document === 'undefined') return null;

  return createPortal(children, document.body);
}
