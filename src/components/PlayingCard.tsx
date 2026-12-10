import React, { useId, useState } from 'react';
import type { Card, CardRank, Suit } from '../game/types';
import { isRedJoker, SUIT_NAMES_FA } from '../game/hokmEngine';
import { CardBackArtwork } from './CardBackArtwork';

const redJokerArtwork = '/src/assets/images/joker_red_card_1796251898655.jpg';
const blackJokerArtwork = '/src/assets/images/joker_black_card_1796251898508.jpg';

const RANK_NAMES_FA: Record<CardRank, string> = {
  '2': '۲',
  '3': '۳',
  '4': '۴',
  '5': '۵',
  '6': '۶',
  '7': '۷',
  '8': '۸',
  '9': '۹',
  '10': '۱۰',
  J: 'سرباز',
  Q: 'بی‌بی',
  K: 'شاه',
  A: 'تک',
  JOKER: 'جوکر',
};

export function suitPathD(suit: Suit): string {
  switch (suit) {
    case 'spades':
      return 'M12 1.6C9 5.9 3.6 9.8 3.6 14.4C3.6 17.5 6.1 19.7 8.8 19.7C10.2 19.7 11.4 19 12 18.1C12.6 19 13.8 19.7 15.2 19.7C17.9 19.7 20.4 17.5 20.4 14.4C20.4 9.8 15 5.9 12 1.6ZM10.2 18.8L8.4 22.4H15.6L13.8 18.8H10.2Z';
    case 'hearts':
      return 'M12 21.6L10.5 20.2C5.2 15.4 1.8 12.2 1.8 8.4C1.8 5.2 4.3 2.8 7.5 2.8C9.3 2.8 11 3.7 12 5C13 3.7 14.7 2.8 16.5 2.8C19.7 2.8 22.2 5.2 22.2 8.4C22.2 12.2 18.8 15.4 13.5 20.2L12 21.6Z';
    case 'diamonds':
      return 'M12 1.6C14.4 5.7 17.1 9.1 20.4 12C17.1 14.9 14.4 18.3 12 22.4C9.6 18.3 6.9 14.9 3.6 12C6.9 9.1 9.6 5.7 12 1.6Z';
    case 'clubs':
      return 'M12 2.4C9.5 2.4 7.6 4.3 7.6 6.8C7.6 8.2 8.3 9.4 9.3 10.2C8.6 9.9 7.8 9.7 7 9.7C4.5 9.7 2.6 11.6 2.6 14C2.6 16.5 4.5 18.4 7 18.4C8.8 18.4 10.3 17.3 10.9 15.8L9 21.7H15L13.1 15.8C13.7 17.3 15.2 18.4 17 18.4C19.5 18.4 21.4 16.5 21.4 14C21.4 11.6 19.5 9.7 17 9.7C16.2 9.7 15.4 9.9 14.7 10.2C15.7 9.4 16.4 8.2 16.4 6.8C16.4 4.3 14.5 2.4 12 2.4Z';
  }
}

export const SuitGlyph: React.FC<{
  suit: Suit;
  className?: string;
  realistic?: boolean;
}> = React.memo(({ suit, className = 'w-4 h-4', realistic = false }) => {
  const uid = useId();
  const isRed = suit === 'hearts' || suit === 'diamonds';
  const d = suitPathD(suit);

  if (!realistic) {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
        <path d={d} />
      </svg>
    );
  }

  const gradId = `sg_r_${suit}_${uid.replace(/:/g, '')}`;

  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={isRed ? '#e11d48' : '#1e293b'} />
          <stop offset="55%" stopColor={isRed ? '#b91c1c' : '#090d16'} />
          <stop offset="100%" stopColor={isRed ? '#7f1d1d' : '#020408'} />
        </linearGradient>
      </defs>
      <path
        d={d}
        fill={`url(#${gradId})`}
        stroke={isRed ? '#7f1d1d' : '#020408'}
        strokeWidth="0.45"
      />
      <path
        d={d}
        fill="none"
        stroke="rgba(255,255,255,0.28)"
        strokeWidth="0.55"
        transform="translate(-0.3, -0.3) scale(0.97)"
      />
    </svg>
  );
});

