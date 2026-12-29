"use client";
import React from 'react';

/**
 * Iconografía astral propia de Zodia (trazo geométrico minimalista + acento cósmico).
 * Livianos, nítidos en Retina/iPhone y consistentes con el estilo neo-místico sobrio.
 */

export function ZodiaMediaIcon({ size = 22, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <rect x="3" y="4.5" width="18" height="15" rx="4" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="8.5" cy="9.5" r="1.6" fill="#FBBF24" />
      <path d="M4.5 16.5L9.2 12.2C9.8 11.6 10.8 11.6 11.4 12.2L14 14.6L16.2 12.6C16.8 12.1 17.7 12.1 18.2 12.7L20 14.6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M19.5 2.5L20.1 4.1L21.7 4.7L20.1 5.3L19.5 6.9L18.9 5.3L17.3 4.7L18.9 4.1L19.5 2.5Z" fill="#38BDF8" />
    </svg>
  );
}

export function ZodiaAstrolabeIcon({ size = 22, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.6" />
      <ellipse cx="12" cy="12" rx="8.5" ry="3.4" transform="rotate(-32 12 12)" stroke="#A855F7" strokeWidth="1.35" strokeOpacity="0.85" />
      <path d="M12 5.2L13.1 10.9L18.8 12L13.1 13.1L12 18.8L10.9 13.1L5.2 12L10.9 10.9L12 5.2Z" fill="#38BDF8" fillOpacity="0.9" />
      <circle cx="12" cy="12" r="1.4" fill="#FBBF24" />
    </svg>
  );
}

export function ZodiaPassportIcon({ size = 22, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <rect x="5" y="2.8" width="14" height="18.4" rx="3.2" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="12" cy="10.2" r="3.4" stroke="#FBBF24" strokeWidth="1.4" />
      <path d="M12 7.6L12.6 9.6L14.6 10.2L12.6 10.8L12 12.8L11.4 10.8L9.4 10.2L11.4 9.6L12 7.6Z" fill="#FBBF24" />
      <path d="M8.5 16.4H15.5" stroke="#38BDF8" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M10 18.6H14" stroke="currentColor" strokeOpacity="0.55" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

export function ZodiaShieldAstralIcon({ size = 22, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M12 2.8L19 5.8V11.6C19 16.1 15.9 19.7 12 21.2C8.1 19.7 5 16.1 5 11.6V5.8L12 2.8Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M12 7.2L13 10.5L16.3 11.5L13 12.5L12 15.8L11 12.5L7.7 11.5L11 10.5L12 7.2Z" fill="#38BDF8" />
    </svg>
  );
}

export function ZodiaNumerologyIcon({ size = 22, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M12 2.8L20 7.5V16.5L12 21.2L4 16.5V7.5L12 2.8Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M12 5.9L17.4 15.2H6.6L12 5.9Z" stroke="#FBBF24" strokeWidth="1.35" strokeLinejoin="round" />
      <circle cx="12" cy="12.2" r="1.6" fill="#38BDF8" />
    </svg>
  );
}

export function ZodiaSparkStarIcon({ size = 20, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M12 2.5L14.1 9.9L21.5 12L14.1 14.1L12 21.5L9.9 14.1L2.5 12L9.9 9.9L12 2.5Z" stroke="currentColor" strokeWidth="1.5" fill="currentColor" fillOpacity="0.14" strokeLinejoin="round" />
      <circle cx="12" cy="12" r="1.8" fill="#FBBF24" />
    </svg>
  );
}

export function ZodiaBioIcon({ size = 20, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <circle cx="12" cy="8.2" r="3.4" stroke="currentColor" strokeWidth="1.6" />
      <path d="M5.5 19.2C6.4 15.7 9 14 12 14C15 14 17.6 15.7 18.5 19.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M18.8 3.6L19.3 5L20.7 5.5L19.3 6L18.8 7.4L18.3 6L16.9 5.5L18.3 5L18.8 3.6Z" fill="#38BDF8" />
    </svg>
  );
}
