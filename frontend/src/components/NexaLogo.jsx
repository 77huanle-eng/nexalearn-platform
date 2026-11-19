import React from 'react';
import { Link } from 'react-router-dom';

/**
 * NexaLogo Component
 * Official branding asset for NexaLearn platform.
 * Supports: 'horizontal' (default), 'full', 'symbol', 'compact'.
 *
 * @param {string} variant - 'horizontal' | 'full' | 'symbol' | 'compact'
 * @param {string} size - 'sm' | 'md' | 'lg' | 'xl'
 * @param {boolean} showSlogan - whether to render "Nền tảng học tập công nghệ thế hệ mới"
 * @param {string} linkTo - Route destination (defaults to '/', null to disable link)
 * @param {string} className - Additional CSS classes
 */
export default function NexaLogo({
  variant = 'horizontal',
  size = 'md',
  showSlogan = false,
  linkTo = '/',
  className = '',
  darkSurface = false,
}) {
  // Size dimensions
  const symbolSizes = {
    xs: 'w-6 h-6',
    sm: 'w-8 h-8',
    md: 'w-7 h-7 sm:w-10 sm:h-10',
    lg: 'w-12 h-12',
    xl: 'w-16 h-16',
  };

  const textSizes = {
    xs: 'text-base',
    sm: 'text-lg',
    md: 'text-base sm:text-2xl',
    lg: 'text-3xl',
    xl: 'text-4xl',
  };

  const sloganSizes = {
    xs: 'text-[9px]',
    sm: 'text-[10px]',
    md: 'text-[11px]',
    lg: 'text-xs',
    xl: 'text-sm',
  };

  // 1. Symbol Only Variant
  if (variant === 'symbol') {
    const symbolImg = (
      <img
        src="/logo-nexalearn-symbol.png"
        alt="NexaLearn"
        className={`${symbolSizes[size] || symbolSizes.md} object-contain rounded-lg drop-shadow-md ${className}`}
      />
    );
    if (!linkTo) return symbolImg;
    return (
      <Link to={linkTo} className="inline-flex items-center focus:outline-none">
        {symbolImg}
      </Link>
    );
  }

  // 2. Full Card Variant (Centered Stack with official asset)
  if (variant === 'full') {
    const fullImg = (
      <div className={`flex flex-col items-center text-center ${className}`}>
        <img
          src="/logo-nexalearn.png"
          alt="NexaLearn - Nền tảng học tập công nghệ thế hệ mới"
          className="max-w-[260px] sm:max-w-[320px] w-full h-auto object-contain rounded-2xl drop-shadow-xl"
        />
        {showSlogan && (
          <p className="mt-2 text-xs sm:text-sm text-slate-400 font-medium tracking-wide">
            Learn. Code. Grow.
          </p>
        )}
      </div>
    );
    if (!linkTo) return fullImg;
    return (
      <Link to={linkTo} className="inline-flex focus:outline-none">
        {fullImg}
      </Link>
    );
  }

  // 3. Compact / Horizontal Variant (Default for Header & Navbars)
  const logoContent = (
    <div className={`flex items-center gap-1.5 sm:gap-2.5 select-none shrink-0 whitespace-nowrap ${className}`}>
      {/* Official Nexa Symbol Image */}
      <div className="relative shrink-0 flex items-center justify-center">
        <img
          src="/logo-nexalearn-symbol.png"
          alt="NexaLearn Symbol"
          className={`${symbolSizes[size] || symbolSizes.md} object-contain rounded-lg drop-shadow-md`}
        />
      </div>

      {/* Wordmark Typography */}
      <div className="flex flex-col leading-none shrink-0">
        <div className={`font-black tracking-tight ${textSizes[size] || textSizes.md} flex items-center whitespace-nowrap`}>
          <span className={darkSurface ? 'text-[#F8FAFC]' : 'text-slate-900 dark:text-[#F8FAFC]'}>Nexa</span>
          <span className="text-[#FF6A00] ml-0.5">Learn</span>
        </div>

        {showSlogan && (
          <span
            className={`${sloganSizes[size] || sloganSizes.md} text-slate-400 font-medium tracking-normal mt-1 hidden sm:inline-block`}
          >
            Nền tảng học tập công nghệ thế hệ mới
          </span>
        )}
      </div>
    </div>
  );

  if (!linkTo) return logoContent;

  return (
    <Link to={linkTo} className="inline-flex items-center shrink-0 focus:outline-none group">
      {logoContent}
    </Link>
  );
}

