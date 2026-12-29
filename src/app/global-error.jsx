'use client';

import React from 'react';

export default function GlobalError({ reset }) {
  return (
    <html lang="es">
      <body
        style={{
          margin: 0,
          minHeight: '100dvh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#060913',
          color: '#f8fafc',
          fontFamily: 'system-ui, -apple-system, sans-serif',
          padding: '20px',
        }}
      >
        <div
          style={{
            maxWidth: '400px',
            width: '100%',
            borderRadius: '24px',
            border: '1px solid rgba(255,255,255,0.12)',
            background: '#0c1122',
            padding: '28px',
            textAlign: 'center',
          }}
        >
          <h2 style={{ margin: '0 0 8px', fontSize: '20px' }}>Zodia se está realineando</h2>
          <p style={{ margin: '0 0 20px', fontSize: '13px', color: '#94a3b8', lineHeight: 1.5 }}>
            Ocurrió un error inesperado. Pulsa reintentar o recarga la aplicación.
          </p>
          <button
            type="button"
            onClick={() => reset?.()}
            style={{
              padding: '12px 22px',
              borderRadius: '12px',
              border: 'none',
              background: '#38bdf8',
              color: '#05070e',
              fontWeight: 700,
              cursor: 'pointer',
              fontSize: '13px',
            }}
          >
            Reintentar
          </button>
        </div>
      </body>
    </html>
  );
}
