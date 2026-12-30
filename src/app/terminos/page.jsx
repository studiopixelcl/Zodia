import React from 'react';
import Link from 'next/link';
import { ArrowLeft, BookOpen, AlertTriangle } from 'lucide-react';
import {
  CREATOR_NAME,
  SITE_NAME,
  SITE_SLOGAN,
  SUPPORT_EMAIL,
  TERMS_VERSION,
} from '../../lib/site-config';

export const metadata = {
  title: `Términos y Condiciones | ${SITE_NAME}`,
  description: `Términos de uso, exenciones de responsabilidad y normas legales de ${SITE_NAME} — ${SITE_SLOGAN}.`,
};

const SECTIONS = [
  {
    title: '1. Aceptación, identidad y mayoría de edad (+18)',
    paragraphs: [
      `Al registrarte, acceder o utilizar ${SITE_NAME} (operada por ${CREATOR_NAME}), aceptas de manera vinculante estos Términos y Condiciones, la Política de Privacidad y las Normas de Comunidad. Si no estás de acuerdo con alguna cláusula, debes abstenerte de usar la plataforma.`,
      `El acceso a ${SITE_NAME} está estrictamente reservado a personas mayores de 18 años con plena capacidad legal. Declaras bajo tu exclusiva responsabilidad que tu fecha de nacimiento y datos son verídicos y que no has sido suspendido previamente.`,
    ],
  },
  {
    title: '2. Encuentros presenciales y falta de verificación de antecedentes',
    paragraphs: [
      `${SITE_NAME} es únicamente una plataforma tecnológica de intermediación social y entretenimiento. ${CREATOR_NAME} no realiza verificaciones de antecedentes penales, judiciales, médicos, laborales ni patrimoniales de los usuarios, ni garantiza la veracidad de la identidad, intenciones o conducta de ningún perfil.`,
      `Las insignias visuales (por ejemplo, «Verificado», «Fundador» o «Zodia+») acreditan únicamente estados internos de cuenta, suscripción o autenticidad básica de correo/perfil, y en ningún caso certifican que una persona sea segura ni constituyen un aval de ${CREATOR_NAME}.`,
      `Cualquier conversación fuera de la aplicación o encuentro presencial con otro usuario ocurre bajo tu exclusiva decisión y riesgo. ${CREATOR_NAME} no se responsabiliza por lesiones, agresiones, delitos, daños físicos, psicológicos o materiales, robos, acosos ni conflictos ocurridos antes, durante o después de un encuentro fuera de la plataforma. Te recomendamos reunirte siempre en lugares públicos, avisar a alguien de confianza y no compartir dinero ni datos sensibles.`,
    ],
  },
  {
    title: '3. Prohibición de venta de contenido, productos, servicios y estafas',
    paragraphs: [
      `Queda estrictamente prohibido utilizar ${SITE_NAME} (Muro, Historias, Conectar, Chats, Perfiles, Cita a Ciegas o Juegos) para vender, ofrecer, promocionar, intermediar o solicitar dinero a cambio de: contenido fotográfico, de video o audio (incluyendo contenido erótico, íntimo o para adultos); productos físicos o digitales; servicios de acompañamiento o citas pagadas; apuestas, pirámides, inversiones, criptomonedas, préstamos, RIFAs o publicidad no autorizada.`,
      `También se prohíbe dirigir a otros usuarios a plataformas externas de pago, enlaces de afiliados, phishing, solicitudes de transferencias bancarias o recolección de datos financieros. ${CREATOR_NAME} no interviene en, ni respalda, ni procesa transacciones entre usuarios, y no asume responsabilidad alguna por estafas, incumplimientos, pérdidas económicas, fraudes o disputas comerciales celebradas entre personas dentro o fuera de la app.`,
    ],
  },
  {
    title: '4. Contenido generado por usuarios (UGC) y conductas ilegales',
    paragraphs: [
      `Cada usuario es el único y exclusivo responsable civil y penal de todo texto, fotografía, video, nota de voz, encuesta, nombre de usuario o mensaje que publique o envíe. ${CREATOR_NAME} no revisa previamente cada publicación ni adopta como propias las opiniones o archivos de los usuarios.`,
      `Existe tolerancia cero ante material de abuso o explotación sexual infantil (CSAM), amenazas, violencia, apología del delito, suplantación de identidad, publicación de datos privados de terceros (doxing), contenido íntimo no consentido, acoso, discursos de odio o infracción de derechos de autor e imagen. Nos reservamos el derecho de preservar evidencia y cooperar con autoridades policiales o judiciales cuando la ley lo requiera o ante riesgos graves de seguridad.`,
      `Al publicar contenido público en ${SITE_NAME}, otorgas a ${CREATOR_NAME} una licencia no exclusiva, mundial, gratuita y revocable únicamente para alojar, almacenar, reproducir técnicamente y mostrar dicho contenido dentro de la plataforma y sus copias de seguridad mientras permanezca activo.`,
    ],
  },
  {
    title: '5. Mensajería, privacidad y fotos efímeras',
    paragraphs: [
      `Aunque ${SITE_NAME} implementa controles técnicos para bloquear la visualización de fotos efímeras (1 vista) tras su lectura y restringir el acceso entre usuarios bloqueados, ningún sistema digital puede impedir que un receptor realice una captura de pantalla, fotografía con otro dispositivo o grabación externa.`,
      `No envíes información bancaria, contraseñas, documentos de identidad, direcciones exactas ni imágenes sensibles o comprometedoras. Tú asumes el riesgo de la información que decides compartir voluntariamente con terceros.`,
    ],
  },
  {
    title: '6. Carácter recreativo de la Astrología, Numerología y Lecturas',
    paragraphs: [
      `Las lecturas diarias, cartas, sinastrías, porcentajes de compatibilidad, numerología, tarot, respuestas del asistente u oráculo y su reproducción por voz (TTS) tienen un fin exclusivamente recreativo, cultural y de autoconocimiento.`,
      `En ningún caso sustituyen diagnóstico, tratamiento ni asesoría médica, psicológica, psiquiátrica, legal, contable o financiera profesional. Las decisiones que tomes basadas en dichos contenidos son de tu entera responsabilidad.`,
    ],
  },
  {
    title: '7. Economía virtual y videojuegos (Zelios, Pack RPG y Casuales)',
    paragraphs: [
      `Los elementos virtuales de Zelios, Chronicles of the Zodia, Zodia Arena, Ludo Astral, Preguntados «Conectar» y La Escoba Zodia —incluyendo Polvo Estelar, experiencia, niveles, armas, armaduras, mascotas, tickets, logros, rankings o cosméticos— no tienen valor monetario real, no son canjeables por dinero, no son transferibles fuera de la cuenta y no otorgan derechos de propiedad.`,
      `${CREATOR_NAME} puede ajustar estadísticas, recompensas, reglas, temporadas, modos multijugador o disponibilidad de cualquier juego por razones de balance, mantenimiento, seguridad o cierre de servicio, sin obligación de compensación.`,
    ],
  },
  {
    title: '8. Disponibilidad «tal cual» y marcha blanca',
    paragraphs: [
      `${SITE_NAME} se proporciona «tal cual» y «según disponibilidad», especialmente durante su etapa de marcha blanca. No garantizamos que el servicio esté libre de errores, interrupciones, latencia, pérdida temporal de datos ni vulnerabilidades ajenas a nuestro control.`,
      `Si en el futuro se habilitan planes pagos, suscripciones o compras opcionales, sus condiciones específicas (precio, periodicidad, cancelación y política de reembolso conforme a la ley vigente) se informarán de forma expresa antes de confirmar cualquier cargo.`,
    ],
  },
  {
    title: '9. Moderación, reportes y suspensión de cuentas',
    paragraphs: [
      `Puedes reportar o bloquear a otros usuarios directamente desde el Muro, Conectar o el chat. ${CREATOR_NAME} se reserva la facultad discrecional de eliminar contenido, desactivar funciones, suspender temporalmente o cerrar permanentemente cualquier cuenta que infrinja estos Términos, las Normas de Comunidad o suponga un riesgo legal o de seguridad para terceros o la plataforma, sin derecho a indemnización.`,
    ],
  },
  {
    title: '10. Propiedad intelectual',
    paragraphs: [
      `Todos los derechos sobre la marca ${SITE_NAME}, su logotipo, eslogan, código fuente, interfaces, ilustraciones, música, efectos de sonido, textos originales y el universo narrativo de Zelios y Chronicles pertenecen exclusivamente a ${CREATOR_NAME} o sus licenciantes.`,
      `Queda prohibido copiar, distribuir, revender, extraer datos masivamente (scraping), automatizar interacciones con bots o realizar ingeniería inversa de la aplicación o sus APIs sin autorización escrita.`,
    ],
  },
  {
    title: '11. Limitación de responsabilidad',
    paragraphs: [
      `En la máxima medida permitida por la legislación aplicable (sin excluir ni limitar responsabilidades que la ley declare irrenunciables), ${CREATOR_NAME}, sus titulares, colaboradores, proveedores e infraestructura asociada no serán responsables por daños directos o indirectos, incidentales, punitivos, especiales, pérdida de ingresos, lucro cesante, daño moral, pérdida de información ni perjuicios derivados de: (a) encuentros presenciales o interacciones fuera de la app; (b) venta de contenido, productos, servicios o fraudes cometidos por otros usuarios; (c) contenido ilegal o erróneo publicado por terceros; (d) accesos no autorizados, fallos de red o virus externos; o (e) interrupciones o cambios del servicio.`,
    ],
  },
  {
    title: '12. Indemnidad',
    paragraphs: [
      `Aceptas defender, indemnizar y mantener indemne a ${CREATOR_NAME}, sus socios y colaboradores frente a cualquier reclamo, demanda, sanción administrativa, pérdida o gasto razonable (incluidos honorarios legales) que surja de: tu uso indebido de ${SITE_NAME}, el contenido que publiques, tus encuentros o acuerdos privados con terceros, la venta no autorizada de bienes/servicios o la violación de estos Términos o derechos de terceros.`,
    ],
  },
  {
    title: '13. Enlaces y servicios de terceros',
    paragraphs: [
      `${SITE_NAME} puede integrar servicios de terceros (como Cloudflare, proveedores de autenticación OAuth o correo electrónico) y permitir compartir enlaces externos (por ejemplo, hacia WhatsApp). ${CREATOR_NAME} no controla ni asume responsabilidad por el contenido, disponibilidad, seguridad o políticas de privacidad de sitios o servicios externos.`,
    ],
  },
  {
    title: '14. Modificaciones, divisibilidad, ley aplicable y contacto',
    paragraphs: [
      `Podemos actualizar estos Términos en cualquier momento; cada cambio quedará reflejado en el identificador de versión (${TERMS_VERSION}) y entrará en vigor al publicarse. El uso continuado de la plataforma tras una actualización implica su aceptación.`,
      `Si alguna cláusula fuera declarada nula o inaplicable por un tribunal competente, las restantes mantendrán plena validez y efecto.`,
      `Estos Términos se rigen por las leyes de la República de Chile y cualquier controversia se someterá a los tribunales ordinarios competentes de Chile, sin perjuicio de las normas imperativas de protección al consumidor que resulten aplicables.`,
      `Para consultas legales, reclamos, solicitudes de eliminación de datos o denuncias urgentes, escríbenos a ${SUPPORT_EMAIL} o utiliza Perfil → Soporte & Ayuda.`,
    ],
  },
];

