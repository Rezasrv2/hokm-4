import React from 'react';

export interface CardBackPreset {
  id: string;
  name: string;
  isNew?: boolean;
  primary: string;
  secondary: string;
  accent: string;
  frame: string;
  imageSrc?: string;
  imageZoom?: boolean;
  motif:
    | 'photo-art'
    | 'royal-crown'
    | 'kaleidoscope'
    | 'spade-medallion'
    | 'lattice'
    | 'cobalt-bicycle'
    | 'crimson-scroll'
    | 'teal-tiles'
    | 'ivory-duet'
    | 'sky-weave'
    | 'saffron-brocade'
    | 'sunburst'
    | 'checker'
    | 'hearts-scatter'
    | 'emerald-botanical'
    | 'aztec-kilim'
    | 'obsidian-mandala';
}

export const CARD_BACK_PRESETS: CardBackPreset[] = [
  {
    id: 'royal-obsidian-crown',
    name: 'تاج سلطنتی مشکی و طلایی',
    primary: '#090a0d',
    secondary: '#d4af37',
    accent: '#6b7280',
    frame: '#fbfaf7',
    motif: 'royal-crown',
  },
  {
    id: 'turquoise-nishabur',
    name: 'کاشی فیروزه نیشابور',
    isNew: true,
    primary: '#083344',
    secondary: '#22d3ee',
    accent: '#fbbf24',
    frame: '#ecfeff',
    motif: 'teal-tiles',
  },
  {
    id: 'skull-obsidian',
    name: 'اسکلت سلطنتی',
    primary: '#090a0d',
    secondary: '#e6b647',
    accent: '#9ca3af',
    frame: '#fbfaf7',
    imageSrc: '/src/assets/images/cardback_skull_1796136153024.jpg',
    motif: 'photo-art',
  },
  {
    id: 'bleeding-heart',
    name: 'قلب خونین',
    primary: '#2d060b',
    secondary: '#e11d48',
    accent: '#fbbf24',
    frame: '#fff8f6',
    imageSrc: '/src/assets/images/cardback_bleeding_heart_1796136151267.jpg',
    motif: 'photo-art',
  },
  {
    id: 'knight-rider',
    name: 'اسب‌سوار سلحشور',
    primary: '#0c1932',
    secondary: '#d99b52',
    accent: '#93c5fd',
    frame: '#f8fafc',
    imageSrc: '/src/assets/images/cardback_knight_rider_1796136156146.jpg',
    motif: 'photo-art',
  },
  {
    id: 'royal-commander',
    name: 'فرمانده شاهنشاهی',
    primary: '#0a0b0f',
    secondary: '#f59e0b',
    accent: '#fde68a',
    frame: '#fbfaf7',
    imageSrc: '/src/assets/images/cardback_commander_1796136154411.jpg',
    motif: 'photo-art',
  },
  {
    id: 'sun-royal',
    name: 'خورشید درخشان',
    primary: '#140c04',
    secondary: '#fbbf24',
    accent: '#fef08a',
    frame: '#fffbeb',
    imageSrc: '/src/assets/images/cardback_sun_royal_1796248365707.jpg',
    imageZoom: true,
    motif: 'photo-art',
  },
  {
    id: 'star-royal',
    name: 'ستاره سلطنتی',
    primary: '#081229',
    secondary: '#fde047',
    accent: '#93c5fd',
    frame: '#f8fafc',
    imageSrc: '/src/assets/images/cardback_star_royal_1796248365808.jpg',
    imageZoom: true,
    motif: 'photo-art',
  },
  {
    id: 'broken-heart',
    name: 'قلب شکسته',
    primary: '#16070d',
    secondary: '#f43f5e',
    accent: '#fbbf24',
    frame: '#fff1f2',
    imageSrc: '/src/assets/images/cardback_broken_heart_1796248366494.jpg',
    imageZoom: true,
    motif: 'photo-art',
  },
  {
    id: 'bloody-sword',
    name: 'شمشیر خونین',
    primary: '#110709',
    secondary: '#dc2626',
    accent: '#d1d5db',
    frame: '#f9fafb',
    imageSrc: '/src/assets/images/cardback_bloody_sword_1796248368371.jpg',
    imageZoom: true,
    motif: 'photo-art',
  },
  {
    id: 'dragon-royal',
    name: 'اژدهای آتشین',
    primary: '#120806',
    secondary: '#f97316',
    accent: '#facc15',
    frame: '#fffbeb',
    imageSrc: '/src/assets/images/cardback_dragon_royal_1796248368793.jpg',
    imageZoom: true,
    motif: 'photo-art',
  },
  {
    id: 'midnight-kaleidoscope',
    name: 'ترنج نقره‌ای',
    primary: '#3f3548',
    secondary: '#e5dfe8',
    accent: '#9c788e',
    frame: '#fcfbf9',
    motif: 'kaleidoscope',
  },
  {
    id: 'persian-violet',
    name: 'پیک بنفش سلطنتی',
    primary: '#4c1d6b',
    secondary: '#1c0f29',
    accent: '#d8b4fe',
    frame: '#faf5ff',
    motif: 'spade-medallion',
  },
  {
    id: 'crimson-diamond',
    name: 'لوزی کلاسیک قرمز',
    primary: '#b91c1c',
    secondary: '#ffffff',
    accent: '#7f1d1d',
    frame: '#ffffff',
    motif: 'lattice',
  },
  {
    id: 'royal-cobalt',
    name: 'بایسیکل لاجوردی',
    primary: '#1e3a8a',
    secondary: '#f8fafc',
    accent: '#60a5fa',
    frame: '#ffffff',
    motif: 'cobalt-bicycle',
  },
  {
    id: 'ruby-arabesque',
    name: 'بایسیکل یاقوتی',
    primary: '#991b1b',
    secondary: '#fff5f5',
    accent: '#fca5a5',
    frame: '#ffffff',
    motif: 'crimson-scroll',
  },
  {
    id: 'teal-tiles',
    name: 'کاشی فیروزه‌ای',
    primary: '#0f766e',
    secondary: '#fef3c7',
    accent: '#d97706',
    frame: '#ffffff',
    motif: 'teal-tiles',
  },
  {
    id: 'ivory-duet',
    name: 'عاجی کلاسیک',
    primary: '#334155',
    secondary: '#f8fafc',
    accent: '#94a3b8',
    frame: '#ffffff',
    motif: 'ivory-duet',
  },
  {
    id: 'sky-lattice',
    name: 'بافت آبی آسمانی',
    primary: '#1d4ed8',
    secondary: '#eff6ff',
    accent: '#93c5fd',
    frame: '#ffffff',
    motif: 'sky-weave',
  },
  {
    id: 'saffron-brocade',
    name: 'زربفت طلایی',
    primary: '#78350f',
    secondary: '#fef3c7',
    accent: '#d97706',
    frame: '#fffbeb',
    motif: 'saffron-brocade',
  },
  {
    id: 'terracotta-sun',
    name: 'خورشید زعفرانی',
    primary: '#ea580c',
    secondary: '#facc15',
    accent: '#9a3412',
    frame: '#fffbeb',
    motif: 'sunburst',
  },
  {
    id: 'checker-noir',
    name: 'شطرنجی کلاسیک',
    primary: '#111827',
    secondary: '#f9fafb',
    accent: '#4b5563',
    frame: '#ffffff',
    motif: 'checker',
  },
  {
    id: 'ruby-hearts',
    name: 'دل‌های اناری',
    primary: '#be123c',
    secondary: '#ffe4e6',
    accent: '#fbbf24',
    frame: '#ffffff',
    motif: 'hearts-scatter',
  },
  {
    id: 'emerald-paisley',
    name: 'بته جقه زیتونی',
    primary: '#3f6212',
    secondary: '#ecfccb',
    accent: '#65a30d',
    frame: '#ffffff',
    motif: 'emerald-botanical',
  },
  {
    id: 'aztec-amber',
    name: 'گلیم رنگین',
    primary: '#c2410c',
    secondary: '#fef3c7',
    accent: '#0f766e',
    frame: '#ffffff',
    motif: 'aztec-kilim',
  },
  {
    id: 'obsidian-mandala',
    name: 'ماندالای شب',
    primary: '#18181b',
    secondary: '#e4e4e7',
    accent: '#a1a1aa',
    frame: '#f4f4f5',
    motif: 'obsidian-mandala',
  },
];

