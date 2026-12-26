import { useContext, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowRight, X } from 'lucide-react';
import { VisitsContext } from '../context/VisitsContext';
import { AuthContext } from '../context/AuthContext';
import { approvalEvents } from '../lib/approvalEvents';
import { canShowPass } from '../lib/visitViews';
import { SuccessMark } from './Motion';
import { VisitorPass } from './VisitorPass';

export function ApprovalNotice({ role, demo }) {
  const { visits, fromCache, loading, error } = useContext(VisitsContext);
  const { user } = useContext(AuthContext);
  const previous = useRef(null);
  const seen = useRef(new Set());
  const [queue, setQueue] = useState([]);
  const [passId, setPassId] = useState(null);
  const reduced = useReducedMotion();
  useEffect(() => {
    if (role !== 'visitor') return;
    const events = approvalEvents(previous.current, visits, { fromCache, loading, error });
    previous.current = events.baseline;
    const fresh = events.approved.filter(id => {
      const key = `accessflow-approval:${user.uid}:${demo ? 'demo' : 'live'}:${id}`;
      if (seen.current.has(key)) return false;
      seen.current.add(key);
      try {
        if (sessionStorage.getItem(key)) return false;
        sessionStorage.setItem(key, 'seen');
      } catch { /* In-memory deduplication remains available. */ }
      return true;
    });
    if (fresh.length) setQueue(current => [...current, ...fresh]);
  }, [visits, fromCache, loading, error, role, user.uid, demo]);
  const visit = visits.find(item => queue.includes(item.id) && canShowPass(item, fromCache));
  return <>
    <AnimatePresence>{visit && <motion.section key={visit.id} className="approval-notice" aria-label="Visit approval"
      initial={reduced ? false : { opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: .4 }}>
      <SuccessMark /><div role="status"><h2>Your visit has been approved.</h2><p>{visit.host} is expecting you. Next: present your digital pass at reception.</p></div>
      <div className="approval-actions"><button type="button" className="button primary" onClick={() => setPassId(visit.id)}>Open your pass<ArrowRight size={15} /></button>
        <button type="button" className="button secondary" aria-label="Dismiss approval notification" onClick={() => setQueue(current => current.filter(id => id !== visit.id))}><X size={16} /></button></div>
    </motion.section>}</AnimatePresence>
    {passId && <VisitorPass visit={visits.find(item => item.id === passId)} fromCache={fromCache} demo={demo} onClose={() => setPassId(null)} />}
  </>;
}