const PIP_LAYOUTS: Record<string, Array<[number, number, boolean?]>> = {
  '2': [
    [50, 26, false],
    [50, 114, true],
  ],
  '3': [
    [50, 26, false],
    [50, 70, false],
    [50, 114, true],
  ],
  '4': [
    [33, 27, false],
    [67, 27, false],
    [33, 113, true],
    [67, 113, true],
  ],
  '5': [
    [33, 27, false],
    [67, 27, false],
    [50, 70, false],
    [33, 113, true],
    [67, 113, true],
  ],
  '6': [
    [33, 27, false],
    [67, 27, false],
    [33, 70, false],
    [67, 70, false],
    [33, 113, true],
    [67, 113, true],
  ],
  '7': [
    [33, 27, false],
    [67, 27, false],
    [50, 48.5, false],
    [33, 70, false],
    [67, 70, false],
    [33, 113, true],
    [67, 113, true],
  ],
  '8': [
    [33, 27, false],
    [67, 27, false],
    [50, 48.5, false],
    [33, 70, false],
    [67, 70, false],
    [50, 91.5, true],
    [33, 113, true],
    [67, 113, true],
  ],
  '9': [
    [33, 25, false],
    [67, 25, false],
    [33, 55, false],
    [67, 55, false],
    [50, 70, false],
    [33, 85, true],
    [67, 85, true],
    [33, 115, true],
    [67, 115, true],
  ],
  '10': [
    [33, 25, false],
    [67, 25, false],
    [50, 40, false],
    [33, 55, false],
    [67, 55, false],
    [33, 85, true],
    [67, 85, true],
    [50, 100, true],
    [33, 115, true],
    [67, 115, true],
  ],
};

