export interface ZeliosTutorialStep {
  id: string;
  title: string;
  tag: string;
  description: string;
}

export interface ZeliosLoreDialogue {
  speaker: string;
  role: string;
  text: string;
}

export const CHAPTER_1_LORE_DIALOGUES: ZeliosLoreDialogue[] = [
  {
    speaker: "Dax",
    role: "Arquitecto Astral",
    text: "Cada ser en este mundo nace con una energía interna llamada Zodia. Los cristales corruptos están drenando el Bosque Arcaico.",
  },
  {
    speaker: "Mave",
    role: "Zelio Elegido",
    text: "Si sincronizamos nuestro Zodia con las runas puras del tablero, podremos abrir paso hasta el Gran Portal.",
  },
];

export const ZELIOS_TUTORIAL_STEPS: ZeliosTutorialStep[] = [
  {
    id: "pm",
    title: "1. Puntos de Movimiento (PM)",
    tag: "Desplazamiento",
    description:
      "Cada turno tienes PM para moverte por el tablero. Si quedas junto a un enemigo cuerpo a cuerpo, el Placaje exige +1 PM extra para zafarte.",
  },
  {
    id: "zodia",
    title: "2. Energía Zodia y Regeneración",
    tag: "Recurso",
    description:
      "En lugar de maná genérico, tus hechizos consumen Zodia. Se recarga automáticamente al iniciar cada turno (+1 adicional sobre runas puras).",
  },
  {
    id: "dmg",
    title: "3. Daño Físico vs. Elemental",
    tag: "Estrategia",
    description:
      "No existe magia genérica: el Daño Físico golpea la Defensa Física y el Daño Elemental golpea la Defensa Elemental (Fuego > Tierra > Aire > Agua).",
  },
  {
    id: "slots",
    title: "4. Ranuras Progresivas (2 → 4)",
    tag: "Progresión",
    description:
      "Empiezas con 2 hechizos equipados. Al subir a Nivel 3 desbloqueas la 3ª ranura y en Nivel 5 la 4ª. Usa los obstáculos para cubrirte de la Línea de Visión.",
  },
];
