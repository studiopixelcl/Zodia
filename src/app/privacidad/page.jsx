import React from 'react';
import Link from 'next/link';
import { ArrowLeft, ShieldCheck } from 'lucide-react';

export const metadata = {
  title: 'Política de Privacidad | Zodia',
  description: 'Cómo protegemos y utilizamos tu información en Zodia.',
};

export default function PrivacidadPage() {
  return (
    <div className="min-h-[100dvh] bg-[#060913] text-slate-200 px-5 py-10">
      <div className="max-w-2xl mx-auto space-y-6">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-300 hover:text-cyan-200"
        >
          <ArrowLeft size={14} /> Volver a Zodia
        </Link>

        <div className="glass-panel p-6 sm:p-8 rounded-3xl space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center text-cyan-300">
              <ShieldCheck size={20} />
            </div>
            <div>
              <h1 className="mystic-font text-2xl font-bold text-white">Política de Privacidad</h1>
              <p className="text-[11px] text-slate-400">Última actualización: diciembre de 2026 · Studio Pixel</p>
            </div>
          </div>

          <section className="space-y-2 text-xs sm:text-sm text-slate-300 leading-relaxed">
            <h2 className="text-sm font-bold text-white">1. Qué datos recopilamos</h2>
            <p>
              Para ofrecer compatibilidad astral, chats, muro social y progreso de juegos guardamos tu nombre/alias, correo, fecha de nacimiento (para signo solar, elemento y numerología), fotografías o videos que subas voluntariamente y tu progreso en <strong>Zelios / Pack RPG</strong>.
            </p>
          </section>

          <section className="space-y-2 text-xs sm:text-sm text-slate-300 leading-relaxed">
            <h2 className="text-sm font-bold text-white">2. Cómo usamos tu información</h2>
            <p>
              Usamos estos datos exclusivamente para operar la plataforma, calcular compatibilidades, entregar notificaciones que autorices y mantener la seguridad de la comunidad. No vendemos ni cedemos tus datos personales a terceros.
            </p>
          </section>

          <section className="space-y-2 text-xs sm:text-sm text-slate-300 leading-relaxed">
            <h2 className="text-sm font-bold text-white">3. Almacenamiento, fotos efímeras y terceros</h2>
            <p>
              Los archivos multimedia se almacenan en infraestructura segura de Cloudflare (R2 y D1). Las fotos efímeras del chat se marcan como autodestruidas tras su lectura (aunque ningún sistema puede impedir capturas o fotos tomadas desde otro dispositivo) y puedes eliminar tus publicaciones, historias o fotos desde tu perfil en cualquier momento. Asimismo, podemos preservar información estrictamente necesaria cuando exista un requerimiento legal válido o un reporte grave de seguridad.
            </p>
          </section>

          <section className="space-y-2 text-xs sm:text-sm text-slate-300 leading-relaxed">
            <h2 className="text-sm font-bold text-white">4. Control y eliminación de cuenta</h2>
            <p>
              Puedes activar el <strong>Modo Fantasma</strong> desde Perfil → Privacidad para ocultarte del radar temporalmente, o solicitar la eliminación total de tu cuenta escribiendo a <span className="text-cyan-300">zodia@studiopixel.cl</span>.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
