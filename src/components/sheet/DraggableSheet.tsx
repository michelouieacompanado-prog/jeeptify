'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  PanelLeftClose,
  PanelLeftOpen,
  HelpCircle,
  ChevronUp,
  ChevronDown,
} from 'lucide-react';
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

const PEEK_VISIBLE_PX = 118;

function getSnapTranslateY(snapState: SnapHeight, viewportHeight: number): number {
  switch (snapState) {
    case 'peek':
      return Math.max(120, viewportHeight - PEEK_VISIBLE_PX);
    case 'half':
      return Math.round(viewportHeight * 0.48);
    case 'full':
      return Math.max(16, Math.round(viewportHeight * 0.08));
  }
}

function resolveNextSnap(
  startSnap: SnapHeight,
  startY: number,
  currentY: number,
  velocityPxPerMs: number,
  viewportHeight: number
): SnapHeight {
  const deltaY = currentY - startY;

  // Strong fast flick jumps straight to top or bottom
  if (velocityPxPerMs <= -0.9) return 'full';
  if (velocityPxPerMs >= 0.9) return 'peek';

  // Quick flick or modest 42px drag steps one level in the swipe direction
  if (velocityPxPerMs <= -0.28 || deltaY <= -42) {
    if (startSnap === 'peek') return 'half';
    return 'full';
  }
  if (velocityPxPerMs >= 0.28 || deltaY >= 42) {
    if (startSnap === 'full') return 'half';
    return 'peek';
  }

  // Otherwise snap to nearest anchor
  const peekY = getSnapTranslateY('peek', viewportHeight);
  const halfY = getSnapTranslateY('half', viewportHeight);
  const fullY = getSnapTranslateY('full', viewportHeight);

  const distToFull = Math.abs(currentY - fullY);
  const distToHalf = Math.abs(currentY - halfY);
  const distToPeek = Math.abs(currentY - peekY);

  if (distToFull <= distToHalf && distToFull <= distToPeek) return 'full';
  if (distToHalf <= distToPeek) return 'half';
  return 'peek';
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
  // Avoid SSR mismatch — real viewport height is measured on client mount
  const [windowHeight, setWindowHeight] = useState(800);

  const sheetRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const isDraggingRef = useRef(false);
  const startPointerYRef = useRef(0);
  const startTranslateYRef = useRef(0);
  const dragYRef = useRef<number | null>(null);
  const lastYRef = useRef(0);
  const lastTimeRef = useRef(0);
  const velocityRef = useRef(0);
  const snapRef = useRef<SnapHeight>(snap);
  const heightRef = useRef(windowHeight);

  snapRef.current = snap;
  heightRef.current = windowHeight;

  // Measure real dynamic viewport height (matches 100dvh on Android/iOS browsers)
  useEffect(() => {
    const update = () => {
      const h =
        sheetRef.current?.clientHeight ||
        window.visualViewport?.height ||
        window.innerHeight;
      if (h > 0) setWindowHeight(h);
    };
    update();
    window.addEventListener('resize', update);
    window.visualViewport?.addEventListener('resize', update);
    return () => {
      window.removeEventListener('resize', update);
      window.visualViewport?.removeEventListener('resize', update);
    };
  }, []);

  const clampDragY = useCallback((rawY: number, vh: number): number => {
    const minY = getSnapTranslateY('full', vh);
    const maxY = getSnapTranslateY('peek', vh);
    // Gentle rubber-band past the bounds so dragging feels natural
    if (rawY < minY) return minY - Math.min(24, (minY - rawY) * 0.25);
    if (rawY > maxY) return maxY + Math.min(24, (rawY - maxY) * 0.25);
    return rawY;
  }, []);

  const beginDrag = useCallback((clientY: number) => {
    const vh = heightRef.current;
    const baseY =
      dragYRef.current !== null
        ? dragYRef.current
        : getSnapTranslateY(snapRef.current, vh);
    isDraggingRef.current = true;
    setIsDragging(true);
    startPointerYRef.current = clientY;
    startTranslateYRef.current = baseY;
    dragYRef.current = baseY;
    lastYRef.current = clientY;
    lastTimeRef.current = performance.now();
    velocityRef.current = 0;
  }, []);

  const moveDrag = useCallback(
    (clientY: number) => {
      if (!isDraggingRef.current) return;
      const now = performance.now();
      const dt = Math.max(1, now - lastTimeRef.current);
      const instantV = (clientY - lastYRef.current) / dt;
      // Smooth velocity slightly to prevent jitter spikes on release
      velocityRef.current = velocityRef.current * 0.4 + instantV * 0.6;
      lastYRef.current = clientY;
      lastTimeRef.current = now;

      const deltaY = clientY - startPointerYRef.current;
      const nextY = clampDragY(
        startTranslateYRef.current + deltaY,
        heightRef.current
      );
      dragYRef.current = nextY;
      setDragY(nextY);
    },
    [clampDragY]
  );

  const finishDrag = useCallback(
    (allowTapToggle: boolean) => {
      if (!isDraggingRef.current) return;
      isDraggingRef.current = false;
      setIsDragging(false);

      const vh = heightRef.current;
      const startSnap = snapRef.current;
      const startY = startTranslateYRef.current;
      const currentY = dragYRef.current ?? startY;
      const movedPx = Math.abs(currentY - startY);

      dragYRef.current = null;
      setDragY(null);

      // Gentle tap on drag bar toggles panel smoothly
      if (allowTapToggle && movedPx < 8) {
        if (startSnap === 'peek') onSnapChange('half');
        else if (startSnap === 'half') onSnapChange('full');
        else onSnapChange('half');
        return;
      }

      const nextSnap = resolveNextSnap(
        startSnap,
        startY,
        currentY,
        velocityRef.current,
        vh
      );
      onSnapChange(nextSnap);
    },
    [onSnapChange]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Ignore clicks on interactive buttons inside the mobile header
    if ((e.target as HTMLElement).closest('button, a, input, select')) return;
    beginDrag(e.clientY);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if capture is unsupported
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;
    moveDrag(e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
    finishDrag(true);
  };

  const handlePointerCancel = () => {
    if (!isDraggingRef.current) return;
    finishDrag(false);
  };

  // Allow natural mobile swipe-down on the list body when scrolled to top (scrollTop === 0),
  // and swipe-up anywhere on the sheet body when minimized in peek mode.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    let touchStartX = 0;
    let touchStartY = 0;
    let pullingSheet = false;

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
      pullingSheet = false;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const cx = e.touches[0].clientX;
      const cy = e.touches[0].clientY;
      const dx = cx - touchStartX;
      const dy = cy - touchStartY;

      if (!pullingSheet) {
        if (Math.abs(dy) < 10 || Math.abs(dy) < Math.abs(dx)) return;
        const atTop = el.scrollTop <= 0;
        const shouldPullDown = atTop && dy > 0 && snapRef.current !== 'peek';
        const shouldPullUpFromPeek = snapRef.current === 'peek' && dy < 0;
        if (shouldPullDown || shouldPullUpFromPeek) {
          pullingSheet = true;
          beginDrag(cy);
        }
      }

      if (pullingSheet) {
        e.preventDefault();
        moveDrag(cy);
      }
    };

    const onTouchEnd = () => {
      if (pullingSheet) {
        pullingSheet = false;
        finishDrag(false);
      }
    };

    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchEnd, { passive: true });

    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [beginDrag, moveDrag, finishDrag]);

  const settledTranslateY = getSnapTranslateY(snap, windowHeight);
  const translateY = dragY !== null ? dragY : settledTranslateY;

  const handleStepUp = () => {
    onSnapChange(snap === 'peek' ? 'half' : 'full');
  };

  const handleStepDown = () => {
    onSnapChange(snap === 'full' ? 'half' : 'peek');
  };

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
        {/* Subtle frosted header with brand mark and crisp utility buttons */}
        {onToggleCollapse && (
          <div className="flex items-center justify-between px-4 pt-3.5 pb-2.5 bg-white/45 border-b border-black/[0.08] shrink-0">
            <div className="flex items-center gap-2">
              <span
                aria-hidden
                className="w-6 h-6 rounded-[7px] bg-gradient-to-br from-[#0A84FF] to-[#0058D0] shadow-[0_2px_6px_rgba(0,122,255,0.32),inset_0_1px_0_rgba(255,255,255,0.35)] flex items-center justify-center shrink-0"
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
                <span className="text-[11px] font-semibold text-transit-secondary">
                  Iligan
                </span>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <InstallAppButton />
              {onOpenTips && (
                <button
                  type="button"
                  onClick={onOpenTips}
                  aria-label="Quick tips and keyboard shortcuts"
                  title="Quick tips"
                  className="glass-card w-7 h-7 rounded-[8px] border flex items-center justify-center text-transit-text hover:text-accent transition-colors"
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
                  className="glass-card px-2 h-7 rounded-[8px] border text-[11px] font-semibold text-transit-text hover:text-accent transition-colors"
                >
                  {lang === 'en' ? 'EN' : 'Bisaya'}
                </button>
              )}
              <button
                type="button"
                onClick={onToggleCollapse}
                aria-label="Hide routes panel"
                title="Hide panel"
                className="glass-card w-7 h-7 rounded-[8px] border flex items-center justify-center text-transit-text hover:text-accent transition-colors"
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

      {/* ---- Mobile: smooth draggable bottom sheet (< 768 px) ---- */}
      <div
        ref={sheetRef}
        className={`glass-panel md:hidden fixed left-0 right-0 bottom-0 z-20 rounded-t-[22px] border-t flex flex-col will-change-transform${
          isDragging
            ? ''
            : ' transition-transform duration-[250ms] ease-[cubic-bezier(0.22,1,0.36,1)]'
        }`}
        style={{
          height: '100dvh',
          transform: `translateY(${translateY}px)`,
        }}
      >
        {/* Wide touch-friendly drag bar + quick height controls */}
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerCancel}
          onKeyDown={(e) => {
            if (e.key === 'ArrowUp') {
              e.preventDefault();
              handleStepUp();
            } else if (e.key === 'ArrowDown') {
              e.preventDefault();
              handleStepDown();
            } else if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onSnapChange(
                snap === 'half' ? 'full' : snap === 'full' ? 'peek' : 'half'
              );
            }
          }}
          className="w-full pt-2.5 pb-2 px-4 flex flex-col gap-2 cursor-grab active:cursor-grabbing touch-none select-none shrink-0"
          role="button"
          tabIndex={0}
          aria-label="Drag or tap to resize panel"
        >
          {/* Centered grab pill */}
          <div className="w-11 h-1.5 rounded-full bg-black/25 mx-auto" />

          {/* Compact mobile header row inside drag zone */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span
                aria-hidden
                className="w-5 h-5 rounded-[6px] bg-gradient-to-br from-[#0A84FF] to-[#0058D0] shadow-[0_1px_4px_rgba(0,122,255,0.3)] flex items-center justify-center shrink-0"
              >
                <svg
                  viewBox="0 0 16 16"
                  fill="none"
                  className="w-3 h-3 text-white"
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
              <span className="text-[13px] font-bold tracking-[-0.02em] text-transit-text">
                Jeeptify
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              {onToggleLang && (
                <button
                  type="button"
                  onClick={onToggleLang}
                  aria-label="Switch language"
                  className="glass-card px-2 h-7 rounded-[8px] border text-[11px] font-semibold text-transit-text active:scale-95 transition"
                >
                  {lang === 'en' ? 'EN' : 'Bisaya'}
                </button>
              )}
              {onOpenTips && (
                <button
                  type="button"
                  onClick={onOpenTips}
                  aria-label="Quick tips"
                  className="glass-card w-7 h-7 rounded-[8px] border flex items-center justify-center text-transit-text active:scale-95 transition"
                >
                  <HelpCircle className="w-3.5 h-3.5" aria-hidden />
                </button>
              )}

              {/* One-tap Up / Down panel height buttons */}
              <div className="glass-card inline-flex items-center rounded-[8px] border overflow-hidden divide-x divide-black/[0.08]">
                <button
                  type="button"
                  onClick={handleStepDown}
                  disabled={snap === 'peek'}
                  aria-label="Lower panel"
                  title="Lower panel"
                  className="w-7 h-7 flex items-center justify-center text-transit-text disabled:opacity-35 active:bg-black/[0.08] transition"
                >
                  <ChevronDown className="w-4 h-4" aria-hidden />
                </button>
                <button
                  type="button"
                  onClick={handleStepUp}
                  disabled={snap === 'full'}
                  aria-label="Raise panel"
                  title="Raise panel"
                  className="w-7 h-7 flex items-center justify-center text-transit-text disabled:opacity-35 active:bg-black/[0.08] transition"
                >
                  <ChevronUp className="w-4 h-4" aria-hidden />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Scrollable Content — bottom padding matches visible sheet height so last items never clip */}
        <div
          ref={scrollRef}
          className="flex-1 overflow-y-auto overscroll-y-contain px-4 overflow-x-hidden"
          style={{
            paddingBottom: `${Math.max(48, Math.round(settledTranslateY) + 32)}px`,
          }}
        >
          {children}
        </div>
      </div>
    </>
  );
}
