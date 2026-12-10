import React, { useEffect, useRef } from 'react';

export interface ConfettiBurstProps {
  triggerKey: number;
  mode: 'trick' | 'celebration';
}

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  rotation: number;
  vRot: number;
  shape: 'rect' | 'circle';
}

const COLORS_TRICK = ['#fbbf24', '#34d399', '#fde68a', '#ffffff', '#f59e0b'];
const COLORS_CELEBRATION = [
  '#fbbf24',
  '#10b981',
  '#ef4444',
  '#3b82f6',
  '#fde047',
  '#ffffff',
];

const POOL_SIZE = 140;

export const ConfettiBurst: React.FC<ConfettiBurstProps> = ({ triggerKey, mode }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const poolRef = useRef<Particle[]>([]);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (poolRef.current.length === 0) {
      poolRef.current = Array.from({ length: POOL_SIZE }, () => ({
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        size: 6,
        color: '#fbbf24',
        alpha: 0,
        rotation: 0,
        vRot: 0,
        shape: 'rect',
      }));
    }
  }, []);

  useEffect(() => {
    if (triggerKey === 0) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.max(1, Math.floor(rect.width));
    canvas.height = Math.max(1, Math.floor(rect.height));

    const isMobile = typeof window !== 'undefined' && window.innerWidth < 640;
    const count =
      mode === 'celebration' ? (isMobile ? 48 : 96) : isMobile ? 20 : 32;
    const palette = mode === 'celebration' ? COLORS_CELEBRATION : COLORS_TRICK;
    const originX = canvas.width * 0.5;
    const originY = mode === 'celebration' ? canvas.height * 0.34 : canvas.height * 0.44;

    let spawned = 0;
    for (let i = 0; i < poolRef.current.length && spawned < count; i++) {
      const p = poolRef.current[i];
      const angle =
        mode === 'celebration'
          ? Math.random() * Math.PI * 2
          : -Math.PI + Math.random() * Math.PI * 2;
      const speed =
        mode === 'celebration'
          ? 2.6 + Math.random() * 6.8
          : 1.8 + Math.random() * 4.4;

      p.active = true;
      p.x = originX + (Math.random() - 0.5) * 44;
      p.y = originY + (Math.random() - 0.5) * 32;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed - (mode === 'celebration' ? 3.5 : 2.1);
      p.size = mode === 'celebration' ? 6 + Math.random() * 6 : 4 + Math.random() * 4.5;
      p.color = palette[spawned % palette.length];
      p.alpha = 1;
      p.rotation = Math.random() * Math.PI * 2;
      p.vRot = (Math.random() - 0.5) * 0.22;
      p.shape = spawned % 3 === 0 ? 'circle' : 'rect';
      spawned++;
    }

    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let lastTs = performance.now();
    const tick = (now: number) => {
      const dt = Math.min((now - lastTs) / 16.6667, 2.5);
      lastTs = now;

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      let anyActive = false;

      for (let i = 0; i < poolRef.current.length; i++) {
        const p = poolRef.current[i];
        if (!p.active) continue;

        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 0.16 * dt;
        p.vx *= 0.988;
        p.rotation += p.vRot * dt;
        p.alpha -= (mode === 'celebration' ? 0.011 : 0.022) * dt;

        if (p.alpha <= 0.02 || p.y > canvas.height + 24) {
          p.active = false;
          continue;
        }

        anyActive = true;
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.fillStyle = p.color;

        if (p.shape === 'circle') {
          ctx.setTransform(1, 0, 0, 1, p.x, p.y);
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.45, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const cos = Math.cos(p.rotation);
          const sin = Math.sin(p.rotation);
          ctx.setTransform(cos, sin, -sin, cos, p.x, p.y);
          ctx.fillRect(-p.size * 0.5, -p.size * 0.3, p.size, p.size * 0.6);
        }
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;

      if (anyActive) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [triggerKey, mode]);

  return (
    <canvas
      ref={canvasRef}
      data-testid="confetti-canvas"
      className="pointer-events-none absolute inset-0 w-full h-full z-40"
    />
  );
};
