import React, { useState } from 'react';
import { ArrowRight, ChevronRight, Home, Scale, Sparkles } from 'lucide-react';
import type { PlayerCount, ThemeColor, ThreePlayerMode } from '../game/types';
import { getThemePalette } from '../utils/themeStyles';
import { PlayingCard } from './PlayingCard';
import { SparkleBackdrop } from './SparkleBackdrop';

interface PlayerCountScreenProps {
  title?: string;
  subtitle?: string;
  themeColor?: ThemeColor;
  onSelectCount: (count: PlayerCount, threePlayerMode?: ThreePlayerMode) => void;
  onBackHome: () => void;
}

const RoyalCrownSvg: React.FC<{ className?: string }> = ({ className = 'w-12 h-9' }) => (
  <svg viewBox="0 0 120 80" className={className} aria-hidden="true">
    <defs>
      <linearGradient id="pc_crown_gold" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#fef08a" />
        <stop offset="45%" stopColor="#f59e0b" />
        <stop offset="100%" stopColor="#92400e" />
      </linearGradient>
    </defs>
    <path
      d="M14 62 L6 20 L36 40 L60 10 L84 40 L114 20 L106 62 Z"
      fill="url(#pc_crown_gold)"
      stroke="#451a03"
      strokeWidth="2.5"
    />
    <rect x="14" y="64" width="92" height="10" rx="4" fill="url(#pc_crown_gold)" stroke="#451a03" strokeWidth="2" />
    <circle cx="6" cy="17" r="5" fill="#fef08a" stroke="#78350f" strokeWidth="1.5" />
    <circle cx="60" cy="7" r="6" fill="#fef08a" stroke="#78350f" strokeWidth="1.5" />
    <circle cx="114" cy="17" r="5" fill="#fef08a" stroke="#78350f" strokeWidth="1.5" />
    <polygon points="60,34 66,46 60,58 54,46" fill="#dc2626" stroke="#fef08a" strokeWidth="1.4" />
  </svg>
);

const GoldenSilhouettes: React.FC<{ count: PlayerCount }> = ({ count }) => {
  const indices = Array.from({ length: count }, (_, i) => i);
  const compact = count === 6;
  return (
    <div
      className={`flex items-end justify-center ${
        compact ? '-space-x-1 sm:space-x-0.5' : 'gap-0.5 sm:gap-1'
      } py-1`}
      aria-hidden="true"
    >
      {indices.map((idx) => {
        const isCenter =
          count === 3
            ? idx === 1
            : count === 4
            ? idx === 1 || idx === 2
            : count === 6
            ? idx === 2 || idx === 3
            : true;
        return (
          <svg
            key={idx}
            viewBox="0 0 44 52"
            className={`drop-shadow-[0_4px_6px_rgba(0,0,0,0.8)] ${
              compact
                ? isCenter
                  ? 'w-5 h-7 sm:w-7 sm:h-9'
                  : 'w-4 h-6 sm:w-6 sm:h-8 opacity-90'
                : isCenter
                ? 'w-7 h-9 sm:w-10 sm:h-12'
                : 'w-6 h-8 sm:w-9 sm:h-11 opacity-90'
            }`}
          >
            <defs>
              <linearGradient id={`sil_${count}_${idx}`} x1="0" y1="0" x2="0.8" y2="1">
                <stop offset="0%" stopColor="#fef9c3" />
                <stop offset="45%" stopColor="#f59e0b" />
                <stop offset="100%" stopColor="#92400e" />
              </linearGradient>
            </defs>
            <circle cx="22" cy="15" r="9.5" fill={`url(#sil_${count}_${idx})`} stroke="#78350f" strokeWidth="1.2" />
            <path
              d="M5 47 C5 34, 13 28, 22 28 C31 28, 39 34, 39 47 Z"
              fill={`url(#sil_${count}_${idx})`}
              stroke="#78350f"
              strokeWidth="1.2"
            />
          </svg>
        );
      })}
    </div>
  );
};

