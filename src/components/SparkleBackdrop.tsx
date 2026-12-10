import React from 'react';
import type { ThemeColor } from '../game/types';
import { getThemePalette } from '../utils/themeStyles';

interface SparkleSpec {
  left: string;
  top: string;
  size: number;
  delay: string;
  duration: string;
}

const SPARKLES: SparkleSpec[] = [
  { left: '8%', top: '14%', size: 11, delay: '0s', duration: '2.8s' },
  { left: '84%', top: '15%', size: 12, delay: '0.4s', duration: '3.0s' },
  { left: '14%', top: '68%', size: 10, delay: '1.4s', duration: '3.2s' },
  { left: '86%', top: '72%', size: 10, delay: '0.6s', duration: '2.9s' },
  { left: '34%', top: '11%', size: 9, delay: '1.2s', duration: '3.1s' },
  { left: '66%', top: '12%', size: 9, delay: '0.9s', duration: '2.6s' },
  { left: '26%', top: '84%', size: 10, delay: '0.2s', duration: '3.3s' },
  { left: '74%', top: '85%', size: 9, delay: '1.7s', duration: '2.8s' },
  { left: '49%', top: '7%', size: 10, delay: '0.5s', duration: '3.0s' },
  { left: '51%', top: '91%', size: 9, delay: '1.3s', duration: '3.0s' },
];

export const SparkleBackdrop: React.FC<{
  themeColor: ThemeColor;
  dense?: boolean;
}> = React.memo(({ themeColor, dense = false }) => {
  const palette = getThemePalette(themeColor);
  const items = dense ? SPARKLES : SPARKLES.slice(0, 6);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[2] overflow-hidden"
      style={{ contain: 'layout style paint' }}
    >
      <div
        className="absolute inset-x-0 top-0 h-52 opacity-35"
        style={{
          background: `radial-gradient(ellipse 85% 95% at 50% 0%, ${palette.sparkleGlow} 0%, transparent 72%)`,
        }}
      />
      {items.map((sp, i) => (
        <svg
          key={i}
          viewBox="0 0 24 24"
          className="absolute animate-star-twinkle"
          style={{
            left: sp.left,
            top: sp.top,
            width: `${sp.size}px`,
            height: `${sp.size}px`,
            animationDelay: sp.delay,
            animationDuration: sp.duration,
          }}
        >
          <path
            d="M12 1 L14.6 9.4 L23 12 L14.6 14.6 L12 23 L9.4 14.6 L1 12 L9.4 9.4 Z"
            fill={palette.sparkleColor}
          />
        </svg>
      ))}
    </div>
  );
});
