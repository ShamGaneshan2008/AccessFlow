import { useEffect, useRef } from 'react';
import { animate, motion, useReducedMotion } from 'motion/react';

export const timing = { micro: .16, navigation: .24, page: .32, success: .55, pass: .6 };
export const ease = [.22, 1, .36, 1];

export function Reveal({ children, className, delay = 0 }) {
  const reduced = useReducedMotion();
  return <motion.div className={className} initial={reduced ? false : { opacity: 0, y: 16 }}
    whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: .12 }}
    transition={{ duration: timing.page, ease, delay }}>{children}</motion.div>;
}

export function AnimatedNumber({ value }) {
  const element = useRef(null);
  const previous = useRef(value);
  const reduced = useReducedMotion();
  useEffect(() => {
    if (value == null || reduced || previous.current == null) {
      if (element.current) element.current.textContent = value ?? '—';
      previous.current = value;
      return;
    }
    const control = animate(previous.current, value, { duration: timing.page, ease,
      onUpdate: number => { if (element.current) element.current.textContent = Math.round(number).toLocaleString(); },
    });
    previous.current = value;
    return () => control.stop();
  }, [value, reduced]);
  return <strong><span className="sr-only">{value == null ? 'Not available' : `Count: ${value}`}</span><span aria-hidden="true" ref={element}>{value ?? '—'}</span></strong>;
}

export function SuccessMark() {
  const reduced = useReducedMotion();
  return <span className="success-mark" aria-hidden="true">
    <motion.span className="success-ring" initial={reduced ? false : { scale: .65, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }} transition={{ duration: timing.success, ease }} />
    <svg viewBox="0 0 48 48" fill="none"><motion.path d="m14 24 7 7 14-15" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round"
      initial={{ pathLength: reduced ? 1 : 0 }} animate={{ pathLength: 1 }} transition={{ duration: .4, delay: reduced ? 0 : .1 }} /></svg>
  </span>;
}