export const PlayerCountScreen: React.FC<PlayerCountScreenProps> = ({
  title = 'انتخاب تعداد بازیکنان',
  subtitle,
  themeColor = 'gold',
  onSelectCount,
  onBackHome,
}) => {
  const [picking3PVariant, setPicking3PVariant] = useState(false);
  const palette = getThemePalette(themeColor);
  const options: Array<{ count: PlayerCount; label: string; tag: string; isJoker?: boolean }> = [
    { count: 2, label: '۲ نفره', tag: 'حذف و تعویض کارت + کُت' },
    { count: 3, label: '۳ نفره', tag: 'عادی یا جریمه‌ای (۱۷ کارتی)' },
    { count: 4, label: '۴ نفره', tag: 'دو به دو کامل + کُت و حاکم‌کُت' },
    { count: 6, label: '۶ نفره جوکر', tag: '۳ به ۳ با جوکر قرمز و سیاه', isJoker: true },
  ];

  const handleCardSelect = (count: PlayerCount) => {
    if (count === 3) {
      setPicking3PVariant(true);
      return;
    }
    onSelectCount(count, 'normal');
  };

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

      {/* Top Navigation Row with Circular Home Button */}
      <div className="relative z-20 w-full max-w-[920px] flex items-center justify-between shrink-0">
        <div className="w-10 sm:w-12" />
        <div className={`text-[11px] sm:text-xs font-semibold ${palette.accentText} tracking-wide`}>
          {subtitle || 'پاسور حکم سلطنتی'}
        </div>
        <button
          type="button"
          onClick={() => {
            if (picking3PVariant) {
              setPicking3PVariant(false);
            } else {
              onBackHome();
            }
          }}
          aria-label={picking3PVariant ? 'بازگشت به انتخاب تعداد' : 'بازگشت به خانه'}
          data-testid="back-home-btn"
          className={`w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-gradient-to-b from-[#2b2416] to-[#0d0a06] border-2 ${palette.frameBorder} shadow-[0_0_18px_rgba(0,0,0,0.65),inset_0_1px_1px_rgba(255,255,255,0.25)] flex items-center justify-center ${palette.accentText} hover:scale-105 active:scale-95 transition-transform cursor-pointer`}
        >
          {picking3PVariant ? (
            <ArrowRight className="w-5 h-5 sm:w-6 sm:h-6" />
          ) : (
            <Home className="w-5 h-5 sm:w-6 sm:h-6" />
          )}
        </button>
      </div>

      {/* Center Stage: 4 Fanned Aces + Crown Header + Mode Cards */}
      <div className="relative z-10 w-full max-w-[940px] flex flex-col items-center my-auto py-2">
        {/* 4 Fanned Aces + Crown */}
        <div className="relative flex items-end justify-center h-[64px] sm:h-[88px] mb-[-14px] pointer-events-none" dir="ltr">
          <div className="-rotate-18 translate-y-2 -mr-4 shadow-xl">
            <PlayingCard card={{ id: 'A_spades', suit: 'spades', rank: 'A' }} size="sm" />
          </div>
          <div className="-rotate-6 translate-y-0.5 -mr-4 shadow-xl">
            <PlayingCard card={{ id: 'A_hearts', suit: 'hearts', rank: 'A' }} size="sm" />
          </div>
          <div className="rotate-6 translate-y-0.5 -mr-4 shadow-xl">
            <PlayingCard card={{ id: 'A_clubs', suit: 'clubs', rank: 'A' }} size="sm" />
          </div>
          <div className="rotate-18 translate-y-2 shadow-xl">
            <PlayingCard card={{ id: 'A_diamonds', suit: 'diamonds', rank: 'A' }} size="sm" />
          </div>
          <div className="absolute -bottom-1 left-1/2 -translate-x-1/2 z-20 drop-shadow-[0_6px_12px_rgba(0,0,0,0.85)]">
            <RoyalCrownSvg className="w-12 h-8 sm:w-16 sm:h-11" />
          </div>
        </div>

        {/* Ornate Title Banner */}
        <div className="relative w-full max-w-[440px] sm:max-w-[540px] mb-5 sm:mb-7">
          <div
            className={`relative rounded-2xl bg-gradient-to-b from-[#1a140b] via-[#0b0907] to-[#171108] border-2 ${palette.frameBorder} ${palette.frameGlow} px-5 py-2.5 sm:py-3.5 text-center`}
          >
            <div className="pointer-events-none absolute inset-[3px] rounded-[13px] border border-white/20" />
            <h1
              className={`text-lg sm:text-3xl font-extrabold bg-gradient-to-r ${palette.wordmarkGradient} animate-radiant-shift bg-clip-text text-transparent drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]`}
            >
              {picking3PVariant ? 'انتخاب نوع بازی ۳ نفره' : title}
            </h1>
          </div>
          {/* Gem ornament below banner */}
          <div className="mx-auto -mt-2 w-3.5 h-3.5 rotate-45 bg-gradient-to-br from-rose-400 via-red-600 to-red-900 border border-amber-300 shadow-[0_0_10px_rgba(220,38,38,0.8)]" />
        </div>

        {!picking3PVariant ? (
          /* 4 Radiant-Framed Player Count Cards (2P, 3P, 4P, 6P JOKER) */
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 w-full max-w-[920px]">
            {options.map((opt) => (
              <div
                key={opt.count}
                data-testid={`player-count-card-${opt.count}`}
                className={`group relative flex flex-col items-center justify-between rounded-2xl bg-gradient-to-b from-[#17130d]/95 via-[#090807]/95 to-[#16100a]/95 border-2 ${palette.frameBorder} ${palette.frameGlow} px-2.5 sm:px-4 pt-6 sm:pt-7 pb-3 sm:pb-4 transition-all duration-200 hover:-translate-y-1`}
              >
                {/* Inner filigree ring */}
                <div className="pointer-events-none absolute inset-[4px] rounded-[13px] border border-white/20" />

                {/* Perched Crown */}
                <div className="absolute -top-4 sm:-top-5 left-1/2 -translate-x-1/2 drop-shadow-[0_4px_8px_rgba(0,0,0,0.9)]">
                  <RoyalCrownSvg className="w-9 h-6 sm:w-11 sm:h-7" />
                </div>

                <h2
                  className={`text-base sm:text-2xl font-extrabold bg-gradient-to-r ${palette.wordmarkGradient} animate-radiant-shift bg-clip-text text-transparent mb-1 text-center`}
                >
                  {opt.label}
                </h2>

                {opt.isJoker && (
                  <span className="mb-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-950/85 border border-rose-400/50 text-[10px] font-bold text-rose-200">
                    <Sparkles className="w-2.5 h-2.5" />
                    ۵۴ کارتی • ویژه
                  </span>
                )}

                {/* Pedestal with Golden Silhouettes */}
                <div className="w-full flex flex-col items-center my-1 sm:my-1.5">
                  <GoldenSilhouettes count={opt.count} />
                  <div className="w-4/5 h-[3px] rounded-full bg-gradient-to-r from-transparent via-amber-400/75 to-transparent mt-0.5" />
                </div>

                <p className="text-[10px] sm:text-[11px] text-white/75 text-center mb-2.5 leading-relaxed min-h-[28px] flex items-center justify-center">
                  {opt.tag}
                </p>

                {/* Glossy Action Button */}
                <button
                  type="button"
                  onClick={() => handleCardSelect(opt.count)}
                  aria-label={`انتخاب ${opt.label}`}
                  data-testid={`select-count-${opt.count}`}
                  className={`relative w-full py-1.5 sm:py-2.5 px-2 sm:px-4 rounded-full bg-gradient-to-b ${palette.primaryBtnGradient} border ${palette.primaryBtnBorder} shadow-[0_5px_14px_rgba(0,0,0,0.7),inset_0_1px_1px_rgba(255,255,255,0.38)] flex items-center justify-center gap-1 sm:gap-2 text-white font-bold text-xs sm:text-base hover:brightness-110 active:translate-y-[1px] transition-all cursor-pointer`}
                >
                  <span>انتخاب</span>
                  <span className="inline-flex items-center justify-center w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-gradient-to-b from-amber-300 to-amber-500 text-[#450a0a] shadow-xs">
                    <ChevronRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 rotate-180 stroke-[3]" />
                  </span>
                </button>
              </div>
            ))}
          </div>
        ) : (
          /* 3-Player Mode Sub-Selection: Normal vs Jarimeh (Penalty) */
          <div
            data-testid="three-player-mode-picker"
            className="w-full max-w-[680px] flex flex-col items-center gap-3.5 animate-card-in"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-5 w-full">
              {/* Normal 3-Player */}
              <div
                className={`relative flex flex-col justify-between rounded-2xl bg-gradient-to-b from-[#17130d]/95 via-[#090807]/95 to-[#16100a]/95 border-2 ${palette.frameBorder} ${palette.frameGlow} p-4 sm:p-5`}
              >
                <div className="pointer-events-none absolute inset-[4px] rounded-[13px] border border-white/15" />
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h2
                      className={`text-lg sm:text-2xl font-extrabold bg-gradient-to-r ${palette.wordmarkGradient} animate-radiant-shift bg-clip-text text-transparent`}
                    >
                      عادی
                    </h2>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-950/80 border border-emerald-400/45 text-[11px] font-bold text-emerald-300">
                      <Sparkles className="w-3 h-3" />
                      حکم کلاسیک ۳ نفره
                    </span>
                  </div>
                  <ul className="text-xs sm:text-[13px] text-white/85 space-y-1.5 mb-4 leading-relaxed">
                    <li>• بازی با ۵۱ کارت (۱۷ کارت برای هر بازیکن)</li>
                    <li>• اولین نفری که ۷ دست ببرد برنده دور می‌شود</li>
                    <li>• کُت (+۲ امتیاز) و حاکم‌کُت (+۳ امتیاز) تا امتیاز ۷</li>
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectCount(3, 'normal')}
                  data-testid="select-3p-normal"
                  className={`relative w-full py-2.5 px-4 rounded-full bg-gradient-to-b ${palette.primaryBtnGradient} border ${palette.primaryBtnBorder} shadow-[0_5px_14px_rgba(0,0,0,0.7),inset_0_1px_1px_rgba(255,255,255,0.38)] flex items-center justify-center gap-2 text-white font-extrabold text-sm sm:text-base hover:brightness-110 active:translate-y-[1px] transition-all cursor-pointer`}
                >
                  <span>بازی ۳ نفره عادی</span>
                  <ChevronRight className="w-4 h-4 rotate-180 stroke-[2.6]" />
                </button>
              </div>

              {/* Jarimeh (Penalty) 3-Player */}
              <div
                className={`relative flex flex-col justify-between rounded-2xl bg-gradient-to-b from-[#1e1212]/95 via-[#0d0808]/95 to-[#180d0c]/95 border-2 ${palette.frameBorder} ${palette.frameGlow} p-4 sm:p-5`}
              >
                <div className="pointer-events-none absolute inset-[4px] rounded-[13px] border border-amber-300/20" />
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <h2
                      className={`text-lg sm:text-2xl font-extrabold bg-gradient-to-r ${palette.wordmarkGradient} animate-radiant-shift bg-clip-text text-transparent`}
                    >
                      جریمه
                    </h2>
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-950/85 border border-rose-400/50 text-[11px] font-bold text-rose-200">
                      <Scale className="w-3 h-3" />
                      قانون ۹-۵-۳
                    </span>
                  </div>
                  <ul className="text-xs sm:text-[13px] text-white/85 space-y-1.5 mb-4 leading-relaxed">
                    <li>• حاکم ۹ دست، وزیر ۵ دست و کارگر ۳ دست (۱۷ دست)</li>
                    <li>• تبادل محرمانه کارت جریمه و برگشت بالاترین هم‌خال</li>
                    <li>• چرخش جایگاه در هر دور: حاکم←کارگر، کارگر←وزیر، وزیر←حاکم</li>
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectCount(3, 'jarimeh')}
                  data-testid="select-3p-jarimeh"
                  className={`relative w-full py-2.5 px-4 rounded-full bg-gradient-to-r ${palette.secondaryBtnGradient} border ${palette.secondaryBtnBorder} shadow-[0_5px_14px_rgba(0,0,0,0.7),inset_0_1px_1px_rgba(255,255,255,0.45)] flex items-center justify-center gap-2 ${palette.secondaryBtnText} font-extrabold text-sm sm:text-base hover:brightness-105 active:translate-y-[1px] transition-all cursor-pointer`}
                >
                  <span>بازی ۳ نفره جریمه</span>
                  <ChevronRight className="w-4 h-4 rotate-180 stroke-[2.6]" />
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setPicking3PVariant(false)}
              data-testid="back-to-count-btn"
              className="px-5 py-2 rounded-full bg-black/65 hover:bg-black/80 border border-white/20 text-white/90 text-xs sm:text-sm font-bold flex items-center gap-1.5 cursor-pointer transition-all"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span>بازگشت به انتخاب تعداد بازیکنان</span>
            </button>
          </div>
        )}
      </div>

      {/* Decorative Golden Suit Footer */}
      <div className="relative z-10 flex items-center justify-center gap-5 sm:gap-8 text-amber-400/80 text-lg sm:text-2xl pb-1 shrink-0 drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]" aria-hidden="true">
        <span>♠</span>
        <span>♣</span>
        <span className="text-amber-300">♦</span>
        <span>♥</span>
      </div>
    </main>
  );
};
