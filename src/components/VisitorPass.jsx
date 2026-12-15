import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Printer } from 'lucide-react';
import { formatStamp } from '../lib/time';
import { canShowPass } from '../lib/visitViews';
import { StatusBadge } from './Common';

export function VisitorPass({ visit, fromCache, onClose }) {
  const dialog = useRef(null);
  const closeButton = useRef(null);
  const available = canShowPass(visit, fromCache);
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    closeButton.current.focus();
    return () => element.close();
  }, []);

  return createPortal(<dialog ref={dialog} className="visit-dialog visitor-pass" aria-labelledby="pass-title"
    onCancel={event => { event.preventDefault(); onClose(); }}>
    <header><p>AccessFlow</p><h2 id="pass-title">Visitor pass</h2></header>
    {available ? <>
      <div className="pass-details">
        <StatusBadge status={visit.status} />
        <dl>
          <div><dt>Visitor</dt><dd>{visit.visitorName}</dd></div>
          <div><dt>Host</dt><dd>{visit.host}</dd></div>
          <div><dt>Scheduled (IST)</dt><dd>{formatStamp(visit.scheduledAt)}</dd></div>
          <div><dt>Pass reference</dt><dd><code>{visit.id}</code></dd></div>
        </dl>
        <p>Present this reference at reception. Security verifies your record before entry.</p>
      </div>
    </> : <p className="pass-details" role="status">This pass is unavailable. Check your latest visit status and connection.</p>}
    <footer className="dialog-actions">
      <button ref={closeButton} className="button secondary" type="button" onClick={onClose}>Close</button>
      {available && <button className="button primary" type="button" onClick={() => window.print()}><Printer size={17} aria-hidden="true" />Print pass</button>}
    </footer>
  </dialog>, document.body);
}
