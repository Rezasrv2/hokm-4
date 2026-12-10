import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  BookOpen,
  Globe,
  Play,
  RefreshCw,
  RotateCcw,
  Settings,
  Sparkles,
} from 'lucide-react';
import type { ThemeColor } from '../game/types';
import { getThemePalette } from '../utils/themeStyles';
import { SparkleBackdrop } from './SparkleBackdrop';

interface TitleScreenProps {
  hasSavedMatch: boolean;
  resumableOnlineRoomCode?: string | null;
  resumingOnline?: boolean;
  unreadAnnouncementCount?: number;
  themeColor: ThemeColor;
  onStartNewGame: () => void;
  onOpenOnlineLobby: () => void;
  onResumeOnlineGame?: () => void;
  onContinueGame: () => void;
  onOpenSettings: () => void;
  onOpenRules: () => void;
  onOpenNotifications: () => void;
  onOpenAdmin: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  hasSavedMatch,
  resumableOnlineRoomCode = null,
  resumingOnline = false,
  unreadAnnouncementCount = 0,
  themeColor,
  onStartNewGame,
  onOpenOnlineLobby,
  onResumeOnlineGame,
  onContinueGame,
  onOpenSettings,
  onOpenRules,
  onOpenNotifications,
  onOpenAdmin,
}) => {
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const tapCountRef = useRef(0);
  const tapTimerRef = useRef<number | null>(null);
  const palette = getThemePalette(themeColor);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === 'BUTTON' || tag === 'INPUT') return;
        e.preventDefault();
        onStartNewGame();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (tapTimerRef.current !== null) {
        window.clearTimeout(tapTimerRef.current);
      }
    };
  }, [onStartNewGame]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 2200);
  };

  const handleHokmTap = () => {
    if (tapTimerRef.current !== null) {
      window.clearTimeout(tapTimerRef.current);
    }
    tapCountRef.current += 1;
    if (tapCountRef.current >= 6) {
      tapCountRef.current = 0;
      tapTimerRef.current = null;
      onOpenAdmin();
      return;
    }
    tapTimerRef.current = window.setTimeout(() => {
      tapCountRef.current = 0;
      tapTimerRef.current = null;
    }, 3200);
  };

  const obsidianBtnClass = `w-full py-3.5 px-4 rounded-2xl bg-gradient-to-b from-[#23211d] via-[#141311] to-[#0b0a09] border ${palette.frameBorder} border-b-black/80 shadow-[0_8px_20px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.16)] font-bold text-sm sm:text-base text-white flex items-center justify-center gap-2 transition-all duration-150 hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 active:translate-y-[1px]`;

  return (
    <main className="relative w-full h-full flex flex-col items-center justify-center px-4 sm:px-5 py-6 overflow-hidden">
      {/* Royal Velvet Stage Backdrop */}
      <div
        className="absolute inset-0 bg-cover bg-center scale-105 pointer-events-none"
        style={{
          backgroundImage: 'url("/src/assets/images/royal_velvet_stage_1796133667836.jpg")',
        }}
      />
      <div
        className="absolute inset-0 pointer-events-none transition-all duration-500"
        style={{ background: palette.stageRadial }}
      />

      {/* Live Twinkling Sparkles */}
      <SparkleBackdrop themeColor={themeColor} dense />

      {/* Top Corner Notification Bell */}
      <div className="fixed top-[max(14px,env(safe-area-inset-top))] left-4 sm:left-6 z-20 flex items-center gap-2">
        <button
          type="button"
          onClick={onOpenNotifications}
          aria-label="اعلان‌های بازی"
          data-testid="notifications-bell-btn"
          className={`relative h-10 px-3 rounded-2xl bg-black/55 hover:bg-black/75 border ${
            unreadAnnouncementCount > 0
              ? 'border-red-400/85 shadow-[0_0_16px_rgba(239,68,68,0.45)]'
              : palette.frameBorder
          } flex items-center gap-1.5 text-white text-xs font-extrabold shadow-lg transition-all cursor-pointer active:scale-95`}
        >
          <span className="relative flex items-center justify-center">
            <Bell className={`w-4 h-4 ${palette.accentText}`} />
            {unreadAnnouncementCount > 0 && (
              <span
                data-testid="notifications-unread-badge"
                className="absolute -top-1.5 -right-1.5 flex h-3 w-3"
              >
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-85" />
                <span className="relative inline-flex rounded-full h-3 w-3 bg-red-500 ring-1 ring-white" />
              </span>
            )}
          </span>
          <span>اعلان‌ها</span>
          {unreadAnnouncementCount > 0 && (
            <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white font-display text-[10px] font-extrabold flex items-center justify-center">
              {unreadAnnouncementCount > 9 ? '9+' : unreadAnnouncementCount}
            </span>
          )}
        </button>
      </div>

      {/* Center Stack */}
      <div className="relative z-10 flex flex-col items-center w-full max-w-[330px] sm:max-w-[365px]">
        {/* Radiant Theme Crown Emblem */}
        <svg
          viewBox="0 0 120 84"
          className="w-24 h-17 sm:w-32 sm:h-22 mb-1 drop-shadow-[0_6px_18px_rgba(0,0,0,0.6)]"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="ts_crown_theme" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={palette.crownStop1} />
              <stop offset="50%" stopColor={palette.crownStop2} />
              <stop offset="100%" stopColor={palette.crownStop3} />
            </linearGradient>
          </defs>
          <path
            d="M12 68 L6 22 L36 42 L60 12 L84 42 L114 22 L108 68 Z"
            fill="url(#ts_crown_theme)"
          />
          <rect x="12" y="72" width="96" height="8" rx="3" fill={palette.crownStop3} />
          <circle cx="6" cy="18" r="5" fill={palette.crownStop1} />
          <circle cx="60" cy="8" r="6" fill={palette.crownStop1} />
          <circle cx="114" cy="18" r="5" fill={palette.crownStop1} />
          <path
            d="M60 36 L65 48 L77 53 L65 58 L60 70 L55 58 L43 53 L55 48 Z"
            fill="#fffbeb"
          />
        </svg>

        {/* HOKM Wordmark (6 consecutive taps opens Owner Panel) */}
        <div className="relative flex flex-col items-center justify-center mb-6 sm:mb-8">
          <h1
            dir="ltr"
            data-testid="hokm-wordmark"
            onClick={handleHokmTap}
            className={`font-display font-extrabold text-[52px] sm:text-[64px] tracking-[0.08em] bg-gradient-to-r ${palette.wordmarkGradient} animate-radiant-shift bg-clip-text text-transparent leading-none drop-shadow-[0_4px_16px_rgba(0,0,0,0.72)] select-none cursor-default`}
          >
            HOKM
          </h1>
          <span className={`mt-1.5 text-xs sm:text-sm font-bold ${palette.accentText} tracking-wide text-center`}>
            پاسور حکم ۲، ۳، ۴ و ۶ نفره جوکر • آفلاین و شبکه محلی
          </span>
        </div>

        {/* Main Menu Buttons */}
        <div className="flex flex-col items-center gap-2.5 w-full">
          <button
            type="button"
            data-start="true"
            onClick={onStartNewGame}
            className={`relative overflow-hidden w-full py-3.5 px-5 rounded-2xl bg-gradient-to-b ${palette.primaryBtnGradient} border ${palette.primaryBtnBorder} ${palette.frameGlow} text-white font-extrabold text-lg sm:text-xl flex items-center justify-center gap-2.5 hover:brightness-110 active:translate-y-[1px] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300`}
          >
            <span className="pointer-events-none absolute inset-y-0 w-16 bg-gradient-to-r from-transparent via-white/25 to-transparent animate-radiant-sweep" />
            <Play className="w-5 h-5 fill-current" />
            <span>شروع بازی تک‌نفره</span>
          </button>

          <button
            type="button"
            data-testid="online-with-friends-btn"
            onClick={onOpenOnlineLobby}
            className={`relative overflow-hidden w-full py-3.5 px-5 rounded-2xl bg-gradient-to-r ${palette.secondaryBtnGradient} animate-radiant-shift border ${palette.secondaryBtnBorder} shadow-[0_10px_24px_rgba(0,0,0,0.45),inset_0_1px_1px_rgba(255,255,255,0.45)] ${palette.secondaryBtnText} font-extrabold text-base sm:text-lg flex items-center justify-center gap-2 hover:brightness-105 active:translate-y-[1px] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-200`}
          >
            <Globe className="w-5 h-5 shrink-0" />
            <span>چندنفره محلی (نقطه اتصال و وای‌فای)</span>
            <Sparkles className="w-4 h-4 shrink-0" />
          </button>

          {resumableOnlineRoomCode && onResumeOnlineGame && (
            <button
              type="button"
              disabled={resumingOnline}
              data-testid="resume-online-btn"
              onClick={onResumeOnlineGame}
              className="w-full py-2.5 px-4 rounded-2xl bg-gradient-to-b from-emerald-800/90 to-emerald-950/95 border border-emerald-400/60 shadow-[0_8px_18px_rgba(0,0,0,0.45)] text-emerald-100 font-bold text-sm sm:text-base flex items-center justify-center gap-2 hover:brightness-110 active:translate-y-[1px] transition-all cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 text-emerald-300 ${resumingOnline ? 'animate-spin' : ''}`} />
              <span>
                {resumingOnline
                  ? 'در حال اتصال مجدد به میز محلی...'
                  : `بازگشت به میز محلی (${resumableOnlineRoomCode})`}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              if (hasSavedMatch) {
                onContinueGame();
              } else {
                showToast('بازی ذخیره‌شده‌ای وجود ندارد');
              }
            }}
            aria-disabled={!hasSavedMatch}
            className={`${obsidianBtnClass} ${
              hasSavedMatch ? 'cursor-pointer' : 'opacity-55 cursor-pointer'
            }`}
          >
            <RotateCcw className={`w-4 h-4 ${palette.accentText}`} />
            <span>ادامه بازی قبلی</span>
          </button>

          <div className="grid grid-cols-2 gap-2.5 w-full">
            <button
              type="button"
              onClick={onOpenRules}
              data-testid="open-rules-btn"
              className={`${obsidianBtnClass} cursor-pointer`}
            >
              <BookOpen className={`w-4 h-4 ${palette.accentText}`} />
              <span>قوانین بازی</span>
            </button>

            <button
              type="button"
              onClick={onOpenSettings}
              data-testid="open-settings-btn"
              className={`${obsidianBtnClass} cursor-pointer`}
            >
              <Settings className={`w-4 h-4 ${palette.accentText}`} />
              <span>تنظیمات بازی</span>
            </button>
          </div>
        </div>
      </div>

      {/* Transient Toast */}
      {toastMessage && (
        <div
          role="status"
          className={`fixed bottom-8 left-1/2 -translate-x-1/2 z-30 bg-[#141210]/95 text-white text-sm font-bold px-5 py-2.5 rounded-full shadow-xl border ${palette.frameBorder} animate-card-in`}
        >
          {toastMessage}
        </div>
      )}
    </main>
  );
};
