import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import { Link } from 'react-router-dom';
import { STORE_CONFIG } from '../../config/store';
import { useStore } from '../../context/StoreContext';
import { ForwardArrowRtlIcon } from '../icons/Icons';

const CANVAS_ASPECT = 600 / 1140; // Exact 10/19 shadow-baked WebP canvas aspect ratio
const SLOT_COUNT = 8; // Two complete 4-case sets so wraps occur >500px off-screen
const SLOT_INDICES = [0, 1, 2, 3, 4, 5, 6, 7];
const HOVER_LEAVE_GRACE_MS = 90;
const DRAG_LOCK_PX = 6;
const MAX_RELEASE_VX = 2600;
const VELOCITY_WINDOW_MS = 100;
const HOLD_STILL_MS = 85;
const GENTLE_RELEASE_VX = 180;
const MAX_DRAG_TILT_DEG = 4.2;

function computeMetrics(vw, stageH) {
  const isWide = vw >= 768;
  if (isWide) {
    const slotH = Math.round(Math.max(380, Math.min(stageH * 0.85, 730)));
    const slotW = Math.round(slotH * CANVAS_ASPECT);
    const baseStride = Math.round(slotW * 1.09);
    const stride = Math.max(baseStride, Math.ceil((vw + slotW * 2.2) / SLOT_COUNT));
    return {
      vw,
      stageH,
      isWide: true,
      slotW,
      slotH,
      stride,
      speedPxPerSec: Math.round(stride * 0.2),
      minScale: 0.79,
      arcDrop: 24,
      centerLift: 0,
      minOpacity: 0.95,
      focusRadius: Math.max(stride * 2.05, vw * 0.46),
    };
  }

  const slotH = Math.round(Math.max(310, Math.min(stageH * 0.85, vw * 1.28)));
  const slotW = Math.round(slotH * CANVAS_ASPECT);
  const baseStride = Math.round(slotW * 0.94);
  const stride = Math.max(baseStride, Math.ceil((vw + slotW * 2.2) / SLOT_COUNT));
  return {
    vw,
    stageH,
    isWide: false,
    slotW,
    slotH,
    stride,
    speedPxPerSec: Math.round(stride * 0.21),
    minScale: 0.81,
    arcDrop: 16,
    centerLift: 2,
    minOpacity: 0.96,
    focusRadius: Math.max(stride * 1.32, vw * 0.58),
  };
}

function getInitialMetrics() {
  if (typeof window === 'undefined') {
    return computeMetrics(1440, 700);
  }
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const estStageH = vw >= 1024 ? Math.max(440, vh - 196) : Math.max(280, vh - 196);
  return computeMetrics(vw, estStageH);
}

function createIdleDragState() {
  return {
    mode: 'idle', // 'idle' | 'pending' | 'dragging' | 'aborted'
    pointerId: null,
    pointerType: 'mouse',
    startX: 0,
    startY: 0,
    lastX: 0,
    lastMoveTime: 0,
    grabbedSlot: null,
    samples: [],
  };
}

/**
 * "موكب غلاف" — Continuous Edge-to-Edge Case Promenade on Unified Logo Gold (`--hero-stage-bg: #FECE05`):
 * - Full first-screen (`100svh` minus chrome) solid Logo Gold stage with a crisp 3px Brand-Black
 *   transition into `--paper` below.
 * - Eight non-overlapping upright slots (2×4 belt) glide perpetually right-to-left using bounded
 *   modular phase `[0, 1)` and GPU-only `transform` + `opacity` updates through a center-peaked
 *   scale-and-elevation arc.
 * - Pointer drag-to-scroll (mouse + touch) lets visitors grab and scrub the belt 1:1 in either
 *   direction with seamless wraparound, velocity-coupled lift/tilt/shadow-bloom on the grabbed
 *   case, natural release momentum that blends back into continuous auto-motion with zero jump,
 *   vertical scroll safety on phones (`touch-action: pan-y` + axis-intent lock), and click-vs-drag
 *   isolation so drags never trigger `<Link>` navigation.
 * - Each case remains a real `<Link to="/products/:slug">` button with desktop hover/focus pause
 *   coexistence and reduced-motion drag browsing.
 */
