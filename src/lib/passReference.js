import { approvalExpired } from './visitLifecycle.js';
import { asDate } from './time.js';

const visitId = /^[A-Za-z0-9]{20}$/;

export function passCode(id, demo) {
  return `AF1:${demo ? 'demo' : 'live'}:${id}`;
}

export function readPassCode(value, demo) {
  if (typeof value !== 'string' || value.length > 64) return null;
  const code = value.trim();
  if (visitId.test(code)) return code;
  const [version, scope, id, extra] = code.split(':');
  return version === 'AF1' && scope === (demo ? 'demo' : 'live') && visitId.test(id ?? '') && extra === undefined
    ? id
    : null;
}

export function passRejection(visit, now = Date.now()) {
  if (!visit) return 'No visit matches this pass.';
  if (visit.status === 'checked_in' || visit.status === 'checked_out') return 'This pass has already been used for check-in.';
  if (visit.status === 'approved' && !asDate(visit.scheduledAt)) return 'This approval has no valid scheduled time.';
  if (visit.status === 'expired' || (visit.status === 'approved' && approvalExpired(visit.scheduledAt, now))) {
    return 'This pass has expired.';
  }
  if (visit.status !== 'approved') return 'This visit does not have an active approval.';
  return '';
}
