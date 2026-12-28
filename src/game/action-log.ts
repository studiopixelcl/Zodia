import type {
  ActionLogKind,
  CombatLogEntry,
  GameAction,
  MatchState,
  SignId,
  TeamId,
  TurnActionDetail,
  TurnActionLog,
} from "@/src/types/game";
import { CLIMATE_META, GIFT_META, SIGNS } from "./signs";

export const MAX_ACTION_LOG_ENTRIES = 40;
const MAX_DETAILS_PER_ACTION = 3;

function mergeAndCapDetails(raw: TurnActionDetail[]): TurnActionDetail[] {
  const merged: TurnActionDetail[] = [];

  for (const item of raw) {
    // Merge repeated shield gains from the same passive (e.g. Estrato Vivo +4 and +2 -> +6 esc.)
    const estrato = item.label.match(/^Estrato Vivo \+(\d+) esc\./);
    if (estrato) {
      const existingIdx = merged.findIndex((m) => m.label.startsWith("Estrato Vivo +"));
      if (existingIdx >= 0) {
        const prev = merged[existingIdx].label.match(/\+(\d+)/);
        const sum = (prev ? Number(prev[1]) : 0) + Number(estrato[1]);
        merged[existingIdx] = { label: `Estrato Vivo +${sum} esc.`, tone: "shield" };
        continue;
      }
      merged.push({ label: `Estrato Vivo +${estrato[1]} esc.`, tone: "shield" });
      continue;
    }

    // Merge consecutive damage hits on the same target (e.g. main hit + choque)
    const dmg = item.label.match(/^(.+?) -(\d+)(.*)$/);
    if (dmg) {
      const [, target, amt, rest] = dmg;
      const existingIdx = merged.findIndex(
        (m) => m.tone === "damage" && m.label.startsWith(`${target} -`)
      );
      if (existingIdx >= 0) {
        const prev = merged[existingIdx].label.match(/^(.+?) -(\d+)(.*)$/);
        if (prev) {
          const sum = Number(prev[2]) + Number(amt);
          const tags = [prev[3], rest]
            .join("")
            .split("·")
            .map((s) => s.trim())
            .filter(Boolean);
          const uniq = [...new Set(tags)];
          merged[existingIdx] = {
            label: `${target} -${sum}${uniq.length ? ` · ${uniq.join(" · ")}` : ""}`,
            tone: "damage",
          };
          continue;
        }
      }
    }

    merged.push(item);
  }

  // Prioritize highest-signal chips if more than MAX_DETAILS_PER_ACTION.
  if (merged.length <= MAX_DETAILS_PER_ACTION) return merged;
  const priority = (d: TurnActionDetail): number => {
    if (d.tone === "ko") return 6;
    if (d.label.includes("Resonancia")) return 5;
    if (d.tone === "damage") return 4;
    if (d.tone === "shield") return 3;
    if (d.tone === "heal") return 3;
    if (d.tone === "astral") return 2;
    return 1;
  };
  return [...merged]
    .map((d, idx) => ({ d, idx, p: priority(d) }))
    .sort((a, b) => (b.p !== a.p ? b.p - a.p : a.idx - b.idx))
    .slice(0, MAX_DETAILS_PER_ACTION)
    .sort((a, b) => a.idx - b.idx)
    .map((x) => x.d);
}

