import { dismissDialog } from './dismissDialog';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Printer } from 'lucide-react';
import { formatStamp } from '../lib/time';
import { canShowPass } from '../lib/visitViews';
import { Feedback, StatusBadge } from './Common';
import { createPassImage, downloadPass } from '../services/passFiles';

export function VisitorPass({ visit, fromCache, demo, onClose }) {
  const dialog = useRef(null);
  const dismiss = () => dismissDialog(dialog.current, onClose);
  const closeButton = useRef(null);
  const available = canShowPass(visit, fromCache);
  const [image, setImage] = useState('');
  const [error, setError] = useState('');
  const id = visit?.id;
  useEffect(() => {
    if (!id) return;
    let active = true;
    createPassImage(id, demo).then(url => { if (active) setImage(url); }, () => {
      if (active) setError('Could not generate the QR code. Present the visit reference at reception.');
    });
    return () => { active = false; };
  }, [id, demo]);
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
        {image && <img className="pass-qr" src={image} alt="Visitor pass QR code" width="152" height="152" />}
        {error && <Feedback>{error}</Feedback>}
        <p>Present the QR code or visit reference at reception. The manager checks the current record before entry.</p>
      </div>
    </> : <p className="pass-details" role="status">This pass is unavailable. Check your latest visit status and connection.</p>}
    <footer className="dialog-actions">
      <button ref={closeButton} className="button secondary" type="button" onClick={dismiss}>Close</button>
      {available && image && <button className="button secondary" type="button"
        onClick={() => downloadPass(visit, demo).catch(() => setError('Could not download the pass. Try printing it instead.'))}>
        <Download size={17} aria-hidden="true" />Download pass</button>}
      {available && <button className="button primary" type="button" onClick={() => window.print()}><Printer size={17} aria-hidden="true" />Print pass</button>}
    </footer>
  </dialog>, document.body);
}