export default function TerminosPage() {
  return (
    <div className="min-h-[100dvh] bg-[#060913] text-slate-200 px-4 py-8 sm:px-5 sm:py-10">
      <div className="max-w-3xl mx-auto space-y-6">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-300 hover:text-cyan-200"
        >
          <ArrowLeft size={14} /> Volver a {SITE_NAME}
        </Link>

        <div className="glass-panel p-6 sm:p-8 rounded-3xl space-y-6">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 shrink-0 rounded-xl bg-violet-500/15 border border-violet-400/35 flex items-center justify-center text-violet-300">
              <BookOpen size={20} />
            </div>
            <div>
              <h1 className="mystic-font text-2xl font-bold text-white">
                Términos y Condiciones de Uso
              </h1>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Versión {TERMS_VERSION} · {SITE_NAME} ({CREATOR_NAME}) · {SUPPORT_EMAIL}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-amber-400/35 bg-amber-500/10 p-4 text-xs text-amber-100 leading-relaxed space-y-1.5">
            <div className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-amber-300">
              <AlertTriangle size={14} /> Resumen importante de seguridad
            </div>
            <ul className="list-disc pl-4 space-y-1 text-amber-100/90">
              <li>Solo para mayores de <strong>18 años</strong>.</li>
              <li><strong>No nos responsabilizamos</strong> por encuentros presenciales, chats o acuerdos realizados fuera de la aplicación.</li>
              <li>Está <strong>estrictamente prohibida la venta de contenido, productos, servicios</strong>, apuestas, spam o solicitudes de dinero entre usuarios.</li>
              <li>Las lecturas astrológicas y juegos son <strong>recreativos</strong> y no constituyen asesoría profesional.</li>
            </ul>
          </div>

          <div className="space-y-5">
            {SECTIONS.map((sec) => (
              <section key={sec.title} className="space-y-2 text-xs sm:text-sm text-slate-300 leading-relaxed">
                <h2 className="text-sm sm:text-base font-bold text-white">{sec.title}</h2>
                {sec.paragraphs.map((p, idx) => (
                  <p key={idx}>{p}</p>
                ))}
              </section>
            ))}
          </div>

          <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-400">
            <span>
              Documentos relacionados:{' '}
              <Link href="/privacidad" className="text-cyan-300 underline">
                Política de Privacidad
              </Link>{' '}
              ·{' '}
              <Link href="/normas" className="text-cyan-300 underline">
                Normas de Comunidad
              </Link>
            </span>
            <span className="text-cyan-300">{SUPPORT_EMAIL}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
