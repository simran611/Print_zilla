import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';

interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  suggestions?: string[];
  actionLabel?: string;
  actionTo?: string;
  onAction?: () => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  suggestions,
  actionLabel,
  actionTo,
  onAction,
}) => (
  <div className="bg-[#FAF9F6] border border-[#E6E2D8] rounded-2xl px-6 py-12 text-center max-w-xl mx-auto">
    {icon && (
      <div className="w-14 h-14 mx-auto mb-4 rounded-full bg-white border border-[#E6E2D8] flex items-center justify-center text-[#9E7722] shadow-xs">
        {icon}
      </div>
    )}
    <h3 className="text-xl font-bold text-[#111111]">{title}</h3>
    {description && <p className="text-sm text-zinc-600 mt-2">{description}</p>}
    {suggestions && suggestions.length > 0 && (
      <ul className="mt-4 text-xs text-zinc-600 space-y-1 inline-block text-left">
        {suggestions.map((s) => (
          <li key={s} className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-[#C69A3B]" />
            {s}
          </li>
        ))}
      </ul>
    )}
    {actionLabel && (
      <div className="mt-6">
        {actionTo ? (
          <Link
            to={actionTo}
            className="inline-flex items-center justify-center px-6 py-3 rounded-lg text-sm font-bold tracking-wide gold-shimmer-btn"
          >
            {actionLabel}
          </Link>
        ) : (
          <button
            type="button"
            onClick={onAction}
            className="inline-flex items-center justify-center px-6 py-3 rounded-lg text-sm font-bold tracking-wide gold-shimmer-btn cursor-pointer"
          >
            {actionLabel}
          </button>
        )}
      </div>
    )}
  </div>
);

interface ErrorStateProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
}

export const ErrorState: React.FC<ErrorStateProps> = ({
  title = 'Something went wrong',
  message = 'We could not load this catalog section right now. Please try again.',
  onRetry,
}) => (
  <div className="bg-white border border-red-200 rounded-2xl p-8 text-center max-w-md mx-auto">
    <div className="w-12 h-12 mx-auto mb-3 rounded-full bg-red-50 flex items-center justify-center text-red-600">
      <AlertTriangle className="w-6 h-6" />
    </div>
    <h3 className="text-base font-bold text-[#111111]">{title}</h3>
    <p className="text-sm text-zinc-600 mt-1.5">{message}</p>
    {onRetry && (
      <button
        type="button"
        onClick={onRetry}
        className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-[#111111] text-sm font-semibold text-[#111111] hover:bg-zinc-50 transition cursor-pointer"
      >
        <RefreshCw className="w-4 h-4" />
        Retry
      </button>
    )}
  </div>
);
