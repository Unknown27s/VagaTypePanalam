'use client';

import { useEffect } from 'react';

export default function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
    let stopped = false;
    let observer: PerformanceObserver | undefined;
    void navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready).then(({ active }) => {
      if (stopped || !active) return;
      active.postMessage({ type: 'CACHE_PUBLIC_PAGE', url: location.href });
      // Some chunks are loaded before the new worker takes control.
      observer = new PerformanceObserver((list) => {
        const urls = list.getEntries().map((entry) => new URL(entry.name))
          .filter((url) => url.origin === location.origin && /^\/(?:_next\/static|icons|badges|logo-theme|data)\//.test(url.pathname))
          .map((url) => url.href);
        if (urls.length) active.postMessage({ type: 'CACHE_PUBLIC_ASSETS', urls });
      });
      observer.observe({ type: 'resource', buffered: true });
    }).catch((error) => console.error('Could not enable offline practice:', error));

    const offlineLink = (event: MouseEvent) => {
      if (navigator.onLine || event.defaultPrevented || event.button !== 0
        || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
      if (!(link instanceof HTMLAnchorElement) || link.target || link.hasAttribute('download')) return;
      const url = new URL(link.href);
      if (url.origin !== location.origin || url.hash) return;
      event.preventDefault();
      location.assign(url.href);
    };
    document.addEventListener('click', offlineLink, true);
    return () => {
      stopped = true;
      observer?.disconnect();
      document.removeEventListener('click', offlineLink, true);
    };
  }, []);
  return null;
}
