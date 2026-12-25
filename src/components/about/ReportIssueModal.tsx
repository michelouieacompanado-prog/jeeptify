'use client';

import React, { useState, useEffect } from 'react';
import { X, Mail, Copy, Check, Flag } from 'lucide-react';

interface ReportIssueModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultRouteCode?: string | null;
}

const ISSUE_TYPES = [
  'Wrong route alignment',
  'Fare changed',
  'Missing landmark',
  'Route suspended / renamed',
  'Other',
] as const;

export function ReportIssueModal({
  isOpen,
  onClose,
  defaultRouteCode = null,
}: ReportIssueModalProps) {
  const [routeCode, setRouteCode] = useState(defaultRouteCode ?? '');
  const [issueType, setIssueType] = useState<string>(ISSUE_TYPES[0]);
  const [details, setDetails] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setRouteCode(defaultRouteCode ?? '');
      setDetails('');
      setCopied(false);
    }
  }, [isOpen, defaultRouteCode]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const targetLabel = routeCode.trim()
    ? `Route ${routeCode.trim().toUpperCase()}`
    : 'General';
  const pageUrl =
    typeof window !== 'undefined' ? window.location.href : 'https://jeeptify';
  const subject = `Jeeptify Correction: ${targetLabel} — ${issueType}`;
  const body = [
    `Route: ${targetLabel}`,
    `Issue: ${issueType}`,
    `Page: ${pageUrl}`,
    '',
    'Details:',
    details.trim() || '(describe what changed or where the line/fare differs)',
  ].join('\n');

  const mailtoHref = `mailto:corrections@jeeptify.local?subject=${encodeURIComponent(
    subject
  )}&body=${encodeURIComponent(body)}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(`${subject}\n\n${body}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard errors
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-issue-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md bg-white rounded-[18px] shadow-float border border-black/[0.08] overflow-hidden flex flex-col max-h-[88vh]">
        <div className="px-5 py-3.5 border-b border-black/[0.06] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Flag className="w-4 h-4 text-accent" />
            <h2
              id="report-issue-title"
              className="font-bold text-base text-transit-text"
            >
              Report a Route or Fare Issue
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-full flex items-center justify-center text-transit-secondary hover:text-transit-text hover:bg-black/5 -mr-2"
            aria-label="Close report dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3.5 text-xs overflow-y-auto">
          <div className="space-y-1">
            <label
              htmlFor="report-route-code"
              className="font-medium text-transit-text block"
            >
              Route code (optional)
            </label>
            <input
              id="report-route-code"
              type="text"
              value={routeCode}
              onChange={(e) => setRouteCode(e.target.value)}
              placeholder="e.g. 6C, 7A, or leave blank"
              className="w-full h-10 px-3 rounded-[10px] border border-black/[0.12] bg-white text-sm text-transit-text focus:border-accent focus:outline-none"
            />
          </div>

          <div className="space-y-1">
            <label
              htmlFor="report-issue-type"
              className="font-medium text-transit-text block"
            >
              Issue type
            </label>
            <select
              id="report-issue-type"
              value={issueType}
              onChange={(e) => setIssueType(e.target.value)}
              className="w-full h-10 px-3 rounded-[10px] border border-black/[0.12] bg-white text-sm text-transit-text focus:border-accent focus:outline-none"
            >
              {ISSUE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="report-details"
              className="font-medium text-transit-text block"
            >
              What should be corrected?
            </label>
            <textarea
              id="report-details"
              rows={3}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="e.g. 6C now turns at Aguinaldo St. or student fare is ₱13..."
              className="w-full p-3 rounded-[10px] border border-black/[0.12] bg-white text-sm text-transit-text focus:border-accent focus:outline-none resize-none"
            />
          </div>

          <div className="flex gap-2 pt-1">
            <a
              href={mailtoHref}
              className="flex-1 min-h-[42px] rounded-[10px] bg-accent text-white font-semibold flex items-center justify-center gap-1.5 hover:bg-accent-hover transition-colors"
            >
              <Mail className="w-4 h-4" />
              Open Email Draft
            </a>
            <button
              type="button"
              onClick={handleCopy}
              className="px-3.5 min-h-[42px] rounded-[10px] border border-black/[0.1] bg-black/[0.03] hover:bg-black/[0.06] text-transit-text font-medium flex items-center gap-1.5 transition-colors"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-emerald-600" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  Copy
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
