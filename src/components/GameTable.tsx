import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  Bell,
  BookOpen,
  Check,
  Lock,
  Maximize2,
  Menu,
  MessageSquare,
  Minimize2,
  Music,
  RefreshCw,
  Send,
  Settings,
  Sparkles,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type {
  Card,
  GameSettings,
  HandResult,
  JarimehExchangeState,
  JarimehPrivateReceipt,
  JarimehTransferTask,
  OnlineClientGameView,
  OnlineConnectionState,
  OnlineRoomView,
  PlayerCount,
  PlayerSeat,
  RoundPhase,
  SavedMatchState,
  Suit,
  ThreePlayerMode,
  TrickCard,
} from '../game/types';
import {
  applyBlackJokerKotResult,
  checkBlackJokerKotViolation,
  chooseBot2PDiscard,
  chooseBot2PDrawKeep,
  chooseBotCard,
  chooseBotHokm,
  chooseBotJarimehGiveCard,
  createDeckForCount,
  createSeatRecord,
  deal2PlayerInitial5,
  deal3PlayerBatches,
  deal6PlayerBatches,
  dealHandBatches,
  detectTrickVoids,
  evaluateHandEndForCount,
  generateHakemDealSequenceForCount,
  get3PJarimehQuotas,
  get3PJarimehRoles,
  getInteractiveLegalCards,
  getJarimehMatchWinner,
  getLegalJarimehReturnCards,
  getNextSeatForCount,
  getSeatsForCount,
  getTeamForSeat,
  getTrickLedSuit,
  getTrickWinner,
  isBlackJoker,
  JARIMEH_MAX_PENALTY,
  JARIMEH_ROLE_LABELS_FA,
  shuffleDeck,
  sortHand,
  SUIT_NAMES_FA,
  TARGET_MATCH_SCORE,
  wouldBlackJokerTriggerKot,
} from '../game/hokmEngine';
import { pickFivePlayerNames, pickThreePlayerNames } from '../game/persianNames';
import {
  clearSavedMatch,
  getSpeedMultipliers,
  saveMatchState,
} from '../utils/storage';
import { soundFx } from '../utils/soundFx';
import { onlineClient } from '../utils/onlineClient';
import { getThemePalette } from '../utils/themeStyles';
import { CarpetSurface } from './CarpetSurface';
import { ConfettiBurst } from './ConfettiBurst';
import { PlayingCard, SuitGlyph } from './PlayingCard';

interface GameTableProps {
  settings: GameSettings;
  playerCount: PlayerCount;
  threePlayerMode?: ThreePlayerMode;
  initialSavedMatch: SavedMatchState | null;
  initialOnlineRoom?: OnlineRoomView | null;
  unreadAnnouncementCount?: number;
  onExitToMenu: () => void;
  onOpenSettings: () => void;
  onOpenRules?: () => void;
  onOpenNotifications?: () => void;
  onToggleMusic: () => void;
  onToggleSfx: () => void;
}

interface FlyingDealCard {
  id: string;
  targetSeat: PlayerSeat;
  card?: Card;
  faceDown: boolean;
}

const DEAL_TARGET_OFFSETS: Record<
  PlayerSeat,
  { x: number; y: number; rotate: number }
> = {
  bottom: { x: 0, y: 195, rotate: 0 },
  right: { x: 145, y: -10, rotate: 90 },
  top: { x: 0, y: -195, rotate: 180 },
  left: { x: -145, y: -10, rotate: -90 },
  bottomRight: { x: 138, y: 80, rotate: 60 },
  topRight: { x: 138, y: -85, rotate: 120 },
  topLeft: { x: -138, y: -85, rotate: -120 },
  bottomLeft: { x: -138, y: 80, rotate: -60 },
};

const PLAYER_COUNT_LABEL: Record<PlayerCount, string> = {
  2: '۲ نفره',
  3: '۳ نفره',
  4: '۴ نفره',
  6: '۶ نفره جوکر',
};

function initPlayerNamesForCount(): Record<PlayerSeat, string> {
  const picked3 = pickThreePlayerNames();
  const picked5 = pickFivePlayerNames();
  return {
    bottom: 'شما',
    top: picked5.top,
    right: picked3.right,
    left: picked3.left,
    bottomRight: picked5.bottomRight,
    topRight: picked5.topRight,
    topLeft: picked5.topLeft,
    bottomLeft: picked5.bottomLeft,
  };
}

const CrownBadge: React.FC<{ className?: string }> = React.memo(
  ({ className = 'w-4 h-4' }) => (
    <svg
      viewBox="0 0 24 20"
      className={`fill-amber-400 shrink-0 drop-shadow ${className}`}
      aria-label="حاکم"
    >
      <path d="M2 16L1 5L7.5 10L12 2L16.5 10L23 5L22 16H2ZM3 18H21V20H3V18Z" />
    </svg>
  )
);

const TrickPileStacks: React.FC<{
  count: number;
  cardBackId: string;
  align: 'left' | 'right';
}> = React.memo(({ count, cardBackId, align }) => {
  if (count <= 0) return null;
  return (
    <div
      className={`flex items-center gap-1.5 ${
        align === 'left' ? 'flex-row' : 'flex-row-reverse'
      }`}
      aria-label={`${count} دست برده`}
      data-testid={`trick-stacks-${align}`}
    >
      <div className="flex items-center" dir="ltr">
        {Array.from({ length: count }).map((_, idx) => {
          const tilt = (idx - (count - 1) / 2) * 3.2;
          return (
            <motion.div
              key={idx}
              initial={{ scale: 0.65, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 360, damping: 24 }}
              className="relative w-7 h-10 sm:w-9 sm:h-13 rounded-[4px] shadow-[0_4px_10px_rgba(0,0,0,0.65)]"
              style={{
                marginLeft: idx === 0 ? 0 : '-14px',
                transform: `rotate(${tilt}deg)`,
                zIndex: idx + 1,
              }}
            >
              <div className="absolute inset-0 translate-x-[1.5px] -translate-y-[1.5px] opacity-85">
                <PlayingCard
                  faceDown
                  cardBackId={cardBackId}
                  size="xs"
                  className="!w-7 !h-10 sm:!w-9 sm:!h-13"
                />
              </div>
              <PlayingCard
                faceDown
                cardBackId={cardBackId}
                size="xs"
                className="!w-7 !h-10 sm:!w-9 sm:!h-13 relative z-10"
              />
            </motion.div>
          );
        })}
      </div>
      <span className="px-2 py-0.5 rounded-full bg-black/75 border border-amber-300/60 text-amber-200 font-display font-extrabold text-[11px] sm:text-xs tabular-nums shadow-md">
        ×{count}
      </span>
    </div>
  );
});

function createDummyHand(count: number, seedPrefix: string): Card[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `${seedPrefix}_${idx}`,
    suit: 'spades',
    rank: '2',
  }));
}

