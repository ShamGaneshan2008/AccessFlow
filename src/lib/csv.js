import { formatStamp } from './time.js';

function cell(value) {
  const text = String(value ?? '');
  // Prevent spreadsheet formulas even when the dangerous prefix follows whitespace.
  const safe = /^\s*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

const encodeCsv = rows => '\uFEFF' + rows.map(row => row.map(cell).join(',')).join('\r\n') + '\r\n';

export function visitsCsv(visits) {
  const headings = ['Visit ID', 'Visitor', 'Contact', 'Organisation', 'Host', 'Purpose', 'Scheduled (IST)', 'Status', 'Requested (IST)', 'Reviewed by', 'Reviewed (IST)', 'Rejection reason', 'Check-in (IST)', 'Check-out (IST)', 'Expected minutes'];
  const rows = visits.map(visit => [visit.id, visit.visitorName, visit.contactNumber, visit.organisation,
    visit.host, visit.purpose, formatStamp(visit.scheduledAt), visit.status,
    formatStamp(visit.createdAt), visit.reviewedBy, formatStamp(visit.reviewedAt), visit.rejectionReason,
    formatStamp(visit.checkedInAt), formatStamp(visit.checkedOutAt), visit.expectedMinutes]);
  return encodeCsv([headings, ...rows]);
}

export function downloadVisitsCsv(visits, filename) {
  downloadCsv(visitsCsv(visits), filename);
}

export function downloadOperationsCsv(summary, schedule, date) {
  const rows = [
    ['Metric', 'Period or group', 'Value'],
    ['Occupancy', date, summary.occupancy],
    ['Average visit duration (minutes)', '90 days', summary.averageDuration],
    ['Average review time (minutes)', '90 days', summary.averageApproval],
    ['Approvals', '90 days', summary.approved],
    ['Rejections', '90 days', summary.rejected],
    ['Overdue on site', date, schedule.overdue.length],
    ['Overdue reviews', date, schedule.pending.length],
    ...summary.days.map(day => ['Daily arrivals', day.date, day.arrivals]),
    ...summary.weeks.map(week => ['Weekly arrivals', week.start + ' to ' + week.end, week.arrivals]),
    ...summary.hourly.map((count, hour) => ['Arrivals by hour (IST)', String(hour).padStart(2, '0') + ':00', count]),
    ...summary.departments.map(department => ['Arrivals by host or department', department.label, department.arrivals]),
  ];
  downloadCsv(encodeCsv(rows), `accessflow-operations-${date}.csv`);
}

function downloadCsv(csv, filename) {
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