// Authentic High-Detail Engraved Royal Court Illustrations
const CourtArtwork: React.FC<{ rank: 'J' | 'Q' | 'K'; suit: Suit; isRed: boolean }> = React.memo(
  ({ rank, suit, isRed }) => {
    const uid = useId();
    const clipId = `court_clip_${rank}_${suit}_${uid.replace(/:/g, '')}`;
    const crimson = '#c8102e';
    const obsidian = '#111318';
    const gold = '#eab308';
    const goldDark = '#b45309';
    const skin = '#f7e4d2';
    const skinShade = '#d9b99b';
    const d = suitPathD(suit);

    const primaryCloak = isRed ? crimson : obsidian;
    const secondaryCloak = isRed ? obsidian : crimson;

    const renderHalfFigure = (flipped: boolean) => (
      <g transform={flipped ? 'translate(100,140) rotate(180)' : undefined}>
        <rect x="21" y="13" width="58" height="57" fill="#fbf9f3" />
        <path
          d="M21 18 L79 18 M21 24 L79 24 M21 30 L79 30 M21 36 L79 36"
          stroke="#e7e1d4"
          strokeWidth="0.35"
        />

        <path
          d="M21 70 L25 48 C30 43, 39 42, 46 46 L50 51 L54 46 C61 42, 70 43, 75 48 L79 70 Z"
          fill={primaryCloak}
          stroke={obsidian}
          strokeWidth="0.9"
        />
        <path
          d="M34 45 L50 69 L66 45 L58 43 L50 54 L42 43 Z"
          fill={gold}
          stroke={obsidian}
          strokeWidth="0.75"
        />
        <path
          d="M38 46 L50 64 L62 46 Z"
          fill={secondaryCloak}
          stroke={gold}
          strokeWidth="0.65"
        />
        <polygon points="50,53 54,59 50,65 46,59" fill={gold} stroke={obsidian} strokeWidth="0.65" />
        <circle cx="50" cy="59" r="1.4" fill={crimson} />
        <path d="M27 52 L39 63 M73 52 L61 63" stroke={gold} strokeWidth="1.2" />
        <path
          d="M25 58 L33 67 M75 58 L67 67"
          stroke="#ffffff"
          strokeWidth="1.1"
          strokeDasharray="1.8 1.4"
        />

        <rect x="46" y="39" width="8" height="7" fill={skinShade} stroke={obsidian} strokeWidth="0.6" />
        {rank === 'Q' ? (
          <g>
            <path
              d="M36 27 C34 36, 36 45, 42 47 L58 47 C64 45, 66 36, 64 27 Z"
              fill={obsidian}
              stroke={gold}
              strokeWidth="0.8"
            />
            <path
              d="M38 28 C37 36, 39 43, 43 45 M62 28 C63 36, 61 43, 57 45"
              fill="none"
              stroke="#e5e7eb"
              strokeWidth="0.8"
            />
          </g>
        ) : (
          <g>
            <path
              d="M38 28 C35 34, 36 42, 42 44 L58 44 C64 42, 65 34, 62 28 Z"
              fill="#e5e7eb"
              stroke={obsidian}
              strokeWidth="0.75"
            />
            <path
              d="M39 32 C37 35, 38 38, 41 39 M61 32 C63 35, 62 38, 59 39"
              fill="none"
              stroke={obsidian}
              strokeWidth="0.65"
            />
          </g>
        )}

        <path
          d="M42 33 C42 26, 58 26, 58 33 C58 40, 54 44.5, 50 44.5 C46 44.5, 42 40, 42 33 Z"
          fill={skin}
          stroke={obsidian}
          strokeWidth="0.85"
        />
        <path
          d="M44.5 32.2 Q47 30.8 49 32.2 M51 32.2 Q53 30.8 55.5 32.2"
          stroke={obsidian}
          strokeWidth="0.75"
          fill="none"
        />
        <ellipse cx="47" cy="34" rx="1.15" ry="0.75" fill={obsidian} />
        <ellipse cx="53" cy="34" rx="1.15" ry="0.75" fill={obsidian} />
        <path d="M50 33.5 L49.3 37.8 L51.2 38.2" stroke="#7c2d12" strokeWidth="0.65" fill="none" />
        <path d="M48 40.3 Q50 41.2 52 40.3" stroke={crimson} strokeWidth="0.75" fill="none" />

        {rank === 'K' && (
          <g>
            <path
              d="M42.3 37.5 C43.5 45.5, 56.5 45.5, 57.7 37.5 C55 41.5, 45 41.5, 42.3 37.5 Z"
              fill="#e2e8f0"
              stroke={obsidian}
              strokeWidth="0.65"
            />
            <path d="M46 39.2 Q50 37.8 54 39.2" fill="none" stroke={obsidian} strokeWidth="0.8" />
          </g>
        )}

        {rank === 'K' && (
          <g>
            <path
              d="M39.5 27.5 L38 18 L44.5 23 L50 15.5 L55.5 23 L62 18 L60.5 27.5 Z"
              fill={gold}
              stroke={obsidian}
              strokeWidth="0.8"
            />
            <rect
              x="39.5"
              y="25.5"
              width="21"
              height="2.8"
              fill={crimson}
              stroke={obsidian}
              strokeWidth="0.6"
            />
            <circle cx="50" cy="26.9" r="0.9" fill={gold} />
            <circle cx="44" cy="26.9" r="0.75" fill="#fff" />
            <circle cx="56" cy="26.9" r="0.75" fill="#fff" />
          </g>
        )}
        {rank === 'Q' && (
          <g>
            <path
              d="M41 27.5 L42 19.5 L46.5 24 L50 17 L53.5 24 L58 19.5 L59 27.5 Z"
              fill={gold}
              stroke={obsidian}
              strokeWidth="0.75"
            />
            <rect
              x="41"
              y="25.6"
              width="18"
              height="2.4"
              fill={goldDark}
              stroke={obsidian}
              strokeWidth="0.5"
            />
            <circle cx="50" cy="21" r="1.2" fill={crimson} />
          </g>
        )}
        {rank === 'J' && (
          <g>
            <path
              d="M39 27.5 C41 19, 59 19, 61 27.5 Z"
              fill={secondaryCloak}
              stroke={gold}
              strokeWidth="1.1"
            />
            <path d="M41 26 H59" stroke={gold} strokeWidth="1.6" />
            <path d="M39 24 L35 18 L42 21 Z" fill={gold} stroke={obsidian} strokeWidth="0.5" />
          </g>
        )}

        {rank === 'K' && (
          <g>
            <rect
              x="70.2"
              y="20"
              width="2.4"
              height="49"
              fill="#cbd5e1"
              stroke={obsidian}
              strokeWidth="0.65"
            />
            <polygon
              points="71.4,15.5 74,20.5 68.8,20.5"
              fill="#e2e8f0"
              stroke={obsidian}
              strokeWidth="0.65"
            />
            <line x1="65.5" y1="53" x2="77" y2="53" stroke={gold} strokeWidth="2.1" />
          </g>
        )}
        {rank === 'Q' && (
          <g>
            <line x1="28.5" y1="38" x2="28.5" y2="68" stroke="#15803d" strokeWidth="1.4" />
            <path
              d="M28.5 55 Q24 52 25 49 M28.5 52 Q33 49 32 46"
              stroke="#15803d"
              strokeWidth="1.1"
              fill="none"
            />
            <g transform="translate(28.5, 36.5) scale(0.45)">
              <circle cx="0" cy="0" r="10" fill={gold} stroke={obsidian} strokeWidth="1.2" />
              <circle cx="0" cy="0" r="5" fill={crimson} />
            </g>
          </g>
        )}
        {rank === 'J' && (
          <g>
            <line x1="70.5" y1="22" x2="70.5" y2="69" stroke={goldDark} strokeWidth="1.7" />
            <polygon
              points="70.5,16.5 74.5,24 66.5,24"
              fill="#94a3b8"
              stroke={obsidian}
              strokeWidth="0.65"
            />
          </g>
        )}

        <g transform="translate(23, 15.5) scale(0.42)" fill={isRed ? crimson : obsidian}>
          <path d={d} />
        </g>
      </g>
    );

    return (
      <svg viewBox="0 0 100 140" className="w-full h-full block">
        <rect
          x="19.5"
          y="11.5"
          width="61"
          height="117"
          rx="1.5"
          fill="#fbf9f3"
          stroke={obsidian}
          strokeWidth="1.1"
        />
        <rect
          x="21.2"
          y="13.2"
          width="57.6"
          height="113.6"
          fill="none"
          stroke={goldDark}
          strokeWidth="0.65"
          opacity="0.7"
        />
        <clipPath id={clipId}>
          <rect x="21" y="13" width="58" height="114" />
        </clipPath>
        <g clipPath={`url(#${clipId})`}>
          {renderHalfFigure(false)}
          {renderHalfFigure(true)}
          <line x1="21" y1="70" x2="79" y2="70" stroke={obsidian} strokeWidth="0.8" opacity="0.55" />
          <line x1="21" y1="70" x2="79" y2="70" stroke={gold} strokeWidth="0.7" strokeDasharray="3 2" />
        </g>
      </svg>
    );
  }
);

