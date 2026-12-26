'use client';

import React, { useState, useRef, useEffect } from 'react';
import { PanelLeftClose, PanelLeftOpen, HelpCircle } from 'lucide-react';
import { Language } from '@/lib/i18n';
import { InstallAppButton } from '@/components/InstallAppButton';

export type SnapHeight = 'peek' | 'half' | 'full';

interface DraggableSheetProps {
  children: React.ReactNode;
  snap: SnapHeight;
  onSnapChange: (snap: SnapHeight) => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  lang?: Language;
  onToggleLang?: () => void;
  onOpenTips?: () => void;
}

function getSnapTranslateY(snapState: SnapHeight, windowHeight: number): number {
  switch (snapState) {
    case 'peek':  return windowHeight - 96;           // 96 px visible
    case 'half':  return windowHeight * 0.52;         // ~48% visible
    case 'full':  return Math.max(20, windowHeight * 0.1); // ~90% visible
  }
}

export function DraggableSheet({
  children,
  snap,
  onSnapChange,
  isCollapsed = false,
  onToggleCollapse,
  lang = 'en',
  onToggleLang,
  onOpenTips,
}: DraggableSheetProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [dragY, setDragY] = useState<number | null>(null);
  // Avoid SSR mismatch — start with a sensible default; real value is set client-side
  const [windowHeight, setWindowHeight] = useState(800);

  const startYRef = useRef<number>(0);
  const startTranslateYRef = useRef<number>(0);
  const sheetRef = useRef<HTMLDivElement>(null);

  // Measure the real window height on the client only
  useEffect(() => {
    const update = () => setWindowHeight(window.innerHeight);
    update();
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);

  const handlePointerDown = (e: React.PointerEvent) => {
    setIsDragging(true);
    startYRef.current = e.clientY;
    startTranslateYRef.current =
      dragY !== null ? dragY : getSnapTranslateY(snap, windowHeight);
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDragging) return;
    const deltaY = e.clientY - startYRef.current;
    const minY = 20;
    const maxY = windowHeight - 96;
    const newY = Math.max(minY, Math.min(maxY, startTranslateYRef.current + deltaY));
    setDragY(newY);
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (!isDragging) return;
    setIsDragging(false);
    (e.target as HTMLElement).releasePointerCapture(e.pointerId);

    const currentY = dragY !== null ? dragY : getSnapTranslateY(snap, windowHeight);
    setDragY(null);

    const peekY = getSnapTranslateY('peek', windowHeight);
    const halfY = getSnapTranslateY('half', windowHeight);
    const fullY = getSnapTranslateY('full', windowHeight);

    const distToPeek = Math.abs(currentY - peekY);
    const distToHalf = Math.abs(currentY - halfY);
    const distToFull = Math.abs(currentY - fullY);

    if (distToFull <= distToHalf && distToFull <= distToPeek) {
      onSnapChange('full');
    } else if (distToHalf <= distToPeek) {
      onSnapChange('half');
    } else {
      onSnapChange('peek');
    }
  };

  const translateY =
    dragY !== null ? dragY : getSnapTranslateY(snap, windowHeight);

  return (
    <>
      {/* ---- Desktop: collapsible floating left panel (≥ 768 px) ---- */}
      {isCollapsed && onToggleCollapse && (
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label="Show routes panel"
          title="Show panel"
          className="glass-pill hidden md:flex items-center gap-2 fixed top-4 left-4 z-20 h-10 px-3.5 rounded-[12px] border text-xs font-semibold text-transit-text hover:brightness-[1.03] transition-all duration-200 active:scale-95"
        >
          <PanelLeftOpen className="w-4 h-4 text-accent" aria-hidden />
          <span>Menu</span>
        </button>
      )}

      <div
        className={`glass-panel hidden md:flex flex-col fixed top-4 left-4 bottom-4 w-[380px] z-20 rounded-[20px] border overflow-hidden transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isCollapsed
            ? '-translate-x-[420px] opacity-0 pointer-events-none'
            : 'translate-x-0 opacity-100'
        }`}
      >
        {/* Subtle frosted header with brand mark and utility icons */}
        {onToggleCollapse && (
          <div className="flex items-center justify-between px-4 pt-3.5 pb-2.5 border-b border-black/[0.06] shrink-0">
            <div className="flex items-center gap-2">
              <span
                aria-hidden
                className="w-6 h-6 rounded-[7px] bg-gradient-to-br from-[#0A84FF] to-[#0058D0] shadow-[0_2px_6px_rgba(0,122,255,0.28),inset_0_1px_0_rgba(255,255,255,0.35)] flex items-center justify-center shrink-0"
              >
                <svg
                  viewBox="0 0 16 16"
                  fill="none"
                  className="w-3.5 h-3.5 text-white"
                >
                  <path
                    d="M3.5 11.5C3.5 8.5 6 8.5 8 8C10 7.5 12.5 7.5 12.5 4.5"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                  <circle cx="3.5" cy="11.5" r="1.6" fill="currentColor" />
                  <circle cx="12.5" cy="4.5" r="1.6" fill="currentColor" />
                </svg>
              </span>
              <div className="flex items-baseline gap-1.5">
                <span className="text-[14px] font-bold tracking-[-0.025em] text-transit-text">
                  Jeeptify
                </span>
                <span className="text-[11px] font-medium text-transit-secondary">
                  Iligan
                </span>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <InstallAppButton />
              {onOpenTips && (
                <button
                  type="button"
                  onClick={onOpenTips}
                  aria-label="Quick tips and keyboard shortcuts"
                  title="Quick tips"
                  className="w-7 h-7 rounded-[8px] flex items-center justify-center text-transit-secondary hover:text-transit-text hover:bg-black/[0.06] transition-colors"
                >
                  <HelpCircle className="w-3.5 h-3.5" aria-hidden />
                </button>
              )}
              {onToggleLang && (
                <button
                  type="button"
                  onClick={onToggleLang}
                  aria-label="Toggle language between English and Bisaya"
                  title="Switch language"
                  className="px-2 h-7 rounded-[8px] text-[11px] font-semibold bg-black/[0.05] hover:bg-black/[0.09] text-transit-text transition-colors"
                >
                  {lang === 'en' ? 'EN' : 'Bisaya'}
                </button>
              )}
              <button
                type="button"
                onClick={onToggleCollapse}
                aria-label="Hide routes panel"
                title="Hide panel"
                className="w-7 h-7 rounded-[8px] flex items-center justify-center text-transit-secondary hover:text-transit-text hover:bg-black/[0.06] transition-colors"
              >
                <PanelLeftClose className="w-4 h-4" aria-hidden />
              </button>
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto overflow-x-hidden px-4 py-3 apple-scrollbar">
          {children}
        </div>
      </div>

      {/* ---- Mobile: draggable bottom sheet (< 768 px) ---- */}
      <div
        ref={sheetRef}
        className={`glass-panel md:hidden fixed left-0 right-0 bottom-0 z-20 rounded-t-[22px] border-t flex flex-col will-change-transform${
          isDragging ? '' : ' transition-transform duration-200 ease-out'
        }`}
        style={{
          height: '100dvh',
          transform: `translateY(${translateY}px)`,
        }}
      >
        {/* Drag handle */}
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onKeyDown={(e) => {
            if (e.key === 'ArrowUp') {
              e.preventDefault();
              onSnapChange(snap === 'peek' ? 'half' : 'full');
            } else if (e.key === 'ArrowDown') {
              e.preventDefault();
              onSnapChange(snap === 'full' ? 'half' : 'peek');
            } else if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onSnapChange(snap === 'half' ? 'full' : snap === 'full' ? 'peek' : 'half');
            }
          }}
          className="w-full pt-3 pb-3 flex flex-col items-center justify-center cursor-grab active:cursor-grabbing touch-none select-none min-h-[44px]"
          role="button"
          tabIndex={0}
          aria-label="Resize panel (use Up/Down arrows or drag)"
        >
          <div className="w-9 h-1 rounded-full bg-[#C7C7CC]" />
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-4 safe-bottom overflow-x-hidden">
          {children}
        </div>
      </div>
    </>
  );
}
