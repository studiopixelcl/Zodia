"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Backpack,
  Bot,
  ChevronRight,
  Clock,
  Coins,
  Flame,
  FlaskConical,
  Footprints,
  Hammer,
  Heart,
  Music,
  Network,
  PawPrint,
  Radio,
  RotateCcw,
  ScanSearch,
  Shield,
  SkipForward,
  Sparkles,
  Sword,
  Swords,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react";
import { playArenaSfx } from "@/src/game/arena-sfx";
import {
  loadAudioPrefs,
  playZeliosSfx,
  saveSfxMuted,
  zeliosMusic,
  type ZeliosMusicSnapshot,
} from "@/src/zelios/audio";
import { apiFetch } from "@/src/lib/api";
import {
  ELEMENTAL_AFFINITIES,
  ZODIAC_HERO_CLASSES,
  getDailyResetInfo,
  getEquippedSkills,
  getHeroActivePet,
  getOrCreateHeroProfile,
  getTodayDateString,
  getZodiacIcon,
  initializeOrSyncDailyQuests,
  isValidImageUrl,
  recordDailyQuestProgress,
  saveHeroProfile,
} from "@/src/components/astral/rpg/rpg-data";
import { calculateHeroTotalStats } from "@/src/components/astral/rpg/rpg-engine";
import { SkillTreeModal } from "@/src/components/astral/rpg/SkillTreeModal";
import { CosmicForgeModal } from "@/src/components/astral/rpg/CosmicForgeModal";
import { DailyRewardsModal } from "@/src/components/astral/rpg/DailyRewardsModal";
import PetSanctuaryModal from "@/src/components/astral/rpg/PetSanctuaryModal";
import { ZELIOS_CHAPTERS } from "@/src/zelios/chapters";
import { ZELIOS_STAR_MAP, formatDamageCategory, getUnlockedSpellSlots } from "@/src/zelios/star-map";
import { ZELIOS_TUTORIAL_STEPS, CHAPTER_1_LORE_DIALOGUES } from "@/src/zelios/tutorials";
import { chooseZeliosAiAction } from "@/src/zelios/ai";
import {
  applyZeliosAction,
  calculateChapterRewards,
  canUsePet,
  canUseSkill,
  createZeliosBattle,
  getActiveUnit,
  getAvailableMoves,
  getBasicAttackTargets,
  getBlockedLoSTiles,
  getMoveTacklePenalty,
  getPetTargets,
  getRangeFootprintTiles,
  getSkillTargets,
  previewZeliosAction,
  type ChapterRewardResult,
} from "@/src/zelios/engine";
import type {
  BoardPos,
  ZeliosChapter,
  ZeliosElement,
  ZeliosInteractionMode,
  ZeliosMatchState,
} from "@/src/zelios/types";
import { ZeliosCanvas } from "./ZeliosCanvas";
import { ZeliosWorkshopModal } from "./ZeliosWorkshopModal";
import { ZeliosUnitInspector } from "./ZeliosUnitInspector";
import { ZeliosSandboxModal, type SandboxLaunchConfig } from "./ZeliosSandboxModal";
import { ZeliosVictoryModal } from "./ZeliosVictoryModal";
import { ZeliosCompanionModal } from "./ZeliosCompanionModal";
import { ZeliosProgressionModal } from "./ZeliosProgressionModal";
import { ZeliosMultiplayerModal } from "./ZeliosMultiplayerModal";
import { getAvailableTreePoints } from "@/src/zelios/tree-of-life";
import { ElementIcon } from "@/src/components/ui/ElementIcon";

const ELEMENT_ICON: Record<ZeliosElement, string> = {
  Fuego: "🔥",
  Tierra: "🌿",
  Aire: "💨",
  Agua: "💧",
};

const ELEMENT_BORDER: Record<ZeliosElement, string> = {
  Fuego: "border-orange-400/50",
  Tierra: "border-emerald-400/50",
  Aire: "border-cyan-400/50",
  Agua: "border-blue-400/50",
};

interface ZeliosGameProps {
  profile?: Record<string, unknown> | null;
  onHeroUpdated?: () => void;
}

const DIFF_COLORS: Record<ZeliosChapter["difficulty"], string> = {
  Normal: "border-cyan-400/40 bg-cyan-500/15 text-cyan-200",
  Desafío: "border-emerald-400/40 bg-emerald-500/15 text-emerald-200",
  Jefe: "border-rose-400/40 bg-rose-500/15 text-rose-200",
  Élite: "border-amber-400/40 bg-amber-500/15 text-amber-200",
};

