'use client';

import React, { useState } from 'react';
import { Coins, ChevronDown, ChevronUp } from 'lucide-react';

interface SukliHelperProps {
  farePerRider: number;
}

const BILLS = [20, 50, 100, 200, 500] as const;

export function SukliHelper({ farePerRider }: SukliHelperProps) {
  const [open, setOpen] = useState(false);
  const [riders, setRiders] = useState(1);
  const [bill, setBill] = useState<number>(50);

  const totalDue = farePerRider * riders;
  const change = bill - totalDue;

  return (
    <div className="pt-2 border-t border-black/[0.06]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full flex items-center justify-between text-xs font-medium text-transit-secondary hover:text-transit-text py-1 transition-colors"
      >
        <span className="inline-flex items-center gap-1.5">
          <Coins className="w-3.5 h-3.5 text-amber-500" />
          Sukli (change) helper
        </span>
        {open ? (
          <ChevronUp className="w-3.5 h-3.5" />
        ) : (
          <ChevronDown className="w-3.5 h-3.5" />
        )}
      </button>

      {open && (
        <div className="mt-2 p-2.5 rounded-[10px] bg-black/[0.03] border border-black/[0.06] space-y-2.5 text-xs">
          {/* Riders count */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-transit-secondary">Riders</span>
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRiders(n)}
                  className={`w-7 h-7 rounded-[7px] font-mono font-semibold text-xs transition ${
                    riders === n
                      ? 'bg-transit-text text-white'
                      : 'bg-white border border-black/[0.08] text-transit-text hover:bg-black/[0.04]'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          {/* Cash bill paid */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-transit-secondary">Bill paid</span>
            <div className="flex items-center gap-1 flex-wrap justify-end">
              {BILLS.map((b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => setBill(b)}
                  className={`px-2 h-7 rounded-[7px] font-mono font-semibold text-[11px] transition ${
                    bill === b
                      ? 'bg-accent text-white'
                      : 'bg-white border border-black/[0.08] text-transit-text hover:bg-black/[0.04]'
                  }`}
                >
                  ₱{b}
                </button>
              ))}
            </div>
          </div>

          {/* Result */}
          <div className="flex items-center justify-between pt-2 border-t border-black/[0.06]">
            <span className="text-transit-secondary">
              Total ({riders}× ₱{farePerRider.toFixed(0)}):{' '}
              <strong className="font-mono text-transit-text">
                ₱{totalDue.toFixed(2)}
              </strong>
            </span>
            {change >= 0 ? (
              <span className="font-mono font-bold text-emerald-700">
                Sukli: ₱{change.toFixed(2)}
              </span>
            ) : (
              <span className="font-mono font-semibold text-rose-600">
                Short ₱{Math.abs(change).toFixed(2)}
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
