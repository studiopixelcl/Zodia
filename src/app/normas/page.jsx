import React from 'react';
import Link from 'next/link';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { SITE_NAME, SITE_SLOGAN, SUPPORT_EMAIL } from '../../lib/site-config';

export const metadata = {
  title: `Normas de Comunidad | ${SITE_NAME}`,
  description: `Principios de respeto y convivencia en ${SITE_NAME} — ${SITE_SLOGAN}.`,
};

export default function NormasPage() {
  return (
    <div className="min-h-[100dvh] bg-[#060913] text-slate-200 px-5 py-10">
      <div className="max-w-2xl mx-auto space-y-6">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-300 hover:text-cyan-200"
        >
          <ArrowLeft size={14} /> Volver a {SITE_NAME}
        </Link>

        <div className="glass-panel p-6 sm:p-8 rounded-3xl space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-400/35 flex items-center justify-center text-emerald-300">
              <ShieldCheck size={20} />
            </div>
            <div>
              <h1 className="mystic-font text-2xl font-bold text-white">Normas de Comunidad</h1>
              <p className="text-[11px] text-slate-400">{SITE_NAME} — {SITE_SLOGAN}</p>
            </div>
          </div>

          <section className="space-y-2 text-xs sm:text-sm text-slate-300 leading-relaxed">
            <h2 className="text-sm font-bold text-white">1. Respeto genuino</h2>
            <p>
              Trata a cada persona con empatía. No se toleran insultos, acoso, hostigamiento, discriminación ni presión para compartir datos personales o fotos privadas.
            </p>
          </section>

          <section className="space-y-2 text-xs sm:text-sm text-slate-300 leading-relaxed">
            <h2 className="text-sm font-bold text-white">2. Autenticidad y cero ventas o estafas</h2>
            <p>
              Usa fotos y datos reales. Están estrictamente prohibidos los perfiles falsos, bots, estafas, venta de contenido para adultos, venta de productos o servicios, apuestas, promoción de criptomonedas, solicitudes de dinero, enlaces de phishing y cualquier tipo de spam comercial en el Muro, Conectar, Historias o chats.
            </p>
          </section>

          <section className="space-y-2 text-xs sm:text-sm text-slate-300 leading-relaxed">
            <h2 className="text-sm font-bold text-white">3. Contenido seguro, encuentros y consentimiento</h2>
            <p>
              No publiques ni envíes contenido sexual explícito no solicitado, violencia ni material ilegal (tolerancia cero ante explotación infantil o contenido íntimo sin consentimiento). Si decides conocer a alguien fuera de la app, hazlo bajo tu propia precaución en un lugar público y avisa a alguien de confianza. Las fotos efímeras ayudan a cuidar tu privacidad, pero no impiden capturas externas desde otro dispositivo.
            </p>
          </section>

          <section className="space-y-2 text-xs sm:text-sm text-slate-300 leading-relaxed">
            <h2 className="text-sm font-bold text-white">4. Reportes y consecuencias</h2>
            <p>
              Si ves una conducta inapropiada, usa el botón <strong>Reportar</strong> o <strong>Bloquear</strong> dentro del Muro, Conectar o el chat. Nuestro equipo revisa los casos y puede suspender cuentas infractoras. Para dudas escribe a{' '}
              <span className="text-cyan-300">{SUPPORT_EMAIL}</span>.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