export function ZeliosGame({ profile, onHeroUpdated }: ZeliosGameProps) {
  const [hero, setHero] = useState<Record<string, unknown>>(() =>
    getOrCreateHeroProfile(profile as never)
  );
  const [selectedChapter, setSelectedChapter] = useState<ZeliosChapter | null>(null);
  const [match, setMatch] = useState<ZeliosMatchState | null>(null);
  const [mode, setMode] = useState<ZeliosInteractionMode>("move");
  const [hoveredTile, setHoveredTile] = useState<BoardPos | null>(null);
  const [autoPlay, setAutoPlay] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [musicEnabled, setMusicEnabled] = useState(true);
  const [musicState, setMusicState] = useState<ZeliosMusicSnapshot>(() => zeliosMusic.getSnapshot());
  const [turnTimerEnabled, setTurnTimerEnabled] = useState(false);
  const [turnTimerSec, setTurnTimerSec] = useState(30);
  const [timeLeft, setTimeLeft] = useState(30);
  const [showItemBar, setShowItemBar] = useState(false);
  const [showTutorial, setShowTutorial] = useState(false);
  const [tutorialStep, setTutorialStep] = useState(0);
  const [rewardResult, setRewardResult] = useState<ChapterRewardResult | null>(null);
  const [victoryMeta, setVictoryMeta] = useState<{
    firstWinBonus: boolean;
    questsAdvanced: string[];
  }>({ firstWinBonus: false, questsAdvanced: [] });
  const [showOutcomeModal, setShowOutcomeModal] = useState(false);
  const [openModal, setOpenModal] = useState<
    "workshop-equip" | "workshop-upgrade" | "workshop-craft" | "skills" | "forge" | "pets" | "sandbox" | "companions" | "daily" | "progression" | "multiplayer" | null
  >(null);
  const [hubView, setHubView] = useState<"menu" | "campana">("menu");
  const [inspectedUnitId, setInspectedUnitId] = useState<string | null>(null);
  const [setupUnitId, setSetupUnitId] = useState<string>("zelios-player");

  const soundRef = useRef(soundEnabled);
  const lowHpWarnedRef = useRef(false);
  useEffect(() => {
    soundRef.current = soundEnabled;
  }, [soundEnabled]);

  // Cargar preferencias de audio persistidas, suscribir estado real y desbloquear autoplay (iOS + PC)
  useEffect(() => {
    const prefs = loadAudioPrefs();
    setSoundEnabled(prefs.sfxEnabled);
    setMusicEnabled(prefs.musicEnabled);
    zeliosMusic.syncPrefs({ musicEnabled: prefs.musicEnabled, musicVolume: prefs.musicVolume });

    const unsubscribe = zeliosMusic.subscribe(setMusicState);

    const unlock = () => {
      if (!zeliosMusic.getSnapshot().playing) {
        zeliosMusic.unlock();
      }
    };
    window.addEventListener("click", unlock, { passive: true });
    window.addEventListener("touchend", unlock, { passive: true });
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock, { passive: true });
    return () => {
      unsubscribe();
      window.removeEventListener("click", unlock);
      window.removeEventListener("touchend", unlock);
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
      zeliosMusic.stop();
    };
  }, []);

  // Música adaptativa automática con crossfade (Menú / Taller / Batalla / Jefe / Victoria)
  useEffect(() => {
    if (!match) {
      if (
        openModal === "workshop-equip" ||
        openModal === "workshop-upgrade" ||
        openModal === "workshop-craft" ||
        openModal === "forge" ||
        openModal === "companions"
      ) {
        zeliosMusic.play("workshop");
      } else {
        zeliosMusic.play("menu");
      }
      return;
    }
    if (match.phase === "victory") {
      zeliosMusic.play("victory");
      return;
    }
    const hasBoss = match.units.some((u) => u.isBoss && u.team === "imperio" && u.alive);
    zeliosMusic.play(hasBoss ? "boss" : "battle");
  }, [match?.id, match?.phase, openModal, musicEnabled]);

  const toggleMusic = useCallback(() => {
    // Si la música está habilitada pero el navegador bloqueó el autoplay, un toque la activa en vez de apagarla
    if (musicEnabled && !musicState.playing && musicState.blocked) {
      zeliosMusic.unlock();
      return;
    }
    setMusicEnabled((prev) => {
      const next = !prev;
      zeliosMusic.setEnabled(next);
      return next;
    });
  }, [musicEnabled, musicState.playing, musicState.blocked]);

  const musicNeedsTap = musicEnabled && !musicState.playing && musicState.blocked;

  const toggleSfx = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      saveSfxMuted(!next);
      return next;
    });
  }, []);

  // Refrescar héroe si cambia el profile externo y sincronizar misiones diarias
  useEffect(() => {
    if (profile) {
      const loaded = getOrCreateHeroProfile(profile as never);
      setHero(initializeOrSyncDailyQuests(loaded));
    }
  }, [profile]);

  useEffect(() => {
    setHero((prev) => initializeOrSyncDailyQuests(prev));
  }, []);

  // Hidratar y fusionar progreso RPG desde Cloudflare D1 (compartido entre PC e iPhone 12)
  useEffect(() => {
    let active = true;
    async function syncFromCloud() {
      try {
        const res = await apiFetch("/api/rpg/profile");
        if (!res.ok) return;
        const data = await res.json();
        if (!active || !data?.exists || !data?.profile) return;
        const cloud = data.profile as Record<string, unknown>;
        setHero((prev) => {
          const prevLevel = Number(prev.level || 1);
          const cloudLevel = Number(cloud.level || 1);
          const mergedCleared = Array.from(
            new Set([
              ...(Array.isArray(prev.zeliosClearedChapters) ? prev.zeliosClearedChapters : []),
              ...(Array.isArray(cloud.zeliosClearedChapters) ? cloud.zeliosClearedChapters : []),
            ])
          );
          const prevComps = Array.isArray(prev.zeliosCompanions) ? prev.zeliosCompanions : [];
          const cloudComps = Array.isArray(cloud.zeliosCompanions) ? cloud.zeliosCompanions : [];
          const compMap = new Map<string, Record<string, unknown>>();
          for (const c of [...prevComps, ...cloudComps]) {
            if (c && typeof c === "object" && "id" in c) {
              const id = String((c as Record<string, unknown>).id);
              const existing = compMap.get(id);
              if (!existing || Number((c as Record<string, unknown>).stars || 1) >= Number(existing.stars || 1)) {
                compMap.set(id, c as Record<string, unknown>);
              }
            }
          }
          const cloudHasMoreProgress =
            cloudLevel > prevLevel ||
            (cloudLevel === prevLevel && Number(cloud.exp || 0) > Number(prev.exp || 0));

          const merged: Record<string, unknown> = {
            ...prev,
            ...(cloudHasMoreProgress
              ? {
                  level: cloudLevel,
                  exp: Number(cloud.exp || 0),
                  expNext: Number(cloud.expNext || prev.expNext || 150),
                  polvoEstelar: Math.max(Number(prev.polvoEstelar || 0), Number(cloud.polvoEstelar || 0)),
                  maxHouseCleared: Math.max(Number(prev.maxHouseCleared || 0), Number(cloud.maxHouseCleared || 0)),
                }
              : {
                  polvoEstelar: Math.max(Number(prev.polvoEstelar || 0), Number(cloud.polvoEstelar || 0)),
                  maxHouseCleared: Math.max(Number(prev.maxHouseCleared || 0), Number(cloud.maxHouseCleared || 0)),
                }),
            dailyStreak: Math.max(Number(prev.dailyStreak || 0), Number(cloud.dailyStreak || 0)),
            lastDailyClaimDate:
              String(cloud.lastDailyClaimDate || "") > String(prev.lastDailyClaimDate || "")
                ? cloud.lastDailyClaimDate
                : prev.lastDailyClaimDate,
            lastFirstWinDate:
              String(cloud.lastFirstWinDate || "") > String(prev.lastFirstWinDate || "")
                ? cloud.lastFirstWinDate
                : prev.lastFirstWinDate,
            zeliosClearedChapters: mergedCleared,
            ...(compMap.size > 0 ? { zeliosCompanions: Array.from(compMap.values()) } : {}),
            ...(cloud.activeCompanionId && !prev.activeCompanionId
              ? { activeCompanionId: cloud.activeCompanionId }
              : {}),
            ...(Array.isArray(cloud.dailyQuests) &&
            cloud.dailyQuests.length > 0 &&
            String(cloud.dailyQuestsDate || "") > String(prev.dailyQuestsDate || "")
              ? {
                  dailyQuests: cloud.dailyQuests,
                  dailyQuestsDate: cloud.dailyQuestsDate,
                  dailyMasterChestClaimed: Boolean(cloud.dailyMasterChestClaimed),
                }
              : {}),
            ...(Array.isArray(cloud.inventory) &&
            cloud.inventory.length > (Array.isArray(prev.inventory) ? prev.inventory.length : 0)
              ? { inventory: cloud.inventory }
              : {}),
            ...(Array.isArray(cloud.zeliosTreeNodes) &&
            (!Array.isArray(prev.zeliosTreeNodes) || cloud.zeliosTreeNodes.length > prev.zeliosTreeNodes.length)
              ? { zeliosTreeNodes: cloud.zeliosTreeNodes }
              : {}),
            ...(cloud.zeliosPetEgg &&
            (!prev.zeliosPetEgg ||
              Number((cloud.zeliosPetEgg as Record<string, unknown>).feeds || 0) >=
                Number((prev.zeliosPetEgg as Record<string, unknown>).feeds || 0))
              ? { zeliosPetEgg: cloud.zeliosPetEgg }
              : {}),
            ...(cloud.zeliosGatheringClaims && typeof cloud.zeliosGatheringClaims === "object"
              ? {
                  zeliosGatheringClaims: {
                    ...(prev.zeliosGatheringClaims && typeof prev.zeliosGatheringClaims === "object"
                      ? (prev.zeliosGatheringClaims as Record<string, string>)
                      : {}),
                    ...(cloud.zeliosGatheringClaims as Record<string, string>),
                  },
                }
              : {}),
            ...(Array.isArray(cloud.zeliosFriendCompanions) &&
            (!Array.isArray(prev.zeliosFriendCompanions) ||
              cloud.zeliosFriendCompanions.length >= prev.zeliosFriendCompanions.length)
              ? { zeliosFriendCompanions: cloud.zeliosFriendCompanions }
              : {}),
          };
          const synced = initializeOrSyncDailyQuests(merged);
          saveHeroProfile(synced as never);
          return synced;
        });
      } catch {
        // Fallback offline
      }
    }
    void syncFromCloud();
    return () => {
      active = false;
    };
  }, []);

  const persistHero = useCallback(
    async (updatedHero: Record<string, unknown>) => {
      setHero(updatedHero);
      saveHeroProfile(updatedHero as never);
      if (onHeroUpdated) onHeroUpdated();
      try {
        await apiFetch("/api/rpg/profile", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            level: updatedHero.level,
            exp: updatedHero.exp,
            expNext: updatedHero.expNext,
            polvoEstelar: updatedHero.polvoEstelar,
            sign: updatedHero.sign,
            element: updatedHero.element,
            maxHouseCleared: updatedHero.maxHouseCleared || 0,
            pvpRank: updatedHero.pvpRank || "Polvo Estelar I",
            equipped: updatedHero.equipped || {},
            inventory: updatedHero.inventory || [],
            dailyStreak: updatedHero.dailyStreak || 0,
            lastDailyClaimDate: updatedHero.lastDailyClaimDate || null,
            lastFirstWinDate: updatedHero.lastFirstWinDate || null,
            dailyQuests: updatedHero.dailyQuests || [],
            dailyQuestsDate: updatedHero.dailyQuestsDate || null,
            dailyMasterChestClaimed: Boolean(updatedHero.dailyMasterChestClaimed),
            zeliosClearedChapters: updatedHero.zeliosClearedChapters || [],
            zeliosCompanions: updatedHero.zeliosCompanions || [],
            activeCompanionId: updatedHero.activeCompanionId || null,
            zeliosGachaPity: updatedHero.zeliosGachaPity || 0,
            consumables: updatedHero.consumables || {},
            potions: updatedHero.potions ?? 0,
            pvpPoints: updatedHero.pvpPoints ?? 0,
            equippedSkills: updatedHero.equippedSkills || [],
            pets: updatedHero.pets || [],
            activePetId: updatedHero.activePetId || null,
            maxTowerFloor: updatedHero.maxTowerFloor || 1,
            eclipseCleared: updatedHero.eclipseCleared || [],
            zeliosTreeNodes: updatedHero.zeliosTreeNodes || [],
            zeliosPetEgg: updatedHero.zeliosPetEgg || null,
            zeliosGatheringClaims: updatedHero.zeliosGatheringClaims || {},
            zeliosFriendCompanions: updatedHero.zeliosFriendCompanions || [],
          }),
        });
      } catch {
        // Offline / localStorage fallback
      }
    },
    [onHeroUpdated]
  );

  const startChapter = useCallback(
    (chapter: ZeliosChapter) => {
      const hasBoss = chapter.enemies.some((e) => e.isBoss);
      zeliosMusic.unlock(hasBoss ? "boss" : "battle");
      const freshHero = getOrCreateHeroProfile(profile as never);
      setHero(freshHero);
      setSelectedChapter(chapter);
      setMatch(createZeliosBattle(chapter, freshHero, profile || undefined));
      setMode("move");
      setHoveredTile(null);
      setRewardResult(null);
      setShowOutcomeModal(false);
      setShowItemBar(false);
      setTimeLeft(turnTimerSec);
      lowHpWarnedRef.current = false;
      playZeliosSfx("turn", soundRef.current);
    },
    [profile, turnTimerSec]
  );

  const startSandbox = useCallback(
    (cfg: SandboxLaunchConfig) => {
      const hasBoss = cfg.chapter.enemies.some((e) => e.isBoss);
      zeliosMusic.unlock(hasBoss ? "boss" : "battle");
      setOpenModal(null);
      setSelectedChapter(cfg.chapter);
      setMatch(
        createZeliosBattle(cfg.chapter, cfg.heroOverride, profile || undefined, {
          includeDax: cfg.includeDax,
          isSandbox: true,
          controlAllTeams: cfg.controlAllTeams,
        })
      );
      setSetupUnitId("zelios-player");
      setMode("move");
      setHoveredTile(null);
      setRewardResult(null);
      setShowOutcomeModal(false);
      setShowItemBar(false);
      setTimeLeft(turnTimerSec);
      lowHpWarnedRef.current = false;
      playZeliosSfx("turn", soundRef.current);
    },
    [profile, turnTimerSec]
  );

  const activeUnit = useMemo(() => (match ? getActiveUnit(match) : undefined), [match]);
  const isPlayerControlledTurn = Boolean(
    match &&
      match.phase === "active" &&
      activeUnit &&
      (match.controlAllTeams || activeUnit.team === "zelios") &&
      !autoPlay
  );

  const executeAction = useCallback(
    (nextAction: Parameters<typeof applyZeliosAction>[1]) => {
      setMatch((prev) => {
        if (!prev) return prev;
        if (prev.phase === "setup" && (nextAction.type === "set_spawn" || nextAction.type === "start_battle")) {
          return applyZeliosAction(prev, nextAction);
        }
        if (prev.phase !== "active") return prev;
        const prevSeq = prev.seq;
        const next = applyZeliosAction(prev, nextAction);
        if (next === prev) return prev;

        const newFx = next.fx.filter((f) => f.seq > prevSeq);
        const actorUnit = prev.units.find((u) => u.id === ("unitId" in nextAction ? nextAction.unitId : ""));
        const hadCrit = newFx.some((f) => f.kind === "crit");
        const hadKo = newFx.some((f) => f.kind === "ko");
        const hadTackle = newFx.some((f) => f.kind === "tackle");

        // Verificar si algún enemigo sufrió un estado alterado nuevo (DoT, Sobrecarga, Def-Rotura, Aturdido, buff)
        const enemyAltered = next.units.some((nu) => {
          if (nu.team !== "imperio" || !nu.alive) return false;
          const pu = prev.units.find((x) => x.id === nu.id);
          if (!pu) return false;
          return (
            nu.status.overloadTurns > pu.status.overloadTurns ||
            nu.status.defBreakTurns > pu.status.defBreakTurns ||
            nu.status.slowTurns > pu.status.slowTurns ||
            nu.status.dotTurns > pu.status.dotTurns ||
            nu.status.atkBuffTurns > pu.status.atkBuffTurns ||
            (nu.status.stunned && !pu.status.stunned)
          );
        });

        // Verificar si el jugador cayó a poca vida (<= 30%)
        const nextPlayer = next.units.find((u) => u.isPlayerHero && u.alive);
        if (nextPlayer && nextPlayer.hp / Math.max(1, nextPlayer.maxHp) <= 0.3) {
          if (!lowHpWarnedRef.current) {
            lowHpWarnedRef.current = true;
            window.setTimeout(() => playZeliosSfx("low_hp_alert", soundRef.current), 260);
          }
        } else if (nextPlayer && nextPlayer.hp / Math.max(1, nextPlayer.maxHp) > 0.38) {
          lowHpWarnedRef.current = false;
        }

        if (hadKo) {
          const bossFallen = next.units.some((nu) => {
            const pu = prev.units.find((x) => x.id === nu.id);
            return pu?.alive && !nu.alive && nu.isBoss;
          });
          playZeliosSfx(bossFallen ? "boss_ko" : "unit_ko", soundRef.current);
        } else if (hadCrit) {
          playZeliosSfx("crit_hit", soundRef.current, actorUnit?.element);
        } else if (nextAction.type === "move") {
          playZeliosSfx(hadTackle ? "tackle" : "move", soundRef.current);
        } else if (nextAction.type === "attack") {
          const isRanged =
            actorUnit?.basicAttackType === "magical" || (actorUnit?.basicAttackRange || 2) >= 3;
          playZeliosSfx(
            isRanged ? "weapon_ranged" : "weapon_slash",
            soundRef.current,
            actorUnit?.element
          );
        } else if (nextAction.type === "skill") {
          const sk = actorUnit?.skills[nextAction.skillIndex];
          if (sk?.targetKind === "ally") {
            playZeliosSfx(sk.effect?.heal ? "heal" : "shield", soundRef.current);
          } else {
            playZeliosSfx("magic_cast", soundRef.current, actorUnit?.element);
          }
        } else if (nextAction.type === "pet") {
          playZeliosSfx("magic_cast", soundRef.current, actorUnit?.petSkill?.element || actorUnit?.element);
        } else if (nextAction.type === "item") {
          playZeliosSfx("heal", soundRef.current);
        } else if (nextAction.type === "end_turn") {
          playZeliosSfx("turn", soundRef.current);
        }

        if (enemyAltered && !hadKo) {
          window.setTimeout(() => playZeliosSfx("enemy_alert", soundRef.current), 170);
        }

        if (next.phase === "victory") {
          window.setTimeout(() => playZeliosSfx("victory_chime", soundRef.current), 350);
        }

        return next;
      });
      setShowItemBar(false);
      setTimeLeft(turnTimerSec);
    },
    [turnTimerSec]
  );

  // Al ganar un capítulo real (NO sandbox), otorgar recompensas en Chronicles + Misiones/Racha Diarias
  useEffect(() => {
    if (!match || match.phase !== "victory" || match.isSandbox || !selectedChapter || rewardResult) return;

    const baseRewards = calculateChapterRewards(selectedChapter, hero);
    const todayStr = getTodayDateString();
    const isFirstWinToday = hero.lastFirstWinDate !== todayStr;
    const bonusPolvo = isFirstWinToday ? Math.round(baseRewards.polvoGained * 0.5) : 0;
    const bonusExp = isFirstWinToday ? Math.round(baseRewards.expGained * 0.5) : 0;

    // Recalcular nivel/exp con el bono x1.5 de Primera Victoria del Día si aplica
    let newLevel = baseRewards.newLevel;
    let newExp = baseRewards.newExp + bonusExp;
    let newExpNext = baseRewards.newExpNext;
    let leveledUp = baseRewards.leveledUp;
    while (newExp >= newExpNext) {
      newExp -= newExpNext;
      newLevel += 1;
      newExpNext = Math.round(newExpNext * 1.28);
      leveledUp = true;
    }

    const rewards: ChapterRewardResult = {
      ...baseRewards,
      polvoGained: baseRewards.polvoGained + bonusPolvo,
      expGained: baseRewards.expGained + bonusExp,
      newLevel,
      newExp,
      newExpNext,
      leveledUp,
    };
    setRewardResult(rewards);

    const prevInv = Array.isArray(hero.inventory) ? [...hero.inventory] : [];
    const newDrops =
      Array.isArray(rewards.droppedItems) && rewards.droppedItems.length > 0
        ? rewards.droppedItems
        : rewards.droppedItem
          ? [rewards.droppedItem]
          : [];
    const nextInv = [...newDrops, ...prevInv];

    // Descontar consumibles reales usados en el combate (ignorar el vial inicial gratuito)
    const nextConsumables: Record<string, number> = {
      ...((hero.consumables as Record<string, number>) || {}),
    };
    for (const slot of match.consumables) {
      if (slot.id === "zelios_starter_vial") continue;
      if (slot.id in nextConsumables) {
        nextConsumables[slot.id] = Math.max(0, slot.qty);
      }
    }

    let updatedHero: Record<string, unknown> = {
      ...hero,
      level: rewards.newLevel,
      exp: rewards.newExp,
      expNext: rewards.newExpNext,
      polvoEstelar: Number(hero.polvoEstelar || 0) + rewards.polvoGained,
      lastFirstWinDate: todayStr,
      inventory: nextInv,
      consumables: nextConsumables,
      zeliosClearedChapters: Array.from(
        new Set([
          ...(Array.isArray(hero.zeliosClearedChapters) ? hero.zeliosClearedChapters : []),
          selectedChapter.id,
        ])
      ),
    };

    // Avanzar misiones diarias compartidas con Chronicles
    const questsAdvanced: string[] = [];
    const prevQuests = Array.isArray(updatedHero.dailyQuests)
      ? (updatedHero.dailyQuests as Array<{ id: string; progress?: number; completed?: boolean }>)
      : [];
    updatedHero = recordDailyQuestProgress(updatedHero, "houses");
    const afterHouses = Array.isArray(updatedHero.dailyQuests)
      ? (updatedHero.dailyQuests as Array<{ id: string; progress?: number; completed?: boolean }>)
      : [];
    const qHousePrev = prevQuests.find((q) => q.id === "quest_houses");
    const qHouseNext = afterHouses.find((q) => q.id === "quest_houses");
    if (qHouseNext && (qHouseNext.progress || 0) > (qHousePrev?.progress || 0)) {
      questsAdvanced.push("Purificación del Templo");
    }

    if (selectedChapter.difficulty === "Jefe" || selectedChapter.difficulty === "Élite") {
      const qTowerPrev = afterHouses.find((q) => q.id === "quest_shadows_tower");
      updatedHero = recordDailyQuestProgress(updatedHero, "tower");
      const afterTower = Array.isArray(updatedHero.dailyQuests)
        ? (updatedHero.dailyQuests as Array<{ id: string; progress?: number; completed?: boolean }>)
        : [];
      const qTowerNext = afterTower.find((q) => q.id === "quest_shadows_tower");
      if (qTowerNext && (qTowerNext.progress || 0) > (qTowerPrev?.progress || 0)) {
        questsAdvanced.push("Prueba de Tenacidad");
      }
    }

    setVictoryMeta({ firstWinBonus: isFirstWinToday, questsAdvanced });
    void persistHero(updatedHero);
  }, [match, selectedChapter, rewardResult, hero, persistHero]);

  // Pausa dramática antes de mostrar Victoria/Derrota para disfrutar la animación de KO/explosión
  useEffect(() => {
    if (!match || (match.phase !== "victory" && match.phase !== "defeat")) {
      setShowOutcomeModal(false);
      return;
    }
    const hasBoss = match.units.some((u) => u.isBoss && u.team === "imperio");
    const delay = match.phase === "victory" ? (hasBoss ? 1700 : 1250) : 1100;
    const t = window.setTimeout(() => setShowOutcomeModal(true), delay);
    return () => window.clearTimeout(t);
  }, [match?.phase]);

  // Turno automático de IA (ritmo más pausado y claro para apreciar animaciones)
  useEffect(() => {
    if (!match || match.phase !== "active" || !activeUnit) return;
    const shouldAiAct =
      autoPlay || (activeUnit.team === "imperio" && !match.controlAllTeams);
    if (!shouldAiAct) return;

    const timer = window.setTimeout(() => {
      const action = chooseZeliosAiAction(match);
      if (action) executeAction(action);
    }, 950);

    return () => window.clearTimeout(timer);
  }, [match, activeUnit, autoPlay, executeAction]);

  // Temporizador opcional de turno para el jugador
  useEffect(() => {
    if (!turnTimerEnabled || !isPlayerControlledTurn || !match) return;
    setTimeLeft(turnTimerSec);
    const interval = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          if (activeUnit) {
            executeAction({ type: "end_turn", unitId: activeUnit.id });
          }
          return turnTimerSec;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [turnTimerEnabled, isPlayerControlledTurn, match?.turnNumber, activeUnit, turnTimerSec, executeAction]);

  // Atajos de teclado en batalla (incluye ESPACIO para iniciar combate / pasar turno)
  useEffect(() => {
    if (!match) return;
    const onKey = (e: KeyboardEvent) => {
      if (match.phase === "setup" && (e.code === "Space" || e.key === " ")) {
        e.preventDefault();
        executeAction({ type: "start_battle" });
        return;
      }
      if (match.phase !== "active" || !isPlayerControlledTurn || !activeUnit) return;
      const key = e.key.toLowerCase();
      if (e.code === "Space" || e.key === " ") {
        e.preventDefault();
        executeAction({ type: "end_turn", unitId: activeUnit.id });
      } else if (key === "m") setMode("move");
      else if (key === "a") setMode("attack");
      else if (key === "1") setMode("skill-0");
      else if (key === "2") setMode("skill-1");
      else if (key === "3" && activeUnit.skills[2]) setMode("skill-2");
      else if (key === "4" && activeUnit.skills[3]) setMode("skill-3");
      else if (key === "p") setMode("pet");
      else if (key === "i") setShowItemBar((v) => !v);
      else if (key === "x") {
        const enemy = match.units.find((u) => u.alive && u.team === "imperio");
        if (enemy) setInspectedUnitId(enemy.id);
      } else if (key === "e") executeAction({ type: "end_turn", unitId: activeUnit.id });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [match, isPlayerControlledTurn, activeUnit, executeAction]);

  const reachableMoves = useMemo(() => {
    if (!match || !activeUnit || !isPlayerControlledTurn || mode !== "move") return [];
    return getAvailableMoves(match, activeUnit);
  }, [match, activeUnit, isPlayerControlledTurn, mode]);

  const rangeFootprint = useMemo(() => {
    if (!match || !activeUnit || !isPlayerControlledTurn) return [];
    if (mode === "move" || mode === "item") return [];
    return getRangeFootprintTiles(match, activeUnit, mode);
  }, [match, activeUnit, isPlayerControlledTurn, mode]);

  const blockedLoSTiles = useMemo(() => {
    if (!match || !activeUnit || !isPlayerControlledTurn) return [];
    if (mode === "move" || mode === "item" || mode === "pet") return [];
    return getBlockedLoSTiles(match, activeUnit, mode);
  }, [match, activeUnit, isPlayerControlledTurn, mode]);

  const inspectedUnit = useMemo(() => {
    if (!match || !inspectedUnitId) return null;
    return match.units.find((u) => u.id === inspectedUnitId) || null;
  }, [match, inspectedUnitId]);

  const targetTiles = useMemo(() => {
    if (!match || !activeUnit || !isPlayerControlledTurn) return [];
    if (mode === "attack") return getBasicAttackTargets(match, activeUnit);
    if (mode === "skill-0") return getSkillTargets(match, activeUnit, 0);
    if (mode === "skill-1") return getSkillTargets(match, activeUnit, 1);
    if (mode === "skill-2") return getSkillTargets(match, activeUnit, 2);
    if (mode === "skill-3") return getSkillTargets(match, activeUnit, 3);
    if (mode === "pet") return getPetTargets(match, activeUnit);
    return [];
  }, [match, activeUnit, isPlayerControlledTurn, mode]);

  const preview = useMemo(() => {
    if (!match || !activeUnit || !hoveredTile || !isPlayerControlledTurn || mode === "item") {
      return null;
    }
    return previewZeliosAction(match, mode, activeUnit, hoveredTile);
  }, [match, activeUnit, hoveredTile, isPlayerControlledTurn, mode]);

  const handleSelectTile = useCallback(
    (pos: BoardPos) => {
      if (!match) return;
      if (match.phase === "setup") {
        if (match.playerSpawnTiles.some((p) => p.x === pos.x && p.y === pos.y)) {
          executeAction({ type: "set_spawn", unitId: setupUnitId, to: pos });
        }
        return;
      }
      if (!activeUnit || !isPlayerControlledTurn) return;
      if (mode === "move") {
        if (reachableMoves.some((p) => p.x === pos.x && p.y === pos.y)) {
          executeAction({ type: "move", unitId: activeUnit.id, to: pos });
        }
      } else if (mode === "attack") {
        if (targetTiles.some((p) => p.x === pos.x && p.y === pos.y)) {
          executeAction({ type: "attack", unitId: activeUnit.id, target: pos });
          setMode("move");
        }
      } else if (mode.startsWith("skill-")) {
        const idx = Number(mode.replace("skill-", "")) || 0;
        if (targetTiles.some((p) => p.x === pos.x && p.y === pos.y)) {
          executeAction({ type: "skill", unitId: activeUnit.id, skillIndex: idx, target: pos });
          setMode("move");
        }
      } else if (mode === "pet") {
        if (targetTiles.some((p) => p.x === pos.x && p.y === pos.y)) {
          executeAction({ type: "pet", unitId: activeUnit.id, target: pos });
          setMode("move");
        }
      }
    },
    [match, activeUnit, isPlayerControlledTurn, mode, reachableMoves, targetTiles, executeAction, setupUnitId]
  );

  // Datos visuales del héroe compartido para el Hub
  const heroSign = String(hero?.sign || profile?.sign || "Aries");
  const heroClass =
    (ZODIAC_HERO_CLASSES as Record<string, Record<string, unknown>>)[heroSign] ||
    ZODIAC_HERO_CLASSES.Aries;
  const heroElem = String(hero?.element || heroClass.element || "Fuego");
  const elemMeta =
    (ELEMENTAL_AFFINITIES as Record<string, { border: string; text: string }>)[heroElem] ||
    ELEMENTAL_AFFINITIES.Fuego;
  const totals = calculateHeroTotalStats(hero as never) as {
    maxHp: number;
    patk: number;
    matk: number;
    pdef: number;
    spd: number;
  };
  const equippedSkills = getEquippedSkills(hero as never) as Array<Record<string, unknown>>;
  const activePet = getHeroActivePet(hero as never) as Record<string, unknown> | null;
  const clearedIds = Array.isArray(hero?.zeliosClearedChapters)
    ? (hero.zeliosClearedChapters as string[])
    : [];
  const dailyResetInfo = getDailyResetInfo(hero as never) as {
    canClaimStreak: boolean;
    dailyStreak: number;
    isFirstWinAvailable: boolean;
  };
  const dailyQuestsList = Array.isArray(hero?.dailyQuests)
    ? (hero.dailyQuests as Array<{ completed?: boolean; claimed?: boolean }>)
    : [];
  const dailyCompletedCount = dailyQuestsList.filter((q) => q.completed).length;
  const dailyClaimableCount = dailyQuestsList.filter((q) => q.completed && !q.claimed).length;
  const dailyMasterReady = dailyCompletedCount >= 3 && !hero?.dailyMasterChestClaimed;
  const dailyBadgeCount =
    (dailyResetInfo.canClaimStreak ? 1 : 0) + dailyClaimableCount + (dailyMasterReady ? 1 : 0);

  // =========================================================================
  // VISTA 1: MENÚ PRINCIPAL ESTILO SMASH BROS ULTIMATE + SUBMENÚ CAMPAÑA
  // =========================================================================
  if (!match) {
    const nextPendingChapter =
      ZELIOS_CHAPTERS.find((c) => !clearedIds.includes(c.id)) || ZELIOS_CHAPTERS[0];

    return (
      <div className="h-full w-full overflow-y-auto overscroll-contain text-slate-100">
        <div className="mx-auto w-full max-w-5xl space-y-5 px-3.5 py-4 pb-12 sm:px-5 sm:py-5">
          {/* Cinta compacta del Héroe (Sintonizador Astral) */}
          <div className="relative rounded-3xl border border-cyan-400/35 bg-gradient-to-r from-[#071a2d] via-[#091224] to-[#130a24] p-4 shadow-2xl sm:px-6 sm:py-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3.5">
                <div
                  className={`relative h-14 w-14 shrink-0 overflow-hidden rounded-2xl border-2 bg-black/70 p-0.5 ${elemMeta.border}`}
                >
                  {isValidImageUrl(String(hero?.avatarUrl || "")) ? (
                    <img
                      src={String(hero.avatarUrl)}
                      alt=""
                      className="h-full w-full rounded-xl object-cover"
                    />
                  ) : (
                    <img
                      src={getZodiacIcon(heroSign)}
                      alt=""
                      className="h-full w-full object-contain p-1"
                    />
                  )}
                  <span className="absolute -bottom-0.5 -right-0.5 rounded-md bg-cyan-400 px-1.5 py-[1px] font-mono text-[9px] font-black text-black">
                    Nv.{Number(hero?.level || 1)}
                  </span>
                </div>

                <div>
                  <div className="flex items-center gap-2">
                    <ElementIcon element={heroElem} size={18} className="border border-white/20" />
                    <span className={`text-xs font-bold ${elemMeta.text}`}>
                      {heroSign} · {heroElem}
                    </span>
                  </div>
                  <h1 className="text-lg font-black tracking-wide text-white sm:text-xl">
                    {String(hero?.name || "Zelio Elegido")}
                  </h1>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2.5 text-[11px] font-medium text-slate-300">
                    <span>HP {totals.maxHp}</span>
                    <span>ATQ {Math.max(totals.patk, totals.matk)}</span>
                    <span>DEF {totals.pdef}</span>
                    <span>VEL {totals.spd}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleMusic}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-[11px] font-bold transition ${
                    musicNeedsTap
                      ? "animate-pulse border-amber-400/70 bg-amber-500/20 text-amber-200"
                      : musicEnabled
                        ? "border-cyan-400/45 bg-cyan-500/15 text-cyan-200"
                        : "border-white/10 bg-white/5 text-slate-400"
                  }`}
                  title={
                    musicNeedsTap
                      ? "Toca para activar la música"
                      : musicEnabled
                        ? "Silenciar música"
                        : "Activar música"
                  }
                >
                  <Music className="h-3.5 w-3.5" />
                  {musicEnabled && musicState.playing && (
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  )}
                  <span className={musicNeedsTap ? "inline" : "hidden sm:inline"}>
                    {musicNeedsTap ? "Activar" : musicEnabled ? "Música" : "Off"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={toggleSfx}
                  className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border transition ${
                    soundEnabled
                      ? "border-cyan-400/45 bg-cyan-500/15 text-cyan-200"
                      : "border-white/10 bg-white/5 text-slate-400"
                  }`}
                  title={soundEnabled ? "Silenciar efectos" : "Activar efectos"}
                >
                  {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={() => setOpenModal("daily")}
                  className={`relative inline-flex h-9 items-center gap-1 rounded-xl border px-2.5 text-[11px] font-bold transition ${
                    dailyBadgeCount > 0
                      ? "border-amber-400/70 bg-amber-500/20 text-amber-200 shadow-[0_0_12px_rgba(245,158,11,0.25)]"
                      : "border-white/10 bg-white/5 text-amber-300 hover:border-amber-400/40"
                  }`}
                  title="Misiones y Racha Diaria (compartida con Chronicles)"
                >
                  <Flame className="h-3.5 w-3.5 text-amber-400" />
                  <span>{Number(hero?.dailyStreak || 0)}d</span>
                  {dailyBadgeCount > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-black text-white">
                      {dailyBadgeCount}
                    </span>
                  )}
                </button>
                <div className="inline-flex items-center gap-1.5 rounded-2xl border border-amber-400/40 bg-amber-500/15 px-3.5 py-2 font-mono text-sm font-black text-amber-300">
                  <Coins className="h-4 w-4" />
                  {Number(hero?.polvoEstelar || 0)}
                </div>
              </div>
            </div>
          </div>

          {/* Barra compacta de Misiones & Racha Diaria (compartida con Chronicles) */}
          <button
            type="button"
            onClick={() => setOpenModal("daily")}
            className={`flex w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition hover:brightness-110 active:scale-[0.99] ${
              dailyBadgeCount > 0
                ? "border-amber-400/60 bg-gradient-to-r from-amber-950/60 via-purple-950/40 to-[#0a1428] shadow-lg shadow-amber-500/10"
                : "border-white/10 bg-[#081224]/85 hover:border-amber-400/35"
            }`}
          >
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-500/15 text-amber-300">
                <Flame className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-black uppercase tracking-wider text-white sm:text-sm">
                    Misiones & Racha Diaria
                  </span>
                  {dailyResetInfo.isFirstWinAvailable && (
                    <span className="rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 text-[9px] font-black uppercase text-emerald-300">
                      1ª Victoria x1.5
                    </span>
                  )}
                </div>
                <p className="truncate text-[11px] text-slate-300">
                  Racha: <strong className="text-amber-300">{Number(hero?.dailyStreak || 0)}/7 días</strong> · Misiones:{" "}
                  <strong className="text-cyan-300">{dailyCompletedCount}/4</strong>
                  {dailyResetInfo.canClaimStreak ? " · ¡Recompensa de hoy lista!" : ""}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {dailyBadgeCount > 0 && (
                <span className="rounded-full bg-amber-400 px-2.5 py-1 text-[10px] font-black uppercase text-black animate-pulse">
                  Reclamar ({dailyBadgeCount})
                </span>
              )}
              <ChevronRight className="h-4 w-4 text-amber-300" />
            </div>
          </button>

          {hubView === "menu" ? (
            /* GRID ASIMÉTRICO ESTILO SMASH BROS ULTIMATE */
            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-12">
              {/* PANEL GIGANTE PRINCIPAL: CAMPAÑA */}
              <button
                type="button"
                onClick={() => setHubView("campana")}
                className="group relative flex min-h-[195px] flex-col justify-between overflow-hidden rounded-3xl border-2 border-cyan-300/70 bg-gradient-to-br from-[#072c4a] via-[#0c1d3d] to-[#1a0d36] p-6 text-left shadow-2xl shadow-cyan-500/15 transition-all hover:scale-[1.01] hover:border-cyan-200 active:scale-[0.99] md:col-span-7 md:row-span-2 md:min-h-[300px]"
              >
                <img
                  src="/zodia/assets/zelios/reina-kormin.jpg"
                  alt=""
                  className="pointer-events-none absolute -bottom-8 -right-8 h-52 w-52 rounded-full object-cover opacity-20 mix-blend-lighten transition-transform duration-500 group-hover:scale-110"
                />
                <div className="relative z-10 flex items-center justify-between">
                  <span className="rounded-full border border-cyan-300/50 bg-cyan-400/20 px-3 py-1 text-[10px] font-black uppercase tracking-widest text-cyan-100">
                    Historia Principal
                  </span>
                  <span className="font-mono text-xs font-black text-amber-300">
                    {clearedIds.length} / {ZELIOS_CHAPTERS.length} Capítulos
                  </span>
                </div>

                <div className="relative z-10 mt-6">
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-cyan-400/25 text-cyan-200">
                      <Swords className="h-6 w-6" />
                    </div>
                    <h2 className="text-3xl font-black uppercase tracking-wider text-white sm:text-4xl">
                      Campaña
                    </h2>
                  </div>
                  <p className="mt-2 max-w-md text-xs leading-relaxed text-cyan-100/85 sm:text-sm">
                    Combate táctico por turnos inspirado en <em>Crónicas de Zodia</em>. Siguiente misión:{" "}
                    <strong className="text-white">{nextPendingChapter.title}</strong>.
                  </p>
                  <div className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-400 px-4 py-2 text-xs font-black uppercase tracking-wider text-black">
                    Entrar a Misiones <ChevronRight className="h-4 w-4" />
                  </div>
                </div>
              </button>

              {/* PANEL SECUNDARIO: TALLER DE DAX */}
              <button
                type="button"
                onClick={() => setOpenModal("workshop-upgrade")}
                className="group relative flex min-h-[140px] flex-col justify-between overflow-hidden rounded-3xl border-2 border-amber-400/55 bg-gradient-to-br from-[#2a1b08] via-[#1c1512] to-[#0a1122] p-5 text-left transition-all hover:scale-[1.01] hover:border-amber-300 active:scale-[0.99] md:col-span-5"
              >
                <img
                  src="/zodia/assets/zelios/dax.jpg"
                  alt=""
                  className="pointer-events-none absolute -bottom-4 -right-4 h-32 w-32 rounded-full object-cover opacity-25 transition-transform duration-500 group-hover:scale-110"
                />
                <div className="relative z-10 flex items-center gap-2 text-amber-300">
                  <Hammer className="h-5 w-5" />
                  <span className="text-[10px] font-black uppercase tracking-widest">Arquitecto</span>
                </div>
                <div className="relative z-10">
                  <h3 className="text-2xl font-black uppercase tracking-wide text-white">
                    Taller de Dax
                  </h3>
                  <p className="mt-1 text-xs text-amber-100/80">
                    Fabrica planos, mejora armas (+1 a +10) y forja reliquias.
                  </p>
                </div>
              </button>

              {/* PANEL SECUNDARIO: INVENTARIO */}
              <button
                type="button"
                onClick={() => setOpenModal("workshop-equip")}
                className="group relative flex min-h-[140px] flex-col justify-between overflow-hidden rounded-3xl border-2 border-sky-400/50 bg-gradient-to-br from-[#082438] via-[#0b162a] to-[#050c19] p-5 text-left transition-all hover:scale-[1.01] hover:border-sky-300 active:scale-[0.99] md:col-span-5"
              >
                <div className="flex items-center justify-between text-sky-300">
                  <span className="inline-flex items-center gap-2">
                    <Backpack className="h-5 w-5" />
                    <span className="text-[10px] font-black uppercase tracking-widest">Equipo</span>
                  </span>
                  <span className="rounded-lg bg-sky-500/20 px-2 py-0.5 font-mono text-[11px] font-bold">
                    {Array.isArray(hero?.inventory) ? hero.inventory.length : 0} piezas
                  </span>
                </div>
                <div>
                  <h3 className="text-2xl font-black uppercase tracking-wide text-white">
                    Inventario
                  </h3>
                  <p className="mt-1 text-xs text-sky-100/80">
                    Equipa y compara tu arma, armadura y reliquia compartida.
                  </p>
                </div>
              </button>

              {/* FILA INFERIOR: 4 SUBMENÚS LIMPIOS */}
              <button
                type="button"
                onClick={() => setOpenModal("companions")}
                className="group flex min-h-[118px] flex-col justify-between rounded-3xl border-2 border-amber-400/50 bg-gradient-to-br from-amber-950/60 via-violet-950/40 to-[#081020] p-4 text-left transition hover:border-amber-300 active:scale-[0.99] md:col-span-3"
              >
                <div className="flex items-center justify-between text-amber-300">
                  <Sparkles className="h-5 w-5" />
                  <span className="rounded bg-amber-400 px-1.5 py-[1px] text-[9px] font-black uppercase text-black">
                    Gacha
                  </span>
                </div>
                <div>
                  <h3 className="text-lg font-black uppercase tracking-wide text-white">
                    Compañeros
                  </h3>
                  <p className="mt-0.5 text-[11px] text-amber-100/75">
                    Invoca aliados y equípalos con armas.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setOpenModal("skills")}
                className="group flex min-h-[118px] flex-col justify-between rounded-3xl border border-indigo-400/45 bg-gradient-to-br from-indigo-950/75 to-[#081020] p-4 text-left transition hover:border-indigo-300 active:scale-[0.99] md:col-span-3"
              >
                <div className="flex items-center justify-between text-indigo-300">
                  <Sparkles className="h-5 w-5" />
                  <span className="text-[10px] font-bold uppercase tracking-wider">
                    {equippedSkills.length} activas
                  </span>
                </div>
                <div>
                  <h3 className="text-lg font-black uppercase tracking-wide text-white">
                    Habilidades
                  </h3>
                  <p className="mt-0.5 text-[11px] text-indigo-100/75">
                    Configura hechizos y técnicas de tu signo.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setOpenModal("pets")}
                className="group flex min-h-[118px] flex-col justify-between rounded-3xl border border-violet-400/45 bg-gradient-to-br from-violet-950/75 to-[#081020] p-4 text-left transition hover:border-violet-300 active:scale-[0.99] md:col-span-3"
              >
                <div className="flex items-center justify-between text-violet-300">
                  <PawPrint className="h-5 w-5" />
                  {activePet && (
                    <span className="truncate text-[10px] font-bold">
                      {String(activePet.emoji || "🐾")} {String(activePet.name)}
                    </span>
                  )}
                </div>
                <div>
                  <h3 className="text-lg font-black uppercase tracking-wide text-white">
                    Mascotas
                  </h3>
                  <p className="mt-0.5 text-[11px] text-violet-100/75">
                    Compañeros astrales y alquimia.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setOpenModal("sandbox")}
                className="group flex min-h-[118px] flex-col justify-between rounded-3xl border border-fuchsia-400/45 bg-gradient-to-br from-fuchsia-950/65 to-[#081020] p-4 text-left transition hover:border-fuchsia-300 active:scale-[0.99] md:col-span-3"
              >
                <div className="flex items-center justify-between text-fuchsia-300">
                  <FlaskConical className="h-5 w-5" />
                  <span className="text-[10px] font-bold uppercase tracking-wider">7–9</span>
                </div>
                <div>
                  <h3 className="text-lg font-black uppercase tracking-wide text-white">
                    Laboratorio
                  </h3>
                  <p className="mt-0.5 text-[11px] text-fuchsia-100/75">
                    Pruebas libres de builds y mapas.
                  </p>
                </div>
              </button>

              {/* PANEL TRANSVERSAL BLOQUE 4: ÁRBOL DE LA VIDA, MASCOTA & COMPAÑEROS REALES */}
              <button
                type="button"
                onClick={() => setOpenModal("progression")}
                className="group flex min-h-[84px] flex-wrap items-center justify-between gap-3 rounded-3xl border-2 border-emerald-400/45 bg-gradient-to-r from-[#07261f] via-[#0a162c] to-[#1a1033] px-5 py-4 text-left transition hover:border-emerald-300 active:scale-[0.99] md:col-span-8"
              >
                <div className="flex items-center gap-3.5">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-emerald-400/40 bg-emerald-500/20 text-emerald-200">
                    <Network className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-black uppercase tracking-wide text-white sm:text-lg">
                        Árbol de la Vida · Incubadora & Sets
                      </h3>
                      <span className="rounded-full border border-emerald-400/40 bg-emerald-500/20 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-200">
                        {getAvailableTreePoints(
                          Number(hero?.level || 1),
                          clearedIds.length,
                          Array.isArray(hero?.zeliosTreeNodes) ? hero.zeliosTreeNodes.map(String) : []
                        )} pts libres
                      </span>
                    </div>
                    <p className="text-xs text-slate-300">
                      Distribuye puntos de Zodia, consulta reacciones elementales, incuba tu huevo astral, reclama recolección diaria y agrega compañeros reales.
                    </p>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 rounded-xl bg-emerald-400/90 px-3.5 py-2 text-xs font-black uppercase tracking-wider text-black">
                  Abrir <ChevronRight className="h-4 w-4" />
                </span>
              </button>

              <button
                type="button"
                onClick={() => setOpenModal("multiplayer")}
                className="group flex min-h-[84px] flex-col justify-between rounded-3xl border-2 border-cyan-400/45 bg-gradient-to-br from-[#062238] via-[#0c1430] to-[#1d0b2b] px-5 py-4 text-left transition hover:border-cyan-300 active:scale-[0.99] md:col-span-4"
              >
                <div className="flex items-center justify-between text-cyan-300">
                  <Radio className="h-5 w-5" />
                  <span className="rounded-full bg-cyan-400/20 px-2 py-0.5 text-[9px] font-black uppercase text-cyan-200">
                    En Vivo
                  </span>
                </div>
                <div>
                  <h3 className="text-base font-black uppercase tracking-wide text-white">
                    Salas PvP / Raid
                  </h3>
                  <p className="text-[11px] text-slate-300">
                    1v1–4v4 y Jefes Supremos vía WebSocket.
                  </p>
                </div>
              </button>
            </div>
          ) : (
            /* SUBMENÚ: CAMPAÑA · CAPÍTULOS DE LA HISTORIA */
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setHubView("menu")}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-2xl border border-white/15 bg-white/10 px-4 py-2 text-xs font-bold text-white hover:border-cyan-400/50 hover:bg-cyan-500/15"
                >
                  <ArrowLeft className="h-4 w-4" /> Menú Zelios
                </button>
                <div className="text-right">
                  <h2 className="text-sm font-black uppercase tracking-widest text-cyan-200">
                    Mapa Estelar · 12 Casas Zodiacales
                  </h2>
                  <span className="text-xs text-slate-400">
                    {clearedIds.length} / {ZELIOS_CHAPTERS.length} activas · {ZELIOS_STAR_MAP.length} Casas totales · Ranuras de hechizo: {getUnlockedSpellSlots(Number(hero?.level || 1))}/4
                  </span>
                </div>
              </div>

              {/* Diálogo breve de apertura sobre energía Zodia */}
              <div className="rounded-2xl border border-cyan-400/25 bg-[#061124]/80 p-3.5 text-xs text-slate-200 space-y-1.5">
                {CHAPTER_1_LORE_DIALOGUES.map((d) => (
                  <p key={d.speaker} className="leading-snug">
                    <strong className="text-cyan-300">{d.speaker}</strong>{" "}
                    <span className="text-[10px] text-slate-400">({d.role}):</span> “{d.text}”
                  </p>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setTutorialStep(0);
                    setShowTutorial(true);
                  }}
                  className="mt-1 inline-flex items-center gap-1 rounded-lg border border-cyan-400/35 bg-cyan-500/10 px-2.5 py-1 text-[10px] font-bold text-cyan-200 hover:bg-cyan-500/20"
                >
                  ? Ver micro-tutorial (PM · Zodia · Físico/Elemental)
                </button>
              </div>

              {/* Mapa Estelar 12 Casas */}
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                {ZELIOS_STAR_MAP.map((house) => {
                  const chapter = house.chapterId
                    ? ZELIOS_CHAPTERS.find((c) => c.id === house.chapterId) || null
                    : null;
                  const cleared = Boolean(house.chapterId && clearedIds.includes(house.chapterId));
                  const unlocked = Boolean(chapter) && (house.number === 1 || clearedIds.length >= house.requiredClearedHouses || cleared);

                  return (
                    <div
                      key={house.number}
                      className={`group flex flex-col justify-between rounded-2xl border p-4 transition ${
                        chapter && unlocked
                          ? "border-cyan-400/35 bg-[#070f1d]/90 hover:border-cyan-300/70 hover:bg-[#0a162b]"
                          : "border-white/[0.08] bg-[#060b14]/65 opacity-80"
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-slate-400">
                            {house.glyph} Casa {house.number} · {house.sign} · Nv.{house.recommendedLevel}
                          </span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${
                              chapter
                                ? cleared
                                  ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-200"
                                  : unlocked
                                    ? DIFF_COLORS[chapter.difficulty]
                                    : "border-slate-500/40 bg-slate-800/50 text-slate-300"
                                : "border-violet-400/25 bg-violet-500/10 text-violet-200"
                            }`}
                          >
                            {chapter ? (cleared ? "Purificada" : unlocked ? chapter.difficulty : "Bloqueada") : "Pronto"}
                          </span>
                        </div>

                        <h3 className="mt-2 flex items-center gap-2 text-base font-bold text-white">
                          <span>{house.title}</span>
                          {cleared && <Trophy className="h-4 w-4 shrink-0 text-amber-400" />}
                        </h3>
                        <p className="text-[11px] font-medium text-cyan-300/80">{house.location}</p>
                        <p className="mt-2 text-xs leading-relaxed text-slate-300">{house.lore}</p>

                        {chapter && (
                          <div className="mt-3 flex flex-wrap gap-1.5">
                            {chapter.enemies.map((e) => (
                              <span
                                key={e.id}
                                className="rounded-md border border-rose-400/25 bg-rose-500/10 px-1.5 py-0.5 text-[10px] text-rose-200"
                              >
                                {e.isBoss ? "♛ " : ""}
                                {e.name}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3">
                        {chapter ? (
                          <>
                            <div className="text-[10px] text-slate-300">
                              <span className="font-bold text-cyan-300">+{chapter.rewards.exp} EXP</span> ·{" "}
                              <span className="font-bold text-amber-300">+{chapter.rewards.polvoEstelar} ✦</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => startChapter(chapter)}
                              className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-gradient-to-r from-cyan-500 to-sky-500 px-3.5 py-2 text-xs font-extrabold uppercase tracking-wider text-black transition hover:brightness-110"
                            >
                              {cleared ? "Rejugar" : "Desplegar"} <ChevronRight className="h-3.5 w-3.5" />
                            </button>
                          </>
                        ) : (
                          <span className="text-[10px] text-slate-400">
                            Se desbloquea al completar la Casa {house.number - 1} en próxima temporada.
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Micro-Tutorial interactivo */}
              {showTutorial && (
                <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
                  <div className="w-full max-w-md space-y-4 rounded-3xl border border-cyan-400/40 bg-[#081020] p-5 shadow-2xl">
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-full border border-cyan-400/35 bg-cyan-500/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-cyan-200">
                        {ZELIOS_TUTORIAL_STEPS[tutorialStep].tag} · {tutorialStep + 1}/{ZELIOS_TUTORIAL_STEPS.length}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowTutorial(false)}
                        className="rounded-lg bg-white/10 px-2.5 py-1 text-xs text-slate-200"
                      >
                        Cerrar
                      </button>
                    </div>
                    <div>
                      <h3 className="text-lg font-bold text-white">
                        {ZELIOS_TUTORIAL_STEPS[tutorialStep].title}
                      </h3>
                      <p className="mt-2 text-xs leading-relaxed text-slate-300">
                        {ZELIOS_TUTORIAL_STEPS[tutorialStep].description}
                      </p>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-2">
                      <button
                        type="button"
                        disabled={tutorialStep === 0}
                        onClick={() => setTutorialStep((s) => Math.max(0, s - 1))}
                        className="rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-xs font-semibold text-slate-200 disabled:opacity-40"
                      >
                        Anterior
                      </button>
                      {tutorialStep < ZELIOS_TUTORIAL_STEPS.length - 1 ? (
                        <button
                          type="button"
                          onClick={() => setTutorialStep((s) => s + 1)}
                          className="rounded-xl bg-cyan-400 px-4 py-2 text-xs font-black text-black"
                        >
                          Siguiente
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setShowTutorial(false)}
                          className="rounded-xl bg-emerald-400 px-4 py-2 text-xs font-black text-black"
                        >
                          ¡Entendido!
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

        {/* Taller de Dax (Equipo, Mejora y Fabricación) + Modales compartidos de Chronicles */}
        {(openModal === "workshop-equip" ||
          openModal === "workshop-upgrade" ||
          openModal === "workshop-craft") && (
          <ZeliosWorkshopModal
            key={openModal}
            isOpen
            initialTab={
              openModal === "workshop-upgrade"
                ? "upgrade"
                : openModal === "workshop-craft"
                  ? "craft"
                  : "equip"
            }
            hero={hero}
            onClose={() => setOpenModal(null)}
            onUpdateHero={(h) => void persistHero(h)}
            onOpenAdvancedForge={() => setOpenModal("forge")}
          />
        )}
        <SkillTreeModal
          isOpen={openModal === "skills"}
          onClose={() => setOpenModal(null)}
          hero={hero}
          onUpdateHero={(h: Record<string, unknown>) => void persistHero(h)}
        />
        <CosmicForgeModal
          isOpen={openModal === "forge"}
          onClose={() => setOpenModal(null)}
          hero={hero}
          onUpdateHero={(h: Record<string, unknown>) => void persistHero(h)}
        />
        {openModal === "pets" && (
          <PetSanctuaryModal
            hero={hero}
            onClose={() => setOpenModal(null)}
            onUpdateHero={(h: Record<string, unknown>) => void persistHero(h)}
          />
        )}
        <ZeliosCompanionModal
          isOpen={openModal === "companions"}
          hero={hero}
          onClose={() => setOpenModal(null)}
          onUpdateHero={(h) => void persistHero(h)}
        />
        <DailyRewardsModal
          isOpen={openModal === "daily"}
          onClose={() => setOpenModal(null)}
          hero={hero}
          onHeroUpdate={(h: Record<string, unknown>) => void persistHero(h)}
          transitBuff={null}
        />
        <ZeliosSandboxModal
          isOpen={openModal === "sandbox"}
          baseHero={hero}
          onClose={() => setOpenModal(null)}
          onLaunch={startSandbox}
        />
        <ZeliosProgressionModal
          isOpen={openModal === "progression"}
          hero={hero}
          onClose={() => setOpenModal(null)}
          onUpdateHero={(h) => void persistHero(h)}
        />
        <ZeliosMultiplayerModal
          isOpen={openModal === "multiplayer"}
          onClose={() => setOpenModal(null)}
        />
        </div>
      </div>
    );
  }

  // =========================================================================
  // VISTA 2: COMBATE TÁCTICO 7×7 (TABLERO ESTABLE SIN SALTOS)
  // =========================================================================
  const petCheck = activeUnit ? canUsePet(activeUnit) : { ok: false };
  const skill0Check = activeUnit ? canUseSkill(activeUnit, 0) : { ok: false };
  const skill1Check = activeUnit ? canUseSkill(activeUnit, 1) : { ok: false };
  const itemsAvailable = match.consumables.some((c) => c.qty > 0) && match.itemsUsedCount < match.maxItemsPerBattle;

  return (
    <div className="flex h-full min-h-0 w-full flex-col gap-2 overflow-hidden px-3 py-2 text-slate-100">
      {/* HUD superior de altura fija (evita saltos del tablero) */}
      <div className="flex min-h-[54px] shrink-0 flex-wrap items-center justify-between gap-2 rounded-2xl border border-cyan-500/25 bg-[#071020]/95 px-3 py-2 lg:flex-nowrap">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setMatch(null);
              setSelectedChapter(null);
              setRewardResult(null);
            }}
            className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-cyan-400/40"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Capítulos
          </button>
          <div className="min-w-0">
            <div className="truncate text-xs font-bold text-white sm:text-sm">
              {match.chapterTitle}
            </div>
            <div className="text-[10px] text-cyan-300">
              Ronda {match.roundNumber} · Turno {match.turnNumber} ·{" "}
              {activeUnit ? activeUnit.name : "—"}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              const firstEnemy = match.units.find((u) => u.alive && u.team === "imperio");
              setInspectedUnitId(firstEnemy?.id || activeUnit?.id || null);
            }}
            className="inline-flex items-center gap-1 rounded-xl border border-cyan-400/40 bg-cyan-500/15 px-2.5 py-1.5 text-[11px] font-bold text-cyan-200 transition hover:bg-cyan-500/25"
            title="Escáner de Dax: ver fortalezas, debilidades y habilidades [X]"
          >
            <ScanSearch className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Escáner</span>
          </button>

          <button
            type="button"
            onClick={() => setAutoPlay((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition ${
              autoPlay
                ? "border-cyan-400 bg-cyan-500/25 text-cyan-200"
                : "border-white/10 bg-white/5 text-slate-300 hover:bg-white/10"
            }`}
            title="Activar/desactivar IA automática para aliados"
          >
            <Bot className="h-3.5 w-3.5" /> Auto {autoPlay ? "ON" : "OFF"}
          </button>

          <button
            type="button"
            onClick={() => {
              setTurnTimerEnabled((v) => !v);
              setTimeLeft(turnTimerSec);
            }}
            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition ${
              turnTimerEnabled
                ? "border-amber-400 bg-amber-500/20 text-amber-200"
                : "border-white/10 bg-white/5 text-slate-300 hover:bg-white/10"
            }`}
            title="Temporizador opcional de turno"
          >
            <Clock className="h-3.5 w-3.5" />
            {turnTimerEnabled ? `${timeLeft}s` : "Timer"}
          </button>

          {turnTimerEnabled && (
            <select
              value={turnTimerSec}
              onChange={(e) => {
                const v = Number(e.target.value);
                setTurnTimerSec(v);
                setTimeLeft(v);
              }}
              className="rounded-lg border border-white/10 bg-[#0b162a] px-1.5 py-1 text-[10px] text-slate-200"
            >
              <option value={15}>15s</option>
              <option value={30}>30s</option>
              <option value={45}>45s</option>
              <option value={60}>60s</option>
            </select>
          )}

          <button
            type="button"
            onClick={toggleMusic}
            className={`inline-flex items-center gap-1 rounded-xl border p-1.5 transition ${
              musicNeedsTap
                ? "animate-pulse border-amber-400/70 bg-amber-500/20 px-2 text-[10px] font-bold text-amber-200"
                : musicEnabled
                  ? "border-cyan-400/45 bg-cyan-500/15 text-cyan-300"
                  : "border-white/10 bg-white/5 text-slate-400"
            }`}
            title={
              musicNeedsTap
                ? "Toca para activar la música"
                : musicEnabled
                  ? "Silenciar música"
                  : "Activar música"
            }
          >
            <Music className="h-4 w-4" />
            {musicNeedsTap && <span className="hidden sm:inline">Activar</span>}
            {!musicNeedsTap && musicEnabled && musicState.playing && (
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
            )}
          </button>

          <button
            type="button"
            onClick={toggleSfx}
            className="rounded-xl border border-white/10 bg-white/5 p-1.5 text-slate-200 hover:bg-white/10"
            title={soundEnabled ? "Silenciar efectos SFX" : "Activar efectos SFX"}
          >
            {soundEnabled ? <Volume2 className="h-4 w-4 text-cyan-300" /> : <VolumeX className="h-4 w-4 text-slate-400" />}
          </button>
        </div>
      </div>

      {/* Orden de turnos por Velocidad (altura fija min-h-[68px]) */}
      <div className="flex min-h-[68px] shrink-0 items-center gap-2 overflow-x-auto rounded-2xl border border-white/10 bg-[#050b16]/90 px-2.5 py-1.5">
        {match.turnOrder.map((id, orderIdx) => {
          const u = match.units.find((x) => x.id === id);
          if (!u) return null;
          const isAct = u.id === match.activeUnitId && u.alive && match.phase === "active";
          return (
            <button
              key={u.id}
              type="button"
              onClick={() => setInspectedUnitId(u.id)}
              title={`Inspeccionar a ${u.name} (debilidades y habilidades)`}
              className={`flex min-w-[132px] shrink-0 items-center gap-2 rounded-xl border px-2 py-1.5 text-left transition hover:brightness-110 ${
                !u.alive
                  ? "border-white/5 bg-white/5 opacity-35"
                  : isAct
                    ? u.team === "zelios"
                      ? "border-cyan-400 bg-cyan-500/20 shadow-[0_0_12px_rgba(34,211,238,0.25)]"
                      : "border-rose-400 bg-rose-500/20"
                    : "border-white/10 bg-white/5"
              }`}
            >
              <ElementIcon element={u.element} size={22} className="border border-white/15" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate text-[10px] font-bold text-white">{u.name}</span>
                  <span className="shrink-0 font-mono text-[8px] font-black text-amber-300">
                    {orderIdx + 1}°
                  </span>
                </div>
                <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-black/50">
                  <div
                    className={`h-full ${u.team === "zelios" ? "bg-cyan-400" : "bg-rose-400"}`}
                    style={{ width: `${Math.max(0, Math.round((u.hp / u.maxHp) * 100))}%` }}
                  />
                </div>
                <div className="mt-0.5 flex justify-between font-mono text-[9px] text-slate-300">
                  <span>{u.hp} HP</span>
                  <span className="text-cyan-300">VEL:{u.spd}</span>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Banner de Posicionamiento Inicial (antes del Turno 1) */}
      {match.phase === "setup" && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-2xl border border-cyan-400/50 bg-gradient-to-r from-cyan-950/80 via-[#0b1830] to-violet-950/70 px-3 py-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-black uppercase tracking-wider text-cyan-200">
              Posicionamiento Inicial
            </span>
            <span className="text-slate-300">Elige unidad y haz clic en una casilla cian:</span>
            {match.units
              .filter((u) => u.team === "zelios")
              .map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => setSetupUnitId(u.id)}
                  className={`rounded-xl border px-2.5 py-1 text-[11px] font-bold ${
                    setupUnitId === u.id
                      ? "border-cyan-300 bg-cyan-500/30 text-white"
                      : "border-white/15 bg-white/5 text-slate-300"
                  }`}
                >
                  {u.glyph} {u.name}
                </button>
              ))}
          </div>
          <button
            type="button"
            onClick={() => executeAction({ type: "start_battle" })}
            className="rounded-xl bg-gradient-to-r from-cyan-400 to-sky-400 px-4 py-2 text-xs font-black uppercase tracking-wider text-black hover:brightness-110"
          >
            ¡Iniciar Combate! [Espacio]
          </button>
        </div>
      )}

      {/* Área principal: Tablero 7×7 + registro táctico lateral */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-2 lg:grid-cols-[1fr_240px]">
        <div className="relative min-h-[290px]">
          <ZeliosCanvas
            state={match}
            mode={mode}
            reachableMoves={reachableMoves}
            rangeFootprint={rangeFootprint}
            blockedLoSTiles={blockedLoSTiles}
            targetTiles={targetTiles}
            hoveredTile={hoveredTile}
            preview={preview}
            onHoverTile={setHoveredTile}
            onSelectTile={handleSelectTile}
          />

          {/* Overlay de Victoria (apantallante con RNG, barra EXP y detalle de ítems) */}
          {match.phase === "victory" && showOutcomeModal && rewardResult && !match.isSandbox && (
            <ZeliosVictoryModal
              chapterTitle={match.chapterTitle}
              rewards={rewardResult}
              hero={hero}
              soundEnabled={soundEnabled}
              firstWinBonusApplied={victoryMeta.firstWinBonus}
              questsAdvanced={victoryMeta.questsAdvanced}
              onEquipItem={(item) => {
                const eq = { ...((hero.equipped as Record<string, unknown>) || {}) };
                const prevEquipped = eq[item.type] as Record<string, unknown> | undefined;
                eq[item.type] = item;
                const inv = (Array.isArray(hero.inventory) ? hero.inventory : []).filter(
                  (i: Record<string, unknown>) => i.id !== item.id
                );
                if (prevEquipped && prevEquipped.id !== item.id) {
                  inv.unshift(prevEquipped);
                }
                void persistHero({ ...hero, equipped: eq, inventory: inv });
              }}
              onOpenWorkshop={() => {
                setMatch(null);
                setSelectedChapter(null);
                setRewardResult(null);
                setShowOutcomeModal(false);
                setOpenModal("workshop-upgrade");
              }}
              onRetry={() => selectedChapter && startChapter(selectedChapter)}
              onCloseToChapters={() => {
                setMatch(null);
                setSelectedChapter(null);
                setRewardResult(null);
                setShowOutcomeModal(false);
              }}
              nextChapterTitle={
                selectedChapter
                  ? ZELIOS_CHAPTERS.find((c) => c.number === selectedChapter.number + 1)?.title || null
                  : null
              }
              onNextChapter={
                selectedChapter
                  ? () => {
                      const next = ZELIOS_CHAPTERS.find(
                        (c) => c.number === selectedChapter.number + 1
                      );
                      if (next) startChapter(next);
                    }
                  : undefined
              }
            />
          )}

          {/* Overlay de Derrota o Victoria de Laboratorio (tras pausa dramática de KO) */}
          {showOutcomeModal &&
            (match.phase === "defeat" || (match.phase === "victory" && match.isSandbox)) && (
              <div className="absolute inset-0 z-20 flex items-center justify-center rounded-2xl bg-[#02060e]/85 p-4 backdrop-blur-sm">
                <div className="w-full max-w-md rounded-3xl border border-cyan-400/40 bg-[#081326] p-6 text-center shadow-2xl">
                  <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-400/40 bg-amber-500/15">
                    {match.phase === "victory" ? (
                      <Trophy className="h-7 w-7 text-amber-300" />
                    ) : (
                      <Shield className="h-7 w-7 text-rose-400" />
                    )}
                  </div>
                  <h3 className="text-2xl font-black uppercase tracking-wide text-white">
                    {match.phase === "victory" ? "¡Prueba Completada!" : "Derrota Táctica"}
                  </h3>
                  <p className="mt-1 text-xs text-slate-300">
                    {match.phase === "victory"
                      ? "Simulación de Laboratorio finalizada (no altera tu progreso real)."
                      : "El escuadrón ha sido superado. Ajusta tu equipo o estrategia e inténtalo de nuevo."}
                  </p>

                  <div className="mt-5 flex flex-wrap justify-center gap-2">
                    {selectedChapter && (
                      <button
                        type="button"
                        onClick={() => startChapter(selectedChapter)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/15"
                      >
                        <RotateCcw className="h-3.5 w-3.5" /> Reintentar
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setMatch(null);
                        setSelectedChapter(null);
                        setRewardResult(null);
                        setShowOutcomeModal(false);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-sky-500 px-4 py-2.5 text-xs font-extrabold text-black hover:brightness-110"
                    >
                      Capítulos <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            )}
        </div>

        {/* Bitácora compacta (oculta en móvil muy pequeño) */}
        <div className="hidden flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#050b16]/90 p-2.5 lg:flex">
          <div className="mb-2 flex items-center justify-between text-[10px] font-bold uppercase tracking-widest text-cyan-300">
            <span>Registro Táctico</span>
            <span className="text-slate-400">Ítems {match.itemsUsedCount}/{match.maxItemsPerBattle}</span>
          </div>
          <div className="slim-scroll flex-1 space-y-1.5 overflow-y-auto pr-1 text-[11px]">
            {match.log.map((entry) => (
              <div
                key={entry.seq}
                className={`rounded-lg border px-2 py-1 leading-snug ${
                  entry.tone === "damage"
                    ? "border-rose-500/25 bg-rose-500/10 text-rose-100"
                    : entry.tone === "heal"
                      ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-100"
                      : entry.tone === "shield"
                        ? "border-sky-500/25 bg-sky-500/10 text-sky-100"
                        : entry.tone === "astral"
                          ? "border-cyan-500/30 bg-cyan-500/10 text-cyan-100"
                          : entry.tone === "ko"
                            ? "border-amber-500/40 bg-amber-500/15 text-amber-100"
                            : "border-white/5 bg-white/5 text-slate-300"
                }`}
              >
                <span className="mr-1 font-mono text-[9px] text-slate-400">T{entry.turn}</span>
                {entry.message}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Barra fija de previsualización (evita cualquier salto al pasar el mouse) */}
      <div className="flex h-6 shrink-0 items-center justify-center rounded-xl border border-white/5 bg-[#050b16]/90 px-3 text-[11px] font-semibold text-slate-200">
        {preview ? (
          <span className="flex items-center gap-2 truncate">
            {preview.estimatedDamage !== undefined && (
              <span className="text-rose-300">Daño est.: ~{preview.estimatedDamage}</span>
            )}
            {preview.estimatedHeal ? (
              <span className="text-emerald-300">Cura: +{preview.estimatedHeal} HP</span>
            ) : null}
            {preview.estimatedShield ? (
              <span className="text-sky-300">Escudo: +{preview.estimatedShield}</span>
            ) : null}
            {preview.resonanceBonus && <span className="text-cyan-300">· Resonancia Zodia</span>}
            {preview.elementalAdvantage === "super" && (
              <span className="text-amber-300">· ¡Ventaja Elemental!</span>
            )}
            {preview.elementalAdvantage === "resist" && (
              <span className="text-slate-400">· Resistido</span>
            )}
          </span>
        ) : (
          <span className="truncate text-slate-400">
            {isPlayerControlledTurn && activeUnit
              ? hoveredTile &&
                blockedLoSTiles.some((p) => p.x === hoveredTile.x && p.y === hoveredTile.y)
                ? "✕ Sin línea de visión (un obstáculo o unidad bloquea el tiro)"
                : mode === "attack"
                  ? `${activeUnit.basicAttackName} · ${formatDamageCategory(activeUnit.basicAttackType)} · Alc. 1–${activeUnit.basicAttackRange} · 0 Zodia · Requiere LdV`
                  : mode.startsWith("skill-")
                    ? (() => {
                        const sIdx = Number(mode.replace("skill-", "")) || 0;
                        const sk = activeUnit.skills[sIdx];
                        return sk
                          ? `${sk.name} · ${formatDamageCategory(sk.damageType)} · Alc. ${sk.minRange}–${sk.maxRange} · ${sk.pulsoCost} Zodia · ${
                              sk.requiresLoS === false ? "Ignora LdV" : "Requiere LdV"
                            } · ${sk.description}`
                          : "";
                      })()
                    : mode === "pet" && activeUnit.petSkill
                      ? `${activeUnit.petSkill.emoji} ${activeUnit.petSkill.name} · ${activeUnit.petSkill.description}`
                      : getMoveTacklePenalty(match, activeUnit) > 0
                        ? `⚠ Placado (-1 PM extra al huir) · Zodia ${activeUnit.pulso}/${activeUnit.maxPulso} (+${activeUnit.zodiaRegen ?? 1}/t)`
                        : `Turno de ${activeUnit.name} (${ELEMENT_ICON[activeUnit.element]} ${activeUnit.element}) · ${activeUnit.deriva} PM · Zodia ${activeUnit.pulso}/${activeUnit.maxPulso} (+${activeUnit.zodiaRegen ?? 1}/t)`
              : autoPlay
                ? "Auto-Batalla activa…"
                : "Turno del Imperio…"}
          </span>
        )}
      </div>

      {/* Cajón rápido de consumibles compartidos de Chronicles */}
      {showItemBar && isPlayerControlledTurn && activeUnit && (
        <div className="flex shrink-0 flex-wrap items-center gap-2 rounded-2xl border border-emerald-400/30 bg-[#071521] p-2">
          {match.consumables.map((slot) => (
            <button
              key={slot.id}
              type="button"
              disabled={slot.qty <= 0 || match.itemsUsedCount >= match.maxItemsPerBattle}
              onClick={() => executeAction({ type: "item", unitId: activeUnit.id, itemId: slot.id })}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/30 bg-emerald-500/15 px-3 py-1.5 text-xs font-bold text-emerald-100 disabled:opacity-40"
            >
              <span>{slot.emoji}</span>
              <span>{slot.name}</span>
              <span className="font-mono text-[10px] text-emerald-300">x{slot.qty}</span>
            </button>
          ))}
        </div>
      )}

      {/* Botonera táctica grande y cómoda (estilo Arena mejorado) */}
      <div className="grid shrink-0 grid-cols-4 gap-1.5 sm:grid-cols-7">
        <button
          type="button"
          disabled={!isPlayerControlledTurn || !activeUnit || activeUnit.deriva <= 0}
          onClick={() => setMode("move")}
          className={`flex min-h-[64px] flex-col items-center justify-center rounded-2xl border px-2 text-center transition disabled:opacity-40 sm:min-h-[72px] ${
            mode === "move"
              ? "border-cyan-400 bg-cyan-500/25 text-white"
              : "border-white/10 bg-[#071120] text-slate-200 hover:border-cyan-400/40"
          }`}
        >
          <Footprints className="h-4 w-4 text-cyan-300" />
          <span className="mt-1 text-[11px] font-bold">Mover</span>
          <span className="font-mono text-[9px] text-slate-400">
            {activeUnit ? `${activeUnit.deriva} PM [M]` : "—"}
          </span>
        </button>

        <button
          type="button"
          disabled={!isPlayerControlledTurn || !activeUnit || activeUnit.basicAttackUsed}
          onClick={() => setMode("attack")}
          className={`flex min-h-[64px] flex-col items-center justify-center rounded-2xl border px-2 text-center transition disabled:opacity-40 sm:min-h-[72px] ${
            mode === "attack"
              ? "border-rose-400 bg-rose-500/25 text-white"
              : "border-white/10 bg-[#071120] text-slate-200 hover:border-rose-400/40"
          }`}
        >
          <Sword className="h-4 w-4 text-rose-300" />
          <span className="mt-1 text-[11px] font-bold">Atacar</span>
          <span className="font-mono text-[9px] text-slate-400">
            {activeUnit ? `Alc.${activeUnit.basicAttackRange} [A]` : "0P [A]"}
          </span>
        </button>

        <button
          type="button"
          disabled={!isPlayerControlledTurn || !skill0Check.ok}
          onClick={() => setMode("skill-0")}
          className={`flex min-h-[64px] flex-col items-center justify-center rounded-2xl border px-2 text-center transition disabled:opacity-40 sm:min-h-[72px] ${
            mode === "skill-0"
              ? "border-sky-400 bg-sky-500/25 text-white"
              : `${activeUnit ? ELEMENT_BORDER[activeUnit.element] : "border-white/10"} bg-[#071120] text-slate-200 hover:border-sky-400/60`
          }`}
        >
          {activeUnit ? (
            <ElementIcon element={activeUnit.element} size={18} />
          ) : (
            <span className="text-sm">⚡</span>
          )}
          <span className="mt-0.5 max-w-full truncate text-[11px] font-bold">
            {activeUnit?.skills[0]?.shortLabel || "Skill 1"}
          </span>
          <span className="font-mono text-[9px] text-slate-400">
            {activeUnit?.skills[0]?.pulsoCost || 0}Z [1]
          </span>
        </button>

        <button
          type="button"
          disabled={!isPlayerControlledTurn || !skill1Check.ok}
          onClick={() => setMode("skill-1")}
          className={`flex min-h-[64px] flex-col items-center justify-center rounded-2xl border px-2 text-center transition disabled:opacity-40 sm:min-h-[72px] ${
            mode === "skill-1"
              ? "border-indigo-400 bg-indigo-500/25 text-white"
              : `${activeUnit ? ELEMENT_BORDER[activeUnit.element] : "border-white/10"} bg-[#071120] text-slate-200 hover:border-indigo-400/60`
          }`}
        >
          {activeUnit ? (
            <ElementIcon element={activeUnit.element} size={18} />
          ) : (
            <span className="text-sm">⚔</span>
          )}
          <span className="mt-0.5 max-w-full truncate text-[11px] font-bold">
            {activeUnit?.skills[1]?.shortLabel || "Skill 2"}
          </span>
          <span className="font-mono text-[9px] text-slate-400">
            {activeUnit?.skills[1]?.pulsoCost || 0}Z [2]
          </span>
        </button>

        {activeUnit?.skills[2] && (
          <button
            type="button"
            disabled={!isPlayerControlledTurn || !canUseSkill(activeUnit, 2).ok}
            onClick={() => setMode("skill-2")}
            className={`flex min-h-[64px] flex-col items-center justify-center rounded-2xl border px-2 text-center transition disabled:opacity-40 sm:min-h-[72px] ${
              mode === "skill-2"
                ? "border-cyan-400 bg-cyan-500/25 text-white"
                : `${ELEMENT_BORDER[activeUnit.element]} bg-[#071120] text-slate-200 hover:border-cyan-400/60`
            }`}
          >
            <ElementIcon element={activeUnit.element} size={18} />
            <span className="mt-0.5 max-w-full truncate text-[11px] font-bold">
              {activeUnit.skills[2].shortLabel}
            </span>
            <span className="font-mono text-[9px] text-slate-400">
              {activeUnit.skills[2].pulsoCost}Z [3]
            </span>
          </button>
        )}

        {activeUnit?.skills[3] && (
          <button
            type="button"
            disabled={!isPlayerControlledTurn || !canUseSkill(activeUnit, 3).ok}
            onClick={() => setMode("skill-3")}
            className={`flex min-h-[64px] flex-col items-center justify-center rounded-2xl border px-2 text-center transition disabled:opacity-40 sm:min-h-[72px] ${
              mode === "skill-3"
                ? "border-amber-400 bg-amber-500/25 text-white"
                : `${ELEMENT_BORDER[activeUnit.element]} bg-[#071120] text-slate-200 hover:border-amber-400/60`
            }`}
          >
            <ElementIcon element={activeUnit.element} size={18} />
            <span className="mt-0.5 max-w-full truncate text-[11px] font-bold">
              {activeUnit.skills[3].shortLabel}
            </span>
            <span className="font-mono text-[9px] text-slate-400">
              {activeUnit.skills[3].pulsoCost}Z [4]
            </span>
          </button>
        )}

        <button
          type="button"
          disabled={!isPlayerControlledTurn || !petCheck.ok}
          onClick={() => setMode("pet")}
          className={`flex min-h-[64px] flex-col items-center justify-center rounded-2xl border px-2 text-center transition disabled:opacity-40 sm:min-h-[72px] ${
            mode === "pet"
              ? "border-violet-400 bg-violet-500/25 text-white"
              : "border-white/10 bg-[#071120] text-slate-200 hover:border-violet-400/40"
          }`}
        >
          <PawPrint className="h-4 w-4 text-violet-300" />
          <span className="mt-1 text-[11px] font-bold">Mascota</span>
          <span className="font-mono text-[9px] text-slate-400">
            {activeUnit?.petSkill ? `T:${activeUnit.petSkill.tensionCost} [P]` : "—"}
          </span>
        </button>

        <button
          type="button"
          disabled={!isPlayerControlledTurn || !itemsAvailable}
          onClick={() => setShowItemBar((v) => !v)}
          className={`flex min-h-[64px] flex-col items-center justify-center rounded-2xl border px-2 text-center transition disabled:opacity-40 sm:min-h-[72px] ${
            showItemBar
              ? "border-emerald-400 bg-emerald-500/25 text-white"
              : "border-white/10 bg-[#071120] text-slate-200 hover:border-emerald-400/40"
          }`}
        >
          <FlaskConical className="h-4 w-4 text-emerald-300" />
          <span className="mt-1 text-[11px] font-bold">Ítem</span>
          <span className="font-mono text-[9px] text-slate-400">
            {match.maxItemsPerBattle - match.itemsUsedCount} [I]
          </span>
        </button>

        <button
          type="button"
          disabled={!isPlayerControlledTurn || !activeUnit}
          onClick={() =>
            activeUnit && executeAction({ type: "end_turn", unitId: activeUnit.id })
          }
          className="col-span-2 flex min-h-[64px] flex-col items-center justify-center rounded-2xl border border-amber-400/40 bg-amber-500/15 px-2 text-center text-amber-100 transition hover:bg-amber-500/25 disabled:opacity-40 sm:col-span-1 sm:min-h-[72px]"
        >
          <SkipForward className="h-4 w-4 text-amber-300" />
          <span className="mt-1 text-[11px] font-bold">Pasar</span>
          <span className="font-mono text-[9px] text-amber-200/80">[Espacio]</span>
        </button>
      </div>

      {/* Inspector de unidad y Escáner de Dax */}
      <ZeliosUnitInspector
        unit={inspectedUnit}
        activeUnit={activeUnit}
        onClose={() => setInspectedUnitId(null)}
      />
    </div>
  );
}
