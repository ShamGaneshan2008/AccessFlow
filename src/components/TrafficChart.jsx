import { useContext } from 'react';
import { VisitsContext } from '../context/VisitsContext';
import { weeklyTraffic } from '../lib/visitViews';

const dayLabel = new Intl.DateTimeFormat('en-IN', { weekday: 'short', timeZone: 'Asia/Kolkata' });

export function TrafficChart({ now }) {
  const { visits, loading, error, fromCache } = useContext(VisitsContext);
  if (loading) return <p className="activity-message" role="status">Loading traffic…</p>;
  if (error || fromCache) return <p className="activity-message" role="status">Traffic will update when Firestore reconnects.</p>;

  const days = weeklyTraffic(visits, now);
  const peak = Math.max(...days.flatMap(day => [day.arrivals, day.departures]));
  if (!peak) return <p className="activity-message">No arrivals or departures recorded in the last seven days.</p>;

  return <div className="traffic-chart">
    <p className="traffic-legend"><span>Arrivals</span><span>Departures</span></p>
    <ol className="traffic-days" aria-label="Daily visitor traffic">
      {days.map(day => <li key={day.date} tabIndex={0} aria-label={`${day.date}: ${day.arrivals} arrivals, ${day.departures} departures`}>
        <span className="chart-tooltip" aria-hidden="true">{day.date}<br />{day.arrivals} arrivals · {day.departures} departures</span>
        <span className="sr-only">{day.date}, {day.arrivals} arrivals, {day.departures} departures</span>
        <div className="traffic-bars" aria-hidden="true">
          <span style={{ '--bar-size': `${day.arrivals / peak * 100}%` }}>{day.arrivals}</span>
          <span style={{ '--bar-size': `${day.departures / peak * 100}%` }}>{day.departures}</span>
        </div>
        <time aria-hidden="true" dateTime={day.date}>{dayLabel.format(new Date(`${day.date}T00:00:00+05:30`))}</time>
      </li>)}
    </ol>
  </div>;
}
