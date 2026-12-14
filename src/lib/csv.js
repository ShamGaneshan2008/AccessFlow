import { formatStamp } from './time.js';

function cell(value) {
  const text = String(value ?? '');
  // Prevent spreadsheet formulas even when the dangerous prefix follows whitespace.
  const safe = /^\s*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function visitsCsv(visits) {
  const headings = ['Visit ID', 'Visitor', 'Contact', 'Organisation', 'Host', 'Purpose', 'Scheduled (IST)', 'Status', 'Requested (IST)', 'Reviewed by', 'Reviewed (IST)', 'Rejection reason', 'Check-in (IST)', 'Check-out (IST)'];
  const rows = visits.map(visit => [visit.id, visit.visitorName, visit.contactNumber, visit.organisation,
    visit.host, visit.purpose, formatStamp(visit.scheduledAt), visit.status,
    formatStamp(visit.createdAt), visit.reviewedBy, formatStamp(visit.reviewedAt), visit.rejectionReason,
    formatStamp(visit.checkedInAt), formatStamp(visit.checkedOutAt)]);
  return '\uFEFF' + [headings, ...rows].map(row => row.map(cell).join(',')).join('\r\n') + '\r\n';
}

export function downloadVisitsCsv(visits, filename) {
  const url = URL.createObjectURL(new Blob([visitsCsv(visits)], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
