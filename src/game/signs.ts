import type { BoardClimate, GiftKind, SignDefinition, SignId } from "@/src/types/game";

export const SIGN_ORDER: readonly SignId[] = ["leo", "capricornio", "geminis", "piscis"] as const;

export const INITIATIVE_PRIORITY: Record<SignId, number> = {
  geminis: 4,
  leo: 3,
  piscis: 2,
  capricornio: 1,
};

export const SIGNS: Record<SignId, SignDefinition> = {
  leo: {
    id: "leo",
    name: "Leo",
    glyph: "♌",
    element: "fuego",
    role: "Vanguardia · Empuje y Foco",
    accent: "#f97316",
    accentSoft: "rgba(249, 115, 22, 0.22)",
    glow: "#fbbf24",
    maxHp: 78,
    maxPulso: 4,
    basePulsoRegen: 2,
    maxDeriva: 3,
    passive: {
      id: "corona-de-ceniza",
      name: "Corona de Ceniza",
      description:
        "Al golpear un blanco con Foco Solar o a distancia ≤ 2 en línea recta, suma +2 daño y +1 tensión.",
    },
    abilities: [
      {
        id: "embestida-cenit",
        name: "Embestida Cenit",
        shortLabel: "Cenit",
        description:
          "14 daño (18 con inercia). Empuja 1 casilla (+1 con inercia); chocar añade +6 daño y marca Foco Solar.",
        pulsoCost: 2,
        minRange: 1,
        maxRange: 2,
        cooldown: 0,
        targetKind: "enemy",
        pattern: "line_or_diag",
        aoeShape: "single",
      },
      {
        id: "senal-de-perigeo",
        name: "Señal de Perigeo",
        shortLabel: "Perigeo",
        description:
          "Aplica Foco Solar (+4 daño recibido, +1 pulso al primer golpe) y siembra +2 tensión en cruz.",
        pulsoCost: 1,
        minRange: 1,
        maxRange: 4,
        cooldown: 1,
        targetKind: "enemy",
        pattern: "manhattan",
        aoeShape: "cross",
        aoeRadius: 1,
      },
    ],
  },
  capricornio: {
    id: "capricornio",
    name: "Capricornio",
    glyph: "♑",
    element: "tierra",
    role: "Muralla · Escudo Persistente",
    accent: "#10b981",
    accentSoft: "rgba(16, 185, 129, 0.22)",
    glow: "#34d399",
    maxHp: 92,
    maxPulso: 4,
    basePulsoRegen: 2,
    maxDeriva: 2,
    passive: {
      id: "estrato-vivo",
      name: "Estrato Vivo",
      description:
        "Convierte el 35% del daño directo recibido en escudo persistente (máx. 30, no decae entre turnos).",
    },
    abilities: [
      {
        id: "bastion-de-laja",
        name: "Bastión de Laja",
        shortLabel: "Bastión",
        description:
          "Eleva Cobertura Mineral (-35% daño recibido, frena empujes) por 3 turnos. Sobre unidad aliada otorga +10 escudo.",
        pulsoCost: 2,
        minRange: 0,
        maxRange: 3,
        cooldown: 1,
        targetKind: "any_tile",
        pattern: "manhattan",
        aoeShape: "single",
      },
      {
        id: "tributo-de-basalto",
        name: "Tributo de Basalto",
        shortLabel: "Basalto",
        description:
          "11 daño + 40% del escudo actual (consume hasta 5). Drena tensión de la casilla para ganar +6 escudo.",
        pulsoCost: 2,
        minRange: 1,
        maxRange: 2,
        cooldown: 0,
        targetKind: "enemy",
        pattern: "manhattan",
        aoeShape: "single",
      },
    ],
  },
  geminis: {
    id: "geminis",
    name: "Géminis",
    glyph: "♊",
    element: "aire",
    role: "Control · Eco y Transposición",
    accent: "#a78bfa",
    accentSoft: "rgba(167, 139, 250, 0.22)",
    glow: "#38bdf8",
    maxHp: 68,
    maxPulso: 4,
    basePulsoRegen: 2,
    maxDeriva: 4,
    passive: {
      id: "refraccion-gemela",
      name: "Refracción Gemela",
      description:
        "Crear un Eco o intercambiar posición habilita un paso gratis (0 deriva) y carga +1 tensión al partir.",
    },
    abilities: [
      {
        id: "eco-parpadeante",
        name: "Eco Parpadeante",
        shortLabel: "Eco",
        description:
          "Invoca un Señuelo Astral (10 HP, 2 turnos). Al destruirse detona por 6 daño en cruz y +1 tensión.",
        pulsoCost: 1,
        minRange: 1,
        maxRange: 3,
        cooldown: 2,
        targetKind: "empty_tile",
        pattern: "manhattan",
        aoeShape: "single",
      },
      {
        id: "transposicion-polar",
        name: "Transposición Polar",
        shortLabel: "Transponer",
        description:
          "Intercambia posición con otra unidad o Eco. 9 daño a rivales o +6 escudo a aliados; carga ambas casillas.",
        pulsoCost: 2,
        minRange: 1,
        maxRange: 4,
        cooldown: 1,
        targetKind: "any_unit",
        pattern: "manhattan",
        aoeShape: "single",
      },
    ],
  },
  piscis: {
    id: "piscis",
    name: "Piscis",
    glyph: "♓",
    element: "agua",
    role: "Soporte · Marea y Reflujo",
    accent: "#2dd4bf",
    accentSoft: "rgba(45, 212, 191, 0.22)",
    glow: "#60a5fa",
    maxHp: 74,
    maxPulso: 4,
    basePulsoRegen: 2,
    maxDeriva: 3,
    passive: {
      id: "corriente-de-fondo",
      name: "Corriente de Fondo",
      description:
        "Terminar el turno sobre Marea restaura +3 HP, +1 pulso y refuerza la tensión de la casilla.",
    },
    abilities: [
      {
        id: "marea-velada",
        name: "Marea Velada",
        shortLabel: "Marea",
        description:
          "Despliega Marea en cruz (3 turnos): aliados mitigan -30% daño; rivales reciben 6 daño y pierden 1 deriva.",
        pulsoCost: 2,
        minRange: 1,
        maxRange: 4,
        cooldown: 1,
        targetKind: "any_tile",
        pattern: "manhattan",
        aoeShape: "cross",
        aoeRadius: 1,
      },
      {
        id: "reflujo-lunar",
        name: "Reflujo Lunar",
        shortLabel: "Reflujo",
        description:
          "Otorga curación retardada (14 HP; 18 sobre Marea) al próximo turno o golpe en marea. Limpia Foco Solar.",
        pulsoCost: 2,
        minRange: 0,
        maxRange: 4,
        cooldown: 1,
        targetKind: "ally",
        pattern: "manhattan",
        aoeShape: "single",
      },
    ],
  },
};

