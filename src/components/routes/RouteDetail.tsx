'use client';

import React from 'react';
import { Route } from '@/lib/types';
import { Badge } from '@/components/ui/Badge';
import { FareCalculator } from './FareCalculator';
import {
  ArrowLeft,
  CheckCircle2,
  MapPin,
  ArrowLeftRight,
  ArrowRight,
  Database,
  AlertTriangle,
} from 'lucide-react';

interface RouteDetailProps {
  route: Route;
  onBack: () => void;
  boardKm: number;
  alightKm: number;
  onChangeBoardKm: (km: number) => void;
  onChangeAlightKm: (km: number) => void;
  onResetSegment: () => void;
  tapStep: 'board' | 'alight';
}

export function RouteDetail({
  route,
  onBack,
  boardKm,
  alightKm,
  onChangeBoardKm,
  onChangeAlightKm,
  onResetSegment,
  tapStep,
}: RouteDetailProps) {
  return (
    <div className="flex flex-col gap-4">
      {/* Top Navigation */}
      <div className="flex items-center justify-between">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:underline min-h-[44px] pr-3 -ml-1"
          aria-label="Back to all routes"
        >
          <ArrowLeft className="w-4 h-4" />
          All routes
        </button>

        {route.verified ? (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Verified
          </span>
        ) : (
          <span className="inline-flex items-center text-xs font-medium text-transit-secondary bg-black/[0.04] px-2.5 py-0.5 rounded-full">
            Unverified
          </span>
        )}
      </div>

      {/* Route Identity Header */}
      <div className="flex items-start gap-3">
        <Badge code={route.code} color={route.color} size="lg" className="mt-0.5 shrink-0" />
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-transit-text leading-snug">
            {route.name}
          </h2>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-transit-secondary mt-1">
            <span className="font-mono tabular-nums">
              {route.lengthKm.toFixed(2)} km
            </span>
            <span className="inline-flex items-center gap-1">
              {route.twoWay ? (
                <>
                  <ArrowLeftRight className="w-3 h-3" aria-hidden />
                  Two-way
                </>
              ) : (
                <>
                  <ArrowRight className="w-3 h-3" aria-hidden />
                  One-way
                </>
              )}
            </span>
            {route.zone && <span>{route.zone}</span>}
          </div>
        </div>
      </div>

      {/* Terminals & Source Metadata */}
      <div className="space-y-2 py-3 border-y border-black/[0.08] text-xs">
        <div className="flex items-start gap-2">
          <MapPin className="w-3.5 h-3.5 text-transit-secondary shrink-0 mt-0.5" aria-hidden />
          <div>
            <span className="text-transit-secondary">Terminals: </span>
            <span className="font-medium text-transit-text">
              {route.terminals
                ? `${route.terminals[0]} ↔ ${route.terminals[1]}`
                : 'Not specified'}
            </span>
          </div>
        </div>

        <div className="flex items-start gap-2">
          <Database className="w-3.5 h-3.5 text-transit-secondary shrink-0 mt-0.5" aria-hidden />
          <div>
            <span className="text-transit-secondary">Source: </span>
            <span className="font-medium text-transit-text">
              {route.source}
              {route.lastVerified ? ` · Verified ${route.lastVerified}` : ''}
            </span>
          </div>
        </div>

        {route.notes && (
          <p className="text-transit-secondary pt-1 leading-relaxed">
            {route.notes}
          </p>
        )}

        {route.warnings && route.warnings.length > 0 && (
          <div className="flex items-start gap-2 pt-1.5 text-amber-800 bg-amber-50/80 border border-amber-200/80 rounded-control px-2.5 py-2">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" aria-hidden />
            <div>
              <span className="font-medium">Route data not fully checked</span>
              <span className="text-amber-700 block text-[11px] mt-0.5">
                {route.warnings[0]}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Fare Section & Interactive Segment Calculator */}
      <FareCalculator
        route={route}
        boardKm={boardKm}
        alightKm={alightKm}
        onChangeBoardKm={onChangeBoardKm}
        onChangeAlightKm={onChangeAlightKm}
        onResetSegment={onResetSegment}
        tapStep={tapStep}
      />
    </div>
  );
}