function compactDetailLabel(entry: CombatLogEntry): TurnActionDetail {
  const msg = entry.message;

  if (msg.includes("Resonancia Astral")) {
    return { label: "Resonancia +25%", tone: "astral" };
  }

  // Damage: "<Name> recibe <N> daño (<source>) [X absorb.] · cobertura · marea."
  const dmgMatch = msg.match(/^(.+?) recibe (\d+) daño(?:\s*\(([^)]+)\))?(?:\s*\[(\d+) absorb\.\])?(.*)$/);
  if (dmgMatch) {
    const [, target, amount, source, absorbed, extra] = dmgMatch;
    const parts: string[] = [`${target} -${amount}`];
    if (source && source.includes("impacto de borde")) {
      parts.push("choque");
    } else if (source && source.includes("detonación")) {
      parts.push("Eco");
    }
    if (absorbed) parts.push(`${absorbed} esc.`);
    if (extra?.includes("cobertura")) parts.push("cob.");
    if (extra?.includes("marea")) parts.push("marea");
    return { label: parts.join(" · "), tone: "damage" };
  }

  // Shield: "<Name> gana +<N> escudo (<reason>)."
  const shieldMatch = msg.match(/^(.+?) gana \+(\d+) escudo(?:\s*\(([^)]+)\))?/);
  if (shieldMatch) {
    const [, target, amount, reason] = shieldMatch;
    return {
      label: `${reason ? `${reason} ` : ""}+${amount} esc. (${target})`,
      tone: "shield",
    };
  }

  // Heal: "<Name> recupera +<N> HP (<reason>)."
  const healMatch = msg.match(/^(.+?) recupera \+(\d+) HP(?:\s*\(([^)]+)\))?/);
  if (healMatch) {
    const [, target, amount, reason] = healMatch;
    return {
      label: `${reason ? `${reason} ` : ""}+${amount} HP (${target})`,
      tone: "heal",
    };
  }

  // KO
  if (entry.tone === "ko") {
    const koMatch = msg.match(/^(.+?) cae/);
    return { label: koMatch ? `¡${koMatch[1]} cae!` : "¡KO!", tone: "ko" };
  }

  // Focus / Tide / Bastion / Decoy / Reflux / Step / Hostile tide
  if (msg.includes("Foco Solar")) return { label: "Foco Solar", tone: "astral" };
  if (msg.includes("Marea Velada en cruz")) return { label: "Marea en cruz (3t)", tone: "astral" };
  if (msg.includes("pierde 1 deriva")) return { label: "-1 deriva (Marea)", tone: "neutral" };
  if (msg.includes("Bastión de Laja")) return { label: "Cobertura -35% (3t)", tone: "shield" };
  if (msg.includes("Eco Parpadeante") && msg.includes("invoca")) {
    return { label: "Eco + Paso 0", tone: "astral" };
  }
  if (msg.includes("detona en cruz")) return { label: "Detonación Eco (6)", tone: "astral" };
  if (msg.includes("Reflujo Lunar")) {
    const rMatch = msg.match(/\((\d+) HP retardado\)/);
    return { label: `Reflujo ${rMatch ? `+${rMatch[1]}` : ""} · limpia Foco`, tone: "heal" };
  }
  if (msg.includes("Inercia activa")) return { label: "Inercia activa", tone: "astral" };
  if (msg.includes("Victoria")) return { label: msg.replace(/^¡|!$/g, ""), tone: "astral" };

  return { label: msg.replace(/\.$/, ""), tone: entry.tone };
}

function sumDamageFromEntries(entries: CombatLogEntry[]): { total: number; target?: string; hasCollision: boolean } {
  let total = 0;
  let target: string | undefined;
  let hasCollision = false;

  for (const e of entries) {
    const m = e.message.match(/^(.+?) recibe (\d+) daño(.*)$/);
    if (m) {
      total += Number(m[2]);
      if (!target) target = m[1];
      if (m[3].includes("impacto de borde")) hasCollision = true;
    }
  }
  return { total, target, hasCollision };
}

function sumShieldFromEntries(entries: CombatLogEntry[]): number {
  let total = 0;
  for (const e of entries) {
    const m = e.message.match(/gana \+(\d+) escudo/);
    if (m) total += Number(m[1]);
  }
  return total;
}

function sumHealFromEntries(entries: CombatLogEntry[]): number {
  let total = 0;
  for (const e of entries) {
    const m = e.message.match(/recupera \+(\d+) HP/);
    if (m) total += Number(m[1]);
  }
  return total;
}

function pickPrimaryTone(entries: CombatLogEntry[], fallback: CombatLogEntry["tone"]): CombatLogEntry["tone"] {
  if (entries.some((e) => e.tone === "ko")) return "ko";
  if (entries.some((e) => e.tone === "damage")) return "damage";
  if (entries.some((e) => e.tone === "heal")) return "heal";
  if (entries.some((e) => e.tone === "shield")) return "shield";
  if (entries.some((e) => e.tone === "astral")) return "astral";
  if (entries.some((e) => e.tone === "live")) return "live";
  return fallback;
}

