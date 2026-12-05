import React from 'react';
import { Link } from 'react-router-dom';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ size = 'md', className = '' }) => {
  const iconDim = size === 'sm' ? 'w-7 h-7' : size === 'lg' ? 'w-10 h-10' : 'w-8 h-8';
  const textClass =
    size === 'sm'
      ? 'text-lg tracking-[0.14em]'
      : size === 'lg'
      ? 'text-2xl tracking-[0.18em]'
      : 'text-xl tracking-[0.16em]';

  return (
    <Link
      to="/"
      className={`inline-flex items-center gap-2.5 group select-none ${className}`}
      aria-label="PRINT ZILLA Home"
    >
      {/* Architectural 3D-layer prism emblem with subtle metallic gold facet */}
      <svg
        viewBox="0 0 36 36"
        className={`${iconDim} shrink-0 transition-transform duration-300 group-hover:scale-105`}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="pzLogoGold" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#9E7722" />
            <stop offset="50%" stopColor="#E6CA72" />
            <stop offset="100%" stopColor="#B88928" />
          </linearGradient>
        </defs>
        <path
          d="M18 3L31 10.5V25.5L18 33L5 25.5V10.5L18 3Z"
          stroke="#111111"
          strokeWidth="2.1"
          fill="#FFFFFF"
        />
        {/* Precision 3D additive layers */}
        <path d="M18 3V18L31 10.5" stroke="url(#pzLogoGold)" strokeWidth="2.2" />
        <path d="M18 18L5 10.5" stroke="#111111" strokeWidth="1.8" />
        <path d="M18 18V33" stroke="#111111" strokeWidth="1.8" />
        <polygon points="18,10 24.5,13.8 18,17.5 11.5,13.8" fill="url(#pzLogoGold)" />
      </svg>

      <div className="flex flex-col leading-none">
        <span className={`font-extrabold text-[#111111] uppercase ${textClass}`}>
          PRINT <span className="gold-metallic-text">ZILLA</span>
        </span>
        {size !== 'sm' && (
          <span className="text-[9px] font-semibold uppercase tracking-[0.26em] text-zinc-500 mt-0.5">
            Atelier 3D Store
          </span>
        )}
      </div>
    </Link>
  );
};
