import { Award } from 'lucide-react';
import { RANK_COLOR_STYLES, RankColor } from '../types';

interface RankBadgeProps {
  rank?: string;
  color?: RankColor;
  size?: 'xs' | 'sm';
}

export function RankBadge({ rank, color = 'amber', size = 'xs' }: RankBadgeProps) {
  const clean = rank?.trim();
  if (!clean) return null;
  const style = RANK_COLOR_STYLES[color] || RANK_COLOR_STYLES.amber;
  const sizeClass =
    size === 'sm' ? 'px-2.5 py-0.5 text-xs gap-1' : 'px-1.5 py-0.5 text-[10px] gap-1';
  const iconClass = size === 'sm' ? 'h-3.5 w-3.5' : 'h-2.5 w-2.5';

  return (
    <span
      className={`inline-flex items-center rounded-md border font-semibold leading-tight whitespace-nowrap shrink-0 ${sizeClass} ${style}`}
    >
      <Award className={`${iconClass} shrink-0`} aria-hidden="true" />
      {clean}
    </span>
  );
}
