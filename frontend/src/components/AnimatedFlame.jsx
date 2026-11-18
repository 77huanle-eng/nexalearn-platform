import React from 'react';

/**
 * =========================================================================
 * ANIMATED FLAME COMPONENT (LỬA ĐỘNG REAL-TIME 60FPS)
 * - Multi-layered organic burning SVG with offset flame physics
 * - Rising floating ember sparks (enabled across all sizes)
 * - Dynamic incandescent core & pulsating radial heat glow
 * - 100% GPU-accelerated CSS keyframe animations
 * =========================================================================
 */
export default function AnimatedFlame({
  size = 'md', // 'xs' | 'sm' | 'md' | 'lg' | 'xl'
  intensity = 'high', // 'gentle' | 'medium' | 'high'
  showSparks = true,
  className = '',
  title = 'Ngọn lửa học tập bùng cháy',
}) {
  const instanceId = React.useId().replace(/[^a-zA-Z0-9]/g, '');
  const outerGradId = `flameGradOuter_${instanceId}`;
  const midGradId = `flameGradMid_${instanceId}`;
  const coreGradId = `flameGradCore_${instanceId}`;

  const sizeMap = {
    xs: { w: 20, h: 25, sparkScale: 0.7 },
    sm: { w: 24, h: 30, sparkScale: 0.85 },
    md: { w: 30, h: 36, sparkScale: 1.0 },
    lg: { w: 44, h: 54, sparkScale: 1.3 },
    xl: { w: 64, h: 76, sparkScale: 1.6 },
  };

  const dim = sizeMap[size] || sizeMap.md;

  return (
    <div
      className={`relative inline-flex items-center justify-center select-none ${className}`}
      style={{ width: `${dim.w}px`, height: `${dim.h}px` }}
      title={title}
      aria-label="Animated Fire Flame"
    >
      <style>{`
        @keyframes flame-outer-dance {
          0% {
            transform: scale(1) rotate(0deg) skewX(0deg);
          }
          20% {
            transform: scale(0.96, 1.05) rotate(-2.5deg) skewX(-2deg);
          }
          40% {
            transform: scale(1.04, 0.95) rotate(2deg) skewX(1.5deg);
          }
          60% {
            transform: scale(0.97, 1.06) rotate(-1.8deg) skewX(-1.2deg);
          }
          80% {
            transform: scale(1.03, 0.97) rotate(2.2deg) skewX(1.8deg);
          }
          100% {
            transform: scale(1) rotate(0deg) skewX(0deg);
          }
        }

        @keyframes flame-mid-dance {
          0% {
            transform: scale(1) translateY(0);
          }
          25% {
            transform: scale(1.06, 0.94) translateY(-1.5px) rotate(2deg);
          }
          50% {
            transform: scale(0.94, 1.06) translateY(-2.5px) rotate(-1.5deg);
          }
          75% {
            transform: scale(1.04, 0.97) translateY(-1px) rotate(1.2deg);
          }
          100% {
            transform: scale(1) translateY(0);
          }
        }

        @keyframes flame-core-pulse {
          0%, 100% {
            opacity: 0.9;
            transform: scale(1);
          }
          50% {
            opacity: 1;
            transform: scale(1.15, 1.22);
          }
        }

        @keyframes flame-spark-rise-1 {
          0% {
            opacity: 0;
            transform: translate(0, 0) scale(0.7);
          }
          30% {
            opacity: 1;
          }
          100% {
            opacity: 0;
            transform: translate(-4px, -20px) scale(0.1);
          }
        }

        @keyframes flame-spark-rise-2 {
          0% {
            opacity: 0;
            transform: translate(0, 0) scale(0.8);
          }
          40% {
            opacity: 1;
          }
          100% {
            opacity: 0;
            transform: translate(5px, -24px) scale(0.15);
          }
        }

        @keyframes flame-spark-rise-3 {
          0% {
            opacity: 0;
            transform: translate(0, 0) scale(0.6);
          }
          35% {
            opacity: 0.95;
          }
          100% {
            opacity: 0;
            transform: translate(-2px, -28px) scale(0.1);
          }
        }

        @keyframes flame-glow-pulse {
          0%, 100% {
            opacity: 0.6;
            transform: scale(1);
          }
          50% {
            opacity: 0.95;
            transform: scale(1.2);
          }
        }

        .anim-flame-outer {
          transform-origin: bottom center;
          animation: flame-outer-dance 1.3s ease-in-out infinite;
          filter: drop-shadow(0 0 6px rgba(255, 87, 34, 0.75)) drop-shadow(0 0 12px rgba(255, 152, 0, 0.45));
        }

        .anim-flame-mid {
          transform-origin: bottom center;
          animation: flame-mid-dance 1.05s ease-in-out infinite;
        }

        .anim-flame-core {
          transform-origin: bottom center;
          animation: flame-core-pulse 0.7s ease-in-out infinite;
        }

        .anim-flame-glow {
          animation: flame-glow-pulse 1.8s ease-in-out infinite;
        }

        .anim-spark-1 {
          animation: flame-spark-rise-1 1.5s ease-out infinite 0.15s;
        }

        .anim-spark-2 {
          animation: flame-spark-rise-2 1.8s ease-out infinite 0.7s;
        }

        .anim-spark-3 {
          animation: flame-spark-rise-3 2.0s ease-out infinite 1.2s;
        }
      `}</style>

      {/* 1. Ambient Radial Heat Glow Background */}
      <div
        className="anim-flame-glow absolute rounded-full pointer-events-none"
        style={{
          width: `${dim.w * 1.6}px`,
          height: `${dim.h * 1.6}px`,
          background: 'radial-gradient(circle, rgba(255, 106, 0, 0.5) 0%, rgba(255, 165, 0, 0.2) 50%, transparent 75%)',
          zIndex: 0,
        }}
      />

      {/* 2. Floating Ember Sparks (Tia lửa bốc lên sinh động) */}
      {showSparks && (
        <div className="absolute inset-0 pointer-events-none flex items-center justify-center" style={{ zIndex: 3 }}>
          <div
            className="anim-spark-1 absolute rounded-full bg-amber-300"
            style={{
              width: `${Math.max(2, Math.round(3 * dim.sparkScale))}px`,
              height: `${Math.max(2, Math.round(3 * dim.sparkScale))}px`,
              bottom: '40%',
              left: '46%',
            }}
          />
          <div
            className="anim-spark-2 absolute rounded-full bg-orange-400"
            style={{
              width: `${Math.max(2, Math.round(4 * dim.sparkScale))}px`,
              height: `${Math.max(2, Math.round(4 * dim.sparkScale))}px`,
              bottom: '38%',
              left: '52%',
            }}
          />
          <div
            className="anim-spark-3 absolute rounded-full bg-yellow-200"
            style={{
              width: `${Math.max(2, Math.round(3 * dim.sparkScale))}px`,
              height: `${Math.max(2, Math.round(3 * dim.sparkScale))}px`,
              bottom: '45%',
              left: '48%',
            }}
          />
        </div>
      )}

      {/* 3. Main Multi-Layered Flame SVG */}
      <svg
        viewBox="0 0 64 80"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="anim-flame-outer relative z-10 w-full h-full"
      >
        <defs>
          {/* Outer Layer Gradient: Deep Fire Red -> Vibrant Orange */}
          <linearGradient id={outerGradId} x1="32" y1="80" x2="32" y2="2" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#C41C00" />
            <stop offset="30%" stopColor="#FF3D00" />
            <stop offset="70%" stopColor="#FF7A00" />
            <stop offset="100%" stopColor="#FFB300" />
          </linearGradient>

          {/* Middle Layer Gradient: Radiant Warm Orange -> Bright Gold */}
          <linearGradient id={midGradId} x1="32" y1="75" x2="32" y2="18" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FF5722" />
            <stop offset="45%" stopColor="#FF9800" />
            <stop offset="85%" stopColor="#FFC107" />
            <stop offset="100%" stopColor="#FFEE58" />
          </linearGradient>

          {/* Core Heart Gradient: Intense Golden Light -> Pure Incandescent White */}
          <linearGradient id={coreGradId} x1="32" y1="70" x2="32" y2="35" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFA000" />
            <stop offset="50%" stopColor="#FFF59D" />
            <stop offset="100%" stopColor="#FFFFFF" />
          </linearGradient>
        </defs>

        {/* --- LAYER 1: OUTER FLAME (Vỏ lửa bốc cháy) --- */}
        <path
          d="M32 2C32 2 37 14 36 24C35 32 42 34 46 28C52 40 54 55 49 66C44 76 33 80 28 80C17 80 8 71 8 57C8 42 18 29 23 20C25 16 26 9 26 9C26 9 29 18 32 22C35 26 32 2 32 2Z"
          fill={`url(#${outerGradId})`}
        />

        {/* --- LAYER 2: MIDDLE FLAME (Thân lửa nóng rực) --- */}
        <path
          className="anim-flame-mid"
          d="M32 18C32 18 36 26 35 34C34 40 40 42 43 37C47 46 48 58 43 66C39 74 31 76 27 76C19 76 13 69 13 58C13 46 21 36 25 29C27 26 27 21 27 21C27 21 29 27 32 30C34 33 32 18 32 18Z"
          fill={`url(#${midGradId})`}
          opacity="0.96"
        />

        {/* --- LAYER 3: CORE FLAME (Tâm ngọn lửa phát sáng) --- */}
        <path
          className="anim-flame-core"
          d="M32 36C32 36 35 42 34 48C33 52 37 54 39 50C42 56 41 64 38 69C35 73 30 74 27 74C21 74 18 69 18 62C18 53 23 46 26 42C27 40 28 37 28 37C28 37 29 41 32 43C33 45 32 36 32 36Z"
          fill={`url(#${coreGradId})`}
          opacity="0.92"
        />
      </svg>
    </div>
  );
}
