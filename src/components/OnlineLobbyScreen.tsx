import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bot,
  Check,
  Copy,
  Crown,
  Home,
  MessageSquare,
  Play,
  Radar,
  RefreshCw,
  Send,
  Share2,
  Sparkles,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type {
  DiscoveredLocalRoom,
  OnlineConnectionState,
  OnlineRoomView,
  PlayerCount,
  ThemeColor,
  ThreePlayerMode,
} from '../game/types';
import {
  isPackagedWebViewOrigin,
  onlineClient,
} from '../utils/onlineClient';
import { getThemePalette } from '../utils/themeStyles';
import { PlayerCountScreen } from './PlayerCountScreen';
import { SparkleBackdrop } from './SparkleBackdrop';

interface OnlineLobbyScreenProps {
  initialRoomCode?: string;
  themeColor: ThemeColor;
  onEnterGame: (room: OnlineRoomView) => void;
  onBackHome: () => void;
}

export const OnlineLobbyScreen: React.FC<OnlineLobbyScreenProps> = ({
  initialRoomCode = '',
  themeColor,
  onEnterGame,
  onBackHome,
}) => {
  const palette = getThemePalette(themeColor);
  const [playerName, setPlayerName] = useState<string>(() => {
    try {
      return localStorage.getItem('hokm_player_nickname') || 'بازیکن';
    } catch {
      return 'بازیکن';
    }
  });
  const [mode, setMode] = useState<'hub' | 'pickCount' | 'waiting'>(() =>
    onlineClient.getRoom() ? 'waiting' : 'hub'
  );
  const [joinCode, setJoinCode] = useState(initialRoomCode.toUpperCase());
  const [discoveredRooms, setDiscoveredRooms] = useState<DiscoveredLocalRoom[]>([]);
  const [scanning, setScanning] = useState(false);
  const [room, setRoom] = useState<OnlineRoomView | null>(() => onlineClient.getRoom());
  const [connState, setConnState] = useState<OnlineConnectionState>(() =>
    onlineClient.getConnectionState()
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [sharedInvite, setSharedInvite] = useState(false);
  const [chatText, setChatText] = useState('');
  const chatListRef = useRef<HTMLDivElement | null>(null);

  const runLocalDiscovery = useCallback(async () => {
    setScanning(true);
    try {
      const found = await onlineClient.discoverLocalRooms(1050);
      setDiscoveredRooms(found);
    } catch {
      setDiscoveredRooms([]);
    } finally {
      setScanning(false);
    }
  }, []);

  useEffect(() => {
    onlineClient.requestLocalPermissions();
    if (!onlineClient.getRoom()) {
      void runLocalDiscovery();
    }
  }, [runLocalDiscovery]);

  useEffect(() => {
    const unsubRoom = onlineClient.onRoomChange((nextRoom) => {
      setRoom(nextRoom);
      if (nextRoom) {
        setMode('waiting');
        if (nextRoom.started && nextRoom.game) {
          onEnterGame(nextRoom);
        }
      }
    });
    const unsubErr = onlineClient.onError((msg) => {
      setBusy(false);
      setErrorMsg(msg);
    });
    const unsubConn = onlineClient.onConnectionStateChange((nextState) => {
      setConnState(nextState);
    });
    return () => {
      unsubRoom();
      unsubErr();
      unsubConn();
    };
  }, [onEnterGame]);

  useEffect(() => {
    if (chatListRef.current) {
      chatListRef.current.scrollTop = chatListRef.current.scrollHeight;
    }
  }, [room?.chatMessages?.length]);

  const persistName = (val: string) => {
    setPlayerName(val);
    try {
      localStorage.setItem('hokm_player_nickname', val);
    } catch {
      // ignore
    }
  };

  const handleCreateWithCount = async (
    count: PlayerCount,
    threePlayerMode: ThreePlayerMode = 'normal'
  ) => {
    setErrorMsg(null);
    setBusy(true);
    try {
      await onlineClient.createRoom(
        count,
        playerName.trim() || 'میزبان',
        threePlayerMode
      );
      setBusy(false);
    } catch (e) {
      setBusy(false);
      setErrorMsg(e instanceof Error ? e.message : 'خطا در ساخت اتاق محلی');
    }
  };

  const handleJoinByCode = async (
    e?: React.FormEvent,
    overrideCode?: string,
    overrideHost?: string
  ) => {
    if (e) e.preventDefault();
    const cleaned = (overrideCode ?? joinCode)
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');
    if (cleaned.length < 4) {
      setErrorMsg('کد اتاق را به درستی وارد کنید');
      return;
    }
    setErrorMsg(null);
    setBusy(true);
    try {
      await onlineClient.joinRoom(
        cleaned,
        playerName.trim() || 'بازیکن',
        overrideHost
      );
      setBusy(false);
    } catch (err) {
      setBusy(false);
      setErrorMsg(err instanceof Error ? err.message : 'خطا در ورود به اتاق محلی');
    }
  };

  const copyRoomCode = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2200);
    } catch {
      setErrorMsg('امکان کپی خودکار نبود؛ کد را دستی یادداشت کنید');
    }
  };

  const shareRoomInvite = async (currentRoom: OnlineRoomView) => {
    const modeLabel =
      currentRoom.playerCount === 6
        ? '۶ نفره جوکر'
        : currentRoom.playerCount === 3
          ? currentRoom.threePlayerMode === 'jarimeh'
            ? '۳ نفره جریمه'
            : '۳ نفره'
          : `${currentRoom.playerCount} نفره`;
    const shareText = `دعوت به بازی حکم چندنفره (${modeLabel})\n۱. به نقطه اتصال میزبان یا وای‌فای مشترک متصل شوید\n۲. وارد بخش چندنفره محلی شوید\n۳. کد اتاق را وارد کنید: ${currentRoom.roomCode}`;

    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({
          title: `دعوت به میز حکم (${currentRoom.roomCode})`,
          text: shareText,
        });
        setSharedInvite(true);
        window.setTimeout(() => setSharedInvite(false), 2200);
        return;
      }
    } catch {
      // fallback to clipboard
    }

    try {
      await navigator.clipboard.writeText(shareText);
      setSharedInvite(true);
      window.setTimeout(() => setSharedInvite(false), 2400);
    } catch {
      setErrorMsg('کد اتاق را به دوستانتان بدهید');
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatText.trim();
    if (!trimmed) return;
    setErrorMsg(null);
    setChatText('');
    try {
      await onlineClient.sendChat(trimmed);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'خطا در ارسال پیام');
    }
  };

  if (mode === 'pickCount' && !room) {
    return (
      <PlayerCountScreen
        title="ساخت اتاق محلی (نقطه اتصال و وای‌فای)"
        subtitle="چندنفره آفلاین بدون نیاز به اینترنت"
        themeColor={themeColor}
        onSelectCount={handleCreateWithCount}
        onBackHome={() => setMode('hub')}
      />
    );
  }

  const filledCount = room ? room.slots.filter((s) => s.name !== '').length : 0;
  const allFilled = room ? filledCount === room.playerCount : false;

  return (
    <main className="relative w-full h-full flex flex-col items-center justify-between overflow-y-auto overflow-x-hidden px-3 sm:px-6 pt-[max(14px,env(safe-area-inset-top))] pb-4 sm:py-6">
      {/* Velvet Stage Backdrop */}
      <div
        className="fixed inset-0 bg-cover bg-center scale-105 pointer-events-none"
        style={{
          backgroundImage: 'url("/src/assets/images/royal_velvet_stage_1796133667836.jpg")',
        }}
      />
      <div
        className="fixed inset-0 pointer-events-none transition-all duration-500"
        style={{ background: palette.stageRadial }}
      />

      <SparkleBackdrop themeColor={themeColor} />

      {/* Header */}
      <div className="relative z-20 w-full max-w-[780px] flex items-center justify-between shrink-0 gap-2">
        <div className="flex items-center">
          {room && (
            <span
              data-testid="lobby-connection-status"
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                connState === 'connected'
                  ? 'bg-emerald-950/75 border-emerald-400/45 text-emerald-200'
                  : connState === 'reconnecting' || connState === 'connecting'
                    ? 'bg-amber-950/80 border-amber-400/50 text-amber-200'
                    : 'bg-rose-950/80 border-rose-400/50 text-rose-200'
              }`}
            >
              {connState === 'connected' ? (
                <Wifi className="w-3 h-3 text-emerald-400" />
              ) : connState === 'reconnecting' || connState === 'connecting' ? (
                <RefreshCw className="w-3 h-3 animate-spin text-amber-300" />
              ) : (
                <WifiOff className="w-3 h-3 text-rose-400" />
              )}
              <span className="hidden sm:inline">
                {connState === 'connected'
                  ? 'متصل به شبکه محلی'
                  : connState === 'reconnecting' || connState === 'connecting'
                    ? 'در حال اتصال...'
                    : 'قطع'}
              </span>
            </span>
          )}
        </div>

        <div
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-black/60 border ${palette.frameBorder} ${palette.accentText} text-xs sm:text-sm font-bold shadow-md`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>چندنفره محلی (نقطه اتصال / وای‌فای)</span>
        </div>

        <button
          type="button"
          onClick={() => {
            onlineClient.leaveRoom();
            onBackHome();
          }}
          aria-label="بازگشت به خانه"
          className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-gradient-to-b from-[#2b2416] to-[#0d0a06] border-2 ${palette.frameBorder} shadow-[0_0_16px_rgba(0,0,0,0.65)] flex items-center justify-center ${palette.accentText} hover:scale-105 active:scale-95 transition-transform cursor-pointer`}
        >
          <Home className="w-5 h-5" />
        </button>
      </div>

      {/* Center Content */}
      <div className="relative z-10 w-full max-w-[540px] my-auto py-3">
        {!room ? (
          <div
            className={`w-full rounded-3xl bg-gradient-to-b from-[#17120c]/95 via-[#0b0907]/95 to-[#150e08]/95 border-2 ${palette.frameBorder} ${palette.frameGlow} p-4 sm:p-6 overflow-hidden`}
          >
            <h1
              className={`text-xl sm:text-2xl font-extrabold text-center bg-gradient-to-r ${palette.wordmarkGradient} animate-radiant-shift bg-clip-text text-transparent mb-2`}
            >
              بازی با دوستان بدون اینترنت
            </h1>
            <p className="text-[11px] sm:text-xs text-white/75 text-center mb-4 leading-relaxed">
              یک نفر نقطه اتصال موبایل را روشن کند و اتاق بسازد؛ بقیه به نقطه اتصال یا وای‌فای مشترک وصل شوند و با کد اتاق وارد شوند.
            </p>

            {/* Nickname Field */}
            <div className="mb-4">
              <label className={`block text-xs sm:text-sm font-bold ${palette.accentText} mb-1.5`}>
                نام شما در میز بازی
              </label>
              <input
                type="text"
                value={playerName}
                onChange={(e) => persistName(e.target.value)}
                maxLength={20}
                placeholder="مثلاً آرش"
                data-testid="online-player-name-input"
                className="w-full min-w-0 px-4 py-2.5 rounded-xl bg-black/60 border border-white/25 text-white font-bold text-sm sm:text-base focus:outline-none focus:border-amber-300 focus:ring-2 focus:ring-amber-400/30"
              />
            </div>

            {/* Create Room Button */}
            <button
              type="button"
              disabled={busy}
              onClick={() => setMode('pickCount')}
              data-testid="online-create-room-btn"
              className={`w-full py-3.5 px-4 sm:px-5 rounded-2xl bg-gradient-to-b ${palette.primaryBtnGradient} border ${palette.primaryBtnBorder} shadow-[0_8px_22px_rgba(0,0,0,0.5),inset_0_1px_1px_rgba(255,255,255,0.35)] flex items-center justify-center gap-2 text-white font-extrabold text-sm sm:text-base hover:brightness-110 active:translate-y-[1px] transition-all cursor-pointer mb-4`}
            >
              <Users className="w-5 h-5 shrink-0" />
              <span>ساخت اتاق میزبان (۲، ۳، ۴ یا ۶ نفره)</span>
            </button>

            <div className="relative flex items-center justify-center my-3.5">
              <div className="w-full border-t border-white/15" />
              <span className="px-3 bg-[#0e0b08] text-xs font-bold text-white/75 whitespace-nowrap">
                یا اتصال به میزبان با کد / شبکه محلی
              </span>
              <div className="w-full border-t border-white/15" />
            </div>

            {/* Local Discovery List */}
            <div className="mb-3.5 rounded-2xl bg-black/45 border border-white/15 p-3">
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-white/85">
                  <Radar className={`w-3.5 h-3.5 ${palette.accentText}`} />
                  <span>میزهای پیداشده در وای‌فای / نقطه اتصال</span>
                </div>
                <button
                  type="button"
                  disabled={scanning}
                  onClick={() => void runLocalDiscovery()}
                  data-testid="discover-rooms-btn"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-bold text-amber-200 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-3 h-3 ${scanning ? 'animate-spin' : ''}`} />
                  <span>{scanning ? 'در حال جستجو...' : 'جستجو'}</span>
                </button>
              </div>

              {discoveredRooms.length === 0 ? (
                <p className="text-[11px] text-white/55 text-center py-2">
                  {scanning
                    ? 'در حال اسکن شبکه محلی...'
                    : 'اتاق فعالی در اسکن خودکار پیدا نشد؛ می‌توانید کد اتاق را پایین وارد کنید.'}
                </p>
              ) : (
                <div className="flex flex-col gap-1.5">
                  {discoveredRooms.map((item) => {
                    const hostStr =
                      item.port && item.port !== 8765 && item.port !== 3000
                        ? `${item.hostIp}:${item.port}`
                        : isPackagedWebViewOrigin()
                          ? `${item.hostIp}:${item.port}`
                          : '';
                    return (
                      <button
                        key={`${item.hostIp}_${item.port}_${item.roomCode}`}
                        type="button"
                        disabled={busy || item.started}
                        onClick={() => {
                          setJoinCode(item.roomCode);
                          void handleJoinByCode(undefined, item.roomCode, hostStr);
                        }}
                        className="w-full rounded-xl bg-emerald-950/50 hover:bg-emerald-900/60 border border-emerald-400/40 px-3 py-2 flex items-center justify-between gap-2 text-right cursor-pointer transition-all disabled:opacity-50"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-white truncate">
                            میز {item.hostName} • {item.playerCount} نفره
                          </div>
                          <div className="text-[10px] text-emerald-200/80">
                            {item.filledCount} از {item.playerCount} بازیکن آماده
                          </div>
                        </div>
                        <span
                          dir="ltr"
                          className="px-2.5 py-1 rounded-lg bg-black/70 border border-amber-400/50 font-display font-extrabold text-xs text-amber-300 shrink-0"
                        >
                          {item.roomCode}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Join Room purely by Room Code */}
            <form
              onSubmit={(e) => void handleJoinByCode(e)}
              className="flex flex-col gap-2.5 w-full"
            >
              <label className="block text-[11px] font-bold text-white/75">
                پس از اتصال وای‌فای به نقطه اتصال میزبان، فقط کد اتاق را وارد کنید:
              </label>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full">
                <input
                  type="text"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  maxLength={8}
                  dir="ltr"
                  placeholder="کد اتاق (مثلاً AB12CD)"
                  data-testid="online-join-code-input"
                  className="w-full sm:flex-1 min-w-0 px-3 py-2.5 rounded-xl bg-black/60 border border-white/25 text-amber-200 font-display font-bold tracking-[0.14em] text-center text-base uppercase focus:outline-none focus:border-amber-300"
                />
                <button
                  type="submit"
                  disabled={busy}
                  data-testid="online-join-room-btn"
                  className={`w-full sm:w-auto shrink-0 px-5 py-2.5 rounded-xl bg-gradient-to-r ${palette.secondaryBtnGradient} border ${palette.secondaryBtnBorder} ${palette.secondaryBtnText} font-extrabold text-sm sm:text-base shadow-md hover:brightness-105 active:scale-95 transition-all cursor-pointer whitespace-nowrap`}
                >
                  {busy ? 'در حال اتصال...' : 'ورود به اتاق'}
                </button>
              </div>
            </form>

            {errorMsg && (
              <p className="mt-3 text-center text-xs sm:text-sm font-bold text-rose-300 bg-rose-950/60 border border-rose-500/40 rounded-xl py-2 px-3">
                {errorMsg}
              </p>
            )}
          </div>
        ) : (
          /* Waiting Hall: Room Code + Host LAN IP + Share + Live Seats + Live Room Chat */
          <div
            className={`w-full rounded-3xl bg-gradient-to-b from-[#17120c]/95 via-[#0b0907]/95 to-[#150e08]/95 border-2 ${palette.frameBorder} ${palette.frameGlow} p-4 sm:p-6`}
          >
            {/* Invite Card */}
            <div
              className={`relative rounded-2xl bg-gradient-to-br ${palette.badgeBg} border ${palette.badgeBorder} p-3.5 sm:p-4 mb-3.5 shadow-[inset_0_0_24px_rgba(255,255,255,0.06)]`}
            >
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-8 h-8 rounded-full bg-gradient-to-b ${palette.secondaryBtnGradient} flex items-center justify-center ${palette.secondaryBtnText} shadow shrink-0`}
                  >
                    <UserPlus className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <h2 className={`text-base sm:text-lg font-extrabold ${palette.accentText}`}>
                      دعوت دوستان در شبکه محلی
                    </h2>
                    <p className="text-[11px] text-white/75 leading-snug">
                      بازی {room.playerCount} نفره
                      {room.playerCount === 6
                        ? ' جوکر'
                        : room.playerCount === 3
                          ? room.threePlayerMode === 'jarimeh'
                            ? ' (جریمه)'
                            : ' (عادی)'
                          : ''}{' '}
                      • اتصال از طریق نقطه اتصال یا وای‌فای مشترک
                    </p>
                  </div>
                </div>
                <span
                  dir="ltr"
                  data-testid="online-room-code"
                  className={`px-3 py-1 rounded-xl bg-black/75 border ${palette.badgeBorder} font-display font-extrabold text-lg sm:text-xl tracking-[0.16em] ${palette.accentText} shrink-0`}
                >
                  {room.roomCode}
                </span>
              </div>

              {room.isHost && (
                <div className="mb-2.5 px-3 py-1.5 rounded-xl bg-black/45 border border-white/10 text-[11px] text-white/80 leading-relaxed">
                  دوستانتان پس از اتصال به نقطه اتصال یا وای‌فای شما، فقط با همین کد اتاق وارد میز می‌شوند.
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => void copyRoomCode(room.roomCode)}
                  data-testid="copy-room-code-btn"
                  className={`py-2 px-2.5 rounded-xl bg-black/55 hover:bg-black/75 border ${palette.badgeBorder} text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all`}
                >
                  {copiedCode ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  ) : (
                    <Copy className={`w-3.5 h-3.5 ${palette.accentText} shrink-0`} />
                  )}
                  <span className="truncate">{copiedCode ? 'کپی شد!' : 'کپی کد اتاق'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void shareRoomInvite(room)}
                  data-testid="share-invite-btn"
                  className={`py-2 px-2.5 rounded-xl bg-black/55 hover:bg-black/75 border ${palette.badgeBorder} text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-all`}
                >
                  {sharedInvite ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  ) : (
                    <Share2 className={`w-3.5 h-3.5 ${palette.accentText} shrink-0`} />
                  )}
                  <span className="truncate">{sharedInvite ? 'کپی/ارسال شد!' : 'ارسال مشخصات میز'}</span>
                </button>
              </div>
            </div>

            {/* Live Player Seats */}
            <div className="mb-3.5">
              <div className="flex items-center justify-between text-xs font-bold text-white/80 mb-2">
                <span>بازیکنان حاضر در میز</span>
                <span className="tabular-nums">
                  {filledCount} از {room.playerCount} نفر
                </span>
              </div>
              <div className={`grid gap-2 ${room.playerCount === 6 ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2'}`}>
                {room.slots.map((slot) => {
                  const occupied = slot.name !== '';
                  return (
                    <div
                      key={slot.slotIndex}
                      data-testid={`room-slot-${slot.slotIndex}`}
                      className={`rounded-xl px-2.5 py-2 border flex items-center justify-between gap-1 ${
                        occupied
                          ? `bg-black/55 ${palette.frameBorder} text-white`
                          : 'bg-black/25 border-white/10 text-white/45 border-dashed'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        {slot.isHost ? (
                          <Crown className={`w-3.5 h-3.5 ${palette.accentText} shrink-0`} />
                        ) : slot.isBot ? (
                          <Bot className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                        ) : occupied ? (
                          <UserCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        ) : (
                          <Users className="w-3.5 h-3.5 text-white/35 shrink-0" />
                        )}
                        <span className="text-xs font-bold truncate">
                          {occupied ? slot.name : 'در انتظار دوست...'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {room.isHost && occupied && !slot.isHost && !room.started && (
                          <button
                            type="button"
                            onClick={() => void onlineClient.kickSlot(slot.slotIndex)}
                            title="خالی کردن صندلی"
                            className="p-0.5 rounded bg-rose-500/20 hover:bg-rose-500/40 text-rose-300 cursor-pointer"
                          >
                            <UserMinus className="w-3 h-3" />
                          </button>
                        )}
                        {occupied && (
                          <span
                            title={slot.connected ? 'متصل' : 'قطع ارتباط'}
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              slot.connected ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'
                            }`}
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Live In-Room Text Chat */}
            <div className="mb-3.5 rounded-2xl bg-black/45 border border-white/15 p-3">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-white/85">
                  <MessageSquare className={`w-3.5 h-3.5 ${palette.accentText}`} />
                  <span>چت اتاق محلی</span>
                </div>
                <span className="text-[10px] text-white/50 tabular-nums">
                  {room.chatMessages?.length ?? 0} پیام
                </span>
              </div>

              <div
                ref={chatListRef}
                data-testid="lobby-chat-messages"
                className="h-[110px] overflow-y-auto space-y-1.5 pr-1 mb-2.5 text-xs"
              >
                {!room.chatMessages || room.chatMessages.length === 0 ? (
                  <p className="text-center text-white/45 py-6 text-[11px]">
                    هنوز پیامی ارسال نشده؛ با دوستانت گفتگو کن
                  </p>
                ) : (
                  room.chatMessages.map((msg) => (
                    <div
                      key={msg.id}
                      className="rounded-lg bg-white/6 border border-white/10 px-2.5 py-1.5 leading-snug"
                    >
                      <span className={`font-extrabold ${msg.isHost ? palette.accentText : 'text-emerald-300'} ml-1.5`}>
                        {msg.senderName}:
                      </span>
                      <span className="text-white/90 break-words">{msg.text}</span>
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={handleSendChat} className="flex items-center gap-2">
                <input
                  type="text"
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  maxLength={200}
                  placeholder="پیام بنویسید..."
                  data-testid="lobby-chat-input"
                  className="flex-1 min-w-0 px-3 py-1.5 rounded-xl bg-black/60 border border-white/20 text-white text-xs font-medium focus:outline-none focus:border-amber-300"
                />
                <button
                  type="submit"
                  disabled={!chatText.trim()}
                  data-testid="lobby-chat-send-btn"
                  aria-label="ارسال پیام"
                  className={`px-3 py-1.5 rounded-xl bg-gradient-to-b ${palette.primaryBtnGradient} border ${palette.primaryBtnBorder} text-white text-xs font-bold flex items-center gap-1 disabled:opacity-40 cursor-pointer shrink-0`}
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>ارسال</span>
                </button>
              </form>
            </div>

            {errorMsg && (
              <p className="mb-3 text-center text-xs sm:text-sm font-bold text-rose-300 bg-rose-950/60 border border-rose-500/40 rounded-xl py-2 px-3">
                {errorMsg}
              </p>
            )}

            {/* Host Controls */}
            {room.isHost ? (
              <div className="flex flex-col gap-2">
                {!allFilled && (
                  <button
                    type="button"
                    onClick={() => void onlineClient.fillBots()}
                    data-testid="online-fill-bots-btn"
                    className={`w-full py-2.5 px-4 rounded-xl bg-white/10 hover:bg-white/15 border ${palette.badgeBorder} ${palette.accentText} font-bold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer transition-all`}
                  >
                    <Bot className="w-4 h-4" />
                    <span>تکمیل صندلی‌های خالی با هوش مصنوعی</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void onlineClient.startGame()}
                  disabled={!allFilled}
                  data-testid="online-start-game-btn"
                  className={`w-full py-3 px-5 rounded-2xl border font-extrabold text-sm sm:text-base flex items-center justify-center gap-2 transition-all ${
                    allFilled
                      ? `bg-gradient-to-b ${palette.primaryBtnGradient} ${palette.primaryBtnBorder} text-white shadow-[0_8px_22px_rgba(0,0,0,0.45)] hover:brightness-110 cursor-pointer`
                      : 'bg-white/5 border-white/10 text-white/40 cursor-not-allowed'
                  }`}
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>شروع بازی چندنفره</span>
                </button>
              </div>
            ) : (
              <div className="text-center text-xs sm:text-sm font-bold text-white/85 py-2.5 bg-black/35 rounded-xl border border-white/15">
                منتظر بمانید تا میزبان بازی را شروع کند...
              </div>
            )}
          </div>
        )}
      </div>

      <div className="relative z-10 h-3 shrink-0" />
    </main>
  );
};
