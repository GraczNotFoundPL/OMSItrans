import { Star } from 'lucide-react';
import { useState } from 'react';
import { formatAverageRating } from '../lib/validation';

interface StarRatingProps {
  ratingSum: number;
  ratingCount: number;
  userRating: number | null;
  interactive?: boolean;
  disabled?: boolean;
  onRate?: (value: number) => void;
}

export function StarRating({
  ratingSum,
  ratingCount,
  userRating,
  interactive = false,
  disabled = false,
  onRate,
}: StarRatingProps) {
  const [hovered, setHovered] = useState<number | null>(null);
  const average = ratingCount > 0 ? ratingSum / ratingCount : 0;
  const activeValue = hovered ?? userRating ?? Math.round(average);

  return (
    <div className="flex flex-wrap items-center gap-3">
      <div
        className="flex items-center gap-0.5"
        role={interactive ? 'radiogroup' : undefined}
        aria-label="Ocena zdjęcia w skali od 1 do 5"
        onMouseLeave={() => setHovered(null)}
      >
        {[1, 2, 3, 4, 5].map((star) => {
          const filled = star <= activeValue;
          if (!interactive) {
            return (
              <Star
                key={star}
                className={`h-4 w-4 ${
                  filled
                    ? 'fill-amber-500 text-amber-500'
                    : 'text-slate-300 dark:text-slate-700'
                }`}
                aria-hidden="true"
              />
            );
          }
          return (
            <button
              key={star}
              type="button"
              role="radio"
              aria-checked={userRating === star}
              aria-label={`Oceń na ${star} z 5`}
              disabled={disabled}
              onMouseEnter={() => setHovered(star)}
              onClick={() => onRate?.(star)}
              className="p-1.5 -m-0.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 disabled:opacity-50 transition-transform duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] hover:scale-125 active:scale-95"
            >
              <Star
                className={`h-5 w-5 transition-colors ${
                  filled
                    ? 'fill-amber-500 text-amber-500'
                    : 'text-slate-300 dark:text-slate-600'
                }`}
              />
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-2 text-sm tabular-nums font-mono text-slate-700 dark:text-slate-300">
        <span className="font-semibold text-slate-900 dark:text-slate-100">
          {formatAverageRating(ratingSum, ratingCount)}
        </span>
        <span className="text-slate-400 dark:text-slate-600" aria-hidden="true">
          ·
        </span>
        <span className="font-sans text-xs text-slate-500 dark:text-slate-400">
          {ratingCount}{' '}
          {ratingCount === 1
            ? 'głos'
            : ratingCount % 10 >= 2 &&
              ratingCount % 10 <= 4 &&
              (ratingCount % 100 < 10 || ratingCount % 100 >= 20)
            ? 'głosy'
            : 'głosów'}
        </span>
        {userRating !== null && (
          <>
            <span className="text-slate-400 dark:text-slate-600" aria-hidden="true">
              ·
            </span>
            <span className="font-sans text-xs font-medium text-amber-700 dark:text-amber-400">
              Twoja: {userRating}/5
            </span>
          </>
        )}
      </div>
    </div>
  );
}
