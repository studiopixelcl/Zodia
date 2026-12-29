import React from 'react';
import Link from 'next/link';
import { ArrowLeft, BookOpen } from 'lucide-react';

export const metadata = {
  title: 'Términos y Condiciones | Zodia',
  description: 'Normas de uso y convivencia consciente en la comunidad Zodia.',
};

export default function TerminosPage() {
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
            <div className="w-10 h-10 rounded-xl bg-violet-500/15 border border-violet-400/35 flex items-center justify-center text-violet-300">
              <BookOpen size={20} />
            </div>
            <div>
              <h1 className="mystic-font text-2xl font-bold text-white">Términos de Uso</h1>
              <p className="text-[11px] text-slate-400">Última actualización: diciembre de 2026 · Studio Pixel</p>
            </div>
          </div>

          <section className="space-y-2 text-xs sm:text-sm text-slate-300 leading-relaxed">
            <h2 className="text-sm font-bold text-white">1. Edad mínima y acceso</h2>
            <p>
              Zodia está destinada a personas mayores de <strong>18 años</strong> para funciones de citas y conexiones sociales. Al crear una cuenta confirmas que los datos entregados son reales y que cumples con este requisito.
            </p>
          </section>

          <section className="space-y-2 text-xs sm:text-sm text-slate-300 leading-relaxed">
            <h2 className="text-sm font-bold text-white">2. Convivencia y moderación</h2>
            <p>
              No se permite acoso, suplantación de identidad, spam, discursos de odio ni contenido explícito no solicitado. Contamos con herramientas de <strong>reporte y bloqueo</strong>; las infracciones pueden derivar en la eliminación del contenido o la suspensión permanente de la cuenta.
            </p>
          </section>

          <section className="space-y-2 text-xs sm:text-sm text-slate-300 leading-relaxed">
            <h2 className="text-sm font-bold text-white">3. Carácter orientativo</h2>
            <p>
              Las lecturas astrológicas, sinastrías, numerología y tarot de Zodia tienen un fin recreativo y de autoconocimiento. No sustituyen asesoría médica, psicológica, legal ni financiera profesional.
            </p>
          </section>

          <section className="space-y-2 text-xs sm:text-sm text-slate-300 leading-relaxed">
            <h2 className="text-sm font-bold text-white">4. Contacto y marcha blanca</h2>
            <p>
              Durante la marcha blanca, Zodia evoluciona continuamente. Si detectas un problema o deseas enviarnos sugerencias, escríbenos a <span className="text-cyan-300">zodia@studiopixel.cl</span>.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
