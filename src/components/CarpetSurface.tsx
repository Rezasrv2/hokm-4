import React, { useState } from 'react';

export interface CarpetPreset {
  id: string;
  name: string;
  isNew?: boolean;
  imageSrc?: string;
  motif?: 'turquoise-isfahan';
  fallbackBg: string;
  fallbackAccent: string;
}

export const CARPET_PRESETS: CarpetPreset[] = [
  {
    id: 'abrisam-emerald',
    name: 'فرش ابریشم زمردین کاشان',
    imageSrc: '/src/assets/images/carpet_silk_emerald_1796136154386.jpg',
    fallbackBg: '#08251e',
    fallbackAccent: '#0d5e48',
  },
  {
    id: 'isfahan-turquoise',
    name: 'فرش فیروزه‌ای نیشابور',
    isNew: true,
    motif: 'turquoise-isfahan',
    fallbackBg: '#063240',
    fallbackAccent: '#0891b2',
  },
  {
    id: 'tabriz-ruby-silk',
    name: 'فرش ابریشم لاکی تبریز',
    imageSrc: '/src/assets/images/carpet_silk_crimson_1796136155432.jpg',
    fallbackBg: '#5b0e18',
    fallbackAccent: '#b45309',
  },
  {
    id: 'kashan-royal',
    name: 'فرش کاشان لاکی و سرمه‌ای',
    imageSrc: '/src/assets/images/carpet_kashan_royal_1795787534874.jpg',
    fallbackBg: '#0c1324',
    fallbackAccent: '#991b1b',
  },
  {
    id: 'isfahan-ivory',
    name: 'فرش اصفهان کرم و لاجورد',
    imageSrc: '/src/assets/images/carpet_isfahan_ivory_1795787535240.jpg',
    fallbackBg: '#f5ebd6',
    fallbackAccent: '#1e3a8a',
  },
  {
    id: 'tabriz-saffron',
    name: 'فرش تبریز طلایی',
    imageSrc: '/src/assets/images/carpet_tabriz_saffron_1795787536464.jpg',
    fallbackBg: '#d99b52',
    fallbackAccent: '#7c2d12',
  },
  {
    id: 'mashhad-crimson',
    name: 'فرش مشهد لاکی',
    imageSrc: '/src/assets/images/carpet_mashhad_crimson_1795787536976.jpg',
    fallbackBg: '#881337',
    fallbackAccent: '#0f172a',
  },
  {
    id: 'qom-obsidian',
    name: 'فرش ابریشم قم مشکی',
    imageSrc: '/src/assets/images/carpet_qom_black_1795787537164.jpg',
    fallbackBg: '#0e131d',
    fallbackAccent: '#b45309',
  },
  {
    id: 'naein-silver',
    name: 'فرش نائین نقره‌ای',
    imageSrc: '/src/assets/images/carpet_naein_silver_1795787538012.jpg',
    fallbackBg: '#e2e8f0',
    fallbackAccent: '#334155',
  },
];

export function getCarpetPreset(id: string): CarpetPreset {
  return CARPET_PRESETS.find((c) => c.id === id) || CARPET_PRESETS[0];
}

interface CarpetSurfaceProps {
  presetId: string;
  className?: string;
  isThumbnail?: boolean;
}

