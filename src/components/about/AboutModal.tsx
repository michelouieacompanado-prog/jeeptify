'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { X, ExternalLink, ShieldCheck, AlertCircle, Flag } from 'lucide-react';

interface AboutModalProps {
  isOpen: boolean;
  onClose: () => void;
  routeCount: number;
  onOpenReport?: () => void;
}

export function AboutModal({
  isOpen,
  onClose,
  routeCount,
  onOpenReport,
}: AboutModalProps) {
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
      aria-labelledby="about-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md bg-white rounded-sheet shadow-float border border-black/[0.08] overflow-hidden flex flex-col max-h-[85vh]">
        {/* Modal Header */}
        <div className="px-5 py-3 border-b border-black/[0.06] flex items-center justify-between">
          <div>
            <h2 id="about-modal-title" className="font-bold text-base text-transit-text">
              About Jeeptify
            </h2>
            <p className="text-xs text-transit-secondary">
              Iligan City Jeepney Transit Map
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-11 h-11 rounded-full flex items-center justify-center text-transit-secondary hover:text-transit-text hover:bg-black/5 -mr-2"
            aria-label="Close dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Content */}
        <div className="p-5 space-y-4 overflow-y-auto text-xs text-transit-secondary leading-relaxed">
          {/* Coverage Status */}
          <div className="p-3 rounded-card bg-black/[0.03] border border-black/[0.06] flex items-center justify-between">
            <span className="font-medium text-transit-text">Route Coverage</span>
            <span className="font-mono tabular-nums font-semibold text-accent">
              {routeCount} of ~54 operating routes
            </span>
          </div>

          {/* Data Provenance */}
          <div className="space-y-1.5">
            <h3 className="font-semibold text-transit-text text-sm flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              Data Provenance
            </h3>
            <p>
              Route alignments are digitized from the Iligan City Public Utility
              Jeepney (PUJ) Route Directory. High-confidence routes are labeled{' '}
              <strong>Verified</strong>, while routes awaiting field checks are
              marked <strong>Unverified</strong>. Real-world jeepney routes may
              change without notice.
            </p>
          </div>

          {/* Fare Methodology */}
          <div className="space-y-1.5">
            <h3 className="font-semibold text-transit-text text-sm flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4 text-amber-500" />
              Fare Estimation Methodology
            </h3>
            <p>
              Fares are estimated per ride leg based on distance along the route
              line, with a 20% discount for Student, Senior citizen, and PWD
              passengers.
            </p>
            <p className="text-amber-800 bg-amber-50 p-2.5 rounded-control border border-amber-200">
              <strong>Notice:</strong> Current rates are unverified placeholders
              pending official LTFRB tariff confirmation. Estimate only — the
              driver&apos;s collected fare and a valid ID decide the final amount.
            </p>
          </div>

          {/* Place Search & Transfers */}
          <div className="space-y-1.5">
            <h3 className="font-semibold text-transit-text text-sm">
              Trip Search &amp; Limitations
            </h3>
            <p>
              Trip search finds direct, 1-transfer, and 2-transfer jeepney trips
              within a 200 m walking corridor. Walking distances are straight-line
              estimates. Place search is powered by <em>Photon</em> using
              OpenStreetMap contributors&apos; data; map tiles are served via
              OpenFreeMap.
            </p>
          </div>

          {/* Report a Correction & Privacy */}
          <div className="pt-2 border-t border-black/[0.06] flex items-center justify-between gap-2">
            <Link
              href="/privacy"
              className="text-xs font-medium text-transit-secondary hover:text-transit-text hover:underline min-h-[44px] inline-flex items-center"
            >
              Privacy Policy
            </Link>
            {onOpenReport ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenReport();
                }}
                className="inline-flex items-center gap-1 font-semibold text-accent hover:underline min-h-[44px]"
              >
                <Flag className="w-3.5 h-3.5" />
                Report a correction
              </button>
            ) : (
              <a
                href="mailto:corrections@jeeptify.local?subject=Jeeptify%20Route%20Correction"
                className="inline-flex items-center gap-1 font-semibold text-accent hover:underline min-h-[44px]"
              >
                Report a correction <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
