'use client';

import React, { useEffect, useMemo } from 'react';
import { RecentTrip, computeCommuteStats } from '@/lib/storage';
import { Badge } from '@/components/ui/Badge';
import { X, BarChart3, Info } from 'lucide-react';

interface CommuteStatsModalProps {
  isOpen: boolean;
  onClose: () => void;
  recentTrips: RecentTrip[];
}

export function CommuteStatsModal({
  isOpen,
  onClose,
  recentTrips,
}: CommuteStatsModalProps) {
  const stats = useMemo(() => computeCommuteStats(recentTrips), [recentTrips]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="commute-stats-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md bg-white rounded-[18px] shadow-float border border-black/[0.08] overflow-hidden flex flex-col max-h-[85vh]">
        <div className="px-5 py-3.5 border-b border-black/[0.06] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-accent" />
            <h2
              id="commute-stats-title"
              className="font-bold text-base text-transit-text"
            >
              My Commute Stats
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-full flex items-center justify-center text-transit-secondary hover:text-transit-text hover:bg-black/5 -mr-2"
            aria-label="Close commute stats"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          {stats.totalTrips === 0 ? (
            <p className="text-transit-secondary text-center py-4">
              Search a few trips in <strong>Find jeepney</strong> to see your
              local commute stats here.
            </p>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="p-3 rounded-[12px] bg-black/[0.03] border border-black/[0.06]">
                  <div className="text-[11px] text-transit-secondary">
                    Saved trips
                  </div>
                  <div className="text-base font-bold font-mono tabular-nums text-transit-text mt-0.5">
                    {stats.totalTrips}
                  </div>
                </div>
                <div className="p-3 rounded-[12px] bg-black/[0.03] border border-black/[0.06]">
                  <div className="text-[11px] text-transit-secondary">
                    Avg. fare
                  </div>
                  <div className="text-base font-bold font-mono tabular-nums text-transit-text mt-0.5">
                    {stats.averageFare !== null
                      ? `₱${stats.averageFare.toFixed(0)}`
                      : '—'}
                  </div>
                </div>
                <div className="p-3 rounded-[12px] bg-black/[0.03] border border-black/[0.06]">
                  <div className="text-[11px] text-transit-secondary">
                    10-ride est.
                  </div>
                  <div className="text-base font-bold font-mono tabular-nums text-accent mt-0.5">
                    {stats.estimatedWeeklySpend !== null
                      ? `₱${stats.estimatedWeeklySpend.toFixed(0)}`
                      : '—'}
                  </div>
                </div>
              </div>

              {stats.topRoutes.length > 0 && (
                <div className="space-y-2">
                  <h3 className="font-semibold text-transit-text">
                    Most-used routes
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {stats.topRoutes.map((item) => (
                      <div
                        key={item.code}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[10px] bg-black/[0.03] border border-black/[0.06]"
                      >
                        <Badge code={item.code} size="sm" />
                        <span className="font-mono tabular-nums text-transit-secondary">
                          {item.count}×
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <p className="flex items-start gap-1.5 text-[11px] text-transit-secondary leading-snug pt-1">
                <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden />
                <span>
                  Computed locally from your recent searches on this device.
                  10-ride estimate equals 5 round trips using placeholder fares.
                </span>
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
