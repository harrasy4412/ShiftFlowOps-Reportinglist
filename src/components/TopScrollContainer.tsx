import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

interface TopScrollContainerProps {
  children: React.ReactNode;
  className?: string;
}

export const TopScrollContainer: React.FC<TopScrollContainerProps> = ({
  children,
  className = '',
}) => {
  const topRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const syncLockRef = useRef<'top' | 'body' | null>(null);
  const rafRef = useRef<number | null>(null);

  const [metrics, setMetrics] = useState<{ needsScroll: boolean; scrollWidth: number }>({
    needsScroll: false,
    scrollWidth: 0,
  });

  const measure = useCallback(() => {
    const bodyEl = bodyRef.current;
    if (!bodyEl) return;
    const sw = bodyEl.scrollWidth;
    const cw = bodyEl.clientWidth;
    const nextNeeds = sw > cw + 1;
    setMetrics((prev) => {
      if (prev.needsScroll === nextNeeds && Math.abs(prev.scrollWidth - sw) <= 1) {
        return prev;
      }
      return { needsScroll: nextNeeds, scrollWidth: sw };
    });
    if (topRef.current && Math.abs(topRef.current.scrollLeft - bodyEl.scrollLeft) > 1) {
      topRef.current.scrollLeft = bodyEl.scrollLeft;
    }
  }, []);

  useLayoutEffect(() => {
    measure();
  }, [measure, children]);

  useEffect(() => {
    const bodyEl = bodyRef.current;
    if (!bodyEl) return;

    const ro = new ResizeObserver(() => measure());
    ro.observe(bodyEl);
    if (bodyEl.firstElementChild) {
      ro.observe(bodyEl.firstElementChild);
    }

    const mo = new MutationObserver(() => {
      measure();
    });
    mo.observe(bodyEl, { childList: true, subtree: true, attributes: true });

    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener('resize', measure);
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, [measure]);

  const releaseLock = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
    }
    rafRef.current = requestAnimationFrame(() => {
      syncLockRef.current = null;
      rafRef.current = null;
    });
  };

  const handleTopScroll = () => {
    if (syncLockRef.current === 'body') return;
    const topEl = topRef.current;
    const bodyEl = bodyRef.current;
    if (!topEl || !bodyEl) return;
    syncLockRef.current = 'top';
    bodyEl.scrollLeft = topEl.scrollLeft;
    releaseLock();
  };

  const handleBodyScroll = () => {
    if (syncLockRef.current === 'top') return;
    const topEl = topRef.current;
    const bodyEl = bodyRef.current;
    if (!topEl || !bodyEl) return;
    syncLockRef.current = 'body';
    topEl.scrollLeft = bodyEl.scrollLeft;
    releaseLock();
  };

  return (
    <div className={className}>
      <div
        ref={topRef}
        onScroll={handleTopScroll}
        aria-label="Horizontal table scroll"
        className={
          metrics.needsScroll
            ? 'top-scrollbar-strip overflow-x-auto overflow-y-hidden border-b border-slate-200 bg-slate-50/90'
            : 'h-0 overflow-hidden'
        }
      >
        <div style={{ width: `${metrics.scrollWidth}px`, height: '1px' }} />
      </div>
      <div ref={bodyRef} onScroll={handleBodyScroll} className="table-scroll-body">
        {children}
      </div>
    </div>
  );
};
