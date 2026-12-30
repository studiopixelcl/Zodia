export type TriviaCategory = "astrologia" | "rompehielos" | "compatibilidad" | "valores";

export interface TriviaQuestion {
  id: string;
  category: TriviaCategory;
  prompt: string;
  options: [string, string, string, string];
  /** Para preguntas de conocimiento hay respuesta exacta; para preguntas sociales todas suman afinidad. */
  correctIndex?: number;
  kind: "quiz" | "social";
  insight: string;
}

export const TRIVIA_CATEGORY_META: Record<
  TriviaCategory,
  { label: string; badge: string; description: string }
> = {
  astrologia: {
    label: "Astrología",
    badge: "border-cyan-400/40 bg-cyan-500/15 text-cyan-200",
    description: "Signos, elementos y arcanos",
  },
  rompehielos: {
    label: "Rompehielos",
    badge: "border-amber-400/40 bg-amber-500/15 text-amber-200",
    description: "Preguntas ágiles para abrir conversación",
  },
  compatibilidad: {
    label: "Compatibilidad",
    badge: "border-rose-400/40 bg-rose-500/15 text-rose-200",
    description: "Vínculos, ritmos y primeras citas",
  },
  valores: {
    label: "Valores",
    badge: "border-emerald-400/40 bg-emerald-500/15 text-emerald-200",
    description: "Propósito y estilo de vida",
  },
};

export const TRIVIA_CONECTAR_DECK: TriviaQuestion[] = [
  {
    id: "ast_1",
    category: "astrologia",
    kind: "quiz",
    prompt: "¿Qué grupo de signos pertenece al elemento Agua?",
    options: ["Aries, Leo, Sagitario", "Cáncer, Escorpio, Piscis", "Tauro, Virgo, Capricornio", "Géminis, Libra, Acuario"],
    correctIndex: 1,
    insight: "Los signos de Agua priorizan la intuición, la memoria emocional y la profundidad en sus vínculos.",
  },
  {
    id: "ast_2",
    category: "astrologia",
    kind: "quiz",
    prompt: "En astrología tradicional, ¿qué representa el Ascendente?",
    options: ["Tu profesión ideal", "Cómo te perciben al conocerte", "Tu número de la suerte", "Tu elemento opuesto"],
    correctIndex: 1,
    insight: "El Ascendente describe la energía inicial que proyectas y cómo te abres paso ante nuevas personas.",
  },
  {
    id: "ast_3",
    category: "astrologia",
    kind: "quiz",
    prompt: "¿Cuál de estos signos es regido por el planeta Venus?",
    options: ["Libra", "Aries", "Acuario", "Escorpio"],
    correctIndex: 0,
    insight: "Venus rige tanto a Libra como a Tauro, vinculados al afecto, la estética y la armonía.",
  },
  {
    id: "ast_4",
    category: "astrologia",
    kind: "quiz",
    prompt: "¿Cuántas Casas componen una Carta Astral completa?",
    options: ["8 Casas", "10 Casas", "12 Casas", "14 Casas"],
    correctIndex: 2,
    insight: "Las 12 Casas representan áreas de vida como identidad, relaciones, hogar, creatividad y propósito.",
  },
  {
    id: "ast_5",
    category: "astrologia",
    kind: "quiz",
    prompt: "¿Qué elemento se caracteriza por la comunicación y la curiosidad mental?",
    options: ["Fuego", "Tierra", "Aire", "Agua"],
    correctIndex: 2,
    insight: "Géminis, Libra y Acuario buscan conversaciones vivas, ideas nuevas y libertad intelectual.",
  },
  {
    id: "ast_6",
    category: "astrologia",
    kind: "quiz",
    prompt: "¿Qué signo simboliza el eje opuesto y complementario de Aries?",
    options: ["Leo", "Libra", "Capricornio", "Piscis"],
    correctIndex: 1,
    insight: "Aries impulsa el «yo» y la iniciativa; Libra armoniza el «nosotros» y la reciprocidad.",
  },
  {
    id: "rom_1",
    category: "rompehielos",
    kind: "social",
    prompt: "Primer encuentro ideal en un sábado por la tarde:",
    options: ["Café tranquilo y buena charla", "Caminata o mirador al atardecer", "Concierto, museo o feria", "Cocinar algo rico en casa"],
    insight: "Tu elección muestra tu ritmo social ideal para compartir una conversación real.",
  },
  {
    id: "rom_2",
    category: "rompehielos",
    kind: "social",
    prompt: "¿Qué detalle rompe el hielo contigo al instante?",
    options: ["Un meme muy preciso", "Una pregunta inesperada", "Hablar de música o series", "Un cumplido sincero y breve"],
    insight: "Compartir esto con un match hace que los primeros mensajes fluyan mucho más fácil.",
  },
  {
    id: "rom_3",
    category: "rompehielos",
    kind: "social",
    prompt: "Si pudieras viajar mañana sin planificar nada, ¿qué eliges?",
    options: ["Montaña y cabaña", "Playa y atardeceres", "Ciudad grande con cafés", "Pueblo histórico desconocido"],
    insight: "El tipo de escapada dice mucho sobre cómo te recargas emocionalmente.",
  },
  {
    id: "rom_4",
    category: "rompehielos",
    kind: "social",
    prompt: "¿Cuál es tu súper poder conversacional?",
    options: ["Escuchar sin juzgar", "Hacer reír en 20 segundos", "Conectar temas profundos", "Recomendar música o películas"],
    insight: "Una buena dupla equilibra humor, escucha activa y curiosidad mutua.",
  },
  {
    id: "com_1",
    category: "compatibilidad",
    kind: "social",
    prompt: "¿Qué valoras más en una conexión nueva?",
    options: ["Química y sentido del humor", "Honestidad emocional", "Intereses compartidos", "Calma y estabilidad"],
    insight: "Alinear expectativas desde el principio evita malentendidos y construye confianza.",
  },
  {
    id: "com_2",
    category: "compatibilidad",
    kind: "social",
    prompt: "Cuando algo te preocupa en un vínculo, tú sueles:",
    options: ["Hablarlo de inmediato", "Pensarlo un día y conversar", "Escribir lo que sientes", "Buscar un gesto de cercanía"],
    insight: "Conocer el estilo de comunicación del otro es clave para resolver roces con respeto.",
  },
  {
    id: "com_3",
    category: "compatibilidad",
    kind: "social",
    prompt: "¿Cuál es tu lenguaje del afecto más fuerte?",
    options: ["Tiempo de calidad", "Palabras de afirmación", "Contacto físico / cercanía", "Actos de apoyo concreto"],
    insight: "Las parejas y amistades afines suelen reconocer y cuidar el lenguaje principal del otro.",
  },
  {
    id: "com_4",
    category: "compatibilidad",
    kind: "quiz",
    prompt: "En sinastría, la combinación Tierra + Agua suele aportar:",
    options: ["Pura impulsividad", "Sostén y fertilidad emocional", "Distancia constante", "Competencia directa"],
    correctIndex: 1,
    insight: "Tierra ofrece estructura concreta y Agua nutre el mundo afectivo e intuitivo.",
  },
  {
    id: "val_1",
    category: "valores",
    kind: "social",
    prompt: "¿Qué prefieres construir este año?",
    options: ["Un proyecto creativo propio", "Estabilidad y nuevos hábitos", "Vínculos más profundos", "Viajes y nuevas experiencias"],
    insight: "Saber hacia dónde camina la otra persona permite ver compatibilidad a mediano plazo.",
  },
  {
    id: "val_2",
    category: "valores",
    kind: "social",
    prompt: "Tu batería social se recarga mejor:",
    options: ["A solas con música o lectura", "Con 1 o 2 amigos de confianza", "En grupo conversando de todo", "Al aire libre sin mirar el móvil"],
    insight: "Respetar los tiempos de recarga evita desgastes en cualquier vínculo.",
  },
  {
    id: "val_3",
    category: "valores",
    kind: "social",
    prompt: "Un domingo perfecto termina con:",
    options: ["Película y algo dulce", "Deporte o paseo largo", "Dejando todo listo para la semana", "Una charla larga sin reloj"],
    insight: "Compartir domingos parecidos suele ser un predictor silencioso de buena convivencia.",
  },
  {
    id: "val_4",
    category: "valores",
    kind: "quiz",
    prompt: "En numerología, el Camino de Vida 1 suele asociarse con:",
    options: ["Liderazgo e iniciativa", "Aislamiento total", "Indecisión eterna", "Rutina rígida"],
    correctIndex: 0,
    insight: "El número 1 impulsa independencia, apertura de caminos y autenticidad.",
  },
];