export const CLIMATE_META: Record<
  BoardClimate,
  { name: string; effect: string; accent: string; badge: string }
> = {
  despejado: {
    name: "Cielo Obsidiana",
    effect: "Trama Astral en equilibrio estándar.",
    accent: "#22d3ee",
    badge: "EQUILIBRIO",
  },
  solar: {
    name: "Viento Solar",
    effect: "+2 daño simétrico y destellos ámbar para todos.",
    accent: "#fbbf24",
    badge: "CLIMA SOLAR",
  },
  bruma: {
    name: "Bruma Pelágica",
    effect: "+2 HP simétrico al iniciar cada turno.",
    accent: "#2dd4bf",
    badge: "BRUMA",
  },
  aurora: {
    name: "Aurora Boreal",
    effect: "+1 tensión simétrica y resonancia extra en el centro.",
    accent: "#38bdf8",
    badge: "AURORA",
  },
};

export const GIFT_META: Record<
  GiftKind,
  { label: string; climate: BoardClimate; color: string; description: string; symbol: string }
> = {
  rosa: {
    label: "Rosa",
    climate: "solar",
    color: "#fbbf24",
    description: "Activa Viento Solar simétrico y chispas ámbar.",
    symbol: "✦",
  },
  corazon: {
    label: "Corazón",
    climate: "bruma",
    color: "#2dd4bf",
    description: "Activa Bruma Pelágica con calma compartida.",
    symbol: "◈",
  },
  galaxia: {
    label: "Galaxia",
    climate: "aurora",
    color: "#38bdf8",
    description: "Activa Aurora Boreal y siembra tensión simétrica.",
    symbol: "✧",
  },
};
