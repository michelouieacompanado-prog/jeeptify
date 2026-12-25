'use client';

import React, { useEffect } from 'react';
import { Route } from '@/lib/types';
import { getRouteFareEntry } from '@/lib/fares';
import { getStrings, Language } from '@/lib/i18n';
import { Badge } from '@/components/ui/Badge';
import { X, Info } from 'lucide-react';

interface FareTableModalProps {
  isOpen: boolean;
  onClose: () => void;
  routes: Route[];
  lang: Language;
}

function fmt(val: number): string {
  return `₱${val}`;
}

export function FareTableModal({
  isOpen,
  onClose,
  routes,
  lang,
}: FareTableModalProps) {
  const s = getStrings(lang);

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
      aria-labelledby="fare-table-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg bg-white rounded-[18px] shadow-float border border-black/[0.08] overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-black/[0.06] flex items-center justify-between">
          <div>
            <h2 id="fare-table-title" className="font-bold text-base text-transit-text">
              {s.fareTable}
            </h2>
            <p className="text-xs text-transit-secondary">
              Iligan City · {s.estimatedFare}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-full flex items-center justify-center text-transit-secondary hover:text-transit-text hover:bg-black/5 -mr-2"
            aria-label="Close fare table"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Table */}
        <div className="overflow-y-auto overflow-x-auto flex-1 apple-scrollbar">
          <table className="w-full text-xs text-left border-collapse">
            <thead className="sticky top-0 bg-white/95 backdrop-blur-sm border-b border-black/[0.08] text-transit-secondary">
              <tr>
                <th className="py-2.5 pl-4 pr-2 font-semibold">Route</th>
                <th className="py-2.5 px-2 font-semibold text-right">{s.regular}</th>
                <th className="py-2.5 px-2 font-semibold text-right">{s.student}</th>
                <th className="py-2.5 px-2 font-semibold text-right">{s.senior}</th>
                <th className="py-2.5 pl-2 pr-4 font-semibold text-right">{s.pwd}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.05]">
              {routes.map((route) => {
                const entry = getRouteFareEntry(route.code);
                return (
                  <tr key={route.code} className="hover:bg-black/[0.02]">
                    <td className="py-2.5 pl-4 pr-2">
                      <div className="flex items-center gap-2">
                        <Badge code={route.code} color={route.color} size="sm" />
                        <span className="font-medium text-transit-text truncate max-w-[160px]">
                          {route.name}
                        </span>
                      </div>
                    </td>
                    {entry ? (
                      <>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-transit-text">
                          {fmt(entry.regular)}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums text-transit-secondary">
                          {fmt(entry.student)}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono tabular-nums text-transit-secondary">
                          {fmt(entry.senior)}
                        </td>
                        <td className="py-2.5 pl-2 pr-4 text-right font-mono tabular-nums text-transit-secondary">
                          {fmt(entry.pwd)}
                        </td>
                      </>
                    ) : (
                      <td
                        colSpan={4}
                        className="py-2.5 px-4 text-right text-transit-secondary italic"
                      >
                        {s.fareNotAvailable}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Footer Disclaimer */}
        <div className="px-4 py-3 border-t border-black/[0.06] bg-black/[0.02] flex items-start gap-2 text-[11px] text-transit-secondary leading-snug">
          <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden />
          <span>{s.fareDisclaimer}</span>
        </div>
      </div>
    </div>
  );
}
