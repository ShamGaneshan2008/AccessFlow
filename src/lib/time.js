const timeZone = 'Asia/Kolkata';
const dateFormat = new Intl.DateTimeFormat('en-IN', {
  timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
});
const stampFormat = new Intl.DateTimeFormat('en-IN', {
  timeZone, day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit',
});
const longDateFormat = new Intl.DateTimeFormat('en-IN', {
  timeZone, weekday: 'long', day: 'numeric', month: 'long',
});
const inputTimeFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export function asDate(value) {
  const date = value?.toDate?.() ?? value;
  return date instanceof Date && Number.isFinite(date.getTime()) ? date : null;
}

export function dayKey(value) {
  const date = asDate(value);
  if (!date) return '';
  const parts = Object.fromEntries(dateFormat.formatToParts(date).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function formatStamp(value) {
  const date = asDate(value);
  return date ? stampFormat.format(date) : '—';
}

export function formatDashboardDate(value) {
  return longDateFormat.format(value);
}

export function nextVisitTime(now = new Date()) {
  // datetime-local uses whole minutes; even an exact minute must advance.
  const next = new Date((Math.floor(now.getTime() / 60_000) + 1) * 60_000);
  return `${dayKey(next)}T${inputTimeFormat.format(next)}`;
}

export function parseVisitTime(input) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(input)) return null;
  const date = new Date(`${input}:00+05:30`);
  if (!Number.isFinite(date.getTime()) || dayKey(date) !== input.slice(0, 10)) return null;
  return date;
}
