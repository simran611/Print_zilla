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
      {/* Printora interlocking 3-fold geometric emblem with metallic gold facets */}
      <svg
        viewBox="0 0 100 100"
        className={`${iconDim} shrink-0 transition-transform duration-300 group-hover:scale-105`}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="printoraLogoGold" x1="10" y1="10" x2="90" y2="90" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#9E7722" />
            <stop offset="50%" stopColor="#DFC067" />
            <stop offset="100%" stopColor="#B88928" />
          </linearGradient>
        </defs>
        <path
          d="M71.16 11.98 L27.76 12.05 L23.24 19.82 L46.76 19.75 L51.35 21.98 L52.84 24.76 L52.91 27.8 L49.59 34.35 L45.27 39.49 L39.66 41.79 L10.53 41.72 L6.0 49.43 L49.32 49.29 Z"
          fill="#111111"
        />
        <path
          d="M72.37 12.79 L50.68 49.76 L72.17 87.55 L94.0 49.9 L89.47 42.26 L76.49 64.09 L73.86 65.58 L69.6 65.51 L66.76 63.48 L64.46 59.9 L61.42 52.8 L61.9 45.37 L76.63 20.5 Z"
          fill="#111111"
        />
        <path
          d="M6.07 50.78 L27.63 87.95 L36.41 88.02 L24.32 65.92 L24.65 62.67 L26.28 60.04 L28.98 58.21 L32.29 57.74 L40.94 58.75 L47.63 63.48 L61.9 88.02 L70.75 87.95 L49.32 50.78 Z"
          fill="#111111"
        />
        <path
          d="M88.05 41.72 L65.41 41.79 L63.25 45.71 L62.71 47.6 L62.57 49.43 L65.34 49.76 L67.03 50.51 L68.92 52.13 L69.94 53.82 L70.41 56.25 L70.14 58.14 L69.33 59.97 L67.71 62.4 L68.52 63.28 L69.8 64.02 L72.44 64.36 L73.72 64.09 L75.95 62.61 Z"
          fill="url(#printoraLogoGold)"
        />
        <path
          d="M29.99 59.29 L27.97 60.24 L26.41 62.0 L25.67 64.84 L25.94 66.73 L37.83 87.41 L48.99 67.81 L46.96 64.7 L44.12 62.0 L41.82 64.5 L39.93 65.51 L37.23 65.85 L35.06 65.31 L32.7 63.48 L30.47 59.56 Z"
          fill="url(#printoraLogoGold)"
        />
        <path
          d="M23.24 21.11 L33.31 38.54 L35.0 40.71 L39.05 40.57 L42.43 39.49 L42.5 39.08 L41.42 36.99 L41.15 35.77 L41.35 32.93 L42.36 30.91 L43.85 29.49 L45.4 28.68 L47.9 28.2 L51.15 28.34 L51.49 27.73 L51.55 25.7 L51.01 23.81 L49.93 22.46 L47.84 21.31 L46.49 21.11 Z"
          fill="url(#printoraLogoGold)"
        />
        <path d="M47.23 29.69 L45.74 29.96 L43.51 31.58 L42.7 33.14 L42.7 36.45 L43.92 38.61 L46.62 36.38 L48.85 32.8 L48.92 32.26 Z" fill="#111111" />
        <path d="M33.64 62.47 L34.93 63.69 L36.14 64.23 L38.78 64.36 L41.28 63.28 L42.7 61.19 L39.52 59.7 L35.6 59.16 L35.13 59.5 Z" fill="#111111" />
        <path d="M62.71 50.98 L63.18 54.16 L65.0 58.08 L65.41 58.35 L68.59 58.21 L68.99 56.79 L68.92 55.17 L67.71 52.8 L66.69 51.86 L65.14 51.12 Z" fill="#111111" />
      </svg>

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
