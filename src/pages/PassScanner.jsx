import { useContext, useEffect, useRef, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import jsQR from 'jsqr';
import { AuthContext } from '../context/AuthContext';
import { Feedback, PageHeader, StatusBadge } from '../components/Common';
import { passRejection, readPassCode } from '../lib/passReference';
import { requiresAnotherManager } from '../lib/visitLifecycle';
import { formatStamp } from '../lib/time';
import { visitErrorMessage } from '../lib/errors';
import { changeVisitStatus, readVisitFromServer } from '../services/visitActions';

function decode(source, width, height, canvas) {
  const scale = Math.min(1, 1200 / Math.max(width, height));
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  const frame = context.getImageData(0, 0, canvas.width, canvas.height);
  return jsQR(frame.data, frame.width, frame.height)?.data;
}

export default function PassScanner() {
  const { user } = useContext(AuthContext);
  const { base, role, demo, now } = useOutletContext();
  const video = useRef(null);
  const operation = useRef(null);
  const busyRef = useRef(false);
  const [camera, setCamera] = useState(false);
  const [reference, setReference] = useState('');
  const [visit, setVisit] = useState(null);
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState(null);

  useEffect(() => {
    if (!camera) return;
    let active = true;
    let stream;
    let timer;
    const element = video.current;
    const canvas = document.createElement('canvas');
    async function start() {
      try {
        const media = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } } });
        if (!active) {
          media.getTracks().forEach(track => track.stop());
          return;
        }
        stream = media;
        element.srcObject = stream;
        await element.play();
        if (!active) return;
        timer = setInterval(() => {
          if (!element.videoWidth) return;
          const value = decode(element, element.videoWidth, element.videoHeight, canvas);
          if (!value) return;
          clearInterval(timer);
          setReference(value);
          setVisit(null);
          setMessage({ kind: 'info', text: 'QR code captured. Select Validate pass to check the current visit.' });
          setCamera(false);
        }, 250);
      } catch {
        if (active) {
          setMessage({ kind: 'error', text: 'Camera unavailable. Upload a QR image or enter the visit reference.' });
          setCamera(false);
        }
      }
    }
    void start();
    return () => {
      active = false;
      clearInterval(timer);
      stream?.getTracks().forEach(track => track.stop());
    };
  }, [camera]);

  async function upload(event) {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file || busyRef.current) return;
    setCamera(false);
    setVisit(null);
    setReference('');
    busyRef.current = true;
    setBusy('image');
    let bitmap;
    try {
      if (file.size > 12_000_000) throw Error('Image too large');
      bitmap = await createImageBitmap(file);
      const value = decode(bitmap, bitmap.width, bitmap.height, document.createElement('canvas'));
      if (!value) throw Error('No QR code');
      setReference(value);
      setMessage({ kind: 'info', text: 'QR code captured. Select Validate pass to check the current visit.' });
    } catch {
      setMessage({ kind: 'error', text: 'Could not read a QR code from that image. Try a smaller, clear PNG or JPEG.' });
    } finally {
      bitmap?.close();
      busyRef.current = false;
      setBusy('');
    }
  }

  async function validate(event) {
    event.preventDefault();
    if (busyRef.current) return;
    setCamera(false);
    setVisit(null);
    const id = readPassCode(reference, demo);
    if (!id) {
      setMessage({ kind: 'error', text: 'Enter a valid visit reference or scan a pass for this workspace.' });
      return;
    }
    busyRef.current = true;
    setBusy('validate');
    setMessage(null);
    try {
      const record = await readVisitFromServer(id, demo);
      const rejection = passRejection(record);
      if (rejection) setMessage({ kind: 'error', text: rejection });
      else if (requiresAnotherManager(record, user.uid, demo)) {
        setMessage({ kind: 'error', text: 'Another manager must check you in.' });
      } else {
        setVisit(record);
        if (operation.current?.id !== id) operation.current = { id, key: crypto.randomUUID() };
      }
    } catch (error) {
      setMessage({ kind: 'error', text: error.code === 'permission-denied' ? 'No accessible visit matches this pass.' : visitErrorMessage(error) });
    } finally {
      busyRef.current = false;
      setBusy('');
    }
  }

  async function checkIn() {
    if (busyRef.current || !visit) return;
    busyRef.current = true;
    setBusy('check-in');
    setMessage(null);
    try {
      await changeVisitStatus(visit, 'checked_in', user, role, '', operation.current.key, demo);
      setMessage({ kind: 'success', text: 'Visitor checked in.' });
      setVisit(null);
      setReference('');
    } catch (error) {
      if (['accessflow/stale-visit', 'permission-denied', 'accessflow/invalid-pass'].includes(error.code)) setVisit(null);
      setMessage({ kind: 'error', text: visitErrorMessage(error) });
    } finally {
      busyRef.current = false;
      setBusy('');
    }
  }

  const rejection = visit && passRejection(visit, now.getTime());
  return <>
    <PageHeader title="Validate visitor pass" description="Scan the QR code or enter the visit reference to look up the current approval in Firestore."
      action={<Link className="button secondary" to={base + '/visits'}>Manage visits</Link>} />
    <section className="form-panel">
      <form className="request-form" onSubmit={validate}>
        <div className="action-buttons">
          <button type="button" className="button secondary" disabled={Boolean(busy)} onClick={() => setCamera(value => !value)}>
            {camera ? 'Stop camera' : 'Start camera'}
          </button>
        </div>
        {camera && <video className="pass-camera" ref={video} playsInline muted aria-label="QR camera preview" />}
        <label>Upload QR image<input type="file" accept="image/png,image/jpeg,image/webp" disabled={Boolean(busy)} onChange={upload} /></label>
        <label>Visit reference or QR code<input value={reference} maxLength={64} disabled={Boolean(busy)} required onChange={event => {
          setReference(event.target.value); setVisit(null); setMessage(null);
        }} /></label>
        <div><button className="button primary" disabled={Boolean(busy)}>{busy === 'validate' ? 'Validating…' : 'Validate pass'}</button></div>
        {message && <Feedback kind={message.kind}>{message.text}</Feedback>}
      </form>
    </section>
    {visit && <section className="record-panel insight-content">
      <h2>{visit.visitorName}</h2>
      <p>{visit.host} · {formatStamp(visit.scheduledAt)} IST</p>
      <div><StatusBadge status={visit.status} /></div>
      {rejection && <Feedback>{rejection}</Feedback>}
      <div><button className="button primary" type="button" disabled={Boolean(busy || rejection)} onClick={checkIn}>
        {busy === 'check-in' ? 'Checking in…' : 'Confirm check-in'}
      </button></div>
    </section>}
  </>;
}
