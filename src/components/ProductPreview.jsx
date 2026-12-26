import { useState } from 'react';
import { ArrowRight, Check, Clock3, DoorOpen, LayoutDashboard, ShieldCheck } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { SuccessMark, ease } from './Motion';

export function ProductPreview() {
  const [manager, setManager] = useState(true);
  const [approved, setApproved] = useState(false);
  const reduced = useReducedMotion();
  return <figure className="product-preview">
    <figcaption><span><span className="preview-dot" />PRODUCT WALKTHROUGH</span><span>Illustrative preview</span></figcaption>
    <div className="preview-switch" role="group" aria-label="Dashboard preview">
      {[true, false].map(value => <button key={String(value)} type="button" aria-pressed={manager === value} onClick={() => setManager(value)}>
        {value ? <LayoutDashboard size={15} /> : <DoorOpen size={15} />}{value ? 'Manager workspace' : 'Visitor workspace'}</button>)}
    </div>
    <div className="preview-workspace">
      <div className="preview-heading"><div><span className="eyebrow">{manager ? 'RECEPTION / OVERVIEW' : 'YOUR VISIT / OVERVIEW'}</span>
        <h3>{manager ? 'A clear view of every arrival.' : 'You’re expected.'}</h3></div><ShieldCheck size={24} /></div>
      <div className="preview-record"><span className="preview-avatar">AL</span><div><strong>Alex Lee</strong><span>Visiting the design team</span></div>
        <span className={`status-badge status-${approved ? 'approved' : 'pending'}`}><span />{approved ? 'Approved' : 'Pending'}</span></div>
      <div className="preview-journey"><span className="done"><Check size={14} />Requested</span><i /><span className={approved ? 'done' : ''}>{approved ? <Check size={14} /> : <Clock3 size={14} />}Review</span><i /><span className={approved ? 'done' : ''}><DoorOpen size={14} />Arrival</span></div>
      <AnimatePresence mode="wait">
        <motion.div key={String(approved) + manager} className="preview-decision" initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: .24, ease }}>
          {approved ? <><SuccessMark /><div><strong>{manager ? 'Ready to welcome.' : 'Your visit has been approved.'}</strong><p>{manager ? 'The visitor can now open their digital pass.' : 'Your next step: show your pass at reception.'}</p></div></> : <><div className="preview-review-icon"><ShieldCheck size={25} /></div><div><strong>{manager ? 'One thoughtful decision.' : 'Your request is with reception.'}</strong><p>{manager ? 'Approve a request. Keep everyone in the loop.' : 'A confirmed decision appears here in real time.'}</p></div></>}
        </motion.div>
      </AnimatePresence>
      <button type="button" className={`button ${approved ? 'secondary' : 'primary'} full-width`} onClick={() => setApproved(!approved)}>
        {approved ? 'Reset walkthrough' : 'Preview an approval'}<ArrowRight size={16} /></button>
      <p className="preview-disclaimer">Sample visit · this walkthrough does not create or approve a real visit.</p>
    </div>
    <div className="preview-caption"><span><ShieldCheck size={14} />Permission-aware by design</span><span>01 — 03</span></div>
  </figure>;
}