export interface TriviaAnswerRecord {
  questionId: string;
  selectedIndex: number;
  isCorrect: boolean;
  prompt: string;
  chosenLabel: string;
}

export function pickTriviaRound(
  count = 5,
  category: TriviaCategory | "all" = "all",
  rng: () => number = Math.random
): TriviaQuestion[] {
  const pool =
    category === "all"
      ? [...TRIVIA_CONECTAR_DECK]
      : TRIVIA_CONECTAR_DECK.filter((q) => q.category === category);

  const list = pool.length > 0 ? pool : [...TRIVIA_CONECTAR_DECK];
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list.slice(0, Math.min(count, list.length));
}

export function scoreTriviaRound(answers: TriviaAnswerRecord[]): {
  totalScore: number;
  quizCorrect: number;
  quizTotal: number;
  socialAnswered: number;
} {
  let quizCorrect = 0;
  let quizTotal = 0;
  let socialAnswered = 0;

  for (const a of answers) {
    const q = TRIVIA_CONECTAR_DECK.find((item) => item.id === a.questionId);
    if (!q) continue;
    if (q.kind === "quiz") {
      quizTotal += 1;
      if (a.isCorrect) quizCorrect += 1;
    } else {
      socialAnswered += 1;
    }
  }

  const totalScore = quizCorrect * 25 + socialAnswered * 15;
  return { totalScore, quizCorrect, quizTotal, socialAnswered };
}

export function buildTriviaChatMessage(
  answers: TriviaAnswerRecord[],
  playerName?: string
): string {
  const stats = scoreTriviaRound(answers);
  const socialHighlight = answers.find((a) => {
    const q = TRIVIA_CONECTAR_DECK.find((item) => item.id === a.questionId);
    return q?.kind === "social";
  });
  const intro = playerName ? `${playerName.split(" ")[0]} jugó` : "Jugué";

  if (socialHighlight) {
    return `🎯 ¡Desafío Preguntados «Conectar»! ${intro} y saqué ${stats.totalScore} pts (${stats.quizCorrect}/${stats.quizTotal} en Astrología). En «${socialHighlight.prompt}» elegí: "${socialHighlight.chosenLabel}". ¿Y tú qué elegirías?`;
  }
  return `🎯 ¡Desafío Preguntados «Conectar»! ${intro} y logré ${stats.totalScore} pts (${stats.quizCorrect}/${stats.quizTotal} aciertos astrales). ¿Te atreves a superarlo?`;
}
