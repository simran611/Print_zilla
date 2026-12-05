import React from 'react';

export const ProductCardSkeleton: React.FC = () => (
  <div className="bg-white border border-zinc-200/80 rounded-xl p-3 animate-pulse flex flex-col gap-3">
    <div className="aspect-square w-full bg-zinc-100 rounded-lg" />
    <div className="h-4 bg-zinc-100 rounded w-3/4" />
    <div className="h-3 bg-zinc-100 rounded w-full" />
    <div className="flex items-center gap-2">
      <div className="h-3.5 bg-zinc-100 rounded w-20" />
      <div className="h-3 bg-zinc-100 rounded w-10" />
    </div>
    <div className="flex items-center gap-2 mt-1">
      <div className="h-5 bg-zinc-100 rounded w-16" />
      <div className="h-4 bg-zinc-100 rounded w-12" />
    </div>
    <div className="h-9 bg-zinc-100 rounded-lg w-full mt-1" />
  </div>
);

export const ProductDetailSkeleton: React.FC = () => (
  <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 animate-pulse">
    <div className="lg:col-span-6 space-y-4">
      <div className="aspect-square bg-zinc-100 rounded-2xl" />
      <div className="grid grid-cols-4 gap-3">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="aspect-square bg-zinc-100 rounded-xl" />
        ))}
      </div>
    </div>
    <div className="lg:col-span-6 space-y-5">
      <div className="h-7 bg-zinc-100 rounded w-3/4" />
      <div className="h-4 bg-zinc-100 rounded w-1/3" />
      <div className="h-9 bg-zinc-100 rounded w-1/2" />
      <div className="h-24 bg-zinc-100 rounded w-full" />
      <div className="h-12 bg-zinc-100 rounded-xl w-full" />
      <div className="h-12 bg-zinc-100 rounded-xl w-full" />
    </div>
  </div>
);

export const SearchDropdownSkeleton: React.FC = () => (
  <div className="p-4 space-y-3 animate-pulse">
    {[1, 2, 3].map((i) => (
      <div key={i} className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-lg bg-zinc-100 shrink-0" />
        <div className="flex-1 space-y-1.5">
          <div className="h-3.5 bg-zinc-100 rounded w-2/3" />
          <div className="h-3 bg-zinc-100 rounded w-1/3" />
        </div>
      </div>
    ))}
  </div>
);
