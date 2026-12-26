import React from 'react';
import { getRouteColor } from '@/lib/config';

interface BadgeProps {
  code: string;
  color?: string;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

export function Badge({ code, color, className = '', size = 'md' }: BadgeProps) {
  const badgeColor = color || getRouteColor(code);

  const sizeClasses: Record<typeof size, string> = {
    sm: 'px-1.5 py-0.5 text-[11px] font-semibold',
    md: 'px-2 py-0.5 text-xs font-bold',
    lg: 'px-3 py-1 text-sm font-bold',
  };

  return (
    <span
      className={`inline-flex items-center justify-center rounded-badge text-white select-none ring-1 ring-inset ring-white/25 shadow-[0_1px_3px_rgba(0,0,0,0.16)] ${sizeClasses[size]} ${className}`}
      style={{ backgroundColor: badgeColor }}
      aria-label={`Route ${code}`}
    >
      <span className="font-mono tabular-nums tracking-tight">{code}</span>
    </span>
  );
}
