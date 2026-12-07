'use client';

import React from 'react';
import { Route } from '@/lib/types';
import { calculateFare } from '@/lib/fares';
import { RotateCcw, Info } from 'lucide-react';

interface FareCalculatorProps {
  route: Route;
  boardKm: number;
  alightKm: number;
  onChangeBoardKm: (km: number) => void;
  onChangeAlightKm: (km: number) => void;
  onResetSegment: () => void;
  tapStep: 'board' | 'alight';
}

function formatPeso(amount: number): string {
  return `₱${amount.toFixed(2)}`;
}

export function FareCalculator({
  route,
  boardKm,
  alightKm,
  onChangeBoardKm,
  onChangeAlightKm,
  onResetSegment,
  tapStep,
}: FareCalculatorProps) {
  const fullFare = calculateFare(route.lengthKm, route.observedFare);
  const segmentDistanceKm = Math.abs(alightKm - boardKm);
  const isFullRoute =
    Math.abs(boardKm) < 0.05 && Math.abs(alightKm - route.lengthKm) < 0.05;

  // Segment fare always uses distance formula (Estimated)
  const segmentFare = calculateFare(segmentDistanceKm, null);

  return (
    <div className="space-y-4">
      {/* Full-Route Fare Summary */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-transit-text">
            Full-route fare
          </h3>
          {fullFare.isObserved ? (
            <span className="text-[11px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
              Reported fare · {fullFare.observedDate}
            </span>
          ) : (
            <span className="text-[11px] font-medium text-transit-secondary bg-black/[0.04] px-2 py-0.5 rounded-full">
              Estimated fare
            </span>
          )}
        </div>

        <div className="grid grid-cols-4 gap-2 text-center py-2.5 border-y border-black/[0.08]">
          <div>
            <div className="text-[11px] text-transit-secondary">Regular</div>
            <div className="text-sm font-semibold text-transit-text tabular-nums mt-0.5">
              {formatPeso(fullFare.regular)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-transit-secondary">Student</div>
            <div className="text-sm font-semibold text-transit-text tabular-nums mt-0.5">
              {formatPeso(fullFare.student)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-transit-secondary">Senior</div>
            <div className="text-sm font-semibold text-transit-text tabular-nums mt-0.5">
              {formatPeso(fullFare.senior)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-transit-secondary">PWD</div>
            <div className="text-sm font-semibold text-transit-text tabular-nums mt-0.5">
              {formatPeso(fullFare.pwd)}
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Board & Alight Fare Selector */}
      <div className="space-y-3 pt-1">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-transit-text">
              Ride segment calculator
            </h3>
            <p className="text-xs text-transit-secondary">
              {tapStep === 'board'
                ? 'Tap the route line to set boarding point, or drag handles.'
                : 'Tap the route line to set alighting point, or drag handles.'}
            </p>
          </div>
          {!isFullRoute && (
            <button
              onClick={onResetSegment}
              className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline min-h-[32px] px-1.5"
              aria-label="Reset segment to full route"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          )}
        </div>

        {/* Board & Alight Sliders */}
        <div className="space-y-3 py-1">
          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <label
                htmlFor="board-slider"
                className="font-medium text-transit-text flex items-center gap-1.5"
              >
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 inline-block" />
                Board at
              </label>
              <span className="font-mono tabular-nums text-transit-secondary">
                {boardKm.toFixed(2)} km
              </span>
            </div>
            <input
              id="board-slider"
              type="range"
              min={0}
              max={route.lengthKm}
              step={0.05}
              value={boardKm}
              onChange={(e) => onChangeBoardKm(parseFloat(e.target.value))}
              className="apple-slider w-full"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <label
                htmlFor="alight-slider"
                className="font-medium text-transit-text flex items-center gap-1.5"
              >
                <span className="w-2.5 h-2.5 rounded-full bg-rose-600 inline-block" />
                Alight at
              </label>
              <span className="font-mono tabular-nums text-transit-secondary">
                {alightKm.toFixed(2)} km
              </span>
            </div>
            <input
              id="alight-slider"
              type="range"
              min={0}
              max={route.lengthKm}
              step={0.05}
              value={alightKm}
              onChange={(e) => onChangeAlightKm(parseFloat(e.target.value))}
              className="apple-slider w-full"
            />
          </div>
        </div>

        {/* Segment Result */}
        <div className="pt-2 border-t border-black/[0.08] space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-transit-secondary">
              Segment distance:{' '}
              <strong className="font-mono tabular-nums text-transit-text">
                {segmentDistanceKm.toFixed(2)} km
              </strong>
            </span>
            <span className="text-[11px] font-medium text-transit-secondary">
              Estimated fare
            </span>
          </div>

          <div className="grid grid-cols-4 gap-2 text-center py-2 bg-black/[0.025] rounded-control border border-black/[0.06]">
            <div>
              <div className="text-[11px] text-transit-secondary">Regular</div>
              <div className="text-sm font-semibold text-transit-text tabular-nums">
                {formatPeso(segmentFare.regular)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-transit-secondary">Student</div>
              <div className="text-sm font-semibold text-transit-text tabular-nums">
                {formatPeso(segmentFare.student)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-transit-secondary">Senior</div>
              <div className="text-sm font-semibold text-transit-text tabular-nums">
                {formatPeso(segmentFare.senior)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-transit-secondary">PWD</div>
              <div className="text-sm font-semibold text-transit-text tabular-nums">
                {formatPeso(segmentFare.pwd)}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Quiet disclaimer */}
      <p className="flex items-start gap-1.5 text-[11px] text-transit-secondary leading-snug pt-1">
        <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden />
        <span>
          Fares are estimates using placeholder rates pending official LTFRB verification.
        </span>
      </p>
    </div>
  );
}
