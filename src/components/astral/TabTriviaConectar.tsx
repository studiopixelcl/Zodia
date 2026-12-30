"use client";

import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  MessageCircle,
  RotateCcw,
  Send,
  Sparkles,
  Trophy,
} from "lucide-react";
import { apiFetch } from "@/src/lib/api";
import {
  TRIVIA_CATEGORY_META,
  buildTriviaChatMessage,
  pickTriviaRound,
  scoreTriviaRound,
  type TriviaAnswerRecord,
  type TriviaCategory,
  type TriviaQuestion,
} from "@/src/lib/trivia-conectar";

interface MatchOption {
  id: string;
  name: string;
  sign?: string;
  affinity?: string;
  image?: string;
}

interface TabTriviaConectarProps {
  profile?: Record<string, unknown> | null;
  onBack: () => void;
}

const CATEGORIES: Array<{ id: TriviaCategory | "all"; label: string }> = [
  { id: "all", label: "Mixto" },
  { id: "astrologia", label: "Astrología" },
  { id: "rompehielos", label: "Rompehielos" },
  { id: "compatibilidad", label: "Compatibilidad" },
  { id: "valores", label: "Valores" },
];

export function TabTriviaConectar({ profile, onBack }: TabTriviaConectarProps) {
  const [category, setCategory] = useState<TriviaCategory | "all">("all");
  const [phase, setPhase] = useState<"setup" | "playing" | "results">("setup");
  const [questions, setQuestions] = useState<TriviaQuestion[]>([]);
  const [index, setIndex] = useState(0);
  const [pickedIndex, setPickedIndex] = useState<number | null>(null);
  const [answers, setAnswers] = useState<TriviaAnswerRecord[]>([]);
  const [matches, setMatches] = useState<MatchOption[]>([]);
  const [loadingMatches, setLoadingMatches] = useState(false);
  const [sendingTo, setSendingTo] = useState<string | null>(null);
  const [sentToNames, setSentToNames] = useState<string[]>([]);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const playerName = String(profile?.nombre_actual || profile?.user_name || "");

  const startRound = (chosen: TriviaCategory | "all" = category) => {
    setCategory(chosen);
    setQuestions(pickTriviaRound(5, chosen));
    setIndex(0);
    setPickedIndex(null);
    setAnswers([]);
    setSentToNames([]);
    setStatusNote(null);
    setPhase("playing");
  };

  useEffect(() => {
    if (phase !== "results") return;
    let active = true;
    setLoadingMatches(true);
    apiFetch("/api/vinculos")
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => {
        if (!active) return;
        const list = Array.isArray(data)
          ? data
          : Array.isArray(data?.vinculos)
            ? data.vinculos
            : [];
        setMatches(
          list
            .filter((m: Record<string, unknown>) => m && m.id && m.id !== "zodia_oficial")
            .slice(0, 10)
            .map((m: Record<string, unknown>) => ({
              id: String(m.id),
              name: String(m.name || "Vínculo"),
              sign: m.sign ? String(m.sign) : undefined,
              affinity: m.affinity ? String(m.affinity) : undefined,
              image: m.image ? String(m.image) : undefined,
            }))
        );
      })
      .catch(() => {
        if (active) setMatches([]);
      })
      .finally(() => {
        if (active) setLoadingMatches(false);
      });
    return () => {
      active = false;
    };
  }, [phase]);

  const currentQuestion = questions[index];

  const handleSelectOption = (optIdx: number) => {
    if (!currentQuestion || pickedIndex !== null) return;
    setPickedIndex(optIdx);
    const isCorrect =
      currentQuestion.kind === "social" || optIdx === currentQuestion.correctIndex;
    setAnswers((prev) => [
      ...prev,
      {
        questionId: currentQuestion.id,
        selectedIndex: optIdx,
        isCorrect,
        prompt: currentQuestion.prompt,
        chosenLabel: currentQuestion.options[optIdx],
      },
    ]);
  };

  const handleNext = () => {
    if (index + 1 >= questions.length) {
      setPhase("results");
    } else {
      setIndex((i) => i + 1);
      setPickedIndex(null);
    }
  };

  const shareText = buildTriviaChatMessage(answers, playerName);
  const summary = scoreTriviaRound(answers);

  const handleCopyShare = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setStatusNote("Mensaje copiado al portapapeles para enviarlo donde quieras.");
    } catch {
      setStatusNote("No se pudo copiar automáticamente; selecciona el texto manualmente.");
    }
  };

  const handleSendToMatch = async (match: MatchOption) => {
    if (sendingTo || sentToNames.includes(match.name)) return;
    setSendingTo(match.id);
    setStatusNote(null);
    try {
      const res = await apiFetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          receiverId: match.id,
          content: shareText,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => null);
        setStatusNote(err?.error || "No se pudo enviar el desafío.");
        return;
      }
      setSentToNames((prev) => [...prev, match.name]);
      setStatusNote(`Desafío enviado al chat de ${match.name}.`);
    } catch {
      setStatusNote("Error de conexión al enviar el mensaje.");
    } finally {
      setSendingTo(null);
    }
  };

  return (
    <div className="space-y-4 px-3 pb-24 text-slate-100 animate-fadeIn">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-2xl border border-white/15 bg-white/5 px-3.5 text-xs font-bold text-white hover:bg-white/10"
        >
          <ArrowLeft className="h-4 w-4" /> Volver a Juegos
        </button>
        <span className="rounded-full border border-rose-400/40 bg-rose-500/15 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-rose-200">
          Trivia Social
        </span>
      </div>

      {phase === "setup" && (
        <div className="glass-panel space-y-5 rounded-3xl border border-rose-400/35 bg-gradient-to-br from-[#230b24] via-[#0b1224] to-[#081c2b] p-5">
          <div>
            <h2 className="mystic-font flex items-center gap-2 text-2xl font-bold text-white">
              <MessageCircle className="h-6 w-6 text-rose-300" /> PREGUNTADOS «CONECTAR»
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
              Rondas rápidas de 5 preguntas para descubrir afinidad real, repasar astrología y
              enviar tu resultado directo al chat de tus matches para romper el hielo.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {CATEGORIES.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategory(c.id)}
                className={`min-h-[42px] rounded-xl border px-2 text-xs font-bold transition ${
                  category === c.id
                    ? "border-rose-300 bg-rose-500/25 text-white"
                    : "border-white/10 bg-white/5 text-slate-300 hover:bg-white/10"
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => startRound(category)}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-rose-400 via-fuchsia-400 to-cyan-400 text-sm font-black uppercase tracking-wider text-black transition hover:brightness-110"
          >
            <Sparkles className="h-4 w-4" /> Iniciar Ronda (5 Preguntas)
          </button>
        </div>
      )}

      {phase === "playing" && currentQuestion && (
        <div className="glass-panel space-y-4 rounded-3xl border border-white/15 bg-[#081224]/95 p-5">
          <div className="flex items-center justify-between gap-2">
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                TRIVIA_CATEGORY_META[currentQuestion.category].badge
              }`}
            >
              {TRIVIA_CATEGORY_META[currentQuestion.category].label}
            </span>
            <span className="font-mono text-xs font-bold text-slate-300">
              {index + 1} / {questions.length}
            </span>
          </div>

          <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-gradient-to-r from-rose-400 to-cyan-400 transition-all"
              style={{ width: `${((index + (pickedIndex !== null ? 1 : 0)) / questions.length) * 100}%` }}
            />
          </div>

          <h3 className="text-base font-bold leading-snug text-white sm:text-lg">
            {currentQuestion.prompt}
          </h3>

          <div className="grid grid-cols-1 gap-2.5">
            {currentQuestion.options.map((opt, optIdx) => {
              const answered = pickedIndex !== null;
              const isSelected = pickedIndex === optIdx;
              const isRight =
                currentQuestion.kind === "quiz" && currentQuestion.correctIndex === optIdx;

              let style =
                "border-white/12 bg-white/5 text-slate-100 hover:border-cyan-400/50 hover:bg-cyan-500/10";
              if (answered) {
                if (currentQuestion.kind === "quiz") {
                  if (isRight) {
                    style = "border-emerald-400 bg-emerald-500/20 text-emerald-100";
                  } else if (isSelected) {
                    style = "border-rose-400 bg-rose-500/20 text-rose-100";
                  } else {
                    style = "border-white/10 bg-white/[0.02] text-slate-400 opacity-60";
                  }
                } else {
                  style = isSelected
                    ? "border-cyan-300 bg-cyan-500/20 text-white"
                    : "border-white/10 bg-white/[0.02] text-slate-400 opacity-60";
                }
              }

              return (
                <button
                  key={opt}
                  type="button"
                  disabled={answered}
                  onClick={() => handleSelectOption(optIdx)}
                  className={`min-h-[48px] rounded-2xl border px-4 py-2.5 text-left text-xs font-semibold transition sm:text-sm ${style}`}
                >
                  {opt}
                </button>
              );
            })}
          </div>

          {pickedIndex !== null && (
            <div className="space-y-3 rounded-2xl border border-cyan-400/30 bg-cyan-500/10 p-3.5 text-xs text-cyan-100">
              <p className="leading-relaxed">
                {currentQuestion.kind === "quiz"
                  ? pickedIndex === currentQuestion.correctIndex
                    ? "✅ ¡Exacto! "
                    : "💡 Casi: "
                  : "✨ Respuesta registrada: "}
                {currentQuestion.insight}
              </p>
              <button
                type="button"
                onClick={handleNext}
                className="min-h-[42px] w-full rounded-xl bg-cyan-400 text-xs font-black uppercase tracking-wider text-black"
              >
                {index + 1 >= questions.length ? "Ver Resultados" : "Siguiente Pregunta"}
              </button>
            </div>
          )}
        </div>
      )}

      {phase === "results" && (
        <div className="space-y-4">
          <div className="glass-panel space-y-3 rounded-3xl border border-emerald-400/35 bg-gradient-to-br from-[#07261f] via-[#0b1528] to-[#1d0f2b] p-5 text-center">
            <Trophy className="mx-auto h-9 w-9 text-amber-300" />
            <h3 className="mystic-font text-2xl font-bold text-white">
              {summary.totalScore} Puntos
            </h3>
            <p className="text-xs text-slate-300">
              {summary.quizTotal > 0
                ? `${summary.quizCorrect}/${summary.quizTotal} aciertos de Astrología · `
                : ""}
              {summary.socialAnswered} respuestas de afinidad para compartir
            </p>

            <div className="rounded-2xl border border-white/10 bg-black/35 p-3 text-left text-xs leading-relaxed text-slate-200">
              {shareText}
            </div>

            <div className="flex flex-wrap justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleCopyShare}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-4 text-xs font-bold text-cyan-100 hover:bg-cyan-500/25"
              >
                <Copy className="h-3.5 w-3.5" /> Copiar mensaje
              </button>
              <button
                type="button"
                onClick={() => startRound(category)}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-amber-400 px-4 text-xs font-black text-black"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Jugar otra ronda
              </button>
            </div>

            {statusNote && (
              <p className="text-xs font-semibold text-emerald-300">{statusNote}</p>
            )}
          </div>

          <div className="glass-panel space-y-3 rounded-3xl border border-white/10 bg-[#081224]/95 p-4">
            <h4 className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-rose-200">
              <Send className="h-3.5 w-3.5" /> Enviar directo al chat de un vínculo
            </h4>
            {loadingMatches ? (
              <p className="text-xs text-slate-400">Cargando tus vínculos…</p>
            ) : matches.length === 0 ? (
              <p className="text-xs text-slate-400">
                Aún no tienes vínculos activos. Copia el mensaje o conecta primero en la pestaña Conectar.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {matches.map((m) => {
                  const sent = sentToNames.includes(m.name);
                  return (
                    <div
                      key={m.id}
                      className="flex items-center justify-between gap-2 rounded-2xl border border-white/10 bg-black/30 p-2.5"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold text-white">{m.name}</div>
                        <div className="text-[10px] text-slate-400">
                          {m.sign || "Cosmos"} {m.affinity ? `· ${m.affinity}` : ""}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={sent || sendingTo === m.id}
                        onClick={() => handleSendToMatch(m)}
                        className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl bg-rose-500/20 px-3 text-[11px] font-bold text-rose-100 hover:bg-rose-500/30 disabled:bg-emerald-500/20 disabled:text-emerald-200"
                      >
                        {sent ? (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5" /> Enviado
                          </>
                        ) : sendingTo === m.id ? (
                          "Enviando…"
                        ) : (
                          "Desafiar"
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
