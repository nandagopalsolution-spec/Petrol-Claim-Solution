import { useEffect, useRef } from 'react';

export function useSessionTimeout(
  enabled: boolean,
  timeoutMinutes: number,
  onTimeout: () => void
) {
  const timerRef = useRef<number | null>(null);
  const callbackRef = useRef(onTimeout);
  callbackRef.current = onTimeout;

  useEffect(() => {
    if (!enabled || timeoutMinutes <= 0) return;

    const ms = Math.max(1, timeoutMinutes) * 60 * 1000;

    const resetTimer = () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        callbackRef.current();
      }, ms);
    };

    const events: Array<keyof WindowEventMap> = [
      'mousedown',
      'keydown',
      'touchstart',
      'scroll',
    ];
    events.forEach((evt) => window.addEventListener(evt, resetTimer, { passive: true }));
    resetTimer();

    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      events.forEach((evt) => window.removeEventListener(evt, resetTimer));
    };
  }, [enabled, timeoutMinutes]);
}
