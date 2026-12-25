'use client';

import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { X, Copy, Check, QrCode } from 'lucide-react';

interface QrShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  url: string;
}

export function QrShareModal({ isOpen, onClose, title, url }: QrShareModalProps) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen || !url) return;
    let active = true;
    QRCode.toDataURL(url, {
      width: 240,
      margin: 2,
      color: { dark: '#1C1C1E', light: '#FFFFFF' },
    })
      .then((res) => {
        if (active) setDataUrl(res);
      })
      .catch(() => {
        if (active) setDataUrl(null);
      });
    return () => {
      active = false;
    };
  }, [isOpen, url]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard errors
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-share-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xs bg-white rounded-[20px] shadow-float border border-black/[0.08] overflow-hidden flex flex-col">
        <div className="px-4 py-3 border-b border-black/[0.06] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <QrCode className="w-4 h-4 text-accent shrink-0" />
            <h2
              id="qr-share-title"
              className="font-bold text-sm text-zinc-900 truncate"
            >
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full flex items-center justify-center text-zinc-500 hover:bg-black/5 -mr-1.5"
            aria-label="Close QR dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 flex flex-col items-center gap-3 text-center">
          {dataUrl ? (
            <div className="p-3 rounded-[14px] bg-white border border-black/[0.08] shadow-subtle">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={dataUrl}
                alt={`QR code for ${title}`}
                width={200}
                height={200}
                className="block rounded-md"
              />
            </div>
          ) : (
            <div className="w-[200px] h-[200px] rounded-[14px] bg-black/[0.04] animate-pulse" />
          )}

          <p className="text-[11px] text-zinc-500 leading-snug">
            Scan with any phone camera to open this exact route or trip in
            Jeeptify. Generated offline.
          </p>

          <button
            type="button"
            onClick={handleCopy}
            className="w-full min-h-[40px] rounded-[10px] bg-accent text-white text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-accent-hover transition-colors"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5" />
                Link copied
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                Copy link
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