const JokerFallbackSvg: React.FC<{ isRed: boolean }> = ({ isRed }) => {
  const accent = isRed ? '#c8102e' : '#111827';
  const secondary = '#d97706';
  return (
    <svg viewBox="0 0 100 140" className="w-full h-full block">
      <rect x="14" y="10" width="72" height="120" rx="4" fill="#fbf9f3" stroke={accent} strokeWidth="1.5" />
      <rect x="18" y="14" width="64" height="112" rx="2" fill="none" stroke={secondary} strokeWidth="0.8" />
      {/* Royal Jester Hat */}
      <path
        d="M50 38 C40 24, 26 28, 28 45 C36 42, 42 46, 50 50 C58 46, 64 42, 72 45 C74 28, 60 24, 50 38 Z"
        fill={accent}
        stroke="#0b0d12"
        strokeWidth="1"
      />
      <path d="M50 38 L50 24 C45 30, 44 37, 50 48 C56 37, 55 30, 50 38 Z" fill={secondary} />
      <circle cx="28" cy="46" r="3" fill={secondary} />
      <circle cx="72" cy="46" r="3" fill={secondary} />
      <circle cx="50" cy="23" r="3.2" fill={secondary} />
      {/* Star Emblem */}
      <polygon
        points="50,58 54,68 65,68 56,74 59,85 50,78 41,85 44,74 35,68 46,68"
        fill={accent}
        stroke={secondary}
        strokeWidth="1"
      />
      <text
        x="50"
        y="107"
        textAnchor="middle"
        fontSize="11"
        fontWeight="800"
        fill={accent}
        style={{ fontFamily: 'Georgia, serif' }}
      >
        {isRed ? 'RED JOKER' : 'BLACK JOKER'}
      </text>
    </svg>
  );
};

