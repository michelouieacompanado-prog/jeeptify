'use client';

import { useEffect } from 'react';

export function ServiceWorkerRegister() {
  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      'serviceWorker' in navigator &&
      (window.location.protocol === 'https:' ||
        window.location.hostname === 'localhost')
    ) {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        // Ignore registration failures in dev/private contexts
      });
    }
  }, []);

  return null;
}
