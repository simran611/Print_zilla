import React from 'react';
import { Link } from 'react-router-dom';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ size = 'md', className = '' }) => {
  const iconDim = size === 'sm' ? 'w-9 h-9' : size === 'lg' ? 'w-14 h-14' : 'w-11 h-11';
  const textClass =
    size === 'sm'
      ? 'text-lg tracking-[0.18em]'
      : size === 'lg'
      ? 'text-2xl tracking-[0.22em]'
      : 'text-xl tracking-[0.2em]';

  return (
    <Link
      to="/"
      className={`inline-flex items-center gap-2.5 group select-none ${className}`}
      aria-label="PRINTORA Home"
    >
      <img
        src="/images/printora-logo.jpg"
        alt="PRINTORA Logo"
        className={`${iconDim} rounded-lg object-cover border border-[#E6E2D8] shadow-2xs shrink-0 transition-transform duration-300 group-hover:scale-105`}
      />

      <div className="flex flex-col leading-none">
        <span className={`font-['Cormorant_Garamond',Georgia,serif] font-bold text-[#111111] uppercase ${textClass}`}>
          PRINT<span className="gold-metallic-text">ORA</span>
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
