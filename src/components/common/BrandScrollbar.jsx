import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';

const MIN_THUMB_H = 38;

/**
 * Always-colored Crimson -> Gold gradient scrollbar for phone/touch viewports
 * where mobile browsers replace CSS `::-webkit-scrollbar` with grey OS overlay bars.
 * Updates strictly via DOM refs + `translate3d` inside rAF (zero React re-renders on scroll).
 */
export function BrandScrollbar() {
  const { pathname } = useLocation();
  const railRef = useRef(null);
  const thumbRef = useRef(null);
  const metricsRef = useRef({ trackH: 0, thumbH: MIN_THUMB_H, maxScroll: 0 });
  const dragRef = useRef(null);

  useEffect(() => {
    let rafId = null;

    const sync = () => {
      rafId = null;
      const railEl = railRef.current;
      const thumbEl = thumbRef.current;
      if (!railEl || !thumbEl) return;

      const docEl = document.documentElement;
      const viewportH = window.innerHeight || docEl.clientHeight;
      const scrollH = Math.max(docEl.scrollHeight, document.body?.scrollHeight || 0);
      const maxScroll = Math.max(0, scrollH - viewportH);

      if (maxScroll <= 2) {
        railEl.dataset.scrollable = 'false';
        metricsRef.current = { trackH: 0, thumbH: MIN_THUMB_H, maxScroll: 0 };
        return;
      }

      railEl.dataset.scrollable = 'true';
      const trackH = railEl.clientHeight;
      if (trackH <= 0) return;

      const thumbH = Math.max(
        MIN_THUMB_H,
        Math.min(trackH, Math.round((viewportH / scrollH) * trackH))
      );
      const maxTravel = Math.max(0, trackH - thumbH);
      const scrollY = Math.max(0, Math.min(maxScroll, window.scrollY || docEl.scrollTop || 0));
      const thumbY = maxScroll > 0 ? (scrollY / maxScroll) * maxTravel : 0;

      metricsRef.current = { trackH, thumbH, maxScroll };
      thumbEl.style.height = `${thumbH}px`;
      thumbEl.style.transform = `translate3d(0, ${thumbY.toFixed(1)}px, 0)`;
    };

    const scheduleSync = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(sync);
    };

    scheduleSync();
    window.addEventListener('scroll', scheduleSync, { passive: true });
    window.addEventListener('resize', scheduleSync, { passive: true });

    let ro = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(scheduleSync);
      ro.observe(document.documentElement);
      if (document.body) ro.observe(document.body);
    }

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', scheduleSync);
      window.removeEventListener('resize', scheduleSync);
      if (ro) ro.disconnect();
    };
  }, [pathname]);

  const scrollToClientY = (clientY) => {
    const railEl = railRef.current;
    if (!railEl) return;
    const { trackH, thumbH, maxScroll } = metricsRef.current;
    const maxTravel = trackH - thumbH;
    if (maxTravel <= 0 || maxScroll <= 0) return;

    const rect = railEl.getBoundingClientRect();
    const y = Math.max(0, Math.min(maxTravel, clientY - rect.top - thumbH / 2));
    window.scrollTo({ top: (y / maxTravel) * maxScroll, behavior: 'auto' });
  };

  const handlePointerDown = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const railEl = railRef.current;
    if (!railEl || metricsRef.current.maxScroll <= 0) return;

    e.preventDefault();
    dragRef.current = e.pointerId;
    railEl.dataset.dragging = 'true';
    try {
      railEl.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic pointer environments
    }
    scrollToClientY(e.clientY);
  };

  const handlePointerMove = (e) => {
    if (dragRef.current !== e.pointerId) return;
    scrollToClientY(e.clientY);
  };

  const handlePointerEnd = (e) => {
    if (dragRef.current !== e.pointerId) return;
    dragRef.current = null;
    const railEl = railRef.current;
    if (railEl) {
      railEl.dataset.dragging = 'false';
      try {
        if (railEl.hasPointerCapture?.(e.pointerId)) {
          railEl.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore if capture already released
      }
    }
  };

  return (
    <div
      ref={railRef}
      dir="ltr"
      aria-hidden="true"
      data-scrollable="true"
      data-dragging="false"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      className="brand-mobile-scrollbar"
    >
      <div ref={thumbRef} className="brand-mobile-scrollbar-thumb" />
    </div>
  );
}