interface PlayingCardProps {
  card?: Card;
  faceDown?: boolean;
  cardBackId?: string;
  playable?: boolean;
  dimmed?: boolean;
  selected?: boolean;
  warningBadge?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'hand';
  onClick?: () => void;
  onCardSelect?: (card: Card) => void;
  className?: string;
  style?: React.CSSProperties;
  testId?: string;
}

const SIZE_CLASSES: Record<NonNullable<PlayingCardProps['size']>, string> = {
  xs: 'w-7 h-10 rounded-[4px]',
  sm: 'w-12 h-[70px] sm:w-14 sm:h-20 rounded-md',
  md: 'w-[68px] h-[98px] sm:w-[82px] sm:h-[118px] rounded-lg',
  lg: 'w-[76px] h-[110px] sm:w-[92px] sm:h-[132px] rounded-lg',
  hand: 'w-[46px] h-[78px] sm:w-[68px] sm:h-[104px] md:w-[76px] md:h-[116px] rounded-lg',
};

export const PlayingCard: React.FC<PlayingCardProps> = React.memo(
  ({
    card,
    faceDown = false,
    cardBackId = 'royal-obsidian-crown',
    playable = false,
    dimmed = false,
    selected = false,
    warningBadge = null,
    size = 'md',
    onClick,
    onCardSelect,
    className = '',
    style,
    testId,
  }) => {
    const [jokerImgError, setJokerImgError] = useState(false);
    const sizeClass = SIZE_CLASSES[size];

    if (faceDown || !card) {
      return (
        <div
          className={`${sizeClass} shadow-[0_3px_10px_rgba(0,0,0,0.52)] border border-black/35 overflow-hidden shrink-0 ${className}`}
          style={style}
          data-testid={testId}
        >
          <CardBackArtwork presetId={cardBackId} />
        </div>
      );
    }

    const isInteractive = Boolean(onClick || onCardSelect);
    const interactiveClasses = isInteractive
      ? playable
        ? 'cursor-pointer hover:-translate-y-3 active:-translate-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 transition-transform duration-150'
        : 'cursor-not-allowed transition-transform duration-150'
      : '';

    const dimClasses = dimmed ? 'brightness-[0.66] saturate-75' : '';
    const selectedClasses = selected
      ? '-translate-y-4 ring-2 ring-amber-400 shadow-[0_0_18px_rgba(251,191,36,0.55)]'
      : '';

    // Photorealistic Red / Black Joker Card Rendering
    if (card.suit === 'joker') {
      const redJoker = isRedJoker(card);
      const jokerLabel = redJoker ? 'جوکر قرمز (قدرت ۱)' : 'جوکر سیاه (قدرت ۲)';
      const jokerAccent = redJoker ? 'text-[#c8102e]' : 'text-[#0b0d12]';
      const jokerBorder = redJoker
        ? 'border-rose-400/90 shadow-[0_6px_18px_rgba(225,29,72,0.38)]'
        : 'border-neutral-700 shadow-[0_6px_18px_rgba(0,0,0,0.62)]';
      const imgSrc = redJoker ? redJokerArtwork : blackJokerArtwork;

      const jokerInner = (
        <div
          className="relative w-full h-full overflow-hidden"
          style={{
            background: redJoker
              ? 'linear-gradient(155deg, #fffdf9 0%, #fef2f2 68%, #fce7e9 100%)'
              : 'linear-gradient(155deg, #fcfbf9 0%, #f1f5f9 68%, #e2e8f0 100%)',
          }}
        >
          {!jokerImgError ? (
            <img
              src={imgSrc}
              alt={jokerLabel}
              onError={() => setJokerImgError(true)}
              draggable={false}
              className="w-full h-full object-cover scale-[1.13] select-none pointer-events-none"
            />
          ) : (
            <JokerFallbackSvg isRed={redJoker} />
          )}

          {/* Subtle glass bezel + crisp top-left / bottom-right corner badge */}
          <div className="pointer-events-none absolute inset-[1px] rounded-[inherit] border border-white/60" />
          <div
            className={`pointer-events-none absolute top-[2px] left-[2px] z-10 flex flex-col items-center leading-none rounded bg-white/85 px-[3px] py-[2px] shadow-sm ${jokerAccent}`}
            dir="ltr"
          >
            <span
              className="font-black text-[8px] sm:text-[10px] tracking-tighter leading-none"
              style={{ fontFamily: 'Georgia, serif' }}
            >
              JK
            </span>
            <span className="text-[7px] sm:text-[8px] leading-none mt-[1px]">★</span>
          </div>
          <div
            className={`pointer-events-none absolute bottom-[2px] right-[2px] z-10 flex flex-col items-center leading-none rotate-180 rounded bg-white/85 px-[3px] py-[2px] shadow-sm ${jokerAccent}`}
            dir="ltr"
          >
            <span
              className="font-black text-[8px] sm:text-[10px] tracking-tighter leading-none"
              style={{ fontFamily: 'Georgia, serif' }}
            >
              JK
            </span>
            <span className="text-[7px] sm:text-[8px] leading-none mt-[1px]">★</span>
          </div>

          {warningBadge && (
            <div className="pointer-events-none absolute inset-x-0 bottom-1.5 z-20 flex justify-center px-1">
              <span className="rounded bg-rose-700/95 px-1.5 py-0.5 text-[8px] sm:text-[9px] font-bold text-white shadow ring-1 ring-rose-300/70">
                {warningBadge}
              </span>
            </div>
          )}
        </div>
      );

      if (isInteractive) {
        return (
          <button
            type="button"
            onClick={() => {
              if (onCardSelect) onCardSelect(card);
              else if (onClick) onClick();
            }}
            aria-label={jokerLabel}
            data-testid={testId || `card-${card.id}`}
            data-playable={playable ? 'true' : 'false'}
            style={style}
            className={`relative bg-white border shrink-0 overflow-hidden ${jokerBorder} ${sizeClass} ${interactiveClasses} ${dimClasses} ${selectedClasses} ${className}`}
          >
            {jokerInner}
          </button>
        );
      }

      return (
        <div
          aria-label={jokerLabel}
          data-testid={testId || `card-${card.id}`}
          style={style}
          className={`relative bg-white border shrink-0 overflow-hidden ${jokerBorder} ${sizeClass} ${dimClasses} ${selectedClasses} ${className}`}
        >
          {jokerInner}
        </div>
      );
    }

    const suit = card.suit as Suit;
    const isRed = suit === 'hearts' || suit === 'diamonds';
    const colorClass = isRed ? 'text-[#c8102e]' : 'text-[#0b0d12]';
    const isCourt = card.rank === 'J' || card.rank === 'Q' || card.rank === 'K';
    const isAce = card.rank === 'A';
    const label = `${RANK_NAMES_FA[card.rank]} ${SUIT_NAMES_FA[suit]}`;
    const d = suitPathD(suit);
    const pips = PIP_LAYOUTS[card.rank];

    const innerContent = (
      <div
        className="relative w-full h-full"
        style={{
          background: 'linear-gradient(155deg, #ffffff 0%, #fcfbf8 68%, #f3f0e9 100%)',
        }}
      >
        <div className="pointer-events-none absolute inset-[1px] rounded-[inherit] border border-white/90" />

        {/* Top-left classic serif rank & suit index */}
        <div
          className={`absolute top-[3px] left-[3px] sm:top-1 sm:left-1 z-10 flex flex-col items-center leading-none ${colorClass}`}
          dir="ltr"
        >
          <span
            className="font-bold text-[11px] sm:text-[14px] tracking-tighter leading-none"
            style={{ fontFamily: 'Georgia, Cambria, "Times New Roman", serif' }}
          >
            {card.rank}
          </span>
          <SuitGlyph suit={suit} className="w-2.5 h-2.5 sm:w-3 sm:h-3 mt-[1px]" />
        </div>

        {/* Bottom-right mirrored rank & suit index */}
        <div
          className={`absolute bottom-[3px] right-[3px] sm:bottom-1 sm:right-1 z-10 flex flex-col items-center leading-none rotate-180 ${colorClass}`}
          dir="ltr"
        >
          <span
            className="font-bold text-[11px] sm:text-[14px] tracking-tighter leading-none"
            style={{ fontFamily: 'Georgia, Cambria, "Times New Roman", serif' }}
          >
            {card.rank}
          </span>
          <SuitGlyph suit={suit} className="w-2.5 h-2.5 sm:w-3 sm:h-3 mt-[1px]" />
        </div>

        {/* Center Artwork */}
        <div className={`w-full h-full ${colorClass}`}>
          {isCourt ? (
            <CourtArtwork
              rank={card.rank as 'J' | 'Q' | 'K'}
              suit={suit}
              isRed={isRed}
            />
          ) : isAce ? (
            <svg viewBox="0 0 100 140" className="w-full h-full block">
              {suit === 'spades' ? (
                <g transform="translate(50, 70)">
                  <g transform="translate(-25, -26) scale(2.12)" fill="#0b0d12">
                    <path d={d} />
                  </g>
                  <g
                    transform="translate(-20.4, -21.2) scale(1.73)"
                    fill="none"
                    stroke="#ffffff"
                    strokeWidth="0.55"
                    opacity="0.92"
                  >
                    <path d={d} />
                  </g>
                </g>
              ) : (
                <g transform="translate(50, 70)">
                  <g transform="translate(-21, -21) scale(1.75)" fill="currentColor">
                    <path d={d} />
                  </g>
                </g>
              )}
            </svg>
          ) : pips ? (
            <svg viewBox="0 0 100 140" className="w-full h-full block">
              {pips.map(([cx, cy, flipped], idx) => (
                <g
                  key={idx}
                  transform={`translate(${cx}, ${cy}) ${flipped ? 'rotate(180)' : ''} translate(-10.5, -10.5) scale(0.88)`}
                  fill="currentColor"
                >
                  <path d={d} />
                </g>
              ))}
            </svg>
          ) : null}
        </div>
      </div>
    );

    if (isInteractive) {
      return (
        <button
          type="button"
          onClick={() => {
            if (onCardSelect) onCardSelect(card);
            else if (onClick) onClick();
          }}
          aria-label={label}
          data-testid={testId || `card-${card.id}`}
          data-playable={playable ? 'true' : 'false'}
          style={style}
          className={`relative bg-white border border-neutral-300/95 shadow-[0_4px_12px_rgba(0,0,0,0.46)] shrink-0 overflow-hidden ${sizeClass} ${interactiveClasses} ${dimClasses} ${selectedClasses} ${className}`}
        >
          {innerContent}
        </button>
      );
    }

    return (
      <div
        aria-label={label}
        data-testid={testId || `card-${card.id}`}
        style={style}
        className={`relative bg-white border border-neutral-300/95 shadow-[0_4px_12px_rgba(0,0,0,0.46)] shrink-0 overflow-hidden ${sizeClass} ${dimClasses} ${selectedClasses} ${className}`}
      >
        {innerContent}
      </div>
    );
  }
);
