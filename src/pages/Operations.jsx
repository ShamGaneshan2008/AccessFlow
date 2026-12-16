import { useContext, useMemo } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { Feedback, Loading, PageHeader } from '../components/Common';
import { VisitsContext } from '../context/VisitsContext';
import { scheduleInsights, visitorAnalytics } from '../lib/operationsInsights';
import { dayKey, formatStamp } from '../lib/time';
import { downloadOperationsCsv } from '../lib/csv';
import { visitRejectionRates } from '../lib/operationsInsights';
import { recentOutcomes } from '../lib/diagnostics';

function Panel({ title, children }) {
  return <section className="record-panel" aria-label={title}>
    <header className="record-header"><h2>{title}</h2></header>
    <div className="insight-content">{children}</div>
  </section>;
}

function since(days, length) {
  return days.slice(-length).reduce((sum, bucket) => sum + bucket.arrivals, 0);
}

function minutes(value) {
  return value === null ? 'Unavailable' : `${Math.round(value)} min`;
}

export default function Operations() {
  const { now, base, demo } = useOutletContext();
  const { visits, loading, error, fromCache, retry, confirmedAt } = useContext(VisitsContext);
  const asOf = confirmedAt > now ? confirmedAt : now;
  const analysis = useMemo(() => {
    if (loading || error || fromCache) return null;
    const today = dayKey(asOf);
    return {
      summary: visitorAnalytics(visits, asOf),
      schedule: scheduleInsights(visits, asOf),
      completedToday: visits.filter(visit => !visit.syncing && visit.status === 'checked_out' && dayKey(visit.checkedOutAt) === today).length,
    };
  }, [visits, asOf, loading, error, fromCache]);
  const heading = <PageHeader title={demo ? 'Operations insights' : 'Analytics'} description="Review traffic, scheduling conflicts and overdue visits."
    action={<Link className="button secondary" to={base + '/visits'}>Manage visits</Link>} />;
  if (loading) return <>{heading}<Loading>Loading operations insights…</Loading></>;
  if (!analysis) return <>{heading}<Feedback>{error || 'A confirmed Firestore snapshot is required to show insights.'}</Feedback>
    <button className="button secondary" type="button" onClick={retry}>Refresh records</button></>;

  const { summary, schedule } = analysis;
  const rates = visitRejectionRates(summary);
  const peak = Math.max(...summary.hourly);
  const hours = summary.hourly.flatMap((count, index) => peak > 0 && count === peak ? [`${String(index).padStart(2, '0')}:00`] : []);
  const forecast = summary.forecast;
  const operations = recentOutcomes();
  return <>{heading}
    <div><button type="button" className="button secondary" onClick={() => downloadOperationsCsv(summary, schedule, dayKey(asOf))}>Export operations CSV</button></div>
    <Panel title="Firestore connection">
      <p>Last server-confirmed visit snapshot received {formatStamp(confirmedAt)} IST.</p>
      <p>Recent operations from this browser tab. Results reset on reload.</p>
      {operations.length ? <ul className="insight-list">{operations.slice(0, 5).map((entry, index) =>
        <li key={index}>{entry.operation} · {entry.code} · {entry.duration} ms</li>)}</ul> : <p>No recent operations recorded in this tab.</p>}
    </Panel>
    <Panel title="Review queue">
      <dl className="insight-metrics">
        <div><dt>Overdue reviews</dt><dd>{schedule.pending.length}</dd></div>
        <div><dt>Past expected visit duration</dt><dd>{schedule.overdue.length}</dd></div>
        <div><dt>Duplicate visitor and minute records</dt><dd>{schedule.duplicates.length}</dd></div>
      </dl>
      <p>A review is overdue after 24 hours in the queue or once the appointment starts. On-site alerts use the expected duration, or two hours for older visits without one.</p>
      <ul className="insight-list">{[...schedule.overdue.map(visit => [visit, 'Confirm departure']), ...schedule.pending.map(visit => [visit, 'Review request']), ...schedule.duplicates.map(visit => [visit, 'Compare duplicate records'])].slice(0, 8).map(([visit, label]) =>
        <li key={`${visit.id}:${label}`}><Link to={`${base}/visits?reference=${encodeURIComponent(visit.id)}`}>{label}</Link> · {visit.host} · {formatStamp(visit.scheduledAt)} IST</li>)}</ul>
    </Panel>
    <Panel title="Scheduling conflicts">
      <p>Conflicts use the recorded duration for pending or approved visits with the same host. Older bookings use 30 minutes for scheduling. Suggestions fit the full visit between recorded bookings. Confirm availability with the host before rescheduling.</p>
      {schedule.conflicts.length ? <ul className="insight-list">{schedule.conflicts.slice(0, 8).map(({ first, second, alternative }) =>
        <li key={second.id}>{second.host} has overlapping requests at {formatStamp(first.scheduledAt)} and {formatStamp(second.scheduledAt)} IST.
          {' '}Consider {formatStamp(alternative)} IST. <Link to={`${base}/visits?reference=${encodeURIComponent(second.id)}`}>Review request</Link></li>)}</ul>
        : <p>No overlapping upcoming appointments were found.</p>}
      {schedule.conflicts.length > 8 && <p>Showing 8 of {schedule.conflicts.length} conflicts.</p>}
    </Panel>
    <Panel title="Recorded traffic">
      <p>Time windows end today in IST. Duration uses completed visits. Approval turnaround includes approvals and rejections.</p>
      <dl className="insight-metrics">
        <div><dt>Currently on site</dt><dd>{summary.occupancy}</dd></div>
        <div><dt>Arrivals today</dt><dd>{since(summary.days, 1)}</dd></div>
        <div><dt>Completed today</dt><dd>{analysis.completedToday}</dd></div>
        <div><dt>Arrivals in 7 days</dt><dd>{since(summary.days, 7)}</dd></div>
        <div><dt>Arrivals in 30 days</dt><dd>{since(summary.days, 30)}</dd></div>
        <div><dt>Average duration, 90 days</dt><dd>{minutes(summary.averageDuration)}</dd></div>
        <div><dt>Average review time, 90 days</dt><dd>{minutes(summary.averageApproval)}</dd></div>
        <div><dt>Approval rate, 90 days</dt><dd>{rates ? rates.approved + '%' : 'Unavailable'}</dd></div>
        <div><dt>Rejection rate, 90 days</dt><dd>{rates ? rates.rejected + '%' : 'Unavailable'}</dd></div>
        <div><dt>Peak arrival starts, 90 days</dt><dd>{hours.join(', ') || 'Unavailable'}</dd></div>
        <div><dt>Cancelled visits, 90 days</dt><dd>{summary.cancellations}</dd></div>
        <div><dt>Confirmed no-shows, 90 days</dt><dd>{summary.noShows}</dd></div>
        <div><dt>Approvals past arrival grace, 90 days</dt><dd>{summary.awaitingExpiry}</dd></div>
      </dl>
      {hours.length > 0 && <p>When a host has flexibility, consider moving appointments outside the busiest recorded arrival hours.</p>}
      {summary.departments.length > 0 && <><h3>Arrivals by host or department in 90 days</h3><ul className="insight-list">{summary.departments.slice(0, 8).map(row => <li key={row.label}>{row.label} · {row.arrivals}</li>)}</ul></>}
    </Panel>
    <Panel title="Weekly and monthly trends">
      <p>Weekly totals cover four consecutive seven-day periods. Monthly totals cover calendar months within the last 90 days, so the first and current month can be partial.</p>
      <dl className="insight-metrics">
        {summary.weeks.map(week => <div key={week.start}><dt>{week.start} through {week.end}</dt><dd>{week.arrivals}</dd></div>)}
        {summary.months.map(month => <div key={month.month}><dt>{month.month}</dt><dd>{month.arrivals}</dd></div>)}
      </dl>
      <h3>Daily arrivals in the last seven days</h3>
      <dl className="insight-metrics">
        {summary.days.slice(-7).map(day => <div key={day.date}><dt>{day.date}</dt><dd>{day.arrivals}</dd></div>)}
      </dl>
    </Panel>
    <Panel title="Today’s arrival forecast">
      {!forecast ? <p>Insufficient history. This requires arrivals spanning at least 35 completed days, including 14 days with recorded arrivals in that period.</p>
        : <><p>{forecast.nextDay === null ? 'Forecast withheld because the moving average performed worse than the previous-day baseline.' : `Estimated arrivals ${Math.round(forecast.nextDay)}. This is a seven-day moving average.`}</p>
          <p>Mean absolute error over the last seven completed days was {forecast.error.toFixed(1)} arrivals. The previous-day baseline error was {forecast.baselineError.toFixed(1)}.</p></>}
    </Panel>
  </>;
}