export function getCardBackPreset(id: string): CardBackPreset {
  return CARD_BACK_PRESETS.find((p) => p.id === id) || CARD_BACK_PRESETS[0];
}

interface CardBackArtworkProps {
  presetId: string;
  className?: string;
}

export const CardBackArtwork: React.FC<CardBackArtworkProps> = React.memo(
  ({ presetId, className = '' }) => {
    const preset = getCardBackPreset(presetId);
    const [imgFailed, setImgFailed] = React.useState(false);
    React.useEffect(() => {
      setImgFailed(false);
    }, [preset.imageSrc]);

    const uid = React.useId().replace(/:/g, '');
    const patId = `cb_${preset.id}_${uid}`;
    const guillocheId = `guil_${preset.id}_${uid}`;
    const goldGradId = `gold_${preset.id}_${uid}`;

    if (preset.imageSrc && !imgFailed) {
      return (
        <div
          className={`w-full h-full overflow-hidden rounded-[inherit] p-[3px] ${className}`}
          style={{
            background: `linear-gradient(145deg, ${preset.frame} 0%, #ede9df 100%)`,
          }}
        >
          <div className="w-full h-full overflow-hidden rounded-[4px]">
            <img
              src={preset.imageSrc}
              alt={preset.name}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className={`w-full h-full object-cover block select-none pointer-events-none ${
                preset.imageZoom ? 'scale-[1.15]' : ''
              }`}
            />
          </div>
        </div>
      );
    }

    return (
      <div
        className={`w-full h-full overflow-hidden rounded-[inherit] p-[3px] ${className}`}
        style={{
          background: `linear-gradient(145deg, ${preset.frame} 0%, #ede9df 100%)`,
        }}
      >
        <svg
          viewBox="0 0 100 140"
          className="w-full h-full rounded-[4px] block"
          preserveAspectRatio="none"
        >
          <defs>
            <linearGradient id={goldGradId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fde68a" />
              <stop offset="45%" stopColor="#e6b647" />
              <stop offset="100%" stopColor="#9c6b19" />
            </linearGradient>

            <pattern id={guillocheId} width="8" height="8" patternUnits="userSpaceOnUse">
              <path
                d="M0 4 Q4 0 8 4 Q4 8 0 4 Z"
                fill="none"
                stroke={preset.secondary}
                strokeWidth="0.45"
                opacity="0.22"
              />
            </pattern>

            {preset.motif === 'lattice' && (
              <pattern id={patId} width="10" height="10" patternUnits="userSpaceOnUse">
                <rect width="10" height="10" fill={preset.secondary} />
                <path
                  d="M5 0 L10 5 L5 10 L0 5 Z"
                  fill="none"
                  stroke={preset.primary}
                  strokeWidth="1.35"
                />
                <circle cx="5" cy="5" r="1.3" fill={preset.primary} />
              </pattern>
            )}
            {preset.motif === 'sky-weave' && (
              <pattern id={patId} width="10" height="10" patternUnits="userSpaceOnUse">
                <rect width="10" height="10" fill={preset.secondary} />
                <path
                  d="M0 5 L5 0 L10 5 L5 10 Z"
                  fill="none"
                  stroke={preset.primary}
                  strokeWidth="1"
                />
                <path d="M0 0 L10 10 M10 0 L0 10" stroke={preset.accent} strokeWidth="0.65" />
              </pattern>
            )}
            {preset.motif === 'checker' && (
              <pattern id={patId} width="16" height="16" patternUnits="userSpaceOnUse">
                <rect width="16" height="16" fill={preset.secondary} />
                <rect width="8" height="8" fill={preset.primary} />
                <rect x="8" y="8" width="8" height="8" fill={preset.primary} />
              </pattern>
            )}
            {preset.motif === 'teal-tiles' && (
              <pattern id={patId} width="18" height="18" patternUnits="userSpaceOnUse">
                <rect width="18" height="18" fill={preset.primary} />
                <polygon
                  points="9,1 12,6 17,9 12,12 9,17 6,12 1,9 6,6"
                  fill={preset.secondary}
                  opacity="0.92"
                />
                <circle cx="9" cy="9" r="2" fill={preset.accent} />
              </pattern>
            )}
            {preset.motif === 'hearts-scatter' && (
              <pattern id={patId} width="18" height="18" patternUnits="userSpaceOnUse">
                <rect width="18" height="18" fill={preset.primary} />
                <path
                  d="M9 13 C9 13 4.5 9.5 4.5 6.8 A2.2 2.2 0 0 1 9 6 A2.2 2.2 0 0 1 13.5 6.8 C13.5 9.5 9 13 9 13 Z"
                  fill={preset.secondary}
                  opacity="0.9"
                />
              </pattern>
            )}
            {preset.motif === 'aztec-kilim' && (
              <pattern id={patId} width="20" height="20" patternUnits="userSpaceOnUse">
                <rect width="20" height="20" fill={preset.secondary} />
                <path d="M0 10 L10 0 L20 10 L10 20 Z" fill={preset.primary} />
                <path d="M4.5 10 L10 4.5 L15.5 10 L10 15.5 Z" fill={preset.accent} />
                <circle cx="10" cy="10" r="2" fill={preset.secondary} />
              </pattern>
            )}
          </defs>

          {/* Base */}
          <rect
            x="0.5"
            y="0.5"
            width="99"
            height="139"
            rx="4"
            fill={preset.primary}
            stroke={preset.motif === 'royal-crown' ? '#1f2937' : preset.accent}
            strokeWidth="0.8"
          />

          {/* Flagship Black & Gold Royal Crown Back (Exact match to reference image 1) */}
          {preset.motif === 'royal-crown' && (
            <g>
              <rect x="2" y="2" width="96" height="136" rx="3" fill="#090a0d" />
              {/* Outer & Inner Gold Rectangular Frames */}
              <rect
                x="4.5"
                y="4.5"
                width="91"
                height="131"
                rx="2.5"
                fill="none"
                stroke={`url(#${goldGradId})`}
                strokeWidth="1.45"
              />
              <rect
                x="7.2"
                y="7.2"
                width="85.6"
                height="125.6"
                rx="1.8"
                fill="none"
                stroke="#b78628"
                strokeWidth="0.65"
                opacity="0.88"
              />

              {/* Silver-charcoal Baroque Acanthus Scrollwork across field */}
              <g fill="none" stroke="#525763" strokeLinecap="round" opacity="0.55">
                {[0, 1].map((flipY) =>
                  [0, 1].map((flipX) => (
                    <g
                      key={`${flipX}_${flipY}`}
                      transform={`translate(${flipX ? 100 : 0}, ${flipY ? 140 : 0}) scale(${
                        flipX ? -1 : 1
                      }, ${flipY ? -1 : 1})`}
                    >
                      <path
                        d="M12 48 C18 32, 34 30, 42 40 C48 47, 38 56, 31 50 C25 45, 30 37, 36 39"
                        strokeWidth="1.7"
                      />
                      <path
                        d="M14 66 C16 54, 24 52, 29 58 C33 63, 27 70, 21 66"
                        strokeWidth="1.4"
                      />
                      <path
                        d="M32 14 C38 22, 46 24, 50 18 C46 12, 39 11, 35 16"
                        strokeWidth="1.35"
                      />
                      <path
                        d="M16 32 C22 25, 29 25, 33 30"
                        strokeWidth="1.2"
                      />
                    </g>
                  ))
                )}
              </g>

              {/* Four Gold Filigree Corner Flourishes */}
              {[
                { tx: 8, ty: 8, sx: 1, sy: 1 },
                { tx: 92, ty: 8, sx: -1, sy: 1 },
                { tx: 8, ty: 132, sx: 1, sy: -1 },
                { tx: 92, ty: 132, sx: -1, sy: -1 },
              ].map((corner, idx) => (
                <g
                  key={idx}
                  transform={`translate(${corner.tx}, ${corner.ty}) scale(${corner.sx}, ${corner.sy})`}
                >
                  <path
                    d="M0 0 C7 1, 14 2, 19 8 C13 8, 9 11, 8 19 C2 14, 1 7, 0 0 Z"
                    fill={`url(#${goldGradId})`}
                    opacity="0.92"
                  />
                  <path
                    d="M3 16 C6 11, 11 6, 16 3 M6 22 C8 14, 14 8, 22 6"
                    fill="none"
                    stroke={`url(#${goldGradId})`}
                    strokeWidth="1.15"
                    strokeLinecap="round"
                  />
                  <circle cx="13" cy="13" r="1.6" fill="#fde68a" />
                </g>
              ))}

              {/* Central Gold Medallion & Crown */}
              <g transform="translate(50, 70)">
                {/* Top & Bottom Fleur-de-lis tips */}
                <path
                  d="M0 -34 L3 -27 L0 -24 L-3 -27 Z M0 34 L3 27 L0 24 L-3 27 Z"
                  fill={`url(#${goldGradId})`}
                />
                {/* Side Wings */}
                <path
                  d="M-32 0 C-26 -5, -24 -9, -22 -14 C-20 -7, -20 7, -22 14 C-24 9, -26 5, -32 0 Z"
                  fill={`url(#${goldGradId})`}
                  opacity="0.9"
                />
                <path
                  d="M32 0 C26 -5, 24 -9, 22 -14 C20 -7, 20 7, 22 14 C24 9, 26 5, 32 0 Z"
                  fill={`url(#${goldGradId})`}
                  opacity="0.9"
                />

                {/* Double Gold Ring */}
                <circle
                  cx="0"
                  cy="0"
                  r="24.5"
                  fill="#0b0c10"
                  stroke={`url(#${goldGradId})`}
                  strokeWidth="2.1"
                />
                <circle
                  cx="0"
                  cy="0"
                  r="20.8"
                  fill="none"
                  stroke="#e7bd53"
                  strokeWidth="0.9"
                  strokeDasharray="2.5 1.5"
                />

                {/* Detailed Royal Crown Silhouette */}
                <g transform="translate(0, 1.5)">
                  {/* Cross & Orb Finial */}
                  <line x1="0" y1="-16.5" x2="0" y2="-11.5" stroke="#fde68a" strokeWidth="1.35" />
                  <line x1="-2.2" y1="-14.4" x2="2.2" y2="-14.4" stroke="#fde68a" strokeWidth="1.2" />
                  <circle cx="0" cy="-10.5" r="1.5" fill="#fde68a" />

                  {/* Crown Body */}
                  <path
                    d="M-13 6 L-15 -5 C-11 -1, -8 -1, -6.5 -7.5 C-4 -2, -2 -2, 0 -9 C2 -2, 4 -2, 6.5 -7.5 C8 -1, 11 -1, 15 -5 L13 6 Z"
                    fill={`url(#${goldGradId})`}
                    stroke="#7c4e0e"
                    strokeWidth="0.55"
                  />
                  {/* Crown Arch Ribs */}
                  <path
                    d="M-11 4 C-9 -2, -5 -6, 0 -8.5 C5 -6, 9 -2, 11 4"
                    fill="none"
                    stroke="#452804"
                    strokeWidth="0.7"
                    opacity="0.65"
                  />
                  <circle cx="-15" cy="-5.8" r="1.3" fill="#fde68a" />
                  <circle cx="-6.5" cy="-8.2" r="1.3" fill="#fde68a" />
                  <circle cx="6.5" cy="-8.2" r="1.3" fill="#fde68a" />
                  <circle cx="15" cy="-5.8" r="1.3" fill="#fde68a" />

                  {/* Crown Jeweled Base Band */}
                  <rect
                    x="-13.5"
                    y="6.2"
                    width="27"
                    height="3.8"
                    rx="1.2"
                    fill={`url(#${goldGradId})`}
                    stroke="#7c4e0e"
                    strokeWidth="0.5"
                  />
                  <circle cx="-8" cy="8.1" r="0.9" fill="#090a0d" />
                  <circle cx="-4" cy="8.1" r="0.9" fill="#090a0d" />
                  <circle cx="0" cy="8.1" r="1.1" fill="#090a0d" />
                  <circle cx="4" cy="8.1" r="0.9" fill="#090a0d" />
                  <circle cx="8" cy="8.1" r="0.9" fill="#090a0d" />
                </g>
              </g>
            </g>
          )}

          {preset.motif !== 'royal-crown' && (
            <rect x="3" y="3" width="94" height="134" rx="3" fill={`url(#${guillocheId})`} />
          )}

          {/* Pattern-filled motifs */}
          {(preset.motif === 'lattice' ||
            preset.motif === 'sky-weave' ||
            preset.motif === 'checker' ||
            preset.motif === 'teal-tiles' ||
            preset.motif === 'hearts-scatter' ||
            preset.motif === 'aztec-kilim') && (
            <g>
              <rect
                x="5"
                y="5"
                width="90"
                height="130"
                rx="3"
                fill={`url(#${patId})`}
                stroke={preset.primary}
                strokeWidth="1.8"
              />
              <rect
                x="8.5"
                y="8.5"
                width="83"
                height="123"
                rx="2"
                fill="none"
                stroke={preset.frame}
                strokeWidth="0.9"
              />
            </g>
          )}

          {/* Kaleidoscope / Silver-plum ornate engraved back */}
          {preset.motif === 'kaleidoscope' && (
            <g>
              <rect x="4" y="4" width="92" height="132" rx="3" fill={preset.secondary} />
              <rect
                x="6.5"
                y="6.5"
                width="87"
                height="127"
                rx="2"
                fill="none"
                stroke={preset.primary}
                strokeWidth="1.8"
              />
              <rect
                x="9.5"
                y="9.5"
                width="81"
                height="121"
                rx="1.5"
                fill="none"
                stroke={preset.accent}
                strokeWidth="0.7"
                strokeDasharray="2 1.5"
              />
              <g transform="translate(50, 70)">
                {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => (
                  <g key={deg} transform={`rotate(${deg})`}>
                    <path
                      d="M0 0 C6 -16, 12 -28, 0 -46 C-12 -28, -6 -16, 0 0 Z"
                      fill={preset.primary}
                      opacity="0.76"
                    />
                    <path
                      d="M0 -8 C3.5 -18, 6 -24, 0 -38 C-6 -24, -3.5 -18, 0 -8 Z"
                      fill={preset.accent}
                    />
                  </g>
                ))}
                <circle
                  cx="0"
                  cy="0"
                  r="17"
                  fill={preset.secondary}
                  stroke={preset.primary}
                  strokeWidth="2"
                />
                <circle cx="0" cy="0" r="12" fill="none" stroke={preset.accent} strokeWidth="1" />
                <circle cx="0" cy="0" r="8" fill={preset.primary} />
                <polygon points="0,-5.5 1.8,0 0,5.5 -1.8,0" fill={preset.secondary} />
                <polygon points="-5.5,0 0,1.8 5.5,0 0,-1.8" fill={preset.secondary} />
              </g>
              {[
                [15, 15],
                [85, 15],
                [15, 125],
                [85, 125],
              ].map(([cx, cy], idx) => (
                <g key={idx} transform={`translate(${cx}, ${cy})`}>
                  <circle cx="0" cy="0" r="6" fill={preset.primary} />
                  <circle cx="0" cy="0" r="3.5" fill="none" stroke={preset.secondary} strokeWidth="0.8" />
                  <circle cx="0" cy="0" r="1.8" fill={preset.secondary} />
                </g>
              ))}
            </g>
          )}

          {/* Spade Medallion */}
          {preset.motif === 'spade-medallion' && (
            <g>
              <rect
                x="6"
                y="6"
                width="88"
                height="128"
                rx="3"
                fill={preset.primary}
                stroke={preset.frame}
                strokeWidth="1.6"
              />
              <rect
                x="10"
                y="10"
                width="80"
                height="120"
                rx="2"
                fill="none"
                stroke={preset.accent}
                strokeWidth="0.8"
                strokeDasharray="3 1.5"
              />
              <g transform="translate(50, 70)">
                <circle
                  cx="0"
                  cy="0"
                  r="30"
                  fill={preset.secondary}
                  opacity="0.45"
                  stroke={preset.accent}
                  strokeWidth="0.9"
                />
                <path
                  d="M0 -24 C14 -8, 22 2, 16 14 C11 21, 3 16, 0 11 C-3 16, -11 21, -16 14 C-22 2, -14 -8, 0 -24 Z"
                  fill={preset.secondary}
                />
                <path d="M-4 10 L4 10 L7 22 L-7 22 Z" fill={preset.secondary} />
              </g>
              <path
                d="M50 18 L57 26 L50 34 L43 26 Z"
                fill={preset.secondary}
                stroke={preset.accent}
                strokeWidth="0.7"
              />
              <path
                d="M50 106 L57 114 L50 122 L43 114 Z"
                fill={preset.secondary}
                stroke={preset.accent}
                strokeWidth="0.7"
              />
            </g>
          )}

          {/* Luxury Bicycle Rider-Style Rosette & Filigree */}
          {(preset.motif === 'cobalt-bicycle' ||
            preset.motif === 'crimson-scroll' ||
            preset.motif === 'saffron-brocade' ||
            preset.motif === 'obsidian-mandala') && (
            <g>
              <rect
                x="6"
                y="6"
                width="88"
                height="128"
                rx="3"
                fill={preset.primary}
                stroke={preset.secondary}
                strokeWidth="1.8"
              />
              <rect
                x="10"
                y="10"
                width="80"
                height="120"
                rx="2"
                fill="none"
                stroke={preset.secondary}
                strokeWidth="0.8"
                strokeDasharray="2.5 1.5"
              />
              <rect
                x="13"
                y="13"
                width="74"
                height="114"
                rx="1.5"
                fill={`url(#${guillocheId})`}
                stroke={preset.accent}
                strokeWidth="0.6"
              />
              <g transform="translate(50, 70)">
                <ellipse
                  cx="0"
                  cy="0"
                  rx="30"
                  ry="44"
                  fill="none"
                  stroke={preset.secondary}
                  strokeWidth="1.5"
                />
                <ellipse
                  cx="0"
                  cy="0"
                  rx="25"
                  ry="37"
                  fill="none"
                  stroke={preset.accent}
                  strokeWidth="1"
                  strokeDasharray="3 1.5"
                />
                <ellipse
                  cx="0"
                  cy="0"
                  rx="19"
                  ry="28"
                  fill="none"
                  stroke={preset.secondary}
                  strokeWidth="1.2"
                />
                {[0, 22.5, 45, 67.5, 90, 112.5, 135, 157.5, 180, 202.5, 225, 247.5, 270, 292.5, 315, 337.5].map(
                  (deg) => (
                    <line
                      key={deg}
                      x1="0"
                      y1="-7"
                      x2="0"
                      y2="-24"
                      stroke={preset.secondary}
                      strokeWidth="1.1"
                      transform={`rotate(${deg})`}
                    />
                  )
                )}
                <circle cx="0" cy="0" r="11" fill={preset.secondary} />
                <circle cx="0" cy="0" r="7" fill={preset.primary} />
                <circle cx="0" cy="0" r="3" fill={preset.secondary} />
              </g>
              {[
                [19, 19],
                [81, 19],
                [19, 121],
                [81, 121],
              ].map(([cx, cy], idx) => (
                <g key={idx} transform={`translate(${cx}, ${cy})`}>
                  <circle cx="0" cy="0" r="5.5" fill={preset.secondary} />
                  <circle cx="0" cy="0" r="3" fill={preset.primary} />
                </g>
              ))}
            </g>
          )}

          {/* Ivory Duet */}
          {preset.motif === 'ivory-duet' && (
            <g>
              <rect
                x="6"
                y="6"
                width="88"
                height="128"
                rx="3"
                fill={preset.secondary}
                stroke={preset.primary}
                strokeWidth="1.6"
              />
              <rect
                x="10"
                y="10"
                width="80"
                height="120"
                rx="2"
                fill="none"
                stroke={preset.accent}
                strokeWidth="0.7"
              />
              <circle cx="50" cy="43" r="24" fill="none" stroke={preset.primary} strokeWidth="1.8" />
              <circle cx="50" cy="43" r="16" fill={preset.primary} opacity="0.18" />
              <circle cx="50" cy="43" r="7" fill={preset.primary} />
              <circle cx="50" cy="97" r="24" fill="none" stroke={preset.primary} strokeWidth="1.8" />
              <circle cx="50" cy="97" r="16" fill={preset.primary} opacity="0.18" />
              <circle cx="50" cy="97" r="7" fill={preset.primary} />
            </g>
          )}

          {/* Sunburst */}
          {preset.motif === 'sunburst' && (
            <g>
              <rect x="5" y="5" width="90" height="130" rx="3" fill={preset.primary} />
              <circle cx="50" cy="70" r="46" fill={preset.secondary} opacity="0.88" />
              <circle cx="50" cy="70" r="32" fill={preset.primary} opacity="0.92" />
              <circle cx="50" cy="70" r="18" fill={preset.secondary} />
              <circle cx="50" cy="70" r="7" fill={preset.accent} />
            </g>
          )}

          {/* Emerald Botanical */}
          {preset.motif === 'emerald-botanical' && (
            <g>
              <rect
                x="5"
                y="5"
                width="90"
                height="130"
                rx="3"
                fill={preset.secondary}
                stroke={preset.primary}
                strokeWidth="1.8"
              />
              <g transform="translate(50,70)">
                {[0, 60, 120, 180, 240, 300].map((deg) => (
                  <path
                    key={deg}
                    d="M0 0 C12 -14, 14 -32, 0 -44 C-14 -32, -12 -14, 0 0 Z"
                    fill={preset.primary}
                    opacity="0.82"
                    transform={`rotate(${deg})`}
                  />
                ))}
                <circle cx="0" cy="0" r="10" fill={preset.accent} />
              </g>
            </g>
          )}
        </svg>
      </div>
    );
  }
);