const TurquoiseIsfahanCarpetSvg: React.FC = () => {
  const uid = React.useId().replace(/:/g, '');
  const fieldPat = `tq_field_${uid}`;
  const borderPat = `tq_border_${uid}`;
  return (
    <svg
      viewBox="0 0 400 640"
      preserveAspectRatio="xMidYMid slice"
      className="w-full h-full block select-none pointer-events-none"
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={`tq_bg_${uid}`} cx="50%" cy="50%" r="72%">
          <stop offset="0%" stopColor="#0f5f73" />
          <stop offset="60%" stopColor="#083a4a" />
          <stop offset="100%" stopColor="#041e29" />
        </radialGradient>
        <pattern id={fieldPat} width="40" height="40" patternUnits="userSpaceOnUse">
          <path
            d="M20 2 L24 14 L38 20 L24 26 L20 38 L16 26 L2 20 L16 14 Z"
            fill="none"
            stroke="#67e8f9"
            strokeWidth="0.7"
            opacity="0.16"
          />
          <circle cx="20" cy="20" r="2.2" fill="#fcd34d" opacity="0.2" />
        </pattern>
        <pattern id={borderPat} width="24" height="24" patternUnits="userSpaceOnUse">
          <rect width="24" height="24" fill="#062834" />
          <path d="M12 2 L22 12 L12 22 L2 12 Z" fill="none" stroke="#f59e0b" strokeWidth="1" opacity="0.55" />
          <circle cx="12" cy="12" r="2.4" fill="#22d3ee" opacity="0.75" />
        </pattern>
      </defs>

      <rect width="400" height="640" fill={`url(#tq_bg_${uid})`} />

      {/* Outer woven hashieh border */}
      <rect x="8" y="8" width="384" height="624" fill="none" stroke="#f59e0b" strokeWidth="3" opacity="0.72" />
      <rect x="14" y="14" width="372" height="612" fill={`url(#${borderPat})`} opacity="0.88" />
      <rect x="34" y="34" width="332" height="572" fill={`url(#tq_bg_${uid})`} stroke="#a5f3fc" strokeWidth="1.5" opacity="0.92" />
      <rect x="38" y="38" width="324" height="564" fill={`url(#${fieldPat})`} />
      <rect x="44" y="44" width="312" height="552" fill="none" stroke="#fbbf24" strokeWidth="1.2" opacity="0.65" />

      {/* Four Corner Lachak */}
      {[
        { x: 44, y: 44, sx: 1, sy: 1 },
        { x: 356, y: 44, sx: -1, sy: 1 },
        { x: 44, y: 596, sx: 1, sy: -1 },
        { x: 356, y: 596, sx: -1, sy: -1 },
      ].map((c, idx) => (
        <g key={idx} transform={`translate(${c.x},${c.y}) scale(${c.sx},${c.sy})`}>
          <path d="M0 0 L95 0 C65 26, 26 65, 0 95 Z" fill="#0d4a5c" stroke="#fbbf24" strokeWidth="1.5" opacity="0.9" />
          <path d="M0 0 L62 0 C40 18, 18 40, 0 62 Z" fill="#155e75" stroke="#67e8f9" strokeWidth="1" />
          <circle cx="20" cy="20" r="6" fill="#fbbf24" opacity="0.82" />
        </g>
      ))}

      {/* Central Royal Turquoise Toranj Medallion */}
      <g transform="translate(200, 320)">
        <ellipse cx="0" cy="-126" rx="18" ry="26" fill="#0d4a5c" stroke="#fbbf24" strokeWidth="1.6" />
        <ellipse cx="0" cy="126" rx="18" ry="26" fill="#0d4a5c" stroke="#fbbf24" strokeWidth="1.6" />
        <ellipse cx="0" cy="0" rx="86" ry="108" fill="#0b4657" stroke="#fbbf24" strokeWidth="2.4" />
        <ellipse cx="0" cy="0" rx="72" ry="92" fill="#083240" stroke="#67e8f9" strokeWidth="1.2" />
        {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => (
          <g key={deg} transform={`rotate(${deg})`}>
            <path
              d="M0 0 C12 -24, 16 -46, 0 -68 C-16 -46, -12 -24, 0 0 Z"
              fill="#0e7490"
              stroke="#a5f3fc"
              strokeWidth="0.9"
              opacity="0.88"
            />
          </g>
        ))}
        <circle cx="0" cy="0" r="30" fill="#155e75" stroke="#fbbf24" strokeWidth="2" />
        <polygon points="0,-20 6,-6 20,0 6,6 0,20 -6,6 -20,0 -6,-6" fill="#a5f3fc" opacity="0.9" />
        <circle cx="0" cy="0" r="7" fill="#fbbf24" />
      </g>
    </svg>
  );
};

export const CarpetSurface: React.FC<CarpetSurfaceProps> = React.memo(({
  presetId,
  className = '',
  isThumbnail = false,
}) => {
  const carpet = getCarpetPreset(presetId);
  const [imgError, setImgError] = useState(false);

  return (
    <div
      className={`relative w-full h-full overflow-hidden ${className}`}
      style={{ backgroundColor: carpet.fallbackBg }}
    >
      {carpet.motif === 'turquoise-isfahan' ? (
        <TurquoiseIsfahanCarpetSvg />
      ) : carpet.imageSrc && !imgError ? (
        <img
          src={carpet.imageSrc}
          alt={carpet.name}
          referrerPolicy="no-referrer"
          decoding="async"
          onError={() => setImgError(true)}
          className={`w-full h-full object-cover object-center select-none pointer-events-none contrast-[1.06] saturate-[1.08] ${
            isThumbnail ? 'scale-[1.05]' : 'scale-[1.08]'
          }`}
        />
      ) : (
        <div
          className="w-full h-full flex items-center justify-center"
          style={{
            background: `radial-gradient(circle at center, ${carpet.fallbackAccent} 0%, ${carpet.fallbackBg} 70%)`,
          }}
        />
      )}

      {/* Subtle warm tabletop edge vignette & natural silk sheen */}
      {!isThumbnail && (
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 45%, rgba(255,248,220,0.03) 0%, rgba(0,0,0,0.08) 52%, rgba(0,0,0,0.42) 100%)',
          }}
        />
      )}
    </div>
  );
});