export function buildTurnActionLog(
  prevState: MatchState,
  nextState: MatchState,
  action: GameAction,
  newEntriesChronological: CombatLogEntry[]
): TurnActionLog | null {
  if (newEntriesChronological.length === 0) return null;

  const lastSeq = newEntriesChronological[newEntriesChronological.length - 1].seq;
  const hasKo = newEntriesChronological.some((e) => e.tone === "ko");
  const hasResonance = newEntriesChronological.some((e) => e.message.includes("Resonancia Astral"));
  const dmg = sumDamageFromEntries(newEntriesChronological);
  const shield = sumShieldFromEntries(newEntriesChronological);
  const heal = sumHealFromEntries(newEntriesChronological);

  let kind: ActionLogKind = hasKo ? "ko" : "system";
  let actorName: string | undefined;
  let actorSign: SignId | undefined;
  let actorTeam: TeamId | undefined;
  let title = "Arena";
  let summary = newEntriesChronological[0].message.replace(/\.$/, "");
  let narratorSummary = summary;
  let details: TurnActionDetail[] = [];

  if (action.type === "ability") {
    const actor = prevState.units.find((u) => u.id === action.unitId);
    const ability = actor ? SIGNS[actor.sign].abilities[action.abilityIndex] : undefined;
    kind = hasKo ? "ko" : "ability";
    actorName = actor?.name;
    actorSign = actor?.sign;
    actorTeam = actor?.team;
    title = ability?.name ?? "Habilidad";

    const firstLaunch = newEntriesChronological.find(
      (e) =>
        e.tone === "astral" ||
        e.tone === "shield" ||
        e.tone === "heal" ||
        e.message.includes("golpea con") ||
        e.message.includes("lanza") ||
        e.message.includes("marca a") ||
        e.message.includes("invoca") ||
        e.message.includes("intercambia") ||
        e.message.includes("transpone") ||
        e.message.includes("despliega") ||
        e.message.includes("deja Reflujo") ||
        e.message.includes("alza un Bastión")
    );

    const targetSuffix = dmg.target ? ` → ${dmg.target}` : "";
    summary = actorName ? `${actorName} · ${title}${targetSuffix}` : `${title}${targetSuffix}`;

    // Skip duplicating the exact launch sentence inside details.
    const detailEntries = newEntriesChronological.filter((e) => {
      if (e === firstLaunch && (e.message.includes("lanza ") || e.message.includes("golpea con "))) {
        return false;
      }
      if (e.message.includes("marca a ")) return false;
      if (e.message.includes("intercambia posición") || e.message.includes("transpone a")) return false;
      return true;
    });
    details = detailEntries.map(compactDetailLabel);
    if (hasResonance && !details.some((d) => d.label.includes("Resonancia"))) {
      details.unshift({ label: "Resonancia +25%", tone: "astral" });
    }

    // Punchy live narrator sentence
    const parts: string[] = [];
    if (actorName) {
      parts.push(`¡${actorName} usa ${ability?.shortLabel ?? title}!`);
    } else {
      parts.push(`¡${title}!`);
    }
    if (dmg.total > 0 && dmg.target) {
      parts.push(`${dmg.target} recibe ${dmg.total}${dmg.hasCollision ? " (¡choque!)" : ""}.`);
    }
    if (shield > 0) parts.push(`+${shield} esc.`);
    if (heal > 0) parts.push(`+${heal} HP.`);
    if (hasResonance) parts.push("¡Resonancia!");
    if (hasKo) parts.push("¡Cae fuera de la arena!");
    if (parts.length === 1 && details.length > 0) {
      parts.push(details[0].label + ".");
    }
    narratorSummary = parts.join(" ");
  } else if (action.type === "attack") {
    const actor = prevState.units.find((u) => u.id === action.unitId);
    kind = hasKo ? "ko" : "ability";
    actorName = actor?.name;
    actorSign = actor?.sign;
    actorTeam = actor?.team;
    title = "Ataque Básico";
    summary = `${actorName ?? "Unidad"} · Ataque${dmg.target ? ` → ${dmg.target}` : ""}`;
    narratorSummary = dmg.total > 0 && dmg.target
      ? `¡${actorName ?? "Unidad"} golpea a ${dmg.target} por ${dmg.total}!${hasKo ? " ¡KO!" : ""}`
      : `${actorName ?? "Unidad"} ejecuta un ataque astral.`;
    details = newEntriesChronological
      .filter((e) => !e.message.includes("ataca con "))
      .map(compactDetailLabel);
    if (hasResonance && !details.some((d) => d.label.includes("Resonancia"))) {
      details.unshift({ label: "Resonancia +25%", tone: "astral" });
    }
  } else if (action.type === "move") {
    const actor = nextState.units.find((u) => u.id === action.unitId);
    kind = "move";
    actorName = actor?.name;
    actorSign = actor?.sign;
    actorTeam = actor?.team;
    title = "Movimiento";
    const coord = `(${action.to.x + 1},${action.to.y + 1})`;
    summary = `${actorName ?? "Unidad"} avanza a ${coord}`;
    const hasInertia = newEntriesChronological.some((e) => e.message.includes("Inercia activa"));
    const hitTide = newEntriesChronological.some((e) => e.message.includes("Marea hostil"));
    narratorSummary = hitTide
      ? `${actorName ?? "Unidad"} pisa Marea hostil y pierde deriva.`
      : hasInertia
      ? `${actorName ?? "Unidad"} toma impulso hacia ${coord}.`
      : `${actorName ?? "Unidad"} se posiciona en ${coord}.`;

    details = newEntriesChronological
      .filter((e) => e.message.includes("Inercia") || e.message.includes("Marea hostil"))
      .map(compactDetailLabel);
  } else if (action.type === "end_turn") {
    const nextUnit = nextState.units.find((u) => u.id === nextState.activeUnitId);
    kind = hasKo ? "ko" : "turn";
    actorName = nextUnit?.name;
    actorSign = nextUnit?.sign;
    actorTeam = nextUnit?.team;
    title = `Ronda ${nextState.roundNumber}`;

    if (nextState.phase === "finished") {
      summary = newEntriesChronological[newEntriesChronological.length - 1].message.replace(/\.$/, "");
      narratorSummary = summary;
      details = newEntriesChronological.slice(0, -1).map(compactDetailLabel);
    } else {
      summary = `Turno de ${nextUnit?.name ?? "siguiente signo"} · R${nextState.roundNumber}`;
      const bonusBits: string[] = [];
      if (heal > 0) bonusBits.push(`+${heal} HP`);
      if (dmg.total > 0) bonusBits.push(`-${dmg.total} por Eco`);
      narratorSummary =
        bonusBits.length > 0
          ? `Turno de ${nextUnit?.name ?? "siguiente"} (${bonusBits.join(" · ")}).`
          : `Turno de ${nextUnit?.name ?? "siguiente signo"}.`;
      details = newEntriesChronological
        .filter((e) => !e.message.startsWith("Turno de "))
        .map(compactDetailLabel);
    }
  } else if (action.type === "live_event") {
    const ev = action.event;
    kind = "live";
    actorSign = ev.sign;
    actorName = ev.sender;
    if (ev.type === "gift" && ev.gift) {
      const gMeta = GIFT_META[ev.gift];
      const cMeta = CLIMATE_META[gMeta.climate];
      title = gMeta.label;
      summary = `${ev.sender} envió ${gMeta.label} → ${cMeta.name}`;
      narratorSummary = `¡${ev.sender} activa ${cMeta.name} con ${gMeta.label}!`;
      details = [{ label: "Clima simétrico · 3r", tone: "live" }];
    } else if (ev.command === "vote_sign" && ev.sign) {
      const sDef = SIGNS[ev.sign];
      title = ev.raw;
      summary = `${ev.sender} apoya a ${sDef.name} (${ev.raw})`;
      narratorSummary = `${ev.sender} suma +1 voto para ${sDef.name}.`;
      details = [{ label: `Votos: ${nextState.signVotes[ev.sign]}`, tone: "live" }];
    } else if (ev.command === "climate_pulse" && ev.climate) {
      const cMeta = CLIMATE_META[ev.climate];
      title = cMeta.badge;
      summary = `${ev.sender} activó ${cMeta.name}`;
      narratorSummary = `¡${ev.sender} cambia el clima a ${cMeta.name}!`;
      details = [{ label: cMeta.effect, tone: "live" }];
    } else {
      title = "Live";
      summary = `${ev.sender}: ${ev.message}`;
      narratorSummary = `${ev.sender}: ${ev.message}`;
    }
  }

  return {
    id: `act-${nextState.turnNumber}-${lastSeq}`,
    seq: lastSeq,
    turn: nextState.turnNumber,
    round: nextState.roundNumber,
    kind,
    actorName,
    actorSign,
    actorTeam,
    title,
    summary,
    narratorSummary,
    details: mergeAndCapDetails(details),
    tone: pickPrimaryTone(newEntriesChronological, kind === "live" ? "live" : "neutral"),
  };
}