export const GameTable: React.FC<GameTableProps> = ({
  settings,
  playerCount: propPlayerCount,
  threePlayerMode: propThreePlayerMode = 'normal',
  initialSavedMatch,
  initialOnlineRoom = null,
  unreadAnnouncementCount = 0,
  onExitToMenu,
  onOpenSettings,
  onOpenRules,
  onOpenNotifications,
  onToggleMusic,
  onToggleSfx,
}) => {
  const isOnline = Boolean(initialOnlineRoom);
  const [onlineRoom, setOnlineRoom] = useState<OnlineRoomView | null>(initialOnlineRoom);
  const effectiveCount: PlayerCount =
    onlineRoom?.playerCount ?? initialSavedMatch?.playerCount ?? propPlayerCount;
  const effectiveThreePlayerMode: ThreePlayerMode =
    effectiveCount === 3
      ? onlineRoom?.threePlayerMode ??
        initialSavedMatch?.threePlayerMode ??
        propThreePlayerMode
      : 'normal';
  const isJarimeh3P = effectiveCount === 3 && effectiveThreePlayerMode === 'jarimeh';
  const activeSeats = useMemo(() => getSeatsForCount(effectiveCount), [effectiveCount]);
  const palette = useMemo(
    () => getThemePalette(settings.themeColor),
    [settings.themeColor]
  );

  // Offline local state
  const [playerNames, setPlayerNames] = useState<Record<PlayerSeat, string>>(() => {
    if (initialSavedMatch?.playerNames) {
      return { ...initPlayerNamesForCount(), ...initialSavedMatch.playerNames };
    }
    return initPlayerNamesForCount();
  });

  const [usScore, setUsScore] = useState<number>(initialSavedMatch?.usScore ?? 0);
  const [themScore, setThemScore] = useState<number>(initialSavedMatch?.themScore ?? 0);
  const [seatScores, setSeatScores] = useState<Record<PlayerSeat, number>>(
    initialSavedMatch?.seatScores
      ? { ...createSeatRecord(0), ...initialSavedMatch.seatScores }
      : createSeatRecord(0)
  );
  const [handNumber, setHandNumber] = useState<number>(initialSavedMatch?.handNumber ?? 1);
  const [hakem, setHakem] = useState<PlayerSeat>(initialSavedMatch?.hakem ?? 'bottom');
  const [hokm, setHokm] = useState<Suit | null>(initialSavedMatch?.hokm ?? null);
  const [phase, setPhase] = useState<RoundPhase>(
    initialSavedMatch?.phase ?? 'DEALING_HAKEM'
  );
  const [currentTurn, setCurrentTurn] = useState<PlayerSeat>(
    initialSavedMatch?.currentTurn ?? 'bottom'
  );
  const [hands, setHands] = useState<Record<PlayerSeat, Card[]>>(
    initialSavedMatch?.hands
      ? { ...createSeatRecord<Card[]>(() => []), ...initialSavedMatch.hands }
      : createSeatRecord<Card[]>(() => [])
  );
  const [currentTrick, setCurrentTrick] = useState<TrickCard[]>(
    initialSavedMatch?.currentTrick ?? []
  );
  const [playedCards, setPlayedCards] = useState<Card[]>(
    initialSavedMatch?.playedCards ?? []
  );
  const [usTricks, setUsTricks] = useState<number>(initialSavedMatch?.usTricks ?? 0);
  const [themTricks, setThemTricks] = useState<number>(
    initialSavedMatch?.themTricks ?? 0
  );
  const [seatTricks, setSeatTricks] = useState<Record<PlayerSeat, number>>(
    initialSavedMatch?.seatTricks
      ? { ...createSeatRecord(0), ...initialSavedMatch.seatTricks }
      : createSeatRecord(0)
  );
  const [voidSuits, setVoidSuits] = useState<Record<PlayerSeat, Suit[]>>(() =>
    createSeatRecord<Suit[]>(() => [])
  );
  const [hakemRevealCards, setHakemRevealCards] = useState<
    Partial<Record<PlayerSeat, Card>>
  >({});
  const [flyingDealCards, setFlyingDealCards] = useState<FlyingDealCard[]>([]);
  const [handResult, setHandResult] = useState<HandResult | null>(null);
  const [pendingJokerKotConfirm, setPendingJokerKotConfirm] = useState<{
    card: Card;
    reason: 'joker_black_lead' | 'joker_black_early' | 'joker_black_foul';
  } | null>(null);

  // 2-Player Discard & Draw State (Offline)
  const [selectedDiscardIds, setSelectedDiscardIds] = useState<string[]>([]);
  const [discardedSeats2P, setDiscardedSeats2P] = useState<PlayerSeat[]>(
    initialSavedMatch?.discarded2PSeats ?? []
  );
  const [drawDeck2P, setDrawDeck2P] = useState<Card[]>(
    initialSavedMatch?.drawDeck2P ?? []
  );
  const [drawTurnSeat2P, setDrawTurnSeat2P] = useState<PlayerSeat | null>(
    initialSavedMatch?.drawTurnSeat2P ?? null
  );
  const [pendingDrawCard2P, setPendingDrawCard2P] = useState<Card | null>(
    initialSavedMatch?.pendingDrawCard2P ?? null
  );
  const [pendingDrawCanDiscard2P, setPendingDrawCanDiscard2P] = useState<boolean>(
    initialSavedMatch?.pendingDrawCanDiscard2P ?? false
  );

  // 3-Player Jarimeh Private Penalty Card Exchange State (Offline)
  const [pendingJarimehTransfers, setPendingJarimehTransfers] = useState<JarimehTransferTask[]>(
    initialSavedMatch?.pendingJarimehTransfers ?? []
  );
  const [jarimehExchange, setJarimehExchange] = useState<JarimehExchangeState | null>(
    initialSavedMatch?.jarimehExchange ?? null
  );
  const [selectedExchangeCardId, setSelectedExchangeCardId] = useState<string | null>(null);
  const [offlineJarimehReceipt, setOfflineJarimehReceipt] =
    useState<JarimehPrivateReceipt | null>(null);

  const [isPaused, setIsPaused] = useState(false);
  const [connState, setConnState] = useState<OnlineConnectionState>(() =>
    onlineClient.getConnectionState()
  );
  const [chatOpen, setChatOpen] = useState(false);
  const [chatDraft, setChatDraft] = useState('');
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [chatPreviewToast, setChatPreviewToast] = useState<{
    id: string;
    senderName: string;
    text: string;
  } | null>(null);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() =>
    typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false
  );
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [winningTrickSeat, setWinningTrickSeat] = useState<PlayerSeat | null>(null);
  const [confettiTrigger, setConfettiTrigger] = useState(0);
  const [confettiMode, setConfettiMode] = useState<'trick' | 'celebration'>('trick');

  const dealt4Ref = useRef<ReturnType<typeof dealHandBatches> | null>(null);
  const dealt3Ref = useRef<ReturnType<typeof deal3PlayerBatches> | null>(null);
  const dealt6Ref = useRef<ReturnType<typeof deal6PlayerBatches> | null>(null);
  const timerRef = useRef<number | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const chatToastTimerRef = useRef<number | null>(null);
  const flyTimersRef = useRef<Set<number>>(new Set());
  const humanPlayLockRef = useRef(false);
  const isMountedRef = useRef(true);
  const prevOnlineTrickLenRef = useRef<number>(
    initialOnlineRoom?.game?.currentTrick?.length ?? 0
  );
  const prevOnlinePhaseRef = useRef<RoundPhase | null>(
    initialOnlineRoom?.game?.phase ?? null
  );
  const lastSeenChatIdRef = useRef<string | null>(
    initialOnlineRoom?.chatMessages?.length
      ? initialOnlineRoom.chatMessages[initialOnlineRoom.chatMessages.length - 1].id
      : null
  );
  const chatOpenRef = useRef(false);
  const prevConnStateRef = useRef<OnlineConnectionState>(
    onlineClient.getConnectionState()
  );
  const gameChatListRef = useRef<HTMLDivElement | null>(null);

  const clearAllTransientTimers = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
      noticeTimerRef.current = null;
    }
    if (chatToastTimerRef.current !== null) {
      window.clearTimeout(chatToastTimerRef.current);
      chatToastTimerRef.current = null;
    }
    flyTimersRef.current.forEach((tid) => window.clearTimeout(tid));
    flyTimersRef.current.clear();
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      clearAllTransientTimers();
    };
  }, [clearAllTransientTimers]);

  const clearScheduledTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const speeds = useMemo(() => getSpeedMultipliers(settings.speed), [settings.speed]);

  const showNotice = useCallback((msg: string) => {
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    setStatusNotice(msg);
    noticeTimerRef.current = window.setTimeout(() => {
      noticeTimerRef.current = null;
      if (isMountedRef.current) {
        setStatusNotice((prev) => (prev === msg ? null : prev));
      }
    }, 2000);
  }, []);

  const triggerParticles = useCallback((mode: 'trick' | 'celebration') => {
    setConfettiMode(mode);
    setConfettiTrigger((k) => k + 1);
  }, []);

  const handleOpenChat = useCallback(() => {
    chatOpenRef.current = true;
    setChatOpen(true);
    setUnreadChatCount(0);
    setChatPreviewToast(null);
    if (chatToastTimerRef.current !== null) {
      window.clearTimeout(chatToastTimerRef.current);
      chatToastTimerRef.current = null;
    }
  }, []);

  const handleToggleChat = useCallback(() => {
    const next = !chatOpenRef.current;
    chatOpenRef.current = next;
    setChatOpen(next);
    if (next) {
      setUnreadChatCount(0);
      setChatPreviewToast(null);
      if (chatToastTimerRef.current !== null) {
        window.clearTimeout(chatToastTimerRef.current);
        chatToastTimerRef.current = null;
      }
    }
  }, []);

  useEffect(() => {
    chatOpenRef.current = chatOpen;
    if (chatOpen) {
      setUnreadChatCount(0);
      setChatPreviewToast(null);
      if (chatToastTimerRef.current !== null) {
        window.clearTimeout(chatToastTimerRef.current);
        chatToastTimerRef.current = null;
      }
      if (gameChatListRef.current) {
        gameChatListRef.current.scrollTop = gameChatListRef.current.scrollHeight;
      }
    }
  }, [chatOpen, onlineRoom?.chatMessages?.length]);

  // Online WebSocket sync subscription
  useEffect(() => {
    if (!isOnline) return;
    const unsubRoom = onlineClient.onRoomChange((nextRoom) => {
      if (!nextRoom) return;
      setOnlineRoom(nextRoom);

      const msgs = nextRoom.chatMessages ?? [];
      if (msgs.length > 0) {
        const lastIdx = msgs.length - 1;
        const prevIdx = lastSeenChatIdRef.current
          ? msgs.findIndex((m) => m.id === lastSeenChatIdRef.current)
          : -1;
        const newMsgs =
          prevIdx >= 0 ? msgs.slice(prevIdx + 1) : lastSeenChatIdRef.current ? msgs : msgs;

        if (newMsgs.length > 0) {
          lastSeenChatIdRef.current = msgs[lastIdx].id;
          const incomingFromOthers = newMsgs.filter((m) => m.senderSeat !== 'bottom');
          if (incomingFromOthers.length > 0 && !chatOpenRef.current) {
            setUnreadChatCount((c) => c + incomingFromOthers.length);
            soundFx.playChatAlert();
            const latest = incomingFromOthers[incomingFromOthers.length - 1];
            setChatPreviewToast({
              id: latest.id,
              senderName: latest.senderName,
              text: latest.text,
            });
            if (chatToastTimerRef.current !== null) {
              window.clearTimeout(chatToastTimerRef.current);
            }
            chatToastTimerRef.current = window.setTimeout(() => {
              chatToastTimerRef.current = null;
              if (isMountedRef.current) {
                setChatPreviewToast(null);
              }
            }, 3500);
          }
        }
      }

      const g = nextRoom.game;
      if (g) {
        if (
          g.phase !== 'PLAYING_TRICK' ||
          !g.currentTrick.some((tc) => tc.seat === 'bottom')
        ) {
          humanPlayLockRef.current = false;
        }

        if (g.currentTrick.length > prevOnlineTrickLenRef.current) {
          soundFx.playCardSnap();
        }
        prevOnlineTrickLenRef.current = g.currentTrick.length;

        if (prevOnlinePhaseRef.current !== g.phase) {
          if (g.phase === 'TRICK_COMPLETE') {
            const wonByMe = g.winningTrickSeat === 'bottom';
            soundFx.playTrickWin(wonByMe);
            triggerParticles('trick');
          } else if (g.phase === 'HAND_COMPLETE' || g.phase === 'MATCH_COMPLETE') {
            const isRoomJarimeh =
              nextRoom.playerCount === 3 && nextRoom.threePlayerMode === 'jarimeh';
            const isTeamRoom =
              nextRoom.playerCount === 4 || nextRoom.playerCount === 6;
            const wonByMe = isRoomJarimeh
              ? g.phase === 'MATCH_COMPLETE'
                ? getJarimehMatchWinner(g.seatScores, g.handResult?.seatTricks) === 'bottom'
                : (g.handResult?.seatPenalties?.bottom ?? 0) <= 0
              : isTeamRoom
                ? g.handResult?.winnerTeam === 'us'
                : g.handResult?.winnerSeat === 'bottom';
            soundFx.playRoundComplete(Boolean(wonByMe));
            if (wonByMe) triggerParticles('celebration');
          } else if (g.phase === 'HAKEM_FOUND') {
            soundFx.playTrumpSelected();
          }
          if (g.phase !== 'DISCARDING_2P') {
            setSelectedDiscardIds([]);
          }
          prevOnlinePhaseRef.current = g.phase;
        }
      }
    });
    const unsubErr = onlineClient.onError((msg) => {
      humanPlayLockRef.current = false;
      soundFx.playInvalidTap();
      showNotice(msg);
    });
    const unsubConn = onlineClient.onConnectionStateChange((nextState) => {
      setConnState(nextState);
      if (
        (prevConnStateRef.current === 'reconnecting' ||
          prevConnStateRef.current === 'disconnected') &&
        nextState === 'connected'
      ) {
        showNotice('اتصال مجدد به میز برقرار شد');
      }
      prevConnStateRef.current = nextState;
    });
    return () => {
      unsubRoom();
      unsubErr();
      unsubConn();
    };
  }, [isOnline, showNotice, triggerParticles]);

  const handleSendInGameChat = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const cleaned = chatDraft.trim();
      if (!cleaned) return;
      setChatDraft('');
      try {
        await onlineClient.sendChat(cleaned);
      } catch (err) {
        showNotice(err instanceof Error ? err.message : 'خطا در ارسال پیام');
      }
    },
    [chatDraft, showNotice]
  );

  // Unified view variables (Offline vs Online)
  const og: OnlineClientGameView | null = isOnline ? onlineRoom?.game ?? null : null;

  const viewPlayerNames = og ? og.playerNames : playerNames;
  const viewHakem = og ? og.hakem : hakem;
  const viewHokm = og ? og.hokm : hokm;
  const viewPhase = og ? og.phase : phase;
  const viewCurrentTurn = og ? og.currentTurn : currentTurn;
  const viewHandNumber = og ? og.handNumber : handNumber;
  const viewUsScore = og ? og.usScore : usScore;
  const viewThemScore = og ? og.themScore : themScore;
  const viewSeatScores = og ? og.seatScores : seatScores;
  const viewUsTricks = og ? og.usTricks : usTricks;
  const viewThemTricks = og ? og.themTricks : themTricks;
  const viewSeatTricks = og ? og.seatTricks : seatTricks;
  const viewCurrentTrick = og ? og.currentTrick : currentTrick;
  const viewHakemRevealCards = og ? og.hakemRevealCards : hakemRevealCards;
  const viewWinningTrickSeat = og ? og.winningTrickSeat : winningTrickSeat;
  const viewHandResult = og ? og.handResult : handResult;
  const viewDiscardedSeats2P = og ? og.discardedSeats2P : discardedSeats2P;
  const viewDrawTurnSeat2P = og ? og.drawTurnSeat2P : drawTurnSeat2P;
  const viewPendingDrawCard2P = og ? og.pendingDrawCard2P : pendingDrawCard2P;
  const viewPendingDrawCanDiscard2P = og
    ? og.pendingDrawCanDiscard2P
    : pendingDrawCanDiscard2P;
  const viewDrawDeckCount2P = og ? og.drawDeckCount2P : drawDeck2P.length;
  const viewJarimehExchange = og ? (og.jarimehExchange ?? null) : jarimehExchange;
  const viewJarimehReceipt = og ? (og.jarimehReceipt ?? null) : offlineJarimehReceipt;
  const jarimehRoles = useMemo(() => get3PJarimehRoles(viewHakem), [viewHakem]);
  const jarimehQuotas = useMemo(() => get3PJarimehQuotas(viewHakem), [viewHakem]);

  const viewHands: Record<PlayerSeat, Card[]> = useMemo(() => {
    if (!og) return hands;
    return {
      bottom: og.myHand,
      right: createDummyHand(og.handCounts.right || 0, 'or'),
      top: createDummyHand(og.handCounts.top || 0, 'ot'),
      left: createDummyHand(og.handCounts.left || 0, 'ol'),
      bottomRight: createDummyHand(og.handCounts.bottomRight || 0, 'obr'),
      topRight: createDummyHand(og.handCounts.topRight || 0, 'otr'),
      topLeft: createDummyHand(og.handCounts.topLeft || 0, 'otl'),
      bottomLeft: createDummyHand(og.handCounts.bottomLeft || 0, 'obl'),
    };
  }, [og, hands]);

  // Ambient soundtrack lifecycle (independent from card SFX)
  useEffect(() => {
    if (settings.musicEnabled && !isPaused && viewPhase !== 'MATCH_COMPLETE') {
      soundFx.startMusic();
    } else {
      soundFx.stopMusic();
    }
    return () => {
      soundFx.stopMusic();
    };
  }, [settings.musicEnabled, isPaused, viewPhase]);

  useEffect(() => {
    const unlock = () => {
      soundFx.unlock(settings.musicEnabled && !isPaused && viewPhase !== 'MATCH_COMPLETE');
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [settings.musicEnabled, isPaused, viewPhase]);

  // Sync document.body.dataset.state
  useEffect(() => {
    if (isPaused) {
      document.body.dataset.state = 'paused';
    } else if (viewPhase === 'MATCH_COMPLETE') {
      document.body.dataset.state = 'gameover';
    } else {
      document.body.dataset.state = 'playing';
    }
  }, [isPaused, viewPhase]);

  // Escape key toggles pause
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (viewPhase !== 'MATCH_COMPLETE' && viewPhase !== 'HAND_COMPLETE') {
          setIsPaused((prev) => !prev);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [viewPhase]);

  // Sync fullscreen state listener
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    try {
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      } else {
        const el = document.documentElement as HTMLElement & {
          webkitRequestFullscreen?: () => Promise<void> | void;
        };
        if (typeof el.requestFullscreen === 'function') {
          el.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions).catch(() => {});
        } else if (typeof el.webkitRequestFullscreen === 'function') {
          el.webkitRequestFullscreen();
        }
      }
    } catch {
      // ignore unsupported fullscreen API
    }
  }, []);

  // Persist active offline match state
  useEffect(() => {
    if (isOnline) return;
    if (
      phase === 'PLAYING_TRICK' ||
      phase === 'CHOOSING_HOKM' ||
      phase === 'DISCARDING_2P' ||
      phase === 'DRAWING_2P' ||
      phase === 'EXCHANGE_JARIMEH_3P' ||
      phase === 'TRICK_COMPLETE'
    ) {
      saveMatchState({
        version: 2,
        savedAt: Date.now(),
        playerCount: effectiveCount,
        threePlayerMode: effectiveThreePlayerMode,
        targetScore: isJarimeh3P ? JARIMEH_MAX_PENALTY : TARGET_MATCH_SCORE,
        usScore,
        themScore,
        seatScores,
        handNumber,
        hakem,
        hokm,
        phase: phase === 'TRICK_COMPLETE' ? 'PLAYING_TRICK' : phase,
        currentTurn,
        playerNames,
        hands,
        currentTrick: phase === 'TRICK_COMPLETE' ? [] : currentTrick,
        playedCards,
        usTricks,
        themTricks,
        seatTricks,
        lastTrickWinner: null,
        drawDeck2P: effectiveCount === 2 ? drawDeck2P : undefined,
        discarded2PSeats: effectiveCount === 2 ? discardedSeats2P : undefined,
        drawTurnSeat2P: effectiveCount === 2 ? drawTurnSeat2P ?? undefined : undefined,
        pendingDrawCard2P: effectiveCount === 2 ? pendingDrawCard2P : undefined,
        pendingDrawCanDiscard2P: effectiveCount === 2 ? pendingDrawCanDiscard2P : undefined,
        pendingJarimehTransfers: isJarimeh3P ? pendingJarimehTransfers : undefined,
        jarimehExchange: isJarimeh3P ? jarimehExchange : undefined,
      });
    }
  }, [
    isOnline,
    effectiveCount,
    effectiveThreePlayerMode,
    isJarimeh3P,
    usScore,
    themScore,
    seatScores,
    handNumber,
    hakem,
    hokm,
    phase,
    currentTurn,
    playerNames,
    hands,
    currentTrick,
    playedCards,
    usTricks,
    themTricks,
    seatTricks,
    drawDeck2P,
    discardedSeats2P,
    drawTurnSeat2P,
    pendingDrawCard2P,
    pendingDrawCanDiscard2P,
    pendingJarimehTransfers,
    jarimehExchange,
  ]);

  const spawnFlyingDeal = useCallback(
    (targetSeat: PlayerSeat, faceDown: boolean, card?: Card) => {
      const id = `deal_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setFlyingDealCards((prev) => [
        ...prev.slice(-4),
        { id, targetSeat, faceDown, card },
      ]);
      const tid = window.setTimeout(() => {
        flyTimersRef.current.delete(tid);
        if (isMountedRef.current) {
          setFlyingDealCards((prev) => prev.filter((item) => item.id !== id));
        }
      }, Math.round(speeds.dealFlightSec * 1000) + 45);
      flyTimersRef.current.add(tid);
    },
    [speeds.dealFlightSec]
  );

  // Offline: start dealing 5 cards
  const startDealing5 = useCallback(
    (handHakem: PlayerSeat) => {
      if (isOnline) return;
      clearScheduledTimer();
      setFlyingDealCards([]);
      setPendingJokerKotConfirm(null);
      const shuffled = shuffleDeck(createDeckForCount(effectiveCount));
      dealt4Ref.current = null;
      dealt3Ref.current = null;
      dealt6Ref.current = null;
      setSelectedDiscardIds([]);
      setDiscardedSeats2P([]);
      setDrawDeck2P([]);
      setDrawTurnSeat2P(null);
      setPendingDrawCard2P(null);
      setPendingDrawCanDiscard2P(false);
      setJarimehExchange(null);
      setSelectedExchangeCardId(null);
      setOfflineJarimehReceipt(null);

      let firstFive: Record<PlayerSeat, Card[]>;
      if (effectiveCount === 2) {
        const dealt = deal2PlayerInitial5(shuffled, handHakem);
        firstFive = dealt.firstFive;
        setDrawDeck2P(dealt.drawDeck);
      } else if (effectiveCount === 3) {
        const batches3 = deal3PlayerBatches(shuffled, handHakem);
        dealt3Ref.current = batches3;
        firstFive = batches3.firstFive;
      } else if (effectiveCount === 6) {
        const batches6 = deal6PlayerBatches(shuffled, handHakem);
        dealt6Ref.current = batches6;
        firstFive = batches6.firstFive;
      } else {
        const batches4 = dealHandBatches(shuffled, handHakem);
        dealt4Ref.current = batches4;
        firstFive = batches4.firstFive;
      }

      setHakem(handHakem);
      setHokm(null);
      setHands(createSeatRecord<Card[]>(() => []));
      setCurrentTrick([]);
      setPlayedCards([]);
      setVoidSuits(createSeatRecord<Suit[]>(() => []));
      setUsTricks(0);
      setThemTricks(0);
      setSeatTricks(createSeatRecord(0));
      setHandResult(null);
      setWinningTrickSeat(null);
      setPhase('DEALING_5');

      const order: PlayerSeat[] = [];
      let cursor = handHakem;
      for (let i = 0; i < effectiveCount; i++) {
        order.push(cursor);
        cursor = getNextSeatForCount(cursor, effectiveCount);
      }

      let batchIdx = 0;
      const dealNextSeat = () => {
        if (!isMountedRef.current) return;
        if (batchIdx >= order.length) {
          setHands((prev) => ({
            ...prev,
            bottom: sortHand(prev.bottom),
          }));
          setPhase('CHOOSING_HOKM');
          return;
        }
        const seat = order[batchIdx];
        soundFx.playDeal();
        spawnFlyingDeal(seat, true);
        setHands((prev) => ({
          ...prev,
          [seat]: firstFive[seat],
        }));
        batchIdx++;
        timerRef.current = window.setTimeout(
          dealNextSeat,
          Math.max(115, speeds.dealDelay * 1.45)
        );
      };

      timerRef.current = window.setTimeout(dealNextSeat, 160);
    },
    [isOnline, clearScheduledTimer, effectiveCount, speeds.dealDelay, spawnFlyingDeal]
  );

  // Offline: start Hakem Ace Deal
  const startHakemDeal = useCallback(() => {
    if (isOnline) return;
    clearScheduledTimer();
    setFlyingDealCards([]);
    setPendingJokerKotConfirm(null);
    const shuffled = shuffleDeck(createDeckForCount(effectiveCount));
    const { steps, hakemSeat } = generateHakemDealSequenceForCount(
      shuffled,
      effectiveCount
    );

    setHakemRevealCards({});
    setHands(createSeatRecord<Card[]>(() => []));
    setCurrentTrick([]);
    setPlayedCards([]);
    setVoidSuits(createSeatRecord<Suit[]>(() => []));
    setUsTricks(0);
    setThemTricks(0);
    setSeatTricks(createSeatRecord(0));
    setHokm(null);
    setHandResult(null);
    setWinningTrickSeat(null);
    setSelectedDiscardIds([]);
    setDiscardedSeats2P([]);
    setDrawDeck2P([]);
    setDrawTurnSeat2P(null);
    setPendingDrawCard2P(null);
    setPendingJarimehTransfers([]);
    setJarimehExchange(null);
    setSelectedExchangeCardId(null);
    setOfflineJarimehReceipt(null);
    setPhase('DEALING_HAKEM');

    let stepIdx = 0;
    const runStep = () => {
      if (!isMountedRef.current) return;
      if (stepIdx >= steps.length) {
        setHakem(hakemSeat);
        setPhase('HAKEM_FOUND');
        soundFx.playTrumpSelected();

        timerRef.current = window.setTimeout(() => {
          if (!isMountedRef.current) return;
          setHakemRevealCards({});
          startDealing5(hakemSeat);
        }, Math.max(700, speeds.trickHoldDelay));
        return;
      }

      const step = steps[stepIdx];
      soundFx.playDeal();
      spawnFlyingDeal(step.seat, false, step.card);
      setHakemRevealCards((prev) => ({
        ...prev,
        [step.seat]: step.card,
      }));
      stepIdx++;
      timerRef.current = window.setTimeout(
        runStep,
        Math.max(185, speeds.dealDelay * 2.1)
      );
    };

    timerRef.current = window.setTimeout(runStep, 240);
  }, [
    isOnline,
    clearScheduledTimer,
    effectiveCount,
    speeds.dealDelay,
    speeds.trickHoldDelay,
    spawnFlyingDeal,
    startDealing5,
  ]);

  // Initial offline deal unless resuming (with safety guard if saved match was interrupted in a dealing phase)
  useEffect(() => {
    if (!isOnline) {
      if (!initialSavedMatch) {
        startHakemDeal();
      } else if (
        initialSavedMatch.phase === 'DEALING_HAKEM' ||
        initialSavedMatch.phase === 'HAKEM_FOUND' ||
        initialSavedMatch.phase === 'DEALING_5' ||
        initialSavedMatch.phase === 'DEALING_8'
      ) {
        startHakemDeal();
      }
    }
    return () => clearScheduledTimer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Offline 2P: start a draw turn for `seat`
  const beginOffline2PDrawTurn = useCallback(
    (
      seat: PlayerSeat,
      currentHands: Record<PlayerSeat, Card[]>,
      currentDeck: Card[]
    ) => {
      if (currentHands.bottom.length >= 13 && currentHands.top.length >= 13) {
        setHands({
          ...currentHands,
          bottom: sortHand(currentHands.bottom),
          top: sortHand(currentHands.top),
        });
        setDrawTurnSeat2P(null);
        setPendingDrawCard2P(null);
        setPendingDrawCanDiscard2P(false);
        setCurrentTurn(hakem);
        setPhase('PLAYING_TRICK');
        return;
      }

      const targetSeat: PlayerSeat =
        currentHands[seat].length < 13 ? seat : seat === 'bottom' ? 'top' : 'bottom';
      const nextCard = currentDeck[0] ?? null;
      if (!nextCard) {
        setHands({
          ...currentHands,
          bottom: sortHand(currentHands.bottom),
          top: sortHand(currentHands.top),
        });
        setDrawTurnSeat2P(null);
        setPendingDrawCard2P(null);
        setCurrentTurn(hakem);
        setPhase('PLAYING_TRICK');
        return;
      }

      const remainingDeck = currentDeck.slice(1);
      const neededBottom = Math.max(0, 13 - currentHands.bottom.length);
      const neededTop = Math.max(0, 13 - currentHands.top.length);
      const canDiscard = remainingDeck.length >= neededBottom + neededTop;

      soundFx.playDeal();
      setDrawDeck2P(remainingDeck);
      setDrawTurnSeat2P(targetSeat);
      setPendingDrawCard2P(nextCard);
      setPendingDrawCanDiscard2P(canDiscard);
      setPhase('DRAWING_2P');
    },
    [hakem]
  );

  // Confirm Hokm handler (Online or Offline 2P/3P/4P)
  const handleConfirmHokm = useCallback(
    (chosenSuit: Suit) => {
      if (isOnline) {
        soundFx.playTrumpSelected();
        onlineClient.chooseHokm(chosenSuit);
        return;
      }

      clearScheduledTimer();
      setHokm(chosenSuit);
      soundFx.playTrumpSelected();

      if (effectiveCount === 2) {
        setSelectedDiscardIds([]);
        setDiscardedSeats2P([]);
        setPhase('DISCARDING_2P');
        return;
      }

      setPhase('DEALING_8');
      const order: PlayerSeat[] = [];
      let cursor = hakem;
      for (let i = 0; i < effectiveCount; i++) {
        order.push(cursor);
        cursor = getNextSeatForCount(cursor, effectiveCount);
      }

      if (effectiveCount === 3) {
        let batches3 = dealt3Ref.current;
        if (!batches3) {
          const usedIds = new Set<string>([
            ...hands.bottom.map((c) => c.id),
            ...hands.right.map((c) => c.id),
            ...hands.left.map((c) => c.id),
          ]);
          const remaining = shuffleDeck(
            createDeckForCount(3).filter((c) => !usedIds.has(c.id))
          );
          const wave2 = createSeatRecord<Card[]>(() => []);
          const wave3 = createSeatRecord<Card[]>(() => []);
          const wave4 = createSeatRecord<Card[]>(() => []);
          let rIdx = 0;
          for (const s of order) {
            wave2[s] = remaining.slice(rIdx, rIdx + 4);
            rIdx += 4;
          }
          for (const s of order) {
            wave3[s] = remaining.slice(rIdx, rIdx + 4);
            rIdx += 4;
          }
          for (const s of order) {
            wave4[s] = remaining.slice(rIdx, rIdx + 4);
            rIdx += 4;
          }
          const fullHands3 = createSeatRecord<Card[]>(() => []);
          for (const s of order) {
            fullHands3[s] = sortHand([
              ...hands[s],
              ...wave2[s],
              ...wave3[s],
              ...wave4[s],
            ]);
          }
          batches3 = {
            firstFive: { ...hands },
            wave2,
            wave3,
            wave4,
            fullHands: fullHands3,
          };
        }

        const waves = [batches3.wave2, batches3.wave3, batches3.wave4];
        let waveIdx = 0;
        let seatIdx = 0;

        const deal3Step = () => {
          if (!isMountedRef.current) return;
          if (waveIdx >= waves.length) {
            setHands((prev) => ({
              ...prev,
              bottom: sortHand(batches3!.fullHands.bottom),
              right: sortHand(batches3!.fullHands.right),
              left: sortHand(batches3!.fullHands.left),
            }));
            if (isJarimeh3P && pendingJarimehTransfers.length > 0) {
              const queue = [...pendingJarimehTransfers];
              setPendingJarimehTransfers([]);
              setSelectedExchangeCardId(null);
              setOfflineJarimehReceipt(null);
              setJarimehExchange({
                queue,
                currentIndex: 0,
                step: 'PAYER_PICK',
                offeredCard: null,
              });
              setCurrentTurn(queue[0].fromSeat);
              setPhase('EXCHANGE_JARIMEH_3P');
            } else {
              setCurrentTurn(hakem);
              setPhase('PLAYING_TRICK');
            }
            return;
          }
          const seat = order[seatIdx];
          const cardsToDeal = waves[waveIdx][seat];
          soundFx.playDeal();
          spawnFlyingDeal(seat, true);
          setHands((prev) => ({
            ...prev,
            [seat]: [...prev[seat], ...cardsToDeal],
          }));
          seatIdx++;
          if (seatIdx >= order.length) {
            seatIdx = 0;
            waveIdx++;
          }
          timerRef.current = window.setTimeout(
            deal3Step,
            Math.max(105, speeds.dealDelay * 1.25)
          );
        };

        timerRef.current = window.setTimeout(deal3Step, 150);
        return;
      }

      // 6-player Joker: deal remaining 4 cards per player (9 total x 6 = 54 cards)
      if (effectiveCount === 6) {
        let batches6 = dealt6Ref.current;
        if (!batches6) {
          const usedIds = new Set<string>();
          for (const s of order) {
            for (const c of hands[s]) usedIds.add(c.id);
          }
          const remaining = shuffleDeck(
            createDeckForCount(6).filter((c) => !usedIds.has(c.id))
          );
          const lastFour = createSeatRecord<Card[]>(() => []);
          let rIdx = 0;
          for (const s of order) {
            lastFour[s] = remaining.slice(rIdx, rIdx + 4);
            rIdx += 4;
          }
          const fullHands6 = createSeatRecord<Card[]>(() => []);
          for (const s of order) {
            fullHands6[s] = sortHand([...hands[s], ...lastFour[s]]);
          }
          batches6 = {
            firstFive: { ...hands },
            lastFour,
            fullHands: fullHands6,
          };
        }

        let idx6 = 0;
        const deal6Wave = () => {
          if (!isMountedRef.current) return;
          if (idx6 >= order.length) {
            setHands(batches6!.fullHands);
            setCurrentTurn(hakem);
            setPhase('PLAYING_TRICK');
            return;
          }
          const seat = order[idx6];
          soundFx.playDeal();
          spawnFlyingDeal(seat, true);
          setHands((prev) => ({
            ...prev,
            [seat]: [...prev[seat], ...batches6!.lastFour[seat]],
          }));
          idx6++;
          timerRef.current = window.setTimeout(
            deal6Wave,
            Math.max(105, speeds.dealDelay * 1.25)
          );
        };
        timerRef.current = window.setTimeout(deal6Wave, 150);
        return;
      }

      // 4-player dealing remaining 8 cards
      let batches = dealt4Ref.current;
      if (!batches) {
        const usedIds = new Set<string>([
          ...hands.bottom.map((c) => c.id),
          ...hands.right.map((c) => c.id),
          ...hands.top.map((c) => c.id),
          ...hands.left.map((c) => c.id),
        ]);
        const remaining = shuffleDeck(
          createDeckForCount(4).filter((c) => !usedIds.has(c.id))
        );
        const nextFour = createSeatRecord<Card[]>(() => []);
        const lastFour = createSeatRecord<Card[]>(() => []);
        let rIdx = 0;
        for (const s of order) {
          nextFour[s] = remaining.slice(rIdx, rIdx + 4);
          rIdx += 4;
        }
        for (const s of order) {
          lastFour[s] = remaining.slice(rIdx, rIdx + 4);
          rIdx += 4;
        }
        const fullHands4 = createSeatRecord<Card[]>(() => []);
        for (const s of order) {
          fullHands4[s] = sortHand([...hands[s], ...nextFour[s], ...lastFour[s]]);
        }
        batches = {
          firstFive: { ...hands },
          nextFour,
          lastFour,
          fullHands: fullHands4,
        };
      }

      let idx = 0;
      const dealWave1 = () => {
        if (!isMountedRef.current) return;
        if (idx >= order.length) {
          let idx2 = 0;
          const dealWave2 = () => {
            if (!isMountedRef.current) return;
            if (idx2 >= order.length) {
              setHands((prev) => ({
                ...prev,
                bottom: sortHand(batches!.fullHands.bottom),
                right: batches!.fullHands.right,
                top: batches!.fullHands.top,
                left: batches!.fullHands.left,
              }));
              setCurrentTurn(hakem);
              setPhase('PLAYING_TRICK');
              return;
            }
            const seat = order[idx2];
            soundFx.playDeal();
            spawnFlyingDeal(seat, true);
            setHands((prev) => ({
              ...prev,
              [seat]: [...prev[seat], ...batches!.lastFour[seat]],
            }));
            idx2++;
            timerRef.current = window.setTimeout(
              dealWave2,
              Math.max(120, speeds.dealDelay * 1.4)
            );
          };
          timerRef.current = window.setTimeout(dealWave2, 140);
          return;
        }
        const seat = order[idx];
        soundFx.playDeal();
        spawnFlyingDeal(seat, true);
        setHands((prev) => ({
          ...prev,
          [seat]: [...prev[seat], ...batches!.nextFour[seat]],
        }));
        idx++;
        timerRef.current = window.setTimeout(
          dealWave1,
          Math.max(120, speeds.dealDelay * 1.4)
        );
      };

      timerRef.current = window.setTimeout(dealWave1, 180);
    },
    [
      isOnline,
      clearScheduledTimer,
      effectiveCount,
      isJarimeh3P,
      pendingJarimehTransfers,
      hakem,
      hands,
      speeds.dealDelay,
      spawnFlyingDeal,
    ]
  );

  // Offline Bot chooses Hokm
  useEffect(() => {
    if (isOnline || isPaused || phase !== 'CHOOSING_HOKM') return;
    if (hakem === 'bottom') return;

    const tid = window.setTimeout(() => {
      const fiveCards = hands[hakem];
      const chosenSuit = chooseBotHokm(fiveCards);
      handleConfirmHokm(chosenSuit);
    }, Math.max(480, speeds.botTurnDelay * 1.15));

    return () => window.clearTimeout(tid);
  }, [isOnline, phase, hakem, isPaused, hands, speeds.botTurnDelay, handleConfirmHokm]);

  // Offline 2P: Bot discards 2 or 3 cards during DISCARDING_2P
  useEffect(() => {
    if (isOnline || isPaused || effectiveCount !== 2 || phase !== 'DISCARDING_2P' || !hokm) {
      return;
    }
    if (discardedSeats2P.includes('top')) return;

    const tid = window.setTimeout(() => {
      const toDiscard = chooseBot2PDiscard(hands.top, hokm);
      const dropIds = new Set(toDiscard.map((c) => c.id));
      const nextTop = sortHand(hands.top.filter((c) => !dropIds.has(c.id)));
      const nextHands = { ...hands, top: nextTop };
      const nextDiscarded: PlayerSeat[] = [...discardedSeats2P, 'top'];
      setHands(nextHands);
      setDiscardedSeats2P(nextDiscarded);
      if (nextDiscarded.length >= 2) {
        beginOffline2PDrawTurn(hakem, nextHands, drawDeck2P);
      }
    }, Math.max(460, speeds.botTurnDelay));

    return () => window.clearTimeout(tid);
  }, [
    isOnline,
    isPaused,
    effectiveCount,
    phase,
    hokm,
    discardedSeats2P,
    hands,
    hakem,
    drawDeck2P,
    speeds.botTurnDelay,
    beginOffline2PDrawTurn,
  ]);

  // Offline 2P: Bot draw-or-discard turn during DRAWING_2P
  useEffect(() => {
    if (
      isOnline ||
      isPaused ||
      effectiveCount !== 2 ||
      phase !== 'DRAWING_2P' ||
      drawTurnSeat2P !== 'top' ||
      !pendingDrawCard2P ||
      !hokm
    ) {
      return;
    }

    const tid = window.setTimeout(() => {
      const keep = chooseBot2PDrawKeep(
        hands.top,
        pendingDrawCard2P,
        hokm,
        pendingDrawCanDiscard2P
      );
      let nextHands = hands;
      let nextDeck = drawDeck2P;
      if (keep || !pendingDrawCanDiscard2P) {
        nextHands = { ...hands, top: sortHand([...hands.top, pendingDrawCard2P]) };
      } else {
        const replacement = drawDeck2P[0];
        nextDeck = drawDeck2P.slice(1);
        if (replacement) {
          nextHands = { ...hands, top: sortHand([...hands.top, replacement]) };
        }
      }
      soundFx.playCardSnap();
      setHands(nextHands);
      beginOffline2PDrawTurn('bottom', nextHands, nextDeck);
    }, Math.max(420, speeds.botTurnDelay));

    return () => window.clearTimeout(tid);
  }, [
    isOnline,
    isPaused,
    effectiveCount,
    phase,
    drawTurnSeat2P,
    pendingDrawCard2P,
    pendingDrawCanDiscard2P,
    hokm,
    hands,
    drawDeck2P,
    speeds.botTurnDelay,
    beginOffline2PDrawTurn,
  ]);

  // Human 2P Discard actions
  const handleToggleDiscardCard = useCallback(
    (card: Card) => {
      if (viewPhase !== 'DISCARDING_2P' || viewDiscardedSeats2P.includes('bottom')) return;
      soundFx.playDeal();
      setSelectedDiscardIds((prev) => {
        if (prev.includes(card.id)) return prev.filter((id) => id !== card.id);
        if (prev.length >= 3) {
          showNotice('حداکثر ۳ کارت می‌توانید دور بیندازید');
          return prev;
        }
        return [...prev, card.id];
      });
    },
    [viewPhase, viewDiscardedSeats2P, showNotice]
  );

  const handleConfirm2PDiscard = useCallback(() => {
    if (selectedDiscardIds.length !== 2 && selectedDiscardIds.length !== 3) {
      soundFx.playInvalidTap();
      showNotice('لطفاً ۲ یا ۳ کارت را انتخاب کنید');
      return;
    }
    soundFx.playCardSnap();
    if (isOnline) {
      onlineClient.discard2P(selectedDiscardIds);
      setSelectedDiscardIds([]);
      return;
    }
    const dropSet = new Set(selectedDiscardIds);
    const nextBottom = sortHand(hands.bottom.filter((c) => !dropSet.has(c.id)));
    const nextHands = { ...hands, bottom: nextBottom };
    const nextDiscarded: PlayerSeat[] = [...discardedSeats2P, 'bottom'];
    setHands(nextHands);
    setDiscardedSeats2P(nextDiscarded);
    setSelectedDiscardIds([]);
    if (nextDiscarded.length >= 2) {
      beginOffline2PDrawTurn(hakem, nextHands, drawDeck2P);
    }
  }, [
    selectedDiscardIds,
    isOnline,
    hands,
    discardedSeats2P,
    hakem,
    drawDeck2P,
    beginOffline2PDrawTurn,
    showNotice,
  ]);

  // Human 2P Draw-or-Discard actions
  const handleHuman2PDrawDecision = useCallback(
    (keep: boolean) => {
      if (viewPhase !== 'DRAWING_2P' || viewDrawTurnSeat2P !== 'bottom' || !viewPendingDrawCard2P) {
        return;
      }
      soundFx.playCardSnap();
      if (isOnline) {
        onlineClient.drawDecision2P(keep);
        return;
      }

      if (!pendingDrawCard2P) return;
      let nextHands = hands;
      let nextDeck = drawDeck2P;
      if (keep || !pendingDrawCanDiscard2P) {
        nextHands = { ...hands, bottom: sortHand([...hands.bottom, pendingDrawCard2P]) };
      } else {
        const replacement = drawDeck2P[0];
        nextDeck = drawDeck2P.slice(1);
        if (replacement) {
          nextHands = { ...hands, bottom: sortHand([...hands.bottom, replacement]) };
        }
      }
      setHands(nextHands);
      beginOffline2PDrawTurn('top', nextHands, nextDeck);
    },
    [
      viewPhase,
      viewDrawTurnSeat2P,
      viewPendingDrawCard2P,
      isOnline,
      hands,
      drawDeck2P,
      pendingDrawCanDiscard2P,
      beginOffline2PDrawTurn,
    ]
  );

  // Offline Hand Completion Score Finalizer
  const finalizeOfflineHandResult = useCallback(
    (result: HandResult) => {
      const isTeamMode = effectiveCount === 4 || effectiveCount === 6;
      let nextUsScore = usScore;
      let nextThemScore = themScore;
      let nextSeatScores = { ...seatScores };

      if (isTeamMode) {
        nextUsScore =
          result.winnerTeam === 'us' ? usScore + result.pointsAwarded : usScore;
        nextThemScore =
          result.winnerTeam === 'them'
            ? themScore + result.pointsAwarded
            : themScore;
        for (const s of activeSeats) {
          nextSeatScores[s] =
            getTeamForSeat(s, effectiveCount) === 'us' ? nextUsScore : nextThemScore;
        }
      } else if (isJarimeh3P && result.seatPenaltyTotals) {
        nextSeatScores = { ...result.seatPenaltyTotals };
        nextUsScore = nextSeatScores.bottom || 0;
        nextThemScore = activeSeats
          .filter((s) => s !== 'bottom')
          .reduce((max, s) => Math.max(max, nextSeatScores[s] || 0), 0);
      } else if (result.winnerSeat) {
        nextSeatScores[result.winnerSeat] =
          (nextSeatScores[result.winnerSeat] || 0) + result.pointsAwarded;
        nextUsScore = nextSeatScores.bottom || 0;
        nextThemScore = activeSeats
          .filter((s) => s !== 'bottom')
          .reduce((max, s) => Math.max(max, nextSeatScores[s] || 0), 0);
      }

      setSeatScores(nextSeatScores);
      setUsScore(nextUsScore);
      setThemScore(nextThemScore);
      setHandResult(result);
      setPendingJarimehTransfers(isJarimeh3P ? result.pendingTransfers ?? [] : []);

      const handWonByHuman = isJarimeh3P
        ? (result.seatPenalties?.bottom ?? 0) <= 0
        : isTeamMode
          ? result.winnerTeam === 'us'
          : result.winnerSeat === 'bottom';
      soundFx.playRoundComplete(handWonByHuman);
      if (handWonByHuman) {
        triggerParticles('celebration');
      }

      const matchDone = isJarimeh3P
        ? false
        : isTeamMode
          ? nextUsScore >= TARGET_MATCH_SCORE || nextThemScore >= TARGET_MATCH_SCORE
          : activeSeats.some((s) => (nextSeatScores[s] || 0) >= TARGET_MATCH_SCORE);

      if (matchDone) {
        clearSavedMatch();
        setPhase('MATCH_COMPLETE');
      } else {
        setPhase('HAND_COMPLETE');
      }
    },
    [
      effectiveCount,
      usScore,
      themScore,
      seatScores,
      activeSeats,
      isJarimeh3P,
      triggerParticles,
    ]
  );

  // Offline Play a card
  const playCardToTrick = useCallback(
    (seat: PlayerSeat, card: Card) => {
      soundFx.playCardSnap();

      const handBefore = hands[seat];
      const blackKot = checkBlackJokerKotViolation(
        card,
        handBefore,
        currentTrick,
        effectiveCount,
        playedCards
      );

      const nextTrick: TrickCard[] = [...currentTrick, { seat, card }];
      const nextHands: Record<PlayerSeat, Card[]> = {
        ...hands,
        [seat]: handBefore.filter((c) => c.id !== card.id),
      };
      const nextPlayed = [...playedCards, card];

      const newlyObservedVoids = detectTrickVoids(nextTrick);
      if (newlyObservedVoids.length > 0) {
        setVoidSuits((prev) => {
          let changed = false;
          const updated = { ...prev };
          for (const v of newlyObservedVoids) {
            if (!updated[v.seat].includes(v.suit)) {
              updated[v.seat] = [...updated[v.seat], v.suit];
              changed = true;
            }
          }
          return changed ? updated : prev;
        });
      }

      setHands(nextHands);
      setCurrentTrick(nextTrick);
      setPlayedCards(nextPlayed);

      if (blackKot.violated && blackKot.reason) {
        setWinningTrickSeat(null);
        setPhase('TRICK_COMPLETE');
        showNotice(`کُت جوکر سیاه توسط ${playerNames[seat]}! (+۲ امتیاز به حریف)`);
        timerRef.current = window.setTimeout(() => {
          if (!isMountedRef.current) return;
          setCurrentTrick([]);
          setWinningTrickSeat(null);
          const kotResult = applyBlackJokerKotResult(
            seat,
            hakem,
            seatTricks,
            blackKot.reason!
          );
          finalizeOfflineHandResult(kotResult);
        }, speeds.trickHoldDelay);
        return;
      }

      if (nextTrick.length < effectiveCount) {
        setCurrentTurn(getNextSeatForCount(seat, effectiveCount));
        return;
      }

      const winner = getTrickWinner(nextTrick, hokm);
      const winnerSeat = winner ? winner.seat : seat;
      setWinningTrickSeat(winnerSeat);
      setPhase('TRICK_COMPLETE');

      timerRef.current = window.setTimeout(() => {
        if (!isMountedRef.current) return;

        const nextSeatTricks: Record<PlayerSeat, number> = {
          ...seatTricks,
          [winnerSeat]: (seatTricks[winnerSeat] || 0) + 1,
        };
        let newUsTricks = usTricks;
        let newThemTricks = themTricks;
        const isTeamMode = effectiveCount === 4 || effectiveCount === 6;

        if (isTeamMode) {
          const winnerTeam = getTeamForSeat(winnerSeat, effectiveCount);
          newUsTricks = winnerTeam === 'us' ? usTricks + 1 : usTricks;
          newThemTricks = winnerTeam === 'them' ? themTricks + 1 : themTricks;
        } else {
          newUsTricks = nextSeatTricks.bottom || 0;
          newThemTricks = activeSeats
            .filter((s) => s !== 'bottom')
            .reduce((max, s) => Math.max(max, nextSeatTricks[s] || 0), 0);
        }

        const wonByUs = isTeamMode
          ? getTeamForSeat(winnerSeat, effectiveCount) === 'us'
          : winnerSeat === 'bottom';

        soundFx.playTrickWin(wonByUs);
        triggerParticles('trick');
        setSeatTricks(nextSeatTricks);
        setUsTricks(newUsTricks);
        setThemTricks(newThemTricks);
        setCurrentTrick([]);
        setWinningTrickSeat(null);

        const result = evaluateHandEndForCount(
          nextSeatTricks,
          hakem,
          effectiveCount,
          effectiveThreePlayerMode,
          seatScores
        );

        if (result) {
          finalizeOfflineHandResult(result);
        } else {
          setCurrentTurn(winnerSeat);
          setPhase('PLAYING_TRICK');
        }
      }, speeds.trickHoldDelay);
    },
    [
      currentTrick,
      hands,
      playedCards,
      effectiveCount,
      effectiveThreePlayerMode,
      hokm,
      seatTricks,
      usTricks,
      themTricks,
      activeSeats,
      hakem,
      seatScores,
      playerNames,
      speeds.trickHoldDelay,
      triggerParticles,
      showNotice,
      finalizeOfflineHandResult,
    ]
  );

  // Offline Bot turn driver
  useEffect(() => {
    if (isOnline || isPaused || phase !== 'PLAYING_TRICK') return;
    if (currentTurn === 'bottom' || !hokm) return;

    const botHand = hands[currentTurn];
    if (!botHand || botHand.length === 0) return;

    const tid = window.setTimeout(() => {
      const chosen = chooseBotCard(
        botHand,
        currentTrick,
        hokm,
        currentTurn,
        playedCards,
        voidSuits,
        effectiveCount,
        seatTricks,
        effectiveThreePlayerMode,
        hakem
      );
      playCardToTrick(currentTurn, chosen);
    }, speeds.botTurnDelay);

    return () => window.clearTimeout(tid);
  }, [
    isOnline,
    isPaused,
    phase,
    currentTurn,
    hokm,
    hands,
    currentTrick,
    playedCards,
    voidSuits,
    effectiveCount,
    effectiveThreePlayerMode,
    hakem,
    seatTricks,
    speeds.botTurnDelay,
    playCardToTrick,
  ]);

  // Offline 3-Player Jarimeh Private Penalty Card Exchange Drivers
  const executeOfflineJarimehGive = useCallback(
    (fromSeat: PlayerSeat, card: Card) => {
      if (!jarimehExchange) return;
      const task = jarimehExchange.queue[jarimehExchange.currentIndex];
      if (!task || task.fromSeat !== fromSeat) return;

      soundFx.playDeal();
      setOfflineJarimehReceipt(null);
      setSelectedExchangeCardId(null);
      setHands((prev) => ({
        ...prev,
        [fromSeat]: sortHand(prev[fromSeat].filter((c) => c.id !== card.id)),
      }));
      setJarimehExchange({
        ...jarimehExchange,
        step: 'RECEIVER_RETURN',
        offeredCard: card,
      });
      setCurrentTurn(task.toSeat);
    },
    [jarimehExchange]
  );

  const executeOfflineJarimehReturn = useCallback(
    (toSeat: PlayerSeat, returnCard: Card) => {
      if (!jarimehExchange || !jarimehExchange.offeredCard) return;
      const task = jarimehExchange.queue[jarimehExchange.currentIndex];
      if (!task || task.toSeat !== toSeat) return;

      const offered = jarimehExchange.offeredCard;
      const fromSeat = task.fromSeat;
      soundFx.playCardSnap();

      setHands((prev) => ({
        ...prev,
        [toSeat]: sortHand([
          ...prev[toSeat].filter((c) => c.id !== returnCard.id),
          offered,
        ]),
        [fromSeat]: sortHand([...prev[fromSeat], returnCard]),
      }));

      // Strict privacy: never reveal cards to human ('bottom') if swap happened between two bots
      if (fromSeat === 'bottom') {
        setOfflineJarimehReceipt({
          sentCard: offered,
          receivedCard: returnCard,
          partnerSeat: toSeat,
          partnerName: playerNames[toSeat],
          role: 'payer',
        });
      } else if (toSeat === 'bottom') {
        setOfflineJarimehReceipt({
          sentCard: returnCard,
          receivedCard: offered,
          partnerSeat: fromSeat,
          partnerName: playerNames[fromSeat],
          role: 'receiver',
        });
      } else {
        setOfflineJarimehReceipt(null);
      }

      setSelectedExchangeCardId(null);
      const nextIndex = jarimehExchange.currentIndex + 1;
      if (nextIndex < jarimehExchange.queue.length) {
        const nextTask = jarimehExchange.queue[nextIndex];
        setJarimehExchange({
          queue: jarimehExchange.queue,
          currentIndex: nextIndex,
          step: 'PAYER_PICK',
          offeredCard: null,
        });
        setCurrentTurn(nextTask.fromSeat);
      } else {
        setJarimehExchange(null);
        setCurrentTurn(hakem);
        setPhase('PLAYING_TRICK');
      }
    },
    [jarimehExchange, playerNames, hakem]
  );

  useEffect(() => {
    if (
      isOnline ||
      isPaused ||
      !isJarimeh3P ||
      phase !== 'EXCHANGE_JARIMEH_3P' ||
      !jarimehExchange ||
      !hokm
    ) {
      return;
    }
    const task = jarimehExchange.queue[jarimehExchange.currentIndex];
    if (!task) return;

    if (jarimehExchange.step === 'PAYER_PICK' && task.fromSeat !== 'bottom') {
      const tid = window.setTimeout(() => {
        const botHand = hands[task.fromSeat];
        if (!botHand.length) return;
        const chosen = chooseBotJarimehGiveCard(botHand, hokm);
        executeOfflineJarimehGive(task.fromSeat, chosen);
      }, Math.max(550, speeds.botTurnDelay));
      return () => window.clearTimeout(tid);
    }

    if (
      jarimehExchange.step === 'RECEIVER_RETURN' &&
      task.toSeat !== 'bottom' &&
      jarimehExchange.offeredCard
    ) {
      const tid = window.setTimeout(() => {
        const botHand = hands[task.toSeat];
        const legal = getLegalJarimehReturnCards(
          botHand,
          jarimehExchange.offeredCard!.suit,
          hokm
        );
        if (legal[0]) {
          executeOfflineJarimehReturn(task.toSeat, legal[0]);
        }
      }, Math.max(550, speeds.botTurnDelay));
      return () => window.clearTimeout(tid);
    }
  }, [
    isOnline,
    isPaused,
    isJarimeh3P,
    phase,
    jarimehExchange,
    hokm,
    hands,
    speeds.botTurnDelay,
    executeOfflineJarimehGive,
    executeOfflineJarimehReturn,
  ]);

  const activeExchangeTask =
    viewPhase === 'EXCHANGE_JARIMEH_3P' && viewJarimehExchange
      ? viewJarimehExchange.queue[viewJarimehExchange.currentIndex] ?? null
      : null;

  const isHumanJarimehGive =
    !isPaused &&
    isJarimeh3P &&
    viewPhase === 'EXCHANGE_JARIMEH_3P' &&
    viewJarimehExchange?.step === 'PAYER_PICK' &&
    activeExchangeTask?.fromSeat === 'bottom';

  const isHumanJarimehReturn =
    !isPaused &&
    isJarimeh3P &&
    viewPhase === 'EXCHANGE_JARIMEH_3P' &&
    viewJarimehExchange?.step === 'RECEIVER_RETURN' &&
    activeExchangeTask?.toSeat === 'bottom' &&
    Boolean(viewJarimehExchange?.offeredCard);

  const legalJarimehReturnCards = useMemo(() => {
    if (!isHumanJarimehReturn || !viewJarimehExchange?.offeredCard) return [];
    return getLegalJarimehReturnCards(
      viewHands.bottom,
      viewJarimehExchange.offeredCard.suit,
      viewHokm
    );
  }, [isHumanJarimehReturn, viewJarimehExchange, viewHands.bottom, viewHokm]);

  const legalJarimehReturnIds = useMemo(
    () => new Set(legalJarimehReturnCards.map((c) => c.id)),
    [legalJarimehReturnCards]
  );

  // Auto-preselect the forced return card when human is Receiver
  useEffect(() => {
    if (isHumanJarimehReturn && legalJarimehReturnCards[0]) {
      setSelectedExchangeCardId(legalJarimehReturnCards[0].id);
    }
  }, [isHumanJarimehReturn, legalJarimehReturnCards]);

  const ledSuit = getTrickLedSuit(viewCurrentTrick);
  const isHumanTurn =
    !isPaused && viewPhase === 'PLAYING_TRICK' && viewCurrentTurn === 'bottom';
  const isHumanDiscardTurn =
    !isPaused &&
    effectiveCount === 2 &&
    viewPhase === 'DISCARDING_2P' &&
    !viewDiscardedSeats2P.includes('bottom');

  useEffect(() => {
    if (isHumanTurn) {
      humanPlayLockRef.current = false;
    }
  }, [isHumanTurn, viewCurrentTrick.length]);

  const effectivePlayedCards = useMemo<Card[]>(() => {
    if (!og) return playedCards;
    return og.redJokerPlayed
      ? [{ id: 'joker_red', suit: 'joker', rank: 'JOKER', jokerColor: 'red' }]
      : [];
  }, [og, playedCards]);

  const legalIds = useMemo(() => {
    if (isHumanDiscardTurn || isHumanJarimehGive) {
      return new Set(viewHands.bottom.map((c) => c.id));
    }
    if (isHumanJarimehReturn) {
      return legalJarimehReturnIds;
    }
    if (!isHumanTurn) return new Set<string>();
    return new Set(
      getInteractiveLegalCards(
        viewHands.bottom,
        ledSuit,
        effectiveCount,
        viewCurrentTrick.length,
        effectivePlayedCards,
        viewCurrentTrick
      ).map((c) => c.id)
    );
  }, [
    isHumanDiscardTurn,
    isHumanJarimehGive,
    isHumanJarimehReturn,
    legalJarimehReturnIds,
    isHumanTurn,
    viewHands.bottom,
    ledSuit,
    effectiveCount,
    viewCurrentTrick,
    effectivePlayedCards,
  ]);

  const handleConfirmJarimehGive = useCallback(() => {
    if (!isHumanJarimehGive || !selectedExchangeCardId) {
      soundFx.playInvalidTap();
      showNotice('لطفاً یک کارت برای ارسال انتخاب کنید');
      return;
    }
    const chosen = viewHands.bottom.find((c) => c.id === selectedExchangeCardId);
    if (!chosen) return;
    if (isOnline) {
      soundFx.playDeal();
      onlineClient.jarimehGiveCard(chosen.id);
      setSelectedExchangeCardId(null);
    } else {
      executeOfflineJarimehGive('bottom', chosen);
    }
  }, [
    isHumanJarimehGive,
    selectedExchangeCardId,
    viewHands.bottom,
    isOnline,
    executeOfflineJarimehGive,
    showNotice,
  ]);

  const handleConfirmJarimehReturn = useCallback(
    (explicitCard?: Card) => {
      if (!isHumanJarimehReturn) return;
      const target =
        explicitCard ||
        legalJarimehReturnCards.find((c) => c.id === selectedExchangeCardId) ||
        legalJarimehReturnCards[0];
      if (!target) return;
      if (isOnline) {
        soundFx.playCardSnap();
        onlineClient.jarimehReturnCard(target.id);
        setSelectedExchangeCardId(null);
      } else {
        executeOfflineJarimehReturn('bottom', target);
      }
    },
    [
      isHumanJarimehReturn,
      legalJarimehReturnCards,
      selectedExchangeCardId,
      isOnline,
      executeOfflineJarimehReturn,
    ]
  );

  const executeValidatedHumanPlay = useCallback(
    (card: Card) => {
      humanPlayLockRef.current = true;
      if (isOnline) {
        soundFx.playCardSnap();
        onlineClient.playCard(card.id);
      } else {
        playCardToTrick('bottom', card);
      }
    },
    [isOnline, playCardToTrick]
  );

  const humanCardClickLatestRef = useRef<(card: Card) => void>(() => {});
  humanCardClickLatestRef.current = (card: Card) => {
    if (isHumanDiscardTurn) {
      handleToggleDiscardCard(card);
      return;
    }
    if (isHumanJarimehGive) {
      soundFx.playDeal();
      setSelectedExchangeCardId((prev) => (prev === card.id ? null : card.id));
      return;
    }
    if (isHumanJarimehReturn) {
      if (!legalJarimehReturnIds.has(card.id)) {
        soundFx.playInvalidTap();
        const suitFa =
          viewJarimehExchange?.offeredCard &&
          viewJarimehExchange.offeredCard.suit !== 'joker'
            ? SUIT_NAMES_FA[viewJarimehExchange.offeredCard.suit]
            : '';
        showNotice(`باید بالاترین کارت خال ${suitFa} را برگردانید`);
        return;
      }
      handleConfirmJarimehReturn(card);
      return;
    }
    if (!isHumanTurn || humanPlayLockRef.current) return;
    if (viewCurrentTrick.some((tc) => tc.seat === 'bottom')) return;
    if (!legalIds.has(card.id)) {
      soundFx.playInvalidTap();
      showNotice(`باید خال ${SUIT_NAMES_FA[ledSuit!]} را بازی کنید`);
      return;
    }

    if (effectiveCount === 6 && isBlackJoker(card)) {
      const kotCheck = checkBlackJokerKotViolation(
        card,
        viewHands.bottom,
        viewCurrentTrick,
        effectiveCount,
        effectivePlayedCards
      );
      if (kotCheck.violated && kotCheck.reason) {
        soundFx.playInvalidTap();
        setPendingJokerKotConfirm({ card, reason: kotCheck.reason });
        return;
      }
    }

    executeValidatedHumanPlay(card);
  };

  const handleHumanCardClick = useCallback((card: Card) => {
    humanCardClickLatestRef.current(card);
  }, []);

  const handleNextHand = () => {
    if (isOnline) {
      onlineClient.nextHand();
      return;
    }
    if (!handResult) return;
    setHandNumber((n) => n + 1);
    startDealing5(handResult.nextHakem);
  };

  const handleRestartMatch = () => {
    if (isOnline) {
      onlineClient.nextHand();
      setIsPaused(false);
      return;
    }
    clearAllTransientTimers();
    clearSavedMatch();
    setPlayerNames(initPlayerNamesForCount());
    setUsScore(0);
    setThemScore(0);
    setSeatScores(createSeatRecord(0));
    setPendingJarimehTransfers([]);
    setJarimehExchange(null);
    setSelectedExchangeCardId(null);
    setOfflineJarimehReceipt(null);
    setPendingJokerKotConfirm(null);
    setHandNumber(1);
    setIsPaused(false);
    startHakemDeal();
  };

  const bottomStatusText = useMemo(() => {
    if (statusNotice) return statusNotice;
    if (og && og.statusText && viewPhase !== 'PLAYING_TRICK' && viewPhase !== 'EXCHANGE_JARIMEH_3P') {
      return og.statusText;
    }
    switch (viewPhase) {
      case 'DEALING_HAKEM':
        return 'تعیین حاکم با انداختن کارت';
      case 'HAKEM_FOUND':
        return `حاکم : ${viewPlayerNames[viewHakem]}`;
      case 'DEALING_5':
        return 'در حال پخش کارت‌ها...';
      case 'CHOOSING_HOKM':
        return viewHakem === 'bottom'
          ? 'شما حاکم هستید — حکم را انتخاب کنید'
          : `انتخاب حکم توسط ${viewPlayerNames[viewHakem]}...`;
      case 'DISCARDING_2P':
        return viewDiscardedSeats2P.includes('bottom')
          ? `در انتظار انتخاب ${viewPlayerNames.top}...`
          : '۲ یا ۳ کارت را برای دور انداختن انتخاب کنید';
      case 'DRAWING_2P':
        return viewDrawTurnSeat2P === 'bottom'
          ? 'کارت جدید را نگه دارید یا رد کنید'
          : `برداشتن کارت توسط ${viewPlayerNames[viewDrawTurnSeat2P || 'top']}...`;
      case 'DEALING_8':
        return 'تکمیل دست بازیکنان...';
      case 'EXCHANGE_JARIMEH_3P':
        if (isHumanJarimehGive) return 'یک کارت برای پرداخت جریمه انتخاب کنید';
        if (isHumanJarimehReturn) return 'بالاترین کارت هم‌خال را برگردانید';
        return activeExchangeTask
          ? `تبادل محرمانه جریمه بین ${viewPlayerNames[activeExchangeTask.fromSeat]} و ${viewPlayerNames[activeExchangeTask.toSeat]}...`
          : 'تبادل محرمانه کارت جریمه...';
      case 'PLAYING_TRICK':
        return `نوبت : ${viewPlayerNames[viewCurrentTurn]}`;
      case 'TRICK_COMPLETE':
        return viewWinningTrickSeat
          ? `برنده دست : ${viewPlayerNames[viewWinningTrickSeat]}`
          : '';
      default:
        return '';
    }
  }, [
    statusNotice,
    og,
    viewPhase,
    viewHakem,
    viewPlayerNames,
    viewDiscardedSeats2P,
    viewDrawTurnSeat2P,
    isHumanJarimehGive,
    isHumanJarimehReturn,
    activeExchangeTask,
    viewCurrentTurn,
    viewWinningTrickSeat,
  ]);

  const trickCardBySeat = useMemo(() => {
    const map: Partial<Record<PlayerSeat, Card>> = {};
    for (const tc of viewCurrentTrick) {
      map[tc.seat] = tc.card;
    }
    return map;
  }, [viewCurrentTrick]);

  const humanCardCount = viewHands.bottom.length;

  return (
    <div className={`relative w-full h-dvh flex flex-col ${settings.videoBackgroundEnabled ? 'bg-black' : 'bg-[#100b08]'} overflow-hidden`}>
      {settings.videoBackgroundEnabled && (
        <>
          <video
            className="absolute inset-0 z-0 w-full h-full object-cover pointer-events-none"
            src="/media/game-background.mp4"
            autoPlay
            muted
            loop
            playsInline
            preload="auto"
            aria-hidden="true"
          />
          <div className="absolute inset-0 z-[1] bg-black/55 pointer-events-none" />
        </>
      )}
      {/* Clean Mobile-First Radiant Top Bar (lowered slightly for mobile notch/status clearance) */}
      <header
        data-testid="royal-top-bar"
        className={`relative z-30 w-full bg-gradient-to-r ${palette.headerGradient} animate-radiant-shift border-b-2 ${palette.headerBorder} shadow-[0_6px_26px_rgba(0,0,0,0.78)] px-2 sm:px-5 pt-[max(12px,env(safe-area-inset-top))] pb-2 sm:py-2 min-h-[60px] sm:min-h-[62px] flex items-center justify-between gap-1 sm:gap-2 shrink-0`}
      >
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[1px] bg-gradient-to-r from-transparent via-white/45 to-transparent" />

        {/* Right Side in RTL: Opponent(s) Score Plaque */}
        {effectiveCount === 4 || effectiveCount === 6 ? (
          <div
            className={`flex items-center gap-1 sm:gap-2 px-2 sm:px-3.5 py-1 rounded-xl bg-black/45 border ${palette.badgeBorder} shadow-inner shrink-0`}
            data-testid="them-score"
          >
            <span className="text-[11px] sm:text-sm font-bold text-white/90 whitespace-nowrap">
              حریف
            </span>
            <span className="inline-flex items-center justify-center min-w-[20px] sm:min-w-[22px] h-5 sm:h-6 px-1 sm:px-1.5 rounded-lg bg-black/70 border border-white/20 text-rose-300 font-display font-extrabold text-xs sm:text-sm tabular-nums">
              {viewThemScore}
            </span>
          </div>
        ) : effectiveCount === 2 ? (
          <div
            className={`flex items-center gap-1 sm:gap-2 px-2 sm:px-3.5 py-1 rounded-xl bg-black/45 border ${palette.badgeBorder} shadow-inner min-w-0 shrink`}
            data-testid="them-score"
          >
            {viewHakem === 'top' && <CrownBadge className="w-3.5 h-3.5 shrink-0" />}
            <span className="text-[11px] sm:text-sm font-bold text-white/90 whitespace-nowrap max-w-[54px] sm:max-w-none truncate">
              {viewPlayerNames.top}
            </span>
            <span className="inline-flex items-center justify-center min-w-[20px] sm:min-w-[22px] h-5 sm:h-6 px-1 sm:px-1.5 rounded-lg bg-black/70 border border-white/20 text-rose-300 font-display font-extrabold text-xs sm:text-sm tabular-nums shrink-0">
              {viewSeatScores.top}
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-1 shrink-0" data-testid="three-player-scores">
            {(['right', 'left'] as PlayerSeat[]).map((s) => (
              <div
                key={s}
                title={isJarimeh3P ? 'مجموع جریمه' : 'امتیاز'}
                className={`flex items-center gap-1 px-1.5 sm:px-2 py-1 rounded-lg bg-black/45 border ${palette.badgeBorder} text-[10px] sm:text-xs font-bold text-white`}
              >
                {viewHakem === s && <CrownBadge className="w-3 h-3" />}
                <span className="max-w-[36px] sm:max-w-[66px] truncate">{viewPlayerNames[s]}</span>
                <span
                  className={`font-display font-extrabold tabular-nums ${
                    isJarimeh3P
                      ? viewSeatScores[s] > 0
                        ? 'text-rose-300'
                        : 'text-emerald-300'
                      : palette.accentText
                  }`}
                >
                  {viewSeatScores[s]}
                </span>
              </div>
            ))}
          </div>
        )}

        {/* Center Crest */}
        <div
          className={`${
            effectiveCount === 3 ? 'hidden sm:flex' : 'flex'
          } items-center justify-center gap-1.5 min-w-0 overflow-hidden`}
          data-testid="partner-name"
        >
          <div
            className={`flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3.5 py-1 rounded-full bg-gradient-to-b ${palette.badgeBg} border ${palette.badgeBorder} shadow-md max-w-full overflow-hidden`}
          >
            {effectiveCount === 4 ? (
              <>
                {viewHakem === 'top' && <CrownBadge className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />}
                <span className={`text-[10px] sm:text-sm font-extrabold ${palette.accentText} whitespace-nowrap truncate max-w-[68px] sm:max-w-none`}>
                  {viewPlayerNames.top}
                </span>
                <span className="hidden sm:inline text-[10px] text-white/70 font-bold">
                  • ۴ نفره
                </span>
              </>
            ) : effectiveCount === 6 ? (
              <>
                <Sparkles className={`hidden sm:inline w-3.5 h-3.5 ${palette.accentText} shrink-0`} />
                <span className={`text-[10px] sm:text-sm font-extrabold ${palette.accentText} whitespace-nowrap truncate`}>
                  ۶ نفره جوکر
                </span>
                <span className="hidden sm:inline text-[10px] text-emerald-300/90 font-bold truncate max-w-[140px]">
                  • یاران: {viewPlayerNames.topRight} و {viewPlayerNames.topLeft}
                </span>
              </>
            ) : (
              <>
                <Sparkles className={`hidden sm:inline w-3.5 h-3.5 ${palette.accentText} shrink-0`} />
                <span className={`text-[10px] sm:text-sm font-extrabold ${palette.accentText} whitespace-nowrap truncate`}>
                  حکم {PLAYER_COUNT_LABEL[effectiveCount]}
                  {isJarimeh3P ? ' جریمه' : ''}
                </span>
              </>
            )}
            {isOnline && onlineRoom && (
              <span
                dir="ltr"
                className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-950/90 border border-emerald-400/50 text-[10px] font-display font-bold text-emerald-300"
              >
                <Wifi className="w-2.5 h-2.5" />
                {onlineRoom.roomCode}
              </span>
            )}
          </div>
        </div>

        {/* Left Side in RTL: Our Score Plaque + Chat + Menu Button */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          <div
            className={`flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3.5 py-1 rounded-xl bg-black/45 border ${palette.badgeBorder} shadow-inner`}
            data-testid="us-score"
            title={isJarimeh3P ? 'مجموع جریمه‌های شما' : 'امتیاز شما'}
          >
            {viewHakem === 'bottom' && <CrownBadge className="w-3.5 h-3.5 shrink-0" />}
            <span className="text-[11px] sm:text-sm font-bold text-emerald-100 whitespace-nowrap">
              {effectiveCount === 4 || effectiveCount === 6
                ? 'ما'
                : isJarimeh3P
                  ? 'جریمه شما'
                  : 'شما'}
            </span>
            <span
              className={`inline-flex items-center justify-center min-w-[20px] sm:min-w-[22px] h-5 sm:h-6 px-1 sm:px-1.5 rounded-lg bg-black/70 border border-white/20 font-display font-extrabold text-xs sm:text-sm tabular-nums ${
                isJarimeh3P && viewSeatScores.bottom > 0
                  ? 'text-rose-300'
                  : 'text-emerald-300'
              }`}
            >
              {effectiveCount === 4 || effectiveCount === 6 ? viewUsScore : viewSeatScores.bottom}
            </span>
          </div>

          {isOnline && (
            <button
              type="button"
              onClick={handleToggleChat}
              aria-label="چت اتاق"
              data-testid="online-chat-toggle-btn"
              className={`relative h-8 w-8 sm:w-auto sm:h-9 sm:px-3 rounded-xl bg-black/50 hover:bg-black/70 border ${
                unreadChatCount > 0 ? 'border-red-400/90 shadow-[0_0_14px_rgba(239,68,68,0.45)]' : palette.badgeBorder
              } shadow-md flex items-center justify-center gap-1 text-white font-bold text-xs transition-all active:scale-95 cursor-pointer`}
            >
              <span className="relative flex items-center justify-center">
                <MessageSquare className={`w-4 h-4 ${palette.accentText}`} />
                {unreadChatCount > 0 && (
                  <span
                    data-testid="online-chat-unread-dot"
                    className="absolute -top-1.5 -right-1.5 flex h-2.5 w-2.5"
                    aria-label="پیام جدید"
                  >
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-85" />
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-500 ring-1 ring-white" />
                  </span>
                )}
              </span>
              <span className="hidden sm:inline">چت</span>
              {unreadChatCount > 0 && (
                <span
                  data-testid="online-chat-unread"
                  className="absolute -bottom-1 -left-1 sm:static min-w-[16px] h-[16px] px-1 rounded-full bg-red-600 text-white font-display text-[9px] sm:text-[10px] font-extrabold flex items-center justify-center shadow ring-1 ring-black/60 sm:ring-0"
                >
                  {unreadChatCount > 9 ? '9+' : unreadChatCount}
                </span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsPaused(true)}
            aria-label="منو و تنظیمات بازی"
            data-testid="pause-btn"
            className={`h-8 sm:h-9 px-2.5 sm:px-3.5 rounded-xl bg-gradient-to-b ${palette.primaryBtnGradient} hover:brightness-115 border ${palette.primaryBtnBorder} shadow-md flex items-center justify-center gap-1.5 text-white font-bold text-xs sm:text-sm transition-all active:scale-95 cursor-pointer`}
          >
            <Menu className="w-4 h-4" />
            <span className="hidden sm:inline">منو</span>
          </button>
        </div>
      </header>

      {/* Main Carpet Table Stage */}
      <main className="relative flex-1 w-full flex items-center justify-center overflow-hidden bg-[#0c140f]">
        <div
          className={`relative w-full max-w-[780px] h-full shadow-[0_0_70px_rgba(0,0,0,0.88)] border-x border-white/10 overflow-hidden`}
        >
          <CarpetSurface
            presetId={settings.carpetId}
            className="absolute inset-0 w-full h-full"
          />

          <ConfettiBurst triggerKey={confettiTrigger} mode={confettiMode} />

          {/* Floating Clickable Preview Toast when another player sends a chat message */}
          {isOnline && chatPreviewToast && !chatOpen && (
            <button
              type="button"
              onClick={handleOpenChat}
              data-testid="online-chat-preview-toast"
              className="absolute top-2.5 left-1/2 -translate-x-1/2 z-40 max-w-[88%] flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-[#19120c]/95 hover:bg-[#241a11] border border-red-400/75 shadow-[0_10px_28px_rgba(0,0,0,0.75)] text-right animate-card-in cursor-pointer"
            >
              <span className="w-2.5 h-2.5 rounded-full bg-red-500 shrink-0 animate-pulse" />
              <div className="min-w-0 text-xs leading-snug">
                <span className={`font-extrabold ${palette.accentText} ml-1.5`}>
                  {chatPreviewToast.senderName}:
                </span>
                <span className="text-white/95 truncate inline-block max-w-[200px] sm:max-w-[280px] align-bottom">
                  {chatPreviewToast.text}
                </span>
              </div>
            </button>
          )}

          {/* Online Reconnecting / Disconnected Strip (only visible when internet drops) */}
          {isOnline && (connState === 'reconnecting' || connState === 'disconnected') && (
            <div
              data-testid="online-reconnecting-banner"
              className="absolute top-2 left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-950/95 border border-amber-400/70 text-amber-100 text-xs font-bold shadow-xl whitespace-nowrap"
            >
              {connState === 'reconnecting' ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-300" />
              ) : (
                <WifiOff className="w-3.5 h-3.5 text-rose-400" />
              )}
              <span>
                {connState === 'reconnecting'
                  ? 'در حال اتصال مجدد به میز محلی...'
                  : 'اتصال وای‌فای/نقطه اتصال قطع شد'}
              </span>
              <button
                type="button"
                onClick={() => void onlineClient.reconnectNow()}
                className="px-2 py-0.5 rounded-full bg-amber-400/20 hover:bg-amber-400/35 border border-amber-300/50 text-[11px] text-amber-200 cursor-pointer"
              >
                تلاش مجدد
              </button>
            </div>
          )}

          {/* Top Seat Curved Fan Hand (2P, 4P, and 6P) */}
          {(effectiveCount === 2 || effectiveCount === 4 || effectiveCount === 6) && (
            <div className="absolute top-1.5 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center gap-1 pointer-events-none">
              <div className="flex items-center justify-center" dir="ltr">
                {viewHands.top.map((c, idx) => {
                  const total = viewHands.top.length;
                  const offset = idx - (total - 1) / 2;
                  return (
                    <div
                      key={c.id}
                      style={{
                        marginLeft: idx === 0 ? 0 : effectiveCount === 6 ? '-20px' : '-24px',
                        transform: `translateY(${Math.pow(offset, 2) * 0.25}px) rotate(${
                          -offset * 1.45
                        }deg)`,
                      }}
                    >
                      <PlayingCard
                        faceDown
                        cardBackId={settings.cardBackId}
                        size="xs"
                        className="!w-7 !h-10 sm:!w-9 sm:!h-13"
                      />
                    </div>
                  );
                })}
              </div>
              {(effectiveCount === 2 || effectiveCount === 6) && (
                <div
                  className={`flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-black/75 border ${
                    effectiveCount === 6
                      ? viewCurrentTurn === 'top' && viewPhase === 'PLAYING_TRICK'
                        ? 'ring-2 ring-amber-400 text-amber-300 border-amber-300'
                        : 'border-rose-400/50 text-white'
                      : `${palette.badgeBorder} text-white`
                  } text-[10px] sm:text-[11px] font-bold`}
                >
                  {viewHakem === 'top' && <CrownBadge className="w-3 h-3" />}
                  {isOnline && og && !og.isBotSeat.top && !og.connectedSeat.top && (
                    <span
                      title="در حال اتصال مجدد"
                      className="w-2 h-2 rounded-full bg-amber-400 animate-pulse shrink-0"
                    />
                  )}
                  <span>{viewPlayerNames.top}</span>
                  {effectiveCount === 2 && (
                    <span className={`${palette.accentText} font-display tabular-nums`}>
                      ({viewSeatTricks.top})
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Hokm Trump Badge */}
          {viewHokm && (
            <motion.div
              initial={{ opacity: 0, scale: 0.85, y: -8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              data-testid="hokm-badge"
              className={`absolute left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 bg-gradient-to-b from-[#1e1810]/95 to-[#0f0c08]/95 text-white px-3.5 py-1.5 rounded-xl border ${palette.frameBorder} shadow-[0_6px_18px_rgba(0,0,0,0.65)] ${
                effectiveCount === 2 || effectiveCount === 6
                  ? 'top-[90px] sm:top-[106px]'
                  : 'top-[68px] sm:top-[74px]'
              }`}
            >
              <span className="text-xs sm:text-sm font-bold">حکم :</span>
              <span className="inline-flex items-center justify-center w-6 h-6 rounded bg-gradient-to-b from-white to-neutral-100 shadow-xs border border-neutral-300">
                <SuitGlyph suit={viewHokm} realistic className="w-4 h-4" />
              </span>
            </motion.div>
          )}

          {/* Right Opponent — Curved Lengthwise Vertical Arc (3P & 4P) */}
          {(effectiveCount === 3 || effectiveCount === 4) && (
            <div
              data-testid="right-player"
              className="absolute right-2 sm:right-4 top-[42%] -translate-y-1/2 z-10 flex flex-col items-center gap-2 pointer-events-none"
            >
              <div className="relative z-20 flex items-center gap-1">
                {viewHakem === 'right' && <CrownBadge className="w-3.5 h-3.5" />}
                <span
                  className={`text-[11px] sm:text-xs font-bold px-2 py-0.5 rounded-full bg-black/80 border ${palette.badgeBorder} text-white whitespace-nowrap shadow-md ${
                    viewCurrentTurn === 'right' &&
                    (viewPhase === 'PLAYING_TRICK' || viewPhase === 'EXCHANGE_JARIMEH_3P')
                      ? 'ring-2 ring-amber-400 text-amber-300'
                      : ''
                  }`}
                >
                  {viewPlayerNames.right}
                  {isOnline && og && !og.isBotSeat.right && !og.connectedSeat.right && (
                    <span
                      title="در حال اتصال مجدد"
                      className="inline-block w-2 h-2 rounded-full bg-amber-400 animate-pulse mr-1 align-middle"
                    />
                  )}
                  {effectiveCount === 3
                    ? isJarimeh3P
                      ? ` • ${JARIMEH_ROLE_LABELS_FA[jarimehRoles.right]} (${viewSeatTricks.right}/${jarimehQuotas.right})`
                      : ` (${viewSeatTricks.right})`
                    : ''}
                </span>
              </div>
              <div className="flex flex-col items-center mt-1">
                {viewHands.right.map((c, idx) => {
                  const total = viewHands.right.length;
                  const offset = idx - (total - 1) / 2;
                  const maxOff = Math.max(1, (total - 1) / 2);
                  const bowX = -((1 - Math.pow(offset / maxOff, 2)) * 12);
                  const rot = 90 + offset * (total > 12 ? 1.65 : 2.3);
                  return (
                    <div
                      key={c.id}
                      style={{
                        marginTop: idx === 0 ? 0 : effectiveCount === 3 ? '-32px' : '-28px',
                        transform: `translateX(${bowX.toFixed(1)}px) rotate(${rot.toFixed(1)}deg)`,
                      }}
                    >
                      <PlayingCard
                        faceDown
                        cardBackId={settings.cardBackId}
                        size="xs"
                        className="!w-7 !h-10 sm:!w-9 sm:!h-12"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Left Opponent — Curved Lengthwise Vertical Arc (3P & 4P) */}
          {(effectiveCount === 3 || effectiveCount === 4) && (
            <div
              data-testid="left-player"
              className="absolute left-2 sm:left-4 top-[42%] -translate-y-1/2 z-10 flex flex-col items-center gap-2 pointer-events-none"
            >
              <div className="relative z-20 flex items-center gap-1">
                {viewHakem === 'left' && <CrownBadge className="w-3.5 h-3.5" />}
                <span
                  className={`text-[11px] sm:text-xs font-bold px-2 py-0.5 rounded-full bg-black/80 border ${palette.badgeBorder} text-white whitespace-nowrap shadow-md ${
                    viewCurrentTurn === 'left' &&
                    (viewPhase === 'PLAYING_TRICK' || viewPhase === 'EXCHANGE_JARIMEH_3P')
                      ? 'ring-2 ring-amber-400 text-amber-300'
                      : ''
                  }`}
                >
                  {viewPlayerNames.left}
                  {isOnline && og && !og.isBotSeat.left && !og.connectedSeat.left && (
                    <span
                      title="در حال اتصال مجدد"
                      className="inline-block w-2 h-2 rounded-full bg-amber-400 animate-pulse mr-1 align-middle"
                    />
                  )}
                  {effectiveCount === 3
                    ? isJarimeh3P
                      ? ` • ${JARIMEH_ROLE_LABELS_FA[jarimehRoles.left]} (${viewSeatTricks.left}/${jarimehQuotas.left})`
                      : ` (${viewSeatTricks.left})`
                    : ''}
                </span>
              </div>
              <div className="flex flex-col items-center mt-1">
                {viewHands.left.map((c, idx) => {
                  const total = viewHands.left.length;
                  const offset = idx - (total - 1) / 2;
                  const maxOff = Math.max(1, (total - 1) / 2);
                  const bowX = (1 - Math.pow(offset / maxOff, 2)) * 12;
                  const rot = -90 - offset * (total > 12 ? 1.65 : 2.3);
                  return (
                    <div
                      key={c.id}
                      style={{
                        marginTop: idx === 0 ? 0 : effectiveCount === 3 ? '-32px' : '-28px',
                        transform: `translateX(${bowX.toFixed(1)}px) rotate(${rot.toFixed(1)}deg)`,
                      }}
                    >
                      <PlayingCard
                        faceDown
                        cardBackId={settings.cardBackId}
                        size="xs"
                        className="!w-7 !h-10 sm:!w-9 sm:!h-12"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 6-Player Side Seats (topRight & bottomRight on right, topLeft & bottomLeft on left) */}
          {effectiveCount === 6 && (
            <>
              {(
                [
                  {
                    seat: 'topRight' as PlayerSeat,
                    posClass: 'right-1.5 sm:right-4 top-[19%]',
                    isTeammate: true,
                    dir: 1,
                  },
                  {
                    seat: 'bottomRight' as PlayerSeat,
                    posClass: 'right-1.5 sm:right-4 top-[50%]',
                    isTeammate: false,
                    dir: 1,
                  },
                  {
                    seat: 'topLeft' as PlayerSeat,
                    posClass: 'left-1.5 sm:left-4 top-[19%]',
                    isTeammate: true,
                    dir: -1,
                  },
                  {
                    seat: 'bottomLeft' as PlayerSeat,
                    posClass: 'left-1.5 sm:left-4 top-[50%]',
                    isTeammate: false,
                    dir: -1,
                  },
                ]
              ).map(({ seat, posClass, isTeammate, dir }) => (
                <div
                  key={seat}
                  data-testid={`seat-6p-${seat}`}
                  className={`absolute ${posClass} z-10 flex flex-col items-center gap-1 pointer-events-none`}
                >
                  <div className="relative z-20 flex items-center gap-1">
                    {viewHakem === seat && <CrownBadge className="w-3 h-3" />}
                    <span
                      className={`text-[10px] sm:text-xs font-bold px-2 py-0.5 rounded-full border whitespace-nowrap shadow-md ${
                        isTeammate
                          ? 'bg-emerald-950/90 border-emerald-400/65 text-emerald-100'
                          : 'bg-black/85 border-rose-400/50 text-white'
                      } ${
                        viewCurrentTurn === seat && viewPhase === 'PLAYING_TRICK'
                          ? 'ring-2 ring-amber-400 text-amber-300'
                          : ''
                      }`}
                    >
                      {isTeammate ? `یار • ${viewPlayerNames[seat]}` : viewPlayerNames[seat]}
                    </span>
                  </div>
                  <div className="flex flex-col items-center mt-0.5">
                    {viewHands[seat].map((c, idx) => {
                      const total = viewHands[seat].length;
                      const offset = idx - (total - 1) / 2;
                      const rot = dir * 90 + offset * (dir * 2.2);
                      return (
                        <div
                          key={c.id}
                          style={{
                            marginTop: idx === 0 ? 0 : '-33px',
                            transform: `rotate(${rot.toFixed(1)}deg)`,
                          }}
                        >
                          <PlayingCard
                            faceDown
                            cardBackId={settings.cardBackId}
                            size="xs"
                            className="!w-6 !h-9 sm:!w-8 sm:!h-11"
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </>
          )}

          {/* Larger, Clearly Visible Won-Trick Stacks (7-hand stacks) */}
          <div className="absolute bottom-[134px] sm:bottom-[162px] left-2.5 sm:left-5 z-10 flex flex-col items-start gap-1 pointer-events-none">
            {isJarimeh3P &&
              (viewPhase === 'PLAYING_TRICK' ||
                viewPhase === 'TRICK_COMPLETE' ||
                viewPhase === 'EXCHANGE_JARIMEH_3P') && (
                <div
                  data-testid="human-jarimeh-quota"
                  className="px-2.5 py-0.5 rounded-full bg-black/80 border border-amber-400/55 text-[11px] font-bold text-amber-200 shadow-md tabular-nums"
                >
                  {JARIMEH_ROLE_LABELS_FA[jarimehRoles.bottom]} • سهمیه: {viewSeatTricks.bottom}/
                  {jarimehQuotas.bottom}
                </div>
              )}
            <TrickPileStacks
              count={
                effectiveCount === 4 || effectiveCount === 6
                  ? viewUsTricks
                  : viewSeatTricks.bottom
              }
              cardBackId={settings.cardBackId}
              align="left"
            />
          </div>
          <div className="absolute top-[70px] sm:top-[76px] right-2.5 sm:right-5 z-10 pointer-events-none">
            <TrickPileStacks
              count={viewThemTricks}
              cardBackId={settings.cardBackId}
              align="right"
            />
          </div>

          {/* Center Play Zone (Deck + Flying Deal Cards + Hakem Reveal + Trick) */}
          <div
            data-testid="trick-zone"
            className="absolute left-1/2 top-[43%] -translate-x-1/2 -translate-y-1/2 w-[235px] h-[255px] sm:w-[300px] sm:h-[310px] z-20 pointer-events-none"
          >
            {(viewPhase === 'DEALING_HAKEM' ||
              viewPhase === 'HAKEM_FOUND' ||
              viewPhase === 'DEALING_5' ||
              viewPhase === 'DEALING_8') && (
              <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
                <PlayingCard
                  faceDown
                  cardBackId={settings.cardBackId}
                  size="md"
                  className="shadow-2xl"
                />
              </div>
            )}

            {/* Smooth Velocity-Matched Flying Cards Dealing from Center Deck */}
            <AnimatePresence>
              {flyingDealCards.map((item) => {
                const target = DEAL_TARGET_OFFSETS[item.targetSeat];
                return (
                  <motion.div
                    key={item.id}
                    initial={{ x: 0, y: 0, scale: 0.72, rotate: -6, opacity: 0.95 }}
                    animate={{
                      x: target.x,
                      y: target.y,
                      scale: 0.9,
                      rotate: target.rotate,
                      opacity: 0.15,
                    }}
                    exit={{ opacity: 0 }}
                    transition={{
                      duration: speeds.dealFlightSec,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-40"
                  >
                    <PlayingCard
                      faceDown={item.faceDown}
                      card={item.card}
                      cardBackId={settings.cardBackId}
                      size="sm"
                    />
                  </motion.div>
                );
              })}
            </AnimatePresence>

            {/* Hakem Deal Reveal Cards */}
            {(viewPhase === 'DEALING_HAKEM' || viewPhase === 'HAKEM_FOUND') && (
              <>
                {effectiveCount === 6 ? (
                  <>
                    {(
                      [
                        { seat: 'top' as PlayerSeat, cls: 'top-0 left-1/2 -translate-x-1/2', ix: 0, iy: 28 },
                        { seat: 'topRight' as PlayerSeat, cls: 'top-7 right-0', ix: -24, iy: 16 },
                        { seat: 'bottomRight' as PlayerSeat, cls: 'bottom-7 right-0', ix: -24, iy: -16 },
                        { seat: 'bottom' as PlayerSeat, cls: 'bottom-0 left-1/2 -translate-x-1/2', ix: 0, iy: -28 },
                        { seat: 'bottomLeft' as PlayerSeat, cls: 'bottom-7 left-0', ix: 24, iy: -16 },
                        { seat: 'topLeft' as PlayerSeat, cls: 'top-7 left-0', ix: 24, iy: 16 },
                      ]
                    ).map(({ seat, cls, ix, iy }) => {
                      const card = viewHakemRevealCards[seat];
                      if (!card) return null;
                      return (
                        <motion.div
                          key={`hk6_${seat}_${card.id}`}
                          initial={{ scale: 0.75, opacity: 0, x: ix, y: iy }}
                          animate={{ scale: 1, opacity: 1, x: 0, y: 0 }}
                          transition={{ duration: speeds.cardPlaySec, ease: [0.22, 1, 0.36, 1] }}
                          className={`absolute ${cls}`}
                        >
                          <PlayingCard card={card} size="sm" />
                        </motion.div>
                      );
                    })}
                  </>
                ) : (
                  <>
                    {viewHakemRevealCards.top && (
                      <motion.div
                        key={`hk_top_${viewHakemRevealCards.top.id}`}
                        initial={{ scale: 0.75, opacity: 0, y: 32 }}
                        animate={{ scale: 1, opacity: 1, y: 0 }}
                        transition={{ duration: speeds.cardPlaySec, ease: [0.22, 1, 0.36, 1] }}
                        className="absolute top-0 left-1/2 -translate-x-1/2"
                      >
                        <PlayingCard card={viewHakemRevealCards.top} size="sm" />
                      </motion.div>
                    )}
                    {viewHakemRevealCards.right && (
                      <motion.div
                        key={`hk_right_${viewHakemRevealCards.right.id}`}
                        initial={{ scale: 0.75, opacity: 0, x: -32 }}
                        animate={{ scale: 1, opacity: 1, x: 0 }}
                        transition={{ duration: speeds.cardPlaySec, ease: [0.22, 1, 0.36, 1] }}
                        className="absolute right-0 top-1/2 -translate-y-1/2"
                      >
                        <PlayingCard card={viewHakemRevealCards.right} size="sm" />
                      </motion.div>
                    )}
                    {viewHakemRevealCards.bottom && (
                      <motion.div
                        key={`hk_bottom_${viewHakemRevealCards.bottom.id}`}
                        initial={{ scale: 0.75, opacity: 0, y: -32 }}
                        animate={{ scale: 1, opacity: 1, y: 0 }}
                        transition={{ duration: speeds.cardPlaySec, ease: [0.22, 1, 0.36, 1] }}
                        className="absolute bottom-0 left-1/2 -translate-x-1/2"
                      >
                        <PlayingCard card={viewHakemRevealCards.bottom} size="sm" />
                      </motion.div>
                    )}
                    {viewHakemRevealCards.left && (
                      <motion.div
                        key={`hk_left_${viewHakemRevealCards.left.id}`}
                        initial={{ scale: 0.75, opacity: 0, x: 32 }}
                        animate={{ scale: 1, opacity: 1, x: 0 }}
                        transition={{ duration: speeds.cardPlaySec, ease: [0.22, 1, 0.36, 1] }}
                        className="absolute left-0 top-1/2 -translate-y-1/2"
                      >
                        <PlayingCard card={viewHakemRevealCards.left} size="sm" />
                      </motion.div>
                    )}
                  </>
                )}
              </>
            )}

            {/* Active Trick Cards */}
            {(viewPhase === 'PLAYING_TRICK' || viewPhase === 'TRICK_COMPLETE') && (
              <>
                {effectiveCount === 6 ? (
                  <>
                    {(
                      [
                        { seat: 'top' as PlayerSeat, cls: 'top-1 left-1/2 -translate-x-1/2', ix: 0, iy: -42 },
                        { seat: 'topRight' as PlayerSeat, cls: 'top-8 right-1 sm:right-2', ix: 42, iy: -22 },
                        { seat: 'bottomRight' as PlayerSeat, cls: 'bottom-8 right-1 sm:right-2', ix: 42, iy: 22 },
                        { seat: 'bottom' as PlayerSeat, cls: 'bottom-1 left-1/2 -translate-x-1/2', ix: 0, iy: 42 },
                        { seat: 'bottomLeft' as PlayerSeat, cls: 'bottom-8 left-1 sm:left-2', ix: -42, iy: 22 },
                        { seat: 'topLeft' as PlayerSeat, cls: 'top-8 left-1 sm:left-2', ix: -42, iy: -22 },
                      ]
                    ).map(({ seat, cls, ix, iy }) => {
                      const card = trickCardBySeat[seat];
                      if (!card) return null;
                      const isWin = viewWinningTrickSeat === seat;
                      return (
                        <motion.div
                          key={`tr6_${seat}_${card.id}`}
                          initial={{ x: ix, y: iy, scale: 0.82, opacity: 0 }}
                          animate={{
                            x: 0,
                            y: 0,
                            scale: isWin ? 1.07 : 1,
                            opacity: 1,
                          }}
                          transition={{ duration: speeds.cardPlaySec, ease: [0.22, 1, 0.36, 1] }}
                          className={`absolute ${cls} ${
                            isWin ? 'ring-2 ring-amber-400 rounded-md z-30' : 'z-10'
                          }`}
                        >
                          <PlayingCard card={card} size="sm" className="sm:!w-[66px] sm:!h-[94px]" />
                        </motion.div>
                      );
                    })}
                  </>
                ) : (
                  <>
                    {trickCardBySeat.top && (
                      <motion.div
                        key={`tr_top_${trickCardBySeat.top.id}`}
                        initial={{ y: -48, scale: 0.82, opacity: 0 }}
                        animate={{
                          y: 0,
                          scale: viewWinningTrickSeat === 'top' ? 1.07 : 1,
                          opacity: 1,
                        }}
                        transition={{ duration: speeds.cardPlaySec, ease: [0.22, 1, 0.36, 1] }}
                        className={`absolute top-2 left-1/2 -translate-x-1/2 ${
                          viewWinningTrickSeat === 'top'
                            ? 'ring-2 ring-amber-400 rounded-lg z-30'
                            : 'z-10'
                        }`}
                      >
                        <PlayingCard card={trickCardBySeat.top} size="md" />
                      </motion.div>
                    )}
                    {trickCardBySeat.left && (
                      <motion.div
                        key={`tr_left_${trickCardBySeat.left.id}`}
                        initial={{ x: -48, scale: 0.82, opacity: 0 }}
                        animate={{
                          x: 0,
                          scale: viewWinningTrickSeat === 'left' ? 1.07 : 1,
                          opacity: 1,
                        }}
                        transition={{ duration: speeds.cardPlaySec, ease: [0.22, 1, 0.36, 1] }}
                        className={`absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 ${
                          viewWinningTrickSeat === 'left'
                            ? 'ring-2 ring-amber-400 rounded-lg z-30'
                            : 'z-10'
                        }`}
                      >
                        <PlayingCard card={trickCardBySeat.left} size="md" />
                      </motion.div>
                    )}
                    {trickCardBySeat.right && (
                      <motion.div
                        key={`tr_right_${trickCardBySeat.right.id}`}
                        initial={{ x: 48, scale: 0.82, opacity: 0 }}
                        animate={{
                          x: 0,
                          scale: viewWinningTrickSeat === 'right' ? 1.07 : 1,
                          opacity: 1,
                        }}
                        transition={{ duration: speeds.cardPlaySec, ease: [0.22, 1, 0.36, 1] }}
                        className={`absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 ${
                          viewWinningTrickSeat === 'right'
                            ? 'ring-2 ring-amber-400 rounded-lg z-30'
                            : 'z-10'
                        }`}
                      >
                        <PlayingCard card={trickCardBySeat.right} size="md" />
                      </motion.div>
                    )}
                    {trickCardBySeat.bottom && (
                      <motion.div
                        key={`tr_bottom_${trickCardBySeat.bottom.id}`}
                        initial={{ y: 48, scale: 0.84, opacity: 0 }}
                        animate={{
                          y: 0,
                          scale: viewWinningTrickSeat === 'bottom' ? 1.07 : 1,
                          opacity: 1,
                        }}
                        transition={{ duration: speeds.cardPlaySec, ease: [0.22, 1, 0.36, 1] }}
                        className={`absolute bottom-2 left-1/2 -translate-x-1/2 ${
                          viewWinningTrickSeat === 'bottom'
                            ? 'ring-2 ring-amber-400 rounded-lg z-30'
                            : 'z-20'
                        }`}
                      >
                        <PlayingCard card={trickCardBySeat.bottom} size="md" />
                      </motion.div>
                    )}
                  </>
                )}
              </>
            )}
          </div>

          {/* 2-Player Phase 1: Discard 2 or 3 Cards Dialog */}
          {effectiveCount === 2 &&
            viewPhase === 'DISCARDING_2P' &&
            !isPaused && (
              <motion.div
                initial={{ scale: 0.92, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                data-testid="discard-2p-panel"
                className="absolute left-1/2 top-[41%] -translate-x-1/2 -translate-y-1/2 z-30 bg-gradient-to-b from-[#1e170e]/95 to-[#0f0c07]/95 border-2 border-amber-400/75 rounded-2xl p-4 sm:p-5 shadow-[0_18px_45px_rgba(0,0,0,0.75)] w-[290px] sm:w-[340px] text-center"
              >
                {viewDiscardedSeats2P.includes('bottom') ? (
                  <p className="text-sm sm:text-base font-bold text-amber-200 py-3">
                    کارت‌های شما دور انداخته شد. در انتظار {viewPlayerNames.top}...
                  </p>
                ) : (
                  <>
                    <h2 className="text-sm sm:text-base font-extrabold text-amber-200 mb-1.5">
                      حکم: {viewHokm ? SUIT_NAMES_FA[viewHokm] : ''} — دور انداختن کارت
                    </h2>
                    <p className="text-xs text-white/80 mb-3.5 leading-relaxed">
                      از بین ۵ کارت پایین، <span className="text-amber-300 font-bold">۲ یا ۳ کارت</span> ضعیف را انتخاب کنید و دور بیندازید
                    </p>
                    <button
                      type="button"
                      onClick={handleConfirm2PDiscard}
                      disabled={selectedDiscardIds.length !== 2 && selectedDiscardIds.length !== 3}
                      data-testid="confirm-discard-2p-btn"
                      className={`w-full py-2.5 px-4 rounded-xl border font-extrabold text-sm flex items-center justify-center gap-2 transition-all ${
                        selectedDiscardIds.length === 2 || selectedDiscardIds.length === 3
                          ? 'bg-gradient-to-b from-[#dc2626] to-[#7f1d1d] border-amber-300 text-amber-50 shadow-lg cursor-pointer hover:brightness-110'
                          : 'bg-white/10 border-white/15 text-white/40 cursor-not-allowed'
                      }`}
                    >
                      <Check className="w-4 h-4" />
                      <span>
                        دور انداختن ({selectedDiscardIds.length} کارت انتخاب‌شده)
                      </span>
                    </button>
                  </>
                )}
              </motion.div>
            )}

          {/* 2-Player Phase 2: Draw-or-Discard Deck Inspection */}
          {effectiveCount === 2 && viewPhase === 'DRAWING_2P' && !isPaused && (
            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              data-testid="draw-2p-panel"
              className="absolute left-1/2 top-[41%] -translate-x-1/2 -translate-y-1/2 z-30 bg-gradient-to-b from-[#1e170e]/95 to-[#0f0c07]/95 border-2 border-amber-400/75 rounded-2xl p-4 sm:p-5 shadow-[0_18px_45px_rgba(0,0,0,0.8)] w-[295px] sm:w-[350px] text-center"
            >
              <div className="flex items-center justify-between text-[11px] font-bold text-amber-200/80 mb-3">
                <span>باقیمانده دست: {viewDrawDeckCount2P} کارت</span>
                <span>تعداد کارت شما: {humanCardCount} / ۱۳</span>
              </div>

              {viewDrawTurnSeat2P === 'bottom' && viewPendingDrawCard2P ? (
                <div className="flex flex-col items-center gap-3">
                  <p className="text-xs sm:text-sm font-bold text-white">
                    کارت کشیده‌شده از بانک — نگه می‌دارید یا رد می‌کنید؟
                  </p>
                  <div className="flex items-center justify-center gap-4 my-1">
                    <PlayingCard
                      faceDown
                      cardBackId={settings.cardBackId}
                      size="sm"
                      className="opacity-80"
                    />
                    <motion.div
                      key={viewPendingDrawCard2P.id}
                      initial={{ scale: 0.75, rotateY: 90 }}
                      animate={{ scale: 1.05, rotateY: 0 }}
                      transition={{ type: 'spring', stiffness: 320, damping: 22 }}
                    >
                      <PlayingCard card={viewPendingDrawCard2P} size="md" />
                    </motion.div>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 w-full">
                    <button
                      type="button"
                      onClick={() => handleHuman2PDrawDecision(true)}
                      data-testid="draw-keep-btn"
                      className="py-2.5 px-3 rounded-xl bg-gradient-to-b from-[#2f9c3e] to-[#1f702a] border border-amber-300/70 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer hover:brightness-110 shadow-md"
                    >
                      <Check className="w-4 h-4" />
                      <span>برمی‌دارم</span>
                    </button>
                    <button
                      type="button"
                      disabled={!viewPendingDrawCanDiscard2P}
                      onClick={() => handleHuman2PDrawDecision(false)}
                      data-testid="draw-discard-btn"
                      className={`py-2.5 px-3 rounded-xl border font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-all ${
                        viewPendingDrawCanDiscard2P
                          ? 'bg-gradient-to-b from-[#c81e1e] to-[#7f1d1d] border-amber-300/70 text-amber-50 cursor-pointer hover:brightness-110 shadow-md'
                          : 'bg-white/10 border-white/10 text-white/35 cursor-not-allowed'
                      }`}
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>بنداز بیرون</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="py-4 flex flex-col items-center gap-2">
                  <PlayingCard
                    faceDown
                    cardBackId={settings.cardBackId}
                    size="sm"
                  />
                  <p className="text-xs sm:text-sm font-bold text-amber-200 mt-1">
                    {viewPlayerNames[viewDrawTurnSeat2P || 'top']} در حال کشیدن کارت است...
                  </p>
                </div>
              )}
            </motion.div>
          )}

          {/* 3-Player Jarimeh 9-5-3 Private Penalty Card Exchange Panel */}
          {isJarimeh3P &&
            viewPhase === 'EXCHANGE_JARIMEH_3P' &&
            viewJarimehExchange &&
            activeExchangeTask &&
            !isPaused && (
              <motion.div
                initial={{ scale: 0.92, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                data-testid="jarimeh-exchange-panel"
                className={`absolute left-1/2 top-[41%] -translate-x-1/2 -translate-y-1/2 z-30 bg-gradient-to-b from-[#1d140f]/96 to-[#0e0a07]/96 border-2 ${palette.frameBorder} ${palette.frameGlow} rounded-2xl p-4 sm:p-5 shadow-[0_18px_45px_rgba(0,0,0,0.85)] w-[300px] sm:w-[360px] text-center`}
              >
                <div className="flex items-center justify-center gap-1.5 text-[11px] font-bold text-amber-300 mb-2">
                  <Lock className="w-3.5 h-3.5" />
                  <span>
                    تبادل محرمانه کارت جریمه ({viewJarimehExchange.currentIndex + 1} از{' '}
                    {viewJarimehExchange.queue.length})
                  </span>
                </div>

                {isHumanJarimehGive ? (
                  <div className="flex flex-col items-center gap-3">
                    <p className="text-xs sm:text-sm font-bold text-white leading-relaxed">
                      شما باید ۱ کارت به{' '}
                      <span className="text-amber-300">
                        {viewPlayerNames[activeExchangeTask.toSeat]} (
                        {JARIMEH_ROLE_LABELS_FA[jarimehRoles[activeExchangeTask.toSeat]]})
                      </span>{' '}
                      بدهید
                    </p>
                    <p className="text-[11px] text-white/75 leading-relaxed">
                      یک کارت از دست پایین انتخاب کنید تا به‌صورت مخفی برای او ارسال شود و بالاترین هم‌خالش را برگرداند.
                    </p>
                    <button
                      type="button"
                      disabled={!selectedExchangeCardId}
                      onClick={handleConfirmJarimehGive}
                      data-testid="confirm-jarimeh-give-btn"
                      className={`w-full py-2.5 px-4 rounded-xl border font-extrabold text-sm flex items-center justify-center gap-2 transition-all ${
                        selectedExchangeCardId
                          ? `bg-gradient-to-b ${palette.primaryBtnGradient} ${palette.primaryBtnBorder} text-white shadow-lg cursor-pointer hover:brightness-110`
                          : 'bg-white/10 border-white/15 text-white/40 cursor-not-allowed'
                      }`}
                    >
                      <Check className="w-4 h-4" />
                      <span>ارسال محرمانه کارت جریمه</span>
                    </button>
                  </div>
                ) : isHumanJarimehReturn && viewJarimehExchange.offeredCard ? (
                  <div className="flex flex-col items-center gap-3">
                    <p className="text-xs sm:text-sm font-bold text-white leading-relaxed">
                      <span className="text-amber-300">
                        {viewPlayerNames[activeExchangeTask.fromSeat]} (
                        {JARIMEH_ROLE_LABELS_FA[jarimehRoles[activeExchangeTask.fromSeat]]})
                      </span>{' '}
                      این کارت جریمه را برای شما فرستاد:
                    </p>
                    <div className="flex items-center justify-center gap-3 my-1">
                      <PlayingCard card={viewJarimehExchange.offeredCard} size="md" />
                    </div>
                    <p className="text-[11px] text-emerald-200/90 leading-relaxed">
                      بالاترین کارت موجود از همان خال باید به جای آن برگردانده شود:
                    </p>
                    <button
                      type="button"
                      onClick={() => handleConfirmJarimehReturn()}
                      data-testid="confirm-jarimeh-return-btn"
                      className={`w-full py-2.5 px-4 rounded-xl bg-gradient-to-b from-[#2f9c3e] to-[#1f702a] border ${palette.frameBorder} text-white font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer hover:brightness-110 shadow-lg`}
                    >
                      <Check className="w-4 h-4" />
                      <span>برگرداندن بالاترین کارت هم‌خال</span>
                    </button>
                  </div>
                ) : (
                  /* Strict privacy mode: uninvolved 3rd player never sees card faces! */
                  <div className="flex flex-col items-center gap-3 py-2" data-testid="jarimeh-private-lock">
                    <div className="flex items-center justify-center gap-4">
                      <PlayingCard
                        faceDown
                        cardBackId={settings.cardBackId}
                        size="sm"
                      />
                      <span className="text-amber-300 font-bold text-lg">⇄</span>
                      <PlayingCard
                        faceDown
                        cardBackId={settings.cardBackId}
                        size="sm"
                      />
                    </div>
                    <p className="text-xs sm:text-sm font-bold text-amber-100 leading-relaxed">
                      تبادل محرمانه بین{' '}
                      <span className="text-amber-300">
                        {viewPlayerNames[activeExchangeTask.fromSeat]}
                      </span>{' '}
                      و{' '}
                      <span className="text-amber-300">
                        {viewPlayerNames[activeExchangeTask.toSeat]}
                      </span>
                    </p>
                    <p className="text-[11px] text-white/70">
                      کارت‌های ردوبدل‌شده فقط برای دو بازیکن درگیر نمایش داده می‌شوند.
                    </p>
                  </div>
                )}

                {viewJarimehReceipt && (
                  <div
                    data-testid="jarimeh-private-receipt"
                    className="mt-3 pt-2.5 border-t border-white/15 flex items-center justify-center gap-2 text-[11px] text-emerald-300 font-bold"
                  >
                    <span>
                      تبادل قبلی با {viewJarimehReceipt.partnerName} محرمانه انجام شد
                    </span>
                  </div>
                )}
              </motion.div>
            )}

          {/* Realistic Physical Playing-Card Suit Picker when Human is Hakem */}
          {viewPhase === 'CHOOSING_HOKM' && viewHakem === 'bottom' && !isPaused && (
            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className="absolute left-1/2 top-[42%] -translate-x-1/2 -translate-y-1/2 z-30 bg-[#17191c]/95 border-2 border-amber-400/65 rounded-2xl p-4 sm:p-5 shadow-[0_18px_45px_rgba(0,0,0,0.75)] w-[290px] sm:w-[340px] text-center"
              role="dialog"
              aria-label="انتخاب حکم"
            >
              <div className="flex items-center justify-center gap-2 mb-3.5">
                <CrownBadge className="w-5 h-5" />
                <h2 className="text-base sm:text-lg font-bold text-white">
                  شما حاکم هستید! حکم را انتخاب کنید
                </h2>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {(['spades', 'hearts', 'diamonds', 'clubs'] as Suit[]).map((suit) => {
                  const isRed = suit === 'hearts' || suit === 'diamonds';
                  return (
                    <button
                      key={suit}
                      type="button"
                      onClick={() => handleConfirmHokm(suit)}
                      data-testid={`choose-hokm-${suit}`}
                      className="group relative flex flex-col items-center justify-center gap-1.5 py-3.5 px-3 rounded-xl bg-gradient-to-b from-[#ffffff] via-[#fcfaf4] to-[#ede9de] border border-neutral-300 border-b-neutral-400 shadow-[0_5px_12px_rgba(0,0,0,0.35),inset_0_1px_0_#ffffff] hover:-translate-y-0.5 active:translate-y-[1px] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                    >
                      <SuitGlyph
                        suit={suit}
                        realistic
                        className="w-9 h-9 sm:w-10 sm:h-10 transition-transform group-hover:scale-105"
                      />
                      <span
                        className={`font-bold text-sm sm:text-base ${
                          isRed ? 'text-[#b91c1c]' : 'text-[#0f172a]'
                        }`}
                      >
                        {SUIT_NAMES_FA[suit]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </motion.div>
          )}

          {/* Bottom Status Toast / Turn Pill */}
          {bottomStatusText && (
            <div
              data-testid="turn-status"
              className="absolute bottom-[118px] sm:bottom-[146px] left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 bg-[#16130f]/92 text-amber-50 text-xs sm:text-sm font-bold px-4 py-2 rounded-full shadow-lg border border-amber-400/40 whitespace-nowrap"
            >
              {viewHakem === 'bottom' && viewPhase === 'PLAYING_TRICK' && (
                <CrownBadge className="w-3.5 h-3.5" />
              )}
              <span>{bottomStatusText}</span>
            </div>
          )}

          {/* Human Player Hand — Edge-Safe Arched Fan on Mobile (390px) & Desktop (up to 17 cards in 3P) */}
          <div className="absolute bottom-3 sm:bottom-3.5 left-0 right-0 z-20 flex flex-col items-center justify-end px-3 sm:px-4 pt-5">
            <div
              dir="ltr"
              data-testid="player-hand"
              className="flex items-end justify-center max-w-full"
            >
              {viewHands.bottom.map((card, idx) => {
                const isSelectedDiscard =
                  (isHumanDiscardTurn && selectedDiscardIds.includes(card.id)) ||
                  ((isHumanJarimehGive || isHumanJarimehReturn) &&
                    selectedExchangeCardId === card.id);
                const playable =
                  isHumanDiscardTurn ||
                  isHumanJarimehGive ||
                  (isHumanJarimehReturn && legalIds.has(card.id)) ||
                  (isHumanTurn && legalIds.has(card.id));
                const dimmed =
                  (isHumanTurn || isHumanJarimehReturn) && !playable;
                const total = viewHands.bottom.length;
                const offset = idx - (total - 1) / 2;
                const rotateDeg = offset * (total > 13 ? 0.78 : total > 8 ? 0.92 : 1.5);
                const arcY =
                  Math.pow(offset, 2) * (total > 13 ? 0.22 : total > 8 ? 0.3 : 0.52) +
                  (playable && !isSelectedDiscard ? -7 : 0);

                const overlap =
                  total > 13
                    ? 'ml-[-26px] sm:ml-[-25px] md:ml-[-23px]'
                    : total > 9
                      ? 'ml-[-21px] sm:ml-[-22px] md:ml-[-20px]'
                      : 'ml-[-12px] sm:ml-[-8px]';

                const showKotBadge =
                  isHumanTurn &&
                  wouldBlackJokerTriggerKot(
                    card,
                    viewHands.bottom,
                    viewCurrentTrick,
                    effectiveCount,
                    effectivePlayedCards
                  );

                return (
                  <motion.div
                    key={card.id}
                    initial={{ opacity: 0, y: -42, scale: 0.84 }}
                    animate={{
                      opacity: 1,
                      y: arcY,
                      rotate: rotateDeg,
                      scale: 1,
                    }}
                    transition={{ duration: speeds.cardPlaySec, ease: [0.22, 1, 0.36, 1] }}
                    className={idx === 0 ? '' : overlap}
                    style={{
                      zIndex: isSelectedDiscard ? 30 + idx : idx + 1,
                      transformOrigin: 'bottom center',
                    }}
                  >
                    <PlayingCard
                      card={card}
                      size="hand"
                      playable={playable}
                      dimmed={dimmed}
                      selected={isSelectedDiscard}
                      warningBadge={showKotBadge ? 'خطای کُت' : null}
                      onCardSelect={handleHumanCardClick}
                    />
                  </motion.div>
                );
              })}
            </div>
          </div>
        </div>
      </main>

      {/* Black Joker Kot Foul Warning Modal */}
      {pendingJokerKotConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="alertdialog"
          aria-modal="true"
          data-testid="joker-kot-warning-modal"
        >
          <div className="w-full max-w-[360px] bg-gradient-to-b from-[#231214] to-[#110809] border-2 border-rose-500/75 rounded-2xl p-5 text-center shadow-2xl animate-card-in">
            <div className="w-12 h-12 rounded-full bg-rose-500/20 border border-rose-400/60 flex items-center justify-center mx-auto mb-3 text-rose-300">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h2 className="text-lg font-extrabold text-rose-200 mb-2">
              هشدار کُت جوکر سیاه!
            </h2>
            <p className="text-xs sm:text-sm text-white/85 leading-relaxed mb-4">
              {pendingJokerKotConfirm.reason === 'joker_black_lead'
                ? 'شروع دست با جوکر سیاه بر خلاف قانون ۶ نفره است و باعث کُت فوری (+۲ امتیاز برای حریف) می‌شود.'
                : pendingJokerKotConfirm.reason === 'joker_black_early'
                  ? 'جوکر قرمز هنوز بازی نشده است! اول باید جوکر قرمز بیاید و تا پیش از آن نباید جوکر سیاه بزنید (یک کارت دیگر بازی کنید؛ در غیر این صورت کُت +۲ امتیاز محسوب می‌شود).'
                  : 'وقتی خال زمینه را در دست دارید، انداختن جوکر سیاه کُت محسوب شده و ۲ امتیاز به حریف می‌رسد.'}
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => setPendingJokerKotConfirm(null)}
                data-testid="joker-kot-cancel-btn"
                className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-b from-[#35a142] to-[#288032] border border-emerald-400/50 text-white font-bold text-sm cursor-pointer hover:brightness-110"
              >
                انصراف و انتخاب کارت مجاز
              </button>
              <button
                type="button"
                onClick={() => {
                  const chosen = pendingJokerKotConfirm.card;
                  setPendingJokerKotConfirm(null);
                  executeValidatedHumanPlay(chosen);
                }}
                data-testid="joker-kot-confirm-btn"
                className="w-full py-2.5 px-4 rounded-xl bg-rose-700/85 hover:bg-rose-700 border border-rose-400/50 text-rose-50 font-bold text-xs sm:text-sm cursor-pointer"
              >
                بله، بازی کن (قبول کُت ۲ امتیازی)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Online In-Game Chat Drawer */}
      {isOnline && chatOpen && (
        <div
          data-testid="online-chat-drawer"
          className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-black/45 p-3 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setChatOpen(false);
          }}
        >
          <div
            className={`w-full max-w-[380px] rounded-2xl bg-gradient-to-b from-[#17130e]/98 to-[#0d0a07]/98 border-2 ${palette.frameBorder} ${palette.frameGlow} p-3.5 text-white shadow-2xl animate-card-in`}
          >
            <div className="flex items-center justify-between mb-2.5 pb-2 border-b border-white/10">
              <div className="flex items-center gap-2">
                <MessageSquare className={`w-4 h-4 ${palette.accentText}`} />
                <span className="text-sm font-extrabold">
                  چت میز ({onlineRoom?.roomCode})
                </span>
              </div>
              <button
                type="button"
                onClick={() => setChatOpen(false)}
                aria-label="بستن چت"
                className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/80 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div
              ref={gameChatListRef}
              data-testid="game-chat-messages"
              className="h-[190px] overflow-y-auto space-y-1.5 pr-1 mb-3 text-xs"
            >
              {!onlineRoom?.chatMessages || onlineRoom.chatMessages.length === 0 ? (
                <p className="text-center text-white/45 py-12 text-xs">
                  هنوز پیامی در میز ارسال نشده است
                </p>
              ) : (
                onlineRoom.chatMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className="rounded-xl bg-white/8 border border-white/10 px-2.5 py-1.5 leading-snug"
                  >
                    <span
                      className={`font-extrabold ${
                        msg.isHost ? palette.accentText : 'text-emerald-300'
                      } ml-1.5`}
                    >
                      {msg.senderName}:
                    </span>
                    <span className="text-white/95 break-words">{msg.text}</span>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleSendInGameChat} className="flex items-center gap-2">
              <input
                type="text"
                value={chatDraft}
                onChange={(e) => setChatDraft(e.target.value)}
                maxLength={200}
                placeholder="پیام برای بازیکنان میز..."
                data-testid="game-chat-input"
                className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-black/60 border border-white/20 text-white text-xs font-medium focus:outline-none focus:border-amber-300"
              />
              <button
                type="submit"
                disabled={!chatDraft.trim()}
                data-testid="game-chat-send-btn"
                aria-label="ارسال پیام در بازی"
                className={`px-3.5 py-2 rounded-xl bg-gradient-to-b ${palette.primaryBtnGradient} border ${palette.primaryBtnBorder} text-white text-xs font-bold flex items-center gap-1 disabled:opacity-40 cursor-pointer shrink-0`}
              >
                <Send className="w-3.5 h-3.5" />
                <span>ارسال</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Pause / Game Menu Modal (Audio + Settings + Restart + Exit consolidated cleanly) */}
      {isPaused && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/68 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="منوی بازی"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsPaused(false);
          }}
        >
          <div
            className={`w-full max-w-[340px] bg-gradient-to-b from-[#1a1611] to-[#0e0b08] border-2 ${palette.frameBorder} ${palette.frameGlow} rounded-2xl p-5 sm:p-6 text-center animate-card-in`}
          >
            <h2 className={`text-xl font-extrabold ${palette.accentText} mb-3`}>منوی بازی</h2>
            {isJarimeh3P && (
              <div className="mb-3.5 px-3 py-2 rounded-xl bg-rose-950/50 border border-rose-400/35 text-[11px] text-rose-100/90 leading-relaxed">
                قانون جریمه (۹-۵-۳): حاکم ۹، وزیر ۵ و کارگر ۳ دست. کمبود/اضافه دست با انتقال محرمانه کارت در شروع دور بعد جبران و جایگاه‌ها چرخش می‌کنند.
              </div>
            )}
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => setIsPaused(false)}
                className="w-full py-3 rounded-xl bg-gradient-to-b from-[#35a142] to-[#288032] border border-emerald-400/40 shadow-md text-white font-bold text-base cursor-pointer transition-all active:translate-y-[1px]"
              >
                ادامه بازی
              </button>

              {/* Quick Audio Toggles moved out of top bar into Menu */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onToggleMusic}
                  className="py-2.5 px-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Music
                    className={`w-4 h-4 ${
                      settings.musicEnabled ? 'text-emerald-300' : 'text-white/40'
                    }`}
                  />
                  <span>{settings.musicEnabled ? 'موسیقی: روشن' : 'موسیقی: خاموش'}</span>
                </button>
                <button
                  type="button"
                  onClick={onToggleSfx}
                  className="py-2.5 px-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {settings.sfxEnabled ? (
                    <Volume2 className="w-4 h-4 text-emerald-300" />
                  ) : (
                    <VolumeX className="w-4 h-4 text-rose-400" />
                  )}
                  <span>{settings.sfxEnabled ? 'صدا: روشن' : 'صدا: خاموش'}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleToggleFullscreen}
                data-testid="toggle-fullscreen-btn"
                className="w-full py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer transition-all"
              >
                {isFullscreen ? (
                  <Minimize2 className="w-4 h-4 text-amber-300" />
                ) : (
                  <Maximize2 className="w-4 h-4 text-amber-300" />
                )}
                <span>
                  {isFullscreen ? 'خروج از حالت تمام‌صفحه' : 'تمام‌صفحه کردن بازی'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsPaused(false);
                  onOpenSettings();
                }}
                className="w-full py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-bold text-sm sm:text-base flex items-center justify-center gap-2 cursor-pointer transition-all active:translate-y-[1px]"
              >
                <Settings className="w-4 h-4" />
                <span>تنظیمات و تم رنگی</span>
              </button>

              {(onOpenRules || onOpenNotifications) && (
                <div className="grid grid-cols-2 gap-2">
                  {onOpenRules && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsPaused(false);
                        onOpenRules();
                      }}
                      className="py-2.5 px-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <BookOpen className="w-4 h-4 text-amber-300" />
                      <span>قوانین بازی</span>
                    </button>
                  )}
                  {onOpenNotifications && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsPaused(false);
                        onOpenNotifications();
                      }}
                      className="relative py-2.5 px-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Bell className="w-4 h-4 text-sky-300" />
                      <span>اعلان‌ها</span>
                      {unreadAnnouncementCount > 0 && (
                        <span className="w-2.5 h-2.5 rounded-full bg-red-500 ring-1 ring-white" />
                      )}
                    </button>
                  )}
                </div>
              )}

              {!isOnline && (
                <button
                  type="button"
                  onClick={handleRestartMatch}
                  className="w-full py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-bold text-sm sm:text-base cursor-pointer transition-all active:translate-y-[1px]"
                >
                  شروع مجدد دست
                </button>
              )}
              <button
                type="button"
                onClick={onExitToMenu}
                className="w-full py-3 rounded-xl bg-gradient-to-b from-rose-600 to-rose-700 border border-rose-400/30 shadow-md text-white font-bold text-sm sm:text-base cursor-pointer transition-all active:translate-y-[1px]"
              >
                خروج به منوی اصلی
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hand Complete / Match Complete Modal */}
      {(viewPhase === 'HAND_COMPLETE' || viewPhase === 'MATCH_COMPLETE') &&
        viewHandResult &&
        (() => {
          const jarimehWinner = isJarimeh3P
            ? getJarimehMatchWinner(viewSeatScores, viewHandResult.seatTricks)
            : null;
          const humanPenaltyDelta = viewHandResult.seatPenalties?.bottom ?? 0;

          return (
            <div
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
              role="dialog"
              aria-modal="true"
              aria-label={viewPhase === 'MATCH_COMPLETE' ? 'پایان مسابقه' : 'پایان دست'}
            >
              <div className="w-full max-w-[380px] bg-gradient-to-b from-[#1e170e] to-[#100c07] border-2 border-amber-400/70 rounded-2xl p-5 sm:p-6 text-center shadow-2xl animate-card-in">
                <div className="flex justify-center mb-3">
                  <CrownBadge className="w-10 h-10" />
                </div>

                <h2 className="text-xl sm:text-2xl font-extrabold text-amber-100 mb-1">
                  {viewPhase === 'MATCH_COMPLETE'
                    ? isJarimeh3P && jarimehWinner
                      ? jarimehWinner === 'bottom'
                        ? 'شما برنده بازی شدید!'
                        : `${viewPlayerNames[jarimehWinner]} برنده بازی شد`
                      : effectiveCount === 4 || effectiveCount === 6
                        ? viewUsScore >= TARGET_MATCH_SCORE
                          ? 'شما برنده بازی شدید!'
                          : 'حریف برنده بازی شد'
                        : viewSeatScores.bottom >= TARGET_MATCH_SCORE
                          ? 'شما برنده بازی شدید!'
                          : `${
                              viewPlayerNames[
                                activeSeats.find(
                                  (s) => (viewSeatScores[s] || 0) >= TARGET_MATCH_SCORE
                                ) || 'top'
                              ]
                            } برنده بازی شد`
                    : isJarimeh3P
                      ? humanPenaltyDelta > 0
                        ? `شما ${humanPenaltyDelta} کارت جریمه می‌گیرید`
                        : humanPenaltyDelta < 0
                          ? `شما ${Math.abs(humanPenaltyDelta)} کارت اضافه گرفتید (پرداخت در دور بعد)`
                          : 'سهمیه دست خود را کامل گرفتید!'
                      : effectiveCount === 4 || effectiveCount === 6
                        ? viewHandResult.winnerTeam === 'us'
                          ? 'این دست را بردید!'
                          : 'این دست را باختید'
                        : viewHandResult.winnerSeat === 'bottom'
                          ? 'این دست را بردید!'
                          : `${
                              viewPlayerNames[viewHandResult.winnerSeat || 'top']
                            } این دست را برد`}
                </h2>

                {(viewHandResult.isKot || viewHandResult.isHakemKot) && !isJarimeh3P && (
                  <p className="text-amber-400 font-bold text-sm mb-3">
                    {viewHandResult.kotReason === 'joker_black_lead'
                      ? 'کُت شروع با جوکر سیاه! (+۲ امتیاز)'
                      : viewHandResult.kotReason === 'joker_black_early'
                        ? 'کُت جوکر سیاه پیش از جوکر قرمز! (+۲ امتیاز)'
                        : viewHandResult.kotReason === 'joker_black_foul'
                          ? 'کُت خطای جوکر سیاه! (+۲ امتیاز)'
                          : viewHandResult.isHakemKot
                            ? 'حاکم کُت! (+۳ امتیاز)'
                            : 'کُت! (+۲ امتیاز)'}
                  </p>
                )}

                {effectiveCount === 4 || effectiveCount === 6 ? (
                  <div className="grid grid-cols-2 gap-3 my-4 bg-black/40 rounded-xl p-3.5 border border-amber-400/25">
                    <div>
                      <div className="text-xs text-white/65 mb-1">
                        {effectiveCount === 6
                          ? `تیم ما (شما، ${viewPlayerNames.topRight}، ${viewPlayerNames.topLeft})`
                          : `تیم ما (شما و ${viewPlayerNames.top})`}
                      </div>
                      <div className="text-2xl font-display font-bold text-emerald-400 tabular-nums">
                        {viewUsScore}
                      </div>
                      <div className="text-xs text-white/75 tabular-nums">
                        {viewHandResult.usTricks} دست در این دور
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-white/65 mb-1">
                        {effectiveCount === 6
                          ? `حریف (${viewPlayerNames.bottomRight}، ${viewPlayerNames.top}، ${viewPlayerNames.bottomLeft})`
                          : `حریف (${viewPlayerNames.right} و ${viewPlayerNames.left})`}
                      </div>
                      <div className="text-2xl font-display font-bold text-rose-400 tabular-nums">
                        {viewThemScore}
                      </div>
                      <div className="text-xs text-white/75 tabular-nums">
                        {viewHandResult.themTricks} دست در این دور
                      </div>
                    </div>
                  </div>
                ) : isJarimeh3P ? (
                  (() => {
                    const nextRoles = get3PJarimehRoles(viewHandResult.nextHakem);
                    const nextHakemSeat = viewHandResult.nextHakem;
                    const nextVazirSeat = activeSeats.find((s) => nextRoles[s] === 'vazir') || 'left';
                    const nextKargarSeat = activeSeats.find((s) => nextRoles[s] === 'kargar') || 'bottom';
                    const transferCount = viewHandResult.pendingTransfers?.length ?? 0;

                    return (
                      <div className="my-3.5 space-y-2.5">
                        <div className="grid grid-cols-3 gap-2 bg-black/40 rounded-xl p-3 border border-amber-400/25">
                          {activeSeats.map((s) => {
                            const roleKey = viewHandResult.seatRoles?.[s] ?? jarimehRoles[s];
                            const won = viewHandResult.seatTricks?.[s] ?? viewSeatTricks[s];
                            const quota = viewHandResult.seatQuotas?.[s] ?? jarimehQuotas[s];
                            const delta = viewHandResult.seatPenalties?.[s] ?? 0;
                            return (
                              <div key={s} className="flex flex-col items-center gap-0.5">
                                <div className="text-[11px] text-white/90 font-bold truncate max-w-full">
                                  {viewPlayerNames[s]}
                                </div>
                                <span className="text-[10px] font-bold text-amber-300">
                                  {JARIMEH_ROLE_LABELS_FA[roleKey]}
                                </span>
                                <div className="text-sm font-display font-extrabold text-white tabular-nums mt-0.5">
                                  {won} / {quota}
                                </div>
                                <span
                                  className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full mt-0.5 ${
                                    delta > 0
                                      ? 'bg-rose-500/25 text-rose-300'
                                      : delta < 0
                                        ? 'bg-emerald-500/25 text-emerald-300'
                                        : 'bg-sky-500/20 text-sky-200'
                                  }`}
                                >
                                  {delta > 0
                                    ? `+${delta} جریمه`
                                    : delta < 0
                                      ? `${Math.abs(delta)} کارت بدهکار`
                                      : 'سهمیه کامل'}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                        <div className="rounded-xl bg-amber-950/35 border border-amber-400/30 px-3 py-2 text-[11px] text-amber-100 leading-relaxed">
                          <div className="font-bold text-amber-300 mb-0.5">
                            چرخش جایگاه دور بعد:
                          </div>
                          <div>
                            حاکم: {viewPlayerNames[nextHakemSeat]} • وزیر:{' '}
                            {viewPlayerNames[nextVazirSeat]} • کارگر:{' '}
                            {viewPlayerNames[nextKargarSeat]}
                          </div>
                          {transferCount > 0 && (
                            <div className="text-emerald-300 font-bold mt-1">
                              در شروع دور بعد {transferCount} تبادل محرمانه کارت انجام می‌شود
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })()
                ) : (
                  <div
                    className={`grid ${
                      effectiveCount === 3 ? 'grid-cols-3' : 'grid-cols-2'
                    } gap-2.5 my-4 bg-black/40 rounded-xl p-3 border border-amber-400/25`}
                  >
                    {activeSeats.map((s) => (
                      <div key={s} className="flex flex-col items-center">
                        <div className="text-xs text-white/75 font-bold truncate max-w-full mb-1">
                          {viewPlayerNames[s]}
                        </div>
                        <div
                          className={`text-2xl font-display font-bold tabular-nums ${
                            s === 'bottom' ? 'text-emerald-400' : 'text-amber-300'
                          }`}
                        >
                          {viewSeatScores[s]}
                        </div>
                        <div className="text-[11px] text-white/70 tabular-nums">
                          {viewHandResult.seatTricks?.[s] ?? viewSeatTricks[s]} دست
                        </div>
                      </div>
                    ))}
                  </div>
                )}

              <div className="flex flex-col gap-2.5 mt-4">
                {!isOnline ||
                onlineRoom?.isHost ||
                !(onlineRoom?.slots.some((s) => s.isHost && s.connected) ?? false) ? (
                  viewPhase === 'HAND_COMPLETE' ? (
                    <button
                      type="button"
                      onClick={handleNextHand}
                      className="w-full py-3.5 rounded-xl bg-gradient-to-b from-[#35a142] to-[#288032] border border-emerald-400/30 shadow-md text-white font-bold text-base cursor-pointer transition-all active:translate-y-[1px]"
                    >
                      شروع دست {viewHandNumber + 1}
                    </button>
                  ) : (
                    <button
                      type="button"
                      data-start="true"
                      onClick={handleRestartMatch}
                      className="w-full py-3.5 rounded-xl bg-gradient-to-b from-[#35a142] to-[#288032] border border-emerald-400/30 shadow-md text-white font-bold text-base cursor-pointer transition-all active:translate-y-[1px]"
                    >
                      بازی جدید
                    </button>
                  )
                ) : (
                  <p className="text-xs text-amber-200/80 font-bold py-2">
                    منتظر میزبان برای شروع دست بعدی...
                  </p>
                )}

                <button
                  type="button"
                  onClick={onExitToMenu}
                  className="w-full py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-white font-bold text-sm cursor-pointer transition-all active:translate-y-[1px]"
                >
                  بازگشت به منوی اصلی
                </button>
              </div>
            </div>
          </div>
          );
        })()}
    </div>
  );
};
