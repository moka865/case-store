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
    let baseline = { width: 0, scrollH: 0, thumbH: MIN_THUMB_H };
    let appliedThumbH = -1;
    let prevScrollY = null;
    let prevThumbY = null;

    const getViewportH = (docEl) => {
      const vv = window.visualViewport;
      if (vv && Math.abs((vv.scale || 1) - 1) < 0.01 && vv.height > 0) {
        return Math.round(vv.height);
      }
      return window.innerHeight || docEl.clientHeight;
    };

    const sync = () => {
      rafId = null;
      const railEl = railRef.current;
      const thumbEl = thumbRef.current;
      if (!railEl || !thumbEl) return;

      const docEl = document.documentElement;
      const viewportH = getViewportH(docEl);
      const scrollH = Math.max(docEl.scrollHeight, document.body?.scrollHeight || 0);
      const maxScroll = Math.max(0, scrollH - viewportH);

      if (maxScroll <= 2) {
        railEl.dataset.scrollable = 'false';
        metricsRef.current = { trackH: 0, thumbH: MIN_THUMB_H, maxScroll: 0 };
        prevScrollY = 0;
        prevThumbY = 0;
        return;
      }

      railEl.dataset.scrollable = 'true';
      const trackH = railEl.clientHeight;
      if (trackH <= 0) return;

      // Recompute thumb height only on initial mount, width/orientation change, or real document height change
      // so mobile browser toolbar retraction never stretches or jumps the thumb mid-scroll.
      const width = window.innerWidth;
      const widthChanged = baseline.width !== width;
      if (widthChanged) {
        prevScrollY = null;
        prevThumbY = null;
      }
      if (
        widthChanged ||
        Math.abs(scrollH - baseline.scrollH) > 2 ||
        appliedThumbH < 0
      ) {
        const nextThumbH = Math.max(
          MIN_THUMB_H,
          Math.min(trackH, Math.round((viewportH / scrollH) * trackH))
        );
        baseline = { width, scrollH, thumbH: nextThumbH };
      }

      const thumbH = Math.min(trackH, baseline.thumbH);
      const maxTravel = Math.max(0, trackH - thumbH);
      const rawScrollY = window.scrollY || docEl.scrollTop || 0;
      const scrollY = Math.max(0, Math.min(maxScroll, rawScrollY));

      let thumbY = maxScroll > 0 ? (scrollY / maxScroll) * maxTravel : 0;

      // Keep thumb motion strictly monotonic with scroll direction during mobile toolbar transitions
      if (dragRef.current === null && prevScrollY !== null && prevThumbY !== null) {
        if (scrollY <= 0) {
          thumbY = 0;
        } else if (scrollY >= maxScroll - 1) {
          thumbY = maxTravel;
        } else if (scrollY > prevScrollY && thumbY < prevThumbY) {
          thumbY = Math.min(maxTravel, prevThumbY);
        } else if (scrollY < prevScrollY && thumbY > prevThumbY) {
          thumbY = Math.max(0, prevThumbY);
        } else if (scrollY === prevScrollY) {
          thumbY = Math.max(0, Math.min(maxTravel, prevThumbY));
        }
      }

      prevScrollY = scrollY;
      prevThumbY = thumbY;
      metricsRef.current = { trackH, thumbH, maxScroll };

      if (appliedThumbH !== thumbH) {
        appliedThumbH = thumbH;
        thumbEl.style.height = `${thumbH}px`;
      }
      thumbEl.style.transform = `translate3d(0, ${thumbY.toFixed(1)}px, 0)`;
    };

    const scheduleSync = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(sync);
    };

    scheduleSync();
    window.addEventListener('scroll', scheduleSync, { passive: true });
    window.addEventListener('resize', scheduleSync, { passive: true });
    window.visualViewport?.addEventListener('resize', scheduleSync, { passive: true });

    let ro = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(scheduleSync);
      ro.observe(document.documentElement);
      if (document.body) ro.observe(document.body);
      if (railRef.current) ro.observe(railRef.current);
    }

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', scheduleSync);
      window.removeEventListener('resize', scheduleSync);
      window.visualViewport?.removeEventListener('resize', scheduleSync);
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