export function ContinuousCaseHero() {
  const { showcaseCases, phoneSelection, selectedModel, categoryCounts } = useStore();
  const prefersReducedMotion = useReducedMotion();

  const hasSelectedModel = phoneSelection.status === 'selected' && Boolean(selectedModel);
  const compatibleCount = categoryCounts?.all ?? 0;
  const primaryCtaLabel =
    hasSelectedModel && compatibleCount > 0 ? `شوف ${compatibleCount} جراب` : 'شوف الجرابات';

  const sectionRef = useRef(null);
  const stageRef = useRef(null);
  const slotRefs = useRef([]);
  const bobRefs = useRef([]);

  const initialMetrics = useRef(null);
  if (!initialMetrics.current) {
    initialMetrics.current = getInitialMetrics();
  }

  const metricsRef = useRef(initialMetrics.current);
  const [slotSize, setSlotSize] = useState(() => ({
    w: initialMetrics.current.slotW,
    h: initialMetrics.current.slotH,
  }));

  const phaseRef = useRef(0);
  const hasReducedInitRef = useRef(false);
  const hasUserDraggedRef = useRef(false);
  const rafRef = useRef(null);
  const lastTimeRef = useRef(null);
  const rateRef = useRef(1);
  const targetRateRef = useRef(1);
  const inertiaVxRef = useRef(0);
  const grabTiltDegRef = useRef(0);
  const hoveredSlotRef = useRef(null);
  const focusedSlotRef = useRef(null);
  const hoverLeaveTimerRef = useRef(null);
  const focusCenterTargetRef = useRef(null);
  const dragRef = useRef(createIdleDragState());
  const suppressClickRef = useRef(false);
  const suppressClickTimerRef = useRef(null);
  const suppressHoverUntilMoveRef = useRef(null);
  const syncLoopRef = useRef(null);

  const isTabVisibleRef = useRef(
    typeof document === 'undefined' ? true : document.visibilityState === 'visible'
  );
  const isInViewRef = useRef(true);

  const syncActiveDom = useCallback(() => {
    const isDragging = dragRef.current.mode === 'dragging';
    const grabbedSlot = isDragging ? dragRef.current.grabbedSlot : null;
    const activeSlot = isDragging
      ? null
      : hoveredSlotRef.current !== null
        ? hoveredSlotRef.current
        : focusedSlotRef.current;

    const stageEl = stageRef.current;
    if (stageEl) {
      stageEl.dataset.hasActive = activeSlot !== null ? 'true' : 'false';
      stageEl.dataset.dragging = isDragging ? 'true' : 'false';
      stageEl.dataset.hasGrabbed = grabbedSlot !== null ? 'true' : 'false';
    }
    for (let i = 0; i < SLOT_COUNT; i++) {
      const el = slotRefs.current[i];
      if (!el) continue;
      el.dataset.active = activeSlot === i ? 'true' : 'false';
      el.dataset.grabbed = grabbedSlot === i ? 'true' : 'false';
    }
  }, []);

  const applyFrame = useCallback((phase) => {
    const m = metricsRef.current;
    const cx = m.vw * 0.5;
    const totalSpan = SLOT_COUNT * m.stride;
    const halfSpan = totalSpan * 0.5;

    for (let i = 0; i < SLOT_COUNT; i++) {
      const el = slotRefs.current[i];
      if (!el) continue;

      const rawX = i * m.stride - phase * totalSpan;
      const wrappedX = ((((rawX + halfSpan) % totalSpan) + totalSpan) % totalSpan) - halfSpan;
      const u = Math.min(1, Math.abs(wrappedX) / m.focusRadius);
      const bell = 0.5 * (1 + Math.cos(Math.PI * u));

      const scale = m.minScale + (1 - m.minScale) * bell;
      const y = (1 - bell) * m.arcDrop - m.centerLift;
      const opacity = m.minOpacity + (1 - m.minOpacity) * Math.pow(bell, 0.6);
      const x = cx + wrappedX - m.slotW * 0.5;

      el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0px) scale(${scale.toFixed(4)})`;
      el.style.opacity = opacity.toFixed(3);
    }
  }, []);

  const clearBobTransforms = useCallback(() => {
    grabTiltDegRef.current = 0;
    for (let i = 0; i < SLOT_COUNT; i++) {
      const bobEl = bobRefs.current[i];
      if (bobEl && bobEl.style.transform) {
        bobEl.style.transform = '';
      }
    }
  }, []);

  // Measure actual stage dimensions before first browser paint (`CLS === 0`) and on resize
  useLayoutEffect(() => {
    const stageEl = stageRef.current;
    if (!stageEl) return undefined;

    const syncMetrics = () => {
      const vw = stageEl.clientWidth || window.innerWidth;
      const stageH = stageEl.clientHeight || 400;
      const next = computeMetrics(vw, stageH);
      metricsRef.current = next;

      setSlotSize((prev) =>
        prev.w === next.slotW && prev.h === next.slotH ? prev : { w: next.slotW, h: next.slotH }
      );

      for (let i = 0; i < SLOT_COUNT; i++) {
        const el = slotRefs.current[i];
        if (!el) continue;
        el.style.width = `${next.slotW}px`;
        el.style.height = `${next.slotH}px`;
        el.style.marginTop = `${-(next.slotH * 0.5).toFixed(1)}px`;
      }

      if (prefersReducedMotion && !hasUserDraggedRef.current && !hasReducedInitRef.current) {
        phaseRef.current = next.isWide ? 0.0625 : 0;
        hasReducedInitRef.current = true;
      }
      applyFrame(phaseRef.current);
    };

    syncMetrics();
    const ro = new ResizeObserver(syncMetrics);
    ro.observe(stageEl);
    return () => ro.disconnect();
  }, [applyFrame, prefersReducedMotion]);

  // Continuous bounded-phase rAF loop with unified momentum blend, hover/focus pause, and reduced-motion drag coast
  useEffect(() => {
    const sectionEl = sectionRef.current;
    if (!sectionEl) return undefined;

    const setRunningAttr = (running) => {
      sectionEl.dataset.showcaseRunning = running ? 'true' : 'false';
    };

    const stopLoop = () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      lastTimeRef.current = null;
      setRunningAttr(false);
    };

    const shouldRun = () => {
      if (!isTabVisibleRef.current || !isInViewRef.current) return false;
      if (!prefersReducedMotion) return true;
      return dragRef.current.mode === 'dragging' || inertiaVxRef.current !== 0;
    };

    const tick = (now) => {
      if (!shouldRun()) {
        stopLoop();
        return;
      }

      if (lastTimeRef.current !== null) {
        const dtSec = Math.min(0.05, Math.max(0, (now - lastTimeRef.current) / 1000));

        if (dragRef.current.mode === 'dragging') {
          // Relax grabbed-case tilt gently toward 0 if the pointer holds still mid-drag
          const grabbedSlot = dragRef.current.grabbedSlot;
          if (
            !prefersReducedMotion &&
            grabbedSlot !== null &&
            now - dragRef.current.lastMoveTime > 40
          ) {
            grabTiltDegRef.current *= Math.exp(-dtSec * 14);
            if (Math.abs(grabTiltDegRef.current) < 0.04) grabTiltDegRef.current = 0;
            const bobEl = bobRefs.current[grabbedSlot];
            if (bobEl) {
              bobEl.style.transform = `rotate(${grabTiltDegRef.current.toFixed(2)}deg)`;
            }
          }
        } else if (focusCenterTargetRef.current !== null) {
          let diff = focusCenterTargetRef.current - phaseRef.current;
          if (diff > 0.5) diff -= 1;
          if (diff < -0.5) diff += 1;
          if (Math.abs(diff) < 0.0005) {
            phaseRef.current = ((focusCenterTargetRef.current % 1) + 1) % 1;
            focusCenterTargetRef.current = null;
            rateRef.current = 0;
          } else {
            const step = diff * Math.min(1, 1 - Math.exp(-dtSec * 9));
            phaseRef.current = (((phaseRef.current + step) % 1) + 1) % 1;
          }
          applyFrame(phaseRef.current);
        } else {
          if (inertiaVxRef.current !== 0) {
            const decayRate = prefersReducedMotion ? 7.5 : 3.8;
            inertiaVxRef.current *= Math.exp(-dtSec * decayRate);
            if (Math.abs(inertiaVxRef.current) < 2) {
              inertiaVxRef.current = 0;
            }
          }

          if (prefersReducedMotion) {
            rateRef.current = 0;
          } else {
            const target = targetRateRef.current;
            if (target === 0) {
              rateRef.current *= Math.exp(-dtSec * 8.5);
              if (rateRef.current < 0.002) rateRef.current = 0;
            } else {
              const rampSpeed = inertiaVxRef.current !== 0 ? 3.2 : 5.2;
              rateRef.current += (1 - rateRef.current) * (1 - Math.exp(-dtSec * rampSpeed));
              if (rateRef.current > 0.998) rateRef.current = 1;
            }
          }

          const m = metricsRef.current;
          const autoVx = prefersReducedMotion ? 0 : -m.speedPxPerSec * rateRef.current;
          const screenVx = autoVx + inertiaVxRef.current;

          if (screenVx !== 0) {
            const totalSpanPx = SLOT_COUNT * m.stride;
            if (totalSpanPx > 0) {
              phaseRef.current =
                (((phaseRef.current - (dtSec * screenVx) / totalSpanPx) % 1) + 1) % 1;
            }
            applyFrame(phaseRef.current);
          }

          if (prefersReducedMotion && inertiaVxRef.current === 0) {
            stopLoop();
            return;
          }
        }
      } else {
        applyFrame(phaseRef.current);
      }

      lastTimeRef.current = now;
      rafRef.current = window.requestAnimationFrame(tick);
    };

    const syncLoop = () => {
      if (!shouldRun()) {
        if (prefersReducedMotion && !hasUserDraggedRef.current && !hasReducedInitRef.current) {
          phaseRef.current = metricsRef.current.isWide ? 0.0625 : 0;
          hasReducedInitRef.current = true;
          applyFrame(phaseRef.current);
        }
        stopLoop();
        return;
      }
      setRunningAttr(true);
      if (rafRef.current === null) {
        lastTimeRef.current = null;
        rafRef.current = window.requestAnimationFrame(tick);
      }
    };

    syncLoopRef.current = syncLoop;

    const handleVisibility = () => {
      isTabVisibleRef.current = document.visibilityState === 'visible';
      if (!isTabVisibleRef.current && dragRef.current.mode !== 'idle') {
        dragRef.current = createIdleDragState();
        inertiaVxRef.current = 0;
        clearBobTransforms();
        syncActiveDom();
      }
      syncLoop();
    };

    let io = null;
    if (typeof IntersectionObserver !== 'undefined') {
      io = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;
          isInViewRef.current = entry.isIntersecting;
          syncLoop();
        },
        { threshold: 0 }
      );
      io.observe(sectionEl);
    }

    isTabVisibleRef.current = document.visibilityState === 'visible';
    syncLoop();
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      syncLoopRef.current = null;
      stopLoop();
      if (hoverLeaveTimerRef.current) {
        window.clearTimeout(hoverLeaveTimerRef.current);
        hoverLeaveTimerRef.current = null;
      }
      if (suppressClickTimerRef.current) {
        window.clearTimeout(suppressClickTimerRef.current);
        suppressClickTimerRef.current = null;
      }
      document.removeEventListener('visibilitychange', handleVisibility);
      if (io) io.disconnect();
    };
  }, [prefersReducedMotion, applyFrame, clearBobTransforms, syncActiveDom]);

  const clearHoverLeaveTimer = () => {
    if (hoverLeaveTimerRef.current) {
      window.clearTimeout(hoverLeaveTimerRef.current);
      hoverLeaveTimerRef.current = null;
    }
  };

  const clearSuppressClickTimer = () => {
    if (suppressClickTimerRef.current) {
      window.clearTimeout(suppressClickTimerRef.current);
      suppressClickTimerRef.current = null;
    }
  };

  const scheduleHoverRelease = () => {
    clearHoverLeaveTimer();
    hoverLeaveTimerRef.current = window.setTimeout(() => {
      hoverLeaveTimerRef.current = null;
      hoveredSlotRef.current = null;
      syncActiveDom();
      if (focusedSlotRef.current === null && dragRef.current.mode !== 'dragging') {
        targetRateRef.current = 1;
      }
    }, HOVER_LEAVE_GRACE_MS);
  };

  const getSlotAtPoint = (clientX, clientY) => {
    if (typeof document === 'undefined' || !Number.isFinite(clientX) || !Number.isFinite(clientY)) {
      return null;
    }
    const el = document.elementFromPoint(clientX, clientY);
    const linkEl = el?.closest?.('.showcase-case-link');
    if (!linkEl || !stageRef.current?.contains(linkEl)) return null;
    const raw = linkEl.dataset.slotIdx;
    const idx = raw !== undefined ? Number(raw) : NaN;
    return Number.isInteger(idx) ? idx : null;
  };

  const computeReleaseVelocity = (samples, now) => {
    if (!samples.length) return 0;
    const latest = samples[samples.length - 1];
    if (now - latest.t > HOLD_STILL_MS) return 0;

    let oldest = samples[0];
    for (let i = samples.length - 1; i >= 0; i--) {
      if (latest.t - samples[i].t <= VELOCITY_WINDOW_MS) {
        oldest = samples[i];
      } else {
        break;
      }
    }

    const dtMs = latest.t - oldest.t;
    if (dtMs < 6) return 0;

    const rawVx = ((latest.x - oldest.x) / dtMs) * 1000;
    return Math.max(-MAX_RELEASE_VX, Math.min(MAX_RELEASE_VX, rawVx));
  };

  const finishDrag = (e, cancelled = false) => {
    const drag = dragRef.current;
    if (drag.mode === 'idle') return;

    const wasDragging = drag.mode === 'dragging';
    const pointerType = drag.pointerType;
    const pointerId = drag.pointerId;
    const samples = drag.samples;

    dragRef.current = createIdleDragState();

    const stageEl = stageRef.current;
    if (wasDragging && stageEl && pointerId !== null) {
      try {
        if (stageEl.hasPointerCapture?.(pointerId)) {
          stageEl.releasePointerCapture(pointerId);
        }
      } catch {
        // Ignore if capture was already released by browser
      }
    }

    if (!wasDragging) return;

    clearBobTransforms();

    const now = performance.now();
    const releaseVx = cancelled ? 0 : computeReleaseVelocity(samples, now);

    // Suppress the synthetic click that follows pointerup on the grabbed <Link>
    suppressClickRef.current = true;
    clearSuppressClickTimer();
    suppressClickTimerRef.current = window.setTimeout(() => {
      suppressClickRef.current = false;
      suppressClickTimerRef.current = null;
    }, 120);

    clearHoverLeaveTimer();

    if (!cancelled && pointerType === 'mouse' && e) {
      const hitSlot = getSlotAtPoint(e.clientX, e.clientY);
      if (hitSlot !== null && Math.abs(releaseVx) <= GENTLE_RELEASE_VX) {
        suppressHoverUntilMoveRef.current = null;
        hoveredSlotRef.current = hitSlot;
        targetRateRef.current = 0;
        inertiaVxRef.current = releaseVx * 0.35;
      } else {
        suppressHoverUntilMoveRef.current =
          Math.abs(releaseVx) > GENTLE_RELEASE_VX ? { x: e.clientX, y: e.clientY } : null;
        hoveredSlotRef.current = null;
        targetRateRef.current = focusedSlotRef.current === null ? 1 : 0;
        inertiaVxRef.current = releaseVx;
      }
    } else {
      suppressHoverUntilMoveRef.current = null;
      hoveredSlotRef.current = null;
      targetRateRef.current = focusedSlotRef.current === null ? 1 : 0;
      inertiaVxRef.current = releaseVx;
    }

    rateRef.current = 0;
    syncActiveDom();
    if (syncLoopRef.current) {
      syncLoopRef.current();
    }
  };

  const handleStagePointerDown = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    // A new pointerdown always ends any prior click-suppression or post-fling hover guard
    suppressClickRef.current = false;
    suppressHoverUntilMoveRef.current = null;
    clearSuppressClickTimer();

    const slotWrapper = e.target?.closest?.('[data-showcase-slot]');
    const rawIdx = slotWrapper?.dataset?.showcaseSlot;
    const parsedIdx = rawIdx !== undefined ? Number(rawIdx) : NaN;
    const grabbedSlot = Number.isInteger(parsedIdx) ? parsedIdx : null;

    const now = performance.now();
    dragRef.current = {
      mode: 'pending',
      pointerId: e.pointerId,
      pointerType: e.pointerType || 'mouse',
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastMoveTime: now,
      grabbedSlot,
      samples: [{ x: e.clientX, t: now }],
    };
  };

  const handleStagePointerMove = (e) => {
    const drag = dragRef.current;

    // Re-enable desktop hover once the user intentionally moves the mouse after a fling
    if (
      drag.mode === 'idle' &&
      e.pointerType === 'mouse' &&
      suppressHoverUntilMoveRef.current !== null
    ) {
      const origin = suppressHoverUntilMoveRef.current;
      if (Math.hypot(e.clientX - origin.x, e.clientY - origin.y) > 4) {
        suppressHoverUntilMoveRef.current = null;
        const hitSlot = getSlotAtPoint(e.clientX, e.clientY);
        if (hitSlot !== null) {
          clearHoverLeaveTimer();
          hoveredSlotRef.current = hitSlot;
          focusCenterTargetRef.current = null;
          targetRateRef.current = 0;
          syncActiveDom();
        }
      }
      return;
    }

    if (drag.mode === 'idle' || drag.mode === 'aborted') return;
    if (drag.pointerId !== e.pointerId) return;

    const now = performance.now();

    if (drag.mode === 'pending') {
      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
      const absDx = Math.abs(dx);
      const absDy = Math.abs(dy);

      // Vertical scroll intent: abort horizontal drag immediately so mobile scroll is never trapped
      if (absDy >= DRAG_LOCK_PX && absDy >= absDx) {
        drag.mode = 'aborted';
        return;
      }

      if (absDx < DRAG_LOCK_PX || absDx <= absDy * 1.1) {
        return;
      }

      // Horizontal drag intent confirmed — engage 1:1 scrub
      drag.mode = 'dragging';
      hasUserDraggedRef.current = true;
      suppressClickRef.current = true;
      clearHoverLeaveTimer();
      hoveredSlotRef.current = null;
      focusedSlotRef.current = null;
      focusCenterTargetRef.current = null;
      rateRef.current = 0;
      inertiaVxRef.current = 0;

      const stageEl = stageRef.current;
      if (stageEl) {
        try {
          stageEl.setPointerCapture(e.pointerId);
        } catch {
          // Ignore on synthetic environments that don't track pointerId
        }
      }

      syncActiveDom();
      if (syncLoopRef.current) {
        syncLoopRef.current();
      }
    }

    const stepDx = e.clientX - drag.lastX;
    const dtMs = Math.max(1, now - drag.lastMoveTime);
    drag.lastX = e.clientX;
    drag.lastMoveTime = now;

    drag.samples.push({ x: e.clientX, t: now });
    while (drag.samples.length > 2 && now - drag.samples[0].t > VELOCITY_WINDOW_MS + 40) {
      drag.samples.shift();
    }

    const totalSpanPx = SLOT_COUNT * metricsRef.current.stride;
    if (totalSpanPx > 0 && stepDx !== 0) {
      phaseRef.current = (((phaseRef.current - stepDx / totalSpanPx) % 1) + 1) % 1;
      applyFrame(phaseRef.current);
    }

    if (!prefersReducedMotion && drag.grabbedSlot !== null) {
      const instVx = (stepDx / dtMs) * 1000;
      const targetTilt = Math.max(
        -MAX_DRAG_TILT_DEG,
        Math.min(MAX_DRAG_TILT_DEG, instVx * 0.004)
      );
      grabTiltDegRef.current += (targetTilt - grabTiltDegRef.current) * 0.35;
      const bobEl = bobRefs.current[drag.grabbedSlot];
      if (bobEl) {
        bobEl.style.transform = `rotate(${grabTiltDegRef.current.toFixed(2)}deg)`;
      }
    }
  };

  const handleStagePointerUp = (e) => {
    if (dragRef.current.pointerId !== e.pointerId) return;
    finishDrag(e, false);
  };

  const handleStagePointerCancel = (e) => {
    if (dragRef.current.pointerId !== e.pointerId) return;
    finishDrag(e, true);
  };

  const handleStageClickCapture = (e) => {
    if (suppressClickRef.current) {
      e.preventDefault();
      e.stopPropagation();
      suppressClickRef.current = false;
      clearSuppressClickTimer();
    }
  };

  const handleCasePointerEnter = (slotIdx, e) => {
    if (e.pointerType !== 'mouse') return;
    if (dragRef.current.mode === 'dragging') return;
    if (suppressHoverUntilMoveRef.current !== null || Math.abs(inertiaVxRef.current) > 25) return;
    clearHoverLeaveTimer();
    hoveredSlotRef.current = slotIdx;
    focusCenterTargetRef.current = null;
    targetRateRef.current = 0;
    syncActiveDom();
  };

  const handleCasePointerLeave = (slotIdx, e) => {
    if (e.pointerType !== 'mouse') return;
    if (dragRef.current.mode === 'dragging') return;
    if (hoveredSlotRef.current === slotIdx) {
      scheduleHoverRelease();
    }
  };

  const handleStagePointerLeave = (e) => {
    if (e.pointerType !== 'mouse') return;
    suppressHoverUntilMoveRef.current = null;
    if (dragRef.current.mode === 'dragging') return;
    if (hoveredSlotRef.current !== null) {
      scheduleHoverRelease();
    }
  };

  const handleCaseFocus = (slotIdx) => {
    clearHoverLeaveTimer();
    focusedSlotRef.current = slotIdx;
    targetRateRef.current = 0;
    inertiaVxRef.current = 0;
    syncActiveDom();

    const m = metricsRef.current;
    const totalSpan = SLOT_COUNT * m.stride;
    const halfSpan = totalSpan * 0.5;
    const rawX = slotIdx * m.stride - phaseRef.current * totalSpan;
    const wrappedX = ((((rawX + halfSpan) % totalSpan) + totalSpan) % totalSpan) - halfSpan;
    if (Math.abs(wrappedX) > m.vw * 0.36) {
      const targetPhase = (slotIdx / SLOT_COUNT) % 1;
      if (prefersReducedMotion) {
        phaseRef.current = targetPhase;
        applyFrame(targetPhase);
      } else {
        focusCenterTargetRef.current = targetPhase;
      }
    }
  };

  const handleCaseBlur = (slotIdx) => {
    if (focusedSlotRef.current === slotIdx) {
      focusedSlotRef.current = null;
      focusCenterTargetRef.current = null;
      syncActiveDom();
      if (hoveredSlotRef.current === null && dragRef.current.mode !== 'dragging') {
        targetRateRef.current = 1;
      }
    }
  };

  if (!showcaseCases.length) return null;

  return (
    <section
      ref={sectionRef}
      aria-label="عرض جرابات غلاف"
      data-showcase-running={prefersReducedMotion ? 'false' : 'true'}
      className="showcase-hero flex flex-col"
    >
      <h1 tabIndex={-1} className="sr-only outline-none">
        غلاف — جرابات موبايل مطبوعة بمقاس موبايلك
      </h1>

      {/* EDGE-TO-EDGE CONTINUOUS DRAGGABLE PROMENADE ON UNIFIED LOGO GOLD */}
      <div
        ref={stageRef}
        dir="ltr"
        data-has-active="false"
        data-dragging="false"
        data-has-grabbed="false"
        onPointerDown={handleStagePointerDown}
        onPointerMove={handleStagePointerMove}
        onPointerUp={handleStagePointerUp}
        onPointerCancel={handleStagePointerCancel}
        onPointerLeave={handleStagePointerLeave}
        onClickCapture={handleStageClickCapture}
        onDragStart={(e) => e.preventDefault()}
        style={{ touchAction: 'pan-y' }}
        className="showcase-stage relative flex-1 w-full overflow-x-clip overflow-y-visible select-none"
      >
        {SLOT_INDICES.map((slotIdx) => {
          const edition = showcaseCases[slotIdx % showcaseCases.length];
          const isPrimary = slotIdx < showcaseCases.length;
          const isInitialFocal = slotIdx === 0 || slotIdx === 1 || slotIdx === SLOT_COUNT - 1;

          return (
            <div
              key={slotIdx}
              ref={(el) => {
                slotRefs.current[slotIdx] = el;
              }}
              data-showcase-slot={slotIdx}
              data-active="false"
              data-grabbed="false"
              style={{
                width: slotSize.w,
                height: slotSize.h,
                marginTop: -(slotSize.h * 0.5),
                transformOrigin: 'center center',
                willChange: 'transform, opacity',
              }}
              className="pointer-events-none absolute left-0 top-1/2 select-none"
            >
              <Link
                to={`/products/${edition.productSlug}`}
                data-slot-idx={slotIdx}
                draggable={false}
                aria-label={isPrimary ? edition.name : undefined}
                aria-hidden={isPrimary ? undefined : true}
                tabIndex={isPrimary ? 0 : -1}
                onPointerEnter={(e) => handleCasePointerEnter(slotIdx, e)}
                onPointerLeave={(e) => handleCasePointerLeave(slotIdx, e)}
                onFocus={isPrimary ? () => handleCaseFocus(slotIdx) : undefined}
                onBlur={isPrimary ? () => handleCaseBlur(slotIdx) : undefined}
                className="showcase-case-link"
              >
                <div
                  ref={(el) => {
                    bobRefs.current[slotIdx] = el;
                  }}
                  className="showcase-case-bob"
                >
                  <span aria-hidden="true" className="showcase-grab-aura" />
                  <img
                    src={edition.imageUrl}
                    srcSet={`${edition.imageSmUrl} 380w, ${edition.imageUrl} 600w`}
                    sizes="(max-width: 767px) 260px, 380px"
                    alt={isPrimary ? edition.altAr : ''}
                    aria-hidden="true"
                    width={edition.width}
                    height={edition.height}
                    loading="eager"
                    fetchPriority={isInitialFocal ? 'high' : 'auto'}
                    decoding="async"
                    draggable={false}
                    style={{
                      width: '116.28%',
                      height: '111.55%',
                      left: '-8.14%',
                      top: '-3.13%',
                      maxWidth: 'none',
                    }}
                    className="pointer-events-none absolute block select-none object-contain"
                  />
                </div>

                {/* Floating Brand-Black + Gold product pill — 14:1 contrast on Logo Gold */}
                <span
                  dir="rtl"
                  aria-hidden="true"
                  className="showcase-case-pill inline-flex items-center gap-2 rounded-full border border-white/15 bg-[var(--brand-black)] px-3.5 py-1.5 text-[12.5px] font-bold text-white shadow-lg"
                >
                  <bdi dir="ltr" className="latin-title text-white">
                    {edition.name}
                  </bdi>
                  <span className="h-1 w-1 rounded-full bg-[var(--brand-yellow)]" />
                  <span className="tabular-nums text-[var(--brand-yellow)]">
                    {edition.price} {STORE_CONFIG.currencyLabel}
                  </span>
                  <ForwardArrowRtlIcon className="h-3.5 w-3.5 text-[var(--brand-yellow)]" />
                </span>
              </Link>
            </div>
          );
        })}
      </div>

      {/* STATIC BRAND-BLACK CAPSULE DOCK — 14:1 AAA contrast on Logo Gold */}
      <div className="relative z-20 flex h-[78px] sm:h-[86px] lg:h-[94px] shrink-0 items-center justify-center px-4 pb-4 sm:pb-5 lg:pb-6">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--brand-black)] p-1.5 shadow-[0_12px_28px_rgba(1,0,0,0.22)]">
          <Link
            to="/categories"
            className="inline-flex min-h-[42px] sm:min-h-[44px] items-center justify-center gap-2 rounded-full bg-[var(--brand-yellow)] px-5 sm:px-6 text-[13.5px] sm:text-[15px] font-extrabold text-[var(--brand-black)] transition-colors duration-150 hover:bg-[var(--brand-yellow-hover)] focus-visible:outline-white"
          >
            <span>{primaryCtaLabel}</span>
            <ForwardArrowRtlIcon className="h-4 w-4 shrink-0" />
          </Link>

          <Link
            to="/customize"
            className="inline-flex min-h-[42px] sm:min-h-[44px] items-center justify-center rounded-full px-4 sm:px-5 text-[13.5px] sm:text-[15px] font-bold text-white transition-colors duration-150 hover:bg-white/12 focus-visible:outline-[var(--brand-yellow)]"
          >
            <span>صمم بصورتك</span>
          </Link>
        </div>
      </div>
    </section>
  );
}
