'use client';

import React, { useEffect } from 'react';
import {
  X,
  HelpCircle,
  MapPin,
  GitCompareArrows,
  Navigation,
  Keyboard,
} from 'lucide-react';

interface QuickTipsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function QuickTipsModal({ isOpen, onClose }: QuickTipsModalProps) {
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
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-tips-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md bg-white rounded-[18px] shadow-float border border-black/[0.08] overflow-hidden flex flex-col max-h-[85vh]">
        <div className="px-5 py-3.5 border-b border-black/[0.06] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-4 h-4 text-accent" />
            <h2
              id="quick-tips-title"
              className="font-bold text-base text-transit-text"
            >
              Quick Tips &amp; Shortcuts
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-full flex items-center justify-center text-transit-secondary hover:text-transit-text hover:bg-black/5 -mr-2"
            aria-label="Close tips"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3.5 text-xs text-transit-secondary overflow-y-auto leading-relaxed">
          <div className="flex items-start gap-2.5">
            <MapPin className="w-4 h-4 text-accent shrink-0 mt-0.5" />
            <div>
              <strong className="text-transit-text block">
                Tap any road: &ldquo;What passes here?&rdquo;
              </strong>
              Tap anywhere on the map to list every jeepney passing within 300 m,
              or click blue <span className="font-mono font-semibold">⇄</span>{' '}
              transfer dots along a route.
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <GitCompareArrows className="w-4 h-4 text-accent shrink-0 mt-0.5" />
            <div>
              <strong className="text-transit-text block">
                Compare two routes &amp; hover preview
              </strong>
              Hover over routes in the list to preview them on desktop, or open a
              route and use <em>Compare with route</em> to see shared roads in
              alternating stripes.
            </div>
          </div>

          <div className="flex items-start gap-2.5">
            <Navigation className="w-4 h-4 text-accent shrink-0 mt-0.5" />
            <div>
              <strong className="text-transit-text block">
                Live Ride Mode, Sukli Helper &amp; Offline PNG
              </strong>
              Inside any trip result, start <em>Ride Mode</em> for a 250 m
              drop-off vibration alert, calculate exact change with{' '}
              <em>Sukli helper</em>, or save the trip card to your gallery.
            </div>
          </div>

          <div className="pt-2.5 border-t border-black/[0.06] space-y-2">
            <div className="flex items-center gap-1.5 font-semibold text-transit-text">
              <Keyboard className="w-3.5 h-3.5 text-transit-secondary" />
              Desktop keyboard shortcuts
            </div>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="flex items-center justify-between px-2.5 py-1.5 rounded-[8px] bg-black/[0.04]">
                <span>Focus search</span>
                <kbd className="font-mono font-semibold text-transit-text">
                  / or Ctrl+K
                </kbd>
              </div>
              <div className="flex items-center justify-between px-2.5 py-1.5 rounded-[8px] bg-black/[0.04]">
                <span>Hide / show panel</span>
                <kbd className="font-mono font-semibold text-transit-text">
                  M
                </kbd>
              </div>
              <div className="flex items-center justify-between px-2.5 py-1.5 rounded-[8px] bg-black/[0.04]">
                <span>Close modal / card</span>
                <kbd className="font-mono font-semibold text-transit-text">
                  Esc
                </kbd>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
