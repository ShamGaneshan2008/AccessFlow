import { formatStamp } from '../lib/time';
import { statusLabels } from '../lib/visitLifecycle';
import { passCode } from '../lib/passReference';

const options = { width: 248, margin: 4, errorCorrectionLevel: 'M' };

export async function createPassImage(id, demo) {
  const { default: QRCode } = await import('qrcode');
  return QRCode.toDataURL(passCode(id, demo), options);
}

export async function downloadPass(visit, demo) {
  const { default: QRCode } = await import('qrcode');
  const canvas = document.createElement('canvas');
  canvas.width = 864;
  canvas.height = 548;
  const drawing = canvas.getContext('2d');
  drawing.fillStyle = '#ffffff';
  drawing.fillRect(0, 0, canvas.width, canvas.height);
  drawing.fillStyle = '#15243e';
  drawing.font = 'bold 36px system-ui';
  drawing.fillText('AccessFlow · Visitor pass', 36, 66);
  drawing.font = '22px system-ui';
  const fields = [
    ['Visitor', visit.visitorName],
    ['Host', visit.host],
    ['Scheduled (IST)', formatStamp(visit.scheduledAt)],
    ['Visit ID', visit.id],
    ['Status when downloaded', statusLabels[visit.status]],
  ];
  fields.forEach(([label, value], index) => {
    const baseline = 114 + index * 76;
    drawing.fillStyle = '#3f5273';
    drawing.fillText(label, 36, baseline);
    drawing.fillStyle = '#15243e';
    drawing.fillText(value, 36, baseline + 31, 518);
  });
  const qr = await QRCode.toCanvas(passCode(visit.id, demo), options);
  drawing.drawImage(qr, 570, 134);
  drawing.fillText('Validate at reception', 585, 405);
  const link = document.createElement('a');
  link.href = canvas.toDataURL('image/png');
  link.download = `AccessFlow-pass-${visit.id}.png`;
  link.click();
}
