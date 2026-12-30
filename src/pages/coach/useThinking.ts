import { useEffect, useEffectEvent, useRef, useState } from 'react';

/**
 * Cronômetro de quem está pensando. `left` é o que resta em ms, ou null com o relógio parado;
 * `turn` muda a cada vez. O estado só muda quando o segundo vira, para a tela não redesenhar à toa.
 */
export function useThinking(left: number | null, turn: string, onOut: () => void) {
  const start = useRef<number | null>(null);
  const [seconds, setSeconds] = useState<number | null>(null);
  const out = useEffectEvent(onOut);

  const elapsed = () => (start.current === null ? 0 : performance.now() - start.current);

  useEffect(() => {
    if (left === null) return;
    start.current = performance.now();
    const tick = () => {
      const rest = left - elapsed();
      if (rest <= 0) out();
      else setSeconds(Math.floor(rest / 1000));
    };
    tick();
    const timer = setInterval(tick, 100);
    return () => {
      clearInterval(timer);
      start.current = null;
      setSeconds(null);
    };
  }, [left, turn]);

  /** Tempo pensado até agora, e recomeça a contar. */
  const take = () => {
    const ms = elapsed();
    if (start.current !== null) start.current = performance.now();
    return ms;
  };
  return { seconds, elapsed, take };
}
